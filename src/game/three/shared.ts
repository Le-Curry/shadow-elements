import * as THREE from 'three';
import {ARENA_WIDTH, FIGHTER_SPECS, FLOOR_Y} from '../constants';
import type {ArenaStageId, ElementStyle, TrailStyleId} from '../types';

/** Deterministic 2D pixel -> 3D world unit scale (100px = 1.0 unit; fighter ~1.65 units tall). */
export const WORLD_SCALE = 0.01;
export const ARENA_HALF_W = ARENA_WIDTH * 0.5;

export function toWorldX(px: number): number {
  return (px - ARENA_HALF_W) * WORLD_SCALE;
}

export function toWorldY(py: number): number {
  return (FLOOR_Y - py) * WORLD_SCALE;
}

export function toWorldSize(px: number): number {
  return px * WORLD_SCALE;
}

// Pre-allocated module-scope scratch objects (zero per-frame GC churn)
export const _vA = new THREE.Vector3();
export const _vB = new THREE.Vector3();
export const _vC = new THREE.Vector3();
export const _vMid = new THREE.Vector3();
export const _vDir = new THREE.Vector3();
export const _vScale = new THREE.Vector3();
export const _q = new THREE.Quaternion();
export const _q2 = new THREE.Quaternion();
export const _m4 = new THREE.Matrix4();
export const _color = new THREE.Color();
export const _color2 = new THREE.Color();
export const _euler = new THREE.Euler();
export const _up = new THREE.Vector3(0, 1, 0);
export const _right = new THREE.Vector3(1, 0, 0);
export const _forward = new THREE.Vector3(0, 0, 1);

let cachedSoftwareGl: boolean | null = null;

/** Probes once whether the runtime is using a CPU software WebGL rasterizer (e.g. SwiftShader). */
export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = false;
    return false;
  }
  try {
    const probe = document.createElement('canvas');
    const gl =
      (probe.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probe.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedSoftwareGl = false;
      return false;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : '';
    cachedSoftwareGl = /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(
      rendererStr,
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
}

/**
 * Software-WebGL-friendly frame pacing using WebGL2 fenceSync so SwiftShader never queues
 * overlapping frames. On real GPUs it simply schedules requestAnimationFrame.
 */
export function scheduleNextFrame(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null,
  isSoftware: boolean,
  cb: (now: number) => void,
): () => void {
  let cancelled = false;
  let rafId = 0;

  const fire = () => {
    if (cancelled) return;
    rafId = requestAnimationFrame((now) => {
      if (!cancelled) cb(now);
    });
  };

  if (
    isSoftware &&
    gl &&
    typeof WebGL2RenderingContext !== 'undefined' &&
    gl instanceof WebGL2RenderingContext
  ) {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) {
      gl.flush();
      const poll = () => {
        if (cancelled) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.clientWaitSync(sync, 0, 0);
        if (status === gl.TIMEOUT_EXPIRED) {
          rafId = requestAnimationFrame(poll);
        } else {
          gl.deleteSync(sync);
          if (!cancelled) cb(performance.now());
        }
      };
      rafId = requestAnimationFrame(poll);
      return () => {
        cancelled = true;
        cancelAnimationFrame(rafId);
      };
    }
  }

  fire();
  return () => {
    cancelled = true;
    cancelAnimationFrame(rafId);
  };
}

/** Orients a unit-height (Y: -0.5..+0.5) mesh between two 3D world points with zero allocations. */
export function orientSegment(
  obj: THREE.Object3D,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  radiusX: number,
  radiusZ = radiusX,
  extraLength = 0,
): number {
  _vA.set(x1, y1, z1);
  _vB.set(x2, y2, z2);
  _vMid.addVectors(_vA, _vB).multiplyScalar(0.5);
  _vDir.subVectors(_vB, _vA);
  const len = _vDir.length();
  obj.position.copy(_vMid);
  if (len > 0.0001) {
    _vDir.divideScalar(len);
    if (_vDir.y < -0.9999) {
      _q.setFromAxisAngle(_right, Math.PI);
    } else {
      _q.setFromUnitVectors(_up, _vDir);
    }
    obj.quaternion.copy(_q);
  }
  obj.scale.set(radiusX, Math.max(0.005, len + extraLength), radiusZ);
  return len;
}

/** Orients a weapon root Group at `base` pointing its local +Y axis along `tip - base`. */
export function orientWeaponRoot(
  obj: THREE.Object3D,
  bx: number,
  by: number,
  bz: number,
  tx: number,
  ty: number,
  tz: number,
  facing: 1 | -1,
  yawTwist = 0,
): number {
  _vA.set(bx, by, bz);
  _vB.set(tx, ty, tz);
  _vDir.subVectors(_vB, _vA);
  const len = _vDir.length();
  obj.position.copy(_vA);
  if (len > 0.0001) {
    _vDir.divideScalar(len);
    if (_vDir.y < -0.9999) {
      _q.setFromAxisAngle(_right, Math.PI);
    } else {
      _q.setFromUnitVectors(_up, _vDir);
    }
    if (yawTwist !== 0 || facing < 0) {
      _q2.setFromAxisAngle(_up, (facing < 0 ? Math.PI : 0) + yawTwist);
      _q.multiply(_q2);
    }
    obj.quaternion.copy(_q);
  }
  return len;
}

/** Resolves the weapon slash / trail color accounting for unlockable cosmetics. */
export function getTrailColors(
  style: ElementStyle,
  trailStyle: TrailStyleId,
  elapsed: number,
): {primary: string; secondary: string} {
  if (trailStyle === 'solar_gold') {
    return {primary: '#f59e0b', secondary: '#fef08a'};
  }
  if (trailStyle === 'shadow_ink') {
    return {primary: '#181024', secondary: '#a855f7'};
  }
  if (trailStyle === 'prismatic') {
    const hue = (elapsed * 180) % 360;
    _color.setHSL(hue / 360, 0.92, 0.58);
    _color2.setHSL(((hue + 52) % 360) / 360, 0.95, 0.78);
    return {
      primary: `#${_color.getHexString()}`,
      secondary: `#${_color2.getHexString()}`,
    };
  }
  const spec = FIGHTER_SPECS[style];
  return {primary: spec.accentPrimary, secondary: spec.accentSecondary};
}

/** Procedural crisp soft radial contact shadow disc texture (replaces costly shadow maps). */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 4, half, half, half);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  g.addColorStop(0.5, 'rgba(0, 0, 0, 0.36)');
  g.addColorStop(0.82, 'rgba(0, 0, 0, 0.08)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural high-detail tileable floor albedo texture per dojo arena. */
export function createDojoFloorTexture(
  stageId: ArenaStageId,
  maxAniso: number,
): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  if (stageId === 'sunset') {
    // Warm polished wood planks & inlaid tatami border strips
    ctx.fillStyle = '#3c2519';
    ctx.fillRect(0, 0, size, size);
    const plankH = 64;
    for (let row = 0; row < size / plankH; row++) {
      const y = row * plankH;
      const tone = 52 + ((row * 17) % 14);
      ctx.fillStyle = `rgb(${tone + 14}, ${Math.round(tone * 0.66)}, ${Math.round(tone * 0.42)})`;
      ctx.fillRect(0, y + 2, size, plankH - 3);
      // Subtle wood grain lines
      ctx.fillStyle = 'rgba(20, 10, 6, 0.16)';
      for (let g = 0; g < 10; g++) {
        const gy = y + 4 + ((g * 7 + row * 11) % (plankH - 8));
        ctx.fillRect(0, gy, size, 1.5);
      }
      // Plank joints
      const jointX = ((row * 193) % (size - 64)) + 32;
      ctx.fillStyle = 'rgba(12, 6, 4, 0.62)';
      ctx.fillRect(jointX, y, 2, plankH);
      ctx.fillRect(0, y, size, 2.5);
      // Warm amber edge highlight
      ctx.fillStyle = 'rgba(255, 190, 120, 0.08)';
      ctx.fillRect(0, y + 2.5, size, 2);
    }
  } else if (stageId === 'bamboo') {
    // Wet mossy slate flagstones
    ctx.fillStyle = '#151e1c';
    ctx.fillRect(0, 0, size, size);
    const tile = 128;
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        const ox = (r % 2) * 64;
        const x = (col * tile + ox) % size;
        const y = r * tile;
        const v = 26 + ((r * 13 + col * 29) % 16);
        ctx.fillStyle = `rgb(${v}, ${v + 12}, ${v + 10})`;
        ctx.fillRect(x + 4, y + 4, tile - 8, tile - 8);
        if (x + tile > size) {
          ctx.fillRect(x - size + 4, y + 4, tile - 8, tile - 8);
        }
        // Subtle moss edge tint
        ctx.fillStyle = 'rgba(52, 168, 122, 0.12)';
        ctx.fillRect(x + 4, y + 4, tile - 8, 6);
        ctx.fillStyle = 'rgba(170, 235, 220, 0.06)';
        ctx.fillRect(x + 12, y + 16, tile - 32, 3);
      }
    }
  } else if (stageId === 'forge') {
    // Cracked dark basalt with faint magma fissures
    ctx.fillStyle = '#1b1414';
    ctx.fillRect(0, 0, size, size);
    const cell = 128;
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        const x = col * cell;
        const y = r * cell;
        const v = 26 + ((r * 19 + col * 11) % 12);
        ctx.fillStyle = `rgb(${v + 6}, ${v}, ${v})`;
        ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
      }
    }
    // Glowing volcanic veins
    ctx.strokeStyle = 'rgba(255, 92, 24, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(140, 118);
    ctx.lineTo(256, 134);
    ctx.lineTo(390, 122);
    ctx.lineTo(512, 128);
    ctx.moveTo(256, 0);
    ctx.lineTo(244, 180);
    ctx.lineTo(268, 340);
    ctx.lineTo(256, 512);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 200, 70, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (stageId === 'pagoda') {
    // Moonlit indigo-grey roof tiles / polished cedar temple deck
    ctx.fillStyle = '#1a2030';
    ctx.fillRect(0, 0, size, size);
    const plankW = 64;
    for (let col = 0; col < size / plankW; col++) {
      const x = col * plankW;
      const v = 32 + ((col * 13) % 12);
      ctx.fillStyle = `rgb(${v}, ${v + 8}, ${v + 24})`;
      ctx.fillRect(x + 2, 0, plankW - 4, size);
      ctx.fillStyle = 'rgba(186, 215, 255, 0.08)';
      ctx.fillRect(x + 2, 0, 3, size);
    }
    ctx.fillStyle = 'rgba(8, 12, 22, 0.55)';
    for (let y = 0; y < size; y += 128) {
      ctx.fillRect(0, y, size, 3);
    }
  } else {
    // Void Eclipse: polished obsidian stone with subtle violet carved lines
    ctx.fillStyle = '#120b1c';
    ctx.fillRect(0, 0, size, size);
    const tile = 128;
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        const x = col * tile;
        const y = r * tile;
        const v = 20 + ((r * 7 + col * 17) % 10);
        ctx.fillStyle = `rgb(${v + 4}, ${v - 4}, ${v + 16})`;
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }
    ctx.strokeStyle = 'rgba(192, 38, 211, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245, 208, 254, 0.14)';
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, 76, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 6);
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

/** Procedural vertical gradient sky backdrop texture matching each stage palette. */
export function createSkyBackdropTexture(
  stageId: ArenaStageId,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);

  if (stageId === 'sunset') {
    g.addColorStop(0, '#1f1024');
    g.addColorStop(0.28, '#5b1e2d');
    g.addColorStop(0.55, '#b84226');
    g.addColorStop(0.76, '#f08a38');
    g.addColorStop(0.92, '#f9c26b');
    g.addColorStop(1, '#50231b');
  } else if (stageId === 'bamboo') {
    g.addColorStop(0, '#071316');
    g.addColorStop(0.35, '#0d2629');
    g.addColorStop(0.68, '#1a4242');
    g.addColorStop(0.88, '#2d5e58');
    g.addColorStop(1, '#102422');
  } else if (stageId === 'forge') {
    g.addColorStop(0, '#100709');
    g.addColorStop(0.32, '#2a0d0e');
    g.addColorStop(0.62, '#691c11');
    g.addColorStop(0.84, '#b83c14');
    g.addColorStop(1, '#2d110a');
  } else if (stageId === 'pagoda') {
    g.addColorStop(0, '#090e20');
    g.addColorStop(0.34, '#132042');
    g.addColorStop(0.66, '#233b6b');
    g.addColorStop(0.88, '#4a6b9e');
    g.addColorStop(1, '#162138');
  } else {
    g.addColorStop(0, '#07030f');
    g.addColorStop(0.35, '#19082b');
    g.addColorStop(0.66, '#3a105c');
    g.addColorStop(0.86, '#6d1f8a');
    g.addColorStop(1, '#160824');
  }

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Shared reusable unit geometries disposed once per renderer teardown. */
export class SharedGeometries {
  readonly cylinder = new THREE.CylinderGeometry(1, 1, 1, 10, 1);
  readonly taperedLimb = new THREE.CylinderGeometry(0.76, 1.0, 1, 10, 1);
  readonly box = new THREE.BoxGeometry(1, 1, 1);
  readonly sphere = new THREE.SphereGeometry(1, 12, 10);
  readonly cone = new THREE.ConeGeometry(1, 1, 10);
  readonly torus = new THREE.TorusGeometry(1, 0.14, 8, 22);
  readonly disc = new THREE.PlaneGeometry(1, 1);
  readonly octa = new THREE.OctahedronGeometry(1, 0);
  readonly edgesBox = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));

  dispose() {
    this.cylinder.dispose();
    this.taperedLimb.dispose();
    this.box.dispose();
    this.sphere.dispose();
    this.cone.dispose();
    this.torus.dispose();
    this.disc.dispose();
    this.octa.dispose();
    this.edgesBox.dispose();
  }
}
