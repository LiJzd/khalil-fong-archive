/**
 * Analog Cinema Split-Shutter & 16mm Warm Amber Film Light-Leak Transition Engine.
 * Used for non-album channel transitions (Home <-> Profile <-> Radio):
 *   0.00 - 0.30s : Upper & lower velvet darkroom shutters close asymmetrically with spring inertia
 *                  while a warm Kodak 16mm amber light-leak sweeps diagonally across the CRT glass
 *                  and a precision grooved vinyl emblem spins up beside the channel placard.
 *   0.30s        : Target route mounts cleanly behind the shutter.
 *   0.30 - 0.78s : Dual shutters glide apart with staggered easeOutQuint parallax, revealing the
 *                  new scene pulling smoothly into crisp focus.
 */

const MINI_VINYL_SVG = `<svg viewBox="0 0 64 64" width="44" height="44" fill="none" aria-hidden="true">
  <circle cx="32" cy="32" r="30" stroke="rgba(242,162,65,0.45)" stroke-width="1"/>
  <circle cx="32" cy="32" r="24" stroke="rgba(236,233,225,0.22)" stroke-width="0.75" stroke-dasharray="14 6"/>
  <circle cx="32" cy="32" r="18" stroke="rgba(236,233,225,0.18)" stroke-width="0.75" stroke-dasharray="9 5"/>
  <circle cx="32" cy="32" r="11" fill="rgba(242,162,65,0.16)" stroke="rgba(242,162,65,0.85)" stroke-width="1.2"/>
  <circle cx="32" cy="32" r="2.8" fill="#f8f5ec"/>
  <path d="M32 6 A26 26 0 0 1 56 24" stroke="rgba(255,244,224,0.75)" stroke-width="1.4" stroke-linecap="round"/>
</svg>`;

export class ChannelTransition {
  private curtain: HTMLDivElement;
  private topLeaf: HTMLDivElement;
  private botLeaf: HTMLDivElement;
  private flareEl: HTMLDivElement;
  private centerEl: HTMLDivElement;
  private discEl: HTMLSpanElement;
  private osdEl: HTMLSpanElement;
  private stage: HTMLElement;
  private rafId = 0;
  private running = false;

  constructor(vhsContainer: HTMLElement, stage: HTMLElement) {
    this.stage = stage;

    this.curtain = document.createElement('div');
    this.curtain.className = 'channel-curtain';
    this.curtain.setAttribute('aria-hidden', 'true');

    this.topLeaf = document.createElement('div');
    this.topLeaf.className = 'channel-shutter is-top';

    this.botLeaf = document.createElement('div');
    this.botLeaf.className = 'channel-shutter is-bottom';

    this.flareEl = document.createElement('div');
    this.flareEl.className = 'channel-film-flare';

    this.centerEl = document.createElement('div');
    this.centerEl.className = 'channel-center-badge';
    this.centerEl.innerHTML = `<span class="channel-mini-disc">${MINI_VINYL_SVG}</span><span class="channel-curtain-osd"></span>`;

    this.discEl = this.centerEl.querySelector('.channel-mini-disc') as HTMLSpanElement;
    this.osdEl = this.centerEl.querySelector('.channel-curtain-osd') as HTMLSpanElement;

    this.curtain.appendChild(this.topLeaf);
    this.curtain.appendChild(this.botLeaf);
    this.curtain.appendChild(this.flareEl);
    this.curtain.appendChild(this.centerEl);
    vhsContainer.appendChild(this.curtain);
  }

  public async play(channelLabel: string, onSwap: () => Promise<void> | void): Promise<void> {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await onSwap();
      return;
    }

    if (this.running) {
      cancelAnimationFrame(this.rafId);
    }
    this.running = true;

    const closeMs = 300;
    const openMs = 460;
    const totalMs = closeMs + openMs;
    const start = performance.now();

    let swapped = false;
    let swapPromise: Promise<void> | null = null;

    this.osdEl.textContent = channelLabel;
    this.curtain.classList.add('is-active');
    this.curtain.style.opacity = '1';
    this.stage.classList.remove('is-channel-in');
    this.stage.classList.add('is-channel-out');

    const easeOutQuart = (x: number) => 1 - Math.pow(1 - x, 4);
    const easeInOutQuint = (x: number) =>
      x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2;

    return new Promise<void>((resolve) => {
      const tick = (now: number) => {
        const elapsed = now - start;
        const rotDeg = (elapsed * 0.42) % 360;
        this.discEl.style.transform = `rotate(${rotDeg.toFixed(1)}deg)`;

        if (elapsed < closeMs) {
          // Phase 1: Staggered velvet cinema shutters sweep shut + diagonal Kodak amber light-leak
          const p = Math.min(1, elapsed / closeMs);
          const epTop = easeInOutQuint(p);
          const epBot = easeInOutQuint(Math.min(1, p * 1.08));

          this.topLeaf.style.transform = `translate3d(0, ${(-102 + epTop * 102).toFixed(2)}%, 0)`;
          this.botLeaf.style.transform = `translate3d(0, ${(102 - epBot * 102).toFixed(2)}%, 0)`;

          const flareX = -65 + p * 130;
          const flareAlpha = Math.sin(p * Math.PI) * 0.85;
          this.flareEl.style.opacity = flareAlpha.toFixed(3);
          this.flareEl.style.transform = `translate3d(${flareX.toFixed(1)}%, 0, 0) skewX(-18deg)`;

          const badgeP = Math.max(0, (p - 0.32) / 0.68);
          const eb = easeOutQuart(badgeP);
          this.centerEl.style.opacity = eb.toFixed(3);
          this.centerEl.style.transform = `translate(-50%, -50%) scale(${(0.92 + eb * 0.08).toFixed(4)})`;
        } else {
          if (!swapped) {
            swapped = true;
            swapPromise = Promise.resolve(onSwap());
            this.stage.classList.remove('is-channel-out');
            this.stage.classList.add('is-channel-in');
          }

          // Phase 2: Shutters glide open smoothly revealing newly focused scene
          const p = Math.min(1, (elapsed - closeMs) / openMs);
          const epTop = easeOutQuart(p);
          const epBot = easeOutQuart(Math.max(0, Math.min(1, (p - 0.04) / 0.96)));

          this.topLeaf.style.transform = `translate3d(0, ${(-epTop * 104).toFixed(2)}%, 0)`;
          this.botLeaf.style.transform = `translate3d(0, ${(epBot * 104).toFixed(2)}%, 0)`;

          const flareOut = Math.max(0, 1 - p * 2.2);
          this.flareEl.style.opacity = (flareOut * 0.45).toFixed(3);
          this.flareEl.style.transform = `translate3d(${(65 + p * 55).toFixed(1)}%, 0, 0) skewX(-18deg)`;

          const badgeOut = Math.max(0, 1 - easeOutQuart(Math.min(1, p * 1.9)));
          this.centerEl.style.opacity = badgeOut.toFixed(3);
          this.centerEl.style.transform = `translate(-50%, -50%) scale(${(1 + p * 0.08).toFixed(4)})`;
        }

        if (elapsed < totalMs) {
          this.rafId = requestAnimationFrame(tick);
        } else {
          this.curtain.classList.remove('is-active');
          this.curtain.style.opacity = '0';
          this.flareEl.style.opacity = '0';
          this.centerEl.style.opacity = '0';
          this.stage.classList.remove('is-channel-out', 'is-channel-in');
          this.running = false;
          Promise.resolve(swapPromise).then(() => resolve());
        }
      };

      this.rafId = requestAnimationFrame(tick);
    });
  }
}
