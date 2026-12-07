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
    // Kage: tall, lean imposing Void Master with sleek jagged mantle
    shoulderW: 14.8,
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

  const midX = a.x + dx * bulgePos;
  const midY = a.y + dy * bulgePos;
  const rMid = rA + (rB - rA) * bulgePos;

  const endRB = rB + bracerFlare * 0.35;
  // Keep muscle curvature smoothly outward so silhouette limbs never pinch or invert
  const outPos = Math.max(0, Math.abs(bulgeFront) * 0.72);
  const outNeg = Math.max(0, Math.abs(bulgeBack) * 0.72);

  // Continuous, non-self-intersecting perimeter (zero knee/elbow crescent cutout gaps)
  ctx.beginPath();
  // Proximal cap: clockwise from (ang + PI/2) [+n] behind point a to (ang - PI/2) [-n]
  ctx.arc(a.x, a.y, rA, ang + Math.PI * 0.5, ang - Math.PI * 0.5, false);
  // Side (-n) from a to b
  ctx.quadraticCurveTo(
    midX - nx * (rMid + outNeg),
    midY - ny * (rMid + outNeg),
    b.x - nx * endRB,
    b.y - ny * endRB,
  );
  // Distal cap: clockwise from (ang - PI/2) [-n] around point b to (ang + PI/2) [+n]
  ctx.arc(b.x, b.y, endRB, ang - Math.PI * 0.5, ang + Math.PI * 0.5, false);
  // Side (+n) from b back to a
  ctx.quadraticCurveTo(
    midX + nx * (rMid + outPos),
    midY + ny * (rMid + outPos),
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
    // Armored bracer / gauntlet cuff ridge near wrist/ankle
    const cX = a.x + dx * 0.58;
    const cY = a.y + dy * 0.58;
    const cR = rA + (rB - rA) * 0.58 + bracerFlare;
    ctx.beginPath();
    ctx.moveTo(cX + nx * cR, cY + ny * cR);
    ctx.lineTo(b.x + nx * (rB + bracerFlare * 0.55), b.y + ny * (rB + bracerFlare * 0.55));
    ctx.lineTo(b.x - nx * (rB + bracerFlare * 0.55), b.y - ny * (rB + bracerFlare * 0.55));
    ctx.lineTo(cX - nx * cR, cY - ny * cR);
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
  // Slim rear ankle collar / heel
  ctx.moveTo(-4.4 * facing, -h * 0.48);
  ctx.quadraticCurveTo(-6.2 * facing, h * 0.35, -4.8 * facing, h * 0.68);
  // Flat sole with subtle arch
  ctx.lineTo(len * 0.28 * facing, h * 0.64);
  ctx.quadraticCurveTo(len * 0.58 * facing, h * 0.72, len * 0.90 * facing, h * 0.65);
  // Sleek tapered upturned tabi toe
  ctx.quadraticCurveTo(len * 1.06 * facing, h * 0.25, len * 0.76 * facing, -h * 0.14);
  // Instep curving smoothly back into slender ankle
  ctx.quadraticCurveTo(len * 0.30 * facing, -h * 0.45, 3.8 * facing, -h * 0.55);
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

  // 1. Solid overlapping neck column anchoring head naturally into upper chest (zero floating gap)
  const nw = build.neckW;
  const neckBaseX = pose.chest.x - ux * 9;
  const neckBaseY = pose.chest.y - uy * 9;
  const neckTopX = pose.head.x + ux * 7;
  const neckTopY = pose.head.y + uy * 7;
  ctx.beginPath();
  ctx.moveTo(neckBaseX - fx * nw * 1.42, neckBaseY - fy * nw * 1.42);
  ctx.lineTo(neckBaseX + fx * nw * 1.42, neckBaseY + fy * nw * 1.42);
  ctx.lineTo(neckTopX + fx * nw * 0.96, neckTopY + fy * nw * 0.96);
  ctx.lineTo(neckTopX - fx * nw * 0.96, neckTopY - fy * nw * 0.96);
  ctx.closePath();
  ctx.fill();

  // 2. Sculpted upper-chest -> ribcage -> tapered waist -> hip/pelvis block
  ctx.beginPath();
  // Trapezius shoulder ridge (back -> front)
  ctx.moveTo(pose.chest.x - fx * sw, pose.chest.y - fy * sw + 2);
  ctx.quadraticCurveTo(
    pose.chest.x + ux * 6.5,
    pose.chest.y + uy * 6.5,
    pose.chest.x + fx * sw,
    pose.chest.y + fy * sw + 2,
  );
  // Pectoral / front rib curve tapering to waist
  ctx.quadraticCurveTo(
    ribX + fx * cw * 1.08,
    ribY + fy * cw * 1.08,
    midX + fx * ww,
    midY + fy * ww,
  );
  // Waist flare into obi / hip crest
  ctx.quadraticCurveTo(
    pose.pelvis.x + fx * hw * 1.02,
    pose.pelvis.y + fy * hw * 1.02,
    hipBotX + fx * (hw * 1.06),
    hipBotY + fy * (hw * 1.06),
  );
  // Rounded pelvis hem
  ctx.quadraticCurveTo(
    hipBotX - ux * 3.5,
    hipBotY - uy * 3.5,
    hipBotX - fx * (hw * 1.06),
    hipBotY - fy * (hw * 1.06),
  );
  // Back hip into lumbar curve
  ctx.quadraticCurveTo(
    pose.pelvis.x - fx * hw * 1.02,
    pose.pelvis.y - fy * hw * 1.02,
    midX - fx * ww * 0.98,
    midY - fy * ww * 0.98,
  );
  // Lat sweep up to back shoulder
  ctx.quadraticCurveTo(
    ribX - fx * cw * 1.06,
    ribY - fy * cw * 1.06,
    pose.chest.x - fx * sw,
    pose.chest.y - fy * sw + 2,
  );
  ctx.closePath();
  ctx.fill();
  if (opts.showStroke) ctx.stroke();

  // 3. Form-fitting shoulder / collar silhouette accents
  if (build.garment === 'bruiser') {
    // Tetsu: sleek angled armored pauldrons preserving powerhouse shoulders without bloat
    for (const sh of [pose.backShoulder, pose.frontShoulder]) {
      const side = sh === pose.frontShoulder ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(sh.x - 9 * facing * side, sh.y + 3);
      ctx.quadraticCurveTo(sh.x, sh.y - 10.5, sh.x + 10.8 * facing * side, sh.y + 2);
      ctx.lineTo(sh.x + 8.6 * facing * side, sh.y + 7.5);
      ctx.quadraticCurveTo(sh.x, sh.y + 1.5, sh.x - 7.8 * facing * side, sh.y + 6.5);
      ctx.closePath();
      ctx.fill();
      if (opts.showStroke) ctx.stroke();
    }
  } else if (build.garment === 'ronin') {
    // Kazan: trim layered samurai sode shoulder plates
    for (const sh of [pose.backShoulder, pose.frontShoulder]) {
      ctx.beginPath();
      ctx.ellipse(sh.x, sh.y - 1.5, 7.8, 4.2, pose.torsoAngle * facing * 0.6, Math.PI, 0);
      ctx.lineTo(sh.x + 6.8, sh.y + 3.5);
      ctx.lineTo(sh.x - 6.8, sh.y + 3.5);
      ctx.closePath();
      ctx.fill();
    }
  } else if (build.garment === 'shinobi') {
    // Hayate: slim high-collared shinobi scarf wrap around neck/chin
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - fx * 8.2, pose.chest.y - fy * 8.2 + 2);
    ctx.lineTo(pose.head.x - fx * 6.5, pose.head.y - fy * 6.5 + 6);
    ctx.lineTo(pose.head.x + fx * 7.2, pose.head.y + fy * 7.2 + 5);
    ctx.lineTo(pose.chest.x + fx * 8.2, pose.chest.y + fy * 8.2 + 2);
    ctx.closePath();
    ctx.fill();
  } else if (build.garment === 'void_cloak') {
    // Kage: sleek spiked obsidian mantle blades flaring off shoulders
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - fx * (sw + 6.5), pose.chest.y - fy * (sw + 6.5) - 5.5);
    ctx.lineTo(pose.chest.x - fx * (sw * 0.35), pose.chest.y - 1.5);
    ctx.lineTo(pose.chest.x + fx * (sw * 0.35), pose.chest.y - 1.5);
    ctx.lineTo(pose.chest.x + fx * (sw + 6.0), pose.chest.y + fy * (sw + 6.0) - 5);
    ctx.lineTo(pose.chest.x + fx * sw, pose.chest.y + 6);
    ctx.lineTo(pose.chest.x - fx * sw, pose.chest.y + 6);
    ctx.closePath();
    ctx.fill();
  }

  // Solid obsidian silhouette — no internal X-ray chest seam lines
  void opts.innerFoldColor;
  void opts.accentColor;
  void opts.isTinted;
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
    const ck = opts.clothKey;
    if (ck && !opts.isLowGfx && !opts.isTinted) {
      // Dual 4-node Verlet void-cloak tails for dramatic billowing flow
      const tailOuter = stepClothChain(
        `${ck}_void_cloak_a`,
        pose.chest.x - 10 * facing,
        pose.chest.y + 2,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 26,
          gravity: 195,
          windX: windX * 2.1,
          flutterAmp: 230,
          flutterFreq: 7.4,
          restDirY: 0.72,
        },
      );
      const tailInner = stepClothChain(
        `${ck}_void_cloak_b`,
        pose.pelvis.x - 8 * facing,
        pose.pelvis.y + 4,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 21,
          gravity: 215,
          windX: windX * 1.9,
          flutterAmp: 250,
          flutterFreq: 8.8,
          phaseOffset: 1.5,
          restDirY: 0.85,
        },
      );
      drawTaperedClothRibbon(
        ctx,
        tailOuter,
        10.5,
        1.8,
        fill,
        'rgba(217, 70, 239, 0.35)',
        0.9,
      );
      drawTaperedClothRibbon(ctx, tailInner, 7.6, 1.4, fill);
    } else {
      const capeWave = Math.sin(elapsed * 6.5) * 8;
      const capeWave2 = Math.cos(elapsed * 8.2) * 10;
      ctx.beginPath();
      ctx.moveTo(pose.chest.x - 8 * facing, pose.chest.y - 4);
      ctx.quadraticCurveTo(
        pose.chest.x - 42 * facing,
        pose.chest.y + 18 + capeWave * 0.4,
        pose.pelvis.x - 66 * facing,
        pose.pelvis.y + 62 + capeWave,
      );
      ctx.lineTo(pose.pelvis.x - 48 * facing, pose.pelvis.y + 48 + capeWave2 * 0.5);
      ctx.lineTo(pose.pelvis.x - 54 * facing, pose.pelvis.y + 74 + capeWave2);
      ctx.lineTo(pose.pelvis.x - 28 * facing, pose.pelvis.y + 52 + capeWave * 0.4);
      ctx.lineTo(pose.pelvis.x - 32 * facing, pose.pelvis.y + 72 - capeWave * 0.6);
      ctx.quadraticCurveTo(
        pose.pelvis.x - 14 * facing,
        pose.pelvis.y + 24,
        pose.pelvis.x - 2 * facing,
        pose.pelvis.y + 8,
      );
      ctx.closePath();
      ctx.fill();
      if (opts.showStroke) ctx.stroke();
    }
    return;
  }

  // Yuki (ice) & Sora (light): flowing rear split-tunic tail
  if (style === 'ice' || style === 'light') {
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
      const edgeTint =
        style === 'ice' ? 'rgba(125, 211, 252, 0.35)' : 'rgba(254, 240, 138, 0.35)';
      drawTaperedClothRibbon(ctx, tunicTail, 7.5, 2.6, fill, edgeTint, 0.75);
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
 * Draws sleek, form-fitting hakama trousers / split-tunic panels that hug the
 * fighter's lean thigh contours cleanly without ballooning or puffy skirt flares.
 */
export function drawLegGarmentDrape(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  hip: Vec2,
  knee: Vec2,
  _facing: 1 | -1,
  innerFoldColor: string | null,
): void {
  if (style === 'ice' || style === 'light') {
    // Tailored, form-fitting hakama contour hugging lean thigh -> just below knee
    const dx = knee.x - hip.x;
    const dy = knee.y - hip.y;
    const len = Math.hypot(dx, dy) || 40;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const hemX = knee.x + ux * 6;
    const hemY = knee.y + uy * 6;

    ctx.beginPath();
    ctx.moveTo(hip.x - nx * 8.4, hip.y - ny * 8.4);
    ctx.lineTo(hip.x + nx * 8.4, hip.y + ny * 8.4);
    ctx.quadraticCurveTo(
      knee.x + nx * 10.4,
      knee.y + ny * 10.4,
      hemX + nx * 8.8,
      hemY + ny * 8.8,
    );
    ctx.lineTo(hemX - nx * 8.8, hemY - ny * 8.8);
    ctx.quadraticCurveTo(
      knee.x - nx * 10.4,
      knee.y - ny * 10.4,
      hip.x - nx * 8.4,
      hip.y - ny * 8.4,
    );
    ctx.closePath();
    ctx.fill();
    void innerFoldColor;
  } else if (style === 'fire') {
    // Kazan: trim, fitted ronin hip tasset hugging upper thigh without skirt flare
    const dx = knee.x - hip.x;
    const dy = knee.y - hip.y;
    const len = Math.hypot(dx, dy) || 40;
    const nx = -dy / len;
    const ny = dx / len;
    const endX = hip.x + dx * 0.44;
    const endY = hip.y + dy * 0.44;
    ctx.beginPath();
    ctx.moveTo(hip.x - nx * 9.0, hip.y - ny * 9.0);
    ctx.lineTo(hip.x + nx * 9.0, hip.y + ny * 9.0);
    ctx.lineTo(endX + nx * 9.8, endY + ny * 9.8);
    ctx.lineTo(endX - nx * 9.2, endY - ny * 9.2);
    ctx.closePath();
    ctx.fill();
  }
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
