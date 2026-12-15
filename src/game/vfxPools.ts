import type {
  Afterimage,
  AttackVariant,
  DroppedWeapon,
  ElementStyle,
  FighterAction,
  FloatingText,
  FloorMark,
  FloorMarkKind,
  GrappleDir,
  GrapplePhase,
  MistZone,
  Particle,
  Shockwave,
  ShockwaveKind,
  TelegraphedHazard,
  TrailPoint,
  WeaponVariantId,
} from './types';

export const MAX_FLOOR_MARKS = 12;

export interface VfxObjectPools {
  particles: Particle[];
  floatingTexts: FloatingText[];
  afterimages: Afterimage[];
  shockwaves: Shockwave[];
  mistZones: MistZone[];
  floorMarks: FloorMark[];
  droppedWeapons: DroppedWeapon[];
  hazards: TelegraphedHazard[];
  trails: TrailPoint[];
}

function createParticleSlot(): Particle {
  return {
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    size: 2,
    color: '#ffffff',
    alpha: 1,
    life: 0,
    maxLife: 0.1,
    gravity: 0,
    kind: 'spark',
  };
}

function createFloatingTextSlot(): FloatingText {
  return {
    id: 0,
    x: 0,
    prevX: 0,
    y: 0,
    prevY: 0,
    vx: 0,
    vy: -72,
    lane: 3,
    text: '',
    color: '#ffffff',
    scale: 1,
    life: 0,
    maxLife: 0.78,
  };
}

function createAfterimageSlot(): Afterimage {
  return {
    x: 0,
    y: 0,
    facing: 1,
    style: 'fire',
    action: 'idle',
    actionTime: 0,
    comboStep: 1,
    attackVariant: undefined,
    grappleDir: undefined,
    grapplePhase: undefined,
    alpha: 0,
  };
}

function createShockwaveSlot(): Shockwave {
  return {
    id: 0,
    kind: 'seismic',
    ownerId: 'p1',
    style: 'fire',
    projectileStyle: undefined,
    originX: 0,
    x: 0,
    prevX: 0,
    y: 0,
    vx: 0,
    width: 0,
    height: 0,
    damage: 0,
    knockback: 0,
    stunDuration: 0,
    life: 0,
    maxLife: 0.1,
    hasHit: false,
    hitsRemaining: 1,
    hitCooldown: 0,
    boomerang: undefined,
    boomerangReturned: undefined,
    maxRange: undefined,
  };
}

function createMistZoneSlot(): MistZone {
  return {
    id: 0,
    ownerId: 'p1',
    x: 0,
    y: 0,
    radius: 80,
    life: 0,
    maxLife: 1,
    kind: undefined,
    style: undefined,
    damagePerTick: undefined,
    tickTimer: undefined,
  };
}

function createDroppedWeaponSlot(): DroppedWeapon {
  return {
    id: 0,
    style: 'fire',
    weaponStyle: undefined,
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    prevAngle: 0,
    vAngle: 0,
    facing: 1,
    life: 0,
    maxLife: 6,
    bounces: 0,
  };
}

function createHazardSlot(): TelegraphedHazard {
  return {
    id: 0,
    kind: 'magma_fissure',
    owner: 'stage',
    x: 0,
    width: 90,
    timer: 0,
    telegraphDuration: 1.2,
    eruptDuration: 0.45,
    erupted: false,
    hitP1: false,
    hitP2: false,
    accent: '#fb923c',
  };
}

function createFloorMarkSlot(): FloorMark {
  return {
    id: 0,
    kind: 'scorch',
    x: 0,
    y: 0,
    radius: 36,
    angle: 0,
    alpha: 0,
    life: 0,
    maxLife: 5,
    color: '#070505',
    accent: '#fb923c',
  };
}

function createTrailPointSlot(): TrailPoint {
  return {
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    alpha: 0,
  };
}

export function createVfxObjectPools(): VfxObjectPools {
  const particles: Particle[] = new Array(140);
  for (let i = 0; i < particles.length; i++) particles[i] = createParticleSlot();

  const floatingTexts: FloatingText[] = new Array(28);
  for (let i = 0; i < floatingTexts.length; i++) floatingTexts[i] = createFloatingTextSlot();

  const afterimages: Afterimage[] = new Array(24);
  for (let i = 0; i < afterimages.length; i++) afterimages[i] = createAfterimageSlot();

  const shockwaves: Shockwave[] = new Array(24);
  for (let i = 0; i < shockwaves.length; i++) shockwaves[i] = createShockwaveSlot();

  const mistZones: MistZone[] = new Array(12);
  for (let i = 0; i < mistZones.length; i++) mistZones[i] = createMistZoneSlot();

  const floorMarks: FloorMark[] = new Array(MAX_FLOOR_MARKS);
  for (let i = 0; i < floorMarks.length; i++) floorMarks[i] = createFloorMarkSlot();

  const droppedWeapons: DroppedWeapon[] = new Array(12);
  for (let i = 0; i < droppedWeapons.length; i++) droppedWeapons[i] = createDroppedWeaponSlot();

  const hazards: TelegraphedHazard[] = new Array(16);
  for (let i = 0; i < hazards.length; i++) hazards[i] = createHazardSlot();

  const trails: TrailPoint[] = new Array(96);
  for (let i = 0; i < trails.length; i++) trails[i] = createTrailPointSlot();

  return {
    particles,
    floatingTexts,
    afterimages,
    shockwaves,
    mistZones,
    floorMarks,
    droppedWeapons,
    hazards,
    trails,
  };
}

let fallbackPools: VfxObjectPools | null = null;
export function getFallbackVfxPools(): VfxObjectPools {
  if (!fallbackPools) {
    fallbackPools = createVfxObjectPools();
  }
  return fallbackPools;
}

export function clearPooledList<T>(active: T[], pool: T[], maxPoolSize: number) {
  for (let i = 0; i < active.length; i++) {
    if (pool.length < maxPoolSize) {
      pool.push(active[i]);
    }
  }
  active.length = 0;
}

export function acquireParticle(
  pools: VfxObjectPools,
  x: number,
  y: number,
  vx: number,
  vy: number,
  size: number,
  color: string,
  alpha: number,
  life: number,
  maxLife: number,
  gravity: number,
  kind: Particle['kind'],
): Particle {
  const p = pools.particles.pop() ?? createParticleSlot();
  p.x = x;
  p.y = y;
  p.prevX = x;
  p.prevY = y;
  p.vx = vx;
  p.vy = vy;
  p.size = size;
  p.color = color;
  p.alpha = alpha;
  p.life = life;
  p.maxLife = maxLife;
  p.gravity = gravity;
  p.kind = kind;
  return p;
}

export function releaseParticle(pools: VfxObjectPools, p: Particle) {
  if (pools.particles.length < 180) {
    pools.particles.push(p);
  }
}

export function acquireFloatingText(
  pools: VfxObjectPools,
  id: number,
  x: number,
  y: number,
  vy: number,
  text: string,
  color: string,
  scale: number,
  life: number,
  maxLife: number,
  vx = 0,
  lane: 1 | 2 | 3 = 3,
): FloatingText {
  const ft = pools.floatingTexts.pop() ?? createFloatingTextSlot();
  ft.id = id;
  ft.x = x;
  ft.prevX = x;
  ft.y = y;
  ft.prevY = y;
  ft.vx = vx;
  ft.vy = vy;
  ft.lane = lane;
  ft.text = text;
  ft.color = color;
  ft.scale = scale;
  ft.life = life;
  ft.maxLife = maxLife;
  return ft;
}

export function releaseFloatingText(pools: VfxObjectPools, ft: FloatingText) {
  if (pools.floatingTexts.length < 40) {
    pools.floatingTexts.push(ft);
  }
}

export function acquireAfterimage(
  pools: VfxObjectPools,
  x: number,
  y: number,
  facing: 1 | -1,
  style: ElementStyle,
  action: FighterAction,
  actionTime: number,
  comboStep: 1 | 2 | 3,
  alpha: number,
  attackVariant?: AttackVariant,
  grappleDir?: GrappleDir,
  grapplePhase?: GrapplePhase,
): Afterimage {
  const img = pools.afterimages.pop() ?? createAfterimageSlot();
  img.x = x;
  img.y = y;
  img.facing = facing;
  img.style = style;
  img.action = action;
  img.actionTime = actionTime;
  img.comboStep = comboStep;
  img.attackVariant = attackVariant;
  img.grappleDir = grappleDir;
  img.grapplePhase = grapplePhase;
  img.alpha = alpha;
  return img;
}

export function releaseAfterimage(pools: VfxObjectPools, img: Afterimage) {
  if (pools.afterimages.length < 32) {
    pools.afterimages.push(img);
  }
}

export function acquireShockwave(
  pools: VfxObjectPools,
  id: number,
  kind: ShockwaveKind,
  ownerId: 'p1' | 'p2',
  style: ElementStyle,
  originX: number,
  x: number,
  y: number,
  vx: number,
  width: number,
  height: number,
  damage: number,
  knockback: number,
  stunDuration: number,
  life: number,
  maxLife: number,
  hasHit = false,
  hitsRemaining = 1,
  hitCooldown = 0,
  projectileStyle?: ElementStyle,
  boomerang?: boolean,
  boomerangReturned?: boolean,
  maxRange?: number,
): Shockwave {
  const sw = pools.shockwaves.pop() ?? createShockwaveSlot();
  sw.id = id;
  sw.kind = kind;
  sw.ownerId = ownerId;
  sw.style = style;
  sw.projectileStyle = projectileStyle;
  sw.originX = originX;
  sw.x = x;
  sw.prevX = x;
  sw.y = y;
  sw.vx = vx;
  sw.width = width;
  sw.height = height;
  sw.damage = damage;
  sw.knockback = knockback;
  sw.stunDuration = stunDuration;
  sw.life = life;
  sw.maxLife = maxLife;
  sw.hasHit = hasHit;
  sw.hitsRemaining = hitsRemaining;
  sw.hitCooldown = hitCooldown;
  sw.boomerang = boomerang;
  sw.boomerangReturned = boomerangReturned;
  sw.maxRange = maxRange;
  return sw;
}

export function releaseShockwave(pools: VfxObjectPools, sw: Shockwave) {
  if (pools.shockwaves.length < 32) {
    pools.shockwaves.push(sw);
  }
}

export function acquireMistZone(
  pools: VfxObjectPools,
  id: number,
  ownerId: 'p1' | 'p2',
  x: number,
  y: number,
  radius: number,
  life: number,
  maxLife: number,
  kind?: MistZone['kind'],
  style?: ElementStyle,
  damagePerTick?: number,
  tickTimer?: number,
): MistZone {
  const mz = pools.mistZones.pop() ?? createMistZoneSlot();
  mz.id = id;
  mz.ownerId = ownerId;
  mz.x = x;
  mz.y = y;
  mz.radius = radius;
  mz.life = life;
  mz.maxLife = maxLife;
  mz.kind = kind;
  mz.style = style;
  mz.damagePerTick = damagePerTick;
  mz.tickTimer = tickTimer;
  return mz;
}

export function releaseMistZone(pools: VfxObjectPools, mz: MistZone) {
  if (pools.mistZones.length < 20) {
    pools.mistZones.push(mz);
  }
}

export function acquireDroppedWeapon(
  pools: VfxObjectPools,
  id: number,
  style: ElementStyle,
  x: number,
  y: number,
  vx: number,
  vy: number,
  angle: number,
  vAngle: number,
  facing: 1 | -1,
  life: number,
  maxLife: number,
  bounces: number,
  weaponStyle?: WeaponVariantId,
): DroppedWeapon {
  const dw = pools.droppedWeapons.pop() ?? createDroppedWeaponSlot();
  dw.id = id;
  dw.style = style;
  dw.weaponStyle = weaponStyle;
  dw.x = x;
  dw.y = y;
  dw.prevX = x;
  dw.prevY = y;
  dw.vx = vx;
  dw.vy = vy;
  dw.angle = angle;
  dw.prevAngle = angle;
  dw.vAngle = vAngle;
  dw.facing = facing;
  dw.life = life;
  dw.maxLife = maxLife;
  dw.bounces = bounces;
  return dw;
}

export function releaseDroppedWeapon(pools: VfxObjectPools, dw: DroppedWeapon) {
  if (pools.droppedWeapons.length < 16) {
    pools.droppedWeapons.push(dw);
  }
}

export function acquireHazard(
  pools: VfxObjectPools,
  id: number,
  kind: TelegraphedHazard['kind'],
  owner: TelegraphedHazard['owner'],
  x: number,
  width: number,
  timer: number,
  telegraphDuration: number,
  eruptDuration: number,
  erupted: boolean,
  hitP1: boolean,
  hitP2: boolean,
  accent: string,
): TelegraphedHazard {
  const h = pools.hazards.pop() ?? createHazardSlot();
  h.id = id;
  h.kind = kind;
  h.owner = owner;
  h.x = x;
  h.width = width;
  h.timer = timer;
  h.telegraphDuration = telegraphDuration;
  h.eruptDuration = eruptDuration;
  h.erupted = erupted;
  h.hitP1 = hitP1;
  h.hitP2 = hitP2;
  h.accent = accent;
  return h;
}

export function releaseHazard(pools: VfxObjectPools, h: TelegraphedHazard) {
  if (pools.hazards.length < 24) {
    pools.hazards.push(h);
  }
}

export function acquireTrailPoint(
  pools: VfxObjectPools,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  alpha: number,
): TrailPoint {
  const pt = pools.trails.pop() ?? createTrailPointSlot();
  pt.x1 = x1;
  pt.y1 = y1;
  pt.x2 = x2;
  pt.y2 = y2;
  pt.alpha = alpha;
  return pt;
}

export function releaseTrailPoint(pools: VfxObjectPools, pt: TrailPoint) {
  if (pools.trails.length < 128) {
    pools.trails.push(pt);
  }
}

export function acquireFloorMark(
  pools: VfxObjectPools,
  id: number,
  kind: FloorMarkKind,
  x: number,
  y: number,
  radius: number,
  angle: number,
  life: number,
  color: string,
  accent: string,
): FloorMark {
  const fm = pools.floorMarks.pop() ?? createFloorMarkSlot();
  fm.id = id;
  fm.kind = kind;
  fm.x = x;
  fm.y = y;
  fm.radius = radius;
  fm.angle = angle;
  fm.alpha = 1;
  fm.life = life;
  fm.maxLife = life;
  fm.color = color;
  fm.accent = accent;
  return fm;
}

export function releaseFloorMark(pools: VfxObjectPools, fm: FloorMark) {
  if (pools.floorMarks.length < MAX_FLOOR_MARKS + 4) {
    pools.floorMarks.push(fm);
  }
}
