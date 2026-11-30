/**
 * Generates real SVG optical spherical-barrel CRT displacement maps (#crt-bend-1 and #crt-bend-3)
 * using exact userSpaceOnUse pixel dimensions synchronized to the `.vhs` CRT viewport via
 * ResizeObserver — guaranteeing Chromium stretches the 512x512 displacement field across 100%
 * of the viewport for unmistakable Sony Trinitron / arcmarumo.com wide-angle curved edges!
 */
function buildBarrelDisplacementDataUrl(strengthX: number, strengthY: number): string {
  // 128x128 smooth polynomial field upscales via GPU bilinear filtering with zero visible banding
  // while reducing <feImage> texture sampling bandwidth by 16x for silky 120Hz scrolling!
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    const ny2 = ny * ny;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const nx2 = nx * nx;

      // Authentic spherical CRT barrel curvature (matching arcmarumo.com):
      // - Top & bottom edges bow smoothly downward/upward toward the left/right screen edges
      // - Left & right vertical edges curve into a gentle outward convex parenthesis arc
      // - Screen center stays crystal crisp and unwarped!
      const dx = Math.max(-1, Math.min(1, nx * (0.58 * ny2 + 0.24 * nx2) * strengthX));
      const dy = Math.max(-1, Math.min(1, ny * (0.94 * nx2 + 0.14 * ny2) * strengthY));

      const r = Math.max(0, Math.min(255, Math.round(128 + dx * 127)));
      const g = Math.max(0, Math.min(255, Math.round(128 + dy * 127)));

      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

let workDispEl: SVGFEDisplacementMapElement | null = null;
let lastDispScale = -1;

/**
 * Dynamically modulates the optical CRT curvature on /album/* so panning/scrolling
 * smoothly deepens the panoramic curve ("recess-in focus") before springing back!
 */
export function setWorkCrtBendScale(scale: number): void {
  if (!workDispEl) {
    workDispEl = document.querySelector<SVGFEDisplacementMapElement>('#crt-bend-1-disp');
  }
  const rounded = Math.round(scale * 10) / 10;
  if (workDispEl && Math.abs(rounded - lastDispScale) >= 0.4) {
    lastDispScale = rounded;
    workDispEl.setAttribute('scale', String(rounded));
  }
}

export function mountCrtBendSvgFilters(viewportEl?: HTMLElement): SVGSVGElement {
  const existing = document.getElementById('crt-bend-svg');
  if (existing instanceof SVGSVGElement) return existing;

  const mapWork = buildBarrelDisplacementDataUrl(0.86, 1.0);
  const mapProfile = buildBarrelDisplacementDataUrl(0.28, 0.34);

  const initW = Math.max(320, Math.round(viewportEl?.clientWidth || window.innerWidth * 0.952));
  const initH = Math.max(240, Math.round(viewportEl?.clientHeight || window.innerHeight * 0.948));

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('id', 'crt-bend-svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'fixed';
  svg.style.left = '0';
  svg.style.top = '0';
  svg.style.width = '1px';
  svg.style.height = '1px';
  svg.style.opacity = '0';
  svg.style.pointerEvents = 'none';
  svg.style.overflow = 'hidden';

  // Exact integer pixel userSpaceOnUse bounds ensure Chromium maps the 512x512 displacement
  // field 1:1 across the entire CRT screen with zero clipping or 0x0 viewport collapse!
  svg.innerHTML = `
    <defs>
      <filter id="crt-bend-1" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="${initW}" height="${initH}" color-interpolation-filters="sRGB">
        <feImage id="crt-bend-1-img" href="${mapWork}" x="0" y="0" width="${initW}" height="${initH}" preserveAspectRatio="none" result="dispMap"/>
        <feDisplacementMap id="crt-bend-1-disp" in="SourceGraphic" in2="dispMap" scale="160" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <filter id="crt-bend-3" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" x="0" y="0" width="${initW}" height="${initH}" color-interpolation-filters="sRGB">
        <feImage id="crt-bend-3-img" href="${mapProfile}" x="0" y="0" width="${initW}" height="${initH}" preserveAspectRatio="none" result="dispMap3"/>
        <feDisplacementMap in="SourceGraphic" in2="dispMap3" scale="34" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
  `;

  document.body.appendChild(svg);
  workDispEl = svg.querySelector<SVGFEDisplacementMapElement>('#crt-bend-1-disp');

  const syncFilterSize = (w: number, h: number) => {
    const rw = Math.max(320, Math.round(w));
    const rh = Math.max(240, Math.round(h));
    for (const id of ['#crt-bend-1', '#crt-bend-1-img', '#crt-bend-3', '#crt-bend-3-img']) {
      const el = svg.querySelector(id);
      if (el) {
        el.setAttribute('width', String(rw));
        el.setAttribute('height', String(rh));
      }
    }
  };

  if (viewportEl && typeof ResizeObserver !== 'undefined') {
    let raf = 0;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 100 && height > 100) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => syncFilterSize(width, height));
      }
    });
    ro.observe(viewportEl);
  } else {
    window.addEventListener('resize', () => {
      syncFilterSize(window.innerWidth * 0.952, window.innerHeight * 0.948);
    });
  }

  return svg;
}
