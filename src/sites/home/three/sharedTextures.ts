import * as THREE from 'three';
import type { CatCoatPalette } from '../config/home.config';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Fast deterministic 3D value noise in [0, 1]. */
function hash3(ix: number, iy: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

export function valueNoise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

export function fbm3(x: number, y: number, z: number): number {
  return (
    valueNoise3(x, y, z) * 0.56 +
    valueNoise3(x * 2.13 + 11.7, y * 2.13 - 4.3, z * 2.13 + 7.1) * 0.29 +
    valueNoise3(x * 4.41 - 3.1, y * 4.41 + 9.2, z * 4.41 - 5.4) * 0.15
  );
}

export function finalizeTexture(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Shared canvas + ImageData bootstrap eliminating repeated boilerplate across procedural textures. */
export function createPixelTexture(
  width: number,
  height: number,
  colorSpace: THREE.ColorSpace,
  paint: (data: Uint8ClampedArray, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  paint(img.data, width, height);
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, colorSpace);
}

/**
 * Module-level cache for palette-independent and repeat-keyed procedural textures.
 * These singletons live across Candy <-> Gilbert tab switches and must NOT be disposed per rig.
 */
const sharedTextureCache = new Map<string, THREE.CanvasTexture>();

function getOrCreateCached(
  key: string,
  factory: () => THREE.CanvasTexture,
): THREE.CanvasTexture {
  const existing = sharedTextureCache.get(key);
  if (existing) return existing;
  const created = factory();
  sharedTextureCache.set(key, created);
  return created;
}

/**
 * Generates (and caches) a tileable directional hair-strand bump map for plush micro-fur scattering.
 */
export function getSharedFurBumpTexture(size = 256): THREE.CanvasTexture {
  return getOrCreateCached(`furBump:${size}`, () => {
    const tex = createPixelTexture(size, size, THREE.NoColorSpace, (data, w, h) => {
      for (let py = 0; py < h; py++) {
        const phiY = (py / h) * Math.PI * 2;
        const cy = Math.cos(phiY);
        const sy = Math.sin(phiY);

        for (let px = 0; px < w; px++) {
          const phiX = (px / w) * Math.PI * 2;
          const cx = Math.cos(phiX);
          const sx = Math.sin(phiX);

          const coarse = valueNoise3(cx * 14, cy * 4.2 + sy * 1.1, sx * 14);
          const fine = valueNoise3(cx * 36 + 2.3, cy * 9.5, sx * 36 - 1.7);
          const micro = valueNoise3(cx * 72 - 1.1, sy * 22.0, sx * 72 + 3.2);
          const val = clamp(Math.round((coarse * 0.42 + fine * 0.38 + micro * 0.2) * 255), 0, 255);

          const idx = (py * w + px) * 4;
          data[idx] = val;
          data[idx + 1] = val;
          data[idx + 2] = val;
          data[idx + 3] = 255;
        }
      }
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    return tex;
  });
}

/**
 * Generates (and caches) a shared tileable Lengyel Volumetric Fur Heightfield alphaMap.
 */
export function getSharedFurHeightAlphaTexture(size = 256): THREE.CanvasTexture {
  return getOrCreateCached(`furHeightAlpha:${size}`, () => {
    const cells = 36;
    const cellJitterX = new Float32Array(cells * cells);
    const cellJitterY = new Float32Array(cells * cells);
    const cellHeight = new Float32Array(cells * cells);

    for (let cy = 0; cy < cells; cy++) {
      for (let cx = 0; cx < cells; cx++) {
        const i = cy * cells + cx;
        cellJitterX[i] = 0.18 + hash3(cx, cy, 11) * 0.64;
        cellJitterY[i] = 0.18 + hash3(cx, cy, 29) * 0.64;
        cellHeight[i] = 0.62 + hash3(cx, cy, 47) * 0.38;
      }
    }

    const tex = createPixelTexture(size, size, THREE.NoColorSpace, (data, w, h) => {
      for (let py = 0; py < h; py++) {
        const gy = (py / h) * cells;
        const iy = Math.floor(gy);
        for (let px = 0; px < w; px++) {
          const gx = (px / w) * cells;
          const ix = Math.floor(gx);

          let maxH = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = ((iy + dy) % cells + cells) % cells;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = ((ix + dx) % cells + cells) % cells;
              const ci = ny * cells + nx;
              const fx = ix + dx + cellJitterX[ci];
              const fy = iy + dy + cellJitterY[ci];
              const dist = Math.hypot((gx - fx) * 1.18, (gy - fy) * 0.78);
              const cone = Math.max(0, 1 - dist * 1.38) * cellHeight[ci];
              if (cone > maxH) maxH = cone;
            }
          }

          const val = clamp(Math.round(maxH * 255), 0, 255);
          const idx = (py * w + px) * 4;
          data[idx] = val;
          data[idx + 1] = val;
          data[idx + 2] = val;
          data[idx + 3] = 255;
        }
      }
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 4);
    return tex;
  });
}

/**
 * Generates (and caches) realistic luminous domestic cat iris & vertical pupil textures.
 */
export function getSharedCatEyeTexture(
  palette: CatCoatPalette,
  width = 512,
  height = 256,
): THREE.CanvasTexture {
  const key = `eye:${palette.eyeOuter}:${palette.eyeInner}:${width}x${height}`;
  return getOrCreateCached(key, () =>
    createPixelTexture(width, height, THREE.SRGBColorSpace, (data, w, h) => {
      const outerRgb = hexToRgb(palette.eyeOuter);
      const innerRgb = hexToRgb(palette.eyeInner);
      const limbalRgb: Rgb = { r: 14, g: 16, b: 15 };
      const pupilRgb: Rgb = { r: 7, g: 8, b: 10 };
      const scleraRgb: Rgb = { r: 215, g: 212, b: 204 };
      const whiteRgb: Rgb = { r: 255, g: 255, b: 255 };

      for (let py = 0; py < h; py++) {
        const theta = ((py + 0.5) / h) * Math.PI;
        const sinT = Math.sin(theta);
        const ny = Math.cos(theta);

        for (let px = 0; px < w; px++) {
          const phi = ((px + 0.5) / w) * Math.PI * 2;
          const nx = -Math.cos(phi) * sinT;
          const nz = Math.sin(phi) * sinT;

          let r = scleraRgb.r;
          let g = scleraRgb.g;
          let b = scleraRgb.b;

          if (nz > 0.15) {
            const rad = Math.hypot(nx, ny);
            const angle = Math.atan2(ny, nx);

            const irisRadius = 0.82;
            if (rad < irisRadius) {
              const t = rad / irisRadius;
              const fiber =
                Math.sin(angle * 36) * 0.045 +
                Math.cos(angle * 61 + rad * 10) * 0.035 +
                (valueNoise3(Math.cos(angle) * 9, Math.sin(angle) * 9, rad * 11) - 0.5) * 0.15;
              const gradT = clamp(Math.pow(t, 0.84) + fiber, 0, 1);

              r = innerRgb.r + (outerRgb.r - innerRgb.r) * gradT;
              g = innerRgb.g + (outerRgb.g - innerRgb.g) * gradT;
              b = innerRgb.b + (outerRgb.b - innerRgb.b) * gradT;

              const topShade = smoothstep(0.08, 0.56, ny);
              r += (limbalRgb.r - r) * topShade * 0.42;
              g += (limbalRgb.g - g) * topShade * 0.42;
              b += (limbalRgb.b - b) * topShade * 0.42;

              const lowerGlow = smoothstep(-0.08, -0.54, ny) * (1 - t * 0.52);
              r += (220 - r) * lowerGlow * 0.34;
              g += (230 - g) * lowerGlow * 0.34;
              b += (178 - b) * lowerGlow * 0.34;

              const limbal = smoothstep(0.75, 0.95, t);
              r += (limbalRgb.r - r) * limbal * 0.94;
              g += (limbalRgb.g - g) * limbal * 0.94;
              b += (limbalRgb.b - b) * limbal * 0.94;

              const pupilDist = Math.hypot(nx * 1.48, ny * 0.96);
              const pupilMask = 1 - smoothstep(0.36, 0.42, pupilDist);
              r += (pupilRgb.r - r) * pupilMask;
              g += (pupilRgb.g - g) * pupilMask;
              b += (pupilRgb.b - b) * pupilMask;

              const sp1 =
                1 -
                smoothstep(0.085, 0.145, Math.hypot((nx + 0.22) * 0.9, (ny - 0.22) * 1.1));
              r += (whiteRgb.r - r) * sp1 * 0.92;
              g += (whiteRgb.g - g) * sp1 * 0.92;
              b += (whiteRgb.b - b) * sp1 * 0.92;

              const sp2 = 1 - smoothstep(0.038, 0.068, Math.hypot(nx - 0.19, ny + 0.2));
              r += (whiteRgb.r - r) * sp2 * 0.65;
              g += (whiteRgb.g - g) * sp2 * 0.65;
              b += (whiteRgb.b - b) * sp2 * 0.65;
            } else {
              const edgeBlend = smoothstep(irisRadius, irisRadius + 0.1, rad);
              r = limbalRgb.r + (scleraRgb.r - limbalRgb.r) * edgeBlend;
              g = limbalRgb.g + (scleraRgb.g - limbalRgb.g) * edgeBlend;
              b = limbalRgb.b + (scleraRgb.b - limbalRgb.b) * edgeBlend;
            }
          }

          const idx = (py * w + px) * 4;
          data[idx] = clamp(Math.round(r), 0, 255);
          data[idx + 1] = clamp(Math.round(g), 0, 255);
          data[idx + 2] = clamp(Math.round(b), 0, 255);
          data[idx + 3] = 255;
        }
      }
    }),
  );
}

/**
 * Generates (and caches) a speckled heather-grey felt texture for the cat perch.
 */
export function getSharedCushionFabricTexture(palette: CatCoatPalette): THREE.CanvasTexture {
  const key = `cushion:${palette.cushionBase}:${palette.cushionAccent}`;
  return getOrCreateCached(key, () => {
    const size = 256;
    const base = hexToRgb(palette.cushionBase);
    const accent = hexToRgb(palette.cushionAccent);

    const tex = createPixelTexture(size, size, THREE.SRGBColorSpace, (data, w, h) => {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const fiberA = valueNoise3(x * 0.18, y * 0.18, 3.1);
          const fiberB = hash3(x, y, 17);
          const fleck = hash3(x >> 1, y >> 1, 53);
          const t = clamp(fiberA * 0.45 + fiberB * 0.35 + (fleck > 0.88 ? 0.22 : 0), 0, 1);

          const idx = (y * w + x) * 4;
          data[idx] = clamp(Math.round(base.r + (accent.r - base.r) * t), 0, 255);
          data[idx + 1] = clamp(Math.round(base.g + (accent.g - base.g) * t), 0, 255);
          data[idx + 2] = clamp(Math.round(base.b + (accent.b - base.b) * t), 0, 255);
          data[idx + 3] = 255;
        }
      }
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
  });
}

/** Soft radial contact ambient-occlusion shadow placed under the cat on the felt perch. */
export function getSharedContactShadowTexture(): THREE.CanvasTexture {
  return getOrCreateCached('contactShadow', () => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 18, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(4, 7, 15, 0.72)');
    g.addColorStop(0.58, 'rgba(4, 7, 15, 0.38)');
    g.addColorStop(1, 'rgba(4, 7, 15, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return finalizeTexture(canvas, THREE.SRGBColorSpace);
  });
}

/** Soft subtle warm heart texture for delicate petting feedback particles. */
export function getSharedHeartParticleTexture(): THREE.CanvasTexture {
  return getOrCreateCached('heartParticle', () => {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.save();
    ctx.translate(size / 2, size / 2 + 4);

    const halo = ctx.createRadialGradient(0, -4, 4, 0, -4, 52);
    halo.addColorStop(0, 'rgba(251, 113, 133, 0.42)');
    halo.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -4, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.bezierCurveTo(-40, -2, -44, -34, -20, -34);
    ctx.bezierCurveTo(-6, -34, 0, -20, 0, -14);
    ctx.bezierCurveTo(0, -20, 6, -34, 20, -34);
    ctx.bezierCurveTo(44, -34, 40, -2, 0, 26);
    ctx.closePath();

    const fill = ctx.createLinearGradient(0, -34, 0, 28);
    fill.addColorStop(0, '#fda4af');
    fill.addColorStop(1, '#fb7185');
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();

    return finalizeTexture(canvas, THREE.SRGBColorSpace);
  });
}

/** Delicate four-point warm starlight sparkle texture for petting feedback particles. */
export function getSharedSparkleParticleTexture(): THREE.CanvasTexture {
  return getOrCreateCached('sparkleParticle', () => {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const c = size / 2;

    const glow = ctx.createRadialGradient(c, c, 2, c, c, 54);
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    glow.addColorStop(0.3, 'rgba(253, 186, 116, 0.42)');
    glow.addColorStop(1, 'rgba(253, 186, 116, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(c, c);
    ctx.beginPath();
    const outer = 40;
    const inner = 8;
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? outer : inner;
      const ang = (i * Math.PI) / 4;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#fef9c3';
    ctx.fill();
    ctx.restore();

    return finalizeTexture(canvas, THREE.SRGBColorSpace);
  });
}
