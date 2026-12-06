import * as THREE from 'three';
import type {WorldPose} from '../animations';
import {stepClothChain, type ClothNode} from '../clothPhysics';
import {ENCHANTMENT_SPECS, FIGHTER_SPECS} from '../constants';
import type {
  ElementStyle,
  FighterAction,
  HeadgearId,
  TrailPoint,
  TrailStyleId,
  WeaponEnchantment,
  WeaponSilhouetteId,
} from '../types';
import {
  _color,
  _color2,
  _up,
  _vA,
  _vB,
  _vDir,
  getTrailColors,
  orientSegment,
  orientWeaponRoot,
  SharedGeometries,
  toWorldX,
  toWorldY,
  WORLD_SCALE,
} from './shared';

export interface FighterRigUpdateParams {
  pose: WorldPose;
  rootX: number;
  rootY: number;
  facing: 1 | -1;
  style: ElementStyle;
  elapsed: number;
  action: FighterAction;
  scale?: number;
  isDisarmed?: boolean;
  isBoss?: boolean;
  alpha?: number;
  hitFlash?: boolean;
  blockActive?: boolean;
  parryFlash?: boolean;
  ironWillFlash?: boolean;
  counterStance?: boolean;
  stoneArmor?: boolean;
  glacialMirror?: boolean;
  solarFlareFlash?: boolean;
  chillActive?: boolean;
  isEnergized?: boolean;
  isAttackGlow?: boolean;
  enchantment?: WeaponEnchantment;
  headgear?: HeadgearId;
  trailStyle?: TrailStyleId;
  weaponStyle?: WeaponSilhouetteId;
  weaponTrail?: TrailPoint[];
  offhandTrail?: TrailPoint[];
  kickTrail?: TrailPoint[];
  clothKey: string;
  windVx?: number;
  /** Optional Raid Titan shield ratio 0..1 (>0 shows rotating energy dome). */
  raidShieldRatio?: number;
  raidStaggered?: boolean;
  /** Optional Z plane offset (e.g. for Tag Assist actors entering slightly behind). */
  zOffset?: number;
}

/** Dynamic reusable triangle-strip ribbon updated in-place (zero per-frame GC). */
class DynamicRibbon3D {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.BufferGeometry;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly pos: Float32Array;
  private readonly maxSegs: number;

  constructor(
    maxSegs: number,
    opts: {
      color?: THREE.ColorRepresentation;
      opacity?: number;
      additive?: boolean;
    } = {},
  ) {
    this.maxSegs = maxSegs;
    const vertCount = maxSegs * 2;
    this.pos = new Float32Array(vertCount * 3);
    const indices: number[] = [];
    for (let i = 0; i < maxSegs - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setIndex(indices);
    this.geo.setDrawRange(0, 0);

    this.mat = new THREE.MeshBasicMaterial({
      color: opts.color ?? 0xffffff,
      transparent: true,
      opacity: opts.opacity ?? 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = opts.additive ? 6 : 3;
  }

  /** Updates from a 2D Verlet cloth node chain (pixel space) with subtle 3D wave Z. */
  updateFromCloth(
    nodes: ClothNode[],
    zBase: number,
    baseHalfW: number,
    tipHalfW: number,
    colorHex: string,
    opacity: number,
    elapsed: number,
    phase = 0,
  ) {
    const n = Math.min(nodes.length, this.maxSegs);
    if (n < 2) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    this.mat.color.set(colorHex);
    this.mat.opacity = opacity;

    const p = this.pos;
    for (let i = 0; i < n; i++) {
      const prev = nodes[Math.max(0, i - 1)];
      const next = nodes[Math.min(n - 1, i + 1)];
      let tx = next.x - prev.x;
      let ty = next.y - prev.y;
      const tLen = Math.hypot(tx, ty) || 1;
      tx /= tLen;
      ty /= tLen;
      // Normal in pixel space (inverted Y in world)
      const nx = -ty;
      const ny = tx;
      const frac = i / (n - 1);
      const hw = (baseHalfW + (tipHalfW - baseHalfW) * frac) * WORLD_SCALE;
      const wx = toWorldX(nodes[i].x);
      const wy = toWorldY(nodes[i].y);
      const wz =
        zBase + Math.sin(elapsed * 8.5 - i * 1.1 + phase) * 0.032 * frac;

      const idx = i * 6;
      p[idx] = wx + nx * hw;
      p[idx + 1] = wy - ny * hw;
      p[idx + 2] = wz + 0.008;
      p[idx + 3] = wx - nx * hw;
      p[idx + 4] = wy + ny * hw;
      p[idx + 5] = wz - 0.008;
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.geo.setDrawRange(0, (n - 1) * 6);
  }

  /** Updates from TrailPoint[] (base -> tip samples in pixel space) for sweeping 3D slash arcs. */
  updateFromTrail(
    trail: TrailPoint[] | undefined,
    zBase: number,
    colorHex: string,
    maxOpacity: number,
    isSecondaryCore = false,
  ) {
    if (!trail || trail.length < 2) {
      this.mesh.visible = false;
      return;
    }
    const n = Math.min(trail.length, this.maxSegs);
    const start = trail.length - n;
    let peakAlpha = 0;
    const p = this.pos;

    for (let i = 0; i < n; i++) {
      const pt = trail[start + i];
      const frac = i / (n - 1);
      if (pt.alpha > peakAlpha) peakAlpha = pt.alpha;

      const bx = toWorldX(pt.x1);
      const by = toWorldY(pt.y1);
      const tx = toWorldX(pt.x2);
      const ty = toWorldY(pt.y2);

      // Taper the base inward toward the tip at the tail of the ribbon
      const innerLerp = isSecondaryCore
        ? 0.58 + (1 - frac) * 0.34
        : 0.08 + (1 - frac) * 0.72;
      const ix = bx + (tx - bx) * innerLerp;
      const iy = by + (ty - by) * innerLerp;

      // Slight graceful forward Z curve along the swing arc
      const arcZ = zBase + Math.sin(frac * Math.PI) * 0.14;

      const idx = i * 6;
      p[idx] = tx;
      p[idx + 1] = ty;
      p[idx + 2] = arcZ;
      p[idx + 3] = ix;
      p[idx + 4] = iy;
      p[idx + 5] = arcZ * 0.6;
    }

    if (peakAlpha < 0.03) {
      this.mesh.visible = false;
      return;
    }

    this.mesh.visible = true;
    this.mat.color.set(colorHex);
    this.mat.opacity = Math.min(1, peakAlpha * maxOpacity);
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.geo.setDrawRange(0, (n - 1) * 6);
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

export interface BuiltWeapon3D {
  group: THREE.Group;
  edgeMat: THREE.MeshStandardMaterial;
  bladeMat: THREE.MeshStandardMaterial;
  handleMat: THREE.MeshStandardMaterial;
}

/**
 * Builds a rich composite 3D weapon aligned from Y = 0 (grip/base) to Y = 1 (tip).
 * Reused for both active FighterRig3D hands and spinning disarmed weapons on the floor.
 */
export function buildWeaponMesh3D(
  style: ElementStyle,
  weaponStyle: WeaponSilhouetteId | undefined,
  geos: SharedGeometries,
): BuiltWeapon3D {
  const spec = FIGHTER_SPECS[style];
  const group = new THREE.Group();

  const isGilded = weaponStyle === 'master_gilded';
  const isEclipse = weaponStyle === 'grandmaster_eclipse';

  const handleMat = new THREE.MeshStandardMaterial({
    color: isGilded ? 0x3b2a14 : 0x1a1622,
    roughness: 0.72,
    metalness: 0.25,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: isGilded ? 0xf5cf6b : isEclipse ? 0x261436 : 0xb8c2d1,
    roughness: isGilded ? 0.22 : 0.28,
    metalness: 0.88,
    emissive: isEclipse ? 0x581c87 : 0x000000,
    emissiveIntensity: isEclipse ? 0.4 : 0,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: spec.accentSecondary,
    emissive: isGilded ? 0xfacc15 : isEclipse ? 0xe879f9 : spec.accentPrimary,
    emissiveIntensity: 1.55,
    roughness: 0.2,
    metalness: 0.5,
  });

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    px: number,
    py: number,
    pz: number,
    rz = 0,
    rx = 0,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    if (rz) m.rotation.z = rz;
    if (rx) m.rotation.x = rx;
    group.add(m);
    return m;
  };

  // Unlockable Raid Boss weapon silhouettes override base silhouette
  if (weaponStyle === 'colossus_cleaver') {
    addPart(geos.cylinder, handleMat, 0.028, 0.28, 0.028, 0, 0.14, 0);
    addPart(geos.box, bladeMat, 0.16, 0.62, 0.036, 0.035, 0.6, 0);
    addPart(geos.box, edgeMat, 0.045, 0.64, 0.042, 0.11, 0.61, 0);
    addPart(geos.cone, bladeMat, 0.1, 0.2, 0.036, 0.03, 0.96, 0, -0.2);
    addPart(geos.box, edgeMat, 0.18, 0.04, 0.07, 0, 0.28, 0);
    return {group, edgeMat, bladeMat, handleMat};
  }
  if (weaponStyle === 'leviathan_trident') {
    addPart(geos.cylinder, handleMat, 0.02, 0.72, 0.02, 0, 0.36, 0);
    addPart(geos.box, bladeMat, 0.18, 0.038, 0.04, 0, 0.72, 0);
    addPart(geos.cone, edgeMat, 0.034, 0.28, 0.022, 0, 0.88, 0);
    addPart(geos.cone, bladeMat, 0.024, 0.22, 0.02, -0.075, 0.84, 0, 0.16);
    addPart(geos.cone, bladeMat, 0.024, 0.22, 0.02, 0.075, 0.84, 0, -0.16);
    addPart(geos.torus, edgeMat, 0.042, 0.042, 0.042, 0, 0.68, 0, 0, Math.PI * 0.5);
    return {group, edgeMat, bladeMat, handleMat};
  }
  if (weaponStyle === 'archon_scythe') {
    addPart(geos.cylinder, handleMat, 0.022, 0.88, 0.022, 0, 0.44, 0);
    addPart(geos.torus, edgeMat, 0.06, 0.06, 0.06, 0, 0.88, 0);
    addPart(geos.box, bladeMat, 0.34, 0.075, 0.024, 0.16, 0.88, 0, -0.32);
    addPart(geos.cone, edgeMat, 0.055, 0.24, 0.022, 0.36, 0.75, 0, -2.25);
    addPart(geos.box, edgeMat, 0.32, 0.024, 0.028, 0.16, 0.845, 0, -0.32);
    return {group, edgeMat, bladeMat, handleMat};
  }

  switch (style) {
    case 'fire': {
      // Kazan — Katana
      addPart(geos.cylinder, handleMat, 0.018, 0.24, 0.022, 0, 0.1, 0);
      addPart(geos.cylinder, edgeMat, 0.056, 0.018, 0.056, 0, 0.22, 0);
      addPart(geos.box, bladeMat, 0.036, 0.42, 0.014, 0.004, 0.44, 0, -0.025);
      addPart(geos.box, bladeMat, 0.032, 0.32, 0.012, 0.018, 0.78, 0, -0.06);
      addPart(geos.cone, bladeMat, 0.022, 0.11, 0.011, 0.032, 0.98, 0, -0.11);
      addPart(geos.box, edgeMat, 0.012, 0.72, 0.016, 0.026, 0.59, 0, -0.042);
      break;
    }
    case 'earth': {
      // Tetsu — Warhammer
      addPart(geos.cylinder, handleMat, 0.026, 0.78, 0.026, 0, 0.39, 0);
      addPart(geos.cylinder, bladeMat, 0.038, 0.06, 0.038, 0, 0.02, 0);
      addPart(geos.box, bladeMat, 0.28, 0.22, 0.18, 0, 0.86, 0);
      addPart(geos.box, bladeMat, 0.32, 0.15, 0.14, 0, 0.86, 0);
      addPart(geos.box, edgeMat, 0.33, 0.032, 0.19, 0, 0.86, 0);
      addPart(geos.cone, edgeMat, 0.06, 0.12, 0.06, 0, 1.02, 0);
      break;
    }
    case 'water': {
      // Kaito — Chained Spear
      addPart(geos.cylinder, handleMat, 0.017, 0.76, 0.017, 0, 0.38, 0);
      addPart(geos.cylinder, edgeMat, 0.03, 0.045, 0.03, 0, 0.76, 0);
      addPart(geos.cone, bladeMat, 0.042, 0.24, 0.016, 0, 0.9, 0);
      addPart(geos.cone, edgeMat, 0.022, 0.26, 0.02, 0, 0.91, 0);
      break;
    }
    case 'wind': {
      // Hayate — Dual Ninja Daggers
      addPart(geos.cylinder, handleMat, 0.02, 0.26, 0.02, 0, 0.13, 0);
      addPart(geos.torus, edgeMat, 0.032, 0.032, 0.032, 0, -0.01, 0);
      addPart(geos.box, bladeMat, 0.044, 0.44, 0.016, 0.008, 0.48, 0, -0.04);
      addPart(geos.cone, bladeMat, 0.034, 0.28, 0.015, 0.022, 0.84, 0, -0.09);
      addPart(geos.box, edgeMat, 0.016, 0.62, 0.019, 0.03, 0.58, 0, -0.06);
      break;
    }
    case 'lightning': {
      // Raiden — Bo Staff
      addPart(geos.cylinder, handleMat, 0.019, 1.0, 0.019, 0, 0.5, 0);
      addPart(geos.cylinder, bladeMat, 0.026, 0.14, 0.026, 0, 0.07, 0);
      addPart(geos.cylinder, bladeMat, 0.026, 0.14, 0.026, 0, 0.93, 0);
      addPart(geos.torus, edgeMat, 0.034, 0.034, 0.034, 0, 0.16, 0, 0, Math.PI * 0.5);
      addPart(geos.torus, edgeMat, 0.034, 0.034, 0.034, 0, 0.84, 0, 0, Math.PI * 0.5);
      addPart(geos.torus, edgeMat, 0.028, 0.028, 0.028, 0, 0.5, 0, 0, Math.PI * 0.5);
      break;
    }
    case 'ice': {
      // Yuki — Twin Sai
      addPart(geos.cylinder, handleMat, 0.019, 0.24, 0.019, 0, 0.12, 0);
      addPart(geos.box, bladeMat, 0.15, 0.026, 0.026, 0, 0.26, 0);
      addPart(geos.cone, bladeMat, 0.026, 0.72, 0.02, 0, 0.64, 0);
      addPart(geos.cone, edgeMat, 0.015, 0.74, 0.022, 0, 0.65, 0);
      addPart(geos.cone, edgeMat, 0.016, 0.22, 0.016, -0.072, 0.37, 0, 0.22);
      addPart(geos.cone, edgeMat, 0.016, 0.22, 0.016, 0.072, 0.37, 0, -0.22);
      break;
    }
    case 'light': {
      // Sora — Nunchaku (two octagonal sticks; chain cord also links them)
      addPart(geos.cylinder, handleMat, 0.022, 0.42, 0.022, 0, 0.21, 0);
      addPart(geos.cylinder, edgeMat, 0.027, 0.05, 0.027, 0, 0.02, 0);
      addPart(geos.cylinder, edgeMat, 0.027, 0.05, 0.027, 0, 0.41, 0);
      addPart(geos.cylinder, edgeMat, 0.012, 0.14, 0.012, 0, 0.5, 0);
      addPart(geos.cylinder, bladeMat, 0.022, 0.42, 0.022, 0, 0.78, 0);
      addPart(geos.cylinder, edgeMat, 0.028, 0.06, 0.028, 0, 0.97, 0);
      break;
    }
    case 'void': {
      // Kage — Eclipse Blade
      addPart(geos.cylinder, handleMat, 0.022, 0.26, 0.026, 0, 0.12, 0);
      addPart(geos.torus, edgeMat, 0.072, 0.072, 0.072, 0, 0.26, 0);
      addPart(geos.box, bladeMat, 0.064, 0.56, 0.018, 0.01, 0.56, 0, -0.035);
      addPart(geos.cone, bladeMat, 0.048, 0.22, 0.016, 0.028, 0.94, 0, -0.09);
      addPart(geos.box, edgeMat, 0.02, 0.72, 0.022, 0.044, 0.6, 0, -0.045);
      break;
    }
  }

  return {group, edgeMat, bladeMat, handleMat};
}

/**
 * Articulated 3D obsidian-shadow martial artist rig synchronized every frame to `solveWorldPose`.
 */
export class FighterRig3D {
  readonly root = new THREE.Group();
  readonly shadowMesh: THREE.Mesh;

  private readonly bodyGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();

  // Shared materials per rig (updated cheaply without allocations)
  private readonly clothMat: THREE.MeshStandardMaterial;
  private readonly armorMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly eyeMat: THREE.MeshBasicMaterial;
  private readonly enchantMat: THREE.MeshBasicMaterial;
  private readonly shadowMat: THREE.MeshBasicMaterial;

  // Limb meshes
  private readonly torsoCore: THREE.Mesh;
  private readonly chestPlate: THREE.Mesh;
  private readonly chestChevron: THREE.Mesh;
  private readonly obiBelt: THREE.Mesh;
  private readonly pelvisMesh: THREE.Mesh;
  private readonly frontPauldron: THREE.Mesh;
  private readonly backPauldron: THREE.Mesh;

  private readonly neckMesh: THREE.Mesh;
  private readonly headMesh: THREE.Mesh;
  private readonly headbandMesh: THREE.Mesh;
  private readonly eyeLeft: THREE.Mesh;
  private readonly eyeRight: THREE.Mesh;

  private readonly frontUpperArm: THREE.Mesh;
  private readonly frontForearm: THREE.Mesh;
  private readonly frontHand: THREE.Mesh;
  private readonly backUpperArm: THREE.Mesh;
  private readonly backForearm: THREE.Mesh;
  private readonly backHand: THREE.Mesh;

  private readonly frontThigh: THREE.Mesh;
  private readonly frontShin: THREE.Mesh;
  private readonly frontFoot: THREE.Mesh;
  private readonly backThigh: THREE.Mesh;
  private readonly backShin: THREE.Mesh;
  private readonly backFoot: THREE.Mesh;

  // Status / defense VFX meshes
  private readonly blockShield: THREE.Mesh;
  private readonly blockShieldMat: THREE.MeshBasicMaterial;
  private readonly statusAura: THREE.Mesh;
  private readonly statusAuraMat: THREE.MeshBasicMaterial;
  private readonly enchantRing: THREE.Mesh;

  // Raid Titan rotating energy shield dome
  private readonly raidShieldGroup = new THREE.Group();
  private readonly raidShieldDome: THREE.Mesh;
  private readonly raidShieldRingA: THREE.Mesh;
  private readonly raidShieldRingB: THREE.Mesh;
  private readonly raidShieldDomeMat: THREE.MeshBasicMaterial;
  private readonly raidShieldRingMat: THREE.MeshBasicMaterial;

  // Dynamic headgear container
  private readonly headgearGroup = new THREE.Group();
  private currentHeadgear: HeadgearId = 'none';

  // Dynamic weapon containers (rebuilt only when style/weaponStyle changes)
  private readonly primaryWeaponSlot = new THREE.Group();
  private readonly offhandWeaponSlot = new THREE.Group();
  private primaryWeapon: BuiltWeapon3D | null = null;
  private offhandWeapon: BuiltWeapon3D | null = null;
  private currentStyle: ElementStyle | null = null;
  private currentWeaponStyle: WeaponSilhouetteId | undefined = undefined;

  // 3D spring-physics cloth & weapon ribbons
  private readonly headbandRibbon: DynamicRibbon3D;
  private readonly sashRibbon: DynamicRibbon3D;
  private readonly weaponTasselRibbon: DynamicRibbon3D;
  private readonly scarfRibbonA: DynamicRibbon3D;
  private readonly scarfRibbonB: DynamicRibbon3D;

  // 3D tapered slash arc ribbons
  private readonly slashPrimaryOuter: DynamicRibbon3D;
  private readonly slashPrimaryCore: DynamicRibbon3D;
  private readonly slashOffhand: DynamicRibbon3D;
  private readonly slashKick: DynamicRibbon3D;

  private readonly geos: SharedGeometries;
  private readonly extraDisposables: Array<{dispose: () => void}> = [];

  constructor(geos: SharedGeometries, shadowTex: THREE.Texture) {
    this.geos = geos;

    this.clothMat = new THREE.MeshStandardMaterial({
      color: 0x16141e,
      roughness: 0.64,
      metalness: 0.18,
      transparent: true,
      opacity: 1,
    });
    this.armorMat = new THREE.MeshStandardMaterial({
      color: 0x221f2f,
      roughness: 0.34,
      metalness: 0.72,
      transparent: true,
      opacity: 1,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: 0xff6a1f,
      emissive: 0xff5a1f,
      emissiveIntensity: 1.25,
      roughness: 0.28,
      metalness: 0.55,
      transparent: true,
      opacity: 1,
    });
    this.eyeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
    });
    this.enchantMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Contact shadow disc
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(geos.disc, this.shadowMat);
    this.shadowMesh.rotation.x = -Math.PI * 0.5;
    this.shadowMesh.position.y = 0.008;
    this.shadowMesh.renderOrder = 1;
    this.root.add(this.shadowMesh);

    this.root.add(this.bodyGroup);

    // Torso assembly (oriented between pelvis & chest)
    this.torsoCore = new THREE.Mesh(geos.taperedLimb, this.clothMat);
    this.chestPlate = new THREE.Mesh(geos.box, this.armorMat);
    this.chestPlate.scale.set(1.18, 0.56, 1.12);
    this.chestPlate.position.set(0, 0.17, 0);
    this.chestChevron = new THREE.Mesh(geos.octa, this.accentMat);
    this.chestChevron.scale.set(0.55, 0.22, 0.65);
    this.chestChevron.position.set(0, 0.2, 0.04);
    this.obiBelt = new THREE.Mesh(geos.cylinder, this.accentMat);
    this.obiBelt.scale.set(1.08, 0.16, 1.06);
    this.obiBelt.position.set(0, -0.34, 0);
    this.torsoGroup.add(
      this.torsoCore,
      this.chestPlate,
      this.chestChevron,
      this.obiBelt,
    );
    this.bodyGroup.add(this.torsoGroup);

    this.pelvisMesh = new THREE.Mesh(geos.sphere, this.armorMat);
    this.frontPauldron = new THREE.Mesh(geos.sphere, this.armorMat);
    this.backPauldron = new THREE.Mesh(geos.sphere, this.armorMat);
    this.bodyGroup.add(this.pelvisMesh, this.frontPauldron, this.backPauldron);

    // Head assembly
    this.neckMesh = new THREE.Mesh(geos.cylinder, this.clothMat);
    this.bodyGroup.add(this.neckMesh);

    this.headMesh = new THREE.Mesh(geos.sphere, this.clothMat);
    this.headMesh.scale.set(0.115, 0.132, 0.118);
    this.headbandMesh = new THREE.Mesh(geos.torus, this.accentMat);
    this.headbandMesh.rotation.x = Math.PI * 0.5;
    this.headbandMesh.position.set(0, 0.042, 0);
    this.headbandMesh.scale.set(0.116, 0.118, 0.085);

    this.eyeLeft = new THREE.Mesh(geos.box, this.eyeMat);
    this.eyeLeft.scale.set(0.034, 0.015, 0.018);
    this.eyeLeft.position.set(0.095, 0.01, 0.048);
    this.eyeLeft.rotation.z = 0.16;

    this.eyeRight = new THREE.Mesh(geos.box, this.eyeMat);
    this.eyeRight.scale.set(0.034, 0.015, 0.018);
    this.eyeRight.position.set(0.095, 0.01, -0.048);
    this.eyeRight.rotation.z = 0.16;

    this.headGroup.add(
      this.headMesh,
      this.headbandMesh,
      this.eyeLeft,
      this.eyeRight,
      this.headgearGroup,
    );
    this.bodyGroup.add(this.headGroup);

    // Arms
    this.frontUpperArm = new THREE.Mesh(geos.taperedLimb, this.clothMat);
    this.frontForearm = new THREE.Mesh(geos.taperedLimb, this.armorMat);
    this.frontHand = new THREE.Mesh(geos.sphere, this.accentMat);
    this.backUpperArm = new THREE.Mesh(geos.taperedLimb, this.clothMat);
    this.backForearm = new THREE.Mesh(geos.taperedLimb, this.armorMat);
    this.backHand = new THREE.Mesh(geos.sphere, this.armorMat);
    this.bodyGroup.add(
      this.frontUpperArm,
      this.frontForearm,
      this.frontHand,
      this.backUpperArm,
      this.backForearm,
      this.backHand,
    );

    // Legs
    this.frontThigh = new THREE.Mesh(geos.taperedLimb, this.clothMat);
    this.frontShin = new THREE.Mesh(geos.taperedLimb, this.armorMat);
    this.frontFoot = new THREE.Mesh(geos.box, this.armorMat);
    this.backThigh = new THREE.Mesh(geos.taperedLimb, this.clothMat);
    this.backShin = new THREE.Mesh(geos.taperedLimb, this.armorMat);
    this.backFoot = new THREE.Mesh(geos.box, this.armorMat);
    this.bodyGroup.add(
      this.frontThigh,
      this.frontShin,
      this.frontFoot,
      this.backThigh,
      this.backShin,
      this.backFoot,
    );

    // Weapons
    this.bodyGroup.add(this.primaryWeaponSlot, this.offhandWeaponSlot);

    // Block / Parry shield disc
    this.blockShieldMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.blockShield = new THREE.Mesh(geos.torus, this.blockShieldMat);
    this.blockShield.visible = false;
    this.blockShield.renderOrder = 7;
    this.root.add(this.blockShield);

    // Active skill aura sphere (Stone Skin, Glacial Mirror, Counter Stance, Solar Flare)
    this.statusAuraMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.25,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.statusAura = new THREE.Mesh(geos.octa, this.statusAuraMat);
    this.statusAura.visible = false;
    this.statusAura.renderOrder = 7;
    this.root.add(this.statusAura);

    // Enchantment wrist glow ring
    this.enchantRing = new THREE.Mesh(geos.torus, this.enchantMat);
    this.enchantRing.visible = false;
    this.enchantRing.renderOrder = 5;
    this.root.add(this.enchantRing);

    // Raid Titan breakable energy shield dome
    const domeGeo = new THREE.IcosahedronGeometry(1.15, 1);
    this.extraDisposables.push(domeGeo);
    this.raidShieldDomeMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.16,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.raidShieldRingMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.raidShieldDome = new THREE.Mesh(domeGeo, this.raidShieldDomeMat);
    this.raidShieldRingA = new THREE.Mesh(geos.torus, this.raidShieldRingMat);
    this.raidShieldRingA.scale.setScalar(1.22);
    this.raidShieldRingB = new THREE.Mesh(geos.torus, this.raidShieldRingMat);
    this.raidShieldRingB.scale.setScalar(1.1);
    this.raidShieldGroup.add(
      this.raidShieldDome,
      this.raidShieldRingA,
      this.raidShieldRingB,
    );
    this.raidShieldGroup.visible = false;
    this.raidShieldGroup.renderOrder = 8;
    this.root.add(this.raidShieldGroup);

    // Spring-physics ribbons
    this.headbandRibbon = new DynamicRibbon3D(5, {opacity: 0.94});
    this.sashRibbon = new DynamicRibbon3D(5, {opacity: 0.9});
    this.weaponTasselRibbon = new DynamicRibbon3D(4, {opacity: 0.92});
    this.scarfRibbonA = new DynamicRibbon3D(5, {opacity: 0.95});
    this.scarfRibbonB = new DynamicRibbon3D(5, {opacity: 0.85});
    this.root.add(
      this.headbandRibbon.mesh,
      this.sashRibbon.mesh,
      this.weaponTasselRibbon.mesh,
      this.scarfRibbonA.mesh,
      this.scarfRibbonB.mesh,
    );

    // 3D Slash ribbons
    this.slashPrimaryOuter = new DynamicRibbon3D(18, {
      opacity: 0.72,
      additive: true,
    });
    this.slashPrimaryCore = new DynamicRibbon3D(18, {
      opacity: 0.95,
      additive: true,
    });
    this.slashOffhand = new DynamicRibbon3D(16, {
      opacity: 0.68,
      additive: true,
    });
    this.slashKick = new DynamicRibbon3D(16, {opacity: 0.62, additive: true});
    this.root.add(
      this.slashPrimaryOuter.mesh,
      this.slashPrimaryCore.mesh,
      this.slashOffhand.mesh,
      this.slashKick.mesh,
    );
  }

  private ensureWeapons(
    style: ElementStyle,
    weaponStyle: WeaponSilhouetteId | undefined,
  ) {
    if (this.currentStyle === style && this.currentWeaponStyle === weaponStyle) {
      return;
    }
    this.disposeWeapons();
    this.currentStyle = style;
    this.currentWeaponStyle = weaponStyle;

    this.primaryWeapon = buildWeaponMesh3D(style, weaponStyle, this.geos);
    this.primaryWeaponSlot.add(this.primaryWeapon.group);

    if (style === 'wind' || style === 'ice') {
      this.offhandWeapon = buildWeaponMesh3D(style, weaponStyle, this.geos);
      this.offhandWeaponSlot.add(this.offhandWeapon.group);
    }
  }

  private disposeWeapons() {
    if (this.primaryWeapon) {
      this.primaryWeaponSlot.remove(this.primaryWeapon.group);
      this.primaryWeapon.bladeMat.dispose();
      this.primaryWeapon.edgeMat.dispose();
      this.primaryWeapon.handleMat.dispose();
      this.primaryWeapon = null;
    }
    if (this.offhandWeapon) {
      this.offhandWeaponSlot.remove(this.offhandWeapon.group);
      this.offhandWeapon.bladeMat.dispose();
      this.offhandWeapon.edgeMat.dispose();
      this.offhandWeapon.handleMat.dispose();
      this.offhandWeapon = null;
    }
  }

  private ensureHeadgear(headgear: HeadgearId) {
    if (this.currentHeadgear === headgear) return;
    this.currentHeadgear = headgear;
    while (this.headgearGroup.children.length > 0) {
      this.headgearGroup.remove(this.headgearGroup.children[0]);
    }
    const g = this.geos;
    if (headgear === 'kasa') {
      // Conical ronin straw hat
      const cone = new THREE.Mesh(g.cone, this.armorMat);
      cone.scale.set(0.32, 0.14, 0.32);
      cone.position.set(0, 0.145, 0);
      const rim = new THREE.Mesh(g.torus, this.accentMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.scale.set(0.31, 0.31, 0.08);
      rim.position.set(0, 0.08, 0);
      const cap = new THREE.Mesh(g.sphere, this.accentMat);
      cap.scale.set(0.055, 0.035, 0.055);
      cap.position.set(0, 0.21, 0);
      this.headgearGroup.add(cone, rim, cap);
    } else if (headgear === 'scarf') {
      // High wrapped ninja collar
      const wrap = new THREE.Mesh(g.torus, this.accentMat);
      wrap.rotation.x = Math.PI * 0.5;
      wrap.scale.set(0.125, 0.125, 0.19);
      wrap.position.set(0, -0.09, 0);
      this.headgearGroup.add(wrap);
    } else if (headgear === 'oni_mask') {
      // Fanged horned oni visage
      const plate = new THREE.Mesh(g.box, this.armorMat);
      plate.scale.set(0.055, 0.135, 0.16);
      plate.position.set(0.095, -0.015, 0);
      const hornL = new THREE.Mesh(g.cone, this.accentMat);
      hornL.scale.set(0.028, 0.14, 0.028);
      hornL.position.set(0.075, 0.13, 0.068);
      hornL.rotation.set(0.28, 0, -0.35);
      const hornR = new THREE.Mesh(g.cone, this.accentMat);
      hornR.scale.set(0.028, 0.14, 0.028);
      hornR.position.set(0.075, 0.13, -0.068);
      hornR.rotation.set(-0.28, 0, -0.35);
      this.headgearGroup.add(plate, hornL, hornR);
    } else if (headgear === 'celestial_crown') {
      // Floating golden/elemental crescent halo crown
      const ring = new THREE.Mesh(g.torus, this.accentMat);
      ring.rotation.x = Math.PI * 0.42;
      ring.scale.set(0.165, 0.165, 0.08);
      ring.position.set(0, 0.16, 0);
      for (let i = -1; i <= 1; i++) {
        const spire = new THREE.Mesh(g.octa, this.accentMat);
        spire.scale.set(0.022, i === 0 ? 0.07 : 0.048, 0.022);
        spire.position.set(0.09, 0.19 + (i === 0 ? 0.025 : 0), i * 0.085);
        this.headgearGroup.add(spire);
      }
      this.headgearGroup.add(ring);
    }
  }

  update(params: FighterRigUpdateParams) {
    const {
      pose,
      rootX,
      rootY,
      facing,
      style,
      elapsed,
      action,
      isDisarmed = false,
      alpha = 1,
      headgear = 'none',
      trailStyle = 'default',
      weaponStyle,
      clothKey,
      windVx = 0,
      zOffset = 0,
    } = params;

    const spec = FIGHTER_SPECS[style];
    const rigScale = params.scale ?? 1;
    const thicknessScale =
      (style === 'earth' ? 1.24 : style === 'void' ? 1.12 : 1.0) * rigScale;

    this.ensureWeapons(style, weaponStyle);
    this.ensureHeadgear(headgear);

    // Helper: scale pose points around fighter root (for Raid Titans & assist scaling)
    const sx = (px: number) => toWorldX(rootX + (px - rootX) * rigScale);
    const sy = (py: number) => toWorldY(rootY + (py - rootY) * rigScale);

    // Dynamic 3D torso twist during strikes, kicks, and dodges
    let twistZ = 0;
    if (
      action === 'attack_heavy' ||
      action === 'attack_light' ||
      action === 'surge' ||
      action === 'skill'
    ) {
      twistZ = 0.055 * rigScale;
    } else if (action.startsWith('kick_')) {
      twistZ = 0.07 * rigScale;
    }

    const frontZ = zOffset + (0.085 * rigScale + twistZ * 0.5);
    const backZ = zOffset - (0.085 * rigScale + twistZ * 0.5);

    // Material feedback (hit-flash, chill, stone skin, iron will, energized glow)
    this.clothMat.opacity = alpha;
    this.armorMat.opacity = alpha;
    this.accentMat.opacity = alpha;
    this.eyeMat.opacity = alpha;

    if (params.hitFlash) {
      this.clothMat.emissive.setHex(0xffffff);
      this.clothMat.emissiveIntensity = 0.95;
      this.armorMat.emissive.setHex(0xffffff);
      this.armorMat.emissiveIntensity = 1.15;
    } else if (params.ironWillFlash) {
      this.clothMat.emissive.setHex(0xe2e8f0);
      this.clothMat.emissiveIntensity = 0.65;
      this.armorMat.emissive.setHex(0xf8fafc);
      this.armorMat.emissiveIntensity = 0.9;
    } else if (params.stoneArmor) {
      this.clothMat.emissive.setHex(0x92400e);
      this.clothMat.emissiveIntensity = 0.35;
      this.armorMat.emissive.setHex(0xf59e0b);
      this.armorMat.emissiveIntensity = 0.55;
    } else if (params.chillActive) {
      this.clothMat.emissive.setHex(0x0369a1);
      this.clothMat.emissiveIntensity = 0.35;
      this.armorMat.emissive.setHex(0x38bdf8);
      this.armorMat.emissiveIntensity = 0.45;
    } else if (params.raidStaggered) {
      const pulse = 0.25 + Math.sin(elapsed * 20) * 0.2;
      this.clothMat.emissive.setHex(0x7c2d12);
      this.clothMat.emissiveIntensity = pulse;
      this.armorMat.emissive.setHex(0xfb923c);
      this.armorMat.emissiveIntensity = pulse * 1.4;
    } else {
      this.clothMat.emissive.set(spec.accentPrimary);
      this.clothMat.emissiveIntensity = params.isEnergized ? 0.16 : 0.05;
      this.armorMat.emissive.set(spec.accentPrimary);
      this.armorMat.emissiveIntensity = params.isAttackGlow
        ? 0.28
        : params.isEnergized
          ? 0.2
          : 0.08;
    }

    const boostEmissive = params.isAttackGlow
      ? 2.2
      : params.isEnergized
        ? 1.7
        : 1.2;
    this.accentMat.color.set(spec.accentSecondary);
    this.accentMat.emissive.set(spec.accentPrimary);
    this.accentMat.emissiveIntensity = boostEmissive;
    this.eyeMat.color.set(params.hitFlash ? '#ffffff' : spec.eyeColor);

    // Joint positions in 3D world space
    const pelX = sx(pose.pelvis.x);
    const pelY = sy(pose.pelvis.y);
    const chX = sx(pose.chest.x);
    const chY = sy(pose.chest.y);
    const hdX = sx(pose.head.x);
    const hdY = sy(pose.head.y);

    const fShX = sx(pose.frontShoulder.x);
    const fShY = sy(pose.frontShoulder.y);
    const fElX = sx(pose.frontElbow.x);
    const fElY = sy(pose.frontElbow.y);
    const fHdX = sx(pose.frontHand.x);
    const fHdY = sy(pose.frontHand.y);

    const bShX = sx(pose.backShoulder.x);
    const bShY = sy(pose.backShoulder.y);
    const bElX = sx(pose.backElbow.x);
    const bElY = sy(pose.backElbow.y);
    const bHdX = sx(pose.backHand.x);
    const bHdY = sy(pose.backHand.y);

    const fHpX = sx(pose.frontHip.x);
    const fHpY = sy(pose.frontHip.y);
    const fKnX = sx(pose.frontKnee.x);
    const fKnY = sy(pose.frontKnee.y);
    const fFtX = sx(pose.frontFoot.x);
    const fFtY = sy(pose.frontFoot.y);

    const bHpX = sx(pose.backHip.x);
    const bHpY = sy(pose.backHip.y);
    const bKnX = sx(pose.backKnee.x);
    const bKnY = sy(pose.backKnee.y);
    const bFtX = sx(pose.backFoot.x);
    const bFtY = sy(pose.backFoot.y);

    // Torso & Pelvis
    orientSegment(
      this.torsoGroup,
      pelX,
      pelY,
      zOffset,
      chX,
      chY,
      zOffset,
      0.135 * thicknessScale,
      0.155 * thicknessScale,
      0.06 * rigScale,
    );
    this.pelvisMesh.position.set(pelX, pelY, zOffset);
    this.pelvisMesh.scale.set(
      0.13 * thicknessScale,
      0.095 * rigScale,
      0.15 * thicknessScale,
    );

    // Shoulder pauldrons
    this.frontPauldron.position.set(fShX, fShY + 0.015 * rigScale, frontZ * 0.92 + zOffset * 0.08);
    this.frontPauldron.scale.set(
      0.088 * thicknessScale,
      0.072 * thicknessScale,
      0.082 * thicknessScale,
    );
    this.backPauldron.position.set(bShX, bShY + 0.015 * rigScale, backZ * 0.92 + zOffset * 0.08);
    this.backPauldron.scale.set(
      0.082 * thicknessScale,
      0.068 * thicknessScale,
      0.078 * thicknessScale,
    );

    // Neck & Head
    orientSegment(
      this.neckMesh,
      chX,
      chY,
      zOffset,
      hdX,
      hdY - 0.04 * rigScale,
      zOffset,
      0.052 * thicknessScale,
    );
    this.headGroup.position.set(hdX, hdY + 0.02 * rigScale, zOffset);
    this.headGroup.scale.setScalar(rigScale);
    this.headGroup.rotation.set(
      0,
      facing > 0 ? 0.14 : Math.PI - 0.14,
      -(pose.torsoAngle + pose.headTilt) * 0.72,
    );

    // Arms
    const armR = 0.054 * thicknessScale;
    const foreR = 0.048 * thicknessScale;
    orientSegment(this.frontUpperArm, fShX, fShY, frontZ, fElX, fElY, frontZ + twistZ * 0.35, armR);
    orientSegment(this.frontForearm, fElX, fElY, frontZ + twistZ * 0.35, fHdX, fHdY, frontZ + twistZ * 0.55, foreR);
    this.frontHand.position.set(fHdX, fHdY, frontZ + twistZ * 0.55);
    this.frontHand.scale.setScalar(0.052 * thicknessScale);

    orientSegment(this.backUpperArm, bShX, bShY, backZ, bElX, bElY, backZ - twistZ * 0.2, armR * 0.94);
    orientSegment(this.backForearm, bElX, bElY, backZ - twistZ * 0.2, bHdX, bHdY, backZ - twistZ * 0.3, foreR * 0.94);
    this.backHand.position.set(bHdX, bHdY, backZ - twistZ * 0.3);
    this.backHand.scale.setScalar(0.048 * thicknessScale);

    // Legs
    const thighR = 0.076 * thicknessScale;
    const shinR = 0.06 * thicknessScale;
    orientSegment(this.frontThigh, fHpX, fHpY, frontZ * 0.78 + zOffset * 0.22, fKnX, fKnY, frontZ * 0.85 + zOffset * 0.15, thighR);
    orientSegment(this.frontShin, fKnX, fKnY, frontZ * 0.85 + zOffset * 0.15, fFtX, fFtY, frontZ * 0.8 + zOffset * 0.2, shinR);
    this.frontFoot.position.set(
      fFtX + facing * 0.045 * rigScale,
      fFtY + 0.025 * rigScale,
      frontZ * 0.8 + zOffset * 0.2,
    );
    this.frontFoot.scale.set(0.15 * rigScale, 0.055 * rigScale, 0.085 * thicknessScale);

    orientSegment(this.backThigh, bHpX, bHpY, backZ * 0.78 + zOffset * 0.22, bKnX, bKnY, backZ * 0.85 + zOffset * 0.15, thighR * 0.95);
    orientSegment(this.backShin, bKnX, bKnY, backZ * 0.85 + zOffset * 0.15, bFtX, bFtY, backZ * 0.8 + zOffset * 0.2, shinR * 0.95);
    this.backFoot.position.set(
      bFtX + facing * 0.042 * rigScale,
      bFtY + 0.025 * rigScale,
      backZ * 0.8 + zOffset * 0.2,
    );
    this.backFoot.scale.set(0.145 * rigScale, 0.052 * rigScale, 0.08 * thicknessScale);

    // Contact shadow disc grounded at Y = 0
    const airHeight = Math.max(0, toWorldY(rootY));
    const shadowFade = Math.max(0.22, 1 - airHeight * 0.28);
    this.shadowMesh.position.set(toWorldX(rootX), 0.008, zOffset);
    this.shadowMesh.scale.set(
      1.35 * rigScale * shadowFade,
      0.56 * rigScale * shadowFade,
      1,
    );
    this.shadowMat.opacity = 0.74 * shadowFade * alpha;

    // Weapons
    const showWeapons = !isDisarmed;
    this.primaryWeaponSlot.visible = showWeapons && this.primaryWeapon !== null;
    if (this.primaryWeaponSlot.visible && this.primaryWeapon) {
      const wbx = sx(pose.weaponBase.x);
      const wby = sy(pose.weaponBase.y);
      const wtx = sx(pose.weaponTip.x);
      const wty = sy(pose.weaponTip.y);
      const wLen = orientWeaponRoot(
        this.primaryWeaponSlot,
        wbx,
        wby,
        frontZ + twistZ * 0.55,
        wtx,
        wty,
        frontZ + twistZ * 0.8,
        facing,
      );
      this.primaryWeaponSlot.scale.set(rigScale, Math.max(0.25, wLen), rigScale);
      this.primaryWeapon.edgeMat.emissiveIntensity = params.isAttackGlow
        ? 2.8
        : params.isEnergized
          ? 2.0
          : 1.4;
    }

    this.offhandWeaponSlot.visible = showWeapons && this.offhandWeapon !== null;
    if (this.offhandWeaponSlot.visible && this.offhandWeapon) {
      const obx = sx(pose.backWeaponBase.x);
      const oby = sy(pose.backWeaponBase.y);
      const otx = sx(pose.backWeaponTip.x);
      const oty = sy(pose.backWeaponTip.y);
      const oLen = orientWeaponRoot(
        this.offhandWeaponSlot,
        obx,
        oby,
        backZ - twistZ * 0.3,
        otx,
        oty,
        backZ - twistZ * 0.45,
        facing,
      );
      this.offhandWeaponSlot.scale.set(rigScale, Math.max(0.22, oLen), rigScale);
      this.offhandWeapon.edgeMat.emissiveIntensity = params.isAttackGlow
        ? 2.6
        : 1.35;
    }

    // Enchantment wrist glow ring
    if (showWeapons && params.enchantment) {
      const eSpec = ENCHANTMENT_SPECS[params.enchantment];
      this.enchantRing.visible = true;
      this.enchantMat.color.set(eSpec.color);
      this.enchantMat.opacity = 0.48 + Math.sin(elapsed * 7) * 0.18;
      this.enchantRing.position.set(fHdX, fHdY, frontZ + twistZ * 0.55);
      this.enchantRing.scale.setScalar(0.115 * rigScale);
      this.enchantRing.rotation.set(elapsed * 3.2, elapsed * 4.1, 0);
    } else {
      this.enchantRing.visible = false;
    }

    // Block / Parry shield
    if (params.blockActive || params.parryFlash) {
      this.blockShield.visible = true;
      this.blockShield.position.set(
        chX + facing * 0.38 * rigScale,
        chY - 0.04 * rigScale,
        zOffset + 0.06,
      );
      this.blockShield.rotation.set(0, Math.PI * 0.5 * facing, 0);
      const s = (params.parryFlash ? 0.56 : 0.42) * rigScale;
      this.blockShield.scale.set(s * 0.6, s * 1.15, s);
      this.blockShieldMat.color.set(
        params.parryFlash ? '#fef08a' : spec.accentSecondary,
      );
      this.blockShieldMat.opacity = params.parryFlash ? 0.85 : 0.42;
    } else {
      this.blockShield.visible = false;
    }

    // Active signature skill aura (Stone Skin / Glacial Mirror / Counter Stance / Solar Flare)
    if (
      params.glacialMirror ||
      params.stoneArmor ||
      params.counterStance ||
      params.solarFlareFlash
    ) {
      this.statusAura.visible = true;
      this.statusAura.position.set(chX, (pelY + chY) * 0.5, zOffset);
      this.statusAura.rotation.set(elapsed * 2.2, elapsed * 3.1, 0);
      if (params.glacialMirror) {
        this.statusAuraMat.color.setHex(0x38bdf8);
        this.statusAuraMat.opacity = 0.42;
        this.statusAura.scale.setScalar(0.76 * rigScale);
      } else if (params.stoneArmor) {
        this.statusAuraMat.color.setHex(0xf59e0b);
        this.statusAuraMat.opacity = 0.32;
        this.statusAura.scale.setScalar(0.68 * rigScale);
      } else if (params.solarFlareFlash) {
        this.statusAuraMat.color.setHex(0xfef08a);
        this.statusAuraMat.opacity = 0.65;
        this.statusAura.scale.setScalar(1.05 * rigScale);
      } else {
        this.statusAuraMat.color.setHex(0xff5a1f);
        this.statusAuraMat.opacity = 0.45;
        this.statusAura.scale.setScalar(0.72 * rigScale);
      }
    } else {
      this.statusAura.visible = false;
    }

    // Eclipse Raid Titan rotating breakable energy shield dome
    if (params.raidShieldRatio !== undefined && params.raidShieldRatio > 0.001) {
      this.raidShieldGroup.visible = true;
      this.raidShieldGroup.position.set(pelX, pelY + 0.18 * rigScale, zOffset);
      this.raidShieldGroup.scale.setScalar(rigScale * 0.92);
      this.raidShieldDome.rotation.y = elapsed * 0.65;
      this.raidShieldDome.rotation.x = Math.sin(elapsed * 0.9) * 0.2;
      this.raidShieldRingA.rotation.set(
        Math.PI * 0.45 + Math.sin(elapsed * 1.4) * 0.25,
        elapsed * 1.5,
        0,
      );
      this.raidShieldRingB.rotation.set(
        -Math.PI * 0.38,
        -elapsed * 1.2,
        Math.cos(elapsed * 1.1) * 0.25,
      );
      const lowShield = params.raidShieldRatio < 0.3;
      this.raidShieldDomeMat.color.set(
        lowShield ? '#fb7185' : spec.accentPrimary,
      );
      this.raidShieldDomeMat.opacity =
        0.14 + params.raidShieldRatio * 0.14 + (lowShield ? Math.sin(elapsed * 16) * 0.06 : 0);
      this.raidShieldRingMat.color.set(
        lowShield ? '#fda4af' : spec.accentSecondary,
      );
      this.raidShieldRingMat.opacity = 0.3 + params.raidShieldRatio * 0.25;
    } else {
      this.raidShieldGroup.visible = false;
    }

    // 3D Spring-Physics Cloth Chains (reusing stepClothChain in deterministic pixel coords)
    const headAnchorX = rootX + (pose.head.x - rootX) * rigScale - facing * 10 * rigScale;
    const headAnchorY = rootY + (pose.head.y - rootY) * rigScale - 3 * rigScale;
    const hbNodes = stepClothChain(
      `${clothKey}_hb3d`,
      headAnchorX,
      headAnchorY,
      facing,
      elapsed,
      {
        nodes: 4,
        segLen: 13 * rigScale,
        windX: windVx * 0.9,
        flutterAmp: 220,
        flutterFreq: 10.2,
      },
    );
    this.headbandRibbon.updateFromCloth(
      hbNodes,
      zOffset - 0.02,
      4.2 * rigScale,
      1.2 * rigScale,
      spec.accentPrimary,
      0.92 * alpha,
      elapsed,
      0.4,
    );

    const sashAnchorX = rootX + (pose.pelvis.x - rootX) * rigScale - facing * 8 * rigScale;
    const sashAnchorY = rootY + (pose.pelvis.y - rootY) * rigScale + 2 * rigScale;
    const sashNodes = stepClothChain(
      `${clothKey}_sash3d`,
      sashAnchorX,
      sashAnchorY,
      facing,
      elapsed,
      {
        nodes: 4,
        segLen: 12 * rigScale,
        gravity: 340,
        windX: windVx * 0.75,
        flutterAmp: 145,
        flutterFreq: 7.4,
        restDirY: 0.78,
      },
    );
    this.sashRibbon.updateFromCloth(
      sashNodes,
      zOffset - 0.05,
      5.2 * rigScale,
      1.6 * rigScale,
      spec.accentSecondary,
      0.86 * alpha,
      elapsed,
      1.9,
    );

    // Kaito spear tassel / Sora nunchaku highlight cord
    if (showWeapons && (style === 'water' || style === 'light')) {
      const tFrac = style === 'water' ? 0.76 : 0.5;
      const tax =
        rootX +
        (pose.weaponBase.x +
          (pose.weaponTip.x - pose.weaponBase.x) * tFrac -
          rootX) *
          rigScale;
      const tay =
        rootY +
        (pose.weaponBase.y +
          (pose.weaponTip.y - pose.weaponBase.y) * tFrac -
          rootY) *
          rigScale;
      const tNodes = stepClothChain(
        `${clothKey}_wtassel3d`,
        tax,
        tay,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: (style === 'water' ? 11 : 7) * rigScale,
          gravity: 250,
          windX: windVx,
          flutterAmp: 240,
          flutterFreq: 12.0,
        },
      );
      this.weaponTasselRibbon.updateFromCloth(
        tNodes,
        frontZ + 0.02,
        3.6 * rigScale,
        0.9 * rigScale,
        style === 'water' ? '#67e8f9' : '#fef08a',
        0.9 * alpha,
        elapsed,
        3.1,
      );
    } else {
      this.weaponTasselRibbon.mesh.visible = false;
    }

    // Cosmetic flowing dual scarf tails / kasa hat ribbons
    if (headgear === 'scarf' || headgear === 'kasa') {
      const isKasa = headgear === 'kasa';
      const ax =
        rootX +
        (pose.head.x - rootX) * rigScale -
        facing * (isKasa ? 18 : 6) * rigScale;
      const ay =
        rootY +
        (pose.head.y - rootY) * rigScale +
        (isKasa ? -6 : 11) * rigScale;
      const sA = stepClothChain(`${clothKey}_scA`, ax, ay, facing, elapsed, {
        nodes: 5,
        segLen: (isKasa ? 11 : 15) * rigScale,
        windX: windVx * 1.05,
        flutterAmp: 240,
        flutterFreq: 8.8,
        phaseOffset: 0.2,
      });
      const sB = stepClothChain(`${clothKey}_scB`, ax, ay + 2, facing, elapsed, {
        nodes: 5,
        segLen: (isKasa ? 10 : 13) * rigScale,
        windX: windVx * 0.9,
        flutterAmp: 210,
        flutterFreq: 10.6,
        phaseOffset: 2.1,
      });
      this.scarfRibbonA.updateFromCloth(
        sA,
        zOffset + 0.06,
        (isKasa ? 3.2 : 6.4) * rigScale,
        1.2 * rigScale,
        spec.accentPrimary,
        0.94 * alpha,
        elapsed,
        0.7,
      );
      this.scarfRibbonB.updateFromCloth(
        sB,
        zOffset - 0.06,
        (isKasa ? 2.8 : 5.4) * rigScale,
        1.0 * rigScale,
        spec.accentSecondary,
        0.84 * alpha,
        elapsed,
        2.5,
      );
    } else {
      this.scarfRibbonA.mesh.visible = false;
      this.scarfRibbonB.mesh.visible = false;
    }

    // 3D Tapered weapon & kick slash ribbons
    const tc = getTrailColors(style, trailStyle, elapsed);
    this.slashPrimaryOuter.updateFromTrail(
      params.weaponTrail,
      frontZ + 0.04,
      tc.primary,
      0.72,
      false,
    );
    this.slashPrimaryCore.updateFromTrail(
      params.weaponTrail,
      frontZ + 0.06,
      tc.secondary,
      0.95,
      true,
    );
    this.slashOffhand.updateFromTrail(
      params.offhandTrail,
      backZ - 0.04,
      tc.primary,
      0.66,
      false,
    );
    this.slashKick.updateFromTrail(
      params.kickTrail,
      frontZ + 0.03,
      tc.secondary,
      0.62,
      false,
    );

    // Silence unused helper warnings cleanly
    void _color;
    void _color2;
    void _up;
    void _vA;
    void _vB;
    void _vDir;
  }

  dispose() {
    this.disposeWeapons();
    this.clothMat.dispose();
    this.armorMat.dispose();
    this.accentMat.dispose();
    this.eyeMat.dispose();
    this.enchantMat.dispose();
    this.shadowMat.dispose();
    this.blockShieldMat.dispose();
    this.statusAuraMat.dispose();
    this.raidShieldDomeMat.dispose();
    this.raidShieldRingMat.dispose();
    this.headbandRibbon.dispose();
    this.sashRibbon.dispose();
    this.weaponTasselRibbon.dispose();
    this.scarfRibbonA.dispose();
    this.scarfRibbonB.dispose();
    this.slashPrimaryOuter.dispose();
    this.slashPrimaryCore.dispose();
    this.slashOffhand.dispose();
    this.slashKick.dispose();
    for (const d of this.extraDisposables) d.dispose();
  }
}
