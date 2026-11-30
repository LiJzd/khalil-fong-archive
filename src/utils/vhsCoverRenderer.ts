import type { AlbumData } from '../data/albums';
import { assetUrl } from './baseUrl';

const COVER_W = 762;
const COVER_H = 1150;

const coverCanvasCache = new Map<string, HTMLCanvasElement>();
const coverUrlCache = new Map<string, string>();
const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  const resolved = assetUrl(src);
  const cached = imageCache.get(resolved);
  if (cached) return cached;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = resolved;
  });
  imageCache.set(resolved, p);
  return p;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawCoverFit(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  const ir = img.naturalWidth / img.naturalHeight;
  const dr = dw / dh;
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (ir > dr) {
    sw = img.naturalHeight * dr;
    sx = (img.naturalWidth - sw) * 0.5;
  } else {
    sh = img.naturalWidth / dr;
    sy = (img.naturalHeight - sh) * 0.5;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawMiniFuMark(ctx: CanvasRenderingContext2D, cx: number, y: number, color: string): void {
  ctx.save();
  ctx.translate(cx - 46, y);
  const grad = ctx.createLinearGradient(0, 0, 32, 0);
  grad.addColorStop(0, '#0094BA');
  grad.addColorStop(0.5, '#FCE71C');
  grad.addColorStop(1, '#FA6425');

  ctx.fillStyle = grad;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.moveTo(4, 0); ctx.lineTo(31, 0); ctx.lineTo(29.5, 4); ctx.lineTo(2.5, 4); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(2.5, 5.5); ctx.lineTo(29.5, 5.5); ctx.lineTo(28, 9.5); ctx.lineTo(1, 9.5); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1, 11); ctx.lineTo(28, 11); ctx.lineTo(26.5, 15); ctx.lineTo(0, 15); ctx.closePath(); ctx.fill();

  ctx.fillStyle = color;
  ctx.font = '700 14px "Noto Serif SC", serif';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('方大同档案', 35, 0);
  ctx.restore();
}

function drawTopHeader(ctx: CanvasRenderingContext2D, album: AlbumData): void {
  ctx.save();
  ctx.strokeStyle = album.accent;
  ctx.globalAlpha = 0.56;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 22);
  ctx.lineTo(COVER_W - 28, 22);
  ctx.moveTo(28, 110);
  ctx.lineTo(COVER_W - 28, 110);
  ctx.stroke();

  ctx.globalAlpha = 0.94;
  drawMiniFuMark(ctx, COVER_W / 2, 32, '#f2eee6');

  ctx.fillStyle = album.accent;
  ctx.font = '400 36px "Instrument Serif", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`Soul Archive · No.${album.index}`, COVER_W / 2, 94);
  ctx.restore();
}

function drawBottomBadges(ctx: CanvasRenderingContext2D, album: AlbumData): void {
  const color = album.accent;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.92;

  // Bottom-left VHS block logo
  const vx = 30;
  const vy = COVER_H - 86;
  const vw = 98;
  const vh = 52;
  ctx.lineWidth = 3;
  ctx.strokeRect(vx, vy, vw, vh);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(vx, vy + 9); ctx.lineTo(vx + vw, vy + 9);
  ctx.moveTo(vx, vy + vh - 9); ctx.lineTo(vx + vw, vy + vh - 9);
  ctx.stroke();
  ctx.font = '900 28px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VHS', vx + vw / 2, vy + vh / 2 + 1);

  // Bottom-center Year
  ctx.font = '400 32px "Instrument Serif", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(album.year, COVER_W / 2, vy + vh / 2 + 4);

  // Bottom-right MPA globe badge
  const mx = COVER_W - 96;
  const my = vy + vh / 2;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(mx, my, 60, 29, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(mx, my, 46, 21, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx, my, 20, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(mx, my, 9, 20, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mx - 60, my); ctx.lineTo(mx + 60, my);
  ctx.moveTo(mx - 46, my - 10); ctx.lineTo(mx + 46, my - 10);
  ctx.moveTo(mx - 46, my + 10); ctx.lineTo(mx + 46, my + 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function applyVhsWear(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  intensity = 1
): void {
  const rand = seededRandom(seed);
  ctx.save();

  const drawCrease = (x: number) => {
    const g = ctx.createLinearGradient(x - 6, 0, x + 6, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.06)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 6, 0, 12, h);
  };
  drawCrease(w * 0.032);
  drawCrease(w * 0.968);

  const chipAlongEdge = (count: number, edge: 'top' | 'bottom' | 'left' | 'right') => {
    for (let i = 0; i < count; i++) {
      const t = rand();
      const cornerBoost = Math.pow(Math.abs(t - 0.5) * 2, 2.4);
      const alpha = (0.18 + rand() * 0.65) * intensity * (0.55 + cornerBoost * 0.9);
      const len = (6 + rand() * 32) * (0.7 + cornerBoost);
      const thick = (1.5 + rand() * 7.5) * (0.65 + cornerBoost * 1.4);

      ctx.fillStyle = `rgba(235, 232, 224, ${Math.min(0.92, alpha)})`;
      ctx.beginPath();
      if (edge === 'top') {
        ctx.ellipse(t * w, rand() * 5, len * 0.5, thick * 0.5, (rand() - 0.5) * 0.3, 0, Math.PI * 2);
      } else if (edge === 'bottom') {
        ctx.ellipse(t * w, h - rand() * 5, len * 0.5, thick * 0.5, (rand() - 0.5) * 0.3, 0, Math.PI * 2);
      } else if (edge === 'left') {
        ctx.ellipse(rand() * 5, t * h, thick * 0.5, len * 0.5, (rand() - 0.5) * 0.3, 0, Math.PI * 2);
      } else {
        ctx.ellipse(w - rand() * 5, t * h, thick * 0.5, len * 0.5, (rand() - 0.5) * 0.3, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  };

  chipAlongEdge(85, 'top');
  chipAlongEdge(90, 'bottom');
  chipAlongEdge(135, 'left');
  chipAlongEdge(135, 'right');

  for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 38);
    cg.addColorStop(0, `rgba(240, 237, 228, ${0.76 * intensity})`);
    cg.addColorStop(0.45, `rgba(220, 215, 205, ${0.26 * intensity})`);
    cg.addColorStop(1, 'rgba(220, 215, 205, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineCap = 'round';
  for (let i = 0; i < 24; i++) {
    const x1 = rand() * w;
    const y1 = rand() * h;
    const angle = (rand() - 0.5) * 1.4 + (rand() > 0.5 ? 0.65 : -0.65);
    const length = 60 + rand() * 270;
    ctx.strokeStyle = `rgba(242, 239, 232, ${(0.03 + rand() * 0.075) * intensity})`;
    ctx.lineWidth = 0.6 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + Math.cos(angle) * length, y1 + Math.sin(angle) * length);
    ctx.stroke();
  }

  for (let i = 0; i < 150; i++) {
    ctx.fillStyle = `rgba(240, 236, 226, ${(0.05 + rand() * 0.14) * intensity})`;
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 1.4, 1 + rand() * 1.4);
  }

  const sheen = ctx.createLinearGradient(0, 0, w * 0.85, h * 0.7);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.065)');
  sheen.addColorStop(0.35, 'rgba(255, 255, 255, 0.015)');
  sheen.addColorStop(0.6, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.18)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();
}

/**
 * Composites each authentic 1000x1000 official Khalil Fong album artwork into a
 * museum-grade weathered vintage Chinese VHS sleeve (762 x 1150).
 */
export async function renderVhsCoverCanvas(album: AlbumData): Promise<HTMLCanvasElement> {
  const cached = coverCanvasCache.get(album.slug);
  if (cached) return cached;

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = COVER_W;
  canvas.height = COVER_H;
  const ctx = canvas.getContext('2d')!;

  // Matte charcoal collector cardboard base
  ctx.fillStyle = '#0c0c0d';
  ctx.fillRect(0, 0, COVER_W, COVER_H);

  // Subtle ambient glow tinted by album accent
  const glow = ctx.createRadialGradient(COVER_W / 2, 460, 40, COVER_W / 2, 500, 460);
  glow.addColorStop(0, hexToRgba(album.accent, 0.18));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, COVER_W, COVER_H);

  drawTopHeader(ctx, album);

  // Official square album cover mounted cleanly inside a collector's gallery frame
  const artSize = 626;
  const artX = (COVER_W - artSize) / 2;
  const artY = 142;

  const img = await loadImage(album.coverImg);
  ctx.save();
  ctx.beginPath();
  ctx.rect(artX, artY, artSize, artSize);
  ctx.clip();
  if (img) {
    drawCoverFit(ctx, img, artX, artY, artSize, artSize);
  }
  // Subtle filmic dark vignette around cover perimeter so bright white covers blend harmoniously into CRT darkroom
  const vig = ctx.createRadialGradient(
    artX + artSize / 2,
    artY + artSize / 2,
    artSize * 0.34,
    artX + artSize / 2,
    artY + artSize / 2,
    artSize * 0.72
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(artX, artY, artSize, artSize);
  ctx.restore();

  // Crisp album-accent collector frame border
  ctx.strokeStyle = album.accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(artX, artY, artSize, artSize);

  // Bold Editorial Chinese Display Title + English Subtitle below the framed artwork
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const titleLen = album.title.length;
  const zhSize = titleLen <= 2 ? 128 : titleLen <= 4 ? 108 : titleLen <= 6 ? 88 : 74;
  ctx.fillStyle = album.accent;
  ctx.font = `700 ${zhSize}px "Noto Serif SC", "Instrument Serif", Georgia, serif`;
  ctx.fillText(album.title, COVER_W / 2, 906);

  // Subtle horizontal hairline divider + English album title & featured track
  ctx.strokeStyle = hexToRgba(album.accent, 0.45);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(68, 932);
  ctx.lineTo(COVER_W - 68, 932);
  ctx.stroke();

  ctx.fillStyle = '#ece9e1';
  ctx.globalAlpha = 0.85;
  ctx.font = '400 38px "Instrument Serif", Georgia, serif';
  ctx.fillText(album.enTitle, COVER_W / 2, 982);

  ctx.fillStyle = hexToRgba(album.accent, 0.82);
  ctx.font = '500 20px "IBM Plex Mono", "Noto Serif SC", monospace';
  ctx.fillText(`代表曲目 · ${album.featuredSong} · ${album.tracks.length} TRACKS`, COVER_W / 2, 1024);
  ctx.restore();

  drawBottomBadges(ctx, album);

  const seed = Number(album.index) * 9173 + 1983;
  applyVhsWear(ctx, COVER_W, COVER_H, seed, 0.96);

  coverCanvasCache.set(album.slug, canvas);
  return canvas;
}

export async function renderVhsCoverDataUrl(album: AlbumData): Promise<string> {
  const cached = coverUrlCache.get(album.slug);
  if (cached) return cached;
  const canvas = await renderVhsCoverCanvas(album);
  const url = canvas.toDataURL('image/jpeg', 0.9);
  coverUrlCache.set(album.slug, url);
  return url;
}

export function renderSpineCanvas(album: AlbumData): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, '#070708');
  g.addColorStop(0.5, '#171719');
  g.addColorStop(1, '#060607');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 1024);

  ctx.save();
  ctx.translate(64, 512);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = album.accent;
  ctx.globalAlpha = 0.9;
  ctx.font = '600 42px "Noto Serif SC", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`方大同 · ${album.title} (${album.year})`, 0, 0);
  ctx.restore();

  applyVhsWear(ctx, 128, 1024, Number(album.index) * 419, 0.72);
  return c;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
