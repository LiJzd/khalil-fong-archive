/**
 * Global Exclusion-Blend Cursor Caption (.cursor-caption)
 * Follows pointer smoothly inside the .vhs CRT viewport and switches labels
 * ([PLAY TAPE], [SCROLL/DRAG], [FOCUS], [DRAG / FLIP], [DRAG TO ORBIT], etc.).
 */
export class CursorCaption {
  private el: HTMLDivElement;
  private inner: HTMLSpanElement;
  private container: HTMLElement;
  private tx = 0;
  private ty = 0;
  private cx = 0;
  private cy = 0;
  private visible = false;
  private inside = false;
  private currentLabel = '';
  private rafId = 0;
  private lastMs = performance.now();
  private lastDrawX = -9999;
  private lastDrawY = -9999;
  private cachedRect: DOMRect | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.el = document.createElement('div');
    this.el.className = 'cursor-caption';
    this.el.setAttribute('aria-hidden', 'true');

    this.inner = document.createElement('span');
    this.inner.className = 'cursor-caption-i';
    this.el.appendChild(this.inner);
    container.appendChild(this.el);

    this.cachedRect = container.getBoundingClientRect();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.cachedRect = this.container.getBoundingClientRect();
      });
      this.resizeObserver.observe(container);
    }

    this.bindEvents();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private bindEvents(): void {
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        this.hide();
        return;
      }
      const rect = this.cachedRect || this.container.getBoundingClientRect();
      this.tx = e.clientX - rect.left;
      this.ty = e.clientY - rect.top;
      if (!this.inside) {
        this.cx = this.tx;
        this.cy = this.ty;
        this.inside = true;
      }
      if (this.currentLabel) {
        this.el.classList.add('is-on');
      }
    });

    document.addEventListener('pointerleave', () => {
      this.inside = false;
      this.el.classList.remove('is-on');
    });
  }

  public setLabel(label: string): void {
    if (this.currentLabel === label) return;
    this.currentLabel = label;
    if (!label) {
      this.hide();
      return;
    }
    this.inner.textContent = label;
    this.visible = true;
    if (this.inside) {
      this.el.classList.add('is-on');
    }
  }

  public hide(): void {
    this.currentLabel = '';
    this.visible = false;
    this.el.classList.remove('is-on');
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.04, Math.max(0.002, (now - this.lastMs) / 1000));
    this.lastMs = now;

    if (this.visible && this.inside) {
      // Frame-rate independent exponential smoothing synced to VSYNC timestamp!
      const alpha = 1 - Math.exp(-22 * dt);
      this.cx += (this.tx - this.cx) * alpha;
      this.cy += (this.ty - this.cy) * alpha;
      if (Math.abs(this.cx - this.lastDrawX) > 0.08 || Math.abs(this.cy - this.lastDrawY) > 0.08) {
        this.lastDrawX = this.cx;
        this.lastDrawY = this.cy;
        this.el.style.transform = `translate3d(${this.cx.toFixed(2)}px, ${this.cy.toFixed(2)}px, 0)`;
      }
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.el.remove();
  }
}
