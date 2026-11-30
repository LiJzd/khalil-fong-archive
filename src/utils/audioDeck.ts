/**
 * Strict Single-Channel Soulboy Audio Engine (Zero Overlap / Zero Ghost Autoplay):
 * - Enforces a monotonic generation token (`gen`) so stale async play/error/ended
 *   callbacks can NEVER overlap or trigger duplicate playback.
 * - Uses native <audio> without CORS blocking for crisp Apple Music official 30s AAC previews.
 * - Tracks and immediately terminates every Web Audio oscillator & interval whenever
 *   switching tracks, pausing, or toggling between preview and Rhodes ambient mode.
 * - Ends cleanly after a 30s track preview finishes (never auto-restarts unwanted audio).
 */

import { ALBUMS, getAlbumBySlug, getFeaturedTrack, type AlbumData } from '../data/albums';

export interface PlayingState {
  active: boolean;
  mode: 'preview' | 'rhodes' | 'idle';
  albumSlug: string;
  albumTitle: string;
  trackName: string;
  previewUrl?: string;
}

type Listener = (state: PlayingState) => void;

const ALBUM_CHORDS: Record<string, number[][]> = {
  'soulboy': [[53, 57, 60, 64, 67], [52, 55, 59, 62, 67], [50, 53, 57, 60, 64], [48, 52, 55, 59, 62]],
  'this-love': [[55, 59, 62, 66, 69], [52, 55, 59, 62, 66], [57, 60, 64, 67, 71], [50, 54, 57, 60, 64]],
  'wonderland': [[50, 54, 57, 61, 64], [55, 59, 62, 66, 69], [52, 55, 59, 62, 66], [57, 61, 64, 67, 71]],
  'orange-moon': [[53, 57, 60, 64, 67], [52, 55, 59, 62, 64], [50, 53, 57, 60, 64], [48, 52, 55, 59, 64]],
  'timeless': [[51, 55, 58, 62, 65], [48, 51, 55, 58, 62], [53, 56, 60, 63, 67], [58, 62, 65, 68, 72]],
  '15': [[52, 55, 59, 62, 67], [57, 60, 64, 67, 71], [59, 62, 66, 69, 73], [52, 56, 59, 62, 66]],
  'back-to-wonderland': [[56, 60, 63, 67, 70], [53, 56, 60, 63, 67], [58, 61, 65, 68, 72], [51, 55, 58, 62, 65]],
  'dangerous-world': [[48, 51, 55, 58, 62], [53, 56, 60, 63, 67], [55, 58, 62, 65, 69], [50, 53, 57, 60, 64]],
  'jtw': [[50, 55, 57, 62, 64], [52, 55, 59, 62, 67], [57, 60, 64, 67, 69], [50, 53, 57, 60, 62]],
  'the-dreamer': [[48, 52, 55, 59, 64], [53, 57, 60, 64, 67], [57, 60, 64, 67, 71], [55, 59, 62, 64, 69]],
};

function midiToHz(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export class SoulAudioDeck {
  private ctx: AudioContext | null = null;
  private rhodesBus: GainNode | null = null;
  private needleCrackleBuf: AudioBuffer | null = null;
  private activeNodes: Set<AudioScheduledSourceNode> = new Set();

  private audioEl: HTMLAudioElement;
  private gen = 0;
  private chordTimer = 0;
  private chordIdx = 0;
  private rhodesStartMs = 0;
  private bgMusicEnabled = true;
  private pendingAutoPlay: {
    albumSlug: string;
    albumTitle: string;
    trackName: string;
    previewUrl?: string;
  } | null = null;
  private listeners = new Set<Listener>();

  private state: PlayingState = {
    active: false,
    mode: 'idle',
    albumSlug: 'soulboy',
    albumTitle: 'Soulboy',
    trackName: '',
  };

  constructor() {
    this.audioEl = new Audio();
    this.audioEl.preload = 'none';
    this.audioEl.loop = false;
    this.audioEl.volume = 0.85;

    this.audioEl.addEventListener('ended', () => {
      if (this.state.active && this.state.mode === 'preview') {
        if (this.bgMusicEnabled) {
          const myGen = this.gen;
          this.audioEl.currentTime = 0;
          const p = this.audioEl.play();
          if (p) {
            p.catch(() => {
              if (myGen === this.gen) this.stop();
            });
          }
        } else {
          this.stop();
        }
      }
    });

    // Unlock Web Audio & resume default-ON background music on the very first user gesture if browser blocked autoplay
    const unlockGesture = (e: Event) => {
      this.ensureContext();
      const target = e.target as HTMLElement | null;
      if (target && target.closest('.vhs-audio-btn')) {
        // User explicitly clicked the audio toggle button itself — let toggleAmbient handle it
        return;
      }
      if (this.pendingAutoPlay && this.bgMusicEnabled && !this.state.active) {
        const pending = this.pendingAutoPlay;
        this.pendingAutoPlay = null;
        this.playTrackPreview(
          pending.albumSlug,
          pending.albumTitle,
          pending.trackName,
          pending.previewUrl,
          true
        );
      }
      if (!this.pendingAutoPlay) {
        window.removeEventListener('pointerdown', unlockGesture);
        window.removeEventListener('keydown', unlockGesture);
        window.removeEventListener('wheel', unlockGesture);
        window.removeEventListener('touchstart', unlockGesture);
      }
    };
    window.addEventListener('pointerdown', unlockGesture, { passive: true });
    window.addEventListener('keydown', unlockGesture, { passive: true });
    window.addEventListener('wheel', unlockGesture, { passive: true });
    window.addEventListener('touchstart', unlockGesture, { passive: true });
  }

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn({ ...this.state });
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const snap = { ...this.state };
    for (const fn of this.listeners) fn(snap);
  }

  public getState(): PlayingState {
    return { ...this.state };
  }

  public isBgMusicEnabled(): boolean {
    return this.bgMusicEnabled;
  }

  /**
   * Hard-stops BOTH HTMLAudioElement and ALL Web Audio Rhodes oscillators/timers immediately.
   */
  private silenceAllHardware(clearSrc = true): void {
    // 1. Kill Rhodes timer & every running oscillator immediately
    if (this.chordTimer) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = 0;
    }

    if (this.rhodesBus && this.ctx) {
      try {
        this.rhodesBus.gain.cancelScheduledValues(this.ctx.currentTime);
        this.rhodesBus.gain.setValueAtTime(0, this.ctx.currentTime);
        this.rhodesBus.disconnect();
      } catch {
        // ignore disconnect race
      }
      this.rhodesBus = null;
    }

    this.activeNodes.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // already stopped
      }
    });
    this.activeNodes.clear();

    // 2. Hard-stop HTMLAudioElement (avoid removeAttribute('src')+load() race when immediately swapping to a new track!)
    try {
      this.audioEl.pause();
      if (clearSrc) {
        this.audioEl.currentTime = 0;
        this.audioEl.removeAttribute('src');
        this.audioEl.load();
      }
    } catch {
      // ignore abort
    }
  }

  public stop(): void {
    this.gen++;
    this.bgMusicEnabled = false;
    this.pendingAutoPlay = null;
    this.silenceAllHardware();
    this.state = {
      ...this.state,
      active: false,
      mode: 'idle',
      previewUrl: undefined,
    };
    this.emit();
  }

  public playTrackPreview(
    albumSlug: string,
    albumTitle: string,
    trackName: string,
    previewUrl?: string,
    forcePlay = false
  ): void {
    const isSameTrack =
      this.state.active &&
      this.state.mode === 'preview' &&
      this.state.albumSlug === albumSlug &&
      this.state.trackName === trackName;

    if (isSameTrack) {
      if (!forcePlay) this.stop();
      return;
    }

    // Increment generation FIRST so any in-flight play() promise from an older track is invalidated
    const myGen = ++this.gen;
    this.bgMusicEnabled = true;
    this.pendingAutoPlay = null;
    this.silenceAllHardware(!previewUrl);

    if (!previewUrl) {
      this.startRhodesLoopInternal(myGen, albumSlug, albumTitle, `${trackName} · Rhodes 音景`);
      return;
    }

    this.state = {
      active: true,
      mode: 'preview',
      albumSlug,
      albumTitle,
      trackName,
      previewUrl,
    };
    this.emit();

    this.audioEl.src = previewUrl;
    this.audioEl.currentTime = 0;

    const playPromise = this.audioEl.play();
    if (playPromise) {
      playPromise.catch((err) => {
        // Ignore AbortError caused by user quickly switching to another song
        if (myGen !== this.gen) return;
        if (err && err.name === 'AbortError') return;
        // Browser autoplay gate before first user gesture: keep bgMusicEnabled=true and arm instant start on first gesture!
        if (err && err.name === 'NotAllowedError') {
          this.pendingAutoPlay = { albumSlug, albumTitle, trackName, previewUrl };
          this.state = {
            ...this.state,
            active: false,
            mode: 'idle',
          };
          this.emit();
          return;
        }
        // Fallback cleanly to Rhodes soundscape ONLY for genuine media load errors
        this.startRhodesLoopInternal(myGen, albumSlug, albumTitle, `${trackName} · Rhodes 音景`);
      });
    }
  }

  /**
   * Automatically switches playback to an album's flagship track whenever background music is enabled.
   */
  public switchToAlbumFeatured(album: AlbumData): void {
    if (!this.bgMusicEnabled) return;
    const featured = getFeaturedTrack(album);
    if (featured && featured.previewUrl) {
      this.playTrackPreview(album.slug, album.title, featured.name, featured.previewUrl, true);
      return;
    }
    if (
      this.state.active &&
      this.state.mode === 'rhodes' &&
      this.state.albumSlug === album.slug
    ) {
      return;
    }
    const myGen = ++this.gen;
    this.silenceAllHardware();
    this.startRhodesLoopInternal(myGen, album.slug, album.title, `${album.title} · Rhodes 音景`);
  }

  public toggleAmbient(albumSlug: string, albumTitle: string): void {
    if (this.state.active || this.bgMusicEnabled) {
      this.stop();
      return;
    }
    this.bgMusicEnabled = true;
    const album = getAlbumBySlug(albumSlug);
    if (album) {
      const featured = getFeaturedTrack(album);
      if (featured && featured.previewUrl) {
        this.playTrackPreview(album.slug, album.title, featured.name, featured.previewUrl, true);
        return;
      }
    }
    const myGen = ++this.gen;
    this.silenceAllHardware();
    this.startRhodesLoopInternal(myGen, albumSlug, albumTitle, `${albumTitle} · Rhodes 音景`);
  }

  public startRhodesLoop(albumSlug: string, albumTitle: string, label: string): void {
    if (
      this.state.active &&
      this.state.mode === 'rhodes' &&
      this.state.albumSlug === albumSlug
    ) {
      this.stop();
      return;
    }
    const myGen = ++this.gen;
    this.bgMusicEnabled = true;
    this.silenceAllHardware();
    this.startRhodesLoopInternal(myGen, albumSlug, albumTitle, label);
  }

  private startRhodesLoopInternal(
    myGen: number,
    albumSlug: string,
    albumTitle: string,
    label: string
  ): void {
    if (myGen !== this.gen) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.rhodesBus = ctx.createGain();
    this.rhodesBus.gain.value = 0.85;
    this.rhodesBus.connect(ctx.destination);

    this.state = {
      active: true,
      mode: 'rhodes',
      albumSlug,
      albumTitle,
      trackName: label,
      previewUrl: undefined,
    };
    this.emit();

    const chords = ALBUM_CHORDS[albumSlug] ?? ALBUM_CHORDS['orange-moon'];
    this.chordIdx = 0;
    this.rhodesStartMs = performance.now();

    const triggerChord = () => {
      if (myGen !== this.gen || !this.state.active || this.state.mode !== 'rhodes') return;
      const notes = chords[this.chordIdx % chords.length];
      this.chordIdx++;
      this.playRhodesChord(myGen, notes, 3.0);
    };

    triggerChord();
    this.chordTimer = window.setInterval(triggerChord, 3100);
  }

  private playRhodesChord(myGen: number, midiNotes: number[], durationSec: number): void {
    const ctx = this.ctx;
    const bus = this.rhodesBus;
    if (!ctx || !bus || myGen !== this.gen) return;

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + durationSec);
    filter.connect(bus);

    midiNotes.forEach((midi, idx) => {
      const freq = midiToHz(midi);
      const start = now + idx * 0.04;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const tine = ctx.createOscillator();
      tine.type = 'triangle';
      tine.frequency.setValueAtTime(freq * 2, start);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.052, start + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0008, start + durationSec);

      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.0001, start);
      tg.gain.linearRampToValueAtTime(0.016, start + 0.015);
      tg.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);

      osc.connect(g);
      tine.connect(tg);
      g.connect(filter);
      tg.connect(filter);

      this.activeNodes.add(osc);
      this.activeNodes.add(tine);
      osc.onended = () => this.activeNodes.delete(osc);
      tine.onended = () => this.activeNodes.delete(tine);

      osc.start(start);
      tine.start(start);
      osc.stop(start + durationSec + 0.06);
      tine.stop(start + 0.68);
    });
  }

  public playCassetteClick(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(56, now + 0.038);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /**
   * Authentic analog vinyl needle-drop tactile sound:
   * soft low-frequency stylus thump + brief warm vinyl surface crackle hiss (~0.42s).
   */
  public playNeedleDropSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Soft rubbery stylus touchdown thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(118, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.085);
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.14, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    thump.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.12);

    // 2. Warm analog vinyl groove crackle & hiss burst (cached AudioBuffer -> 0ms mid-animation!)
    const dur = 0.48;
    if (!this.needleCrackleBuf) {
      const bufSize = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        const env = Math.sin((i / bufSize) * Math.PI);
        const pop = Math.random() > 0.9965 ? (Math.random() - 0.5) * 0.9 : 0;
        data[i] = ((Math.random() - 0.5) * 0.08 + pop) * env;
      }
      this.needleCrackleBuf = buf;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = this.needleCrackleBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 0.7;

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur + 0.02);
  }

  /**
   * Steps to the previous (-1) or next (+1) track in the active (or fallback) album
   * with strict single-channel mutual exclusion & tactile cassette switch click.
   */
  public stepTrack(delta: 1 | -1, fallbackAlbumSlug?: string): void {
    const slug = this.state.active ? this.state.albumSlug : (fallbackAlbumSlug || this.state.albumSlug);
    const album = getAlbumBySlug(slug) ?? ALBUMS[0];
    if (!album || !album.tracks.length) return;

    const curIdx = album.tracks.findIndex((t) => t.name === this.state.trackName);
    let nextIdx = 0;
    if (curIdx >= 0) {
      nextIdx = (curIdx + delta + album.tracks.length) % album.tracks.length;
    } else {
      nextIdx = delta > 0 ? 0 : album.tracks.length - 1;
    }

    const nextTrack = album.tracks[nextIdx];
    this.playCassetteClick();
    this.playTrackPreview(album.slug, album.title, nextTrack.name, nextTrack.previewUrl);
  }

  /**
   * Toggles play/pause for the active track, or starts the album's signature/first track if idle.
   */
  public togglePlayAlbum(albumSlug: string): void {
    if (this.state.active && this.state.albumSlug === albumSlug) {
      this.stop();
      return;
    }
    const album = getAlbumBySlug(albumSlug) ?? ALBUMS[0];
    const targetTrack =
      album.tracks.find((t) => t.name === this.state.trackName) ??
      getFeaturedTrack(album) ??
      album.tracks.find((t) => Boolean(t.previewUrl)) ??
      album.tracks[0];
    if (targetTrack) {
      this.playCassetteClick();
      this.playTrackPreview(album.slug, album.title, targetTrack.name, targetTrack.previewUrl);
    }
  }

  /**
   * Returns accurate live playback time & normalized 0..1 progress for progress bars & synced lyrics.
   */
  public getPlaybackProgress(): { current: number; duration: number; progress: number } {
    if (!this.state.active) {
      return { current: 0, duration: 30, progress: 0 };
    }
    if (this.state.mode === 'preview') {
      const dur =
        Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
          ? this.audioEl.duration
          : 30;
      const cur = Math.max(0, Math.min(dur, this.audioEl.currentTime || 0));
      return { current: cur, duration: dur, progress: dur > 0 ? cur / dur : 0 };
    }
    const dur = 24;
    const cur = ((performance.now() - this.rhodesStartMs) * 0.001) % dur;
    return { current: cur, duration: dur, progress: cur / dur };
  }

  /**
   * Seeks within the active 30s official preview stream.
   */
  public seek(progress01: number): void {
    const p = Math.max(0, Math.min(0.99, progress01));
    if (this.state.active && this.state.mode === 'preview') {
      const dur =
        Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
          ? this.audioEl.duration
          : 30;
      try {
        this.audioEl.currentTime = p * dur;
      } catch {
        // ignore unbuffered seek error
      }
    }
  }

  /**
   * Returns lively left/right stereo VU meter needles (0..1) with natural stereo phase separation.
   */
  public getStereoVuLevels(): [number, number] {
    if (!this.state.active) return [0.04, 0.04];
    const t = performance.now() * 0.0048;
    const isPreview = this.state.mode === 'preview';
    const spd = isPreview ? 1.35 : 0.72;
    const beat = Math.pow(Math.abs(Math.sin(t * spd * 1.45)), 1.6) * 0.36;
    const left =
      0.34 +
      beat +
      Math.sin(t * spd * 2.3) * 0.14 +
      Math.cos(t * spd * 3.7 + 0.5) * 0.1;
    const right =
      0.32 +
      beat * 0.94 +
      Math.sin(t * spd * 2.1 + 0.85) * 0.15 +
      Math.cos(t * spd * 3.9 + 1.4) * 0.11;
    return [
      Math.max(0.12, Math.min(0.96, left)),
      Math.max(0.12, Math.min(0.96, right)),
    ];
  }

  public getEnergyLevels(bars = 4): number[] {
    if (!this.state.active) return Array(bars).fill(0.12);
    const t = performance.now() * 0.0065;
    const speed = this.state.mode === 'preview' ? 1.25 : 0.72;
    return Array.from({ length: bars }, (_, i) => {
      const wave =
        Math.abs(Math.sin(t * speed + i * 1.15)) * 0.55 +
        Math.abs(Math.cos(t * speed * 1.7 + i * 0.65)) * 0.35;
      return Math.max(0.18, Math.min(1, 0.16 + wave));
    });
  }

  /** Exposed strictly for QA diagnostics to confirm single-voice mutual exclusion */
  public getDebugStatus(): {
    active: boolean;
    mode: string;
    trackName: string;
    audioPaused: boolean;
    rhodesOscCount: number;
    hasChordTimer: boolean;
  } {
    return {
      active: this.state.active,
      mode: this.state.mode,
      trackName: this.state.trackName,
      audioPaused: this.audioEl.paused,
      rhodesOscCount: this.activeNodes.size,
      hasChordTimer: this.chordTimer !== 0,
    };
  }
}

export const audioDeck = new SoulAudioDeck();
(window as unknown as { __soulAudioDeck?: SoulAudioDeck }).__soulAudioDeck = audioDeck;
