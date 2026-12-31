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
import type {
  CatBuildProfile,
  CatDefinition,
  CatMaterialProfile,
} from './types';

/**
 * Rich multi-tone ginger mackerel tabby palette derived across all 9 reference photos of Yumi:
 * Creamy-ivory chin/muzzle & belly, warm pale apricot-buff chest/paws/tail rings,
 * sunlit golden-marmalade agouti flanks, warm honey-ginger midtones, and deep burnt-cinnamon/russet
 * tabby stripes & dorsal spine band.
 */
interface ParsedYumiPalette {
  cream: Rgb;
  creamShadow: Rgb;
  apricotPale: Rgb;
  apricotLight: Rgb;
  gingerMid: Rgb;
  gingerWarm: Rgb;
  gingerDeep: Rgb;
  russetCore: Rgb;
  russetDeep: Rgb;
}

function parseYumiPalette(palette: CatCoatPalette): ParsedYumiPalette {
  return {
    cream: hexToRgb(palette.cream),
    creamShadow: hexToRgb(palette.creamShadow),
    apricotPale: hexToRgb('#eed0a6'),
    apricotLight: hexToRgb(palette.charcoalHighlight),
    gingerMid: hexToRgb('#e3903d'),
    gingerWarm: hexToRgb('#d27627'),
    gingerDeep: hexToRgb(palette.gingerDeep),
    russetCore: hexToRgb(palette.charcoal),
    russetDeep: hexToRgb(palette.charcoalDeep),
  };
}

/**
 * Writes multi-tone orange mackerel tabby domestic shorthair fur directly into ImageData:
 * - Creamy-ivory muzzle/chin & soft pale-apricot belly/chest/paws
 * - Luminous golden-marmalade agouti fur with bright sunlit apricot tips & warm honey roots
 * - Rich burnt-cinnamon / russet tabby markings with banded hair ticking (never flat painted ink)
 */
function writeGingerTabbyPixel(
  data: Uint8ClampedArray,
  idx: number,
  c: ParsedYumiPalette,
  creamWeight: number,
  paleApricotWeight: number,
  stripeStrength: number,
  russetDepth: number,
  strandVal: number,
  tickVal: number,
  ao: number,
  extraTintRgb?: Rgb,
  extraTintWeight = 0,
): void {
  const hairMod = (strandVal - 0.5) * 0.56 + (tickVal - 0.5) * 0.44;

  // 1. Base golden-marmalade agouti ginger coat
  const rootDark = smoothstep(0.50, 0.14, strandVal);
  const tipHighlight = smoothstep(0.50, 0.90, strandVal * 0.58 + tickVal * 0.42);
  const midMix = clamp(0.42 + (tickVal - 0.5) * 0.44, 0, 1);

  let gr = c.gingerWarm.r + (c.gingerMid.r - c.gingerWarm.r) * midMix;
  let gg = c.gingerWarm.g + (c.gingerMid.g - c.gingerWarm.g) * midMix;
  let gb = c.gingerWarm.b + (c.gingerMid.b - c.gingerWarm.b) * midMix;

  // Bright sunlit apricot guard-hair tips
  gr += (c.apricotLight.r - gr) * tipHighlight * 0.56;
  gg += (c.apricotLight.g - gg) * tipHighlight * 0.56;
  gb += (c.apricotLight.b - gb) * tipHighlight * 0.56;

  // Deeper warm honey undercoat roots
  gr += (c.gingerDeep.r - gr) * rootDark * 0.34;
  gg += (c.gingerDeep.g - gg) * rootDark * 0.34;
  gb += (c.gingerDeep.b - gb) * rootDark * 0.34;

  // 2. Warm pale apricot-buff lightening (lower flanks, chest bib, paws, cheek bands, light tail rings)
  if (paleApricotWeight > 0.001) {
    const pawMix = clamp(0.24 + hairMod * 0.34, 0, 1);
    const pr = c.apricotPale.r + (c.creamShadow.r - c.apricotPale.r) * pawMix;
    const pg = c.apricotPale.g + (c.creamShadow.g - c.apricotPale.g) * pawMix;
    const pb = c.apricotPale.b + (c.creamShadow.b - c.apricotPale.b) * pawMix;
    const pw = clamp(paleApricotWeight, 0, 1);
    gr += (pr - gr) * pw;
    gg += (pg - gg) * pw;
    gb += (pb - gb) * pw;
  }

  // 3. Rich burnt-orange / russet-cinnamon mackerel tabby stripes & dorsal spine richness
  if (stripeStrength > 0.001 || russetDepth > 0.001) {
    const coreMix = clamp(russetDepth * 0.72 + (1 - strandVal) * 0.28, 0, 1);
    let sr = c.gingerDeep.r + (c.russetCore.r - c.gingerDeep.r) * coreMix;
    let sg = c.gingerDeep.g + (c.russetCore.g - c.gingerDeep.g) * coreMix;
    let sb = c.gingerDeep.b + (c.russetCore.b - c.gingerDeep.b) * coreMix;

    if (russetDepth > 0.45) {
      const deepT = clamp((russetDepth - 0.45) * 1.1, 0, 0.58);
      sr += (c.russetDeep.r - sr) * deepT;
      sg += (c.russetDeep.g - sg) * deepT;
      sb += (c.russetDeep.b - sb) * deepT;
    }

    // Subtle banded golden agouti ticking inside stripes so they look like real fur
    const stripeTick = smoothstep(0.62, 0.94, tickVal) * 0.22;
    sr += (c.gingerMid.r - sr) * stripeTick;
    sg += (c.gingerMid.g - sg) * stripeTick;
    sb += (c.gingerMid.b - sb) * stripeTick;

    const sw = clamp(stripeStrength + (tickVal - 0.5) * 0.12, 0, 0.95);
    gr += (sr - gr) * sw;
    gg += (sg - gg) * sw;
    gb += (sb - gb) * sw;
  }

  // 4. Creamy-ivory fur (chin, whisker pads, upper lip, bright inner-eye rims, soft belly center)
  let r = gr;
  let g = gg;
  let b = gb;
  if (creamWeight > 0.001) {
    const creamMix = clamp(0.14 + hairMod * 0.34, 0, 1);
    const cr = c.cream.r + (c.creamShadow.r - c.cream.r) * creamMix;
    const cg = c.cream.g + (c.creamShadow.g - c.cream.g) * creamMix;
    const cb = c.cream.b + (c.creamShadow.b - c.cream.b) * creamMix;
    const cw = clamp(creamWeight, 0, 1);
    r += (cr - r) * cw;
    g += (cg - g) * cw;
    b += (cb - b) * cw;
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
 * Yumi's warm orange mackerel tabby head texture (9 reference photos):
 * - Warm golden-orange nose bridge (NO white forehead blaze) flanked by pale cream-apricot eye spectacles
 * - Crisp creamy-ivory whisker pads & chin (Photos 2, 4, 5, 9) stopping cleanly before rear nape
 * - Classic bold ginger tabby forehead "M" + 5 parallel russet-orange crown stripes fanning over the occiput
 * - Twin sweeping russet-orange cheek "mascara" stripes separated by luminous pale cream-apricot cheek bands
 * - Seamless warm ginger occiput & dorsal nape stripes flowing into the torso spine (zero white neck ring!)
 */
function createYumiHeadTexture(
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
  const c = parseYumiPalette(palette);
  const noseBlushRgb = hexToRgb('#e9a9a2');
  const paleEyeRimRgb = hexToRgb('#f5e5cf');
  const follicleRgb = hexToRgb('#c9a684');

  for (let py = 0; py < height; py++) {
    const theta = ((py + 0.5) / height) * Math.PI;
    const sinT = Math.sin(theta);
    const ny = Math.cos(theta);

    for (let px = 0; px < width; px++) {
      const phi = ((px + 0.5) / width) * Math.PI * 2;
      const nx = -Math.cos(phi) * sinT;
      const nz = Math.sin(phi) * sinT;
      const absX = Math.abs(nx);

      // Radial facial fur flow radiating smoothly outward & back from nose bridge
      const faceRad = Math.hypot(nx, ny + 0.14);
      const faceAng = Math.atan2(ny + 0.14, nx);
      const ux = Math.cos(faceAng);
      const uy = Math.sin(faceAng);

      const strandFront = valueNoise3(ux * 38 + nx * 18, uy * 38 + ny * 18, faceRad * 14 + nz * 12);
      const strandBack = valueNoise3(nx * 74, ny * 26, nz * 74);
      const frontBlend = smoothstep(-0.15, 0.45, nz);
      const strandVal = strandBack + (strandFront - strandBack) * frontBlend;
      const tickVal = valueNoise3(nx * 124 + 3.4, ny * 68 - 1.9, nz * 124 + 2.2);

      const macroNoise = (fbm3(nx * 5.4 + 2.1, ny * 5.4 - 1.3, nz * 5.4 + 0.7) - 0.5) * 0.18;
      const hairFeather = (strandVal - 0.5) * 0.085 + (tickVal - 0.5) * 0.032;
      const n = macroNoise + hairFeather;

      // 1. Creamy-ivory whisker pads & chin (Photos 2, 5, 9) — strictly keeping nose bridge warm ginger!
      const whiskerPadDist = Math.hypot((absX - 0.15) * 1.05, (ny + 0.27) * 1.25);
      const whiskerPadMask =
        smoothstep(0.24, 0.07, whiskerPadDist + n * 0.16) *
        smoothstep(0.62, 0.88, nz + n * 0.14) *
        smoothstep(-0.12, -0.22, ny - n * 0.10);

      const centerLipMask =
        Math.exp(-Math.pow(nx / 0.14, 2)) *
        smoothstep(-0.17, -0.25, ny - n * 0.08) *
        smoothstep(-0.56, -0.32, ny + n * 0.10) *
        smoothstep(0.68, 0.90, nz);

      // Clean creamy-white chin stopping smoothly ahead of rear nape (zero white rear neck strap!)
      const chinMask =
        smoothstep(-0.24, -0.40, ny - n * 0.16) *
        smoothstep(-0.18, 0.28, nz + n * 0.18) *
        smoothstep(0.66, 0.28, absX - n * 0.14);

      const creamMask = clamp(Math.max(whiskerPadMask, centerLipMask, chinMask), 0, 1);

      // 2. Luminous pale cream-apricot facial accents:
      //    - Soft eye spectacles & bright pale vertical edges flanking the ginger nose bridge
      //    - Pale cream-apricot cheek bands glowing between the russet mascara stripes
      //    - Soft pale lower jaw blending seamlessly into the apricot-cream front chest
      const eyeSpectacle =
        Math.exp(-Math.pow((absX - 0.36) / 0.12, 2)) *
        Math.exp(-Math.pow((ny - 0.04) / 0.105, 2)) *
        smoothstep(0.64, 0.90, nz);

      const innerEyeBridgeHalo =
        Math.exp(-Math.pow((absX - 0.17) / 0.068, 2)) *
        Math.exp(-Math.pow((ny + 0.03) / 0.13, 2)) *
        smoothstep(0.76, 0.94, nz);

      const cheekLightBand =
        smoothstep(0.20, 0.44, absX) *
        smoothstep(0.84, 0.48, absX) *
        smoothstep(-0.32, -0.08, ny) *
        smoothstep(0.14, -0.04, ny) *
        smoothstep(0.02, 0.56, nz) *
        0.58;

      const lowerThroatPale =
        smoothstep(-0.22, -0.52, ny - n * 0.14) *
        smoothstep(-0.22, 0.22, nz + n * 0.18) *
        0.72;

      const paleApricotW = clamp(
        Math.max(eyeSpectacle * 0.78, innerEyeBridgeHalo * 0.72, cheekLightBand, lowerThroatPale) *
          (1 - creamMask * 0.85),
        0,
        0.88,
      );

      // 3. Classic Ginger Tabby Forehead "M" + 5 Crown Stripes + Cheek Mascara Lines (Photos 2, 7, 8, 9)
      const warp = (fbm3(nx * 6.8 + 1.1, ny * 6.8 - 0.8, nz * 6.8 + 1.9) - 0.5) * 0.11;

      // Center forehead furrow + twin arching "M" legs rising from inner brow corners
      const foreheadZone =
        smoothstep(0.08, 0.30, ny) *
        smoothstep(-0.10, 0.48, nz) *
        smoothstep(0.62, 0.14, absX);

      const mCenter =
        Math.exp(-Math.pow((nx + warp * 0.35) / 0.036, 2)) *
        smoothstep(0.08, 0.24, ny) *
        smoothstep(0.62, 0.36, ny) *
        smoothstep(0.55, 0.86, nz);

      // Inner M arches curving slightly outward as they rise from the inner eye corners
      const innerArchX = 0.115 + smoothstep(0.12, 0.48, ny) * 0.055;
      const mInner =
        Math.exp(-Math.pow((absX - innerArchX + warp * 0.45) / 0.038, 2)) *
        smoothstep(0.07, 0.22, ny) *
        smoothstep(0.76, 0.42, ny) *
        smoothstep(0.45, 0.82, nz);

      // Outer M flames curving up above outer eye corners toward ear bases
      const outerArchX = 0.255 + smoothstep(0.14, 0.52, ny) * 0.075;
      const mOuter =
        Math.exp(-Math.pow((absX - outerArchX + warp * 0.50) / 0.044, 2)) *
        smoothstep(0.12, 0.26, ny) *
        smoothstep(0.72, 0.40, ny) *
        smoothstep(0.30, 0.76, nz);

      // Fine warm ginger nose-bridge center warmth (slightly deeper cinnamon along bridge centerline)
      const noseBridgeWarmth =
        Math.exp(-Math.pow(nx / 0.088, 2)) *
        smoothstep(-0.17, -0.02, ny) *
        smoothstep(0.18, 0.02, ny) *
        smoothstep(0.80, 0.96, nz) *
        0.38;

      // 5 organic parallel dorsal crown & occiput stripes (Aerial Photo 7!) flowing seamlessly into torso nape
      const scalpZone =
        smoothstep(-0.68, -0.18, ny) *
        smoothstep(0.76, 0.24, nz) *
        smoothstep(0.68, 0.24, absX);
      const scalpFan = 1 + smoothstep(0.65, -0.35, ny) * 0.24;
      const scalpWarp =
        (fbm3(nx * 7.4 + 1.4, ny * 4.8 - 0.9, nz * 7.4 + 2.1) - 0.5) * 0.075 +
        (strandVal - 0.5) * 0.018;
      const sx = (nx + scalpWarp) / scalpFan;
      const sCenter = Math.exp(-Math.pow(sx / 0.048, 2));
      const sInner = Math.exp(-Math.pow((Math.abs(sx) - 0.145) / 0.042, 2));
      const sOuter = Math.exp(-Math.pow((Math.abs(sx) - 0.295) / 0.046, 2)) * 0.82;
      const stripeBreakup = 0.72 + 0.28 * fbm3(nx * 14.0, ny * 9.0, nz * 14.0);
      const crownStripes = clamp(Math.max(sCenter, sInner, sOuter) * stripeBreakup * scalpZone, 0, 1);

      // Twin sweeping cheek "mascara" lines extending backward from outer eye corners (Photos 2, 8, 9)
      const cheekZone =
        smoothstep(0.26, 0.44, absX) *
        smoothstep(-0.30, -0.08, ny) *
        (1 - smoothstep(0.14, 0.34, ny)) *
        smoothstep(-0.30, 0.24, nz);
      const mascara1 =
        Math.exp(-Math.pow((ny - (0.015 - (absX - 0.36) * 0.22) + warp * 0.32) / 0.036, 2)) *
        cheekZone;
      const mascara2 =
        Math.exp(-Math.pow((ny - (-0.11 - (absX - 0.36) * 0.16) + warp * 0.32) / 0.038, 2)) *
        cheekZone;
      const cheekLowerArc =
        Math.exp(-Math.pow((ny + 0.235 + warp * 0.32) / 0.048, 2)) *
        smoothstep(0.30, 0.56, absX) *
        smoothstep(-0.26, 0.38, nz) *
        0.72;

      const rawStripe = Math.max(
        mCenter * 0.84,
        mInner * 0.82,
        mOuter * 0.74,
        crownStripes * 0.78,
        mascara1 * 0.82,
        mascara2 * 0.76,
        cheekLowerArc,
        noseBridgeWarmth,
      );

      // Keep stripes cleanly attenuated inside creamy-white whisker pads & chin
      const stripeStrength = clamp(
        (rawStripe + foreheadZone * 0.08) * (1 - creamMask * 0.94),
        0,
        0.90,
      );
      const russetDepth = clamp(
        0.22 +
          crownStripes * 0.42 +
          Math.max(mCenter, mInner, mascara1) * 0.34 +
          smoothstep(0.15, -0.55, nz) * 0.18,
        0.10,
        0.78,
      );

      // Soft warm nose-bridge blush just above pink nose leather
      const noseBridgeGlow =
        Math.exp(-Math.pow(nx / 0.072, 2)) *
        Math.exp(-Math.pow((ny + 0.14) / 0.058, 2)) *
        smoothstep(0.86, 0.97, nz);

      // Subtle whisker pad follicle dots on the creamy-white muzzle
      let follicle = 0;
      if (nz > 0.75 && ny < -0.15 && ny > -0.39 && absX > 0.14 && absX < 0.35) {
        for (let r = 0; r < 3; r++) {
          for (let col = 0; col < 2; col++) {
            const fx = 0.20 + col * 0.065;
            const fy = -0.22 - r * 0.046;
            const d = Math.hypot(absX - fx, ny - fy);
            follicle = Math.max(follicle, 1 - smoothstep(0.009, 0.021, d));
          }
        }
      }

      const mouthCleft =
        Math.exp(-Math.pow(nx / 0.017, 2)) *
        smoothstep(-0.20, -0.25, ny) *
        smoothstep(-0.36, -0.29, ny) *
        smoothstep(0.85, 0.94, nz);
      const ao = 1.0 - mouthCleft * 0.28;

      let extraRgb = paleEyeRimRgb;
      let extraWeight = eyeSpectacle * 0.26 * (1 - stripeStrength * 0.75);
      if (noseBridgeGlow * 0.30 > extraWeight) {
        extraRgb = noseBlushRgb;
        extraWeight = noseBridgeGlow * 0.30;
      }
      if (follicle * 0.22 * creamMask > extraWeight) {
        extraRgb = follicleRgb;
        extraWeight = follicle * 0.22 * creamMask;
      }

      const idx = (py * width + px) * 4;
      writeGingerTabbyPixel(
        data,
        idx,
        c,
        creamMask,
        paleApricotW * (1 - stripeStrength * 0.72),
        stripeStrength,
        russetDepth,
        strandVal,
        tickVal,
        ao,
        extraRgb,
        extraWeight,
      );
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Yumi's warm orange mackerel tabby torso texture (Photos 1, 2, 3, 4, 6, 7):
 * - Dorsal spine (-Z): Continuous rich burnt-cinnamon/russet spine stripe from nape to tail base (Photos 3 & 7)
 * - Upper nape: Echoes the flanking crown stripes softly so the head-to-torso nape is 100% seamless
 * - Flanks (+X & -X): Broken mackerel tabby vertical/ribbed stripes curving down from the dorsal spine
 *   across warm golden-marmalade flanks, lightening organically into creamy-apricot outer haunches & lower belly
 * - Front chest (+Z): Soft warm pale cream-apricot chest bib with two subtle broken tabby necklace rings
 *   and continuous warm ginger tabby shoulder transitions across both foreleg exits
 */
function createYumiTorsoTexture(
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
  const c = parseYumiPalette(palette);

  for (let py = 0; py < height; py++) {
    const v = 1 - (py + 0.5) / height;
    const ny = v * 2 - 1; // [-1 bottom/rump, +1 top/neck]

    for (let px = 0; px < width; px++) {
      const phi = ((px + 0.5) / width) * Math.PI * 2;
      const nx = Math.sin(phi);
      const nz = Math.cos(phi);
      const absX = Math.abs(nx);

      const strandVal = valueNoise3(nx * 96, ny * 22 + nz * 12, nz * 96);
      const tickVal = valueNoise3(nx * 148 + 4.1, ny * 54 - 2.7, nz * 148 + 1.3);
      const macroNoise = (fbm3(nx * 4.6 + 4.2, ny * 4.6 + 1.5, nz * 4.6 - 2.3) - 0.5) * 0.20;
      const hairFeather = (strandVal - 0.5) * 0.088 + (tickVal - 0.5) * 0.032;
      const n = macroNoise + hairFeather;

      // 1. Soft creamy-ivory inner belly & warm pale cream-apricot chest bib (+Z, never wrapping behind nape!)
      const frontCenterChest =
        smoothstep(0.42, 0.78, nz + n * 0.26) * smoothstep(0.76, 0.16, absX);
      const lowerBellyCream =
        smoothstep(0.18, 0.64, nz + n * 0.26) *
        smoothstep(-0.08, -0.58, ny + n * 0.22) *
        smoothstep(0.68, 0.18, absX);
      const throatCreamCenter =
        smoothstep(0.58, 0.86, nz + n * 0.22) *
        smoothstep(0.32, 0.76, ny + n * 0.20) *
        smoothstep(0.42, 0.10, absX);

      // Keep outer pectoral shoulders warm ginger so foreleg sleeves merge seamlessly!
      const shoulderGingerBridge =
        smoothstep(0.36, 0.68, absX) * smoothstep(-0.32, 0.44, ny) * smoothstep(0.86, 0.22, nz);

      const creamMask = clamp(
        Math.max(lowerBellyCream * 0.76, throatCreamCenter * 0.62) * (1 - shoulderGingerBridge * 0.85),
        0,
        0.82,
      );

      // Pale golden-apricot lightening on chest bib and outer lower haunches (Photos 1, 6, 7)
      const outerHaunchLight =
        smoothstep(0.34, 0.82, absX) *
        smoothstep(0.08, -0.56, ny + n * 0.22) *
        smoothstep(-0.68, 0.35, nz + n * 0.20) *
        0.56;
      const paleApricotW = clamp(
        Math.max(frontCenterChest * 0.78, outerHaunchLight) * (1 - shoulderGingerBridge * 0.52),
        0,
        0.86,
      );

      // 2. Signature rich burnt-cinnamon / russet dorsal spine stripe (Photos 3 & 7!)
      const warpX = (fbm3(nx * 4.8 + 1.3, ny * 4.8 - 2.1, nz * 4.8 + 0.9) - 0.5) * 0.95;
      const warpY = (fbm3(nx * 5.2 - 3.4, ny * 5.2 + 1.7, nz * 5.2 - 2.2) - 0.5) * 0.95;

      const spineWidth = 0.175 + smoothstep(0.45, -0.55, ny) * 0.075;
      const dorsalSpineBand =
        Math.exp(-Math.pow((nx + warpX * 0.06) / spineWidth, 2)) *
        smoothstep(-0.22, -0.78, nz + n * 0.18);

      // Echo Yumi's 5 dorsal scalp stripes smoothly down the upper torso nape for a 100% seamless neck blend
      const napeStripeZone = smoothstep(0.32, 0.88, ny) * smoothstep(-0.20, -0.78, nz);
      const napeSx = nx / 1.24 + warpX * 0.035;
      const nsCenter = Math.exp(-Math.pow(napeSx / 0.052, 2));
      const nsInner = Math.exp(-Math.pow((Math.abs(napeSx) - 0.145) / 0.048, 2));
      const nsOuter = Math.exp(-Math.pow((Math.abs(napeSx) - 0.295) / 0.054, 2)) * 0.78;
      const napeEcho = clamp(Math.max(nsCenter, nsInner, nsOuter) * napeStripeZone, 0, 1);

      // 3. Organic broken mackerel tabby flank stripes (6-7 refined ribs curving off the spine, Photos 2, 3, 6)
      const flankZone = smoothstep(0.14, 0.44, absX) * smoothstep(0.76, -0.68, nz + n * 0.18);
      const ribPhase = ny * 26.0 - nz * 6.5 - absX * 2.4 + warpX * 2.0 + warpY * 1.4;
      const mackerelBreak = smoothstep(0.20, 0.74, fbm3(nx * 8.2 + warpX, ny * 7.2 + warpY, nz * 8.2));
      const mackerelRibs =
        smoothstep(0.26, 0.86, Math.sin(ribPhase)) * (0.56 + 0.44 * mackerelBreak) * flankZone;

      // Soft warm broken tabby necklace rings across the upper front chest (Photo 4!)
      const necklaceZone =
        smoothstep(0.40, 0.85, nz) *
        smoothstep(0.05, 0.48, ny) *
        smoothstep(0.74, 0.42, ny);
      const neckArcY = ny + absX * absX * 0.22;
      const necklace1 = Math.exp(-Math.pow((neckArcY - 0.34 + warpY * 0.03) / 0.042, 2));
      const necklace2 = Math.exp(-Math.pow((neckArcY - 0.19 + warpY * 0.03) / 0.045, 2)) * 0.78;
      const necklaceBreak = 0.52 + 0.48 * smoothstep(0.28, 0.72, fbm3(nx * 10, ny * 10, nz * 10));
      const chestNecklace = Math.max(necklace1, necklace2) * necklaceZone * necklaceBreak * 0.56;

      // Delicate warm ginger belly freckles along lower-front flanks (Photos 4 & 6)
      const bellySpotZone =
        smoothstep(0.22, 0.76, nz) *
        smoothstep(0.02, -0.58, ny) *
        smoothstep(0.12, 0.52, absX);
      const spotNoise = valueNoise3(nx * 16 + 2.3, ny * 14 - 1.1, nz * 16 + 4.7);
      const bellySpots = smoothstep(0.68, 0.86, spotNoise) * bellySpotZone * 0.44;

      const stripeStrength = clamp(
        Math.max(
          dorsalSpineBand * 0.74,
          napeEcho * 0.68,
          mackerelRibs * 0.66,
          chestNecklace,
          bellySpots,
        ) *
          (1 - creamMask * 0.75),
        0,
        0.84,
      );

      const russetDepth = clamp(
        0.16 + dorsalSpineBand * 0.44 + mackerelRibs * 0.22 + smoothstep(0.1, -0.8, nz) * 0.12,
        0.10,
        0.66,
      );

      const baseOcclusion = smoothstep(0.0, 0.18, v);
      const chestFurPart =
        Math.exp(-Math.pow(nx / 0.12, 2)) *
        smoothstep(0.65, 0.95, nz) *
        smoothstep(-0.5, 0.35, ny) *
        0.04;
      const ao = 0.83 + 0.17 * baseOcclusion - chestFurPart;

      const idx = (py * width + px) * 4;
      writeGingerTabbyPixel(
        data,
        idx,
        c,
        creamMask,
        paleApricotW * (1 - stripeStrength * 0.65),
        stripeStrength,
        russetDepth,
        strandVal,
        tickVal,
        ao,
      );
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Generates Yumi's warm orange mackerel tabby forelegs (Photos 1, 4, 6, 8):
 * Warm golden-apricot arms encircled by crisp horizontal russet-orange tabby bracelets,
 * lighter creamy-apricot inner leg faces, feathering smoothly into pale cream-apricot wrists & paws.
 */
function createYumiForelegTexture(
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
  const c = parseYumiPalette(palette);

  for (let py = 0; py < size; py++) {
    const v = 1 - (py + 0.5) / size; // 0 = wrist, 1 = shoulder
    for (let px = 0; px < size; px++) {
      const phi = ((px + 0.5) / size) * Math.PI * 2;
      const nx = Math.sin(phi);
      const nz = Math.cos(phi);

      const strandVal = valueNoise3(nx * 58, v * 22, nz * 58);
      const tickVal = valueNoise3(nx * 105 + 1.9, v * 48, nz * 105 - 1.2);
      const n =
        (fbm3(nx * 4.2 + 1.1, v * 4.5, nz * 4.2 - 0.8) - 0.5) * 0.20 +
        (strandVal - 0.5) * 0.08;

      const innerFace = side === 'left' ? smoothstep(0.15, -0.82, nx) : smoothstep(-0.15, 0.82, nx);
      const wristFade = smoothstep(0.28, 0.04, v + n * 0.14);
      const paleApricotW = clamp(Math.max(wristFade * 0.78, innerFace * 0.48), 0, 0.82);
      const creamW = clamp(wristFade * 0.05, 0, 0.06);

      // 3-4 crisp horizontal ginger tabby bracelet stripes wrapping front & outer arm (Photos 4 & 6)
      const bandZone = smoothstep(0.12, 0.28, v + n * 0.12) * (1 - innerFace * 0.58);
      const bandWave = Math.sin(v * 40.0 + nz * 2.4 + n * 3.4);
      const bracelet = smoothstep(0.20, 0.82, bandWave) * bandZone;

      const stripeStrength = clamp(bracelet * 0.68, 0, 0.74);
      const russetDepth = clamp(0.18 + bracelet * 0.30 + smoothstep(0.55, 0.98, v) * 0.12, 0.14, 0.58);
      const legAo = (0.90 + 0.10 * smoothstep(0.0, 0.22, v)) * (1 - innerFace * 0.07);

      const idx = (py * size + px) * 4;
      writeGingerTabbyPixel(
        data,
        idx,
        c,
        creamW,
        paleApricotW * (1 - stripeStrength * 0.68),
        stripeStrength,
        russetDepth,
        strandVal,
        tickVal,
        legAo,
      );
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Generates Yumi's folded seated hind legs (Photos 1, 2, 3, 6):
 * Warm golden-orange tabby coat wrapping 360° around the upper thigh & rear hock (v < 0.54)
 * so strong rear rim light never reveals a pale crescent, lightening smoothly into pale cream-apricot paws.
 */
function createYumiHindLegTexture(
  palette: CatCoatPalette,
  _side: 'left' | 'right',
  size = 256,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const c = parseYumiPalette(palette);

  for (let py = 0; py < size; py++) {
    const v = 1 - (py + 0.5) / size; // 0 = upper thigh root inside body, 1 = front paw tip
    for (let px = 0; px < size; px++) {
      const phi = ((px + 0.5) / size) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const strandVal = valueNoise3(cosP * 54, v * 26, sinP * 54);
      const tickVal = valueNoise3(cosP * 98 + 2.1, v * 52, sinP * 98 - 1.4);
      const n =
        (fbm3(cosP * 4.4 + 1.3, v * 4.8, sinP * 4.4 - 0.7) - 0.5) * 0.20 +
        (strandVal - 0.5) * 0.08;

      // Full 360° ginger wrap over upper thigh & rear hock (v < 0.56), fading softly to warm golden-apricot paws
      const pawFade = smoothstep(0.54, 0.90, v + n * 0.16);
      const paleApricotW = clamp(pawFade * 0.78, 0, 0.80);
      const creamW = clamp(smoothstep(0.80, 0.98, v + n * 0.12) * 0.06, 0, 0.08);

      const bandZone = smoothstep(0.68, 0.26, v + n * 0.14);
      const bar = smoothstep(0.14, 0.78, Math.sin(v * 28.0 + sinP * 2.5 + n * 3.4));
      const stripeStrength = clamp(bar * bandZone * 0.62, 0, 0.68);
      const russetDepth = clamp(0.20 + bandZone * 0.20 + bar * 0.20, 0.14, 0.56);

      const footBottomShadow = 1 - smoothstep(0.45, 0.80, v) * smoothstep(-0.15, -0.85, sinP) * 0.14;
      const legAo = (0.90 + 0.10 * smoothstep(0.0, 0.28, v)) * footBottomShadow;

      const idx = (py * size + px) * 4;
      writeGingerTabbyPixel(
        data,
        idx,
        c,
        creamW,
        paleApricotW * (1 - stripeStrength * 0.65),
        stripeStrength,
        russetDepth,
        strandVal,
        tickVal,
        legAo,
      );
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Generates Yumi's pale cream-apricot paws, warm ginger-orange ears with deeper russet rims,
 * and soft pale cream-apricot eyelid fur (Photos 5, 7, 8, 9).
 */
function createYumiSolidFurTexture(
  palette: CatCoatPalette,
  tone: 'pawCream' | 'leftEar' | 'rightEar' | 'eyelidApricot',
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const c = parseYumiPalette(palette);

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

      let creamW = 0;
      let paleApricotW = 0;
      let stripeStrength = 0;
      let russetDepth = 0.20;

      if (tone === 'pawCream') {
        // Warm golden-apricot / buff paws matching Yumi's wrists seamlessly (Photos 2, 4, 6, 8)
        paleApricotW = 0.56;
        creamW = 0.0;
      } else if (tone === 'leftEar' || tone === 'rightEar') {
        // Warm golden-marmalade ear backs with slightly deeper russet outer rim/tip & paler front edge
        const tipShade = smoothstep(0.66, 0.96, v + n * 0.14);
        const outerEdge = smoothstep(0.58, 0.94, Math.abs(nx)) * smoothstep(0.20, 0.86, v);
        const frontInnerRim = smoothstep(0.35, 0.90, nz) * smoothstep(0.55, 0.05, v);
        paleApricotW = clamp(frontInnerRim * 0.58 + (1 - v) * 0.12, 0, 0.62);
        stripeStrength = clamp(Math.max(tipShade * 0.48, outerEdge * 0.32), 0, 0.54);
        russetDepth = clamp(0.22 + tipShade * 0.32 + outerEdge * 0.16, 0.18, 0.60);
      } else if (tone === 'eyelidApricot') {
        // Soft warm golden-apricot eyelids blending organically into Yumi's face (Photos 7 & 8)
        paleApricotW = clamp(0.58 + smoothstep(0.32, 0.02, v) * 0.16, 0.50, 0.76);
        creamW = clamp(0.05 + smoothstep(0.28, 0.02, v) * 0.08, 0.04, 0.14);
        stripeStrength = 0.06;
      }

      const idx = (py * size + px) * 4;
      writeGingerTabbyPixel(
        data,
        idx,
        c,
        creamW,
        paleApricotW,
        stripeStrength,
        russetDepth,
        strandVal,
        tickVal,
        1.0,
      );
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Generates Yumi's signature boldly ringed ginger & pale cream-apricot tail (Photos 1, 2, 3, 4):
 * Crisp alternating rich russet-orange bands and warm creamy-apricot rings along the entire tail,
 * with a slightly deeper dorsal spine ridge near the base and a warm russet tip tuft.
 */
function createYumiTailTexture(palette: CatCoatPalette): THREE.CanvasTexture {
  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const data = img.data;
  const c = parseYumiPalette(palette);

  for (let py = 0; py < height; py++) {
    const v = 1 - (py + 0.5) / height; // 0 = base, 1 = tip

    for (let px = 0; px < width; px++) {
      const phi = ((px + 0.5) / width) * Math.PI * 2;
      const nx = Math.cos(phi);
      const nz = Math.sin(phi);

      const strandVal = valueNoise3(nx * 54, v * 28, nz * 54);
      const tickVal = valueNoise3(nx * 96 + 1.7, v * 62, nz * 96 - 1.3);
      const edgeNoise =
        (fbm3(nx * 3.8 + 3.1, v * 7.2, nz * 3.8 - 1.7) - 0.5) * 0.16 + (strandVal - 0.5) * 0.06;

      // ~7 authentic alternating warm ginger-orange & pale golden-apricot bands (Photos 1, 2, 3, 4)
      const ringWave = Math.sin(v * 42.0 + edgeNoise * 5.2);
      const darkBand = smoothstep(-0.24, 0.62, ringWave);
      const lightBand = 1 - darkBand;

      const baseSpineCarry = smoothstep(0.26, 0.02, v) * smoothstep(-0.15, 0.78, nz) * 0.52;
      const tipRussetTuft = smoothstep(0.92, 0.99, v) * 0.58;

      const stripeStrength = clamp(
        Math.max(darkBand * 0.64, baseSpineCarry, tipRussetTuft),
        0,
        0.74,
      );
      const paleApricotW = clamp(
        lightBand * (0.64 + smoothstep(0.25, 0.85, v) * 0.16) * (1 - baseSpineCarry * 0.85) * (1 - tipRussetTuft),
        0,
        0.82,
      );
      const creamW = clamp(lightBand * smoothstep(0.40, 0.88, v) * 0.08 * (1 - tipRussetTuft), 0, 0.10);
      const russetDepth = clamp(0.16 + darkBand * 0.28 + baseSpineCarry * 0.22 + tipRussetTuft * 0.24, 0.14, 0.52);

      const idx = (py * width + px) * 4;
      writeGingerTabbyPixel(
        data,
        idx,
        c,
        creamW,
        paleApricotW,
        stripeStrength,
        russetDepth,
        strandVal,
        tickVal,
        1.0,
      );
    }
  }

  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, THREE.SRGBColorSpace);
}

/**
 * Medium domestic shorthair build profile positioned cleanly between Gilbert (sleek 0.79)
 * and Candy (stout plush 1.0), matching Yumi's proportions across all 9 reference photos.
 */
const YUMI_BUILD: CatBuildProfile = {
  torsoBodyScale: 0.90,
  torsoNeckScale: 0.96,
  torsoDepthScale: 0.93,
  headScale: 0.96,
  headPivotY: 0.934,
  headPivotZ: 0.114,
  cheekBoost: 0.105,
  earHeight: 0.268,
  earBaseTiltZ: 0.36,
  forelegRadiusScale: 0.90,
  forelegCurveZScale: 0.96,
  forelegX: 0.128,
  forelegZ: 0.252,
  frontPawRestY: 0.0335,
  frontPawZ: 0.292,
  pawScale: 0.92,
  hindXScale: 0.90,
  hindZScale: 0.93,
  hindRadiusScale: 0.90,
  hindToeX: 0.166,
  hindToeY: 0.026,
  hindToeZ: 0.015,
  tailRadiusScale: 0.89,
  tailCurveScale: 0.94,
};

const YUMI_MATERIALS: CatMaterialProfile = {
  sheenTint: '#fff2de',
  eyelidUndercoatShade: 0.96,
  eyelidRimColor: '#5c3322',
  innerEarSheenColor: '#f7dfd9',
  mouthCleftColor: '#7a4a42',
  earHairColor: '#f6efe6',
};

export const YUMI_CAT_DEFINITION: CatDefinition = {
  id: 'yumi',
  build: YUMI_BUILD,
  materials: YUMI_MATERIALS,
  createCoatTextures: (palette, coatW, coatH) => ({
    head: createYumiHeadTexture(palette, coatW, coatH),
    torso: createYumiTorsoTexture(palette, coatW, coatH),
    leftForeleg: createYumiForelegTexture(palette, 'left', 256),
    rightForeleg: createYumiForelegTexture(palette, 'right', 256),
    leftHindLeg: createYumiHindLegTexture(palette, 'left', 256),
    rightHindLeg: createYumiHindLegTexture(palette, 'right', 256),
    tail: createYumiTailTexture(palette),
    creamFur: createYumiSolidFurTexture(palette, 'pawCream'),
    leftEar: createYumiSolidFurTexture(palette, 'leftEar'),
    rightEar: createYumiSolidFurTexture(palette, 'rightEar'),
    eyelidFur: createYumiSolidFurTexture(palette, 'eyelidApricot'),
  }),
};
