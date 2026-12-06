/**
 * Lightweight 4-node Verlet/spring-damper cloth & ribbon chains + pose transition blender.
 * Stored in a bounded module-level map (never in React state) for zero re-renders and
 * locked 60 FPS performance on Android devices.
 */
import type {JointAngles, Vec2} from './animations';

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
}

const MAX_CHAINS = 64;
const chainPool = new Map<string, ClothChain>();

/**
 * Steps and returns a 4-node spring-damper ribbon chain anchored at (anchorX, anchorY).
 * Automatically resets cleanly on teleport / loop jumps (distance > 110px) or large time jumps.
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
    chain = {nodes, segLen, lastTime: elapsed};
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
    chain.segLen = segLen;
    return nodes;
  }

  // Same frame re-draw (e.g. afterimage or outline pass): return without re-stepping
  if (rawDt <= 0.0005) {
    return nodes;
  }

  const dt = Math.min(0.033, rawDt);
  const dtSq = dt * dt;
  chain.lastTime = elapsed;
  chain.segLen = segLen;

  // Pin root node to world anchor
  nodes[0].px = nodes[0].x;
  nodes[0].py = nodes[0].y;
  nodes[0].x = anchorX;
  nodes[0].y = anchorY;

  const baseWindX = (opts.windX ?? 0) - facing * 135;
  const flutterAmp = opts.flutterAmp ?? 190;
  const flutterFreq = opts.flutterFreq ?? 9.5;

  // Verlet integration for trailing nodes
  for (let i = 1; i < count; i++) {
    const n = nodes[i];
    const vx = (n.x - n.px) * damping;
    const vy = (n.y - n.py) * damping;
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

  return nodes;
}

/**
 * Draws a tapered, smooth quadratic cloth ribbon from a 3-4 node ClothNode chain.
 * Zero ctx.shadowBlur for locked 60 FPS on Android.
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
  const len = nodes.length;
  if (len < 2) return;

  const leftPts: Vec2[] = [];
  const rightPts: Vec2[] = [];

  for (let i = 0; i < len; i++) {
    const prev = nodes[Math.max(0, i - 1)];
    const next = nodes[Math.min(len - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    tx /= tLen;
    ty /= tLen;
    const nx = -ty;
    const ny = tx;
    const frac = i / (len - 1);
    const hw = baseHalfWidth + (tipHalfWidth - baseHalfWidth) * frac;
    leftPts.push({x: nodes[i].x + nx * hw, y: nodes[i].y + ny * hw});
    rightPts.push({x: nodes[i].x - nx * hw, y: nodes[i].y - ny * hw});
  }

  ctx.beginPath();
  ctx.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i < len - 1; i++) {
    const mx = (leftPts[i].x + leftPts[i + 1].x) * 0.5;
    const my = (leftPts[i].y + leftPts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(leftPts[i].x, leftPts[i].y, mx, my);
  }
  ctx.lineTo(leftPts[len - 1].x, leftPts[len - 1].y);
  ctx.lineTo(rightPts[len - 1].x, rightPts[len - 1].y);
  for (let i = len - 2; i >= 1; i--) {
    const mx = (rightPts[i].x + rightPts[i - 1].x) * 0.5;
    const my = (rightPts[i].y + rightPts[i - 1].y) * 0.5;
    ctx.quadraticCurveTo(rightPts[i].x, rightPts[i].y, mx, my);
  }
  ctx.lineTo(rightPts[0].x, rightPts[0].y);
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
  lastTime: number;
  lastAction: string;
}

const poseBlendPool = new Map<string, PoseBlendEntry>();

/**
 * Exponentially damps JointAngles across sudden action transitions so idle <-> walk <->
 * block <-> attack <-> recovery feel fluid and organic while keeping fast hits snappy.
 */
export function smoothJointAngles(
  key: string,
  target: JointAngles,
  action: string,
  elapsed: number,
): JointAngles {
  const prev = poseBlendPool.get(key);
  if (!prev) {
    if (poseBlendPool.size >= 24) {
      const first = poseBlendPool.keys().next().value;
      if (first !== undefined) poseBlendPool.delete(first);
    }
    const copy = {...target};
    poseBlendPool.set(key, {angles: copy, lastTime: elapsed, lastAction: action});
    return target;
  }

  const dt = elapsed - prev.lastTime;
  if (dt < -0.001 || dt > 0.16) {
    prev.angles = {...target};
    prev.lastTime = elapsed;
    prev.lastAction = action;
    return target;
  }
  if (dt <= 0.0005) {
    return prev.angles;
  }

  // Faster snap rate for active attacks / dodges / hitstun so combat responsiveness stays razor-sharp
  const isSnapAction =
    action.startsWith('attack_') ||
    action.startsWith('kick_') ||
    action === 'skill' ||
    action === 'surge' ||
    action === 'dodge' ||
    action === 'hitstun' ||
    action === 'ko';
  const rate = isSnapAction ? 34 : 20;
  const k = 1 - Math.exp(-rate * dt);

  const a = prev.angles;
  a.pelvisY += (target.pelvisY - a.pelvisY) * k;
  a.pelvisX += (target.pelvisX - a.pelvisX) * k;
  a.torsoAngle += (target.torsoAngle - a.torsoAngle) * k;
  a.headTilt += (target.headTilt - a.headTilt) * k;
  a.frontThigh += (target.frontThigh - a.frontThigh) * k;
  a.frontShin += (target.frontShin - a.frontShin) * k;
  a.backThigh += (target.backThigh - a.backThigh) * k;
  a.backShin += (target.backShin - a.backShin) * k;
  a.frontShoulder += (target.frontShoulder - a.frontShoulder) * k;
  a.frontElbow += (target.frontElbow - a.frontElbow) * k;
  a.backShoulder += (target.backShoulder - a.backShoulder) * k;
  a.backElbow += (target.backElbow - a.backElbow) * k;
  a.weaponAngleOffset += (target.weaponAngleOffset - a.weaponAngleOffset) * k;
  a.backWeaponAngleOffset +=
    (target.backWeaponAngleOffset - a.backWeaponAngleOffset) * k;

  prev.lastTime = elapsed;
  prev.lastAction = action;
  return a;
}
