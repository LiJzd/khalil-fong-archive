import * as THREE from 'three';
import { KHALIL_PROFILE, type ProfileHonor } from '../data/profile';
import { BARCODE_SVG, COVER_FU_MARK_SVG, coverMpaSvg, coverVhsSvg } from '../utils/svgBrand';
import { applyVhsWear } from '../utils/vhsCoverRenderer';
import { assetUrl, routeToUrl } from '../utils/baseUrl';
import { getGpuProfile, releaseWebGLRenderer } from '../utils/gpuTier';
import type { CursorCaption } from '../utils/cursor';

export interface ProfilePageOptions {
  container: HTMLElement;
  cursor: CursorCaption;
  onNavigate: (path: string) => void;
}

const CERT_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vWave;
  void main() {
    vUv = uv;
    vec3 pos = position;
    float wave = sin(uv.x * 5.2 + uTime * 2.6) * 0.085
               + cos(uv.y * 4.4 - uTime * 2.1) * 0.065;
    pos.z += wave;
    pos.x += sin(uv.y * 3.0 + uTime * 1.8) * 0.04;
    vWave = wave;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const CERT_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying float vWave;
  void main() {
    float edge = smoothstep(0.32, 0.5, abs(vUv.x - 0.5)) * 0.018 + 0.004;
    float r = texture2D(uMap, vUv + vec2(edge, 0.0)).r;
    float g = texture2D(uMap, vUv).g;
    float b = texture2D(uMap, vUv - vec2(edge, 0.0)).b;
    vec3 col = vec3(r, g, b);
    col += vWave * 0.65;
    col *= 0.94 + 0.06 * sin(vUv.y * 260.0);
    gl_FragColor = vec4(col, 1.0);
  }
`;

interface PushLineCache {
  el: HTMLElement;
  dir: -1 | 1;
  mult: number;
  baseY: number;
  lastOffset: number;
}

export class ProfilePage {
  private root: HTMLDivElement;
  private textWrap: HTMLDivElement;
  private reelEl: HTMLDivElement;
  private sleeveAnchor: HTMLDivElement;
  private sleeveEl: HTMLDivElement;
  private spinEl: HTMLDivElement;
  private certHost: HTMLDivElement;

  private pushItems: PushLineCache[] = [];
  private cachedViewW = 1360;
  private cachedViewH = 850;
  private cachedTextWrapTop = 100;
  private cachedSleeveBaseW = 360;
  private cachedSleeveBaseH = 540;
  private resizeObserver: ResizeObserver | null = null;

  private scrollY = 0;
  private targetScrollY = 0;
  private maxScrollY = 920;

  private rotY = -54;
  private targetRotY = 0;
  private rotYVel = 42;
  private rotX = 8;
  private targetRotX = 0;
  private rotXVel = 0;
  private lastAppliedScroll = -9999;
  private lastAppliedRotY = -9999;
  private lastAppliedRotX = -9999;
  private lastFrameMs = performance.now();
  private sleeveGlintEl: HTMLDivElement | null = null;
  private isDraggingSleeve = false;
  private sleeveDragMoved = false;
  private sleeveDragStartX = 0;
  private sleeveDragStartY = 0;
  private sleeveLastX = 0;
  private sleeveLastY = 0;
  private tapeOut = false;

  private certRenderer: THREE.WebGLRenderer | null = null;
  private certScene: THREE.Scene | null = null;
  private certCamera: THREE.PerspectiveCamera | null = null;
  private certUniforms: { uMap: { value: THREE.Texture }; uTime: { value: number } } | null = null;
  private certActive = false;

  private rafId = 0;
  private disposed = false;
  private cleanupListeners: () => void = () => undefined;

  constructor(private opts: ProfilePageOptions) {
    this.root = document.createElement('div');
    this.root.className = 'vhs-about';

    this.textWrap = document.createElement('div');
    this.textWrap.className = 'vhs-about-text';

    this.reelEl = document.createElement('div');
    this.reelEl.className = 'vhs-about-reel';
    this.reelEl.innerHTML = this.buildReelHtml();
    this.textWrap.appendChild(this.reelEl);

    this.sleeveAnchor = document.createElement('div');
    this.sleeveAnchor.className = 'vhs-sleeve-anchor';
    this.sleeveAnchor.innerHTML = this.buildSleeveHtml();
    this.sleeveEl = this.sleeveAnchor.querySelector('.vhs-sleeve') as HTMLDivElement;
    this.spinEl = this.sleeveAnchor.querySelector('.sleeve-spin') as HTMLDivElement;
    this.sleeveGlintEl = this.sleeveAnchor.querySelector('.sleeve-glint');

    this.certHost = document.createElement('div');
    this.certHost.className = 'vhs-cert';
    this.certHost.setAttribute('aria-hidden', 'true');

    this.root.appendChild(this.textWrap);
    this.root.appendChild(this.sleeveAnchor);
    this.root.appendChild(this.certHost);
    opts.container.appendChild(this.root);

    this.collectLines();
    this.paintWearOverlays();
    this.bindEvents();

    if (typeof ResizeObserver !== 'undefined') {
      let roRaf = 0;
      this.resizeObserver = new ResizeObserver(() => {
        cancelAnimationFrame(roRaf);
        roRaf = requestAnimationFrame(() => {
          if (!this.disposed) this.measureScroll();
        });
      });
      this.resizeObserver.observe(this.root);
    }

    requestAnimationFrame((now) => {
      this.measureScroll();
      this.reelEl.querySelectorAll('.k-reveal').forEach((el) => el.classList.add('is-in'));
      this.lastFrameMs = now;
      this.rafId = requestAnimationFrame(this.animate);
    });
  }

  private buildReelHtml(): string {
    const introHtml = KHALIL_PROFILE.introLines
      .map(
        ([l, r], idx) => `
          <div class="vhs-about-intro-line k-reveal" style="--ri:${idx}">
            <span class="vhs-about-intro-half" data-intro-side="left">${l}</span><span class="vhs-about-intro-half" data-intro-side="right">${r}</span>
          </div>
        `
      )
      .join('');

    const tagsHtml = [
      `<div class="vhs-about-line vhs-about-kicker" data-col="left">[音乐人身份]</div>`,
      ...KHALIL_PROFILE.tags.map((t) => `<div class="vhs-about-line" data-col="left">${t}</div>`),
    ].join('');

    const honorsHtml = [
      `<div class="vhs-about-line vhs-about-kicker" data-col="right">[音乐荣誉 · 悬停查看纪念奖状]</div>`,
      ...KHALIL_PROFILE.honors.map(
        (h, idx) =>
          `<button type="button" class="vhs-about-line has-cert" data-col="right" data-cert-idx="${idx}">${h.label}</button>`
      ),
    ].join('');

    const timelineHtml = [
      `<div class="vhs-about-line vhs-about-kicker" data-col="left">[音乐年表]</div>`,
      ...KHALIL_PROFILE.timeline.map((h) => {
        const dashes = '–––––';
        return `<div class="vhs-about-line vhs-about-history-row" data-col="left"><span>${h.era}</span><span class="vhs-about-dashes">${dashes}</span><span>${h.period}</span></div>`;
      }),
    ].join('');

    const tributesHtml = [
      `<div class="vhs-about-line vhs-about-kicker" data-col="right">[珍藏直达]</div>`,
      ...KHALIL_PROFILE.tributes.map(
        (t) =>
          `<a href="${routeToUrl(t.route)}" data-internal="${t.route}" class="vhs-about-line vhs-link" data-col="right">${t.label} [↗]</a>`
      ),
    ].join('');

    return `
      <div class="vhs-about-introblock"><p>${introHtml}</p></div>
      <div class="vhs-about-pair">
        <div class="vhs-about-col-left">${tagsHtml}</div>
        <div class="vhs-about-col-right">${honorsHtml}</div>
      </div>
      <div class="vhs-about-pair">
        <div class="vhs-about-col-left">${timelineHtml}</div>
        <div class="vhs-about-col-right">${tributesHtml}</div>
      </div>
    `;
  }

  private buildSleeveHtml(): string {
    const stillsHtml = KHALIL_PROFILE.backStills
      .map(
        (s) => `
        <div class="back-still">
          <img src="${assetUrl(s.src)}" alt="${s.alt}" draggable="false" />
        </div>
      `
      )
      .join('');

    const tags = KHALIL_PROFILE.tags.join(' · ');
    const honors = KHALIL_PROFILE.honors.map((h) => h.label).join(' · ');

    return `
      <div class="vhs-sleeve" data-out="false" role="button" tabindex="0" aria-label="方大同 3D 纪念磁带盒 — 拖拽旋转，点击翻面">
        <div class="sleeve-spin">
          <div class="sleeve-tape" aria-hidden="true">
            <div class="sleeve-tape-body">
              <div class="sleeve-tape-rib"></div>
              <div class="sleeve-tape-window"></div>
              <div class="sleeve-tape-rib"></div>
            </div>
          </div>

          <div class="sleeve-face sleeve-cover">
            <img class="sleeve-cover-photo" src="${assetUrl(KHALIL_PROFILE.portraitImg)}" alt="方大同音乐人纪念肖像" draggable="false" />
            <div class="sleeve-arc-title">${KHALIL_PROFILE.name}</div>
            <div class="sleeve-cover-chrome">
              <div class="sleeve-top-bar">
                <span class="sleeve-top-mark">${COVER_FU_MARK_SVG}</span>
                <span class="sleeve-top-homevideo">Soulboy Archive</span>
              </div>
              <div class="sleeve-bottom-bar">
                <span class="sleeve-bottom-vhs">${coverVhsSvg('#F6F5EE')}</span>
                <span class="sleeve-bottom-date">${KHALIL_PROFILE.lifespan}</span>
                <span class="sleeve-bottom-mpa">${coverMpaSvg('#F6F5EE')}</span>
              </div>
            </div>
            <canvas class="sleeve-wear" data-wear="front" width="320" height="480"></canvas>
            <div class="sleeve-glint" aria-hidden="true"></div>
          </div>

          <div class="sleeve-side is-left" aria-hidden="true">
            <span class="sleeve-side-text">方大同 · 灵魂乐档案馆</span>
          </div>
          <div class="sleeve-side is-right" aria-hidden="true">
            <span class="sleeve-side-text">方大同 · 灵魂乐档案馆</span>
          </div>

          <div class="sleeve-face sleeve-back">
            <div>
              <div class="sleeve-top-bar">
                <span class="sleeve-top-mark">${COVER_FU_MARK_SVG}</span>
                <span class="sleeve-top-homevideo">Soulboy Archive</span>
              </div>
              <div class="back-now-playing">正在播放 · 传世经典</div>
              <div class="back-stills">${stillsHtml}</div>

              <div class="back-section">
                <div class="back-section-title">身份 · CREDITS</div>
                <div class="back-section-body">${tags}</div>
              </div>

              <div class="back-section">
                <div class="back-section-title">荣誉 · HONOURS</div>
                <div class="back-section-body">${honors}</div>
              </div>

              <div class="back-sticker-wrap">
                <span class="back-sticker">${KHALIL_PROFILE.sticker}</span>
              </div>

              <p class="back-credits">${KHALIL_PROFILE.credits}</p>
            </div>

            <div class="back-footer">
              <div class="back-barcode">
                ${BARCODE_SVG}
                <span class="back-barcode-digits">${KHALIL_PROFILE.barcodeDigits}</span>
              </div>
              <div class="back-specs">
                <span class="back-spec-pill">HI-FI</span>
                <span class="back-spec-pill">立体声</span>
                <span class="back-spec-pill">赋音乐</span>
              </div>
              <span class="back-vhs">${coverVhsSvg('#ECE9E1')}</span>
            </div>
            <canvas class="sleeve-wear" data-wear="back" width="320" height="480"></canvas>
          </div>
        </div>
      </div>
    `;
  }

  private collectLines(): void {
    const leftLines = Array.from(this.reelEl.querySelectorAll<HTMLElement>('[data-col="left"]'));
    const rightLines = Array.from(this.reelEl.querySelectorAll<HTMLElement>('[data-col="right"]'));
    const introLeftHalves = Array.from(this.reelEl.querySelectorAll<HTMLElement>('[data-intro-side="left"]'));
    const introRightHalves = Array.from(this.reelEl.querySelectorAll<HTMLElement>('[data-intro-side="right"]'));

    this.pushItems = [
      ...leftLines.map((el): PushLineCache => ({ el, dir: -1, mult: 1.0, baseY: 0, lastOffset: -9999 })),
      ...rightLines.map((el): PushLineCache => ({ el, dir: 1, mult: 1.0, baseY: 0, lastOffset: -9999 })),
      ...introLeftHalves.map((el): PushLineCache => ({ el, dir: -1, mult: 0.96, baseY: 0, lastOffset: -9999 })),
      ...introRightHalves.map((el): PushLineCache => ({ el, dir: 1, mult: 0.96, baseY: 0, lastOffset: -9999 })),
    ];
  }

  private paintWearOverlays(): void {
    const frontCanvas = this.sleeveEl.querySelector<HTMLCanvasElement>('canvas[data-wear="front"]');
    const backCanvas = this.sleeveEl.querySelector<HTMLCanvasElement>('canvas[data-wear="back"]');
    if (frontCanvas) {
      const ctx = frontCanvas.getContext('2d');
      if (ctx) applyVhsWear(ctx, frontCanvas.width, frontCanvas.height, 19830714, 0.92);
    }
    if (backCanvas) {
      const ctx = backCanvas.getContext('2d');
      if (ctx) applyVhsWear(ctx, backCanvas.width, backCanvas.height, 20250221, 0.85);
    }
  }

  private initCertRenderer(): void {
    if (this.certRenderer) return;
    const canvas = document.createElement('canvas');
    this.certHost.appendChild(canvas);

    const gpu = getGpuProfile();
    this.certRenderer = new THREE.WebGLRenderer({ canvas, antialias: gpu.antialias, alpha: true });
    this.certRenderer.setPixelRatio(gpu.maxPixelRatio);
    this.certRenderer.setSize(380, 480, false);

    this.certScene = new THREE.Scene();
    this.certCamera = new THREE.PerspectiveCamera(32, 380 / 480, 0.1, 20);
    this.certCamera.position.set(0, 0, 3.6);

    const placeholderTex = new THREE.CanvasTexture(
      this.renderCertificateCanvas(KHALIL_PROFILE.honors[0])
    );
    placeholderTex.colorSpace = THREE.SRGBColorSpace;

    this.certUniforms = {
      uMap: { value: placeholderTex },
      uTime: { value: 0 },
    };

    const geo = new THREE.PlaneGeometry(1.56, 2.04, 24, 32);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.certUniforms,
      vertexShader: CERT_VERTEX_SHADER,
      fragmentShader: CERT_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.set(0.08, -0.14, 0.04);
    this.certScene.add(mesh);
  }

  private renderCertificateCanvas(item: ProfileHonor): HTMLCanvasElement {
    const cert = item.cert!;
    const c = document.createElement('canvas');
    c.width = 520;
    c.height = 680;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    for (let y = 0; y < c.height; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(c.width, y);
      ctx.stroke();
    }

    ctx.fillStyle = cert.accent;
    ctx.font = '500 14px "IBM Plex Mono", "Noto Serif SC", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`荣誉典藏 · ${cert.year}`, 34, 48);
    ctx.font = '700 22px "Noto Serif SC", serif';
    ctx.fillText('方大同 KHALIL FONG', 34, 82);

    ctx.save();
    ctx.translate(c.width / 2, c.height * 0.5);
    ctx.strokeStyle = cert.accent;
    ctx.fillStyle = cert.accent;
    ctx.lineWidth = 2;

    ctx.save();
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-48, -48, 96, 96);
    ctx.restore();

    ctx.font = '600 18px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cert.org, 0, 0);

    ctx.save();
    ctx.rotate(-0.42);
    ctx.font = '700 54px "Noto Serif SC", Georgia, serif';
    ctx.fillText(cert.title, 0, -118);
    ctx.font = '400 26px "Instrument Serif", "Noto Serif SC", serif';
    ctx.fillText(cert.subtitle, 0, 124);
    ctx.restore();
    ctx.restore();

    ctx.fillStyle = 'rgba(236, 233, 225, 0.72)';
    ctx.font = '500 13px "IBM Plex Mono", "Noto Serif SC", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('AWARDED TO · 授予音乐人', 34, c.height - 76);
    ctx.fillStyle = cert.accent;
    ctx.font = '600 18px "Noto Serif SC", serif';
    ctx.fillText(`方大同 · ${cert.org}`, 34, c.height - 46);

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, c.width - 28, c.height - 28);

    return c;
  }

  private showCertificate(item: ProfileHonor): void {
    if (!item.cert) return;
    this.initCertRenderer();
    if (!this.certUniforms) return;
    const oldTex = this.certUniforms.uMap.value;
    const newTex = new THREE.CanvasTexture(this.renderCertificateCanvas(item));
    newTex.colorSpace = THREE.SRGBColorSpace;
    this.certUniforms.uMap.value = newTex;
    oldTex.dispose();
    this.certActive = true;
    this.certHost.classList.add('is-on');
  }

  private hideCertificate(): void {
    this.certActive = false;
    this.certHost.classList.remove('is-on');
  }

  private bindEvents(): void {
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      this.targetScrollY = Math.max(0, Math.min(this.maxScrollY, this.targetScrollY + e.deltaY * 0.92));
    };

    const onSleeveDown = (e: PointerEvent) => {
      e.stopPropagation();
      this.isDraggingSleeve = true;
      this.sleeveDragMoved = false;
      this.sleeveDragStartX = e.clientX;
      this.sleeveDragStartY = e.clientY;
      this.sleeveLastX = e.clientX;
      this.sleeveLastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!this.isDraggingSleeve) return;
      const dx = e.clientX - this.sleeveLastX;
      const dy = e.clientY - this.sleeveLastY;
      this.sleeveLastX = e.clientX;
      this.sleeveLastY = e.clientY;
      if (Math.abs(e.clientX - this.sleeveDragStartX) > 5 || Math.abs(e.clientY - this.sleeveDragStartY) > 5) {
        this.sleeveDragMoved = true;
      }
      this.targetRotY += dx * 0.55;
      this.targetRotX = Math.max(-24, Math.min(24, this.targetRotX - dy * 0.25));
    };

    const onPointerUp = () => {
      if (!this.isDraggingSleeve) return;
      this.isDraggingSleeve = false;
      if (!this.sleeveDragMoved) {
        const flipped = Math.round(this.targetRotY / 180) % 2 !== 0;
        this.targetRotY = flipped
          ? Math.round(this.targetRotY / 180) * 180 - 180
          : Math.round(this.targetRotY / 180) * 180 + 180;
        this.targetRotX = 0;
        this.tapeOut = !this.tapeOut;
        this.sleeveEl.dataset.out = String(this.tapeOut);
      }
    };

    this.root.addEventListener('wheel', onWheel, { passive: false });
    this.sleeveEl.addEventListener('pointerdown', onSleeveDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this.sleeveEl.addEventListener('pointerenter', () => {
      this.sleeveEl.dataset.out = 'true';
      this.opts.cursor.setLabel('[拖拽旋转 / 点击翻面]');
    });
    this.sleeveEl.addEventListener('pointerleave', () => {
      if (!this.tapeOut) this.sleeveEl.dataset.out = 'false';
      this.opts.cursor.setLabel('[向下滚动阅读]');
    });

    this.root.addEventListener('pointerenter', () => this.opts.cursor.setLabel('[向下滚动阅读]'));
    this.root.addEventListener('pointerleave', () => this.opts.cursor.hide());

    this.reelEl.querySelectorAll<HTMLElement>('[data-cert-idx]').forEach((btn) => {
      const idx = Number(btn.dataset.certIdx);
      const item = KHALIL_PROFILE.honors[idx];
      btn.addEventListener('pointerenter', () => {
        this.showCertificate(item);
        this.opts.cursor.setLabel('[查看纪念奖状]');
      });
      btn.addEventListener('pointerleave', () => {
        this.hideCertificate();
        this.opts.cursor.setLabel('[向下滚动阅读]');
      });
    });

    this.reelEl.querySelectorAll<HTMLAnchorElement>('a[data-internal]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        this.opts.onNavigate(a.dataset.internal!);
      });
    });

    this.cleanupListeners = () => {
      this.root.removeEventListener('wheel', onWheel);
      this.sleeveEl.removeEventListener('pointerdown', onSleeveDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }

  private measureScroll(): void {
    const rootRect = this.root.getBoundingClientRect();
    const wrapRect = this.textWrap.getBoundingClientRect();
    const viewH = this.textWrap.clientHeight;
    const reelH = this.reelEl.scrollHeight;
    this.maxScrollY = Math.max(260, reelH - viewH + 140);

    // Pre-cache all geometry ONCE outside the animation loop (zero per-frame getBoundingClientRect thrashing!)
    this.cachedViewW = rootRect.width || 1360;
    this.cachedViewH = rootRect.height || 850;
    this.cachedTextWrapTop = wrapRect.top - rootRect.top;
    this.cachedSleeveBaseW = this.sleeveEl.offsetWidth || 360;
    this.cachedSleeveBaseH = this.sleeveEl.offsetHeight || 540;

    const reelRectTop = this.reelEl.getBoundingClientRect().top;
    for (const item of this.pushItems) {
      const r = item.el.getBoundingClientRect();
      item.baseY = r.top - reelRectTop + r.height * 0.5;
      item.lastOffset = -9999;
    }
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.04, Math.max(0.002, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    // Frame-rate independent exponential smoothing (silky identical feel at 60Hz, 120Hz & 240Hz!)
    const scrollEase = 1 - Math.exp(-10.5 * dt);
    this.scrollY += (this.targetScrollY - this.scrollY) * scrollEase;
    if (Math.abs(this.targetScrollY - this.scrollY) < 0.05) {
      this.scrollY = this.targetScrollY;
    }

    // Second-order underdamped spring physics for silky 3D VHS sleeve entrance swirl & tactile flip!
    const fy = (this.targetRotY - this.rotY) * 125;
    this.rotYVel += (fy - this.rotYVel * 15.8) * dt;
    this.rotY += this.rotYVel * dt;
    if (Math.abs(this.targetRotY - this.rotY) < 0.01 && Math.abs(this.rotYVel) < 0.05) {
      this.rotY = this.targetRotY;
      this.rotYVel = 0;
    }

    const fx = (this.targetRotX - this.rotX) * 135;
    this.rotXVel += (fx - this.rotXVel * 16.5) * dt;
    this.rotX += this.rotXVel * dt;
    if (Math.abs(this.targetRotX - this.rotX) < 0.01 && Math.abs(this.rotXVel) < 0.05) {
      this.rotX = this.targetRotX;
      this.rotXVel = 0;
    }

    const scrollChanged = Math.abs(this.scrollY - this.lastAppliedScroll) > 0.02;
    const rotChanged =
      Math.abs(this.rotY - this.lastAppliedRotY) > 0.01 ||
      Math.abs(this.rotX - this.lastAppliedRotX) > 0.01;

    if (scrollChanged) {
      this.lastAppliedScroll = this.scrollY;
      this.reelEl.style.transform = `translate3d(0, ${(-this.scrollY).toFixed(2)}px, 0)`;

      const expand = Math.max(0, Math.min(1, this.scrollY / 210));
      const smoothExpand = expand * expand * (3 - 2 * expand);

      const viewH = this.cachedViewH;
      const isMobile = this.cachedViewW <= 700;
      const startY = -viewH * 0.255;
      const endY = viewH * 0.025;
      const sleeveY = startY + (endY - startY) * smoothExpand;
      const sleeveScale = (isMobile ? 0.42 : 0.31) + (1 - (isMobile ? 0.42 : 0.31)) * smoothExpand;

      this.sleeveAnchor.style.transform = `translate3d(-50%, calc(-50% + ${sleeveY.toFixed(2)}px), 0) scale(${sleeveScale.toFixed(4)})`;

      // Pure-math zero-reflow liquid text wrap around the 3D VHS sleeve (120fps silky smooth!)
      if (!isMobile) {
        const sleeveCenterY = viewH * 0.5 + sleeveY;
        const sleeveCurW = this.cachedSleeveBaseW * sleeveScale;
        const sleeveCurH = this.cachedSleeveBaseH * sleeveScale;
        const halfZone = sleeveCurH * 0.72 + 44;
        const pushMax = sleeveCurW * 0.62 + 48;

        for (const item of this.pushItems) {
          const lineCenterY = this.cachedTextWrapTop + item.baseY - this.scrollY;
          const dist = Math.abs(lineCenterY - sleeveCenterY);
          let offset = 0;
          if (dist < halfZone && smoothExpand > 0.02) {
            const norm = Math.max(0, 1 - dist / halfZone);
            const curve = Math.pow(Math.sin(norm * Math.PI * 0.5), 0.78);
            offset = item.dir * pushMax * curve * Math.min(1, smoothExpand * 1.15) * item.mult;
          }
          if (Math.abs(offset - item.lastOffset) > 0.08) {
            item.lastOffset = offset;
            item.el.style.transform = `translate3d(${offset.toFixed(2)}px, 0, 0)`;
          }
        }
      }
    }

    if (rotChanged) {
      this.lastAppliedRotY = this.rotY;
      this.lastAppliedRotX = this.rotX;
      this.spinEl.style.transform = `rotateX(${this.rotX.toFixed(2)}deg) rotateY(${this.rotY.toFixed(2)}deg)`;

      // Dynamic laminated specular glint sweeping across the 3D sleeve cover as it rotates!
      if (this.sleeveGlintEl) {
        const glintShift = Math.sin((this.rotY * Math.PI) / 180) * 65;
        this.sleeveGlintEl.style.transform = `translate3d(${glintShift.toFixed(2)}%, 0, 0) skewX(-18deg)`;
      }
    }

    if (this.certActive && this.certRenderer && this.certScene && this.certCamera && this.certUniforms) {
      this.certUniforms.uTime.value = performance.now() * 0.001;
      this.certRenderer.render(this.certScene, this.certCamera);
    }
  };

  public destroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.cleanupListeners();
    if (this.certRenderer) releaseWebGLRenderer(this.certRenderer);
    this.opts.cursor.hide();
    this.root.remove();
  }
}
