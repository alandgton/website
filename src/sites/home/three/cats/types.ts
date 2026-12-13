import type * as THREE from 'three';
import type { CatCoatPalette, CatId } from '../../config/home.config';

export interface CatBuildProfile {
  torsoBodyScale: number;
  torsoNeckScale: number;
  torsoDepthScale: number;
  headScale: number;
  headPivotY: number;
  headPivotZ: number;
  cheekBoost: number;
  earHeight: number;
  earBaseTiltZ: number;
  forelegRadiusScale: number;
  forelegCurveZScale: number;
  forelegX: number;
  forelegZ: number;
  frontPawRestY: number;
  frontPawZ: number;
  pawScale: number;
  hindXScale: number;
  hindZScale: number;
  hindRadiusScale: number;
  hindToeX: number;
  hindToeY: number;
  hindToeZ: number;
  tailRadiusScale: number;
  tailCurveScale: number;
}

export interface CatMaterialProfile {
  sheenTint: string;
  eyelidUndercoatShade: number;
  eyelidRimColor: string;
  innerEarSheenColor: string;
  mouthCleftColor: string;
  earHairColor: string;
}

export interface CatCoatTextures {
  head: THREE.CanvasTexture;
  torso: THREE.CanvasTexture;
  leftForeleg: THREE.CanvasTexture;
  rightForeleg: THREE.CanvasTexture;
  leftHindLeg: THREE.CanvasTexture;
  rightHindLeg: THREE.CanvasTexture;
  tail: THREE.CanvasTexture;
  creamFur: THREE.CanvasTexture;
  leftEar: THREE.CanvasTexture;
  rightEar: THREE.CanvasTexture;
  eyelidFur: THREE.CanvasTexture;
}

export interface CatDefinition {
  id: CatId;
  build: CatBuildProfile;
  materials: CatMaterialProfile;
  createCoatTextures: (palette: CatCoatPalette, coatW: number, coatH: number) => CatCoatTextures;
}
