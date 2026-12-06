import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {solveWorldPose} from '../animations';
import {ARENA_WIDTH, FIGHTER_SPECS, FLOOR_Y} from '../constants';
import type {MovePreviewId} from '../movelist';
import {
  computePreviewDummy,
  getPreviewMotion,
  type PreviewMotionState,
} from '../renderer';
import type {ElementStyle, TrailPoint} from '../types';
import {FighterRig3D} from './fighterRig3D';
import {
  createContactShadowTexture,
  createDojoFloorTexture,
  detectSoftwareGl,
  SharedGeometries,
  toWorldX,
  toWorldY,
} from './shared';

const LOGICAL_W = 420;
const LOGICAL_H = 250;
const PREVIEW_FLOOR_Y = LOGICAL_H - 28;
const PREVIEW_BASE_X = LOGICAL_W * 0.36;

/** Maps preview stage (420x250, floor 222) into the standard arena coordinate frame so FighterRig3D matches 1:1. */
const PREVIEW_SHIFT_X = ARENA_WIDTH * 0.5 - LOGICAL_W * 0.5;
const PREVIEW_SHIFT_Y = FLOOR_Y - PREVIEW_FLOOR_Y;

interface WireBox {
  fill: THREE.Mesh;
  wire: THREE.LineSegments;
  fillMat: THREE.MeshBasicMaterial;
  wireMat: THREE.LineBasicMaterial;
}

export class MovePreviewRenderer3D {
  readonly renderer: THREE.WebGLRenderer;
  readonly isSoftwareGl: boolean;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly geos = new SharedGeometries();
  private readonly shadowTex: THREE.CanvasTexture;
  private readonly floorTex: THREE.CanvasTexture;

  private readonly rimLight: THREE.DirectionalLight;
  private readonly accentLight: THREE.PointLight;
  private readonly wallProp: THREE.Mesh;
  private readonly impactRing: THREE.Mesh;
  private readonly impactRingMat: THREE.MeshBasicMaterial;
  private readonly impactCore: THREE.Mesh;
  private readonly impactCoreMat: THREE.MeshBasicMaterial;
  private readonly crouchGuide: THREE.Mesh;

  private readonly primaryRig: FighterRig3D;
  private readonly dummyRig: FighterRig3D;
  private readonly extraDisposables: Array<{dispose: () => void}> = [];

  // 3D wireframe boxes: [p1Hurt, p1Head, p1Hit, dummyHurt, dummyHead]
  private readonly boxes: WireBox[] = [];

  // Rolling 3D weapon & kick trail history for the preview fighter
  private weaponTrail: TrailPoint[] = [];
  private offhandTrail: TrailPoint[] = [];
  private kickTrail: TrailPoint[] = [];
  private lastKey = '';
  private lastElapsed = 0;

  private lastW = 0;
  private lastH = 0;
  private contextLost = false;
  private disposed = false;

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
    this.renderer.toneMappingExposure = 1.15;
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
    this.scene.background = new THREE.Color(0x0b0710);
    this.scene.fog = new THREE.FogExp2(0x0b0710, 0.085);

    this.camera = new THREE.PerspectiveCamera(34, 42 / 25, 0.1, 45);
    this.camera.position.set(0.18, 1.38, 4.85);
    this.camera.lookAt(0.12, 0.92, 0);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.scene.environment = this.envRT.texture;

    const hemi = new THREE.HemisphereLight(0xf6d8b8, 0x16101e, 1.05);
    const key = new THREE.DirectionalLight(0xfff1dc, 2.35);
    key.position.set(2.5, 5.5, 5.0);
    this.rimLight = new THREE.DirectionalLight(0xff6a1f, 2.5);
    this.rimLight.position.set(-1.5, 3.2, -4.5);
    this.accentLight = new THREE.PointLight(0xff6a1f, 4.5, 10);
    this.accentLight.position.set(-0.4, 1.2, -1.5);
    this.scene.add(hemi, key, this.rimLight, this.accentLight);

    this.shadowTex = createContactShadowTexture();
    this.floorTex = createDojoFloorTexture(
      'sunset',
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.floorTex.repeat.set(4, 3);

    // Compact dark-dojo 3D training mat & subtle shoji background columns
    const floorGeo = new THREE.PlaneGeometry(16, 12);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.floorTex,
      color: 0x7a6558,
      roughness: 0.52,
      metalness: 0.22,
    });
    this.extraDisposables.push(floorGeo, floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI * 0.5;
    floor.position.set(0, -0.01, -1.5);
    this.scene.add(floor);

    const trimMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.34,
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1c141d,
      roughness: 0.72,
      metalness: 0.25,
    });
    this.extraDisposables.push(trimMat, pillarMat);

    const matLineF = new THREE.Mesh(this.geos.box, trimMat);
    matLineF.scale.set(4.8, 0.008, 0.03);
    matLineF.position.set(0.1, 0.004, 0.55);
    const matLineB = new THREE.Mesh(this.geos.box, trimMat);
    matLineB.scale.set(4.8, 0.008, 0.03);
    matLineB.position.set(0.1, 0.004, -0.55);
    this.scene.add(matLineF, matLineB);

    for (const px of [-2.4, 0.1, 2.6]) {
      const col = new THREE.Mesh(this.geos.box, pillarMat);
      col.scale.set(0.14, 4.2, 0.14);
      col.position.set(px, 2.1, -2.6);
      this.scene.add(col);
    }

    // Optional wall-jump backstop pillar
    this.wallProp = new THREE.Mesh(this.geos.box, pillarMat);
    this.wallProp.scale.set(0.24, 3.2, 0.9);
    this.wallProp.position.set(toWorldX(PREVIEW_SHIFT_X + 28), 1.6, 0);
    this.wallProp.visible = false;
    this.scene.add(this.wallProp);

    // Impact ring + core spark
    this.impactRingMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.impactCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.impactRing = new THREE.Mesh(this.geos.torus, this.impactRingMat);
    this.impactRing.visible = false;
    this.impactRing.renderOrder = 9;
    this.impactCore = new THREE.Mesh(this.geos.octa, this.impactCoreMat);
    this.impactCore.visible = false;
    this.impactCore.renderOrder = 10;
    this.scene.add(this.impactRing, this.impactCore);

    // High-slash guide beam for crouch preview
    const guideMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      transparent: true,
      opacity: 0.65,
    });
    this.extraDisposables.push(guideMat);
    this.crouchGuide = new THREE.Mesh(this.geos.box, guideMat);
    this.crouchGuide.visible = false;
    this.scene.add(this.crouchGuide);

    // Primary fighter + sparring dummy rigs
    this.primaryRig = new FighterRig3D(this.geos, this.shadowTex);
    this.dummyRig = new FighterRig3D(this.geos, this.shadowTex);
    this.scene.add(this.primaryRig.root, this.dummyRig.root);

    // Translucent 3D hitbox/hurtbox wireframe cubes
    const hexes = [0x38bdf8, 0xfacc15, 0xef4444, 0x38bdf8, 0xfacc15];
    for (const hex of hexes) {
      const fillMat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
      const wireMat = new THREE.LineBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.92,
      });
      const fill = new THREE.Mesh(this.geos.box, fillMat);
      const wire = new THREE.LineSegments(this.geos.edgesBox, wireMat);
      fill.visible = false;
      wire.visible = false;
      fill.renderOrder = 11;
      wire.renderOrder = 12;
      this.scene.add(fill, wire);
      this.boxes.push({fill, wire, fillMat, wireMat});
    }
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

  private setBox(
    idx: number,
    visible: boolean,
    cx = 0,
    cy = 0,
    w = 0.5,
    h = 0.5,
    d = 0.45,
  ) {
    const b = this.boxes[idx];
    if (!b) return;
    b.fill.visible = visible;
    b.wire.visible = visible;
    if (!visible) return;
    b.fill.position.set(cx, cy, 0);
    b.fill.scale.set(w, h, d);
    b.wire.position.set(cx, cy, 0);
    b.wire.scale.set(w, h, d);
  }

  render(
    style: ElementStyle,
    previewId: MovePreviewId,
    elapsed: number,
    opts: {unarmed: boolean; showHitboxes: boolean},
  ) {
    if (this.disposed || this.contextLost) return;

    const key = `${style}_${previewId}_${opts.unarmed ? 'u' : 'w'}`;
    if (key !== this.lastKey || elapsed < this.lastElapsed - 0.05) {
      this.weaponTrail = [];
      this.offhandTrail = [];
      this.kickTrail = [];
      this.lastKey = key;
    }
    const dt = Math.max(0.001, Math.min(0.05, elapsed - this.lastElapsed));
    this.lastElapsed = elapsed;

    const spec = FIGHTER_SPECS[style];
    this.rimLight.color.set(spec.accentPrimary);
    this.accentLight.color.set(spec.accentPrimary);
    this.accentLight.intensity =
      previewId === 'surge' ? 6.5 : 4.2 + Math.sin(elapsed * 2.5) * 0.6;

    const rawM = getPreviewMotion(
      style,
      previewId,
      elapsed,
      PREVIEW_BASE_X,
      PREVIEW_FLOOR_Y,
    );
    const m: PreviewMotionState = opts.unarmed
      ? {...rawM, isDisarmed: true}
      : rawM;

    const px = m.x + PREVIEW_SHIFT_X;
    const py = m.y + PREVIEW_SHIFT_Y;

    const pose = solveWorldPose(
      px,
      py,
      1,
      style,
      m.action,
      m.actionTime,
      m.actionDuration,
      elapsed,
      m.comboStep,
      m.isDisarmed,
      m.attackVariant ?? 'neutral',
      m.grappleDir ?? 'forward',
      m.grapplePhase ?? 'none',
      m.knockdownPhase ?? 'none',
      m.knockdownRollDir ?? 1,
      `prev3d_${style}_${previewId}`,
    );

    // Fade existing trails and append fresh samples when active
    const decay = dt * 6.8;
    const fadeList = (arr: TrailPoint[]) => {
      for (let i = arr.length - 1; i >= 0; i--) {
        arr[i].alpha -= decay;
        if (arr[i].alpha <= 0.02) arr.splice(i, 1);
      }
    };
    fadeList(this.weaponTrail);
    fadeList(this.offhandTrail);
    fadeList(this.kickTrail);

    if (m.showWeaponTrail && !m.isDisarmed) {
      this.weaponTrail.push({
        x1: pose.weaponBase.x,
        y1: pose.weaponBase.y,
        x2: pose.weaponTip.x,
        y2: pose.weaponTip.y,
        alpha: 0.92,
      });
      if (this.weaponTrail.length > 12) this.weaponTrail.shift();
      if (style === 'wind' || style === 'ice') {
        this.offhandTrail.push({
          x1: pose.backWeaponBase.x,
          y1: pose.backWeaponBase.y,
          x2: pose.backWeaponTip.x,
          y2: pose.backWeaponTip.y,
          alpha: 0.85,
        });
        if (this.offhandTrail.length > 10) this.offhandTrail.shift();
      }
    }
    if (m.showKickTrail) {
      this.kickTrail.push({
        x1: pose.frontKnee.x,
        y1: pose.frontKnee.y,
        x2: pose.frontFoot.x,
        y2: pose.frontFoot.y,
        alpha: 0.9,
      });
      if (this.kickTrail.length > 10) this.kickTrail.shift();
    }

    const alpha =
      m.action === 'dodge' || m.action === 'wakeup_roll'
        ? 0.62
        : m.action === 'knockdown' && m.knockdownPhase === 'down'
          ? 0.78
          : 1;

    this.primaryRig.update({
      pose,
      rootX: px,
      rootY: py,
      facing: 1,
      style,
      elapsed,
      action: m.action,
      isDisarmed: m.isDisarmed,
      alpha,
      blockActive: m.isBlock,
      ironWillFlash: m.isIronWillFlash,
      counterStance: m.isCounterStance,
      stoneArmor: m.isStoneArmor,
      glacialMirror: m.isGlacialMirror,
      solarFlareFlash: m.isSolarFlareFlash,
      isEnergized: m.isEnergized,
      isAttackGlow: m.isAttackGlow,
      enchantment: m.enchantment,
      weaponTrail: this.weaponTrail,
      offhandTrail: this.offhandTrail,
      kickTrail: this.kickTrail,
      clothKey: `prev3d_${style}_${previewId}`,
    });

    // Optional reactive sparring dummy
    const dummy = computePreviewDummy(
      style,
      previewId,
      elapsed,
      PREVIEW_BASE_X,
      PREVIEW_FLOOR_Y,
      LOGICAL_W,
      m,
    );
    if (dummy) {
      this.dummyRig.root.visible = true;
      const dx = dummy.x + PREVIEW_SHIFT_X;
      const dy = dummy.y + PREVIEW_SHIFT_Y;
      const dPose = solveWorldPose(
        dx,
        dy,
        -1,
        dummy.style,
        dummy.action,
        dummy.actionTime,
        dummy.actionDuration,
        elapsed,
        1,
        false,
        dummy.attackVariant ?? 'neutral',
        dummy.grappleDir ?? 'forward',
        dummy.grapplePhase ?? 'none',
        dummy.knockdownPhase ?? 'none',
        1,
      );
      this.dummyRig.update({
        pose: dPose,
        rootX: dx,
        rootY: dy,
        facing: -1,
        style: dummy.style,
        elapsed,
        action: dummy.action,
        alpha: 0.78,
        hitFlash: dummy.isHitFlash,
        blockActive: dummy.isBlock,
        isAttackGlow: dummy.isAttackGlow,
        clothKey: `prev3d_dummy_${previewId}`,
      });

      // 3D Impact flash ring
      if (dummy.impact) {
        const ix = toWorldX(dummy.impact.x + PREVIEW_SHIFT_X);
        const iy = toWorldY(dummy.impact.y + PREVIEW_SHIFT_Y);
        const pulse = 0.24 + Math.abs(Math.sin(elapsed * 24)) * 0.22;
        this.impactRing.visible = true;
        this.impactRing.position.set(ix, iy, 0.22);
        this.impactRing.scale.setScalar(dummy.impact.ring ? pulse * 1.45 : pulse);
        this.impactRingMat.color.set(dummy.impact.color);
        this.impactCore.visible = true;
        this.impactCore.position.set(ix, iy, 0.24);
        this.impactCore.scale.setScalar(pulse * 0.45);
        this.impactCore.rotation.set(elapsed * 12, elapsed * 14, 0);
      } else {
        this.impactRing.visible = false;
        this.impactCore.visible = false;
      }

      // Dummy wireframe hurtboxes when Hitboxes: ON
      if (opts.showHitboxes) {
        const dH = dummy.action === 'knockdown' ? 0.55 : 1.52;
        this.setBox(
          3,
          true,
          toWorldX(dx),
          toWorldY(dy) + dH * 0.5,
          0.56,
          dH,
          0.42,
        );
        this.setBox(
          4,
          true,
          toWorldX(dPose.head.x),
          toWorldY(dPose.head.y),
          0.34,
          0.34,
          0.34,
        );
      } else {
        this.setBox(3, false);
        this.setBox(4, false);
      }
    } else {
      this.dummyRig.root.visible = false;
      this.impactRing.visible = false;
      this.impactCore.visible = false;
      this.setBox(3, false);
      this.setBox(4, false);
    }

    // Primary fighter 3D wireframe hitboxes/hurtboxes
    if (opts.showHitboxes) {
      const pH = m.action === 'crouch' ? 1.0 : m.action === 'knockdown' ? 0.52 : 1.54;
      this.setBox(0, true, toWorldX(px), toWorldY(py) + pH * 0.5, 0.58, pH, 0.42);
      this.setBox(
        1,
        true,
        toWorldX(pose.head.x),
        toWorldY(pose.head.y),
        0.34,
        0.34,
        0.34,
      );
      if (m.isAttackGlow) {
        const hx = m.showKickTrail
          ? (pose.frontKnee.x + pose.frontFoot.x) * 0.5
          : (pose.weaponBase.x + pose.weaponTip.x) * 0.5;
        const hy = m.showKickTrail
          ? (pose.frontKnee.y + pose.frontFoot.y) * 0.5
          : (pose.weaponBase.y + pose.weaponTip.y) * 0.5;
        const hw = m.isDisarmed ? 0.72 : 1.05;
        const hh = m.attackVariant === 'down' ? 0.48 : 0.68;
        this.setBox(2, true, toWorldX(hx), toWorldY(hy), hw, hh, 0.5);
      } else {
        this.setBox(2, false);
      }
    } else {
      this.setBox(0, false);
      this.setBox(1, false);
      this.setBox(2, false);
    }

    // Wall-jump pillar & crouch high-slash line guide
    this.wallProp.visible = Boolean(m.showWallProp);
    if (previewId === 'crouch') {
      this.crouchGuide.visible = true;
      this.crouchGuide.position.set(
        toWorldX(px + 20),
        toWorldY(FLOOR_Y - 142),
        0.18,
      );
      this.crouchGuide.scale.set(1.4, 0.025, 0.025);
    } else {
      this.crouchGuide.visible = false;
    }

    // Subtle slow breathing camera parallax for 3D depth
    const isFreeze = m.superFreezeProgress !== undefined;
    const camX = isFreeze
      ? toWorldX(px) + 0.35
      : 0.18 + Math.sin(elapsed * 0.75) * 0.16;
    const camY = isFreeze ? 1.12 : 1.32;
    const camZ = isFreeze ? 3.55 : 4.75;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(
      isFreeze ? toWorldX(px) : 0.12,
      isFreeze ? 0.96 : 0.9,
      0,
    );

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.primaryRig.dispose();
    this.dummyRig.dispose();
    this.impactRingMat.dispose();
    this.impactCoreMat.dispose();
    for (const b of this.boxes) {
      b.fillMat.dispose();
      b.wireMat.dispose();
    }
    for (const d of this.extraDisposables) d.dispose();
    this.shadowTex.dispose();
    this.floorTex.dispose();
    this.geos.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
