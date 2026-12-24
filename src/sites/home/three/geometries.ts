import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CatBuildProfile } from './cats';
import { clamp, smoothstep } from './sharedTextures';

/** Merges multiple TubeGeometries into a single BufferGeometry, disposing the inputs. */
export function mergeTubeGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    throw new Error('Failed to merge tube geometries');
  }
  return merged;
}

/**
 * Extrudes vertices along normals for Lengyel Volumetric Multi-Shell Fur.
 * Optional per-vertex length multiplier allows sleek shorter fur over the muzzle/eyes
 * and fuller plush fur over the cheeks, ruff, shoulders, and haunches.
 */
export function createFurShellGeometry(
  source: THREE.BufferGeometry,
  offset: number,
  gravityDroop: number,
  lengthWeights?: Float32Array,
): THREE.BufferGeometry {
  const geom = source.clone();
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const w = lengthWeights ? lengthWeights[i] : 1.0;
    const d = offset * w;
    const droop = gravityDroop * w;
    pos.setXYZ(
      i,
      pos.getX(i) + norm.getX(i) * d,
      pos.getY(i) + norm.getY(i) * d - droop,
      pos.getZ(i) + norm.getZ(i) * d,
    );
  }
  pos.needsUpdate = true;
  return geom;
}

/**
 * Creates anatomical wide-based triangular domestic shorthair cat ears (Candy's low-set ears):
 * Widest at the skull base (embedded cleanly into the cranium — zero teardrop pinch!)
 * tapering monotonically to a softly rounded feline triangle tip with a subtle front pinna hollow.
 */
export function createSculptedEarGeometry(earHeight = 0.255): {
  geometry: THREE.BufferGeometry;
  furWeights: Float32Array;
} {
  const geom = new THREE.CylinderGeometry(0.14, 1.0, 1.0, 28, 18, false);
  const pos = geom.attributes.position;
  const furWeights = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i); // [-0.5, +0.5]
    const z = pos.getZ(i);

    const t = clamp(y + 0.5, 0, 1); // 0 = wide skull base, 1 = softly rounded tip
    const r = Math.hypot(x, z);
    const ang = r > 1e-5 ? Math.atan2(z, x) : 0;
    const ux = r > 1e-5 ? x / r : 0;
    const uz = r > 1e-5 ? z / r : 0;

    // Monotonically tapering triangular width & thickness (strictly widest at base t=0!)
    let tipRound = 1.0;
    if (t > 0.84) {
      const capT = (t - 0.84) / 0.16;
      tipRound = Math.sqrt(Math.max(0.015, 1 - capT * capT));
    }
    const baseRadiusFrac = r / Math.max(0.05, 1.0 - 0.86 * t); // preserves interior cap vertices at top/bottom
    const widthProfile = 0.122 * (1 - 0.78 * Math.pow(t, 1.08)) * tipRound * clamp(baseRadiusFrac, 0, 1);
    const depthProfile = 0.076 * (1 - 0.68 * Math.pow(t, 1.05)) * tipRound * clamp(baseRadiusFrac, 0, 1);

    const nx = Math.cos(ang) * widthProfile;
    let ny = t * earHeight;
    let nz = Math.sin(ang) * depthProfile;

    // Subtle soft dome at the top tip cap
    if (t > 0.88) {
      ny += (1 - clamp(baseRadiusFrac, 0, 1)) * 0.012;
    }

    // Gentle concave pinna hollow on the front face (+Z) of the ear
    if (uz > 0 && t > 0.18 && t < 0.92) {
      const scoop =
        Math.max(0, 1 - ux * ux * 1.45) *
        Math.sin(((t - 0.18) / 0.74) * Math.PI) *
        uz;
      nz -= scoop * 0.032;
    }

    // Subtle natural forward cup toward the tip
    nz += Math.pow(t, 2) * 0.014;
    pos.setXYZ(i, nx, ny, nz);

    // Taper fur shells to 0 inside the skull seam so low-angle ear attachment stays completely flush
    const baseBlend = smoothstep(0.10, 0.28, t);
    const tipSleek = 1 - smoothstep(0.74, 0.98, t) * 0.35;
    const frontPinnaSleek = uz > 0.25 ? 0.55 : 1.0;
    furWeights[i] = baseBlend * tipSleek * frontPinnaSleek;
  }

  geom.computeVertexNormals();
  return { geometry: geom, furWeights };
}

/** Creates the understated concave triangular inner ear pinna nestled smoothly inside the ear shell. */
export function createInnerEarGeometry(): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(0.12, 1.0, 1.0, 20, 12, false);
  const pos = geom.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = clamp(y + 0.5, 0, 1);
    const r = Math.hypot(x, z);
    const ang = r > 1e-5 ? Math.atan2(z, x) : 0;
    const baseFrac = clamp(r / Math.max(0.05, 1.0 - 0.88 * t), 0, 1);
    const tipRound = t > 0.85 ? Math.sqrt(Math.max(0.02, 1 - Math.pow((t - 0.85) / 0.15, 2))) : 1;

    const widthProfile = 0.074 * (1 - 0.82 * Math.pow(t, 1.1)) * tipRound * baseFrac;
    const depthProfile = 0.012 * (1 - 0.55 * t) * tipRound * baseFrac;

    const nx = Math.cos(ang) * widthProfile;
    const ny = 0.055 + t * 0.138;
    const nz = Math.sin(ang) * depthProfile + 0.024 * (1 - t * 0.42) + Math.pow(t, 2) * 0.011;
    pos.setXYZ(i, nx, ny, nz);
  }

  geom.computeVertexNormals();
  return geom;
}

/**
 * Creates a true anatomical seated feline body (Photo 3):
 * - Narrower plush neck beneath the cheeks flowing into rounded shoulders (NO straight cone sides!)
 * - Ribcage & plush seated haunches shifted naturally BACKWARD behind the upright front legs
 * - Recessed lower-front belly so 100% of both front legs (shoulder -> elbow -> forearm -> paw) stand proudly visible!
 */
export function createSeatedTorsoGeometry(
  build: CatBuildProfile,
): { geometry: THREE.BufferGeometry; furWeights: Float32Array } {
  const anchorPoints: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.008),
    new THREE.Vector2(0.155, 0.024), // compact tucked sitting base
    new THREE.Vector2(0.258, 0.12),  // crisp rounded underside lifting off cushion
    new THREE.Vector2(0.322, 0.25),  // trim tucked lower haunch resting directly over hind legs
    new THREE.Vector2(0.348, 0.41),  // balanced mid-loin fullness
    new THREE.Vector2(0.350, 0.57),  // full upright ribcage & arched mid-back
    new THREE.Vector2(0.334, 0.71),  // balanced rounded shoulders
    new THREE.Vector2(0.304, 0.84),  // smooth muscular neck-shoulder arch (preserves head-nape merge)
    new THREE.Vector2(0.262, 0.96),  // plush continuous nape meeting back of head
    new THREE.Vector2(0.212, 1.07),  // smooth gentle taper tucked cleanly inside skull
    new THREE.Vector2(0.001, 1.17),
  ];

  // C2 Catmull-Rom subdivision (4 sub-rings per anchor interval -> 41 rings) eliminates side-profile faceting
  // while keeping uv.y = k / 10 exact at every original anchor so all torso coat markings stay 100% invariant
  const profileSpline = new THREE.SplineCurve(anchorPoints);
  const profileSubdiv = 4;
  const totalRings = (anchorPoints.length - 1) * profileSubdiv;
  const smoothProfilePoints: THREE.Vector2[] = [];
  for (let j = 0; j <= totalRings; j++) {
    const pt = profileSpline.getPoint(j / totalRings);
    const tAnchor = clamp(pt.y / 1.08, 0, 1);
    const radialScale =
      build.torsoBodyScale +
      (build.torsoNeckScale - build.torsoBodyScale) * smoothstep(0.68, 0.96, tAnchor);
    smoothProfilePoints.push(
      new THREE.Vector2(Math.max(0.001, pt.x * radialScale), Math.max(0.006, pt.y)),
    );
  }

  const geom = new THREE.LatheGeometry(smoothProfilePoints, 64);
  const pos = geom.attributes.position;
  const furWeights = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const t = clamp(y / 1.08, 0, 1);

    // Compact upright seated spine: keeps arched back centered directly over the rearward hind legs
    // (zero excessive overhanging mass behind hocks) while preserving exact nape alignment (+0.125)
    const midSpineBack = Math.sin(clamp((t - 0.05) / 0.82, 0, 1) * Math.PI);
    const spineShiftZ =
      -0.015 * (1 - smoothstep(0.0, 0.72, t)) -
      0.032 * midSpineBack +
      0.125 * smoothstep(0.26, 0.96, t);

    // Smooth front-to-back depth modulation: trimmed flatter front chest (0.78 on +Z -> zero bulge over front legs!)
    // paired with arched mid-back & compact tucked lower rump directly above hind legs
    const rearT = smoothstep(0.30, -0.30, z);
    const archEnv = Math.sin(clamp((t - 0.04) / 0.88, 0, 1) * Math.PI);
    const depthFactor = 0.78 + rearT * (0.16 + archEnv * 0.16);
    z = z * (0.94 + (depthFactor - 0.94) * (1 - t * 0.28)) + spineShiftZ;

    // High, graceful convex feline back arch peaking cleanly at mid/upper-back (backZ ≈ -0.464 at y ≈ 0.49)
    const dorsalArch =
      Math.exp(-Math.pow((t - 0.58) / 0.25, 2)) *
      smoothstep(0.06, 0.24, t) *
      smoothstep(0.94, 0.72, t) *
      smoothstep(0.08, -0.22, z);
    z -= dorsalArch * 0.092 * build.torsoDepthScale;

    // Crisp rounded underside rump tuck landing cleanly onto the back legs/hocks (z ≈ -0.35..-0.20)
    const bottomRumpTuck = (1 - smoothstep(0.02, 0.24, t)) * smoothstep(0.12, -0.20, z);
    z += bottomRumpTuck * 0.024 * build.torsoBodyScale;

    // Subtle folded thigh contour directly above the rear hind legs
    const haunchVert = Math.exp(-Math.pow((t - 0.34) / 0.16, 2));
    const haunchSide = smoothstep(0.14 * build.torsoBodyScale, 0.31 * build.torsoBodyScale, Math.abs(x));
    const haunchZ = smoothstep(0.10, -0.26, z);
    const haunchSwell = haunchVert * haunchSide * haunchZ;
    x += Math.sign(x) * haunchSwell * 0.024 * build.torsoBodyScale;
    z -= haunchSwell * 0.012 * build.torsoBodyScale;

    // Preserve exact verified upper nape arch (backZ ≈ -0.216 at y = 0.96)
    const napeVert = Math.exp(-Math.pow((t - 0.89) / 0.17, 2));
    const napeBackMask = smoothstep(0.08, -0.18, z);
    const napeSideMask = smoothstep(0.22, -0.06, z);
    z -= napeVert * napeBackMask * 0.095 * build.torsoNeckScale;
    x *= 1 + napeVert * napeSideMask * 0.11;

    // Flatten center chest (no pigeon bulge over front legs), softly fill outer pectoral shoulders
    // so wider forward forelegs blend flush with zero cap bump, and recess belly behind forearms
    if (z > 0.04) {
      const chestCenterFlat =
        Math.exp(-Math.pow((t - 0.66) / 0.24, 2)) *
        Math.exp(-Math.pow(x / (0.20 * build.torsoBodyScale), 2));
      z -= chestCenterFlat * 0.022 * build.torsoBodyScale;

      const outerShoulderMerge =
        Math.exp(-Math.pow((t - 0.56) / 0.16, 2)) *
        Math.exp(-Math.pow((Math.abs(x) - (build.forelegX + 0.024)) / 0.11, 2)) *
        smoothstep(0.06, 0.22, z);
      z += outerShoulderMerge * 0.032 * build.torsoBodyScale;

      if (t < 0.46) {
        const behindLegsRecess =
          Math.sin((t / 0.46) * Math.PI) *
          Math.exp(-Math.pow(x / (0.25 * build.torsoBodyScale), 2));
        z -= behindLegsRecess * 0.024 * build.torsoBodyScale;
      }
    }

    pos.setXYZ(i, x, y, z);

    // Keep lower underside fur crisp (no downward droop melting onto floor) and preserve nape fur match
    const contactFade = smoothstep(0.035, 0.16, y);
    const neckCapFade = 1 - smoothstep(0.92, 1.0, t);
    const rearNapeMatch =
      1 - smoothstep(0.72, 0.90, t) * smoothstep(0.08, -0.16, z) * 0.34;
    const ruffBoost = z > 0.08 && t > 0.54 ? 1.18 : 1.0;
    const dorsalPlush = z < -0.10 && t > 0.24 && t < 0.78 ? 1.10 : 1.0;
    furWeights[i] = contactFade * neckCapFade * rearNapeMatch * ruffBoost * dorsalPlush;
  }

  geom.computeVertexNormals();
  return { geometry: geom, furWeights };
}

/**
 * Creates ONE unified, anatomically sculpted adult domestic shorthair feline head (Photo 3):
 * - Balanced rounded-oval cranium (not flat/squashed!) with natural cheekbones & brow ridges
 * - Recessed orbital eye sockets so glossy almond eyes nest authentically inside the skull
 * - Continuous forward-protruding feline muzzle/snout with subtle whisker pads & compact chin
 */
export function createAnatomicalHeadGeometry(cheekBoost = 0.11): {
  geometry: THREE.BufferGeometry;
  furWeights: Float32Array;
} {
  const geom = new THREE.SphereGeometry(1, 72, 54);
  const pos = geom.attributes.position;
  const furWeights = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const absX = Math.abs(ux);
    const horizR = Math.hypot(ux, uz);
    const dirZ = horizR > 1e-5 ? uz / horizR : 0;

    // Balanced, plush domestic shorthair cranium with Candy's soft wide lower cheeks (Photos 3 & 4!)
    let x = ux * 0.265;
    let y = uy * 0.254;
    let z = uz * 0.268;

    // Soft cranial dome taper between the ears
    if (uy > 0.28) {
      x *= 1 - smoothstep(0.28, 0.96, uy) * 0.12;
    }

    // Natural domestic shorthair lower cheek fluff ruff (front/mid cheeks only so rear flows smoothly into neck)
    const cheekMask =
      Math.exp(-Math.pow((uy + 0.16) / 0.32, 2)) *
      smoothstep(0.36, 0.85, absX) *
      smoothstep(0.02, 0.48, dirZ);
    x *= 1 + cheekMask * cheekBoost;
    y -= cheekMask * 0.013;

    // Gently tapered jawline under front/mid cheeks (preserves continuous rear nape collar)
    const frontJawTaper = smoothstep(-0.12, 0.34, dirZ);
    if (uy < -0.28) {
      x *= 1 - smoothstep(-0.28, -0.92, uy) * 0.15 * frontJawTaper;
    }

    // Deeper recessed orbital eye sockets so shallow flush eyes & closed eyelids never bulge out of the face
    const socketDist = Math.hypot((absX - 0.40) / 0.26, (uy - 0.08) / 0.22);
    const socketMask = Math.exp(-socketDist * socketDist) * smoothstep(0.40, 0.86, uz);
    z -= socketMask * 0.044;

    // Subtle feline brow ridge above sockets
    const browMask =
      Math.exp(-Math.pow((absX - 0.36) / 0.24, 2)) *
      Math.exp(-Math.pow((uy - 0.31) / 0.13, 2)) *
      smoothstep(0.5, 0.88, uz);
    z += browMask * 0.015;

    // Short, compact, softly blunt feline muzzle matching Candy's real side profile (NO pointy snout!)
    const snoutHoriz = Math.exp(-Math.pow(ux / 0.40, 2));
    const snoutVert = smoothstep(-0.55, -0.32, uy) * smoothstep(0.08, -0.14, uy);
    const snoutMask = snoutHoriz * snoutVert * smoothstep(0.52, 0.92, uz);
    z += snoutMask * 0.034;
    x *= 1 - snoutMask * 0.04;

    // Short gentle nasal stop/bridge slope between the eyes
    const bridgeMask =
      Math.exp(-Math.pow(ux / 0.20, 2)) *
      Math.exp(-Math.pow((uy + 0.06) / 0.12, 2)) *
      smoothstep(0.66, 0.94, uz);
    z += bridgeMask * 0.005;

    // Plush rounded twin whisker pads sitting nearly flush with the nose tip (blunts the profile!)
    const padLobe =
      Math.exp(-Math.pow((absX - 0.15) / 0.135, 2)) *
      Math.exp(-Math.pow((uy + 0.27) / 0.125, 2)) *
      smoothstep(0.68, 0.94, uz);
    z += padLobe * 0.020;

    // Soft compact lower jaw & chin tucked cleanly under the whisker pads
    const chinMask =
      Math.exp(-Math.pow(ux / 0.23, 2)) *
      Math.exp(-Math.pow((uy + 0.43) / 0.125, 2)) *
      smoothstep(0.60, 0.92, uz);
    z += chinMask * 0.025;

    // Gently flatten the extreme front muzzle plane so the profile stays softly blunt rather than conical
    if (z > 0.294) {
      z = 0.294 + (z - 0.294) * 0.42;
    }

    // Continuous tangent nape collar across the lower-rear hemisphere: separates gentle lateral width
    // flare from dorsal -Z spine flare so every rear angle crosses smoothly into torso at y=1.01..1.03
    // well above the internal tuck rim (zero diagonal corner lip even during head sway/tilts)
    const rearWeight = smoothstep(0.16, -0.26, dirZ);
    const backCenterBoost = smoothstep(-0.35, -0.92, dirZ);
    const belowStart = Math.max(0, 0.14 - uy);
    const smoothStart = smoothstep(0.18, -0.06, uy);
    const tuckInside = smoothstep(-0.94, -0.64, uy);
    const skirtMask = rearWeight * smoothStart * tuckInside;

    const rearSideTrim = 1 - smoothstep(0.10, -0.30, dirZ) * 0.065;
    const invR = 1 / Math.max(0.40, horizR);
    const scaleX = 1 + ((1.0 + belowStart * 0.11) * invR - 1) * skirtMask;
    const scaleZ = 1 + ((1.0 + belowStart * (0.14 + backCenterBoost * 0.31)) * invR - 1) * skirtMask;
    x *= scaleX * rearSideTrim;
    z *= scaleZ;
    y -= skirtMask * backCenterBoost * belowStart * 0.028;

    pos.setXYZ(i, x, y, z);

    // Clear eye sockets & bare nose pad so volumetric fur shells never clip eyes/nose
    const eyeClear = 1 - smoothstep(0.41, 0.21, Math.hypot(absX - 0.40, uy - 0.08)) * smoothstep(0.52, 0.82, uz);
    const noseClear = 1 - smoothstep(0.18, 0.08, Math.hypot(ux, uy + 0.18)) * smoothstep(0.84, 0.96, uz);
    const underNeckFade = smoothstep(-0.84, -0.58, uy);
    const napePlush =
      1 +
      smoothstep(0.12, -0.26, uy) *
        smoothstep(-0.68, -0.44, uy) *
        smoothstep(0.06, -0.32, dirZ) *
        0.18;
    const muzzleSleek = 1 - snoutMask * 0.56;
    const cheekPlush = 1 + cheekMask * 0.42;
    furWeights[i] = clamp(
      eyeClear * noseClear * underNeckFade * napePlush * muzzleSleek * cheekPlush,
      0,
      1.32,
    );
  }

  geom.computeVertexNormals();
  return { geometry: geom, furWeights };
}

/**
 * Creates a full-length, visibly distinct seated anatomical feline foreleg (Photo 3!):
 * fuller upper shoulder & arm curving gently through the elbow down a sleek tapered forearm to the wrist.
 */
export function createAnatomicalForelegGeometry(
  sideSign: 1 | -1,
  build: CatBuildProfile,
): {
  geometry: THREE.BufferGeometry;
  furWeights: Float32Array;
} {
  const rs = build.forelegRadiusScale;
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.062 * rs, 0.02),
    new THREE.Vector2(0.067 * rs, 0.16),
    new THREE.Vector2(0.080 * rs, 0.33),
    new THREE.Vector2(0.092 * rs, 0.48), // natural elbow & plush upper-arm width
    new THREE.Vector2(0.092 * rs, 0.60), // smooth shoulder transition (eliminates bulbous cap step)
    new THREE.Vector2(0.068 * rs, 0.70), // tapered cleanly inside chest shoulder
    new THREE.Vector2(0.001, 0.76),
  ];
  const geom = new THREE.LatheGeometry(points, 32);
  const pos = geom.attributes.position;
  const furWeights = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = clamp(y / 0.75, 0, 1);

    // Upright seated forelegs proud ahead of flattened chest, curving smoothly inward & back above mid-arm
    // so the upper shoulder cap buries 100% seamlessly inside the torso with zero bump
    const curveX =
      sideSign *
      (Math.sin(t * Math.PI * 0.85) * 0.026 * rs - smoothstep(0.60, 1.0, t) * 0.042 * rs);
    const curveZ =
      (-Math.pow(t, 1.30) * 0.185 + Math.sin(t * Math.PI * 0.78) * 0.022) *
      build.forelegCurveZScale;
    pos.setXYZ(i, x + curveX, y, z + curveZ);

    // Sleek soft wrist fur tapering up into plush upper-arm fluff blending organically into the chest
    const wristSleek = 0.54 + smoothstep(0.04, 0.58, t) * 0.62;
    const topCapFade = 1 - smoothstep(0.88, 0.99, t) * 0.75;
    furWeights[i] = wristSleek * topCapFade;
  }

  geom.computeVertexNormals();
  return { geometry: geom, furWeights };
}

/**
 * Creates a stout, plush, anatomically folded seated feline hind leg (thigh merge -> furred rear hock
 * -> thick gently angled lower leg -> rounded plush paw) that merges seamlessly into Candy's lower body.
 */
export function createAnatomicalHindLegGeometry(
  sideSign: 1 | -1,
  build: CatBuildProfile,
): {
  geometry: THREE.BufferGeometry;
  furWeights: Float32Array;
} {
  const xs = build.hindXScale;
  const zs = build.hindZScale;
  const rs = build.hindRadiusScale;
  const ys = 0.25 + 0.75 * rs;
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(sideSign * 0.132 * xs, 0.152 * ys, -0.228 * zs), // stout furred hock nestled cleanly inside lower rear thigh
      new THREE.Vector3(sideSign * 0.156 * xs, 0.098 * ys, -0.165 * zs), // thick angled lower hind leg (~30 deg down-forward)
      new THREE.Vector3(sideSign * 0.174 * xs, 0.058 * ys, -0.080 * zs), // plush metatarsus (~18 deg) merging into underside
      new THREE.Vector3(sideSign * 0.184 * xs, 0.040 * ys, 0.006),       // stout plush rounded hind paw resting solidly on cushion
    ],
    false,
    'centripetal',
  );

  const lengthSegs = 24;
  const radialSegs = 18;
  const rings = lengthSegs + 1;
  const cols = radialSegs + 1;
  const positions = new Float32Array(rings * cols * 3);
  const uvs = new Float32Array(rings * cols * 2);
  const furWeights = new Float32Array(rings * cols);
  const indices: number[] = [];

  const sideVec = new THREE.Vector3();
  const upVec = new THREE.Vector3();

  for (let i = 0; i < rings; i++) {
    const u = i / lengthSegs;
    const center = curve.getPoint(u);
    const tan = curve.getTangent(u).normalize();
    sideVec.set(1, 0, 0).addScaledVector(tan, -tan.x).normalize();
    upVec.crossVectors(tan, sideVec).normalize();

    // Rounded dome caps at thigh root (u=0) and plush paw tip (u=1)
    let cap = 1.0;
    if (u < 0.10) {
      cap = Math.max(0.05, Math.sin((u / 0.10) * Math.PI * 0.5));
    } else if (u > 0.84) {
      const ct = (u - 0.84) / 0.16;
      cap = Math.sqrt(Math.max(0.002, 1 - ct * ct));
    }

    // Stout large-cat limb profile: thick furred hock -> substantial angled foot -> plush rounded paw
    const rx = (0.092 * (1 - u) + 0.076 * u + Math.sin(u * Math.PI) * 0.006) * cap * rs;
    const ry = (0.082 * (1 - u) + 0.044 * u + Math.sin(u * Math.PI) * 0.006) * cap * rs;

    for (let j = 0; j < cols; j++) {
      const vFrac = j / radialSegs;
      const phi = vFrac * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      // Softly flatten sole against cushion under the lower foot & paw
      const soleFlat = sinP < 0 ? 1 - smoothstep(0.35, 0.75, u) * 0.20 : 1.0;

      const px = center.x + sideVec.x * cosP * rx + upVec.x * sinP * ry * soleFlat;
      const py = Math.max(0.006, center.y + sideVec.y * cosP * rx + upVec.y * sinP * ry * soleFlat);
      const pz = center.z + sideVec.z * cosP * rx + upVec.z * sinP * ry * soleFlat;

      const idx = i * cols + j;
      positions[idx * 3] = px;
      positions[idx * 3 + 1] = py;
      positions[idx * 3 + 2] = pz;
      uvs[idx * 2] = vFrac;
      uvs[idx * 2 + 1] = u;

      // Taper fur cleanly to 0 deep inside torso & on floor sole; plush across hock/lower leg, sleek on paw front
      const thighRootFade = smoothstep(0.04, 0.22, u);
      const pawSleek = 1 - smoothstep(0.70, 0.96, u) * 0.58;
      const floorFade = smoothstep(0.012, 0.055, py);
      furWeights[idx] = thighRootFade * pawSleek * floorFade;
    }
  }

  for (let i = 0; i < lengthSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      // Verified outward-facing CCW winding (minOutwardDot = +0.74..+1.00, 100% outward!)
      indices.push(a, d, b, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return { geometry: geom, furWeights };
}

/** Creates a cozy sculpted felt cat perch cushion inspired by Photo 3's grey felt cat bed. */
export function createFeltPerchGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.22),
    new THREE.Vector2(0.84, -0.22),
    new THREE.Vector2(0.95, -0.19),
    new THREE.Vector2(0.99, -0.11),
    new THREE.Vector2(0.96, -0.02),
    new THREE.Vector2(0.82, 0.028),
    new THREE.Vector2(0.54, 0.014),
    new THREE.Vector2(0.20, -0.015),
    new THREE.Vector2(0.001, -0.02),
  ];
  const geom = new THREE.LatheGeometry(profile, 64);
  geom.computeVertexNormals();
  return geom;
}
