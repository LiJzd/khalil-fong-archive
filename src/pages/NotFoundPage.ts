export interface NotFoundPageOptions {
  container: HTMLElement;
  onGoBack: () => void;
}

export class NotFoundPage {
  private root: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private rafId = 0;
  private glitchTimer = 0;
  private disposed = false;

  constructor(private opts: NotFoundPageOptions) {
    this.root = document.createElement('div');
    this.root.className = 'nf';
    this.root.innerHTML = `
      <canvas class="nf-static" width="240" height="150" aria-hidden="true"></canvas>
      <div class="nf-bars" aria-hidden="true"></div>
      <div class="nf-word-wrap">
        <h1 class="nf-word">404</h1>
      </div>
      <div class="nf-center">
        <div>此磁带频道暂无信号 · NO SIGNAL</div>
        <button type="button" class="vhs-link">[←] 返回方大同档案馆</button>
      </div>
    `;

    this.canvas = this.root.querySelector('.nf-static') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d');
    this.root.querySelector('button')?.addEventListener('click', () => this.opts.onGoBack());

    opts.container.appendChild(this.root);
    this.animateStatic();
    this.scheduleGlitch();
  }

  private animateStatic = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animateStatic);
    const ctx = this.ctx;
    if (!ctx) return;

    const { width, height } = this.canvas;
    const img = ctx.createImageData(width, height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.random() * 255;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  };

  private scheduleGlitch(): void {
    this.glitchTimer = window.setInterval(() => {
      if (this.disposed) return;
      this.root.classList.add('is-distort');
      if (Math.random() > 0.62) this.root.classList.add('is-bars');
      window.setTimeout(() => {
        this.root.classList.remove('is-distort', 'is-bars');
      }, 280);
    }, 2400);
  }

  public destroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearInterval(this.glitchTimer);
    this.root.remove();
  }
}
