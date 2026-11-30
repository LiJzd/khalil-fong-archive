import * as THREE from 'three';
import { RADIO_GLOBE_CARDS, RADIO_TICKER_LINES, type RadioGlobeCard } from '../data/radio';
import { getAlbumBySlug } from '../data/albums';
import { audioDeck } from '../utils/audioDeck';
import { loadImage } from '../utils/vhsCoverRenderer';
import { getGpuProfile, releaseWebGLRenderer } from '../utils/gpuTier';
import type { CursorCaption } from '../utils/cursor';

export interface RadioPageOptions {
  container: HTMLElement;
  cursor: CursorCaption;
  onNavigate: (path: string) => void;
}

interface OrbitCardRig {
  mesh: THREE.Mesh;
  item: RadioGlobeCard;
  hoverScale: number;
}

export class RadioPage {
  private root: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private modeBtn: HTMLButtonElement;
  private hoverBadge: HTMLDivElement;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private introGroup = new THREE.Group();
  private globeGroup = new THREE.Group();
  private bannerMesh!: THREE.Mesh;
  private cardRigs: OrbitCardRig[] = [];
  private raycaster = new THREE.Raycaster();

  private mode: 'intro' | 'globe' = 'intro';
  private introProgress = 0;
  private autoSwitchTimer = 0;

  private yaw = 0.25;
  private targetYaw = 0.25;
  private pitch = 0.14;
  private targetPitch = 0.14;
  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragLastX = 0;
  private dragLastY = 0;
  private pointer = new THREE.Vector2(0, 0);
  private hoveredCard: OrbitCardRig | null = null;
  private cachedCanvasRect: DOMRect | null = null;
  private lastHoverCheckMs = 0;
  private lastFrameMs = performance.now();

  private rafId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private cleanupListeners: () => void = () => undefined;

  constructor(private opts: RadioPageOptions) {
    this.root = document.createElement('div');
    this.root.className = 'nw';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'nw-screen';
    this.canvas.setAttribute('data-engine', 'three.js');
    this.root.appendChild(this.canvas);

    this.hoverBadge = document.createElement('div');
    this.hoverBadge.className = 'nw-hover-badge';
    this.root.appendChild(this.hoverBadge);

    this.modeBtn = document.createElement('button');
    this.modeBtn.type = 'button';
    this.modeBtn.className = 'nw-mode-toggle vhs-link';
    this.modeBtn.textContent = '[切换: 3D 星空电台]';
    this.modeBtn.addEventListener('click', () => {
      window.clearTimeout(this.autoSwitchTimer);
      this.setMode(this.mode === 'intro' ? 'globe' : 'intro');
    });
    this.root.appendChild(this.modeBtn);

    const ticker = document.createElement('div');
    ticker.className = 'nw-ticker';
    const runHtml = RADIO_TICKER_LINES.map(
      (line) => `<span>${line}</span><span class="nw-ticker-dot">✦</span>`
    ).join('');
    ticker.innerHTML = `
      <div class="nw-ticker-track">
        <div class="nw-ticker-run">${runHtml}</div>
        <div class="nw-ticker-run" aria-hidden="true">${runHtml}</div>
      </div>
    `;
    this.root.appendChild(ticker);

    opts.container.appendChild(this.root);

    this.initScene();
    this.buildChromaticChineseTitle();
    this.buildWireframeGlobe();
    this.buildOrbitCards();
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.root);
    this.resize();
    this.rafId = requestAnimationFrame(this.animate);

    this.autoSwitchTimer = window.setTimeout(() => {
      if (!this.disposed) this.setMode('globe');
    }, 2600);
  }

  private setMode(next: 'intro' | 'globe'): void {
    this.mode = next;
    this.modeBtn.textContent = next === 'intro' ? '[切换: 3D 星空电台]' : '[重播: 立体片头字]';
  }

  private initScene(): void {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 60);
    this.camera.position.set(0, 0, 7.6);

    const gpu = getGpuProfile();
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: gpu.antialias,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(gpu.maxPixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene.add(this.introGroup);
    this.scene.add(this.globeGroup);
  }

  /**
   * 7-layer Chromatic-Extruded 3D Chinese Title "灵魂电台 · SOUL RADIO" (lean VRAM & zero alpha overdraw stall!)
   */
  private buildChromaticChineseTitle(): void {
    const layers = 7;
    const planeW = 5.4;
    const planeH = 1.65;
    const sharedGeo = new THREE.PlaneGeometry(planeW, planeH);

    for (let i = layers - 1; i >= 0; i--) {
      const t = i / (layers - 1);
      const c = document.createElement('canvas');
      c.width = 768;
      c.height = 230;
      const ctx = c.getContext('2d')!;

      ctx.clearRect(0, 0, c.width, c.height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (i === 0) {
        ctx.fillStyle = '#f6f3ea';
      } else {
        const hue = 18 + t * 265;
        ctx.fillStyle = `hsl(${hue}, 76%, ${74 - t * 14}%)`;
      }

      ctx.font = '700 120px "Noto Serif SC", Georgia, serif';
      ctx.fillText('灵魂电台', c.width / 2, c.height * 0.46);

      ctx.font = '400 30px "Instrument Serif", Georgia, serif';
      ctx.fillText('KHALIL FONG · SOUL RADIO', c.width / 2, c.height * 0.84);

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;

      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(sharedGeo, mat);
      mesh.position.set(-t * 0.18, -t * 0.14, -t * 0.42);
      this.introGroup.add(mesh);
    }
  }

  private buildWireframeGlobe(): void {
    const radius = 2.08;
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xe8e4db,
      transparent: true,
      opacity: 0.42,
    });

    // Merge all 26 meridian & latitude rings into 1 single LineSegments draw call!
    const segVerts: number[] = [];
    const steps = 48;
    for (let i = 0; i < 18; i++) {
      const phi = (i / 18) * Math.PI;
      for (let j = 0; j < steps; j++) {
        const t0 = (j / steps) * Math.PI * 2;
        const t1 = ((j + 1) / steps) * Math.PI * 2;
        segVerts.push(
          radius * Math.sin(t0) * Math.cos(phi), radius * Math.cos(t0), radius * Math.sin(t0) * Math.sin(phi),
          radius * Math.sin(t1) * Math.cos(phi), radius * Math.cos(t1), radius * Math.sin(t1) * Math.sin(phi)
        );
      }
    }
    for (let i = 1; i < 9; i++) {
      const lat = (i / 9) * Math.PI - Math.PI / 2;
      const r = radius * Math.cos(lat);
      const y = radius * Math.sin(lat);
      for (let j = 0; j < steps; j++) {
        const a0 = (j / steps) * Math.PI * 2;
        const a1 = ((j + 1) / steps) * Math.PI * 2;
        segVerts.push(
          Math.cos(a0) * r, y, Math.sin(a0) * r,
          Math.cos(a1) * r, y, Math.sin(a1) * r
        );
      }
    }
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(segVerts, 3));
    this.globeGroup.add(new THREE.LineSegments(wireGeo, lineMat));

    // Glowing Equatorial Curved Chinese Ring Banner (lean 1024x128, zero shadowBlur!)
    const bc = document.createElement('canvas');
    bc.width = 1024;
    bc.height = 128;
    const bctx = bc.getContext('2d')!;
    bctx.clearRect(0, 0, bc.width, bc.height);

    bctx.strokeStyle = 'rgba(246, 245, 238, 0.38)';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(0, 14); bctx.lineTo(bc.width, 14);
    bctx.moveTo(0, bc.height - 14); bctx.lineTo(bc.width, bc.height - 14);
    bctx.stroke();

    bctx.fillStyle = '#f6f5ee';
    bctx.font = '700 66px "Noto Serif SC", Georgia, serif';
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.fillText('灵魂电台 · 方大同 · 梦想家 · SOULBOY', bc.width / 2, bc.height / 2 + 2);

    const bannerTex = new THREE.CanvasTexture(bc);
    bannerTex.colorSpace = THREE.SRGBColorSpace;

    const bannerGeo = new THREE.CylinderGeometry(radius * 1.12, radius * 1.12, 0.86, 48, 1, true);
    const bannerMat = new THREE.MeshBasicMaterial({
      map: bannerTex,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
    this.globeGroup.add(this.bannerMesh);
  }

  private buildOrbitCards(): void {
    const orbitRadius = 3.0;
    const count = RADIO_GLOBE_CARDS.length;

    // Share 1 single lean 4x4 curved PlaneGeometry across all orbit cards (9x fewer triangles!)
    const sharedCardGeo = new THREE.PlaneGeometry(1.18, 1.18, 4, 4);
    const posAttr = sharedCardGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      posAttr.setZ(i, -(vx * vx * 0.16 + vy * vy * 0.1));
    }
    sharedCardGeo.computeVertexNormals();

    RADIO_GLOBE_CARDS.forEach((item, idx) => {
      const yNorm = 1 - ((idx + 0.5) / count) * 1.56 - 0.22;
      const rAtY = Math.sqrt(Math.max(0.22, 1 - yNorm * yNorm));
      const golden = Math.PI * (3 - Math.sqrt(5));
      const theta = golden * idx * 2.1;

      const pos = new THREE.Vector3(
        Math.cos(theta) * rAtY * orbitRadius,
        yNorm * orbitRadius * 0.68,
        Math.sin(theta) * rAtY * orbitRadius
      );

      const tex = new THREE.CanvasTexture(this.renderCardCanvas(item, null));
      tex.colorSpace = THREE.SRGBColorSpace;

      const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(sharedCardGeo, mat);
      mesh.position.copy(pos);
      mesh.lookAt(pos.clone().multiplyScalar(2));
      this.globeGroup.add(mesh);

      this.cardRigs.push({ mesh, item, hoverScale: 1 });

      loadImage(item.image).then((img) => {
        if (this.disposed || !img) return;
        const nextTex = new THREE.CanvasTexture(this.renderCardCanvas(item, img));
        nextTex.colorSpace = THREE.SRGBColorSpace;
        mat.map?.dispose();
        mat.map = nextTex;
        mat.needsUpdate = true;
      });
    });
  }

  private renderCardCanvas(item: RadioGlobeCard, img: HTMLImageElement | null): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 480;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#141417';
    ctx.fillRect(0, 0, c.width, c.height);

    if (img) {
      ctx.drawImage(img, 14, 14, c.width - 28, c.height - 76);
    }

    ctx.fillStyle = 'rgba(10, 10, 12, 0.92)';
    ctx.fillRect(0, c.height - 62, c.width, 62);
    ctx.fillStyle = item.accent;
    ctx.fillRect(16, c.height - 38, 9, 9);
    ctx.fillStyle = '#f6f5ee';
    ctx.font = '600 22px "Noto Serif SC", serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`《${item.song}》`, 34, c.height - 33);
    ctx.fillStyle = 'rgba(236, 233, 225, 0.6)';
    ctx.font = '500 15px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${item.year} · ▶`, c.width - 18, c.height - 33);

    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, c.width - 2, c.height - 2);

    return c;
  }

  private bindEvents(): void {
    const onPointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('button, a')) return;
      window.clearTimeout(this.autoSwitchTimer);
      if (this.mode === 'intro') this.setMode('globe');
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = this.cachedCanvasRect || this.canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

      if (this.isDragging) {
        const dx = e.clientX - this.dragLastX;
        const dy = e.clientY - this.dragLastY;
        this.dragLastX = e.clientX;
        this.dragLastY = e.clientY;
        if (Math.abs(e.clientX - this.dragStartX) > 5) this.dragMoved = true;
        this.targetYaw += dx * 0.0065;
        this.targetPitch = Math.max(-0.58, Math.min(0.58, this.targetPitch + dy * 0.0045));
      } else if (this.mode === 'globe') {
        const now = performance.now();
        if (now - this.lastHoverCheckMs >= 45) {
          this.lastHoverCheckMs = now;
          this.checkCardHover();
        }
      }
    };

    const onPointerUp = () => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (!this.dragMoved && this.hoveredCard) {
        const card = this.hoveredCard.item;
        const album = getAlbumBySlug(card.albumSlug);
        if (album) {
          const track =
            album.tracks.find((t) => t.name.includes(card.song.slice(0, 2))) ??
            album.tracks.find((t) => Boolean(t.previewUrl));
          if (track) {
            audioDeck.playTrackPreview(album.slug, album.title, track.name, track.previewUrl);
          }
          this.opts.onNavigate(`/album/${album.slug}`);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      window.clearTimeout(this.autoSwitchTimer);
      if (this.mode === 'intro') this.setMode('globe');
      this.targetYaw += (e.deltaY + e.deltaX) * 0.0018;
    };

    this.root.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    this.root.addEventListener('wheel', onWheel, { passive: false });

    this.root.addEventListener('pointerenter', () => this.opts.cursor.setLabel('[拖拽旋转星空电台]'));
    this.root.addEventListener('pointerleave', () => {
      this.opts.cursor.hide();
      this.setHoveredCard(null);
    });

    this.cleanupListeners = () => {
      this.root.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      this.root.removeEventListener('wheel', onWheel);
    };
  }

  private checkCardHover(): void {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.cardRigs.map((r) => r.mesh), false);
    if (hits.length > 0) {
      this.setHoveredCard(this.cardRigs.find((r) => r.mesh === hits[0].object) ?? null);
    } else {
      this.setHoveredCard(null);
    }
  }

  private setHoveredCard(rig: OrbitCardRig | null): void {
    if (this.hoveredCard === rig) return;
    this.hoveredCard = rig;
    if (rig) {
      document.documentElement.classList.add('nw-over');
      this.hoverBadge.textContent = `《${rig.item.song}》 · ${rig.item.albumTitle} (${rig.item.year}) — 「${rig.item.lyric}」`;
      this.hoverBadge.classList.add('is-show');
      this.opts.cursor.setLabel('[点击试听并进入专辑]');
    } else {
      document.documentElement.classList.remove('nw-over');
      this.hoverBadge.classList.remove('is-show');
      this.opts.cursor.setLabel('[拖拽旋转星空电台]');
    }
  }

  private resize(): void {
    if (this.disposed) return;
    const rect = this.root.getBoundingClientRect();
    this.cachedCanvasRect = rect;
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.position.z = w < 700 ? 11.4 : 9.4;
    this.globeGroup.position.y = 0.14;
    this.camera.updateProjectionMatrix();
  }

  private animate = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.04, Math.max(0.002, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    const t = now * 0.001;

    const targetP = this.mode === 'globe' ? 1 : 0;
    this.introProgress += (targetP - this.introProgress) * (1 - Math.exp(-4.2 * dt));

    const introAlpha = Math.max(0, 1 - this.introProgress * 1.45);
    this.introGroup.visible = introAlpha > 0.01;
    if (this.introGroup.visible) {
      this.introGroup.scale.setScalar(0.94 + introAlpha * 0.14);
      this.introGroup.rotation.y = this.pointer.x * 0.22 + Math.sin(t * 0.8) * 0.06;
      this.introGroup.rotation.x = -this.pointer.y * 0.14 + Math.cos(t * 0.6) * 0.04;
      this.introGroup.children.forEach((child) => {
        ((child as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = introAlpha;
      });
    }

    // Elastic spring overshoot pop-in when switching from 3D extruded title to orbital globe
    const springGlobe =
      this.introProgress < 0.01
        ? 0.25
        : 0.25 + (1 - Math.pow(1 - this.introProgress, 3) * Math.cos(this.introProgress * Math.PI * 1.4)) * 0.75;
    this.globeGroup.visible = this.introProgress > 0.03;
    if (this.globeGroup.visible) {
      if (!this.isDragging) this.targetYaw += 0.19 * dt;
      const rotEase = 1 - Math.exp(-6.2 * dt);
      this.yaw += (this.targetYaw - this.yaw) * rotEase;
      this.pitch += (this.targetPitch - this.pitch) * rotEase;

      this.globeGroup.scale.setScalar(Math.min(1.06, springGlobe));
      this.globeGroup.rotation.y = this.yaw;
      this.globeGroup.rotation.x = this.pitch;
      this.bannerMesh.rotation.y = -t * 0.36;

      const cardEase = 1 - Math.exp(-10.5 * dt);
      for (const rig of this.cardRigs) {
        const want = rig === this.hoveredCard ? 1.2 : 1.0;
        rig.hoverScale += (want - rig.hoverScale) * cardEase;
        rig.mesh.scale.setScalar(rig.hoverScale);
      }
    }

    this.renderer.render(this.scene, this.camera);
  };

  public destroy(): void {
    this.disposed = true;
    window.clearTimeout(this.autoSwitchTimer);
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.cleanupListeners();
    document.documentElement.classList.remove('nw-over');
    this.opts.cursor.hide();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.LineSegments).isLineSegments) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.MeshBasicMaterial | undefined;
        mat?.map?.dispose();
        mat?.dispose();
      }
    });
    releaseWebGLRenderer(this.renderer);
    this.root.remove();
  }
}
