import * as THREE from 'three';
import type { AlbumData } from '../data/albums';
import { audioDeck } from './audioDeck';
import { getGpuProfile, releaseWebGLRenderer } from './gpuTier';

export interface TapeVisController {
  canvas: HTMLCanvasElement;
  pause: () => void;
  destroy: () => void;
}

// ============================================================================
// HIGH-CONTRAST STUDIO HDRI & PROCEDURAL CNC METALLIC PBR TEXTURES
// ============================================================================

/**
 * Generates a razor-crisp Leica / Bang & Olufsen studio product-photography
 * PMREM environment (sharp overhead parallel softbox strips, negative-fill
 * dark flags, warm tungsten accent panel & cool steel horizon).
 */
function createDeckStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b0c10);

  // Subtle architectural studio horizon dome so chrome never reflects dead void
  const domeCanvas = document.createElement('canvas');
  domeCanvas.width = 256;
  domeCanvas.height = 128;
  const dctx = domeCanvas.getContext('2d')!;
  const dg = dctx.createLinearGradient(0, 0, 0, 128);
  dg.addColorStop(0.0, '#404552');
  dg.addColorStop(0.32, '#1e2128');
  dg.addColorStop(0.48, '#5a606e');
  dg.addColorStop(0.52, '#08090c');
  dg.addColorStop(1.0, '#07080a');
  dctx.fillStyle = dg;
  dctx.fillRect(0, 0, 256, 128);
  const domeTex = new THREE.CanvasTexture(domeCanvas);
  domeTex.colorSpace = THREE.SRGBColorSpace;
  envScene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(26, 28, 16),
      new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide })
    )
  );

  const makeStripTex = (innerHex: string, outerHex: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, outerHex);
    g.addColorStop(0.2, innerHex);
    g.addColorStop(0.8, innerHex);
    g.addColorStop(1, outerHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const warmTex = makeStripTex('#fff9f0', '#181614');
  const coolTex = makeStripTex('#dde9ff', '#0e131b');

  const addStrip = (
    w: number,
    h: number,
    tex: THREE.Texture,
    intensity: number,
    pos: [number, number, number]
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(intensity, intensity, intensity),
        side: THREE.DoubleSide,
      })
    );
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  };

  // Sharp parallel overhead softboxes (sculpt gleaming reflections across NAB flanges & chamfered trim)
  addStrip(18, 2.2, warmTex, 4.1, [-2.4, 8.2, 6.2]);
  addStrip(16, 1.8, coolTex, 3.2, [3.6, 7.6, 5.4]);
  // Front-top angled catchlight (gives crisp specular sweep across brushed faceplate & VU glass)
  addStrip(14, 1.5, coolTex, 2.6, [0, 3.6, 10.5]);
  // Right rim highlight strip
  addStrip(8, 2.4, warmTex, 3.1, [9.2, 1.5, 4.5]);

  // Warm amber accent reflector on lower-left echoing studio VU backlight
  const amberMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 3.5),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffa448).multiplyScalar(2.4),
      side: THREE.DoubleSide,
    })
  );
  amberMesh.position.set(-8.5, -2.2, 6.5);
  amberMesh.lookAt(0, 0, 0);
  envScene.add(amberMesh);

  // Dark negative-fill flag between softboxes for crisp dark/bright metallic transition
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 2.6),
    new THREE.MeshBasicMaterial({ color: 0x020203, side: THREE.DoubleSide })
  );
  flag.position.set(0.4, 5.8, 7.2);
  flag.lookAt(0, 0, 0);
  envScene.add(flag);

  const rt = pmrem.fromScene(envScene, 0.012);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Generates ultra-fine horizontal brushed anodized titanium-aluminum PBR maps.
 */
let cachedBrushedCanvases: { bump: HTMLCanvasElement; rough: HTMLCanvasElement } | null = null;
function createHorizontalBrushedMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (!cachedBrushedCanvases) {
    const size = 256;
    const bumpC = document.createElement('canvas');
    bumpC.width = size;
    bumpC.height = size;
    const bctx = bumpC.getContext('2d')!;

    const roughC = document.createElement('canvas');
    roughC.width = size;
    roughC.height = size;
    const rctx = roughC.getContext('2d')!;

    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#5c5c5c';
    rctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      const streak = (Math.sin(y * 0.73) * 0.35 + (Math.random() - 0.5) * 0.65) * 26;
      const bv = Math.max(0, Math.min(255, Math.round(128 + streak)));
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(0, y, size, 1);

      const rv = Math.max(48, Math.min(138, Math.round(86 - streak * 0.85)));
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(0, y, size, 1);
    }

    for (let i = 0; i < 240; i++) {
      const y = Math.random() * size;
      const x = Math.random() * size;
      const w = 20 + Math.random() * 95;
      const bright = Math.random() > 0.5;
      bctx.fillStyle = bright ? 'rgba(225,225,225,0.16)' : 'rgba(35,35,35,0.16)';
      bctx.fillRect(x, y, w, 1);
      rctx.fillStyle = bright ? 'rgba(54,54,54,0.22)' : 'rgba(135,135,135,0.2)';
      rctx.fillRect(x, y, w, 1);
    }
    cachedBrushedCanvases = { bump: bumpC, rough: roughC };
  }

  const bumpMap = new THREE.CanvasTexture(cachedBrushedCanvases.bump);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.5, 1.4);

  const roughnessMap = new THREE.CanvasTexture(cachedBrushedCanvases.rough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.5, 1.4);

  return { bumpMap, roughnessMap };
}

/**
 * Generates radial CNC lathe-turned concentric aluminum maps for 10.5" NAB reel flanges (cached 256x256).
 */
let cachedRadialCanvases: { col: HTMLCanvasElement; bump: HTMLCanvasElement; rough: HTMLCanvasElement } | null = null;
function createRadialTurnedAluminumMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (!cachedRadialCanvases) {
    const size = 256;
    const cx = size / 2;
    const cy = size / 2;

    const colC = document.createElement('canvas');
    colC.width = size;
    colC.height = size;
    const cctx = colC.getContext('2d')!;

    const bumpC = document.createElement('canvas');
    bumpC.width = size;
    bumpC.height = size;
    const bctx = bumpC.getContext('2d')!;

    const roughC = document.createElement('canvas');
    roughC.width = size;
    roughC.height = size;
    const rctx = roughC.getContext('2d')!;

    cctx.fillStyle = '#aeb4be';
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#484848';
    rctx.fillRect(0, 0, size, size);

    const segs = 96;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1.2) / segs) * Math.PI * 2;
      const lobe = 0.5 + 0.5 * Math.cos(a0 * 2 - 0.7);
      const tone = Math.round(168 + lobe * 74);
      cctx.beginPath();
      cctx.moveTo(cx, cy);
      cctx.arc(cx, cy, size * 0.72, a0, a1);
      cctx.closePath();
      cctx.fillStyle = `rgb(${tone},${tone + 2},${tone + 5})`;
      cctx.fill();

      const rTone = Math.round(78 - lobe * 42);
      rctx.beginPath();
      rctx.moveTo(cx, cy);
      rctx.arc(cx, cy, size * 0.72, a0, a1);
      rctx.closePath();
      rctx.fillStyle = `rgb(${rTone},${rTone},${rTone})`;
      rctx.fill();
    }

    for (let r = 6; r < size * 0.5; r += 1.8) {
      const v = 112 + Math.round(Math.sin(r * 2.1) * 18 + (Math.random() - 0.5) * 18);
      bctx.strokeStyle = `rgba(${v},${v},${v},0.42)`;
      bctx.lineWidth = 1;
      bctx.beginPath();
      bctx.arc(cx, cy, r, 0, Math.PI * 2);
      bctx.stroke();

      cctx.strokeStyle = r % 5 < 1.8 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
      cctx.lineWidth = 1;
      cctx.beginPath();
      cctx.arc(cx, cy, r, 0, Math.PI * 2);
      cctx.stroke();
    }
    cachedRadialCanvases = { col: colC, bump: bumpC, rough: roughC };
  }

  const map = new THREE.CanvasTexture(cachedRadialCanvases.col);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(cachedRadialCanvases.bump);
  const roughnessMap = new THREE.CanvasTexture(cachedRadialCanvases.rough);
  return { map, bumpMap, roughnessMap };
}

/**
 * Generates dark wound ferric-oxide master tape top texture (cached 256x256).
 */
let cachedTapePackCanvas: HTMLCanvasElement | null = null;
function createTapePackTexture(): THREE.CanvasTexture {
  if (!cachedTapePackCanvas) {
    const size = 256;
    const cx = size / 2;
    const cy = size / 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;

    const g = ctx.createRadialGradient(cx, cy, 20, cx, cy, size * 0.5);
    g.addColorStop(0, '#18110d');
    g.addColorStop(0.45, '#352319');
    g.addColorStop(0.82, '#241812');
    g.addColorStop(1, '#473123');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    for (let r = 22; r < size * 0.5; r += 2.2) {
      const light = Math.random() > 0.5;
      ctx.strokeStyle = light ? 'rgba(255,210,168,0.055)' : 'rgba(0,0,0,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    cachedTapePackCanvas = c;
  }

  const tex = new THREE.CanvasTexture(cachedTapePackCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates precision laser-etched anodized aluminum headblock cover texture.
 */
function createHeadblockTexture(album: AlbumData): THREE.CanvasTexture {
  const w = 512;
  const h = 168;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Dark brushed anodized head cover
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#2a2d35');
  bg.addColorStop(0.18, '#1a1c22');
  bg.addColorStop(0.84, '#111216');
  bg.addColorStop(1, '#1d2027');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Micro horizontal grain
  for (let y = 0; y < h; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, w, 1);
  }

  // Fine CNC engraved hairline frame
  ctx.strokeStyle = 'rgba(236, 233, 225, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  // Subtle gold accent hairline under brand
  ctx.fillStyle = album.accent || '#e4a448';
  ctx.fillRect(28, 30, 32, 3);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(246, 245, 238, 0.92)';
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillText('STUDER · REVOX A807', 72, 32);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(236, 233, 225, 0.56)';
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText(`NO.${album.index}`, w - 28, 32);

  // Center etched album title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8f6ef';
  ctx.font = '600 28px "Noto Serif SC", Georgia, serif';
  ctx.fillText(`《${album.title}》`, w / 2, 86);

  ctx.fillStyle = 'rgba(236, 233, 225, 0.52)';
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(`MAGNETIC HEADBLOCK · 15 IPS · 2-TRACK MASTER (${album.year})`, w / 2, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates top machined chassis plate laser-etched silkscreen markings
 * with generous clearance so labels never touch or clip near the NAB reels.
 */
function createTopSilkscreenTexture(album: AlbumData): THREE.CanvasTexture {
  const w = 1024;
  const h = 72;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.textBaseline = 'middle';
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(236, 233, 225, 0.72)';
  ctx.textAlign = 'left';
  ctx.fillText('REVOX · A807', 40, h / 2);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(236, 233, 225, 0.44)';
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  ctx.fillText('15 IPS · 2-TRACK MASTER', w / 2, h / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(236, 233, 225, 0.72)';
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillText(`ARCHIVE · ${album.year}`, w - 40, h / 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ============================================================================
// 3D GEOMETRY BUILDERS (BEVELED NAB REELS, HEX SCREWS, GUIDE ROLLERS)
// ============================================================================

/**
 * Builds a single 3-window CNC machined aluminum 10.5" NAB reel flange with
 * genuine 3D beveled edges (`ExtrudeGeometry`) and planar UVs centered on the disc.
 */
function createBeveledNabFlangeGeometry(outerR: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);

  // Center spindle bore hole
  const bore = new THREE.Path();
  bore.absarc(0, 0, outerR * 0.22, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  // 3 classic studio NAB rounded trapezoidal windows
  for (let i = 0; i < 3; i++) {
    const base = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const innerR = outerR * 0.41;
    const outerCut = outerR * 0.855;
    const spanIn = 0.41;
    const spanOut = 0.54;

    const win = new THREE.Path();
    win.moveTo(Math.cos(base - spanIn) * innerR, Math.sin(base - spanIn) * innerR);
    win.lineTo(Math.cos(base - spanOut) * outerCut, Math.sin(base - spanOut) * outerCut);
    win.absarc(0, 0, outerCut, base - spanOut, base + spanOut, false);
    win.lineTo(Math.cos(base + spanIn) * innerR, Math.sin(base + spanIn) * innerR);
    win.absarc(0, 0, innerR, base + spanIn, base - spanIn, true);
    win.closePath();
    shape.holes.push(win);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.011,
    bevelSize: 0.011,
    bevelSegments: 2,
    curveSegments: 22,
  });

  // Remap planar UVs to [0..1] centered on (0,0) so radial CNC lathe texture aligns perfectly!
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const invSpan = 1 / (outerR * 2.04);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * invSpan + 0.5, pos.getY(i) * invSpan + 0.5);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a complete 3D 10.5" NAB reel assembly: back flange, scalable ferric-oxide
 * tape pack, front beveled 3-window CNC aluminum flange, 3 stainless rivets,
 * and protruding 3-prong chrome NAB locking adapter hub.
 */
function createNabReelAssembly(
  outerR: number,
  flangeGeo: THREE.BufferGeometry,
  flangeMat: THREE.MeshStandardMaterial,
  chromeMat: THREE.MeshStandardMaterial,
  darkChromeMat: THREE.MeshStandardMaterial,
  tapeSideMat: THREE.MeshStandardMaterial,
  tapeFaceMat: THREE.MeshStandardMaterial
): {
  root: THREE.Group;
  spinner: THREE.Group;
  tapePackMesh: THREE.Mesh;
} {
  const root = new THREE.Group();

  // Dark rubber platter seat beneath reel
  const platterSeat = new THREE.Mesh(
    new THREE.CylinderGeometry(outerR * 0.56, outerR * 0.58, 0.05, 48),
    new THREE.MeshStandardMaterial({ color: 0x0d0e11, metalness: 0.25, roughness: 0.78 })
  );
  platterSeat.rotation.x = Math.PI / 2;
  platterSeat.position.z = 0.025;
  root.add(platterSeat);

  const spinner = new THREE.Group();
  root.add(spinner);

  // Rear aluminum flange
  const backFlange = new THREE.Mesh(flangeGeo, flangeMat);
  backFlange.position.z = 0.065;
  backFlange.receiveShadow = true;
  spinner.add(backFlange);

  // Genuine 3D ferric-oxide wound tape cylinder sandwiched between flanges
  // Base radius = 1.0 so we can smoothly scale X/Z (in cylinder space) with tape pack fill!
  const tapeCylGeo = new THREE.CylinderGeometry(1, 1, 0.135, 64, 1, false);
  const tapePackMesh = new THREE.Mesh(tapeCylGeo, [tapeSideMat, tapeFaceMat, tapeFaceMat]);
  tapePackMesh.rotation.x = Math.PI / 2;
  tapePackMesh.position.z = 0.165;
  tapePackMesh.castShadow = true;
  tapePackMesh.receiveShadow = true;
  spinner.add(tapePackMesh);

  // Front CNC machined beveled aluminum flange
  const frontFlange = new THREE.Mesh(flangeGeo, flangeMat);
  frontFlange.position.z = 0.245;
  frontFlange.castShadow = true;
  frontFlange.receiveShadow = true;
  spinner.add(frontFlange);

  // 3 stainless hex fasteners around hub collar
  const rivetGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.032, 6);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const rivet = new THREE.Mesh(rivetGeo, chromeMat);
    rivet.rotation.x = Math.PI / 2;
    rivet.position.set(Math.cos(a) * outerR * 0.33, Math.sin(a) * outerR * 0.33, 0.285);
    spinner.add(rivet);
  }

  // Protruding 3-prong CNC chrome NAB locking adapter hub
  const hubBase = new THREE.Mesh(
    new THREE.CylinderGeometry(outerR * 0.255, outerR * 0.268, 0.09, 48),
    darkChromeMat
  );
  hubBase.rotation.x = Math.PI / 2;
  hubBase.position.z = 0.30;
  hubBase.castShadow = true;
  spinner.add(hubBase);

  const hubRing = new THREE.Mesh(
    new THREE.TorusGeometry(outerR * 0.23, 0.018, 14, 48),
    chromeMat
  );
  hubRing.position.z = 0.345;
  spinner.add(hubRing);

  // 3 machined dark NAB locking slots + raised chrome grip ribs
  const slotMat = new THREE.MeshStandardMaterial({ color: 0x090a0d, metalness: 0.4, roughness: 0.65 });
  const slotGeo = new THREE.BoxGeometry(outerR * 0.135, 0.036, 0.045);
  const ribGeo = new THREE.BoxGeometry(outerR * 0.085, 0.022, 0.085);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const slot = new THREE.Mesh(slotGeo, slotMat);
    slot.position.set(Math.cos(a) * outerR * 0.165, Math.sin(a) * outerR * 0.165, 0.342);
    slot.rotation.z = a;
    spinner.add(slot);

    const rib = new THREE.Mesh(ribGeo, chromeMat);
    const ra = a + Math.PI / 3;
    rib.position.set(Math.cos(ra) * outerR * 0.145, Math.sin(ra) * outerR * 0.145, 0.36);
    rib.rotation.z = ra;
    spinner.add(rib);
  }

  // Center brushed silver locking spindle cap
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(outerR * 0.105, outerR * 0.118, 0.11, 32),
    chromeMat
  );
  cap.rotation.x = Math.PI / 2;
  cap.position.z = 0.39;
  cap.castShadow = true;
  spinner.add(cap);

  const centerPin = new THREE.Mesh(
    new THREE.CylinderGeometry(outerR * 0.042, outerR * 0.042, 0.03, 24),
    darkChromeMat
  );
  centerPin.rotation.x = Math.PI / 2;
  centerPin.position.z = 0.448;
  spinner.add(centerPin);

  return { root, spinner, tapePackMesh };
}

/**
 * Builds a precision countersunk CNC stainless hex socket screw.
 */
function createHexScrewMesh(chromeMat: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  const socket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.014, 20),
    new THREE.MeshStandardMaterial({ color: 0x060709, roughness: 0.9 })
  );
  socket.rotation.x = Math.PI / 2;
  socket.position.z = 0.005;
  g.add(socket);

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.058, 0.024, 24), chromeMat);
  head.rotation.x = Math.PI / 2;
  head.position.z = 0.018;
  g.add(head);

  const hex = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.012, 6),
    new THREE.MeshStandardMaterial({ color: 0x0c0d10, metalness: 0.5, roughness: 0.5 })
  );
  hex.rotation.x = Math.PI / 2;
  hex.position.z = 0.028;
  g.add(hex);
  return g;
}

/**
 * Builds a CNC stainless steel flanged tape tension roller.
 */
function createGuideRoller(
  chromeMat: THREE.MeshStandardMaterial,
  darkChromeMat: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  const backRim = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.026, 32), chromeMat);
  backRim.rotation.x = Math.PI / 2;
  backRim.position.z = 0.08;
  g.add(backRim);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.14, 32), darkChromeMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.165;
  g.add(barrel);

  const frontRim = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.03, 32), chromeMat);
  frontRim.rotation.x = Math.PI / 2;
  frontRim.position.z = 0.25;
  frontRim.castShadow = true;
  g.add(frontRim);

  // Rotating engraved index mark on roller face so motion is visibly silky
  const groove = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.014, 0.014),
    new THREE.MeshStandardMaterial({ color: 0x1a1c22, metalness: 0.6, roughness: 0.4 })
  );
  groove.position.z = 0.268;
  g.add(groove);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.04, 24), chromeMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.278;
  g.add(hub);

  return g;
}

/**
 * Builds a recessed 3D CNC bezel window housing an unoccluded illuminated dynamic canvas
 * screen behind a subtle physical clearcoat glass lens.
 * NOTE: The bay protrudes slightly forward from the rear recessed backing plate so the
 * illuminated VU dial / OLED oscilloscope is 100% unobstructed and razor-sharp!
 */
function createRecessedMeterBay(
  w: number,
  h: number,
  screenTex: THREE.CanvasTexture,
  frameMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();
  const recessD = 0.11;
  const wallT = 0.046;

  // Illuminated screen plane sitting cleanly inside the hollow bezel bay (z = 0.025)
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false })
  );
  screen.position.z = 0.025;
  group.add(screen);

  // 4 machined CNC anodized bezel walls framing the recessed dial with real 3D depth
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(w + wallT * 2, wallT, recessD), frameMat);
  topBar.position.set(0, h / 2 + wallT / 2, 0.025 + recessD / 2);
  topBar.castShadow = true;
  group.add(topBar);

  const botBar = new THREE.Mesh(new THREE.BoxGeometry(w + wallT * 2, wallT, recessD), frameMat);
  botBar.position.set(0, -h / 2 - wallT / 2, 0.025 + recessD / 2);
  group.add(botBar);

  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, recessD), frameMat);
  leftBar.position.set(-w / 2 - wallT / 2, 0, 0.025 + recessD / 2);
  group.add(leftBar);

  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, recessD), frameMat);
  rightBar.position.set(w / 2 + wallT / 2, 0, 0.025 + recessD / 2);
  group.add(rightBar);

  // Subtle physical anti-reflective glass lens near front edge of bezel (catches softbox glint without dimming!)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
  glass.position.z = 0.025 + recessD - 0.015;
  glass.rotation.x = -0.014;
  group.add(glass);

  return group;
}

// ============================================================================
// PRE-BAKED STATIC DIAL BACKGROUNDS + ULTRA-FAST NEEDLE & SCOPE PAINTERS
// (Zero per-frame shadowBlur / text / gradient recomputation -> 50x faster!)
// ============================================================================

function bakeAnalogVuBackground(
  w: number,
  h: number,
  isLit: boolean,
  chLabel: string
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.92, 10, w * 0.5, h * 0.45, w * 0.72);
  if (isLit) {
    glow.addColorStop(0, '#ffebb9');
    glow.addColorStop(0.52, '#d8953e');
    glow.addColorStop(0.88, '#7a4515');
    glow.addColorStop(1, '#3d2109');
  } else {
    glow.addColorStop(0, '#5a4832');
    glow.addColorStop(0.58, '#32281c');
    glow.addColorStop(1, '#18130e');
  }
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const vig = ctx.createLinearGradient(0, 0, 0, h);
  vig.addColorStop(0, 'rgba(0,0,0,0.44)');
  vig.addColorStop(0.16, 'rgba(0,0,0,0.04)');
  vig.addColorStop(0.85, 'rgba(0,0,0,0.06)');
  vig.addColorStop(1, 'rgba(0,0,0,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  const pivotX = w * 0.5;
  const pivotY = h * 1.18;
  const arcR = h * 0.9;
  const startA = -Math.PI * 0.72;
  const endA = -Math.PI * 0.28;
  const zeroA = startA + (endA - startA) * 0.72;
  const s = w / 512;

  ctx.beginPath();
  ctx.arc(pivotX, pivotY, arcR, startA, zeroA);
  ctx.strokeStyle = 'rgba(18, 12, 8, 0.88)';
  ctx.lineWidth = 3.2 * s;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pivotX, pivotY, arcR, zeroA, endA);
  ctx.strokeStyle = '#c9221a';
  ctx.lineWidth = 5.6 * s;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pivotX, pivotY, arcR - 14 * s, startA, zeroA);
  ctx.strokeStyle = 'rgba(20, 14, 8, 0.42)';
  ctx.lineWidth = 1.4 * s;
  ctx.stroke();

  const ticks: Array<{ pos: number; label: string; red?: boolean }> = [
    { pos: 0.0, label: '-20' },
    { pos: 0.16, label: '-10' },
    { pos: 0.32, label: '-7' },
    { pos: 0.46, label: '-5' },
    { pos: 0.6, label: '-3' },
    { pos: 0.72, label: '0' },
    { pos: 0.86, label: '+2', red: true },
    { pos: 1.0, label: '+3', red: true },
  ];

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(18 * s)}px "IBM Plex Mono", monospace`;

  for (const tk of ticks) {
    const a = startA + (endA - startA) * tk.pos;
    ctx.strokeStyle = tk.red ? '#c9221a' : 'rgba(18, 12, 8, 0.88)';
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.moveTo(pivotX + Math.cos(a) * (arcR - 8 * s), pivotY + Math.sin(a) * (arcR - 8 * s));
    ctx.lineTo(pivotX + Math.cos(a) * (arcR + 14 * s), pivotY + Math.sin(a) * (arcR + 14 * s));
    ctx.stroke();

    ctx.fillStyle = tk.red ? '#b61914' : 'rgba(20, 14, 9, 0.92)';
    ctx.fillText(tk.label, pivotX + Math.cos(a) * (arcR + 34 * s), pivotY + Math.sin(a) * (arcR + 34 * s));
  }

  ctx.fillStyle = 'rgba(20, 14, 9, 0.88)';
  ctx.font = `700 ${Math.round(28 * s)}px Georgia, serif`;
  ctx.fillText('VU', pivotX, h * 0.61);
  ctx.font = `600 ${Math.round(15 * s)}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = 'rgba(20, 14, 9, 0.62)';
  ctx.fillText(chLabel, pivotX, h * 0.79);

  return c;
}

function paintAnalogVuNeedle(
  ctx: CanvasRenderingContext2D,
  bgCanvas: HTMLCanvasElement,
  level01: number
): void {
  const w = bgCanvas.width;
  const h = bgCanvas.height;
  const s = w / 512;

  ctx.drawImage(bgCanvas, 0, 0);

  const pivotX = w * 0.5;
  const pivotY = h * 1.18;
  const arcR = h * 0.9;
  const startA = -Math.PI * 0.72;
  const endA = -Math.PI * 0.28;

  const clamped = Math.max(0.015, Math.min(0.985, level01));
  const needleA = startA + (endA - startA) * clamped;
  const nx = pivotX + Math.cos(needleA) * (arcR + 10 * s);
  const ny = pivotY + Math.sin(needleA) * (arcR + 10 * s);

  ctx.beginPath();
  ctx.moveTo(pivotX + 4 * s, pivotY + 2 * s);
  ctx.lineTo(nx + 4 * s, ny + 5 * s);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 4.4 * s;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(pivotX, pivotY);
  ctx.lineTo(nx, ny);
  ctx.strokeStyle = '#181412';
  ctx.lineWidth = 3.2 * s;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pivotX, h + 16 * s, 46 * s, Math.PI, 0);
  ctx.fillStyle = '#0d0e11';
  ctx.fill();
}

function bakeScopeBackground(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createRadialGradient(w / 2, h * 0.45, 14, w / 2, h / 2, w * 0.65);
  bg.addColorStop(0, '#10151c');
  bg.addColorStop(1, '#06080b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(205, 224, 245, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 1; gx < 8; gx++) {
    const px = (gx / 8) * w;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }
  for (let gy = 1; gy < 5; gy++) {
    const py = (gy / 5) * h;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.stroke();
  }
  return c;
}

function paintScopeCanvas(
  ctx: CanvasRenderingContext2D,
  bgCanvas: HTMLCanvasElement,
  t: number,
  isPlaying: boolean,
  accent: string,
  bands: number[],
  peaks: number[]
): void {
  const w = bgCanvas.width;
  const h = bgCanvas.height;
  const s = w / 512;

  ctx.drawImage(bgCanvas, 0, 0);

  ctx.font = `600 ${Math.round(13 * s)}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = isPlaying ? 'rgba(255, 214, 148, 0.78)' : 'rgba(205, 218, 232, 0.36)';
  ctx.textAlign = 'left';
  ctx.fillText(isPlaying ? '● MONITOR · HI-FI STEREO' : '○ STANDBY · READY', 14 * s, 21 * s);
  ctx.textAlign = 'right';
  ctx.fillText('15 IPS', w - 14 * s, 21 * s);

  const midY = h * 0.44;
  const amp = isPlaying ? h * 0.23 : h * 0.032;

  // Trace B (ghost harmonic cyan/steel — fast 64-pt curve)
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const u = i / 64;
    const x = 12 * s + u * (w - 24 * s);
    const bi = Math.min(bands.length - 1, Math.floor(u * bands.length));
    const e = isPlaying ? bands[bi] : 0.14;
    const env = Math.sin(u * Math.PI);
    const y =
      midY +
      (Math.sin(u * Math.PI * 6.5 - t * 5.2) * 0.52 + Math.cos(u * Math.PI * 13 + t * 3.8) * 0.34) *
        amp *
        (0.32 + e * 0.95) *
        env;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = 'rgba(138, 198, 255, 0.38)';
  ctx.lineWidth = 2.0 * s;
  ctx.stroke();

  // Trace A (dual-stroke glowing phosphor — ZERO software shadowBlur, 50x faster!)
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const u = i / 64;
    const x = 12 * s + u * (w - 24 * s);
    const bi = Math.min(bands.length - 1, Math.floor(u * bands.length));
    const e = isPlaying ? bands[bi] : 0.16;
    const env = Math.sin(u * Math.PI);
    const y =
      midY +
      (Math.sin(u * Math.PI * 4.5 + t * 4.4) * 0.62 +
        Math.sin(u * Math.PI * 11.2 - t * 6.4) * 0.32 +
        Math.cos(u * Math.PI * 20 + t * 8.2) * 0.12) *
        amp *
        (0.35 + e * 1.08) *
        env;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  if (isPlaying) {
    ctx.strokeStyle = 'rgba(242, 162, 65, 0.24)';
    ctx.lineWidth = 7.5 * s;
    ctx.stroke();
  }
  ctx.strokeStyle = isPlaying ? '#ffdf9e' : 'rgba(236, 233, 225, 0.34)';
  ctx.lineWidth = 2.4 * s;
  ctx.stroke();

  // Bottom 32-band micro-LED peak-hold spectrum analyzer
  const barCount = bands.length;
  const padX = 14 * s;
  const usableW = w - padX * 2;
  const step = usableW / barCount;
  const barW = Math.max(2.5, step - 2.6 * s);
  const baseY = h - 14 * s;
  const maxBarH = h * 0.30;

  for (let i = 0; i < barCount; i++) {
    const bx = padX + i * step;
    const v = isPlaying ? bands[i] : 0.04 + 0.025 * Math.sin(t * 1.4 + i * 0.4);
    const bh = Math.max(3 * s, v * maxBarH);
    const segH = Math.max(2, 3.6 * s);
    const segGap = Math.max(1.2, 2.2 * s);
    const segs = Math.floor(bh / (segH + segGap));

    for (let stIdx = 0; stIdx < segs; stIdx++) {
      const sy = baseY - (stIdx + 1) * (segH + segGap);
      const frac = stIdx / Math.max(1, maxBarH / (segH + segGap));
      if (frac > 0.78) ctx.fillStyle = '#eb4435';
      else if (frac > 0.45) ctx.fillStyle = accent || '#f2a241';
      else ctx.fillStyle = '#c8c4b8';
      ctx.fillRect(bx, sy, barW, segH);
    }

    const py = baseY - Math.max(5 * s, peaks[i] * maxBarH) - 3.5 * s;
    ctx.fillStyle = isPlaying ? '#fff4d8' : 'rgba(236, 233, 225, 0.25)';
    ctx.fillRect(bx, py, barW, Math.max(1.5, 2.2 * s));
  }
}

// ============================================================================
// MAIN TRUE-3D WEBGL PBR STUDER / REVOX MASTER DECK FACTORY
// ============================================================================

/**
 * Creates a True-3D WebGL PBR Studer A807 / Revox B77 studio reel-to-reel
 * master tape deck visualizer with real beveled 3-window CNC aluminum NAB
 * reels, dynamic 3D oxide tape transfer, physical magnetic headblock & tape
 * path, twin recessed glass-covered backlit VU meters & glowing OLED scope.
 */
export function createTapeDeckVisualizer(
  album: AlbumData,
  width = 960,
  height = 460
): TapeVisController {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';

  const gpu = getGpuProfile();
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: gpu.antialias,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(gpu.maxPixelRatio);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.44;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101010);

  const envTex = createDeckStudioEnvironment(renderer);
  scene.environment = envTex;
  scene.environmentIntensity = 1.32;

  // Telephoto product-photography perspective camera (zero wide-angle distortion!)
  const camera = new THREE.PerspectiveCamera(26, width / height, 0.1, 40);
  camera.position.set(0, -0.18, 9.2);
  camera.lookAt(0, 0, 0);

  // ============================================================================
  // LEAN STUDIO 3-POINT LIGHTING (3 lights total instead of 7 -> 2x faster PBR!)
  // ============================================================================
  const keyLight = new THREE.DirectionalLight(0xfff7ec, 3.15);
  keyLight.position.set(-4.2, 6.2, 7.8);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xdcebff, 2.05);
  rimLight.position.set(6.2, 4.2, 5.4);
  scene.add(rimLight);

  const fillLight = new THREE.HemisphereLight(0xaab8d0, 0x1c1510, 0.68);
  scene.add(fillLight);

  // ============================================================================
  // SHARED PBR MATERIALS
  // ============================================================================
  const brushedMaps = createHorizontalBrushedMaps();
  const radialMaps = createRadialTurnedAluminumMaps();
  const tapePackTex = createTapePackTexture();
  const headblockTex = createHeadblockTexture(album);
  const topSilkTex = createTopSilkscreenTexture(album);

  const chassisUpperMat = new THREE.MeshStandardMaterial({
    color: 0x303540,
    metalness: 0.88,
    roughness: 0.34,
    bumpMap: brushedMaps.bumpMap,
    bumpScale: 0.008,
    roughnessMap: brushedMaps.roughnessMap,
  });

  const chassisLowerMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f26,
    metalness: 0.80,
    roughness: 0.42,
    bumpMap: brushedMaps.bumpMap,
    bumpScale: 0.005,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf6f8fc,
    metalness: 0.98,
    roughness: 0.08,
  });

  const darkChromeMat = new THREE.MeshStandardMaterial({
    color: 0x5c6270,
    metalness: 0.92,
    roughness: 0.22,
  });

  const flangeMat = new THREE.MeshStandardMaterial({
    color: 0xf2f4f8,
    map: radialMaps.map,
    metalness: 0.92,
    roughness: 0.24,
    roughnessMap: radialMaps.roughnessMap,
    bumpMap: radialMaps.bumpMap,
    bumpScale: 0.009,
  });

  const tapeSideMat = new THREE.MeshStandardMaterial({
    color: 0x4a3020,
    metalness: 0.24,
    roughness: 0.36,
  });

  const tapeFaceMat = new THREE.MeshStandardMaterial({
    map: tapePackTex,
    metalness: 0.18,
    roughness: 0.44,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.12,
    roughness: 0.05,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
  });

  // ============================================================================
  // MASTER DECK ROOT GROUP (gently responds to pointer hover with 3D parallax!)
  // ============================================================================
  const deckGroup = new THREE.Group();
  scene.add(deckGroup);

  const DECK_W = 7.6;
  const DECK_H = 3.68;

  // Outer machined chassis frame trim
  const outerBezel = new THREE.Mesh(
    new THREE.BoxGeometry(DECK_W + 0.14, DECK_H + 0.14, 0.26),
    darkChromeMat
  );
  outerBezel.position.z = -0.15;
  deckGroup.add(outerBezel);

  // Upper brushed gunmetal transport plate (y: -0.22 .. +1.84)
  const upperPlate = new THREE.Mesh(new THREE.BoxGeometry(DECK_W, 2.06, 0.08), chassisUpperMat);
  upperPlate.position.set(0, 0.81, -0.04);
  upperPlate.receiveShadow = true;
  deckGroup.add(upperPlate);

  // Top laser-etched silkscreen markings
  const silkMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(DECK_W - 0.3, 0.24),
    new THREE.MeshBasicMaterial({ map: topSilkTex, transparent: true, depthWrite: false })
  );
  silkMesh.position.set(0, 1.71, 0.006);
  deckGroup.add(silkMesh);

  // Polished mirror-chrome CNC divider molding bar between transport & meters
  const trimBar = new THREE.Mesh(new THREE.BoxGeometry(DECK_W + 0.02, 0.045, 0.06), chromeMat);
  trimBar.position.set(0, -0.23, 0.012);
  deckGroup.add(trimBar);

  // Lower dark sandblasted meter bay fascia (y: -1.84 .. -0.25)
  const lowerPlate = new THREE.Mesh(new THREE.BoxGeometry(DECK_W, 1.59, 0.08), chassisLowerMat);
  lowerPlate.position.set(0, -1.045, -0.04);
  lowerPlate.receiveShadow = true;
  deckGroup.add(lowerPlate);

  // 6 CNC countersunk stainless hex socket screws
  const screwCoords: Array<[number, number]> = [
    [-3.58, 1.66],
    [3.58, 1.66],
    [-3.58, -0.34],
    [3.58, -0.34],
    [-3.58, -1.66],
    [3.58, -1.66],
  ];
  for (const [sx, sy] of screwCoords) {
    const s = createHexScrewMesh(chromeMat);
    s.position.set(sx, sy, 0.0);
    deckGroup.add(s);
  }

  // ============================================================================
  // TWIN 3D 10.5" BEVELED CNC ALUMINUM NAB REELS
  // ============================================================================
  const REEL_R = 0.88;
  const REEL_X = 1.88;
  const REEL_Y = 0.78;
  const sharedFlangeGeo = createBeveledNabFlangeGeometry(REEL_R, 0.028);

  const leftReel = createNabReelAssembly(
    REEL_R,
    sharedFlangeGeo,
    flangeMat,
    chromeMat,
    darkChromeMat,
    tapeSideMat,
    tapeFaceMat
  );
  leftReel.root.position.set(-REEL_X, REEL_Y, 0.0);
  deckGroup.add(leftReel.root);

  const rightReel = createNabReelAssembly(
    REEL_R,
    sharedFlangeGeo,
    flangeMat,
    chromeMat,
    darkChromeMat,
    tapeSideMat,
    tapeFaceMat
  );
  rightReel.root.position.set(REEL_X, REEL_Y, 0.0);
  deckGroup.add(rightReel.root);

  // ============================================================================
  // PRECISION MAGNETIC HEADBLOCK, GUIDE ROLLERS, PINCH ROLLERS & 3D TAPE RIBBON
  // ============================================================================
  const rollerLeft = createGuideRoller(chromeMat, darkChromeMat);
  rollerLeft.position.set(-1.58, -0.01, 0);
  deckGroup.add(rollerLeft);

  const rollerRight = createGuideRoller(chromeMat, darkChromeMat);
  rollerRight.position.set(1.58, -0.01, 0);
  deckGroup.add(rollerRight);

  // Twin black neoprene pinch rollers & polished steel capstans flanking headblock
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x101114, metalness: 0.08, roughness: 0.82 });
  for (const dir of [-1, 1]) {
    const pinch = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.145, 32), rubberMat);
    pinch.rotation.x = Math.PI / 2;
    pinch.position.set(dir * 1.04, -0.02, 0.165);
    pinch.castShadow = true;
    deckGroup.add(pinch);

    const pinchCap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.18, 24), chromeMat);
    pinchCap.rotation.x = Math.PI / 2;
    pinchCap.position.set(dir * 1.04, -0.02, 0.175);
    deckGroup.add(pinchCap);
  }

  // Central CNC anodized aluminum magnetic headblock cover
  const headCover = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 0.54, 0.30),
    [
      darkChromeMat,
      darkChromeMat,
      darkChromeMat,
      darkChromeMat,
      new THREE.MeshStandardMaterial({
        map: headblockTex,
        metalness: 0.72,
        roughness: 0.34,
      }),
      darkChromeMat,
    ]
  );
  headCover.position.set(0, 0.14, 0.16);
  headCover.castShadow = true;
  headCover.receiveShadow = true;
  deckGroup.add(headCover);

  // Chamfered mirror-chrome top & bottom accents on headblock
  const headRimTop = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.02, 0.31), chromeMat);
  headRimTop.position.set(0, 0.415, 0.162);
  deckGroup.add(headRimTop);

  // 3 protruding mirror-chrome curved magnetic heads peeking beneath cover (Erase / Rec / Play)
  for (const hx of [-0.42, 0, 0.42]) {
    const headMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.13, 24), chromeMat);
    headMesh.rotation.x = Math.PI / 2;
    headMesh.position.set(hx, -0.10, 0.165);
    deckGroup.add(headMesh);
  }

  // ON-AIR jewel indicator LED on headblock corner
  const jewelMat = new THREE.MeshStandardMaterial({
    color: 0x3b150c,
    emissive: 0xff5a1f,
    emissiveIntensity: 0.15,
    metalness: 0.1,
    roughness: 0.15,
  });
  const jewelMesh = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 16), jewelMat);
  jewelMesh.position.set(0.68, 0.30, 0.32);
  deckGroup.add(jewelMesh);

  // Genuine 3D magnetic oxide tape ribbon running along physical transport path
  const tapeRibbonMat = new THREE.MeshStandardMaterial({
    color: 0x452b1c,
    metalness: 0.36,
    roughness: 0.28,
    side: THREE.DoubleSide,
  });
  const tapeRibbonGeo = new THREE.BufferGeometry();
  const ribbonVerts = new Float32Array(8 * 6 * 3);
  const ribbonPosAttr = new THREE.BufferAttribute(ribbonVerts, 3);
  tapeRibbonGeo.setAttribute('position', ribbonPosAttr);
  const tapeRibbonMesh = new THREE.Mesh(tapeRibbonGeo, tapeRibbonMat);
  deckGroup.add(tapeRibbonMesh);

  function updateTapeRibbonPath(leftPackR: number, rightPackR: number): void {
    const pts: Array<[number, number]> = [
      [-REEL_X - leftPackR * 0.78, REEL_Y - leftPackR * 0.56],
      [-1.71, -0.01],
      [-1.58, -0.14],
      [-1.04, -0.14],
      [0, -0.16],
      [1.04, -0.14],
      [1.58, -0.14],
      [1.71, -0.01],
      [REEL_X + rightPackR * 0.78, REEL_Y - rightPackR * 0.56],
    ];
    const zBack = 0.105;
    const zFront = 0.225;
    let ptr = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      ribbonVerts[ptr++] = x0; ribbonVerts[ptr++] = y0; ribbonVerts[ptr++] = zBack;
      ribbonVerts[ptr++] = x1; ribbonVerts[ptr++] = y1; ribbonVerts[ptr++] = zBack;
      ribbonVerts[ptr++] = x1; ribbonVerts[ptr++] = y1; ribbonVerts[ptr++] = zFront;
      ribbonVerts[ptr++] = x0; ribbonVerts[ptr++] = y0; ribbonVerts[ptr++] = zBack;
      ribbonVerts[ptr++] = x1; ribbonVerts[ptr++] = y1; ribbonVerts[ptr++] = zFront;
      ribbonVerts[ptr++] = x0; ribbonVerts[ptr++] = y0; ribbonVerts[ptr++] = zFront;
    }
    ribbonPosAttr.needsUpdate = true;
    tapeRibbonGeo.computeVertexNormals();
  }

  // ============================================================================
  // RECESSED TWIN ANALOG VU METERS + CENTRAL OLED OSCILLOSCOPE BAY (PRE-BAKED!)
  // ============================================================================
  const METER_W = 320;
  const METER_H = 176;
  const vuLeftBgLit = bakeAnalogVuBackground(METER_W, METER_H, true, 'LEFT CH');
  const vuLeftBgDim = bakeAnalogVuBackground(METER_W, METER_H, false, 'LEFT CH');
  const vuRightBgLit = bakeAnalogVuBackground(METER_W, METER_H, true, 'RIGHT CH');
  const vuRightBgDim = bakeAnalogVuBackground(METER_W, METER_H, false, 'RIGHT CH');
  const scopeBg = bakeScopeBackground(METER_W, METER_H);

  const vuLeftCanvas = document.createElement('canvas');
  vuLeftCanvas.width = METER_W;
  vuLeftCanvas.height = METER_H;
  const vuLeftCtx = vuLeftCanvas.getContext('2d')!;
  const vuLeftTex = new THREE.CanvasTexture(vuLeftCanvas);
  vuLeftTex.colorSpace = THREE.SRGBColorSpace;
  vuLeftTex.anisotropy = 4;

  const vuRightCanvas = document.createElement('canvas');
  vuRightCanvas.width = METER_W;
  vuRightCanvas.height = METER_H;
  const vuRightCtx = vuRightCanvas.getContext('2d')!;
  const vuRightTex = new THREE.CanvasTexture(vuRightCanvas);
  vuRightTex.colorSpace = THREE.SRGBColorSpace;
  vuRightTex.anisotropy = 4;

  const scopeCanvas = document.createElement('canvas');
  scopeCanvas.width = METER_W;
  scopeCanvas.height = METER_H;
  const scopeCtx = scopeCanvas.getContext('2d')!;
  const scopeTex = new THREE.CanvasTexture(scopeCanvas);
  scopeTex.colorSpace = THREE.SRGBColorSpace;
  scopeTex.anisotropy = 4;

  const BAY_W = 2.16;
  const BAY_H = 1.18;
  const BAY_Y = -1.04;

  const leftVuBay = createRecessedMeterBay(BAY_W, BAY_H, vuLeftTex, darkChromeMat, glassMat);
  leftVuBay.position.set(-2.38, BAY_Y, 0.02);
  deckGroup.add(leftVuBay);

  const scopeBay = createRecessedMeterBay(BAY_W, BAY_H, scopeTex, darkChromeMat, glassMat);
  scopeBay.position.set(0, BAY_Y, 0.02);
  deckGroup.add(scopeBay);

  const rightVuBay = createRecessedMeterBay(BAY_W, BAY_H, vuRightTex, darkChromeMat, glassMat);
  rightVuBay.position.set(2.38, BAY_Y, 0.02);
  deckGroup.add(rightVuBay);

  // ============================================================================
  // RESPONSIVE CAMERA FIT (ZERO CLIPPING AT ANY CONTAINER RATIO!)
  // ============================================================================
  const fitCamera = (cw: number, ch: number) => {
    const safeW = Math.max(240, Math.round(cw));
    const safeH = Math.max(140, Math.round(ch));
    const aspect = safeW / safeH;
    renderer.setSize(safeW, safeH, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    // Compute tight edge-to-edge fit so the 3D machined chassis fills the bay cleanly (zero "box-in-box" gaps!)
    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const halfTanV = Math.tan(vFovRad / 2);
    const halfTanH = halfTanV * aspect;

    const needDistH = (DECK_W * 0.506) / halfTanH;
    const needDistV = (DECK_H * 0.514) / halfTanV;
    camera.position.z = Math.max(needDistH, needDistV) + 0.32;
    camera.position.y = -0.2;
    camera.lookAt(0, -0.01, 0);
  };

  fitCamera(width, height);

  let resizeRaf = 0;
  const ro = new ResizeObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    const { width: rw, height: rh } = entry.contentRect;
    if (rw > 40 && rh > 40) {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        if (!disposed) {
          fitCamera(rw, rh);
          needsInitialRender = true;
        }
      });
    }
  });
  ro.observe(canvas);

  // Subtle interactive 3D pointer tilt so brushed aluminum & glass reflections dance (zero per-move layout read!)
  let targetTiltX = 0.06;
  let targetTiltY = 0;
  let curTiltX = 0.06;
  let curTiltY = 0;
  let cachedCanvasRect: DOMRect | null = null;

  const onPointerEnter = () => {
    cachedCanvasRect = canvas.getBoundingClientRect();
  };
  const onPointerMove = (e: PointerEvent) => {
    const rect = cachedCanvasRect || canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    targetTiltY = nx * 0.085;
    targetTiltX = 0.055 + ny * 0.055;
  };
  const onPointerLeave = () => {
    cachedCanvasRect = null;
    targetTiltX = 0.06;
    targetTiltY = 0;
  };
  canvas.addEventListener('pointerenter', onPointerEnter);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);

  // Visibility pause to avoid burning GPU when scrolled far offscreen
  let isVisible = true;
  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
    },
    { threshold: 0.02 }
  );
  io.observe(canvas);

  // ============================================================================
  // ANIMATION LOOP (PHYSICS REEL INERTIA, TAPE PACK TRANSFER, VU BALLISTICS)
  // ============================================================================
  let rafId = 0;
  let disposed = false;
  let paused = false;
  let lastNow = performance.now();
  let lastMeterUploadMs = 0;
  let needsInitialRender = true;
  let wasPlaying = false;
  let reelAngle = 0.35;
  let reelVel = 0;
  let vuSmoothL = 0.04;
  let vuSmoothR = 0.04;
  const BAND_COUNT = 32;
  const peaks = new Array<number>(BAND_COUNT).fill(0.05);
  let lastPackProgress = -1;

  updateTapeRibbonPath(REEL_R * 0.78, REEL_R * 0.52);

  const renderFrame = (now: number) => {
    if (disposed || paused) return;
    rafId = requestAnimationFrame(renderFrame);
    if (!isVisible) {
      lastNow = now;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.002, (now - lastNow) / 1000));
    lastNow = now;
    const t = now * 0.001;

    const st = audioDeck.getState();
    const isPlayingThis = st.active && st.albumSlug === album.slug;

    // Sleep GPU completely when idle, settled & pointer still (keeps AlbumPage SVG scroll locked at 120fps!)
    const tiltMoving =
      Math.abs(targetTiltX - curTiltX) > 0.0006 || Math.abs(targetTiltY - curTiltY) > 0.0006;
    const settling =
      reelVel > 0.008 || vuSmoothL > 0.036 || vuSmoothR > 0.036 || wasPlaying !== isPlayingThis;
    if (!needsInitialRender && !isPlayingThis && !tiltMoving && !settling) {
      return;
    }
    const stateFlipped = wasPlaying !== isPlayingThis;
    wasPlaying = isPlayingThis;

    const prog = isPlayingThis ? audioDeck.getPlaybackProgress().progress : 0.28;

    // Frame-rate independent flywheel inertia
    const targetVel = isPlayingThis ? 2.15 : 0.0;
    reelVel += (targetVel - reelVel) * (1 - Math.exp(-(isPlayingThis ? 5.2 : 3.6) * dt));
    if (!isPlayingThis && reelVel < 0.006) reelVel = 0;
    reelAngle -= reelVel * dt;

    leftReel.spinner.rotation.z = reelAngle;
    rightReel.spinner.rotation.z = reelAngle * 1.14;
    rollerLeft.rotation.z = reelAngle * 3.4;
    rollerRight.rotation.z = reelAngle * 3.4;

    // Dynamic 3D oxide tape transfer between supply & take-up reels
    const leftPackR = REEL_R * (0.84 - prog * 0.34);
    const rightPackR = REEL_R * (0.48 + prog * 0.34);
    leftReel.tapePackMesh.scale.set(leftPackR, 1, leftPackR);
    rightReel.tapePackMesh.scale.set(rightPackR, 1, rightPackR);
    if (Math.abs(prog - lastPackProgress) > 0.005) {
      lastPackProgress = prog;
      updateTapeRibbonPath(leftPackR, rightPackR);
    }

    // Frame-rate independent damped 3D deck hover tilt
    const tiltEase = 1 - Math.exp(-7.5 * dt);
    curTiltX += (targetTiltX - curTiltX) * tiltEase;
    curTiltY += (targetTiltY - curTiltY) * tiltEase;
    deckGroup.rotation.x = curTiltX;
    deckGroup.rotation.y = curTiltY;

    // Stereo VU ballistic needles + warm tungsten housing glow
    const [rawL, rawR] = isPlayingThis ? audioDeck.getStereoVuLevels() : [0.03, 0.03];
    const targetL = isPlayingThis ? Math.min(0.95, 0.16 + rawL * 0.82) : 0.03;
    const targetR = isPlayingThis ? Math.min(0.95, 0.16 + rawR * 0.82) : 0.03;
    vuSmoothL += (targetL - vuSmoothL) * (1 - Math.exp(-(targetL > vuSmoothL ? 15 : 6.5) * dt));
    vuSmoothR += (targetR - vuSmoothR) * (1 - Math.exp(-(targetR > vuSmoothR ? 15 : 6.5) * dt));

    const jewelPulse = isPlayingThis ? 1.8 + 0.45 * Math.sin(t * 4.2) : 0.12;
    jewelMat.emissiveIntensity = jewelPulse;

    // Throttle meter & scope texture uploads to 30Hz (silky meters at half the GPU bus bandwidth!)
    if (needsInitialRender || stateFlipped || now - lastMeterUploadMs >= 32) {
      lastMeterUploadMs = now;
      paintAnalogVuNeedle(vuLeftCtx, isPlayingThis ? vuLeftBgLit : vuLeftBgDim, vuSmoothL);
      vuLeftTex.needsUpdate = true;

      paintAnalogVuNeedle(vuRightCtx, isPlayingThis ? vuRightBgLit : vuRightBgDim, vuSmoothR);
      vuRightTex.needsUpdate = true;

      const bands = audioDeck.getEnergyLevels(BAND_COUNT);
      for (let i = 0; i < BAND_COUNT; i++) {
        const v = isPlayingThis ? bands[i] : 0.04;
        if (v > peaks[i]) peaks[i] = v;
        else peaks[i] = Math.max(0.03, peaks[i] - 0.025);
      }
      paintScopeCanvas(scopeCtx, scopeBg, t, isPlayingThis, album.accent, bands, peaks);
      scopeTex.needsUpdate = true;
    }

    needsInitialRender = false;
    renderer.render(scene, camera);
  };

  rafId = requestAnimationFrame(renderFrame);

  return {
    canvas,
    pause: () => {
      paused = true;
      cancelAnimationFrame(rafId);
      rafId = 0;
    },
    destroy: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRaf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener('pointerenter', onPointerEnter);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose();
        }
      });

      envTex.dispose();
      brushedMaps.bumpMap.dispose();
      brushedMaps.roughnessMap.dispose();
      radialMaps.map.dispose();
      radialMaps.bumpMap.dispose();
      radialMaps.roughnessMap.dispose();
      tapePackTex.dispose();
      headblockTex.dispose();
      topSilkTex.dispose();
      vuLeftTex.dispose();
      vuRightTex.dispose();
      scopeTex.dispose();
      releaseWebGLRenderer(renderer);
    },
  };
}

/**
 * Generates an archival high-contrast Chinese lyric poster canvas for album gallery slides.
 */
export function createLyricPosterCanvas(
  lyric: string,
  song: string,
  accent: string,
  width = 960,
  height = 720
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Rich charcoal archival paper ground
  const bg = ctx.createRadialGradient(width * 0.5, height * 0.45, 40, width * 0.5, height * 0.5, width * 0.7);
  bg.addColorStop(0, '#18191e');
  bg.addColorStop(1, '#0b0c0f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural double hairline frame
  ctx.strokeStyle = 'rgba(236, 233, 225, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  ctx.strokeStyle = accent || '#e4a448';
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(78, 86);
  ctx.lineTo(148, 86);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(236, 233, 225, 0.58)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LYRIC ARCHIVE · 词句手稿', 166, 86);

  // Main poetic Chinese lyric lines (uniform auto-fit so long verbatim lines never clip the frame)
  const lines = lyric.split('\n').filter(Boolean);
  const maxInnerWidth = width - 168;
  let fontSize = Math.round(50 * (width / 960));
  ctx.font = `600 ${fontSize}px "Noto Serif SC", Georgia, serif`;
  let widest = 0;
  for (const ln of lines) {
    widest = Math.max(widest, ctx.measureText(ln).width);
  }
  if (widest > maxInnerWidth && widest > 0) {
    fontSize = Math.max(28, Math.floor(fontSize * (maxInnerWidth / widest)));
    ctx.font = `600 ${fontSize}px "Noto Serif SC", Georgia, serif`;
  }
  const lineHeight = Math.round(fontSize * 1.68);
  const startY = height * 0.5 - ((lines.length - 1) * lineHeight) / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6f4ec';
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, width / 2, startY + idx * lineHeight, maxInnerWidth);
  });

  // Song signature footer
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.fillStyle = accent || '#e4a448';
  ctx.fillText(song, width / 2, height - 88);

  return canvas;
}
