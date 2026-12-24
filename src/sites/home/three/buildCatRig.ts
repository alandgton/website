import * as THREE from 'three';
import type { CatCoatPalette } from '../config/home.config';
import type { CatCoatTextures, CatDefinition } from './cats';
import {
  createAnatomicalForelegGeometry,
  createAnatomicalHeadGeometry,
  createAnatomicalHindLegGeometry,
  createFeltPerchGeometry,
  createFurShellGeometry,
  createInnerEarGeometry,
  createSculptedEarGeometry,
  createSeatedTorsoGeometry,
  mergeTubeGeometries,
} from './geometries';
import { SmoothAnimatedTail } from './SmoothAnimatedTail';
import {
  getSharedCatEyeTexture,
  getSharedContactShadowTexture,
  getSharedCushionFabricTexture,
  getSharedFurBumpTexture,
  getSharedFurHeightAlphaTexture,
} from './sharedTextures';


export type PetZone = 'head' | 'chin' | 'back' | 'tail';

export interface CatRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  leftEarPivot: THREE.Group;
  rightEarPivot: THREE.Group;
  leftEyeBall: THREE.Group;
  rightEyeBall: THREE.Group;
  leftUpperLid: THREE.Group;
  rightUpperLid: THREE.Group;
  leftLowerLid: THREE.Group;
  rightLowerLid: THREE.Group;
  leftFrontPawPivot: THREE.Group;
  rightFrontPawPivot: THREE.Group;
  frontPawRestY: number;
  earBaseTiltZ: number;
  pettableMeshes: THREE.Object3D[];
  updateTail: (dt: number, purrLevel: number, tailPlayPulse: number) => void;
  dispose: () => void;
}

// Cache baked per-cat coat textures across tab switches so revisiting a cat is instant
const coatTextureCache = new Map<string, CatCoatTextures>();

function getCachedCoatTextures(
  def: CatDefinition,
  palette: CatCoatPalette,
  coatW: number,
  coatH: number,
): CatCoatTextures {
  const key = `${def.id}:${coatW}x${coatH}`;
  const existing = coatTextureCache.get(key);
  if (existing) return existing;
  const created = def.createCoatTextures(palette, coatW, coatH);
  coatTextureCache.set(key, created);
  return created;
}

/**

/**
 * Builds the anatomically realistic 3D tabico cat with 6-layer volumetric alphaTest fur shells,
 * unified continuous head & pear-body geometry, animated furry eyelids, heather-grey felt perch,
 * and tagged raycast zones.
 */
export function buildCatRig(
  def: CatDefinition,
  palette: CatCoatPalette,
  isCompactViewport = false,
): CatRig {
  const build = def.build;
  const matProfile = def.materials;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const pettableMeshes: THREE.Object3D[] = [];

  const trackGeom = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const tagPettable = <T extends THREE.Object3D>(obj: T, zone: PetZone): T => {
    obj.userData.petZone = zone;
    pettableMeshes.push(obj);
    return obj;
  };

  // --- Shared & Cached Procedural Coat Textures (NOT disposed per rig) ---
  // Compact/mobile viewports bake 512x256 coat textures (~4x faster CPU init with crisp visual fidelity)
  const coatW = isCompactViewport ? 512 : 1024;
  const coatH = isCompactViewport ? 256 : 512;
  const eyeW = isCompactViewport ? 256 : 512;
  const eyeH = isCompactViewport ? 128 : 256;

  const furBump = getSharedFurBumpTexture(256);
  const furHeightAlpha = getSharedFurHeightAlphaTexture(256);
  const coat = getCachedCoatTextures(def, palette, coatW, coatH);
  const headTex = coat.head;
  const torsoTex = coat.torso;
  const leftLegTex = coat.leftForeleg;
  const rightLegTex = coat.rightForeleg;
  const leftHindLegTex = coat.leftHindLeg;
  const rightHindLegTex = coat.rightHindLeg;
  const tailTex = coat.tail;
  const creamFurTex = coat.creamFur;
  const leftEarTex = coat.leftEar;
  const rightEarTex = coat.rightEar;
  const eyelidFurTex = coat.eyelidFur;
  const eyeTex = getSharedCatEyeTexture(palette, eyeW, eyeH);
  const perchTex = getSharedCushionFabricTexture(palette);
  const contactShadowTex = getSharedContactShadowTexture();

  const sheenTint = new THREE.Color(matProfile.sheenTint);

  /** Base undercoat fur material (slightly deepened for authentic fur-root ambient occlusion). */
  const makeBaseFurMat = (
    map: THREE.CanvasTexture,
    undercoatShade = 0.84,
    sheenStrength = 0.55,
    bumpScale = 0.015,
  ): THREE.MeshPhysicalMaterial =>
    trackMat(
      new THREE.MeshPhysicalMaterial({
        map,
        color: new THREE.Color().setScalar(undercoatShade),
        bumpMap: furBump,
        bumpScale,
        roughness: 0.91,
        metalness: 0.0,
        sheen: sheenStrength,
        sheenRoughness: 0.58,
        sheenColor: sheenTint,
      }),
    );

  /**
   * Attaches N stacked Lengyel Volumetric Fur Shells (alphaTest cutout, depthWrite: true)
   * with root-to-tip ambient occlusion, full shadow reception across all shells (no chin shadow speckling!),
   * and gentle downward fur-lay droop.
   */
  const attachVolumetricFur = (
    parent: THREE.Object3D,
    baseMesh: THREE.Mesh,
    map: THREE.CanvasTexture,
    layers: number,
    maxLength: number,
    maxDroop: number,
    furWeights?: Float32Array,
  ) => {
    for (let l = 1; l <= layers; l++) {
      const frac = l / layers; // 1/N .. 1.0
      const offset = maxLength * frac;
      const droop = maxDroop * frac * frac;
      const alphaTest = 0.14 + frac * 0.58; // dense silky hair taper with zero shadow sparkle aliasing
      const aoShade = 0.85 + frac * 0.19; // darker roots -> sunlit soft silky tips

      const shellGeom = trackGeom(
        createFurShellGeometry(baseMesh.geometry, offset, droop, furWeights),
      );
      const shellMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          map,
          alphaMap: furHeightAlpha,
          alphaTest,
          color: new THREE.Color().setScalar(aoShade),
          roughness: 0.89 - frac * 0.06,
          metalness: 0.0,
          sheen: 0.65 + frac * 0.3,
          sheenRoughness: 0.5,
          sheenColor: sheenTint,
        }),
      );

      const shellMesh = new THREE.Mesh(shellGeom, shellMat);
      shellMesh.position.copy(baseMesh.position);
      shellMesh.rotation.copy(baseMesh.rotation);
      shellMesh.scale.copy(baseMesh.scale);
      shellMesh.receiveShadow = true;
      parent.add(shellMesh);
    }
  };

  const headBaseMat = makeBaseFurMat(headTex, 0.87, 0.58, 0.014);
  const torsoBaseMat = makeBaseFurMat(torsoTex, 0.86, 0.56, 0.016);
  const leftLegBaseMat = makeBaseFurMat(leftLegTex, 0.84, 0.55, 0.015);
  const rightLegBaseMat = makeBaseFurMat(rightLegTex, 0.84, 0.55, 0.015);
  const leftHindLegMat = makeBaseFurMat(leftHindLegTex, 0.86, 0.55, 0.015);
  const rightHindLegMat = makeBaseFurMat(rightHindLegTex, 0.86, 0.55, 0.015);
  const tailMat = makeBaseFurMat(tailTex, 0.93, 0.78, 0.024);
  const creamPawMat = makeBaseFurMat(creamFurTex, 0.92, 0.56, 0.014);
  const leftEarMat = makeBaseFurMat(leftEarTex, 0.91, 0.62, 0.014);
  const rightEarMat = makeBaseFurMat(rightEarTex, 0.91, 0.62, 0.014);
  const eyelidMat = makeBaseFurMat(eyelidFurTex, matProfile.eyelidUndercoatShade, 0.42, 0.010);

  const eyelidRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: matProfile.eyelidRimColor,
      roughness: 0.56,
      metalness: 0.0,
    }),
  );

  const noseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: palette.nosePink,
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.38,
      clearcoatRoughness: 0.28,
    }),
  );

  const innerEarMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: palette.earPink,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.32,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(matProfile.innerEarSheenColor),
    }),
  );

  const featureDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: matProfile.mouthCleftColor,
      roughness: 0.48,
      metalness: 0.0,
    }),
  );

  const whiskerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f8f4ec',
      roughness: 0.42,
      transparent: true,
      opacity: 0.72,
    }),
  );

  const eyeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: eyeTex,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
    }),
  );

  // --- Root Hierarchy ---
  const root = new THREE.Group();

  // --- Stage: Sleek Dark Slate Plinth + Heather-Grey Felt Cat Perch (Photo 3 inspired) ---
  const plinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#0e1525',
      roughness: 0.6,
      metalness: 0.22,
    }),
  );
  const plinthMesh = new THREE.Mesh(
    trackGeom(new THREE.CylinderGeometry(1.08, 1.14, 0.075, 56)),
    plinthMat,
  );
  plinthMesh.position.y = -0.258;
  plinthMesh.receiveShadow = true;
  root.add(plinthMesh);

  const accentRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.16,
    }),
  );
  const accentRing = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(1.085, 0.005, 10, 72)),
    accentRingMat,
  );
  accentRing.rotation.x = Math.PI / 2;
  accentRing.position.y = -0.222;
  root.add(accentRing);

  const perchMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: perchTex,
      bumpMap: furBump,
      bumpScale: 0.008,
      roughness: 0.94,
      metalness: 0.0,
      sheen: 0.35,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color('#8e96a8'),
    }),
  );
  const perchMesh = new THREE.Mesh(trackGeom(createFeltPerchGeometry()), perchMat);
  perchMesh.receiveShadow = true;
  perchMesh.castShadow = true;
  root.add(perchMesh);

  // Subtle felt seam trim around perch edge
  const pipingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#464f61',
      roughness: 0.84,
      metalness: 0.0,
    }),
  );
  const pipingMesh = new THREE.Mesh(
    trackGeom(new THREE.TorusGeometry(0.985, 0.013, 12, 64)),
    pipingMat,
  );
  pipingMesh.rotation.x = Math.PI / 2;
  pipingMesh.position.y = -0.105;
  root.add(pipingMesh);

  // Soft contact AO shadow right beneath the cat on the felt perch
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  const contactShadow = new THREE.Mesh(
    trackGeom(new THREE.PlaneGeometry(1.14, 1.14)),
    contactShadowMat,
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.008, 0.01);
  contactShadow.scale.setScalar(build.torsoBodyScale * 0.5 + 0.5);
  root.add(contactShadow);

  // --- Cat Assembly ---
  const catRoot = new THREE.Group();
  catRoot.position.set(0, -0.01, -0.04);
  root.add(catRoot);

  const bodyGroup = new THREE.Group();
  catRoot.add(bodyGroup);

  const invisibleProxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));

  // 1. Unified Anatomical Seated Pear Body + 6-Layer Lengyel Volumetric Fur
  const torsoData = createSeatedTorsoGeometry(build);
  const torsoMesh = new THREE.Mesh(trackGeom(torsoData.geometry), torsoBaseMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);
  attachVolumetricFur(bodyGroup, torsoMesh, torsoTex, 6, 0.026, 0.009, torsoData.furWeights);

  // Lightweight raycast hit proxy for torso/back (avoids intersecting 2,665+ triangles per pointermove)
  // Keep vertical height independent of torsoBodyScale so smaller builds (e.g. Gilbert) have no shoulder dead zone
  const backHitProxy = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(1, 12, 10)),
    invisibleProxyMat,
  );
  backHitProxy.position.set(0, 0.52, -0.01);
  backHitProxy.scale.set(
    0.42 * Math.max(0.88, build.torsoBodyScale),
    0.54,
    0.44 * Math.max(0.88, build.torsoDepthScale),
  );
  tagPettable(backHitProxy, 'back');
  bodyGroup.add(backHitProxy);

  // 2. Full-Length Anatomical Plush Forelegs seamlessly nestled into rounded shoulders (Photo 3!)
  const leftLegData = createAnatomicalForelegGeometry(1, build);
  const leftLegMesh = new THREE.Mesh(trackGeom(leftLegData.geometry), leftLegBaseMat);
  leftLegMesh.position.set(build.forelegX, build.frontPawRestY, build.forelegZ);
  leftLegMesh.castShadow = true;
  leftLegMesh.receiveShadow = true;
  bodyGroup.add(leftLegMesh);
  attachVolumetricFur(bodyGroup, leftLegMesh, leftLegTex, 5, 0.020, 0.006, leftLegData.furWeights);

  const rightLegData = createAnatomicalForelegGeometry(-1, build);
  const rightLegMesh = new THREE.Mesh(trackGeom(rightLegData.geometry), rightLegBaseMat);
  rightLegMesh.position.set(-build.forelegX, build.frontPawRestY, build.forelegZ);
  rightLegMesh.castShadow = true;
  rightLegMesh.receiveShadow = true;
  bodyGroup.add(rightLegMesh);
  attachVolumetricFur(bodyGroup, rightLegMesh, rightLegTex, 5, 0.020, 0.006, rightLegData.furWeights);

  // Sleek realistic rounded feline paws with shared velvety short-hair shell geometries & materials
  const pawGeom = trackGeom(new THREE.SphereGeometry(0.080, 22, 16));
  const pawToeGeom = trackGeom(new THREE.SphereGeometry(0.024, 12, 10));
  const pawShellLayers = [1, 2].map((l) => {
    const frac = l / 2;
    return {
      geom: trackGeom(createFurShellGeometry(pawGeom, 0.006 * frac, 0.0015 * frac * frac)),
      mat: trackMat(
        new THREE.MeshPhysicalMaterial({
          map: creamFurTex,
          alphaMap: furHeightAlpha,
          alphaTest: 0.14 + frac * 0.58,
          color: new THREE.Color().setScalar(0.85 + frac * 0.19),
          roughness: 0.89 - frac * 0.06,
          metalness: 0.0,
          sheen: 0.65 + frac * 0.3,
          sheenRoughness: 0.5,
          sheenColor: sheenTint,
        }),
      ),
    };
  });

  const createNaturalFrontPaw = (): THREE.Group => {
    const paw = new THREE.Group();
    const body = new THREE.Mesh(pawGeom, creamPawMat);
    body.scale.set(0.96, 0.54, 1.28);
    body.castShadow = true;
    body.receiveShadow = true;
    paw.add(body);
    for (const shell of pawShellLayers) {
      const sMesh = new THREE.Mesh(shell.geom, shell.mat);
      sMesh.scale.copy(body.scale);
      sMesh.receiveShadow = true;
      paw.add(sMesh);
    }

    for (const tx of [-0.03, 0, 0.03]) {
      const toe = new THREE.Mesh(pawToeGeom, creamPawMat);
      toe.scale.set(0.96, 0.72, 1.35);
      toe.position.set(tx, -0.01, 0.07);
      toe.castShadow = true;
      toe.receiveShadow = true;
      paw.add(toe);
    }
    paw.scale.setScalar(build.pawScale);
    return paw;
  };

  const leftFrontPawPivot = new THREE.Group();
  leftFrontPawPivot.position.set(build.forelegX, build.frontPawRestY, build.frontPawZ);
  leftFrontPawPivot.rotation.y = 0.09;
  leftFrontPawPivot.add(createNaturalFrontPaw());
  bodyGroup.add(leftFrontPawPivot);

  const rightFrontPawPivot = new THREE.Group();
  rightFrontPawPivot.position.set(-build.forelegX, build.frontPawRestY, build.frontPawZ);
  rightFrontPawPivot.rotation.y = -0.09;
  rightFrontPawPivot.add(createNaturalFrontPaw());
  bodyGroup.add(rightFrontPawPivot);

  // Stout, plush, anatomically folded seated hind legs merging seamlessly into lower haunches
  const addAnatomicalHindLeg = (
    sideSign: 1 | -1,
    mat: THREE.MeshPhysicalMaterial,
    tex: THREE.CanvasTexture,
  ) => {
    const hindData = createAnatomicalHindLegGeometry(sideSign, build);
    const hindMesh = new THREE.Mesh(trackGeom(hindData.geometry), mat);
    hindMesh.castShadow = true;
    hindMesh.receiveShadow = true;
    bodyGroup.add(hindMesh);
    attachVolumetricFur(bodyGroup, hindMesh, tex, 4, 0.016, 0.004, hindData.furWeights);

    // Subtle plush white toes rounding out the front tip of the seated hind paw
    for (const tx of [-0.028, 0, 0.028]) {
      const toe = new THREE.Mesh(pawToeGeom, creamPawMat);
      toe.scale.set(
        0.96 * build.pawScale,
        0.78 * build.pawScale,
        1.32 * build.pawScale,
      );
      toe.position.set(
        sideSign * build.hindToeX + tx * build.pawScale,
        build.hindToeY,
        build.hindToeZ,
      );
      toe.castShadow = true;
      toe.receiveShadow = true;
      bodyGroup.add(toe);
    }
  };

  addAnatomicalHindLeg(1, leftHindLegMat, leftHindLegTex);
  addAnatomicalHindLeg(-1, rightHindLegMat, rightHindLegTex);

  // 3. Articulated Anatomical Head Pivot (nestled deeply & seamlessly into the plush white neck ruff)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, build.headPivotY, build.headPivotZ);
  headPivot.scale.setScalar(build.headScale);
  bodyGroup.add(headPivot);

  const headCenter = new THREE.Group();
  headCenter.position.set(0, 0.180, 0.045);
  headPivot.add(headCenter);

  // Unified sculpted feline cranium + eye sockets + snout + 5-Layer Volumetric Fur
  const headData = createAnatomicalHeadGeometry(build.cheekBoost);
  const headMesh = new THREE.Mesh(trackGeom(headData.geometry), headBaseMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headCenter.add(headMesh);
  attachVolumetricFur(headCenter, headMesh, headTex, 5, 0.015, 0.004, headData.furWeights);

  // Lightweight raycast hit proxies for head & chin (fast O(1) intersection per pointermove)
  const headHitProxy = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(1, 12, 10)),
    invisibleProxyMat,
  );
  headHitProxy.position.set(0, 0.04, 0.02);
  headHitProxy.scale.set(0.34, 0.34, 0.32);
  tagPettable(headHitProxy, 'head');
  headCenter.add(headHitProxy);

  const chinHitProxy = new THREE.Mesh(
    trackGeom(new THREE.SphereGeometry(0.14, 12, 10)),
    invisibleProxyMat,
  );
  chinHitProxy.position.set(0, -0.095, 0.25);
  tagPettable(chinHitProxy, 'chin');
  headCenter.add(chinHitProxy);

  // Realistic dark espresso-chocolate sculpted feline nose leather embedded flush on the blunt snout front
  const noseGeom = trackGeom(new THREE.SphereGeometry(0.025, 18, 14));
  const nosePos = noseGeom.attributes.position;
  for (let i = 0; i < nosePos.count; i++) {
    let x = nosePos.getX(i);
    const y = nosePos.getY(i);
    const z = nosePos.getZ(i);
    const t = (y / 0.025 + 1) * 0.5;
    x *= 0.58 + t * 0.72;
    nosePos.setXYZ(i, x, y * 0.68, z * 0.42);
  }
  noseGeom.computeVertexNormals();
  const noseMesh = new THREE.Mesh(noseGeom, noseMat);
  noseMesh.position.set(0, -0.044, 0.299);
  headCenter.add(noseMesh);

  // Subtle realistic feline mouth cleft (delicate & understated — NOT a thick cartoon :3 wire!)
  const makeLipLine = (sign: 1 | -1): THREE.Mesh => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.058, 0.299),
      new THREE.Vector3(sign * 0.011, -0.076, 0.298),
      new THREE.Vector3(sign * 0.036, -0.085, 0.294),
      new THREE.Vector3(sign * 0.062, -0.081, 0.281),
    ]);
    return new THREE.Mesh(
      trackGeom(new THREE.TubeGeometry(curve, 12, 0.0028, 6, false)),
      featureDarkMat,
    );
  };
  headCenter.add(makeLipLine(1));
  headCenter.add(makeLipLine(-1));

  // Ultra-fine natural drooping white feline whiskers (5 per cheek + 2 tiny brow hairs), merged into 1 draw call
  const whiskerGeoms: THREE.BufferGeometry[] = [];
  const addWhisker = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    radius: number,
  ) => {
    const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
    whiskerGeoms.push(new THREE.TubeGeometry(curve, 10, radius, 5, false));
  };

  for (const sign of [1, -1] as const) {
    addWhisker(
      new THREE.Vector3(sign * 0.064, -0.056, 0.285),
      new THREE.Vector3(sign * 0.188, -0.054, 0.268),
      new THREE.Vector3(sign * 0.33, -0.078, 0.220),
      0.0014,
    );
    addWhisker(
      new THREE.Vector3(sign * 0.068, -0.066, 0.286),
      new THREE.Vector3(sign * 0.208, -0.068, 0.264),
      new THREE.Vector3(sign * 0.365, -0.104, 0.208),
      0.0016,
    );
    addWhisker(
      new THREE.Vector3(sign * 0.066, -0.076, 0.283),
      new THREE.Vector3(sign * 0.212, -0.090, 0.258),
      new THREE.Vector3(sign * 0.365, -0.135, 0.198),
      0.0016,
    );
    addWhisker(
      new THREE.Vector3(sign * 0.060, -0.086, 0.278),
      new THREE.Vector3(sign * 0.188, -0.112, 0.252),
      new THREE.Vector3(sign * 0.32, -0.162, 0.196),
      0.0014,
    );
    addWhisker(
      new THREE.Vector3(sign * 0.055, -0.094, 0.274),
      new THREE.Vector3(sign * 0.158, -0.128, 0.246),
      new THREE.Vector3(sign * 0.265, -0.175, 0.200),
      0.0012,
    );
    // Delicate feline superciliary brow whiskers rising above each eye
    addWhisker(
      new THREE.Vector3(sign * 0.078, 0.105, 0.225),
      new THREE.Vector3(sign * 0.135, 0.175, 0.215),
      new THREE.Vector3(sign * 0.205, 0.218, 0.182),
      0.0010,
    );
    addWhisker(
      new THREE.Vector3(sign * 0.096, 0.096, 0.218),
      new THREE.Vector3(sign * 0.165, 0.148, 0.205),
      new THREE.Vector3(sign * 0.242, 0.178, 0.168),
      0.0009,
    );
  }

  headCenter.add(new THREE.Mesh(trackGeom(mergeTubeGeometries(whiskerGeoms)), whiskerMat));

  // --- Large Expressive Recessed Glossy Almond Eyes with Flush Non-Bulging Furry Eyelids ---
  const eyeballGeom = trackGeom(new THREE.SphereGeometry(0.072, 28, 22));
  const upperLidGeom = trackGeom(
    new THREE.SphereGeometry(0.0755, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
  );
  const lowerLidGeom = trackGeom(
    new THREE.SphereGeometry(0.0750, 22, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
  );
  const lidRimGeom = trackGeom(new THREE.TorusGeometry(0.0755, 0.0018, 8, 28));

  const buildRealisticEye = (sign: 1 | -1) => {
    const socket = new THREE.Group();
    socket.position.set(sign * 0.105, 0.020, 0.186);
    socket.rotation.set(-0.02, sign * 0.34, sign * 0.05);
    headCenter.add(socket);

    // Shallow lens scale on parent assembly keeps eyeball & rotating eyelids strictly concentric and flush with face!
    const eyeAssembly = new THREE.Group();
    eyeAssembly.scale.set(1.06, 1.0, 0.56);
    socket.add(eyeAssembly);

    const eyeBallGroup = new THREE.Group();
    eyeAssembly.add(eyeBallGroup);

    const eyeball = new THREE.Mesh(eyeballGeom, eyeMat);
    eyeBallGroup.add(eyeball);

    // Animated furry upper eyelid (glides flush along eye contour from open -0.64 -> soft closed +0.16)
    const upperLid = new THREE.Group();
    const upperCap = new THREE.Mesh(upperLidGeom, eyelidMat);
    upperCap.receiveShadow = true;
    upperLid.add(upperCap);

    const upperRim = new THREE.Mesh(lidRimGeom, eyelidRimMat);
    upperRim.rotation.x = Math.PI / 2;
    upperLid.add(upperRim);
    upperLid.rotation.x = -0.64;
    eyeAssembly.add(upperLid);

    // Animated furry lower eyelid
    const lowerLid = new THREE.Group();
    const lowerCap = new THREE.Mesh(lowerLidGeom, eyelidMat);
    lowerCap.receiveShadow = true;
    lowerLid.add(lowerCap);

    const lowerRim = new THREE.Mesh(lidRimGeom, eyelidRimMat);
    lowerRim.rotation.x = Math.PI / 2;
    lowerLid.add(lowerRim);
    lowerLid.rotation.x = 0.68;
    eyeAssembly.add(lowerLid);

    return { eyeBallGroup, upperLid, lowerLid };
  };

  const leftEye = buildRealisticEye(1);
  const rightEye = buildRealisticEye(-1);

  // --- Low-Set Wide-Base Domestic Shorthair Ears (embedded deeply into the upper skull) ---
  const outerEarData = createSculptedEarGeometry(build.earHeight);
  const outerEarGeom = trackGeom(outerEarData.geometry);
  const innerEarGeom = trackGeom(createInnerEarGeometry());
  const earBaseTiltZ = build.earBaseTiltZ;
  const earHairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: matProfile.earHairColor,
      roughness: 0.76,
      transparent: true,
      opacity: 0.82,
    }),
  );

  const earShellGeoms = [1, 2, 3].map((l) => {
    const frac = l / 3;
    return trackGeom(
      createFurShellGeometry(outerEarGeom, 0.007 * frac, 0.002 * frac * frac, outerEarData.furWeights),
    );
  });

  const buildEar = (
    sign: 1 | -1,
    earMat: THREE.MeshPhysicalMaterial,
    earTex: THREE.CanvasTexture,
  ): THREE.Group => {
    const pivot = new THREE.Group();
    // Seated inward & deep inside the upper skull so the entire base ring stays embedded from all angles (including low/bottom pitch)
    pivot.position.set(sign * 0.118, 0.108, -0.014);
    pivot.rotation.set(0.08, sign * 0.18, -sign * earBaseTiltZ);
    headCenter.add(pivot);

    const outer = new THREE.Mesh(outerEarGeom, earMat);
    outer.castShadow = true;
    outer.receiveShadow = true;
    pivot.add(outer);

    for (let l = 1; l <= earShellGeoms.length; l++) {
      const frac = l / earShellGeoms.length;
      const shellMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          map: earTex,
          alphaMap: furHeightAlpha,
          alphaTest: 0.14 + frac * 0.58,
          color: new THREE.Color().setScalar(0.85 + frac * 0.19),
          roughness: 0.89 - frac * 0.06,
          metalness: 0.0,
          sheen: 0.65 + frac * 0.3,
          sheenRoughness: 0.5,
          sheenColor: sheenTint,
        }),
      );
      const shellMesh = new THREE.Mesh(earShellGeoms[l - 1], shellMat);
      shellMesh.receiveShadow = true;
      pivot.add(shellMesh);
    }

    const inner = new THREE.Mesh(innerEarGeom, innerEarMat);
    pivot.add(inner);

    // Soft pale cream inner-ear hair furnishings merged into 1 draw call per ear
    const wispGeoms: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 4; k++) {
      const yBase = 0.078 + k * 0.021;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-sign * 0.052, yBase, 0.022),
        new THREE.Vector3(-sign * 0.010, yBase + 0.009, 0.032),
        new THREE.Vector3(sign * 0.022, yBase + 0.016, 0.024),
      );
      wispGeoms.push(new THREE.TubeGeometry(curve, 7, 0.0022 - k * 0.0002, 5, false));
    }
    pivot.add(new THREE.Mesh(trackGeom(mergeTubeGeometries(wispGeoms)), earHairMat));

    return pivot;
  };

  const leftEarPivot = buildEar(1, leftEarMat, leftEarTex);
  const rightEarPivot = buildEar(-1, rightEarMat, rightEarTex);

  // --- 4. Seamless Continuous Animated Volumetric-Fur Tail ---
  const animatedTail = new SmoothAnimatedTail(
    tailMat,
    tailTex,
    furHeightAlpha,
    sheenTint,
    build.tailRadiusScale,
    build.tailCurveScale,
  );
  tagPettable(animatedTail.mesh, 'tail');
  bodyGroup.add(animatedTail.group);

  const dispose = () => {
    animatedTail.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    // Shared & coat textures stay cached across cat tab switches
  };

  return {
    root,
    bodyGroup,
    headPivot,
    leftEarPivot,
    rightEarPivot,
    leftEyeBall: leftEye.eyeBallGroup,
    rightEyeBall: rightEye.eyeBallGroup,
    leftUpperLid: leftEye.upperLid,
    rightUpperLid: rightEye.upperLid,
    leftLowerLid: leftEye.lowerLid,
    rightLowerLid: rightEye.lowerLid,
    leftFrontPawPivot,
    rightFrontPawPivot,
    frontPawRestY: build.frontPawRestY,
    earBaseTiltZ,
    pettableMeshes,
    updateTail: (dt, purrLevel, tailPlayPulse) =>
      animatedTail.update(dt, purrLevel, tailPlayPulse),
    dispose,
  };
}
