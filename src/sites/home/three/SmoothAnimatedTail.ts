import * as THREE from 'three';
import { clamp } from './sharedTextures';

/**
 * Single continuous smooth procedural tail mesh + 2 dynamic volumetric alphaTest fur shells
 * driven synchronously by an animated CatmullRomCurve3 so the tail is just as plush as the torso!
 */
export class SmoothAnimatedTail {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly shellGeometries: THREE.BufferGeometry[] = [];
  private readonly shellMaterials: THREE.Material[] = [];
  private readonly shellRadiusScales = [1.11, 1.22];
  private readonly lengthSegs = 34;
  private readonly radialSegs = 16;
  private readonly radiusScale: number;
  private readonly curveScale: number;
  private readonly controlPoints: THREE.Vector3[] = [];
  private readonly curve: THREE.CatmullRomCurve3;

  private readonly pt = new THREE.Vector3();
  private readonly tan = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly binormal = new THREE.Vector3();
  private readonly prevTan = new THREE.Vector3();
  private readonly rotAxis = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly refUp = new THREE.Vector3(0, 1, 0);

  // Continuous phase-integrated motion state (eliminates frequency-change phase jumps!)
  private phase = 0;
  private bobPhase = 0;
  private smoothedAmp = 0.062;
  private smoothedLift = 0;

  // Precomputed trig tables and cached buffer attributes (zero per-frame allocations or computeVertexNormals)
  private readonly cosPhi: Float32Array;
  private readonly sinPhi: Float32Array;
  private readonly basePosAttr: THREE.BufferAttribute;
  private readonly basePosArr: Float32Array;
  private readonly baseNormAttr: THREE.BufferAttribute;
  private readonly baseNormArr: Float32Array;
  private readonly shellPosAttrs: THREE.BufferAttribute[] = [];
  private readonly shellPosArrs: Float32Array[] = [];
  private readonly shellNormAttrs: THREE.BufferAttribute[] = [];
  private readonly shellNormArrs: Float32Array[] = [];
  private bboxFrameCounter = 0;

  constructor(
    baseMaterial: THREE.Material,
    tailTex: THREE.CanvasTexture,
    furHeightAlpha: THREE.CanvasTexture,
    sheenTint: THREE.Color,
    radiusScale = 1.0,
    curveScale = 1.0,
  ) {
    this.radiusScale = radiusScale;
    this.curveScale = curveScale;
    const rings = this.lengthSegs + 1;
    const cols = this.radialSegs + 1;
    const vertexCount = rings * cols;
    const uvs = new Float32Array(vertexCount * 2);
    const indices: number[] = [];

    this.cosPhi = new Float32Array(cols);
    this.sinPhi = new Float32Array(cols);
    for (let j = 0; j < cols; j++) {
      const phi = (j / this.radialSegs) * Math.PI * 2;
      this.cosPhi[j] = Math.cos(phi);
      this.sinPhi[j] = Math.sin(phi);
    }

    for (let i = 0; i < rings; i++) {
      const v = i / this.lengthSegs;
      for (let j = 0; j < cols; j++) {
        const u = j / this.radialSegs;
        const idx = i * cols + j;
        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = v;
      }
    }

    for (let i = 0; i < this.lengthSegs; i++) {
      for (let j = 0; j < this.radialSegs; j++) {
        const a = i * cols + j;
        const b = (i + 1) * cols + j;
        const c = (i + 1) * cols + (j + 1);
        const d = i * cols + (j + 1);
        // Outward-facing CCW winding: (d - a) x (b - a) = binormal x tan = +normal
        indices.push(a, d, b);
        indices.push(b, d, c);
      }
    }

    const createTubeGeom = (): THREE.BufferGeometry => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs.slice(), 2));
      g.setIndex(indices);
      return g;
    };

    this.geometry = createTubeGeom();
    this.basePosAttr = this.geometry.attributes.position as THREE.BufferAttribute;
    this.basePosArr = this.basePosAttr.array as Float32Array;
    this.baseNormAttr = this.geometry.attributes.normal as THREE.BufferAttribute;
    this.baseNormArr = this.baseNormAttr.array as Float32Array;

    for (let k = 0; k < 6; k++) {
      this.controlPoints.push(new THREE.Vector3());
    }
    this.curve = new THREE.CatmullRomCurve3(this.controlPoints, false, 'centripetal');

    this.mesh = new THREE.Mesh(this.geometry, baseMaterial);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    // 2 lightweight volumetric fur shells tracking the animated spline in lockstep
    const shellConfigs = [
      { alphaTest: 0.28, aoShade: 0.94, sheen: 0.72 },
      { alphaTest: 0.56, aoShade: 1.03, sheen: 0.88 },
    ];
    for (const cfg of shellConfigs) {
      const sGeom = createTubeGeom();
      const sPosAttr = sGeom.attributes.position as THREE.BufferAttribute;
      const sNormAttr = sGeom.attributes.normal as THREE.BufferAttribute;
      const sMat = new THREE.MeshPhysicalMaterial({
        map: tailTex,
        alphaMap: furHeightAlpha,
        alphaTest: cfg.alphaTest,
        color: new THREE.Color().setScalar(cfg.aoShade),
        roughness: 0.86,
        metalness: 0.0,
        sheen: cfg.sheen,
        sheenRoughness: 0.52,
        sheenColor: sheenTint,
      });
      const sMesh = new THREE.Mesh(sGeom, sMat);
      sMesh.receiveShadow = true;
      sMesh.frustumCulled = false;
      this.shellGeometries.push(sGeom);
      this.shellMaterials.push(sMat);
      this.shellPosAttrs.push(sPosAttr);
      this.shellPosArrs.push(sPosAttr.array as Float32Array);
      this.shellNormAttrs.push(sNormAttr);
      this.shellNormArrs.push(sNormAttr.array as Float32Array);
      this.group.add(sMesh);
    }

    this.update(0, 0, 0);
  }

  private radiusAt(t: number): number {
    const baseBody = (0.062 + 0.015 * Math.sin(t * Math.PI * 0.85)) * this.radiusScale;
    if (t < 0.06) {
      const baseT = t / 0.06;
      return baseBody * Math.max(0.02, Math.sin(baseT * Math.PI * 0.5));
    }
    if (t > 0.9) {
      const capT = (t - 0.9) / 0.1;
      return baseBody * Math.sqrt(Math.max(0.0004, 1 - capT * capT));
    }
    return baseBody;
  }

  update(dt: number, purrLevel: number, tailPlayPulse: number): void {
    // Calm, strictly capped feline tail sway matching the relaxed neutral pace
    const speed = clamp(1.45 + purrLevel * 0.18 + tailPlayPulse * 0.22, 1.45, 1.8);
    const targetAmp = clamp(0.062 + purrLevel * 0.012 + tailPlayPulse * 0.016, 0.062, 0.085);
    const targetLift = clamp(purrLevel * 0.12, 0, 0.12);

    const smoothK = 1 - Math.exp(-5.0 * dt);
    this.smoothedAmp += (targetAmp - this.smoothedAmp) * smoothK;
    this.smoothedLift += (targetLift - this.smoothedLift) * smoothK;

    // Integrate phase smoothly so transitions never cause sudden whipping
    this.phase += dt * speed;
    this.bobPhase += dt * (speed * 0.85);

    const swayAmp = this.smoothedAmp;
    const happyLift = this.smoothedLift;

    const w1 = Math.sin(this.phase - 0.4) * swayAmp;
    const w2 = Math.sin(this.phase - 1.1) * swayAmp * 1.25;
    const w3 = Math.sin(this.phase - 1.9) * swayAmp * 1.5;
    const tipBob = Math.cos(this.bobPhase - 1.5) * swayAmp * 0.55;

    // Graceful low-resting S-curve emerging cleanly out of the compact rounded lower rump
    const cs = this.curveScale;
    this.controlPoints[0].set(0.0, 0.21, -0.22 * cs);
    this.controlPoints[1].set(0.08 * cs, 0.12, -0.45 * cs);
    this.controlPoints[2].set((0.36 + w1 * 0.55) * cs, 0.15 + happyLift * 0.25, (-0.43 + w1 * 0.3) * cs);
    this.controlPoints[3].set((0.60 + w2 * 0.75) * cs, 0.28 + happyLift * 0.65, (-0.25 + w2 * 0.4) * cs);
    this.controlPoints[4].set((0.68 + w3 * 0.9) * cs, 0.45 + happyLift * 1.05 + tipBob * 0.5, (-0.04 + w3 * 0.48) * cs);
    this.controlPoints[5].set((0.62 + w3 * 1.1) * cs, 0.60 + happyLift * 1.25 + tipBob, (0.13 + w3 * 0.6) * cs);

    const posArr = this.basePosArr;
    const normArr = this.baseNormArr;
    const s0PosArr = this.shellPosArrs[0];
    const s1PosArr = this.shellPosArrs[1];
    const s0NormArr = this.shellNormArrs[0];
    const s1NormArr = this.shellNormArrs[1];
    const rings = this.lengthSegs + 1;
    const cols = this.radialSegs + 1;
    const s0Scale = this.shellRadiusScales[0];
    const s1Scale = this.shellRadiusScales[1];

    for (let i = 0; i < rings; i++) {
      const t = i / this.lengthSegs;
      this.curve.getPoint(t, this.pt);
      this.curve.getTangent(t, this.tan).normalize();

      if (i === 0) {
        this.normal.crossVectors(this.refUp, this.tan);
        if (this.normal.lengthSq() < 1e-4) this.normal.set(1, 0, 0);
        else this.normal.normalize();
        this.binormal.crossVectors(this.tan, this.normal).normalize();
      } else {
        this.rotAxis.crossVectors(this.prevTan, this.tan);
        const sinA = this.rotAxis.length();
        if (sinA > 1e-5) {
          this.rotAxis.divideScalar(sinA);
          const cosA = clamp(this.prevTan.dot(this.tan), -1, 1);
          this.quat.setFromAxisAngle(this.rotAxis, Math.acos(cosA));
          this.normal.applyQuaternion(this.quat).normalize();
        }
        this.binormal.crossVectors(this.tan, this.normal).normalize();
      }
      this.prevTan.copy(this.tan);

      const r = this.radiusAt(t);
      const px = this.pt.x;
      const py = this.pt.y;
      const pz = this.pt.z;
      const nx0 = this.normal.x;
      const ny0 = this.normal.y;
      const nz0 = this.normal.z;
      const bx0 = this.binormal.x;
      const by0 = this.binormal.y;
      const bz0 = this.binormal.z;

      for (let j = 0; j < cols; j++) {
        const cPhi = this.cosPhi[j];
        const sPhi = this.sinPhi[j];
        // Analytical radial unit normal (eliminates 3x computeVertexNormals per frame)
        const unx = nx0 * cPhi + bx0 * sPhi;
        const uny = ny0 * cPhi + by0 * sPhi;
        const unz = nz0 * cPhi + bz0 * sPhi;
        const dx = unx * r;
        const dy = uny * r;
        const dz = unz * r;
        const vIdx = (i * cols + j) * 3;

        posArr[vIdx] = px + dx;
        posArr[vIdx + 1] = py + dy;
        posArr[vIdx + 2] = pz + dz;
        normArr[vIdx] = unx;
        normArr[vIdx + 1] = uny;
        normArr[vIdx + 2] = unz;

        s0PosArr[vIdx] = px + dx * s0Scale;
        s0PosArr[vIdx + 1] = py + dy * s0Scale;
        s0PosArr[vIdx + 2] = pz + dz * s0Scale;
        s0NormArr[vIdx] = unx;
        s0NormArr[vIdx + 1] = uny;
        s0NormArr[vIdx + 2] = unz;

        s1PosArr[vIdx] = px + dx * s1Scale;
        s1PosArr[vIdx + 1] = py + dy * s1Scale;
        s1PosArr[vIdx + 2] = pz + dz * s1Scale;
        s1NormArr[vIdx] = unx;
        s1NormArr[vIdx + 1] = uny;
        s1NormArr[vIdx + 2] = unz;
      }
    }

    this.basePosAttr.needsUpdate = true;
    this.baseNormAttr.needsUpdate = true;
    this.shellPosAttrs[0].needsUpdate = true;
    this.shellPosAttrs[1].needsUpdate = true;
    this.shellNormAttrs[0].needsUpdate = true;
    this.shellNormAttrs[1].needsUpdate = true;

    // Keep raycast broad-phase bounding sphere in sync as tail lifts/sways
    if (this.bboxFrameCounter === 0 || (this.bboxFrameCounter & 15) === 0) {
      this.geometry.computeBoundingSphere();
    }
    this.bboxFrameCounter++;
  }

  dispose(): void {
    this.geometry.dispose();
    for (const g of this.shellGeometries) g.dispose();
    for (const m of this.shellMaterials) m.dispose();
  }
}
