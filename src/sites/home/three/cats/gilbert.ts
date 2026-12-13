import * as THREE from 'three';
import type { CatCoatPalette } from '../../config/home.config';
import {
  clamp,
  fbm3,
  finalizeTexture,
  hexToRgb,
  type Rgb,
  smoothstep,
  valueNoise3,
} from '../sharedTextures';
import type { CatBuildProfile, CatDefinition, CatMaterialProfile } from './types';

interface ParsedGilbertPalette {
  white: Rgb;
  whiteShadow: Rgb;
  slateMid: Rgb;
  slateDeep: Rgb;
  slateFrost: Rgb;
}

function parseGilbertPalette(palette: CatCoatPalette): ParsedGilbertPalette {
  return {
    white: hexToRgb(palette.cream),
    whiteShadow: hexToRgb(palette.creamShadow),
    slateMid: hexToRgb(palette.charcoal),
    slateDeep: hexToRgb(palette.charcoalDeep),
    slateFrost: hexToRgb(palette.charcoalHighlight),
  };
}

/**
 * Writes realistic bicolor slate-grey & snowy-white domestic shorthair fur directly into ImageData:
 * - Plush snowy-white fur with cool subtle shadow hair-strand depth
 * - Rich smoky charcoal-slate grey with deep roots, velvety midtone, and delicate silvery-ash guard hairs
 */
function writeBicolorGreyPixel(
  data: Uint8ClampedArray,
  idx: number,
  c: ParsedGilbertPalette,
  slateWeight: number,
  slateDepth: number,
  strandVal: number,
  tickVal: number,
  ao: number,
  frostWeight = 0.24,
  extraTintRgb?: Rgb,
  extraTintWeight = 0,
): void {
  const hairMod = (strandVal - 0.5) * 0.56 + (tickVal - 0.5) * 0.44;

  // 1. Plush snowy-white fur
  const whiteMix = clamp(0.14 + hairMod * 0.34, 0, 1);
  let r = c.white.r + (c.whiteShadow.r - c.white.r) * whiteMix;
  let g = c.white.g + (c.whiteShadow.g - c.white.g) * whiteMix;
  let b = c.white.b + (c.whiteShadow.b - c.white.b) * whiteMix;

  // 2. Cool smoky charcoal-slate grey coat (solid bicolor, zero tabby striping)
  if (slateWeight > 0.001) {
    const rootDark = smoothstep(0.52, 0.14, strandVal);
    const sheenMix = clamp(0.24 + strandVal * 0.46 + (tickVal - 0.5) * 0.18, 0, 1);
    const depth = clamp(slateDepth + rootDark * 0.24, 0, 1);

    let sr = c.slateMid.r + (c.slateDeep.r - c.slateMid.r) * depth;
    let sg = c.slateMid.g + (c.slateDeep.g - c.slateMid.g) * depth;
    let sb = c.slateMid.b + (c.slateDeep.b - c.slateMid.b) * depth;

    sr += (c.slateMid.r - sr) * sheenMix * 0.26;
    sg += (c.slateMid.g - sg) * sheenMix * 0.26;
    sb += (c.slateMid.b - sb) * sheenMix * 0.26;

    // Delicate cool silvery-ash guard-hair shimmer characteristic of slate-grey shorthair coats
    if (frostWeight > 0.01) {
      const guardHair = smoothstep(0.58, 0.92, strandVal * 0.54 + tickVal * 0.46);
      const fw = clamp(frostWeight * guardHair * 0.56, 0, 0.44);
      sr += (c.slateFrost.r - sr) * fw;
      sg += (c.slateFrost.g - sg) * fw;
      sb += (c.slateFrost.b - sb) * fw;
    }

    const sw = clamp(slateWeight, 0, 1);
    r += (sr - r) * sw;
    g += (sg - g) * sw;
    b += (sb - b) * sw;
  }

  if (extraTintRgb && extraTintWeight > 0.001) {
    const ew = clamp(extraTintWeight, 0, 1);
    r += (extraTintRgb.r - r) * ew;
    g += (extraTintRgb.g - g) * ew;
    b += (extraTintRgb.b - b) * ew;
  }

  data[idx] = clamp(Math.round(r * ao), 0, 255);
  data[idx + 1] = clamp(Math.round(g * ao), 0, 255);
  data[idx + 2] = clamp(Math.round(b * ao), 0, 255);
  data[idx + 3] = 255;
}

/**
 * Gilbert's asymmetric bicolor slate-grey & white head texture (11 reference photos):
 * - Narrow pointed snowy-white forehead blaze rising slightly left-of-center (toward -X / Cat's Right)
 * - Cat's Right Eye (-X, Viewer's Left): inner corner framed cleanly in snowy white
 * - Cat's Left Eye (+X, Viewer's Right): signature dark slate-grey inner-eye teardrop/wedge + fuller left temple cheek wrap
 * - Pure snowy-white muzzle, whisker pads, chin & throat (no mustache smudges)
 * - Crisp snowy-white patch behind left ear (+X) while keeping center dorsal occiput/nape solid slate-grey
 */
export function createGilbertHeadTexture(
  palette: CatCoatPalette,
  width = 1024,
  height = 512,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const data = img.data;
  const c = parseGilbertPalette(palette);
  const noseBlushRgb = hexToRgb('#e9b6be');
  const follicleRgb = hexToRgb('#a6a9b0');

  for (let py = 0; py < height; py++) {
    const theta = ((py + 0.5) / height) * Math.PI;
    const sinT = Math.sin(theta);
    const ny = Math.cos(theta);

    for (let px = 0; px < width; px++) {
      const phi = ((px + 0.5) / width) * Math.PI * 2;
      const nx = -Math.cos(phi) * sinT;
      const nz = Math.sin(phi) * sinT;

      const faceRad = Math.hypot(nx, ny + 0.14);
      const faceAng = Math.atan2(ny + 0.14, nx);
      const ux = Math.cos(faceAng);
      const uy = Math.sin(faceAng);

      const strandFront = valueNoise3(ux * 38 + nx * 18, uy * 38 + ny * 18, faceRad * 14 + nz * 12);
      const strandBack = valueNoise3(nx * 74, ny * 26, nz * 74);
      const frontBlend = smoothstep(-0.15, 0.45, nz);
      const strandVal = strandBack + (strandFront - strandBack) * frontBlend;
      const tickVal = valueNoise3(nx * 124 + 3.4, ny * 68 - 1.9, nz * 124 + 2.2);

      const macroNoise = (fbm3(nx * 5.2 + 2.1, ny * 5.2 - 1.3, nz * 5.2 + 0.7) - 0.5) * 0.16;
      const hairFeather = (strandVal - 0.5) * 0.08 + (tickVal - 0.5) * 0.03;
      const n = macroNoise + hairFeather;

      // 1. Asymmetric pointed white forehead blaze + white inner-right-eye sweep (-X) vs tight left-eye border (+X)
      const rightSideEdge =
        -0.05 -
        smoothstep(0.42, 0.16, ny) * 0.14 -
        smoothstep(0.16, -0.04, ny) * 0.26 -
        smoothstep(-0.04, -0.18, ny) * 0.42;
      const leftSideEdge =
        0.045 +
        smoothstep(0.40, 0.14, ny) * 0.045 +
        smoothstep(-0.02, -0.12, ny) * 0.30 +
        smoothstep(-0.12, -0.22, ny) * 0.36;

      const insideRight = smoothstep(rightSideEdge - 0.036, rightSideEdge + 0.024, nx + n * 0.20);
      const insideLeft = smoothstep(leftSideEdge + 0.036, leftSideEdge - 0.024, nx + n * 0.20);

      const whiteBlazeMask =
        smoothstep(0.30, 0.54, nz + n * 0.18) *
        insideRight *
        insideLeft *
        smoothstep(0.46, 0.28, ny - n * 0.20);

      // Pure snowy-white muzzle, wide plush lower cheeks, chin & side-throat (never wrapping behind dorsal nape!)
      const lowerCheekWhiteRight =
        smoothstep(0.04, -0.08, ny - n * 0.12) *
        smoothstep(-0.48, -0.05, nz + n * 0.16) *
        smoothstep(0.18, -0.18, nx);
      const lowerCheekWhiteLeft =
        smoothstep(-0.02, -0.14, ny - n * 0.12) *
        smoothstep(-0.42, 0.00, nz + n * 0.16) *
        smoothstep(-0.18, 0.18, nx);
      const whiteChinMask =
        smoothstep(-0.16, -0.30, ny - n * 0.14) * smoothstep(-0.52, -0.08, nz + n * 0.18);

      // Gilbert's signature crisp white patch behind/below his LEFT ear (+X), stopping strictly before dorsal center nape
      const dLeftBehindEarWhite = Math.hypot((nx - 0.72) * 1.05, (ny - 0.16) * 1.05, (nz + 0.24) * 1.05);
      const leftBehindEarWhite =
        smoothstep(0.0, 0.10, 0.42 - dLeftBehindEarWhite + n * 0.40) *
        smoothstep(-0.62, -0.32, nz) *
        smoothstep(0.32, 0.56, nx);

      // Gilbert's signature dark slate-grey inner-eye teardrop at his LEFT eye (+X, Viewer's Right)
      const dLeftEyeTeardrop = Math.hypot((nx - 0.17) * 1.45, (ny - 0.02) * 1.35, (nz - 0.96) * 1.15);
      const leftEyeTeardrop =
        smoothstep(0.0, 0.045, 0.098 - dLeftEyeTeardrop + n * 0.10) *
        smoothstep(0.74, 0.92, nz);

      const rawWhite = Math.max(
        whiteBlazeMask,
        lowerCheekWhiteRight,
        lowerCheekWhiteLeft,
        whiteChinMask,
        leftBehindEarWhite,
      );
      const whiteMask = clamp(rawWhite * (1 - leftEyeTeardrop * 0.96), 0, 1);
      const slateW = clamp(1 - whiteMask, 0, 1);

      // Subtle organic slate-grey depth (slightly deeper along dorsal crown & inner-eye wedge, soft silver sheen on cheeks)
      const dorsalCrownDepth = smoothstep(0.25, 0.85, ny) * smoothstep(0.45, -0.45, nz) * 0.18;
      const napeDepth = smoothstep(-0.15, -0.75, nz) * 0.16;
      const slateDepth = clamp(
        0.24 + dorsalCrownDepth + napeDepth + leftEyeTeardrop * 0.20 + (fbm3(nx * 6, ny * 6, nz * 6) - 0.5) * 0.12,
        0.12,
        0.72,
      );
      const frostW = clamp(0.22 + smoothstep(0.15, 0.72, Math.abs(nx)) * 0.14, 0.14, 0.38);

      const noseBridgeGlow =
        Math.exp(-Math.pow(nx / 0.075, 2)) *
        Math.exp(-Math.pow((ny + 0.13) / 0.065, 2)) *
        smoothstep(0.86, 0.97, nz);

      let follicle = 0;
      if (nz > 0.75 && ny < -0.15 && ny > -0.39 && Math.abs(nx) > 0.14 && Math.abs(nx) < 0.35) {
        const ax = Math.abs(nx);
        for (let r = 0; r < 3; r++) {
          for (let col = 0; col < 2; col++) {
            const fx = 0.20 + col * 0.065;
            const fy = -0.22 - r * 0.046;
            const d = Math.hypot(ax - fx, ny - fy);
            follicle = Math.max(follicle, 1 - smoothstep(0.009, 0.021, d));
          }
        }
      }

      const mouthCleft =
        Math.exp(-Math.pow(nx / 0.017, 2)) *
        smoothstep(-0.20, -0.25, ny) *
        smoothstep(-0.36, -0.29, ny) *
        smoothstep(0.85, 0.94, nz);
      const ao = 1.0 - mouthCleft * 0.30;

      let extraRgb = noseBlushRgb;
      let extraWeight = noseBridgeGlow * 0.32;
      if (follicle * 0.22 * whiteMask > extraWeight) {
        extraRgb = follicleRgb;
        extraWeight = follicle * 0.22 * whiteMask;
      }

      const idx = (py * width + px) * 4;
      writeBicolorGreyPixel(
        data,
        idx,
        c,
        slateW,
        slateDepth,
        strandVal,
        tickVal,
        ao,
        frostW,
        extraRgb,
        extraWeight,
      );
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Gilbert's bicolor slate-grey & white torso texture:
 * - Front (+Z): pure snowy-white chest, both shoulders & side-neck collar (never wrapping behind center dorsal nape)
 * - Dorsal spine & rump (-Z): continuous rich dark charcoal-slate grey from nape to tail base
 * - Cat's Left Flank (+X): curved dark slate elbow tab + bold snowy-white rounded lower-left thigh/haunch patch
 * - Cat's Right Flank (-X): broad snowy-white flank swath enclosing Gilbert's iconic large round isolated dark slate-grey hip spot
 */
export function createGilbertTorsoTexture(
  palette: CatCoatPalette,
  width = 1024,
  height = 512,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const data = img.data;
  const c = parseGilbertPalette(palette);

  for (let py = 0; py < height; py++) {
    const v = 1 - (py + 0.5) / height;
    const ny = v * 2 - 1; // [-1 bottom/rump, +1 top/neck]

    for (let px = 0; px < width; px++) {
      const phi = ((px + 0.5) / width) * Math.PI * 2;
      const nx = Math.sin(phi);
      const nz = Math.cos(phi);

      const strandVal = valueNoise3(nx * 96, ny * 22 + nz * 12, nz * 96);
      const tickVal = valueNoise3(nx * 148 + 4.1, ny * 54 - 2.7, nz * 148 + 1.3);
      const macroNoise = (fbm3(nx * 4.6 + 4.2, ny * 4.6 + 1.5, nz * 4.6 - 2.3) - 0.5) * 0.20;
      const hairFeather = (strandVal - 0.5) * 0.088 + (tickVal - 0.5) * 0.032;
      const n = macroNoise + hairFeather;

      // 1. Pure snowy-white front chest & shoulders, plus side-neck collar (strictly clear of dorsal nape |nx|<0.42, nz<-0.35)
      const chestBib = smoothstep(0.14, 0.46, nz + n * 0.28);
      const sideNeckWhite =
        smoothstep(0.28, 0.62, ny + n * 0.20) *
        smoothstep(-0.34, 0.16, nz + n * 0.22) *
        smoothstep(0.24, 0.62, Math.abs(nx));

      // 2. Cat's Left Flank (+X, Viewer's Right):
      //    - Snowy-white shoulder/belly sweep
      //    - Subtle dark slate elbow tab behind left arm
      //    - Bold snowy-white rounded lower-left haunch/thigh patch framed by dark dorsal saddle & dark rump
      const dLeftThighWhite = Math.hypot((nx - 0.74) * 0.82, (ny + 0.34) * 0.90, (nz + 0.10) * 0.82);
      const leftThighWhite =
        smoothstep(0.0, 0.12, 0.62 - dLeftThighWhite + n * 0.56) *
        smoothstep(-0.78, -0.44, nz + n * 0.20);

      const dLeftElbowTab = Math.hypot((nx - 0.78) * 1.25, (ny - 0.14) * 1.35, (nz - 0.12) * 1.25);
      const leftElbowDarkTab = smoothstep(0.0, 0.10, 0.34 - dLeftElbowTab + n * 0.46);

      // 3. Cat's Right Flank (-X, Viewer's Left):
      //    - Broad snowy-white swath sweeping from right shoulder back across the right mid/lower flank
      //    - Enclosing Gilbert's iconic large round isolated dark slate-grey hip spot!
      const rightFlankWhiteSweep =
        smoothstep(-0.20, -0.54, nx + n * 0.22) *
        smoothstep(0.42, 0.02, ny + n * 0.22) *
        smoothstep(-0.76, -0.34, nz + n * 0.22);

      const dRightHipSpot = Math.hypot((nx + 0.86) * 1.15, (ny + 0.30) * 1.25, (nz + 0.26) * 1.18);
      const rightHipDarkSpot = smoothstep(0.0, 0.09, 0.31 - dRightHipSpot + n * 0.46);

      // Ensure dark dorsal nape & lower-rear rump remain solidly dark charcoal-slate grey
      const dorsalSpineGuard =
        smoothstep(-0.36, -0.74, nz + n * 0.20) * smoothstep(0.60, 0.16, Math.abs(nx));
      const rearRumpGuard = smoothstep(-0.66, -0.88, nz + n * 0.20) * smoothstep(0.05, -0.65, ny);

      const whiteMask = clamp(
        (Math.max(chestBib, sideNeckWhite, leftThighWhite, rightFlankWhiteSweep) -
          leftElbowDarkTab * 0.94 -
          rightHipDarkSpot * 0.96) *
          (1 - dorsalSpineGuard * 0.96) *
          (1 - rearRumpGuard * 0.92),
        0,
        1,
      );
      const slateW = clamp(1 - whiteMask, 0, 1);

      // Subtle cool shading depth along dorsal spine & flanks
      const dorsalRichness = smoothstep(-0.15, -0.85, nz) * 0.22;
      const slateDepth = clamp(
        0.26 + dorsalRichness + (fbm3(nx * 5.2, ny * 5.2, nz * 5.2) - 0.5) * 0.14,
        0.14,
        0.74,
      );
      const frostW = clamp(0.24 + smoothstep(-0.2, -0.75, nz) * 0.10, 0.16, 0.36);

      const baseOcclusion = smoothstep(0.0, 0.18, v);
      const chestFurPart =
        Math.exp(-Math.pow(nx / 0.12, 2)) *
        smoothstep(0.65, 0.95, nz) *
        smoothstep(-0.5, 0.35, ny) *
        0.04;
      const ao = 0.84 + 0.16 * baseOcclusion - chestFurPart;

      const idx = (py * width + px) * 4;
      writeBicolorGreyPixel(data, idx, c, slateW, slateDepth, strandVal, tickVal, ao, frostW);
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Pure snowy-white forelegs for Gilbert (both left and right arms are solid white with subtle hair AO).
 */
export function createGilbertForelegTexture(
  palette: CatCoatPalette,
  side: 'left' | 'right',
  size = 256,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const c = parseGilbertPalette(palette);

  for (let py = 0; py < size; py++) {
    const v = 1 - (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const phi = ((px + 0.5) / size) * Math.PI * 2;
      const nx = Math.sin(phi);
      const nz = Math.cos(phi);

      const strandVal = valueNoise3(nx * 58, v * 22, nz * 58);
      const tickVal = valueNoise3(nx * 105 + 1.9, v * 48, nz * 105 - 1.2);
      const innerFace = side === 'left' ? smoothstep(0.2, -0.8, nx) : smoothstep(-0.2, 0.8, nx);
      const legAo = (0.91 + 0.09 * smoothstep(0.0, 0.22, v)) * (1 - innerFace * 0.07);

      const idx = (py * size + px) * 4;
      writeBicolorGreyPixel(data, idx, c, 0, 0, strandVal, tickVal, legAo, 0);
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Folded seated hind legs for Gilbert: snowy white across outer hock, lower foot, and paw,
 * feathering softly to dark slate-grey only deep at the inner-rear thigh root tucked inside the dark rump.
 */
export function createGilbertHindLegTexture(
  palette: CatCoatPalette,
  side: 'left' | 'right',
  size = 256,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const c = parseGilbertPalette(palette);

  for (let py = 0; py < size; py++) {
    const v = 1 - (py + 0.5) / size; // 0 = upper thigh/calf inside torso, 1 = front paw tip
    for (let px = 0; px < size; px++) {
      const phi = ((px + 0.5) / size) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const strandVal = valueNoise3(cosP * 54, v * 26, sinP * 54);
      const tickVal = valueNoise3(cosP * 98 + 2.1, v * 52, sinP * 98 - 1.4);
      const n =
        (fbm3(cosP * 4.4 + 1.3, v * 4.8, sinP * 4.4 - 0.7) - 0.5) * 0.18 +
        (strandVal - 0.5) * 0.08;

      const rootSlateFade = smoothstep(0.18, 0.04, v + n * 0.15) * (side === 'right' ? 0.88 : 0.75);
      const footBottomShadow = 1 - smoothstep(0.45, 0.80, v) * smoothstep(-0.15, -0.85, sinP) * 0.13;
      const legAo = (0.91 + 0.09 * smoothstep(0.0, 0.28, v)) * footBottomShadow;

      const idx = (py * size + px) * 4;
      writeBicolorGreyPixel(data, idx, c, rootSlateFade, 0.34, strandVal, tickVal, legAo, 0.20);
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Generates Gilbert's solid-snowy paws, asymmetric slate-grey/white ears, and soft smoky-grey eyelid fur.
 */
export function createGilbertSolidFurTexture(
  palette: CatCoatPalette,
  tone: 'cream' | 'leftEar' | 'rightEar' | 'eyelidGrey',
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const c = parseGilbertPalette(palette);

  for (let py = 0; py < size; py++) {
    const v = 1 - (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      // CylinderGeometry UV convention: u=0 is +Z (front), u=0.25 is +X, u=0.5 is -Z (back)
      const phi = ((px + 0.5) / size) * Math.PI * 2;
      const nx = Math.sin(phi);
      const nz = Math.cos(phi);
      const ny = v * 2 - 1;

      const strandVal = valueNoise3(nx * 56, ny * 18, nz * 56);
      const tickVal = valueNoise3(nx * 96 + 2.1, ny * 46, nz * 96 - 1.4);
      const n =
        (fbm3(nx * 4.0 + 1.1, ny * 4.0, nz * 4.0 - 0.8) - 0.5) * 0.18 +
        (strandVal - 0.5) * 0.08;

      let slateW = 0;
      let slateDepth = 0.28;
      let frostW = 0.22;

      if (tone === 'rightEar') {
        // Right ear (-X): solid dark charcoal-slate grey outer back with subtle pale front rim hairs
        const frontInnerRim = smoothstep(0.35, 0.90, nz) * smoothstep(-0.3, 0.4, nx) * 0.35;
        slateW = clamp(0.98 - frontInnerRim, 0.55, 1.0);
        slateDepth = clamp(0.28 + smoothstep(0.65, 0.96, v) * 0.22, 0.22, 0.58);
      } else if (tone === 'leftEar') {
        // Left ear (+X): dark slate-grey upper back & tip with Gilbert's signature snowy-white lower-outer back-base patch!
        const outerWhitePatch =
          smoothstep(0.72, 0.36, v + n * 0.16) *
          smoothstep(-0.18, 0.42, nx + n * 0.16) *
          smoothstep(0.45, -0.25, nz + n * 0.16);
        const frontInnerRim = smoothstep(0.40, 0.92, nz) * smoothstep(0.2, -0.4, nx) * 0.35;
        slateW = clamp(0.98 - outerWhitePatch * 0.96 - frontInnerRim, 0.02, 1.0);
        slateDepth = clamp(0.28 + smoothstep(0.65, 0.96, v) * 0.22, 0.22, 0.58);
      } else if (tone === 'eyelidGrey') {
        // Soft medium-slate eyelid fur matching Gilbert's sleepy eyes (lighter near lid seam)
        slateW = clamp(0.62 - smoothstep(0.30, 0.02, v) * 0.18, 0.40, 0.68);
        slateDepth = 0.12;
        frostW = 0.34;
      }

      const idx = (py * size + px) * 4;
      writeBicolorGreyPixel(data, idx, c, slateW, slateDepth, strandVal, tickVal, 1.0, frostW);
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Generates Gilbert's solid dark charcoal-slate grey tail texture (no rings, slightly deeper tip).
 */
export function createGilbertTailTexture(palette: CatCoatPalette): THREE.CanvasTexture {
  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const data = img.data;
  const c = parseGilbertPalette(palette);

  for (let py = 0; py < height; py++) {
    const v = 1 - (py + 0.5) / height;

    for (let px = 0; px < width; px++) {
      const phi = ((px + 0.5) / width) * Math.PI * 2;
      const nx = Math.cos(phi);
      const nz = Math.sin(phi);

      const strandVal = valueNoise3(nx * 54, v * 28, nz * 54);
      const tickVal = valueNoise3(nx * 96 + 1.7, v * 62, nz * 96 - 1.3);
      const dorsalDark = smoothstep(-0.2, 0.8, nz) * 0.14;
      const tipDark = smoothstep(0.72, 0.95, v) * 0.22;
      const slateDepth = clamp(0.32 + dorsalDark + tipDark, 0.24, 0.72);
      const frostW = clamp(0.24 * (1 - tipDark * 0.8), 0.12, 0.28);

      const idx = (py * width + px) * 4;
      writeBicolorGreyPixel(data, idx, c, 1.0, slateDepth, strandVal, tickVal, 1.0, frostW);
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}


export const GILBERT_BUILD: CatBuildProfile = {
  torsoBodyScale: 0.79,
  torsoNeckScale: 0.92,
  torsoDepthScale: 0.85,
  headScale: 0.91,
  headPivotY: 0.932,
  headPivotZ: 0.118,
  cheekBoost: 0.095,
  earHeight: 0.272,
  earBaseTiltZ: 0.34,
  forelegRadiusScale: 0.8,
  forelegCurveZScale: 0.92,
  forelegX: 0.112,
  forelegZ: 0.222,
  frontPawRestY: 0.031,
  frontPawZ: 0.258,
  pawScale: 0.84,
  hindXScale: 0.8,
  hindZScale: 0.85,
  hindRadiusScale: 0.8,
  hindToeX: 0.148,
  hindToeY: 0.024,
  hindToeZ: 0.018,
  tailRadiusScale: 0.82,
  tailCurveScale: 0.87,
};

export const GILBERT_MATERIALS: CatMaterialProfile = {
  sheenTint: '#eef3fa',
  eyelidUndercoatShade: 0.94,
  eyelidRimColor: '#25272b',
  innerEarSheenColor: '#f4dce0',
  mouthCleftColor: '#6b5458',
  earHairColor: '#f5f6f7',
};

export const GILBERT_CAT_DEFINITION: CatDefinition = {
  id: 'gilbert',
  build: GILBERT_BUILD,
  materials: GILBERT_MATERIALS,
  createCoatTextures: (palette, coatW, coatH) => ({
    head: createGilbertHeadTexture(palette, coatW, coatH),
    torso: createGilbertTorsoTexture(palette, coatW, coatH),
    leftForeleg: createGilbertForelegTexture(palette, 'left', 256),
    rightForeleg: createGilbertForelegTexture(palette, 'right', 256),
    leftHindLeg: createGilbertHindLegTexture(palette, 'left', 256),
    rightHindLeg: createGilbertHindLegTexture(palette, 'right', 256),
    tail: createGilbertTailTexture(palette),
    creamFur: createGilbertSolidFurTexture(palette, 'cream'),
    leftEar: createGilbertSolidFurTexture(palette, 'leftEar'),
    rightEar: createGilbertSolidFurTexture(palette, 'rightEar'),
    eyelidFur: createGilbertSolidFurTexture(palette, 'eyelidGrey'),
  }),
};
