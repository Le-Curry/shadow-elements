import type {WorldPose} from './animations';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  FIGHTER_SPECS,
  FLOOR_Y,
} from './constants';
import type {GraphicsSettings} from './graphicsSettings';
import {getDefaultWeatherForArena} from './mutators';
import {RAID_BOSS_SPECS} from './raid';
import {FIGHTER_ANATOMY} from './silhouetteAnatomy';
import type {
  ArenaStageId,
  ElementStyle,
  Fighter,
  GameState,
  KOFinisherCamState,
  StageWeatherPreset,
} from './types';

const MAX_CACHED_GRADS_PER_CTX = 256;
const linearGradientCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();
const radialGradientCache = new WeakMap<
  CanvasRenderingContext2D,
  Map<string, CanvasGradient>
>();

function getCtxGradMap(
  cache: WeakMap<CanvasRenderingContext2D, Map<string, CanvasGradient>>,
  ctx: CanvasRenderingContext2D,
): Map<string, CanvasGradient> {
  let map = cache.get(ctx);
  if (!map) {
    map = new Map<string, CanvasGradient>();
    cache.set(ctx, map);
  } else if (map.size >= MAX_CACHED_GRADS_PER_CTX) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  return map;
}

export function getCachedLinearGradient(
  ctx: CanvasRenderingContext2D,
  key: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  buildStops: (g: CanvasGradient) => void,
): CanvasGradient {
  const map = getCtxGradMap(linearGradientCache, ctx);
  let grad = map.get(key);
  if (!grad) {
    grad = ctx.createLinearGradient(x0, y0, x1, y1);
    buildStops(grad);
    map.set(key, grad);
  }
  return grad;
}

export function getCachedRadialGradient(
  ctx: CanvasRenderingContext2D,
  key: string,
  x0: number,
  y0: number,
  r0: number,
  x1: number,
  y1: number,
  r1: number,
  buildStops: (g: CanvasGradient) => void,
): CanvasGradient {
  const map = getCtxGradMap(radialGradientCache, ctx);
  let grad = map.get(key);
  if (!grad) {
    grad = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
    buildStops(grad);
    map.set(key, grad);
  }
  return grad;
}

export interface ArenaRimLightSpec {
  /** Unit-ish offset in px showing which side catches the primary light source */
  dx: number;
  dy: number;
  rimColor: string;
  rimAlpha: number;
  shaftColor: string;
  shaftAlpha: number;
  shaftAngle: number;
  floorSheenColor: string;
  floorReflectAlpha: number;
  vignetteColor: string;
}

export const ARENA_RIM_SPECS: Record<ArenaStageId, ArenaRimLightSpec> = {
  sunset: {
    dx: 0.4,
    dy: -2.0,
    rimColor: '#fef3c7',
    rimAlpha: 0.58,
    shaftColor: 'rgba(255, 240, 185, 0.09)',
    shaftAlpha: 1,
    shaftAngle: -0.24,
    floorSheenColor: 'rgba(255, 214, 128, 0.14)',
    floorReflectAlpha: 0.18,
    vignetteColor: 'rgba(24, 16, 6, 0.24)',
  },
  bamboo: {
    dx: 1.6,
    dy: -2.0,
    rimColor: '#ecfccb',
    rimAlpha: 0.62,
    shaftColor: 'rgba(236, 252, 203, 0.085)',
    shaftAlpha: 1,
    shaftAngle: 0.28,
    floorSheenColor: 'rgba(163, 230, 53, 0.14)',
    floorReflectAlpha: 0.22,
    vignetteColor: 'rgba(5, 20, 12, 0.26)',
  },
  forge: {
    dx: 0,
    dy: 1.8,
    rimColor: '#ff9c47',
    rimAlpha: 0.72,
    shaftColor: 'rgba(255, 118, 42, 0.09)',
    shaftAlpha: 1,
    shaftAngle: -0.14,
    floorSheenColor: 'rgba(255, 92, 24, 0.22)',
    floorReflectAlpha: 0.20,
    vignetteColor: 'rgba(28, 4, 3, 0.36)',
  },
  pagoda: {
    dx: -1.8,
    dy: -2.0,
    rimColor: '#e0f2fe',
    rimAlpha: 0.68,
    shaftColor: 'rgba(207, 250, 254, 0.075)',
    shaftAlpha: 1,
    shaftAngle: 0.22,
    floorSheenColor: 'rgba(165, 243, 252, 0.15)',
    floorReflectAlpha: 0.24,
    vignetteColor: 'rgba(6, 16, 24, 0.32)',
  },
  void_eclipse: {
    dx: 0,
    dy: -2.2,
    rimColor: '#fde68a',
    rimAlpha: 0.76,
    shaftColor: 'rgba(245, 158, 11, 0.08)',
    shaftAlpha: 1,
    shaftAngle: 0.08,
    floorSheenColor: 'rgba(217, 70, 239, 0.18)',
    floorReflectAlpha: 0.26,
    vignetteColor: 'rgba(12, 4, 22, 0.38)',
  },
};

// Offscreen static backdrop cache keyed by stage + time-of-day preset (1 fast drawImage blit per frame!)
const backdropCache = new Map<string, HTMLCanvasElement>();

function resolveEffectiveRimSpec(
  theme: ArenaStageId,
  weatherPreset?: StageWeatherPreset,
): ArenaRimLightSpec {
  const base = ARENA_RIM_SPECS[theme];
  if (!weatherPreset || weatherPreset === getDefaultWeatherForArena(theme)) {
    return base;
  }
  switch (weatherPreset) {
    case 'dawn':
      return {
        ...base,
        rimColor: '#fde68a',
        shaftColor: 'rgba(254, 240, 199, 0.095)',
        floorSheenColor: 'rgba(249, 168, 212, 0.16)',
        vignetteColor: 'rgba(38, 12, 24, 0.24)',
      };
    case 'sunset':
      return {
        ...base,
        rimColor: '#fdba74',
        shaftColor: 'rgba(251, 146, 60, 0.09)',
        floorSheenColor: 'rgba(251, 146, 60, 0.17)',
        vignetteColor: 'rgba(28, 10, 4, 0.28)',
      };
    case 'night':
      return {
        ...base,
        rimColor: '#bae6fd',
        shaftColor: 'rgba(147, 197, 253, 0.075)',
        floorSheenColor: 'rgba(96, 165, 250, 0.15)',
        vignetteColor: 'rgba(4, 10, 28, 0.36)',
      };
    case 'eclipse':
      return {
        ...base,
        rimColor: '#fda4af',
        shaftColor: 'rgba(244, 63, 94, 0.09)',
        floorSheenColor: 'rgba(225, 29, 72, 0.20)',
        vignetteColor: 'rgba(18, 2, 12, 0.42)',
      };
  }
}

export function getOrBuildStaticBackdropCache(
  theme: ArenaStageId,
  renderBaseFn: (
    octx: CanvasRenderingContext2D,
    elapsed: number,
    w: number,
    h: number,
    arena: ArenaStageId,
    weatherPreset?: StageWeatherPreset,
  ) => void,
  weatherPreset?: StageWeatherPreset,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const activeWeather = weatherPreset ?? getDefaultWeatherForArena(theme);
  const cacheKey = `${theme}:${activeWeather}`;
  const existing = backdropCache.get(cacheKey);
  if (existing) return existing;

  const off = document.createElement('canvas');
  off.width = ARENA_WIDTH;
  off.height = ARENA_HEIGHT;
  const octx = off.getContext('2d');
  if (!octx) return null;

  // Bake static stage backdrop at a scenic neutral timestamp
  renderBaseFn(octx, 2.4, ARENA_WIDTH, ARENA_HEIGHT, theme, activeWeather);
  backdropCache.set(cacheKey, off);
  return off;
}

/**
 * Draws the cached offscreen stage backdrop with optional smooth camera parallax,
 * then layers subtle volumetric light shafts & polished floor sheen (zero shadowBlur).
 */
export function drawCachedParallaxBackdrop(
  ctx: CanvasRenderingContext2D,
  theme: ArenaStageId,
  elapsed: number,
  cameraFocusX: number,
  gfx: GraphicsSettings,
  renderBaseFn: (
    octx: CanvasRenderingContext2D,
    elapsed: number,
    w: number,
    h: number,
    arena: ArenaStageId,
    weatherPreset?: StageWeatherPreset,
  ) => void,
  weatherPreset?: StageWeatherPreset,
): void {
  const activeWeather = weatherPreset ?? getDefaultWeatherForArena(theme);
  const cached = getOrBuildStaticBackdropCache(
    theme,
    renderBaseFn,
    activeWeather,
  );
  if (!cached) {
    renderBaseFn(ctx, elapsed, ARENA_WIDTH, ARENA_HEIGHT, theme, activeWeather);
    return;
  }

  const rim = resolveEffectiveRimSpec(theme, activeWeather);

  if (gfx.parallaxWeather) {
    // Subtle overscan (1.05x) allows smooth horizontal parallax without exposing canvas borders
    const shiftX = Math.max(
      -26,
      Math.min(26, (ARENA_WIDTH * 0.5 - cameraFocusX) * 0.065),
    );
    const padX = 32;
    const padY = 14;
    ctx.drawImage(
      cached,
      -padX + shiftX,
      -padY,
      ARENA_WIDTH + padX * 2,
      ARENA_HEIGHT + padY * 2,
    );

    // Volumetric warm/cool angled light shafts across midground
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const shimmer = 0.85 + Math.sin(elapsed * 0.9) * 0.15;
    const skew = rim.shaftAngle * FLOOR_Y;
    const shaftGrad = getCachedLinearGradient(
      ctx,
      `shaft:${theme}:${activeWeather}:${Math.round(skew)}`,
      0,
      0,
      skew,
      FLOOR_Y,
      (g) => {
        g.addColorStop(0, rim.shaftColor);
        g.addColorStop(0.65, rim.shaftColor);
        g.addColorStop(1, 'rgba(0,0,0,0)');
      },
    );
    ctx.fillStyle = shaftGrad;
    for (let i = 0; i < 3; i++) {
      const baseX = 280 + i * 360 + shiftX * 1.6 + Math.sin(elapsed * 0.4 + i) * 18;
      const topW = 68 + (i % 2) * 32;
      const botW = topW * 2.15;
      ctx.save();
      ctx.translate(baseX, 0);
      ctx.globalAlpha = Math.min(0.48, (i === 1 ? 0.42 : 0.28) * shimmer);
      ctx.beginPath();
      ctx.moveTo(-topW * 0.5, -10);
      ctx.lineTo(topW * 0.5, -10);
      ctx.lineTo(skew + botW * 0.5, FLOOR_Y + 8);
      ctx.lineTo(skew - botW * 0.5, FLOOR_Y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();
  } else {
    // Low preset / Parallax OFF: single lightning-fast 1:1 offscreen blit
    ctx.drawImage(cached, 0, 0);
  }

  // Grounded specular horizon floor sheen (only when Rim Lighting & Floor Reflections ON)
  if (gfx.rimLighting) {
    ctx.save();
    const fg = getCachedLinearGradient(
      ctx,
      `floorSheen:${theme}:${activeWeather}`,
      0,
      FLOOR_Y,
      0,
      ARENA_HEIGHT,
      (g) => {
        g.addColorStop(0, rim.floorSheenColor);
        g.addColorStop(0.38, 'rgba(0, 0, 0, 0)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
      },
    );
    ctx.fillStyle = fg;
    ctx.fillRect(0, FLOOR_Y, ARENA_WIDTH, ARENA_HEIGHT - FLOOR_Y);

    // Crisp horizon specular highlight thread along the dojo floor edge
    ctx.fillStyle = rim.rimColor;
    ctx.globalAlpha = 0.24;
    ctx.fillRect(0, FLOOR_Y - 1, ARENA_WIDTH, 1.8);
    ctx.restore();
  }
}

/**
 * Draws atmospheric foreground corner silhouettes (dojo eaves / overhanging bamboo / rocks)
 * moving faster with camera parallax for rich 2.5D depth.
 */
export function drawForegroundParallaxFraming(
  ctx: CanvasRenderingContext2D,
  theme: ArenaStageId,
  elapsed: number,
  cameraFocusX: number,
  weatherPreset?: StageWeatherPreset,
): void {
  const activeWeather = weatherPreset ?? getDefaultWeatherForArena(theme);
  const shift = (ARENA_WIDTH * 0.5 - cameraFocusX) * 0.16;
  const sway = Math.sin(elapsed * 1.4) * 5;
  ctx.save();
  ctx.fillStyle =
    activeWeather === 'eclipse' || theme === 'void_eclipse'
      ? 'rgba(10, 2, 12, 0.74)'
      : activeWeather === 'night' || theme === 'pagoda'
        ? 'rgba(6, 10, 24, 0.70)'
        : theme === 'bamboo'
          ? 'rgba(3, 12, 11, 0.68)'
          : 'rgba(10, 4, 6, 0.72)';

  // Left lower/upper corner silhouette accents
  ctx.beginPath();
  ctx.moveTo(-40 + shift, ARENA_HEIGHT + 10);
  ctx.lineTo(-40 + shift, ARENA_HEIGHT - 76);
  ctx.quadraticCurveTo(42 + shift, ARENA_HEIGHT - 44, 130 + shift, ARENA_HEIGHT + 10);
  ctx.closePath();
  ctx.fill();

  // Right lower corner silhouette accent
  ctx.beginPath();
  ctx.moveTo(ARENA_WIDTH + 40 + shift, ARENA_HEIGHT + 10);
  ctx.lineTo(ARENA_WIDTH + 40 + shift, ARENA_HEIGHT - 76);
  ctx.quadraticCurveTo(
    ARENA_WIDTH - 42 + shift,
    ARENA_HEIGHT - 44,
    ARENA_WIDTH - 130 + shift,
    ARENA_HEIGHT + 10,
  );
  ctx.closePath();
  ctx.fill();

  // Subtle overhanging upper-corner branch / roof beam silhouette
  if (theme === 'sunset' || theme === 'bamboo') {
    ctx.beginPath();
    ctx.moveTo(-30 + shift, -10);
    ctx.lineTo(148 + shift + sway, -10);
    ctx.quadraticCurveTo(68 + shift + sway * 0.5, 42, -30 + shift, 74);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(ARENA_WIDTH + 30 + shift, -10);
    ctx.lineTo(ARENA_WIDTH - 148 + shift - sway, -10);
    ctx.quadraticCurveTo(
      ARENA_WIDTH - 68 + shift - sway * 0.5,
      42,
      ARENA_WIDTH + 30 + shift,
      74,
    );
    ctx.closePath();
    ctx.fill();
  }

  // Subtle radial edge vignette for dramatic theater contrast
  const rim = resolveEffectiveRimSpec(theme, activeWeather);
  const vg = getCachedRadialGradient(
    ctx,
    `vignette:${theme}:${activeWeather}`,
    ARENA_WIDTH * 0.5,
    ARENA_HEIGHT * 0.48,
    ARENA_WIDTH * 0.34,
    ARENA_WIDTH * 0.5,
    ARENA_HEIGHT * 0.5,
    ARENA_WIDTH * 0.68,
    (g) => {
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, rim.vignetteColor);
    },
  );
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
  ctx.restore();
}

/**
 * Draws a crisp directional arena-tinted rim-light highlight along the fighter's silhouette
 * and etched elemental energy veins along their signature weapon(s). Zero shadowBlur.
 */
export function drawFighterDirectionalRim2D(
  ctx: CanvasRenderingContext2D,
  pose: WorldPose,
  style: ElementStyle,
  arena: ArenaStageId,
  facing: 1 | -1,
  isDisarmed: boolean,
  isAttackGlow: boolean,
  fighterScale = 1,
  rootX = pose.pelvis.x,
  rootY = FLOOR_Y,
): void {
  const rim = ARENA_RIM_SPECS[arena];
  const fSpec = FIGHTER_SPECS[style];
  const sx = (px: number) => rootX + (px - rootX) * fighterScale;
  const sy = (py: number) => rootY + (py - rootY) * fighterScale;

  const build = FIGHTER_ANATOMY[style];
  // Horizontal edge sign pointing toward the primary arena light source
  const lightDirX =
    rim.dx !== 0
      ? rim.dx > 0
        ? 1
        : -1
      : rootX < ARENA_WIDTH * 0.5
        ? 1
        : -1;
  const lightDirY = rim.dy > 0 ? 1 : -1;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pure solid-ink silhouette policy: directional rim light is rendered strictly as
  // an outer-perimeter offset pass behind the opaque #070505 body in renderer.ts.
  // Zero internal glowing weapon veins or overlapping body lines.
  void fSpec;
  void isDisarmed;
  void isAttackGlow;
  void facing;
  void build;
  void lightDirX;
  void lightDirY;
  void sx;
  void sy;
  ctx.restore();
}

/**
 * Draws a fast, grounded mirrored silhouette & weapon reflection on the polished dojo floor.
 * Clipped strictly below FLOOR_Y with zero offscreen allocations and zero shadowBlur.
 */
export function drawFighterFloorReflection2D(
  ctx: CanvasRenderingContext2D,
  pose: WorldPose,
  style: ElementStyle,
  arena: ArenaStageId,
  rootX: number,
  rootY: number,
  isDisarmed: boolean,
  fighterScale = 1,
): void {
  const heightAbove = Math.max(0, FLOOR_Y - rootY);
  if (heightAbove > 180) return;

  const rim = ARENA_RIM_SPECS[arena];
  const fade = Math.max(0, 1 - heightAbove / 180);
  const baseAlpha = rim.floorReflectAlpha * fade;
  if (baseAlpha < 0.02) return;

  const fSpec = FIGHTER_SPECS[style];
  const rx = (px: number) => rootX + (px - rootX) * fighterScale;
  // Mirror across FLOOR_Y with slight perspective vertical compression (0.58x)
  const ry = (py: number) => {
    const wy = rootY + (py - rootY) * fighterScale;
    return FLOOR_Y + (FLOOR_Y - wy) * 0.56 + 2;
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, FLOOR_Y, ARENA_WIDTH, ARENA_HEIGHT - FLOOR_Y);
  ctx.clip();

  ctx.lineCap = 'round';
  ctx.strokeStyle = '#070505';
  ctx.globalAlpha = baseAlpha;

  const limb = (
    a: {x: number; y: number},
    b: {x: number; y: number},
    w: number,
  ) => {
    ctx.lineWidth = w * fighterScale;
    ctx.beginPath();
    ctx.moveTo(rx(a.x), ry(a.y));
    ctx.lineTo(rx(b.x), ry(b.y));
    ctx.stroke();
  };

  const build = FIGHTER_ANATOMY[style];
  limb(pose.backHip, pose.backKnee, build.thighA * 1.35);
  limb(pose.backKnee, pose.backFoot, build.shinA * 1.25);
  limb(pose.frontHip, pose.frontKnee, build.thighA * 1.45);
  limb(pose.frontKnee, pose.frontFoot, build.shinA * 1.32);
  limb(pose.pelvis, pose.chest, build.shoulderW * 1.55);
  limb(pose.frontShoulder, pose.frontElbow, build.upperArmA * 1.3);
  limb(pose.frontElbow, pose.frontHand, build.forearmA * 1.25);

  if (!isDisarmed) {
    limb(pose.weaponBase, pose.weaponTip, 3.0);
  }
  void fSpec;
  ctx.restore();
}

/**
 * Upgraded Eclipse Raid Titan visual pass: glowing cracked obsidian armor fissures
 * and faceted hexagonal crystalline energy shield.
 */
export function drawRaidTitanCrackedArmor2D(
  ctx: CanvasRenderingContext2D,
  pose: WorldPose,
  f: Fighter,
  raid: NonNullable<GameState['raid']>,
  elapsed: number,
  alpha = 1,
): void {
  const rSpec = RAID_BOSS_SPECS[raid.bossId];
  const scale = f.scale ?? 1.35;
  const drawFx =
    f.prevX !== undefined && Math.abs(f.x - f.prevX) < 120
      ? f.prevX + (f.x - f.prevX) * alpha
      : f.x;
  const drawFy =
    f.prevY !== undefined && Math.abs(f.y - f.prevY) < 120
      ? f.prevY + (f.y - f.prevY) * alpha
      : f.y;
  const sx = (px: number) => drawFx + (px - drawFx) * scale;
  const sy = (py: number) => drawFy + (py - drawFy) * scale;
  const phaseBoost = 0.55 + (raid.phase - 1) * 0.22;
  const pulse = 0.72 + Math.sin(elapsed * (raid.staggerTimer > 0 ? 18 : 4.5)) * 0.28;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const px = sx(pose.pelvis.x);
  const py = sy(pose.pelvis.y);
  const cx = sx(pose.chest.x);
  const cy = sy(pose.chest.y);
  const hx = sx(pose.head.x);
  const hy = sy(pose.head.y);
  const mx = (px + cx) * 0.5;
  const my = (py + cy) * 0.5;
  const breatheY = Math.sin(elapsed * 2.2) * 2.8 * scale;
  const jawDrop = Math.max(0, Math.sin(elapsed * (raid.staggerTimer > 0 ? 12 : 2.6))) * 3.2 * scale;

  // 1. Multi-layered obsidian armor monolith plates & articulated crown/jaw per Titan
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#07040a';
  ctx.strokeStyle = rSpec.accentPrimary;
  ctx.lineWidth = 1.7;

  // Distinct layered shoulder pauldrons
  for (let shIdx = 0; shIdx < 2; shIdx++) {
    const isFront = shIdx === 1;
    const sh = isFront ? pose.frontShoulder : pose.backShoulder;
    const dir = (isFront ? 1 : -1) * f.facing;
    const shx = sx(sh.x);
    const shy = sy(sh.y) + breatheY;
    ctx.beginPath();
    if (raid.bossId === 'magma_colossus') {
      // Stepped volcanic furnace pauldrons with jagged chimney spikes
      ctx.moveTo(shx - 19 * scale * dir, shy + 6 * scale);
      ctx.lineTo(shx - 12 * scale * dir, shy - 21 * scale);
      ctx.lineTo(shx - 2 * scale * dir, shy - 14 * scale);
      ctx.lineTo(shx + 9 * scale * dir, shy - 24 * scale);
      ctx.lineTo(shx + 21 * scale * dir, shy + 4 * scale);
      ctx.lineTo(shx + 14 * scale * dir, shy + 12 * scale);
    } else if (raid.bossId === 'storm_leviathan') {
      // Swept aerodynamic tempest fin pauldrons
      ctx.moveTo(shx - 18 * scale * dir, shy + 5 * scale);
      ctx.quadraticCurveTo(shx - 8 * scale * dir, shy - 24 * scale, shx + 24 * scale * dir, shy - 16 * scale);
      ctx.lineTo(shx + 16 * scale * dir, shy - 4 * scale);
      ctx.lineTo(shx + 22 * scale * dir, shy + 6 * scale);
      ctx.lineTo(shx - 12 * scale * dir, shy + 10 * scale);
    } else {
      // Void Archon floating serrated eclipse shoulder crescents
      const floatOff = Math.sin(elapsed * 3.4 + (isFront ? 0 : 1.6)) * 4 * scale;
      ctx.moveTo(shx - 17 * scale * dir, shy + 2 * scale + floatOff);
      ctx.lineTo(shx - 6 * scale * dir, shy - 26 * scale + floatOff);
      ctx.lineTo(shx + 6 * scale * dir, shy - 12 * scale + floatOff);
      ctx.lineTo(shx + 19 * scale * dir, shy - 20 * scale + floatOff);
      ctx.lineTo(shx + 15 * scale * dir, shy + 9 * scale + floatOff);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.72 * pulse;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Articulated Titan head crest & armored jaw plate
  if (raid.bossId === 'magma_colossus') {
    // Horned obsidian helm + hinged molten lower jaw
    ctx.beginPath();
    ctx.moveTo(hx - 12 * scale * f.facing, hy - 8 * scale);
    ctx.lineTo(hx - 18 * scale * f.facing, hy - 26 * scale);
    ctx.lineTo(hx - 3 * scale * f.facing, hy - 15 * scale);
    ctx.lineTo(hx + 10 * scale * f.facing, hy - 24 * scale);
    ctx.lineTo(hx + 13 * scale * f.facing, hy - 6 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Articulated jaw
    ctx.beginPath();
    ctx.moveTo(hx + 2 * scale * f.facing, hy + 4 * scale + jawDrop);
    ctx.lineTo(hx + 15 * scale * f.facing, hy + 6 * scale + jawDrop);
    ctx.lineTo(hx + 11 * scale * f.facing, hy + 13 * scale + jawDrop);
    ctx.lineTo(hx - 2 * scale * f.facing, hy + 11 * scale + jawDrop);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rSpec.accentSecondary;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (raid.bossId === 'storm_leviathan') {
    // Sweeping serpent-crown crest fins
    ctx.beginPath();
    ctx.moveTo(hx - 10 * scale * f.facing, hy - 10 * scale);
    ctx.lineTo(hx - 28 * scale * f.facing, hy - 28 * scale);
    ctx.lineTo(hx - 12 * scale * f.facing, hy - 18 * scale);
    ctx.lineTo(hx - 24 * scale * f.facing, hy - 6 * scale);
    ctx.lineTo(hx + 6 * scale * f.facing, hy - 20 * scale);
    ctx.lineTo(hx + 12 * scale * f.facing, hy - 6 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Void Archon floating eclipse ring halo behind head + jagged crown spires
    ctx.save();
    ctx.strokeStyle = rSpec.accentSecondary;
    ctx.lineWidth = 2.0;
    ctx.globalAlpha = 0.62 * pulse;
    ctx.beginPath();
    ctx.ellipse(hx, hy - 4 * scale, 22 * scale, 22 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(hx - 12 * scale, hy - 10 * scale);
    ctx.lineTo(hx - 8 * scale, hy - 28 * scale);
    ctx.lineTo(hx, hy - 18 * scale);
    ctx.lineTo(hx + 8 * scale, hy - 28 * scale);
    ctx.lineTo(hx + 12 * scale, hy - 10 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // 2. Branching glowing armor fissure veins across chest, shoulders, forearms & thighs
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = raid.staggerTimer > 0 ? '#fef3c7' : rSpec.accentPrimary;
  ctx.globalAlpha = Math.min(0.68, 0.48 * phaseBoost * pulse);
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(cx - 12 * scale, cy + 3 * scale);
  ctx.lineTo(mx + 6 * scale, my - 5 * scale);
  ctx.lineTo(mx - 7 * scale, my + 9 * scale);
  ctx.lineTo(px + 2 * scale, py - 4 * scale);
  ctx.moveTo(mx + 6 * scale, my - 5 * scale);
  ctx.lineTo(sx(pose.frontShoulder.x), sy(pose.frontShoulder.y) + breatheY);
  ctx.lineTo(sx(pose.frontElbow.x), sy(pose.frontElbow.y));
  ctx.lineTo(sx(pose.frontHand.x), sy(pose.frontHand.y));
  ctx.moveTo(cx - 12 * scale, cy + 3 * scale);
  ctx.lineTo(sx(pose.backShoulder.x), sy(pose.backShoulder.y) + breatheY);
  ctx.lineTo(sx(pose.backElbow.x), sy(pose.backElbow.y));
  ctx.moveTo(px + 2 * scale, py - 4 * scale);
  ctx.lineTo(sx(pose.frontKnee.x), sy(pose.frontKnee.y));
  ctx.stroke();

  // Inner molten / electric / void core thread (subtle crisp highlight, never clips)
  ctx.strokeStyle = rSpec.accentSecondary;
  ctx.globalAlpha = Math.min(0.75, 0.62 * pulse);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Glowing Titan core rune diamond + articulated jaw glow vent
  ctx.fillStyle = rSpec.accentSecondary;
  ctx.globalAlpha = Math.min(0.88, 0.78 * pulse);
  ctx.beginPath();
  ctx.moveTo(cx, cy - 10.5 * scale);
  ctx.lineTo(cx + 8 * scale, cy);
  ctx.lineTo(cx, cy + 10.5 * scale);
  ctx.lineTo(cx - 8 * scale, cy);
  ctx.closePath();
  ctx.fill();

  if (raid.bossId === 'magma_colossus' && jawDrop > 0.6) {
    ctx.strokeStyle = '#fef08a';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(hx + 3 * scale * f.facing, hy + 4.5 * scale);
    ctx.lineTo(hx + 13 * scale * f.facing, hy + 5.5 * scale);
    ctx.stroke();
  }

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function drawCrystallineRaidShield2D(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  raid: NonNullable<GameState['raid']>,
  elapsed: number,
  alpha = 1,
): void {
  const rSpec = RAID_BOSS_SPECS[raid.bossId];
  const ratio = Math.max(0.08, raid.shield / Math.max(1, raid.maxShield));
  const sc = f.scale ?? 1.35;
  const rx = 64 * sc;
  const ry = 94 * sc;
  const drawFx =
    f.prevX !== undefined && Math.abs(f.x - f.prevX) < 120
      ? f.prevX + (f.x - f.prevX) * alpha
      : f.x;
  const drawFy =
    f.prevY !== undefined && Math.abs(f.y - f.prevY) < 120
      ? f.prevY + (f.y - f.prevY) * alpha
      : f.y;
  const cy = drawFy - ry * 0.92;
  const lowShield = ratio < 0.3;
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * (lowShield ? 16 : 6.2));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(drawFx, cy);

  // Faceted hexagonal crystalline shell
  const sides = 8;
  const rot = elapsed * 0.38;
  ctx.strokeStyle = lowShield ? '#fb7185' : rSpec.accentSecondary;
  ctx.globalAlpha = 0.22 + ratio * 0.28 + pulse * 0.12;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let i = 0; i <= sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    const vx = Math.cos(a) * rx;
    const vy = Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.stroke();

  // Translucent crystalline radial fill
  const qRx = Math.round(rx);
  const qRy = Math.round(ry);
  const sg = getCachedRadialGradient(
    ctx,
    `raidShield:${rSpec.accentPrimary}:${lowShield ? 1 : 0}:${qRx}:${qRy}`,
    0,
    0,
    qRx * 0.2,
    0,
    0,
    qRy,
    (g) => {
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.75, 'rgba(0,0,0,0)');
      g.addColorStop(1, lowShield ? 'rgba(244,63,94,0.22)' : `${rSpec.accentPrimary}33`);
    },
  );
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Bold shield HP progress arc
  ctx.strokeStyle = lowShield ? '#f43f5e' : rSpec.accentPrimary;
  ctx.globalAlpha = 0.45 + 0.25 * pulse;
  ctx.lineWidth = 4.0;
  ctx.beginPath();
  ctx.ellipse(
    drawFx,
    cy,
    rx * 1.06,
    ry * 1.06,
    0,
    -Math.PI * 0.5,
    -Math.PI * 0.5 + Math.PI * 2 * ratio,
  );
  ctx.stroke();

  // Counter-rotating dashed lattice inner ring
  ctx.strokeStyle = rSpec.accentSecondary;
  ctx.globalAlpha = 0.26 + 0.14 * (1 - pulse);
  ctx.lineWidth = 1.6;
  ctx.setLineDash([12, 9]);
  ctx.lineDashOffset = -elapsed * 46;
  ctx.beginPath();
  ctx.ellipse(drawFx, cy, rx * 0.86, ry * 0.86, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * High-contrast black-and-white / inverted ink-flash impact frames + elemental
 * color-grade pulse for Slow-Mo KO Finishers, Elemental Surges, and Surge Clashes.
 */
export function drawCinematicKOAndSurgeFlash2D(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  alpha = 1,
): void {
  // 1. Slow-Mo KO Finisher clamped impact flash (decays cleanly via realDt flashTimer, never clips to white)
  const kc: KOFinisherCamState | null = state.koFinisherCam;
  if (kc && kc.flashTimer > 0) {
    const f = Math.max(0, Math.min(1, kc.flashTimer / Math.max(0.01, kc.isSurgeKO ? 0.28 : 0.18)));
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    if (f > 0.62) {
      ctx.fillStyle = kc.accent;
      ctx.globalAlpha = Math.min(0.24, (f - 0.5) * 0.45);
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    } else if (f > 0.15) {
      ctx.fillStyle = kc.accent;
      ctx.globalAlpha = Math.min(0.16, f * 0.22);
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // 2. Super-Freeze opening ink-flash & elemental color-grade pulse (clamped, no solid white blowout)
  if (state.superFreeze) {
    const sf = state.superFreeze;
    const sfElapsed =
      sf.prevElapsed !== undefined && sf.elapsed >= sf.prevElapsed
        ? sf.prevElapsed + (sf.elapsed - sf.prevElapsed) * alpha
        : sf.elapsed;
    const fSpec = FIGHTER_SPECS[sf.style];
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    if (sfElapsed < 0.065) {
      ctx.fillStyle = fSpec.accentSecondary;
      ctx.globalAlpha = Math.min(0.22, (1 - sfElapsed / 0.065) * 0.22);
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    } else if (sfElapsed < 0.16) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = fSpec.accentPrimary;
      ctx.globalAlpha = Math.max(0, Math.min(0.14, (1 - (sfElapsed - 0.065) / 0.095) * 0.14));
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // 3. Ult-vs-Ult Surge Clash energetic edge pulse & clash tap flash
  if (state.surgeClash && !state.surgeClash.resolved) {
    const sc = state.surgeClash;
    ctx.save();
    if (sc.pulseTimer > 0.08) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#fef3c7';
      ctx.globalAlpha = Math.min(0.12, sc.pulseTimer * 0.55);
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

/**
 * Dramatic vertical elemental magic energy pillar & ground-impact shockwave
 * rendered during Elemental Surges, Super-Freeze, and peak Signature Combo Skills.
 * Uses pure additive gradients & crisp strokes (zero ctx.shadowBlur).
 */
export function drawMagicEnergyPillar2D(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  elapsed: number,
  alpha = 1,
): void {
  const drawBeam = (
    x: number,
    floorY: number,
    primary: string,
    secondary: string,
    rawIntensity: number,
    widthScale = 1,
  ) => {
    const intensity = Math.max(0, Math.min(0.68, rawIntensity));
    if (intensity <= 0.02) return;
    const beamHalfW = (54 + Math.sin(elapsed * 34) * 8) * widthScale;
    const qBeamHalfW = Math.max(8, Math.round(beamHalfW / 4) * 4);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, 0);

    // Outer elemental aura column
    const outerGrad = getCachedLinearGradient(
      ctx,
      `pillarOuter:${primary}:${secondary}:${qBeamHalfW}`,
      -qBeamHalfW * 2.1,
      0,
      qBeamHalfW * 2.1,
      0,
      (g) => {
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.28, primary);
        g.addColorStop(0.5, secondary);
        g.addColorStop(0.72, primary);
        g.addColorStop(1, 'rgba(0,0,0,0)');
      },
    );
    ctx.globalAlpha = intensity * 0.34;
    ctx.fillStyle = outerGrad;
    ctx.fillRect(-beamHalfW * 2.1, -40, beamHalfW * 4.2, floorY + 52);

    // Soft-clamped inner core beam (never clips to solid white block)
    const coreHalfW = beamHalfW * 0.38;
    const qCoreHalfW = Math.max(4, Math.round(qBeamHalfW * 0.38));
    const coreGrad = getCachedLinearGradient(
      ctx,
      `pillarCore:${secondary}:${qCoreHalfW}`,
      -qCoreHalfW,
      0,
      qCoreHalfW,
      0,
      (g) => {
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.35, secondary);
        g.addColorStop(0.5, 'rgba(255,255,255,0.82)');
        g.addColorStop(0.65, secondary);
        g.addColorStop(1, 'rgba(255,255,255,0)');
      },
    );
    ctx.globalAlpha = intensity * 0.52;
    ctx.fillStyle = coreGrad;
    ctx.fillRect(-coreHalfW, -40, coreHalfW * 2, floorY + 46);

    // Jagged inner lightning filament coursing vertically through the pillar
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.0;
    ctx.globalAlpha = intensity * 0.58;
    ctx.beginPath();
    const segs = 9;
    for (let i = 0; i <= segs; i++) {
      const sy = -20 + (i / segs) * (floorY + 24);
      const jitter =
        i === 0 || i === segs
          ? 0
          : Math.sin(elapsed * 42 + i * 2.9 + x * 0.05) * (beamHalfW * 0.48);
      if (i === 0) ctx.moveTo(jitter, sy);
      else ctx.lineTo(jitter, sy);
    }
    ctx.stroke();

    // Ground impact radial burst & expanding shockwave dome
    const burstR = (88 + (1 - intensity) * 48) * widthScale;
    const qBurstR = Math.max(12, Math.round(burstR / 4) * 4);
    const burstGrad = getCachedRadialGradient(
      ctx,
      `pillarBurst:${primary}:${secondary}:${Math.round(floorY)}:${qBurstR}`,
      0,
      floorY - 6,
      4,
      0,
      floorY - 6,
      qBurstR,
      (g) => {
        g.addColorStop(0, 'rgba(255,255,255,0.78)');
        g.addColorStop(0.32, secondary);
        g.addColorStop(0.68, primary);
        g.addColorStop(1, 'rgba(0,0,0,0)');
      },
    );
    ctx.globalAlpha = intensity * 0.48;
    ctx.fillStyle = burstGrad;
    ctx.beginPath();
    ctx.arc(0, floorY - 6, burstR, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    // Crisp horizontal shockwave ellipse ring on the arena floor
    ctx.strokeStyle = secondary;
    ctx.lineWidth = Math.max(1, 2.8 * intensity);
    ctx.globalAlpha = intensity * 0.6;
    ctx.beginPath();
    ctx.ellipse(0, floorY, burstR * 1.18, 16 * widthScale, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  // Super-Freeze dramatic beam erupting around the casting fighter
  if (state.superFreeze) {
    const sf = state.superFreeze;
    const sfElapsed =
      sf.prevElapsed !== undefined && sf.elapsed >= sf.prevElapsed
        ? sf.prevElapsed + (sf.elapsed - sf.prevElapsed) * alpha
        : sf.elapsed;
    const caster = sf.actorId === 'p1' ? state.p1 : state.p2;
    const spec = FIGHTER_SPECS[sf.style];
    const progress = sfElapsed / Math.max(0.01, sf.duration);
    const intensity = Math.sin(Math.min(1, progress) * Math.PI) * 0.68;
    drawBeam(caster.x, FLOOR_Y, spec.accentPrimary, spec.accentSecondary, intensity, 1.15);
  }

  // Active Elemental Surge or peak Signature Skill pillars
  for (let fi = 0; fi < 2; fi++) {
    const f = fi === 0 ? state.p1 : state.p2;
    const spec = FIGHTER_SPECS[f.style];
    const fx =
      f.prevX !== undefined && Math.abs(f.x - f.prevX) < 120
        ? f.prevX + (f.x - f.prevX) * alpha
        : f.x;
    const fActionTime =
      f.prevAction === f.action &&
      f.prevActionTime !== undefined &&
      f.actionTime >= f.prevActionTime
        ? f.prevActionTime + (f.actionTime - f.prevActionTime) * alpha
        : f.actionTime;
    if (f.action === 'surge') {
      const p = fActionTime / Math.max(0.01, f.actionDuration);
      if (p > 0.14 && p < 0.72) {
        const bell = Math.sin(((p - 0.14) / 0.58) * Math.PI);
        drawBeam(
          fx + f.facing * 24,
          FLOOR_Y,
          spec.accentPrimary,
          spec.accentSecondary,
          bell * 0.72,
          0.95,
        );
      }
    } else if (f.activeSkillSlot === 3) {
      const p = fActionTime / Math.max(0.01, f.actionDuration);
      if (p > 0.22 && p < 0.54) {
        const bell = Math.sin(((p - 0.22) / 0.32) * Math.PI);
        drawBeam(
          fx + f.facing * 42,
          FLOOR_Y,
          spec.accentPrimary,
          spec.accentSecondary,
          bell * 0.45,
          0.62,
        );
      }
    }
  }
}

