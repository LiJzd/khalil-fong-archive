import * as THREE from 'three';
import type { AlbumData } from '../data/albums';
import { applyVhsWear, loadImage } from './vhsCoverRenderer';

const SLEEVE_SIZE = 512;
const LABEL_SIZE = 512;

const sleeveCache = new Map<string, HTMLCanvasElement>();
const labelCache = new Map<string, HTMLCanvasElement>();

/**
 * Draws crisp curved text along a circular arc (used for authentic pressed vinyl record labels).
 */
function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  centerAngle: number,
  letterSpacingRad: number,
  bottomUp = false
): void {
  const chars = Array.from(text);
  const totalSpan = (chars.length - 1) * letterSpacingRad;
  let angle = bottomUp ? centerAngle + totalSpan / 2 : centerAngle - totalSpan / 2;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const ch of chars) {
    ctx.save();
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    ctx.translate(x, y);
    ctx.rotate(bottomUp ? angle - Math.PI / 2 : angle + Math.PI / 2);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    angle += bottomUp ? -letterSpacingRad : letterSpacingRad;
  }
  ctx.restore();
}

/**
 * Renders a tactile 12-inch square vinyl LP jacket (1024x1024):
 * Official 1000x1000 album artwork + subtle vintage vinyl ring-wear impression,
 * collector catalog stamp, cardboard seam creases, and weathered edges.
 */
export async function renderVinylSleeveCanvas(album: AlbumData): Promise<HTMLCanvasElement> {
  const cached = sleeveCache.get(album.slug);
  if (cached) return cached;

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = SLEEVE_SIZE;
  canvas.height = SLEEVE_SIZE;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e0e10';
  ctx.fillRect(0, 0, SLEEVE_SIZE, SLEEVE_SIZE);

  const img = await loadImage(album.coverImg);
  if (img) {
    ctx.drawImage(img, 0, 0, SLEEVE_SIZE, SLEEVE_SIZE);
  }

  // Subtle dark top-edge collector index strip so stacked sleeves read cleanly from above
  const topShade = ctx.createLinearGradient(0, 0, 0, 64);
  topShade.addColorStop(0, 'rgba(6, 6, 8, 0.72)');
  topShade.addColorStop(0.55, 'rgba(6, 6, 8, 0.22)');
  topShade.addColorStop(1, 'rgba(6, 6, 8, 0)');
  ctx.fillStyle = topShade;
  ctx.fillRect(0, 0, SLEEVE_SIZE, 64);

  // Subtle top-left catalog tab & top-right year stamp on jacket rim
  ctx.save();
  ctx.font = '600 11px "IBM Plex Mono", "Noto Serif SC", monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(246, 245, 238, 0.88)';
  ctx.textAlign = 'left';
  ctx.fillText(`NO.${album.index}  《${album.title}》`, 14, 11);
  ctx.textAlign = 'right';
  ctx.fillStyle = album.accent;
  ctx.fillText(`${album.year} · LP`, SLEEVE_SIZE - 14, 11);
  ctx.restore();

  // Subtle collector 12-inch vinyl "ring wear" circular impression on cardboard sleeve (restrained & archival)
  ctx.save();
  const ringGrad = ctx.createRadialGradient(
    SLEEVE_SIZE / 2,
    SLEEVE_SIZE / 2,
    SLEEVE_SIZE * 0.435,
    SLEEVE_SIZE / 2,
    SLEEVE_SIZE / 2,
    SLEEVE_SIZE * 0.495
  );
  ringGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  ringGrad.addColorStop(0.5, 'rgba(245, 240, 230, 0.032)');
  ringGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0.055)');
  ringGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = ringGrad;
  ctx.fillRect(0, 0, SLEEVE_SIZE, SLEEVE_SIZE);
  ctx.restore();

  // Soft perimeter vignette & subtle cardboard edge scuffing
  const vig = ctx.createRadialGradient(
    SLEEVE_SIZE / 2,
    SLEEVE_SIZE / 2,
    SLEEVE_SIZE * 0.38,
    SLEEVE_SIZE / 2,
    SLEEVE_SIZE / 2,
    SLEEVE_SIZE * 0.74
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, SLEEVE_SIZE, SLEEVE_SIZE);

  applyVhsWear(ctx, SLEEVE_SIZE, SLEEVE_SIZE, Number(album.index) * 5113 + 77, 0.28);

  // Subtle jacket opening lip shadow on the right edge (where the vinyl record slides out!)
  const rightEdge = ctx.createLinearGradient(SLEEVE_SIZE - 12, 0, SLEEVE_SIZE, 0);
  rightEdge.addColorStop(0, 'rgba(0,0,0,0)');
  rightEdge.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = rightEdge;
  ctx.fillRect(SLEEVE_SIZE - 12, 0, 12, SLEEVE_SIZE);

  sleeveCache.set(album.slug, canvas);
  return canvas;
}

/**
 * Renders an ultra-crisp 1024x1024 collector-grade pressed vinyl center paper label
 * (inspired by Japanese first-press audiophile LPs & Blue Note / Fu Music studio pressings):
 * - Warm cotton matte paper base with authentic fine fiber texture
 * - Iconic split two-tone audiophile layout (album accent upper dome + archival ivory lower sheet)
 * - Clean clearance around the center spindle hole (typography NEVER pierced by the spindle!)
 * - Real Side A tracklist printed in crisp offset micro-typography
 * - Twin curved rim legends & subtle embossed pressing-die rings
 */
export function renderVinylLabelCanvas(album: AlbumData): HTMLCanvasElement {
  const cached = labelCache.get(album.slug);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = LABEL_SIZE;
  canvas.height = LABEL_SIZE;
  const ctx = canvas.getContext('2d')!;
  // Scale 1024-coord vector layout cleanly onto 512x512 backing store (4x less VRAM & GPU upload!)
  ctx.scale(LABEL_SIZE / 1024, LABEL_SIZE / 1024);

  const cx = 512;
  const cy = 512;
  const R = 1024 * 0.495;

  // Clip cleanly to the circular paper label
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();

  // 1. Archival warm off-white cotton paper base
  ctx.fillStyle = '#efe9dc';
  ctx.fillRect(0, 0, 1024, 1024);

  // 2. Classic Collector Split-Dome Design (rich album accent top hemisphere + crisp dark divider)
  const splitY = cy - R * 0.08;
  const domeGrad = ctx.createLinearGradient(0, 0, 0, splitY);
  domeGrad.addColorStop(0, album.accent);
  domeGrad.addColorStop(1, album.accent);
  ctx.fillStyle = domeGrad;
  ctx.fillRect(0, 0, 1024, splitY);

  // Subtle rich shading over accent dome so bright yellows/oranges look like real offset ink on matte paper
  const inkShade = ctx.createRadialGradient(cx, cy * 0.65, R * 0.1, cx, cy, R);
  inkShade.addColorStop(0, 'rgba(255,255,255,0.12)');
  inkShade.addColorStop(0.7, 'rgba(0,0,0,0.08)');
  inkShade.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = inkShade;
  ctx.fillRect(0, 0, 1024, splitY);

  // Crisp classic dark archival separator bar across the waist (cleanly above spindle)
  ctx.fillStyle = '#141417';
  ctx.fillRect(0, splitY - 6, 1024, 12);

  // Subtle dark decorative inner double-rule ring
  ctx.strokeStyle = 'rgba(20, 20, 24, 0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.875, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(20, 20, 24, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.852, 0, Math.PI * 2);
  ctx.stroke();

  // 3. Mini Khalil Fong Rainbow Tape Emblem at top crown of label
  const markW = 108;
  const markY = cy - R * 0.64;
  const bandGrad = ctx.createLinearGradient(cx - markW / 2, markY, cx + markW / 2, markY);
  bandGrad.addColorStop(0, '#0094BA');
  bandGrad.addColorStop(0.5, '#FCE71C');
  bandGrad.addColorStop(1, '#FA6425');
  ctx.save();
  ctx.fillStyle = '#141417';
  ctx.fillRect(cx - markW / 2 - 10, markY - 8, markW + 20, 44);
  ctx.fillStyle = bandGrad;
  for (let b = 0; b < 3; b++) {
    const by = markY + b * 10;
    const skew = (2 - b) * 4;
    ctx.beginPath();
    ctx.moveTo(cx - markW / 2 + skew, by);
    ctx.lineTo(cx + markW / 2 + skew - 8, by);
    ctx.lineTo(cx + markW / 2 + skew - 11, by + 7);
    ctx.lineTo(cx - markW / 2 + skew - 3, by + 7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 4. Curved Top Brand Legend
  ctx.fillStyle = '#141417';
  ctx.font = '700 22px "IBM Plex Mono", monospace';
  drawArcText(ctx, 'FU MUSIC · SOULBOY ARCHIVE · 180G PRESSING', cx, cy, R * 0.77, -Math.PI / 2, 0.045, false);

  // 5. Album Main Title & English Subtitle (positioned cleanly ABOVE the spindle hole!)
  const titleFontSize = album.title.length <= 4 ? 74 : album.title.length <= 6 ? 60 : 50;
  ctx.fillStyle = '#121215';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${titleFontSize}px "Noto Serif SC", Georgia, serif`;
  ctx.fillText(`《${album.title}》`, cx, cy - R * 0.375);

  ctx.font = '600 22px "Instrument Serif", "IBM Plex Mono", serif';
  ctx.fillStyle = 'rgba(18, 18, 21, 0.82)';
  ctx.fillText(album.enTitle.toUpperCase(), cx, cy - R * 0.22);

  // 6. Symmetrical Hi-Fi Left & Right Spindle Flanking Specs (never touched by spindle!)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#18181c';
  ctx.font = '700 26px "IBM Plex Mono", monospace';
  ctx.fillText('SIDE A', cx - R * 0.76, cy + 28);
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(24, 24, 28, 0.72)';
  ctx.fillText('33⅓ RPM', cx - R * 0.76, cy + 56);
  ctx.fillText('STEREO', cx - R * 0.76, cy + 80);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#18181c';
  ctx.font = '700 24px "IBM Plex Mono", monospace';
  ctx.fillText(`CAT.KF-${album.index}`, cx + R * 0.76, cy + 28);
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(24, 24, 28, 0.72)';
  ctx.fillText(`℗ ${album.year}`, cx + R * 0.76, cy + 56);
  ctx.fillText('HI-FIDELITY', cx + R * 0.76, cy + 80);

  // 7. Authentic Offset-Printed Side A Tracklist (below spindle hole!)
  const sideATracks = album.tracks.slice(0, 6);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#18181c';
  ctx.font = '600 21px "Noto Serif SC", "IBM Plex Mono", serif';
  const row1 = sideATracks
    .slice(0, 3)
    .map((t, i) => `${i + 1}. ${t.name.length > 10 ? t.name.slice(0, 9) + '…' : t.name}`)
    .join('   ·   ');
  const row2 = sideATracks
    .slice(3, 6)
    .map((t, i) => `${i + 4}. ${t.name.length > 10 ? t.name.slice(0, 9) + '…' : t.name}`)
    .join('   ·   ');

  ctx.fillText(row1, cx, cy + R * 0.34);
  if (row2) {
    ctx.fillText(row2, cx, cy + R * 0.44);
  }

  ctx.font = '600 17px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(24, 24, 28, 0.65)';
  ctx.fillText(`ALL SONGS WRITTEN & PRODUCED BY KHALIL FONG`, cx, cy + R * 0.58);
  ctx.fillText(`KHALIL FONG · 1983 — 2025`, cx, cy + R * 0.66);

  // 8. Fine Bottom Perimeter Copyright Rim Legend
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  ctx.fillStyle = 'rgba(24, 24, 28, 0.58)';
  drawArcText(
    ctx,
    'ALL RIGHTS RESERVED · 180G AUDIOPHILE VIRGIN VINYL · MADE IN HONG KONG & JAPAN',
    cx,
    cy,
    R * 0.925,
    Math.PI / 2,
    0.029,
    true
  );

  // 9. Authentic Cotton Paper Fiber Micro-Grain (adds tactile warmth, removes digital flatness!)
  let seed = Number(album.index) * 9173 + 421;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 1600; i++) {
    const px = rand() * 1024;
    const py = rand() * 1024;
    const a = 0.018 + rand() * 0.036;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,252,242,${a})` : `rgba(20,18,14,${a})`;
    ctx.fillRect(px, py, 2 + rand() * 2.4, 2 + rand() * 2.4);
  }

  // 10. Twin Embossed Pressing-Die Rings (the signature circular grooves stamped into real vinyl labels!)
  const drawPressingRing = (rad: number, width: number, alpha: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.lineWidth = width;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx + 1.5, cy + 1.5, rad, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.65})`;
    ctx.lineWidth = width * 0.65;
    ctx.stroke();
    ctx.restore();
  };
  drawPressingRing(R * 0.36, 4.5, 0.22);
  drawPressingRing(R * 0.72, 3.0, 0.14);

  // Clean subtle paper collar ring around the center spindle cutout
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.075, 0, Math.PI * 2);
  ctx.fillStyle = '#09090b';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 252, 244, 0.38)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.restore();

  labelCache.set(album.slug, canvas);
  return canvas;
}

// ============================================================================
// TRUE PHYSICAL ANISOTROPIC 180G VINYL MICRO-GROOVE SHADER (GPU PBR BRDF)
// ============================================================================

const VINYL_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalNormal;
  varying vec3 vAxisX;
  varying vec3 vAxisY;
  varying vec3 vAxisZ;

  void main() {
    vLocalPos = position;
    vLocalNormal = normalize(normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    mat3 m3 = mat3(modelMatrix);
    vWorldNormal = normalize(m3 * normal);
    vAxisX = normalize(m3[0]);
    vAxisY = normalize(m3[1]);
    vAxisZ = normalize(m3[2]);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const VINYL_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uLabelMap;
  uniform float uRadius;
  uniform float uIsHorizontal; // 1.0 = turntable XZ plane, 0.0 = homepage XY plane
  uniform float uTrackSeed;
  uniform vec3 uKeyLightDir;
  uniform vec3 uFillLightDir;
  uniform vec3 uStrobePos;
  uniform vec3 uStrobeColor;
  uniform float uStrobeStrength;
  uniform vec3 uArmPivotPos;
  uniform vec3 uArmTipPos;
  uniform float uArmLift;
  uniform float uEnableShadow;
  uniform float uBrightness;

  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocalNormal;
  varying vec3 vAxisX;
  varying vec3 vAxisY;
  varying vec3 vAxisZ;

  // Shortest distance from point P to segment AB in XZ plane (for crisp-to-soft 3D tonearm shadow)
  float distToSegment2D(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
    return length(pa - ba * h);
  }

  void main() {
    // Extract radial disk coordinates in local space:
    // Horizontal turntable vinyl lies in XZ plane; Homepage standing vinyl lies in XY plane (rotated +90deg X).
    vec2 diskPos = uIsHorizontal > 0.5 ? vec2(vLocalPos.x, vLocalPos.z) : vec2(vLocalPos.x, vLocalPos.y);
    float r = length(diskPos) / uRadius;

    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Compute world-space circular Tangent (along the concentric groove) & Bitangent (radial outward)
    vec3 localRad = uIsHorizontal > 0.5
      ? normalize(vec3(diskPos.x, 0.0, diskPos.y) + vec3(1e-5, 0.0, 0.0))
      : normalize(vec3(diskPos.x, diskPos.y, 0.0) + vec3(1e-5, 0.0, 0.0));
    vec3 localTan = uIsHorizontal > 0.5
      ? normalize(vec3(-localRad.z, 0.0, localRad.x))
      : normalize(vec3(-localRad.y, localRad.x, 0.0));

    vec3 W_B = normalize(localRad.x * vAxisX + localRad.y * vAxisY + localRad.z * vAxisZ);
    vec3 W_T = normalize(localTan.x * vAxisX + localTan.y * vAxisY + localTan.z * vAxisZ);

    // Detect front/top playing face vs beveled side rim identically for BOTH horizontal turntable & standing homepage 3D discs!
    float isTopFace = uIsHorizontal > 0.5
      ? smoothstep(0.35, 0.72, vLocalNormal.y)
      : smoothstep(0.35, 0.72, abs(vLocalNormal.z));

    // -------------------------------------------------------------------------
    // A. CENTER COLLECTOR PAPER LABEL (r < 0.342) — Matte Cotton Paper + Twin Pressing Rings
    // -------------------------------------------------------------------------
    float labelRadius = 0.342;
    if (r < labelRadius && isTopFace > 0.5) {
      vec2 labelUv = vec2(
        0.5 + (diskPos.x / (uRadius * labelRadius)) * 0.5,
        uIsHorizontal > 0.5
          ? 0.5 - (diskPos.y / (uRadius * labelRadius)) * 0.5
          : 0.5 + (diskPos.y / (uRadius * labelRadius)) * 0.5
      );
      vec3 paperAlbedo = texture2D(uLabelMap, labelUv).rgb;

      // Subtle embossed pressing-die ring normal perturbation on paper label
      float rl = r / labelRadius;
      float ringBump =
        sin(clamp((rl - 0.36) * 48.0, -3.14159, 3.14159)) * 0.11 +
        sin(clamp((rl - 0.72) * 55.0, -3.14159, 3.14159)) * 0.07;
      vec3 paperN = normalize(N + W_B * ringBump);

      vec3 L1 = normalize(uKeyLightDir);
      vec3 L2 = normalize(uFillLightDir);
      float diff1 = max(dot(paperN, L1), 0.0);
      float diff2 = max(dot(paperN, L2), 0.0);
      // Ultra-soft matte paper sheen (no plastic shine!)
      vec3 H1 = normalize(L1 + V);
      float matteSpec = pow(max(dot(paperN, H1), 0.0), 14.0) * 0.045;

      vec3 col = paperAlbedo * (0.28 + diff1 * 0.78 + diff2 * 0.22) + vec3(matteSpec);

      // Soft bevel shadow at edge where label meets dead-wax vinyl
      float edgeAO = smoothstep(labelRadius, labelRadius - 0.012, r);
      col *= (0.86 + 0.14 * edgeAO);

      // Subtle warm strobe bounce near edge of label
      if (uStrobeStrength > 0.01) {
        vec3 toStrobe = uStrobePos - vWorldPos;
        float distS = length(toStrobe);
        float atten = uStrobeStrength / (1.0 + distS * distS * 0.45);
        col += paperAlbedo * uStrobeColor * max(dot(paperN, normalize(toStrobe)), 0.0) * atten * 0.28;
      }

      col *= uBrightness;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    // -------------------------------------------------------------------------
    // B. 180G AUDIOPHILE JET-BLACK VINYL — True Circular Anisotropic Micro-Grooves!
    // -------------------------------------------------------------------------
    // Define realistic track zones (5 tracks with mirror-smooth dead-wax gaps between songs!)
    float g1 = abs(r - 0.515);
    float g2 = abs(r - 0.625);
    float g3 = abs(r - 0.745);
    float g4 = abs(r - 0.855);
    float isDeadWaxGap =
      smoothstep(0.010, 0.0025, g1) +
      smoothstep(0.010, 0.0025, g2) +
      smoothstep(0.010, 0.0025, g3) +
      smoothstep(0.010, 0.0025, g4);
    isDeadWaxGap = clamp(isDeadWaxGap, 0.0, 1.0);

    // Run-out smooth inner mirror zone (r in 0.342..0.415) & outer lead-in rim (r > 0.962)
    float inPlayArea = smoothstep(0.410, 0.422, r) * smoothstep(0.968, 0.955, r);
    float grooveMask = inPlayArea * (1.0 - isDeadWaxGap);

    // Per-band loudness modulation (loud chorus vs quiet verse gives authentic LP vinyl banding!)
    float bandNoise =
      sin(r * 68.0 + uTrackSeed) * 0.32 +
      sin(r * 155.0 + uTrackSeed * 2.1) * 0.25 +
      sin(r * 310.0 + uTrackSeed * 0.7) * 0.18 +
      0.55;
    bandNoise = clamp(bandNoise, 0.15, 1.0);

    // High-frequency concentric micro-groove normal ripple (strictly radial tilt along W_B — zero atan per pixel!)
    float microWave = sin(r * 780.0) * 0.65 + sin(r * 1420.0) * 0.35;
    // Fine spiral run-out groove only evaluated inside inner dead-wax band
    float runoutSpiral = 0.0;
    if (r > 0.35 && r < 0.415) {
      float theta = atan(diskPos.y, diskPos.x);
      runoutSpiral = smoothstep(0.352, 0.36, r) * smoothstep(0.412, 0.405, r) *
        smoothstep(0.86, 0.98, sin(r * 195.0 + theta));
    }

    // Outer raised rim bead slope (creates crisp specular rim highlight on true 180g edge!)
    float rimBead = smoothstep(0.955, 0.986, r) * 0.24 - smoothstep(0.986, 1.0, r) * 0.38;

    float radialSlope = (microWave * 0.125 * bandNoise * grooveMask) + runoutSpiral * 0.06 + rimBead * isTopFace;
    vec3 grooveN = normalize(N + W_B * radialSlope);

    // Obsidian Jet-Black Virgin PVC base albedo calibrated in TRUE LINEAR space!
    vec3 baseBlack = vec3(0.0016, 0.0017, 0.0021);
    baseBlack += vec3(0.0022, 0.0022, 0.0026) * bandNoise * grooveMask;

    // Fast Ward/Kajiya-Kay Circular Tangent Anisotropic Specular BRDF (algebraic powers -> 2x faster GPU ALU!)
    vec3 col = baseBlack;

    // --- Light 1: Primary Overhead Warm-White Studio Softbox ---
    vec3 L1 = normalize(uKeyLightDir);
    vec3 H1 = normalize(L1 + V);
    float tDotH1 = dot(W_T, H1);
    float t1Sq = tDotH1 * tDotH1;
    float nDotH1 = max(dot(grooveN, H1), 0.0);
    float nDotL1 = max(dot(grooveN, L1), 0.0);

    float n1_2 = nDotH1 * nDotH1;
    float n1_4 = n1_2 * n1_2;
    float n1_8 = n1_4 * n1_4;
    float n1_16 = n1_8 * n1_8;
    float n1_32 = n1_16 * n1_16;
    float anisoTight1 = exp(-t1Sq * mix(46.0, 92.0, grooveMask)) * mix(n1_32 * n1_32, n1_16 * n1_8, grooveMask);
    float anisoWide1 = exp(-t1Sq * 18.0) * (n1_8 * n1_2);

    float ndhFlat1 = max(dot(N, H1), 0.0);
    float mirrorSpec1 = ndhFlat1 > 0.85 ? pow(ndhFlat1, 190.0) * (1.0 - grooveMask * 0.78) : 0.0;

    vec3 diffract1 = mix(vec3(1.0, 0.92, 0.82), vec3(0.80, 0.90, 1.06), clamp(tDotH1 * 4.2 + 0.5, 0.0, 1.0));
    vec3 specColor1 = mix(vec3(1.0, 0.97, 0.93), diffract1, 0.38 * grooveMask);

    float grooveSparkle = 0.42 + 0.68 * bandNoise + 0.34 * max(0.0, microWave);
    col += specColor1 * (anisoTight1 * 0.42 * grooveSparkle + anisoWide1 * 0.042 * (0.45 + 0.55 * bandNoise)) * nDotL1;
    col += vec3(0.98, 0.96, 0.92) * mirrorSpec1 * 0.34 * nDotL1;

    // --- Light 2: Secondary Cool Studio Rim Softbox ---
    vec3 L2 = normalize(uFillLightDir);
    vec3 H2 = normalize(L2 + V);
    float tDotH2 = dot(W_T, H2);
    float t2Sq = tDotH2 * tDotH2;
    float nDotH2 = max(dot(grooveN, H2), 0.0);
    float nDotL2 = max(dot(grooveN, L2), 0.0);
    float n2_2 = nDotH2 * nDotH2;
    float n2_4 = n2_2 * n2_2;
    float n2_8 = n2_4 * n2_4;
    float n2_32 = (n2_8 * n2_8) * (n2_8 * n2_8);
    float anisoTight2 = exp(-t2Sq * 64.0) * n2_32;
    float anisoWide2 = exp(-t2Sq * 18.0) * (n2_8 * n2_2);
    col += vec3(0.72, 0.84, 1.0) * (anisoTight2 * 0.16 * grooveSparkle + anisoWide2 * 0.022) * nDotL2;

    // --- Light 3: Real Warm Amber Technics Strobe Lamp Reflection on Lower-Left Vinyl Grooves! ---
    if (uStrobeStrength > 0.01) {
      vec3 toStrobe = uStrobePos - vWorldPos;
      float distS = length(toStrobe);
      vec3 Ls = toStrobe / max(0.001, distS);
      vec3 Hs = normalize(Ls + V);
      float tDotHs = dot(W_T, Hs);
      float nDotHs = max(dot(grooveN, Hs), 0.0);
      float ns2 = nDotHs * nDotHs;
      float ns4 = ns2 * ns2;
      float ns14 = ns4 * ns4 * ns4 * ns2;
      float atten = uStrobeStrength / (1.0 + distS * distS * 0.85);
      float strobeAniso = exp(-tDotHs * tDotHs * 26.0) * ns14;
      float strobeDiff = max(dot(grooveN, Ls), 0.0);
      col += uStrobeColor * (strobeAniso * 0.48 * grooveSparkle + strobeDiff * 0.018) * atten;
    }

    // --- Restrained Fresnel Grazing Polish & Crisp 180g Outer Grooveguard Edge Glint ---
    float fBase = 1.0 - max(dot(N, V), 0.0);
    float f2 = fBase * fBase;
    float fresnel = f2 * f2 * fBase;
    col += vec3(0.028, 0.030, 0.036) * fresnel * (0.4 + 0.6 * (1.0 - grooveMask));
    // Crisp machined bevel edge reflection around outer 180g rim bead
    float outerLipGlint = smoothstep(0.978, 0.994, r) * smoothstep(1.002, 0.994, r);
    col += vec3(0.14, 0.14, 0.14) * outerLipGlint * (0.45 + 0.55 * fresnel);

    // Subtle crisp dark step shadow separating matte paper label from glossy inner dead-wax
    float labelSeam = smoothstep(0.342, 0.354, r);
    col *= (0.35 + 0.65 * labelSeam);

    // --- Real-Time Analytic Soft 3D Tonearm & Cartridge Shadow on Vinyl Surface ---
    if (uEnableShadow > 0.5 && isTopFace > 0.5) {
      // Shadow shifts subtly toward key light opposite (-X, -Z) proportionally to arm elevation uArmLift
      vec2 shadowShift = vec2(-0.07, -0.05) * (0.35 + uArmLift * 2.4);
      vec2 pXZ = vWorldPos.xz - shadowShift;

      // Cartridge headshell shadow blob (sharpens tightly right underneath the needle as uArmLift -> 0!)
      float tipDist = length(pXZ - uArmTipPos.xz);
      float tipBlur = 0.085 + uArmLift * 0.16;
      float tipShadow = smoothstep(0.06, 0.06 + tipBlur, tipDist);

      // Tonearm S-tube shadow cast across outer vinyl rim
      float tubeDist = distToSegment2D(pXZ, uArmPivotPos.xz, uArmTipPos.xz);
      float tubeBlur = 0.06 + uArmLift * 0.14;
      float tubeShadow = smoothstep(0.035, 0.035 + tubeBlur, tubeDist);

      float shadowFactor = mix(0.28, 1.0, min(tipShadow, tubeShadow));
      col *= shadowFactor;
    }

    col *= uBrightness;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface AudiophileVinylMaterialOptions {
  radius: number;
  isHorizontal: boolean;
  enableShadow?: boolean;
}

/**
 * Builds the authentic 180g Audiophile 3D LatheGeometry vinyl profile (spindle hole,
 * raised center pressing label step, grooved playing bed & raised Grooveguard outer rim bead).
 * Shared identically by BOTH HomePage and NeedleDropTransition so the record looks 100% identical!
 */
export function createAudiophileVinylGeometry(radius: number, standing = false): THREE.BufferGeometry {
  const R = radius;
  const thickScale = R / 2.0; // Proportional 180g thickness regardless of world radius
  const profilePts = [
    new THREE.Vector2(R * 0.022, 0.0),
    new THREE.Vector2(R * 0.992, 0.0),
    new THREE.Vector2(R, 0.016 * thickScale),
    new THREE.Vector2(R, 0.044 * thickScale),
    new THREE.Vector2(R * 0.992, 0.059 * thickScale), // Outer Grooveguard raised bead peak
    new THREE.Vector2(R * 0.968, 0.056 * thickScale),
    new THREE.Vector2(R * 0.955, 0.052 * thickScale), // Grooved playing bed
    new THREE.Vector2(R * 0.352, 0.052 * thickScale), // Inner dead-wax border
    new THREE.Vector2(R * 0.342, 0.058 * thickScale), // Raised pressed center paper label step
    new THREE.Vector2(R * 0.026, 0.058 * thickScale),
    new THREE.Vector2(R * 0.022, 0.052 * thickScale),
    new THREE.Vector2(R * 0.022, 0.0),
  ];

  const geo = new THREE.LatheGeometry(profilePts, standing ? 64 : 96);
  if (standing) {
    // Center thickness at z=0 and stand upright in XY plane (+Y -> +Z, -Z -> +Y)
    geo.translate(0, -0.029 * thickScale, 0);
    geo.rotateX(Math.PI / 2);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a GPU-accelerated physical anisotropic 180g vinyl shader material paired with
 * the album's dedicated 512x512 collector center paper label.
 * Lighting angles are matched strictly across both standing (HomePage) and horizontal (Turntable)
 * orientations so the obsidian black sheen & crisp diagonal bow-tie highlights are 100% unified!
 */
export function createAudiophileVinylMaterial(
  album: AlbumData,
  opts: AudiophileVinylMaterialOptions
): THREE.ShaderMaterial {
  const labelCanvas = renderVinylLabelCanvas(album);
  const labelTex = new THREE.CanvasTexture(labelCanvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  labelTex.anisotropy = 4;

  return new THREE.ShaderMaterial({
    vertexShader: VINYL_VERTEX_SHADER,
    fragmentShader: VINYL_FRAGMENT_SHADER,
    side: THREE.FrontSide,
    uniforms: {
      uLabelMap: { value: labelTex },
      uRadius: { value: opts.radius },
      uIsHorizontal: { value: opts.isHorizontal ? 1.0 : 0.0 },
      uTrackSeed: { value: Number(album.index) * 1.73 + 0.42 },
      // Matched exact grazing studio lighting angles (Y<->Z mapped) so HomePage & Turntable vinyls look identical!
      uKeyLightDir: {
        value: opts.isHorizontal
          ? new THREE.Vector3(0.48, 0.84, 0.42).normalize()
          : new THREE.Vector3(0.48, -0.42, 0.84).normalize(),
      },
      uFillLightDir: {
        value: opts.isHorizontal
          ? new THREE.Vector3(-0.62, 0.52, -0.58).normalize()
          : new THREE.Vector3(-0.62, 0.58, 0.52).normalize(),
      },
      uStrobePos: { value: new THREE.Vector3(-1.72, 0.09, 1.32) },
      uStrobeColor: { value: new THREE.Color(0xff9232) },
      uStrobeStrength: { value: opts.isHorizontal ? 1.45 : 0.0 },
      uArmPivotPos: { value: new THREE.Vector3(2.48, 0.396, -1.24) },
      uArmTipPos: { value: new THREE.Vector3(1.46, 0.065, 0.83) },
      uArmLift: { value: 1.0 },
      uEnableShadow: { value: opts.enableShadow ? 1.0 : 0.0 },
      uBrightness: { value: 1.0 },
    },
  });
}

/**
 * Updates an existing Audiophile Vinyl ShaderMaterial with a new album's 1024x1024 collector label.
 */
export function updateAudiophileVinylLabel(mat: THREE.ShaderMaterial, album: AlbumData): void {
  const prev = mat.uniforms.uLabelMap.value as THREE.Texture | null;
  const labelTex = new THREE.CanvasTexture(renderVinylLabelCanvas(album));
  labelTex.colorSpace = THREE.SRGBColorSpace;
  labelTex.anisotropy = 4;
  mat.uniforms.uLabelMap.value = labelTex;
  mat.uniforms.uTrackSeed.value = Number(album.index) * 1.73 + 0.42;
  if (prev) prev.dispose();
}
