import '@fontsource/noto-serif-sc/400.css';
import '@fontsource/noto-serif-sc/600.css';
import '@fontsource/noto-serif-sc/700.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/silkscreen/400.css';

import './styles/tokens.css';
import './styles/crt.css';
import './styles/chrome.css';
import './styles/pages.css';

import { ALBUMS, getAlbumBySlug } from './data/albums';
import { audioDeck } from './utils/audioDeck';
import { routeToUrl, urlToRoute } from './utils/baseUrl';
import { getGpuProfile } from './utils/gpuTier';
import { createCrtGlassDataUrl } from './utils/crtGlass';
import { mountCrtBendSvgFilters } from './utils/crtBend';
import { ChannelTransition } from './utils/channelTransition';
import { NeedleDropTransition } from './utils/needleDropTransition';
import { CursorCaption } from './utils/cursor';
import { Chrome } from './components/Chrome';
import { HomePage } from './pages/HomePage';
import { AlbumPage } from './pages/AlbumPage';
import { ProfilePage } from './pages/ProfilePage';
import { RadioPage } from './pages/RadioPage';
import { NotFoundPage } from './pages/NotFoundPage';

interface ActivePage {
  destroy: () => void;
}

class KhalilArchiveApp {
  private tvEl: HTMLDivElement;
  private vhsEl: HTMLElement;
  private homeStageEl: HTMLDivElement;
  private stageEl: HTMLDivElement;
  private glassEl: HTMLDivElement;

  private chrome: Chrome;
  private cursor: CursorCaption;
  private channel: ChannelTransition;
  private needleDrop: NeedleDropTransition;

  private cachedHome: HomePage | null = null;
  private activePage: ActivePage | null = null;
  private currentPath = '';
  private lastHomeIndex = 0;
  private initialBootDone = false;
  private isTransitioning = false;

  constructor(root: HTMLElement) {
    this.tvEl = document.createElement('div');
    this.tvEl.className = 'tv';

    this.vhsEl = document.createElement('main');
    this.vhsEl.className = 'vhs';

    // Dedicated persistent host for the warm 3D HomePage vinyl crate (0.5ms wake on return!)
    this.homeStageEl = document.createElement('div');
    this.homeStageEl.className = 'vhs-stage';
    this.homeStageEl.style.display = 'none';

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'vhs-stage';

    const crtOverlay = document.createElement('div');
    crtOverlay.className = 'vhs-crt';
    crtOverlay.setAttribute('aria-hidden', 'true');

    this.glassEl = document.createElement('div');
    this.glassEl.className = 'tv-glass';
    this.glassEl.setAttribute('aria-hidden', 'true');
    const glassUrl = createCrtGlassDataUrl();
    if (glassUrl) {
      this.glassEl.style.backgroundImage = `url("${glassUrl}")`;
    }

    this.vhsEl.appendChild(this.homeStageEl);
    this.vhsEl.appendChild(this.stageEl);
    this.vhsEl.appendChild(crtOverlay);
    this.tvEl.appendChild(this.vhsEl);
    this.tvEl.appendChild(this.glassEl);
    root.appendChild(this.tvEl);
    mountCrtBendSvgFilters(this.vhsEl);

    this.channel = new ChannelTransition(this.vhsEl, this.stageEl);
    this.needleDrop = new NeedleDropTransition(this.vhsEl);
    this.cursor = new CursorCaption(this.vhsEl);
    this.chrome = new Chrome(this.vhsEl, {
      onNavigate: (path) => this.navigate(path),
      getCurrentAlbumSlug: () => {
        if (this.currentPath.startsWith('/album/')) {
          return this.currentPath.slice('/album/'.length);
        }
        return ALBUMS[this.lastHomeIndex]?.slug ?? 'orange-moon';
      },
    });

    window.addEventListener('popstate', () => {
      const target = this.normalizePath(window.location.pathname);
      if (target !== this.currentPath) {
        this.transitionTo(target, false);
      }
    });

    this.boot();
  }

  private normalizePath(raw: string): string {
    return urlToRoute(raw);
  }

  private async boot(): Promise<void> {
    const initialPath = this.normalizePath(window.location.pathname);

    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    let fakeProgress = 0;
    const progressTimer = window.setInterval(() => {
      if (fakeProgress < 0.88) {
        fakeProgress += 0.08;
        this.chrome.setLoaderProgress(fakeProgress);
      }
    }, 50);

    await this.mountRoute(initialPath, (p) => {
      fakeProgress = Math.max(fakeProgress, p);
      this.chrome.setLoaderProgress(fakeProgress);
    });

    window.clearInterval(progressTimer);
    this.chrome.finishLoader();
    this.initialBootDone = true;

    // Default-ON background music: immediately plays (or arms on first gesture) the initial album's flagship track
    const initialSlug = initialPath.startsWith('/album/')
      ? initialPath.slice('/album/'.length)
      : ALBUMS[this.lastHomeIndex]?.slug ?? 'soulboy';
    const initialAlbum = getAlbumBySlug(initialSlug) ?? ALBUMS[0];
    if (initialAlbum && audioDeck.isBgMusicEnabled()) {
      audioDeck.switchToAlbumFeatured(initialAlbum);
    }

    // Pre-compile the 3D PBR turntable shaders during idle time AFTER HomePage's entrance finishes (zero boot hitch!)
    window.setTimeout(() => {
      const idleCb = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
      if (idleCb) {
        idleCb(() => this.needleDrop.prewarm(), { timeout: 1200 });
      } else {
        this.needleDrop.prewarm();
      }
    }, 1850);
  }

  public navigate(path: string): void {
    const normalized = this.normalizePath(path);
    if (normalized === this.currentPath || this.isTransitioning) return;
    this.transitionTo(normalized, true);
  }

  private async transitionTo(path: string, pushHistory: boolean): Promise<void> {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.cursor.hide();

    if (pushHistory) {
      window.history.pushState({}, '', routeToUrl(path));
    }

    const label = this.getChannelLabel(path);
    try {
      if (this.initialBootDone) {
        if (path.startsWith('/album/')) {
          const slug = path.slice('/album/'.length);
          const targetAlbum = getAlbumBySlug(slug);
          if (targetAlbum) {
            const prevHome = this.activePage instanceof HomePage ? this.activePage : null;
            const launchAnchor = prevHome
              ? await prevHome.prepareAndExtractVinyl(slug)
              : undefined;
            await this.needleDrop.play(
              targetAlbum,
              async () => {
                await this.mountRoute(path);
              },
              launchAnchor,
              () => {
                // Pause HomePage's background WebGL loop once turntable scrim is opaque (zero dual-WebGL stall!)
                prevHome?.pauseRendering();
              }
            );
            return;
          }
        }
        if (path === '/' && this.currentPath.startsWith('/album/')) {
          const prevSlug = this.currentPath.slice('/album/'.length);
          const prevIdx = ALBUMS.findIndex((a) => a.slug === prevSlug);
          if (prevIdx >= 0) this.lastHomeIndex = prevIdx;
          const prevAlbum = getAlbumBySlug(prevSlug) ?? ALBUMS[this.lastHomeIndex] ?? ALBUMS[0];
          const prevAlbumPage = this.activePage instanceof AlbumPage ? this.activePage : null;
          let deferredCleanup: ActivePage | null = null;

          await this.needleDrop.playReturn(
            prevAlbum,
            async () => {
              // Defer tearing down AlbumPage's WebGL context until AFTER return transition finishes!
              deferredCleanup = this.activePage && this.activePage !== this.cachedHome ? this.activePage : null;
              this.activePage = null;
              await this.mountRoute(path, undefined, true);
            },
            () => {
              // Freeze AlbumPage & hide its SVG displacement filter the instant curtain hits opacity=1!
              prevAlbumPage?.pauseRendering();
              this.stageEl.style.display = 'none';
            }
          );

          if (this.activePage instanceof HomePage) {
            this.activePage.resumeRendering();
          }
          if (deferredCleanup) {
            const toDestroy: ActivePage = deferredCleanup;
            window.setTimeout(() => {
              toDestroy.destroy();
            }, 850);
          }
          return;
        }
        await this.channel.play(label, async () => {
          await this.mountRoute(path);
        });
      } else {
        await this.mountRoute(path);
      }
    } finally {
      this.isTransitioning = false;
    }
  }

  private getChannelLabel(path: string): string {
    if (path === '/') return 'CH 01 · 专辑档案馆';
    if (path === '/profile') return 'CH 02 · 方大同人物志';
    if (path === '/radio') return 'CH 03 · 灵魂电台';
    if (path.startsWith('/album/')) {
      const slug = path.slice('/album/'.length);
      const alb = getAlbumBySlug(slug);
      return alb ? `PLAY ► ${alb.index} 《${alb.title}》 (${alb.year})` : 'PLAY ► TAPE';
    }
    return 'NO SIGNAL · 404';
  }

  private async mountRoute(
    path: string,
    onProgress?: (p: number) => void,
    startHomePaused = false
  ): Promise<void> {
    // Hibernate HomePage instead of destroying its 30 GPU textures & D3D11 shaders!
    if (this.activePage) {
      if (this.activePage === this.cachedHome) {
        this.cachedHome.hibernate();
      } else {
        this.activePage.destroy();
      }
      this.activePage = null;
    }
    this.stageEl.innerHTML = '';
    this.currentPath = path;

    this.chrome.setActiveRoute(path);

    if (path === '/') {
      document.title = '方大同 · 灵魂磁带档案馆 © 1983–2025';
      this.chrome.setChromeVisibility(false);
      this.stageEl.style.display = 'none';
      this.homeStageEl.style.display = '';

      if (this.cachedHome) {
        this.activePage = this.cachedHome;
        this.cachedHome.wakeFromReturn(this.lastHomeIndex, startHomePaused);
        onProgress?.(1);
        return;
      }

      const home = new HomePage({
        container: this.homeStageEl,
        cursor: this.cursor,
        initialIndex: this.lastHomeIndex,
        fromReturn: this.initialBootDone,
        startPaused: startHomePaused,
        onIndexChange: (idx) => {
          this.lastHomeIndex = idx;
        },
        onSelectAlbum: (slug, idx) => {
          this.lastHomeIndex = idx;
          this.navigate(`/album/${slug}`);
        },
        onProgress,
      });
      this.cachedHome = home;
      this.activePage = home;
      await home.loadAssets();
      return;
    }

    this.homeStageEl.style.display = 'none';
    this.stageEl.style.display = '';

    if (path === '/profile') {
      document.title = '人物志 · 方大同灵魂磁带档案馆';
      this.chrome.setChromeVisibility(false);
      onProgress?.(0.9);
      this.activePage = new ProfilePage({
        container: this.stageEl,
        cursor: this.cursor,
        onNavigate: (next) => this.navigate(next),
      });
      onProgress?.(1);
      return;
    }

    if (path === '/radio') {
      document.title = '灵魂电台 · 方大同灵魂磁带档案馆';
      this.chrome.setChromeVisibility(false);
      onProgress?.(0.9);
      this.activePage = new RadioPage({
        container: this.stageEl,
        cursor: this.cursor,
        onNavigate: (next) => this.navigate(next),
      });
      onProgress?.(1);
      return;
    }

    if (path.startsWith('/album/')) {
      const slug = path.slice('/album/'.length);
      const album = getAlbumBySlug(slug);
      if (album) {
        document.title = `《${album.title}》(${album.year}) — 方大同灵魂磁带档案馆`;
        this.chrome.setChromeVisibility(false);
        onProgress?.(0.9);
        this.activePage = new AlbumPage({
          container: this.stageEl,
          album,
          cursor: this.cursor,
          onNavigate: (next) => this.navigate(next),
        });
        // If background music is ON and user moved into a different album, auto-switch to its flagship track
        if (audioDeck.isBgMusicEnabled() && audioDeck.getState().albumSlug !== album.slug) {
          audioDeck.switchToAlbumFeatured(album);
        }
        onProgress?.(1);
        return;
      }
    }

    document.title = '404 · 方大同灵魂磁带档案馆';
    this.chrome.setChromeVisibility(true);
    onProgress?.(1);
    this.activePage = new NotFoundPage({
      container: this.stageEl,
      onGoBack: () => this.navigate('/'),
    });
  }
}

const mount = document.getElementById('app');
if (mount) {
  new KhalilArchiveApp(mount);
}

// Opt-in live rAF & WebGL telemetry probe (100% dormant unless ?perf=1 is in the URL!)
if (window.location.search.includes('perf=1')) {
  const gpu = getGpuProfile();
  const badge = document.createElement('div');
  badge.setAttribute('data-perf-hud', '1');
  badge.style.cssText = `position:fixed;bottom:8px;left:8px;z-index:99999;background:rgba(0,0,0,0.86);color:${gpu.isSoftware ? '#ff7b72' : '#9ef5a8'};font:11px/1.35 monospace;padding:4px 8px;pointer-events:none;border:1px solid ${gpu.isSoftware ? 'rgba(255,123,114,0.55)' : 'rgba(158,245,168,0.35)'};`;
  const rendererStr = gpu.renderer;
  document.body.appendChild(badge);
  const deltas: number[] = [];
  let lastT = performance.now();
  let lastPaint = lastT;
  const probeTick = (now: number) => {
    const dt = now - lastT;
    lastT = now;
    if (dt > 0 && dt < 2000) {
      deltas.push(dt);
      if (deltas.length > 90) deltas.shift();
    }
    if (now - lastPaint >= 250 && deltas.length >= 5) {
      lastPaint = now;
      const sorted = [...deltas].sort((a, b) => a - b);
      const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
      const p50 = sorted[Math.floor(sorted.length * 0.5)];
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      const max = sorted[sorted.length - 1];
      const jank = deltas.filter((d) => d > 33.4).length;
      const fps = Math.round(1000 / Math.max(1, avg));
      const payload = {
        path: window.location.pathname,
        fps,
        p50Ms: Number(p50.toFixed(1)),
        p95Ms: Number(p95.toFixed(1)),
        maxMs: Number(max.toFixed(1)),
        jank33: jank,
        samples: deltas.length,
        sw: gpu.isSoftware,
        gl: rendererStr,
      };
      badge.dataset.perfJson = JSON.stringify(payload);
      badge.textContent = `${gpu.isSoftware ? '⚠️CPU软渲染 ' : ''}FPS:${fps} p50:${payload.p50Ms}ms p95:${payload.p95Ms}ms max:${payload.maxMs}ms jank:${jank} | ${rendererStr}`;
    }
    requestAnimationFrame(probeTick);
  };
  requestAnimationFrame(probeTick);
}
