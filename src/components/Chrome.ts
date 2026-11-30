import { LOGO_RULE_SVG, SOUL_BANDS_SVG, SOUL_LOGO_SVG } from '../utils/svgBrand';
import { routeToUrl } from '../utils/baseUrl';
import { audioDeck } from '../utils/audioDeck';
import { ALBUMS, getAlbumBySlug } from '../data/albums';
import {
  getDefaultPreviewOffset,
  getTrackLyrics,
  resolveActiveLyricIndex,
  type TrackLyricBlock,
} from '../data/lyrics';

const NP_PREV_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="4" y="5" width="2.6" height="14" rx="0.8"/><path d="M19.2 5.6L9.4 12l9.8 6.4V5.6z"/></svg>`;
const NP_STOP_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.6"/></svg>`;
const NP_NEXT_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="17.4" y="5" width="2.6" height="14" rx="0.8"/><path d="M4.8 5.6L14.6 12l-9.8 6.4V5.6z"/></svg>`;

export interface ChromeCallbacks {
  onNavigate: (path: string) => void;
  getCurrentAlbumSlug: () => string;
}

interface TributeEntry {
  text: string;
  author: string;
  date: string;
}

const DEFAULT_TRIBUTES: TributeEntry[] = [
  {
    text: '「上一次看才二十三，时间等不了人。谢谢你陪我走过无数戴着耳机听歌的夜晚。」',
    author: '台北 · 凌晨听《橙月》的人',
    date: '2025.03',
  },
  {
    text: '「从《春风吹》到《梦想家》，华语乐坛再也没有第二个这样温柔克制的 Soulboy。」',
    author: '上海 · 黑胶收藏者',
    date: '2025.03',
  },
  {
    text: '「你去了另一个星球继续弹琴写歌，而每当我们按下播放键，你永远都在。」',
    author: '香港 · 赋音乐乐迷',
    date: '2025.03',
  },
];

const STORAGE_KEY = 'khalil_archive_tributes_v1';

export class Chrome {
  private header: HTMLElement;
  private footer: HTMLElement;
  private loader: HTMLDivElement;
  private loaderCount: HTMLSpanElement;
  private loaderBar: HTMLDivElement;
  private toast: HTMLDivElement;
  private nowPill: HTMLDivElement;
  private npTitleEl: HTMLSpanElement;
  private npLyricEl: HTMLDivElement;
  private npBarEl: HTMLDivElement;
  private npCachedBlock: TrackLyricBlock | null = null;
  private npPreviewOffset = 30;
  private npCachedKey = '';
  private npLastLineIdx = -1;
  private tributeModal: HTMLDivElement;
  private tributeListEl: HTMLDivElement;
  private counterEl: HTMLSpanElement;
  private clockEl: HTMLSpanElement;
  private bwBtn: HTMLButtonElement;
  private audioBtn: HTMLButtonElement;
  private vuBars: HTMLElement[] = [];
  private navLinks: Map<string, HTMLAnchorElement> = new Map();

  private startTime = Date.now();
  private timerId = 0;
  private vuRafId = 0;
  private vuWasActive = false;
  private toastTimer = 0;
  private isBw = false;
  private tributes: TributeEntry[] = [];

  constructor(vhsContainer: HTMLElement, private callbacks: ChromeCallbacks) {
    this.tributes = this.loadTributes();

    // Persistent Chinese VCR Header with Kinetic Roll-Bounce Hover Typography
    const roll = (label: string) =>
      `<span class="roll-clip"><span class="roll-track"><span>${label}</span><span aria-hidden="true">${label}</span></span></span>`;

    this.header = document.createElement('header');
    this.header.className = 'vhs-head';
    this.header.innerHTML = `
      <a href="${routeToUrl('/')}" class="vhs-home vhs-link" data-route="/">${roll('首页')}</a>
      <span class="vhs-counter" aria-label="磁带走带时间码">00:00:00</span>
      <a href="${routeToUrl('/')}" class="vhs-logo" data-route="/" aria-label="方大同 灵魂磁带档案馆">
        <span class="vhs-logo-full">${SOUL_LOGO_SVG}</span>
        <span class="vhs-logo-bands">${SOUL_BANDS_SVG}</span>
        <span class="vhs-logo-rule">${LOGO_RULE_SVG}</span>
        <span class="vhs-logo-meta"><span>SOUL</span><span>1983–2025</span></span>
      </a>
      <nav class="vhs-nav" aria-label="主导航">
        <a href="${routeToUrl('/profile')}" class="vhs-link" data-route="/profile">${roll('人物志')}</a>
        <a href="${routeToUrl('/radio')}" class="vhs-link vhs-nav-nw" data-route="/radio">${roll('灵魂电台')}</a>
        <button type="button" class="vhs-link" data-tribute="open">${roll('致敬寄语')}</button>
      </nav>
    `;

    // Floating Now-Playing Lyrics & Track Switcher Dock (persists across all pages!)
    this.nowPill = document.createElement('div');
    this.nowPill.className = 'vhs-now-playing-pill';
    this.nowPill.setAttribute('role', 'region');
    this.nowPill.setAttribute('aria-label', '正在播放与实时歌词');
    this.nowPill.innerHTML = `
      <div class="vhs-np-top">
        <span class="vhs-now-dot" aria-hidden="true"></span>
        <span class="vhs-np-title"></span>
        <span class="vhs-np-sep" aria-hidden="true">·</span>
        <div class="vhs-np-lyric" aria-live="polite"></div>
        <div class="vhs-np-controls">
          <button type="button" class="vhs-np-btn" data-np="prev" aria-label="上一首" title="上一首">${NP_PREV_SVG}</button>
          <button type="button" class="vhs-np-btn" data-np="stop" aria-label="停止播放" title="停止播放">${NP_STOP_SVG}</button>
          <button type="button" class="vhs-np-btn" data-np="next" aria-label="下一首" title="下一首">${NP_NEXT_SVG}</button>
        </div>
      </div>
      <div class="vhs-np-progress"><div class="vhs-np-bar"></div></div>
    `;
    this.npTitleEl = this.nowPill.querySelector('.vhs-np-title') as HTMLSpanElement;
    this.npLyricEl = this.nowPill.querySelector('.vhs-np-lyric') as HTMLDivElement;
    this.npBarEl = this.nowPill.querySelector('.vhs-np-bar') as HTMLDivElement;

    this.nowPill.querySelector('[data-np="prev"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      audioDeck.stepTrack(-1, this.callbacks.getCurrentAlbumSlug());
    });
    this.nowPill.querySelector('[data-np="next"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      audioDeck.stepTrack(1, this.callbacks.getCurrentAlbumSlug());
    });
    this.nowPill.querySelector('[data-np="stop"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      audioDeck.stop();
      this.showToast('已暂停磁带播放');
    });

    // Persistent Footer
    this.footer = document.createElement('footer');
    this.footer.className = 'vhs-foot';
    this.footer.innerHTML = `
      <span class="vhs-clock" aria-label="香港与北京时间"></span>
      <div class="vhs-controls-left">
        <button type="button" class="vhs-bw vhs-link" aria-pressed="false">黑白 [关]</button>
        <button type="button" class="vhs-audio-btn vhs-link" aria-pressed="false">
          <span class="vhs-audio-label">音景 [关]</span>
          <span class="vhs-vu" aria-hidden="true"><span></span><span></span><span></span><span></span></span>
        </button>
      </div>
      <div class="vhs-controls-right">
        <span class="vhs-source">音源: 模拟磁带</span>
        <button type="button" class="vhs-link" data-tribute="open">纪念册</button>
      </div>
    `;

    this.toast = document.createElement('div');
    this.toast.className = 'vhs-toast';
    this.toast.setAttribute('role', 'status');
    this.toast.setAttribute('aria-live', 'polite');

    // Tribute Guestbook Overlay
    this.tributeModal = document.createElement('div');
    this.tributeModal.className = 'tribute-modal';
    this.tributeModal.setAttribute('role', 'dialog');
    this.tributeModal.setAttribute('aria-modal', 'true');
    this.tributeModal.innerHTML = `
      <div class="tribute-card">
        <div class="tribute-head">
          <h2 class="tribute-title">给大同的磁带留言</h2>
          <button type="button" class="vhs-link" data-tribute="close">关闭 [X]</button>
        </div>
        <div class="tribute-list"></div>
        <form class="tribute-form">
          <input class="tribute-input" type="text" maxlength="120" placeholder="写下一句你想对大同说的话，或一首最爱听的歌..." />
          <button type="submit" class="tribute-submit">刻录寄语</button>
        </form>
      </div>
    `;
    this.tributeListEl = this.tributeModal.querySelector('.tribute-list') as HTMLDivElement;
    this.renderTributes();

    const form = this.tributeModal.querySelector('.tribute-form') as HTMLFormElement;
    const input = this.tributeModal.querySelector('.tribute-input') as HTMLInputElement;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      const now = new Date();
      const entry: TributeEntry = {
        text: `「${val.replace(/^[「『"']|[」』"']$/g, '')}」`,
        author: '此时此刻的听众',
        date: `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`,
      };
      this.tributes.unshift(entry);
      this.saveTributes();
      this.renderTributes();
      input.value = '';
      this.showToast('已将你的寄语刻录进本地纪念磁带');
    });

    this.tributeModal.addEventListener('click', (e) => {
      if (e.target === this.tributeModal) this.closeTribute();
    });
    this.tributeModal.querySelector('[data-tribute="close"]')?.addEventListener('click', () => {
      this.closeTribute();
    });

    // Preloader
    this.loader = document.createElement('div');
    this.loader.className = 'vhs-loader';
    this.loader.innerHTML = `
      <div class="vhs-loader-top">
        <span>正在装入方大同灵魂磁带档案 · LOADING TAPE</span>
        <span class="vhs-loader-count">0</span>
      </div>
      <div class="vhs-loader-bar" style="--p: 0">
        <div class="vhs-loader-ticks"></div>
        <div class="vhs-loader-dashes"></div>
      </div>
    `;

    this.counterEl = this.header.querySelector('.vhs-counter') as HTMLSpanElement;
    this.clockEl = this.footer.querySelector('.vhs-clock') as HTMLSpanElement;
    this.bwBtn = this.footer.querySelector('.vhs-bw') as HTMLButtonElement;
    this.audioBtn = this.footer.querySelector('.vhs-audio-btn') as HTMLButtonElement;
    this.vuBars = Array.from(this.footer.querySelectorAll('.vhs-vu span'));
    this.loaderCount = this.loader.querySelector('.vhs-loader-count') as HTMLSpanElement;
    this.loaderBar = this.loader.querySelector('.vhs-loader-bar') as HTMLDivElement;

    this.header.querySelectorAll<HTMLAnchorElement>('a[data-route]').forEach((a) => {
      const route = a.dataset.route!;
      if (!a.classList.contains('vhs-logo')) {
        this.navLinks.set(route, a);
      }
      a.addEventListener('click', (e) => {
        e.preventDefault();
        this.callbacks.onNavigate(route);
      });
    });

    [this.header, this.footer].forEach((bar) => {
      bar.querySelectorAll('[data-tribute="open"]').forEach((btn) => {
        btn.addEventListener('click', () => this.openTribute());
      });
    });

    this.bwBtn.addEventListener('click', () => {
      this.isBw = !this.isBw;
      document.documentElement.classList.toggle('bw', this.isBw);
      this.bwBtn.setAttribute('aria-pressed', String(this.isBw));
      this.bwBtn.textContent = this.isBw ? '黑白 [开]' : '黑白 [关]';
    });

    this.audioBtn.addEventListener('click', () => {
      const slug = this.callbacks.getCurrentAlbumSlug();
      const alb = ALBUMS.find((a) => a.slug === slug) ?? ALBUMS[3];
      audioDeck.toggleAmbient(alb.slug, alb.title);
    });

    audioDeck.subscribe((st) => {
      const labelEl = this.audioBtn.querySelector('.vhs-audio-label') as HTMLSpanElement;
      this.audioBtn.setAttribute('aria-pressed', String(st.active));
      labelEl.textContent = st.active ? '音景 [开]' : '音景 [关]';

      if (st.active) {
        const alb = getAlbumBySlug(st.albumSlug) ?? ALBUMS[0];
        const tag = st.mode === 'preview' ? `《${st.trackName}》 · ${alb.title}` : `RHODES · ${st.trackName}`;
        this.npTitleEl.textContent = tag;
        const lyricKey = `${alb.slug}:${st.trackName}`;
        if (this.npCachedKey !== lyricKey) {
          this.npCachedKey = lyricKey;
          this.npLastLineIdx = -1;
          this.npCachedBlock = getTrackLyrics(alb, st.trackName);
          this.npPreviewOffset = getDefaultPreviewOffset(alb.slug, st.trackName);
          const idx0 = resolveActiveLyricIndex(this.npCachedBlock, 0, 30, this.npPreviewOffset);
          this.npLyricEl.textContent = this.npCachedBlock.lines[idx0]?.text ?? alb.lyricQuote;
        }
        this.nowPill.classList.add('is-show');
      } else {
        this.nowPill.classList.remove('is-show');
        this.npBarEl.style.transform = 'scaleX(0)';
      }
    });

    vhsContainer.appendChild(this.header);
    vhsContainer.appendChild(this.nowPill);
    vhsContainer.appendChild(this.footer);
    vhsContainer.appendChild(this.toast);
    vhsContainer.appendChild(this.tributeModal);
    vhsContainer.appendChild(this.loader);

    this.updateTimers();
    this.timerId = window.setInterval(() => this.updateTimers(), 1000);
    this.animateVu();
  }

  private loadTributes(): TributeEntry[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [...DEFAULT_TRIBUTES];
  }

  private saveTributes(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.tributes.slice(0, 30)));
    } catch {
      // ignore storage errors
    }
  }

  private renderTributes(): void {
    this.tributeListEl.innerHTML = this.tributes
      .map(
        (t) => `
        <div class="tribute-item">
          <div class="tribute-item-text">${escapeHtml(t.text)}</div>
          <div class="tribute-item-meta"><span>${escapeHtml(t.author)}</span><span>${escapeHtml(t.date)}</span></div>
        </div>
      `
      )
      .join('');
  }

  public openTribute(): void {
    this.tributeModal.classList.add('is-open');
  }

  public closeTribute(): void {
    this.tributeModal.classList.remove('is-open');
  }

  public setActiveRoute(path: string): void {
    this.navLinks.forEach((a, route) => {
      if (route === path) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  public setChromeVisibility(isNotFound: boolean): void {
    this.header.style.opacity = isNotFound ? '0' : '1';
    this.header.style.pointerEvents = isNotFound ? 'none' : '';
    this.footer.style.opacity = isNotFound ? '0' : '1';
    this.footer.style.pointerEvents = isNotFound ? 'none' : '';
  }

  public setLoaderProgress(p: number): void {
    const clamped = Math.max(0, Math.min(1, p));
    this.loaderCount.textContent = String(Math.round(clamped * 100));
    this.loaderBar.style.setProperty('--p', clamped.toFixed(4));
  }

  public finishLoader(): void {
    this.setLoaderProgress(1);
    window.setTimeout(() => {
      this.loader.classList.add('is-done');
      document.documentElement.classList.add('is-ready');
    }, 220);
  }

  public showToast(msg: string): void {
    this.toast.textContent = msg;
    this.toast.classList.add('is-show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast.classList.remove('is-show');
    }, 2400);
  }

  private updateTimers(): void {
    const sec = Math.floor((Date.now() - this.startTime) / 1000);
    const hh = String(Math.floor(sec / 3600)).padStart(2, '0');
    const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    this.counterEl.textContent = `${hh}:${mm}:${ss}`;

    try {
      const formatted = new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Hong_Kong',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date());
      this.clockEl.textContent = window.innerWidth <= 700 ? formatted : `${formatted} HKT`;
    } catch {
      this.clockEl.textContent = '21:45 HKT';
    }
  }

  private animateVu = (): void => {
    this.vuRafId = requestAnimationFrame(this.animateVu);
    const st = audioDeck.getState();

    // Zero DOM writes when audio is idle (eliminates constant global layout/style churn!)
    if (!st.active) {
      if (this.vuWasActive) {
        this.vuWasActive = false;
        this.vuBars.forEach((bar) => {
          bar.style.transform = 'scaleY(0.24)';
        });
      }
      return;
    }

    this.vuWasActive = true;
    const levels = audioDeck.getEnergyLevels(4);
    this.vuBars.forEach((bar, i) => {
      const sy = 0.24 + levels[i] * 0.76;
      bar.style.transform = `scaleY(${sy.toFixed(3)})`;
    });

    const prog = audioDeck.getPlaybackProgress();
    this.npBarEl.style.transform = `scaleX(${prog.progress.toFixed(4)})`;
    if (this.npCachedBlock && this.npCachedBlock.lines.length > 0) {
      const idx = resolveActiveLyricIndex(
        this.npCachedBlock,
        prog.current,
        prog.duration,
        this.npPreviewOffset
      );
      if (idx !== this.npLastLineIdx) {
        this.npLastLineIdx = idx;
        this.npLyricEl.textContent = this.npCachedBlock.lines[idx]?.text ?? '';
      }
    }
  };

  public destroy(): void {
    window.clearInterval(this.timerId);
    window.clearTimeout(this.toastTimer);
    cancelAnimationFrame(this.vuRafId);
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
