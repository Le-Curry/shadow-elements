import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {solveWorldPose} from '../animations';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  FIGHTER_SPECS,
  FLOOR_Y,
  SURGE_CALLOUTS,
} from '../constants';
import {getActiveHitbox, getHeadHurtbox, getHurtbox} from '../engine';
import type {
  ArenaStageId,
  ElementStyle,
  Fighter,
  GameState,
  Rect,
} from '../types';
import {ArenaStage3D, STAGE_LIGHTING} from './arena3D';
import {
  buildWeaponMesh3D,
  BuiltWeapon3D,
  FighterRig3D,
} from './fighterRig3D';
import {
  _color,
  _euler,
  _m4,
  _q,
  _vA,
  _vScale,
  createContactShadowTexture,
  detectSoftwareGl,
  SharedGeometries,
  toWorldSize,
  toWorldX,
  toWorldY,
} from './shared';

const MAX_PARTICLES = 280;
const MAX_RINGS = 28;
const MAX_SHOCKWAVES = 16;
const MAX_HAZARDS = 8;
const MAX_MIST = 6;
const MAX_DROPPED = 4;

interface DroppedSlot {
  style: ElementStyle | null;
  built: BuiltWeapon3D | null;
  holder: THREE.Group;
}

interface HitboxVis {
  fill: THREE.Mesh;
  wire: THREE.LineSegments;
  fillMat: THREE.MeshBasicMaterial;
  wireMat: THREE.LineBasicMaterial;
}

export class ArenaRenderer3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly isSoftwareGl: boolean;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;

  private readonly geos = new SharedGeometries();
  private readonly shadowTex: THREE.CanvasTexture;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly clashLight: THREE.PointLight;

  private stage: ArenaStage3D | null = null;
  private currentStageId: ArenaStageId | null = null;

  // Fighter & Tag Assist rigs
  private readonly p1Rig: FighterRig3D;
  private readonly p2Rig: FighterRig3D;
  private readonly assistRigs: FighterRig3D[] = [];

  // Disarmed spinning 3D weapons pool
  private readonly droppedSlots: DroppedSlot[] = [];

  // Pooled 3D particle InstancedMesh + expanding ring pool
  private readonly particleInst: THREE.InstancedMesh;
  private readonly particleMat: THREE.MeshBasicMaterial;
  private readonly rings: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
  }> = [];

  // Pooled 3D elemental projectiles & surges
  private readonly shockwavePool: Array<{
    group: THREE.Group;
    core: THREE.Mesh;
    outer: THREE.Mesh;
    coreMat: THREE.MeshBasicMaterial;
    outerMat: THREE.MeshBasicMaterial;
  }> = [];

  // Pooled 3D telegraphed hazards (ground ring pad + erupting column)
  private readonly hazardPool: Array<{
    group: THREE.Group;
    pad: THREE.Mesh;
    ring: THREE.Mesh;
    beam: THREE.Mesh;
    padMat: THREE.MeshBasicMaterial;
    ringMat: THREE.MeshBasicMaterial;
    beamMat: THREE.MeshBasicMaterial;
  }> = [];

  // Pooled 3D mist zones
  private readonly mistPool: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
  }> = [];

  // 3D Ult-vs-Ult Surge Clash beams & central orb
  private readonly clashGroup = new THREE.Group();
  private readonly clashBeamP1: THREE.Mesh;
  private readonly clashBeamP2: THREE.Mesh;
  private readonly clashOrb: THREE.Mesh;
  private readonly clashRing: THREE.Mesh;
  private readonly clashBeamP1Mat: THREE.MeshBasicMaterial;
  private readonly clashBeamP2Mat: THREE.MeshBasicMaterial;
  private readonly clashOrbMat: THREE.MeshBasicMaterial;

  // Training mode 3D hitbox/hurtbox wireframe overlays (6 slots: p1/p2 hurt, head, hit)
  private readonly hitboxVis: HitboxVis[] = [];

  // Spring-smoothed camera state
  private camPos = new THREE.Vector3(0, 2.05, 11.4);
  private camLook = new THREE.Vector3(0, 1.35, 0);
  private camFov = 36;
  private koOrbitAngle = 0;

  private contextLost = false;
  private disposed = false;
  private lastW = 0;
  private lastH = 0;

  private readonly onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };
  private readonly onContextRestored = () => {
    this.contextLost = false;
  };

  constructor(canvas: HTMLCanvasElement) {
    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5),
    );

    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    canvas.addEventListener(
      'webglcontextrestored',
      this.onContextRestored,
      false,
    );

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x09070a);

    this.camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.2, 95);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Subtle PBR studio reflections via RoomEnvironment so armor & blades gleam
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.scene.environment = this.envRT.texture;

    // 3-point fighting-game lighting
    this.hemiLight = new THREE.HemisphereLight(0xffd2a6, 0x261722, 1.0);
    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    this.keyLight.position.set(4, 9, 8);
    this.rimLight = new THREE.DirectionalLight(0xff6e30, 2.1);
    this.rimLight.position.set(0, 4.5, -7.5);
    this.clashLight = new THREE.PointLight(0xffffff, 0, 14);
    this.clashLight.position.set(0, 1.8, 2.2);
    this.scene.add(
      this.hemiLight,
      this.keyLight,
      this.rimLight,
      this.clashLight,
    );

    this.shadowTex = createContactShadowTexture();

    // Primary fighter rigs + 2 Tag Assist rigs
    this.p1Rig = new FighterRig3D(this.geos, this.shadowTex);
    this.p2Rig = new FighterRig3D(this.geos, this.shadowTex);
    this.scene.add(this.p1Rig.root, this.p2Rig.root);
    for (let i = 0; i < 2; i++) {
      const ar = new FighterRig3D(this.geos, this.shadowTex);
      ar.root.visible = false;
      this.scene.add(ar.root);
      this.assistRigs.push(ar);
    }

    // Disarmed weapons pool
    for (let i = 0; i < MAX_DROPPED; i++) {
      const holder = new THREE.Group();
      holder.visible = false;
      this.scene.add(holder);
      this.droppedSlots.push({style: null, built: null, holder});
    }

    // Pooled 3D combat particles InstancedMesh
    this.particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particleInst = new THREE.InstancedMesh(
      this.geos.octa,
      this.particleMat,
      MAX_PARTICLES,
    );
    this.particleInst.frustumCulled = false;
    this.particleInst.renderOrder = 9;
    this.particleInst.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(MAX_PARTICLES * 3),
      3,
    );
    this.scene.add(this.particleInst);

    // Expanding 3D shockwave ring pool
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.geos.torus, mat);
      mesh.visible = false;
      mesh.renderOrder = 8;
      this.scene.add(mesh);
      this.rings.push({mesh, mat});
    }

    // Elemental projectiles & Surge shockwaves pool
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const group = new THREE.Group();
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xff6a1f,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const core = new THREE.Mesh(this.geos.octa, coreMat);
      const outer = new THREE.Mesh(this.geos.cylinder, outerMat);
      group.add(outer, core);
      group.visible = false;
      group.renderOrder = 7;
      this.scene.add(group);
      this.shockwavePool.push({group, core, outer, coreMat, outerMat});
    }

    // Telegraphed stage & Raid hazards pool
    for (let i = 0; i < MAX_HAZARDS; i++) {
      const group = new THREE.Group();
      const padMat = new THREE.MeshBasicMaterial({
        color: 0xff5a1f,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xff5a1f,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const pad = new THREE.Mesh(this.geos.disc, padMat);
      pad.rotation.x = -Math.PI * 0.5;
      pad.position.y = 0.025;
      const ring = new THREE.Mesh(this.geos.torus, ringMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 0.04;
      const beam = new THREE.Mesh(this.geos.cylinder, beamMat);
      beam.visible = false;
      group.add(pad, ring, beam);
      group.visible = false;
      group.renderOrder = 6;
      this.scene.add(group);
      this.hazardPool.push({group, pad, ring, beam, padMat, ringMat, beamMat});
    }

    // Mist zones pool
    for (let i = 0; i < MAX_MIST; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geos.cylinder, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.scene.add(mesh);
      this.mistPool.push({mesh, mat});
    }

    // Ult-vs-Ult Surge Clash beams & orb
    this.clashBeamP1Mat = new THREE.MeshBasicMaterial({
      color: 0xff6a1f,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.clashBeamP2Mat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.clashOrbMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.clashBeamP1 = new THREE.Mesh(this.geos.cylinder, this.clashBeamP1Mat);
    this.clashBeamP1.rotation.z = Math.PI * 0.5;
    this.clashBeamP2 = new THREE.Mesh(this.geos.cylinder, this.clashBeamP2Mat);
    this.clashBeamP2.rotation.z = Math.PI * 0.5;
    this.clashOrb = new THREE.Mesh(this.geos.sphere, this.clashOrbMat);
    this.clashRing = new THREE.Mesh(this.geos.torus, this.clashOrbMat);
    this.clashGroup.add(
      this.clashBeamP1,
      this.clashBeamP2,
      this.clashOrb,
      this.clashRing,
    );
    this.clashGroup.visible = false;
    this.clashGroup.renderOrder = 10;
    this.scene.add(this.clashGroup);

    // Training 3D Hitbox / Hurtbox wireframe boxes
    const boxColors = [
      0x38bdf8, // p1 hurt
      0xfacc15, // p1 head
      0xef4444, // p1 hit
      0x38bdf8, // p2 hurt
      0xfacc15, // p2 head
      0xef4444, // p2 hit
    ];
    for (const hex of boxColors) {
      const fillMat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
      const wireMat = new THREE.LineBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.9,
      });
      const fill = new THREE.Mesh(this.geos.box, fillMat);
      const wire = new THREE.LineSegments(this.geos.edgesBox, wireMat);
      fill.visible = false;
      wire.visible = false;
      fill.renderOrder = 11;
      wire.renderOrder = 12;
      this.scene.add(fill, wire);
      this.hitboxVis.push({fill, wire, fillMat, wireMat});
    }
  }

  get glContext(): WebGLRenderingContext | WebGL2RenderingContext | null {
    return this.renderer.getContext();
  }

  private ensureStage(stageId: ArenaStageId) {
    if (this.currentStageId === stageId && this.stage) return;
    if (this.stage) {
      this.scene.remove(this.stage.root);
      this.stage.dispose();
      this.stage = null;
    }
    this.currentStageId = stageId;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.stage = new ArenaStage3D(stageId, this.geos, maxAniso);
    this.scene.add(this.stage.root);

    const cfg = STAGE_LIGHTING[stageId];
    this.scene.background = new THREE.Color(cfg.bgColor);
    this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.keyLight.color.setHex(cfg.keyColor);
    this.keyLight.position.set(...cfg.keyPos);
    this.rimLight.color.setHex(cfg.rimColor);
  }

  resize(width: number, height: number) {
    if (this.disposed || width < 16 || height < 16) return;
    if (width === this.lastW && height === this.lastH) return;
    this.lastW = width;
    this.lastH = height;
    const dpr = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private syncFighterRig(
    rig: FighterRig3D,
    f: Fighter,
    state: GameState,
    isRaidBoss: boolean,
  ) {
    const isSkillVisual = f.action === 'skill' && f.activeSkillSlot !== null;
    const poseAction = isSkillVisual ? f.activeSkillVisualAction : f.action;
    const poseTime = isSkillVisual ? f.activeSkillVisualTime : f.actionTime;
    const poseCombo = isSkillVisual
      ? f.activeSkillVisualComboStep
      : f.comboStep;
    const poseVariant = isSkillVisual
      ? f.activeSkillVisualVariant
      : f.attackVariant;

    const pose = solveWorldPose(
      f.x,
      f.y,
      f.facing,
      f.style,
      poseAction,
      poseTime,
      f.actionDuration,
      state.elapsed,
      poseCombo,
      f.disarmTimer > 0,
      poseVariant,
      f.grappleDir,
      f.grapplePhase,
      f.knockdownPhase,
      f.knockdownRollDir,
      `arena3d_${f.id}`,
    );

    const isIntangible =
      f.voidPhaseTimer > 0 || f.action === 'dodge' || f.action === 'wakeup_roll';
    const alpha = isIntangible ? 0.56 : 1;
    const raidScale = isRaidBoss && state.raid ? state.raid.bossScale : f.scale ?? 1;

    rig.update({
      pose,
      rootX: f.x,
      rootY: f.y,
      facing: f.facing,
      style: f.style,
      elapsed: state.elapsed,
      action: poseAction,
      scale: raidScale,
      isDisarmed: f.disarmTimer > 0,
      isBoss: f.isBoss,
      alpha,
      hitFlash: f.hitFlashTimer > 0,
      blockActive: f.action === 'block' || f.blockFlashTimer > 0,
      parryFlash: f.parryFlashTimer > 0,
      ironWillFlash: f.ironWillFlashTimer > 0,
      counterStance: f.counterStanceTimer > 0 || f.counterFlashTimer > 0,
      stoneArmor: f.stoneArmorTimer > 0,
      glacialMirror: f.glacialMirrorTimer > 0 || f.glacialMirrorFlashTimer > 0,
      solarFlareFlash: f.solarFlareFlashTimer > 0,
      chillActive: f.chillTimer > 0,
      isEnergized: f.energy >= f.maxEnergy,
      isAttackGlow:
        f.attackPhase === 'active' ||
        f.action === 'surge' ||
        f.action === 'surge_freeze' ||
        f.dynamicCancelSmearTimer > 0,
      enchantment: f.enchantment,
      headgear: f.headgear,
      trailStyle: f.trailStyle,
      weaponStyle: f.weaponStyle,
      weaponTrail: f.weaponTrail,
      offhandTrail: f.offhandTrail,
      kickTrail: f.kickTrail,
      clothKey: `match_${f.id}_${f.style}`,
      windVx: state.windGustVx,
      raidShieldRatio:
        isRaidBoss && state.raid && state.raid.maxShield > 0
          ? Math.max(0, state.raid.shield / state.raid.maxShield)
          : undefined,
      raidStaggered:
        isRaidBoss && state.raid ? state.raid.staggerTimer > 0 : false,
    });
  }

  private updateCamera(state: GameState, dt: number) {
    const smooth = 1 - Math.exp(-9.5 * Math.min(0.05, Math.max(0.001, dt)));
    let tx = 0;
    let ty = 1.92;
    let tz = 10.6;
    let lx = 0;
    let ly = 1.28;
    let lz = 0;
    let targetFov = 36;

    const p1x = toWorldX(state.p1.x);
    const p2x = toWorldX(state.p2.x);
    const p1y = toWorldY(state.p1.y);
    const p2y = toWorldY(state.p2.y);
    const midX = (p1x + p2x) * 0.5;
    const dist = Math.abs(p2x - p1x);
    const maxY = Math.max(p1y, p2y);

    if (state.koFinisherCam && state.koFinisherCam.timer > 0) {
      // Dramatic 3D orbital Slow-Mo KO Finisher Cam
      const kc = state.koFinisherCam;
      const p = 1 - kc.timer / Math.max(0.01, kc.duration);
      this.koOrbitAngle = Math.sin(p * Math.PI * 0.85) * 0.52;
      const fx = toWorldX(kc.focusX);
      const fy = Math.max(0.75, toWorldY(kc.focusY));
      const radius = 5.4 - Math.sin(p * Math.PI) * 0.9;
      lx = fx;
      ly = fy;
      tx = fx + Math.sin(this.koOrbitAngle) * radius;
      ty = fy + 0.55;
      tz = Math.cos(this.koOrbitAngle) * radius;
      targetFov = 34;
    } else if (state.superFreeze) {
      // Tight angled Elemental Surge Super-Freeze close-up
      const actor =
        state.superFreeze.actorId === 'p1' ? state.p1 : state.p2;
      const ax = toWorldX(actor.x);
      const ay = toWorldY(actor.y) + 1.08;
      lx = ax + actor.facing * 0.25;
      ly = ay;
      tx = ax + actor.facing * 1.15;
      ty = ay + 0.15;
      tz = 5.25;
      targetFov = 34;
    } else if (state.surgeClash && !state.surgeClash.resolved) {
      // Dramatic angled Ult-vs-Ult Surge Clash camera
      const cx = THREE.MathUtils.lerp(
        p1x,
        p2x,
        0.5 + state.surgeClash.balance * 0.35,
      );
      lx = cx;
      ly = 1.25;
      tx = cx + Math.sin(state.elapsed * 3.5) * 0.8;
      ty = 1.65;
      tz = 7.4;
      targetFov = 38;
    } else if (state.introActive) {
      // Low-angle cinematic Round 1 Entrance hero sweep
      const p = Math.min(1, state.introElapsed / Math.max(0.1, state.introDuration));
      lx = midX * 0.5;
      ly = 1.32;
      tx = midX * 0.5 + Math.sin(p * Math.PI) * 0.7;
      ty = THREE.MathUtils.lerp(1.38, 1.92, p);
      tz = THREE.MathUtils.lerp(8.6, 10.6, p);
      targetFov = 37;
    } else if (
      (state.phase === 'ROUND_END' || state.phase === 'MATCH_END') &&
      state.winnerId &&
      state.winnerId !== 'draw'
    ) {
      // Hero Victory Pose close-up framing
      const winner = state.winnerId === 'p1' ? state.p1 : state.p2;
      const wx = toWorldX(winner.x);
      const wy = toWorldY(winner.y) + 1.1;
      lx = wx;
      ly = wy;
      tx = wx - winner.facing * 0.7;
      ty = wy - 0.12;
      tz = 6.2;
      targetFov = 34;
    } else {
      // Standard responsive 2.5D fighting-game tracking camera
      const raidExtra = state.raid?.active ? 1.25 : 0;
      const clampedMid = THREE.MathUtils.clamp(midX * 0.52, -2.5, 2.5);
      lx = clampedMid;
      ly = 1.28 + Math.min(0.85, maxY * 0.36);
      tx = clampedMid;
      ty = 1.92 + Math.min(0.95, maxY * 0.42);
      tz = THREE.MathUtils.clamp(7.8 + dist * 0.68 + maxY * 0.45 + raidExtra, 8.2, 12.6);
      targetFov = 36;
    }

    // Apply subtle impact screen shake
    if (state.shakeTimer > 0 && state.shakeIntensity > 0) {
      const mag = state.shakeIntensity * 0.0085;
      const sx = (Math.sin(state.elapsed * 97.3) * 0.7 + Math.cos(state.elapsed * 151.1) * 0.3) * mag;
      const sy = (Math.cos(state.elapsed * 113.7) * 0.7 + Math.sin(state.elapsed * 173.9) * 0.3) * mag;
      tx += sx;
      ty += sy;
      lx += sx * 0.6;
      ly += sy * 0.6;
    }

    this.camPos.lerp(_vA.set(tx, ty, tz), smooth);
    this.camLook.lerp(_vScale.set(lx, ly, lz), smooth);
    this.camFov += (targetFov - this.camFov) * smooth;

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    if (Math.abs(this.camera.fov - this.camFov) > 0.05) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private setHitboxSlot(idx: number, rect: Rect | null, depth: number) {
    const slot = this.hitboxVis[idx];
    if (!slot) return;
    if (!rect) {
      slot.fill.visible = false;
      slot.wire.visible = false;
      return;
    }
    const w = Math.max(0.05, toWorldSize(rect.w));
    const h = Math.max(0.05, toWorldSize(rect.h));
    const cx = toWorldX(rect.x + rect.w * 0.5);
    const cy = toWorldY(rect.y + rect.h * 0.5);
    slot.fill.visible = true;
    slot.wire.visible = true;
    slot.fill.position.set(cx, cy, 0);
    slot.fill.scale.set(w, h, depth);
    slot.wire.position.set(cx, cy, 0);
    slot.wire.scale.set(w, h, depth);
  }

  render(state: GameState, realDt: number) {
    if (this.disposed || this.contextLost) return;

    this.ensureStage(state.arena);

    // Lighting modulation during Super-Freeze / Surge Clash / KO Finisher
    const cfg = STAGE_LIGHTING[state.arena];
    const isFreeze = state.superFreeze !== null;
    const isClash = state.surgeClash !== null && !state.surgeClash.resolved;
    const dimFactor = isFreeze ? 0.28 : isClash ? 0.55 : 1.0;

    this.hemiLight.intensity = cfg.hemiIntensity * dimFactor;
    this.keyLight.intensity = cfg.keyIntensity * (isFreeze ? 0.52 : 1.0);
    this.rimLight.intensity = cfg.rimIntensity * (isFreeze ? 1.85 : 1.0);

    if (isFreeze && state.superFreeze) {
      const fSpec = FIGHTER_SPECS[state.superFreeze.style];
      const actor =
        state.superFreeze.actorId === 'p1' ? state.p1 : state.p2;
      this.clashLight.color.set(fSpec.accentPrimary);
      this.clashLight.intensity = 9.5;
      this.clashLight.position.set(
        toWorldX(actor.x),
        toWorldY(actor.y) + 1.25,
        1.8,
      );
    } else if (isClash && state.surgeClash) {
      this.clashLight.color.setHex(0xffffff);
      this.clashLight.intensity = 11.0;
      const cx = THREE.MathUtils.lerp(
        toWorldX(state.p1.x),
        toWorldX(state.p2.x),
        0.5 + state.surgeClash.balance * 0.35,
      );
      this.clashLight.position.set(cx, 1.3, 1.6);
    } else {
      this.clashLight.intensity = 0;
    }

    // Update 3D stage props & ambient weather
    this.stage?.update(
      state.stageProps,
      state.stageElapsed,
      realDt,
      state.weatherIntensity,
      state.windGustVx,
    );

    // Sync primary fighters
    this.syncFighterRig(this.p1Rig, state.p1, state, false);
    this.syncFighterRig(
      this.p2Rig,
      state.p2,
      state,
      Boolean(state.raid?.active),
    );

    // Sync 3v3 Tag Assist actors
    for (let i = 0; i < this.assistRigs.length; i++) {
      const ar = this.assistRigs[i];
      const act = state.activeAssists[i];
      if (!act) {
        ar.root.visible = false;
        continue;
      }
      ar.root.visible = true;
      const aPose = solveWorldPose(
        act.x,
        act.y,
        act.facing,
        act.style,
        act.visualAction,
        act.stepTime,
        act.visualDuration,
        state.elapsed,
        act.visualComboStep,
        false,
        act.visualVariant,
      );
      ar.update({
        pose: aPose,
        rootX: act.x,
        rootY: act.y,
        facing: act.facing,
        style: act.style,
        elapsed: state.elapsed,
        action: act.visualAction,
        alpha: act.alpha * 0.92,
        isAttackGlow: act.phase === 'attack',
        clothKey: `assist3d_${act.id}`,
        windVx: state.windGustVx,
        zOffset: -0.32,
      });
    }

    // Sync spinning disarmed 3D weapons on the floor
    for (let i = 0; i < MAX_DROPPED; i++) {
      const slot = this.droppedSlots[i];
      const dw = state.droppedWeapons[i];
      if (!dw) {
        slot.holder.visible = false;
        continue;
      }
      if (slot.style !== dw.style || !slot.built) {
        if (slot.built) {
          slot.holder.remove(slot.built.group);
          slot.built.bladeMat.dispose();
          slot.built.edgeMat.dispose();
          slot.built.handleMat.dispose();
        }
        slot.style = dw.style;
        slot.built = buildWeaponMesh3D(dw.style, undefined, this.geos);
        slot.holder.add(slot.built.group);
      }
      slot.holder.visible = true;
      slot.holder.position.set(toWorldX(dw.x), Math.max(0.08, toWorldY(dw.y)), 0.14);
      slot.holder.rotation.set(0.18, dw.angle * 0.45, -dw.angle);
      const len = dw.style === 'water' || dw.style === 'lightning' ? 1.25 : 0.88;
      slot.holder.scale.set(1, len, 1);
    }

    // Sync pooled 3D particles & expanding rings
    let pCount = 0;
    let rCount = 0;
    const allParticles = state.superFreeze
      ? [...state.particles, ...state.superFreeze.particles]
      : state.particles;

    for (let i = 0; i < allParticles.length; i++) {
      const pt = allParticles[i];
      if (pt.life <= 0) continue;
      const lifeRatio = Math.max(0, Math.min(1, pt.life / Math.max(0.01, pt.maxLife)));

      if (pt.kind === 'ring') {
        if (rCount >= MAX_RINGS) continue;
        const r = this.rings[rCount++];
        r.mesh.visible = true;
        const rad = Math.max(0.08, toWorldSize(pt.size) * (1.1 + (1 - lifeRatio) * 1.4));
        r.mesh.position.set(toWorldX(pt.x), toWorldY(pt.y), 0.18);
        r.mesh.scale.set(rad, rad, rad * 0.45);
        r.mesh.rotation.set(
          Math.abs(pt.y - FLOOR_Y) < 18 ? Math.PI * 0.48 : 0.12,
          0,
          0,
        );
        r.mat.color.set(pt.color);
        r.mat.opacity = lifeRatio * pt.alpha * 0.85;
        continue;
      }

      if (pCount >= MAX_PARTICLES) continue;
      const sz = Math.max(0.02, toWorldSize(pt.size) * (0.45 + lifeRatio * 0.85));
      _vA.set(
        toWorldX(pt.x),
        toWorldY(pt.y),
        ((i % 7) - 3) * 0.045,
      );
      if (pt.kind === 'spark' || pt.kind === 'wind') {
        const ang = Math.atan2(-pt.vy, pt.vx);
        _euler.set(0, 0, ang);
        _q.setFromEuler(_euler);
        _vScale.set(sz * 2.4, sz * 0.48, sz * 0.48);
      } else {
        _euler.set(state.elapsed * 4 + i, state.elapsed * 3 + i, 0);
        _q.setFromEuler(_euler);
        _vScale.set(sz, sz, sz);
      }
      _m4.compose(_vA, _q, _vScale);
      this.particleInst.setMatrixAt(pCount, _m4);
      _color.set(pt.color).multiplyScalar(Math.max(0.2, lifeRatio * pt.alpha));
      this.particleInst.setColorAt(pCount, _color);
      pCount++;
    }
    for (let i = pCount; i < MAX_PARTICLES; i++) {
      _m4.compose(_vA.set(0, -100, 0), _q.identity(), _vScale.set(0, 0, 0));
      this.particleInst.setMatrixAt(i, _m4);
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) {
      this.particleInst.instanceColor.needsUpdate = true;
    }
    for (let i = rCount; i < MAX_RINGS; i++) {
      this.rings[i].mesh.visible = false;
    }

    // Sync 3D Elemental Projectiles & Surges (shockwaves)
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const slot = this.shockwavePool[i];
      const sw = state.shockwaves[i];
      if (!sw) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      const spec = FIGHTER_SPECS[sw.projectileStyle ?? sw.style];
      const ratio = Math.max(0, Math.min(1, sw.life / Math.max(0.01, sw.maxLife)));
      const swW = Math.max(0.24, toWorldSize(sw.width));
      const swH = Math.max(0.18, toWorldSize(sw.height));

      slot.coreMat.color.set(spec.accentSecondary);
      slot.coreMat.opacity = Math.min(1, ratio * 1.4);
      slot.outerMat.color.set(spec.accentPrimary);
      slot.outerMat.opacity = Math.min(0.75, ratio * 0.95);

      slot.group.position.set(toWorldX(sw.x), toWorldY(sw.y), 0.12);
      if (sw.kind === 'throw_projectile') {
        slot.core.scale.set(swW * 0.55, swH * 0.45, 0.12);
        slot.core.rotation.set(0, 0, state.elapsed * 16);
        slot.outer.scale.set(swH * 0.35, swW * 0.9, swH * 0.35);
        slot.outer.rotation.set(0, 0, Math.PI * 0.5);
      } else if (sw.kind === 'solar_beam' || sw.kind === 'tidal_whip') {
        slot.core.scale.set(swW * 0.5, swH * 0.35, 0.25);
        slot.core.rotation.set(0, 0, 0);
        slot.outer.scale.set(swH * 0.42, swW, swH * 0.42);
        slot.outer.rotation.set(0, 0, Math.PI * 0.5);
      } else {
        // Vertical/pillar/tornado/seismic/void rift wave
        slot.core.scale.set(swW * 0.35, swH * 0.52, swW * 0.35);
        slot.core.rotation.set(0, state.elapsed * 10, 0);
        slot.outer.scale.set(swW * 0.48, swH, swW * 0.48);
        slot.outer.rotation.set(0, -state.elapsed * 8, 0);
      }
    }

    // Sync 3D Telegraphed Stage & Raid Hazards
    for (let i = 0; i < MAX_HAZARDS; i++) {
      const slot = this.hazardPool[i];
      const hz = state.hazards[i];
      if (!hz) {
        slot.group.visible = false;
        continue;
      }
      slot.group.visible = true;
      const hx = toWorldX(hz.x);
      const hw = Math.max(0.5, toWorldSize(hz.width));
      slot.group.position.set(hx, 0, 0);

      slot.padMat.color.set(hz.accent);
      slot.ringMat.color.set(hz.accent);
      slot.beamMat.color.set(hz.accent);

      if (!hz.erupted) {
        const prog = Math.min(
          1,
          hz.timer / Math.max(0.05, hz.telegraphDuration),
        );
        slot.pad.scale.set(hw * prog, hw * 0.65 * prog, 1);
        slot.padMat.opacity = 0.22 + prog * 0.38;
        slot.ring.scale.set(hw * 0.52, hw * 0.34, 0.2);
        slot.ringMat.opacity = 0.5 + Math.sin(state.elapsed * 22) * 0.35;
        slot.beam.visible = false;
      } else {
        const eProg = Math.min(
          1,
          (hz.timer - hz.telegraphDuration) / Math.max(0.05, hz.eruptDuration),
        );
        const fade = Math.max(0, 1 - eProg);
        slot.pad.scale.set(hw * 1.15, hw * 0.72, 1);
        slot.padMat.opacity = 0.5 * fade;
        slot.ring.scale.set(hw * (0.6 + eProg * 0.5), hw * 0.4, 0.25);
        slot.ringMat.opacity = 0.85 * fade;
        slot.beam.visible = true;
        const bh = 6.2 * (0.6 + fade * 0.4);
        slot.beam.scale.set(hw * 0.42 * (0.5 + fade * 0.5), bh, hw * 0.42);
        slot.beam.position.set(0, bh * 0.5, 0);
        slot.beamMat.opacity = 0.78 * fade;
      }
    }

    // Sync 3D Mist Zones
    for (let i = 0; i < MAX_MIST; i++) {
      const slot = this.mistPool[i];
      const mz = state.mistZones[i];
      if (!mz) {
        slot.mesh.visible = false;
        continue;
      }
      slot.mesh.visible = true;
      const r = toWorldSize(mz.radius);
      const fade = Math.max(0, Math.min(1, mz.life / Math.max(0.1, mz.maxLife)));
      slot.mesh.position.set(toWorldX(mz.x), 0.14, 0);
      slot.mesh.scale.set(r, 0.28, r * 0.55);
      slot.mat.opacity = fade * 0.26;
    }

    // Sync 3D Ult-vs-Ult Surge Clash beams & central orb
    if (isClash && state.surgeClash) {
      const sc = state.surgeClash;
      this.clashGroup.visible = true;
      const x1 = toWorldX(state.p1.x) + state.p1.facing * 0.4;
      const x2 = toWorldX(state.p2.x) + state.p2.facing * 0.4;
      const mid = THREE.MathUtils.lerp(x1, x2, 0.5 + sc.balance * 0.38);
      const y = 1.25;
      const pulse = 1 + Math.sin(state.elapsed * 32) * 0.18;

      this.clashBeamP1Mat.color.set(FIGHTER_SPECS[sc.p1Style].accentPrimary);
      this.clashBeamP2Mat.color.set(FIGHTER_SPECS[sc.p2Style].accentPrimary);

      const len1 = Math.max(0.2, Math.abs(mid - x1));
      const len2 = Math.max(0.2, Math.abs(x2 - mid));
      this.clashBeamP1.position.set((x1 + mid) * 0.5, y, 0.22);
      this.clashBeamP1.scale.set(0.22 * pulse, len1, 0.22 * pulse);
      this.clashBeamP2.position.set((x2 + mid) * 0.5, y, 0.22);
      this.clashBeamP2.scale.set(0.22 * pulse, len2, 0.22 * pulse);

      this.clashOrb.position.set(mid, y, 0.24);
      this.clashOrb.scale.setScalar(0.46 * pulse);
      this.clashRing.position.set(mid, y, 0.24);
      this.clashRing.scale.setScalar(0.72 * pulse);
      this.clashRing.rotation.set(state.elapsed * 6, state.elapsed * 9, 0);
    } else {
      this.clashGroup.visible = false;
    }

    // Sync Training mode 3D wireframe hitboxes/hurtboxes
    const showBoxes = state.mode === 'training' && state.training.showHitboxes;
    if (showBoxes) {
      this.setHitboxSlot(0, getHurtbox(state.p1), 0.45);
      this.setHitboxSlot(1, getHeadHurtbox(state.p1, state.elapsed), 0.35);
      this.setHitboxSlot(2, getActiveHitbox(state.p1), 0.52);
      this.setHitboxSlot(3, getHurtbox(state.p2), 0.45);
      this.setHitboxSlot(4, getHeadHurtbox(state.p2, state.elapsed), 0.35);
      this.setHitboxSlot(5, getActiveHitbox(state.p2), 0.52);
    } else {
      for (let i = 0; i < this.hitboxVis.length; i++) {
        this.hitboxVis[i].fill.visible = false;
        this.hitboxVis[i].wire.visible = false;
      }
    }

    // Smooth 3D fighting-game camera & render!
    this.updateCamera(state, realDt);
    this.renderer.render(this.scene, this.camera);
  }

  /** Projects a 2D deterministic arena point into overlay pixel coordinates (1280x720 logical). */
  projectToOverlay(px: number, py: number): {x: number; y: number} {
    _vA.set(toWorldX(px), toWorldY(py), 0.15).project(this.camera);
    return {
      x: (_vA.x * 0.5 + 0.5) * ARENA_WIDTH,
      y: (-_vA.y * 0.5 + 0.5) * ARENA_HEIGHT,
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.stage?.dispose();
    this.p1Rig.dispose();
    this.p2Rig.dispose();
    for (const ar of this.assistRigs) ar.dispose();
    for (const ds of this.droppedSlots) {
      if (ds.built) {
        ds.built.bladeMat.dispose();
        ds.built.edgeMat.dispose();
        ds.built.handleMat.dispose();
      }
    }
    this.particleMat.dispose();
    for (const r of this.rings) r.mat.dispose();
    for (const sw of this.shockwavePool) {
      sw.coreMat.dispose();
      sw.outerMat.dispose();
    }
    for (const hz of this.hazardPool) {
      hz.padMat.dispose();
      hz.ringMat.dispose();
      hz.beamMat.dispose();
    }
    for (const mz of this.mistPool) mz.mat.dispose();
    this.clashBeamP1Mat.dispose();
    this.clashBeamP2Mat.dispose();
    this.clashOrbMat.dispose();
    for (const hb of this.hitboxVis) {
      hb.fillMat.dispose();
      hb.wireMat.dispose();
    }
    this.shadowTex.dispose();
    this.geos.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}

/**
 * Lightweight transparent 2D HUD-overlay pass layered directly above the WebGL canvas.
 * Draws razor-sharp floating combat damage numbers, Super-Freeze cut-in brush banner,
 * and KO impact flash lines with zero ctx.shadowBlur and zero WebGL texture churn.
 */
export function renderArenaOverlay2D(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  arena3d: ArenaRenderer3D,
  textScale = 1,
) {
  ctx.clearRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // 1. Dramatic Super-Freeze speed lines & calligraphic Surge callout banner
  if (state.superFreeze) {
    const sf = state.superFreeze;
    const fp = Math.min(1, sf.elapsed / Math.max(0.01, sf.duration));
    const callout = SURGE_CALLOUTS[sf.style];
    const actor = sf.actorId === 'p1' ? state.p1 : state.p2;
    const focus = arena3d.projectToOverlay(actor.x, actor.y - 110);

    ctx.save();
    ctx.strokeStyle = callout.secondary;
    ctx.globalAlpha = 0.24 + Math.sin(fp * Math.PI) * 0.36;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + fp * 0.9;
      const r0 = 110 + (1 - fp) * 70;
      const r1 = 820;
      ctx.beginPath();
      ctx.moveTo(focus.x + Math.cos(ang) * r0, focus.y + Math.sin(ang) * r0);
      ctx.lineTo(focus.x + Math.cos(ang) * r1, focus.y + Math.sin(ang) * r1);
      ctx.stroke();
    }

    // Slanted ink-brush callout strip
    const slide = Math.min(1, fp * 5.2);
    const bandY = ARENA_HEIGHT * 0.24;
    ctx.globalAlpha = Math.min(1, (1 - fp) * 5.5) * 0.94;
    ctx.fillStyle = '#09050e';
    ctx.beginPath();
    ctx.moveTo(0, bandY - 38);
    ctx.lineTo(ARENA_WIDTH, bandY - 52);
    ctx.lineTo(ARENA_WIDTH, bandY + 34);
    ctx.lineTo(0, bandY + 48);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = callout.primary;
    ctx.lineWidth = 4;
    ctx.stroke();

    const offsetX = (1 - slide) * (sf.actorId === 'p1' ? -220 : 220);
    ctx.font = `900 ${Math.round(52 * textScale)}px "Arial Black", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#050208';
    ctx.strokeText(callout.text, ARENA_WIDTH * 0.5 + offsetX, bandY);
    ctx.fillStyle = callout.secondary;
    ctx.fillText(callout.text, ARENA_WIDTH * 0.5 + offsetX, bandY);
    ctx.restore();
  }

  // 2. Slow-Mo KO Finisher white impact flash & focus vignette
  if (state.koFinisherCam && state.koFinisherCam.flashTimer > 0) {
    const alpha = Math.min(0.65, state.koFinisherCam.flashTimer * 2.8);
    ctx.fillStyle = `rgba(255, 250, 240, ${alpha})`;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
  }

  // 3. Projected floating combat damage / CRIT / HEAD / PARRY / DISARM callout texts
  if (state.floatingTexts.length > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < state.floatingTexts.length; i++) {
      const ft = state.floatingTexts[i];
      if (ft.life <= 0) continue;
      const ratio = Math.max(0, Math.min(1, ft.life / Math.max(0.01, ft.maxLife)));
      const alpha = Math.min(1, ratio * 1.9);
      const pos = arena3d.projectToOverlay(ft.x, ft.y);
      const fontPx = Math.max(
        14,
        Math.round(23 * ft.scale * textScale),
      );
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${fontPx}px "Arial Black", system-ui, sans-serif`;
      ctx.lineWidth = Math.max(3, fontPx * 0.18);
      ctx.strokeStyle = 'rgba(8, 4, 12, 0.92)';
      ctx.strokeText(ft.text, pos.x, pos.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, pos.x, pos.y);
    }
    ctx.restore();
  }
}
