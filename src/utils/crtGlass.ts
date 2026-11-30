/**
 * Generates the glossy curved CRT glass bezel & ambient window reflection overlay
 * matching arcmarumo.com's .tv-glass texture (soft rounded bezel shadow, top tube
 * specular arc, and subtle slanted double-pane window reflection in the upper right).
 */
export function createCrtGlassDataUrl(): string {
  const w = 1600;
  const h = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Subtle curved top tube specular rim light
  const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.14);
  topGrad.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
  topGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.055)');
  topGrad.addColorStop(0.7, 'rgba(255, 255, 255, 0.012)');
  topGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, h * 0.14);

  // Curved glass dome sheen along the upper inner contour
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(w * 0.03, h * 0.07);
  ctx.quadraticCurveTo(w * 0.5, h * 0.012, w * 0.97, h * 0.07);
  ctx.lineTo(w * 0.95, h * 0.14);
  ctx.quadraticCurveTo(w * 0.5, h * 0.085, w * 0.05, h * 0.14);
  ctx.closePath();
  ctx.filter = 'blur(14px)';
  const rimGrad = ctx.createLinearGradient(0, h * 0.015, 0, h * 0.14);
  rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.085)');
  rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.restore();

  // 2. Signature slanted double-pane window reflection in the upper-right glass
  ctx.save();
  ctx.filter = 'blur(26px)';
  const winGrad = ctx.createLinearGradient(w * 0.62, h * 0.05, w * 0.78, h * 0.56);
  winGrad.addColorStop(0, 'rgba(255, 255, 255, 0.072)');
  winGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.036)');
  winGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = winGrad;

  // Left window pane reflection
  ctx.beginPath();
  ctx.moveTo(w * 0.62, h * 0.065);
  ctx.lineTo(w * 0.745, h * 0.075);
  ctx.lineTo(w * 0.665, h * 0.54);
  ctx.lineTo(w * 0.555, h * 0.49);
  ctx.closePath();
  ctx.fill();

  // Right window pane reflection
  ctx.beginPath();
  ctx.moveTo(w * 0.77, h * 0.078);
  ctx.lineTo(w * 0.855, h * 0.09);
  ctx.lineTo(w * 0.77, h * 0.53);
  ctx.lineTo(w * 0.695, h * 0.51);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 3. Soft curved bottom glass bounce
  const botGrad = ctx.createLinearGradient(0, h * 0.88, 0, h);
  botGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  botGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.025)');
  botGrad.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.88, w, h * 0.12);

  // 4. Deep CRT bezel rounded border inner shadow + crisp specular lip
  const r = 64;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  roundRectPath(ctx, 10, 10, w - 20, h - 20, r);
  ctx.fillStyle = '#050505';
  ctx.fill('evenodd');
  ctx.restore();

  // Heavy inner vignette framing the curved corners
  ctx.save();
  roundRectPath(ctx, 6, 6, w - 12, h - 12, r);
  ctx.lineWidth = 44;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.82)';
  ctx.filter = 'blur(20px)';
  ctx.stroke();
  ctx.restore();

  // Subtle 1.5px glass bevel glint around the curved perimeter
  ctx.save();
  roundRectPath(ctx, 2, 2, w - 4, h - 4, r);
  const edgeGrad = ctx.createLinearGradient(0, 0, 0, h);
  edgeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  edgeGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0.05)');
  edgeGrad.addColorStop(0.85, 'rgba(255, 255, 255, 0.03)');
  edgeGrad.addColorStop(1, 'rgba(255, 255, 255, 0.08)');
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = edgeGrad;
  ctx.stroke();
  ctx.restore();

  return canvas.toDataURL('image/png');
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Draws crisp horizontal CRT scanlines onto the overlay canvas.
 */
export function renderScanlinesCanvas(canvas: HTMLCanvasElement): void {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);

  const step = Math.max(3, Math.round(3 * dpr));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let y = 0; y < h; y += step) {
    ctx.fillRect(0, y, w, Math.max(1, Math.round(0.95 * dpr)));
  }
}
