/**
 * Lightweight 4-node Verlet/spring-damper cloth & ribbon chains, explicit 75ms pose
 * cross-blending with staggered limb follow-through, and landing squash tracker.
 * Stored in bounded module-level maps (never React state) for zero re-renders and
 * smooth uncapped native-refresh performance on mobile & desktop devices.
 */
import type {JointAngles} from './animations';

export interface ClothNode {
  x: number;
  y: number;
  px: number;
  py: number;
}

export interface ClothChain {
  nodes: ClothNode[];
  segLen: number;
  lastTime: number;
  lastDt: number;
  lastFacing: 1 | -1;
}

const MAX_CHAINS = 96;
const chainPool = new Map<string, ClothChain>();

// Pre-allocated scratch buffers for drawTaperedClothRibbon (zero per-frame allocations)
const MAX_RIBBON_NODES = 16;
const ribbonLeftX = new Float64Array(MAX_RIBBON_NODES);
const ribbonLeftY = new Float64Array(MAX_RIBBON_NODES);
const ribbonRightX = new Float64Array(MAX_RIBBON_NODES);
const ribbonRightY = new Float64Array(MAX_RIBBON_NODES);

/**
 * Steps and returns a 3-4 node spring-damper ribbon chain anchored at (anchorX, anchorY).
 * Automatically resets cleanly on teleport / loop jumps (distance > 115px) or large time jumps,
 * and smoothly damps + redirects trailing nodes across sudden facing reversals.
 */
export function stepClothChain(
  key: string,
  anchorX: number,
  anchorY: number,
  facing: 1 | -1,
  elapsed: number,
  opts: {
    nodes?: number;
    segLen: number;
    gravity?: number;
    windX?: number;
    flutterAmp?: number;
    flutterFreq?: number;
    phaseOffset?: number;
    damping?: number;
    restDirY?: number;
    floorY?: number;
  },
): ClothNode[] {
  const count = opts.nodes ?? 4;
  const segLen = opts.segLen;
  const gravity = opts.gravity ?? 210;
  const damping = opts.damping ?? 0.84;
  const restDirY = opts.restDirY ?? 0.28;
  const phaseOffset = opts.phaseOffset ?? 0;

  let chain = chainPool.get(key);
  if (!chain || chain.nodes.length !== count) {
    if (chainPool.size >= MAX_CHAINS) {
      const firstKey = chainPool.keys().next().value;
      if (firstKey !== undefined) chainPool.delete(firstKey);
    }
    const nodes: ClothNode[] = [];
    for (let i = 0; i < count; i++) {
      const nx = anchorX - facing * i * segLen * 0.92;
      const ny = anchorY + i * segLen * restDirY;
      nodes.push({x: nx, y: ny, px: nx, py: ny});
    }
    chain = {nodes, segLen, lastTime: elapsed, lastDt: 1 / 60, lastFacing: facing};
    chainPool.set(key, chain);
    return nodes;
  }

  const nodes = chain.nodes;
  const rawDt = elapsed - chain.lastTime;
  const dxJump = anchorX - nodes[0].x;
  const dyJump = anchorY - nodes[0].y;
  const distSq = dxJump * dxJump + dyJump * dyJump;

  // Snap cleanly on round reset, preview loop restart, or long pause
  if (rawDt < -0.001 || rawDt > 0.22 || distSq > 115 * 115) {
    for (let i = 0; i < count; i++) {
      const nx = anchorX - facing * i * segLen * 0.92;
      const ny = anchorY + i * segLen * restDirY;
      nodes[i].x = nx;
      nodes[i].y = ny;
      nodes[i].px = nx;
      nodes[i].py = ny;
    }
    chain.lastTime = elapsed;
    chain.lastDt = 1 / 60;
    chain.segLen = segLen;
    chain.lastFacing = facing;
    return nodes;
  }

  // Same frame re-draw (e.g. afterimage or outline pass): return without re-stepping
  if (rawDt <= 0.00005) {
    return nodes;
  }

  // Smoothly damp & softly flip trailing offset when facing reverses (e.g., dodge phase-through)
  if (chain.lastFacing !== facing) {
    chain.lastFacing = facing;
    for (let i = 1; i < count; i++) {
      const n = nodes[i];
      const relX = n.x - anchorX;
      // Gently fold trailing ribbon across anchor instead of violently snapping
      const targetX = anchorX - relX * 0.45 - facing * i * segLen * 0.38;
      const vx = (n.x - n.px) * 0.18;
      const vy = (n.y - n.py) * 0.25;
      n.x = targetX;
      n.px = targetX - vx;
      n.py = n.y - vy;
    }
  }

  const dt = Math.min(0.05, rawDt);
  const dtSq = dt * dt;
  const dtRatio =
    chain.lastDt > 0.00005 ? Math.min(4, Math.max(0.25, dt / chain.lastDt)) : 1;
  const timeDamp = Math.pow(damping, dt * 60);
  chain.lastTime = elapsed;
  chain.lastDt = dt;
  chain.segLen = segLen;

  // Pin root node to world anchor
  nodes[0].px = nodes[0].x;
  nodes[0].py = nodes[0].y;
  nodes[0].x = anchorX;
  nodes[0].y = anchorY;

  const baseWindX = (opts.windX ?? 0) - facing * 135;
  const flutterAmp = opts.flutterAmp ?? 190;
  const flutterFreq = opts.flutterFreq ?? 9.5;
  const stepScale = Math.max(0.3, Math.min(1.5, dt * 60));
  const maxStepVel = Math.max(2.5, segLen * 1.15 * stepScale);

  // Time-normalized Verlet integration for trailing nodes (identical drape at 60Hz, 120Hz, 144Hz+)
  for (let i = 1; i < count; i++) {
    const n = nodes[i];
    let vx = (n.x - n.px) * dtRatio * timeDamp;
    let vy = (n.y - n.py) * dtRatio * timeDamp;
    if (vx > maxStepVel) vx = maxStepVel;
    else if (vx < -maxStepVel) vx = -maxStepVel;
    if (vy > maxStepVel) vy = maxStepVel;
    else if (vy < -maxStepVel) vy = -maxStepVel;

    n.px = n.x;
    n.py = n.y;

    const wave =
      Math.sin(elapsed * flutterFreq - i * 1.15 + phaseOffset) *
      flutterAmp *
      (0.55 + i * 0.24);
    const windGust =
      Math.cos(elapsed * (flutterFreq * 0.58) + i * 0.7 + phaseOffset) * 55;

    n.x += vx + (baseWindX + windGust) * dtSq;
    n.y += vy + (gravity + wave) * dtSq;
  }

  // Two fast distance-constraint relaxation iterations (ample for 3–4 nodes)
  for (let iter = 0; iter < 2; iter++) {
    nodes[0].x = anchorX;
    nodes[0].y = anchorY;
    for (let i = 1; i < count; i++) {
      const a = nodes[i - 1];
      const b = nodes[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const diff = (d - segLen) / d;
      if (i === 1) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.18;
        a.y += dy * diff * 0.18;
        b.x -= dx * diff * 0.82;
        b.y -= dy * diff * 0.82;
      }
    }
  }

  // Clamp nodes at or above the floor plane when requested (e.g. Sora's nunchaku cord on KO)
  const floorCap = opts.floorY;
  for (let i = 0; i < count; i++) {
    const n = nodes[i];
    if (!Number.isFinite(n.x)) n.x = anchorX;
    if (!Number.isFinite(n.y)) n.y = anchorY;
    if (floorCap !== undefined && n.y > floorCap) {
      n.y = floorCap;
      if (n.py > floorCap) n.py = floorCap;
    }
  }

  return nodes;
}

/**
 * Draws a tapered, smooth quadratic cloth ribbon from a 3-4 node ClothNode chain.
 * Zero ctx.shadowBlur and zero per-frame array allocations for smooth native-refresh rendering.
 */
export function drawTaperedClothRibbon(
  ctx: CanvasRenderingContext2D,
  nodes: ClothNode[],
  baseHalfWidth: number,
  tipHalfWidth: number,
  fillStyle: string,
  strokeStyle?: string,
  strokeWidth = 1,
) {
  const len = Math.min(nodes.length, MAX_RIBBON_NODES);
  if (len < 2) return;

  for (let i = 0; i < len; i++) {
    const prev = nodes[i > 0 ? i - 1 : 0];
    const next = nodes[i + 1 < len ? i + 1 : len - 1];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    tx /= tLen;
    ty /= tLen;
    const nx = -ty;
    const ny = tx;
    const frac = i / (len - 1);
    const hw = baseHalfWidth + (tipHalfWidth - baseHalfWidth) * frac;
    const cur = nodes[i];
    ribbonLeftX[i] = cur.x + nx * hw;
    ribbonLeftY[i] = cur.y + ny * hw;
    ribbonRightX[i] = cur.x - nx * hw;
    ribbonRightY[i] = cur.y - ny * hw;
  }

  ctx.beginPath();
  ctx.moveTo(ribbonLeftX[0], ribbonLeftY[0]);
  for (let i = 1; i < len - 1; i++) {
    const lx = ribbonLeftX[i];
    const ly = ribbonLeftY[i];
    const mx = (lx + ribbonLeftX[i + 1]) * 0.5;
    const my = (ly + ribbonLeftY[i + 1]) * 0.5;
    ctx.quadraticCurveTo(lx, ly, mx, my);
  }
  ctx.lineTo(ribbonLeftX[len - 1], ribbonLeftY[len - 1]);
  ctx.lineTo(ribbonRightX[len - 1], ribbonRightY[len - 1]);
  for (let i = len - 2; i >= 1; i--) {
    const rx = ribbonRightX[i];
    const ry = ribbonRightY[i];
    const mx = (rx + ribbonRightX[i - 1]) * 0.5;
    const my = (ry + ribbonRightY[i - 1]) * 0.5;
    ctx.quadraticCurveTo(rx, ry, mx, my);
  }
  ctx.lineTo(ribbonRightX[0], ribbonRightY[0]);
  ctx.closePath();

  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (strokeStyle && strokeWidth > 0) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = strokeWidth;
    ctx.stroke();
  }
}

interface PoseBlendEntry {
  angles: JointAngles;
  fromAngles: JointAngles;
  blendElapsed: number;
  blendDuration: number;
  lastTime: number;
  lastAction: string;
}

const poseBlendPool = new Map<string, PoseBlendEntry>();

function copyAngles(src: JointAngles, dst: JointAngles) {
  dst.pelvisY = src.pelvisY;
  dst.pelvisX = src.pelvisX;
  dst.torsoAngle = src.torsoAngle;
  dst.headTilt = src.headTilt;
  dst.frontThigh = src.frontThigh;
  dst.frontShin = src.frontShin;
  dst.backThigh = src.backThigh;
  dst.backShin = src.backShin;
  dst.frontShoulder = src.frontShoulder;
  dst.frontElbow = src.frontElbow;
  dst.backShoulder = src.backShoulder;
  dst.backElbow = src.backElbow;
  dst.weaponAngleOffset = src.weaponAngleOffset;
  dst.backWeaponAngleOffset = src.backWeaponAngleOffset;
}

function easeOutCubic(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  const inv = 1 - c;
  return 1 - inv * inv * inv;
}

/**
 * Seamless 75ms (65–85ms) pose cross-blender with staggered limb follow-through:
 * hips & torso lead immediately, shoulders/elbows/weapon trail slightly for authentic
 * martial-arts whip while keeping active strikes, blocks, and hitstun razor-snappy.
 */
export function smoothJointAngles(
  key: string,
  target: JointAngles,
  action: string,
  elapsed: number,
): JointAngles {
  const prev = poseBlendPool.get(key);
  if (!prev) {
    if (poseBlendPool.size >= 36) {
      const first = poseBlendPool.keys().next().value;
      if (first !== undefined) poseBlendPool.delete(first);
    }
    const copy = {...target};
    poseBlendPool.set(key, {
      angles: copy,
      fromAngles: {...target},
      blendElapsed: 1,
      blendDuration: 0.075,
      lastTime: elapsed,
      lastAction: action,
    });
    return target;
  }

  const dt = elapsed - prev.lastTime;
  if (dt < -0.001 || dt > 0.18) {
    copyAngles(target, prev.angles);
    copyAngles(target, prev.fromAngles);
    prev.blendElapsed = 1;
    prev.lastTime = elapsed;
    prev.lastAction = action;
    return target;
  }
  if (dt <= 0.00005) {
    return prev.angles;
  }

  const isSnapAction =
    action.startsWith('attack_') ||
    action.startsWith('kick_') ||
    action === 'skill' ||
    action === 'surge' ||
    action === 'dash' ||
    action === 'dodge' ||
    action === 'hitstun' ||
    action === 'ko';

  // Trigger explicit 65ms–85ms cross-blend on action transitions
  if (prev.lastAction !== action) {
    copyAngles(prev.angles, prev.fromAngles);
    prev.blendElapsed = 0;
    prev.blendDuration = isSnapAction ? 0.068 : 0.082;
    prev.lastAction = action;
  }

  const a = prev.angles;
  if (prev.blendElapsed < prev.blendDuration) {
    prev.blendElapsed += Math.min(0.05, dt);
    const u = Math.min(1, prev.blendElapsed / prev.blendDuration);
    // Staggered martial-arts chain: hips/torso lead -> legs/shoulders -> elbows -> weapon
    const kCore = easeOutCubic(Math.min(1, u * 1.12));
    const kLeg = easeOutCubic(u);
    const kShoulder = easeOutCubic(Math.max(0, (u - 0.05) / 0.95));
    const kElbow = easeOutCubic(Math.max(0, (u - 0.1) / 0.9));
    const kWeapon = easeOutCubic(Math.max(0, (u - 0.14) / 0.86));

    const f = prev.fromAngles;
    a.pelvisY = f.pelvisY + (target.pelvisY - f.pelvisY) * kCore;
    a.pelvisX = f.pelvisX + (target.pelvisX - f.pelvisX) * kCore;
    a.torsoAngle = f.torsoAngle + (target.torsoAngle - f.torsoAngle) * kCore;
    a.headTilt = f.headTilt + (target.headTilt - f.headTilt) * kShoulder;
    a.frontThigh = f.frontThigh + (target.frontThigh - f.frontThigh) * kLeg;
    a.frontShin = f.frontShin + (target.frontShin - f.frontShin) * kLeg;
    a.backThigh = f.backThigh + (target.backThigh - f.backThigh) * kLeg;
    a.backShin = f.backShin + (target.backShin - f.backShin) * kLeg;
    a.frontShoulder = f.frontShoulder + (target.frontShoulder - f.frontShoulder) * kShoulder;
    a.backShoulder = f.backShoulder + (target.backShoulder - f.backShoulder) * kShoulder;
    a.frontElbow = f.frontElbow + (target.frontElbow - f.frontElbow) * kElbow;
    a.backElbow = f.backElbow + (target.backElbow - f.backElbow) * kElbow;
    a.weaponAngleOffset =
      f.weaponAngleOffset + (target.weaponAngleOffset - f.weaponAngleOffset) * kWeapon;
    a.backWeaponAngleOffset =
      f.backWeaponAngleOffset +
      (target.backWeaponAngleOffset - f.backWeaponAngleOffset) * kWeapon;
  } else {
    // Within the same action: subtle staggered whip-damping so combo steps & swings feel weighty
    const baseRate = isSnapAction ? 38 : 26;
    const kCore = 1 - Math.exp(-baseRate * dt);
    const kShoulder = 1 - Math.exp(-(baseRate * 0.86) * dt);
    const kElbow = 1 - Math.exp(-(baseRate * 0.78) * dt);
    const kWeapon = 1 - Math.exp(-(baseRate * 0.72) * dt);

    a.pelvisY += (target.pelvisY - a.pelvisY) * kCore;
    a.pelvisX += (target.pelvisX - a.pelvisX) * kCore;
    a.torsoAngle += (target.torsoAngle - a.torsoAngle) * kCore;
    a.headTilt += (target.headTilt - a.headTilt) * kShoulder;
    a.frontThigh += (target.frontThigh - a.frontThigh) * kCore;
    a.frontShin += (target.frontShin - a.frontShin) * kCore;
    a.backThigh += (target.backThigh - a.backThigh) * kCore;
    a.backShin += (target.backShin - a.backShin) * kCore;
    a.frontShoulder += (target.frontShoulder - a.frontShoulder) * kShoulder;
    a.backShoulder += (target.backShoulder - a.backShoulder) * kShoulder;
    a.frontElbow += (target.frontElbow - a.frontElbow) * kElbow;
    a.backElbow += (target.backElbow - a.backElbow) * kElbow;
    a.weaponAngleOffset += (target.weaponAngleOffset - a.weaponAngleOffset) * kWeapon;
    a.backWeaponAngleOffset +=
      (target.backWeaponAngleOffset - a.backWeaponAngleOffset) * kWeapon;
  }

  prev.lastTime = elapsed;
  return a;
}

interface LandingState {
  wasGrounded: boolean;
  lastVy: number;
  squashTimer: number;
  squashAmp: number;
  lastTime: number;
}

const landingPool = new Map<string, LandingState>();

/**
 * Returns a 0..1 landing impact squash impulse when a fighter touches down from a jump
 * or dive slam, decaying smoothly over ~145ms with zero React state.
 */
export function sampleLandingSquash(
  key: string,
  isGrounded: boolean,
  vy: number,
  elapsed: number,
): number {
  let st = landingPool.get(key);
  if (!st) {
    if (landingPool.size >= 24) {
      const first = landingPool.keys().next().value;
      if (first !== undefined) landingPool.delete(first);
    }
    st = {
      wasGrounded: isGrounded,
      lastVy: vy,
      squashTimer: 0,
      squashAmp: 0,
      lastTime: elapsed,
    };
    landingPool.set(key, st);
    return 0;
  }

  const dt = elapsed - st.lastTime;
  if (dt < -0.001 || dt > 0.25) {
    st.wasGrounded = isGrounded;
    st.lastVy = vy;
    st.squashTimer = 0;
    st.squashAmp = 0;
    st.lastTime = elapsed;
    return 0;
  }
  if (dt > 0.00005) {
    if (isGrounded && !st.wasGrounded) {
      const impact = Math.min(1, Math.max(0.45, Math.abs(st.lastVy) / 560));
      st.squashAmp = impact;
      st.squashTimer = 0.145;
    } else if (st.squashTimer > 0) {
      st.squashTimer = Math.max(0, st.squashTimer - Math.min(0.05, dt));
    }
    st.wasGrounded = isGrounded;
    st.lastVy = vy;
    st.lastTime = elapsed;
  }

  if (st.squashTimer <= 0) return 0;
  const p = st.squashTimer / 0.145;
  return Math.sin(p * Math.PI * 0.5) * st.squashAmp;
}
