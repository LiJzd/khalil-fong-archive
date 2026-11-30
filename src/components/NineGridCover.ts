import type { AlbumData } from '../data/albums';
import { assetUrl } from '../utils/baseUrl';
import { audioDeck } from '../utils/audioDeck';
import type { CursorCaption } from '../utils/cursor';

interface GridTileMeta {
  index: number;
  row: number;
  col: number;
  tileSrc: string;
  tag: string;
  trackKey: string;
  songTitle: string;
  lyric: string;
}

/**
 * 9 pixel-exact slices of《回到未来 Back to Wonderland》(2012) along its original 3x3 white grid seams.
 * Every back-side lyric is 100% verbatim from realLyrics.json.
 */
const BTW_TILES: GridTileMeta[] = [
  {
    index: 0,
    row: 0,
    col: 0,
    tileSrc: '/albums/btw-grid/tile-0.jpg',
    tag: '卷发左隅',
    trackKey: 'Can You Feel the Music',
    songTitle: 'Can You Feel the Music',
    lyric: '感受这律动\n拍子里每一刻在陶醉',
  },
  {
    index: 1,
    row: 0,
    col: 1,
    tileSrc: '/albums/btw-grid/tile-1.jpg',
    tag: '顶光卷发',
    trackKey: '愛立刻',
    songTitle: '爱立刻',
    lyric: '我的爱立刻 要证明是你的\n不需等待臆测',
  },
  {
    index: 2,
    row: 0,
    col: 2,
    tileSrc: '/albums/btw-grid/tile-2.jpg',
    tag: '光影留白',
    trackKey: 'I Want You Back',
    songTitle: 'I Want You Back',
    lyric: '不要沉默 做些什么\n别让当初喜欢变成习惯',
  },
  {
    index: 3,
    row: 1,
    col: 0,
    tileSrc: '/albums/btw-grid/tile-3.jpg',
    tag: '回到未来',
    trackKey: '關於愛的定義',
    songTitle: '关于爱的定义',
    lyric: '有时候转一个弯的幸福\n才是最真的幸福',
  },
  {
    index: 4,
    row: 1,
    col: 1,
    tileSrc: '/albums/btw-grid/tile-4.jpg',
    tag: '黑框眼镜',
    trackKey: '千紙鶴',
    songTitle: '千纸鹤',
    lyric: '千纸鹤 故事还温热\n随性的 我们唱起歌',
  },
  {
    index: 5,
    row: 1,
    col: 2,
    tileSrc: '/albums/btw-grid/tile-5.jpg',
    tag: '侧颜轮廓',
    trackKey: '麥恩莉',
    songTitle: '麦恩莉',
    lyric: '感谢你的出现\n你是下雨时的屋檐',
  },
  {
    index: 6,
    row: 2,
    col: 0,
    tileSrc: '/albums/btw-grid/tile-6.jpg',
    tag: '复古西装',
    trackKey: '你就是',
    songTitle: '你就是',
    lyric: '你与我之间的关系\n像银河系的轨迹',
  },
  {
    index: 7,
    row: 2,
    col: 1,
    tileSrc: '/albums/btw-grid/tile-7.jpg',
    tag: '墨绿领结',
    trackKey: 'BB88',
    songTitle: 'BB88',
    lyric: '我走一步你就翻脸\n最会装酷多么爱演',
  },
  {
    index: 8,
    row: 2,
    col: 2,
    tileSrc: '/albums/btw-grid/tile-8.jpg',
    tag: '松石衣领',
    trackKey: '媽媽說',
    songTitle: '妈妈说',
    lyric: '妈妈说 生活别太执着\n也要学会知足',
  },
];

interface TileSpring {
  el: HTMLDivElement;
  floatEl: HTMLDivElement;
  sheenEl: HTMLDivElement;
  playBtn: HTMLButtonElement;
  meta: GridTileMeta;
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  ry: number;
  scale: number;
  sheenO: number;
  phase: number;
  flipped: boolean;
}

export interface NineGridCoverOptions {
  album: AlbumData;
  caption: string;
  cursor: CursorCaption;
  isDragMoved: () => boolean;
  onOpenZoom: () => void;
}

export interface NineGridCoverHandle {
  element: HTMLElement;
  pause: () => void;
  resume: () => void;
  destroy: () => void;
}

/**
 * Interactive 3x3 True-Sliced Floating Tile Cover for《回到未来 Back to Wonderland》.
 * - Real 9 independent cropped image slabs along the original white seams
 * - Continuous 60fps spring-damped independent floating, magnetic cursor tilt & neighbor repulsion ripple
 * - Click any tile to flip 180deg in 3D and reveal a verbatim track card with direct preview playback
 * - Supports scatter / regroup / flip-all / zoom controls
 */
export function createNineGridCover(opts: NineGridCoverOptions): NineGridCoverHandle {
  const fig = document.createElement('figure');
  fig.className = 'pj-shot is-ninegrid';
  fig.style.aspectRatio = '1000 / 928';
  fig.setAttribute('aria-label', opts.caption);

  // Separate 2D backing mat outside preserve-3d so it NEVER intersects/z-fights tilted 3D tiles!
  const seamMat = document.createElement('div');
  seamMat.className = 'ng-seam-mat';
  seamMat.setAttribute('aria-hidden', 'true');

  const board = document.createElement('div');
  board.className = 'ng-board';

  const tiles: TileSpring[] = [];
  let hoveredIdx = -1;
  let localNx = 0; // -1..1 within hovered tile
  let localNy = 0;
  let scattered = false;
  let paused = false;
  let disposed = false;
  let rafId = 0;
  let lastMs = performance.now();
  let hoveredRect: DOMRect | null = null;

  const findTrack = (trackKey: string) =>
    opts.album.tracks.find((t) => t.name === trackKey || t.name.includes(trackKey));

  const updateToolbarState = () => {
    const anyFlipped = tiles.some((t) => t.flipped);
    const active = hoveredIdx >= 0 || anyFlipped || scattered;
    flipAllBtn.textContent = anyFlipped ? '复位' : '全翻';
    scatterBtn.textContent = scattered ? '合拢' : '散开';
    scatterBtn.classList.toggle('is-on', scattered);
    board.classList.toggle('is-scattered', scattered);
    board.classList.toggle('is-active', active);
    seamMat.classList.toggle('is-hidden', active);
  };

  BTW_TILES.forEach((meta, idx) => {
    const tileEl = document.createElement('div');
    tileEl.className = 'ng-tile';
    tileEl.dataset.idx = String(idx);
    tileEl.setAttribute('role', 'button');
    tileEl.setAttribute('tabindex', '0');
    tileEl.setAttribute('aria-label', `九宫格第 ${idx + 1} 块 · ${meta.tag} · 点击翻面查看《${meta.songTitle}》`);

    const numStr = String(idx + 1).padStart(2, '0');
    const lyricHtml = meta.lyric
      .split('\n')
      .map((line) => `<span>${line}</span>`)
      .join('');

    tileEl.innerHTML = `
      <div class="ng-tile-float">
        <div class="ng-tile-flipper">
          <div class="ng-face ng-face-front">
            <img src="${assetUrl(meta.tileSrc)}" alt="${opts.caption} 分块 ${numStr}" draggable="false" />
            <div class="ng-sheen" aria-hidden="true"></div>
            <span class="ng-tile-idx" aria-hidden="true">${numStr}</span>
          </div>
          <div class="ng-face ng-face-back">
            <div class="ng-back-top">
              <span class="ng-back-num">${numStr}/09</span>
              <span class="ng-back-tag">${meta.tag}</span>
            </div>
            <div class="ng-back-song">《${meta.songTitle}》</div>
            <div class="ng-back-lyric">${lyricHtml}</div>
            <button type="button" class="ng-back-play" data-track="${meta.trackKey}">▶ 试听</button>
          </div>
        </div>
      </div>
    `;

    const floatEl = tileEl.querySelector('.ng-tile-float') as HTMLDivElement;
    const sheenEl = tileEl.querySelector('.ng-sheen') as HTMLDivElement;
    const playBtn = tileEl.querySelector('.ng-back-play') as HTMLButtonElement;

    const spring: TileSpring = {
      el: tileEl,
      floatEl,
      sheenEl,
      playBtn,
      meta,
      tx: 0,
      ty: 0,
      tz: 0,
      rx: 0,
      ry: 0,
      scale: 1,
      sheenO: 0,
      phase: idx * 0.87 + meta.row * 0.55,
      flipped: false,
    };

    const toggleFlip = () => {
      spring.flipped = !spring.flipped;
      tileEl.classList.toggle('is-flipped', spring.flipped);
      updateToolbarState();
    };

    tileEl.addEventListener('pointerenter', () => {
      hoveredIdx = idx;
      hoveredRect = tileEl.getBoundingClientRect();
      tileEl.classList.add('is-hovered');
      updateToolbarState();
      opts.cursor.setLabel(spring.flipped ? `[第 ${numStr} 块 · 点击翻回]` : `[九宫格 ${numStr}/09 · 点击翻面]`);
    });

    tileEl.addEventListener('pointermove', (e) => {
      if (hoveredIdx !== idx) return;
      const rect = hoveredRect ?? tileEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
        const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
        localNx = nx;
        localNy = ny;
        const gx = ((nx + 1) * 50).toFixed(1);
        const gy = ((ny + 1) * 50).toFixed(1);
        sheenEl.style.background = `radial-gradient(circle at ${gx}% ${gy}%, rgba(255, 252, 240, 0.34), rgba(89, 199, 191, 0.1) 42%, transparent 72%)`;
      }
    });

    tileEl.addEventListener('pointerleave', () => {
      if (hoveredIdx === idx) {
        hoveredIdx = -1;
        hoveredRect = null;
        localNx = 0;
        localNy = 0;
      }
      tileEl.classList.remove('is-hovered');
      updateToolbarState();
    });

    tileEl.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.ng-back-play')) return;
      if (opts.isDragMoved()) return;
      e.stopPropagation();
      toggleFlip();
      opts.cursor.setLabel(spring.flipped ? `[第 ${numStr} 块 · 点击翻回]` : `[九宫格 ${numStr}/09 · 点击翻面]`);
    });

    tileEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleFlip();
      }
    });

    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tr = findTrack(meta.trackKey);
      if (tr) {
        audioDeck.playTrackPreview(opts.album.slug, opts.album.title, tr.name, tr.previewUrl);
      }
    });

    tiles.push(spring);
    board.appendChild(tileEl);
  });

  board.addEventListener('pointerleave', () => {
    hoveredIdx = -1;
    hoveredRect = null;
    localNx = 0;
    localNy = 0;
    tiles.forEach((t) => t.el.classList.remove('is-hovered'));
    updateToolbarState();
    opts.cursor.setLabel('[滚轮 / 拖拽浏览]');
  });

  // Minimal floating toolbar right along the lower edge
  const bar = document.createElement('div');
  bar.className = 'ng-bar';
  bar.innerHTML = `
    <span class="ng-bar-title">《回到未来》 · 九宫格独立浮块</span>
    <div class="ng-bar-actions">
      <button type="button" class="ng-bar-btn" data-ng="scatter">散开</button>
      <button type="button" class="ng-bar-btn" data-ng="flip-all">全翻</button>
      <button type="button" class="ng-bar-btn" data-ng="zoom">大图</button>
    </div>
  `;

  const scatterBtn = bar.querySelector('[data-ng="scatter"]') as HTMLButtonElement;
  const flipAllBtn = bar.querySelector('[data-ng="flip-all"]') as HTMLButtonElement;
  const zoomBtn = bar.querySelector('[data-ng="zoom"]') as HTMLButtonElement;

  scatterBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    scattered = !scattered;
    updateToolbarState();
  });

  flipAllBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const anyFlipped = tiles.some((t) => t.flipped);
    const nextState = !anyFlipped;
    tiles.forEach((t, i) => {
      window.setTimeout(() => {
        if (disposed) return;
        t.flipped = nextState;
        t.el.classList.toggle('is-flipped', nextState);
        if (i === tiles.length - 1) updateToolbarState();
      }, i * 42);
    });
  });

  zoomBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    opts.onOpenZoom();
  });

  bar.addEventListener('pointerenter', () => opts.cursor.setLabel('[九宫格控制]'));
  bar.addEventListener('pointerleave', () => opts.cursor.setLabel('[滚轮 / 拖拽浏览]'));

  fig.appendChild(seamMat);
  fig.appendChild(board);
  fig.appendChild(bar);

  const syncPlayButtons = (active: boolean, albumSlug: string, trackName: string) => {
    const isThisAlbum = active && albumSlug === opts.album.slug;
    tiles.forEach((t) => {
      const playing = isThisAlbum && (trackName === t.meta.trackKey || trackName.includes(t.meta.trackKey));
      t.playBtn.classList.toggle('is-playing', playing);
      t.playBtn.textContent = playing ? '■ 播放中' : '▶ 试听';
    });
  };

  const unsubscribeAudio = audioDeck.subscribe((st) => {
    syncPlayButtons(st.active, st.albumSlug, st.trackName);
  });

  // Smooth 60fps spring-damped animation loop (independent breathing + hover lift + neighbor repulsion)
  const tick = (now: number) => {
    if (disposed || paused) return;
    rafId = requestAnimationFrame(tick);

    const dt = Math.min(0.04, Math.max(0.002, (now - lastMs) / 1000));
    lastMs = now;
    const tSec = now * 0.001;

    const activeMeta = hoveredIdx >= 0 ? BTW_TILES[hoveredIdx] : null;
    const smoothHover = 1 - Math.exp(-13.5 * dt);
    const smoothCalm = 1 - Math.exp(-8.5 * dt);

    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const { row, col } = tile.meta;

      // Subtle staggered autonomous float (always positive Z so tiles never clip behind backdrop)
      const breathAmp = scattered ? 4.2 : 1.4;
      const breathTilt = scattered ? 2.2 : 0.45;
      const breathX = Math.cos(tSec * 0.85 + tile.phase) * (scattered ? 2.4 : 0.55);
      const breathY = Math.sin(tSec * 1.15 + tile.phase) * breathAmp;
      const breathZ = (Math.sin(tSec * 0.95 + tile.phase * 1.3) * 0.5 + 0.5) * (scattered ? 18 : 5) + 2;
      const breathRx = Math.sin(tSec * 0.78 + tile.phase) * breathTilt;
      const breathRy = Math.cos(tSec * 0.68 + tile.phase) * breathTilt;

      // Extra outward explosion offset when user toggles "散开" mode
      const scatterX = scattered ? (col - 1) * 14 : 0;
      const scatterY = scattered ? (row - 1) * 14 : 0;
      const scatterZ = scattered ? ((i % 3) - 1) * 10 + 10 : 0;

      let targetTx = breathX + scatterX;
      let targetTy = breathY + scatterY;
      let targetTz = breathZ + scatterZ;
      let targetRx = breathRx;
      let targetRy = breathRy;
      let targetScale = scattered ? 0.955 : 1.0;
      let targetSheen = 0;
      let ease = smoothCalm;

      if (hoveredIdx === i) {
        // Active hovered tile: buoyant 3D lift + magnetic tilt following pointer
        targetTx = scatterX + localNx * 7.5;
        targetTy = scatterY + localNy * 7.5 - 3.5;
        targetTz = 44 + (scattered ? 18 : 0);
        targetRx = -localNy * 11.5;
        targetRy = localNx * 11.5;
        targetScale = 1.078;
        targetSheen = tile.flipped ? 0 : 1;
        ease = smoothHover;
      } else if (activeMeta) {
        // Neighboring tiles: zero-gravity magnetic repulsion ripple away from lifted tile!
        const dCol = col - activeMeta.col;
        const dRow = row - activeMeta.row;
        const dist = Math.hypot(dCol, dRow) || 1;
        const push = (scattered ? 11.5 : 8.2) / (dist + 0.35);
        targetTx += (dCol / dist) * push;
        targetTy += (dRow / dist) * push;
        targetTz -= 8 / dist;
        targetRx += (dRow / dist) * (3.6 / dist);
        targetRy -= (dCol / dist) * (3.6 / dist);
        targetScale = scattered ? 0.94 : 0.986;
      }

      tile.tx += (targetTx - tile.tx) * ease;
      tile.ty += (targetTy - tile.ty) * ease;
      tile.tz += (targetTz - tile.tz) * ease;
      tile.rx += (targetRx - tile.rx) * ease;
      tile.ry += (targetRy - tile.ry) * ease;
      tile.scale += (targetScale - tile.scale) * ease;
      tile.sheenO += (targetSheen - tile.sheenO) * ease;

      tile.floatEl.style.transform = `translate3d(${tile.tx.toFixed(2)}px, ${tile.ty.toFixed(2)}px, ${tile.tz.toFixed(1)}px) rotateX(${tile.rx.toFixed(2)}deg) rotateY(${tile.ry.toFixed(2)}deg) scale(${tile.scale.toFixed(4)})`;
      tile.sheenEl.style.opacity = tile.sheenO.toFixed(3);
    }
  };

  rafId = requestAnimationFrame(tick);

  return {
    element: fig,
    pause: () => {
      paused = true;
      cancelAnimationFrame(rafId);
    },
    resume: () => {
      if (disposed || !paused) return;
      paused = false;
      lastMs = performance.now();
      rafId = requestAnimationFrame(tick);
    },
    destroy: () => {
      disposed = true;
      paused = true;
      cancelAnimationFrame(rafId);
      unsubscribeAudio();
    },
  };
}
