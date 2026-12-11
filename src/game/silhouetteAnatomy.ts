/**
 * Volumetric 2D martial-arts silhouette anatomy, fighter-specific build specs,
 * flowing garment draping, tabi boots, sculpted heads/hands, and subtle inner
 * armor fold lines for crisp limb separation (zero ctx.shadowBlur, 60 FPS safe).
 */
import type {Vec2, WorldPose} from './animations';
import {drawTaperedClothRibbon, stepClothChain} from './clothPhysics';
import {FLOOR_Y} from './constants';
import type {ElementStyle, FighterAction} from './types';

export interface FighterBuildSpec {
  shoulderW: number;
  chestW: number;
  waistW: number;
  hipW: number;
  neckW: number;
  headR: number;
  jawScale: number;
  // Muscular limb base/tip radii & quadratic bulge factor
  thighA: number;
  thighB: number;
  thighBulge: number;
  shinA: number;
  shinB: number;
  shinBulge: number;
  upperArmA: number;
  upperArmB: number;
  armBulge: number;
  forearmA: number;
  forearmB: number;
  bracerFlare: number;
  bootLen: number;
  bootHeight: number;
  fistR: number;
  // Distinct garment / armor silhouettes
  garment:
    | 'ronin' // Kazan: layered sode shoulder guards + tied waist sash
    | 'bruiser' // Tetsu: heavy armored pauldrons + thick gauntlets
    | 'striker' // Kaito & Raiden: tall, wrapped forearm/shin guards
    | 'shinobi' // Hayate: sleek high-collared scarf + tapered leggings
    | 'hakama' // Yuki: graceful flowing split-tunic / hakama trousers
    | 'monk' // Sora: agile flowing split-tunic / temple hakama
    | 'void_cloak'; // Kage: imposing jagged void-cloak shoulder/hem tails
}

export const FIGHTER_ANATOMY: Record<ElementStyle, FighterBuildSpec> = {
  fire: {
    // Kazan: lean, agile athletic ronin striker
    shoulderW: 13.6,
    chestW: 12.0,
    waistW: 7.6,
    hipW: 9.8,
    neckW: 4.3,
    headR: 11.9,
    jawScale: 0.98,
    thighA: 9.2,
    thighB: 6.7,
    thighBulge: 1.15,
    shinA: 6.5,
    shinB: 4.0,
    shinBulge: 1.1,
    upperArmA: 6.5,
    upperArmB: 5.0,
    armBulge: 0.9,
    forearmA: 5.1,
    forearmB: 3.9,
    bracerFlare: 0.7,
    bootLen: 18.2,
    bootHeight: 6.0,
    fistR: 4.8,
    garment: 'ronin',
  },
  earth: {
    // Tetsu: tall, broader-shouldered muscular powerhouse with lean waist & limbs
    shoulderW: 16.8,
    chestW: 14.8,
    waistW: 9.8,
    hipW: 11.8,
    neckW: 5.2,
    headR: 12.4,
    jawScale: 1.06,
    thighA: 10.8,
    thighB: 7.8,
    thighBulge: 1.5,
    shinA: 7.6,
    shinB: 4.8,
    shinBulge: 1.35,
    upperArmA: 7.8,
    upperArmB: 6.2,
    armBulge: 1.25,
    forearmA: 6.2,
    forearmB: 5.0,
    bracerFlare: 1.45,
    bootLen: 20.5,
    bootHeight: 6.8,
    fistR: 5.7,
    garment: 'bruiser',
  },
  water: {
    // Kaito: tall, lean long-limbed spear striker
    shoulderW: 13.2,
    chestW: 11.6,
    waistW: 7.3,
    hipW: 9.5,
    neckW: 4.1,
    headR: 11.8,
    jawScale: 0.96,
    thighA: 8.8,
    thighB: 6.4,
    thighBulge: 1.05,
    shinA: 6.3,
    shinB: 3.9,
    shinBulge: 1.0,
    upperArmA: 6.2,
    upperArmB: 4.8,
    armBulge: 0.85,
    forearmA: 4.9,
    forearmB: 3.8,
    bracerFlare: 0.7,
    bootLen: 18.5,
    bootHeight: 5.8,
    fistR: 4.7,
    garment: 'striker',
  },
  wind: {
    // Hayate: ultra-slender, nimble razor-sharp shinobi
    shoulderW: 11.8,
    chestW: 10.3,
    waistW: 6.5,
    hipW: 8.6,
    neckW: 3.9,
    headR: 11.5,
    jawScale: 0.94,
    thighA: 8.0,
    thighB: 5.7,
    thighBulge: 0.9,
    shinA: 5.6,
    shinB: 3.5,
    shinBulge: 0.85,
    upperArmA: 5.6,
    upperArmB: 4.3,
    armBulge: 0.7,
    forearmA: 4.4,
    forearmB: 3.4,
    bracerFlare: 0.55,
    bootLen: 16.8,
    bootHeight: 5.4,
    fistR: 4.3,
    garment: 'shinobi',
  },
  lightning: {
    // Raiden: tall, lean high-mobility agile striker
    shoulderW: 13.4,
    chestW: 11.8,
    waistW: 7.4,
    hipW: 9.6,
    neckW: 4.2,
    headR: 11.8,
    jawScale: 0.96,
    thighA: 9.0,
    thighB: 6.5,
    thighBulge: 1.1,
    shinA: 6.4,
    shinB: 3.9,
    shinBulge: 1.05,
    upperArmA: 6.3,
    upperArmB: 4.9,
    armBulge: 0.9,
    forearmA: 5.0,
    forearmB: 3.8,
    bracerFlare: 0.75,
    bootLen: 18.5,
    bootHeight: 5.9,
    fistR: 4.7,
    garment: 'striker',
  },
  ice: {
    // Yuki: ultra-slender, graceful shinobi build with form-fitting hakama
    shoulderW: 11.5,
    chestW: 10.0,
    waistW: 6.3,
    hipW: 9.1,
    neckW: 3.7,
    headR: 11.4,
    jawScale: 0.9,
    thighA: 7.9,
    thighB: 5.6,
    thighBulge: 0.85,
    shinA: 5.5,
    shinB: 3.4,
    shinBulge: 0.8,
    upperArmA: 5.4,
    upperArmB: 4.2,
    armBulge: 0.65,
    forearmA: 4.3,
    forearmB: 3.3,
    bracerFlare: 0.45,
    bootLen: 16.5,
    bootHeight: 5.3,
    fistR: 4.2,
    garment: 'hakama',
  },
  light: {
    // Sora: ultra-slender, nimble temple monk with sleek split-tunic
    shoulderW: 12.0,
    chestW: 10.5,
    waistW: 6.7,
    hipW: 9.2,
    neckW: 3.9,
    headR: 11.6,
    jawScale: 0.92,
    thighA: 8.1,
    thighB: 5.8,
    thighBulge: 0.9,
    shinA: 5.7,
    shinB: 3.6,
    shinBulge: 0.85,
    upperArmA: 5.7,
    upperArmB: 4.4,
    armBulge: 0.7,
    forearmA: 4.5,
    forearmB: 3.5,
    bracerFlare: 0.5,
    bootLen: 17.2,
    bootHeight: 5.5,
    fistR: 4.4,
    garment: 'monk',
  },
  void: {
    // Sovereign Kurai (The Eclipse Shogun): imposing tall shogun silhouette with sode pauldrons & war-cape
    shoulderW: 15.2,
    chestW: 13.0,
    waistW: 8.1,
    hipW: 10.5,
    neckW: 4.5,
    headR: 12.2,
    jawScale: 1.02,
    thighA: 9.6,
    thighB: 7.0,
    thighBulge: 1.25,
    shinA: 6.8,
    shinB: 4.2,
    shinBulge: 1.15,
    upperArmA: 6.8,
    upperArmB: 5.3,
    armBulge: 1.0,
    forearmA: 5.4,
    forearmB: 4.2,
    bracerFlare: 0.95,
    bootLen: 19.2,
    bootHeight: 6.2,
    fistR: 5.1,
    garment: 'void_cloak',
  },
  wood: {
    // Ren: tall, lean forest guardian with agile striker proportions
    shoulderW: 13.4,
    chestW: 11.8,
    waistW: 7.4,
    hipW: 9.6,
    neckW: 4.1,
    headR: 11.8,
    jawScale: 0.96,
    thighA: 9.0,
    thighB: 6.5,
    thighBulge: 1.08,
    shinA: 6.3,
    shinB: 3.9,
    shinBulge: 1.02,
    upperArmA: 6.3,
    upperArmB: 4.9,
    armBulge: 0.88,
    forearmA: 5.0,
    forearmB: 3.8,
    bracerFlare: 0.72,
    bootLen: 18.2,
    bootHeight: 5.8,
    fistR: 4.7,
    garment: 'striker',
  },
  metal: {
    // Jin: crisp disciplined samurai bladesmith silhouette
    shoulderW: 14.0,
    chestW: 12.4,
    waistW: 7.7,
    hipW: 9.9,
    neckW: 4.4,
    headR: 11.9,
    jawScale: 1.0,
    thighA: 9.4,
    thighB: 6.8,
    thighBulge: 1.18,
    shinA: 6.6,
    shinB: 4.1,
    shinBulge: 1.12,
    upperArmA: 6.6,
    upperArmB: 5.1,
    armBulge: 0.96,
    forearmA: 5.3,
    forearmB: 4.1,
    bracerFlare: 1.05,
    bootLen: 18.4,
    bootHeight: 6.0,
    fistR: 4.9,
    garment: 'ronin',
  },
  magma: {
    // Goro: tall lean-athletic volcanic powerhouse
    shoulderW: 16.0,
    chestW: 14.2,
    waistW: 9.2,
    hipW: 11.2,
    neckW: 4.9,
    headR: 12.2,
    jawScale: 1.04,
    thighA: 10.4,
    thighB: 7.5,
    thighBulge: 1.4,
    shinA: 7.3,
    shinB: 4.6,
    shinBulge: 1.28,
    upperArmA: 7.5,
    upperArmB: 5.9,
    armBulge: 1.18,
    forearmA: 6.0,
    forearmB: 4.8,
    bracerFlare: 1.35,
    bootLen: 19.8,
    bootHeight: 6.6,
    fistR: 5.5,
    garment: 'bruiser',
  },
  venom: {
    // Mei: ultra-sleek nimble viper kunoichi silhouette
    shoulderW: 11.4,
    chestW: 9.9,
    waistW: 6.1,
    hipW: 8.8,
    neckW: 3.7,
    headR: 11.3,
    jawScale: 0.9,
    thighA: 7.8,
    thighB: 5.5,
    thighBulge: 0.85,
    shinA: 5.4,
    shinB: 3.3,
    shinBulge: 0.8,
    upperArmA: 5.4,
    upperArmB: 4.1,
    armBulge: 0.65,
    forearmA: 4.2,
    forearmB: 3.2,
    bracerFlare: 0.48,
    bootLen: 16.4,
    bootHeight: 5.2,
    fistR: 4.1,
    garment: 'hakama',
  },
};

/**
 * Draws a sculpted, filled anatomical limb polygon with quadratic muscle curvature
 * and rounded overlapping joint caps so silhouettes read as cohesive solid bodies.
 * Optionally strokes a subtle charcoal edge separation line when rimLighting is enabled.
 */
export function drawSculptedLimb(
  ctx: CanvasRenderingContext2D,
  a: Vec2,
  b: Vec2,
  rA: number,
  rB: number,
  bulgePos: number,
  bulgeFront: number,
  bulgeBack: number,
  _innerFoldColor?: string | null,
  bracerFlare = 0,
): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Normal (nx, ny) points at angle (ang + Math.PI / 2)
  const nx = -uy;
  const ny = ux;
  const ang = Math.atan2(dy, dx);

  // Two-point cubic Bezier profile for organic martial-arts muscle flow:
  // swells smoothly through upper muscle belly (t1) and tapers cleanly into slender joint (t2)
  const t1 = Math.max(0.22, Math.min(0.46, bulgePos * 0.85));
  const t2 = Math.max(t1 + 0.24, 0.74);
  const p1X = a.x + dx * t1;
  const p1Y = a.y + dy * t1;
  const p2X = a.x + dx * t2;
  const p2Y = a.y + dy * t2;
  const r1 = rA + (rB - rA) * t1;
  const r2 = rA + (rB - rA) * t2;

  const endRB = rB + bracerFlare * 0.28;
  // Asymmetric outward muscle fullness with graceful distal taper toward knee/ankle/wrist
  const peakPos = Math.max(0.25, Math.abs(bulgeFront) * 1.18);
  const peakNeg = Math.max(0.25, Math.abs(bulgeBack) * 1.18);
  const taperPos = Math.max(-r2 * 0.14, peakPos * 0.12 - 0.35);
  const taperNeg = Math.max(-r2 * 0.14, peakNeg * 0.12 - 0.35);

  // Continuous, non-self-intersecting cubic Bezier perimeter (zero joint cutout gaps)
  ctx.beginPath();
  ctx.arc(a.x, a.y, rA, ang + Math.PI * 0.5, ang - Math.PI * 0.5, false);
  // Side (-n) from proximal (a) to distal (b)
  ctx.bezierCurveTo(
    p1X - nx * (r1 + peakNeg),
    p1Y - ny * (r1 + peakNeg),
    p2X - nx * (r2 + taperNeg),
    p2Y - ny * (r2 + taperNeg),
    b.x - nx * endRB,
    b.y - ny * endRB,
  );
  // Distal joint cap around b
  ctx.arc(b.x, b.y, endRB, ang - Math.PI * 0.5, ang + Math.PI * 0.5, false);
  // Side (+n) from distal (b) back to proximal (a)
  ctx.bezierCurveTo(
    p2X + nx * (r2 + taperPos),
    p2Y + ny * (r2 + taperPos),
    p1X + nx * (r1 + peakPos),
    p1Y + ny * (r1 + peakPos),
    a.x + nx * rA,
    a.y + ny * rA,
  );
  ctx.closePath();
  ctx.fill();

  // Solid overlapping joint cap circles guarantee seamless solid knees, elbows, hips, & shoulders
  ctx.beginPath();
  ctx.arc(a.x, a.y, rA * 1.03, 0, Math.PI * 2);
  ctx.arc(b.x, b.y, endRB * 1.04, 0, Math.PI * 2);
  ctx.fill();

  if (bracerFlare > 0.6) {
    // Contoured armored bracer / gauntlet cuff ridge near wrist
    const cX = a.x + dx * 0.56;
    const cY = a.y + dy * 0.56;
    const mX = a.x + dx * 0.78;
    const mY = a.y + dy * 0.78;
    const cR = rA + (rB - rA) * 0.56 + bracerFlare * 0.92;
    const wR = rB + bracerFlare * 0.45;
    ctx.beginPath();
    ctx.moveTo(cX + nx * cR, cY + ny * cR);
    ctx.quadraticCurveTo(mX + nx * (cR * 0.92), mY + ny * (cR * 0.92), b.x + nx * wR, b.y + ny * wR);
    ctx.lineTo(b.x - nx * wR, b.y - ny * wR);
    ctx.quadraticCurveTo(mX - nx * (cR * 0.92), mY - ny * (cR * 0.92), cX - nx * cR, cY - ny * cR);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Draws an arched martial-arts tabi boot that plants flat against the dojo floor
 * when grounded, or aligns naturally with the shin during kicks and aerial moves.
 */
export function drawTabiBoot(
  ctx: CanvasRenderingContext2D,
  knee: Vec2,
  ankle: Vec2,
  facing: 1 | -1,
  build: FighterBuildSpec,
  clampToFloor: boolean,
  isGroundedStance: boolean,
  innerFoldColor?: string | null,
): void {
  const fy = clampToFloor ? Math.min(ankle.y, FLOOR_Y - 5) : ankle.y;
  const dx = ankle.x - knee.x;
  const dy = fy - knee.y;
  const shinAng = Math.atan2(dy, dx);

  // Align flat to ground when standing/near floor, otherwise follow shin sweep slightly
  const nearFloor = fy >= FLOOR_Y - 12 && !clampToFloor;
  const footTilt =
    isGroundedStance || nearFloor
      ? 0
      : Math.max(-0.55, Math.min(0.65, (shinAng - Math.PI * 0.5) * 0.52));

  const len = build.bootLen;
  const h = build.bootHeight;

  ctx.save();
  ctx.translate(ankle.x, fy);
  ctx.rotate(footTilt);

  ctx.beginPath();
  // Crisp rear ankle collar curving down into solid planted heel
  ctx.moveTo(-4.6 * facing, -h * 0.56);
  ctx.lineTo(-5.8 * facing, h * 0.12);
  ctx.quadraticCurveTo(-6.4 * facing, h * 0.62, -4.4 * facing, h * 0.70);
  // Flat martial-arts tabi sole flush against dojo floor line
  ctx.lineTo(len * 0.88 * facing, h * 0.70);
  // Subtle rounded tabi toe profile tapering smoothly into instep
  ctx.quadraticCurveTo(len * 1.07 * facing, h * 0.52, len * 0.92 * facing, h * 0.04);
  ctx.quadraticCurveTo(len * 0.56 * facing, -h * 0.28, len * 0.26 * facing, -h * 0.44);
  ctx.lineTo(4.0 * facing, -h * 0.58);
  ctx.closePath();
  ctx.fill();
  void innerFoldColor;
  ctx.restore();
}

/**
 * Draws a sculpted clenched fist or martial open-palm hand silhouette at the wrist.
 */
export function drawHandSilhouette(
  ctx: CanvasRenderingContext2D,
  elbow: Vec2,
  hand: Vec2,
  build: FighterBuildSpec,
  isOpenPalm: boolean,
): void {
  const ang = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
  const r = build.fistR;

  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(ang);
  ctx.beginPath();
  if (isOpenPalm) {
    // Agile knife-hand / martial palm silhouette
    ctx.moveTo(-r * 0.4, -r * 0.78);
    ctx.quadraticCurveTo(r * 0.85, -r * 0.92, r * 1.85, -r * 0.25);
    ctx.quadraticCurveTo(r * 1.92, r * 0.28, r * 1.15, r * 0.65);
    ctx.lineTo(-r * 0.4, r * 0.72);
  } else {
    // Solid beveled knuckle fist
    ctx.moveTo(-r * 0.45, -r * 0.85);
    ctx.lineTo(r * 0.85, -r * 0.95);
    ctx.quadraticCurveTo(r * 1.32, -r * 0.35, r * 1.18, r * 0.55);
    ctx.quadraticCurveTo(r * 0.6, r * 1.02, -r * 0.45, r * 0.82);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a sculpted anatomical torso with broad shoulders tapering into a defined
 * athletic waist, hip/pelvis base, articulated neck column, fighter shoulder guards,
 * and subtle inner armor/obi seam lines.
 */
export function drawSculptedTorso(
  ctx: CanvasRenderingContext2D,
  pose: WorldPose,
  facing: 1 | -1,
  build: FighterBuildSpec,
  opts: {
    showStroke: boolean;
    innerFoldColor: string | null;
    accentColor: string;
    isTinted: boolean;
    style?: ElementStyle;
  },
): void {
  const dx = pose.chest.x - pose.pelvis.x;
  const dy = pose.chest.y - pose.pelvis.y;
  const len = Math.hypot(dx, dy) || 46;
  const ux = dx / len;
  const uy = dy / len;
  // Perpendicular pointing toward fighter's front
  const fx = -uy * facing;
  const fy = ux * facing;

  const midX = pose.pelvis.x + dx * 0.40;
  const midY = pose.pelvis.y + dy * 0.40;
  const ribX = pose.pelvis.x + dx * 0.76;
  const ribY = pose.pelvis.y + dy * 0.76;
  const hipBotX = pose.pelvis.x - ux * 9.5;
  const hipBotY = pose.pelvis.y - uy * 9.5;

  const sw = build.shoulderW;
  const cw = build.chestW;
  const ww = build.waistW;
  const hw = build.hipW;

  // 1. Smoothly contoured neck column flowing into trapezius (zero floating gap or cylinder look)
  const nw = build.neckW;
  const neckBaseX = pose.chest.x - ux * 8.5;
  const neckBaseY = pose.chest.y - uy * 8.5;
  const neckMidX = (pose.chest.x + pose.head.x) * 0.5;
  const neckMidY = (pose.chest.y + pose.head.y) * 0.5;
  const neckTopX = pose.head.x + ux * 6.5;
  const neckTopY = pose.head.y + uy * 6.5;
  ctx.beginPath();
  ctx.moveTo(neckBaseX - fx * nw * 1.65, neckBaseY - fy * nw * 1.65);
  ctx.lineTo(neckBaseX + fx * nw * 1.55, neckBaseY + fy * nw * 1.55);
  ctx.quadraticCurveTo(
    neckMidX + fx * nw * 0.92,
    neckMidY + fy * nw * 0.92,
    neckTopX + fx * nw * 0.94,
    neckTopY + fy * nw * 0.94,
  );
  ctx.lineTo(neckTopX - fx * nw * 0.98, neckTopY - fy * nw * 0.98);
  ctx.quadraticCurveTo(
    neckMidX - fx * nw * 0.96,
    neckMidY - fy * nw * 0.96,
    neckBaseX - fx * nw * 1.65,
    neckBaseY - fy * nw * 1.65,
  );
  ctx.closePath();
  ctx.fill();

  // 2. Organic cubic Bezier V-taper torso: trim athletic shoulders -> ribcage -> narrow waist -> tailored hip/belt
  const waistX = pose.pelvis.x + dx * 0.36;
  const waistY = pose.pelvis.y + dy * 0.36;
  const upperRibX = pose.pelvis.x + dx * 0.80;
  const upperRibY = pose.pelvis.y + dy * 0.80;
  const lowerRibX = pose.pelvis.x + dx * 0.56;
  const lowerRibY = pose.pelvis.y + dy * 0.56;

  ctx.beginPath();
  // Trapezius / deltoid ridge across shoulders (back -> front)
  ctx.moveTo(pose.chest.x - fx * (sw * 1.04), pose.chest.y - fy * (sw * 1.04) + 2.2);
  ctx.bezierCurveTo(
    pose.chest.x - fx * (sw * 0.45) + ux * 7.2,
    pose.chest.y - fy * (sw * 0.45) + uy * 7.2,
    pose.chest.x + fx * (sw * 0.45) + ux * 7.2,
    pose.chest.y + fy * (sw * 0.45) + uy * 7.2,
    pose.chest.x + fx * (sw * 1.04),
    pose.chest.y + fy * (sw * 1.04) + 2.2,
  );
  // Front pectoral swell -> sculpted ribcage -> narrow athletic waist
  ctx.bezierCurveTo(
    upperRibX + fx * (cw * 1.15),
    upperRibY + fy * (cw * 1.15),
    lowerRibX + fx * (ww * 1.06),
    lowerRibY + fy * (ww * 1.06),
    waistX + fx * (ww * 0.90),
    waistY + fy * (ww * 0.90),
  );
  // Subtle obi / sash waist cinch curving into tailored hip crest
  ctx.bezierCurveTo(
    pose.pelvis.x + fx * (hw * 0.98),
    pose.pelvis.y + fy * (hw * 0.98) + 1.5,
    pose.pelvis.x + fx * (hw * 1.08),
    pose.pelvis.y + fy * (hw * 1.08) - 2,
    hipBotX + fx * (hw * 1.04),
    hipBotY + fy * (hw * 1.04),
  );
  // Smooth rounded pelvis base
  ctx.quadraticCurveTo(
    hipBotX - ux * 3.8,
    hipBotY - uy * 3.8,
    hipBotX - fx * (hw * 1.04),
    hipBotY - fy * (hw * 1.04),
  );
  // Back hip -> concave lumbar hollow
  ctx.bezierCurveTo(
    pose.pelvis.x - fx * (hw * 1.06),
    pose.pelvis.y - fy * (hw * 1.06) - 2,
    pose.pelvis.x - fx * (hw * 0.96),
    pose.pelvis.y - fy * (hw * 0.96) + 1.5,
    waistX - fx * (ww * 0.88),
    waistY - fy * (ww * 0.88),
  );
  // Sweeping latissimus curve up to rear shoulder
  ctx.bezierCurveTo(
    lowerRibX - fx * (ww * 1.04),
    lowerRibY - fy * (ww * 1.04),
    upperRibX - fx * (cw * 1.12),
    upperRibY - fy * (cw * 1.12),
    pose.chest.x - fx * (sw * 1.04),
    pose.chest.y - fy * (sw * 1.04) + 2.2,
  );
  ctx.closePath();
  ctx.fill();

  // 3. Canonical layered shoulder guards, collars, mantles & hip gear with element-matched outer trims
  const st = opts.style;
  const colored = !opts.isTinted;
  const baseFill = ctx.fillStyle;
  if (st === 'magma') {
    // Goro: angular jagged volcanic shoulder plates with ember-red -> cinder-orange rims
    for (let si = 0; si < 2; si++) {
      const sh = si === 0 ? pose.backShoulder : pose.frontShoulder;
      const side = si === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(sh.x - 10.2 * facing * side, sh.y + 3.2);
      ctx.lineTo(sh.x - 7.8 * facing * side, sh.y - 9.4);
      ctx.lineTo(sh.x + 1.8 * facing * side, sh.y - 13.8);
      ctx.lineTo(sh.x + 12.6 * facing * side, sh.y - 5.2);
      ctx.lineTo(sh.x + 13.8 * facing * side, sh.y + 1.6);
      ctx.lineTo(sh.x + 9.4 * facing * side, sh.y + 7.8);
      ctx.lineTo(sh.x - 8.2 * facing * side, sh.y + 6.8);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(sh.x - 7.8 * facing * side, sh.y - 9.4);
        ctx.lineTo(sh.x + 1.8 * facing * side, sh.y - 13.8);
        ctx.lineTo(sh.x + 12.6 * facing * side, sh.y - 5.2);
        ctx.lineTo(sh.x + 13.8 * facing * side, sh.y + 1.6);
        ctx.stroke();
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sh.x - 4.2 * facing * side, sh.y - 9.2);
        ctx.lineTo(sh.x + 1.8 * facing * side, sh.y - 13.4);
        ctx.lineTo(sh.x + 9.2 * facing * side, sh.y - 7.4);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Cinder-orange volcanic waist belt
    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 4.0;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(pose.pelvis.x - fx * (hw * 1.02), pose.pelvis.y - fy * (hw * 1.02) - 2.0);
      ctx.lineTo(pose.pelvis.x + fx * (hw * 1.02), pose.pelvis.y + fy * (hw * 1.02) - 2.0);
      ctx.stroke();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(pose.pelvis.x - fx * (hw * 1.02), pose.pelvis.y - fy * (hw * 1.02) - 4.0);
      ctx.lineTo(pose.pelvis.x + fx * (hw * 1.02), pose.pelvis.y + fy * (hw * 1.02) - 4.0);
      ctx.stroke();
      ctx.restore();
    }
  } else if (st === 'metal') {
    // Jin: segmented platinum-silver armored samurai collar & crisp steel shoulder plates + crimson hip cord
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - fx * (sw + 3.5), pose.chest.y + 2.8);
    ctx.lineTo(pose.head.x - fx * 9.8, pose.head.y + 3.5);
    ctx.lineTo(pose.head.x + fx * 6.5, pose.head.y + 6.5);
    ctx.lineTo(pose.chest.x + fx * (sw + 3.5), pose.chest.y + 2.8);
    ctx.closePath();
    ctx.fill();
    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - fx * 9.8, pose.head.y + 3.5);
      ctx.lineTo(pose.head.x + fx * 6.5, pose.head.y + 6.5);
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pose.chest.x - fx * (sw + 2.8), pose.chest.y + 2.2);
      ctx.lineTo(pose.head.x - fx * 9.8, pose.head.y + 3.5);
      ctx.stroke();
      ctx.restore();
    }
    for (let si = 0; si < 2; si++) {
      const sh = si === 0 ? pose.backShoulder : pose.frontShoulder;
      const side = si === 0 ? -1 : 1;
      for (let tier = 0; tier < 2; tier++) {
        const ty = sh.y - 4.6 + tier * 4.4;
        const tw = 9.8 - tier * 0.7;
        ctx.beginPath();
        ctx.moveTo(sh.x - tw * 0.8 * facing * side, ty + 1.0);
        ctx.lineTo(sh.x - tw * 0.3 * facing * side, ty - 2.6);
        ctx.lineTo(sh.x + tw * 0.7 * facing * side, ty - 2.2);
        ctx.lineTo(sh.x + (tw + 1.4) * facing * side, ty + 2.6);
        ctx.lineTo(sh.x - tw * 0.7 * facing * side, ty + 3.6);
        ctx.closePath();
        ctx.fill();
        if (colored && tier === 0) {
          ctx.save();
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(sh.x - tw * 0.3 * facing * side, ty - 2.6);
          ctx.lineTo(sh.x + tw * 0.7 * facing * side, ty - 2.2);
          ctx.lineTo(sh.x + (tw + 1.4) * facing * side, ty + 2.6);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    // Crimson waist cord & rear knot
    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(pose.pelvis.x - fx * (hw * 1.02), pose.pelvis.y - fy * (hw * 1.02) - 1.5);
      ctx.lineTo(pose.pelvis.x + fx * (hw * 1.02), pose.pelvis.y + fy * (hw * 1.02) - 1.5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = colored ? '#f43f5e' : baseFill;
    ctx.beginPath();
    ctx.ellipse(pose.pelvis.x - fx * (hw * 1.15), pose.pelvis.y - 1.5, 3.3, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = baseFill;
  } else if (st === 'wood') {
    // Ren: asymmetrical leaf-layered shoulder guard + jade-lime waist sash
    const sh = pose.frontShoulder;
    for (let leaf = 0; leaf < 2; leaf++) {
      const ly = sh.y - leaf * 4.2;
      ctx.beginPath();
      ctx.moveTo(sh.x - 8.6 * facing, ly + 3.0);
      ctx.quadraticCurveTo(sh.x - 0.5 * facing, ly - 11.2, sh.x + 12.6 * facing, ly - 2.6);
      ctx.quadraticCurveTo(sh.x + 6.8 * facing, ly + 2.5, sh.x + 9.2 * facing, ly + 6.4);
      ctx.lineTo(sh.x - 7.4 * facing, ly + 5.8);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.save();
        ctx.strokeStyle = leaf === 0 ? '#22c55e' : '#bef264';
        ctx.lineWidth = leaf === 0 ? 1.8 : 1.2;
        ctx.beginPath();
        ctx.moveTo(sh.x - 7.2 * facing, ly + 1.8);
        ctx.quadraticCurveTo(sh.x - 0.5 * facing, ly - 11.2, sh.x + 12.6 * facing, ly - 2.6);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(pose.pelvis.x - fx * (hw * 1.02), pose.pelvis.y - fy * (hw * 1.02) - 1.4);
      ctx.lineTo(pose.pelvis.x + fx * (hw * 1.02), pose.pelvis.y + fy * (hw * 1.02) - 1.4);
      ctx.stroke();
      ctx.restore();
    }
  } else if (st === 'venom') {
    // Mei: sleek high-collared kunoichi tunic with razor violet-lime collar & sash
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - fx * 9.0, pose.chest.y + 2);
    ctx.quadraticCurveTo(pose.head.x - fx * 10.6, pose.head.y + 5.5, pose.head.x - fx * 8.8, pose.head.y + 1.4);
    ctx.lineTo(pose.head.x + fx * 5.0, pose.head.y + 6.0);
    ctx.lineTo(pose.chest.x + fx * 8.8, pose.chest.y + 2);
    ctx.closePath();
    ctx.fill();
    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - fx * 8.8, pose.head.y + 1.4);
      ctx.lineTo(pose.head.x + fx * 5.0, pose.head.y + 6.0);
      ctx.stroke();
      ctx.strokeStyle = '#bef264';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pose.chest.x - fx * 9.0, pose.chest.y + 2);
      ctx.quadraticCurveTo(pose.head.x - fx * 10.6, pose.head.y + 5.5, pose.head.x - fx * 8.8, pose.head.y + 1.4);
      ctx.stroke();
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(pose.pelvis.x - fx * (hw * 1.02), pose.pelvis.y - fy * (hw * 1.02) - 1.4);
      ctx.lineTo(pose.pelvis.x + fx * (hw * 1.02), pose.pelvis.y + fy * (hw * 1.02) - 1.4);
      ctx.stroke();
      ctx.restore();
    }
  } else if (st === 'earth' || build.garment === 'bruiser') {
    // Tetsu: angular sculpted stone-plated pauldrons with burnished bronze-amber edge plates
    for (let si = 0; si < 2; si++) {
      const sh = si === 0 ? pose.backShoulder : pose.frontShoulder;
      const side = si === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(sh.x - 10.5 * facing * side, sh.y + 3.5);
      ctx.quadraticCurveTo(sh.x - 8.5 * facing * side, sh.y - 6.5, sh.x - 5.5 * facing * side, sh.y - 10.8);
      ctx.lineTo(sh.x + 5.8 * facing * side, sh.y - 11.6);
      ctx.quadraticCurveTo(sh.x + 11.2 * facing * side, sh.y - 5.2, sh.x + 12.6 * facing * side, sh.y + 2.0);
      ctx.lineTo(sh.x + 9.2 * facing * side, sh.y + 8.6);
      ctx.lineTo(sh.x - 8.2 * facing * side, sh.y + 7.2);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.save();
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(sh.x - 5.5 * facing * side, sh.y - 10.8);
        ctx.lineTo(sh.x + 5.8 * facing * side, sh.y - 11.6);
        ctx.quadraticCurveTo(sh.x + 11.2 * facing * side, sh.y - 5.2, sh.x + 12.6 * facing * side, sh.y + 2.0);
        ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(sh.x - 4.0 * facing * side, sh.y - 10.9);
        ctx.lineTo(sh.x + 5.4 * facing * side, sh.y - 11.5);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Terracotta waist belt band
    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#c2410c';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(pose.pelvis.x - fx * (hw * 1.02), pose.pelvis.y - fy * (hw * 1.02) - 2.0);
      ctx.lineTo(pose.pelvis.x + fx * (hw * 1.02), pose.pelvis.y + fy * (hw * 1.02) - 2.0);
      ctx.stroke();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pose.pelvis.x - fx * (hw * 1.02), pose.pelvis.y - fy * (hw * 1.02) - 4.0);
      ctx.lineTo(pose.pelvis.x + fx * (hw * 1.02), pose.pelvis.y + fy * (hw * 1.02) - 4.0);
      ctx.stroke();
      ctx.restore();
    }
  } else if (st === 'fire' || build.garment === 'ronin') {
    // Kazan: iconic 3-tier layered samurai sode shoulder armor + crimson obi waist knot
    for (let si = 0; si < 2; si++) {
      const sh = si === 0 ? pose.backShoulder : pose.frontShoulder;
      const side = si === 0 ? -1 : 1;
      for (let tier = 0; tier < 3; tier++) {
        const ty = sh.y - 5.2 + tier * 3.9;
        const tw = 10.6 - tier * 0.65;
        ctx.beginPath();
        ctx.moveTo(sh.x - tw * 0.85 * facing * side, ty + 1.2);
        ctx.lineTo(sh.x - tw * 0.45 * facing * side, ty - 2.6);
        ctx.lineTo(sh.x + tw * 0.62 * facing * side, ty - 2.4);
        ctx.lineTo(sh.x + (tw + 1.6) * facing * side, ty + 2.4);
        ctx.lineTo(sh.x + (tw + 0.5) * facing * side, ty + 4.4);
        ctx.lineTo(sh.x - tw * 0.8 * facing * side, ty + 4.0);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Subtle crimson rear samurai obi waist-sash knot protruding at waist silhouette
    ctx.fillStyle = colored ? '#dc2626' : baseFill;
    ctx.beginPath();
    ctx.moveTo(pose.pelvis.x - fx * (hw * 0.92), pose.pelvis.y - 6.5);
    ctx.lineTo(pose.pelvis.x - fx * (hw * 1.38), pose.pelvis.y - 3.5);
    ctx.lineTo(pose.pelvis.x - fx * (hw * 1.32), pose.pelvis.y + 3.2);
    ctx.lineTo(pose.pelvis.x - fx * (hw * 0.92), pose.pelvis.y + 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = baseFill;
  } else if (st === 'water') {
    // Kaito: asymmetrical wave-crested shoulder guard with deep ocean-blue outer trim
    const sh = pose.frontShoulder;
    ctx.beginPath();
    ctx.moveTo(sh.x - 9.2 * facing, sh.y + 3);
    ctx.quadraticCurveTo(sh.x - 1.2 * facing, sh.y - 12.2, sh.x + 12.2 * facing, sh.y - 3.8);
    ctx.quadraticCurveTo(sh.x + 7.2 * facing, sh.y + 2, sh.x + 9.8 * facing, sh.y + 6.6);
    ctx.lineTo(sh.x - 7.6 * facing, sh.y + 6);
    ctx.closePath();
    ctx.fill();
    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(sh.x - 8.6 * facing, sh.y + 2.2);
      ctx.quadraticCurveTo(sh.x - 1.2 * facing, sh.y - 12.2, sh.x + 12.2 * facing, sh.y - 3.8);
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(sh.x - 3.0 * facing, sh.y - 6.2);
      ctx.quadraticCurveTo(sh.x + 3.5 * facing, sh.y - 9.2, sh.x + 11.4 * facing, sh.y - 4.0);
      ctx.stroke();
      ctx.restore();
    }
  } else if (st === 'ice') {
    // Yuki: sharp high-collared frost-shinobi tunic with frosted silver-blue outer collar trim
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - fx * 9.4, pose.chest.y + 2);
    ctx.quadraticCurveTo(
      pose.head.x - fx * 11.2,
      pose.head.y + 6.5,
      pose.head.x - fx * 9.6,
      pose.head.y + 1.8,
    );
    ctx.lineTo(pose.head.x + fx * 5.2, pose.head.y + 6.8);
    ctx.lineTo(pose.chest.x + fx * 9.2, pose.chest.y + 2);
    ctx.closePath();
    ctx.fill();
    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pose.head.x - fx * 9.6, pose.head.y + 1.8);
      ctx.lineTo(pose.head.x + fx * 5.2, pose.head.y + 6.8);
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(pose.chest.x - fx * 9.4, pose.chest.y + 2);
      ctx.quadraticCurveTo(
        pose.head.x - fx * 11.2,
        pose.head.y + 6.5,
        pose.head.x - fx * 9.6,
        pose.head.y + 1.8,
      );
      ctx.stroke();
      ctx.restore();
    }
  } else if (st === 'lightning') {
    // Raiden: draped storm-monk shoulder mantle sweeping smoothly over both shoulders
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - fx * (sw + 8.0), pose.chest.y + 8.8);
    ctx.quadraticCurveTo(pose.chest.x - fx * (sw + 4.4), pose.chest.y - 6.8, pose.chest.x, pose.chest.y - 4.6);
    ctx.quadraticCurveTo(pose.chest.x + fx * (sw + 4.4), pose.chest.y - 6.8, pose.chest.x + fx * (sw + 7.2), pose.chest.y + 7.8);
    ctx.quadraticCurveTo(pose.chest.x, pose.chest.y + 12.8, pose.chest.x - fx * (sw + 8.0), pose.chest.y + 8.8);
    ctx.closePath();
    ctx.fill();
  } else if (st === 'wind' || build.garment === 'shinobi') {
    // Hayate: jade-emerald shinobi scarf wrap + dual hip kunai pouch silhouettes
    ctx.fillStyle = colored ? '#059669' : baseFill;
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - fx * 9.2, pose.chest.y - fy * 9.2 + 3);
    ctx.lineTo(pose.head.x - fx * 8.0, pose.head.y - fy * 8.0 + 4.8);
    ctx.lineTo(pose.head.x + fx * 8.6, pose.head.y + fy * 8.6 + 4.2);
    ctx.lineTo(pose.chest.x + fx * 9.2, pose.chest.y + fy * 9.2 + 3);
    ctx.closePath();
    ctx.fill();
    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - fx * 8.0, pose.head.y - fy * 8.0 + 4.8);
      ctx.lineTo(pose.head.x + fx * 8.6, pose.head.y + fy * 8.6 + 4.2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = baseFill;

    for (let side = -1; side <= 1; side += 2) {
      const px = pose.pelvis.x + fx * (hw * 0.96 * side);
      const py = pose.pelvis.y + 1.5;
      ctx.beginPath();
      ctx.roundRect?.(px - 2.8, py - 3.8, 5.6, 7.6, 1.4);
      if (!ctx.roundRect) {
        ctx.rect(px - 2.8, py - 3.8, 5.6, 7.6);
      }
      ctx.fill();
    }
  } else if (st === 'light' || build.garment === 'monk') {
    // Sora: sleeveless temple vest shoulder caps + warm solar-gold trim & waist sash knot
    for (let si = 0; si < 2; si++) {
      const sh = si === 0 ? pose.backShoulder : pose.frontShoulder;
      ctx.beginPath();
      ctx.moveTo(sh.x - 7.5 * facing, sh.y + 1.8);
      ctx.lineTo(sh.x - 4.5 * facing, sh.y - 5.2);
      ctx.lineTo(sh.x + 5.2 * facing, sh.y - 4.8);
      ctx.lineTo(sh.x + 7.8 * facing, sh.y + 1.4);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(sh.x - 7.2 * facing, sh.y + 1.4);
        ctx.lineTo(sh.x - 4.5 * facing, sh.y - 5.2);
        ctx.lineTo(sh.x + 5.2 * facing, sh.y - 4.8);
        ctx.lineTo(sh.x + 7.5 * facing, sh.y + 1.1);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Solar-gold waist sash & tied knot
    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(pose.pelvis.x - fx * (hw * 1.02), pose.pelvis.y - fy * (hw * 1.02) - 1.2);
      ctx.lineTo(pose.pelvis.x + fx * (hw * 1.02), pose.pelvis.y + fy * (hw * 1.02) - 1.2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = colored ? '#f59e0b' : baseFill;
    ctx.beginPath();
    ctx.ellipse(
      pose.pelvis.x - fx * (hw * 1.16),
      pose.pelvis.y - 1.2,
      3.6,
      4.4,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.fillStyle = baseFill;
  } else if (st === 'void' || build.garment === 'void_cloak') {
    // Sovereign Kurai: Shogun high armored collar & layered samurai shoulder sode pauldrons
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - fx * (sw + 10.5), pose.chest.y - 9.0);
    ctx.quadraticCurveTo(
      pose.head.x - fx * 13.5,
      pose.head.y + 6.5,
      pose.head.x - fx * 11.4,
      pose.head.y + 0.5,
    );
    ctx.lineTo(pose.chest.x - fx * (sw * 0.30), pose.chest.y + 0.5);
    ctx.lineTo(pose.chest.x + fx * (sw * 0.30), pose.chest.y + 0.5);
    ctx.lineTo(pose.head.x + fx * 8.2, pose.head.y + 4.0);
    ctx.lineTo(pose.chest.x + fx * (sw + 9.2), pose.chest.y - 7.8);
    ctx.lineTo(pose.chest.x + fx * (sw + 3), pose.chest.y + 8.5);
    ctx.lineTo(pose.chest.x - fx * (sw + 3), pose.chest.y + 8.5);
    ctx.closePath();
    ctx.fill();

    // Layered samurai shoulder sode armor plates on back and front shoulders
    for (let si = 0; si < 2; si++) {
      const sh = si === 0 ? pose.backShoulder : pose.frontShoulder;
      const dirSign = si === 0 ? -facing : facing;
      for (let tier = 0; tier < 2; tier++) {
        const ty = tier * 7.2;
        const wPlate = (12.8 - tier * 1.4) * dirSign;
        ctx.beginPath();
        ctx.moveTo(sh.x - 4.2 * dirSign, sh.y - 7.5 + ty);
        ctx.lineTo(sh.x + wPlate, sh.y - 5.2 + ty);
        ctx.lineTo(sh.x + wPlate * 1.08, sh.y + 1.8 + ty);
        ctx.lineTo(sh.x - 3.0 * dirSign, sh.y + 2.8 + ty);
        ctx.closePath();
        ctx.fill();
        if (colored) {
          ctx.save();
          ctx.strokeStyle = tier === 0 ? '#e11d48' : '#a855f7';
          ctx.lineWidth = 1.45;
          ctx.beginPath();
          ctx.moveTo(sh.x - 3.6 * dirSign, sh.y - 7.0 + ty);
          ctx.lineTo(sh.x + wPlate, sh.y - 5.2 + ty);
          ctx.lineTo(sh.x + wPlate * 1.06, sh.y + 1.6 + ty);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    if (colored) {
      ctx.save();
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(pose.chest.x - fx * (sw + 10.5), pose.chest.y - 9.0);
      ctx.quadraticCurveTo(
        pose.head.x - fx * 13.5,
        pose.head.y + 6.5,
        pose.head.x - fx * 11.4,
        pose.head.y + 0.5,
      );
      ctx.moveTo(pose.head.x + fx * 8.2, pose.head.y + 4.0);
      ctx.lineTo(pose.chest.x + fx * (sw + 9.2), pose.chest.y - 7.8);
      ctx.stroke();
      ctx.restore();
    }
  }

  void midX;
  void midY;
  void ribX;
  void ribY;
  void opts.showStroke;
  void opts.innerFoldColor;
  void opts.accentColor;
}

/**
 * Draws crisp fighter-specific forearm gauntlets, wrist blades, claws, shin guards,
 * greaves, and ankle wraps without ctx.shadowBlur.
 */
export function drawFighterLimbAccents(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  pose: WorldPose,
  facing: 1 | -1,
  fill: string,
  isTinted: boolean,
): void {
  const colored = !isTinted;
  ctx.save();
  ctx.fillStyle = fill;

  if (style === 'earth') {
    // Tetsu: heavy spiked gauntlet studs + bronze-amber edge plate bands on wrists
    for (let ai = 0; ai < 2; ai++) {
      const el = ai === 0 ? pose.frontElbow : pose.backElbow;
      const ha = ai === 0 ? pose.frontHand : pose.backHand;
      const dx = ha.x - el.x;
      const dy = ha.y - el.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy * facing;
      const ny = ux * facing;
      if (colored) {
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(el.x + dx * 0.42 + nx * 4.8, el.y + dy * 0.42 + ny * 4.8);
        ctx.lineTo(el.x + dx * 0.86 + nx * 4.6, el.y + dy * 0.86 + ny * 4.6);
        ctx.stroke();
      }
      ctx.fillStyle = colored ? '#d97706' : fill;
      for (let ti = 0; ti < 2; ti++) {
        const t = ti === 0 ? 0.56 : 0.78;
        const bx = el.x + dx * t + nx * 4.8;
        const by = el.y + dy * t + ny * 4.8;
        ctx.beginPath();
        ctx.moveTo(bx - ux * 2.4, by - uy * 2.4);
        ctx.lineTo(bx + nx * 5.0, by + ny * 5.0);
        ctx.lineTo(bx + ux * 2.4, by + uy * 2.4);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (style === 'wind') {
    // Hayate: emerald shinobi forearm guard blades protruding from outer forearm
    for (let ai = 0; ai < 2; ai++) {
      const el = ai === 0 ? pose.frontElbow : pose.backElbow;
      const ha = ai === 0 ? pose.frontHand : pose.backHand;
      const dx = ha.x - el.x;
      const dy = ha.y - el.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy * facing;
      const ny = ux * facing;
      ctx.fillStyle = colored ? '#059669' : fill;
      ctx.beginPath();
      ctx.moveTo(el.x + dx * 0.25 - nx * 3.6, el.y + dy * 0.25 - ny * 3.6);
      ctx.quadraticCurveTo(
        el.x + dx * 0.12 - nx * 7.8,
        el.y + dy * 0.12 - ny * 7.8,
        el.x + dx * 0.02 - nx * 10.2,
        el.y + dy * 0.02 - ny * 10.2,
      );
      ctx.lineTo(el.x + dx * 0.72 - nx * 3.8, el.y + dy * 0.72 - ny * 3.8);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.strokeStyle = '#6ee7b7';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(el.x + dx * 0.02 - nx * 10.2, el.y + dy * 0.02 - ny * 10.2);
        ctx.lineTo(el.x + dx * 0.72 - nx * 3.8, el.y + dy * 0.72 - ny * 3.8);
        ctx.stroke();
      }
    }
  } else if (style === 'water' && colored) {
    // Kaito: deep ocean-blue ankle wrap cuffs near feet
    for (let li = 0; li < 2; li++) {
      const kn = li === 0 ? pose.frontKnee : pose.backKnee;
      const ft = li === 0 ? pose.frontFoot : pose.backFoot;
      const dx = ft.x - kn.x;
      const dy = ft.y - kn.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 5.2;
      const ny = (dx / len) * 5.2;
      for (let ti = 0; ti < 2; ti++) {
        const t = ti === 0 ? 0.78 : 0.87;
        const cx = kn.x + dx * t;
        const cy = kn.y + dy * t;
        ctx.strokeStyle = ti === 0 ? '#0284c7' : '#38bdf8';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - nx, cy - ny);
        ctx.lineTo(cx + nx, cy + ny);
        ctx.stroke();
      }
    }
  } else if (style === 'lightning' && colored) {
    // Raiden: electric-gold banded shin guards
    for (let li = 0; li < 2; li++) {
      const kn = li === 0 ? pose.frontKnee : pose.backKnee;
      const ft = li === 0 ? pose.frontFoot : pose.backFoot;
      const dx = ft.x - kn.x;
      const dy = ft.y - kn.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 5.6;
      const ny = (dx / len) * 5.6;
      for (let ti = 0; ti < 2; ti++) {
        const t = ti === 0 ? 0.42 : 0.74;
        const cx = kn.x + dx * t;
        const cy = kn.y + dy * t;
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - nx, cy - ny);
        ctx.lineTo(cx + nx, cy + ny);
        ctx.stroke();
      }
    }
  } else if (style === 'ice' && colored) {
    // Yuki: frosted silver-blue greave cuff accents
    for (let li = 0; li < 2; li++) {
      const kn = li === 0 ? pose.frontKnee : pose.backKnee;
      const ft = li === 0 ? pose.frontFoot : pose.backFoot;
      const dx = ft.x - kn.x;
      const dy = ft.y - kn.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 5.0;
      const ny = (dx / len) * 5.0;
      const cx = kn.x + dx * 0.45;
      const cy = kn.y + dy * 0.45;
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - nx, cy - ny);
      ctx.lineTo(cx + nx, cy + ny);
      ctx.stroke();
      const cx2 = kn.x + dx * 0.80;
      const cy2 = kn.y + dy * 0.80;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx2 - nx * 0.88, cy2 - ny * 0.88);
      ctx.lineTo(cx2 + nx * 0.88, cy2 + ny * 0.88);
      ctx.stroke();
    }
  } else if (style === 'void') {
    // Sovereign Kurai: armored shogun wrist plates & clawed gauntlet tips with crimson-violet glints
    for (let ai = 0; ai < 2; ai++) {
      const el = ai === 0 ? pose.frontElbow : pose.backElbow;
      const ha = ai === 0 ? pose.frontHand : pose.backHand;
      const dx = ha.x - el.x;
      const dy = ha.y - el.y;
      const ang = Math.atan2(dy, dx);
      if (colored) {
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * 5.2 * facing;
        const ny = (dx / len) * 5.2 * facing;
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(el.x + dx * 0.45 + nx, el.y + dy * 0.45 + ny);
        ctx.lineTo(el.x + dx * 0.86 + nx, el.y + dy * 0.86 + ny);
        ctx.stroke();
      }
      for (let ci = 0; ci < 3; ci++) {
        const spread = (ci - 1) * 0.34;
        const ca = ang + spread;
        const px = -Math.sin(ca) * 1.1;
        const py = Math.cos(ca) * 1.1;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(ha.x + Math.cos(ca) * 2.5 - px, ha.y + Math.sin(ca) * 2.5 - py);
        ctx.lineTo(ha.x + Math.cos(ca) * 10.6, ha.y + Math.sin(ca) * 10.6);
        ctx.lineTo(ha.x + Math.cos(ca) * 2.5 + px, ha.y + Math.sin(ca) * 2.5 + py);
        ctx.closePath();
        ctx.fill();
        if (colored) {
          ctx.strokeStyle = '#a855f7';
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(ha.x + Math.cos(ca) * 5.2, ha.y + Math.sin(ca) * 5.2);
          ctx.lineTo(ha.x + Math.cos(ca) * 10.6, ha.y + Math.sin(ca) * 10.6);
          ctx.stroke();
        }
      }
    }
    if (colored) {
      // Shogun shin greave trim
      for (let li = 0; li < 2; li++) {
        const kn = li === 0 ? pose.frontKnee : pose.backKnee;
        const ft = li === 0 ? pose.frontFoot : pose.backFoot;
        const dx = ft.x - kn.x;
        const dy = ft.y - kn.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * 5.5;
        const ny = (dx / len) * 5.5;
        for (let ti = 0; ti < 2; ti++) {
          const t = ti === 0 ? 0.46 : 0.78;
          const cx = kn.x + dx * t;
          const cy = kn.y + dy * t;
          ctx.strokeStyle = ti === 0 ? '#e11d48' : '#a855f7';
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.moveTo(cx - nx, cy - ny);
          ctx.lineTo(cx + nx, cy + ny);
          ctx.stroke();
        }
      }
    }
  } else if (style === 'wood' && colored) {
    // Ren: wrapped botanical jade-green & lime shin bindings
    for (let li = 0; li < 2; li++) {
      const kn = li === 0 ? pose.frontKnee : pose.backKnee;
      const ft = li === 0 ? pose.frontFoot : pose.backFoot;
      const dx = ft.x - kn.x;
      const dy = ft.y - kn.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 5.2;
      const ny = (dx / len) * 5.2;
      for (let bi = 0; bi < 3; bi++) {
        const t = bi === 0 ? 0.44 : bi === 1 ? 0.64 : 0.82;
        const c = bi === 0 ? '#22c55e' : bi === 1 ? '#4ade80' : '#bef264';
        const cx = kn.x + dx * t;
        const cy = kn.y + dy * t;
        ctx.strokeStyle = c;
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - nx * 0.9, cy - ny * 0.9 - 1.5);
        ctx.lineTo(cx + nx * 0.9, cy + ny * 0.9 + 1.5);
        ctx.stroke();
      }
    }
  } else if (style === 'metal') {
    // Jin: segmented platinum-silver forearm gauntlets
    for (let ai = 0; ai < 2; ai++) {
      const el = ai === 0 ? pose.frontElbow : pose.backElbow;
      const ha = ai === 0 ? pose.frontHand : pose.backHand;
      const dx = ha.x - el.x;
      const dy = ha.y - el.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy * facing;
      const ny = ux * facing;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(el.x + dx * 0.36 - nx * 4.6, el.y + dy * 0.36 - ny * 4.6);
      ctx.lineTo(el.x + dx * 0.88 - nx * 4.2, el.y + dy * 0.88 - ny * 4.2);
      ctx.lineTo(el.x + dx * 0.88 + nx * 4.2, el.y + dy * 0.88 + ny * 4.2);
      ctx.lineTo(el.x + dx * 0.36 + nx * 4.6, el.y + dy * 0.36 + ny * 4.6);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(el.x + dx * 0.36 + nx * 4.6, el.y + dy * 0.36 + ny * 4.6);
        ctx.lineTo(el.x + dx * 0.88 + nx * 4.2, el.y + dy * 0.88 + ny * 4.2);
        ctx.stroke();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        for (let ti = 0; ti < 2; ti++) {
          const t = ti === 0 ? 0.54 : 0.72;
          ctx.beginPath();
          ctx.moveTo(el.x + dx * t - nx * 4.4, el.y + dy * t - ny * 4.4);
          ctx.lineTo(el.x + dx * t + nx * 4.4, el.y + dy * t + ny * 4.4);
          ctx.stroke();
        }
      }
    }
  } else if (style === 'magma') {
    // Goro: volcanic spiky forearm ridges
    for (let ai = 0; ai < 2; ai++) {
      const el = ai === 0 ? pose.frontElbow : pose.backElbow;
      const ha = ai === 0 ? pose.frontHand : pose.backHand;
      const dx = ha.x - el.x;
      const dy = ha.y - el.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy * facing;
      const ny = ux * facing;
      ctx.fillStyle = colored ? '#ef4444' : fill;
      for (let ti = 0; ti < 2; ti++) {
        const t = ti === 0 ? 0.52 : 0.76;
        const bx = el.x + dx * t + nx * 4.6;
        const by = el.y + dy * t + ny * 4.6;
        ctx.beginPath();
        ctx.moveTo(bx - ux * 2.2, by - uy * 2.2);
        ctx.lineTo(bx + nx * 4.8, by + ny * 4.8);
        ctx.lineTo(bx + ux * 2.2, by + uy * 2.2);
        ctx.closePath();
        ctx.fill();
      }
      if (colored) {
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(el.x + dx * 0.44 + nx * 4.6, el.y + dy * 0.44 + ny * 4.6);
        ctx.lineTo(el.x + dx * 0.86 + nx * 4.5, el.y + dy * 0.86 + ny * 4.5);
        ctx.stroke();
      }
    }
  } else if (style === 'venom' && colored) {
    // Mei: sleek violet & lime shinobi wrist/ankle cuff accents
    for (let ai = 0; ai < 2; ai++) {
      const el = ai === 0 ? pose.frontElbow : pose.backElbow;
      const ha = ai === 0 ? pose.frontHand : pose.backHand;
      const dx = ha.x - el.x;
      const dy = ha.y - el.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 3.8;
      const ny = (dx / len) * 3.8;
      const cx = el.x + dx * 0.78;
      const cy = el.y + dy * 0.78;
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx - nx, cy - ny);
      ctx.lineTo(cx + nx, cy + ny);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Draws a sculpted head silhouette with contoured cranium, brow ridge, and jawline
 * profile instead of a bare circle.
 */
export function drawSculptedHead(
  ctx: CanvasRenderingContext2D,
  head: Vec2,
  facing: 1 | -1,
  tiltAngle: number,
  build: FighterBuildSpec,
): void {
  const r = build.headR;
  const jaw = build.jawScale;

  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(tiltAngle * facing * 0.55);
  ctx.scale(facing, 1);

  ctx.beginPath();
  // Top crown -> back of cranium
  ctx.moveTo(0, -r * 1.02);
  ctx.bezierCurveTo(-r * 1.02, -r * 0.98, -r * 1.12, -r * 0.1, -r * 0.92, r * 0.52);
  // Rear skull base -> jaw hinge
  ctx.quadraticCurveTo(-r * 0.62, r * 0.95, -r * 0.12, r * 1.02 * jaw);
  // Crisp martial jawline & chin profile
  ctx.lineTo(r * 0.56, r * 0.98 * jaw);
  ctx.quadraticCurveTo(r * 0.92, r * 0.86 * jaw, r * 0.94, r * 0.42);
  // Subtle cheekbone / nose-bridge / brow ridge profile
  ctx.lineTo(r * 0.98, r * 0.08);
  ctx.lineTo(r * 0.88, -r * 0.12);
  ctx.lineTo(r * 0.99, -r * 0.34);
  ctx.quadraticCurveTo(r * 0.88, -r * 0.98, 0, -r * 1.02);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws flowing rear garments behind the fighter's back leg & torso
 * (Yuki & Sora rear split-tunic, Kage jagged multi-tail void-cloak).
 */
export function drawFighterBackGarments(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  pose: WorldPose,
  facing: 1 | -1,
  elapsed: number,
  fill: string,
  windX: number,
  opts: {
    clothKey?: string;
    isTinted: boolean;
    accentColor: string;
    isLowGfx: boolean;
    showStroke: boolean;
  },
): void {
  ctx.fillStyle = fill;

  if (style === 'void') {
    // Sovereign Kurai: imposing billowing 4-node spring Shogun war-cape with crimson-violet hem accent
    const ck = opts.clothKey;
    if (ck && !opts.isLowGfx && !opts.isTinted) {
      const capeOuter = stepClothChain(
        `${ck}_void_cloak_a`,
        pose.chest.x - 11 * facing,
        pose.chest.y + 1,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 28,
          gravity: 195,
          windX: windX * 2.1,
          flutterAmp: 235,
          flutterFreq: 7.2,
          restDirY: 0.74,
        },
      );
      const capeInner = stepClothChain(
        `${ck}_void_cloak_b`,
        pose.pelvis.x - 8 * facing,
        pose.pelvis.y + 3,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 22.5,
          gravity: 215,
          windX: windX * 1.9,
          flutterAmp: 255,
          flutterFreq: 8.6,
          phaseOffset: 1.5,
          restDirY: 0.86,
        },
      );
      drawTaperedClothRibbon(ctx, capeOuter, 13.6, 2.2, fill);
      drawTaperedClothRibbon(ctx, capeInner, 9.2, 1.6, fill);
      // Crimson-to-violet war-cape hem edge accent
      ctx.save();
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (let ti = 0; ti < 2; ti++) {
        const tail = ti === 0 ? capeOuter : capeInner;
        const nLast = tail[tail.length - 1];
        const nPrev = tail[tail.length - 2];
        ctx.strokeStyle = ti === 0 ? '#e11d48' : '#a855f7';
        ctx.beginPath();
        ctx.moveTo(nPrev.x, nPrev.y);
        ctx.lineTo(nLast.x, nLast.y);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      const capeWave = Math.sin(elapsed * 6.5) * 8;
      const capeWave2 = Math.cos(elapsed * 8.2) * 10;
      ctx.beginPath();
      ctx.moveTo(pose.chest.x - 9 * facing, pose.chest.y - 4);
      ctx.quadraticCurveTo(
        pose.chest.x - 46 * facing,
        pose.chest.y + 20 + capeWave * 0.4,
        pose.pelvis.x - 72 * facing,
        pose.pelvis.y + 66 + capeWave,
      );
      ctx.lineTo(pose.pelvis.x - 52 * facing, pose.pelvis.y + 52 + capeWave2 * 0.5);
      ctx.lineTo(pose.pelvis.x - 58 * facing, pose.pelvis.y + 78 + capeWave2);
      ctx.lineTo(pose.pelvis.x - 30 * facing, pose.pelvis.y + 56 + capeWave * 0.4);
      ctx.lineTo(pose.pelvis.x - 34 * facing, pose.pelvis.y + 76 - capeWave * 0.6);
      ctx.quadraticCurveTo(
        pose.pelvis.x - 14 * facing,
        pose.pelvis.y + 24,
        pose.pelvis.x - 2 * facing,
        pose.pelvis.y + 8,
      );
      ctx.closePath();
      ctx.fill();
      if (!opts.isTinted) {
        ctx.save();
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pose.pelvis.x - 72 * facing, pose.pelvis.y + 66 + capeWave);
        ctx.lineTo(pose.pelvis.x - 52 * facing, pose.pelvis.y + 52 + capeWave2 * 0.5);
        ctx.lineTo(pose.pelvis.x - 58 * facing, pose.pelvis.y + 78 + capeWave2);
        ctx.lineTo(pose.pelvis.x - 30 * facing, pose.pelvis.y + 56 + capeWave * 0.4);
        ctx.lineTo(pose.pelvis.x - 34 * facing, pose.pelvis.y + 76 - capeWave * 0.6);
        ctx.stroke();
        ctx.restore();
      }
    }
    return;
  }

  // Yuki (ice), Sora (light), & Mei (venom): flowing rear split-tunic tail
  if (style === 'ice' || style === 'light' || style === 'venom') {
    const ck = opts.clothKey;
    if (ck && !opts.isLowGfx && !opts.isTinted) {
      const tunicTail = stepClothChain(
        `${ck}_tunic_back`,
        pose.pelvis.x - 9 * facing,
        pose.pelvis.y + 6,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 15.5,
          gravity: 255,
          windX: windX * 1.8,
          flutterAmp: 170,
          flutterFreq: 8.2,
          restDirY: 0.88,
        },
      );
      drawTaperedClothRibbon(ctx, tunicTail, 7.6, 2.4, fill);
    } else {
      const sway = Math.sin(elapsed * 6.4) * 4;
      ctx.beginPath();
      ctx.moveTo(pose.pelvis.x - 6.5 * facing, pose.pelvis.y + 3);
      ctx.quadraticCurveTo(
        pose.backKnee.x - 11 * facing,
        pose.backKnee.y - 4 + sway * 0.4,
        pose.backKnee.x - 14 * facing,
        pose.backKnee.y + 14 + sway,
      );
      ctx.lineTo(pose.backKnee.x - 3 * facing, pose.backKnee.y + 11 + sway * 0.6);
      ctx.lineTo(pose.pelvis.x + 1.5 * facing, pose.pelvis.y + 9);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/**
 * Draws realistic tailored martial-arts trousers hugging the thigh and blousing
 * slightly just below the knee where they tuck crisply into wrapped kyahan shin guards
 * (matching the iconic reference silhouette profile without ballooning).
 */
export function drawLegGarmentDrape(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  hip: Vec2,
  knee: Vec2,
  facing: 1 | -1,
  innerFoldColor: string | null,
  ankle?: Vec2,
): void {
  const dx = knee.x - hip.x;
  const dy = knee.y - hip.y;
  const len = Math.hypot(dx, dy) || 40;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;

  // Tailored trouser silhouette: fitted through hip, subtle organic fabric fold near knee
  const isHakama = style === 'ice' || style === 'light' || style === 'venom';
  const isHeavy = style === 'earth' || style === 'magma';
  const isSleek = style === 'wind' || style === 'venom';
  const topW = isHeavy ? 11.8 : isSleek ? 8.4 : isHakama ? 9.0 : 10.1;
  const midW = isHeavy ? 11.6 : isSleek ? 8.0 : isHakama ? 10.6 : 10.4;
  const kneeW = isHeavy ? 9.4 : isSleek ? 6.6 : isHakama ? 9.2 : 8.6;

  // Subtle fabric crease along back of thigh + slight blouse over upper shin wrap
  const midX = hip.x + dx * 0.54;
  const midY = hip.y + dy * 0.54;
  const hemX = knee.x + ux * (isHakama ? 8.5 : 5.5);
  const hemY = knee.y + uy * (isHakama ? 8.5 : 5.5);

  ctx.beginPath();
  ctx.moveTo(hip.x - nx * topW, hip.y - ny * topW);
  ctx.lineTo(hip.x + nx * topW, hip.y + ny * topW);
  ctx.bezierCurveTo(
    midX + nx * (midW * 1.04),
    midY + ny * (midW * 1.04),
    knee.x + nx * (kneeW * 1.08),
    knee.y + ny * (kneeW * 1.08),
    hemX + nx * (kneeW * 0.94),
    hemY + ny * (kneeW * 0.94),
  );
  // Crisp trouser tuck notch just below knee into wrapped shin guard
  ctx.lineTo(hemX - nx * (kneeW * 0.98), hemY - ny * (kneeW * 0.98));
  ctx.bezierCurveTo(
    knee.x - nx * (kneeW * 1.14),
    knee.y - ny * (kneeW * 1.14),
    midX - nx * (midW * 1.08),
    midY - ny * (midW * 1.08),
    hip.x - nx * topW,
    hip.y - ny * topW,
  );
  ctx.closePath();
  ctx.fill();

  // Upper-calf bloused trouser overhang tucked sharply into wrapped kyahan shin guard
  if (ankle) {
    const sdx = ankle.x - knee.x;
    const sdy = ankle.y - knee.y;
    const slen = Math.hypot(sdx, sdy) || 40;
    const snx = (-sdy / slen) * facing;
    const sny = (sdx / slen) * facing;
    const tuckT = isHakama ? 0.44 : isSleek ? 0.30 : 0.38;
    const tx = knee.x + sdx * tuckT;
    const ty = knee.y + sdy * tuckT;
    const blouseW = isHeavy ? 9.2 : isSleek ? 6.2 : isHakama ? 8.6 : 8.1;
    const wrapTopW = isHeavy ? 7.2 : isSleek ? 5.0 : 6.0;
    ctx.beginPath();
    ctx.moveTo(knee.x - snx * (kneeW * 0.94), knee.y - sny * (kneeW * 0.94));
    ctx.lineTo(knee.x + snx * (kneeW * 0.94), knee.y + sny * (kneeW * 0.94));
    ctx.quadraticCurveTo(
      knee.x + sdx * (tuckT * 0.72) + snx * (blouseW * 1.08),
      knee.y + sdy * (tuckT * 0.72) + sny * (blouseW * 1.08),
      tx + snx * wrapTopW,
      ty + sny * wrapTopW,
    );
    ctx.lineTo(tx - snx * wrapTopW, ty - sny * wrapTopW);
    ctx.quadraticCurveTo(
      knee.x + sdx * (tuckT * 0.72) - snx * (blouseW * 1.14),
      knee.y + sdy * (tuckT * 0.72) - sny * (blouseW * 1.14),
      knee.x - snx * (kneeW * 0.94),
      knee.y - sny * (kneeW * 0.94),
    );
    ctx.closePath();
    ctx.fill();
  }

  void innerFoldColor;
}

/**
 * Draws realistic hanging front waist-cloth panels (tare / sash flaps / kusazuri)
 * draping naturally between the thighs from the obi beltline — inspired directly by
 * classic backlit samurai silhouette art with subtle sway and zero internal lines.
 */
export function drawFrontWaistTare(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  pose: WorldPose,
  facing: 1 | -1,
  elapsed: number,
  fill: string,
): void {
  const px = pose.pelvis.x;
  const py = pose.pelvis.y + 3;
  // Blend hip angle mildly with thigh midpoint so panels drape between thighs naturally
  const midKneeX = (pose.frontKnee.x + pose.backKnee.x) * 0.5;
  const midKneeY = (pose.frontKnee.y + pose.backKnee.y) * 0.5;
  const kneeDx = midKneeX - px;
  const kneeDy = Math.max(24, midKneeY - py);
  const legSpread = Math.abs(pose.frontKnee.x - pose.backKnee.x);
  const swayA = Math.sin(elapsed * 3.1 + facing) * 2.2;
  const swayB = Math.sin(elapsed * 3.1 + 0.9 + facing) * 2.6;

  ctx.save();
  ctx.fillStyle = fill;

  if (style === 'fire') {
    // Kazan: iconic reference-style dual split hanging front samurai tare cloth flaps
    // Wider front-center flap + slightly narrower rear-adjacent flap with crisp narrow gap
    const lenA = Math.min(44, kneeDy * 0.94);
    const lenB = Math.min(41, kneeDy * 0.87);
    const drift = kneeDx * 0.24;

    // Front-most tare panel (slightly wider, straight-edged cloth fold with beveled hem)
    ctx.beginPath();
    ctx.moveTo(px + 2.0 * facing, py);
    ctx.lineTo(px + 13.5 * facing, py + 1.5);
    ctx.quadraticCurveTo(
      px + (12.8 + drift * 0.45) * facing + swayA * 0.4,
      py + lenA * 0.52,
      px + (11.6 + drift * 0.7 + legSpread * 0.04) * facing + swayA,
      py + lenA,
    );
    ctx.lineTo(px + (1.2 + drift * 0.5) * facing + swayA * 0.85, py + lenA - 2.6);
    ctx.quadraticCurveTo(
      px + (1.6 + drift * 0.25) * facing + swayA * 0.35,
      py + lenA * 0.5,
      px + 2.0 * facing,
      py,
    );
    ctx.closePath();
    ctx.fill();

    // Rear-adjacent tare panel separated by a crisp ~2px backlit daylight slit
    ctx.beginPath();
    ctx.moveTo(px - 8.6 * facing, py + 0.5);
    ctx.lineTo(px - 0.6 * facing, py);
    ctx.quadraticCurveTo(
      px + (-1.2 + drift * 0.22) * facing + swayB * 0.35,
      py + lenB * 0.52,
      px + (-1.6 + drift * 0.42) * facing + swayB * 0.85,
      py + lenB - 1.0,
    );
    ctx.lineTo(px + (-10.8 + drift * 0.3 - legSpread * 0.03) * facing + swayB, py + lenB - 4.0);
    ctx.quadraticCurveTo(
      px + (-9.8 + drift * 0.15) * facing + swayB * 0.4,
      py + lenB * 0.5,
      px - 8.6 * facing,
      py + 0.5,
    );
    ctx.closePath();
    ctx.fill();
  } else if (style === 'earth' || style === 'magma') {
    // Tetsu & Goro: rugged dual armored kusazuri tasset plates
    const len = Math.min(37, kneeDy * 0.80);
    for (let ti = 0; ti < 2; ti++) {
      const x0 = ti === 0 ? 1.5 : -11.8;
      const x1 = ti === 0 ? 13.2 : -1.2;
      const off = ti === 0 ? 1 : -1;
      const s = off === 1 ? swayA * 0.45 : swayB * 0.45;
      ctx.beginPath();
      ctx.moveTo(px + x0 * facing, py);
      ctx.lineTo(px + x1 * facing, py + 1);
      ctx.lineTo(px + (x1 + off * 2.2) * facing + s, py + len);
      ctx.lineTo(px + (x0 + off * 0.6) * facing + s, py + len - 2.5);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'water' || style === 'lightning' || style === 'wood') {
    // Kaito, Raiden & Ren: sleek twin tapered martial waist sash flaps
    const lenA = Math.min(42, kneeDy * 0.90);
    const lenB = Math.min(36, kneeDy * 0.78);
    ctx.beginPath();
    ctx.moveTo(px + 1.2 * facing, py);
    ctx.lineTo(px + 9.4 * facing, py + 1);
    ctx.quadraticCurveTo(
      px + 9.2 * facing + swayA * 0.5,
      py + lenA * 0.55,
      px + 7.2 * facing + swayA,
      py + lenA,
    );
    ctx.lineTo(px + 0.8 * facing + swayA * 0.8, py + lenA - 4.5);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(px - 8.2 * facing, py + 1);
    ctx.lineTo(px - 1.2 * facing, py);
    ctx.quadraticCurveTo(
      px - 2.2 * facing + swayB * 0.5,
      py + lenB * 0.55,
      px - 4.2 * facing + swayB,
      py + lenB,
    );
    ctx.lineTo(px - 9.2 * facing + swayB * 0.8, py + lenB - 4.0);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'ice' || style === 'light' || style === 'venom') {
    // Yuki, Sora & Mei: graceful center temple/shinobi front tunic panel
    const len = Math.min(43, kneeDy * 0.92);
    ctx.beginPath();
    ctx.moveTo(px - 5.2 * facing, py);
    ctx.lineTo(px + 6.8 * facing, py);
    ctx.quadraticCurveTo(
      px + 8.6 * facing + swayA * 0.45,
      py + len * 0.56,
      px + 6.2 * facing + swayA,
      py + len,
    );
    ctx.lineTo(px + 0.8 * facing + swayA * 0.9, py + len - 3.0);
    ctx.lineTo(px - 5.8 * facing + swayB * 0.85, py + len - 1.2);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'metal') {
    // Jin: crisp dual beveled samurai tassets
    const len = Math.min(40, kneeDy * 0.86);
    for (let ti = 0; ti < 2; ti++) {
      const x0 = ti === 0 ? 1.2 : -10.4;
      const x1 = ti === 0 ? 12.2 : -0.8;
      const off = ti === 0 ? 1 : -1;
      const s = off === 1 ? swayA * 0.6 : swayB * 0.6;
      ctx.beginPath();
      ctx.moveTo(px + x0 * facing, py);
      ctx.lineTo(px + x1 * facing, py + 1);
      ctx.lineTo(px + (x1 + off * 1.4) * facing + s, py + len);
      ctx.lineTo(px + (x0 + off * 0.4) * facing + s, py + len - 3.0);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'wind') {
    // Hayate: crisp tapered shinobi front sash tab
    const len = Math.min(31, kneeDy * 0.68);
    ctx.beginPath();
    ctx.moveTo(px - 3.6 * facing, py);
    ctx.lineTo(px + 6.2 * facing, py);
    ctx.lineTo(px + 2.8 * facing + swayA * 1.2, py + len);
    ctx.lineTo(px - 3.2 * facing + swayA, py + len - 5);
    ctx.closePath();
    ctx.fill();
  } else {
    // Sovereign Kurai: layered samurai kusazuri waist tassets with crimson-violet rim trim
    const len = Math.min(46, kneeDy * 1.0);
    for (let ti = 0; ti < 3; ti++) {
      const x0 = ti === 0 ? -10.5 : ti === 1 ? -2.0 : 4.5;
      const x1 = ti === 0 ? -2.0 : ti === 1 ? 5.0 : 11.2;
      const off = ti === 0 ? -1.2 : ti === 1 ? 0.2 : 1.4;
      const s = off > 0 ? swayA * 0.7 : swayB * 0.7;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(px + x0 * facing, py);
      ctx.lineTo(px + x1 * facing, py + 0.5);
      ctx.lineTo(px + (x1 + off * 1.3) * facing + s, py + len);
      ctx.lineTo(px + (x0 + off * 0.5) * facing + s, py + len - 2.5);
      ctx.closePath();
      ctx.fill();
      if (fill === '#070505') {
        ctx.strokeStyle = ti === 1 ? '#a855f7' : '#e11d48';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(px + (x0 + off * 0.5) * facing + s, py + len - 2.5);
        ctx.lineTo(px + (x1 + off * 1.3) * facing + s, py + len);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

/**
 * Kept as a clean no-op so fighter limbs render as crisp, solid ink silhouettes
 * without internal wireframe stripe lines.
 */
export function drawStrikerWrapBands(
  _ctx: CanvasRenderingContext2D,
  _a: Vec2,
  _b: Vec2,
  _rA: number,
  _rB: number,
  _foldColor: string,
): void {
  // Intentionally empty — pure solid obsidian silhouette
}

/**
 * Computes subtle volumetric squash-and-stretch (~±6%) around the fighter's ground root
 * for jump takeoffs, aerial flying kicks, heavy crouches, dive slams, and landings.
 */
export function computeVolumetricSquash(
  action: FighterAction,
  actionTime: number,
  actionDuration: number,
  isGrounded: boolean,
  vy: number,
  landingImpulse: number,
): {sx: number; sy: number} {
  let stretch = 0;

  if (!isGrounded) {
    // Upward leap or flying kick stretches vertically up to +6%
    if (action === 'kick_jump' || action === 'kick_wall_jump' || action === 'kick_backflip') {
      stretch = 0.055;
    } else if (vy < -140) {
      stretch = Math.min(0.06, Math.abs(vy) / 9500);
    } else if (vy > 220) {
      stretch = Math.min(0.045, vy / 11000);
    }
  } else {
    if (action === 'crouch') {
      stretch = -0.052;
    } else if (
      action === 'kick_sweep' ||
      action === 'kick_handstand_sweep'
    ) {
      const p = Math.min(1, actionTime / Math.max(0.01, actionDuration));
      stretch = -0.042 * Math.sin(p * Math.PI);
    } else if (action === 'attack_heavy') {
      const p = Math.min(1, actionTime / Math.max(0.01, actionDuration));
      // Brief compression on windup, extension on swing
      stretch = p < 0.35 ? -0.045 : p < 0.62 ? 0.032 : 0;
    }
    // Add smooth landing impact compression (~6% max)
    stretch -= landingImpulse * 0.062;
  }

  stretch = Math.max(-0.065, Math.min(0.065, stretch));
  return {
    sx: 1 - stretch * 0.78,
    sy: 1 + stretch,
  };
}
