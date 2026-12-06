import * as THREE from 'three';
import {STAGE_LEFT, STAGE_RIGHT} from '../constants';
import type {ArenaStageId, StagePropsState} from '../types';
import {
  _euler,
  _m4,
  _q,
  _vA,
  _vScale,
  createDojoFloorTexture,
  createSkyBackdropTexture,
  SharedGeometries,
  toWorldSize,
  toWorldX,
  toWorldY,
} from './shared';

export interface StageLightingConfig {
  fogColor: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  rimColor: number;
  rimIntensity: number;
  bgColor: number;
}

export const STAGE_LIGHTING: Record<ArenaStageId, StageLightingConfig> = {
  sunset: {
    fogColor: 0x5c2620,
    fogDensity: 0.022,
    hemiSky: 0xffc685,
    hemiGround: 0x3b1e16,
    hemiIntensity: 1.05,
    keyColor: 0xffe0b2,
    keyIntensity: 2.35,
    keyPos: [4, 9, 8],
    rimColor: 0xff6e30,
    rimIntensity: 2.1,
    bgColor: 0x26111c,
  },
  bamboo: {
    fogColor: 0x102826,
    fogDensity: 0.028,
    hemiSky: 0x8adbd2,
    hemiGround: 0x101c1a,
    hemiIntensity: 0.95,
    keyColor: 0xd0f5ee,
    keyIntensity: 1.95,
    keyPos: [-3, 10, 8],
    rimColor: 0x34d399,
    rimIntensity: 1.9,
    bgColor: 0x081518,
  },
  forge: {
    fogColor: 0x33120c,
    fogDensity: 0.026,
    hemiSky: 0xff9a5c,
    hemiGround: 0x380d08,
    hemiIntensity: 0.9,
    keyColor: 0xffcfa3,
    keyIntensity: 2.15,
    keyPos: [2, 9, 8],
    rimColor: 0xff4500,
    rimIntensity: 2.5,
    bgColor: 0x140708,
  },
  pagoda: {
    fogColor: 0x172644,
    fogDensity: 0.022,
    hemiSky: 0xb5d0ff,
    hemiGround: 0x141a2b,
    hemiIntensity: 1.05,
    keyColor: 0xe3eeff,
    keyIntensity: 2.1,
    keyPos: [-4, 10, 8],
    rimColor: 0x60a5fa,
    rimIntensity: 2.0,
    bgColor: 0x0a1024,
  },
  void_eclipse: {
    fogColor: 0x200a36,
    fogDensity: 0.025,
    hemiSky: 0xd8a8ff,
    hemiGround: 0x160724,
    hemiIntensity: 0.95,
    keyColor: 0xf5dcff,
    keyIntensity: 2.15,
    keyPos: [0, 10, 8],
    rimColor: 0xc026d3,
    rimIntensity: 2.6,
    bgColor: 0x090312,
  },
};

interface WeatherParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  size: number;
}

interface LanternNode3D {
  pivot: THREE.Group;
  rope: THREE.Mesh;
  body: THREE.Mesh;
  capTop: THREE.Mesh;
  capBot: THREE.Mesh;
  bodyMat: THREE.MeshBasicMaterial;
}

interface BambooNode3D {
  baseMesh: THREE.Mesh;
  topMesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  topMat: THREE.MeshStandardMaterial;
}

const WEATHER_COUNT = 88;
const MAX_LANTERNS = 6;
const MAX_BAMBOO = 10;

export class ArenaStage3D {
  readonly root = new THREE.Group();
  readonly stageId: ArenaStageId;

  private readonly disposables: Array<{dispose: () => void}> = [];
  private readonly floatingMonoliths: Array<{
    mesh: THREE.Object3D;
    baseY: number;
    phase: number;
  }> = [];
  private voidRuneRing: THREE.Mesh | null = null;
  private magmaMat: THREE.MeshBasicMaterial | null = null;

  private readonly lanterns: LanternNode3D[] = [];
  private readonly bamboo: BambooNode3D[] = [];

  private readonly weatherInst: THREE.InstancedMesh;
  private readonly weatherData: WeatherParticle[] = [];

  constructor(
    stageId: ArenaStageId,
    geos: SharedGeometries,
    maxAniso: number,
  ) {
    this.stageId = stageId;

    // 1. Sky backdrop card far behind the dojo (no closed box edges)
    const skyTex = createSkyBackdropTexture(stageId);
    this.disposables.push(skyTex);
    const skyGeo = new THREE.PlaneGeometry(76, 36);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      fog: false,
      depthWrite: false,
    });
    this.disposables.push(skyGeo, skyMat);
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.position.set(0, 11.5, -24);
    skyMesh.renderOrder = -10;
    this.root.add(skyMesh);

    // 2. Extended outdoor textured floor plane (never ends abruptly)
    const floorTex = createDojoFloorTexture(stageId, maxAniso);
    this.disposables.push(floorTex);
    const floorGeo = new THREE.PlaneGeometry(52, 34);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: stageId === 'bamboo' ? 0.28 : stageId === 'void_eclipse' ? 0.34 : 0.62,
      metalness: stageId === 'bamboo' ? 0.25 : stageId === 'void_eclipse' ? 0.42 : 0.12,
    });
    this.disposables.push(floorGeo, floorMat);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI * 0.5;
    floorMesh.position.set(0, -0.02, -4);
    this.root.add(floorMesh);

    // 3. Raised combat plane deck strip with subtle glowing edge trim & wall-jump corner markers
    const trimColor =
      stageId === 'sunset'
        ? 0xd97706
        : stageId === 'bamboo'
          ? 0x10b981
          : stageId === 'forge'
            ? 0xf97316
            : stageId === 'pagoda'
              ? 0x93c5fd
              : 0xc026d3;

    const curbMat = new THREE.MeshStandardMaterial({
      color: stageId === 'sunset' ? 0x2b1810 : 0x181822,
      roughness: 0.55,
      metalness: 0.35,
    });
    const trimMat = new THREE.MeshBasicMaterial({
      color: trimColor,
      transparent: true,
      opacity: 0.38,
    });
    this.disposables.push(curbMat, trimMat);

    const deckW = toWorldX(STAGE_RIGHT) - toWorldX(STAGE_LEFT) + 1.2;
    const frontCurb = new THREE.Mesh(geos.box, curbMat);
    frontCurb.scale.set(deckW + 4, 0.14, 0.35);
    frontCurb.position.set(0, -0.07, 1.55);
    const backCurb = new THREE.Mesh(geos.box, curbMat);
    backCurb.scale.set(deckW + 4, 0.18, 0.42);
    backCurb.position.set(0, -0.04, -1.75);
    const centerLine = new THREE.Mesh(geos.box, trimMat);
    centerLine.scale.set(deckW, 0.008, 0.045);
    centerLine.position.set(0, 0.004, 0.52);
    const backLine = new THREE.Mesh(geos.box, trimMat);
    backLine.scale.set(deckW, 0.008, 0.045);
    backLine.position.set(0, 0.004, -0.52);
    this.root.add(frontCurb, backCurb, centerLine, backLine);

    // Corner wall-jump dojo boundary posts
    const leftX = toWorldX(STAGE_LEFT) - 0.38;
    const rightX = toWorldX(STAGE_RIGHT) + 0.38;
    for (const wx of [leftX, rightX]) {
      const post = new THREE.Mesh(geos.cylinder, curbMat);
      post.scale.set(0.16, 4.4, 0.16);
      post.position.set(wx, 2.2, -0.85);
      const band = new THREE.Mesh(geos.torus, trimMat);
      band.rotation.x = Math.PI * 0.5;
      band.scale.set(0.18, 0.18, 0.1);
      band.position.set(wx, 1.35, -0.85);
      const cap = new THREE.Mesh(geos.box, curbMat);
      cap.scale.set(0.46, 0.16, 0.46);
      cap.position.set(wx, 4.45, -0.85);
      this.root.add(post, band, cap);
    }

    // 4. Stage-specific iconic 3D architecture & celestial backdrop
    this.buildStageArchitecture(stageId, geos);

    // 5. Interactive 3D Hanging Lanterns pool
    const ropeMat = new THREE.MeshBasicMaterial({color: 0x261d18});
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x1a1210,
      roughness: 0.7,
      metalness: 0.3,
    });
    this.disposables.push(ropeMat, capMat);
    for (let i = 0; i < MAX_LANTERNS; i++) {
      const pivot = new THREE.Group();
      const rope = new THREE.Mesh(geos.cylinder, ropeMat);
      const bodyMat = new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0.94,
      });
      this.disposables.push(bodyMat);
      const body = new THREE.Mesh(geos.sphere, bodyMat);
      const capTop = new THREE.Mesh(geos.cylinder, capMat);
      const capBot = new THREE.Mesh(geos.cylinder, capMat);
      pivot.add(rope, body, capTop, capBot);
      pivot.visible = false;
      this.root.add(pivot);
      this.lanterns.push({pivot, rope, body, capTop, capBot, bodyMat});
    }

    // 6. Interactive 3D Sliceable Bamboo Stalks pool
    for (let i = 0; i < MAX_BAMBOO; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x2e6f56,
        roughness: 0.48,
        metalness: 0.1,
      });
      const topMat = new THREE.MeshStandardMaterial({
        color: 0x358264,
        roughness: 0.45,
        metalness: 0.1,
        transparent: true,
        opacity: 1,
      });
      this.disposables.push(mat, topMat);
      const baseMesh = new THREE.Mesh(geos.cylinder, mat);
      const topMesh = new THREE.Mesh(geos.cylinder, topMat);
      baseMesh.visible = false;
      topMesh.visible = false;
      this.root.add(baseMesh, topMesh);
      this.bamboo.push({baseMesh, topMesh, mat, topMat});
    }

    // 7. Ambient 3D Weather InstancedMesh
    const isRain = stageId === 'bamboo';
    const wColor =
      stageId === 'sunset'
        ? 0xffb8c6
        : stageId === 'bamboo'
          ? 0x9fe7dc
          : stageId === 'forge'
            ? 0xff7b29
            : stageId === 'pagoda'
              ? 0xdce9ff
              : 0xe879f9;

    const wMat = new THREE.MeshBasicMaterial({
      color: wColor,
      transparent: true,
      opacity: isRain ? 0.36 : 0.72,
      blending:
        stageId === 'forge' || stageId === 'void_eclipse'
          ? THREE.AdditiveBlending
          : THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(wMat);
    this.weatherInst = new THREE.InstancedMesh(
      isRain ? geos.box : geos.disc,
      wMat,
      WEATHER_COUNT,
    );
    this.weatherInst.frustumCulled = false;
    this.weatherInst.renderOrder = 4;
    this.root.add(this.weatherInst);

    for (let i = 0; i < WEATHER_COUNT; i++) {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((seed * 37) % 233280) / 233280;
      const r3 = ((seed * 101) % 233280) / 233280;
      const rising = stageId === 'forge' || stageId === 'void_eclipse';
      this.weatherData.push({
        x: (r1 - 0.5) * 19,
        y: r2 * 8.5,
        z: -6.5 + r3 * 9.5,
        vx: isRain ? -1.4 : (r2 - 0.5) * 0.9 - 0.35,
        vy: isRain
          ? -11.5 - r3 * 4
          : rising
            ? 0.9 + r3 * 1.3
            : -0.55 - r3 * 0.65,
        rot: r1 * Math.PI * 2,
        vRot: isRain ? 0 : (r3 - 0.5) * 3.6,
        size: isRain ? 0.014 : 0.045 + r3 * 0.055,
      });
    }
  }

  private buildStageArchitecture(stageId: ArenaStageId, geos: SharedGeometries) {
    const darkSil = new THREE.MeshStandardMaterial({
      color:
        stageId === 'sunset'
          ? 0x261216
          : stageId === 'bamboo'
            ? 0x0b1a19
            : stageId === 'forge'
              ? 0x1a0e0e
              : stageId === 'pagoda'
                ? 0x10182b
                : 0x120820,
      roughness: 0.85,
      metalness: 0.12,
    });
    this.disposables.push(darkSil);

    // Distant layered mountain cones behind the stage
    const mountainCoords: Array<[number, number, number, number]> = [
      [-14, 4.8, -17, 9],
      [-6, 3.6, -15, 7],
      [2, 5.2, -18, 10],
      [10, 4.0, -16, 8],
      [16, 5.4, -19, 9.5],
    ];
    for (const [mx, mh, mz, mr] of mountainCoords) {
      const m = new THREE.Mesh(geos.cone, darkSil);
      m.scale.set(mr, mh, mr * 0.45);
      m.position.set(mx, mh * 0.42, mz);
      this.root.add(m);
    }

    if (stageId === 'sunset') {
      // Blazing sunset sun disc
      const sunMat = new THREE.MeshBasicMaterial({
        color: 0xffd27d,
        fog: false,
      });
      this.disposables.push(sunMat);
      const sun = new THREE.Mesh(geos.sphere, sunMat);
      sun.scale.set(3.2, 3.2, 0.2);
      sun.position.set(0, 4.1, -18);
      this.root.add(sun);

      // Iconic vermilion Torii gate in midground
      const vermilion = new THREE.MeshStandardMaterial({
        color: 0x991f1b,
        roughness: 0.52,
        metalness: 0.15,
      });
      const blackCap = new THREE.MeshStandardMaterial({
        color: 0x180e10,
        roughness: 0.65,
        metalness: 0.25,
      });
      this.disposables.push(vermilion, blackCap);

      const torii = new THREE.Group();
      torii.position.set(0, 0, -6.2);
      for (const px of [-2.4, 2.4]) {
        const pillar = new THREE.Mesh(geos.cylinder, vermilion);
        pillar.scale.set(0.24, 5.4, 0.24);
        pillar.position.set(px, 2.7, 0);
        const plinth = new THREE.Mesh(geos.cylinder, blackCap);
        plinth.scale.set(0.34, 0.55, 0.34);
        plinth.position.set(px, 0.27, 0);
        torii.add(pillar, plinth);
      }
      const nuki = new THREE.Mesh(geos.box, vermilion);
      nuki.scale.set(6.4, 0.26, 0.28);
      nuki.position.set(0, 4.25, 0);
      const kasagi = new THREE.Mesh(geos.box, vermilion);
      kasagi.scale.set(7.6, 0.34, 0.48);
      kasagi.position.set(0, 5.28, 0);
      const kasagiTop = new THREE.Mesh(geos.box, blackCap);
      kasagiTop.scale.set(8.1, 0.2, 0.58);
      kasagiTop.position.set(0, 5.52, 0);
      const gakuzuka = new THREE.Mesh(geos.box, blackCap);
      gakuzuka.scale.set(0.45, 0.9, 0.32);
      gakuzuka.position.set(0, 4.78, 0);
      torii.add(nuki, kasagi, kasagiTop, gakuzuka);
      this.root.add(torii);

      // Flanking stone dojo lanterns
      const glowMat = new THREE.MeshBasicMaterial({color: 0xffb347});
      this.disposables.push(glowMat);
      for (const lx of [-5.2, 5.2]) {
        const base = new THREE.Mesh(geos.cylinder, blackCap);
        base.scale.set(0.22, 1.4, 0.22);
        base.position.set(lx, 0.7, -3.4);
        const core = new THREE.Mesh(geos.box, glowMat);
        core.scale.set(0.26, 0.3, 0.26);
        core.position.set(lx, 1.56, -3.4);
        const roof = new THREE.Mesh(geos.cone, blackCap);
        roof.scale.set(0.42, 0.26, 0.42);
        roof.position.set(lx, 1.85, -3.4);
        this.root.add(base, core, roof);
      }
    } else if (stageId === 'bamboo') {
      // Misty jade moon
      const moonMat = new THREE.MeshBasicMaterial({
        color: 0xcffafe,
        fog: false,
        transparent: true,
        opacity: 0.75,
      });
      this.disposables.push(moonMat);
      const moon = new THREE.Mesh(geos.sphere, moonMat);
      moon.scale.set(2.1, 2.1, 0.2);
      moon.position.set(3.2, 5.4, -18);
      this.root.add(moon);

      // Dense background bamboo forest trunks
      const stalkMat = new THREE.MeshStandardMaterial({
        color: 0x1b473a,
        roughness: 0.5,
        metalness: 0.1,
      });
      this.disposables.push(stalkMat);
      for (let i = 0; i < 24; i++) {
        const bx = -13 + i * 1.12 + ((i * 19) % 7) * 0.08;
        const bz = -3.8 - ((i * 23) % 9);
        const r = 0.08 + ((i * 7) % 5) * 0.018;
        const s = new THREE.Mesh(geos.cylinder, stalkMat);
        s.scale.set(r, 11, r);
        s.position.set(bx, 5.5, bz);
        s.rotation.z = (((i * 13) % 9) - 4) * 0.018;
        this.root.add(s);
      }
    } else if (stageId === 'forge') {
      // Glowing magma channel behind combat deck
      this.magmaMat = new THREE.MeshBasicMaterial({color: 0xff5a1f});
      this.disposables.push(this.magmaMat);
      const magmaPlane = new THREE.Mesh(geos.disc, this.magmaMat);
      magmaPlane.rotation.x = -Math.PI * 0.5;
      magmaPlane.scale.set(36, 4.2, 1);
      magmaPlane.position.set(0, -0.01, -4.4);
      this.root.add(magmaPlane);

      // Jagged volcanic basalt spires
      for (let i = 0; i < 12; i++) {
        const rx = -11 + i * 2.0;
        const rz = -6.8 - (i % 3) * 2.2;
        const rh = 3.2 + ((i * 17) % 5) * 1.1;
        const spire = new THREE.Mesh(geos.cone, darkSil);
        spire.scale.set(0.75 + (i % 2) * 0.4, rh, 0.75);
        spire.position.set(rx, rh * 0.46, rz);
        spire.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.09;
        this.root.add(spire);
      }
    } else if (stageId === 'pagoda') {
      // Huge silver harvest moon
      const moonMat = new THREE.MeshBasicMaterial({
        color: 0xeff6ff,
        fog: false,
      });
      this.disposables.push(moonMat);
      const moon = new THREE.Mesh(geos.sphere, moonMat);
      moon.scale.set(3.4, 3.4, 0.2);
      moon.position.set(-1.5, 4.8, -19);
      this.root.add(moon);

      // Multi-tiered pagoda roof silhouette
      const roofMat = new THREE.MeshStandardMaterial({
        color: 0x162238,
        roughness: 0.48,
        metalness: 0.3,
      });
      const pillarMat = new THREE.MeshStandardMaterial({
        color: 0x6b1d28,
        roughness: 0.55,
        metalness: 0.15,
      });
      this.disposables.push(roofMat, pillarMat);

      const pagoda = new THREE.Group();
      pagoda.position.set(3.4, 0, -9.5);
      for (let tier = 0; tier < 3; tier++) {
        const ty = tier * 2.2;
        const w = 4.6 - tier * 0.9;
        const core = new THREE.Mesh(geos.box, pillarMat);
        core.scale.set(w * 0.58, 1.8, w * 0.58);
        core.position.set(0, ty + 0.9, 0);
        const roof = new THREE.Mesh(geos.cone, roofMat);
        roof.scale.set(w * 0.78, 0.85, w * 0.78);
        roof.rotation.y = Math.PI * 0.25;
        roof.position.set(0, ty + 2.05, 0);
        pagoda.add(core, roof);
      }
      const spire = new THREE.Mesh(geos.cylinder, roofMat);
      spire.scale.set(0.08, 1.6, 0.08);
      spire.position.set(0, 7.2, 0);
      pagoda.add(spire);
      this.root.add(pagoda);
    } else {
      // Void Eclipse: dark eclipsed sun + glowing violet corona ring
      const coronaMat = new THREE.MeshBasicMaterial({
        color: 0xe879f9,
        fog: false,
      });
      const darkSunMat = new THREE.MeshBasicMaterial({
        color: 0x050208,
        fog: false,
      });
      this.disposables.push(coronaMat, darkSunMat);

      const corona = new THREE.Mesh(geos.torus, coronaMat);
      corona.scale.set(2.9, 2.9, 0.8);
      corona.position.set(0, 4.4, -18);
      const eclipseCore = new THREE.Mesh(geos.sphere, darkSunMat);
      eclipseCore.scale.set(2.65, 2.65, 0.2);
      eclipseCore.position.set(0, 4.4, -17.6);
      this.root.add(corona, eclipseCore);

      // Rotating arcane void ring
      const runeMat = new THREE.MeshBasicMaterial({
        color: 0xc026d3,
        transparent: true,
        opacity: 0.34,
        wireframe: true,
      });
      this.disposables.push(runeMat);
      this.voidRuneRing = new THREE.Mesh(geos.torus, runeMat);
      this.voidRuneRing.scale.set(4.6, 4.6, 0.6);
      this.voidRuneRing.position.set(0, 3.2, -9.5);
      this.root.add(this.voidRuneRing);

      // Floating fractured obsidian monoliths
      const monoMat = new THREE.MeshStandardMaterial({
        color: 0x1a0c2e,
        emissive: 0x581c87,
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.65,
      });
      this.disposables.push(monoMat);
      const coords: Array<[number, number, number, number]> = [
        [-6.5, 2.6, -6.5, 1.1],
        [-3.8, 3.8, -8.8, 0.85],
        [4.1, 3.4, -8.2, 0.95],
        [6.8, 2.3, -6.2, 1.2],
      ];
      coords.forEach(([x, y, z, s], idx) => {
        const m = new THREE.Mesh(geos.octa, monoMat);
        m.scale.set(0.55 * s, 1.65 * s, 0.55 * s);
        m.position.set(x, y, z);
        this.root.add(m);
        this.floatingMonoliths.push({mesh: m, baseY: y, phase: idx * 1.6});
      });
    }
  }

  update(
    props: StagePropsState,
    elapsed: number,
    dt: number,
    weatherIntensity: number,
    windGustVx: number,
  ) {
    // Animate Void Eclipse monoliths & rune ring
    if (this.voidRuneRing) {
      this.voidRuneRing.rotation.z = elapsed * 0.22;
    }
    for (const fm of this.floatingMonoliths) {
      fm.mesh.position.y = fm.baseY + Math.sin(elapsed * 1.3 + fm.phase) * 0.35;
      fm.mesh.rotation.y = elapsed * 0.35 + fm.phase;
    }
    if (this.magmaMat) {
      const pulse = 0.85 + Math.sin(elapsed * 2.8) * 0.15;
      this.magmaMat.color.setRGB(1.0 * pulse, 0.35 * pulse, 0.1 * pulse);
    }

    // Sync interactive swaying 3D hanging lanterns
    for (let i = 0; i < this.lanterns.length; i++) {
      const node = this.lanterns[i];
      const lp = props.lanterns[i];
      if (!lp) {
        node.pivot.visible = false;
        continue;
      }
      node.pivot.visible = true;
      const ax = toWorldX(lp.anchorX);
      const ay = toWorldY(lp.anchorY);
      const rLen = toWorldSize(lp.ropeLength);
      const sz = toWorldSize(lp.size);

      node.pivot.position.set(ax, ay, -1.15);
      node.pivot.rotation.z = -lp.angle;

      node.rope.scale.set(0.012, rLen, 0.012);
      node.rope.position.set(0, -rLen * 0.5, 0);

      node.body.scale.set(sz * 0.9, sz * 1.18, sz * 0.9);
      node.body.position.set(0, -rLen - sz * 0.8, 0);
      node.bodyMat.color.set(lp.glowColor);

      node.capTop.scale.set(sz * 0.55, sz * 0.16, sz * 0.55);
      node.capTop.position.set(0, -rLen - sz * 0.05, 0);
      node.capBot.scale.set(sz * 0.48, sz * 0.16, sz * 0.48);
      node.capBot.position.set(0, -rLen - sz * 1.55, 0);
    }

    // Sync interactive sliceable 3D bamboo stalks
    for (let i = 0; i < this.bamboo.length; i++) {
      const node = this.bamboo[i];
      const bp = props.bamboo[i];
      if (!bp) {
        node.baseMesh.visible = false;
        node.topMesh.visible = false;
        continue;
      }
      const r = Math.max(0.035, toWorldSize(bp.width) * 0.55);
      const fullH = toWorldSize(bp.height);
      const bx = toWorldX(bp.x);
      const sway =
        Math.sin(elapsed * 2.2 + bp.swayPhase) * 0.025 +
        bp.lean * 0.01 +
        windGustVx * 0.00018;
      const zPos = -0.68 - (i % 3) * 0.16;

      node.mat.color.set(bp.tint);
      node.topMat.color.set(bp.tint);

      if (!bp.sliced) {
        node.baseMesh.visible = true;
        node.topMesh.visible = false;
        node.baseMesh.scale.set(r, fullH, r);
        node.baseMesh.position.set(bx, fullH * 0.5, zPos);
        node.baseMesh.rotation.set(0, 0, -sway);
      } else {
        const cutH = Math.max(0.15, toWorldY(bp.cutY));
        const remH = Math.max(0.15, fullH - cutH);
        node.baseMesh.visible = true;
        node.baseMesh.scale.set(r, cutH, r);
        node.baseMesh.position.set(bx, cutH * 0.5, zPos);
        node.baseMesh.rotation.set(0, 0, -sway * 0.4);

        if (bp.topAlpha > 0.03) {
          node.topMesh.visible = true;
          node.topMat.opacity = bp.topAlpha;
          node.topMesh.scale.set(r, remH, r);
          node.topMesh.position.set(
            toWorldX(bp.topX),
            toWorldY(bp.topY),
            zPos + 0.12,
          );
          node.topMesh.rotation.set(
            bp.topAngle * 0.35,
            bp.topAngle * 0.2,
            -bp.topAngle,
          );
        } else {
          node.topMesh.visible = false;
        }
      }
    }

    // Update ambient 3D weather InstancedMesh
    const isRain = this.stageId === 'bamboo';
    const rising =
      this.stageId === 'forge' || this.stageId === 'void_eclipse';
    const windWorld = windGustVx * 0.008;
    const activeCount = Math.max(
      24,
      Math.min(WEATHER_COUNT, Math.round(WEATHER_COUNT * Math.max(0.55, weatherIntensity))),
    );
    const stepDt = Math.min(0.05, Math.max(0, dt));

    for (let i = 0; i < WEATHER_COUNT; i++) {
      if (i >= activeCount) {
        _vScale.set(0, 0, 0);
        _m4.compose(_vA.set(0, -100, 0), _q.identity(), _vScale);
        this.weatherInst.setMatrixAt(i, _m4);
        continue;
      }
      const p = this.weatherData[i];
      p.x += (p.vx + windWorld) * stepDt;
      p.y += p.vy * stepDt;
      p.rot += p.vRot * stepDt;

      if (p.x < -10) p.x = 10;
      if (p.x > 10) p.x = -10;
      if (rising) {
        if (p.y > 8.5) p.y = 0.05;
      } else {
        if (p.y < 0.02) p.y = 8.4;
      }

      _vA.set(p.x, p.y, p.z);
      if (isRain) {
        _euler.set(0, 0, -0.14 - windWorld * 0.05);
        _q.setFromEuler(_euler);
        _vScale.set(p.size, 0.42, p.size);
      } else {
        _euler.set(p.rot * 0.7, p.rot, p.rot * 0.4);
        _q.setFromEuler(_euler);
        _vScale.set(p.size, p.size * 0.72, p.size);
      }
      _m4.compose(_vA, _q, _vScale);
      this.weatherInst.setMatrixAt(i, _m4);
    }
    this.weatherInst.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
  }
}
