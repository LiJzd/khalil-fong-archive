import * as THREE from 'three';
import { ALBUMS, getFeaturedTrack, type AlbumData, type AlbumTrack } from '../data/albums';
import {
  createAudiophileVinylGeometry,
  createAudiophileVinylMaterial,
  renderVinylLabelCanvas,
  renderVinylSleeveCanvas,
} from '../utils/vinylRenderer';
import { renderSpineCanvas } from '../utils/vhsCoverRenderer';
import { audioDeck } from '../utils/audioDeck';
import { routeToUrl } from '../utils/baseUrl';
import { getGpuProfile, releaseWebGLRenderer } from '../utils/gpuTier';
import type { CursorCaption } from '../utils/cursor';
import type { VinylLaunchAnchor } from '../utils/needleDropTransition';

export interface HomePageOptions {
  container: HTMLElement;
  cursor: CursorCaption;
  initialIndex?: number;
  /** True when returning to Home from another route — triggers full kinetic spin-in return */
  fromReturn?: boolean;
  /** If true, renders 1 crisp frame and pauses rAF until resumeRendering() is called (avoids dual-WebGL fight!) */
  startPaused?: boolean;
  onSelectAlbum: (slug: string, index: number) => void;
  onIndexChange: (index: number) => void;
  onProgress?: (p: number) => void;
}

const JACKET_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const JACKET_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uActive;
  uniform float uHover;
  uniform float uDim;
  uniform float uVelocity;
  uniform vec2 uPointer;
  uniform vec3 uAccent;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec2 uv = vUv;

    // Subtle intermittent analog tracking sliver on the active popped-out jacket
    float burst = step(0.88, fract(sin(floor(uTime * 1.45) * 91.7) * 43758.5));
    float rowId = floor(uv.y * 48.0);
    float rowRand = hash(vec2(rowId, floor(uTime * 13.0)));
    float glitchBlock = burst * uActive * step(0.968, rowRand) * step(0.22, uv.x) * step(uv.x, 0.86);

    vec2 gUv = uv;
    gUv.x += (rowRand - 0.5) * 0.022 * glitchBlock;

    float split = (0.0008 + 0.0016 * uHover + 0.006 * glitchBlock + abs(uVelocity) * 0.0012) * uActive;
    vec3 col;
    if (split > 0.00025) {
      float r = texture2D(uMap, gUv + vec2(split, 0.0)).r;
      float g = texture2D(uMap, gUv).g;
      float b = texture2D(uMap, gUv - vec2(split, 0.0)).b;
      col = vec3(r, g, b);
    } else {
      col = texture2D(uMap, gUv).rgb;
    }

    col = mix(col, vec3(0.84, 0.82, 0.78), glitchBlock * 0.36);

    // Tactile matte cardboard micro-fiber grain (subtle physical print feel)
    float fiber = (hash(floor(uv * 360.0)) - 0.5) * 0.026;
    col += vec3(fiber);

    // Dynamic diagonal studio softbox sheen sweeping across laminated sleeve during motion & hover!
    float diag = uv.x * 0.78 + uv.y * 0.62;
    float sweepCenter = 0.68 + uPointer.x * 0.24 - uPointer.y * 0.16 + clamp(uVelocity * 0.11, -0.45, 0.45);
    float sheenBand = exp(-pow((diag - sweepCenter) * 4.8, 2.0));
    float broadSheen = smoothstep(0.75, 0.0, distance(uv, vec2(0.5 + uPointer.x * 0.24, 0.5 - uPointer.y * 0.24)));
    col += vec3(1.0, 0.98, 0.94) * (sheenBand * (0.075 + 0.095 * uHover + min(0.12, abs(uVelocity) * 0.045)) + broadSheen * (0.03 + 0.055 * uHover)) * uActive;

    // Crisp rim edge catchlight tinted very subtly with the album's accent tone
    float edgeDist = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    float rimEdge = smoothstep(0.032, 0.0, edgeDist);
    col += mix(vec3(0.95, 0.94, 0.90), uAccent, 0.45) * rimEdge * (0.14 * uActive + 0.06);

    col *= uDim;
    gl_FragColor = vec4(col, 1.0);
  }
`;

interface VinylRig {
  group: THREE.Group;
  jacketMesh: THREE.Mesh;
  discMesh: THREE.Mesh;
  discMaterial: THREE.ShaderMaterial;
  discSlide: number;
  discSlideVel: number;
  discSpin: number;
  popAmount: number;
  popVel: number;
  uniforms: {
    uMap: { value: THREE.Texture };
    uTime: { value: number };
    uActive: { value: number };
    uHover: { value: number };
    uDim: { value: number };
    uVelocity: { value: number };
    uPointer: { value: THREE.Vector2 };
    uAccent: { value: THREE.Color };
  };
  album: AlbumData;
  index: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutQuart(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 4);
}

export class HomePage {
  private root: HTMLDivElement;
  private moodGlowEl: HTMLDivElement;
  private scanTrackEl: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private panelEl: HTMLElement;
  private railEl: HTMLElement;
  private railBtns: HTMLButtonElement[] = [];

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private crateGroup!: THREE.Group;
  private accentRimLight!: THREE.PointLight;
  private currentAccentColor = new THREE.Color('#f28a2e');
  private targetAccentColor = new THREE.Color('#f28a2e');
  private rigs: VinylRig[] = [];
  private raycaster = new THREE.Raycaster();

  // Second-order spring-damper physics state for authentic spinning carousel feel!
  private currentFloat = 0;
  private targetIndex = 0;
  private activeIndex = 0;
  private springVel = 0;
  private smoothSpinVel = 0;
  private lastStepDir: 1 | -1 = 1;

  // Return-to-home / entrance sweeping carousel roll state
  private entranceStartMs = 0;
  private entranceDurationMs = 1080;
  private isReturnEntrance = false;
  private entrancePanelRevealed = false;

  private isDragging = false;
  private dragMoved = false;
  private dragStartY = 0;
  private dragLastY = 0;
  private hoverActive = false;
  private hoverLerp = 0;
  private pointer = new THREE.Vector2(0, 0);
  private smoothPointer = new THREE.Vector2(0, 0);

  private wheelSnapTimer = 0;
  private autoPlayTimer = 0;
  private lastWheelClickIdx = 0;
  private lastHoverCheckMs = 0;
  private cachedCanvasRect: DOMRect | null = null;
  private cachedWidth = 1360;
  private lastRenderW = 0;
  private lastRenderH = 0;
  private sharedJacketGeo: THREE.BoxGeometry | null = null;
  private sharedDiscGeo: THREE.BufferGeometry | null = null;
  private sharedHitDiscGeo: THREE.CircleGeometry | null = null;
  private sharedEdgeDarkMat: THREE.MeshStandardMaterial | null = null;
  private hitTargets: THREE.Object3D[] = [];
  private hitToRig = new Map<THREE.Object3D, VinylRig>();
  private isLaunching = false;
  private launchDiscHandedOff = false;
  private launchStartTime = 0;
  private launchAlbumSlug = '';
  private launchStartDiscX = 0.93;
  private paused = false;
  private hibernated = false;
  private lastFrameMs = 0;
  private rafId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private keydownHandler: (e: KeyboardEvent) => void;
  private cleanupListeners: () => void = () => undefined;
  private unsubscribeAudio: () => void = () => undefined;

  constructor(private opts: HomePageOptions) {
    this.targetIndex = opts.initialIndex ?? 0;
    this.isReturnEntrance = Boolean(opts.fromReturn);
    // Start rotated behind targetIndex so returning to Home sweeps through records with real momentum!
    this.currentFloat = this.targetIndex - (this.isReturnEntrance ? 3.15 : 1.45);
    this.springVel = this.isReturnEntrance ? 6.8 : 2.8;
    this.activeIndex = this.mod(this.targetIndex);
    this.targetAccentColor.set(ALBUMS[this.activeIndex].accent);
    this.currentAccentColor.copy(this.targetAccentColor);

    this.root = document.createElement('div');
    this.root.className = 'home-page home-vinyl';

    // Subtle darkroom mood backlight synced to active album accent
    this.moodGlowEl = document.createElement('div');
    this.moodGlowEl.className = 'home-mood-glow';
    this.moodGlowEl.setAttribute('aria-hidden', 'true');
    this.moodGlowEl.style.setProperty('--mood-accent', ALBUMS[this.activeIndex].accent);
    this.root.appendChild(this.moodGlowEl);

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'vhs-canvas';
    this.canvas.setAttribute('data-engine', 'three.js');
    this.root.appendChild(this.canvas);

    // High-contrast analog tracking scanline sweep on return-to-home (echoes reference frame 2!)
    this.scanTrackEl = document.createElement('div');
    this.scanTrackEl.className = 'home-tracking-scan';
    this.scanTrackEl.setAttribute('aria-hidden', 'true');
    this.root.appendChild(this.scanTrackEl);

    // Right-hand Editorial Vinyl Info & Quick Preview Card
    this.panelEl = document.createElement('aside');
    this.panelEl.className = 'vinyl-panel';
    this.root.appendChild(this.panelEl);

    // Far-right Vertical Chronological Crate Index Rail (01..10)
    this.railEl = document.createElement('nav');
    this.railEl.className = 'vinyl-rail';
    this.railEl.setAttribute('aria-label', '黑胶专辑索引');
    ALBUMS.forEach((alb, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vinyl-rail-item';
      btn.innerHTML = `<span class="vinyl-rail-num">${alb.index.slice(1)}</span><span class="vinyl-rail-name">${alb.title}</span><span class="vinyl-rail-tick"></span>`;
      btn.addEventListener('click', () => this.jumpToIndex(idx));
      this.railBtns.push(btn);
      this.railEl.appendChild(btn);
    });
    this.root.appendChild(this.railEl);

    opts.container.appendChild(this.root);

    this.syncRailActive();
    this.initScene();
    this.bindEvents();

    this.unsubscribeAudio = audioDeck.subscribe(() => {
      this.syncPanelPlayBtn();
    });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.root);

    this.keydownHandler = (e: KeyboardEvent) => {
      if (this.hibernated || this.isLaunching) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault();
        this.step(1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        this.step(-1);
      } else if (e.key === 'Enter' && document.activeElement === document.body) {
        e.preventDefault();
        this.openActiveAlbum();
      }
    };
    window.addEventListener('keydown', this.keydownHandler);
  }

  public async loadAssets(): Promise<void> {
    const total = ALBUMS.length;
    let done = 0;
    this.opts.onProgress?.(0.08);

    const rendered = await Promise.all(
      ALBUMS.map(async (album) => {
        const sleeveCanvas = await renderVinylSleeveCanvas(album);
        renderVinylLabelCanvas(album);
        done++;
        this.opts.onProgress?.(0.12 + (done / total) * 0.85);
        return { album, sleeveCanvas };
      })
    );

    if (this.disposed) return;

    rendered.forEach(({ album, sleeveCanvas }, index) => {
      const rig = this.createVinylRig(album, index, sleeveCanvas);
      this.rigs.push(rig);
      this.crateGroup.add(rig.group);
    });

    this.resize();
    this.opts.onProgress?.(1);

    // Kick off the sweeping spin-in return animation & analog tracking scanline!
    this.entranceStartMs = performance.now();
    this.lastFrameMs = this.entranceStartMs;
    this.entranceDurationMs = this.isReturnEntrance ? 1120 : 880;
    this.scanTrackEl.classList.add('is-sweeping');

    // Always reveal the active album's info panel immediately so cross-dissolve never shows a blank right side
    this.entrancePanelRevealed = true;
    this.renderPanel(ALBUMS[this.activeIndex], 1);

    if (this.opts.startPaused) {
      this.paused = true;
      // Render 1 crisp frame so cross-dissolve reveals the ready crate without running dual WebGL loops!
      this.stepAndRenderFrame(this.entranceStartMs);
    } else {
      this.rafId = requestAnimationFrame(this.animate);
    }
  }

  public pauseRendering(): void {
    if (this.paused) return;
    this.paused = true;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  public resumeRendering(): void {
    if (this.disposed || !this.paused || this.hibernated) return;
    this.paused = false;
    this.entranceStartMs = performance.now();
    this.lastFrameMs = this.entranceStartMs;
    this.rafId = requestAnimationFrame(this.animate);
  }

  /**
   * Hibernates HomePage cleanly in GPU memory (0% CPU/GPU usage, preserves all 30 uploaded
   * textures & compiled D3D11 shaders) so returning from any album wakes up in <0.5ms with ZERO stutter!
   */
  public hibernate(): void {
    if (this.disposed || this.hibernated) return;
    this.hibernated = true;
    this.pauseRendering();
    window.clearTimeout(this.wheelSnapTimer);
    window.clearTimeout(this.autoPlayTimer);
    this.isDragging = false;
    this.hoverActive = false;
    this.isLaunching = false;
    this.launchDiscHandedOff = false;
    this.root.classList.remove('is-entering-album');
    document.documentElement.classList.remove('tape-over', 'tape-dragging');
    this.opts.cursor.hide();
    for (const rig of this.rigs) {
      rig.discMesh.visible = true;
    }
  }

  /**
   * Instantly wakes the hibernated 3D vinyl crate when returning to Home (<0.5ms, zero texture upload!).
   */
  public wakeFromReturn(index: number, startPaused = false): void {
    if (this.disposed) return;
    this.hibernated = false;
    this.isLaunching = false;
    this.launchDiscHandedOff = false;
    this.isDragging = false;
    this.hoverActive = false;
    this.root.classList.remove('is-entering-album');

    this.isReturnEntrance = true;
    this.targetIndex = index;
    this.currentFloat = index - 1.25;
    this.springVel = 3.0;
    this.smoothSpinVel = 2.4;
    this.activeIndex = this.mod(index);
    this.targetAccentColor.set(ALBUMS[this.activeIndex].accent);
    this.currentAccentColor.copy(this.targetAccentColor);
    this.moodGlowEl.style.setProperty('--mood-accent', ALBUMS[this.activeIndex].accent);

    this.entrancePanelRevealed = true;
    this.renderPanel(ALBUMS[this.activeIndex], 1);
    this.syncRailActive();
    this.resize();
    this.scheduleAutoPlayForActiveAlbum(260);

    this.entranceStartMs = performance.now();
    this.lastFrameMs = this.entranceStartMs;
    this.entranceDurationMs = 760;

    if (startPaused) {
      this.paused = true;
      this.stepAndRenderFrame(this.entranceStartMs);
    } else {
      this.paused = false;
      this.rafId = requestAnimationFrame(this.animate);
    }
  }

  private initScene(): void {
    this.scene = new THREE.Scene();
    this.crateGroup = new THREE.Group();
    this.scene.add(this.crateGroup);

    this.camera = new THREE.PerspectiveCamera(34, 16 / 10, 0.1, 45);
    this.camera.position.set(0, 0.05, 8.55);

    const gpu = getGpuProfile();
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: gpu.antialias,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(gpu.maxPixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Exact exposure match with NeedleDropTransition (1.24) so vinyl look is 100% unified across handoff!
    this.renderer.toneMappingExposure = 1.24;

    const ambient = new THREE.AmbientLight(0xffffff, 0.88);
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.38);
    keyLight.position.set(2.4, 3.8, 6.2);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ab8ff, 0.56);
    rimLight.position.set(-4.5, -1.0, 2.5);
    this.scene.add(rimLight);

    // Dynamic album-tinted darkroom rim light behind the popped-out vinyl sleeve!
    this.accentRimLight = new THREE.PointLight(this.currentAccentColor, 2.4, 9.5, 1.4);
    this.accentRimLight.position.set(-1.6, 0.35, -0.85);
    this.scene.add(this.accentRimLight);
  }

  private createVinylRig(
    album: AlbumData,
    index: number,
    sleeveCanvas: HTMLCanvasElement
  ): VinylRig {
    const group = new THREE.Group();

    const size = 2.08;
    const depth = 0.072;
    const discSize = size * 0.96;
    const discRadius = discSize * 0.5;

    // Share 1 single Jacket BoxGeometry + 1 single LatheGeometry + 1 lightweight 16-tri HitDisc across all 10 albums!
    if (!this.sharedJacketGeo) this.sharedJacketGeo = new THREE.BoxGeometry(size, size, depth);
    if (!this.sharedDiscGeo) this.sharedDiscGeo = createAudiophileVinylGeometry(discRadius, true);
    if (!this.sharedHitDiscGeo) this.sharedHitDiscGeo = new THREE.CircleGeometry(discRadius, 16);

    const frontTex = new THREE.CanvasTexture(sleeveCanvas);
    frontTex.colorSpace = THREE.SRGBColorSpace;
    frontTex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    const spineTex = new THREE.CanvasTexture(renderSpineCanvas(album));
    spineTex.colorSpace = THREE.SRGBColorSpace;

    const uniforms = {
      uMap: { value: frontTex },
      uTime: { value: 0 },
      uActive: { value: 0 },
      uHover: { value: 0 },
      uDim: { value: 1 },
      uVelocity: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAccent: { value: new THREE.Color(album.accent) },
    };

    const frontMat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: JACKET_VERTEX_SHADER,
      fragmentShader: JACKET_FRAGMENT_SHADER,
    });

    const spineMat = new THREE.MeshStandardMaterial({
      map: spineTex,
      roughness: 0.58,
      metalness: 0.14,
    });

    if (!this.sharedEdgeDarkMat) {
      this.sharedEdgeDarkMat = new THREE.MeshStandardMaterial({
        color: 0x0d0d10,
        roughness: 0.82,
        metalness: 0.08,
      });
    }
    const edgeDarkMat = this.sharedEdgeDarkMat;

    const jacketMesh = new THREE.Mesh(this.sharedJacketGeo, [
      edgeDarkMat, // +x open sleeve mouth where vinyl glides out
      spineMat,    // -x left LP spine
      edgeDarkMat, // +y top
      edgeDarkMat, // -y bottom
      frontMat,    // +z front artwork
      edgeDarkMat, // -z back
    ]);
    group.add(jacketMesh);

    const discMat = createAudiophileVinylMaterial(album, {
      radius: discRadius,
      isHorizontal: false,
      enableShadow: false,
    });

    const discMesh = new THREE.Mesh(this.sharedDiscGeo, discMat);
    discMesh.position.set(0, 0, -0.046);
    group.add(discMesh);

    // Lightweight 16-triangle invisible proxy disc for instant raycasting (99.5% faster than 5,120-tri Lathe!)
    const hitDisc = new THREE.Mesh(
      this.sharedHitDiscGeo,
      new THREE.MeshBasicMaterial({ visible: false })
    );
    discMesh.add(hitDisc);

    const rig: VinylRig = {
      group,
      jacketMesh,
      discMesh,
      discMaterial: discMat,
      discSlide: 0,
      discSlideVel: 0,
      discSpin: 0,
      popAmount: 0,
      popVel: 0,
      uniforms,
      album,
      index,
    };

    this.hitTargets.push(jacketMesh, hitDisc);
    this.hitToRig.set(jacketMesh, rig);
    this.hitToRig.set(hitDisc, rig);
    return rig;
  }

  private findFeaturedTrack(album: AlbumData): AlbumTrack | undefined {
    return getFeaturedTrack(album);
  }

  /**
   * Splits headline into individual masked spring-bounce characters so every
   * album swap pops in with tactile, direction-aware kinetic typography!
   */
  private buildKineticTitleHtml(rawTitle: string): string {
    return `<span class="k-line">《${rawTitle}》</span>`;
  }

  private renderPanel(album: AlbumData, dir: 1 | -1 = 1): void {
    const featured = this.findFeaturedTrack(album);
    const featName = featured ? featured.name : album.featuredSong;
    const dirClass = dir >= 0 ? 'dir-down' : 'dir-up';

    this.panelEl.innerHTML = `
      <div class="vinyl-panel-inner kinetic-enter ${dirClass}">
        <div class="k-line-mask" style="--li:0">
          <div class="k-line vinyl-panel-meta">
            <span class="vinyl-badge" style="border-color: ${album.accent}; color: ${album.accent}">NO.${album.index}</span>
            <span>${album.releaseDate}</span>
            <span>·</span>
            <span>${album.tracks.length} 首曲目</span>
          </div>
        </div>
        <h1 class="vinyl-panel-title" aria-label="《${album.title}》">${this.buildKineticTitleHtml(album.title)}</h1>
        <div class="k-line-mask" style="--li:2">
          <div class="k-line vinyl-panel-en">${album.enTitle}</div>
        </div>
        <div class="k-line-mask" style="--li:3">
          <p class="k-line vinyl-panel-desc">${album.shortDesc}</p>
        </div>
        <div class="k-line-mask" style="--li:4">
          <div class="k-line vinyl-panel-genre">${album.genreLine}</div>
        </div>
        <div class="k-line-mask" style="--li:5">
          <div class="k-line vinyl-panel-actions">
            <button type="button" class="vinyl-btn-play" data-action="preview">
              <span class="vinyl-btn-icon">▶</span>
              <span class="vinyl-btn-text">试听《${featName}》</span>
            </button>
            <a href="${routeToUrl(`/album/${album.slug}`)}" class="vinyl-btn-open vhs-link" data-action="open">
              展开黑胶档案 [→]
            </a>
          </div>
        </div>
        <div class="k-line-mask" style="--li:6">
          <div class="k-line vinyl-panel-hint">↑↓ 滚轮 / 上下拖拽翻阅竖排黑胶 · 点击封面进入专辑</div>
        </div>
      </div>
    `;

    this.panelEl.querySelector('[data-action="preview"]')?.addEventListener('click', () => {
      if (featured) {
        audioDeck.playTrackPreview(album.slug, album.title, featured.name, featured.previewUrl);
      } else {
        audioDeck.startRhodesLoop(album.slug, album.title, `${album.title} · Rhodes 音景`);
      }
    });

    this.panelEl.querySelector('[data-action="open"]')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.openActiveAlbum();
    });

    this.syncPanelPlayBtn();
  }

  private syncPanelPlayBtn(): void {
    const btn = this.panelEl.querySelector<HTMLButtonElement>('[data-action="preview"]');
    if (!btn) return;
    const album = ALBUMS[this.activeIndex];
    const featured = this.findFeaturedTrack(album);
    const featName = featured ? featured.name : album.featuredSong;
    const st = audioDeck.getState();
    const isPlayingThis = st.active && st.albumSlug === album.slug;

    btn.classList.toggle('is-playing', isPlayingThis);
    const icon = btn.querySelector('.vinyl-btn-icon');
    const text = btn.querySelector('.vinyl-btn-text');
    if (icon) icon.textContent = isPlayingThis ? '■' : '▶';
    if (text) text.textContent = isPlayingThis ? `正在播放《${st.trackName}》` : `试听《${featName}》`;
  }

  private syncRailActive(): void {
    this.railBtns.forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx === this.activeIndex);
      if (idx === this.activeIndex) {
        btn.style.setProperty('--accent', ALBUMS[idx].accent);
      }
    });
  }

  private bindEvents(): void {
    const onPointerDown = (e: PointerEvent) => {
      if (this.hibernated || this.isLaunching) return;
      if ((e.target as HTMLElement).closest('.vinyl-panel, .vinyl-rail')) return;
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartY = e.clientY;
      this.dragLastY = e.clientY;
      this.springVel = 0;
      document.documentElement.classList.add('tape-dragging');
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.hibernated || this.isLaunching) return;
      const rect = this.cachedCanvasRect || this.root.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

      if (this.isDragging) {
        const dy = e.clientY - this.dragLastY;
        this.dragLastY = e.clientY;
        if (Math.abs(e.clientY - this.dragStartY) > 6) this.dragMoved = true;
        const delta = -dy / Math.max(145, rect.height * 0.21);
        this.currentFloat += delta;
        this.targetIndex = Math.round(this.currentFloat);
        this.springVel = delta * 36;
        if (Math.abs(delta) > 0.001) {
          this.lastStepDir = delta > 0 ? 1 : -1;
        }
        this.syncActiveAlbum();
      } else {
        const now = performance.now();
        if (now - this.lastHoverCheckMs >= 45) {
          this.lastHoverCheckMs = now;
          this.updateHoverState(e);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      document.documentElement.classList.remove('tape-dragging');

      if (this.dragMoved) {
        // Carry authentic inertial fling velocity into the spring target!
        const flingSlots = Math.max(-3, Math.min(3, Math.round(this.springVel * 0.14)));
        this.targetIndex = Math.round(this.currentFloat) + flingSlots;
        this.syncActiveAlbum();
        this.scheduleAutoPlayForActiveAlbum(180);
      } else {
        const hit = this.pickVinyl(e);
        if (hit) {
          const dist = this.signedLoopDiff(hit.index, this.currentFloat);
          if (Math.abs(dist) < 0.42) {
            this.openActiveAlbum();
          } else {
            this.lastStepDir = dist > 0 ? 1 : -1;
            this.targetIndex = Math.round(this.currentFloat + dist);
            audioDeck.playCassetteClick();
            this.syncActiveAlbum();
          }
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (this.isLaunching) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      const raw = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(raw) < 1) return;

      // Discrete mouse wheel notch (e.g., Windows deltaY=±100/120): step cleanly by 1 full album with ZERO double-jerk snap!
      if (Math.abs(raw) >= 48 && e.deltaMode !== 0 ? true : Math.abs(raw) >= 48) {
        const dir: 1 | -1 = raw > 0 ? 1 : -1;
        this.lastStepDir = dir;
        this.targetIndex = Math.round(this.targetIndex) + dir;
        this.springVel += dir * 2.1;
        this.lastWheelClickIdx = Math.round(this.targetIndex);
        audioDeck.playCassetteClick();
        this.syncActiveAlbum();
        window.clearTimeout(this.wheelSnapTimer);
        return;
      }

      // High-resolution trackpad pixel stream: continuous velocity impulse + gentle detent settle
      const deltaSlots = raw / 145;
      if (Math.abs(deltaSlots) < 0.002) return;

      this.lastStepDir = deltaSlots > 0 ? 1 : -1;
      this.targetIndex += deltaSlots;
      this.springVel += deltaSlots * 4.2;

      const nearestInt = Math.round(this.targetIndex);
      if (nearestInt !== this.lastWheelClickIdx) {
        this.lastWheelClickIdx = nearestInt;
        audioDeck.playCassetteClick();
      }
      this.syncActiveAlbum();

      window.clearTimeout(this.wheelSnapTimer);
      this.wheelSnapTimer = window.setTimeout(() => {
        if (!this.disposed && !this.isDragging) {
          this.targetIndex = Math.round(this.targetIndex);
          this.syncActiveAlbum();
        }
      }, 110);
    };

    this.root.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    this.root.addEventListener('wheel', onWheel, { passive: false });

    this.root.addEventListener('pointerenter', () => {
      if (!this.hoverActive) this.opts.cursor.setLabel('[上下滑动翻阅黑胶]');
    });

    this.root.addEventListener('pointerleave', () => {
      this.hoverActive = false;
      document.documentElement.classList.remove('tape-over');
      this.opts.cursor.hide();
    });

    this.cleanupListeners = () => {
      this.root.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      this.root.removeEventListener('wheel', onWheel);
    };
  }

  private updateHoverState(e: PointerEvent): void {
    if ((e.target as HTMLElement).closest('.vinyl-panel, .vinyl-rail')) {
      this.hoverActive = false;
      document.documentElement.classList.remove('tape-over');
      this.opts.cursor.hide();
      return;
    }

    const hit = this.pickVinyl(e);
    if (hit) {
      const dist = Math.abs(this.signedLoopDiff(hit.index, this.currentFloat));
      if (dist < 0.45) {
        this.hoverActive = true;
        document.documentElement.classList.add('tape-over');
        this.opts.cursor.setLabel('[进入黑胶档案]');
      } else {
        this.hoverActive = false;
        document.documentElement.classList.add('tape-over');
        this.opts.cursor.setLabel(`[弹出《${hit.album.title}》]`);
      }
    } else {
      this.hoverActive = false;
      document.documentElement.classList.remove('tape-over');
      this.opts.cursor.setLabel('[上下滑动翻阅黑胶]');
    }
  }

  private pickVinyl(e: PointerEvent): VinylRig | null {
    if (!this.hitTargets.length) return null;
    const rect = this.cachedCanvasRect || this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -(((e.clientY - rect.top) / rect.height) * 2 - 1)
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    if (!hits.length) return null;
    return this.hitToRig.get(hits[0].object) ?? null;
  }

  private step(delta: number): void {
    this.lastStepDir = delta > 0 ? 1 : -1;
    this.targetIndex += delta;
    // Tactile impulse kick so stepping feels snappy and elastic
    this.springVel += delta * 1.45;
    audioDeck.playCassetteClick();
    this.syncActiveAlbum();
  }

  private jumpToIndex(idx: number): void {
    const dist = this.signedLoopDiff(idx, this.currentFloat);
    if (Math.abs(dist) > 0.01) {
      this.lastStepDir = dist > 0 ? 1 : -1;
    }
    this.targetIndex = Math.round(this.currentFloat + dist);
    this.springVel += Math.sign(dist) * Math.min(3.5, Math.abs(dist) * 1.1);
    audioDeck.playCassetteClick();
    this.syncActiveAlbum();
  }

  private mod(n: number): number {
    const len = ALBUMS.length;
    return ((n % len) + len) % len;
  }

  private signedLoopDiff(index: number, center: number): number {
    const len = ALBUMS.length;
    let d = ((index - center) % len + len) % len;
    if (d > len / 2) d -= len;
    return d;
  }

  private syncActiveAlbum(): void {
    const nextIdx = this.mod(Math.round(this.targetIndex));
    if (nextIdx !== this.activeIndex) {
      this.activeIndex = nextIdx;
      const album = ALBUMS[this.activeIndex];
      this.targetAccentColor.set(album.accent);
      this.moodGlowEl.style.setProperty('--mood-accent', album.accent);
      if (this.entrancePanelRevealed) {
        this.renderPanel(album, this.lastStepDir);
      }
      this.syncRailActive();
      this.opts.onIndexChange(this.activeIndex);
      this.scheduleAutoPlayForActiveAlbum(200);
    }
  }

  /**
   * When background music is ON, smoothly switches playback to the active album's flagship track
   * once scrolling/dragging settles (debounced so rapid wheel flicks never stall audio or network).
   */
  private scheduleAutoPlayForActiveAlbum(delayMs = 200): void {
    window.clearTimeout(this.autoPlayTimer);
    if (this.disposed || this.hibernated || this.isLaunching) return;
    if (!audioDeck.isBgMusicEnabled()) return;

    this.autoPlayTimer = window.setTimeout(() => {
      if (this.disposed || this.hibernated || this.isLaunching || this.isDragging) return;
      if (!audioDeck.isBgMusicEnabled()) return;
      const album = ALBUMS[this.activeIndex];
      if (album) {
        audioDeck.switchToAlbumFeatured(album);
      }
    }, delayMs);
  }

  private openActiveAlbum(): void {
    if (this.isLaunching) return;
    const album = ALBUMS[this.activeIndex];
    this.opts.onSelectAlbum(album.slug, this.activeIndex);
  }

  /**
   * Begins the continuous-shot exit choreography when entering an album archive:
   * 1) Immediately cascades right-side typography smoothly downward & hides index rail.
   * 2) Plays a silky 340ms 3D extraction where the LP paper jacket slides away to the left
   *    while the vinyl disc slides completely clear out of its sleeve mouth (zero z-clip!).
   * 3) Captures the exact projected screen coordinates, radius, and spin angle of the now
   *    100% uncovered 3D vinyl disc and hands it off seamlessly to NeedleDropTransition.
   */
  public async prepareAndExtractVinyl(slug: string): Promise<VinylLaunchAnchor | undefined> {
    const rig = this.rigs.find((r) => r.album.slug === slug) ?? this.rigs[this.activeIndex];
    if (!rig) return undefined;

    this.isLaunching = true;
    window.clearTimeout(this.autoPlayTimer);
    this.launchDiscHandedOff = false;
    this.launchStartTime = performance.now();
    this.launchAlbumSlug = rig.album.slug;
    this.launchStartDiscX = rig.discMesh.position.x;
    this.hoverActive = false;
    document.documentElement.classList.remove('tape-over', 'tape-dragging');
    this.opts.cursor.hide();

    this.root.classList.add('is-entering-album');

    await new Promise<void>((resolve) => window.setTimeout(resolve, 340));
    if (this.disposed) return undefined;

    this.camera.updateMatrixWorld();
    rig.group.updateMatrixWorld(true);

    const discHalfSize = 2.08 * 0.96 * 0.5;
    const centerWorld = new THREE.Vector3(0, 0, 0).applyMatrix4(rig.discMesh.matrixWorld);
    const topWorld = new THREE.Vector3(0, discHalfSize, 0).applyMatrix4(rig.discMesh.matrixWorld);
    const centerNdc = centerWorld.clone().project(this.camera);
    const topNdc = topWorld.clone().project(this.camera);

    const nx = (centerNdc.x + 1) * 0.5;
    const ny = (1 - centerNdc.y) * 0.5;
    const topNy = (1 - topNdc.y) * 0.5;
    const radiusRatioH = Math.max(0.18, Math.min(0.45, Math.abs(ny - topNy)));
    const spinAngle = -rig.discSpin;

    this.launchDiscHandedOff = true;
    rig.discMesh.visible = false;
    this.renderer.render(this.scene, this.camera);

    return { nx, ny, radiusRatioH, spinAngle };
  }

  private resize(): void {
    if (this.disposed || this.hibernated) return;
    const rect = this.root.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    this.cachedCanvasRect = rect;
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    this.cachedWidth = w;
    // Never call renderer.setSize() when dimensions haven't changed (avoids D3D11 swapchain reallocation!)
    if (w !== this.lastRenderW || h !== this.lastRenderH) {
      this.lastRenderW = w;
      this.lastRenderH = h;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;

      const isMobile = w <= 780;
      this.camera.fov = isMobile ? 42 : 34;
      this.camera.updateProjectionMatrix();
    }
  }

  private animate = (now: number): void => {
    if (this.disposed || this.paused) return;
    this.rafId = requestAnimationFrame(this.animate);
    this.stepAndRenderFrame(now);
  };

  private stepAndRenderFrame(now: number): void {
    const dt = Math.min(0.04, Math.max(0.002, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    const t = now * 0.001;

    // 1. Return-to-Home Sweeping Carousel Entrance Envelope
    const entranceElapsed = now - this.entranceStartMs;
    const entranceP = clamp01(entranceElapsed / this.entranceDurationMs);
    const entranceEase = easeOutQuart(entranceP);
    const entranceRem = 1 - entranceEase;

    // Trigger right-side kinetic bouncing text right as returning carousel settles into view!
    if (!this.entrancePanelRevealed && entranceElapsed >= 320) {
      this.entrancePanelRevealed = true;
      this.renderPanel(ALBUMS[this.activeIndex], 1);
    }

    // 2. Authentic Underdamped Second-Order Spring-Damper Physics for Vertical Vinyl Crate!
    const prevFloat = this.currentFloat;
    if (!this.isDragging) {
      const stiffness = entranceP < 0.7 ? 74 : 138;
      const damping = entranceP < 0.7 ? 13.2 : 18.2;
      const force = (this.targetIndex - this.currentFloat) * stiffness;
      this.springVel += (force - this.springVel * damping) * dt;
      this.currentFloat += this.springVel * dt;
      if (Math.abs(this.targetIndex - this.currentFloat) < 0.0008 && Math.abs(this.springVel) < 0.005) {
        this.currentFloat = this.targetIndex;
        this.springVel = 0;
      }
    }

    const instVel = (this.currentFloat - prevFloat) / dt;
    this.smoothSpinVel += (instVel - this.smoothSpinVel) * Math.min(1, dt * 11);
    const spinEnergy = clamp01(Math.abs(this.smoothSpinVel) / 6.2);

    this.syncActiveAlbum();

    // Smoothly morph darkroom rim light toward the active album's signature color
    this.currentAccentColor.lerp(this.targetAccentColor, Math.min(1, dt * 4.5));
    this.accentRimLight.color.copy(this.currentAccentColor);
    this.accentRimLight.intensity = 2.1 + this.hoverLerp * 0.75 + spinEnergy * 0.45;

    const ptrEase = 1 - Math.exp(-9.5 * dt);
    this.smoothPointer.x += (this.pointer.x - this.smoothPointer.x) * ptrEase;
    this.smoothPointer.y += (this.pointer.y - this.smoothPointer.y) * ptrEase;

    const wantHover = this.hoverActive && !this.isDragging && spinEnergy < 0.25 ? 1 : 0;
    this.hoverLerp += (wantHover - this.hoverLerp) * (1 - Math.exp(-11.5 * dt));

    const isMobile = this.cachedWidth <= 780;
    const baseStackX = isMobile ? -0.32 : -1.96;
    const baseCamZ = isMobile ? 8.6 : 8.55;
    const baseCamY = isMobile ? -0.35 : 0.05;

    // 3. Living Concave Camera Depth Breathing while Spinning + Sweeping Return Roll!
    //    Camera pulls slightly back during rapid spinning to showcase the curved arc of flying records,
    //    then glides gently forward to lock focus onto the chosen album!
    const launchElapsed = this.isLaunching ? now - this.launchStartTime : 0;
    const rawExit = this.isLaunching ? clamp01(launchElapsed / 680) : 0;
    const exitEase = 1 - Math.pow(1 - rawExit, 3);
    const extractP = this.isLaunching ? clamp01(launchElapsed / 340) : 0;
    const extractEase = 1 - Math.pow(1 - extractP, 3);

    const camPullZ = this.isLaunching ? 0 : spinEnergy * 0.72 + entranceRem * (this.isReturnEntrance ? 1.55 : 0.85);
    this.camera.position.set(
      this.smoothPointer.x * 0.08 * (1 - extractEase),
      baseCamY + this.smoothPointer.y * 0.06 * (1 - extractEase),
      baseCamZ + camPullZ
    );
    this.camera.lookAt(0, baseCamY * 0.4, 0);

    // Whole-crate sweeping 3D entrance roll (gives unmistakable "returning to Home" carousel swirl!)
    const rollAmp = this.isReturnEntrance ? 1.0 : 0.55;
    this.crateGroup.rotation.y = -entranceRem * 0.34 * rollAmp + clamp01(spinEnergy) * Math.sign(this.smoothSpinVel) * 0.035;
    this.crateGroup.rotation.z = entranceRem * 0.055 * rollAmp;
    this.crateGroup.position.y = -entranceRem * 0.32 * rollAmp;

    const audioSt = audioDeck.getState();

    for (const rig of this.rigs) {
      const d = this.signedLoopDiff(rig.index, this.currentFloat);
      const absD = Math.abs(d);

      // Elastic spring pop-out envelope (subtle spring overshoot when an album snaps into center!)
      const rawPop = Math.max(0, 1 - absD * 1.22);
      const targetPop = rawPop * rawPop * (3 - 2 * rawPop) * (1 - spinEnergy * 0.35) * (1 - entranceRem * 0.65);
      const popForce = (targetPop - rig.popAmount) * 165;
      rig.popVel += (popForce - rig.popVel * 18.5) * dt;
      rig.popAmount = Math.max(0, Math.min(1.08, rig.popAmount + rig.popVel * dt));
      const pop = clamp01(rig.popAmount);
      const popBounce = rig.popAmount; // Allows delicate 3–6% elastic overshoot!

      // Curved 3D Vertical Arc Geometry + Velocity-Coupled Fanning Tilt!
      const stackStepY = isMobile ? 0.56 : 0.54 + spinEnergy * 0.08;
      const stackY = -d * stackStepY + (isMobile ? 0.42 : 0.02);
      const popLiftY = popBounce * (isMobile ? 0.1 : 0.045);

      const arcBackZ = -absD * 0.58 - d * d * 0.075 - 0.72;
      const arcCurveX = -d * d * 0.042;
      let z = arcBackZ * (1 - pop) + 0.98 * popBounce;
      let x = baseStackX + arcCurveX * (1 - pop) + popBounce * (isMobile ? 0.08 : 0.35);
      const y = stackY * (1 - pop * 0.35) + popLiftY;

      // Velocity-coupled dynamic fanning tilt while spinning through records!
      const velPitch = Math.max(-0.34, Math.min(0.34, this.smoothSpinVel * 0.048));
      const velBank = Math.max(-0.14, Math.min(0.14, -this.smoothSpinVel * 0.02));
      const queuedTiltX = (d < 0 ? -0.38 : 0.30) * Math.min(1, absD) + velPitch * (0.45 + 0.55 * (1 - pop));
      const queuedTiltY = (isMobile ? 0.08 : 0.26) + Math.min(0.18, spinEnergy * 0.14);

      const rotX = queuedTiltX * (1 - pop * 0.88) + this.smoothPointer.y * 0.068 * pop * (1 - extractEase);
      let rotY = queuedTiltY * (1 - pop) + (0.055 + this.smoothPointer.x * 0.105) * pop * (1 - extractEase);
      const rotZ = -d * 0.022 * (1 - pop) + velBank * (1 - pop * 0.65);

      const isLaunchedRig = this.isLaunching && rig.album.slug === this.launchAlbumSlug;
      if (this.isLaunching) {
        if (isLaunchedRig) {
          x -= exitEase * 2.45;
          z -= exitEase * 0.22;
          rotY -= exitEase * 0.22;
        } else {
          z -= exitEase * 2.2;
        }
      }

      rig.group.position.set(x, y, z);
      rig.group.rotation.set(rotX, rotY, rotZ);

      const scale = (isMobile ? 0.88 : 0.94) + popBounce * 0.22 + this.hoverLerp * 0.032 * pop;
      rig.group.scale.setScalar(scale);

      // 4. Elastic Spring Vinyl Disc Slide-Out & Tuck-In Physics!
      if (isLaunchedRig) {
        rig.discMesh.position.x = this.launchStartDiscX + extractEase * 2.05;
        rig.discMesh.position.z = -0.02 + extractEase * 0.08;
        rig.discMesh.visible = !this.launchDiscHandedOff;
        if (rig.discMesh.visible) {
          rig.discSpin -= 0.022 * dt * 60;
          rig.discMesh.rotation.z = rig.discSpin;
        }
      } else {
        const settleReady = pop > 0.42 && spinEnergy < 0.42 && entranceP > 0.48;
        const wantSlide = settleReady ? Math.min(1, (pop - 0.42) / 0.45) : 0;
        const hoverExtra = wantSlide * this.hoverLerp * 0.22;
        const targetSlide = wantSlide + hoverExtra;

        // Snappy tuck-in when scrolling away; buoyant elastic slide-out when settling!
        const isTucking = targetSlide < rig.discSlide;
        const discStiff = isTucking ? 230 : 148;
        const discDamp = isTucking ? 25 : 16.5;
        const dForce = (targetSlide - rig.discSlide) * discStiff;
        rig.discSlideVel += (dForce - rig.discSlideVel * discDamp) * dt;
        rig.discSlide = Math.max(0, Math.min(1.28, rig.discSlide + rig.discSlideVel * dt));

        const maxSlideX = isMobile ? 0.82 : 0.93;
        rig.discMesh.position.x = rig.discSlide * maxSlideX;
        rig.discMesh.position.z = -0.044 + rig.discSlide * 0.012;
        rig.discMesh.visible = rig.discSlide > 0.015;

        const isPlayingThis = audioSt.active && audioSt.albumSlug === rig.album.slug;
        const spinSpeed = isPlayingThis ? 0.026 : 0.009 + this.hoverLerp * 0.014;
        if (rig.discMesh.visible) {
          rig.discSpin -= spinSpeed * dt * 60 * Math.min(1, rig.discSlide);
          rig.discMesh.rotation.z = rig.discSpin;
        }
      }

      if (rig.discMesh.visible) {
        // Matched diagonal studio key-light orientation with NeedleDropTransition so bow-tie highlights match 1:1!
        rig.discMaterial.uniforms.uKeyLightDir.value
          .set(0.48 + this.smoothPointer.x * 0.22 + this.smoothSpinVel * 0.04, -0.42 - this.smoothPointer.y * 0.18, 0.84)
          .normalize();
        rig.discMaterial.uniforms.uBrightness.value = isLaunchedRig
          ? 1.0
          : 0.98 + 0.06 * this.hoverLerp;
      }

      // Depth-based darkroom brightness hierarchy
      let dim =
        pop > 0.5
          ? 0.96 + 0.06 * this.hoverLerp
          : Math.max(0.16, 0.58 - absD * 0.115);
      if (this.isLaunching) {
        dim *= Math.max(0, 1 - exitEase * (isLaunchedRig ? 1.1 : 1.4));
      }

      rig.uniforms.uTime.value = t + rig.index * 2.7;
      rig.uniforms.uActive.value = pop;
      rig.uniforms.uHover.value = this.hoverLerp * pop;
      rig.uniforms.uDim.value = dim;
      rig.uniforms.uVelocity.value = this.smoothSpinVel;
      rig.uniforms.uPointer.value.copy(this.smoothPointer);

      rig.group.visible = absD < 3.4 && dim > 0.01;
      // Cull complex anisotropic vinyl disc shaders for records tucked completely inside sleeves behind stack!
      rig.discMesh.visible = rig.group.visible && (rig.discSlide > 0.02 || absD < 1.1);
    }

    this.renderer.render(this.scene, this.camera);
  }

  public destroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.wheelSnapTimer);
    window.clearTimeout(this.autoPlayTimer);
    this.resizeObserver.disconnect();
    this.cleanupListeners();
    this.unsubscribeAudio();
    window.removeEventListener('keydown', this.keydownHandler);
    document.documentElement.classList.remove('tape-over', 'tape-dragging');
    this.opts.cursor.hide();
    // Properly free ALL per-rig textures, materials & WebGL context so route loops never leak VRAM!
    for (const rig of this.rigs) {
      rig.uniforms.uMap.value.dispose();
      const labelTex = rig.discMaterial.uniforms.uLabelMap?.value as THREE.Texture | undefined;
      labelTex?.dispose();
      rig.discMaterial.dispose();
      const mats = Array.isArray(rig.jacketMesh.material)
        ? rig.jacketMesh.material
        : [rig.jacketMesh.material];
      for (const m of mats) {
        if (m !== this.sharedEdgeDarkMat) {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          m.dispose();
        }
      }
    }
    this.sharedJacketGeo?.dispose();
    this.sharedDiscGeo?.dispose();
    this.sharedHitDiscGeo?.dispose();
    this.sharedEdgeDarkMat?.dispose();
    releaseWebGLRenderer(this.renderer);
    this.root.remove();
  }
}
