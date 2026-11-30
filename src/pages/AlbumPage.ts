import { getAlbumBySlug, type AlbumData, type AlbumTrack } from '../data/albums';
import {
  getDefaultPreviewOffset,
  getTrackLyrics,
  resolveActiveLyricIndex,
  type TrackLyricBlock,
} from '../data/lyrics';
import { audioDeck } from '../utils/audioDeck';
import { assetUrl, routeToUrl } from '../utils/baseUrl';

const ICON_PREV_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="4" y="5" width="2.6" height="14" rx="0.8"/><path d="M19.2 5.6L9.4 12l9.8 6.4V5.6z"/></svg>`;
const ICON_NEXT_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="17.4" y="5" width="2.6" height="14" rx="0.8"/><path d="M4.8 5.6L14.6 12l-9.8 6.4V5.6z"/></svg>`;
const ICON_PLAY_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7.2 4.8L19.6 12 7.2 19.2V4.8z"/></svg>`;
const ICON_STOP_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.6"/></svg>`;
import { renderVhsCoverDataUrl } from '../utils/vhsCoverRenderer';
import {
  createLyricPosterCanvas,
  createTapeDeckVisualizer,
  type TapeVisController,
} from '../utils/tapeVisualizer';
import { ARROW_NEXT_SVG } from '../utils/svgBrand';
import type { CursorCaption } from '../utils/cursor';
import { createNineGridCover, type NineGridCoverHandle } from '../components/NineGridCover';

export interface AlbumPageOptions {
  container: HTMLElement;
  album: AlbumData;
  cursor: CursorCaption;
  onNavigate: (path: string) => void;
}

interface ZoomItem {
  kind: 'image' | 'lyric' | 'deck';
  src?: string;
  lyric?: string;
  song?: string;
  caption: string;
}

export class AlbumPage {
  private root: HTMLDivElement;
  private viewEl: HTMLDivElement;
  private trackEl: HTMLDivElement;
  private progressEl: HTMLDivElement;
  private progressBar: HTMLDivElement;
  private heroPlayBtn: HTMLButtonElement | null = null;
  private trackRowButtons: Map<string, HTMLButtonElement> = new Map();

  private scrollX = 0;
  private targetX = 0;
  private smoothVel = 0;
  private maxScroll = 0;
  private lastFrameMs = performance.now();
  private lastTrackTx = -9999;
  private cachedViewW = 1360;
  private cardCenters: number[] = [];
  private copyBlockLefts: number[] = [];
  private lastCardOpacities: number[] = [];
  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragLastX = 0;
  private dragInstVel = 0;
  private rafId = 0;
  private paused = false;
  private disposed = false;

  private focusCards: HTMLElement[] = [];
  private copyBlocks: HTMLElement[] = [];
  private visualizers: TapeVisController[] = [];
  private nineGrids: NineGridCoverHandle[] = [];
  private deckMountTimers: number[] = [];
  // Live lyrics + transport deck console references right beside the tracklist
  private deckTrackTitleEl: HTMLElement | null = null;
  private deckCreditEl: HTMLElement | null = null;
  private deckLyricsListEl: HTMLElement | null = null;
  private deckPlayBtn: HTMLButtonElement | null = null;
  private deckSeekFillEl: HTMLElement | null = null;
  private deckTimeEl: HTMLElement | null = null;
  private deckOffsetBtns: HTMLButtonElement[] = [];
  private currentLyricBlock: TrackLyricBlock | null = null;
  private lyricPreviewOffset = 30;
  private renderedLyricKey = '';
  private activeLyricLineIdx = -1;
  private lastDeckTimeStr = '';
  private lastDeckProgress = -1;
  private zoomItems: ZoomItem[] = [];
  private zoomModal: HTMLDivElement | null = null;
  private zoomVis: TapeVisController | null = null;
  private zoomIndex = 0;
  private unsubscribeAudio: () => void = () => undefined;

  private resizeObserver: ResizeObserver;
  private cleanupListeners: () => void = () => undefined;

  constructor(private opts: AlbumPageOptions) {
    this.root = document.createElement('div');
    this.root.className = 'pj';

    this.viewEl = document.createElement('div');
    this.viewEl.className = 'pj-view';

    this.trackEl = document.createElement('div');
    this.trackEl.className = 'pj-track';
    this.viewEl.appendChild(this.trackEl);

    this.progressEl = document.createElement('div');
    this.progressEl.className = 'pj-progress';
    this.progressEl.innerHTML = `
      <div class="pj-progress-bar" style="--p: 0">
        <div class="pj-progress-ticks"></div>
        <div class="pj-progress-dashes"></div>
      </div>
    `;
    this.progressBar = this.progressEl.querySelector('.pj-progress-bar') as HTMLDivElement;

    this.root.appendChild(this.viewEl);
    this.root.appendChild(this.progressEl);
    opts.container.appendChild(this.root);

    this.buildSlides();
    this.bindEvents();

    this.unsubscribeAudio = audioDeck.subscribe((st) => {
      this.syncAudioUi(st.active, st.albumSlug, st.trackName);
    });

    this.resizeObserver = new ResizeObserver(() => this.measure());
    this.resizeObserver.observe(this.viewEl);
    this.resizeObserver.observe(this.trackEl);

    requestAnimationFrame((now) => {
      this.measure();
      this.lastFrameMs = now;
      this.rafId = requestAnimationFrame(this.animate);
    });
  }

  private findFeaturedTrack(): AlbumTrack | undefined {
    const a = this.opts.album;
    const aliasMap: Record<string, string[]> = {
      'soulboy': ['春風吹', '春风吹'],
      'this-love': ['愛愛愛', '爱爱爱'],
      'wonderland': ['love song'],
      'orange-moon': ['三人遊', '三人游'],
      'timeless': ['紅豆', '红豆'],
      '15': ['好不容易'],
      'back-to-wonderland': ['千紙鶴', '千纸鹤'],
      'dangerous-world': ['特別的人', '特别的人'],
      'jtw': ['悟空'],
      'the-dreamer': ['才二十三'],
    };
    const keys = aliasMap[a.slug] ?? [a.featuredSong];
    const hit = a.tracks.find((t) =>
      keys.some((k) => t.name.toLowerCase().includes(k.toLowerCase()))
    );
    return hit ?? a.tracks.find((t) => Boolean(t.previewUrl)) ?? a.tracks[0];
  }

  private buildSlides(): void {
    const a = this.opts.album;
    const featured = this.findFeaturedTrack();

    // 1. Intro Slide
    const intro = document.createElement('section');
    intro.className = 'pj-intro';

    const honorsHtml = a.honors.map((h) => `<div>${h}</div>`).join('');

    intro.innerHTML = `
      <div class="pj-meta">
        <div class="pj-meta-group k-reveal" style="--ri:0">
          <div class="pj-meta-label">[专辑名称]</div>
          <div class="pj-meta-val">《${a.title}》 ${a.enTitle}</div>
        </div>
        <div class="pj-meta-group k-reveal" style="--ri:1">
          <div class="pj-meta-label">[发行日期]</div>
          <div class="pj-meta-val">${a.releaseDate} · 共 ${a.tracks.length} 首</div>
        </div>
        <div class="pj-meta-group k-reveal" style="--ri:2">
          <div class="pj-meta-label">[出品厂牌]</div>
          <div class="pj-meta-val">${a.label}</div>
        </div>
        <div class="pj-meta-group k-reveal" style="--ri:3">
          <div class="pj-meta-label">[重要印记]</div>
          <div class="pj-meta-val">${honorsHtml}</div>
        </div>
      </div>
      <div class="pj-story">
        <h1 class="pj-headline k-reveal" style="--ri:4">
          ${a.headline}
          <span class="pj-headline-sub">${a.enTitle} · ${a.year}</span>
        </h1>
        <p class="pj-summary k-reveal" style="--ri:5">${a.summary}</p>
        <div class="pj-actions k-reveal" style="--ri:6">
          <button type="button" class="pj-play-btn" data-action="play-featured">
            <span>▶ 试听代表曲 · 《${featured ? featured.name : a.featuredSong}》</span>
          </button>
          <button type="button" class="vhs-link" data-action="play-rhodes">[RHODES 电钢琴音景]</button>
        </div>
      </div>
    `;

    this.heroPlayBtn = intro.querySelector('[data-action="play-featured"]') as HTMLButtonElement;
    this.heroPlayBtn.addEventListener('click', () => {
      if (featured) {
        audioDeck.playTrackPreview(a.slug, a.title, featured.name, featured.previewUrl);
      } else {
        audioDeck.startRhodesLoop(a.slug, a.title, `${a.title} · Rhodes 音景`);
      }
    });

    intro.querySelector('[data-action="play-rhodes"]')?.addEventListener('click', () => {
      audioDeck.startRhodesLoop(a.slug, a.title, `${a.title} · Rhodes 电钢琴`);
    });

    this.trackEl.appendChild(intro);

    // 2. Ordered Filmstrip Slides
    a.slides.forEach((slide) => {
      if (slide.type === 'copy') {
        const copyEl = document.createElement('article');
        copyEl.className = `pj-copy${slide.low ? ' is-low' : ''}`;
        copyEl.innerHTML = `
          <div class="pj-copy-kicker k-reveal" style="--ri:0">${slide.kicker}</div>
          <h2 class="pj-copy-lead k-reveal" style="--ri:1">${slide.lead}</h2>
          <div class="pj-copy-body">${slide.paragraphs.map((p, pi) => `<p class="k-reveal" style="--ri:${pi + 2}">${p}</p>`).join('')}</div>
        `;
        this.copyBlocks.push(copyEl);
        this.focusCards.push(copyEl);
        this.trackEl.appendChild(copyEl);
        return;
      }

      if (slide.type === 'tracklist') {
        const card = this.createTracklistCard(a);
        this.focusCards.push(card);
        this.trackEl.appendChild(card);
        return;
      }

      if (slide.type === 'cover-art') {
        const idx = this.zoomItems.length;
        this.zoomItems.push({ kind: 'image', src: slide.src, caption: slide.caption });

        if (slide.interactiveGrid === '3x3') {
          const grid = createNineGridCover({
            album: a,
            caption: slide.caption,
            cursor: this.opts.cursor,
            isDragMoved: () => this.dragMoved,
            onOpenZoom: () => this.openZoom(idx),
          });
          this.nineGrids.push(grid);
          this.focusCards.push(grid.element);
          this.trackEl.appendChild(grid.element);
          return;
        }

        const fig = document.createElement('figure');
        fig.className = 'pj-shot';
        fig.style.aspectRatio = slide.aspect;
        fig.innerHTML = `
          <img src="${assetUrl(slide.src)}" alt="${slide.caption}" draggable="false" />
          ${slide.badge ? `<span class="pj-shot-badge">${slide.badge}</span>` : ''}
        `;
        fig.addEventListener('pointerenter', () => this.opts.cursor.setLabel('[聚焦 · FOCUS]'));
        fig.addEventListener('pointerleave', () => this.opts.cursor.setLabel('[滚轮 / 拖拽浏览]'));
        fig.addEventListener('click', () => {
          if (!this.dragMoved) this.openZoom(idx);
        });
        this.focusCards.push(fig);
        this.trackEl.appendChild(fig);
        return;
      }

      if (slide.type === 'tape-deck') {
        const idx = this.zoomItems.length;
        this.zoomItems.push({ kind: 'deck', caption: slide.caption });

        const consoleCard = this.createHiFiDeckConsoleCard(a, idx);
        this.focusCards.push(consoleCard);
        this.trackEl.appendChild(consoleCard);
        return;
      }

      if (slide.type === 'lyric-frame') {
        const idx = this.zoomItems.length;
        this.zoomItems.push({
          kind: 'lyric',
          lyric: slide.lyric,
          song: slide.song,
          caption: slide.song,
        });

        const fig = document.createElement('figure');
        fig.className = 'pj-shot';
        fig.style.aspectRatio = slide.aspect;
        fig.appendChild(createLyricPosterCanvas(slide.lyric, slide.song, a.accent, 960, 720));

        fig.addEventListener('pointerenter', () => this.opts.cursor.setLabel('[聚焦歌词 · FOCUS]'));
        fig.addEventListener('pointerleave', () => this.opts.cursor.setLabel('[滚轮 / 拖拽浏览]'));
        fig.addEventListener('click', () => {
          if (!this.dragMoved) this.openZoom(idx);
        });
        this.focusCards.push(fig);
        this.trackEl.appendChild(fig);
      }
    });

    // Trigger kinetic spring bounce on intro typography right as album reveals
    requestAnimationFrame(() => {
      intro.querySelectorAll('.k-reveal').forEach((el) => el.classList.add('is-in'));
    });

    // 3. End Cap: [下一盘磁带]
    const nextAlbum = getAlbumBySlug(a.nextSlug);
    if (nextAlbum) {
      const nextSec = document.createElement('section');
      nextSec.className = 'pj-next';
      nextSec.innerHTML = `
        <div class="pj-next-info">
          <div class="pj-next-label">[下一盘磁带 · NEXT TAPE]</div>
          <a href="${routeToUrl(`/album/${nextAlbum.slug}`)}" class="pj-next-title vhs-link">《${nextAlbum.title}》</a>
        </div>
        <a href="${routeToUrl(`/album/${nextAlbum.slug}`)}" class="pj-next-tape" aria-label="播放下一张专辑 ${nextAlbum.title}">
          <div class="pj-next-cassette" aria-hidden="true"></div>
          <img class="pj-next-cover" alt="${nextAlbum.title} 磁带封面" />
        </a>
      `;

      const coverImg = nextSec.querySelector('.pj-next-cover') as HTMLImageElement;
      renderVhsCoverDataUrl(nextAlbum).then((url) => {
        if (!this.disposed) coverImg.src = url;
      });

      const handleNext = (e: Event) => {
        e.preventDefault();
        if (!this.dragMoved) this.opts.onNavigate(`/album/${nextAlbum.slug}`);
      };
      nextSec.querySelectorAll('a').forEach((link) => link.addEventListener('click', handleNext));

      const tapeEl = nextSec.querySelector('.pj-next-tape') as HTMLElement;
      tapeEl.addEventListener('pointerenter', () => this.opts.cursor.setLabel('[播放下一盘]'));
      tapeEl.addEventListener('pointerleave', () => this.opts.cursor.setLabel('[滚轮 / 拖拽浏览]'));

      this.trackEl.appendChild(nextSec);
    }
  }

  /**
   * Builds the upgraded Audiophile Studio Monitor Console sitting right beside the tracklist:
   * - Top: Brushed-aluminum Revox Reel-to-Reel Deck + Twin Backlit Analog VU Meters + Phosphor Oscilloscope
   * - Middle: Live Synced Scrolling Lyrics Display for the currently playing (or featured) track
   * - Bottom: Tactile Prev / Play-Pause / Next track switcher + interactive seek bar & timecode
   */
  private createHiFiDeckConsoleCard(album: AlbumData, zoomIdx: number): HTMLElement {
    const card = document.createElement('section');
    card.className = 'alb-deck-console';
    card.style.setProperty('--deck-accent', album.accent);

    // Top hardware deck canvas host (defer WebGL init by 560ms so it NEVER stalls NeedleDropTransition mid-flight!)
    const hardwareWrap = document.createElement('div');
    hardwareWrap.className = 'alb-deck-hardware';
    const mountTimer = window.setTimeout(() => {
      if (this.disposed) return;
      const vis = createTapeDeckVisualizer(album, 960, 460);
      this.visualizers.push(vis);
      hardwareWrap.appendChild(vis.canvas);
    }, 560);
    this.deckMountTimers.push(mountTimer);

    hardwareWrap.addEventListener('pointerenter', () =>
      this.opts.cursor.setLabel('[聚焦 3D 发烧开盘机 · FOCUS]')
    );
    hardwareWrap.addEventListener('pointerleave', () =>
      this.opts.cursor.setLabel('[滚轮 / 拖拽浏览]')
    );
    hardwareWrap.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.dragMoved) this.openZoom(zoomIdx);
    });

    // Bottom Authentic Synced LRC Lyrics & Large Tactile Hardware Transport Switcher Deck
    const lower = document.createElement('div');
    lower.className = 'alb-deck-lower';
    lower.innerHTML = `
      <div class="alb-lyrics-panel">
        <div class="alb-lyrics-head">
          <div class="alb-lyrics-meta">
            <span class="alb-lyrics-song"></span>
            <span class="alb-lyrics-credit"></span>
          </div>
          <div class="alb-offset-bar" title="试听片段时间轴校准（支持点击下方任意歌词行同步）">
            <button type="button" class="alb-offset-btn is-on" data-offset="auto">自动对齐</button>
            <button type="button" class="alb-offset-btn" data-offset="0">0:00</button>
            <button type="button" class="alb-offset-btn" data-offset="42">0:42</button>
          </div>
        </div>
        <div class="alb-lyrics-stage" aria-live="polite"></div>
      </div>
      <div class="alb-transport">
        <div class="alb-transport-btns">
          <button type="button" class="alb-ctrl-btn alb-ctrl-step" data-ctrl="prev" aria-label="上一首" title="切换上一首">
            ${ICON_PREV_SVG}<span>上一首</span>
          </button>
          <button type="button" class="alb-ctrl-btn is-primary" data-ctrl="toggle" aria-label="播放或暂停" title="播放 / 暂停">
            ${ICON_PLAY_SVG}
          </button>
          <button type="button" class="alb-ctrl-btn alb-ctrl-step" data-ctrl="next" aria-label="下一首" title="切换下一首">
            <span>下一首</span>${ICON_NEXT_SVG}
          </button>
        </div>
        <div class="alb-seek-wrap" role="slider" aria-label="播放进度">
          <div class="alb-seek-track">
            <div class="alb-seek-fill"><span class="alb-seek-thumb"></span></div>
          </div>
        </div>
        <span class="alb-timecode">00:00 / 00:30</span>
      </div>
    `;

    this.deckTrackTitleEl = lower.querySelector('.alb-lyrics-song');
    this.deckCreditEl = lower.querySelector('.alb-lyrics-credit');
    this.deckLyricsListEl = lower.querySelector('.alb-lyrics-stage');
    this.deckPlayBtn = lower.querySelector<HTMLButtonElement>('[data-ctrl="toggle"]');
    this.deckSeekFillEl = lower.querySelector('.alb-seek-fill');
    this.deckTimeEl = lower.querySelector('.alb-timecode');
    this.deckOffsetBtns = Array.from(lower.querySelectorAll<HTMLButtonElement>('.alb-offset-btn'));

    this.deckOffsetBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const raw = btn.dataset.offset ?? 'auto';
        if (raw === 'auto') {
          const st = audioDeck.getState();
          const curName =
            st.active && st.albumSlug === album.slug
              ? st.trackName
              : this.findFeaturedTrack()?.name ?? album.featuredSong;
          this.lyricPreviewOffset = getDefaultPreviewOffset(album.slug, curName);
        } else {
          this.lyricPreviewOffset = Number(raw);
        }
        this.activeLyricLineIdx = -1;
        this.syncOffsetBtns(raw);
      });
    });

    // Clicking any lyric line anchors live sync right onto that line's authentic timestamp!
    this.deckLyricsListEl?.addEventListener('click', (e) => {
      const lineEl = (e.target as HTMLElement).closest<HTMLElement>('.alb-lyric-line');
      if (!lineEl || !this.currentLyricBlock) return;
      const idx = Number(lineEl.dataset.lidx ?? -1);
      const lineData = this.currentLyricBlock.lines[idx];
      if (lineData && lineData.t !== null) {
        const prog = audioDeck.getPlaybackProgress();
        this.lyricPreviewOffset = Math.max(0, lineData.t - prog.current);
        this.activeLyricLineIdx = -1;
        this.syncOffsetBtns();
      }
    });

    lower.querySelector('[data-ctrl="prev"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      audioDeck.stepTrack(-1, album.slug);
    });

    lower.querySelector('[data-ctrl="next"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      audioDeck.stepTrack(1, album.slug);
    });

    this.deckPlayBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      audioDeck.togglePlayAlbum(album.slug);
    });

    const seekWrap = lower.querySelector('.alb-seek-wrap') as HTMLDivElement;
    seekWrap.addEventListener('click', (e) => {
      e.stopPropagation();
      const rect = seekWrap.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const st = audioDeck.getState();
      if (!st.active) {
        audioDeck.togglePlayAlbum(album.slug);
      }
      audioDeck.seek(ratio);
    });

    // Allow vertical wheel inside lyrics area without hijacking horizontal strip
    const lyricsStageEl = lower.querySelector('.alb-lyrics-stage') as HTMLDivElement;
    lyricsStageEl.addEventListener('wheel', (e) => {
      const canScroll = lyricsStageEl.scrollHeight > lyricsStageEl.clientHeight + 2;
      if (!canScroll) return;
      const atTop = lyricsStageEl.scrollTop <= 0 && e.deltaY < 0;
      const atBot =
        lyricsStageEl.scrollTop + lyricsStageEl.clientHeight >= lyricsStageEl.scrollHeight - 1 &&
        e.deltaY > 0;
      if (!atTop && !atBot) {
        e.stopPropagation();
      }
    });

    // Prevent dragging the horizontal track when interacting with transport buttons/seek bar
    lower.addEventListener('pointerdown', (e) => e.stopPropagation());

    card.appendChild(hardwareWrap);
    card.appendChild(lower);

    // Hydrate initial lyrics for the album's signature song right away
    this.updateDeckLyricsDisplay();
    return card;
  }

  private syncOffsetBtns(activeKey?: string): void {
    this.deckOffsetBtns.forEach((b) => {
      const key = b.dataset.offset ?? '';
      if (activeKey) {
        b.classList.toggle('is-on', key === activeKey);
      } else {
        b.classList.toggle('is-on', key === String(Math.round(this.lyricPreviewOffset)));
      }
    });
  }

  private updateDeckLyricsDisplay(): void {
    if (!this.deckLyricsListEl || !this.deckTrackTitleEl || !this.deckCreditEl) return;

    const album = this.opts.album;
    const st = audioDeck.getState();
    const isPlayingThis = st.active && st.albumSlug === album.slug;
    const featured = this.findFeaturedTrack();
    const displayTrackName = isPlayingThis
      ? st.trackName
      : featured
        ? featured.name
        : album.featuredSong;

    const key = `${album.slug}:${displayTrackName}:${isPlayingThis ? '1' : '0'}`;
    if (this.renderedLyricKey !== key) {
      const trackChanged = !this.renderedLyricKey.startsWith(`${album.slug}:${displayTrackName}:`);
      this.renderedLyricKey = key;
      this.activeLyricLineIdx = -1;

      const block = getTrackLyrics(album, displayTrackName);
      this.currentLyricBlock = block;
      if (trackChanged) {
        this.lyricPreviewOffset = getDefaultPreviewOffset(album.slug, displayTrackName);
        this.syncOffsetBtns('auto');
      }

      const badge = isPlayingThis ? '● 正在播放' : '♪ 官方歌词';
      this.deckTrackTitleEl.textContent = `${badge} · 《${displayTrackName}》`;
      this.deckCreditEl.textContent = block.credit;

      this.deckLyricsListEl.innerHTML = block.lines
        .map(
          (line, i) =>
            `<div class="alb-lyric-line" data-lidx="${i}">${line.text}</div>`
        )
        .join('');
      this.deckLyricsListEl.scrollTop = 0;
    }

    if (this.deckPlayBtn) {
      this.deckPlayBtn.innerHTML = isPlayingThis ? ICON_STOP_SVG : ICON_PLAY_SVG;
      this.deckPlayBtn.classList.toggle('is-playing', isPlayingThis);
    }
  }

  private tickDeckPlaybackUi(): void {
    if (!this.deckLyricsListEl) return;
    const st = audioDeck.getState();
    const isPlayingThis = st.active && st.albumSlug === this.opts.album.slug;

    // When idle, zero out once and skip all per-frame DOM writes inside the SVG-filtered viewport!
    if (!isPlayingThis) {
      if (this.lastDeckProgress !== 0) {
        this.lastDeckProgress = 0;
        if (this.deckSeekFillEl) this.deckSeekFillEl.style.width = '0%';
      }
      if (this.lastDeckTimeStr !== '00:00 / 00:30') {
        this.lastDeckTimeStr = '00:00 / 00:30';
        if (this.deckTimeEl) this.deckTimeEl.textContent = '00:00 / 00:30';
      }
      if (this.activeLyricLineIdx !== 0) {
        const lines = this.deckLyricsListEl.querySelectorAll<HTMLElement>('.alb-lyric-line');
        if (lines.length > 0) {
          this.activeLyricLineIdx = 0;
          lines.forEach((el, i) => {
            el.classList.toggle('is-current', i === 0);
            el.classList.remove('is-past');
          });
        }
      }
      return;
    }

    const prog = audioDeck.getPlaybackProgress();
    const quantizedP = Math.round(prog.progress * 400) / 400;
    if (quantizedP !== this.lastDeckProgress) {
      this.lastDeckProgress = quantizedP;
      if (this.deckSeekFillEl) {
        this.deckSeekFillEl.style.width = `${(quantizedP * 100).toFixed(2)}%`;
      }
    }

    if (this.deckTimeEl) {
      const fmt = (sec: number) => {
        const s = Math.max(0, Math.floor(sec));
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      };
      const timeStr = `${fmt(prog.current)} / ${fmt(prog.duration)}`;
      if (timeStr !== this.lastDeckTimeStr) {
        this.lastDeckTimeStr = timeStr;
        this.deckTimeEl.textContent = timeStr;
      }
    }

    const lines = this.deckLyricsListEl.querySelectorAll<HTMLElement>('.alb-lyric-line');
    if (lines.length > 0 && this.currentLyricBlock) {
      const nextIdx = resolveActiveLyricIndex(
        this.currentLyricBlock,
        prog.current,
        prog.duration,
        this.lyricPreviewOffset
      );
      if (nextIdx !== this.activeLyricLineIdx) {
        this.activeLyricLineIdx = nextIdx;
        lines.forEach((el, i) => {
          el.classList.toggle('is-current', i === nextIdx);
          el.classList.toggle('is-past', i < nextIdx);
        });
        const curEl = lines[nextIdx];
        if (curEl && this.deckLyricsListEl.scrollHeight > this.deckLyricsListEl.clientHeight + 4) {
          const targetTop = Math.max(
            0,
            curEl.offsetTop - this.deckLyricsListEl.clientHeight * 0.40 + curEl.offsetHeight * 0.5
          );
          this.deckLyricsListEl.scrollTo({ top: targetTop, behavior: 'smooth' });
        }
      }
    }
  }

  private createTracklistCard(album: AlbumData): HTMLElement {
    const card = document.createElement('section');
    card.className = 'alb-tracklist';

    card.innerHTML = `
      <div class="alb-tl-head">
        <span class="alb-tl-title">[完整曲目表 · 点击试听官方原声]</span>
        <span class="alb-tl-sub">${album.tracks.length} TRACKS · HI-FI</span>
      </div>
      <div class="alb-tl-list"></div>
      <div class="alb-tl-quote">${album.lyricQuote}</div>
    `;

    const listEl = card.querySelector('.alb-tl-list') as HTMLDivElement;

    // Allow vertical wheel inside tracklist when overflowing without hijacking horizontal track unintentionally
    listEl.addEventListener('wheel', (e) => {
      const canScroll = listEl.scrollHeight > listEl.clientHeight + 2;
      if (!canScroll) return;
      const atTop = listEl.scrollTop <= 0 && e.deltaY < 0;
      const atBot = listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 1 && e.deltaY > 0;
      if (!atTop && !atBot) {
        e.stopPropagation();
      }
    });

    album.tracks.forEach((tr, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'alb-track-row';
      const idxStr = String(i + 1).padStart(2, '0');
      const discPrefix = album.slug === 'jtw' ? (tr.disc === 1 ? '黑·' : '金·') : '';
      // Clean overly verbose parenthetical sponsor tags for sleek single-line display (full title preserved on hover tooltip)
      const displayName = tr.name.replace(/\s*\(Song for Cartier.*$/i, '');
      btn.title = `${discPrefix}${tr.name}`;

      btn.innerHTML = `
        <span class="alb-track-num">${idxStr}</span>
        <span class="alb-track-name">${discPrefix}${displayName}</span>
        <span class="alb-track-tag">${tr.previewUrl ? '原声 ▶' : '音景'}</span>
        <span class="alb-track-dur">${tr.duration}</span>
      `;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        audioDeck.playTrackPreview(album.slug, album.title, tr.name, tr.previewUrl);
      });

      this.trackRowButtons.set(tr.name, btn);
      listEl.appendChild(btn);
    });

    return card;
  }

  private syncAudioUi(active: boolean, albumSlug: string, trackName: string): void {
    const isThisAlbum = active && albumSlug === this.opts.album.slug;
    if (this.heroPlayBtn) {
      this.heroPlayBtn.classList.toggle('is-playing', isThisAlbum);
    }
    this.trackRowButtons.forEach((btn, name) => {
      const isMatch = isThisAlbum && trackName === name;
      btn.classList.toggle('is-active', isMatch);
      const tag = btn.querySelector('.alb-track-tag');
      if (tag) {
        tag.textContent = isMatch ? '播放中 ■' : '原声 ▶';
      }
      if (isMatch && btn.parentElement) {
        const list = btn.parentElement;
        const btnTop = btn.offsetTop;
        const btnBot = btnTop + btn.offsetHeight;
        if (btnTop < list.scrollTop) {
          list.scrollTo({ top: Math.max(0, btnTop - 8), behavior: 'smooth' });
        } else if (btnBot > list.scrollTop + list.clientHeight) {
          list.scrollTo({ top: btnBot - list.clientHeight + 8, behavior: 'smooth' });
        }
      }
    });
    this.updateDeckLyricsDisplay();
  }

  private bindEvents(): void {
    const onWheel = (e: WheelEvent) => {
      if (this.zoomModal || window.innerWidth <= 1024) return;
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      this.targetX = this.clamp(this.targetX + delta * 1.35);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (this.zoomModal || window.innerWidth <= 1024) return;
      if ((e.target as HTMLElement).closest('a, button, .alb-tl-list')) return;
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragLastX = e.clientX;
      this.viewEl.classList.add('is-dragging');
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.dragLastX;
      this.dragLastX = e.clientX;
      if (Math.abs(e.clientX - this.dragStartX) > 6) this.dragMoved = true;
      this.dragInstVel = -dx * 1.45;
      this.targetX = this.clamp(this.targetX + this.dragInstVel);
    };

    const onPointerUp = () => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.viewEl.classList.remove('is-dragging');
      // Carry physical fling momentum cleanly after releasing drag!
      if (Math.abs(this.dragInstVel) > 4) {
        this.targetX = this.clamp(this.targetX + this.dragInstVel * 6.5);
      }
      this.dragInstVel = 0;
      window.setTimeout(() => {
        this.dragMoved = false;
      }, 40);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (this.zoomModal) {
        if (e.key === 'Escape') this.closeZoom();
        else if (e.key === 'ArrowRight') this.stepZoom(1);
        else if (e.key === 'ArrowLeft') this.stepZoom(-1);
        return;
      }
      if (window.innerWidth <= 1024) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.targetX = this.clamp(this.targetX + this.viewEl.clientWidth * 0.55);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.targetX = this.clamp(this.targetX - this.viewEl.clientWidth * 0.55);
      }
    };

    const onProgressClick = (e: MouseEvent) => {
      const rect = this.progressEl.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      this.targetX = ratio * this.maxScroll;
    };

    this.viewEl.addEventListener('wheel', onWheel, { passive: false });
    this.viewEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    this.progressEl.addEventListener('click', onProgressClick);

    this.viewEl.addEventListener('pointerenter', () => {
      if (!this.zoomModal && window.innerWidth > 1024) {
        this.opts.cursor.setLabel('[滚轮 / 拖拽浏览]');
      }
    });
    this.viewEl.addEventListener('pointerleave', () => this.opts.cursor.hide());

    this.cleanupListeners = () => {
      this.viewEl.removeEventListener('wheel', onWheel);
      this.viewEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      this.progressEl.removeEventListener('click', onProgressClick);
    };
  }

  private openZoom(index: number): void {
    this.zoomIndex = index;
    this.opts.cursor.hide();

    const modal = document.createElement('div');
    modal.className = 'pj-zoom';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <button type="button" class="pj-zoom-close vhs-link">关闭 [X]</button>
      <button type="button" class="pj-zoom-arrow is-prev" aria-label="上一张">${ARROW_NEXT_SVG}</button>
      <div class="pj-zoom-stage">
        <div class="pj-zoom-media"></div>
        <div class="pj-zoom-caption"></div>
      </div>
      <button type="button" class="pj-zoom-arrow is-next" aria-label="下一张">${ARROW_NEXT_SVG}</button>
    `;

    modal.querySelector('.pj-zoom-close')?.addEventListener('click', () => this.closeZoom());
    modal.querySelector('.is-prev')?.addEventListener('click', () => this.stepZoom(-1));
    modal.querySelector('.is-next')?.addEventListener('click', () => this.stepZoom(1));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) this.closeZoom();
    });

    this.zoomModal = modal;
    const host = this.root.closest('.vhs') ?? this.root;
    host.appendChild(modal);
    this.renderZoomItem();
  }

  private renderZoomItem(): void {
    if (!this.zoomModal) return;
    this.zoomVis?.destroy();
    this.zoomVis = null;

    const item = this.zoomItems[this.zoomIndex];
    const mediaBox = this.zoomModal.querySelector('.pj-zoom-media') as HTMLDivElement;
    const capBox = this.zoomModal.querySelector('.pj-zoom-caption') as HTMLDivElement;
    mediaBox.innerHTML = '';

    if (item.kind === 'image' && item.src) {
      const img = document.createElement('img');
      img.src = assetUrl(item.src);
      img.alt = item.caption;
      mediaBox.appendChild(img);
    } else if (item.kind === 'deck') {
      this.zoomVis = createTapeDeckVisualizer(this.opts.album, 1200, 580);
      mediaBox.appendChild(this.zoomVis.canvas);
    } else if (item.kind === 'lyric' && item.lyric) {
      mediaBox.appendChild(
        createLyricPosterCanvas(item.lyric, item.song ?? '', this.opts.album.accent, 1080, 760)
      );
    }

    capBox.textContent = `${String(this.zoomIndex + 1).padStart(2, '0')} / ${String(
      this.zoomItems.length
    ).padStart(2, '0')} — ${item.caption}`;
  }

  private stepZoom(delta: number): void {
    const len = this.zoomItems.length;
    this.zoomIndex = ((this.zoomIndex + delta) % len + len) % len;
    this.renderZoomItem();
  }

  private closeZoom(): void {
    this.zoomVis?.destroy();
    this.zoomVis = null;
    this.zoomModal?.remove();
    this.zoomModal = null;
  }

  private measure(): void {
    this.cachedViewW = this.viewEl.clientWidth || 1360;
    this.maxScroll = Math.max(0, this.trackEl.scrollWidth - this.cachedViewW);
    this.cardCenters = this.focusCards.map((c) => c.offsetLeft + c.offsetWidth * 0.5);
    this.copyBlockLefts = this.copyBlocks.map((b) => b.offsetLeft);
    this.targetX = this.clamp(this.targetX);
    this.scrollX = this.clamp(this.scrollX);
  }

  private clamp(x: number): number {
    return Math.max(0, Math.min(this.maxScroll, x));
  }

  private animate = (now: number): void => {
    if (this.disposed || this.paused) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.04, Math.max(0.002, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    if (window.innerWidth > 1024) {
      const prevX = this.scrollX;
      // Frame-rate independent Lenis-grade exponential damping (butter-smooth at 60Hz, 120Hz & 240Hz!)
      const ease = 1 - Math.exp(-10.5 * dt);
      const diff = this.targetX - this.scrollX;
      if (Math.abs(diff) < 0.08) {
        this.scrollX = this.targetX;
      } else {
        this.scrollX = this.clamp(this.scrollX + diff * ease);
      }

      const instVelPxSec = (this.scrollX - prevX) / dt;
      this.smoothVel += (instVelPxSec - this.smoothVel) * (1 - Math.exp(-12 * dt));
      const recess = Math.min(1, Math.abs(this.smoothVel) / 2600);

      // Keep optical CRT filter scale locked at 160 so Chromium caches the GPU filter pipeline
      // permanently (never rebuilding the full-screen SVG filter graph mid-scroll!).
      // Depth recess during rapid panning runs 100% on GPU compositor via trackEl transform scale.
      const recessScale = 1 - recess * 0.024;
      if (Math.abs(this.scrollX - this.lastTrackTx) > 0.04 || recess > 0.008) {
        this.lastTrackTx = this.scrollX;
        this.trackEl.style.transform = `translate3d(${(-this.scrollX).toFixed(2)}px, 0, 0) scale(${recessScale.toFixed(4)})`;

        // 3. Keep cards flat so continuous optical CRT bend curves every edge seamlessly,
        //    zero per-frame layout reads + only updating DOM opacity when it actually changes (> 0.005)
        const viewW = this.cachedViewW;
        const viewCenter = this.scrollX + viewW * 0.5;

        for (let i = 0; i < this.focusCards.length; i++) {
          const card = this.focusCards[i];
          const cardCenter = this.cardCenters[i] ?? 0;
          const absN = Math.min(1.25, Math.abs((cardCenter - viewCenter) / (viewW * 0.72)));
          const nextOp = Math.max(0.74, 1 - absN * 0.2);
          if (Math.abs(nextOp - (this.lastCardOpacities[i] ?? -1)) > 0.005) {
            this.lastCardOpacities[i] = nextOp;
            card.style.opacity = nextOp.toFixed(3);
          }
        }
        const progress = this.maxScroll > 0 ? this.scrollX / this.maxScroll : 0;
        this.progressBar.style.setProperty('--p', progress.toFixed(4));

        // Trigger kinetic spring pop-in once when copy chapters glide into view (ZERO offsetLeft reflow!)
        for (let bi = 0; bi < this.copyBlocks.length; bi++) {
          const block = this.copyBlocks[bi];
          if (block.dataset.revealed) continue;
          const relLeft = (this.copyBlockLefts[bi] ?? 0) - this.scrollX;
          if (relLeft < viewW * 0.88) {
            block.dataset.revealed = 'true';
            block.querySelectorAll('.k-reveal').forEach((el) => el.classList.add('is-in'));
          }
        }
      }
    }

    this.tickDeckPlaybackUi();
  };

  /** Immediately freezes AlbumPage & 3D Revox deck rAF with 0ms GPU teardown cost during return transition */
  public pauseRendering(): void {
    if (this.paused) return;
    this.paused = true;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.deckMountTimers.forEach((id) => window.clearTimeout(id));
    this.deckMountTimers = [];
    this.visualizers.forEach((v) => v.pause());
    this.nineGrids.forEach((g) => g.pause());
    this.zoomVis?.pause();
  }

  public destroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.deckMountTimers.forEach((id) => window.clearTimeout(id));
    this.deckMountTimers = [];
    this.resizeObserver.disconnect();
    this.cleanupListeners();
    this.unsubscribeAudio();
    this.closeZoom();
    this.visualizers.forEach((v) => v.destroy());
    this.nineGrids.forEach((g) => g.destroy());
    this.nineGrids = [];
    this.opts.cursor.hide();
    this.root.remove();
  }
}
