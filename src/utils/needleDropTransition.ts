import * as THREE from 'three';
import { ALBUMS, type AlbumData } from '../data/albums';
import {
  createAudiophileVinylGeometry,
  createAudiophileVinylMaterial,
  updateAudiophileVinylLabel,
} from './vinylRenderer';
import { audioDeck } from './audioDeck';
import { getGpuProfile } from './gpuTier';

export interface VinylLaunchAnchor {
  /** Normalized X/Y center of the vinyl disc inside `.vhs` container (0..1) */
  nx: number;
  ny: number;
  /** Disc radius relative to `.vhs` container height (0..1) */
  radiusRatioH: number;
  /** Current disc rotation in clockwise radians for a 0-deg handoff */
  spinAngle: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutQuart(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 4);
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutQuint(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 5);
}

// ============================================================================
// HIGH-CONTRAST STUDIO HDRI & PRECISION CNC METALLIC PROCEDURAL TEXTURES
// ============================================================================

/**
 * Generates a CRISP high-contrast studio product-photography environment map
 * (sharp linear softbox light strips separated by dark negative-fill flags,
 * warm tungsten bounce & cool steel horizon reflections) at low PMREM blur
 * (sigma = 0.012) so chrome tubes, chamfered CNC edges & machined aluminum
 * gleam with unmistakable Leica / Bang & Olufsen metallic sharpness!
 */
function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0c0d10);

  // Subtle architectural studio dome gradient (prevents chrome from reflecting dead black voids)
  const domeGeo = new THREE.SphereGeometry(28, 32, 16);
  const domeCanvas = document.createElement('canvas');
  domeCanvas.width = 256;
  domeCanvas.height = 128;
  const dctx = domeCanvas.getContext('2d')!;
  const dg = dctx.createLinearGradient(0, 0, 0, 128);
  dg.addColorStop(0.0, '#3a3e48');
  dg.addColorStop(0.28, '#1d1f26');
  dg.addColorStop(0.47, '#4c505a'); // Crisp studio horizon reflection band
  dg.addColorStop(0.51, '#09090c'); // Sharp negative-fill dark horizon cut
  dg.addColorStop(1.0, '#070709');
  dctx.fillStyle = dg;
  dctx.fillRect(0, 0, 256, 128);
  const domeTex = new THREE.CanvasTexture(domeCanvas);
  domeTex.colorSpace = THREE.SRGBColorSpace;
  envScene.add(
    new THREE.Mesh(
      domeGeo,
      new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide })
    )
  );

  // Gradient softbox helper: renders an authentic studio strip softbox with bright core & crisp dark edge
  const makeSoftboxTexture = (innerHex: string, outerHex: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, outerHex);
    g.addColorStop(0.22, innerHex);
    g.addColorStop(0.78, innerHex);
    g.addColorStop(1, outerHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const warmStripTex = makeSoftboxTexture('#fff8ee', '#1a1816');
  const coolStripTex = makeSoftboxTexture('#dce8ff', '#10141c');

  const addSoftbox = (
    w: number,
    h: number,
    tex: THREE.Texture,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: new THREE.Color(intensity, intensity, intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Overhead twin parallel studio softbox strips (creates razor-sharp twin specular highways along chrome S-tube!)
  addSoftbox(18, 2.2, warmStripTex, 3.8, [2.8, 9.5, 4.2]);
  addSoftbox(16, 1.8, coolStripTex, 2.9, [-3.8, 8.8, -3.2]);
  // High-angle right key strip (lights up gimbal yoke bevels, counterweight knurling & headshell chamfers!)
  addSoftbox(11, 2.0, warmStripTex, 3.4, [9.5, 6.2, 3.5]);
  // Low front-right catchlight strip (gives mirror reflection along beveled platter edge & pitch fader)
  addSoftbox(12, 1.4, coolStripTex, 2.2, [6.5, 2.2, 8.8]);
  // Warm amber bounce panel on lower-left (echoes Technics strobe lamp on nearby aluminum chamfers)
  const amberMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xff9b38).multiplyScalar(2.4),
    side: THREE.DoubleSide,
  });
  const amberPanel = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 3.6), amberMat);
  amberPanel.position.set(-8.5, 2.6, 5.8);
  amberPanel.lookAt(0, 0, 0);
  envScene.add(amberPanel);

  // Dark negative-fill flags between overhead strips for razor-sharp metallic contrast!
  const flagMat = new THREE.MeshBasicMaterial({ color: 0x020203, side: THREE.DoubleSide });
  const flag1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 2.4), flagMat);
  flag1.position.set(0, 8.6, 0.8);
  flag1.lookAt(0, 0, 0);
  envScene.add(flag1);

  // Low sigma (0.012) preserves razor-crisp metallic reflections instead of washing them into grey fog!
  const rt = pmrem.fromScene(envScene, 0.012);
  pmrem.dispose();
  return rt.texture;
}

/**
 * Generates ultra-fine brushed anodized aluminum bump & roughness textures (1024x1024).
 */
function createBrushedAluminumTextures(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#5c5c5c';
  rctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const streak = Math.sin(y * 1.37) * 16 + Math.sin(y * 3.71) * 10 + (Math.random() - 0.5) * 38;
    const bVal = Math.max(40, Math.min(220, Math.round(128 + streak)));
    bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bctx.fillRect(0, y, size, 1);

    const rVal = Math.max(42, Math.min(138, Math.round(84 + streak * 0.85)));
    rctx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rctx.fillRect(0, y, size, 1);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 2);
  roughnessMap.anisotropy = 4;

  return { bumpMap, roughnessMap };
}

/**
 * Generates CNC precision diamond-knurled metal bump & roughness maps (256x256, 4x faster!).
 */
function createKnurledMetalTextures(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const bImg = bctx.createImageData(size, size);
  const rImg = rctx.createImageData(size, size);
  const freq = 32;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2 * freq;
      const v = (y / size) * Math.PI * 2 * (freq * 0.55);
      // Diamond pyramid CNC knurl pattern
      const d1 = Math.abs(Math.sin(u + v));
      const d2 = Math.abs(Math.sin(u - v));
      const pyramid = Math.min(d1, d2);
      const bVal = Math.round(30 + pyramid * 220);
      const rVal = Math.round(135 - pyramid * 85); // Shiny diamond peaks, darker matte valleys!
      const idx = (y * size + x) * 4;
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }
  bctx.putImageData(bImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { bumpMap, roughnessMap };
}

/**
 * Generates radial lathe-turned concentric CD-spin metal texture (256x256, shared across deck & gimbal).
 */
let cachedRadialLatheTex: THREE.CanvasTexture | null = null;
function createRadialLatheTexture(): THREE.CanvasTexture {
  if (cachedRadialLatheTex) return cachedRadialLatheTex;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let r = 3; r < size * 0.5; r += 1.6) {
    const v = Math.round(92 + (Math.sin(r * 1.9) * 0.5 + 0.5) * 86);
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  cachedRadialLatheTex = tex;
  return tex;
}

/**
 * Generates calibrated tracking-force dial texture (`0 · 0.5 · 1.0 · 1.5 · 2.0 · 2.5 · 3.0`)
 */
function createTrackingForceDialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.scale(0.5, 0.5);

  ctx.fillStyle = '#151619';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#eceae2';
  ctx.fillStyle = '#eceae2';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const marks = ['0', '0.5', '1.0', '1.5', '2.0', '2.5', '3.0', '3.5'];
  for (let i = 0; i < 32; i++) {
    const x = (i / 32) * 512;
    const isMajor = i % 4 === 0;
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, isMajor ? 46 : 30);
    ctx.stroke();

    if (isMajor) {
      ctx.fillText(marks[i / 4], x, 82);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates crisp laser-etched silkscreen plate textures for Start/Stop button & Pitch Fader deck.
 */
function createStartButtonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 170;
  const ctx = c.getContext('2d')!;
  ctx.scale(0.5, 0.5);

  // Brushed gunmetal silver top
  const g = ctx.createLinearGradient(0, 0, 512, 340);
  g.addColorStop(0, '#5a5d66');
  g.addColorStop(0.5, '#43464e');
  g.addColorStop(1, '#31333a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 340);

  for (let y = 0; y < 340; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y, 512, 2);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 472, 300);

  ctx.fillStyle = '#f2efe6';
  ctx.font = '600 44px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START · STOP', 256, 174);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPitchPlateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.scale(0.5, 0.5);

  ctx.fillStyle = '#131418';
  ctx.fillRect(0, 0, 256, 768);

  ctx.strokeStyle = 'rgba(232,230,224,0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 240, 752);

  ctx.fillStyle = '#d8d5cc';
  ctx.font = '600 20px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PITCH ADJ. %', 128, 46);
  ctx.fillText('QUARTZ', 128, 734);

  const labels = ['-8', '-6', '-4', '-2', '0', '+2', '+4', '+6', '+8'];
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (let i = 0; i <= 16; i++) {
    const y = 110 + (i / 16) * 548;
    const isMajor = i % 2 === 0;
    ctx.strokeStyle = i === 8 ? '#45e88a' : 'rgba(238,236,228,0.72)';
    ctx.lineWidth = isMajor ? 3 : 1.6;
    ctx.beginPath();
    ctx.moveTo(70, y);
    ctx.lineTo(isMajor ? 104 : 92, y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(152, y);
    ctx.lineTo(isMajor ? 186 : 168, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = i === 8 ? '#45e88a' : 'rgba(232,230,224,0.78)';
      ctx.fillText(labels[i / 2], 60, y);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Helper: builds a CNC-machined rounded-rectangle beveled solid (lean 2-segment bevel for 4x fewer tris).
 */
function createBeveledPlateGeometry(
  w: number,
  h: number,
  d: number,
  cornerRadius: number,
  bevelSize: number
): THREE.BufferGeometry {
  const hw = w / 2 - bevelSize;
  const hd = d / 2 - bevelSize;
  const r = Math.min(cornerRadius, hw * 0.48, hd * 0.48);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const depth = Math.max(0.005, h - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

/**
 * Builds an authentic CNC-machined tapered die-cast audiophile Headshell with
 * twin slotted cartridge adjustment holes & chamfered edges!
 */
function createSlottedHeadshellGeometry(len: number, rearW: number, frontW: number, thick: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const rRear = rearW * 0.5;
  const rFront = frontW * 0.5;
  shape.moveTo(0, -rRear);
  shape.lineTo(len * 0.88, -rFront);
  shape.quadraticCurveTo(len, -rFront, len, -rFront * 0.65);
  shape.lineTo(len, rFront * 0.65);
  shape.quadraticCurveTo(len, rFront, len * 0.88, rFront);
  shape.lineTo(0, rRear);
  shape.closePath();

  // Twin authentic longitudinal machined weight-reduction / alignment screw slots!
  for (const zOff of [-0.036, 0.036]) {
    const slot = new THREE.Path();
    const x0 = len * 0.28;
    const x1 = len * 0.72;
    const sw = 0.011;
    slot.moveTo(x0, zOff - sw);
    slot.lineTo(x1, zOff - sw);
    slot.absarc(x1, zOff, sw, -Math.PI / 2, Math.PI / 2, false);
    slot.lineTo(x0, zOff + sw);
    slot.absarc(x0, zOff, sw, Math.PI / 2, (Math.PI * 3) / 2, false);
    shape.holes.push(slot);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Generates a soft feathered radial acoustic touchdown wave shader (replaces harsh flat rings!).
 */
function createTouchdownWaveMaterial(accentHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(accentHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        if (uProgress <= 0.001 || uProgress >= 0.999) discard;
        vec2 p = vUv * 2.0 - 1.0;
        float d = length(p);
        if (d > 1.0) discard;

        float easeP = 1.0 - pow(1.0 - uProgress, 3.0);
        float fade = pow(1.0 - uProgress, 1.4);

        // Two ultra-fine softly feathered acoustic ripples radiating from exact stylus point
        float r1 = 0.08 + easeP * 0.82;
        float r2 = 0.04 + easeP * 0.48;
        float ring1 = exp(-pow((d - r1) * 26.0, 2.0)) * 0.72 * fade;
        float ring2 = exp(-pow((d - r2) * 32.0, 2.0)) * 0.55 * fade;

        // Delicate warm ruby-gold needle-groove contact shimmer right beneath stylus tip
        float core = exp(-d * d * 42.0) * (0.45 + 0.45 * fade);

        vec3 col = uColor * (ring1 + core * 0.65) + vec3(1.0, 0.96, 0.88) * (ring2 + core * 0.55);
        float alpha = clamp(ring1 + ring2 + core * 0.85, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 250, 236, 1)');
  g.addColorStop(0.28, 'rgba(255, 168, 72, 0.62)');
  g.addColorStop(0.65, 'rgba(242, 138, 46, 0.14)');
  g.addColorStop(1, 'rgba(242, 138, 46, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

/**
 * Museum-Grade True-3D PBR CNC Metallic Turntable Needle-Drop Ritual (~2.52s after 340ms extract):
 * - Crisp studio strip-softbox PMREM reflections (sigma = 0.012) for unmistakable machined metal sheen
 * - Fully CNC-chamfered anodized brushed aluminum plinth, laser-etched Start/Stop & Pitch Adj. plates
 * - 216 instanced 3D machined chrome strobe dots on 45° beveled cast-aluminum platter + warm amber lamp tower
 * - Multi-tier CNC diamond-knurled VTA gimbal, animated hydraulic cueing lifter & lever, calibrated tracking-force dial
 * - Slotted die-cast magnesium headshell with twin gold hex bolts, 4 colored cartridge lead wires, faceted cartridge & diamond stylus
 * - Audiophile 180g obsidian anisotropic micro-grooved LatheGeometry vinyl + 1024x1024 collector pressed paper label
 * - Deliberate, unhurried cinematic camera sweep (~2.86s total with extraction) and feathered acoustic wave shimmer!
 */
export class NeedleDropTransition {
  private curtain: HTMLDivElement;
  private backdropEl: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private hudEl: HTMLDivElement;
  private hudStatusEl: HTMLDivElement;
  private hudTitleEl: HTMLDivElement;

  private initialized = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private envMap!: THREE.Texture;

  // 3D Turntable hierarchy
  private deckGroup!: THREE.Group;
  private platterGroup!: THREE.Group;
  private vinylGroup!: THREE.Group;
  private vinylShaderMat!: THREE.ShaderMaterial;
  private tonearmGroup!: THREE.Group;
  private armYawPivot!: THREE.Group;
  private armPitchPivot!: THREE.Group;
  private cueLifterBar!: THREE.Mesh;
  private cueLeverPivot!: THREE.Group;
  private strobeLight!: THREE.PointLight;
  private strobeHaloMat!: THREE.MeshBasicMaterial;
  private cartridgeAccentMat!: THREE.MeshStandardMaterial;
  private stylusTipMat!: THREE.MeshStandardMaterial;

  // Feathered 3D acoustic touchdown wave mesh
  private waveMesh!: THREE.Mesh;
  private waveMat!: THREE.ShaderMaterial;

  // Analytically computed tonearm angles & world-space groove contact coordinates
  private readonly PLATTER_R = 2.0;
  private armPivotX = 2.48;
  private armPivotZ = -1.24;
  private armEffLen = 2.31;
  private armPhiLocal = 0.127;
  private restYaw = 0;
  private grooveYaw = 0;
  private stylusWorldX = 0;
  private stylusWorldZ = 0;

  private rafId = 0;
  private running = false;
  private lastRenderW = 0;
  private lastRenderH = 0;
  private appliedAlbumSlug = '';

  constructor(vhsContainer: HTMLElement) {
    this.curtain = document.createElement('div');
    this.curtain.className = 'needle-curtain';
    this.curtain.setAttribute('aria-hidden', 'true');

    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'needle-curtain-backdrop';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'needle-curtain-canvas';

    this.hudEl = document.createElement('div');
    this.hudEl.className = 'needle-curtain-hud';
    this.hudStatusEl = document.createElement('div');
    this.hudStatusEl.className = 'needle-hud-status';
    this.hudTitleEl = document.createElement('div');
    this.hudTitleEl.className = 'needle-hud-title';
    this.hudEl.appendChild(this.hudStatusEl);
    this.hudEl.appendChild(this.hudTitleEl);

    this.curtain.appendChild(this.backdropEl);
    this.curtain.appendChild(this.canvas);
    this.curtain.appendChild(this.hudEl);
    vhsContainer.appendChild(this.curtain);
  }

  private ensureThreeScene(): void {
    if (this.initialized) return;
    this.initialized = true;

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
    this.renderer.toneMappingExposure = 1.28;
    // Disabled expensive 1024x1024 PCFSoftShadowMap (vinyl shader already computes analytical soft tonearm shadow!)
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 16 / 10, 0.1, 60);

    // Crisp studio strip-softbox HDRI reflections (the secret to genuine Leica/Technics metal!)
    this.envMap = createStudioEnvironment(this.renderer);
    this.scene.environment = this.envMap;

    // 1. Lean Studio Product-Photography Lighting Rig (zero SpotLight/ShadowMap overhead!)
    const hemi = new THREE.HemisphereLight(0xf2f5ff, 0x121216, 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff6ea, 3.05);
    keyLight.position.set(4.2, 8.0, 4.4);
    this.scene.add(keyLight);

    // Crisp cool steel back-rim light to ignite every chamfered aluminum edge & chrome curve!
    const rimLight = new THREE.DirectionalLight(0xb2ccff, 1.75);
    rimLight.position.set(-5.8, 4.6, -5.6);
    this.scene.add(rimLight);

    // 2. Build the CNC Precision 3D Turntable Deck, Vinyl & Tonearm
    this.buildTurntableDeck();
    this.buildVinylRecord();
    this.buildTonearmAssembly();
    this.buildTouchdownEffects();
  }

  private syncCanvasSize(w: number, h: number): void {
    const rw = Math.max(320, Math.round(w));
    const rh = Math.max(240, Math.round(h));
    // Never reassign canvas.width/height when unchanged (avoids full D3D11 WebGL swapchain reallocation!)
    if (rw !== this.lastRenderW || rh !== this.lastRenderH) {
      this.lastRenderW = rw;
      this.lastRenderH = rh;
      this.renderer.setSize(rw, rh, false);
      this.camera.aspect = rw / rh;
      this.camera.updateProjectionMatrix();
    }
  }

  public prewarm(): void {
    if (this.initialized) return;
    this.ensureThreeScene();
    const rect = this.curtain.parentElement?.getBoundingClientRect();
    this.syncCanvasSize(rect?.width || 1360, rect?.height || 850);
    this.camera.position.set(0.45, 4.95, 4.78);
    this.camera.lookAt(0.36, -0.04, 0.14);
    this.renderer.compile(this.scene, this.camera);
    // Execute 1 silent warm-up render so Windows D3D11 ANGLE builds all GPU PSOs & buffers BEFORE first click!
    this.renderer.render(this.scene, this.camera);
  }

  private buildTurntableDeck(): void {
    const R = this.PLATTER_R;
    this.deckGroup = new THREE.Group();
    this.scene.add(this.deckGroup);

    const { bumpMap: alumBump, roughnessMap: alumRough } = createBrushedAluminumTextures();
    const radialCapTex = createRadialLatheTexture();
    const startBtnTex = createStartButtonTexture();
    const pitchPlateTex = createPitchPlateTexture();

    // Machined brushed dark titanium-aluminum plinth
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x26282e,
      metalness: 0.88,
      roughness: 0.34,
      bumpMap: alumBump,
      bumpScale: 0.009,
      roughnessMap: alumRough,
      envMapIntensity: 1.55,
    });

    // Mirror-polished machined chrome
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xf4f3ee,
      metalness: 0.99,
      roughness: 0.075,
      envMapIntensity: 1.85,
    });

    // Satin CNC-turned aluminum (radial CD sheen on top caps)
    const latheCapMat = new THREE.MeshStandardMaterial({
      color: 0xd8d7d0,
      metalness: 0.95,
      roughness: 0.19,
      bumpMap: radialCapTex,
      bumpScale: 0.008,
      envMapIntensity: 1.7,
    });

    // Gunmetal bead-blasted anodized aluminum
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x1b1d22,
      metalness: 0.82,
      roughness: 0.28,
      envMapIntensity: 1.35,
    });

    // 1. CNC Chamfered Heavy Anodized Aluminum Plinth (top face at y = -0.18)
    const plinthW = 8.6;
    const plinthH = 0.58;
    const plinthD = 6.1;
    const plinth = new THREE.Mesh(
      createBeveledPlateGeometry(plinthW, plinthH, plinthD, 0.22, 0.045),
      plinthMat
    );
    plinth.position.set(0.55, -0.18 - plinthH / 2, 0.04);
    plinth.receiveShadow = true;
    this.deckGroup.add(plinth);

    // Machined satin-chrome mid-chassis accent reveal strip around plinth perimeter
    const trimFrame = new THREE.Mesh(
      createBeveledPlateGeometry(plinthW + 0.04, 0.045, plinthD + 0.04, 0.23, 0.012),
      new THREE.MeshStandardMaterial({
        color: 0x8e919a,
        metalness: 0.95,
        roughness: 0.22,
        envMapIntensity: 1.6,
      })
    );
    trimFrame.position.set(0.55, -0.24, 0.04);
    this.deckGroup.add(trimFrame);

    // Precision machined circular platter well bezel (LatheGeometry with chamfered lip!)
    const wellPts = [
      new THREE.Vector2(R * 1.04, -0.18),
      new THREE.Vector2(R * 1.08, -0.18),
      new THREE.Vector2(R * 1.11, -0.158),
      new THREE.Vector2(R * 1.135, -0.158),
      new THREE.Vector2(R * 1.155, -0.178),
    ];
    const wellBezel = new THREE.Mesh(new THREE.LatheGeometry(wellPts, 64), gunmetalMat);
    this.deckGroup.add(wellBezel);

    // 2. Precision CNC Start/Stop Recessed Console (framed cleanly in 38° overview!)
    const btnX = -2.32;
    const btnZ = 1.88;
    const btnBezel = new THREE.Mesh(
      createBeveledPlateGeometry(0.9, 0.075, 0.62, 0.05, 0.014),
      gunmetalMat
    );
    btnBezel.position.set(btnX, -0.155, btnZ);
    this.deckGroup.add(btnBezel);

    const startBtnTopMat = new THREE.MeshStandardMaterial({
      map: startBtnTex,
      metalness: 0.88,
      roughness: 0.22,
      envMapIntensity: 1.6,
    });
    const startBtnSideMat = new THREE.MeshStandardMaterial({
      color: 0xbec0c8,
      metalness: 0.95,
      roughness: 0.16,
      envMapIntensity: 1.7,
    });
    const startBtn = new THREE.Mesh(
      createBeveledPlateGeometry(0.74, 0.082, 0.46, 0.032, 0.014),
      startBtnSideMat
    );
    startBtn.position.set(btnX, -0.125, btnZ);
    startBtn.castShadow = true;
    this.deckGroup.add(startBtn);

    const startCap = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.41), startBtnTopMat);
    startCap.rotation.x = -Math.PI / 2;
    startCap.position.set(btnX, -0.083, btnZ);
    this.deckGroup.add(startCap);

    // Twin chamfered 33 / 45 RPM anodized buttons with warm amber 33 RPM jewel indicator
    for (let i = 0; i < 2; i++) {
      const speedBtn = new THREE.Mesh(
        createBeveledPlateGeometry(0.28, 0.068, 0.17, 0.02, 0.012),
        startBtnSideMat
      );
      speedBtn.position.set(-1.58 + i * 0.34, -0.152, 2.08);
      speedBtn.castShadow = true;
      this.deckGroup.add(speedBtn);
    }
    const ledBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.05, 0.025, 20), chromeMat);
    ledBezel.position.set(-1.58, -0.17, 1.92);
    this.deckGroup.add(ledBezel);
    const rpmLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffa63d })
    );
    rpmLed.position.set(-1.58, -0.152, 1.92);
    this.deckGroup.add(rpmLed);

    // 3. Machined Aluminum Technics Strobe Illuminator Tower + Warm Amber PointLight!
    const lampX = -R * 0.96;
    const lampZ = R * 0.74;
    const towerProfile = [
      new THREE.Vector2(0.01, -0.18),
      new THREE.Vector2(0.24, -0.18),
      new THREE.Vector2(0.24, -0.14),
      new THREE.Vector2(0.21, -0.12),
      new THREE.Vector2(0.195, 0.06),
      new THREE.Vector2(0.175, 0.085),
      new THREE.Vector2(0.01, 0.085),
    ];
    const towerBody = new THREE.Mesh(new THREE.LatheGeometry(towerProfile, 48), gunmetalMat);
    towerBody.position.set(lampX, 0, lampZ);
    towerBody.castShadow = true;
    this.deckGroup.add(towerBody);

    // Machined CD-radial-turned silver top cap + chamfered chrome collar on strobe tower
    const towerTopCap = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.178, 0.024, 48), latheCapMat);
    towerTopCap.position.set(lampX, 0.095, lampZ);
    this.deckGroup.add(towerTopCap);

    const towerRim = new THREE.Mesh(new THREE.TorusGeometry(0.176, 0.012, 12, 48), chromeMat);
    towerRim.rotation.x = Math.PI / 2;
    towerRim.position.set(lampX, 0.092, lampZ);
    this.deckGroup.add(towerRim);

    const strobeBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.064, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffba64 })
    );
    strobeBulb.position.set(lampX + 0.145, -0.025, lampZ - 0.11);
    this.deckGroup.add(strobeBulb);

    this.strobeLight = new THREE.PointLight(0xff8e2b, 6.4, 5.2, 1.45);
    this.strobeLight.position.set(lampX + 0.24, 0.07, lampZ - 0.18);
    this.deckGroup.add(this.strobeLight);

    this.strobeHaloMat = new THREE.MeshBasicMaterial({
      map: createSoftGlowTexture(),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const strobeHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.78), this.strobeHaloMat);
    strobeHalo.rotation.x = -Math.PI / 2;
    strobeHalo.position.set(lampX + 0.12, 0.032, lampZ - 0.1);
    this.deckGroup.add(strobeHalo);

    // 4. Laser-Etched CNC Pitch Control Fader Console (right side of plinth)
    const faderX = 3.52;
    const faderZ = 0.68;
    const faderPlateMesh = new THREE.Mesh(
      createBeveledPlateGeometry(0.76, 0.045, 2.34, 0.04, 0.01),
      gunmetalMat
    );
    faderPlateMesh.position.set(faderX, -0.172, faderZ);
    this.deckGroup.add(faderPlateMesh);

    const faderFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 2.28),
      new THREE.MeshStandardMaterial({
        map: pitchPlateTex,
        metalness: 0.72,
        roughness: 0.34,
        envMapIntensity: 1.3,
      })
    );
    faderFace.rotation.x = -Math.PI / 2;
    faderFace.position.set(faderX, -0.148, faderZ);
    this.deckGroup.add(faderFace);

    const faderSlot = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.02, 1.72),
      new THREE.MeshBasicMaterial({ color: 0x040406 })
    );
    faderSlot.position.set(faderX, -0.145, faderZ);
    this.deckGroup.add(faderSlot);

    // Chamfered brushed aluminum pitch slider cap with recessed finger groove & white center line
    const faderKnob = new THREE.Mesh(
      createBeveledPlateGeometry(0.32, 0.13, 0.22, 0.024, 0.016),
      latheCapMat
    );
    faderKnob.position.set(faderX, -0.092, faderZ);
    faderKnob.castShadow = true;
    this.deckGroup.add(faderKnob);

    const knobMark = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.01, 0.018),
      new THREE.MeshBasicMaterial({ color: 0x101012 })
    );
    knobMark.position.set(faderX, -0.025, faderZ);
    this.deckGroup.add(knobMark);

    const quartzLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x45e88a })
    );
    quartzLed.position.set(faderX - 0.28, -0.135, faderZ);
    this.deckGroup.add(quartzLed);

    // 5. Rotating CNC-Turned Heavy Cast-Aluminum Platter (45° beveled strobe rim!)
    this.platterGroup = new THREE.Group();
    this.deckGroup.add(this.platterGroup);

    const lathePts = [
      new THREE.Vector2(0.02, -0.175),
      new THREE.Vector2(R * 1.074, -0.175),
      new THREE.Vector2(R * 1.078, -0.155),
      new THREE.Vector2(R * 1.072, -0.136),
      new THREE.Vector2(R * 1.016, -0.008),
      new THREE.Vector2(R * 1.006, 0.003), // Crisp top aluminum rim lip
      new THREE.Vector2(R * 0.992, 0.0),
      new THREE.Vector2(0.02, 0.0),
    ];
    const platterGeo = new THREE.LatheGeometry(lathePts, 72);
    const platterMat = new THREE.MeshStandardMaterial({
      color: 0x454852,
      metalness: 0.96,
      roughness: 0.17,
      envMapIntensity: 1.75,
    });
    const platterMesh = new THREE.Mesh(platterGeo, platterMat);
    this.platterGroup.add(platterMesh);

    // Razor-sharp machined mirror-chrome accent ring along top bevel of platter
    const platterTopRim = new THREE.Mesh(
      new THREE.TorusGeometry(R * 1.01, 0.009, 8, 64),
      chromeMat
    );
    platterTopRim.rotation.x = Math.PI / 2;
    platterTopRim.position.y = 0.002;
    this.platterGroup.add(platterTopRim);

    const rubberMatMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R * 0.985, R * 0.985, 0.012, 64),
      new THREE.MeshStandardMaterial({ color: 0x0e0e11, metalness: 0.05, roughness: 0.92 })
    );
    rubberMatMesh.position.y = 0.004;
    this.platterGroup.add(rubberMatMesh);

    // 216 Instanced 3D Machined Mirror-Chrome Strobe Dots (lean 20-tri icosahedron -> 10x fewer triangles!)
    const rows = [
      { count: 72, r: R * 1.066, y: -0.125, dotR: 0.017 },
      { count: 72, r: R * 1.050, y: -0.086, dotR: 0.025 },
      { count: 72, r: R * 1.035, y: -0.048, dotR: 0.016 },
    ];
    const totalDots = rows.reduce((acc, row) => acc + row.count, 0);
    const dotGeo = new THREE.IcosahedronGeometry(1, 0);
    const dotMat = new THREE.MeshStandardMaterial({
      color: 0xfbfaf6,
      metalness: 0.99,
      roughness: 0.08,
      envMapIntensity: 2.0,
    });
    const strobeInstanced = new THREE.InstancedMesh(dotGeo, dotMat, totalDots);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const row of rows) {
      for (let i = 0; i < row.count; i++) {
        const a = (i / row.count) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * row.r, row.y, Math.sin(a) * row.r);
        dummy.scale.set(row.dotR, row.dotR, row.dotR);
        dummy.updateMatrix();
        strobeInstanced.setMatrixAt(idx++, dummy.matrix);
      }
    }
    strobeInstanced.instanceMatrix.needsUpdate = true;
    this.platterGroup.add(strobeInstanced);

    // CNC-Turned Stainless Steel Center Spindle Pin (tapered crown tip)
    const spindlePts = [
      new THREE.Vector2(0.055, 0.0),
      new THREE.Vector2(0.044, 0.03),
      new THREE.Vector2(0.038, 0.21),
      new THREE.Vector2(0.028, 0.245),
      new THREE.Vector2(0.002, 0.258),
    ];
    const spindle = new THREE.Mesh(new THREE.LatheGeometry(spindlePts, 32), chromeMat);
    spindle.castShadow = true;
    this.platterGroup.add(spindle);
  }

  private buildVinylRecord(): void {
    const R = this.PLATTER_R;
    this.vinylGroup = new THREE.Group();
    this.scene.add(this.vinylGroup);

    this.vinylShaderMat = createAudiophileVinylMaterial(ALBUMS[0], {
      radius: R,
      isHorizontal: true,
      enableShadow: true,
    });

    // Shared 180g Audiophile Vinyl Cross-Section LatheGeometry (100% identical to HomePage!)
    const discGeo = createAudiophileVinylGeometry(R, false);

    const discMesh = new THREE.Mesh(discGeo, this.vinylShaderMat);
    discMesh.castShadow = true;
    this.vinylGroup.add(discMesh);
  }

  private buildTonearmAssembly(): void {
    const R = this.PLATTER_R;
    this.tonearmGroup = new THREE.Group();
    this.deckGroup.add(this.tonearmGroup);

    const pivotX = R * 1.24; // +2.48
    const pivotZ = -R * 0.62; // -1.24
    const pivotY = 0.396;

    const { bumpMap: knurlBump, roughnessMap: knurlRough } = createKnurledMetalTextures();
    const radialCapTex = createRadialLatheTexture();
    const dialTex = createTrackingForceDialTexture();

    // Ultra-crisp mirror-chrome material for S-tube, bearings & finger lift
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xf8f7f2,
      metalness: 0.99,
      roughness: 0.065,
      envMapIntensity: 1.95,
    });

    // Precision satin-silver CNC aluminum for gimbal bridge & hardware
    const satinAluminumMat = new THREE.MeshStandardMaterial({
      color: 0xbec1ca,
      metalness: 0.94,
      roughness: 0.21,
      envMapIntensity: 1.65,
    });

    // CNC diamond-knurled titanium steel (counterweight & VTA height ring!)
    const knurledSteelMat = new THREE.MeshStandardMaterial({
      color: 0x8e929c,
      metalness: 0.94,
      roughness: 0.34,
      bumpMap: knurlBump,
      bumpScale: 0.016,
      roughnessMap: knurlRough,
      envMapIntensity: 1.65,
    });

    // Dark anodized die-cast magnesium (gimbal base & headshell)
    const magnesiumMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e24,
      metalness: 0.85,
      roughness: 0.26,
      envMapIntensity: 1.45,
    });

    // Gold-plated brass contact pins & hex bolts
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf4c55b,
      metalness: 0.98,
      roughness: 0.14,
      envMapIntensity: 1.85,
    });

    // Radial CD-turned cap material
    const radialCapMat = new THREE.MeshStandardMaterial({
      color: 0xdad9d2,
      metalness: 0.95,
      roughness: 0.18,
      bumpMap: radialCapTex,
      bumpScale: 0.008,
      envMapIntensity: 1.75,
    });

    // 1. Multi-Tiered CNC-Machined VTA Gimbal Base Assembly
    const baseGroup = new THREE.Group();
    baseGroup.position.set(pivotX, -0.18, pivotZ);
    this.tonearmGroup.add(baseGroup);

    // Precision stepped gimbal plinth collar (LatheGeometry with crisp chamfers!)
    const basePts = [
      new THREE.Vector2(0.02, 0.0),
      new THREE.Vector2(0.69, 0.0),
      new THREE.Vector2(0.67, 0.055),
      new THREE.Vector2(0.63, 0.068),
      new THREE.Vector2(0.56, 0.068),
      new THREE.Vector2(0.55, 0.10),
      new THREE.Vector2(0.02, 0.10),
    ];
    const basePlinth = new THREE.Mesh(new THREE.LatheGeometry(basePts, 36), magnesiumMat);
    baseGroup.add(basePlinth);

    // Chrome perimeter reveal ring around outer base
    const baseChromeRing = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.011, 8, 36), chromeMat);
    baseChromeRing.rotation.x = Math.PI / 2;
    baseChromeRing.position.y = 0.062;
    baseGroup.add(baseChromeRing);

    // CNC Diamond-Knurled VTA Height Adjustment Ring!
    const vtaRing = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.525, 0.125, 36), knurledSteelMat);
    vtaRing.position.y = 0.16;
    baseGroup.add(vtaRing);

    // Beveled chrome upper deck collar
    const upperCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.44, 0.065, 32), satinAluminumMat);
    upperCollar.position.y = 0.245;
    baseGroup.add(upperCollar);

    // Precision Anti-Skate Dial Assembly (knurled barrel + radial aluminum cap + chrome pointer!)
    const antiGroup = new THREE.Group();
    antiGroup.position.set(0.49, 0.068, 0.24);
    baseGroup.add(antiGroup);

    const antiBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.16, 36), knurledSteelMat);
    antiBarrel.position.y = 0.08;
    antiBarrel.castShadow = true;
    antiGroup.add(antiBarrel);

    const antiTop = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.144, 0.028, 36), radialCapMat);
    antiTop.position.y = 0.172;
    antiGroup.add(antiTop);

    const antiIndexLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.01, 0.11),
      new THREE.MeshBasicMaterial({ color: 0xf28a2e })
    );
    antiIndexLine.position.set(0, 0.187, -0.035);
    antiGroup.add(antiIndexLine);

    // Animated Hydraulic Cueing Lifter Lever (right side of gimbal!)
    this.cueLeverPivot = new THREE.Group();
    this.cueLeverPivot.position.set(0.36, 0.25, -0.22);
    baseGroup.add(this.cueLeverPivot);

    const leverStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.26, 14), chromeMat);
    leverStem.rotation.z = -Math.PI / 2.6;
    leverStem.position.set(0.11, 0.04, 0);
    this.cueLeverPivot.add(leverStem);

    const leverGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.11, 18), magnesiumMat);
    leverGrip.rotation.z = -Math.PI / 2.6;
    leverGrip.position.set(0.24, 0.09, 0);
    this.cueLeverPivot.add(leverGrip);

    // 2. Dual-Axis Articulated CNC Gimbal Pivots (Yaw -> Pitch!)
    this.armYawPivot = new THREE.Group();
    this.armYawPivot.position.set(pivotX, pivotY, pivotZ);
    this.tonearmGroup.add(this.armYawPivot);

    // Rotating precision lower bearing pedestal
    const yokeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.19, 48), magnesiumMat);
    yokeBase.position.y = -0.17;
    yokeBase.castShadow = true;
    this.armYawPivot.add(yokeBase);

    const yokeRing = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.014, 12, 48), chromeMat);
    yokeRing.rotation.x = Math.PI / 2;
    yokeRing.position.y = -0.075;
    this.armYawPivot.add(yokeRing);

    // Sculpted CNC Chamfered Twin Gimbal Pillars + Arch Bridge (NO sharp raw boxes!)
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(
        createBeveledPlateGeometry(0.145, 0.34, 0.068, 0.028, 0.012),
        satinAluminumMat
      );
      pillar.position.set(0, 0.01, side * 0.195);
      pillar.castShadow = true;
      this.armYawPivot.add(pillar);

      // Machined chrome side bearing screw cap + slotted head on each outer gimbal pillar!
      const sideScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.036, 24), chromeMat);
      sideScrew.rotation.x = Math.PI / 2;
      sideScrew.position.set(0, 0.0, side * 0.238);
      this.armYawPivot.add(sideScrew);
    }

    const yokeBridge = new THREE.Mesh(
      createBeveledPlateGeometry(0.165, 0.068, 0.46, 0.03, 0.014),
      satinAluminumMat
    );
    yokeBridge.position.set(0, 0.195, 0);
    yokeBridge.castShadow = true;
    this.armYawPivot.add(yokeBridge);

    // Top gimbal precision bearing adjustment nut (stepped chrome cylinder)
    const topNutBase = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.088, 0.042, 24), chromeMat);
    topNutBase.position.set(0, 0.24, 0);
    this.armYawPivot.add(topNutBase);
    const topNutPin = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.035, 18), radialCapMat);
    topNutPin.position.set(0, 0.272, 0);
    this.armYawPivot.add(topNutPin);

    // Pitch Pivot (true 3D vertical cueing lift & stylus touchdown axis!)
    this.armPitchPivot = new THREE.Group();
    this.armYawPivot.add(this.armPitchPivot);

    // Machined center gimbal axle barrel with chrome end-rings
    const axleBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.33, 32), magnesiumMat);
    axleBarrel.rotation.x = Math.PI / 2;
    axleBarrel.castShadow = true;
    this.armPitchPivot.add(axleBarrel);

    // Rear CNC Diamond-Knurled Counterweight Cylinder + Calibrated Tracking-Force Scale Ring!
    const cwBody = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.35, 48), knurledSteelMat);
    cwBody.rotation.z = Math.PI / 2;
    cwBody.position.set(-0.46, 0, 0);
    cwBody.castShadow = true;
    this.armPitchPivot.add(cwBody);

    // Chrome bevel end-caps on counterweight
    const cwBackCap = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.155, 0.035, 48), chromeMat);
    cwBackCap.rotation.z = Math.PI / 2;
    cwBackCap.position.set(-0.65, 0, 0);
    this.armPitchPivot.add(cwBackCap);

    // Calibrated black & white tracking-force dial cylinder (`0 · 0.5 · 1.0 · 1.5 · 2.0 · 2.5 · 3.0`)
    const dialMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      metalness: 0.45,
      roughness: 0.32,
      envMapIntensity: 1.2,
    });
    const cwDial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.162, 0.162, 0.105, 48),
      [dialMat, chromeMat, chromeMat]
    );
    cwDial.rotation.z = Math.PI / 2;
    cwDial.position.set(-0.26, 0, 0);
    cwDial.castShadow = true;
    this.armPitchPivot.add(cwDial);

    // Iconic 3D Technics S-Shaped Mirror-Chrome Tube (high-segment TubeGeometry!)
    const tubeEndX = 2.04;
    const tubeEndY = -0.025;
    const tubeEndZ = 0.22;

    const sCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.24, 0, 0),
      new THREE.Vector3(0.0, 0, 0),
      new THREE.Vector3(0.68, 0.01, -0.08),
      new THREE.Vector3(1.36, 0.0, -0.18),
      new THREE.Vector3(1.82, -0.015, 0.06),
      new THREE.Vector3(tubeEndX, tubeEndY, tubeEndZ),
    ]);
    const tubeMesh = new THREE.Mesh(new THREE.TubeGeometry(sCurve, 44, 0.037, 12, false), chromeMat);
    this.armPitchPivot.add(tubeMesh);

    // CNC Knurled SME Bayonet Locking Collar Nut connecting tube to headshell!
    const collarNut = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.095, 32), knurledSteelMat);
    collarNut.rotation.z = Math.PI / 2;
    collarNut.rotation.y = -0.28;
    collarNut.position.set(tubeEndX - 0.02, tubeEndY, tubeEndZ - 0.005);
    collarNut.castShadow = true;
    this.armPitchPivot.add(collarNut);

    const collarFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.018, 32), chromeMat);
    collarFlange.rotation.z = Math.PI / 2;
    collarFlange.rotation.y = -0.28;
    collarFlange.position.set(tubeEndX + 0.032, tubeEndY, tubeEndZ + 0.009);
    this.armPitchPivot.add(collarFlange);

    // 3. Macro Collector-Grade Slotted Magnesium Headshell + 4 Colored Lead Wires + Faceted Cartridge!
    const headRot = 0.28;
    const headGroup = new THREE.Group();
    headGroup.position.set(tubeEndX + 0.03, tubeEndY, tubeEndZ + 0.008);
    headGroup.rotation.y = -headRot;
    this.armPitchPivot.add(headGroup);

    const headLen = 0.37;
    const headGeo = createSlottedHeadshellGeometry(headLen, 0.145, 0.182, 0.032);
    const headBody = new THREE.Mesh(headGeo, magnesiumMat);
    headBody.position.set(0, 0.002, 0);
    headBody.castShadow = true;
    headGroup.add(headBody);

    // Twin precision gold-plated hex mounting bolts seated cleanly in the twin headshell slots!
    for (const sz of [-0.036, 0.036]) {
      const boltHead = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.026, 6), goldMat);
      boltHead.position.set(headLen * 0.56, 0.038, sz);
      boltHead.castShadow = true;
      headGroup.add(boltHead);

      const washer = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.008, 16), chromeMat);
      washer.position.set(headLen * 0.56, 0.027, sz);
      headGroup.add(washer);
    }

    // Sculpted 3D Mirror-Chrome Finger Cueing Lever extending gracefully off outer headshell side
    const liftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(headLen * 0.36, 0.014, -0.075),
      new THREE.Vector3(headLen * 0.56, 0.024, -0.145),
      new THREE.Vector3(headLen * 0.78, 0.062, -0.195),
      new THREE.Vector3(headLen * 0.94, 0.095, -0.205),
    ]);
    const liftLever = new THREE.Mesh(new THREE.TubeGeometry(liftCurve, 28, 0.011, 12, false), chromeMat);
    liftLever.castShadow = true;
    headGroup.add(liftLever);

    // Authentic 4-Color Insulated Cartridge Lead Wires (Red, White, Green, Blue) + Gold Pins!
    const wireSpecs = [
      { color: 0xe63b2e, z0: -0.032, z1: -0.044, y0: -0.012 },
      { color: 0xf4f2ea, z0: -0.011, z1: -0.016, y0: -0.028 },
      { color: 0x2fb866, z0: 0.011, z1: 0.016, y0: -0.028 },
      { color: 0x3377e6, z0: 0.032, z1: 0.044, y0: -0.012 },
    ];
    for (const ws of wireSpecs) {
      const wCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.01, ws.y0, ws.z0),
        new THREE.Vector3(0.065, ws.y0 - 0.026, (ws.z0 + ws.z1) * 0.55),
        new THREE.Vector3(0.115, -0.048, ws.z1),
      ]);
      const wireMesh = new THREE.Mesh(
        new THREE.TubeGeometry(wCurve, 12, 0.0055, 8, false),
        new THREE.MeshStandardMaterial({ color: ws.color, roughness: 0.35, metalness: 0.25 })
      );
      headGroup.add(wireMesh);

      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.022, 8), goldMat);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(0.122, -0.048, ws.z1);
      headGroup.add(pin);
    }

    // Faceted Audiophile Moving-Magnet Cartridge Body (Ortofon 2M inspired geometric housing!)
    this.cartridgeAccentMat = new THREE.MeshStandardMaterial({
      color: 0xf28a2e,
      metalness: 0.72,
      roughness: 0.22,
      emissive: 0x3a1c06,
      emissiveIntensity: 0.35,
      envMapIntensity: 1.6,
    });

    const cartUpper = new THREE.Mesh(
      createBeveledPlateGeometry(0.24, 0.088, 0.132, 0.018, 0.01),
      magnesiumMat
    );
    cartUpper.position.set(headLen * 0.56, -0.048, 0);
    cartUpper.castShadow = true;
    headGroup.add(cartUpper);

    // Metallic anodized album-accented stylus guard nose with beveled facet
    const cartNose = new THREE.Mesh(
      createBeveledPlateGeometry(0.135, 0.082, 0.122, 0.016, 0.012),
      this.cartridgeAccentMat
    );
    cartNose.position.set(headLen * 0.76, -0.065, 0);
    cartNose.castShadow = true;
    headGroup.add(cartNose);

    // Gold metallic shield plate underneath cartridge body
    const goldShield = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.016, 0.102), goldMat);
    goldShield.position.set(headLen * 0.55, -0.095, 0);
    headGroup.add(goldShield);

    // Tapered aluminum-boron cantilever & crystal diamond stylus tip kissing vinyl top at y = 0.0655!
    const tipAlongHead = headLen * 0.85;
    const cantiCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(headLen * 0.64, -0.102, 0),
      new THREE.Vector3(tipAlongHead, -0.258, 0),
    ]);
    const cantilever = new THREE.Mesh(new THREE.TubeGeometry(cantiCurve, 10, 0.0075, 10, false), chromeMat);
    headGroup.add(cantilever);

    this.stylusTipMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffb35c,
      emissiveIntensity: 0.3,
      metalness: 0.15,
      roughness: 0.05,
    });
    const stylusCone = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.054, 16), this.stylusTipMat);
    stylusCone.rotation.x = Math.PI;
    stylusCone.position.set(tipAlongHead, -0.278, 0);
    headGroup.add(stylusCone);

    // 4. Analytical Law of Cosines: place stylus tip EXACTLY at rTarget = 0.835 * R (outer black grooves!)
    const tipLocalX = tubeEndX + 0.03 + tipAlongHead * Math.cos(headRot);
    const tipLocalZ = tubeEndZ + 0.008 + tipAlongHead * Math.sin(headRot);
    const effLen = Math.hypot(tipLocalX, tipLocalZ);
    const phiLocal = Math.atan2(tipLocalZ, tipLocalX);

    const pivotDist = Math.hypot(pivotX, pivotZ);
    const thetaToCenter = Math.atan2(0 - pivotZ, 0 - pivotX);
    const rTarget = R * 0.835;
    const cosDelta = Math.max(
      -1,
      Math.min(1, (pivotDist * pivotDist + effLen * effLen - rTarget * rTarget) / (2 * pivotDist * effLen))
    );
    const deltaTheta = Math.acos(cosDelta);

    const grooveDir = thetaToCenter - deltaTheta;
    this.armPivotX = pivotX;
    this.armPivotZ = pivotZ;
    this.armEffLen = effLen;
    this.armPhiLocal = phiLocal;
    this.grooveYaw = phiLocal - grooveDir;
    this.restYaw = this.grooveYaw + 0.445;

    this.stylusWorldX = pivotX + effLen * Math.cos(grooveDir);
    this.stylusWorldZ = pivotZ + effLen * Math.sin(grooveDir);

    // 5. Animated Curved Chrome Hydraulic Cueing Lifter Bar (underneath tube sweep arc!)
    const lifterArcPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const f = i / 14;
      const aYaw = this.restYaw + (this.grooveYaw - this.restYaw) * (f * 1.15 - 0.05);
      const rArc = 0.56;
      const lx = pivotX + rArc * Math.cos(aYaw);
      const lz = pivotZ - rArc * Math.sin(aYaw);
      lifterArcPts.push(new THREE.Vector3(lx, 0, lz));
    }
    const lifterGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lifterArcPts), 24, 0.016, 12, false);
    this.cueLifterBar = new THREE.Mesh(lifterGeo, chromeMat);
    this.cueLifterBar.position.y = 0.34;
    this.cueLifterBar.castShadow = true;
    this.tonearmGroup.add(this.cueLifterBar);

    // 6. Machined 3D Tonearm Rest Pillar & Chrome Locking Cradle directly beneath parked S-tube!
    const restSample = sCurve.getPoint(0.54);
    const cosR = Math.cos(this.restYaw);
    const sinR = Math.sin(this.restYaw);
    const restWorldX = pivotX + restSample.x * cosR + restSample.z * sinR;
    const restWorldZ = pivotZ - restSample.x * sinR + restSample.z * cosR;

    const restPillarPts = [
      new THREE.Vector2(0.01, -0.18),
      new THREE.Vector2(0.11, -0.18),
      new THREE.Vector2(0.095, -0.12),
      new THREE.Vector2(0.062, -0.09),
      new THREE.Vector2(0.052, 0.33),
      new THREE.Vector2(0.01, 0.33),
    ];
    const restPillar = new THREE.Mesh(new THREE.LatheGeometry(restPillarPts, 28), magnesiumMat);
    restPillar.position.set(restWorldX, 0, restWorldZ);
    restPillar.castShadow = true;
    this.tonearmGroup.add(restPillar);

    const restCradle = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.017, 12, 24, Math.PI), chromeMat);
    restCradle.position.set(restWorldX, 0.368, restWorldZ);
    restCradle.rotation.y = this.restYaw + Math.PI / 2;
    restCradle.rotation.z = Math.PI;
    this.tonearmGroup.add(restCradle);
  }

  private buildTouchdownEffects(): void {
    // Ultra-refined feathered radial acoustic shimmer floating right above the stylus-groove contact point!
    this.waveMat = createTouchdownWaveMaterial('#f28a2e');
    this.waveMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), this.waveMat);
    this.waveMesh.rotation.x = -Math.PI / 2;
    this.waveMesh.position.set(this.stylusWorldX, 0.07, this.stylusWorldZ);
    this.scene.add(this.waveMesh);
  }

  private applyAlbumLook(album: AlbumData): void {
    // Skip re-uploading vinyl label texture if the exact same album is already loaded on the platter (0ms on return!)
    if (this.appliedAlbumSlug !== album.slug) {
      this.appliedAlbumSlug = album.slug;
      updateAudiophileVinylLabel(this.vinylShaderMat, album);
    }

    const accentColor = new THREE.Color(album.accent);
    this.cartridgeAccentMat.color.copy(accentColor);
    this.cartridgeAccentMat.emissive.copy(accentColor).multiplyScalar(0.24);
    this.waveMat.uniforms.uColor.value.copy(accentColor);

    this.hudTitleEl.textContent = `NO.${album.index} 《${album.title}》 · ${album.year}`;
    this.hudStatusEl.textContent = '● CENTERING VINYL · 黑胶就位中';
    this.hudStatusEl.style.color = 'rgba(236, 233, 225, 0.8)';
  }

  public async play(
    album: AlbumData,
    onSwap: () => Promise<void> | void,
    anchor?: VinylLaunchAnchor,
    onOpaque?: () => void
  ): Promise<void> {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await onSwap();
      return;
    }

    if (this.running) {
      cancelAnimationFrame(this.rafId);
    }
    this.running = true;

    this.ensureThreeScene();
    this.applyAlbumLook(album);

    const rect = this.curtain.parentElement?.getBoundingClientRect();
    const w = Math.max(320, rect?.width || 1360);
    const h = Math.max(240, rect?.height || 850);
    const aspect = w / h;
    this.syncCanvasSize(w, h);

    // Compute exact 3D handoff starting position & scale so the 3D LP matches the extracted homepage disc 1:1!
    const camTopY = 7.9;
    const visH = 2 * camTopY * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const visW = visH * aspect;

    const startWorldX = anchor ? (anchor.nx - 0.5) * visW : -2.1;
    const startWorldZ = anchor ? (anchor.ny - 0.5) * visH : 0.0;
    const startScale = anchor
      ? Math.max(0.55, Math.min(1.25, (anchor.radiusRatioH * visH) / this.PLATTER_R))
      : 0.78;

    const camStartPos = new THREE.Vector3(0, camTopY, 0.001);
    const camMidPos = new THREE.Vector3(0.45, 4.95, 4.78);
    const camEndPos = new THREE.Vector3(1.02, 3.45, 3.48);

    const lookStart = new THREE.Vector3(0, 0, 0);
    const lookMid = new THREE.Vector3(0.36, -0.04, 0.14);
    const lookEnd = new THREE.Vector3(0.74, 0.03, 0.36);

    const camCur = new THREE.Vector3();
    const lookCur = new THREE.Vector3();

    // Crisp, silky 3D needle-drop pacing (~2.28s) with zero mid-animation WebGL contention!
    const totalMs = 2280;
    const dropSoundAtMs = 1480;
    const opaqueAtMs = 640;
    const swapAtMs = 1780;
    const start = performance.now();

    let soundPlayed = false;
    let opaqueNotified = false;
    let swapped = false;
    let hudPhase = -1;
    let swapPromise: Promise<void> | null = null;
    let spinCW = anchor ? anchor.spinAngle : -0.3;
    let lastNow = start;

    this.curtain.classList.add('is-active');
    this.curtain.style.opacity = '1';
    this.backdropEl.style.opacity = '0';
    this.hudEl.style.opacity = '0';

    return new Promise<void>((resolve) => {
      const tick = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.002, (now - lastNow) / 1000));
        lastNow = now;
        const elapsed = now - start;
        const p = clamp01(elapsed / totalMs);

        // Once backdrop covers the stage, immediately pause HomePage's background WebGL loop so only 1 GPU context runs!
        if (!opaqueNotified && elapsed >= opaqueAtMs) {
          opaqueNotified = true;
          onOpaque?.();
        }

        // Smooth 440ms cross-dissolve into the newly mounted album archive (1840..2280ms)
        if (elapsed > 1840) {
          const outAlpha = Math.max(0, 1 - easeInOutCubic((elapsed - 1840) / (totalMs - 1840)));
          this.curtain.style.opacity = outAlpha.toFixed(4);
        } else {
          this.curtain.style.opacity = '1';
        }

        // 1. Gradual darkroom scrim (0..600ms)
        const bgAlpha = easeOutCubic(elapsed / 600);
        this.backdropEl.style.opacity = bgAlpha.toFixed(4);

        // 2. Vinyl LP glides gracefully to dead-center platter & settles smoothly onto stainless spindle (0..720ms)
        const moveP = easeOutQuart(elapsed / 720);
        const dropOntoSpindleY = Math.sin(moveP * Math.PI) * 0.22 + (1 - moveP) * 0.16;
        this.vinylGroup.position.set(
          startWorldX * (1 - moveP),
          0.012 + dropOntoSpindleY,
          startWorldZ * (1 - moveP)
        );
        const curScale = startScale + (1 - startScale) * moveP;
        this.vinylGroup.scale.setScalar(curScale);

        // 3. Spin platter & vinyl smoothly up to authentic steady 33 1/3 RPM
        const rpmRamp = easeOutCubic(elapsed / 860);
        spinCW += (0.85 + rpmRamp * 1.15) * dt;
        this.vinylGroup.rotation.y = -spinCW;
        this.platterGroup.rotation.y = -spinCW;

        // 4. Heavy CNC Aluminum Turntable Deck rises smoothly beneath the centering vinyl (150..740ms)
        const deckRise = easeOutQuint((elapsed - 150) / 590);
        this.deckGroup.position.y = -(1 - deckRise) * 1.5;
        this.deckGroup.visible = elapsed > 120;

        // 5. Silky 3D Camera Sweep: top-down -> 38° industrial overview -> intimate macro cartridge focus
        const tiltP = easeInOutCubic((elapsed - 90) / 900);
        const macroP = easeInOutCubic((elapsed - 860) / 1280);

        camCur.copy(camStartPos).lerp(camMidPos, tiltP);
        camCur.lerp(camEndPos, macroP * 0.88);
        if (elapsed > 1800) {
          const pushP = easeInOutCubic((elapsed - 1800) / (totalMs - 1800));
          camCur.y -= pushP * 0.32;
          camCur.z -= pushP * 0.34;
        }

        lookCur.copy(lookStart).lerp(lookMid, tiltP);
        lookCur.lerp(lookEnd, macroP * 0.88);

        this.camera.position.copy(camCur);
        this.camera.lookAt(lookCur);

        // 6. Dual-Axis 3D Tonearm + Synchronized Hydraulic Cueing Lifter Choreography
        const liftUp = easeOutCubic((elapsed - 520) / 220);
        const dropDown = easeInOutCubic((elapsed - 1180) / 340);
        const armLift = Math.max(0, liftUp * (1 - dropDown));
        const armSwing = easeInOutCubic((elapsed - 650) / 620);

        const curYaw = this.restYaw + (this.grooveYaw - this.restYaw) * armSwing;
        this.armYawPivot.rotation.y = curYaw;
        this.armPitchPivot.rotation.z = armLift * 0.088;

        this.cueLifterBar.position.y = 0.28 + armLift * 0.125;
        this.cueLeverPivot.rotation.x = -armLift * 0.55;

        const strobePulse = 1.0 + Math.sin(elapsed * 0.048) * 0.09;
        this.strobeLight.intensity = 6.2 * deckRise * strobePulse;
        this.strobeHaloMat.opacity = 0.72 * deckRise * strobePulse;

        const curDir = this.armPhiLocal - curYaw;
        const curTipX = this.armPivotX + this.armEffLen * Math.cos(curDir);
        const curTipZ = this.armPivotZ + this.armEffLen * Math.sin(curDir);
        this.vinylShaderMat.uniforms.uArmTipPos.value.set(curTipX, 0.065 + armLift * 0.22, curTipZ);
        this.vinylShaderMat.uniforms.uArmLift.value = armLift;
        this.vinylShaderMat.uniforms.uEnableShadow.value = deckRise > 0.72 ? 1.0 : 0.0;
        this.vinylShaderMat.uniforms.uStrobeStrength.value = deckRise * 1.75 * strobePulse;
        this.vinylShaderMat.uniforms.uKeyLightDir.value
          .set(0.46 + macroP * 0.12, 0.84, 0.42 - macroP * 0.08)
          .normalize();

        // 7. Feathered Acoustic Shimmer Wave & Diamond Stylus Micro-Glint on touchdown
        const rippleP = clamp01((elapsed - dropSoundAtMs) / 720);
        this.waveMat.uniforms.uProgress.value = rippleP;
        this.stylusTipMat.emissiveIntensity = rippleP > 0 ? 1.65 * (1 - rippleP * 0.45) : 0.25;

        // 8. Zero-thrash Hi-Fi HUD Readout (only writes textContent on phase transitions!)
        const hudAlpha = easeOutCubic((elapsed - 320) / 360);
        this.hudEl.style.opacity = hudAlpha.toFixed(4);
        const nextHudPhase = elapsed >= dropSoundAtMs ? 2 : elapsed >= 680 ? 1 : 0;
        if (nextHudPhase !== hudPhase) {
          hudPhase = nextHudPhase;
          if (hudPhase === 2) {
            this.hudStatusEl.textContent = '● NEEDLE LOCKED · 33⅓ RPM · PLAY ►';
            this.hudStatusEl.style.color = album.accent;
          } else if (hudPhase === 1) {
            this.hudStatusEl.textContent = '● CUEING TONEARM · 唱臂落槽中';
            this.hudStatusEl.style.color = 'rgba(236, 233, 225, 0.84)';
          } else {
            this.hudStatusEl.textContent = '● CENTERING VINYL · 黑胶就位中';
            this.hudStatusEl.style.color = 'rgba(236, 233, 225, 0.78)';
          }
        }

        if (!soundPlayed && elapsed >= dropSoundAtMs) {
          soundPlayed = true;
          audioDeck.playNeedleDropSound();
        }

        if (!swapped && elapsed >= swapAtMs) {
          swapped = true;
          swapPromise = Promise.resolve(onSwap());
        }

        this.renderer.render(this.scene, this.camera);

        if (p < 1) {
          this.rafId = requestAnimationFrame(tick);
        } else {
          this.curtain.classList.remove('is-active');
          this.curtain.style.opacity = '0';
          this.running = false;
          Promise.resolve(swapPromise).then(() => resolve());
        }
      };

      this.rafId = requestAnimationFrame(tick);
    });
  }

  /**
   * Symmetric Return-to-Home True-3D Choreography (~1.48s):
   *   1. Opens intimately onto the spinning 33⅓ RPM album LP with stylus tracking in groove
   *   2. Hydraulic cueing lifter raises the S-shaped mirror-chrome tonearm off the groove
   *   3. Tonearm arcs smoothly back onto its machined rest cradle & locks down as strobe dims
   *   4. 180g obsidian vinyl decelerates with flywheel inertia while camera pulls back overhead
   *   5. CNC turntable plinth recedes & vinyl glides smoothly toward the homepage vinyl crate!
   */
  public async playReturn(
    album: AlbumData,
    onSwap: () => Promise<void> | void,
    onOpaque?: () => void
  ): Promise<void> {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await onSwap();
      return;
    }

    if (this.running) {
      cancelAnimationFrame(this.rafId);
    }
    this.running = true;

    this.ensureThreeScene();
    this.applyAlbumLook(album);

    const rect = this.curtain.parentElement?.getBoundingClientRect();
    const w = Math.max(320, rect?.width || 1360);
    const h = Math.max(240, rect?.height || 850);
    this.syncCanvasSize(w, h);

    // Reverse 3-act Leica camera pull-out: intimate stylus macro -> industrial 38° -> overhead crate handoff
    const camMacroPos = new THREE.Vector3(0.95, 3.55, 3.62);
    const camMidPos = new THREE.Vector3(0.38, 5.15, 4.45);
    const camTopPos = new THREE.Vector3(0, 7.85, 0.25);

    const lookMacro = new THREE.Vector3(0.66, 0.03, 0.32);
    const lookMid = new THREE.Vector3(0.28, -0.02, 0.1);
    const lookTop = new THREE.Vector3(-0.35, 0, 0);

    const camCur = new THREE.Vector3();
    const lookCur = new THREE.Vector3();

    const totalMs = 1480;
    const opaqueAtMs = 230;
    const swapAtMs = 960;
    const start = performance.now();

    let opaqueNotified = false;
    let swapped = false;
    let hudPhase = 0;
    let swapPromise: Promise<void> | null = null;
    let spinCW = 0.6;
    let lastNow = start;

    // Reset initial turntable state cleanly to playing position
    this.deckGroup.visible = true;
    this.deckGroup.position.set(0, 0, 0);
    this.vinylGroup.position.set(0, 0.012, 0);
    this.vinylGroup.scale.setScalar(1);
    this.waveMat.uniforms.uProgress.value = 0;

    this.curtain.classList.add('is-active');
    this.curtain.style.opacity = '0';
    this.backdropEl.style.opacity = '1';
    this.hudEl.style.opacity = '0';
    this.hudStatusEl.textContent = '● LIFTING TONEARM · 唱臂抬针中';
    this.hudStatusEl.style.color = album.accent;

    return new Promise<void>((resolve) => {
      const tick = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.002, (now - lastNow) / 1000));
        lastNow = now;
        const elapsed = now - start;
        const p = clamp01(elapsed / totalMs);

        // Immediately pause AlbumPage & its SVG filter/3D deck once curtain hits opacity=1 (0ms GPU conflict!)
        if (!opaqueNotified && elapsed >= opaqueAtMs) {
          opaqueNotified = true;
          onOpaque?.();
        }

        // Smooth fade-in from album page (0..220ms) & silky cross-dissolve into spinning HomePage crate (1080..1480ms)
        if (elapsed < 220) {
          this.curtain.style.opacity = easeOutCubic(elapsed / 220).toFixed(4);
        } else if (elapsed > 1080) {
          const outAlpha = Math.max(0, 1 - easeInOutCubic((elapsed - 1080) / (totalMs - 1080)));
          this.curtain.style.opacity = outAlpha.toFixed(4);
        } else {
          this.curtain.style.opacity = '1';
        }

        // Backdrop softens right as HomePage mounts behind so the 3D vinyl spin-in blooms through!
        if (elapsed > 960) {
          const bgFade = Math.max(0, 1 - easeOutCubic((elapsed - 960) / 420));
          this.backdropEl.style.opacity = bgFade.toFixed(4);
        } else {
          this.backdropEl.style.opacity = '1';
        }

        // 1. Reverse Dual-Axis Tonearm & Hydraulic Cueing Choreography:
        //    a) Hydraulic cue bar lifts stylus cleanly out of groove (140..360ms)
        //    b) Mirror-chrome S-tube arcs smoothly back to machined rest cradle (300..820ms)
        //    c) Hydraulic lifter lowers arm gently into locked cradle (720..940ms)
        const liftUp = easeOutCubic((elapsed - 140) / 220);
        const parkDown = easeInOutCubic((elapsed - 720) / 220);
        const armLift = Math.max(0, liftUp * (1 - parkDown));
        const armBack = easeInOutCubic((elapsed - 300) / 520);

        const curYaw = this.grooveYaw + (this.restYaw - this.grooveYaw) * armBack;
        this.armYawPivot.rotation.y = curYaw;
        this.armPitchPivot.rotation.z = armLift * 0.092;
        this.cueLifterBar.position.y = 0.28 + armLift * 0.125;
        this.cueLeverPivot.rotation.x = -armLift * 0.55;

        // 2. Platter & 180g vinyl decelerate smoothly with realistic heavy flywheel inertia
        const brakeP = easeOutCubic((elapsed - 280) / 920);
        const rpmSpeed = Math.max(0.12, 2.05 * (1 - brakeP * 0.88));
        spinCW += rpmSpeed * dt;
        this.vinylGroup.rotation.y = -spinCW;
        this.platterGroup.rotation.y = -spinCW;

        // 3. Quartz amber strobe dims gracefully as turntable powers down
        const strobePower = Math.max(0, 1 - easeOutCubic((elapsed - 340) / 560));
        const strobePulse = 1.0 + Math.sin(elapsed * 0.048) * 0.08;
        this.strobeLight.intensity = 6.2 * strobePower * strobePulse;
        this.strobeHaloMat.opacity = 0.72 * strobePower * strobePulse;

        // 4. Heavy CNC plinth smoothly recedes downward as vinyl lifts off spindle & glides toward homepage crate!
        const deckDrop = easeInOutCubic((elapsed - 820) / 480);
        this.deckGroup.position.y = -deckDrop * 1.65;
        this.deckGroup.visible = deckDrop < 0.98;

        const retractP = easeInOutCubic((elapsed - 860) / 560);
        this.vinylGroup.position.set(
          -retractP * 1.55,
          0.012 + Math.sin(retractP * Math.PI) * 0.18,
          retractP * 0.06
        );
        this.vinylGroup.scale.setScalar(1 - retractP * 0.18);

        // 5. Camera pulls smoothly from intimate stylus macro back to high overhead archival framing
        const pull1 = easeInOutCubic((elapsed - 120) / 680);
        const pull2 = easeInOutCubic((elapsed - 660) / 740);
        camCur.copy(camMacroPos).lerp(camMidPos, pull1).lerp(camTopPos, pull2);
        lookCur.copy(lookMacro).lerp(lookMid, pull1).lerp(lookTop, pull2);
        this.camera.position.copy(camCur);
        this.camera.lookAt(lookCur);

        // Update vinyl shader dynamic stylus shadow & strobe warmth
        const curDir = this.armPhiLocal - curYaw;
        const curTipX = this.armPivotX + this.armEffLen * Math.cos(curDir);
        const curTipZ = this.armPivotZ + this.armEffLen * Math.sin(curDir);
        this.vinylShaderMat.uniforms.uArmTipPos.value.set(curTipX, 0.065 + armLift * 0.22, curTipZ);
        this.vinylShaderMat.uniforms.uArmLift.value = armLift;
        this.vinylShaderMat.uniforms.uEnableShadow.value = deckDrop < 0.25 ? 1.0 : 0.0;
        this.vinylShaderMat.uniforms.uStrobeStrength.value = strobePower * 1.7 * strobePulse;
        this.stylusTipMat.emissiveIntensity = Math.max(0.18, 1.35 * (1 - liftUp));

        // Zero-thrash Hi-Fi HUD telemetry (only writes DOM on phase changes!)
        const hudIn = easeOutCubic((elapsed - 100) / 240);
        const hudOut = elapsed > 940 ? Math.max(0, 1 - (elapsed - 940) / 260) : 1;
        this.hudEl.style.opacity = (hudIn * hudOut).toFixed(4);
        const nextHudPhase = elapsed >= 760 ? 2 : elapsed >= 320 ? 1 : 0;
        if (nextHudPhase !== hudPhase) {
          hudPhase = nextHudPhase;
          if (hudPhase === 2) {
            this.hudStatusEl.textContent = '● RETURNING TO ARCHIVE · 黑胶回鞘归档';
            this.hudStatusEl.style.color = 'rgba(236, 233, 225, 0.88)';
          } else if (hudPhase === 1) {
            this.hudStatusEl.textContent = '● PARKING TONEARM · 唱臂归位中';
            this.hudStatusEl.style.color = 'rgba(236, 233, 225, 0.84)';
          }
        }

        if (!swapped && elapsed >= swapAtMs) {
          swapped = true;
          swapPromise = Promise.resolve(onSwap());
        }

        this.renderer.render(this.scene, this.camera);

        if (p < 1) {
          this.rafId = requestAnimationFrame(tick);
        } else {
          this.curtain.classList.remove('is-active');
          this.curtain.style.opacity = '0';
          this.running = false;
          Promise.resolve(swapPromise).then(() => resolve());
        }
      };

      this.rafId = requestAnimationFrame(tick);
    });
  }
}
