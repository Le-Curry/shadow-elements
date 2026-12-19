import {solveWorldPose, Vec2, WorldPose} from './animations';
import {
  getColorblindAssist,
  getHighContrastOutlines,
  getHitPopupSize,
  getRimLightContrast,
} from './qolSettings';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  DIR_HEAVY_SPECS,
  DIR_LIGHT_SPECS,
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
  FLOOR_Y,
  GRAPPLE_SPECS,
  KICK_SPECS,
  SURGE_CALLOUTS,
  SWEEP_KNOCKDOWN_SPECS,
  THROW_SPECS,
  UNARMED_SPECS,
} from './constants';
import {
  getActiveHitbox,
  getHeadHurtbox,
  getHurtbox,
  getShockwaveRect,
} from './engine';
import {getTrailPalette} from './cosmetics';
import {
  computeOverheadTagAlpha,
  drawOverheadFighterTag2D,
  resolveControllerBadges,
} from './controllerTags';
import {
  drawTaperedClothRibbon,
  sampleLandingSquash,
  stepClothChain,
} from './clothPhysics';
import {
  getActiveGraphicsSettings,
  shouldRenderParticleIndex,
} from './graphicsSettings';
import {
  FIGHTER_ANATOMY,
  computeVolumetricSquash,
  drawFighterBackGarments,
  drawFighterLimbAccents,
  drawFrontWaistTare,
  drawHandSilhouette,
  drawLegGarmentDrape,
  drawSculptedHead,
  drawSculptedLimb,
  drawSculptedTorso,
  drawTabiBoot,
} from './silhouetteAnatomy';
import {
  ARENA_RIM_SPECS,
  drawCachedParallaxBackdrop,
  drawCinematicKOAndSurgeFlash2D,
  drawCrystallineRaidShield2D,
  drawFighterFloorReflection2D,
  drawForegroundParallaxFraming,
  drawMagicEnergyPillar2D,
  drawRaidTitanCrackedArmor2D,
  getCachedLinearGradient,
  getCachedRadialGradient,
} from './renderer2dFx';
import {drawPainterlyArenaBackdrop} from './painterlyArenas';
import {RAID_BOSS_SPECS} from './raid';
import {MovePreviewId} from './movelist';
import {getFighterComboSkill} from './skills';
import {
  ActiveAssistActor,
  ArenaStageId,
  AttackVariant,
  ElementStyle,
  Fighter,
  FighterAction,
  FighterCosmetics,
  FloorMark,
  GameState,
  GrappleDir,
  GrapplePhase,
  KOFinisherCamState,
  MatchMutatorId,
  RaidBossId,
  SkillSlot,
  StagePropsState,
  StageWeatherPreset,
  SuperFreezeState,
  SurgeClashState,
  TelegraphedHazard,
  TrailPoint,
  TrailStyleId,
  VoidStance,
  WeaponEnchantment,
  WeaponVariantId,
} from './types';

let activeFrameWindX = 0;

// Cached singleton offscreen canvases for 100% seam-free outer-perimeter silhouette halos
const SIL_SCRATCH_W = 520;
const SIL_SCRATCH_H = 360;
const SIL_SCRATCH_OX = 260;
const SIL_SCRATCH_OY = 290;
const SIL_SCRATCH_DPR = 2;

let silMaskCanvas: HTMLCanvasElement | null = null;
let silMaskCtx: CanvasRenderingContext2D | null = null;
let silRingCanvas: HTMLCanvasElement | null = null;
let silRingCtx: CanvasRenderingContext2D | null = null;

function ensureSilhouettePerimeterCanvases(): {
  maskCanvas: HTMLCanvasElement;
  maskCtx: CanvasRenderingContext2D;
  ringCanvas: HTMLCanvasElement;
  ringCtx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  if (!silMaskCanvas || !silMaskCtx) {
    silMaskCanvas = document.createElement('canvas');
    silMaskCanvas.width = SIL_SCRATCH_W * SIL_SCRATCH_DPR;
    silMaskCanvas.height = SIL_SCRATCH_H * SIL_SCRATCH_DPR;
    silMaskCtx = silMaskCanvas.getContext('2d');
  }
  if (!silRingCanvas || !silRingCtx) {
    silRingCanvas = document.createElement('canvas');
    silRingCanvas.width = SIL_SCRATCH_W * SIL_SCRATCH_DPR;
    silRingCanvas.height = SIL_SCRATCH_H * SIL_SCRATCH_DPR;
    silRingCtx = silRingCanvas.getContext('2d');
  }
  if (!silMaskCanvas || !silMaskCtx || !silRingCanvas || !silRingCtx) {
    return null;
  }
  return {
    maskCanvas: silMaskCanvas,
    maskCtx: silMaskCtx,
    ringCanvas: silRingCanvas,
    ringCtx: silRingCtx,
  };
}

function drawOuterPerimeterHalos(
  ctx: CanvasRenderingContext2D,
  ringCtx: CanvasRenderingContext2D,
  ringCanvas: HTMLCanvasElement,
  maskCanvas: HTMLCanvasElement,
  drawX: number,
  drawY: number,
  offsets: ReadonlyArray<readonly [number, number]>,
  color: string,
  alpha: number,
) {
  if (alpha <= 0.01) return;
  ringCtx.globalCompositeOperation = 'source-over';
  ringCtx.setTransform(SIL_SCRATCH_DPR, 0, 0, SIL_SCRATCH_DPR, 0, 0);
  ringCtx.clearRect(0, 0, SIL_SCRATCH_W, SIL_SCRATCH_H);

  for (let i = 0; i < offsets.length; i++) {
    const [dx, dy] = offsets[i];
    ringCtx.drawImage(maskCanvas, dx, dy, SIL_SCRATCH_W, SIL_SCRATCH_H);
  }

  ringCtx.globalCompositeOperation = 'source-in';
  ringCtx.fillStyle = color;
  ringCtx.fillRect(0, 0, SIL_SCRATCH_W, SIL_SCRATCH_H);

  // Strip 100% of interior silhouette overlap so zero outline pixels ever appear inside joints or faded bodies
  ringCtx.globalCompositeOperation = 'destination-out';
  ringCtx.drawImage(maskCanvas, 0, 0, SIL_SCRATCH_W, SIL_SCRATCH_H);
  ringCtx.globalCompositeOperation = 'source-over';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(
    ringCanvas,
    drawX - SIL_SCRATCH_OX,
    drawY - SIL_SCRATCH_OY,
    SIL_SCRATCH_W,
    SIL_SCRATCH_H,
  );
  ctx.restore();
}

interface WeatherParticleSeed {
  xFrac: number;
  yFrac: number;
  speedX: number;
  speedY: number;
  size: number;
  phase: number;
  tone: number;
}

// Pre-allocated deterministic weather pool (48 slots, zero per-frame allocations)
const WEATHER_PARTICLE_SEEDS: readonly WeatherParticleSeed[] = Array.from(
  {length: 48},
  (_, i) => ({
    xFrac: ((i * 0.6180339887) % 1),
    yFrac: ((i * 0.3819660113 + 0.17) % 1),
    speedX: 18 + (i % 5) * 9,
    speedY: 16 + (i % 4) * 8,
    size: 2.2 + (i % 4) * 0.8,
    phase: i * 1.37,
    tone: i % 3,
  }),
);

function drawStageWeatherParticles(
  ctx: CanvasRenderingContext2D,
  weather: StageWeatherPreset,
  elapsed: number,
  camParallaxX: number,
  windGustVx: number,
  particleDensity: number,
) {
  const count = Math.max(6, Math.round(28 * particleDensity));
  const limit = Math.min(WEATHER_PARTICLE_SEEDS.length, count);
  const windAdd = windGustVx * 0.48;
  ctx.save();

  if (weather === 'dawn') {
    // Temple Dawn: drifting pink sakura petals
    for (let i = 0; i < limit; i++) {
      const s = WEATHER_PARTICLE_SEEDS[i];
      const px =
        ((s.xFrac * (ARENA_WIDTH + 80) + elapsed * (s.speedX + windAdd) + camParallaxX * 1.35 + ARENA_WIDTH * 4) %
          (ARENA_WIDTH + 80)) -
        40;
      const py =
        ((s.yFrac * FLOOR_Y + elapsed * s.speedY) % (FLOOR_Y - 10)) +
        Math.sin(elapsed * 2.3 + s.phase) * 9;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(elapsed * (1.5 + s.tone * 0.45) + s.phase);
      ctx.fillStyle =
        s.tone === 0
          ? 'rgba(249, 168, 212, 0.72)'
          : s.tone === 1
            ? 'rgba(251, 207, 232, 0.68)'
            : 'rgba(244, 114, 182, 0.56)';
      ctx.beginPath();
      ctx.ellipse(0, 0, s.size * 1.55, s.size * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (weather === 'sunset') {
    // Golden Sunset: swirling autumn maple leaves
    for (let i = 0; i < limit; i++) {
      const s = WEATHER_PARTICLE_SEEDS[i];
      const px =
        ((s.xFrac * (ARENA_WIDTH + 80) + elapsed * (s.speedX * 1.15 + windAdd) + camParallaxX * 1.4 + ARENA_WIDTH * 4) %
          (ARENA_WIDTH + 80)) -
        40;
      const py =
        ((s.yFrac * FLOOR_Y + elapsed * (s.speedY * 0.92)) % (FLOOR_Y - 8)) +
        Math.cos(elapsed * 2.1 + s.phase) * 11;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(elapsed * (1.9 + s.tone * 0.5) + s.phase);
      ctx.fillStyle =
        s.tone === 0
          ? 'rgba(251, 146, 60, 0.72)'
          : s.tone === 1
            ? 'rgba(245, 158, 11, 0.68)'
            : 'rgba(239, 68, 68, 0.62)';
      const r = s.size * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.78, 0);
      ctx.lineTo(0, r * 1.1);
      ctx.lineTo(-r * 0.78, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (weather === 'night') {
    // Starlit Night: twinkling upper-sky stars + drifting pale-gold fireflies
    const starLim = Math.min(limit, 16);
    for (let i = 0; i < starLim; i++) {
      const s = WEATHER_PARTICLE_SEEDS[i];
      const sx = s.xFrac * ARENA_WIDTH;
      const sy = 22 + s.yFrac * (FLOOR_Y * 0.44);
      const twinkle = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * 2.6 + s.phase));
      ctx.fillStyle = `rgba(224, 242, 254, ${twinkle.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.0 + s.tone * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < limit; i++) {
      const s = WEATHER_PARTICLE_SEEDS[i];
      const fx =
        ((s.xFrac * ARENA_WIDTH + Math.sin(elapsed * 0.75 + s.phase) * 34 + camParallaxX * 1.2 + ARENA_WIDTH) %
          ARENA_WIDTH);
      const fy =
        FLOOR_Y -
        28 -
        s.yFrac * 240 +
        Math.sin(elapsed * 1.9 + s.phase * 1.3) * 14;
      const glow = 0.32 + 0.58 * (0.5 + 0.5 * Math.sin(elapsed * 3.4 + s.phase));
      ctx.fillStyle = `rgba(254, 240, 138, ${(glow * 0.28).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, s.size * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(254, 249, 195, ${glow.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, s.size * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Blood Eclipse: rising glowing crimson-orange ember ash
    for (let i = 0; i < limit; i++) {
      const s = WEATHER_PARTICLE_SEEDS[i];
      const rise = (s.yFrac * (FLOOR_Y - 12) + elapsed * (s.speedY * 1.85)) % (FLOOR_Y - 12);
      const ey = FLOOR_Y - 8 - rise;
      const ex =
        ((s.xFrac * ARENA_WIDTH + Math.sin(elapsed * 2.2 + s.phase) * 18 + elapsed * (windAdd * 0.35) + camParallaxX * 1.25 + ARENA_WIDTH * 2) %
          ARENA_WIDTH);
      const fade = Math.sin((rise / Math.max(1, FLOOR_Y - 12)) * Math.PI);
      const alpha = Math.max(0.08, Math.min(0.88, fade * 0.92));
      ctx.fillStyle =
        s.tone === 0
          ? `rgba(244, 63, 94, ${alpha.toFixed(2)})`
          : s.tone === 1
            ? `rgba(251, 146, 60, ${alpha.toFixed(2)})`
            : `rgba(168, 85, 247, ${(alpha * 0.85).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(ex, ey, s.size * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawStageProps(
  ctx: CanvasRenderingContext2D,
  props: StagePropsState | undefined,
  elapsed: number,
) {
  if (!props) return;

  // Interactive Rainy Bamboo Forest stalks (intact or diagonally sliced & toppling)
  if (props.bamboo.length > 0) {
    ctx.save();
    for (const stalk of props.bamboo) {
      const sway = Math.sin(elapsed * 1.9 + stalk.swayPhase) * 0.015;
      const baseAngle = stalk.lean + sway;
      const w = stalk.width;

      if (!stalk.sliced) {
        ctx.save();
        ctx.translate(stalk.x, FLOOR_Y + 4);
        ctx.rotate(baseAngle);
        ctx.fillStyle = stalk.tint;
        ctx.fillRect(-w * 0.5, -stalk.height, w, stalk.height);
        ctx.fillStyle = 'rgba(134, 239, 172, 0.18)';
        ctx.fillRect(-w * 0.35, -stalk.height, w * 0.25, stalk.height);
        ctx.strokeStyle = 'rgba(5, 46, 22, 0.75)';
        ctx.lineWidth = 1.6;
        for (let ny = -44; ny > -stalk.height; ny -= 48) {
          ctx.beginPath();
          ctx.moveTo(-w * 0.62, ny);
          ctx.lineTo(w * 0.62, ny);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // Remaining lower stump with clean diagonal slice
        const stumpH = Math.max(24, FLOOR_Y - stalk.cutY);
        ctx.save();
        ctx.translate(stalk.x, FLOOR_Y + 4);
        ctx.rotate(stalk.lean);
        ctx.fillStyle = stalk.tint;
        ctx.beginPath();
        ctx.moveTo(-w * 0.5, 0);
        ctx.lineTo(-w * 0.5, -stumpH - 7);
        ctx.lineTo(w * 0.5, -stumpH + 7);
        ctx.lineTo(w * 0.5, 0);
        ctx.closePath();
        ctx.fill();
        // Fresh pale diagonal cut highlight
        ctx.strokeStyle = '#bef264';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-w * 0.5, -stumpH - 7);
        ctx.lineTo(w * 0.5, -stumpH + 7);
        ctx.stroke();
        ctx.restore();

        // Toppling upper stalk section
        if (stalk.topAlpha > 0.02) {
          const topH = Math.max(40, stalk.height - stumpH);
          ctx.save();
          ctx.globalAlpha = stalk.topAlpha;
          ctx.translate(stalk.topX, stalk.topY);
          ctx.rotate(stalk.topAngle);
          ctx.fillStyle = stalk.tint;
          ctx.beginPath();
          ctx.moveTo(-w * 0.5, -7);
          ctx.lineTo(-w * 0.5, -topH);
          ctx.lineTo(w * 0.5, -topH);
          ctx.lineTo(w * 0.5, 7);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#bef264';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-w * 0.5, -7);
          ctx.lineTo(w * 0.5, 7);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  // Interactive swaying paper lanterns near upper arena edges (layered halo, zero shadowBlur)
  if (props.lanterns.length > 0) {
    ctx.save();
    for (const l of props.lanterns) {
      const lx = l.anchorX + Math.sin(l.angle) * l.ropeLength;
      const ly = l.anchorY + Math.cos(l.angle) * l.ropeLength;

      // Rope
      ctx.strokeStyle = 'rgba(255, 240, 210, 0.35)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(l.anchorX, l.anchorY - 60);
      ctx.lineTo(l.anchorX, l.anchorY);
      ctx.lineTo(lx, ly - l.size * 0.85);
      ctx.stroke();

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(-l.angle * 0.65);

      const flicker = 0.92 + Math.sin(elapsed * 6.5 + l.id * 2.1) * 0.08;
      // Layered translucent warm light halos (no shadowBlur)
      ctx.fillStyle = l.glowColor;
      ctx.globalAlpha = 0.09 * flicker;
      ctx.beginPath();
      ctx.arc(0, 0, l.size * 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.16 * flicker;
      ctx.beginPath();
      ctx.arc(0, 0, l.size * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Lantern paper body
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = l.bodyColor;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, l.size * 0.78, l.size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner warm candle core
      ctx.fillStyle = '#fef08a';
      ctx.globalAlpha = 0.55 * flicker;
      ctx.beginPath();
      ctx.ellipse(0, 1, l.size * 0.38, l.size * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();

      // Horizontal ribs
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1;
      for (const ry of [-0.45, 0, 0.45]) {
        ctx.beginPath();
        ctx.moveTo(-l.size * 0.7, ry * l.size);
        ctx.lineTo(l.size * 0.7, ry * l.size);
        ctx.stroke();
      }

      // Top & bottom caps + tassel
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(-l.size * 0.42, -l.size - 3, l.size * 0.84, 5);
      ctx.fillRect(-l.size * 0.36, l.size - 2, l.size * 0.72, 4);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, l.size + 2);
      ctx.lineTo(Math.sin(l.angle * 2.2) * 5, l.size + 16);
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();
  }
}

function drawSurgeClashOverlay(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  clash: SurgeClashState,
) {
  const p1Spec = FIGHTER_SPECS[clash.p1Style];
  const p2Spec = FIGHTER_SPECS[clash.p2Style];
  const cy = FLOOR_Y - 102;
  const leftX = state.p1.x + 28;
  const rightX = state.p2.x - 28;
  const coreX = ARENA_WIDTH * 0.5 + clash.balance * 125;
  const pulse = 1 + Math.sin(clash.pulseTimer * 36) * 0.14;

  ctx.save();
  // Dramatic dim scrim
  ctx.fillStyle = 'rgba(4, 2, 10, 0.58)';
  ctx.fillRect(-200, -200, ARENA_WIDTH + 400, ARENA_HEIGHT + 400);

  // P1 elemental beam (left -> core)
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = p1Spec.accentPrimary;
  ctx.globalAlpha = 0.36;
  ctx.lineWidth = 30 * pulse;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(leftX, cy);
  ctx.lineTo(coreX, cy);
  ctx.stroke();

  ctx.strokeStyle = p1Spec.accentSecondary;
  ctx.globalAlpha = 0.68;
  ctx.lineWidth = 12 * pulse;
  ctx.beginPath();
  ctx.moveTo(leftX, cy);
  ctx.lineTo(coreX, cy);
  ctx.stroke();

  // P2 elemental beam (right -> core)
  ctx.strokeStyle = p2Spec.accentPrimary;
  ctx.globalAlpha = 0.36;
  ctx.lineWidth = 30 * pulse;
  ctx.beginPath();
  ctx.moveTo(rightX, cy);
  ctx.lineTo(coreX, cy);
  ctx.stroke();

  ctx.strokeStyle = p2Spec.accentSecondary;
  ctx.globalAlpha = 0.68;
  ctx.lineWidth = 12 * pulse;
  ctx.beginPath();
  ctx.moveTo(rightX, cy);
  ctx.lineTo(coreX, cy);
  ctx.stroke();

  // Central energy core (layered circles, clamped to avoid full-white clip)
  const r = 40 * pulse;
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = clash.balance >= 0 ? p1Spec.accentPrimary : p2Spec.accentPrimary;
  ctx.beginPath();
  ctx.arc(coreX, cy, r * 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.52;
  ctx.fillStyle = clash.balance >= 0 ? p1Spec.accentSecondary : p2Spec.accentSecondary;
  ctx.beginPath();
  ctx.arc(coreX, cy, r * 1.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.78;
  ctx.fillStyle = '#fefce8';
  ctx.beginPath();
  ctx.arc(coreX, cy, r * 0.52, 0, Math.PI * 2);
  ctx.fill();

  // Oscillating tug-of-war energy filament spirals along both beams
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 2.2;
  ctx.globalAlpha = 0.54;
  ctx.strokeStyle = p1Spec.accentSecondary;
  ctx.beginPath();
  for (let s = 0; s <= 12; s++) {
    const f = s / 12;
    const bx = leftX + (coreX - leftX) * f;
    const by = cy + Math.sin(f * Math.PI * 5 - clash.pulseTimer * 26) * 14 * (0.4 + 0.6 * f);
    if (s === 0) ctx.moveTo(bx, by);
    else ctx.lineTo(bx, by);
  }
  ctx.stroke();
  ctx.strokeStyle = p2Spec.accentSecondary;
  ctx.beginPath();
  for (let s = 0; s <= 12; s++) {
    const f = s / 12;
    const bx = rightX + (coreX - rightX) * f;
    const by = cy + Math.sin(f * Math.PI * 5 - clash.pulseTimer * 26 + 1.6) * 14 * (0.4 + 0.6 * f);
    if (s === 0) ctx.moveTo(bx, by);
    else ctx.lineTo(bx, by);
  }
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.restore();

  // Crackling clash lightning spikes & flying spark shower around orb
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.92;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + clash.pulseTimer * 10.5;
    const inner = r * 0.72;
    const outer = r * (1.58 + ((i * 7 + Math.floor(clash.pulseTimer * 26)) % 3) * 0.34);
    ctx.beginPath();
    ctx.moveTo(coreX + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(coreX + Math.cos(a + 0.14) * outer, cy + Math.sin(a + 0.14) * outer);
    ctx.stroke();
  }
  // Expanding pulse ring at clash center
  const clashRingT = (clash.pulseTimer * 2.8) % 1;
  ctx.globalAlpha = (1 - clashRingT) * 0.55;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5 * (1 - clashRingT) + 0.6;
  ctx.beginPath();
  ctx.arc(coreX, cy, r * (0.8 + clashRingT * 2.2), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  _elapsed: number,
  width = ARENA_WIDTH,
  height = ARENA_HEIGHT,
  theme: ArenaStageId = 'sunset',
  weatherPreset?: StageWeatherPreset,
) {
  const scaledFloorY = Math.round((FLOOR_Y / ARENA_HEIGHT) * height);
  drawPainterlyArenaBackdrop(
    ctx,
    theme,
    width,
    height,
    scaledFloorY,
    weatherPreset,
  );
}

export function renderArenaThumbnail(
  ctx: CanvasRenderingContext2D,
  arenaId: ArenaStageId,
  width: number,
  height: number,
  elapsed = 2.4,
  weatherPreset?: StageWeatherPreset,
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.scale(width / ARENA_WIDTH, height / ARENA_HEIGHT);
  drawBackdrop(ctx, elapsed, ARENA_WIDTH, ARENA_HEIGHT, arenaId, weatherPreset);
  ctx.restore();
}

function drawDagger(
  ctx: CanvasRenderingContext2D,
  base: Vec2,
  tip: Vec2,
  facing: 1 | -1,
  isEnergized: boolean,
  isActiveGlow: boolean,
  accentPrimary: string,
  accentSecondary: string,
  inkOverride?: string,
) {
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;
  const ink = inkOverride ?? '#070505';
  const colored = !inkOverride;
  const cb = colored && getColorblindAssist();

  const hiltEnd = {x: base.x + ux * 12, y: base.y + uy * 12};

  // Hilt
  ctx.strokeStyle = colored ? '#111916' : ink;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(hiltEnd.x, hiltEnd.y);
  ctx.stroke();

  if (colored) {
    // Emerald (or Colorblind sky-teal) cord grip wrap accent
    ctx.strokeStyle = cb ? '#0d9488' : '#059669';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(base.x + ux * 4, base.y + uy * 4);
    ctx.lineTo(base.x + ux * 9, base.y + uy * 9);
    ctx.stroke();
  }

  // Crossguard
  ctx.strokeStyle = colored ? (cb ? '#2dd4bf' : '#10b981') : ink;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(hiltEnd.x - nx * 6.5, hiltEnd.y - ny * 6.5);
  ctx.lineTo(hiltEnd.x + nx * 6.5, hiltEnd.y + ny * 6.5);
  ctx.stroke();

  // Sharp curved jade-emerald dagger blade
  if (colored) {
    const bladeGrad = ctx.createLinearGradient(hiltEnd.x, hiltEnd.y, tip.x, tip.y);
    bladeGrad.addColorStop(0, cb ? '#115e59' : '#064e3b');
    bladeGrad.addColorStop(0.55, cb ? '#0d9488' : '#059669');
    bladeGrad.addColorStop(1, cb ? '#2dd4bf' : '#10b981');
    ctx.fillStyle = bladeGrad;
  } else {
    ctx.fillStyle = ink;
  }
  ctx.beginPath();
  ctx.moveTo(hiltEnd.x - nx * 3.5, hiltEnd.y - ny * 3.5);
  ctx.quadraticCurveTo(
    (hiltEnd.x + tip.x) * 0.5 + nx * 4,
    (hiltEnd.y + tip.y) * 0.5 + ny * 4,
    tip.x,
    tip.y,
  );
  ctx.lineTo(hiltEnd.x + nx * 3, hiltEnd.y + ny * 3);
  ctx.closePath();
  ctx.fill();

  if (colored) {
    // Crisp dark spine + bright cutting edge
    ctx.strokeStyle = cb ? '#99f6e4' : '#6ee7b7';
    ctx.lineWidth = isActiveGlow ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.moveTo(hiltEnd.x - nx * 3.2, hiltEnd.y - ny * 3.2);
    ctx.quadraticCurveTo(
      (hiltEnd.x + tip.x) * 0.5 + nx * 4.0,
      (hiltEnd.y + tip.y) * 0.5 + ny * 4.0,
      tip.x,
      tip.y,
    );
    ctx.stroke();

    if (isActiveGlow) {
      ctx.strokeStyle = '#ecfdf5';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(hiltEnd.x + nx * 2.5, hiltEnd.y + ny * 2.5);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
    }
  }
  void isEnergized;
  void accentPrimary;
  void accentSecondary;
}

function drawSai(
  ctx: CanvasRenderingContext2D,
  base: Vec2,
  tip: Vec2,
  facing: 1 | -1,
  isEnergized: boolean,
  isActiveGlow: boolean,
  accentPrimary: string,
  accentSecondary: string,
  inkOverride?: string,
) {
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;
  const ink = inkOverride ?? '#070505';
  const colored = !inkOverride;

  const hiltEnd = {x: base.x + ux * 13, y: base.y + uy * 13};

  // Hilt & pommel cap
  ctx.strokeStyle = colored ? '#0f1c26' : ink;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(hiltEnd.x, hiltEnd.y);
  ctx.stroke();
  ctx.fillStyle = colored ? '#38bdf8' : ink;
  ctx.beginPath();
  ctx.arc(base.x, base.y, 3.0, 0, Math.PI * 2);
  ctx.fill();

  // Curved trident sai crossguard prongs (crystalline glacial blue)
  ctx.strokeStyle = colored ? '#0284c7' : ink;
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(hiltEnd.x - nx * 8.2 + ux * 9.5, hiltEnd.y - ny * 8.2 + uy * 9.5);
  ctx.quadraticCurveTo(
    hiltEnd.x - nx * 8.2,
    hiltEnd.y - ny * 8.2,
    hiltEnd.x,
    hiltEnd.y,
  );
  ctx.quadraticCurveTo(
    hiltEnd.x + nx * 8.2,
    hiltEnd.y + ny * 8.2,
    hiltEnd.x + nx * 8.2 + ux * 9.5,
    hiltEnd.y + ny * 8.2 + uy * 9.5,
  );
  ctx.stroke();

  if (colored) {
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Sleek central sai prong forged in crystalline glacial blue
  if (colored) {
    const saiGrad = ctx.createLinearGradient(hiltEnd.x, hiltEnd.y, tip.x, tip.y);
    saiGrad.addColorStop(0, '#0284c7');
    saiGrad.addColorStop(0.6, '#38bdf8');
    saiGrad.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = saiGrad;
  } else {
    ctx.fillStyle = ink;
  }
  ctx.beginPath();
  ctx.moveTo(hiltEnd.x - nx * 2.9, hiltEnd.y - ny * 2.9);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(hiltEnd.x + nx * 2.9, hiltEnd.y + ny * 2.9);
  ctx.closePath();
  ctx.fill();

  if (colored) {
    // Frost-white crystalline edge highlight
    ctx.strokeStyle = isActiveGlow ? '#ffffff' : '#e0f2fe';
    ctx.lineWidth = isActiveGlow ? 2.1 : 1.5;
    ctx.beginPath();
    ctx.moveTo(hiltEnd.x + nx * 2.1, hiltEnd.y + ny * 2.1);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
  }
  void isEnergized;
  void accentPrimary;
  void accentSecondary;
}

function drawHookSword(
  ctx: CanvasRenderingContext2D,
  base: Vec2,
  tip: Vec2,
  facing: 1 | -1,
  isEnergized: boolean,
  isActiveGlow: boolean,
  accentPrimary: string,
  accentSecondary: string,
  inkOverride?: string,
) {
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;
  const ink = inkOverride ?? '#070505';
  const colored = !inkOverride;

  // Crescent knuckle guard + pommel spike
  const hiltEnd = {x: base.x + ux * 15, y: base.y + uy * 15};
  ctx.strokeStyle = colored ? '#1e293b' : ink;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x - ux * 6, base.y - uy * 6);
  ctx.lineTo(hiltEnd.x, hiltEnd.y);
  ctx.stroke();

  if (colored) {
    // Crimson hilt cord & pommel dagger point
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(hiltEnd.x, hiltEnd.y);
    ctx.stroke();
  }

  // Sweeping crescent hand-guard
  ctx.strokeStyle = colored ? '#94a3b8' : ink;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(
    hiltEnd.x + nx * 2.5,
    hiltEnd.y + ny * 2.5,
    7.5,
    Math.atan2(ny, nx) - 1.15,
    Math.atan2(ny, nx) + 1.15,
  );
  ctx.stroke();

  // Forged platinum-steel blade + signature shepherd's hook tip
  const hookStart = {x: tip.x - ux * 11, y: tip.y - uy * 11};
  ctx.strokeStyle = colored ? '#e2e8f0' : ink;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hiltEnd.x, hiltEnd.y);
  ctx.lineTo(hookStart.x, hookStart.y);
  ctx.quadraticCurveTo(
    tip.x + ux * 3,
    tip.y + uy * 3,
    tip.x - ux * 2 - nx * 9.5,
    tip.y - uy * 2 - ny * 9.5,
  );
  ctx.stroke();

  if (colored) {
    ctx.strokeStyle = isActiveGlow ? '#ffffff' : '#f8fafc';
    ctx.lineWidth = isActiveGlow ? 1.9 : 1.3;
    ctx.beginPath();
    ctx.moveTo(hiltEnd.x - nx * 1.1, hiltEnd.y - ny * 1.1);
    ctx.lineTo(hookStart.x - nx * 1.1, hookStart.y - ny * 1.1);
    ctx.stroke();
  }
  void isEnergized;
  void accentPrimary;
  void accentSecondary;
}

function drawMagmaAxe(
  ctx: CanvasRenderingContext2D,
  base: Vec2,
  tip: Vec2,
  facing: 1 | -1,
  isEnergized: boolean,
  isActiveGlow: boolean,
  accentPrimary: string,
  accentSecondary: string,
  inkOverride?: string,
) {
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;
  const ink = inkOverride ?? '#070505';
  const colored = !inkOverride;
  const cb = colored && getColorblindAssist();

  // Heavy charred haft
  ctx.strokeStyle = colored ? '#1c100d' : ink;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();

  const headCenter = {x: tip.x - ux * 8, y: tip.y - uy * 8};
  if (colored) {
    const axeGrad = ctx.createLinearGradient(
      headCenter.x - nx * 14,
      headCenter.y - ny * 14,
      headCenter.x + nx * 16,
      headCenter.y + ny * 16,
    );
    axeGrad.addColorStop(0, cb ? '#4c0519' : '#45120b');
    axeGrad.addColorStop(0.55, cb ? '#e11d48' : '#ef4444');
    axeGrad.addColorStop(1, cb ? '#fb7185' : '#fb923c');
    ctx.fillStyle = axeGrad;
  } else {
    ctx.fillStyle = ink;
  }

  // Jagged volcanic crescent axe blade
  ctx.beginPath();
  ctx.moveTo(headCenter.x - ux * 5, headCenter.y - uy * 5);
  ctx.quadraticCurveTo(
    headCenter.x + nx * 17,
    headCenter.y + ny * 17,
    tip.x + nx * 13 + ux * 4,
    tip.y + ny * 13 + uy * 4,
  );
  ctx.lineTo(tip.x + ux * 2, tip.y + uy * 2);
  ctx.lineTo(headCenter.x - nx * 9, headCenter.y - ny * 9);
  ctx.closePath();
  ctx.fill();

  if (colored) {
    ctx.strokeStyle = isActiveGlow
      ? cb
        ? '#fecdd3'
        : '#fef08a'
      : cb
        ? '#f43f5e'
        : '#fb923c';
    ctx.lineWidth = isActiveGlow ? 2.1 : 1.5;
    ctx.beginPath();
    ctx.moveTo(headCenter.x + nx * 12, headCenter.y + ny * 12);
    ctx.lineTo(tip.x + nx * 13 + ux * 4, tip.y + ny * 13 + uy * 4);
    ctx.stroke();
  }
  void isEnergized;
  void accentPrimary;
  void accentSecondary;
}

function drawWarFan(
  ctx: CanvasRenderingContext2D,
  base: Vec2,
  tip: Vec2,
  facing: 1 | -1,
  isOpen: boolean,
  isEnergized: boolean,
  isActiveGlow: boolean,
  accentPrimary: string,
  accentSecondary: string,
  inkOverride?: string,
) {
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;
  const ink = inkOverride ?? '#070505';
  const colored = !inkOverride;
  const angle = Math.atan2(dy, dx);
  const spread = isOpen ? 0.92 : 0.14;
  const radius = Math.max(24, len * 0.88);
  const pivot = {x: base.x + ux * 6, y: base.y + uy * 6};

  if (colored) {
    const fanGrad = ctx.createRadialGradient(pivot.x, pivot.y, 4, pivot.x, pivot.y, radius);
    fanGrad.addColorStop(0, '#3b0764');
    fanGrad.addColorStop(0.65, '#a855f7');
    fanGrad.addColorStop(1, '#bef264');
    ctx.fillStyle = fanGrad;
  } else {
    ctx.fillStyle = ink;
  }

  ctx.beginPath();
  ctx.moveTo(pivot.x, pivot.y);
  ctx.arc(pivot.x, pivot.y, radius, angle - spread, angle + spread);
  ctx.closePath();
  ctx.fill();

  if (colored) {
    // Pleated steel ribs & sharp lime razor rim
    ctx.strokeStyle = '#0f0518';
    ctx.lineWidth = 1.3;
    const ribs = isOpen ? 5 : 2;
    for (let r = 0; r < ribs; r++) {
      const ra = angle - spread + ((r + 0.5) / ribs) * spread * 2;
      ctx.beginPath();
      ctx.moveTo(pivot.x, pivot.y);
      ctx.lineTo(pivot.x + Math.cos(ra) * (radius - 2), pivot.y + Math.sin(ra) * (radius - 2));
      ctx.stroke();
    }
    ctx.strokeStyle = isActiveGlow ? '#ecfccb' : '#bef264';
    ctx.lineWidth = isActiveGlow ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.arc(pivot.x, pivot.y, radius, angle - spread, angle + spread);
    ctx.stroke();
  }
  void nx;
  void ny;
  void isEnergized;
  void accentPrimary;
  void accentSecondary;
}

function drawEclipseOdachi(
  ctx: CanvasRenderingContext2D,
  base: Vec2,
  tip: Vec2,
  facing: 1 | -1,
  isEnergized: boolean,
  isActiveGlow: boolean,
  inkOverride?: string,
) {
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;
  const ink = inkOverride ?? '#070505';
  const colored = !inkOverride;

  const gripLen = Math.min(28, Math.max(20, len * 0.25));
  const guardPos = {x: base.x + ux * gripLen, y: base.y + uy * gripLen};
  const midPos = {
    x: (guardPos.x + tip.x) * 0.5 + nx * 6.2,
    y: (guardPos.y + tip.y) * 0.5 + ny * 6.2,
  };

  // Shogun tsuka hilt & crimson-gold pommel cap
  ctx.strokeStyle = colored ? '#120714' : ink;
  ctx.lineWidth = 5.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(guardPos.x, guardPos.y);
  ctx.stroke();

  if (colored) {
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([2.6, 2.2]);
    ctx.beginPath();
    ctx.moveTo(base.x + ux * 3, base.y + uy * 3);
    ctx.lineTo(guardPos.x - ux * 2, guardPos.y - uy * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.fillStyle = colored ? '#e11d48' : ink;
  ctx.beginPath();
  ctx.arc(base.x - ux * 2, base.y - uy * 2, 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Ornate Crescent Eclipse Tsuba guard
  ctx.strokeStyle = colored ? '#3b0764' : ink;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(guardPos.x - nx * 10.5 - ux * 2.5, guardPos.y - ny * 10.5 - uy * 2.5);
  ctx.quadraticCurveTo(
    guardPos.x + ux * 5.2,
    guardPos.y + uy * 5.2,
    guardPos.x + nx * 10.5 - ux * 2.5,
    guardPos.y + ny * 10.5 - uy * 2.5,
  );
  ctx.stroke();
  if (colored) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Long sweeping curved Odachi blade body
  if (colored) {
    const voidGrad = ctx.createLinearGradient(guardPos.x, guardPos.y, tip.x, tip.y);
    voidGrad.addColorStop(0, '#18051c');
    voidGrad.addColorStop(0.55, '#4c0538');
    voidGrad.addColorStop(1, '#701a75');
    ctx.fillStyle = voidGrad;
  } else {
    ctx.fillStyle = ink;
  }
  ctx.beginPath();
  ctx.moveTo(guardPos.x - nx * 3.8, guardPos.y - ny * 3.8);
  ctx.quadraticCurveTo(midPos.x - nx * 2.6, midPos.y - ny * 2.6, tip.x, tip.y);
  ctx.quadraticCurveTo(
    midPos.x + nx * 4.4,
    midPos.y + ny * 4.4,
    guardPos.x + nx * 3.6,
    guardPos.y + ny * 3.6,
  );
  ctx.closePath();
  ctx.fill();

  if (colored) {
    // Vivid Crimson-to-Amethyst astral cutting edge (#e11d48 -> #a855f7)
    const astralEdge = ctx.createLinearGradient(guardPos.x, guardPos.y, tip.x, tip.y);
    astralEdge.addColorStop(0, '#e11d48');
    astralEdge.addColorStop(0.55, '#db2777');
    astralEdge.addColorStop(1, '#a855f7');
    ctx.strokeStyle = isActiveGlow ? '#fdf2f8' : astralEdge;
    ctx.lineWidth = isActiveGlow ? 2.8 : isEnergized ? 2.2 : 1.9;
    ctx.beginPath();
    ctx.moveTo(guardPos.x + nx * 3.4, guardPos.y + ny * 3.4);
    ctx.quadraticCurveTo(midPos.x + nx * 4.2, midPos.y + ny * 4.2, tip.x, tip.y);
    ctx.stroke();

    // Fine gold-crimson spine fuller glint near hilt
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.52)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(guardPos.x + ux * 6, guardPos.y + uy * 6);
    ctx.lineTo(guardPos.x + ux * (len * 0.36), guardPos.y + uy * (len * 0.36));
    ctx.stroke();
  }
}

function drawWeapon(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  pose: WorldPose,
  facing: 1 | -1,
  elapsed: number,
  isEnergized: boolean,
  isActiveGlow: boolean,
  inkOverride?: string,
  action?: FighterAction,
  weaponStyle?: WeaponVariantId,
) {
  const spec = FIGHTER_SPECS[style];
  const base = pose.weaponBase;
  const tip = pose.weaponTip;
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;
  const ink = inkOverride ?? '#070505';
  const colored = !inkOverride;

  ctx.save();

  if (style === 'fire') {
    const isNodachi = weaponStyle === 'nodachi';
    const extTip = isNodachi
      ? {x: tip.x + ux * (len * 0.22), y: tip.y + uy * (len * 0.22)}
      : tip;
    // Kazan's Katana or Nodachi
    const gripLen = Math.min(isNodachi ? 42 : 34, Math.max(22, len * (isNodachi ? 0.31 : 0.27)));
    const guardPos = {x: base.x + ux * gripLen, y: base.y + uy * gripLen};
    const curveLift = isNodachi ? 5.6 : 3.2;
    const midPos = {
      x: (guardPos.x + extTip.x) * 0.5 + nx * curveLift,
      y: (guardPos.y + extTip.y) * 0.5 + ny * curveLift,
    };

    const cbFire = colored && getColorblindAssist();
    // Kashira pommel cap
    ctx.fillStyle = colored ? (cbFire ? '#d97706' : '#b91c1c') : ink;
    ctx.beginPath();
    ctx.arc(base.x - ux * 1.5, base.y - uy * 1.5, isNodachi ? 4.2 : 3.6, 0, Math.PI * 2);
    ctx.fill();
    if (colored) {
      ctx.strokeStyle = cbFire ? '#fde047' : '#f59e0b';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Long two-handed wrapped tsuka grip
    ctx.strokeStyle = colored ? '#1c0f10' : ink;
    ctx.lineWidth = isNodachi ? 5.8 : 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(guardPos.x, guardPos.y);
    ctx.stroke();

    if (colored) {
      ctx.strokeStyle = cbFire ? '#f59e0b' : '#dc2626';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([2.8, 2.2]);
      ctx.beginPath();
      ctx.moveTo(base.x + ux * 2.5, base.y + uy * 2.5);
      ctx.lineTo(guardPos.x - ux * 2.5, guardPos.y - uy * 2.5);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Ornate crimson-gold tsuba handguard
    const tsubaW = isNodachi ? 11.8 : 9.8;
    ctx.fillStyle = colored ? (cbFire ? '#b45309' : '#b91c1c') : ink;
    ctx.beginPath();
    ctx.moveTo(guardPos.x - nx * tsubaW - ux * 1.8, guardPos.y - ny * tsubaW - uy * 1.8);
    ctx.lineTo(guardPos.x - nx * (tsubaW - 0.6) + ux * 2.6, guardPos.y - ny * (tsubaW - 0.6) + uy * 2.6);
    ctx.lineTo(guardPos.x + nx * (tsubaW - 0.6) + ux * 2.6, guardPos.y + ny * (tsubaW - 0.6) + uy * 2.6);
    ctx.lineTo(guardPos.x + nx * tsubaW - ux * 1.8, guardPos.y + ny * tsubaW - uy * 1.8);
    ctx.closePath();
    ctx.fill();
    if (colored) {
      ctx.strokeStyle = cbFire ? '#fbbf24' : '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Blade body
    const kissakiBase = {
      x: extTip.x - ux * (isNodachi ? 14 : 11) + nx * 0.6,
      y: extTip.y - uy * (isNodachi ? 14 : 11) + ny * 0.6,
    };
    const bw = isNodachi ? 3.8 : 3.2;
    ctx.fillStyle = colored ? '#261e21' : ink;
    ctx.beginPath();
    ctx.moveTo(guardPos.x - nx * bw, guardPos.y - ny * bw);
    ctx.quadraticCurveTo(midPos.x - nx * (bw - 0.7), midPos.y - ny * (bw - 0.7), kissakiBase.x - nx * 1.9, kissakiBase.y - ny * 1.9);
    ctx.lineTo(extTip.x, extTip.y);
    ctx.quadraticCurveTo(kissakiBase.x + nx * 2.2, kissakiBase.y + ny * 2.2, midPos.x + nx * bw, midPos.y + ny * bw);
    ctx.quadraticCurveTo(
      (guardPos.x + midPos.x) * 0.5 + nx * bw,
      (guardPos.y + midPos.y) * 0.5 + ny * bw,
      guardPos.x + nx * (bw - 0.4),
      guardPos.y + ny * (bw - 0.4),
    );
    ctx.closePath();
    ctx.fill();

    if (colored) {
      const edgeGrad = ctx.createLinearGradient(guardPos.x, guardPos.y, extTip.x, extTip.y);
      edgeGrad.addColorStop(0, cbFire ? '#d97706' : '#ea580c');
      edgeGrad.addColorStop(0.5, cbFire ? '#f59e0b' : '#f97316');
      edgeGrad.addColorStop(1, '#fde047');
      ctx.strokeStyle = isActiveGlow ? '#fff7d6' : edgeGrad;
      ctx.lineWidth = isActiveGlow ? 2.6 : 1.9;
      ctx.beginPath();
      ctx.moveTo(guardPos.x + nx * (bw - 0.6), guardPos.y + ny * (bw - 0.6));
      ctx.quadraticCurveTo(
        (guardPos.x + midPos.x) * 0.5 + nx * bw,
        (guardPos.y + midPos.y) * 0.5 + ny * bw,
        midPos.x + nx * bw,
        midPos.y + ny * bw,
      );
      ctx.quadraticCurveTo(kissakiBase.x + nx * 2.1, kissakiBase.y + ny * 2.1, extTip.x, extTip.y);
      ctx.stroke();
    }
  } else if (style === 'earth') {
    if (weaponStyle === 'kanabo') {
      // Studded iron-spiked Kanabo war club
      const gripEnd = {x: base.x + ux * (len * 0.24), y: base.y + uy * (len * 0.24)};
      ctx.strokeStyle = colored ? '#1b1410' : ink;
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(gripEnd.x, gripEnd.y);
      ctx.stroke();

      // Pommel ring
      ctx.strokeStyle = colored ? '#d97706' : ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(base.x - ux * 4, base.y - uy * 4, 4.6, 0, Math.PI * 2);
      ctx.stroke();

      // Flared octagonal club barrel
      const clubTip = {x: tip.x + ux * 6, y: tip.y + uy * 6};
      ctx.fillStyle = colored ? '#17120f' : ink;
      ctx.beginPath();
      ctx.moveTo(gripEnd.x - nx * 4.5, gripEnd.y - ny * 4.5);
      ctx.lineTo(clubTip.x - nx * 11.5, clubTip.y - ny * 11.5);
      ctx.quadraticCurveTo(clubTip.x + ux * 5, clubTip.y + uy * 5, clubTip.x + nx * 11.5, clubTip.y + ny * 11.5);
      ctx.lineTo(gripEnd.x + nx * 4.5, gripEnd.y + ny * 4.5);
      ctx.closePath();
      ctx.fill();

      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#fef08a' : '#d97706';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Iron-spiked rows along both sides + center ridge
      ctx.fillStyle = colored ? (isActiveGlow ? '#fef08a' : '#f59e0b') : ink;
      for (let s = 0; s < 6; s++) {
        const t = 0.30 + s * 0.125;
        const sx = base.x + ux * (len * t);
        const sy = base.y + uy * (len * t);
        const halfW = 4.5 + ((t - 0.24) / 0.76) * 7.2;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sx - ux * 2.2 + nx * side * halfW, sy - uy * 2.2 + ny * side * halfW);
          ctx.lineTo(sx + nx * side * (halfW + 5.6), sy + ny * side * (halfW + 5.6));
          ctx.lineTo(sx + ux * 2.2 + nx * side * halfW, sy + uy * 2.2 + ny * side * halfW);
          ctx.closePath();
          ctx.fill();
        }
        if (colored) {
          ctx.beginPath();
          ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
    // Tetsu's Warhammer: bronze-banded shaft, obsidian hammerhead inlaid with glowing amber-ochre runes
    const headCenter = {
      x: base.x + ux * (len - 12),
      y: base.y + uy * (len - 12),
    };

    ctx.strokeStyle = colored ? '#1b1410' : ink;
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    if (colored) {
      // Burnished bronze-banded shaft rings
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 7.2;
      ctx.lineCap = 'butt';
      for (const frac of [0.16, 0.34, 0.54, 0.70]) {
        const rx = base.x + ux * (len * frac);
        const ry = base.y + uy * (len * frac);
        ctx.beginPath();
        ctx.moveTo(rx - ux * 2.4, ry - uy * 2.4);
        ctx.lineTo(rx + ux * 2.4, ry + uy * 2.4);
        ctx.stroke();
      }
      ctx.lineCap = 'round';
    }

    // Weighted pommel cap
    ctx.fillStyle = colored ? '#b45309' : ink;
    ctx.beginPath();
    ctx.arc(base.x - ux * 3, base.y - uy * 3, 5.4, 0, Math.PI * 2);
    ctx.fill();

    const hw = 18;
    const hh = 25;
    ctx.fillStyle = colored ? '#17120f' : ink;
    ctx.beginPath();
    ctx.moveTo(
      headCenter.x - ux * hw - nx * (hh - 5),
      headCenter.y - uy * hw - ny * (hh - 5),
    );
    ctx.lineTo(headCenter.x + ux * hw - nx * hh, headCenter.y + uy * hw - ny * hh);
    ctx.lineTo(
      headCenter.x + ux * (hw + 4) + nx * hh,
      headCenter.y + uy * (hw + 4) + ny * hh,
    );
    ctx.lineTo(
      headCenter.x - ux * hw + nx * (hh - 5),
      headCenter.y - uy * hw + ny * (hh - 5),
    );
    ctx.closePath();
    ctx.fill();

    if (colored) {
      // Burnished bronze bevel rim on obsidian hammerhead
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Glowing amber-ochre inlaid earth rune lines
      ctx.strokeStyle = isActiveGlow ? '#fef08a' : '#fbbf24';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(headCenter.x - ux * 8 - nx * 13, headCenter.y - uy * 8 - ny * 13);
      ctx.lineTo(headCenter.x + ux * 3 - nx * 4, headCenter.y + uy * 3 - ny * 4);
      ctx.lineTo(headCenter.x - ux * 4 + nx * 5, headCenter.y - uy * 4 + ny * 5);
      ctx.lineTo(headCenter.x + ux * 8 + nx * 14, headCenter.y + uy * 8 + ny * 14);
      ctx.moveTo(headCenter.x + ux * 7 - nx * 13, headCenter.y + uy * 7 - ny * 13);
      ctx.lineTo(headCenter.x + ux * 1 + nx * 0, headCenter.y + uy * 1 + ny * 0);
      ctx.stroke();
    }

    // Studs/spikes protruding along head & shaft
    ctx.fillStyle = colored ? '#d97706' : ink;
    for (let s = 0; s < 5; s++) {
      const t = 0.36 + s * 0.13;
      const sx = base.x + ux * (len * t);
      const sy = base.y + uy * (len * t);
      const halfSpan = t > 0.72 ? hh - 1 : 6.5;
      const spikeLen = t > 0.72 ? 8.5 : 6.2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sx - ux * 2.4 + nx * side * halfSpan, sy - uy * 2.4 + ny * side * halfSpan);
        ctx.lineTo(sx + nx * side * (halfSpan + spikeLen), sy + ny * side * (halfSpan + spikeLen));
        ctx.lineTo(sx + ux * 2.4 + nx * side * halfSpan, sy + uy * 2.4 + ny * side * halfSpan);
        ctx.closePath();
        ctx.fill();
      }
    }

    if (colored && isActiveGlow) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(
        headCenter.x + ux * hw - nx * (hh - 2),
        headCenter.y + uy * hw - ny * (hh - 2),
      );
      ctx.lineTo(
        headCenter.x + ux * (hw + 3) + nx * (hh - 2),
        headCenter.y + uy * (hw + 3) + ny * (hh - 2),
      );
      ctx.stroke();
    }
    }
  } else if (style === 'water') {
    // Kaito's Chained Spear or Trident Spear
    const bladeStart = {x: tip.x - ux * 32, y: tip.y - uy * 32};

    const ctrlX = (base.x + pose.backHand.x) * 0.5 - 16 * facing;
    const ctrlY =
      Math.max(base.y, pose.backHand.y) + 22 + Math.sin(elapsed * 8) * 5;
    ctx.save();
    ctx.strokeStyle = colored ? '#0891b2' : ink;
    ctx.lineWidth = 3.2;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(ctrlX, ctrlY, pose.backHand.x, pose.backHand.y);
    ctx.stroke();
    if (colored) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.restore();

    // Long dark-slate spear shaft
    ctx.strokeStyle = colored ? '#0c1c24' : ink;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(bladeStart.x, bladeStart.y);
    ctx.stroke();

    // Collar crossbar below spearhead
    ctx.strokeStyle = colored ? '#22d3ee' : ink;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(bladeStart.x - nx * 8.2, bladeStart.y - ny * 8.2);
    ctx.lineTo(bladeStart.x + nx * 8.2, bladeStart.y + ny * 8.2);
    ctx.stroke();

    if (weaponStyle === 'trident') {
      // Three-pronged sea-king trident silhouette
      ctx.fillStyle = colored ? '#0e7490' : ink;
      ctx.strokeStyle = colored ? (isActiveGlow ? '#ecfeff' : '#22d3ee') : ink;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      // Outer left & right curved prongs
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(bladeStart.x + nx * side * 3.5, bladeStart.y + ny * side * 3.5);
        ctx.quadraticCurveTo(
          bladeStart.x + ux * 10 + nx * side * 14,
          bladeStart.y + uy * 10 + ny * side * 14,
          tip.x - ux * 5 + nx * side * 11,
          tip.y - uy * 5 + ny * side * 11,
        );
        ctx.stroke();
      }
      // Central broad spear prong
      ctx.beginPath();
      ctx.moveTo(bladeStart.x - nx * 3.6, bladeStart.y - ny * 3.6);
      ctx.lineTo(tip.x + ux * 3, tip.y + uy * 3);
      ctx.lineTo(bladeStart.x + nx * 3.6, bladeStart.y + ny * 3.6);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#ffffff' : '#67e8f9';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    } else {
      // Crescent-tipped spearhead gleaming in aqua-cyan
      if (colored) {
        const spearGrad = ctx.createLinearGradient(bladeStart.x, bladeStart.y, tip.x, tip.y);
        spearGrad.addColorStop(0, '#0e7490');
        spearGrad.addColorStop(0.55, '#06b6d4');
        spearGrad.addColorStop(1, '#67e8f9');
        ctx.fillStyle = spearGrad;
      } else {
        ctx.fillStyle = ink;
      }
      ctx.beginPath();
      ctx.moveTo(bladeStart.x - nx * 6.0, bladeStart.y - ny * 6.0);
      ctx.quadraticCurveTo(
        bladeStart.x + ux * 10 - nx * 13.5,
        bladeStart.y + uy * 10 - ny * 13.5,
        bladeStart.x + ux * 18 - nx * 4.5,
        bladeStart.y + uy * 18 - ny * 4.5,
      );
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(bladeStart.x + ux * 14 + nx * 5.2, bladeStart.y + uy * 14 + ny * 5.2);
      ctx.lineTo(bladeStart.x + nx * 5.5, bladeStart.y + ny * 5.5);
      ctx.closePath();
      ctx.fill();

      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#ecfeff' : '#67e8f9';
        ctx.lineWidth = isActiveGlow ? 2.2 : 1.5;
        ctx.stroke();
      }
    }
  } else if (style === 'void') {
    // Sovereign Kurai's Twin Astral-Eclipse Odachi (front blade; offhand blade drawn on back arm)
    drawEclipseOdachi(
      ctx,
      base,
      tip,
      facing,
      isEnergized,
      isActiveGlow,
      inkOverride,
    );
  } else if (style === 'lightning') {
    if (weaponStyle === 'naginata') {
      // Storm Naginata: polearm shaft + gold collar + sweeping curved storm blade
      const collarPos = {x: tip.x - ux * 38, y: tip.y - uy * 38};
      ctx.strokeStyle = colored ? '#171310' : ink;
      ctx.lineWidth = 5.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(collarPos.x, collarPos.y);
      ctx.stroke();

      ctx.strokeStyle = colored ? '#eab308' : ink;
      ctx.lineWidth = 6.8;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x + ux * 11, base.y + uy * 11);
      ctx.moveTo(collarPos.x - ux * 4, collarPos.y - uy * 4);
      ctx.lineTo(collarPos.x + ux * 4, collarPos.y + uy * 4);
      ctx.stroke();

      const bladeTip = {x: tip.x + ux * 8 + nx * 4, y: tip.y + uy * 8 + ny * 4};
      ctx.fillStyle = colored ? '#1e1b2e' : ink;
      ctx.beginPath();
      ctx.moveTo(collarPos.x - nx * 3.0, collarPos.y - ny * 3.0);
      ctx.quadraticCurveTo(
        (collarPos.x + bladeTip.x) * 0.5 - nx * 2.5,
        (collarPos.y + bladeTip.y) * 0.5 - ny * 2.5,
        bladeTip.x,
        bladeTip.y,
      );
      ctx.quadraticCurveTo(
        (collarPos.x + bladeTip.x) * 0.5 + nx * 7.8,
        (collarPos.y + bladeTip.y) * 0.5 + ny * 7.8,
        collarPos.x + nx * 3.5,
        collarPos.y + ny * 3.5,
      );
      ctx.closePath();
      ctx.fill();

      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#ffffff' : '#fef08a';
        ctx.lineWidth = isActiveGlow ? 2.4 : 1.7;
        ctx.beginPath();
        ctx.moveTo(collarPos.x + nx * 3.2, collarPos.y + ny * 3.2);
        ctx.quadraticCurveTo(
          (collarPos.x + bladeTip.x) * 0.5 + nx * 7.8,
          (collarPos.y + bladeTip.y) * 0.5 + ny * 7.8,
          bladeTip.x,
          bladeTip.y,
        );
        ctx.stroke();
      }
    } else {
    // Raiden's Bo Staff: dark lacquered shaft with electric-gold ferrules & yellow-white conductor bands
    ctx.strokeStyle = colored ? '#171310' : ink;
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    // Thickened electric-gold ferrule end caps
    ctx.strokeStyle = colored ? '#eab308' : ink;
    ctx.lineWidth = 6.8;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(base.x + ux * 13, base.y + uy * 13);
    ctx.moveTo(tip.x - ux * 14, tip.y - uy * 14);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    if (colored) {
      // Bright yellow-white tip cap & conductor bands along shaft
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'butt';
      for (const frac of [0.14, 0.32, 0.5, 0.68, 0.86]) {
        const bx = base.x + dx * frac;
        const by = base.y + dy * frac;
        ctx.beginPath();
        ctx.moveTo(bx - ux * 1.9, by - uy * 1.9);
        ctx.lineTo(bx + ux * 1.9, by + uy * 1.9);
        ctx.stroke();
      }
      ctx.lineCap = 'round';

      if (isActiveGlow) {
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        const segs = 5;
        for (let i = 0; i <= segs; i++) {
          const frac = i / segs;
          const jitter =
            i === 0 || i === segs
              ? 0
              : Math.sin(elapsed * 32 + i * 2.3) * 6.0;
          const px = base.x + dx * frac + nx * jitter;
          const py = base.y + dy * frac + ny * jitter;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    }
  } else if (style === 'ice') {
    if (weaponStyle === 'kama') {
      // Twin Glacial Kama: icy shaft + crescent-hooked crystalline sickle blade
      ctx.strokeStyle = colored ? '#0f1c26' : ink;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(tip.x - ux * 6, tip.y - uy * 6);
      ctx.stroke();

      const head = {x: tip.x - ux * 7, y: tip.y - uy * 7};
      const hookEnd = {x: tip.x + nx * 24 - ux * 8, y: tip.y + ny * 24 - uy * 8};
      ctx.fillStyle = colored ? '#38bdf8' : ink;
      ctx.beginPath();
      ctx.moveTo(head.x - ux * 3, head.y - uy * 3);
      ctx.quadraticCurveTo(head.x + ux * 9 + nx * 12, head.y + uy * 9 + ny * 12, hookEnd.x, hookEnd.y);
      ctx.quadraticCurveTo(head.x + nx * 8 - ux * 3, head.y + ny * 8 - uy * 3, head.x + ux * 2, head.y + uy * 2);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#ffffff' : '#e0f2fe';
        ctx.lineWidth = isActiveGlow ? 2.1 : 1.4;
        ctx.stroke();
      }
    } else {
      // Twin Sai: front sai (off-hand sai drawn on back arm)
      drawSai(
        ctx,
        base,
        tip,
        facing,
        isEnergized,
        isActiveGlow,
        spec.accentPrimary,
        spec.accentSecondary,
        inkOverride,
      );
    }
  } else if (style === 'light') {
    if (weaponStyle === 'tonfa') {
      // Solar Gold Tonfa: forearm baton + perpendicular side handle + gold end ferrules
      const grip = {x: base.x + ux * (len * 0.28), y: base.y + uy * (len * 0.28)};
      ctx.strokeStyle = colored ? '#1e160d' : ink;
      ctx.lineWidth = 5.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x - ux * 10, base.y - uy * 10);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();

      // Side handle extending toward hand
      ctx.strokeStyle = colored ? '#f59e0b' : ink;
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      ctx.moveTo(grip.x, grip.y);
      ctx.lineTo(grip.x - nx * 12, grip.y - ny * 12);
      ctx.stroke();

      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#ffffff' : '#fde047';
        ctx.lineWidth = 6.2;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(base.x - ux * 10, base.y - uy * 10);
        ctx.lineTo(base.x - ux * 4, base.y - uy * 4);
        ctx.moveTo(tip.x - ux * 8, tip.y - uy * 8);
        ctx.lineTo(tip.x, tip.y);
        ctx.stroke();
      }
    } else {
    // Sora's Nunchaku: twin rods banded in gleaming solar gold connected by bright golden chain
    const gripEnd = {x: base.x + ux * 22, y: Math.min(FLOOR_Y - 2, base.y + uy * 22)};
    const swing =
      isActiveGlow || isEnergized
        ? Math.sin(elapsed * 22) * 8
        : Math.sin(elapsed * 5) * 4;
    const secondStart = {
      x: base.x + ux * 31 + nx * swing * 0.4,
      y: Math.min(FLOOR_Y - 2, base.y + uy * 31 + ny * swing * 0.4),
    };
    const outerTip = {
      x: tip.x + nx * swing,
      y: Math.min(FLOOR_Y - 2, tip.y + ny * swing),
    };

    ctx.strokeStyle = colored ? '#1e160d' : ink;
    ctx.lineWidth = 5.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(gripEnd.x, gripEnd.y);
    ctx.stroke();

    if (colored) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 6.0;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x + ux * 4.5, base.y + uy * 4.5);
      ctx.moveTo(gripEnd.x - ux * 5, gripEnd.y - uy * 5);
      ctx.lineTo(gripEnd.x, gripEnd.y);
      ctx.stroke();
      ctx.lineCap = 'round';
    }

    // Golden chain link
    ctx.save();
    ctx.strokeStyle = colored ? '#fbbf24' : ink;
    ctx.lineWidth = 2.8;
    ctx.setLineDash([3, 2.4]);
    ctx.beginPath();
    ctx.moveTo(gripEnd.x, gripEnd.y);
    ctx.lineTo(secondStart.x, secondStart.y);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = colored ? '#1e160d' : ink;
    ctx.lineWidth = 5.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(secondStart.x, secondStart.y);
    ctx.lineTo(outerTip.x, outerTip.y);
    ctx.stroke();

    if (colored) {
      const odx = outerTip.x - secondStart.x;
      const ody = outerTip.y - secondStart.y;
      const olen = Math.hypot(odx, ody) || 1;
      const oux = odx / olen;
      const ouy = ody / olen;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 6.0;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(secondStart.x, secondStart.y);
      ctx.lineTo(secondStart.x + oux * 5, secondStart.y + ouy * 5);
      ctx.moveTo(outerTip.x - oux * 6, outerTip.y - ouy * 6);
      ctx.lineTo(outerTip.x, outerTip.y);
      ctx.stroke();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = isActiveGlow ? 2.4 : 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(outerTip.x - oux * 9, outerTip.y - ouy * 9);
      ctx.lineTo(outerTip.x, outerTip.y);
      ctx.stroke();
    }
    }
  } else if (style === 'wood') {
    if (weaponStyle === 'glaive') {
      // Broad emerald willow Leaf Glaive (Guandao)
      const headStart = {x: tip.x - ux * 32, y: tip.y - uy * 32};
      ctx.strokeStyle = colored ? '#141c13' : ink;
      ctx.lineWidth = 5.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(headStart.x, headStart.y);
      ctx.stroke();

      const gTip = {x: tip.x + ux * 10, y: tip.y + uy * 10};
      ctx.fillStyle = colored ? '#14532d' : ink;
      ctx.beginPath();
      ctx.moveTo(headStart.x - nx * 2.5, headStart.y - ny * 2.5);
      ctx.lineTo(gTip.x, gTip.y);
      ctx.quadraticCurveTo(
        headStart.x + ux * 18 + nx * 13,
        headStart.y + uy * 18 + ny * 13,
        headStart.x + nx * 4.5,
        headStart.y + ny * 4.5,
      );
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#ecfccb' : '#4ade80';
        ctx.lineWidth = isActiveGlow ? 2.2 : 1.6;
        ctx.stroke();
      }
    } else {
    // Ren's Sansetsukon (Three-Section Staff): 3 solid-ink bamboo-wood batons joined by emerald-lime chains
    const flex =
      (isActiveGlow || isEnergized ? 11 : 4.5) * Math.sin(elapsed * (isActiveGlow ? 20 : 5.5));
    const j1 = {
      x: base.x + dx * 0.34 + nx * flex * 0.45,
      y: base.y + dy * 0.34 + ny * flex * 0.45,
    };
    const j2 = {
      x: base.x + dx * 0.68 - nx * flex * 0.65,
      y: base.y + dy * 0.68 - ny * flex * 0.65,
    };
    const segTip = {
      x: tip.x + nx * flex * 0.85,
      y: tip.y + ny * flex * 0.85,
    };

    const drawStaffRod = (a: Vec2, b: Vec2) => {
      ctx.strokeStyle = colored ? '#141c13' : ink;
      ctx.lineWidth = 5.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (colored) {
        const rdx = b.x - a.x;
        const rdy = b.y - a.y;
        const rlen = Math.hypot(rdx, rdy) || 1;
        const rux = rdx / rlen;
        const ruy = rdy / rlen;
        ctx.strokeStyle = getColorblindAssist() ? '#84cc16' : '#22c55e';
        ctx.lineWidth = 5.8;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x + rux * 4.5, a.y + ruy * 4.5);
        ctx.moveTo(b.x - rux * 4.5, b.y - ruy * 4.5);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    };

    drawStaffRod(base, {x: j1.x - ux * 3.5, y: j1.y - uy * 3.5});
    drawStaffRod({x: j1.x + ux * 3.5, y: j1.y + uy * 3.5}, {x: j2.x - ux * 3.5, y: j2.y - uy * 3.5});
    drawStaffRod({x: j2.x + ux * 3.5, y: j2.y + uy * 3.5}, segTip);

    ctx.strokeStyle = colored
      ? getColorblindAssist()
        ? '#d9f99d'
        : '#bef264'
      : ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(j1.x - ux * 3.5, j1.y - uy * 3.5);
    ctx.lineTo(j1.x + ux * 3.5, j1.y + uy * 3.5);
    ctx.moveTo(j2.x - ux * 3.5, j2.y - uy * 3.5);
    ctx.lineTo(j2.x + ux * 3.5, j2.y + uy * 3.5);
    ctx.stroke();
    }
  } else if (style === 'metal') {
    if (weaponStyle === 'dual_sabers') {
      // Heavy-curved steel twin dao saber
      const guardPos = {x: base.x + ux * 13, y: base.y + uy * 13};
      ctx.strokeStyle = colored ? '#1e293b' : ink;
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(guardPos.x, guardPos.y);
      ctx.stroke();

      ctx.strokeStyle = colored ? '#f43f5e' : ink;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(guardPos.x - nx * 7, guardPos.y - ny * 7);
      ctx.lineTo(guardPos.x + nx * 7, guardPos.y + ny * 7);
      ctx.stroke();

      ctx.fillStyle = colored ? '#334155' : ink;
      ctx.beginPath();
      ctx.moveTo(guardPos.x - nx * 2.5, guardPos.y - ny * 2.5);
      ctx.quadraticCurveTo(
        (guardPos.x + tip.x) * 0.5 - nx * 3.5,
        (guardPos.y + tip.y) * 0.5 - ny * 3.5,
        tip.x + ux * 4,
        tip.y + uy * 4,
      );
      ctx.quadraticCurveTo(
        (guardPos.x + tip.x) * 0.5 + nx * 8.5,
        (guardPos.y + tip.y) * 0.5 + ny * 8.5,
        guardPos.x + nx * 3.6,
        guardPos.y + ny * 3.6,
      );
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#ffffff' : '#e2e8f0';
        ctx.lineWidth = isActiveGlow ? 2.2 : 1.5;
        ctx.stroke();
      }
    } else {
      drawHookSword(
        ctx,
        base,
        tip,
        facing,
        isEnergized,
        isActiveGlow,
        spec.accentPrimary,
        spec.accentSecondary,
        inkOverride,
      );
    }
  } else if (style === 'magma') {
    if (weaponStyle === 'tetsubo') {
      // Obsidian Tetsubo: spiked molten war-club
      const clubBase = {x: base.x + ux * 11, y: base.y + uy * 11};
      ctx.strokeStyle = colored ? '#1c100d' : ink;
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(clubBase.x, clubBase.y);
      ctx.stroke();

      ctx.fillStyle = colored ? '#2b110d' : ink;
      ctx.beginPath();
      ctx.moveTo(clubBase.x - nx * 3.8, clubBase.y - ny * 3.8);
      ctx.lineTo(tip.x - nx * 8.2, tip.y - ny * 8.2);
      ctx.lineTo(tip.x + ux * 3, tip.y + uy * 3);
      ctx.lineTo(tip.x + nx * 8.2, tip.y + ny * 8.2);
      ctx.lineTo(clubBase.x + nx * 3.8, clubBase.y + ny * 3.8);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#fef08a' : '#fb923c';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#fb923c';
        for (let s = 0; s < 3; s++) {
          const sx = clubBase.x + ux * (len * (0.28 + s * 0.22));
          const sy = clubBase.y + uy * (len * (0.28 + s * 0.22));
          ctx.beginPath();
          ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      drawMagmaAxe(
        ctx,
        base,
        tip,
        facing,
        isEnergized,
        isActiveGlow,
        spec.accentPrimary,
        spec.accentSecondary,
        inkOverride,
      );
    }
  } else if (style === 'venom') {
    if (weaponStyle === 'kunai') {
      // Twin Kunai: ring pommel + leaf-diamond toxin dagger
      ctx.strokeStyle = colored ? '#a855f7' : ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(base.x - ux * 3, base.y - uy * 3, 4.0, 0, Math.PI * 2);
      ctx.stroke();

      const gripEnd = {x: base.x + ux * 12, y: base.y + uy * 12};
      ctx.strokeStyle = colored ? '#1e0b2b' : ink;
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(gripEnd.x, gripEnd.y);
      ctx.stroke();

      ctx.fillStyle = colored ? '#3b0764' : ink;
      ctx.beginPath();
      ctx.moveTo(gripEnd.x, gripEnd.y);
      ctx.lineTo(gripEnd.x + ux * 7 - nx * 5.8, gripEnd.y + uy * 7 - ny * 5.8);
      ctx.lineTo(tip.x + ux * 3, tip.y + uy * 3);
      ctx.lineTo(gripEnd.x + ux * 7 + nx * 5.8, gripEnd.y + uy * 7 + ny * 5.8);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#ecfccb' : '#bef264';
        ctx.lineWidth = isActiveGlow ? 2.0 : 1.4;
        ctx.stroke();
      }
    } else {
    const isOpenFan =
      !action ||
      action === 'attack_light' ||
      action === 'attack_heavy' ||
      action === 'skill' ||
      action === 'surge' ||
      action === 'surge_freeze' ||
      action === 'intro' ||
      action === 'victory';
    drawWarFan(
      ctx,
      base,
      tip,
      facing,
      isOpenFan,
      isEnergized,
      isActiveGlow,
      spec.accentPrimary,
      spec.accentSecondary,
      inkOverride,
    );
    }
  } else {
    // Wind Style: front dagger or Twin Tanto (back blade drawn on back arm)
    if (weaponStyle === 'tanto') {
      const hiltEnd = {x: base.x + ux * 12, y: base.y + uy * 12};
      ctx.strokeStyle = colored ? '#111916' : ink;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(hiltEnd.x, hiltEnd.y);
      ctx.stroke();

      ctx.fillStyle = colored ? '#064e3b' : ink;
      ctx.beginPath();
      ctx.moveTo(hiltEnd.x - nx * 2.8, hiltEnd.y - ny * 2.8);
      ctx.lineTo(tip.x - ux * 7 - nx * 2.6, tip.y - uy * 7 - ny * 2.6);
      ctx.lineTo(tip.x + ux * 3, tip.y + uy * 3);
      ctx.lineTo(hiltEnd.x + nx * 3.0, hiltEnd.y + ny * 3.0);
      ctx.closePath();
      ctx.fill();
      if (colored) {
        ctx.strokeStyle = isActiveGlow ? '#ecfdf5' : '#6ee7b7';
        ctx.lineWidth = isActiveGlow ? 2.1 : 1.4;
        ctx.stroke();
      }
    } else {
      drawDagger(
        ctx,
        base,
        tip,
        facing,
        isEnergized,
        isActiveGlow,
        spec.accentPrimary,
        spec.accentSecondary,
        inkOverride,
      );
    }
  }

  ctx.restore();
}

interface ElementalStatusDrawFlags {
  isBurned?: boolean;
  isCrackedGuard?: boolean;
  isSoaked?: boolean;
  isTailwind?: boolean;
  isGaleLift?: boolean;
  isShocked?: boolean;
  isChilled?: boolean;
  isDazzled?: boolean;
  isVoidSiphon?: boolean;
  siphonTargetX?: number;
  isEntangled?: boolean;
  isBleeding?: boolean;
  isMeltdown?: boolean;
  isEnvenomed?: boolean;
}

function drawElementalStatusOverlays(
  ctx: CanvasRenderingContext2D,
  pose: WorldPose,
  facing: 1 | -1,
  elapsed: number,
  flags: ElementalStatusDrawFlags,
) {
  const anyActive =
    flags.isBurned ||
    flags.isCrackedGuard ||
    flags.isSoaked ||
    flags.isTailwind ||
    flags.isGaleLift ||
    flags.isShocked ||
    flags.isChilled ||
    flags.isDazzled ||
    flags.isVoidSiphon ||
    flags.isEntangled ||
    flags.isBleeding ||
    flags.isMeltdown ||
    flags.isEnvenomed;
  if (!anyActive) return;

  const gfx = getActiveGraphicsSettings();
  const cb = getColorblindAssist();
  const countScale =
    gfx.preset === 'low' ? 0.5 : gfx.preset === 'medium' ? 0.78 : 1;
  const footY = Math.max(pose.frontFoot.y, pose.backFoot.y) + 2;

  // Fire — Ignite • Burn: warm ember rim-tint + rising orange-gold embers
  if (flags.isBurned) {
    ctx.save();
    const pulse = 0.65 + 0.35 * Math.sin(elapsed * 14);
    ctx.strokeStyle = cb
      ? `rgba(251, 191, 36, ${0.65 * pulse})`
      : `rgba(251, 146, 60, ${0.58 * pulse})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(pose.chest.x, pose.chest.y + 18, 28, 48, 0, 0, Math.PI * 2);
    ctx.stroke();
    const embers = Math.max(3, Math.round(6 * countScale));
    for (let i = 0; i < embers; i++) {
      const p = (elapsed * 1.45 + i * 0.37) % 1;
      const ex = pose.chest.x + Math.sin(elapsed * 6 + i * 2.4) * (16 + p * 12);
      const ey = footY - 12 - p * 124;
      const r = (1 - p * 0.65) * 3.1;
      ctx.fillStyle = cb
        ? i % 2 === 0
          ? '#fbbf24'
          : '#fef08a'
        : i % 2 === 0
          ? '#fb923c'
          : '#fde047';
      ctx.globalAlpha = (1 - p) * 0.92;
      ctx.beginPath();
      ctx.arc(ex, ey, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Earth — Shatter • Cracked Guard: falling stone-amber grit + fracture tick marks
  if (flags.isCrackedGuard) {
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
    ctx.lineWidth = 1.6;
    const cx = pose.chest.x;
    const cy = pose.chest.y + 8;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 10);
    ctx.lineTo(cx - 5, cy - 2);
    ctx.lineTo(cx - 11, cy + 7);
    ctx.moveTo(cx + 12, cy - 6);
    ctx.lineTo(cx + 4, cy + 3);
    ctx.lineTo(cx + 10, cy + 12);
    ctx.stroke();
    const grit = Math.max(2, Math.round(5 * countScale));
    for (let i = 0; i < grit; i++) {
      const p = (elapsed * 1.3 + i * 0.41) % 1;
      const gx = pose.chest.x + ((i - grit * 0.5) * 14) + Math.sin(i * 4.1) * 5;
      const gy = pose.chest.y - 8 + p * p * 102;
      const s = 2.6 * (1 - p * 0.35);
      ctx.fillStyle = i % 2 === 0 ? '#f59e0b' : '#fde68a';
      ctx.globalAlpha = (1 - p) * 0.88;
      ctx.beginPath();
      ctx.moveTo(gx, gy - s);
      ctx.lineTo(gx + s, gy);
      ctx.lineTo(gx, gy + s);
      ctx.lineTo(gx - s, gy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Water — Riptide • Soaked: cascading cyan droplets + fluid floor ripple rings
  if (flags.isSoaked) {
    ctx.save();
    const rp = (elapsed * 1.8) % 1;
    ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - rp) * 0.72})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(pose.pelvis.x, footY, 20 + rp * 32, 5 + rp * 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    const drops = Math.max(3, Math.round(6 * countScale));
    for (let i = 0; i < drops; i++) {
      const p = (elapsed * 1.65 + i * 0.29) % 1;
      const dx = pose.chest.x + Math.sin(i * 3.1 + elapsed * 2.2) * 23;
      const dy = pose.head.y + 8 + p * 116;
      ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#bae6fd';
      ctx.globalAlpha = (1 - p * 0.8) * 0.85;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 4);
      ctx.quadraticCurveTo(dx + 2.8, dy + 1, dx, dy + 3.2);
      ctx.quadraticCurveTo(dx - 2.8, dy + 1, dx, dy - 4);
      ctx.fill();
    }
    ctx.restore();
  }

  // Wind (Self-Buff) — Zephyr • Tailwind: swirling emerald-white (or Colorblind sky-teal) ankle speed streaks
  if (flags.isTailwind) {
    ctx.save();
    const streaks = Math.max(2, Math.round(3 * countScale));
    for (let i = 0; i < streaks; i++) {
      const phase = elapsed * 8.5 + i * 2.1;
      const ay = footY - 12 - i * 11;
      const rx = 24 + Math.sin(phase) * 7;
      ctx.strokeStyle = cb
        ? i % 2 === 0
          ? 'rgba(45, 212, 191, 0.86)'
          : 'rgba(204, 251, 241, 0.78)'
        : i % 2 === 0
          ? 'rgba(52, 211, 153, 0.82)'
          : 'rgba(236, 253, 245, 0.72)';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(pose.pelvis.x - facing * 4, ay, rx, phase % (Math.PI * 2), (phase % (Math.PI * 2)) + 1.45);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Wind (Target) — Gale Lift: rising air spirals under launched/affected foe
  if (flags.isGaleLift) {
    ctx.save();
    const rings = Math.max(2, Math.round(3 * countScale));
    for (let i = 0; i < rings; i++) {
      const p = (elapsed * 2.0 + i * 0.33) % 1;
      const ry = footY + 4 - p * 68;
      ctx.strokeStyle = cb
        ? i % 2 === 0
          ? '#2dd4bf'
          : '#ccfbf1'
        : i % 2 === 0
          ? '#34d399'
          : '#d1fae5';
      ctx.globalAlpha = (1 - p) * 0.65;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(pose.pelvis.x + Math.sin(elapsed * 9 + i) * 5, ry, 28 - p * 9, 6.5, 0, 0.3, Math.PI * 1.45);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Lightning — Volt • Static Shock: crackling electric-yellow zig-zag sparks
  if (flags.isShocked) {
    ctx.save();
    const bolts = Math.max(2, Math.round(3 * countScale));
    const step = Math.floor(elapsed * 24);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.8;
    for (let b = 0; b < bolts; b++) {
      const seed = step * 17 + b * 31;
      const sx = pose.chest.x + Math.sin(seed * 1.3) * 20;
      const sy = pose.head.y + 12 + ((seed * 19) % 86);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(seed * 2.1) * 14, sy + 11);
      ctx.lineTo(sx - Math.sin(seed * 2.7) * 12, sy + 20);
      ctx.lineTo(sx + Math.sin(seed * 3.3) * 15, sy + 30);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Ice — Permafrost • Chill: icy-blue rim highlight + drifting pale-cyan frost crystals
  if (flags.isChilled) {
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.62)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(pose.chest.x, pose.chest.y + 18, 27, 47, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.8)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(pose.pelvis.x, footY, 36, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    const flakes = Math.max(3, Math.round(5 * countScale));
    for (let i = 0; i < flakes; i++) {
      const dropY = (elapsed * 42 + i * 26) % 98;
      const dropX = pose.chest.x + Math.sin(elapsed * 3.1 + i * 2.1) * 26;
      const s = 3.0;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.86)';
      ctx.beginPath();
      ctx.moveTo(dropX, pose.head.y + dropY - s);
      ctx.lineTo(dropX + s * 0.75, pose.head.y + dropY);
      ctx.lineTo(dropX, pose.head.y + dropY + s);
      ctx.lineTo(dropX - s * 0.75, pose.head.y + dropY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Light — Radiance • Solar Dazzle: ascending golden light motes + crisp prism sparkle
  if (flags.isDazzled) {
    ctx.save();
    const motes = Math.max(3, Math.round(6 * countScale));
    for (let i = 0; i < motes; i++) {
      const p = (elapsed * 1.15 + i * 0.27) % 1;
      const mx = pose.chest.x + Math.cos(elapsed * 3.6 + i * 2.0) * 25;
      const my = footY - 18 - p * 126;
      const s = 3.2 * (1 - p * 0.45);
      ctx.strokeStyle = i % 2 === 0 ? '#fef08a' : '#facc15';
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.92;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(mx - s, my);
      ctx.lineTo(mx + s, my);
      ctx.moveTo(mx, my - s);
      ctx.lineTo(mx, my + s);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Void — Eclipse • Void Siphon: dark-violet shadow tendrils drifting toward Kage
  if (flags.isVoidSiphon) {
    ctx.save();
    const towardX =
      flags.siphonTargetX !== undefined
        ? flags.siphonTargetX
        : pose.chest.x + facing * 130;
    const dir = towardX >= pose.chest.x ? 1 : -1;
    const tendrils = Math.max(2, Math.round(4 * countScale));
    for (let i = 0; i < tendrils; i++) {
      const p = (elapsed * 1.5 + i * 0.25) % 1;
      const startX = pose.chest.x + Math.sin(i * 2.5) * 10;
      const startY = pose.chest.y - 12 + i * 16;
      const span = Math.min(110, Math.abs(towardX - pose.chest.x) * 0.55 + 26);
      const tx = startX + dir * p * span;
      const ty = startY + Math.sin(elapsed * 8 + i * 1.9 + p * 5) * 9;
      ctx.strokeStyle = i % 2 === 0 ? '#a855f7' : '#d8b4fe';
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(tx - dir * 16, ty - Math.cos(elapsed * 7 + i) * 5);
      ctx.quadraticCurveTo(tx - dir * 8, ty + 4, tx, ty);
      ctx.stroke();
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.arc(tx, ty, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Wood — Overgrowth • Entangle: thorny vines coiled around ankles + drifting leaves
  if (flags.isEntangled) {
    ctx.save();
    ctx.strokeStyle = cb ? '#84cc16' : '#22c55e';
    ctx.lineWidth = 2.4;
    for (let v = 0; v < 2; v++) {
      const vy = footY - 8 - v * 12;
      ctx.beginPath();
      ctx.ellipse(pose.pelvis.x, vy, 30 - v * 5, 7, Math.sin(elapsed * 4 + v) * 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = cb ? '#d9f99d' : '#bef264';
    for (let l = 0; l < 4; l++) {
      const a = elapsed * 2.4 + l * 1.57;
      const lx = pose.pelvis.x + Math.cos(a) * 26;
      const ly = footY - 12 + Math.sin(a) * 6;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 4.2, 2.1, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Metal — Shatter-Edge • Bleed: sharp crimson slash ticks + falling blood droplets
  if (flags.isBleeding) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - 14, pose.chest.y - 6);
    ctx.lineTo(pose.chest.x + 12, pose.chest.y + 10);
    ctx.moveTo(pose.chest.x + 10, pose.chest.y - 10);
    ctx.lineTo(pose.chest.x - 8, pose.chest.y + 12);
    ctx.stroke();
    const drops = Math.max(2, Math.round(5 * countScale));
    for (let i = 0; i < drops; i++) {
      const p = (elapsed * 1.7 + i * 0.34) % 1;
      const dx = pose.chest.x + Math.sin(i * 2.9) * 16;
      const dy = pose.chest.y + 4 + p * 86;
      ctx.fillStyle = i % 2 === 0 ? '#f43f5e' : '#fda4af';
      ctx.globalAlpha = (1 - p) * 0.88;
      ctx.beginPath();
      ctx.arc(dx, dy, 2.4 * (1 - p * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Magma — Magma • Meltdown: superheated heat rim & molten lava drips
  if (flags.isMeltdown) {
    ctx.save();
    const pulse = 0.65 + 0.35 * Math.sin(elapsed * 16);
    ctx.strokeStyle = cb
      ? `rgba(244, 63, 94, ${0.72 * pulse})`
      : `rgba(239, 68, 68, ${0.65 * pulse})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(pose.chest.x, pose.chest.y + 16, 29, 49, 0, 0, Math.PI * 2);
    ctx.stroke();
    const blobs = Math.max(2, Math.round(5 * countScale));
    for (let i = 0; i < blobs; i++) {
      const p = (elapsed * 1.2 + i * 0.42) % 1;
      const mx = pose.chest.x + Math.sin(i * 3.7 + elapsed) * 18;
      const my = pose.chest.y + p * 92;
      ctx.fillStyle = cb
        ? i % 2 === 0
          ? '#e11d48'
          : '#fb7185'
        : i % 2 === 0
          ? '#ef4444'
          : '#fb923c';
      ctx.globalAlpha = (1 - p) * 0.88;
      ctx.beginPath();
      ctx.arc(mx, my, 3.0 * (1 - p * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Venom — Miasma • Neuro-Venom: rising toxic violet/lime mist spores
  if (flags.isEnvenomed) {
    ctx.save();
    const spores = Math.max(3, Math.round(6 * countScale));
    for (let i = 0; i < spores; i++) {
      const p = (elapsed * 1.1 + i * 0.28) % 1;
      const sx = pose.chest.x + Math.sin(elapsed * 4.5 + i * 2.2) * 24;
      const sy = footY - 14 - p * 118;
      ctx.fillStyle = i % 2 === 0 ? '#a855f7' : '#bef264';
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8 * (1 - p * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Draws the subtle, crisp reference-style under-foot ground glow with a small
 * upward center pointer (▲) right on the dark dojo floor edge (zero ctx.shadowBlur).
 * Golden-amber for P1 / showcased fighter; cool cyan for P2 in Local 2-Player.
 */
function drawUnderFootIndicator(
  ctx: CanvasRenderingContext2D,
  x: number,
  floorY: number,
  variant: 'p1' | 'p2',
  scale = 1,
  alpha = 1,
): void {
  if (alpha <= 0.02) return;
  const rx = 46 * scale;
  const ry = 7.2 * scale;
  const y = floorY + 2.5;
  const isP1 = variant === 'p1';

  ctx.save();
  ctx.globalAlpha = alpha;

  // Soft horizontal elliptical ambient glow beneath the floor line
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / Math.max(1, rx));
  const qRx = Math.max(8, Math.round(rx));
  const glow = getCachedRadialGradient(
    ctx,
    `footGlow:${isP1 ? 'p1' : 'p2'}:${qRx}`,
    0,
    0,
    qRx * 0.06,
    0,
    0,
    qRx,
    (g) => {
      if (isP1) {
        g.addColorStop(0, 'rgba(255, 250, 210, 0.96)');
        g.addColorStop(0.28, 'rgba(251, 191, 36, 0.82)');
        g.addColorStop(0.62, 'rgba(217, 119, 6, 0.34)');
        g.addColorStop(1, 'rgba(180, 83, 9, 0)');
      } else {
        g.addColorStop(0, 'rgba(236, 254, 255, 0.96)');
        g.addColorStop(0.28, 'rgba(34, 211, 238, 0.82)');
        g.addColorStop(0.62, 'rgba(8, 145, 178, 0.34)');
        g.addColorStop(1, 'rgba(14, 116, 144, 0)');
      }
    },
  );
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Sharp luminous highlight bar hugging the floor seam
  const seamW = 36 * scale;
  const qSeamW = Math.max(8, Math.round(seamW));
  const seamGrad = getCachedLinearGradient(
    ctx,
    `footSeam:${isP1 ? 'p1' : 'p2'}:${qSeamW}`,
    -qSeamW,
    0,
    qSeamW,
    0,
    (g) => {
      if (isP1) {
        g.addColorStop(0, 'rgba(251, 191, 36, 0)');
        g.addColorStop(0.32, 'rgba(254, 240, 138, 0.72)');
        g.addColorStop(0.5, 'rgba(255, 253, 230, 0.98)');
        g.addColorStop(0.68, 'rgba(254, 240, 138, 0.72)');
        g.addColorStop(1, 'rgba(251, 191, 36, 0)');
      } else {
        g.addColorStop(0, 'rgba(34, 211, 238, 0)');
        g.addColorStop(0.32, 'rgba(165, 243, 252, 0.72)');
        g.addColorStop(0.5, 'rgba(240, 253, 255, 0.98)');
        g.addColorStop(0.68, 'rgba(165, 243, 252, 0.72)');
        g.addColorStop(1, 'rgba(34, 211, 238, 0)');
      }
    },
  );
  ctx.save();
  ctx.translate(x, floorY);
  ctx.fillStyle = seamGrad;
  ctx.fillRect(-seamW, -0.8, seamW * 2, 2.6 * Math.max(0.75, scale));
  ctx.restore();

  // Crisp small concave-sided upward center pointer (▲) directly on the floor seam
  const pw = 6.8 * Math.max(0.72, scale);
  const ph = 5.6 * Math.max(0.72, scale);
  ctx.fillStyle = isP1 ? '#fffbe6' : '#ecfeff';
  ctx.beginPath();
  ctx.moveTo(x - pw, floorY + 0.8);
  ctx.quadraticCurveTo(x - pw * 0.28, floorY - ph * 0.12, x, floorY - ph);
  ctx.quadraticCurveTo(x + pw * 0.28, floorY - ph * 0.12, x + pw, floorY + 0.8);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export function drawFighterSilhouette(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  pose: WorldPose,
  facing: 1 | -1,
  elapsed: number,
  options?: {
    alpha?: number;
    tint?: string;
    isEnergized?: boolean;
    isAttackGlow?: boolean;
    isBlock?: boolean;
    isPoiseCracked?: boolean;
    isHitFlash?: boolean;
    isIronWillFlash?: boolean;
    isDisarmed?: boolean;
    isDisarmFlash?: boolean;
    enchantment?: WeaponEnchantment;
    action?: FighterAction;
    actionTime?: number;
    actionDuration?: number;
    voidStance?: VoidStance;
    voidStanceFlashTimer?: number;
    isCounterStance?: boolean;
    isStoneArmor?: boolean;
    isMistSlow?: boolean;
    isSecondWindFlash?: boolean;
    isGlacialMirror?: boolean;
    isGlacialMirrorFlash?: boolean;
    isChilled?: boolean;
    isBurned?: boolean;
    isCrackedGuard?: boolean;
    isSoaked?: boolean;
    isTailwind?: boolean;
    isGaleLift?: boolean;
    isShocked?: boolean;
    isDazzled?: boolean;
    isVoidSiphon?: boolean;
    siphonTargetX?: number;
    isSolarFlareFlash?: boolean;
    isEntangled?: boolean;
    isBleeding?: boolean;
    isMeltdown?: boolean;
    isEnvenomed?: boolean;
    isSuperFreeze?: boolean;
    trailStyle?: TrailStyleId;
    weaponStyle?: WeaponVariantId;
    clothKey?: string;
    includeWeaponInTint?: boolean;
    isCritFlash?: boolean;
  },
) {
  const spec = FIGHTER_SPECS[style];
  const isVoidPhaseDodge =
    style === 'void' && options?.action === 'dodge' && !options?.tint;
  const phaseFlicker = isVoidPhaseDodge
    ? 0.42 + 0.52 * (Math.sin(elapsed * 58) > 0 ? 1 : 0.28)
    : 1;
  const alpha = (options?.alpha ?? 1) * phaseFlicker;
  const fill = options?.tint ?? '#070505';
  const isEnergized = options?.isEnergized ?? false;
  const isAttackGlow = options?.isAttackGlow ?? false;
  const isSuperFreeze = options?.isSuperFreeze ?? false;
  const introP =
    options?.action === 'intro'
      ? Math.max(0, Math.min(1, (options.actionTime ?? 0) / Math.max(0.01, options.actionDuration ?? 1.8)))
      : 0;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Subtle weapon enchantment aura around weapon tip
  if (options?.enchantment && !options?.tint && !options?.isDisarmed) {
    const ench = ENCHANTMENT_SPECS[options.enchantment];
    const aura = getCachedRadialGradient(
      ctx,
      `enchAura:${options.enchantment}`,
      0,
      0,
      2,
      0,
      0,
      36,
      (g) => {
        g.addColorStop(0, ench.glowColor);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      },
    );
    ctx.save();
    ctx.translate(pose.weaponTip.x, pose.weaponTip.y);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Void Stance Shift flash ring around Kage when switching elemental stances
  if (
    style === 'void' &&
    options?.voidStance &&
    options.voidStanceFlashTimer &&
    options.voidStanceFlashTimer > 0 &&
    !options?.tint
  ) {
    const stanceSpec = FIGHTER_SPECS[options.voidStance];
    const t = Math.min(1, options.voidStanceFlashTimer / 0.55);
    const radius = 58 + (1 - t) * 46;
    ctx.save();
    ctx.strokeStyle = stanceSpec.accentSecondary;
    ctx.globalAlpha = alpha * t * 0.9;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pose.chest.x, pose.chest.y + 16, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Surge aura if meter is 100%
  if (isEnergized && !options?.tint) {
    const auraColor =
      style === 'fire'
        ? 'rgba(255, 90, 30, 0.25)'
        : style === 'earth'
          ? 'rgba(245, 158, 11, 0.25)'
          : style === 'water'
            ? 'rgba(6, 182, 212, 0.26)'
            : style === 'lightning'
              ? 'rgba(168, 85, 247, 0.28)'
              : style === 'ice'
                ? 'rgba(56, 189, 248, 0.28)'
                : style === 'light'
                  ? 'rgba(250, 204, 21, 0.28)'
                  : style === 'void'
                    ? 'rgba(192, 38, 211, 0.3)'
                    : style === 'wood'
                      ? 'rgba(34, 197, 94, 0.26)'
                      : style === 'metal'
                        ? 'rgba(226, 232, 240, 0.26)'
                        : style === 'magma'
                          ? 'rgba(239, 68, 68, 0.28)'
                          : style === 'venom'
                            ? 'rgba(168, 85, 247, 0.28)'
                            : 'rgba(52, 211, 153, 0.24)';
    const aura = getCachedRadialGradient(
      ctx,
      `surgeAura:${style}`,
      0,
      0,
      10,
      0,
      0,
      82,
      (g) => {
        g.addColorStop(0, auraColor);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      },
    );
    ctx.save();
    ctx.translate(pose.chest.x, pose.chest.y + 12);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 82, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = fill;
  // Pure solid-ink silhouette policy: never stroke interior limb/garment seams
  ctx.strokeStyle = 'transparent';
  ctx.lineWidth = 0;
  void isSuperFreeze;

  // Round 1 Silhouette Entrance elemental canvas effects
  if (options?.action === 'intro' && !options?.tint) {
    const baseY = FLOOR_Y;
    const baseX = pose.pelvis.x;
    ctx.save();
    ctx.globalAlpha = 1;
    if (style === 'fire' && introP < 0.78) {
      const fade = introP < 0.14 ? introP / 0.14 : Math.max(0, 1 - (introP - 0.42) / 0.36);
      const glow = ctx.createRadialGradient(baseX, baseY - 26, 8, baseX, baseY - 38, 108);
      glow.addColorStop(0, `rgba(255, 115, 36, ${0.34 * fade})`);
      glow.addColorStop(0.6, `rgba(234, 88, 12, ${0.14 * fade})`);
      glow.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(baseX, baseY - 38, 108, 0, Math.PI * 2);
      ctx.fill();

      // Rising ember swirl arcs
      ctx.strokeStyle = `rgba(255, 175, 85, ${0.65 * fade})`;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        const yOff = ((introP * 190 + i * 52) % 150);
        const w = 44 - yOff * 0.18;
        ctx.beginPath();
        ctx.ellipse(baseX, baseY - 12 - yOff, Math.max(12, w), 8, 0, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
    } else if (style === 'earth' && introP >= 0.27 && introP < 0.68) {
      const t = (introP - 0.27) / 0.41;
      const fade = 1 - t;
      const rx = 28 + t * 145;
      const ry = 8 + t * 22;
      ctx.strokeStyle = `rgba(245, 158, 11, ${0.72 * fade})`;
      ctx.lineWidth = Math.max(1.2, 5.2 * fade);
      ctx.beginPath();
      ctx.ellipse(baseX, baseY - 2, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `rgba(214, 192, 156, ${0.26 * fade})`;
      ctx.beginPath();
      ctx.ellipse(baseX, baseY - 4, rx * 0.85, ry * 0.72, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    } else if (style === 'water' && introP < 0.66) {
      const fade = introP < 0.12 ? introP / 0.12 : Math.max(0, 1 - (introP - 0.36) / 0.3);
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.62 * fade})`;
      for (let i = 0; i < 3; i++) {
        const rise = introP * 165;
        const ry = 10 + i * 3;
        const y = baseY - 18 - ((rise + i * 44) % 155);
        const rx = 46 - i * 8 + Math.sin(elapsed * 8 + i) * 5;
        ctx.lineWidth = 2.8 - i * 0.5;
        ctx.beginPath();
        ctx.ellipse(baseX, y, rx, ry, (i - 1) * 0.14 * facing, Math.PI * 0.05, Math.PI * 1.15);
        ctx.stroke();
      }
    } else if (style === 'wind' && introP < 0.62) {
      const fade = introP < 0.1 ? introP / 0.1 : Math.max(0, 1 - (introP - 0.3) / 0.32);
      ctx.strokeStyle = `rgba(110, 231, 183, ${0.68 * fade})`;
      for (let i = 0; i < 5; i++) {
        const y = baseY - 26 - i * 28;
        const shift = ((introP * 240 + i * 38) % 160) - 90;
        const x1 = baseX + (shift - 65) * facing;
        const x2 = baseX + (shift + 55) * facing;
        ctx.lineWidth = i % 2 === 0 ? 2.6 : 1.7;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.quadraticCurveTo((x1 + x2) * 0.5, y - 8 + (i % 2) * 16, x2, y);
        ctx.stroke();
      }
    } else if (style === 'lightning') {
      if (introP < 0.36) {
        const t = introP / 0.36;
        const fade = t < 0.18 ? t / 0.18 : Math.max(0, 1 - (t - 0.18) / 0.82);
        const flash = ctx.createLinearGradient(baseX, baseY - 420, baseX, baseY);
        flash.addColorStop(0, `rgba(167, 139, 250, ${0.1 * fade})`);
        flash.addColorStop(0.55, `rgba(196, 181, 253, ${0.42 * fade})`);
        flash.addColorStop(1, `rgba(224, 242, 254, ${0.58 * fade})`);
        ctx.fillStyle = flash;
        ctx.fillRect(baseX - 38 * fade, baseY - 420, 76 * fade, 420);

        ctx.strokeStyle = `rgba(245, 243, 255, ${0.95 * fade})`;
        ctx.lineWidth = 5.5 * fade + 1.5;
        ctx.beginPath();
        ctx.moveTo(baseX - 18 * facing, baseY - 430);
        const segs = 8;
        for (let s = 1; s < segs; s++) {
          const sy = baseY - 430 + (430 * s) / segs;
          const jitter = Math.sin(s * 17.3 + Math.floor(introP * 26) * 3.1) * 26;
          ctx.lineTo(baseX + jitter, sy);
        }
        ctx.lineTo(baseX, baseY - 2);
        ctx.stroke();
      }
      if (introP >= 0.65 && introP < 0.9) {
        const t = (introP - 0.65) / 0.25;
        const fade = 1 - t;
        const sx = baseX + 28 * facing;
        ctx.strokeStyle = `rgba(196, 181, 253, ${0.85 * fade})`;
        ctx.lineWidth = 2.4 * fade + 0.8;
        ctx.beginPath();
        ctx.ellipse(sx, baseY - 2, 16 + t * 52, 5 + t * 11, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (style === 'ice' && introP < 0.78) {
      const fade = introP < 0.1 ? introP / 0.1 : Math.max(0, 1 - (introP - 0.45) / 0.33);
      const trailLen = 175 * Math.min(1, introP * 2.1);
      const startX = baseX - trailLen * facing;
      const grad = ctx.createLinearGradient(startX, baseY, baseX + 18 * facing, baseY);
      grad.addColorStop(0, 'rgba(125, 211, 252, 0)');
      grad.addColorStop(0.7, `rgba(186, 230, 253, ${0.52 * fade})`);
      grad.addColorStop(1, `rgba(224, 242, 254, ${0.78 * fade})`);
      ctx.fillStyle = grad;
      ctx.fillRect(Math.min(startX, baseX), baseY - 7, Math.abs(baseX - startX) + 14, 7);

      // Shimmering frost diamond shards
      ctx.fillStyle = `rgba(224, 242, 254, ${0.78 * fade})`;
      for (let i = 0; i < 6; i++) {
        const cx = baseX - (18 + i * 24) * facing;
        const cy = baseY - 5 - (i % 3) * 7;
        const sz = 4.5 - i * 0.45;
        ctx.beginPath();
        ctx.moveTo(cx, cy - sz);
        ctx.lineTo(cx + sz * 0.65, cy);
        ctx.lineTo(cx, cy + sz);
        ctx.lineTo(cx - sz * 0.65, cy);
        ctx.closePath();
        ctx.fill();
      }
    } else if (style === 'light' && introP < 0.9) {
      const fade = introP < 0.14 ? introP / 0.14 : Math.max(0, 1 - (introP - 0.56) / 0.34);
      const beamGrad = ctx.createLinearGradient(baseX - 30 * facing, baseY - 410, baseX, baseY);
      beamGrad.addColorStop(0, `rgba(254, 249, 195, ${0.06 * fade})`);
      beamGrad.addColorStop(0.45, `rgba(254, 240, 138, ${0.24 * fade})`);
      beamGrad.addColorStop(1, `rgba(250, 204, 21, ${0.34 * fade})`);
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(baseX - 58 * facing - 36, baseY - 410);
      ctx.lineTo(baseX - 58 * facing + 36, baseY - 410);
      ctx.lineTo(baseX + 76, baseY);
      ctx.lineTo(baseX - 76, baseY);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = `rgba(254, 240, 138, ${0.35 * fade})`;
      ctx.beginPath();
      ctx.ellipse(baseX, baseY - 2, 74, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'void' && introP < 0.72) {
      const fade = introP < 0.12 ? introP / 0.12 : Math.max(0, 1 - (introP - 0.44) / 0.28);
      const riftY = baseY - 236;
      const openScale = introP < 0.18 ? 0.35 + (introP / 0.18) * 0.65 : Math.max(0.15, fade);
      const rx = 68 * openScale;
      const ry = 22 * openScale;

      const outer = ctx.createRadialGradient(baseX, riftY, rx * 0.18, baseX, riftY, rx * 1.45);
      outer.addColorStop(0, `rgba(12, 4, 24, ${0.94 * fade})`);
      outer.addColorStop(0.55, `rgba(147, 51, 234, ${0.42 * fade})`);
      outer.addColorStop(1, 'rgba(88, 28, 135, 0)');
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.ellipse(baseX, riftY, rx * 1.45, ry * 1.85, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(6, 2, 14, ${0.96 * fade})`;
      ctx.strokeStyle = `rgba(232, 121, 249, ${0.88 * fade})`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(baseX, riftY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (style === 'wood' && introP < 0.72) {
      const fade = introP < 0.14 ? introP / 0.14 : Math.max(0, 1 - (introP - 0.42) / 0.3);
      ctx.strokeStyle = `rgba(34, 197, 94, ${0.7 * fade})`;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(baseX, baseY - 24 - i * 32, 42 - i * 8, 9, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (style === 'metal' && introP < 0.68) {
      const fade = introP < 0.12 ? introP / 0.12 : Math.max(0, 1 - (introP - 0.38) / 0.3);
      ctx.strokeStyle = `rgba(226, 232, 240, ${0.8 * fade})`;
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) {
        const a = introP * 8 + (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.arc(baseX, baseY - 82, 54, a, a + 0.8);
        ctx.stroke();
      }
    } else if (style === 'magma' && introP >= 0.28 && introP < 0.7) {
      const t = (introP - 0.28) / 0.42;
      const fade = 1 - t;
      ctx.strokeStyle = `rgba(251, 146, 60, ${0.8 * fade})`;
      ctx.lineWidth = 4 * fade + 1;
      ctx.beginPath();
      ctx.ellipse(baseX, baseY - 2, 26 + t * 130, 8 + t * 18, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (style === 'venom' && introP < 0.72) {
      const fade = introP < 0.12 ? introP / 0.12 : Math.max(0, 1 - (introP - 0.4) / 0.32);
      ctx.fillStyle = `rgba(168, 85, 247, ${0.32 * fade})`;
      ctx.beginPath();
      ctx.ellipse(baseX, baseY - 38, 72, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Victory Pose background elemental halos (Kage Eclipse & Sora Temple Halo)
  if (options?.action === 'victory' && !options?.tint) {
    if (style === 'void') {
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.4);
      const ex = pose.chest.x - 4 * facing;
      const ey = pose.chest.y + 4;
      const outer = ctx.createRadialGradient(ex, ey, 16, ex, ey, 78 + pulse * 10);
      outer.addColorStop(0, 'rgba(20, 6, 36, 0.72)');
      outer.addColorStop(0.58, `rgba(147, 51, 234, ${0.38 + pulse * 0.14})`);
      outer.addColorStop(1, 'rgba(88, 28, 135, 0)');
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.arc(ex, ey, 84, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(217, 70, 239, ${0.68 + pulse * 0.25})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(ex, ey, 46 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (style === 'light') {
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.8);
      const hx = pose.head.x - 2 * facing;
      const hy = pose.head.y - 3;
      const haloGrad = ctx.createRadialGradient(hx, hy, 8, hx, hy, 54);
      haloGrad.addColorStop(0, `rgba(254, 240, 138, ${0.34 + pulse * 0.12})`);
      haloGrad.addColorStop(0.65, 'rgba(250, 204, 21, 0.14)');
      haloGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(hx, hy, 54, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(254, 240, 138, ${0.72 + pulse * 0.2})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(hx, hy, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  const build = FIGHTER_ANATOMY[style];
  const gfx = getActiveGraphicsSettings();
  const cbAssist = getColorblindAssist();
  const isLowGfx = gfx.preset === 'low';
  const isGroundedStance =
    options?.action === 'idle' ||
    options?.action === 'block' ||
    options?.action === 'crouch' ||
    options?.action === 'victory';
  const isOpenPalm =
    Boolean(options?.isBlock) ||
    (style === 'wind' && !options?.isAttackGlow) ||
    (style === 'ice' && options?.action === 'idle');

  // 0. Flowing rear garments (Kage dual Verlet void-cloak tails, Yuki/Sora split-tunic hems)
  drawFighterBackGarments(ctx, style, pose, facing, elapsed, fill, activeFrameWindX, {
    clothKey: options?.clothKey,
    isTinted: Boolean(options?.tint),
    accentColor: spec.accentPrimary,
    isLowGfx,
    showStroke: false,
  });

  // 1. Back leg (sculpted thigh & calf + draped garment + arched tabi boot)
  ctx.fillStyle = fill;
  const clampFeet = options?.action === 'knockdown' || options?.action === 'ko';
  drawSculptedLimb(
    ctx,
    pose.backHip,
    pose.backKnee,
    build.thighA * 0.94,
    build.thighB * 0.94,
    0.42,
    build.thighBulge * facing,
    build.thighBulge * 0.45 * -facing,
  );
  drawSculptedLimb(
    ctx,
    pose.backKnee,
    pose.backFoot,
    build.shinA * 0.94,
    build.shinB * 0.94,
    0.34,
    0.4 * facing,
    build.shinBulge * 0.92 * facing,
  );
  drawLegGarmentDrape(ctx, style, pose.backHip, pose.backKnee, facing, null, pose.backFoot);
  drawTabiBoot(ctx, pose.backKnee, pose.backFoot, facing, build, clampFeet, isGroundedStance, null);

  // 2. Back arm (contoured bicep/forearm + hand silhouette) + Wind/Ice off-hand weapon
  drawSculptedLimb(
    ctx,
    pose.backShoulder,
    pose.backElbow,
    build.upperArmA * 0.92,
    build.upperArmB * 0.92,
    0.44,
    build.armBulge * facing,
    build.armBulge * 0.55 * -facing,
  );
  drawSculptedLimb(
    ctx,
    pose.backElbow,
    pose.backHand,
    build.forearmA * 0.92,
    build.forearmB * 0.92,
    0.36,
    build.armBulge * 0.5 * facing,
    0.4,
    null,
    build.bracerFlare * 0.8,
  );
  drawHandSilhouette(ctx, pose.backElbow, pose.backHand, build, isOpenPalm);
  const isPlainSilhouette = Boolean(options?.tint);
  if (
    (style === 'wind' ||
      style === 'ice' ||
      style === 'metal' ||
      style === 'magma' ||
      style === 'venom' ||
      style === 'void') &&
    !options?.isDisarmed
  ) {
    const offhandTint =
      options?.tint && options?.includeWeaponInTint
        ? options.tint
        : undefined;
    if (!options?.tint || options?.includeWeaponInTint) {
      drawWeapon(
        ctx,
        style,
        {
          ...pose,
          weaponBase: pose.backWeaponBase,
          weaponTip: pose.backWeaponTip,
        },
        facing,
        elapsed,
        isEnergized,
        isAttackGlow,
        offhandTint,
        options?.action,
        options?.weaponStyle,
      );
    }
  }

  // 3. Sculpted anatomical torso, neck column, shoulder guards & element-colored armor trims
  ctx.fillStyle = fill;
  drawSculptedTorso(ctx, pose, facing, build, {
    showStroke: false,
    innerFoldColor: null,
    accentColor: spec.accentPrimary,
    isTinted: isPlainSilhouette,
    style,
  });

  // Tetsu Earth Super Freeze: glowing amber tectonic cracks surging up torso
  if (isSuperFreeze && style === 'earth' && !options?.tint) {
    ctx.save();
    const pulse = 0.72 + Math.sin(elapsed * 24) * 0.28;
    ctx.strokeStyle = `rgba(253, 224, 71, ${pulse})`;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pose.pelvis.x - 4 * facing, pose.pelvis.y + 4);
    ctx.lineTo(pose.pelvis.x + 5 * facing, pose.pelvis.y - 12);
    ctx.lineTo(pose.chest.x - 6 * facing, pose.chest.y + 8);
    ctx.lineTo(pose.chest.x + 7 * facing, pose.chest.y - 6);
    ctx.moveTo(pose.chest.x - 6 * facing, pose.chest.y + 8);
    ctx.lineTo(pose.frontShoulder.x, pose.frontShoulder.y + 3);
    ctx.moveTo(pose.pelvis.x + 5 * facing, pose.pelvis.y - 12);
    ctx.lineTo(pose.backShoulder.x, pose.backShoulder.y + 4);
    ctx.stroke();
    ctx.restore();
  }

  // Sovereign Kurai: Subtle levitating crimson-eclipse wisps beneath feet
  if (!options?.tint && style === 'void' && options?.action !== 'ko') {
    ctx.save();
    const baseMistX = pose.pelvis.x;
    const baseMistY = Math.max(pose.frontFoot.y, pose.backFoot.y) + 10;
    for (let mi = 0; mi < 3; mi++) {
      const mPhase = elapsed * 2.8 + mi * 2.1;
      const mx = baseMistX + Math.sin(mPhase) * (16 + mi * 6);
      const my = baseMistY - ((elapsed * 22 + mi * 12) % 24);
      const ma = (1 - ((elapsed * 22 + mi * 12) % 24) / 24) * 0.34;
      ctx.fillStyle =
        mi % 2 === 0
          ? `rgba(225, 29, 72, ${ma})`
          : `rgba(168, 85, 247, ${ma * 1.15})`;
      ctx.beginPath();
      ctx.ellipse(mx, my, 12 - mi * 2, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Flowing obi sash / Wind scarf tail (4-node spring-damper Verlet chain when clothKey provided)
  if (!options?.tint) {
    const ck = options?.clothKey;
    if (style === 'wind') {
      const scarfColor = isPlainSilhouette
        ? fill
        : cbAssist
          ? '#2dd4bf'
          : '#10b981';
      if (ck) {
        const scarfNodes = stepClothChain(
          `${ck}_wind_scarf`,
          pose.chest.x - 4 * facing,
          pose.chest.y + 1,
          facing,
          elapsed,
          {
            nodes: 4,
            segLen: 16.5,
            gravity: 110,
            windX: activeFrameWindX * 2.1,
            flutterAmp: 270,
            flutterFreq: 12.2,
            restDirY: 0.14,
          },
        );
        drawTaperedClothRibbon(ctx, scarfNodes, 4.8, 1.5, scarfColor);
      } else {
        const wave = Math.sin(elapsed * 11 + facing) * 6;
        ctx.fillStyle = scarfColor;
        ctx.beginPath();
        ctx.moveTo(pose.chest.x - 4 * facing, pose.chest.y - 2);
        ctx.quadraticCurveTo(
          pose.chest.x - 28 * facing,
          pose.chest.y - 8 + wave * 0.6,
          pose.chest.x - 54 * facing,
          pose.chest.y + 6 + wave,
        );
        ctx.lineTo(pose.chest.x - 46 * facing, pose.chest.y + 15 + wave);
        ctx.quadraticCurveTo(
          pose.chest.x - 22 * facing,
          pose.chest.y + 4 + wave * 0.5,
          pose.chest.x - 2 * facing,
          pose.chest.y + 6,
        );
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = fill;
      }
    } else if (style !== 'void') {
      const sashColor = isPlainSilhouette
        ? fill
        : style === 'fire'
          ? cbAssist
            ? '#f59e0b'
            : '#dc2626'
          : style === 'earth'
            ? '#c2410c'
            : style === 'light'
              ? '#f59e0b'
              : style === 'wood'
                ? cbAssist
                  ? '#a3e635'
                  : '#4ade80'
                : style === 'metal'
                  ? '#f43f5e'
                  : style === 'magma'
                    ? cbAssist
                      ? '#f43f5e'
                      : '#fb923c'
                    : style === 'venom'
                      ? '#a855f7'
                      : fill;
      if (ck) {
        const sashNodes = stepClothChain(
          `${ck}_obi_sash`,
          pose.pelvis.x - 5 * facing,
          pose.pelvis.y + 2,
          facing,
          elapsed,
          {
            nodes: 4,
            segLen: 12,
            gravity: 270,
            windX: activeFrameWindX * 1.7,
            flutterAmp: 175,
            flutterFreq: 8.6,
            restDirY: 0.68,
          },
        );
        drawTaperedClothRibbon(ctx, sashNodes, 4.2, 1.4, sashColor);
      } else {
        const wave = Math.sin(elapsed * 7.5 + facing) * 6;
        ctx.fillStyle = sashColor;
        ctx.beginPath();
        ctx.moveTo(pose.pelvis.x - 6 * facing, pose.pelvis.y);
        ctx.quadraticCurveTo(
          pose.pelvis.x - 22 * facing,
          pose.pelvis.y + 12 + wave * 0.4,
          pose.pelvis.x - 34 * facing,
          pose.pelvis.y + 28 + wave,
        );
        ctx.lineTo(pose.pelvis.x - 26 * facing, pose.pelvis.y + 32 + wave);
        ctx.quadraticCurveTo(
          pose.pelvis.x - 16 * facing,
          pose.pelvis.y + 16 + wave * 0.4,
          pose.pelvis.x - 3 * facing,
          pose.pelvis.y + 5,
        );
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = fill;
      }
    }
    // Secondary weapon 4-node spring attachments: Kaito's spear metal chain + ring & Sora's nunchaku cord
    if (ck && !options?.isDisarmed && !isLowGfx) {
      if (style === 'water') {
        const tNodes = stepClothChain(
          `${ck}_spear_chain`,
          pose.weaponBase.x,
          pose.weaponBase.y,
          facing,
          elapsed,
          {
            nodes: 4,
            segLen: 10.5,
            gravity: 245,
            windX: activeFrameWindX * 1.9,
            flutterAmp: 215,
            flutterFreq: 12.4,
            restDirY: 0.62,
          },
        );
        ctx.save();
        ctx.strokeStyle = isPlainSilhouette ? fill : '#0891b2';
        ctx.lineWidth = 3.0;
        ctx.setLineDash([4, 2.5]);
        ctx.beginPath();
        ctx.moveTo(tNodes[0].x, tNodes[0].y);
        for (let ni = 1; ni < tNodes.length; ni++) {
          ctx.lineTo(tNodes[ni].x, tNodes[ni].y);
        }
        ctx.stroke();
        if (!isPlainSilhouette) {
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.setLineDash([]);
        // Trailing weighted turquoise-cyan ring at chain tip
        const tipNode = tNodes[tNodes.length - 1];
        ctx.strokeStyle = isPlainSilhouette ? fill : '#22d3ee';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(tipNode.x, tipNode.y, 4.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (style === 'light') {
        const cNodes = stepClothChain(
          `${ck}_nunchaku_cord`,
          pose.frontHand.x,
          pose.frontHand.y,
          facing,
          elapsed,
          {
            nodes: 4,
            segLen: 8.2,
            gravity: options?.action === 'ko' ? 80 : 170,
            windX: activeFrameWindX * 1.4,
            flutterAmp: options?.action === 'ko' ? 20 : 260,
            flutterFreq: 15.0,
            restDirY: options?.action === 'ko' ? 0.05 : 0.35,
            floorY: FLOOR_Y - 2,
          },
        );
        ctx.save();
        drawTaperedClothRibbon(ctx, cNodes, 2.1, 0.7, isPlainSilhouette ? fill : '#f59e0b');
        ctx.restore();
      }
    }
  }

  // 4. Front leg (full muscular thigh & calf + draped hakama/faulds + grounded tabi boot)
  ctx.fillStyle = fill;
  drawSculptedLimb(
    ctx,
    pose.frontHip,
    pose.frontKnee,
    build.thighA,
    build.thighB,
    0.42,
    build.thighBulge * facing,
    build.thighBulge * 0.45 * -facing,
    null,
  );
  drawSculptedLimb(
    ctx,
    pose.frontKnee,
    pose.frontFoot,
    build.shinA,
    build.shinB,
    0.34,
    0.45 * facing,
    build.shinBulge * facing,
    null,
  );
  drawLegGarmentDrape(ctx, style, pose.frontHip, pose.frontKnee, facing, null, pose.frontFoot);
  drawTabiBoot(ctx, pose.frontKnee, pose.frontFoot, facing, build, clampFeet, isGroundedStance, null);
  // Hanging dual front waist-cloth panels (tare / sash flaps) draping naturally between thighs
  drawFrontWaistTare(ctx, style, pose, facing, elapsed, fill);

  // 5. Sculpted head silhouette (brow/jawline profile) & distinct canonical headgear (pure unbroken #070505)
  ctx.fillStyle = fill;
  drawSculptedHead(ctx, pose.head, facing, pose.torsoAngle + pose.headTilt, build);

  if (style === 'fire') {
    // Kazan: iconic spiky samurai topknot silhouette + spring-physics headband tails (pure solid ink)
    const hx = pose.head.x;
    const hy = pose.head.y;
    ctx.beginPath();
    // Swept spiky crown hair rising smoothly off brow & skull
    ctx.moveTo(hx + 10.5 * facing, hy - 6.5);
    ctx.lineTo(hx + 13.8 * facing, hy - 11.8);
    ctx.lineTo(hx + 6.8 * facing, hy - 11.4);
    ctx.lineTo(hx + 8.6 * facing, hy - 18.2);
    ctx.lineTo(hx + 1.8 * facing, hy - 13.8);
    // Tall tied samurai topknot tuft flaring backward in razor spikes
    ctx.lineTo(hx - 1.2 * facing, hy - 21.5);
    ctx.lineTo(hx - 6.8 * facing, hy - 27.2);
    ctx.lineTo(hx - 7.8 * facing, hy - 21.4);
    ctx.lineTo(hx - 14.8 * facing, hy - 25.0);
    ctx.lineTo(hx - 11.6 * facing, hy - 17.8);
    ctx.lineTo(hx - 18.2 * facing, hy - 17.6);
    ctx.lineTo(hx - 11.8 * facing, hy - 11.6);
    ctx.lineTo(hx - 15.6 * facing, hy - 8.4);
    ctx.lineTo(hx - 9.8 * facing, hy - 4.2);
    ctx.closePath();
    ctx.fill();

    // Raised crimson (or Colorblind amber) headband knot at rear skull
    ctx.fillStyle = isPlainSilhouette ? fill : cbAssist ? '#f59e0b' : '#dc2626';
    ctx.beginPath();
    ctx.arc(hx - 10.6 * facing, hy - 4.0, 3.4, 0, Math.PI * 2);
    ctx.fill();

    // Flowing crimson-red headband tails streaming behind Kazan's topknot
    const fireHbMain = isPlainSilhouette ? fill : cbAssist ? '#f59e0b' : '#dc2626';
    const fireHbSub = isPlainSilhouette ? fill : cbAssist ? '#d97706' : '#b91c1c';
    if (!options?.tint && options?.clothKey && !isLowGfx) {
      const hb = stepClothChain(
        `${options.clothKey}_fire_hb`,
        hx - 11.5 * facing,
        hy - 4.2,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 12.2,
          gravity: 112,
          windX: activeFrameWindX * 2.1,
          flutterAmp: 235,
          flutterFreq: 11.6,
          restDirY: 0.16,
        },
      );
      drawTaperedClothRibbon(ctx, hb, 3.2, 0.85, fireHbMain);
      const hb2 = stepClothChain(
        `${options.clothKey}_fire_hb2`,
        hx - 11.2 * facing,
        hy - 2.2,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 9.8,
          gravity: 138,
          windX: activeFrameWindX * 1.9,
          flutterAmp: 205,
          flutterFreq: 10.4,
          phaseOffset: 1.4,
          restDirY: 0.34,
        },
      );
      drawTaperedClothRibbon(ctx, hb2, 2.3, 0.65, fireHbSub);
    } else {
      const flutter = Math.sin(elapsed * 9.5) * 4;
      ctx.fillStyle = fireHbMain;
      ctx.beginPath();
      ctx.moveTo(hx - 11.5 * facing, hy - 4.2);
      ctx.quadraticCurveTo(
        hx - 28 * facing,
        hy - 5 + flutter * 0.5,
        hx - 43 * facing,
        hy + 3 + flutter,
      );
      ctx.lineTo(hx - 39 * facing, hy + 7 + flutter);
      ctx.quadraticCurveTo(
        hx - 24 * facing,
        hy + flutter * 0.4,
        hx - 10.5 * facing,
        hy - 1.2,
      );
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = fill;
  } else if (style === 'earth') {
    // Tetsu: rugged angular stone-crested kabuto brow & horn crest (pure solid ink)
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 10 * facing, pose.head.y - 7);
    ctx.lineTo(pose.head.x - 4 * facing, pose.head.y - 20);
    ctx.lineTo(pose.head.x + 13 * facing, pose.head.y - 24);
    ctx.lineTo(pose.head.x + 10 * facing, pose.head.y - 7);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'water') {
    // Kaito: swept warrior ponytail (pure solid ink 4-node spring chain)
    ctx.beginPath();
    ctx.arc(pose.head.x - 9.5 * facing, pose.head.y - 6.5, 4.4, 0, Math.PI * 2);
    ctx.fill();
    if (!options?.tint && options?.clothKey && !isLowGfx) {
      const pony = stepClothChain(
        `${options.clothKey}_water_pony`,
        pose.head.x - 10 * facing,
        pose.head.y - 6,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 12.2,
          gravity: 165,
          windX: activeFrameWindX * 2.0,
          flutterAmp: 210,
          flutterFreq: 10.6,
          restDirY: 0.34,
        },
      );
      drawTaperedClothRibbon(ctx, pony, 4.8, 1.1, fill);
    } else {
      const sway = Math.sin(elapsed * 8.5) * 5;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 9 * facing, pose.head.y - 8);
      ctx.quadraticCurveTo(pose.head.x - 28 * facing, pose.head.y - 4 + sway * 0.5, pose.head.x - 42 * facing, pose.head.y + 12 + sway);
      ctx.lineTo(pose.head.x - 36 * facing, pose.head.y + 15 + sway);
      ctx.quadraticCurveTo(pose.head.x - 22 * facing, pose.head.y + 1, pose.head.x - 8 * facing, pose.head.y - 2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'void') {
    // Sovereign Kurai: Crescent-horned Samurai Kabuto helmet & neck shikoro + crimson-violet kuwagata crest
    const hx = pose.head.x;
    const hy = pose.head.y;
    ctx.beginPath();
    // Flared kabuto neck shikoro + domed helmet bowl
    ctx.moveTo(hx - 14.5 * facing, hy + 5.5);
    ctx.lineTo(hx - 11.5 * facing, hy - 7.5);
    ctx.quadraticCurveTo(hx, hy - 18.5, hx + 11.2 * facing, hy - 8.5);
    ctx.lineTo(hx + 10.5 * facing, hy - 5.5);
    ctx.lineTo(hx - 4.5 * facing, hy - 3.5);
    ctx.lineTo(hx - 9.2 * facing, hy + 7.2);
    ctx.closePath();
    ctx.fill();

    // Sweeping twin crescent kuwagata samurai horns
    ctx.beginPath();
    ctx.moveTo(hx + 1.5 * facing, hy - 13.5);
    ctx.quadraticCurveTo(hx - 16 * facing, hy - 21, hx - 19 * facing, hy - 33);
    ctx.quadraticCurveTo(hx - 10 * facing, hy - 23, hx + 2 * facing, hy - 16);
    ctx.lineTo(hx + 5.5 * facing, hy - 14.5);
    ctx.quadraticCurveTo(hx + 15 * facing, hy - 23, hx + 18 * facing, hy - 32);
    ctx.quadraticCurveTo(hx + 14 * facing, hy - 19, hx + 4.5 * facing, hy - 12);
    ctx.closePath();
    ctx.fill();

    if (!isPlainSilhouette) {
      ctx.save();
      // Crimson-to-violet outer kuwagata horn bevel
      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 1.55;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(hx + 1.5 * facing, hy - 13.5);
      ctx.quadraticCurveTo(hx - 16 * facing, hy - 21, hx - 19 * facing, hy - 33);
      ctx.moveTo(hx + 5.5 * facing, hy - 14.5);
      ctx.quadraticCurveTo(hx + 15 * facing, hy - 23, hx + 18 * facing, hy - 32);
      ctx.stroke();

      // Shikoro helmet rim glint + central gold eclipse crest jewel
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(hx - 14.2 * facing, hy + 5.2);
      ctx.lineTo(hx - 11.2 * facing, hy - 7.0);
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(hx + 3.8 * facing, hy - 14.2, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (!options?.tint && options?.clothKey && !isLowGfx) {
      const vNodes = stepClothChain(
        `${options.clothKey}_void_cowl`,
        pose.head.x - 11 * facing,
        pose.head.y + 3,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 15.5,
          gravity: 75,
          windX: activeFrameWindX * 2.0,
          flutterAmp: 245,
          flutterFreq: 9.2,
          restDirY: 0.14,
        },
      );
      drawTaperedClothRibbon(ctx, vNodes, 4.8, 1.2, fill);
      if (!isPlainSilhouette) {
        const vt = vNodes[vNodes.length - 1];
        const vp = vNodes[vNodes.length - 2];
        ctx.save();
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(vp.x, vp.y);
        ctx.lineTo(vt.x, vt.y);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      const flutter = Math.sin(elapsed * 8.5) * 7;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 11 * facing, pose.head.y - 1);
      ctx.quadraticCurveTo(
        pose.head.x - 32 * facing,
        pose.head.y - 4 + flutter * 0.5,
        pose.head.x - 52 * facing,
        pose.head.y + 8 + flutter,
      );
      ctx.lineTo(pose.head.x - 44 * facing, pose.head.y + 15 + flutter);
      ctx.quadraticCurveTo(
        pose.head.x - 24 * facing,
        pose.head.y + 4 + flutter * 0.4,
        pose.head.x - 9 * facing,
        pose.head.y + 5,
      );
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'lightning') {
    // Raiden: iconic wide-brimmed woven kasa hat with subtle golden-yellow rim trim & chin cord
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 34 * facing, pose.head.y - 2.5);
    ctx.quadraticCurveTo(pose.head.x - 9 * facing, pose.head.y - 23.5, pose.head.x + 1 * facing, pose.head.y - 25.5);
    ctx.quadraticCurveTo(pose.head.x + 11 * facing, pose.head.y - 23.5, pose.head.x + 35 * facing, pose.head.y - 2.0);
    ctx.quadraticCurveTo(pose.head.x, pose.head.y - 8.2, pose.head.x - 34 * facing, pose.head.y - 2.5);
    ctx.closePath();
    ctx.fill();

    if (!isPlainSilhouette) {
      ctx.save();
      // Golden woven outer rim trim
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 34 * facing, pose.head.y - 2.5);
      ctx.quadraticCurveTo(pose.head.x, pose.head.y - 8.2, pose.head.x + 35 * facing, pose.head.y - 2.0);
      ctx.stroke();
      // Subtle top crown glint
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 6 * facing, pose.head.y - 22.8);
      ctx.quadraticCurveTo(pose.head.x + 1 * facing, pose.head.y - 25.6, pose.head.x + 8 * facing, pose.head.y - 22.6);
      ctx.stroke();
      // Chin cord looping under jaw silhouette edge
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 7 * facing, pose.head.y - 2.5);
      ctx.quadraticCurveTo(pose.head.x - 1 * facing, pose.head.y + 12.2, pose.head.x + 6 * facing, pose.head.y + 10.5);
      ctx.stroke();
      ctx.restore();
    }
  } else if (style === 'ice') {
    // Yuki: pure-ink high flowing ponytail with pale-ice ribbon tails
    ctx.beginPath();
    ctx.arc(pose.head.x - 7.5 * facing, pose.head.y - 9.5, 4.5, 0, Math.PI * 2);
    ctx.fill();

    if (!options?.tint && options?.clothKey && !isLowGfx) {
      const pony = stepClothChain(
        `${options.clothKey}_ice_pony`,
        pose.head.x - 8 * facing,
        pose.head.y - 9.5,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 13.5,
          gravity: 175,
          windX: activeFrameWindX * 1.9,
          flutterAmp: 185,
          flutterFreq: 9.4,
          restDirY: 0.42,
        },
      );
      drawTaperedClothRibbon(ctx, pony, 4.8, 1.1, fill);
      const ribbon = stepClothChain(
        `${options.clothKey}_ice_ribbon`,
        pose.head.x - 8 * facing,
        pose.head.y - 8,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 11.2,
          gravity: 120,
          windX: activeFrameWindX * 2.1,
          flutterAmp: 235,
          flutterFreq: 11.6,
          phaseOffset: 1.6,
          restDirY: 0.22,
        },
      );
      drawTaperedClothRibbon(ctx, ribbon, 2.3, 0.7, isPlainSilhouette ? fill : '#7dd3fc');
      if (!isPlainSilhouette) {
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(pose.head.x - 7.8 * facing, pose.head.y - 9.2, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fill;
      }
    } else {
      const flutter = Math.sin(elapsed * 8) * 5;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 8 * facing, pose.head.y - 10);
      ctx.quadraticCurveTo(
        pose.head.x - 27 * facing,
        pose.head.y - 2 + flutter * 0.5,
        pose.head.x - 42 * facing,
        pose.head.y + 15 + flutter,
      );
      ctx.lineTo(pose.head.x - 34 * facing, pose.head.y + 19 + flutter);
      ctx.lineTo(pose.head.x - 7 * facing, pose.head.y - 4);
      ctx.closePath();
      ctx.fill();
      if (!isPlainSilhouette) {
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(pose.head.x - 8 * facing, pose.head.y - 8);
        ctx.quadraticCurveTo(
          pose.head.x - 25 * facing,
          pose.head.y - 6 + flutter * 0.5,
          pose.head.x - 39 * facing,
          pose.head.y + 4 + flutter,
        );
        ctx.stroke();
      }
    }
  } else if (style === 'light') {
    // Sora: solar-gold martial monk headband knot + fluttering tails
    const lightHbMain = isPlainSilhouette ? fill : '#f59e0b';
    const lightHbSub = isPlainSilhouette ? fill : '#fde68a';
    ctx.fillStyle = lightHbMain;
    ctx.beginPath();
    ctx.arc(pose.head.x - 10.2 * facing, pose.head.y - 4.2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (!options?.tint && options?.clothKey && !isLowGfx) {
      const mHbA = stepClothChain(
        `${options.clothKey}_light_hb_a`,
        pose.head.x - 10 * facing,
        pose.head.y - 4,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 11.8,
          gravity: 105,
          windX: activeFrameWindX * 2.0,
          flutterAmp: 255,
          flutterFreq: 13.0,
          restDirY: 0.08,
        },
      );
      const mHbB = stepClothChain(
        `${options.clothKey}_light_hb_b`,
        pose.head.x - 10 * facing,
        pose.head.y - 1.5,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 9.6,
          gravity: 135,
          windX: activeFrameWindX * 1.8,
          flutterAmp: 225,
          flutterFreq: 11.8,
          phaseOffset: 1.3,
          restDirY: 0.28,
        },
      );
      drawTaperedClothRibbon(ctx, mHbA, 3.0, 0.8, lightHbMain);
      drawTaperedClothRibbon(ctx, mHbB, 2.3, 0.65, lightHbSub);
    } else {
      const flutter = Math.sin(elapsed * 10.5) * 4;
      ctx.fillStyle = lightHbMain;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 10 * facing, pose.head.y - 5);
      ctx.quadraticCurveTo(pose.head.x - 26 * facing, pose.head.y - 4 + flutter * 0.5, pose.head.x - 38 * facing, pose.head.y + 4 + flutter);
      ctx.lineTo(pose.head.x - 34 * facing, pose.head.y + 8 + flutter);
      ctx.lineTo(pose.head.x - 10 * facing, pose.head.y - 1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = fill;
  } else if (style === 'wood') {
    // Ren: braided emerald monk queue anchored cleanly with lime tie
    ctx.beginPath();
    ctx.arc(pose.head.x - 8.5 * facing, pose.head.y - 6.5, 3.8, 0, Math.PI * 2);
    ctx.fill();
    if (!isPlainSilhouette) {
      ctx.fillStyle = cbAssist ? '#a3e635' : '#4ade80';
      ctx.beginPath();
      ctx.arc(pose.head.x - 9.2 * facing, pose.head.y - 6.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = fill;
    }
    if (!options?.tint && options?.clothKey && !isLowGfx) {
      const braid = stepClothChain(
        `${options.clothKey}_wood_braid`,
        pose.head.x - 9 * facing,
        pose.head.y - 6,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 12.8,
          gravity: 190,
          windX: activeFrameWindX * 1.8,
          flutterAmp: 185,
          flutterFreq: 9.8,
          restDirY: 0.42,
        },
      );
      drawTaperedClothRibbon(ctx, braid, 4.4, 1.3, fill);
    } else {
      const sway = Math.sin(elapsed * 8) * 4;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 9 * facing, pose.head.y - 7);
      ctx.lineTo(pose.head.x - 36 * facing, pose.head.y + 12 + sway);
      ctx.lineTo(pose.head.x - 32 * facing, pose.head.y + 16 + sway);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'metal') {
    // Jin: disciplined high samurai topknot + crimson tie + sweeping ponytail
    ctx.beginPath();
    ctx.arc(pose.head.x - 5.5 * facing, pose.head.y - 11.5, 4.2, 0, Math.PI * 2);
    ctx.fill();
    if (!isPlainSilhouette) {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(pose.head.x - 6.5 * facing, pose.head.y - 11.0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = fill;
    }
    if (!options?.tint && options?.clothKey && !isLowGfx) {
      const pony = stepClothChain(
        `${options.clothKey}_metal_pony`,
        pose.head.x - 6.5 * facing,
        pose.head.y - 11,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 13.0,
          gravity: 160,
          windX: activeFrameWindX * 2.0,
          flutterAmp: 205,
          flutterFreq: 10.6,
          restDirY: 0.3,
        },
      );
      drawTaperedClothRibbon(ctx, pony, 4.6, 1.0, fill);
    } else {
      const sway = Math.sin(elapsed * 9) * 4;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 6.5 * facing, pose.head.y - 11.5);
      ctx.lineTo(pose.head.x - 38 * facing, pose.head.y + 6 + sway);
      ctx.lineTo(pose.head.x - 33 * facing, pose.head.y + 11 + sway);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'magma') {
    // Goro: wild swept-back volcanic hair spikes
    const hx = pose.head.x;
    const hy = pose.head.y;
    ctx.beginPath();
    ctx.moveTo(hx + 8 * facing, hy - 8);
    ctx.lineTo(hx + 3 * facing, hy - 18);
    ctx.lineTo(hx - 2 * facing, hy - 13);
    ctx.lineTo(hx - 11 * facing, hy - 23);
    ctx.lineTo(hx - 10 * facing, hy - 14);
    ctx.lineTo(hx - 20 * facing, hy - 17);
    ctx.lineTo(hx - 13 * facing, hy - 8);
    ctx.lineTo(hx - 18 * facing, hy - 4);
    ctx.lineTo(hx - 9 * facing, hy - 2);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'venom') {
    // Mei: twin kunoichi high buns + fluttering violet/lime spring ribbons
    const hx = pose.head.x;
    const hy = pose.head.y;
    ctx.beginPath();
    ctx.arc(hx - 6.5 * facing, hy - 11.5, 4.3, 0, Math.PI * 2);
    ctx.arc(hx + 2.5 * facing, hy - 12.2, 3.6, 0, Math.PI * 2);
    ctx.fill();
    const ribA = isPlainSilhouette ? fill : '#a855f7';
    const ribB = isPlainSilhouette ? fill : '#bef264';
    if (!options?.tint && options?.clothKey && !isLowGfx) {
      const vRib1 = stepClothChain(
        `${options.clothKey}_venom_r1`,
        hx - 7.5 * facing,
        hy - 11.0,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 12.0,
          gravity: 96,
          windX: activeFrameWindX * 2.3,
          flutterAmp: 255,
          flutterFreq: 13.4,
          restDirY: 0.14,
        },
      );
      const vRib2 = stepClothChain(
        `${options.clothKey}_venom_r2`,
        hx - 7.0 * facing,
        hy - 9.0,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 10.2,
          gravity: 112,
          windX: activeFrameWindX * 2.1,
          flutterAmp: 230,
          flutterFreq: 12.0,
          phaseOffset: 1.5,
          restDirY: 0.28,
        },
      );
      drawTaperedClothRibbon(ctx, vRib1, 2.8, 0.8, ribA);
      drawTaperedClothRibbon(ctx, vRib2, 2.0, 0.6, ribB);
    } else {
      const flutter = Math.sin(elapsed * 11) * 4;
      ctx.fillStyle = ribA;
      ctx.beginPath();
      ctx.moveTo(hx - 7 * facing, hy - 11);
      ctx.lineTo(hx - 35 * facing, hy - 4 + flutter);
      ctx.lineTo(hx - 31 * facing, hy + 1 + flutter);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = fill;
    }
  } else {
    // Wind (Hayate): sleek shinobi hood/cowl peak + trailing wind-whipped jade-emerald headband ribbon
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 9 * facing, pose.head.y - 9);
    ctx.lineTo(pose.head.x - 16 * facing, pose.head.y - 16.5);
    ctx.lineTo(pose.head.x - 2 * facing, pose.head.y - 12);
    ctx.closePath();
    ctx.fill();
    const windHbColor = isPlainSilhouette ? fill : cbAssist ? '#2dd4bf' : '#10b981';
    if (!options?.tint && options?.clothKey && !isLowGfx) {
      const wHb = stepClothChain(
        `${options.clothKey}_wind_hb`,
        pose.head.x - 10 * facing,
        pose.head.y - 3,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 11.8,
          gravity: 78,
          windX: activeFrameWindX * 2.4,
          flutterAmp: 285,
          flutterFreq: 14.8,
          restDirY: -0.04,
        },
      );
      drawTaperedClothRibbon(ctx, wHb, 3.2, 0.75, windHbColor);
    } else {
      const flutter = Math.sin(elapsed * 13) * 6;
      ctx.fillStyle = windHbColor;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 10 * facing, pose.head.y - 6);
      ctx.lineTo(pose.head.x - 36 * facing, pose.head.y - 11 + flutter * 0.5);
      ctx.lineTo(pose.head.x - 12 * facing, pose.head.y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = fill;
    }
  }

  // 6. Crisp, expressive elemental martial-arts eye (pure vector geometry, zero blur/halos)
  if (!isPlainSilhouette) {
    const eyePalettes: Record<ElementStyle, {iris: string; core: string}> = {
      fire: cbAssist
        ? {iris: '#f59e0b', core: '#fef08a'}
        : {iris: '#f97316', core: '#fde047'},
      earth: {iris: '#d97706', core: '#fbbf24'},
      water: {iris: '#06b6d4', core: '#a5f3fc'},
      wind: cbAssist
        ? {iris: '#2dd4bf', core: '#ccfbf1'}
        : {iris: '#10b981', core: '#a7f3d0'},
      lightning: {iris: '#eab308', core: '#fef9c3'},
      ice: {iris: '#38bdf8', core: '#f0f9ff'},
      light: {iris: '#f59e0b', core: '#fffbeb'},
      void: {iris: '#ef4444', core: '#fde047'},
      wood: cbAssist
        ? {iris: '#84cc16', core: '#f7fee7'}
        : {iris: '#22c55e', core: '#ecfccb'},
      metal: {iris: '#cbd5e1', core: '#ffffff'},
      magma: cbAssist
        ? {iris: '#f43f5e', core: '#fecdd3'}
        : {iris: '#ef4444', core: '#fef08a'},
      venom: {iris: '#a855f7', core: '#d9f99d'},
    };
    const ep = eyePalettes[style];
    const act = options?.action;
    const isSurgeAct = act === 'surge' || act === 'surge_freeze' || isSuperFreeze;
    const isSkillAct = act === 'skill';
    const isNarrowed = isSurgeAct || isSkillAct;
    const isBrightCore = Boolean(options?.isCritFlash) || isSurgeAct;
    const isKO = act === 'ko';
    const r = build.headR;

    ctx.save();
    ctx.translate(pose.head.x, pose.head.y);
    ctx.rotate((pose.torsoAngle + pose.headTilt) * facing * 0.55);
    ctx.scale(facing, 1);

    // Upper-front profile socket; Raiden sits slightly lower to gleam cleanly beneath kasa brim
    const ex = r * 0.54;
    const ey = style === 'lightning' ? -r * 0.03 : -r * 0.16;
    const hw = r * 0.27;
    const slant = isNarrowed ? r * 0.13 : r * 0.085;

    if (isKO) {
      // Closed subdued eye line on KO
      ctx.strokeStyle = ep.iris;
      ctx.globalAlpha = alpha * 0.36;
      ctx.lineWidth = Math.max(1.0, r * 0.08);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - hw * 0.85, ey - slant * 0.35);
      ctx.lineTo(ex + hw * 0.78, ey + slant * 0.25);
      ctx.stroke();
    } else {
      const hh = isNarrowed ? r * 0.095 : r * 0.132;
      const rearX = ex - hw;
      const rearY = ey - slant;
      const frontX = ex + hw * 0.92;
      const frontY = ey + slant * 0.55;

      // Sleek almond eye iris (sharp determined martial-arts silhouette)
      ctx.fillStyle = ep.iris;
      ctx.beginPath();
      ctx.moveTo(rearX, rearY);
      ctx.quadraticCurveTo(
        ex + hw * 0.04,
        ey - hh - slant * 0.22,
        frontX,
        frontY,
      );
      ctx.quadraticCurveTo(
        ex - hw * 0.02,
        ey + hh * 0.92 + slant * 0.15,
        rearX,
        rearY,
      );
      ctx.closePath();
      ctx.fill();

      // Bright inner elemental core (expands & gleams white-hot on Critical Hits and SURGE)
      const coreScale = isBrightCore ? 1.32 : isSkillAct ? 1.12 : 1.0;
      const cx = ex + hw * 0.16;
      const cy = ey + slant * 0.05;
      ctx.fillStyle = ep.core;
      ctx.beginPath();
      ctx.ellipse(
        cx,
        cy,
        Math.max(1.2, hw * 0.42 * coreScale),
        Math.max(0.85, hh * 0.52 * coreScale),
        0.18,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      if (isBrightCore) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx + hw * 0.04, cy - hh * 0.06, Math.max(0.85, r * 0.075), 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Crisp pinpoint glint
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx + hw * 0.06, cy - hh * 0.08, Math.max(0.55, r * 0.044), 0, Math.PI * 2);
        ctx.fill();
      }

      // Razor-sharp angled #070505 brow edge cutting over upper lid for fierce expression
      ctx.strokeStyle = '#070505';
      ctx.lineWidth = isNarrowed ? Math.max(1.35, r * 0.125) : Math.max(1.05, r * 0.092);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rearX - hw * 0.14, rearY - hh * (isNarrowed ? 0.42 : 0.62));
      ctx.lineTo(frontX + hw * 0.08, frontY - hh * (isNarrowed ? 0.15 : 0.36));
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. Kazan Victory / Intro Scabbard + Front Weapon
  const showKazanIntroScabbard =
    style === 'fire' && options?.action === 'intro' && introP < 0.78;
  if (
    style === 'fire' &&
    (options?.action === 'victory' || showKazanIntroScabbard) &&
    !options?.tint &&
    !options?.isDisarmed
  ) {
    const sayaMouth = {x: pose.pelvis.x + 8 * facing, y: pose.pelvis.y - 4};
    const sayaTip = {x: sayaMouth.x - 74 * facing, y: sayaMouth.y + 32};
    const scabbardAlpha =
      showKazanIntroScabbard && introP > 0.62 ? Math.max(0, 1 - (introP - 0.62) / 0.16) : 1;
    ctx.save();
    ctx.globalAlpha = alpha * scabbardAlpha;
    ctx.strokeStyle = '#070505';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sayaMouth.x, sayaMouth.y);
    ctx.lineTo(sayaTip.x, sayaTip.y);
    ctx.stroke();
    ctx.restore();
  }

  if (options?.tint && options?.includeWeaponInTint && !options?.isDisarmed) {
    drawWeapon(ctx, style, pose, facing, elapsed, false, false, options.tint, options?.action, options?.weaponStyle);
  } else if (!options?.tint && !options?.isDisarmed) {
    drawWeapon(
      ctx,
      style,
      pose,
      facing,
      elapsed,
      isEnergized,
      isAttackGlow,
      undefined,
      options?.action,
      options?.weaponStyle,
    );
    // Subtle secondary enchantment hilt gem glint (preserves weapon's elemental blade colors)
    if (options?.enchantment) {
      const ench = ENCHANTMENT_SPECS[options.enchantment];
      const wdx = pose.weaponTip.x - pose.weaponBase.x;
      const wdy = pose.weaponTip.y - pose.weaponBase.y;
      const wlen = Math.hypot(wdx, wdy) || 1;
      const gemOffset = style === 'fire' || style === 'void' ? 24 : 12;
      const gx = pose.weaponBase.x + (wdx / wlen) * Math.min(gemOffset, wlen * 0.35);
      const gy = pose.weaponBase.y + (wdy / wlen) * Math.min(gemOffset, wlen * 0.35);
      const pulse = 0.85 + Math.sin(elapsed * 7) * 0.15;
      const r = 3.4 * pulse;
      ctx.save();
      ctx.fillStyle = ench.color;
      ctx.beginPath();
      ctx.moveTo(gx, gy - r * 1.25);
      ctx.lineTo(gx + r, gy);
      ctx.lineTo(gx, gy + r * 1.25);
      ctx.lineTo(gx - r, gy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(gx, gy - r * 0.2, 1.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Keen Edge silver-gold outer-edge glint pulse on Heavy swings and Critical impacts (zero shadowBlur)
    if (
      options?.enchantment === 'keen_edge' &&
      ((options.action === 'attack_heavy' && options.isAttackGlow) ||
        options.isCritFlash)
    ) {
      const pulse = 0.72 + Math.sin(elapsed * 24) * 0.28;
      ctx.save();
      ctx.globalAlpha = alpha * 0.92 * pulse;
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pose.weaponBase.x, pose.weaponBase.y);
      ctx.lineTo(pose.weaponTip.x, pose.weaponTip.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(pose.weaponBase.x, pose.weaponBase.y);
      ctx.lineTo(pose.weaponTip.x, pose.weaponTip.y);
      ctx.stroke();

      const tx = pose.weaponTip.x;
      const ty = pose.weaponTip.y;
      const starR = 6.5 * pulse;
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.moveTo(tx, ty - starR * 1.4);
      ctx.lineTo(tx + starR * 0.32, ty - starR * 0.32);
      ctx.lineTo(tx + starR * 1.4, ty);
      ctx.lineTo(tx + starR * 0.32, ty + starR * 0.32);
      ctx.lineTo(tx, ty + starR * 1.4);
      ctx.lineTo(tx - starR * 0.32, ty + starR * 0.32);
      ctx.lineTo(tx - starR * 1.4, ty);
      ctx.lineTo(tx - starR * 0.32, ty - starR * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Brief flame edge glow along Kazan's katana during Round 1 draw
    if (style === 'fire' && options?.action === 'intro' && introP >= 0.36 && introP <= 0.74) {
      const fAlpha = Math.sin(((introP - 0.36) / 0.38) * Math.PI);
      ctx.save();
      ctx.globalAlpha = alpha * fAlpha * 0.9;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pose.weaponBase.x, pose.weaponBase.y);
      ctx.lineTo(pose.weaponTip.x, pose.weaponTip.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 8. Front arm (contoured deltoid/bicep, armored bracer/gauntlet, charcoal fold & fist/palm)
  ctx.fillStyle = fill;
  drawSculptedLimb(
    ctx,
    pose.frontShoulder,
    pose.frontElbow,
    build.upperArmA,
    build.upperArmB,
    0.44,
    build.armBulge * facing,
    build.armBulge * 0.55 * -facing,
    null,
  );
  drawSculptedLimb(
    ctx,
    pose.frontElbow,
    pose.frontHand,
    build.forearmA,
    build.forearmB,
    0.36,
    build.armBulge * 0.52 * facing,
    0.42,
    null,
    build.bracerFlare,
  );
  drawHandSilhouette(ctx, pose.frontElbow, pose.frontHand, build, isOpenPalm);
  drawFighterLimbAccents(ctx, style, pose, facing, fill, isPlainSilhouette);

  // 9. Block guard arc flash & Guard-Poise (< 25%) crack warning
  if (
    !options?.tint &&
    (options?.isBlock ||
      (options?.isPoiseCracked &&
        (options.action === 'idle' ||
          options.action === 'crouch' ||
          options.action === 'walk')))
  ) {
    ctx.save();
    const arcX = pose.chest.x + 22 * facing;
    const arcY = pose.chest.y + 6;
    const startA = facing === 1 ? -0.95 : Math.PI - 0.95;
    const endA = facing === 1 ? 0.95 : Math.PI + 0.95;
    if (options.isPoiseCracked) {
      const flicker = 0.72 + Math.sin(elapsed * 20) * 0.25;
      ctx.strokeStyle = options.isBlock
        ? `rgba(251, 146, 60, ${0.9 * flicker})`
        : `rgba(244, 63, 94, ${0.52 * flicker})`;
      ctx.lineWidth = options.isBlock ? 3.2 : 2.1;
      ctx.beginPath();
      ctx.arc(arcX, arcY, 46, startA, endA);
      ctx.stroke();

      // Jagged fracture crack lines across shield arc
      ctx.strokeStyle = `rgba(253, 224, 71, ${0.88 * flicker})`;
      ctx.lineWidth = 1.8;
      const crackMidX = arcX + 36 * facing;
      ctx.beginPath();
      ctx.moveTo(crackMidX - 10 * facing, arcY - 24);
      ctx.lineTo(crackMidX + 4 * facing, arcY - 11);
      ctx.lineTo(crackMidX - 6 * facing, arcY + 1);
      ctx.lineTo(crackMidX + 6 * facing, arcY + 15);
      ctx.lineTo(crackMidX - 4 * facing, arcY + 26);
      ctx.stroke();
    } else if (options.isBlock) {
      ctx.strokeStyle = 'rgba(255, 240, 195, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(arcX, arcY, 46, startA, endA);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 10. Iron Will silver shield flash on poise absorb
  if (options?.isIronWillFlash && !options?.tint) {
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.95)';
    ctx.fillStyle = 'rgba(203, 213, 225, 0.16)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(pose.chest.x + 8 * facing, pose.chest.y + 12, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 11. Weapon Disarm / Re-materialize shock ring
  if (options?.isDisarmFlash && !options?.tint) {
    ctx.save();
    ctx.strokeStyle = spec.accentSecondary;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(pose.chest.x + 12 * facing, pose.chest.y + 8, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 12. Kazan Ember Counter blazing stance ring
  if (options?.isCounterStance && !options?.tint) {
    ctx.save();
    const pulse = 0.75 + Math.sin(elapsed * 22) * 0.25;
    ctx.strokeStyle = `rgba(255, 184, 48, ${0.88 * pulse})`;
    ctx.fillStyle = 'rgba(255, 90, 31, 0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pose.chest.x + 10 * facing, pose.chest.y + 8, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 13. Tetsu Stone Skin glowing amber rock-armor shell
  if (options?.isStoneArmor && !options?.tint) {
    ctx.save();
    const pulse = 0.8 + Math.sin(elapsed * 10) * 0.2;
    ctx.strokeStyle = `rgba(253, 224, 71, ${0.88 * pulse})`;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - 22, pose.chest.y - 12);
    ctx.lineTo(pose.chest.x + 22, pose.chest.y - 12);
    ctx.lineTo(pose.pelvis.x + 26, pose.pelvis.y + 18);
    ctx.lineTo(pose.pelvis.x, pose.pelvis.y + 28);
    ctx.lineTo(pose.pelvis.x - 26, pose.pelvis.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pose.head.x, pose.head.y, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 14. Kaito Tidal Mist chill tint around feet
  if (options?.isMistSlow && !options?.tint) {
    ctx.save();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pose.pelvis.x, Math.max(pose.frontFoot.y, pose.backFoot.y) + 2, 36, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 15. Second Wind radiant surge aura
  if (options?.isSecondWindFlash && !options?.tint) {
    ctx.save();
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.95)';
    ctx.fillStyle = 'rgba(167, 139, 250, 0.18)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(pose.chest.x, pose.chest.y + 14, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 17. Yuki Glacial Mirror translucent cyan ice barrier
  if ((options?.isGlacialMirror || options?.isGlacialMirrorFlash) && !options?.tint) {
    ctx.save();
    const pulse = 0.8 + Math.sin(elapsed * 16) * 0.2;
    const radius = options?.isGlacialMirrorFlash ? 66 : 56;
    ctx.strokeStyle = options?.isGlacialMirrorFlash
      ? 'rgba(224, 242, 254, 0.95)'
      : `rgba(56, 189, 248, ${0.88 * pulse})`;
    ctx.fillStyle = 'rgba(125, 211, 252, 0.15)';
    ctx.lineWidth = options?.isGlacialMirrorFlash ? 3.8 : 2.8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3 + Math.PI / 6;
      const hx = pose.chest.x + 8 * facing + Math.cos(ang) * radius;
      const hy = pose.chest.y + 14 + Math.sin(ang) * (radius * 1.15);
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 18. Elemental Style Combat Effect overlays (zero shadowBlur, quality-scaled)
  if (!options?.tint) {
    drawElementalStatusOverlays(ctx, pose, facing, elapsed, {
      isBurned: options?.isBurned,
      isCrackedGuard: options?.isCrackedGuard,
      isSoaked: options?.isSoaked,
      isTailwind: options?.isTailwind,
      isGaleLift: options?.isGaleLift,
      isShocked: options?.isShocked,
      isChilled: options?.isChilled,
      isDazzled: options?.isDazzled,
      isVoidSiphon: options?.isVoidSiphon,
      siphonTargetX: options?.siphonTargetX,
      isEntangled: options?.isEntangled,
      isBleeding: options?.isBleeding,
      isMeltdown: options?.isMeltdown,
      isEnvenomed: options?.isEnvenomed,
    });
  }

  // 19. Sora Solar Flare golden ring burst
  if (options?.isSolarFlareFlash && !options?.tint) {
    ctx.save();
    const pulse = 0.78 + Math.sin(elapsed * 24) * 0.22;
    ctx.strokeStyle = `rgba(254, 240, 138, ${0.94 * pulse})`;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(pose.chest.x + 8 * facing, pose.chest.y + 10, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawTrailList(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  pts: TrailPoint[],
  trailStyle?: TrailStyleId,
  elapsed = 0,
  boostRibbon = false,
) {
  const n = pts.length;
  if (n < 2) return;
  const pal = getTrailPalette(style, trailStyle ?? 'default', elapsed);
  ctx.save();
  ctx.globalCompositeOperation = pal.isInk ? 'source-over' : 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Smooth tapered polygon ribbon: older tail points pinch sharply toward tip edge, leading head opens wide
  const denom = Math.max(1, n - 1);
  ctx.beginPath();
  ctx.moveTo(pts[0].x2, pts[0].y2);
  for (let i = 1; i < n - 1; i++) {
    const mx = (pts[i].x2 + pts[i + 1].x2) * 0.5;
    const my = (pts[i].y2 + pts[i + 1].y2) * 0.5;
    ctx.quadraticCurveTo(pts[i].x2, pts[i].y2, mx, my);
  }
  ctx.lineTo(pts[n - 1].x2, pts[n - 1].y2);

  for (let i = n - 1; i >= 0; i--) {
    const t = i / denom;
    const taper = Math.pow(t, 0.72) * Math.min(1, pts[i].alpha * (boostRibbon ? 1.32 : 1.15));
    const ix = pts[i].x2 + (pts[i].x1 - pts[i].x2) * taper;
    const iy = pts[i].y2 + (pts[i].y1 - pts[i].y2) * taper;
    if (i === n - 1) {
      ctx.lineTo(ix, iy);
    } else if (i > 0) {
      const prevT = (i - 1) / denom;
      const prevTaper = Math.pow(prevT, 0.72) * Math.min(1, pts[i - 1].alpha * (boostRibbon ? 1.32 : 1.15));
      const pix = pts[i - 1].x2 + (pts[i - 1].x1 - pts[i - 1].x2) * prevTaper;
      const piy = pts[i - 1].y2 + (pts[i - 1].y1 - pts[i - 1].y2) * prevTaper;
      ctx.quadraticCurveTo(ix, iy, (ix + pix) * 0.5, (iy + piy) * 0.5);
    } else {
      ctx.lineTo(ix, iy);
    }
  }
  ctx.closePath();

  const peakAlpha = Math.max(pts[n - 1].alpha, pts[Math.max(0, n - 2)].alpha);
  ctx.fillStyle = pal.primary;
  ctx.globalAlpha = Math.min(boostRibbon ? 0.8 : 0.68, peakAlpha * (pal.isInk ? 0.72 : boostRibbon ? 0.58 : 0.46));
  ctx.fill();

  // Inner hot ribbon strip along outer 35% of blade arc for crisp katana/spear smear depth
  ctx.beginPath();
  ctx.moveTo(pts[0].x2, pts[0].y2);
  for (let i = 1; i < n; i++) {
    ctx.lineTo(pts[i].x2, pts[i].y2);
  }
  for (let i = n - 1; i >= 0; i--) {
    const t = i / denom;
    const innerTaper = (boostRibbon ? 0.42 : 0.34) * t * Math.min(1, pts[i].alpha * 1.2);
    ctx.lineTo(
      pts[i].x2 + (pts[i].x1 - pts[i].x2) * innerTaper,
      pts[i].y2 + (pts[i].y1 - pts[i].y2) * innerTaper,
    );
  }
  ctx.closePath();
  ctx.fillStyle = pal.secondary;
  ctx.globalAlpha = Math.min(0.95, peakAlpha * (boostRibbon ? 0.84 : 0.72));
  ctx.fill();

  // Razor-crisp tapered white-hot leading-edge core streak (Shadow Fight style)
  const baseW =
    (style === 'earth' ? 4.8 : style === 'void' ? 4.4 : style === 'wind' || style === 'ice' ? 3.2 : 3.8) *
    (boostRibbon ? 1.32 : 1);
  ctx.strokeStyle = '#ffffff';
  for (let i = 1; i < n; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const alpha = Math.min(prev.alpha, curr.alpha);
    if (alpha <= 0.04) continue;
    const t = i / denom;
    ctx.globalAlpha = Math.min(1, alpha * Math.pow(t, 0.75) * (pal.isInk ? 0.65 : 0.98));
    ctx.lineWidth = Math.max(1.0, baseW * t);
    ctx.beginPath();
    ctx.moveTo(prev.x2, prev.y2);
    ctx.lineTo(curr.x2, curr.y2);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.restore();
}

function interpFighterX(f: Fighter, a: number): number {
  return f.prevX !== undefined && Math.abs(f.x - f.prevX) < 120
    ? f.prevX + (f.x - f.prevX) * a
    : f.x;
}

function interpFighterY(f: Fighter, a: number): number {
  return f.prevY !== undefined && Math.abs(f.y - f.prevY) < 120
    ? f.prevY + (f.y - f.prevY) * a
    : f.y;
}

function interpSfElapsed(sf: SuperFreezeState, a: number): number {
  return sf.prevElapsed !== undefined && sf.elapsed >= sf.prevElapsed
    ? sf.prevElapsed + (sf.elapsed - sf.prevElapsed) * a
    : sf.elapsed;
}

function drawDynamicCrescentSmear(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  elapsed = 0,
  alpha = 1,
) {
  const isAcrobaticKick =
    fighter.action === 'kick_knee' ||
    fighter.action === 'kick_back_heel' ||
    fighter.action === 'kick_handstand_sweep' ||
    fighter.action === 'kick_sweep' ||
    fighter.action === 'kick_backflip' ||
    fighter.action === 'kick_wall_jump' ||
    (fighter.action === 'kick_stand' && fighter.comboStep >= 2);

  const isHeavyOrSkill =
    fighter.action === 'attack_heavy' ||
    fighter.action === 'skill' ||
    (fighter.action === 'attack_light' && fighter.comboStep === 3);

  const showSmear =
    (fighter.dynamicCancelSmearTimer > 0 && fighter.attackPhase !== 'none') ||
    ((isAcrobaticKick || isHeavyOrSkill) && fighter.attackPhase === 'active');

  if (!showSmear) return;

  const intensity = Math.min(
    1,
    Math.max(
      fighter.dynamicCancelSmearTimer / 0.24,
      fighter.attackPhase === 'active'
        ? fighter.action === 'skill'
          ? 0.96
          : isAcrobaticKick
            ? 0.86
            : 0.78
        : 0,
    ),
  );
  if (intensity <= 0.04) return;

  ctx.save();
  ctx.translate(interpFighterX(fighter, alpha), interpFighterY(fighter, alpha));
  ctx.scale(fighter.facing * (fighter.scale ?? 1), fighter.scale ?? 1);

  let cx = 24;
  let cy = -98;
  let radius = 68;
  let startA = -Math.PI * 0.56;
  let endA = Math.PI * 0.3;
  let maxThick = 18;

  const visAction =
    fighter.action === 'skill' ? fighter.activeSkillVisualAction : fighter.action;
  const visVariant =
    fighter.action === 'skill' ? fighter.activeSkillVisualVariant : fighter.attackVariant;

  if (
    visAction === 'kick_handstand_sweep' ||
    visAction === 'kick_sweep' ||
    (visAction === 'attack_heavy' && visVariant === 'down')
  ) {
    cx = 26;
    cy = -26;
    radius = 80;
    startA = -Math.PI * 0.06;
    endA = Math.PI * 0.44;
    maxThick = 19;
  } else if (visAction === 'kick_backflip' || (visAction === 'attack_heavy' && visVariant === 'up')) {
    cx = 16;
    cy = -114;
    radius = 74;
    startA = -Math.PI * 0.94;
    endA = -Math.PI * 0.05;
    maxThick = 20;
  } else if (visAction === 'kick_wall_jump') {
    cx = 34;
    cy = -72;
    radius = 76;
    startA = -Math.PI * 0.34;
    endA = Math.PI * 0.36;
  } else if (visAction === 'kick_stand' && fighter.comboStep === 3) {
    cx = 28;
    cy = -106;
    radius = 82;
    startA = -Math.PI * 0.74;
    endA = Math.PI * 0.24;
  } else if (visAction === 'kick_back_heel') {
    cx = 24;
    cy = -92;
    radius = 70;
    startA = -Math.PI * 0.4;
    endA = Math.PI * 0.28;
  } else if (visAction === 'kick_knee') {
    cx = 28;
    cy = -96;
    radius = 52;
    startA = -Math.PI * 0.36;
    endA = Math.PI * 0.34;
    maxThick = 14;
  } else if (fighter.action === 'skill') {
    cx = 28;
    cy = -100;
    radius = 86;
    startA = -Math.PI * 0.78;
    endA = Math.PI * 0.36;
    maxThick = 24;
  } else if (fighter.action === 'attack_heavy') {
    cx = 26;
    cy = -98;
    radius = 82;
    startA = -Math.PI * 0.68;
    endA = Math.PI * 0.34;
    maxThick = 22;
  }

  const smearPal = getTrailPalette(fighter.style, fighter.trailStyle, elapsed);
  ctx.globalCompositeOperation = smearPal.isInk ? 'source-over' : 'lighter';

  // Tapered polygon crescent ribbon (zero shadowBlur, needle-sharp tips, wide belly at peak swing)
  const segs = 12;
  const span = endA - startA;
  const drawCrescentPoly = (thick: number, rOff: number, color: string, alpha: number) => {
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const a = startA + span * f;
      const ro = radius + rOff;
      const px = cx + Math.cos(a) * ro;
      const py = cy + Math.sin(a) * ro;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = segs; i >= 0; i--) {
      const f = i / segs;
      const a = startA + span * f;
      // Asymmetric sine taper peaking toward leading edge (~0.68)
      const w = Math.sin(Math.pow(f, 0.75) * Math.PI) * thick;
      const ri = Math.max(8, radius + rOff - w);
      ctx.lineTo(cx + Math.cos(a) * ri, cy + Math.sin(a) * ri);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.fill();
  };

  drawCrescentPoly(maxThick, 2, smearPal.primary, (smearPal.isInk ? 0.56 : 0.28) * intensity);
  drawCrescentPoly(maxThick * 0.52, 4, smearPal.secondary, 0.54 * intensity);
  drawCrescentPoly(maxThick * 0.2, 5, '#ffffff', (smearPal.isInk ? 0.36 : 0.58) * intensity);

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawWeaponTrails(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  elapsed = 0,
  forceUnarmed = false,
  alpha = 1,
) {
  if (!getActiveGraphicsSettings().smearsFlashes) return;
  const boostRibbon =
    fighter.action === 'skill' || fighter.action === 'attack_heavy';
  if (!forceUnarmed && fighter.disarmTimer <= 0) {
    drawTrailList(ctx, fighter.style, fighter.weaponTrail, fighter.trailStyle, elapsed, boostRibbon);
    if (
      fighter.style === 'wind' ||
      fighter.style === 'ice' ||
      fighter.style === 'metal' ||
      fighter.style === 'magma' ||
      fighter.style === 'venom' ||
      fighter.style === 'void'
    ) {
      drawTrailList(ctx, fighter.style, fighter.offhandTrail, fighter.trailStyle, elapsed, boostRibbon);
    }
  }
  drawTrailList(ctx, fighter.style, fighter.kickTrail, fighter.trailStyle, elapsed, boostRibbon);
  drawDynamicCrescentSmear(ctx, fighter, elapsed, alpha);
}

function renderSingleFighter(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  animElapsed: number,
  overrideAction?: FighterAction,
  overrideTime?: number,
  overrideDur?: number,
  isSuperFreezeActor?: boolean,
  arena?: ArenaStageId,
  mutator?: MatchMutatorId,
  isKuraiVanishing?: boolean,
  alpha = 1,
): WorldPose {
  const isDisarmed = f.disarmTimer > 0 || mutator === 'bare_knuckle';
  const rawAction = overrideAction ?? f.action;
  const useSkillVisual =
    !overrideAction &&
    rawAction === 'skill' &&
    f.activeSkillSlot !== null &&
    f.activeSkillStepIndex >= 0;
  const activeSkillStepSpec = useSkillVisual
    ? (() => {
        const spec = getFighterComboSkill(f.style, f.activeSkillSlot as SkillSlot);
        const list =
          f.activeSkillUsingFallback && spec.fallbackSteps
            ? spec.fallbackSteps
            : spec.steps;
        return list[f.activeSkillStepIndex] ?? null;
      })()
    : null;
  const action = useSkillVisual ? f.activeSkillVisualAction : rawAction;
  const sameActionForInterp = f.prevAction === f.action;
  const interpSkillTime =
    sameActionForInterp &&
    f.prevActiveSkillVisualTime !== undefined &&
    f.activeSkillVisualTime >= f.prevActiveSkillVisualTime
      ? f.prevActiveSkillVisualTime +
        (f.activeSkillVisualTime - f.prevActiveSkillVisualTime) * alpha
      : f.activeSkillVisualTime;
  const interpBaseActionTime =
    sameActionForInterp &&
    f.prevActionTime !== undefined &&
    f.actionTime >= f.prevActionTime
      ? f.prevActionTime + (f.actionTime - f.prevActionTime) * alpha
      : f.actionTime;
  const actionTime = useSkillVisual
    ? interpSkillTime
    : (overrideTime ?? interpBaseActionTime);
  const actionDuration = useSkillVisual
    ? (activeSkillStepSpec?.duration ?? f.actionDuration)
    : (overrideDur ?? f.actionDuration);
  const comboStep = useSkillVisual ? f.activeSkillVisualComboStep : f.comboStep;
  const attackVariant = useSkillVisual
    ? f.activeSkillVisualVariant
    : f.attackVariant;

  const drawX = interpFighterX(f, alpha);
  const drawY = interpFighterY(f, alpha);

  const pose = solveWorldPose(
    drawX,
    drawY,
    f.facing,
    f.style,
    action,
    actionTime,
    actionDuration,
    animElapsed,
    comboStep,
    isDisarmed,
    attackVariant,
    f.grappleDir,
    f.grapplePhase,
    action === 'knockdown' ? f.knockdownPhase : 'none',
    (f.knockdownRollDir * f.facing) as -1 | 1,
    overrideAction ? undefined : f.id,
  );
  const introNorm =
    action === 'intro' ? Math.max(0, Math.min(1, actionTime / Math.max(0.01, actionDuration))) : 1;
  const introAlpha =
    action !== 'intro'
      ? 1
      : f.style === 'wind'
        ? Math.min(1, introNorm / 0.25)
        : f.style === 'lightning'
          ? introNorm < 0.06
            ? 0
            : 1
          : f.style === 'void'
            ? Math.min(1, introNorm / 0.22)
            : f.style === 'water'
              ? Math.min(1, 0.15 + (introNorm / 0.2) * 0.85)
              : 1;
  const introGlow =
    action === 'intro' &&
    ((f.style === 'fire' && introNorm >= 0.38 && introNorm <= 0.72) ||
      (f.style === 'lightning' &&
        ((introNorm >= 0.06 && introNorm <= 0.32) || (introNorm >= 0.65 && introNorm <= 0.84))) ||
      (f.style === 'water' && introNorm >= 0.72 && introNorm <= 0.88));

  const baseFighterScale = f.scale && f.scale !== 1 ? f.scale : 1;
  // Subtle heavy breathing squash-and-stretch on oversized Eclipse Raid Titans
  const isTitan = baseFighterScale >= 1.2 && action !== 'ko';
  const titanBreath = isTitan ? Math.sin(animElapsed * 2.2) * 0.018 : 0;
  const landingImpulse = overrideAction
    ? 0
    : sampleLandingSquash(f.id, f.grounded, f.vy, animElapsed);
  const sq =
    action === 'ko' || action === 'knockdown'
      ? {sx: 1, sy: 1}
      : computeVolumetricSquash(
          action,
          actionTime,
          actionDuration,
          f.grounded,
          f.vy,
          landingImpulse,
        );
  const totalScaleX = baseFighterScale * sq.sx * (1 - titanBreath * 0.55);
  const totalScaleY = baseFighterScale * sq.sy * (1 + titanBreath);
  const hasScaleTransform =
    Math.abs(totalScaleX - 1) > 0.002 || Math.abs(totalScaleY - 1) > 0.002;
  if (hasScaleTransform) {
    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.scale(totalScaleX, totalScaleY);
    ctx.translate(-drawX, -drawY);
  }

  const baseAlpha = isSuperFreezeActor
    ? 1
    : isKuraiVanishing
      ? 0.12
      : action === 'intro'
        ? introAlpha
        : f.voidPhaseTimer > 0
          ? 0.36
          : f.invulnTimer > 0 || action === 'dodge'
            ? 0.58
            : 1;

  // Strict outer-perimeter-only composite halos via offscreen destination-out mask:
  // 100% of internal joint/limb overlaps and semi-transparent interior artifacts are eliminated.
  const useHighContrast = getHighContrastOutlines();
  const rimContrast = getRimLightContrast();
  const showHitRimFlash = !isSuperFreezeActor && f.hitFlashTimer > 0;
  const invScaleX = 1 / Math.max(0.5, totalScaleX);
  const invScaleY = 1 / Math.max(0.5, totalScaleY);
  const needsHc = useHighContrast && baseAlpha > 0.25;
  const needsRim = !needsHc && rimContrast > 0 && baseAlpha > 0.35;

  if (needsHc || needsRim || showHitRimFlash) {
    const scratch = ensureSilhouettePerimeterCanvases();
    if (scratch) {
      const {maskCanvas, maskCtx, ringCanvas, ringCtx} = scratch;
      maskCtx.globalCompositeOperation = 'source-over';
      maskCtx.setTransform(SIL_SCRATCH_DPR, 0, 0, SIL_SCRATCH_DPR, 0, 0);
      maskCtx.clearRect(0, 0, SIL_SCRATCH_W, SIL_SCRATCH_H);
      maskCtx.save();
      maskCtx.translate(SIL_SCRATCH_OX - drawX, SIL_SCRATCH_OY - drawY);
      drawFighterSilhouette(maskCtx, f.style, pose, f.facing, animElapsed, {
        alpha: 1,
        tint: '#070505',
        includeWeaponInTint: true,
        isDisarmed,
        action,
        weaponStyle: f.weaponStyle,
      });
      maskCtx.restore();

      if (needsHc) {
        const hcColor = f.id === 'p1' ? '#fef08a' : '#67e8f9';
        const ox = 1.6 * invScaleX;
        const oy = 1.6 * invScaleY;
        drawOuterPerimeterHalos(
          ctx,
          ringCtx,
          ringCanvas,
          maskCanvas,
          drawX,
          drawY,
          [
            [-ox, 0],
            [ox, 0],
            [0, -oy],
            [0, oy],
          ],
          hcColor,
          baseAlpha * 0.92,
        );
      } else if (needsRim) {
        const rimRatio = rimContrast / 100;
        const rim = arena ? ARENA_RIM_SPECS[arena] : null;
        const lightDirX =
          rim && rim.dx !== 0
            ? rim.dx > 0
              ? 1
              : -1
            : drawX < ARENA_WIDTH * 0.5
              ? 1
              : -1;
        const lightDirY = rim && rim.dy > 0 ? 1 : -1;
        const elemSpec = FIGHTER_SPECS[f.style];
        const rimOffset = 1.1 + rimRatio * 1.2;
        drawOuterPerimeterHalos(
          ctx,
          ringCtx,
          ringCanvas,
          maskCanvas,
          drawX,
          drawY,
          [
            [
              lightDirX * rimOffset * invScaleX,
              lightDirY * (rimOffset * 0.72) * invScaleY,
            ],
          ],
          elemSpec.accentPrimary,
          baseAlpha * (0.28 + rimRatio * 0.68),
        );
        if (rimRatio >= 0.55) {
          drawOuterPerimeterHalos(
            ctx,
            ringCtx,
            ringCanvas,
            maskCanvas,
            drawX,
            drawY,
            [[-lightDirX * 1.15 * invScaleX, -lightDirY * 0.85 * invScaleY]],
            elemSpec.accentSecondary,
            baseAlpha * (rimRatio - 0.45) * 0.48,
          );
        }
      }

      if (showHitRimFlash) {
        const elemSpec = FIGHTER_SPECS[f.style];
        const hx = 2.1 * invScaleX;
        const hy = 2.1 * invScaleY;
        const flashNorm = Math.max(0, Math.min(1, f.hitFlashTimer / 0.034));
        drawOuterPerimeterHalos(
          ctx,
          ringCtx,
          ringCanvas,
          maskCanvas,
          drawX,
          drawY,
          [
            [-hx, 0],
            [hx, 0],
            [0, -hy],
            [0, hy],
          ],
          elemSpec.accentSecondary,
          baseAlpha * (0.55 + 0.35 * flashNorm),
        );
      }
    }
  }

  drawFighterSilhouette(ctx, f.style, pose, f.facing, animElapsed, {
    alpha: baseAlpha,
    isEnergized: f.energy >= f.maxEnergy || Boolean(isSuperFreezeActor),
    isAttackGlow:
      Boolean(isSuperFreezeActor) ||
      introGlow ||
      f.attackPhase === 'active' ||
      f.attackPhase === 'windup' ||
      f.action === 'surge' ||
      (f.style === 'lightning' && action === 'victory') ||
      (f.action === 'attack_grapple' && f.grapplePhase !== 'whiff') ||
      (f.action === 'attack_light' && f.comboStep === 3),
    isBlock: !isSuperFreezeActor && (f.action === 'block' || f.blockFlashTimer > 0),
    isPoiseCracked:
      !isSuperFreezeActor &&
      f.maxGuardPoise > 0 &&
      f.guardPoise < f.maxGuardPoise * 0.25,
    isHitFlash: false,
    isIronWillFlash: !isSuperFreezeActor && f.ironWillFlashTimer > 0,
    isDisarmed,
    isDisarmFlash: !isSuperFreezeActor && f.disarmFlashTimer > 0,
    enchantment: f.enchantment,
    action,
    actionTime,
    actionDuration,
    voidStance: f.voidStance,
    voidStanceFlashTimer: f.voidStanceFlashTimer,
    isCounterStance: !isSuperFreezeActor && f.counterStanceTimer > 0,
    isStoneArmor: f.stoneArmorTimer > 0,
    isMistSlow: !isSuperFreezeActor && f.mistSlowTimer > 0,
    isSecondWindFlash: !isSuperFreezeActor && f.secondWindFlashTimer > 0,
    isGlacialMirror: !isSuperFreezeActor && f.glacialMirrorTimer > 0,
    isGlacialMirrorFlash: !isSuperFreezeActor && f.glacialMirrorFlashTimer > 0,
    isChilled: !isSuperFreezeActor && f.chillTimer > 0,
    isBurned: !isSuperFreezeActor && f.burnTimer > 0,
    isCrackedGuard: !isSuperFreezeActor && f.crackedGuardTimer > 0,
    isSoaked: !isSuperFreezeActor && f.soakedTimer > 0,
    isTailwind: !isSuperFreezeActor && f.tailwindTimer > 0,
    isGaleLift: !isSuperFreezeActor && f.galeLiftTimer > 0,
    isShocked: !isSuperFreezeActor && f.shockTimer > 0,
    isDazzled: !isSuperFreezeActor && f.dazzleTimer > 0,
    isVoidSiphon: !isSuperFreezeActor && f.voidSiphonTimer > 0,
    siphonTargetX: pose.chest.x + f.facing * 150,
    isSolarFlareFlash: !isSuperFreezeActor && f.solarFlareFlashTimer > 0,
    isEntangled: !isSuperFreezeActor && f.entangleTimer > 0,
    isBleeding: !isSuperFreezeActor && f.bleedTimer > 0,
    isMeltdown: !isSuperFreezeActor && f.meltdownTimer > 0,
    isEnvenomed: !isSuperFreezeActor && f.venomTimer > 0,
    isSuperFreeze: isSuperFreezeActor,
    isCritFlash: !isSuperFreezeActor && f.critEyeFlashTimer > 0,
    trailStyle: f.trailStyle,
    weaponStyle: f.weaponStyle,
    clothKey: overrideAction ? undefined : f.id,
  });

  if (hasScaleTransform) {
    ctx.restore();
  }

  // Hayate Gale Vault wind vortex rings
  if (f.style === 'wind' && action === 'skill') {
    ctx.save();
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.85)';
    ctx.lineWidth = 2.6;
    for (let r = 0; r < 3; r++) {
      const ry = drawY - 24 - r * 36;
      const rx = 26 + r * 14;
      ctx.beginPath();
      ctx.ellipse(drawX, ry, rx, 9, Math.sin(animElapsed * 20 + r) * 0.15, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (action === 'stunned') {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const angle = animElapsed * 6.5 + (i * Math.PI * 2) / 3;
      const sx = pose.head.x + Math.cos(angle) * 24;
      const sy = pose.head.y - 22 + Math.sin(angle) * 6;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  return pose;
}

function drawSuperFreezeBackdropProps(
  ctx: CanvasRenderingContext2D,
  actor: Fighter,
  sf: SuperFreezeState,
  alpha = 1,
) {
  const sfElapsed = interpSfElapsed(sf, alpha);
  const spec = FIGHTER_SPECS[sf.style];
  const progress = Math.min(1, sfElapsed / Math.max(0.01, sf.duration));
  const cx = actor.x;
  const cy = actor.y - 92;

  // 1. Floor spotlight & actor contact shadow
  ctx.save();
  const floorSpot = getCachedRadialGradient(
    ctx,
    `sfSpot:${sf.style}`,
    0,
    0,
    8,
    0,
    0,
    175,
    (g) => {
      g.addColorStop(0, `${spec.accentPrimary}66`);
      g.addColorStop(0.55, `${spec.accentPrimary}1f`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    },
  );
  ctx.save();
  ctx.translate(actor.x, FLOOR_Y);
  ctx.fillStyle = floorSpot;
  ctx.beginPath();
  ctx.ellipse(0, 2, 175, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const heightAboveFloor = Math.max(0, FLOOR_Y - actor.y);
  const shadowScale = Math.max(0.45, 1 - heightAboveFloor / 320);
  ctx.fillStyle = `rgba(3, 1, 6, ${0.65 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(actor.x, FLOOR_Y + 3, 46 * shadowScale, 10 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Collapsing shockwave ring + converging radial speed-lines
  ctx.save();
  const collapseEase = 1 - Math.pow(progress, 0.72);
  const ringR = 46 + collapseEase * 310;
  ctx.strokeStyle = spec.accentSecondary;
  ctx.globalAlpha = 0.35 + (1 - collapseEase) * 0.6;
  ctx.lineWidth = 4.5 - progress * 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  const innerRingR = 32 + ((collapseEase * 1.35) % 1) * 195;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, innerRingR, 0, Math.PI * 2);
  ctx.stroke();

  // Converging speed lines rushing inward toward the activator
  const lineCount = 28;
  for (let i = 0; i < lineCount; i++) {
    const angle = (i / lineCount) * Math.PI * 2 + Math.sin(i * 3.1) * 0.06;
    const cycle = (progress * 1.7 + i * 0.23) % 1;
    const outerR = 420 - cycle * 320;
    const innerR = Math.max(44, outerR - (75 + (i % 3) * 32));
    ctx.strokeStyle = i % 2 === 0 ? spec.accentSecondary : spec.accentPrimary;
    ctx.globalAlpha = (0.28 + cycle * 0.55) * (1 - progress * 0.25);
    ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
    ctx.lineTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Per-element behind-silhouette signature props
  if (sf.style === 'void') {
    // Sovereign Kurai: Blood Eclipse crimson-violet corona halo directly behind silhouette
    const haloY = cy - 18 + Math.sin(sfElapsed * 5) * 4;
    ctx.save();
    const corona = getCachedRadialGradient(
      ctx,
      'sfVoidCorona',
      0,
      0,
      34,
      0,
      0,
      152,
      (g) => {
        g.addColorStop(0, 'rgba(255, 228, 230, 0.95)');
        g.addColorStop(0.28, 'rgba(225, 29, 72, 0.72)');
        g.addColorStop(0.65, 'rgba(168, 85, 247, 0.32)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      },
    );
    ctx.save();
    ctx.translate(cx, haloY);
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(0, 0, 152, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Jagged rotating corona flares
    ctx.strokeStyle = 'rgba(245, 208, 254, 0.8)';
    ctx.lineWidth = 2.4;
    for (let fIdx = 0; fIdx < 12; fIdx++) {
      const a = sfElapsed * 2.2 + (fIdx / 12) * Math.PI * 2;
      const flareLen = 84 + Math.sin(sfElapsed * 14 + fIdx * 1.9) * 18;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 56, haloY + Math.sin(a) * 56);
      ctx.lineTo(cx + Math.cos(a + 0.08) * flareLen, haloY + Math.sin(a + 0.08) * flareLen);
      ctx.stroke();
    }

    // Black eclipse disc with violet inner rim
    ctx.fillStyle = '#040108';
    ctx.strokeStyle = '#f0abfc';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, haloY, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Orbiting void rings
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(cx, haloY, 108, 24, 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, haloY, 108, 24, -0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (sf.style === 'earth') {
    // Tetsu: glowing magma floor fissures & rising levitating rock shards
    ctx.save();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    for (let cIdx = -2; cIdx <= 2; cIdx++) {
      if (cIdx === 0) continue;
      const startX = actor.x + cIdx * 12;
      const dir = cIdx > 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(startX, FLOOR_Y + 2);
      ctx.lineTo(startX + dir * 28, FLOOR_Y + 11);
      ctx.lineTo(startX + dir * 64, FLOOR_Y + 5);
      ctx.lineTo(startX + dir * 96, FLOOR_Y + 14);
      ctx.stroke();
    }
    // Levitating jagged earth shards rising slowly
    for (let rIdx = 0; rIdx < 7; rIdx++) {
      const side = rIdx % 2 === 0 ? -1 : 1;
      const rx = actor.x + side * (42 + (rIdx * 19) % 72);
      const lift = ((sfElapsed * (46 + rIdx * 9) + rIdx * 24) % 150);
      const ry = FLOOR_Y - 18 - lift;
      const sz = 7 + (rIdx % 3) * 4;
      ctx.fillStyle = '#140c09';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(rx, ry - sz);
      ctx.lineTo(rx + sz * 0.85, ry + sz * 0.2);
      ctx.lineTo(rx - sz * 0.2, ry + sz * 0.9);
      ctx.lineTo(rx - sz * 0.9, ry - sz * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  } else if (sf.style === 'lightning') {
    // Raiden: vertical crackling thunderbolts & static ground ring behind silhouette
    ctx.save();
    ctx.strokeStyle = '#e9d5ff';
    ctx.lineWidth = 2.4;
    for (let b = 0; b < 4; b++) {
      const bx = actor.x + (b - 1.5) * 62;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + Math.sin(sfElapsed * 28 + b) * 18, FLOOR_Y * 0.38);
      ctx.lineTo(bx - Math.cos(sfElapsed * 32 + b) * 16, FLOOR_Y * 0.72);
      ctx.lineTo(bx + 8, FLOOR_Y);
      ctx.stroke();
    }
    ctx.restore();
  } else if (sf.style === 'ice') {
    // Yuki: crystalline frost spikes erupting from floor around silhouette
    ctx.save();
    ctx.fillStyle = 'rgba(14, 116, 144, 0.36)';
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      if (i === 0) continue;
      const sx = actor.x + i * 44;
      const sh = 44 + (Math.abs(i) === 1 ? 26 : 0);
      ctx.beginPath();
      ctx.moveTo(sx - 12, FLOOR_Y + 2);
      ctx.lineTo(sx + i * 4, FLOOR_Y - sh);
      ctx.lineTo(sx + 12, FLOOR_Y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  } else if (sf.style === 'light') {
    // Sora: radiant golden sun-halo directly behind silhouette
    const haloY = cy - 16;
    ctx.save();
    const sunGrad = getCachedRadialGradient(
      ctx,
      'sfSunHalo',
      0,
      0,
      18,
      0,
      0,
      145,
      (g) => {
        g.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
        g.addColorStop(0.35, 'rgba(250, 204, 21, 0.58)');
        g.addColorStop(1, 'rgba(250, 204, 21, 0)');
      },
    );
    ctx.save();
    ctx.translate(cx, haloY);
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 145, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
    ctx.lineWidth = 2.2;
    for (let r = 0; r < 12; r++) {
      const a = sfElapsed * 1.8 + (r / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 48, haloY + Math.sin(a) * 48);
      ctx.lineTo(cx + Math.cos(a) * 112, haloY + Math.sin(a) * 112);
      ctx.stroke();
    }
    ctx.restore();
  } else if (sf.style === 'wood') {
    // Ren: glowing emerald grove root circle behind silhouette
    ctx.save();
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2.6;
    for (let r = -2; r <= 2; r++) {
      if (r === 0) continue;
      const rx = actor.x + r * 46;
      const h = 44 + (Math.abs(r) === 1 ? 24 : 0);
      ctx.beginPath();
      ctx.moveTo(rx, FLOOR_Y + 2);
      ctx.quadraticCurveTo(rx - r * 10, FLOOR_Y - h * 0.5, rx + r * 6, FLOOR_Y - h);
      ctx.stroke();
    }
    ctx.restore();
  } else if (sf.style === 'metal') {
    // Jin: crossed silver sword-slash arcs converging behind silhouette
    ctx.save();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.4;
    for (let s = 0; s < 5; s++) {
      const ang = sfElapsed * 3.2 + (s * Math.PI) / 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 86, ang, ang + 0.9);
      ctx.stroke();
    }
    ctx.restore();
  } else if (sf.style === 'magma') {
    // Goro: glowing volcanic floor fissures behind silhouette
    ctx.save();
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 3.2;
    for (let i = -2; i <= 2; i++) {
      if (i === 0) continue;
      const sx = actor.x + i * 24;
      ctx.beginPath();
      ctx.moveTo(sx, FLOOR_Y + 2);
      ctx.lineTo(sx + i * 26, FLOOR_Y + 12);
      ctx.stroke();
    }
    ctx.restore();
  } else if (sf.style === 'venom') {
    // Mei: toxic violet-lime spore ring swirling behind silhouette
    ctx.save();
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 92, 42, 0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#bef264';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 92, 42, -0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Active freeze aura particles (no shadowBlur, zero per-particle save/restore)
  ctx.save();
  for (let i = 0; i < sf.particles.length; i++) {
    const p = sf.particles[i];
    const px =
      p.prevX !== undefined && Math.abs(p.x - p.prevX) < 120
        ? p.prevX + (p.x - p.prevX) * alpha
        : p.x;
    const py =
      p.prevY !== undefined && Math.abs(p.y - p.prevY) < 120
        ? p.prevY + (p.y - p.prevY) * alpha
        : p.y;
    const lifeRatio = p.life / Math.max(0.001, p.maxLife);
    const a = Math.max(0, p.alpha * lifeRatio);
    if (a <= 0.01) continue;
    ctx.globalAlpha = a;
    if (p.kind === 'ring') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.6;
      const radius = p.size * (1 + (1 - lifeRatio) * 2.1);
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'rock') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#18100c';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.5;
      ctx.fillRect(px - p.size * 0.5, py - p.size * 0.5, p.size, p.size * 0.85);
      ctx.strokeRect(px - p.size * 0.5, py - p.size * 0.5, p.size, p.size * 0.85);
    } else if (p.kind === 'droplet') {
      ctx.globalCompositeOperation = 'lighter';
      const angle = Math.atan2(p.vy, p.vx);
      ctx.fillStyle = '#06b6d4';
      ctx.globalAlpha = a * 0.28;
      ctx.beginPath();
      ctx.ellipse(px, py, p.size * 1.25, p.size * 1.85, angle, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.ellipse(px, py, p.size * 0.7, p.size * 1.2, angle, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'wind') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#34d399';
      ctx.globalAlpha = a * 0.3;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - p.vx * 0.045, py - p.vy * 0.045);
      ctx.stroke();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - p.vx * 0.045, py - p.vy * 0.045);
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a * 0.25;
      ctx.beginPath();
      ctx.arc(px, py, p.size * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSuperFreezeForegroundProps(
  ctx: CanvasRenderingContext2D,
  pose: WorldPose,
  sf: SuperFreezeState,
  alpha = 1,
) {
  const sfElapsed = interpSfElapsed(sf, alpha);
  ctx.save();
  if (sf.style === 'fire') {
    // Kazan: spiraling flame coils wrapping along the sheathed katana
    const bx = pose.weaponBase.x;
    const by = pose.weaponBase.y;
    const tx = pose.weaponTip.x;
    const ty = pose.weaponTip.y;
    const dx = tx - bx;
    const dy = ty - by;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;

    for (let strand = 0; strand < 2; strand++) {
      ctx.strokeStyle = strand === 0 ? '#ff6b2b' : '#fde047';
      ctx.lineWidth = strand === 0 ? 4.2 : 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const steps = 18;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const amp = (8 + (1 - t) * 7) * Math.sin(t * Math.PI);
        const phase = t * Math.PI * 5 - sfElapsed * 22 + strand * Math.PI;
        const px = bx + dx * t + nx * Math.sin(phase) * amp;
        const py = by + dy * t + ny * Math.sin(phase) * amp;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Ignition flash at katana tsuba guard
    const tsubaGrad = getCachedRadialGradient(
      ctx,
      'sfTsuba',
      0,
      0,
      2,
      0,
      0,
      28,
      (g) => {
        g.addColorStop(0, 'rgba(255, 245, 190, 0.95)');
        g.addColorStop(0.5, 'rgba(255, 90, 31, 0.55)');
        g.addColorStop(1, 'rgba(255, 90, 31, 0)');
      },
    );
    ctx.translate(bx, by);
    ctx.fillStyle = tsubaGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
  } else if (sf.style === 'earth') {
    // Tetsu: incandescent amber burst around the overhead warhammer head
    const hx = pose.weaponTip.x;
    const hy = pose.weaponTip.y;
    const pulse = 0.75 + Math.sin(sfElapsed * 26) * 0.25;
    const hammerGrad = getCachedRadialGradient(
      ctx,
      'sfHammer',
      0,
      0,
      4,
      0,
      0,
      56,
      (g) => {
        g.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
        g.addColorStop(0.45, 'rgba(245, 158, 11, 0.4)');
        g.addColorStop(1, 'rgba(245, 158, 11, 0)');
      },
    );
    ctx.translate(hx, hy);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = hammerGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
  } else if (sf.style === 'water') {
    // Kaito: glowing cyan spinning spear vortex ring + swirling water droplets
    const cx = pose.frontHand.x;
    const cy = pose.frontHand.y;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.88)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ecfeff';
    ctx.lineWidth = 2.2;
    for (let arc = 0; arc < 3; arc++) {
      const start = sfElapsed * 22 + (arc * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 64 + arc * 4, start, start + 0.95);
      ctx.stroke();
    }

    for (let d = 0; d < 8; d++) {
      const a = sfElapsed * 16 + (d * Math.PI * 2) / 8;
      const r = 68 + Math.sin(sfElapsed * 10 + d) * 8;
      const dx = cx + Math.cos(a) * r;
      const dy = cy + Math.sin(a) * r;
      ctx.fillStyle = d % 2 === 0 ? '#a5f3fc' : '#22d3ee';
      ctx.beginPath();
      ctx.ellipse(dx, dy, 5.5, 2.8, a + Math.PI * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sf.style === 'wind') {
    // Hayate: tight cyclone of orbiting emerald wind blades around crossed daggers
    const cx = pose.chest.x;
    const cy = pose.chest.y + 10;
    for (let b = 0; b < 6; b++) {
      const a = sfElapsed * 15 + (b * Math.PI * 2) / 6;
      const rX = 62 + (b % 2) * 18;
      const rY = 26 + (b % 2) * 8;
      const bx = cx + Math.cos(a) * rX;
      const by = cy + Math.sin(a) * rY - (b % 3) * 14;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(a + Math.PI * 0.45);
      ctx.fillStyle = b % 2 === 0 ? '#d1fae5' : '#34d399';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.quadraticCurveTo(0, -6, -16, 2);
      ctx.quadraticCurveTo(-2, -1, 16, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (sf.style === 'void') {
    // Kage: crackling dark-violet lightning arcs from outstretched palms
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 2.2;
    [pose.frontHand, pose.backHand].forEach((hand, hIdx) => {
      for (let bolt = 0; bolt < 3; bolt++) {
        const a = sfElapsed * 18 + bolt * 2.1 + hIdx * 3.1;
        const midX = hand.x + Math.cos(a) * 18 + Math.sin(sfElapsed * 45 + bolt) * 6;
        const midY = hand.y + Math.sin(a) * 18 - 6;
        const endX = hand.x + Math.cos(a) * 34;
        const endY = hand.y + Math.sin(a) * 34;
        ctx.beginPath();
        ctx.moveTo(hand.x, hand.y);
        ctx.lineTo(midX, midY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      }
    });
  } else if (sf.style === 'lightning') {
    // Raiden: electric spinning arc ring around overhead Bo Staff
    const cx = pose.frontHand.x;
    const cy = pose.frontHand.y;
    ctx.strokeStyle = 'rgba(196, 181, 253, 0.92)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    for (let b = 0; b < 4; b++) {
      const a = sfElapsed * 24 + (b * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 72, a, a + 0.75);
      ctx.stroke();
    }
  } else if (sf.style === 'ice') {
    // Yuki: swirling frost crystals orbiting crossed Twin Sai
    const cx = pose.chest.x;
    const cy = pose.chest.y + 8;
    for (let c = 0; c < 6; c++) {
      const a = sfElapsed * 12 + (c * Math.PI * 2) / 6;
      const px = cx + Math.cos(a) * 58;
      const py = cy + Math.sin(a) * 28;
      ctx.fillStyle = c % 2 === 0 ? '#e0f2fe' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(px, py - 8);
      ctx.lineTo(px + 5, py);
      ctx.lineTo(px, py + 8);
      ctx.lineTo(px - 5, py);
      ctx.closePath();
      ctx.fill();
    }
  } else if (sf.style === 'light') {
    // Sora: blazing golden solar ring around whirling nunchaku
    const cx = pose.frontHand.x;
    const cy = pose.frontHand.y;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.stroke();
  } else if (sf.style === 'wood') {
    const cx = pose.frontHand.x;
    const cy = pose.frontHand.y;
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.stroke();
  } else if (sf.style === 'metal') {
    const cx = pose.chest.x;
    const cy = pose.chest.y + 8;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.stroke();
  } else if (sf.style === 'magma') {
    const hx = pose.weaponTip.x;
    const hy = pose.weaponTip.y;
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(hx, hy, 34, 0, Math.PI * 2);
    ctx.stroke();
  } else if (sf.style === 'venom') {
    const cx = pose.chest.x;
    const cy = pose.chest.y + 8;
    ctx.strokeStyle = '#bef264';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 54, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSuperFreezeScreenOverlay(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  sf: SuperFreezeState,
  alpha = 1,
) {
  const sfElapsed = interpSfElapsed(sf, alpha);
  const actor = sf.actorId === state.p1.id ? state.p1 : state.p2;
  const spec = FIGHTER_SPECS[sf.style];
  const callout = SURGE_CALLOUTS[sf.style];

  const barProgress = Math.min(1, sfElapsed / 0.13);
  const barEase = 1 - Math.pow(1 - barProgress, 3);
  const exitFade = Math.min(1, (sf.duration - sfElapsed) / 0.08);
  const barH = 62 * barEase;

  // 1. Sleek top & bottom black widescreen letterbox bars
  ctx.save();
  ctx.fillStyle = '#030205';
  ctx.fillRect(0, 0, ARENA_WIDTH, barH);
  ctx.fillRect(0, ARENA_HEIGHT - barH, ARENA_WIDTH, barH);

  ctx.strokeStyle = spec.accentPrimary;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, barH);
  ctx.lineTo(ARENA_WIDTH, barH);
  ctx.moveTo(0, ARENA_HEIGHT - barH);
  ctx.lineTo(ARENA_WIDTH, ARENA_HEIGHT - barH);
  ctx.stroke();

  // 1b. Expanding geometric cut-in speed-lines & elemental shockwave aura rings (zero shadowBlur)
  const burstT = Math.min(1, sfElapsed / Math.max(0.01, sf.duration));
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = spec.accentSecondary;
  ctx.globalAlpha = (1 - burstT * 0.72) * 0.24 * exitFade;
  ctx.lineWidth = 2;
  for (let li = 0; li < 14; li++) {
    const a = (li / 14) * Math.PI * 2 + sfElapsed * 0.65;
    const r0 = 150 + ((li * 37) % 90) + burstT * 110;
    const r1 = r0 + 180 + ((li * 53) % 120);
    ctx.beginPath();
    ctx.moveTo(ARENA_WIDTH * 0.5 + Math.cos(a) * r0, ARENA_HEIGHT * 0.5 + Math.sin(a) * r0 * 0.62);
    ctx.lineTo(ARENA_WIDTH * 0.5 + Math.cos(a) * r1, ARENA_HEIGHT * 0.5 + Math.sin(a) * r1 * 0.62);
    ctx.stroke();
  }
  const ringProg = (sfElapsed * 2.1) % 1;
  ctx.globalAlpha = (1 - ringProg) * 0.34 * exitFade;
  ctx.strokeStyle = spec.accentPrimary;
  ctx.lineWidth = 3.2 * (1 - ringProg) + 0.8;
  ctx.beginPath();
  ctx.ellipse(
    ARENA_WIDTH * 0.5,
    ARENA_HEIGHT * 0.52,
    80 + ringProg * 360,
    50 + ringProg * 210,
    0,
    0,
    Math.PI * 2,
  );
  ctx.stroke();
  ctx.restore();

  // 2. Stylized Elemental Cut-In Brush-Stroke Banner in the upper sky band (below top letterbox)
  const slideIn = Math.min(1, sfElapsed / 0.16);
  const slideEase = 1 - Math.pow(1 - slideIn, 3);
  const dir = actor.facing; // Slide in from the activator's back side
  const offsetX = (1 - slideEase) * -280 * dir;
  const bannerY = 108;
  const bannerCenterX = ARENA_WIDTH * 0.5 + offsetX;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, slideEase * 1.15) * exitFade);
  ctx.translate(bannerCenterX, bannerY);

  // Brush-stroke ink backing
  ctx.fillStyle = 'rgba(8, 5, 11, 0.92)';
  ctx.beginPath();
  ctx.moveTo(-285, -24);
  ctx.lineTo(295, -31);
  ctx.lineTo(318, -8);
  ctx.lineTo(278, 3);
  ctx.lineTo(304, 27);
  ctx.lineTo(-270, 32);
  ctx.lineTo(-308, 12);
  ctx.lineTo(-276, 1);
  ctx.closePath();
  ctx.fill();

  // Top & bottom elemental brush highlight slashes
  ctx.strokeStyle = spec.accentSecondary;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-275, -24);
  ctx.lineTo(292, -30);
  ctx.moveTo(-264, 30);
  ctx.lineTo(296, 25);
  ctx.stroke();

  // Subtle fighter subtitle
  const playerLabel =
    state.mode === 'ai_vs_ai'
      ? actor.id === 'p1'
        ? 'AI 1'
        : 'AI 2'
      : actor.id === 'p1'
        ? 'PLAYER 1'
        : state.mode === 'local_pvp'
          ? 'PLAYER 2'
          : spec.title.toUpperCase();
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = callout.secondary;
  ctx.fillText(
    `${spec.name.toUpperCase()}  •  ${playerLabel}  •  ELEMENTAL SURGE`,
    0,
    -10,
    520,
  );

  // Main cut-in Surge Callout (layered stroke outline replaces expensive shadowBlur)
  ctx.font = '900 32px "Cinzel", Georgia, serif';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = callout.glow;
  ctx.globalAlpha = 0.32;
  ctx.strokeText(callout.text, 0, 19, 520);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#050307';
  ctx.fillText(callout.text, 2, 21, 520);
  ctx.fillStyle = callout.secondary;
  ctx.fillText(callout.text, 0, 19, 520);
  ctx.restore();
}

export function renderGameFrame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  textScale = 1,
  alpha = 1,
) {
  const a = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
  const sf = state.superFreeze;
  const interpElapsed =
    state.prevElapsed !== undefined && state.elapsed >= state.prevElapsed
      ? state.prevElapsed + (state.elapsed - state.prevElapsed) * a
      : state.elapsed;
  const interpStageElapsed =
    state.prevStageElapsed !== undefined &&
    state.stageElapsed >= state.prevStageElapsed
      ? state.prevStageElapsed + (state.stageElapsed - state.prevStageElapsed) * a
      : state.stageElapsed;
  const worldElapsed = sf ? interpStageElapsed : interpElapsed;
  activeFrameWindX = state.windGustVx ?? 0;

  const camZoom =
    state.prevCameraZoom !== undefined
      ? state.prevCameraZoom + (state.cameraZoom - state.prevCameraZoom) * a
      : state.cameraZoom;
  const camFocusX =
    state.prevCameraFocusX !== undefined
      ? state.prevCameraFocusX +
        (state.cameraFocusX - state.prevCameraFocusX) * a
      : state.cameraFocusX;
  const camFocusY =
    state.prevCameraFocusY !== undefined
      ? state.prevCameraFocusY +
        (state.cameraFocusY - state.prevCameraFocusY) * a
      : state.cameraFocusY;

  ctx.save();

  // Subtle camera zoom toward slow-motion final blow impact point or Super Freeze activator
  if (camZoom > 1.001) {
    const zoom = camZoom;
    const halfW = ARENA_WIDTH / (2 * zoom);
    const halfH = ARENA_HEIGHT / (2 * zoom);
    const clampedX = Math.max(halfW, Math.min(ARENA_WIDTH - halfW, camFocusX));
    const clampedY = Math.max(halfH, Math.min(ARENA_HEIGHT - halfH, camFocusY));
    ctx.translate(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5);
    ctx.scale(zoom, zoom);
    ctx.translate(-clampedX, -clampedY);
  }

  if (sf) {
    const sfElapsed = interpSfElapsed(sf, a);
    const progress = Math.min(1, sfElapsed / Math.max(0.01, sf.duration));
    const vib = 2.4 * Math.sin(progress * Math.PI);
    ctx.translate(
      Math.sin(sfElapsed * 95) * vib,
      Math.cos(sfElapsed * 112) * vib * 0.75,
    );
  } else if (state.shakeTimer > 0) {
    const mag = state.shakeIntensity * (state.shakeTimer / 0.25);
    const sx = (Math.random() * 2 - 1) * mag;
    const sy = (Math.random() * 2 - 1) * mag;
    ctx.translate(sx, sy);
  }

  const gfx = getActiveGraphicsSettings();
  drawCachedParallaxBackdrop(
    ctx,
    state.arena,
    worldElapsed,
    camFocusX,
    gfx,
    drawBackdrop,
    state.weatherPreset,
  );

  // Dynamic animated stage elements per time-of-day weather preset
  drawAnimatedWeatherStageDetails(
    ctx,
    state.weatherPreset,
    worldElapsed,
    gfx.parallaxWeather ? (ARENA_WIDTH * 0.5 - camFocusX) * 0.14 : 0,
  );

  // Interactive midground bamboo stalks & swaying edge lanterns
  drawStageProps(ctx, state.stageProps, worldElapsed);

  // Living elemental & time-of-day atmospheric weather particles (pre-allocated pool, zero shadowBlur)
  const camParallaxX = gfx.parallaxWeather
    ? (ARENA_WIDTH * 0.5 - camFocusX) * 0.14
    : 0;
  if (gfx.parallaxWeather) {
    if (state.arena === 'bamboo') {
      // Rainy Bamboo Forest keeps its floor ripples & crisp angled rain streaks
      const wInt = 0.45 + (state.weatherIntensity ?? 0) * 0.55;
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
      ctx.lineWidth = 1.1;
      const rippleCount = Math.max(3, Math.round(10 * gfx.particleDensity));
      for (let r = 0; r < rippleCount; r++) {
        const cycle = (worldElapsed * (1.5 + (r % 3) * 0.45) + r * 0.31) % 1;
        const rx = ((r * 139 + Math.floor(worldElapsed * 0.7 + r) * 73) % (ARENA_WIDTH - 80)) + 40;
        const ry = FLOOR_Y + 4 + (r % 4) * 4;
        ctx.globalAlpha = (1 - cycle) * 0.42 * wInt;
        ctx.beginPath();
        ctx.ellipse(rx, ry, 4 + cycle * 22, 1.4 + cycle * 4.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const rainCount = Math.max(10, Math.round(32 * gfx.particleDensity * wInt));
      ctx.strokeStyle = 'rgba(207, 250, 254, 0.22)';
      ctx.lineWidth = 1.05;
      ctx.globalAlpha = 0.65;
      const windSlope = -12 + (state.windGustVx ?? 0) * 0.06;
      ctx.beginPath();
      for (let i = 0; i < rainCount; i++) {
        const rx =
          ((i * 97 + worldElapsed * (-190 + (state.windGustVx ?? 0) * 0.8) + camParallaxX * 1.6 + ARENA_WIDTH * 4) %
            (ARENA_WIDTH + 60)) -
          30;
        const ry =
          ((i * 151 + worldElapsed * (640 + (i % 4) * 90)) % (FLOOR_Y + 20)) - 20;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + windSlope, ry + 26 + (i % 3) * 8);
      }
      ctx.stroke();
      ctx.restore();
    } else if (state.arena === 'forge') {
      // Volcanic Forge: subtle rising heat-shimmer wave ribbons
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.14)';
      ctx.lineWidth = 2.4;
      const shimmerCount = Math.max(2, Math.round(6 * gfx.particleDensity));
      for (let h = 0; h < shimmerCount; h++) {
        const hx = ((h * 210 + 90 + camParallaxX) % (ARENA_WIDTH - 40)) + 20;
        const rise = (worldElapsed * (38 + (h % 3) * 10) + h * 45) % 240;
        const hy = FLOOR_Y - 12 - rise;
        ctx.globalAlpha = Math.sin((rise / 240) * Math.PI) * 0.22;
        ctx.beginPath();
        ctx.moveTo(hx - 22, hy);
        ctx.quadraticCurveTo(
          hx,
          hy - 8 + Math.sin(worldElapsed * 6 + h) * 5,
          hx + 22,
          hy,
        );
        ctx.stroke();
      }
      ctx.restore();
    } else if (state.arena === 'pagoda') {
      // Storm Pagoda: slow drifting high-altitude mist ribbons
      ctx.save();
      ctx.fillStyle = 'rgba(203, 213, 225, 0.08)';
      for (let m = 0; m < 4; m++) {
        const mx =
          ((m * 340 + worldElapsed * (20 + m * 6) + camParallaxX * 1.5 + ARENA_WIDTH * 2) %
            (ARENA_WIDTH + 240)) -
          120;
        const my = FLOOR_Y - 36 - m * 44;
        ctx.beginPath();
        ctx.ellipse(mx, my, 120 + m * 20, 14, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawStageWeatherParticles(
      ctx,
      state.weatherPreset,
      worldElapsed,
      camParallaxX,
      state.windGustVx ?? 0,
      gfx.particleDensity,
    );
  }

  // Temporary arena floor marks (scorch burns, frost fractures, impact craters — pooled <= 12)
  if (state.floorMarks.length > 0) {
    drawFloorMarks(ctx, state.floorMarks);
  }

  // Contact shadows + reference-style under-foot floor glow (golden-amber for P1, cyan for P2 in Local 2P)
  for (let fi = 0; fi < 2; fi++) {
    const f = fi === 0 ? state.p1 : state.p2;
    if (sf && f.id === sf.actorId) continue;
    const fx = interpFighterX(f, a);
    const fy = interpFighterY(f, a);
    const heightAboveFloor = Math.max(0, FLOOR_Y - fy);
    const scale = Math.max(0.45, 1 - heightAboveFloor / 320);
    ctx.fillStyle = `rgba(5, 2, 4, ${0.55 * scale})`;
    ctx.beginPath();
    ctx.ellipse(fx, FLOOR_Y + 3, 44 * scale, 9 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    if (f.id === 'p1' && state.mode !== 'ai_vs_ai') {
      drawUnderFootIndicator(ctx, fx, FLOOR_Y, 'p1', scale, 0.95 * scale);
    } else if (f.id === 'p2' && state.mode === 'local_pvp') {
      drawUnderFootIndicator(ctx, fx, FLOOR_Y, 'p2', scale, 0.95 * scale);
    }
  }

  // Lingering mist / molten floor zones (Tidal Blink, Goro molten patch, Mei toxic blossom)
  state.mistZones.forEach((mz) => {
    const alpha = Math.min(1, mz.life / 0.5) * 0.72;
    ctx.save();
    ctx.globalAlpha = alpha;
    const qMzR = Math.max(16, Math.round(mz.radius));
    if (mz.kind === 'molten_patch') {
      const grad = getCachedRadialGradient(
        ctx,
        `mzMolten:${qMzR}`,
        0,
        -4,
        8,
        0,
        -4,
        qMzR,
        (g) => {
          g.addColorStop(0, 'rgba(251, 146, 60, 0.52)');
          g.addColorStop(0.6, 'rgba(239, 68, 68, 0.34)');
          g.addColorStop(1, 'rgba(239, 68, 68, 0)');
        },
      );
      ctx.save();
      ctx.translate(mz.x, FLOOR_Y);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -2, mz.radius, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, -2, mz.radius * 0.65, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (mz.kind === 'venom_blossom') {
      const grad = getCachedRadialGradient(
        ctx,
        `mzVenom:${qMzR}`,
        0,
        -36,
        10,
        0,
        -36,
        qMzR,
        (g) => {
          g.addColorStop(0, 'rgba(168, 85, 247, 0.4)');
          g.addColorStop(0.58, 'rgba(190, 242, 100, 0.22)');
          g.addColorStop(1, 'rgba(168, 85, 247, 0)');
        },
      );
      ctx.save();
      ctx.translate(mz.x, FLOOR_Y);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -28, mz.radius, 50, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      for (let i = 0; i < 4; i++) {
        const sway = Math.sin(worldElapsed * 3.4 + i * 1.9 + mz.id) * 24;
        const lift = ((worldElapsed * 20 + i * 16) % 54);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(190, 242, 100, 0.32)' : 'rgba(192, 132, 252, 0.28)';
        ctx.beginPath();
        ctx.arc(mz.x + sway + (i - 1.5) * 24, FLOOR_Y - 14 - lift, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const grad = getCachedRadialGradient(
        ctx,
        `mzWater:${qMzR}`,
        0,
        -38,
        10,
        0,
        -38,
        qMzR,
        (g) => {
          g.addColorStop(0, 'rgba(103, 232, 249, 0.36)');
          g.addColorStop(0.55, 'rgba(6, 182, 212, 0.2)');
          g.addColorStop(1, 'rgba(6, 182, 212, 0)');
        },
      );
      ctx.save();
      ctx.translate(mz.x, FLOOR_Y);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -26, mz.radius, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      for (let i = 0; i < 4; i++) {
        const sway = Math.sin(worldElapsed * 3.2 + i * 1.7 + mz.id) * 28;
        const lift = ((worldElapsed * 22 + i * 18) % 58);
        ctx.fillStyle = 'rgba(207, 250, 254, 0.28)';
        ctx.beginPath();
        ctx.ellipse(
          mz.x + sway + (i - 1.5) * 30,
          FLOOR_Y - 12 - lift,
          24,
          10,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.restore();
  });

  // Afterimages (Flame Dash, Shadow-Step Dodge, & Eclipse Rift)
  state.afterimages.forEach((img) => {
    const safeAlpha = Math.max(0, Math.min(1, img.alpha));
    if (safeAlpha <= 0.02) return;
    const pose = solveWorldPose(
      img.x,
      img.y,
      img.facing,
      img.style,
      img.action,
      img.actionTime,
      0.6,
      worldElapsed,
      img.comboStep,
      false,
      img.attackVariant,
      img.grappleDir,
      img.grapplePhase,
    );
    drawFighterSilhouette(ctx, img.style, pose, img.facing, worldElapsed, {
      alpha: safeAlpha * 0.48,
      tint:
        img.action === 'dodge' || img.action === 'wakeup_roll'
          ? '#16111c'
          : FIGHTER_SPECS[img.style].accentPrimary,
    });
  });
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  // Weapon trails
  const isBareKnuckle = state.mutator === 'bare_knuckle';
  drawWeaponTrails(ctx, state.p1, worldElapsed, isBareKnuckle, a);
  drawWeaponTrails(ctx, state.p2, worldElapsed, isBareKnuckle, a);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  // Telegraphed floor warning zones (Eclipse Raid boss & stage hazards)
  if (state.hazards.length > 0) {
    drawTelegraphedHazardWarnings(ctx, state.hazards, worldElapsed);
  }

  // Active 3v3 Crew Battle tag-in assist actors
  if (state.activeAssists.length > 0) {
    drawActiveAssistActors(ctx, state.activeAssists, worldElapsed, a);
  }

  // Fighters (KO rests behind victorious fighter; Super Freeze actor renders after scrim)
  const firstFighter =
    state.p2.action === 'ko' && state.p1.action !== 'ko' ? state.p2 : state.p1;
  const secondFighter = firstFighter === state.p1 ? state.p2 : state.p1;
  for (let fi = 0; fi < 2; fi++) {
    const f = fi === 0 ? firstFighter : secondFighter;
    if (sf && f.id === sf.actorId) continue;
    const fScale = f.scale ?? 1;
    const fx = interpFighterX(f, a);
    const fy = interpFighterY(f, a);
    const isRaidTitan = Boolean(state.raid?.active && f.id === 'p2');
    const isKuraiVanishing =
      state.kuraiAmbushTimer > 0 && f.id === 'p2' && f.isBoss;
    const isUnarmedVisual = f.disarmTimer > 0 || isBareKnuckle;
    const pose = renderSingleFighter(
      ctx,
      f,
      worldElapsed,
      undefined,
      undefined,
      undefined,
      undefined,
      state.arena,
      state.mutator,
      isKuraiVanishing,
      a,
    );
    if (gfx.rimLighting && !isKuraiVanishing) {
      drawFighterFloorReflection2D(
        ctx,
        pose,
        f.style,
        state.arena,
        fx,
        fy,
        isUnarmedVisual,
        fScale,
      );
    }
    if (isRaidTitan && state.raid && f.action !== 'ko') {
      if (!isUnarmedVisual) {
        drawRaidTitanColossalWeapon(
          ctx,
          pose,
          f,
          state.raid.bossId,
          worldElapsed,
          a,
        );
      }
      if (gfx.rimLighting) {
        drawRaidTitanCrackedArmor2D(ctx, pose, f, state.raid, worldElapsed, a);
      }
      if (state.raid.shield > 0) {
        drawCrystallineRaidShield2D(ctx, f, state.raid, worldElapsed, a);
      }
    }
    const tagAlpha = computeOverheadTagAlpha(state, f.action);
    if (tagAlpha > 0.02) {
      const badges = resolveControllerBadges({
        mode: state.mode,
        isBoss: state.p2.isBoss || state.isBossMatch,
        isRaid: Boolean(state.raid?.active),
        aiDifficultyLevel: state.aiDifficultyLevel,
        ai1DifficultyLevel: state.ai1DifficultyLevel,
        ai2DifficultyLevel: state.ai2DifficultyLevel,
        dummyBehavior: state.training?.dummyBehavior,
        p2Action: state.p2.action,
      });
      const hasTallHat =
        f.style === 'lightning' ||
        f.style === 'earth' ||
        f.style === 'void';
      drawOverheadFighterTag2D(
        ctx,
        pose.head,
        fx,
        fy,
        fScale,
        hasTallHat,
        f.id === 'p1' ? badges.p1 : badges.p2,
        tagAlpha,
      );
    }
  }

  // Active erupting hazard columns/fissures
  if (state.hazards.length > 0) {
    drawEruptingHazards(ctx, state.hazards, worldElapsed);
  }

  // Mid-match wind gust streak lines (Bamboo Forest & Sunset Dojo)
  if (gfx.parallaxWeather && state.windGustTimer > 0) {
    drawWindGustStreaks(ctx, state.windGustVx, worldElapsed);
  }

  // Dropped / Disarmed spinning weapons on the dojo floor
  for (let dwi = 0; dwi < state.droppedWeapons.length; dwi++) {
    const dw = state.droppedWeapons[dwi];
    const dwX =
      dw.prevX !== undefined && Math.abs(dw.x - dw.prevX) < 120
        ? dw.prevX + (dw.x - dw.prevX) * a
        : dw.x;
    const dwY =
      dw.prevY !== undefined && Math.abs(dw.y - dw.prevY) < 120
        ? dw.prevY + (dw.y - dw.prevY) * a
        : dw.y;
    const dwAngle =
      dw.prevAngle !== undefined
        ? dw.prevAngle + (dw.angle - dw.prevAngle) * a
        : dw.angle;
    const halfLen =
      dw.style === 'void'
        ? 58
        : dw.style === 'water' || dw.style === 'lightning'
          ? 76
          : dw.style === 'earth'
            ? 55
            : dw.style === 'fire'
              ? 50
              : dw.style === 'wood'
                ? 42
                : dw.style === 'light'
                  ? 32
                  : dw.style === 'metal'
                    ? 30
                    : dw.style === 'magma'
                      ? 28
                      : dw.style === 'venom'
                        ? 24
                        : 28;
    const alpha = Math.min(1, dw.life / 0.65);
    const synthPose: WorldPose = {
      pelvis: {x: 0, y: 0},
      chest: {x: 0, y: 0},
      head: {x: 0, y: 0},
      frontShoulder: {x: 0, y: 0},
      frontElbow: {x: 0, y: 0},
      frontHand: {x: 0, y: 0},
      backShoulder: {x: 0, y: 0},
      backElbow: {x: 0, y: 0},
      backHand: {x: -halfLen * 0.4 * dw.facing, y: 8},
      frontHip: {x: 0, y: 0},
      frontKnee: {x: 0, y: 0},
      frontFoot: {x: 0, y: 0},
      backHip: {x: 0, y: 0},
      backKnee: {x: 0, y: 0},
      backFoot: {x: 0, y: 0},
      weaponBase: {x: -halfLen * dw.facing, y: 0},
      weaponTip: {x: halfLen * dw.facing, y: 0},
      backWeaponBase: {x: -halfLen * dw.facing, y: 0},
      backWeaponTip: {x: halfLen * dw.facing, y: 0},
      torsoAngle: 0,
      headTilt: 0,
    };

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(dwX, dwY);
    ctx.rotate(dwAngle);
    drawWeapon(
      ctx,
      dw.style,
      synthPose,
      dw.facing,
      worldElapsed,
      false,
      dw.bounces === 0,
      undefined,
      undefined,
      dw.weaponStyle,
    );
    if (
      dw.style === 'wind' ||
      dw.style === 'ice' ||
      dw.style === 'metal' ||
      dw.style === 'magma' ||
      dw.style === 'venom' ||
      dw.style === 'void'
    ) {
      drawWeapon(
        ctx,
        dw.style,
        {
          ...synthPose,
          weaponBase: {x: -halfLen * dw.facing - 8, y: 10},
          weaponTip: {x: halfLen * dw.facing - 8, y: 10},
        },
        dw.facing,
        worldElapsed,
        false,
        dw.bounces === 0,
        undefined,
        undefined,
        dw.weaponStyle,
      );
    }
    ctx.restore();
  }

  // Elemental Surges / Shockwaves / Projectiles
  const rimRatio = getRimLightContrast() / 100;
  for (let swi = 0; swi < state.shockwaves.length; swi++) {
    const sw = state.shockwaves[swi];
    const swX =
      sw.prevX !== undefined && Math.abs(sw.x - sw.prevX) < 140
        ? sw.prevX + (sw.x - sw.prevX) * a
        : sw.x;
    ctx.save();
    const dir = sw.vx >= 0 ? 1 : -1;
    const progress = 1 - sw.life / sw.maxLife;
    const alpha = Math.min(1, sw.life * 3.5);
    ctx.globalAlpha = alpha;

    if (sw.kind === 'seismic') {
      const grad = getCachedRadialGradient(
        ctx,
        'swSeismic',
        0,
        -10,
        4,
        0,
        -18,
        68,
        (g) => {
          g.addColorStop(0, 'rgba(253, 224, 71, 0.9)');
          g.addColorStop(0.5, 'rgba(245, 158, 11, 0.45)');
          g.addColorStop(1, 'rgba(245, 158, 11, 0)');
        },
      );
      ctx.save();
      ctx.translate(swX, FLOOR_Y);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, -14, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#120a0d';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.6 + rimRatio * 1.4;
      for (let i = 0; i < 3; i++) {
        const ox = swX - dir * i * 22;
        const h =
          (sw.height - i * 11) * (0.85 + Math.sin(progress * 15 + i) * 0.15);
        ctx.beginPath();
        ctx.moveTo(ox - 16, FLOOR_Y + 2);
        ctx.lineTo(ox + 3 * dir, FLOOR_Y - h);
        ctx.lineTo(ox + 18, FLOOR_Y + 2);
        ctx.closePath();
        ctx.fill();
        if (rimRatio > 0) ctx.stroke();
      }
    } else if (sw.kind === 'tidal_whip') {
      // Glowing cyan water whip extending horizontally from originX to swX
      const yMid = sw.y;
      const segments = 14;

      // Outer luminous water ribbon
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.45 + rimRatio * 0.5})`;
      ctx.lineWidth = 8 + rimRatio * 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const px = sw.originX + (swX - sw.originX) * t;
        const py = yMid + Math.sin(t * Math.PI * 3 - worldElapsed * 24) * 12 * Math.sin(t * Math.PI);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Inner bright core
      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Glowing spear-whip head crest
      ctx.fillStyle = '#a5f3fc';
      ctx.beginPath();
      ctx.moveTo(swX + dir * 24, yMid);
      ctx.lineTo(swX - dir * 14, yMid - 12);
      ctx.lineTo(swX - dir * 6, yMid);
      ctx.lineTo(swX - dir * 14, yMid + 12);
      ctx.closePath();
      ctx.fill();
    } else if (sw.kind === 'gale_tornado') {
      // Tall swirling whirlwind tornado across the floor
      const topY = FLOOR_Y - sw.height;
      const centerX = swX;
      const qH = Math.round(sw.height);

      // Funnel silhouette glow
      const funnelGrad = getCachedLinearGradient(
        ctx,
        `swGale:${qH}`,
        0,
        0,
        0,
        -qH,
        (g) => {
          g.addColorStop(0, 'rgba(52, 211, 153, 0.35)');
          g.addColorStop(0.5, 'rgba(167, 243, 208, 0.45)');
          g.addColorStop(1, 'rgba(236, 253, 245, 0.25)');
        },
      );
      ctx.save();
      ctx.translate(centerX, FLOOR_Y);
      ctx.fillStyle = funnelGrad;
      ctx.beginPath();
      ctx.moveTo(-18, 0);
      ctx.quadraticCurveTo(-30, -sw.height * 0.45, -52, -sw.height);
      ctx.lineTo(52, -sw.height);
      ctx.quadraticCurveTo(30, -sw.height * 0.45, 18, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      void topY;

      // Swirling horizontal wind rings climbing the funnel
      for (let r = 0; r < 7; r++) {
        const frac = ((r / 7 + worldElapsed * 2.4) % 1);
        const ry = FLOOR_Y - frac * sw.height;
        const rxRadius = 16 + frac * 38;
        const swayX = Math.sin(worldElapsed * 18 + r * 1.4) * 7;
        ctx.strokeStyle =
          r % 2 === 0
            ? 'rgba(236, 253, 245, 0.85)'
            : 'rgba(52, 211, 153, 0.78)';
        ctx.lineWidth = 2.0 + rimRatio * 1.2;
        ctx.beginPath();
        ctx.ellipse(centerX + swayX, ry, rxRadius, 7 + frac * 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (sw.kind === 'void_rift') {
      // Dark-violet jagged void energy wave surging across the floor
      const grad = getCachedRadialGradient(
        ctx,
        'swVoidRift',
        0,
        -22,
        6,
        0,
        -26,
        82,
        (g) => {
          g.addColorStop(0, 'rgba(245, 208, 254, 0.92)');
          g.addColorStop(0.45, 'rgba(192, 38, 211, 0.55)');
          g.addColorStop(1, 'rgba(107, 33, 168, 0)');
        },
      );
      ctx.save();
      ctx.translate(swX, FLOOR_Y);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, -24, 82, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#07020d';
      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = 1.6 + rimRatio * 1.4;
      for (let i = 0; i < 3; i++) {
        const ox = swX - dir * i * 22;
        const h =
          (sw.height - i * 14) * (0.85 + Math.sin(progress * 18 + i) * 0.15);
        ctx.beginPath();
        ctx.moveTo(ox - 18, FLOOR_Y + 2);
        ctx.lineTo(ox + dir * 10, FLOOR_Y - h);
        ctx.lineTo(ox + 18, FLOOR_Y + 2);
        ctx.closePath();
        ctx.fill();
        if (rimRatio > 0) ctx.stroke();
      }
    } else if (sw.kind === 'astral_crescent') {
      // Sovereign Kurai Phase-2: Sweeping crimson-violet astral crescent energy blade
      const cy = sw.y;
      const rOuter = Math.max(48, sw.height * 0.62);
      const crescentGrad = getCachedRadialGradient(
        ctx,
        'swAstralCrescent',
        0,
        0,
        6,
        0,
        0,
        rOuter,
        (g) => {
          g.addColorStop(0, 'rgba(253, 242, 248, 0.88)');
          g.addColorStop(0.45, 'rgba(225, 29, 72, 0.56)');
          g.addColorStop(0.78, 'rgba(168, 85, 247, 0.28)');
          g.addColorStop(1, 'rgba(88, 28, 135, 0)');
        },
      );
      ctx.save();
      ctx.translate(swX, cy);
      ctx.fillStyle = crescentGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(dir, 1);
      // Outer crimson crescent blade
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(-8, 0, rOuter * 0.88, -Math.PI * 0.44, Math.PI * 0.44);
      ctx.arc(-22, 0, rOuter * 0.72, Math.PI * 0.42, -Math.PI * 0.42, true);
      ctx.closePath();
      ctx.fill();

      // Inner violet-white razor edge
      ctx.strokeStyle = '#fdf2f8';
      ctx.lineWidth = 2.4 + rimRatio * 1.4;
      ctx.beginPath();
      ctx.arc(-8, 0, rOuter * 0.88, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(-14, 0, rOuter * 0.79, -Math.PI * 0.4, Math.PI * 0.4);
      ctx.stroke();
      ctx.restore();
    } else if (sw.kind === 'lightning_pillar') {
      // Towering sky-to-ground violet-white lightning pillar
      const pillarGrad = getCachedLinearGradient(
        ctx,
        'swLightPillar',
        -58,
        0,
        58,
        0,
        (g) => {
          g.addColorStop(0, 'rgba(168, 85, 247, 0)');
          g.addColorStop(0.35, 'rgba(168, 85, 247, 0.44)');
          g.addColorStop(0.5, 'rgba(243, 232, 255, 0.72)');
          g.addColorStop(0.65, 'rgba(168, 85, 247, 0.44)');
          g.addColorStop(1, 'rgba(168, 85, 247, 0)');
        },
      );
      ctx.save();
      ctx.translate(swX, 0);
      ctx.fillStyle = pillarGrad;
      ctx.fillRect(-58, 0, 116, FLOOR_Y);
      ctx.restore();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.2 + rimRatio * 1.0;
      for (let bolt = -1; bolt <= 1; bolt++) {
        ctx.beginPath();
        ctx.moveTo(swX + bolt * 24, 0);
        for (let seg = 1; seg <= 6; seg++) {
          const sy = (seg / 6) * FLOOR_Y;
          const jitter = Math.sin(worldElapsed * 48 + seg * 2.1 + bolt) * 18;
          ctx.lineTo(swX + bolt * 20 + jitter, sy);
        }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(233, 213, 255, 0.56)';
      ctx.beginPath();
      ctx.ellipse(swX, FLOOR_Y, 64, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (sw.kind === 'ice_wave') {
      // Traveling wave of jagged glowing cyan ice spikes across the floor
      const grad = getCachedRadialGradient(
        ctx,
        'swIceWave',
        0,
        -20,
        6,
        0,
        -24,
        74,
        (g) => {
          g.addColorStop(0, 'rgba(224, 242, 254, 0.88)');
          g.addColorStop(0.5, 'rgba(56, 189, 248, 0.45)');
          g.addColorStop(1, 'rgba(56, 189, 248, 0)');
        },
      );
      ctx.save();
      ctx.translate(swX, FLOOR_Y);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, -20, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(12, 74, 110, 0.85)';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.6 + rimRatio * 1.2;
      for (let i = 0; i < 4; i++) {
        const ox = swX - dir * i * 20;
        const h =
          (sw.height - i * 14) * (0.85 + Math.sin(progress * 16 + i) * 0.15);
        ctx.beginPath();
        ctx.moveTo(ox - 15, FLOOR_Y + 2);
        ctx.lineTo(ox + dir * 10, FLOOR_Y - h);
        ctx.lineTo(ox + 15, FLOOR_Y + 2);
        ctx.closePath();
        ctx.fill();
        if (rimRatio > 0) ctx.stroke();
      }
    } else if (sw.kind === 'solar_beam') {
      // Wide horizontal radiant beam of solar energy
      const startX = sw.originX;
      const endX = dir === 1 ? Math.max(sw.originX + sw.width, swX) : Math.min(sw.originX - sw.width, swX);
      const minX = Math.min(startX, endX);
      const beamW = Math.max(sw.width, Math.abs(endX - startX));
      const beamGrad = getCachedLinearGradient(
        ctx,
        'swSolarBeam',
        0,
        -48,
        0,
        48,
        (g) => {
          g.addColorStop(0, 'rgba(250, 204, 21, 0)');
          g.addColorStop(0.25, 'rgba(250, 204, 21, 0.48)');
          g.addColorStop(0.5, 'rgba(255, 251, 214, 0.72)');
          g.addColorStop(0.75, 'rgba(250, 204, 21, 0.48)');
          g.addColorStop(1, 'rgba(250, 204, 21, 0)');
        },
      );
      ctx.save();
      ctx.translate(0, sw.y);
      ctx.fillStyle = beamGrad;
      ctx.fillRect(minX, -48, beamW, 96);
      ctx.restore();

      ctx.fillStyle = 'rgba(254, 249, 195, 0.62)';
      ctx.fillRect(minX, sw.y - 12, beamW, 24);

      // Radiant orb at beam origin (softened to avoid solid white blowout)
      ctx.fillStyle = 'rgba(254, 240, 138, 0.72)';
      ctx.beginPath();
      ctx.arc(startX, sw.y, 28, 0, Math.PI * 2);
      ctx.fill();
    } else if (sw.kind === 'thorn_leaf') {
      ctx.save();
      ctx.translate(swX, sw.y);
      ctx.rotate(worldElapsed * 18 * dir);
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#ecfccb';
      ctx.lineWidth = 1.2 + rimRatio * 1.1;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.quadraticCurveTo(0, -8, -14, 0);
      ctx.quadraticCurveTo(0, 8, 14, 0);
      ctx.closePath();
      ctx.fill();
      if (rimRatio > 0) ctx.stroke();
      ctx.restore();
    } else if (sw.kind === 'thorn_root') {
      ctx.fillStyle = '#142616';
      ctx.strokeStyle = '#bef264';
      ctx.lineWidth = 1.6 + rimRatio * 1.2;
      for (let i = 0; i < 3; i++) {
        const ox = swX - dir * i * 18;
        const h = (sw.height - i * 12) * (0.85 + Math.sin(progress * 14 + i) * 0.15);
        ctx.beginPath();
        ctx.moveTo(ox - 12, FLOOR_Y + 2);
        ctx.lineTo(ox + dir * 6, FLOOR_Y - h);
        ctx.lineTo(ox + 12, FLOOR_Y + 2);
        ctx.closePath();
        ctx.fill();
        if (rimRatio > 0) ctx.stroke();
      }
    } else if (sw.kind === 'blade_slash') {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(swX, sw.y, 26, dir === 1 ? -1.0 : Math.PI - 1.0, dir === 1 ? 1.0 : Math.PI + 1.0);
      ctx.stroke();
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 1.5 + rimRatio * 1.2;
      ctx.stroke();
    } else if (sw.kind === 'cinder_axe') {
      ctx.save();
      ctx.translate(swX, sw.y);
      ctx.rotate(worldElapsed * 20 * dir);
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.4 + rimRatio * 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 14, -1.2, 1.2);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      if (rimRatio > 0) ctx.stroke();
      ctx.restore();
    } else if (sw.kind === 'magma_geyser') {
      const qH = Math.max(12, Math.round(sw.height));
      const grad = getCachedLinearGradient(
        ctx,
        `swMagma:${qH}`,
        0,
        0,
        0,
        -qH,
        (g) => {
          g.addColorStop(0, 'rgba(239, 68, 68, 0.92)');
          g.addColorStop(0.6, 'rgba(251, 146, 60, 0.78)');
          g.addColorStop(1, 'rgba(254, 240, 138, 0)');
        },
      );
      ctx.save();
      ctx.translate(swX, FLOOR_Y);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-10, -sw.height);
      ctx.lineTo(10, -sw.height);
      ctx.lineTo(24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (sw.kind === 'venom_wave') {
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(swX, sw.y, 22, dir === 1 ? -0.9 : Math.PI - 0.9, dir === 1 ? 0.9 : Math.PI + 0.9);
      ctx.stroke();
      ctx.strokeStyle = '#bef264';
      ctx.lineWidth = 1.4 + rimRatio * 1.2;
      ctx.stroke();
    } else if (sw.kind === 'throw_projectile') {
      drawThrowProjectile(
        ctx,
        sw.projectileStyle ?? sw.style,
        swX,
        sw.y,
        dir,
        worldElapsed,
        rimRatio,
      );
    }

    ctx.restore();
  }

  // Particles (filtered deterministically by Graphics Quality Particle Density + Hit-Sparks Size)
  const hitPopupSize = getHitPopupSize();
  const hitSparkSizeMult =
    hitPopupSize === 'large' ? 1.32 : hitPopupSize === 'compact' ? 0.78 : 0;
  ctx.save();
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    if (hitPopupSize === 'off' && p.kind !== 'dust') continue;
    if (p.kind === 'ring') {
      if (!gfx.smearsFlashes) continue;
    } else if (!shouldRenderParticleIndex(i, gfx.particleDensity)) {
      continue;
    }
    const px =
      p.prevX !== undefined && Math.abs(p.x - p.prevX) < 120
        ? p.prevX + (p.x - p.prevX) * a
        : p.x;
    const py =
      p.prevY !== undefined && Math.abs(p.y - p.prevY) < 120
        ? p.prevY + (p.y - p.prevY) * a
        : p.y;
    const lifeRatio = p.life / Math.max(0.01, p.maxLife);
    const pa = Math.max(0, p.alpha * lifeRatio);
    if (pa <= 0.01) continue;
    const pSize = p.kind === 'dust' ? p.size : p.size * hitSparkSizeMult;
    ctx.globalAlpha = pa;
    if (p.kind === 'ring') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = hitPopupSize === 'large' ? 3.8 : 2.5;
      const radius = pSize * (1 + (1 - lifeRatio) * 2.2);
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'rock') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = p.color;
      ctx.fillRect(px - pSize * 0.5, py - pSize * 0.5, pSize, pSize * 0.8);
    } else if (p.kind === 'droplet') {
      ctx.globalCompositeOperation = 'lighter';
      const angle = Math.atan2(p.vy, p.vx);
      ctx.fillStyle = '#06b6d4';
      ctx.globalAlpha = pa * 0.26;
      ctx.beginPath();
      ctx.ellipse(px, py, pSize * 1.2, pSize * 1.7, angle, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = pa;
      ctx.beginPath();
      ctx.ellipse(px, py, pSize * 0.7, pSize * 1.15, angle, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'wind') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = hitPopupSize === 'large' ? 2.3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - p.vx * 0.04, py - p.vy * 0.04);
      ctx.stroke();
    } else if (p.kind === 'dust') {
      ctx.globalCompositeOperation = 'source-over';
      const expand = 1 + (1 - lifeRatio) * 0.75;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px, py, pSize * expand, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.globalCompositeOperation = 'lighter';
      const tx = px - p.vx * 0.028;
      const ty = py - p.vy * 0.028;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = pa * 0.28;
      ctx.lineWidth = pSize * 2.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.globalAlpha = pa;
      ctx.lineWidth = pSize;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.color;
      ctx.globalAlpha = pa * 0.25;
      ctx.beginPath();
      ctx.arc(px, py, pSize * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = pa;
      ctx.beginPath();
      ctx.arc(px, py, pSize, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.restore();

  // Floating damage & combat callout numbers (viewport-aware scale, Hit-Spark & Popup size + edge clamping)
  if (hitPopupSize !== 'off') {
    const popupSizeMult = hitPopupSize === 'large' ? 1.28 : 0.85;
    const clampedTextScale = Math.max(0.95, Math.min(1.24, textScale));
    for (let fti = 0; fti < state.floatingTexts.length; fti++) {
      const ft = state.floatingTexts[fti];
      const t = ft.life / ft.maxLife;
      const fontSize = Math.round(
        22 * ft.scale * clampedTextScale * popupSizeMult,
      );
      const ftX =
        ft.prevX !== undefined ? ft.prevX + (ft.x - ft.prevX) * a : ft.x;
      const ftY =
        ft.prevY !== undefined ? ft.prevY + (ft.y - ft.prevY) * a : ft.y;
      const drawX = Math.max(92, Math.min(ARENA_WIDTH - 92, ftX));
      const drawY = Math.max(82, ftY);
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#070508';
      ctx.fillText(ft.text, drawX + 2, drawY + 2, 340);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, drawX, drawY, 340);
      ctx.restore();
    }
  }

  // Training Mode: Blue Hurtboxes, Yellow Head Hurtbox, Red Hitboxes, Cyan DODGE I-Frames & Green Auto-Guard Zone
  if (state.mode === 'training' && state.training.showHitboxes) {
    ctx.save();
    [state.p1, state.p2].forEach((f) => {
      const hurt = getHurtbox(f);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.22)';
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.92)';
      ctx.lineWidth = 2;
      ctx.fillRect(hurt.x, hurt.y, hurt.w, hurt.h);
      ctx.strokeRect(hurt.x, hurt.y, hurt.w, hurt.h);

      const head = getHeadHurtbox(f, worldElapsed);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.26)';
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.95)';
      ctx.lineWidth = 2;
      ctx.fillRect(head.x, head.y, head.w, head.h);
      ctx.strokeRect(head.x, head.y, head.w, head.h);

      // Green Auto-Guard protection zone when grounded in a guard-ready stance
      const dummyNoGuard =
        f.id === 'p2' && state.training.dummyBehavior === 'stand';
      const inGuardStance =
        !dummyNoGuard &&
        f.grounded &&
        (f.action === 'idle' ||
          f.action === 'block' ||
          f.action === 'crouch' ||
          f.action === 'walk');
      if (inGuardStance) {
        const isCrouchGuard =
          f.action === 'crouch' ||
          (f.id === 'p2' && state.training.dummyBehavior === 'crouch');
        const gw = 16;
        const gx = f.facing === 1 ? hurt.x + hurt.w - 4 : hurt.x - gw + 4;
        const gy = isCrouchGuard ? hurt.y + hurt.h * 0.28 : hurt.y + 8;
        const gh = isCrouchGuard ? hurt.h * 0.72 : hurt.h - 14;
        ctx.fillStyle = 'rgba(34, 197, 94, 0.24)';
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.94)';
        ctx.lineWidth = 2;
        ctx.fillRect(gx, gy, gw, gh);
        ctx.strokeRect(gx, gy, gw, gh);
      }

      // Cyan active DODGE / Wake-Up I-Frames
      if (f.invulnTimer > 0) {
        ctx.fillStyle = 'rgba(6, 182, 212, 0.24)';
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.98)';
        ctx.lineWidth = 2.6;
        ctx.fillRect(hurt.x - 5, hurt.y - 5, hurt.w + 10, hurt.h + 10);
        ctx.strokeRect(hurt.x - 5, hurt.y - 5, hurt.w + 10, hurt.h + 10);
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#67e8f9';
        ctx.fillText('I-FRAME', hurt.x + hurt.w * 0.5, hurt.y - 10);
      }

      const hit = getActiveHitbox(f);
      if (hit) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.34)';
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.95)';
        ctx.fillRect(hit.x, hit.y, hit.w, hit.h);
        ctx.strokeRect(hit.x, hit.y, hit.w, hit.h);
      }
    });

    state.shockwaves.forEach((sw) => {
      const swRect = getShockwaveRect(sw);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.95)';
      ctx.lineWidth = 2;
      ctx.fillRect(swRect.x, swRect.y, swRect.w, swRect.h);
      ctx.strokeRect(swRect.x, swRect.y, swRect.w, swRect.h);
    });
    ctx.restore();
  }

  // Training Mode: Wake-Up Reversal Timing Arc beneath knocked-down fighter + Frame-1 highlight
  if (state.mode === 'training' && state.training.showWakeupReversalArc) {
    const downDur = SWEEP_KNOCKDOWN_SPECS.downDuration;
    const getupDur = SWEEP_KNOCKDOWN_SPECS.getupDuration;
    const totalDur = Math.max(0.05, downDur + getupDur);
    [state.p1, state.p2].forEach((f) => {
      if (
        f.action === 'knockdown' &&
        (f.knockdownPhase === 'down' || f.knockdownPhase === 'getup')
      ) {
        const elapsedKD =
          f.knockdownPhase === 'down'
            ? Math.min(downDur, f.actionTime)
            : downDur + Math.min(getupDur, f.actionTime);
        const progress = Math.max(0, Math.min(1, elapsedKD / totalDur));
        const cx = f.x;
        const cy = FLOOR_Y + 12;
        const radius = 38;
        const startAngle = Math.PI;
        const endAngle = 0;

        ctx.save();
        // Background track (bottom semicircle from PI counter-clockwise to 0)
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, radius, startAngle, endAngle, true);
        ctx.stroke();

        // Reversal window highlight zone (final 12% of wake-up arc)
        const revStart = Math.PI - 0.88 * Math.PI;
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.92)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, revStart, endAngle, true);
        ctx.stroke();

        // Active fill progress
        const curAngle = Math.PI - progress * Math.PI;
        ctx.strokeStyle = progress >= 0.86 ? '#34d399' : '#fbbf24';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, startAngle, curAngle, true);
        ctx.stroke();

        // Indicator dot at current timing needle
        const dotX = cx + Math.cos(curAngle) * radius;
        const dotY = cy + Math.sin(curAngle) * radius;
        ctx.fillStyle = progress >= 0.86 ? '#6ee7b7' : '#fef08a';
        ctx.beginPath();
        ctx.arc(dotX, dotY, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = progress >= 0.86 ? '#34d399' : '#fde68a';
        ctx.fillText(
          progress >= 0.86 ? 'REVERSAL NOW!' : 'WAKE-UP ARC',
          cx,
          cy + radius + 16,
        );
        ctx.restore();
      }
      if (f.wakeupReversalFlashTimer > 0) {
        ctx.save();
        const alpha = Math.min(1, f.wakeupReversalFlashTimer * 2.2);
        ctx.globalAlpha = alpha;
        ctx.font = '800 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(f.x - 42, f.y - 186, 84, 18);
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(f.x - 42, f.y - 186, 84, 18);
        ctx.fillStyle = '#6ee7b7';
        ctx.fillText('FRAME 1 REV', f.x, f.y - 173);
        ctx.restore();
      }
    });
  }

  // Super Freeze spotlight scrim + fully illuminated activating fighter & elemental props
  if (sf) {
    const sfElapsed = interpSfElapsed(sf, a);
    const actor = sf.actorId === state.p1.id ? state.p1 : state.p2;
    ctx.save();
    ctx.fillStyle = 'rgba(2, 1, 5, 0.75)';
    ctx.fillRect(-240, -240, ARENA_WIDTH + 480, ARENA_HEIGHT + 480);
    ctx.restore();

    drawSuperFreezeBackdropProps(ctx, actor, sf, a);
    const actorPose = renderSingleFighter(
      ctx,
      actor,
      sfElapsed,
      'surge_freeze',
      sfElapsed,
      sf.duration,
      true,
      undefined,
      undefined,
      undefined,
      a,
    );
    drawSuperFreezeForegroundProps(ctx, actorPose, sf, a);
  }

  // Cinematic Ult-vs-Ult Surge Clash beams & pulsing energy orb
  if (state.surgeClash) {
    drawSurgeClashOverlay(ctx, state, state.surgeClash);
  }

  // Vertical elemental battle-magic pillars & ground-impact shockwaves
  if (gfx.smearsFlashes) {
    drawMagicEnergyPillar2D(ctx, state, worldElapsed, a);
  }

  // Slow-Mo KO Finisher Cam directional impact lines & high-contrast silhouette flash
  if (state.koFinisherCam && gfx.smearsFlashes) {
    drawKOFinisherCamOverlay(ctx, state.koFinisherCam);
  }

  // Round 1 Pre-Fight Comic-Ink Speech Bubbles (rendered cleanly inside arena coordinates)
  if (
    state.phase === 'ROUND_INTRO' &&
    state.introActive &&
    !sf
  ) {
    const showP1 = state.introElapsed < 1.35 && Boolean(state.banterP1);
    const showP2 =
      state.introElapsed >= 1.35 &&
      state.introElapsed < 2.75 &&
      Boolean(state.banterP2);
    const speaker = showP1 ? state.p1 : showP2 ? state.p2 : null;
    const text = showP1 ? state.banterP1 : showP2 ? state.banterP2 : '';
    if (speaker && text) {
      drawRoundIntroBanterBubble(ctx, speaker, text, textScale, a);
    }
  }

  ctx.restore();

  // Foreground parallax silhouettes & subtle atmospheric vignette (when Parallax & Weather ON)
  if (gfx.parallaxWeather && !sf) {
    drawForegroundParallaxFraming(
      ctx,
      state.arena,
      worldElapsed,
      camFocusX,
      state.weatherPreset,
    );
  }

  // High-contrast inverted ink-flash impact frames & elemental color-grade pulses
  if (gfx.smearsFlashes) {
    drawCinematicKOAndSurgeFlash2D(ctx, state, a);
  }

  // Low-HP Danger Pulse (< 20% HP): lightweight pulsing crimson edge/corner gradients (zero shadowBlur / CSS blur)
  if (
    state.phase === 'FIGHTING' &&
    state.mode !== 'training' &&
    state.mode !== 'ai_vs_ai' &&
    !sf
  ) {
    const p1Danger = state.p1.hp > 0 && state.p1.hp / Math.max(1, state.p1.maxHp) < 0.2;
    const p2Danger =
      state.mode === 'local_pvp' &&
      state.p2.hp > 0 &&
      state.p2.hp / Math.max(1, state.p2.maxHp) < 0.2;
    if (p1Danger || p2Danger) {
      const pulse =
        gfx.preset === 'low'
          ? 0.55
          : 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(worldElapsed * 8.2));
      ctx.save();
      ctx.globalAlpha = 0.28 * pulse;
      const leftGrad = getCachedLinearGradient(ctx, 'lowHpLeft', 0, 0, 140, 0, (g) => {
        g.addColorStop(0, 'rgba(225, 29, 72, 0.85)');
        g.addColorStop(1, 'rgba(225, 29, 72, 0)');
      });
      const rightGrad = getCachedLinearGradient(
        ctx,
        'lowHpRight',
        ARENA_WIDTH,
        0,
        ARENA_WIDTH - 140,
        0,
        (g) => {
          g.addColorStop(0, 'rgba(225, 29, 72, 0.85)');
          g.addColorStop(1, 'rgba(225, 29, 72, 0)');
        },
      );
      const topGrad = getCachedLinearGradient(ctx, 'lowHpTop', 0, 0, 0, 96, (g) => {
        g.addColorStop(0, 'rgba(190, 18, 60, 0.72)');
        g.addColorStop(1, 'rgba(190, 18, 60, 0)');
      });
      const botGrad = getCachedLinearGradient(
        ctx,
        'lowHpBot',
        0,
        ARENA_HEIGHT,
        0,
        ARENA_HEIGHT - 96,
        (g) => {
          g.addColorStop(0, 'rgba(190, 18, 60, 0.72)');
          g.addColorStop(1, 'rgba(190, 18, 60, 0)');
        },
      );
      ctx.fillStyle = leftGrad;
      ctx.fillRect(0, 0, 140, ARENA_HEIGHT);
      ctx.fillStyle = rightGrad;
      ctx.fillRect(ARENA_WIDTH - 140, 0, 140, ARENA_HEIGHT);
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, ARENA_WIDTH, 96);
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, ARENA_HEIGHT - 96, ARENA_WIDTH, 96);
      ctx.restore();
    }
  }

  // Screen-space widescreen black letterbox bars & elemental brush-stroke cut-in banner
  if (sf) {
    drawSuperFreezeScreenOverlay(ctx, state, sf, a);
  }
}

function drawRoundIntroBanterBubble(
  ctx: CanvasRenderingContext2D,
  speaker: Fighter,
  text: string,
  textScale = 1,
  alpha = 1,
) {
  const accent = FIGHTER_SPECS[speaker.style].accentPrimary;
  const fontSize = Math.round(13.5 * Math.max(0.92, Math.min(1.16, textScale)));
  const maxBubbleW = 295;
  const padX = 14;
  const padY = 10;

  ctx.save();
  ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;

  // Simple word wrap up to 3 lines
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width <= maxBubbleW - padX * 2) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);

  const lineH = Math.round(fontSize * 1.32);
  let longestLineW = 0;
  for (const line of lines) {
    longestLineW = Math.max(longestLineW, ctx.measureText(line).width);
  }
  const bw = Math.min(maxBubbleW, Math.max(120, Math.ceil(longestLineW + padX * 2)));
  const bh = lines.length * lineH + padY * 2;

  const speakerScale = speaker.scale ?? 1;
  const spX = interpFighterX(speaker, alpha);
  const spY = interpFighterY(speaker, alpha);
  const rawCenterX = spX + speaker.facing * 26;
  const bx = Math.max(24, Math.min(ARENA_WIDTH - bw - 24, rawCenterX - bw * 0.5));
  const headTopY = spY - 165 * speakerScale;
  const by = Math.max(76, Math.min(FLOOR_Y - bh - 120, headTopY - bh - 18));
  const tailX = Math.max(bx + 22, Math.min(bx + bw - 22, spX));

  // Hard offset ink drop silhouette (zero shadowBlur)
  ctx.fillStyle = 'rgba(7, 5, 5, 0.85)';
  ctx.beginPath();
  ctx.roundRect(bx + 3, by + 3, bw, bh, 8);
  ctx.fill();

  // Warm parchment-ivory speech panel with crisp obsidian ink border
  ctx.fillStyle = '#fffbeb';
  ctx.strokeStyle = '#070505';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 8);
  ctx.fill();
  ctx.stroke();

  // Speech tail pointing cleanly toward speaker head
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.moveTo(tailX - 8, by + bh - 1.5);
  ctx.lineTo(tailX + 2, by + bh + 12);
  ctx.lineTo(tailX + 10, by + bh - 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#070505';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(tailX - 8, by + bh);
  ctx.lineTo(tailX + 2, by + bh + 12);
  ctx.lineTo(tailX + 10, by + bh);
  ctx.stroke();

  // Elemental speaker color stripe along left inside edge
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(bx + 3, by + 3, 4.5, bh - 6, 3);
  ctx.fill();

  // Crisp ink dialogue copy
  ctx.fillStyle = '#0f0a0c';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], bx + padX + 2, by + padY + i * lineH, maxBubbleW - padX * 2);
  }
  ctx.restore();
}

function drawRaidTitanColossalWeapon(
  ctx: CanvasRenderingContext2D,
  pose: WorldPose,
  f: Fighter,
  bossId: RaidBossId,
  elapsed: number,
  alpha = 1,
) {
  const rSpec = RAID_BOSS_SPECS[bossId];
  const scale = f.scale ?? 1.35;
  const facing = f.facing;
  const fx = interpFighterX(f, alpha);
  const fy = interpFighterY(f, alpha);
  const base = {
    x: fx + (pose.weaponBase.x - fx) * scale,
    y: fy + (pose.weaponBase.y - fy) * scale,
  };
  const tip = {
    x: fx + (pose.weaponTip.x - fx) * scale,
    y: fy + (pose.weaponTip.y - fy) * scale,
  };
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy);
  if (len < 8) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;
  const pulse = 0.8 + 0.2 * Math.sin(elapsed * 6.5);

  ctx.save();
  ctx.globalAlpha = pulse;
  if (bossId === 'magma_colossus') {
    // Ornate volcanic Colossus Cleaver with glowing molten runes
    const startX = base.x + ux * (len * 0.24);
    const startY = base.y + uy * (len * 0.24);
    ctx.fillStyle = '#0d0504';
    ctx.strokeStyle = rSpec.accentSecondary;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(tip.x + ux * 14 + nx * 20, tip.y + uy * 14 + ny * 20);
    ctx.lineTo(tip.x + ux * 20 - nx * 5, tip.y + uy * 20 - ny * 5);
    ctx.lineTo(startX - nx * 6, startY - ny * 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = rSpec.accentPrimary;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(startX + ux * 12 + nx * 4, startY + uy * 12 + ny * 4);
    ctx.lineTo(tip.x + nx * 10, tip.y + ny * 10);
    ctx.stroke();
  } else if (bossId === 'storm_leviathan') {
    // Ornate 3-pronged Leviathan Trident with cross-fin crown
    const crownX = tip.x - ux * 22;
    const crownY = tip.y - uy * 22;
    ctx.strokeStyle = rSpec.accentSecondary;
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x + ux * 16, base.y + uy * 16);
    ctx.lineTo(tip.x + ux * 18, tip.y + uy * 18);
    ctx.moveTo(crownX + nx * 16, crownY + ny * 16);
    ctx.quadraticCurveTo(tip.x + nx * 19, tip.y + ny * 19, tip.x + ux * 10 + nx * 14, tip.y + uy * 10 + ny * 14);
    ctx.moveTo(crownX - nx * 16, crownY - ny * 16);
    ctx.quadraticCurveTo(tip.x - nx * 19, tip.y - ny * 19, tip.x + ux * 10 - nx * 14, tip.y + uy * 10 - ny * 14);
    ctx.moveTo(crownX - nx * 16, crownY - ny * 16);
    ctx.lineTo(crownX + nx * 16, crownY + ny * 16);
    ctx.stroke();
  } else {
    // Ornate twin-crescent Archon Scythe
    ctx.fillStyle = '#090312';
    ctx.strokeStyle = rSpec.accentSecondary;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(tip.x + ux * 10, tip.y + uy * 10);
    ctx.quadraticCurveTo(
      tip.x + nx * 38,
      tip.y + ny * 38,
      tip.x - ux * 42 + nx * 46,
      tip.y - uy * 42 + ny * 46,
    );
    ctx.quadraticCurveTo(
      tip.x - ux * 12 + nx * 20,
      tip.y - uy * 12 + ny * 20,
      tip.x - ux * 14,
      tip.y - uy * 14,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = rSpec.accentPrimary;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(tip.x - ux * 4, tip.y - uy * 4, 6.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawActiveAssistActors(
  ctx: CanvasRenderingContext2D,
  assists: ActiveAssistActor[],
  elapsed: number,
  alpha = 1,
) {
  for (let i = 0; i < assists.length; i++) {
    const a = assists[i];
    const ax =
      a.prevX !== undefined && Math.abs(a.x - a.prevX) < 120
        ? a.prevX + (a.x - a.prevX) * alpha
        : a.x;
    const ay =
      a.prevY !== undefined && Math.abs(a.y - a.prevY) < 120
        ? a.prevY + (a.y - a.prevY) * alpha
        : a.y;
    const aSpec = FIGHTER_SPECS[a.style];
    // Crisp leap-in / leap-out wind streak lines behind assist actor
    if (a.phase === 'enter' || a.phase === 'exit') {
      const dir = a.phase === 'enter' ? -a.facing : a.facing;
      ctx.save();
      ctx.globalAlpha = a.alpha * 0.55;
      ctx.strokeStyle = aSpec.accentSecondary;
      ctx.lineWidth = 2;
      for (let s = 0; s < 3; s++) {
        const sy = ay - 44 - s * 32;
        ctx.beginPath();
        ctx.moveTo(ax + dir * 12, sy);
        ctx.lineTo(ax + dir * (48 + s * 14), sy - 8);
        ctx.stroke();
      }
      ctx.restore();
    }
    const pose = solveWorldPose(
      ax,
      ay,
      a.facing,
      a.style,
      a.phase === 'attack' ? a.visualAction : 'jump',
      a.phase === 'attack' ? a.stepTime : a.phaseTimer,
      a.phase === 'attack' ? a.visualDuration : 0.24,
      elapsed,
      a.visualComboStep,
      false,
      a.visualVariant,
    );
    drawFighterSilhouette(ctx, a.style, pose, a.facing, elapsed, {
      alpha: a.alpha,
      isEnergized: true,
      isAttackGlow: a.phase === 'attack',
      weaponStyle: a.weaponStyle,
      clothKey: `assist_${a.ownerId}_${i}`,
    });
  }
}

function drawTelegraphedHazardWarnings(
  ctx: CanvasRenderingContext2D,
  hazards: TelegraphedHazard[],
  elapsed: number,
) {
  for (let i = 0; i < hazards.length; i++) {
    const h = hazards[i];
    if (h.erupted) continue;
    const progress = Math.min(1, h.timer / Math.max(0.05, h.telegraphDuration));
    const halfW = h.width * 0.5;
    const pulse = 0.55 + 0.45 * Math.sin(elapsed * 22);
    ctx.save();
    ctx.fillStyle = h.accent;
    ctx.globalAlpha = 0.16 + progress * 0.28;
    ctx.fillRect(h.x - halfW, FLOOR_Y - 10, h.width, 14);
    ctx.globalAlpha = 0.72 * pulse;
    ctx.fillRect(h.x - halfW * progress, FLOOR_Y - 6, h.width * progress, 7);
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.45 + progress * 0.45;
    ctx.lineWidth = 2;
    ctx.strokeRect(h.x - halfW, FLOOR_Y - 10, h.width, 14);
    // Faint vertical guide beam for sky lightning
    if (h.kind === 'stage_lightning' || h.kind === 'lightning_pillar') {
      ctx.strokeStyle = h.accent;
      ctx.globalAlpha = 0.18 + progress * 0.25;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(h.x, 0);
      ctx.lineTo(h.x, FLOOR_Y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function drawEruptingHazards(
  ctx: CanvasRenderingContext2D,
  hazards: TelegraphedHazard[],
  elapsed: number,
) {
  for (let i = 0; i < hazards.length; i++) {
    const h = hazards[i];
    if (!h.erupted) continue;
    const t = Math.min(
      1,
      (h.timer - h.telegraphDuration) / Math.max(0.05, h.eruptDuration),
    );
    const alpha = Math.max(0, 1 - t * 0.85);
    const halfW = h.width * 0.5;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (h.kind === 'stage_lightning' || h.kind === 'lightning_pillar') {
      ctx.fillStyle = h.accent;
      ctx.fillRect(h.x - halfW * 0.52, 0, h.width * 0.52, FLOOR_Y);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(h.x - 9, 0, 18, FLOOR_Y);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(h.x, 0);
      for (let s = 1; s <= 6; s++) {
        ctx.lineTo(
          h.x + Math.sin(elapsed * 60 + s * 2.4 + h.id) * 16,
          (s / 6) * FLOOR_Y,
        );
      }
      ctx.stroke();
    } else if (h.kind === 'steam_vent') {
      const colH = 220 * (0.7 + 0.3 * (1 - t));
      ctx.fillStyle = 'rgba(255, 237, 213, 0.55)';
      ctx.fillRect(h.x - halfW * 0.7, FLOOR_Y - colH, h.width * 0.7, colH);
      ctx.fillStyle = 'rgba(251, 146, 60, 0.42)';
      ctx.fillRect(h.x - halfW * 0.42, FLOOR_Y - colH * 0.85, h.width * 0.42, colH * 0.85);
    } else {
      // Magma fissure or Void rift eruption spikes
      const colH = 175 * (1 - t * 0.35);
      ctx.fillStyle = h.accent;
      ctx.beginPath();
      ctx.moveTo(h.x - halfW, FLOOR_Y + 4);
      ctx.lineTo(h.x - halfW * 0.35, FLOOR_Y - colH * 0.72);
      ctx.lineTo(h.x, FLOOR_Y - colH);
      ctx.lineTo(h.x + halfW * 0.35, FLOOR_Y - colH * 0.72);
      ctx.lineTo(h.x + halfW, FLOOR_Y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = h.kind === 'void_rift' ? '#090312' : '#fef08a';
      ctx.beginPath();
      ctx.moveTo(h.x - halfW * 0.42, FLOOR_Y + 4);
      ctx.lineTo(h.x, FLOOR_Y - colH * 0.74);
      ctx.lineTo(h.x + halfW * 0.42, FLOOR_Y + 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawWindGustStreaks(
  ctx: CanvasRenderingContext2D,
  windGustVx: number,
  elapsed: number,
) {
  const dir = windGustVx >= 0 ? 1 : -1;
  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.24)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const rawX = (i * 119 + elapsed * 540 * dir) % (ARENA_WIDTH + 160);
    const sx = rawX < -80 ? rawX + ARENA_WIDTH + 160 : rawX;
    const sy = 90 + ((i * 67) % (FLOOR_Y - 120));
    const len = 46 + (i % 4) * 18;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + dir * len, sy - 6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAnimatedWeatherStageDetails(
  ctx: CanvasRenderingContext2D,
  weather: StageWeatherPreset | undefined,
  elapsed: number,
  parallaxX: number,
) {
  if (!weather) return;
  ctx.save();
  if (weather === 'sunset') {
    // Gently swaying background bamboo silhouettes behind bridge
    ctx.strokeStyle = 'rgba(26, 14, 12, 0.36)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const bx = ((i * 192 + 70 + parallaxX * 0.45 + ARENA_WIDTH * 2) % ARENA_WIDTH);
      const sway = Math.sin(elapsed * 1.35 + i * 1.1) * (8 + (i % 3) * 3);
      const topY = FLOOR_Y - (180 + (i % 3) * 44);
      ctx.lineWidth = 3.6 + (i % 2) * 1.2;
      ctx.beginPath();
      ctx.moveTo(bx, FLOOR_Y);
      ctx.quadraticCurveTo(bx + sway * 0.45, (FLOOR_Y + topY) * 0.5, bx + sway, topY);
      ctx.stroke();
    }
  } else if (weather === 'night') {
    // Animated waterfall sheen streaks & drifting valley mist bands
    const wfLeft = ARENA_WIDTH * 0.805 + parallaxX * 0.25;
    const wfW = ARENA_WIDTH * 0.036;
    const wfTop = FLOOR_Y * 0.34;
    const wfH = FLOOR_Y - wfTop;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.48)';
    ctx.lineWidth = 1.6;
    for (let s = 0; s < 5; s++) {
      const sx = wfLeft + ((s + 0.5) / 5) * wfW;
      const sy = wfTop + ((elapsed * (150 + s * 18) + s * 42) % wfH);
      const len = Math.min(34, FLOOR_Y - sy);
      if (len > 4) {
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy + len);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
    for (let m = 0; m < 3; m++) {
      const mx =
        ((m * 420 + elapsed * (26 + m * 8) + parallaxX * 0.6 + ARENA_WIDTH * 2) %
          (ARENA_WIDTH + 220)) -
        110;
      ctx.beginPath();
      ctx.ellipse(mx, FLOOR_Y - 18 - m * 24, 130, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weather === 'eclipse') {
    // Slowly levitating obsidian shrine monoliths left & right
    const monoliths = [
      {x: ARENA_WIDTH * 0.14, baseY: FLOOR_Y - 165, w: 22, h: 64, phase: 0},
      {x: ARENA_WIDTH * 0.24, baseY: FLOOR_Y - 210, w: 14, h: 42, phase: 1.9},
      {x: ARENA_WIDTH * 0.78, baseY: FLOOR_Y - 175, w: 20, h: 58, phase: 3.1},
      {x: ARENA_WIDTH * 0.87, baseY: FLOOR_Y - 140, w: 15, h: 44, phase: 4.4},
    ];
    for (const m of monoliths) {
      const my = m.baseY + Math.sin(elapsed * 0.95 + m.phase) * 11;
      const mx = m.x + parallaxX * 0.35;
      ctx.fillStyle = 'rgba(16, 5, 22, 0.74)';
      ctx.beginPath();
      ctx.moveTo(mx, my - m.h * 0.55);
      ctx.lineTo(mx + m.w * 0.5, my - m.h * 0.18);
      ctx.lineTo(mx + m.w * 0.36, my + m.h * 0.5);
      ctx.lineTo(mx - m.w * 0.36, my + m.h * 0.5);
      ctx.lineTo(mx - m.w * 0.5, my - m.h * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(mx, my - m.h * 0.25);
      ctx.lineTo(mx - m.w * 0.12, my + m.h * 0.12);
      ctx.lineTo(mx + m.w * 0.1, my + m.h * 0.32);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFloorMarks(ctx: CanvasRenderingContext2D, marks: FloorMark[]) {
  ctx.save();
  for (let i = 0; i < marks.length; i++) {
    const fm = marks[i];
    if (fm.alpha <= 0.02) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, fm.alpha));
    if (fm.kind === 'frost') {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
      ctx.beginPath();
      ctx.ellipse(fm.x, FLOOR_Y + 2, fm.radius, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
      ctx.lineWidth = 1.4;
      for (let r = -2; r <= 2; r++) {
        ctx.beginPath();
        ctx.moveTo(fm.x, FLOOR_Y + 2);
        ctx.lineTo(fm.x + r * fm.radius * 0.42, FLOOR_Y + (r % 2 === 0 ? 5.5 : -2.5));
        ctx.stroke();
      }
    } else if (fm.kind === 'crater') {
      ctx.fillStyle = 'rgba(12, 8, 10, 0.64)';
      ctx.beginPath();
      ctx.ellipse(fm.x, FLOOR_Y + 2.5, fm.radius, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.46)';
      ctx.lineWidth = 1.4;
      for (let c = -2; c <= 2; c++) {
        ctx.beginPath();
        ctx.moveTo(fm.x + c * 6, FLOOR_Y + 2);
        ctx.lineTo(fm.x + c * fm.radius * 0.44, FLOOR_Y + (c % 2 === 0 ? 7 : -3));
        ctx.stroke();
      }
    } else {
      // scorch
      ctx.fillStyle = 'rgba(10, 5, 4, 0.62)';
      ctx.beginPath();
      ctx.ellipse(fm.x, FLOOR_Y + 2, fm.radius, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.44)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(fm.x, FLOOR_Y + 2, fm.radius * 0.72, 3.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawKOFinisherCamOverlay(
  ctx: CanvasRenderingContext2D,
  cam: KOFinisherCamState,
) {
  ctx.save();
  const lifeRatio = Math.max(0, cam.timer / Math.max(0.01, cam.duration));
  if (cam.isSurgeKO) {
    // Dramatic Elemental Surge Finisher spotlight silhouette vignette + climax ring (zero shadowBlur)
    const spec = FIGHTER_SPECS[cam.style ?? 'fire'];
    ctx.fillStyle = `rgba(6, 3, 10, ${(0.56 * lifeRatio).toFixed(3)})`;
    ctx.fillRect(-240, -240, ARENA_WIDTH + 480, ARENA_HEIGHT + 480);

    const ringR = 54 + (1 - lifeRatio) * 260;
    ctx.strokeStyle = spec.accentSecondary;
    ctx.globalAlpha = Math.min(0.92, lifeRatio * 1.15);
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(cam.focusX, cam.focusY, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = spec.accentPrimary;
    ctx.globalAlpha = Math.min(0.7, lifeRatio * 0.9);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cam.focusX, cam.focusY, ringR * 0.66, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (cam.flashTimer > 0) {
    const f = cam.flashTimer / 0.18;
    ctx.globalAlpha = 1;
    ctx.fillStyle = f > 0.55 ? 'rgba(255, 255, 255, 0.48)' : 'rgba(8, 4, 14, 0.42)';
    ctx.fillRect(-240, -240, ARENA_WIDTH + 480, ARENA_HEIGHT + 480);
  }
  // Crisp radial directional impact lines centered on the KO blow
  ctx.globalAlpha = Math.min(cam.isSurgeKO ? 0.88 : 0.65, lifeRatio * (cam.isSurgeKO ? 1.05 : 0.85));
  ctx.strokeStyle = cam.accent;
  ctx.lineWidth = cam.isSurgeKO ? 3.0 : 2.2;
  const rays = cam.isSurgeKO ? 24 : 16;
  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * Math.PI * 2 + 0.12;
    const r0 = 72 + (1 - lifeRatio) * 55;
    const r1 = r0 + (cam.isSurgeKO ? 250 : 180) + (i % 3) * 65;
    ctx.beginPath();
    ctx.moveTo(cam.focusX + Math.cos(ang) * r0, cam.focusY + Math.sin(ang) * r0);
    ctx.lineTo(cam.focusX + Math.cos(ang) * r1, cam.focusY + Math.sin(ang) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

export type FighterPreviewAction = 'idle' | 'victory' | 'combo' | 'surge';

const PREVIEW_BG_GRADIENT_STOPS: Record<
  ElementStyle,
  {fInner: string; fMid: string; mInner: string; mMid: string}
> = {
  fire: {
    fInner: 'rgba(255, 95, 32, 0.34)',
    fMid: 'rgba(130, 32, 24, 0.14)',
    mInner: 'rgba(255, 95, 32, 0.3)',
    mMid: 'rgba(120, 28, 22, 0.14)',
  },
  earth: {
    fInner: 'rgba(245, 158, 11, 0.34)',
    fMid: 'rgba(120, 72, 16, 0.14)',
    mInner: 'rgba(245, 158, 11, 0.28)',
    mMid: 'rgba(110, 65, 14, 0.14)',
  },
  water: {
    fInner: 'rgba(6, 182, 212, 0.34)',
    fMid: 'rgba(14, 116, 144, 0.14)',
    mInner: 'rgba(6, 182, 212, 0.28)',
    mMid: 'rgba(14, 106, 134, 0.14)',
  },
  wind: {
    fInner: 'rgba(52, 211, 153, 0.32)',
    fMid: 'rgba(6, 95, 70, 0.14)',
    mInner: 'rgba(52, 211, 153, 0.28)',
    mMid: 'rgba(6, 95, 70, 0.14)',
  },
  lightning: {
    fInner: 'rgba(168, 85, 247, 0.34)',
    fMid: 'rgba(91, 33, 182, 0.15)',
    mInner: 'rgba(168, 85, 247, 0.3)',
    mMid: 'rgba(91, 33, 182, 0.15)',
  },
  ice: {
    fInner: 'rgba(56, 189, 248, 0.34)',
    fMid: 'rgba(12, 74, 110, 0.15)',
    mInner: 'rgba(56, 189, 248, 0.28)',
    mMid: 'rgba(12, 74, 110, 0.15)',
  },
  light: {
    fInner: 'rgba(250, 204, 21, 0.34)',
    fMid: 'rgba(133, 77, 14, 0.15)',
    mInner: 'rgba(250, 204, 21, 0.28)',
    mMid: 'rgba(133, 77, 14, 0.15)',
  },
  void: {
    fInner: 'rgba(192, 38, 211, 0.36)',
    fMid: 'rgba(88, 28, 135, 0.16)',
    mInner: 'rgba(192, 38, 211, 0.32)',
    mMid: 'rgba(88, 28, 135, 0.16)',
  },
  wood: {
    fInner: 'rgba(34, 197, 94, 0.32)',
    fMid: 'rgba(20, 83, 45, 0.14)',
    mInner: 'rgba(34, 197, 94, 0.28)',
    mMid: 'rgba(20, 83, 45, 0.14)',
  },
  metal: {
    fInner: 'rgba(226, 232, 240, 0.3)',
    fMid: 'rgba(71, 85, 105, 0.16)',
    mInner: 'rgba(226, 232, 240, 0.26)',
    mMid: 'rgba(71, 85, 105, 0.15)',
  },
  magma: {
    fInner: 'rgba(239, 68, 68, 0.34)',
    fMid: 'rgba(127, 29, 29, 0.16)',
    mInner: 'rgba(239, 68, 68, 0.3)',
    mMid: 'rgba(127, 29, 29, 0.15)',
  },
  venom: {
    fInner: 'rgba(168, 85, 247, 0.34)',
    fMid: 'rgba(88, 28, 135, 0.16)',
    mInner: 'rgba(168, 85, 247, 0.3)',
    mMid: 'rgba(88, 28, 135, 0.15)',
  },
};

export function renderFighterPreview(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  elapsed: number,
  width: number,
  height: number,
  action: FighterPreviewAction = 'idle',
  cosmetics?: FighterCosmetics,
  isDisarmed = false,
) {
  ctx.clearRect(0, 0, width, height);

  const isSurge = action === 'surge';
  const isCombo = action === 'combo';
  const isVictory = action === 'victory';

  const customPal =
    cosmetics?.trailStyle && cosmetics.trailStyle !== 'default'
      ? getTrailPalette(style, cosmetics.trailStyle, elapsed)
      : null;
  const qW = Math.round(width);
  const qH = Math.round(height);
  const bgKey = customPal
    ? `fPrevBg:c:${customPal.primary}:${customPal.secondary}:${customPal.isInk ? 1 : 0}:${isSurge ? 1 : 0}:${qW}:${qH}`
    : `fPrevBg:${style}:${isSurge ? 1 : 0}:${qW}:${qH}`;
  const stops = PREVIEW_BG_GRADIENT_STOPS[style] ?? PREVIEW_BG_GRADIENT_STOPS.wind;
  const bg = getCachedRadialGradient(
    ctx,
    bgKey,
    width * 0.5,
    height * 0.56,
    12,
    width * 0.5,
    height * 0.56,
    width * (isSurge ? 0.72 : 0.65),
    (g) => {
      if (customPal) {
        g.addColorStop(0, customPal.isInk ? 'rgba(100, 116, 139, 0.36)' : `${customPal.primary}55`);
        g.addColorStop(0.6, customPal.isInk ? 'rgba(15, 23, 42, 0.28)' : `${customPal.secondary}24`);
      } else {
        g.addColorStop(0, stops.fInner);
        g.addColorStop(0.6, stops.fMid);
      }
      g.addColorStop(1, 'rgba(12, 8, 12, 0)');
    },
  );
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const floorY = height - Math.max(10, Math.round(height * 0.1));

  // Resolve fighter animation action, timer, duration, and combo step for showcase
  let poseAction: FighterAction = 'idle';
  let actionTimer = 0;
  let actionDuration = 0.85;
  let comboStep: 1 | 2 | 3 = 1;
  let isAttackGlow = false;

  if (isVictory) {
    poseAction = 'victory';
    actionTimer = elapsed % 3.2;
    actionDuration = 0.85;
  } else if (isCombo) {
    const stepDur = 0.56;
    const pauseDur = 0.42;
    const cycle = elapsed % (stepDur * 3 + pauseDur);
    if (cycle < stepDur * 3) {
      poseAction = 'attack_light';
      const idx = Math.floor(cycle / stepDur);
      comboStep = (idx + 1) as 1 | 2 | 3;
      actionTimer = cycle - idx * stepDur;
      actionDuration = stepDur;
      isAttackGlow = actionTimer >= stepDur * 0.24 && actionTimer <= stepDur * 0.66;
    } else {
      poseAction = 'idle';
      actionTimer = 0;
      actionDuration = 0.85;
    }
  } else if (isSurge) {
    const surgeDur = 1.15;
    const restDur = 0.55;
    const cycle = elapsed % (surgeDur + restDur);
    if (cycle < surgeDur) {
      poseAction = 'surge';
      actionTimer = cycle;
      actionDuration = surgeDur;
      isAttackGlow = cycle >= 0.22 && cycle <= 0.88;
    } else {
      poseAction = 'idle';
      actionTimer = 0;
      actionDuration = 0.85;
    }
    // Crisp additive energy pillar behind fighter during surge pose (zero shadowBlur)
    const spec = FIGHTER_SPECS[style];
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 9);
    const pillarW = width * (isAttackGlow ? 0.36 + pulse * 0.08 : 0.22);
    const qPillarW = Math.max(8, Math.round(pillarW / 4) * 4);
    const pillarGrad = getCachedLinearGradient(
      ctx,
      `fPrevPillar:${style}:${isAttackGlow ? 1 : 0}:${qPillarW}`,
      -qPillarW * 0.5,
      0,
      qPillarW * 0.5,
      0,
      (g) => {
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.5, isAttackGlow ? `${spec.accentPrimary}52` : `${spec.accentSecondary}26`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
      },
    );
    ctx.save();
    ctx.translate(width * 0.5, 0);
    ctx.fillStyle = pillarGrad;
    ctx.fillRect(-pillarW * 0.5, 0, pillarW, floorY);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(255, 195, 120, 0.2)';
  ctx.fillRect(Math.max(12, width * 0.12), floorY, width - Math.max(24, width * 0.24), 1.5);

  // Responsive camera scale so taller upright silhouettes + canonical kasa/horns & weapons never clip
  const topPad = Math.max(8, Math.round(height * 0.06));
  const availH = Math.max(60, floorY - topPad);
  const hasTallHat =
    style === 'lightning' ||
    style === 'earth' ||
    style === 'void';
  const refH =
    (style === 'void' ? 248 : style === 'earth' ? 236 : 224) +
    (hasTallHat ? 12 : 0) +
    (isVictory || isSurge ? 18 : isCombo ? 12 : 0);
  const previewScale = Math.min(0.92, Math.max(0.4, availH / refH));
  const anchorX = width * (isCombo || isSurge ? 0.44 : 0.47);
  const blendKey = `select_${style}_${action}_${isDisarmed ? 'u' : 'a'}`;

  const pose = solveWorldPose(
    anchorX,
    floorY,
    1,
    style,
    poseAction,
    actionTimer,
    actionDuration,
    elapsed,
    comboStep,
    isDisarmed,
    'neutral',
    'forward',
    'none',
    'none',
    1,
    blendKey,
  );

  ctx.save();
  ctx.translate(anchorX, floorY);
  ctx.scale(previewScale, previewScale);
  ctx.translate(-anchorX, -floorY);
  const showPreviewElemFx = (isSurge || isCombo) && (isAttackGlow || poseAction === 'surge');
  drawFighterSilhouette(ctx, style, pose, 1, elapsed, {
    isEnergized: true,
    isAttackGlow,
    isDisarmed,
    action: poseAction,
    actionTime: actionTimer,
    trailStyle: cosmetics?.trailStyle,
    weaponStyle: cosmetics?.weaponStyle,
    clothKey: blendKey,
    isBurned: showPreviewElemFx && style === 'fire',
    isCrackedGuard: showPreviewElemFx && style === 'earth',
    isSoaked: showPreviewElemFx && style === 'water',
    isTailwind: showPreviewElemFx && style === 'wind',
    isShocked: showPreviewElemFx && style === 'lightning',
    isChilled: showPreviewElemFx && style === 'ice',
    isDazzled: showPreviewElemFx && style === 'light',
    isVoidSiphon: showPreviewElemFx && style === 'void',
    isEntangled: showPreviewElemFx && style === 'wood',
    isBleeding: showPreviewElemFx && style === 'metal',
    isMeltdown: showPreviewElemFx && style === 'magma',
    isEnvenomed: showPreviewElemFx && style === 'venom',
  });
  ctx.restore();

  // Reference-style golden-amber under-foot floor glow & upward pointer in Fighter Select / Showcase
  drawUnderFootIndicator(
    ctx,
    anchorX,
    floorY,
    'p1',
    Math.max(0.52, previewScale * 0.92),
    0.88,
  );

  // Equipped Motion Trail & Victory Aura ground ring during Victory showcase
  if (isVictory) {
    const pal = getTrailPalette(style, cosmetics?.trailStyle, elapsed);
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2);
    ctx.save();
    ctx.strokeStyle = pal.isInk ? 'rgba(148, 163, 184, 0.55)' : pal.secondary;
    ctx.globalAlpha = 0.42 + pulse * 0.28;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(anchorX, floorY + 1, width * (0.24 + pulse * 0.04), 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function renderTitleBackdrop(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  width: number,
  height: number,
  theme: ArenaStageId = 'sunset',
) {
  drawBackdrop(ctx, elapsed, width, height, theme);

  const leftPose = solveWorldPose(
    width * 0.16,
    FLOOR_Y,
    1,
    'fire',
    'idle',
    0,
    0,
    elapsed,
    1,
    false,
    'neutral',
    'forward',
    'none',
    'none',
    1,
    'title_left_fire',
  );
  drawUnderFootIndicator(ctx, width * 0.16, FLOOR_Y, 'p1', 0.96, 0.86);
  drawFighterSilhouette(ctx, 'fire', leftPose, 1, elapsed, {
    isEnergized: true,
    action: 'idle',
    clothKey: 'title_left_fire',
  });

  const rightPose = solveWorldPose(
    width * 0.84,
    FLOOR_Y,
    -1,
    'water',
    'idle',
    0,
    0,
    elapsed + 0.9,
    1,
    false,
    'neutral',
    'forward',
    'none',
    'none',
    1,
    'title_right_water',
  );
  drawFighterSilhouette(ctx, 'water', rightPose, -1, elapsed + 0.9, {
    isEnergized: true,
    action: 'idle',
    clothKey: 'title_right_water',
  });
}

function drawThrowProjectile(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  x: number,
  y: number,
  dir: 1 | -1,
  elapsed: number,
  rimRatio = 0.35,
) {
  const spec = THROW_SPECS[style];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);

  if (rimRatio > 0) {
    const prevAlpha = ctx.globalAlpha;
    ctx.strokeStyle = spec.color;
    ctx.globalAlpha = prevAlpha * (0.4 + rimRatio * 0.55);
    ctx.lineWidth = 1.1 + rimRatio * 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = prevAlpha;
  }

  // Motion streak behind projectile
  const streakGrad = getCachedLinearGradient(
    ctx,
    `projStreak:${style}`,
    -46,
    0,
    12,
    0,
    (g) => {
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, spec.color);
    },
  );
  ctx.strokeStyle = streakGrad;
  ctx.lineWidth = style === 'earth' ? 6 : 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-44, 0);
  ctx.lineTo(0, 0);
  ctx.stroke();

  if (style === 'wind') {
    // Spinning 4-point Wind Shuriken
    ctx.rotate(elapsed * 26);
    ctx.fillStyle = '#090d0c';
    ctx.strokeStyle = spec.secondary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const tipX = Math.cos(a) * 16;
      const tipY = Math.sin(a) * 16;
      const midX = Math.cos(a + 0.42) * 5;
      const midY = Math.sin(a + 0.42) * 5;
      if (i === 0) ctx.moveTo(tipX, tipY);
      else ctx.lineTo(tipX, tipY);
      ctx.lineTo(midX, midY);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'earth') {
    // Heavy faceted Stone Dart
    ctx.fillStyle = '#140e09';
    ctx.strokeStyle = spec.secondary;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(2, -10);
    ctx.lineTo(-22, -6);
    ctx.lineTo(-16, 0);
    ctx.lineTo(-22, 6);
    ctx.lineTo(2, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === 'water') {
    // Sleek Water Needle
    ctx.fillStyle = '#ecfeff';
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(-18, -6);
    ctx.lineTo(-26, 0);
    ctx.lineTo(-18, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === 'lightning') {
    // Thunder Needle: crackling jagged electric dart
    ctx.fillStyle = '#f3e8ff';
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(4, -7);
    ctx.lineTo(-6, -2);
    ctx.lineTo(-22, -6);
    ctx.lineTo(-16, 0);
    ctx.lineTo(-22, 6);
    ctx.lineTo(-6, 2);
    ctx.lineTo(4, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === 'ice') {
    // Icicle Shard: crystalline diamond spearhead
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(-4, -8);
    ctx.lineTo(-24, 0);
    ctx.lineTo(-4, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === 'light') {
    // Sunburst Orb: radiant golden orb with rotating rays
    ctx.rotate(elapsed * 14);
    ctx.fillStyle = '#fefce8';
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
      ctx.stroke();
    }
  } else if (style === 'wood') {
    // Emerald Bamboo Dart
    ctx.fillStyle = '#0f2414';
    ctx.strokeStyle = '#bef264';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(-4, -5);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === 'metal') {
    // Hooked Throwing Knife
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(12, -8);
    ctx.lineTo(-18, -3);
    ctx.lineTo(-18, 3);
    ctx.lineTo(4, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === 'magma') {
    // Spinning Molten Hatchet
    ctx.rotate(elapsed * 20);
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, 12, -1.1, 1.1);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (style === 'venom') {
    // Viper Fang Poison Kunai
    ctx.fillStyle = '#3b0764';
    ctx.strokeStyle = '#bef264';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-20, 0);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Fire Kunai / Void Kunai
    ctx.fillStyle = '#0d070a';
    ctx.strokeStyle = spec.secondary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(-4, -7);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-4, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Handle & ring pommel
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(-20, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-23, 0, 3.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export type PreviewInputToken =
  | 'fwd'
  | 'back'
  | 'up'
  | 'down'
  | 'light'
  | 'heavy'
  | 'kick'
  | 'grapple'
  | 'dodge'
  | 'throw'
  | 'skill'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'surge';

export interface MovePreviewKeyLabels {
  fwd: string;
  back: string;
  up: string;
  down: string;
  light: string;
  heavy: string;
  kick: string;
  grapple: string;
  dodge?: string;
  throw?: string;
  skill?: string;
  skill1: string;
  skill2: string;
  skill3: string;
  surge: string;
}

export interface MovePreviewOptions {
  unarmed?: boolean;
  showHitboxes?: boolean;
  keyLabels?: MovePreviewKeyLabels;
  keycapTone?: 'amber' | 'cyan';
  inputDisplayMode?: 'keyboard' | 'touch';
}

export interface PreviewMotionState {
  x: number;
  y: number;
  action: FighterAction;
  actionTime: number;
  actionDuration: number;
  comboStep: 1 | 2 | 3;
  isAttackGlow: boolean;
  isBlock: boolean;
  isEnergized: boolean;
  isDisarmed: boolean;
  isIronWillFlash: boolean;
  isCounterStance?: boolean;
  isStoneArmor?: boolean;
  isGlacialMirror?: boolean;
  isSolarFlareFlash?: boolean;
  enchantment?: WeaponEnchantment;
  attackVariant?: AttackVariant;
  grappleDir?: GrappleDir;
  grapplePhase?: GrapplePhase;
  knockdownPhase?: 'none' | 'trip' | 'down' | 'getup';
  knockdownRollDir?: -1 | 1;
  showWeaponTrail: boolean;
  showKickTrail: boolean;
  loopProgress: number;
  windupRatio: number;
  activeRatio: number;
  superFreezeProgress?: number;
  showWallProp?: boolean;
  activeInputs?: PreviewInputToken[];
  phaseTag?: string;
}

export function getPreviewMotion(
  style: ElementStyle,
  previewId: MovePreviewId,
  elapsed: number,
  baseX: number,
  floorY: number,
): PreviewMotionState {
  const spec = FIGHTER_SPECS[style];

  switch (previewId) {
    case 'light': {
      const dur = spec.light.windup + spec.light.active + spec.light.recovery;
      const pause = 0.42;
      const cycle = dur + pause;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const active =
        inAtk && t >= spec.light.windup && t <= spec.light.windup + spec.light.active;
      return {
        x: baseX + (active ? 16 : 0),
        y: floorY,
        action: inAtk ? 'attack_light' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: inAtk && t >= spec.light.windup * 0.7 && t <= spec.light.windup + spec.light.active + 0.08,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: spec.light.windup / cycle,
        activeRatio: (spec.light.windup + spec.light.active) / cycle,
      };
    }

    case 'combo3': {
      const d1 = spec.light.windup + spec.light.active + 0.09;
      const d2 = spec.light2.windup + spec.light2.active + 0.1;
      const d3 = spec.light3.windup + spec.light3.active + spec.light3.recovery;
      const pause = 0.48;
      const cycle = d1 + d2 + d3 + pause;
      const t = elapsed % cycle;

      if (t < d1) {
        const dur1 = spec.light.windup + spec.light.active + spec.light.recovery;
        const active = t >= spec.light.windup && t <= spec.light.windup + spec.light.active;
        return {
          x: baseX + 4,
          y: floorY,
          action: 'attack_light',
          actionTime: t,
          actionDuration: dur1,
          comboStep: 1,
          isAttackGlow: active,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: t >= spec.light.windup * 0.75,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (t < d1 + d2) {
        const lt = t - d1;
        const dur2 = spec.light2.windup + spec.light2.active + spec.light2.recovery;
        const active = lt >= spec.light2.windup && lt <= spec.light2.windup + spec.light2.active;
        return {
          x: baseX + 18,
          y: floorY,
          action: 'attack_light',
          actionTime: lt,
          actionDuration: dur2,
          comboStep: 2,
          isAttackGlow: active,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: lt >= spec.light2.windup * 0.75,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (t < d1 + d2 + d3) {
        const lt = t - d1 - d2;
        const active = lt >= spec.light3.windup && lt <= spec.light3.windup + spec.light3.active;
        return {
          x: baseX + 34,
          y: floorY,
          action: 'attack_light',
          actionTime: lt,
          actionDuration: d3,
          comboStep: 3,
          isAttackGlow: active || lt >= spec.light3.windup,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: lt >= spec.light3.windup * 0.7 && lt <= spec.light3.windup + spec.light3.active + 0.1,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      return {
        x: baseX,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'heavy': {
      const dur = spec.heavy.windup + spec.heavy.active + spec.heavy.recovery;
      const pause = 0.45;
      const cycle = dur + pause;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const active =
        inAtk && t >= spec.heavy.windup && t <= spec.heavy.windup + spec.heavy.active;
      return {
        x: baseX + (active ? 18 : 0),
        y: floorY,
        action: inAtk ? 'attack_heavy' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active || (inAtk && t >= spec.heavy.windup * 0.65 && t <= spec.heavy.windup + spec.heavy.active),
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: inAtk && t >= spec.heavy.windup * 0.8 && t <= spec.heavy.windup + spec.heavy.active + 0.1,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: spec.heavy.windup / cycle,
        activeRatio: (spec.heavy.windup + spec.heavy.active) / cycle,
      };
    }

    case 'dir_lights': {
      const variants: Array<Exclude<AttackVariant, 'neutral'>> = [
        'forward',
        'up',
        'down',
        'air',
      ];
      const slot = 0.65;
      const cycle = slot * variants.length;
      const t = elapsed % cycle;
      const idx = Math.min(3, Math.floor(t / slot));
      const lt = t - idx * slot;
      const v = variants[idx];
      const atk = DIR_LIGHT_SPECS[style][v];
      const dur = atk.windup + atk.active + atk.recovery;
      const inAtk = lt < dur;
      const active = inAtk && lt >= atk.windup && lt <= atk.windup + atk.active;
      const liftY = v === 'air' ? Math.sin(Math.min(1, lt / slot) * Math.PI) * 56 : 0;
      const lungeX = v === 'forward' && inAtk ? Math.min(1, lt / (atk.windup + atk.active)) * 26 : 0;
      return {
        x: baseX + lungeX,
        y: floorY - liftY,
        action: inAtk ? 'attack_light' : v === 'air' ? 'jump' : 'idle',
        actionTime: inAtk ? lt : 0,
        actionDuration: dur,
        comboStep: 1,
        attackVariant: v,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: inAtk && lt >= atk.windup * 0.7 && lt <= atk.windup + atk.active + 0.08,
        showKickTrail: false,
        loopProgress: (lt % slot) / slot,
        windupRatio: atk.windup / slot,
        activeRatio: (atk.windup + atk.active) / slot,
      };
    }

    case 'dir_heavies': {
      const variants: Array<Exclude<AttackVariant, 'neutral'>> = [
        'forward',
        'up',
        'down',
        'air',
      ];
      const slot = 0.95;
      const cycle = slot * variants.length;
      const t = elapsed % cycle;
      const idx = Math.min(3, Math.floor(t / slot));
      const lt = t - idx * slot;
      const v = variants[idx];
      const atk = DIR_HEAVY_SPECS[style][v];
      const dur = atk.windup + atk.active + atk.recovery;
      let yOff = 0;
      let atkTime = lt;
      let action: FighterAction = lt < dur ? 'attack_heavy' : 'idle';
      if (v === 'air') {
        if (lt < 0.16) {
          action = 'jump';
          atkTime = 0;
          yOff = (lt / 0.16) * 76;
        } else if (lt < 0.5) {
          const diveP = (lt - 0.16) / 0.34;
          action = 'attack_heavy';
          atkTime = lt - 0.16;
          yOff = 76 * (1 - diveP);
        } else if (lt < 0.68) {
          action = 'attack_heavy';
          atkTime = atk.windup + atk.active + (lt - 0.5);
          yOff = 0;
        } else {
          action = 'idle';
          atkTime = 0;
          yOff = 0;
        }
      }
      const inAtk = action === 'attack_heavy';
      const active = inAtk && atkTime >= atk.windup && atkTime <= atk.windup + atk.active;
      const lungeX = v === 'forward' && inAtk ? Math.min(1, lt / (atk.windup + atk.active)) * 30 : 0;
      return {
        x: baseX + lungeX,
        y: floorY - yOff,
        action,
        actionTime: atkTime,
        actionDuration: dur,
        comboStep: 1,
        attackVariant: v,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: inAtk && atkTime >= atk.windup * 0.75 && atkTime <= atk.windup + atk.active + 0.08,
        showKickTrail: false,
        loopProgress: lt / slot,
        windupRatio: atk.windup / slot,
        activeRatio: (atk.windup + atk.active) / slot,
      };
    }

    case 'grapple_forward':
    case 'grapple_back': {
      const dir: GrappleDir = previewId === 'grapple_back' ? 'back' : 'forward';
      const dur = GRAPPLE_SPECS.totalDuration;
      const cycle = dur + 0.68;
      const t = elapsed % cycle;
      const inGrab = t < dur;
      const phase: GrapplePhase = !inGrab
        ? 'none'
        : t < GRAPPLE_SPECS.techWindow
          ? 'hold'
          : 'toss';
      return {
        x: dir === 'back' ? baseX + 26 : baseX - 18,
        y: floorY,
        action: inGrab ? 'attack_grapple' : 'idle',
        actionTime: inGrab ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        grappleDir: dir,
        grapplePhase: phase,
        isAttackGlow: inGrab,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: GRAPPLE_SPECS.techWindow / cycle,
        activeRatio: (GRAPPLE_SPECS.techWindow + GRAPPLE_SPECS.tossDuration) / cycle,
      };
    }

    case 'throw': {
      const atk = THROW_SPECS[style];
      const dur = atk.windup + atk.active + atk.recovery;
      const pause = 0.65;
      const cycle = dur + pause;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const active = inAtk && t >= atk.windup && t <= atk.windup + atk.active;
      return {
        x: baseX - 18,
        y: floorY,
        action: inAtk ? 'attack_throw' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: atk.windup / cycle,
        activeRatio: (atk.windup + atk.active) / cycle,
      };
    }

    case 'skill_1':
    case 'skill_2':
    case 'skill_3': {
      const slot: SkillSlot =
        previewId === 'skill_1' ? 1 : previewId === 'skill_2' ? 2 : 3;
      const spec = getFighterComboSkill(style, slot);
      const token: PreviewInputToken =
        slot === 1 ? 'skill1' : slot === 2 ? 'skill2' : 'skill3';
      const stanceDur = spec.isCounterSkill ? 0.42 : 0;
      const steps = spec.steps;
      const stepDurTotal = steps.reduce((acc, s) => acc + s.duration, 0);
      const leadIn = 0.16;
      const leadOut = 0.48;
      const cycle = leadIn + stanceDur + stepDurTotal + leadOut;
      const t = elapsed % cycle;

      if (t < leadIn) {
        return {
          x: baseX - 24,
          y: floorY,
          action: 'idle',
          actionTime: t,
          actionDuration: leadIn,
          comboStep: 1,
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: leadIn / cycle,
          activeRatio: (leadIn + stanceDur + stepDurTotal) / cycle,
          activeInputs: t > 0.04 ? [token] : [],
        };
      }

      if (spec.isCounterSkill && t < leadIn + stanceDur) {
        const st = t - leadIn;
        return {
          x: baseX - 18,
          y: floorY,
          action: 'skill',
          actionTime: st,
          actionDuration: stanceDur,
          comboStep: 1,
          isAttackGlow: false,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          isCounterStance: spec.counterKind === 'fire',
          isGlacialMirror: spec.counterKind === 'ice',
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: (leadIn + stanceDur) / cycle,
          activeRatio: (leadIn + stanceDur + stepDurTotal) / cycle,
          activeInputs: [token],
        };
      }

      let cursor = leadIn + stanceDur;
      let accDx = -20;
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        const stepShift = s.teleportBehind
          ? 42
          : Math.max(-12, Math.min(28, s.lungeVx * s.duration * 0.18));
        if (t < cursor + s.duration) {
          const lt = t - cursor;
          const p = Math.max(0, Math.min(1, lt / Math.max(0.01, s.duration)));
          const isKick = s.visualAction.startsWith('kick_');
          const dyArc = s.jumpVy ? Math.min(68, Math.abs(s.jumpVy) * 0.11) : 0;
          const hitNorm =
            s.hitAt >= 0 ? s.hitAt / Math.max(0.01, s.duration) : 0.45;
          return {
            x: baseX + accDx + stepShift * Math.min(1, p * 1.15),
            y: dyArc > 0 ? floorY - Math.sin(p * Math.PI) * dyArc : floorY,
            action: s.visualAction,
            actionTime: lt,
            actionDuration: s.duration,
            comboStep: s.comboStep,
            attackVariant: s.attackVariant,
            isAttackGlow:
              s.hitAt >= 0 && p >= Math.max(0.1, hitNorm - 0.18) && p <= Math.min(0.95, hitNorm + 0.34),
            isBlock: false,
            isEnergized: i === steps.length - 1 || Boolean(s.spawnShockwave),
            isDisarmed: false,
            isIronWillFlash: false,
            isStoneArmor: Boolean(s.isArmor),
            showWeaponTrail:
              !isKick && s.hitAt >= 0 && p >= 0.16 && p <= 0.86,
            showKickTrail:
              isKick && s.hitAt >= 0 && p >= 0.16 && p <= 0.86,
            loopProgress: t / cycle,
            windupRatio: (leadIn + stanceDur) / cycle,
            activeRatio: (leadIn + stanceDur + stepDurTotal) / cycle,
            activeInputs: i === 0 && p < 0.7 ? [token] : [],
            phaseTag: `hit${i + 1}`,
          };
        }
        accDx = Math.min(54, accDx + stepShift);
        cursor += s.duration;
      }

      return {
        x: baseX + accDx,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: leadOut,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: (leadIn + stanceDur) / cycle,
        activeRatio: (leadIn + stanceDur + stepDurTotal) / cycle,
        activeInputs: [],
      };
    }

    case 'skill': {
      const cycle = 1.65;
      const t = elapsed % cycle;
      if (style === 'fire') {
        const inStance = t >= 0.15 && t < 0.85;
        const inCounter = t >= 0.85 && t < 1.2;
        return {
          x: inCounter ? baseX + 58 : baseX - 12,
          y: floorY,
          action: inCounter ? 'attack_heavy' : inStance ? 'skill' : 'idle',
          actionTime: inCounter ? (t - 0.85) + 0.18 : inStance ? t - 0.15 : 0,
          actionDuration: inCounter ? 0.55 : 0.6,
          comboStep: 1,
          isAttackGlow: inCounter,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          isCounterStance: inStance,
          showWeaponTrail: inCounter,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (style === 'earth') {
        const armorActive = t >= 0.2;
        return {
          x: baseX,
          y: floorY,
          action: t >= 0.2 && t < 0.55 ? 'skill' : 'idle',
          actionTime: t >= 0.2 ? t - 0.2 : 0,
          actionDuration: 0.3,
          comboStep: 1,
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          isStoneArmor: armorActive,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (style === 'water') {
        const blinked = t >= 0.45 && t < 1.3;
        return {
          x: blinked ? baseX + 78 : baseX - 38,
          y: floorY,
          action: t >= 0.45 && t < 0.68 ? 'skill' : 'idle',
          actionTime: t >= 0.45 ? t - 0.45 : 0,
          actionDuration: 0.2,
          comboStep: 1,
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (style === 'lightning') {
        const dashing = t >= 0.2 && t < 0.55;
        const dashP = dashing ? (t - 0.2) / 0.35 : t >= 0.55 && t < 1.2 ? 1 : 0;
        return {
          x: baseX - 42 + dashP * 96,
          y: floorY,
          action: dashing ? 'skill' : 'idle',
          actionTime: dashing ? t - 0.2 : 0,
          actionDuration: 0.22,
          comboStep: 1,
          isAttackGlow: dashing,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (style === 'ice') {
        const shieldOn = t >= 0.2 && t < 1.2;
        return {
          x: baseX,
          y: floorY,
          action: t >= 0.2 && t < 0.45 ? 'skill' : 'idle',
          actionTime: t >= 0.2 ? t - 0.2 : 0,
          actionDuration: 0.22,
          comboStep: 1,
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          isGlacialMirror: shieldOn,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (style === 'light') {
        const flareOn = t >= 0.22 && t < 0.72;
        return {
          x: baseX,
          y: floorY,
          action: t >= 0.22 && t < 0.52 ? 'skill' : 'idle',
          actionTime: t >= 0.22 ? t - 0.22 : 0,
          actionDuration: 0.24,
          comboStep: 1,
          isAttackGlow: flareOn,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          isSolarFlareFlash: flareOn,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (style === 'void') {
        const phasing = t >= 0.2 && t < 0.75;
        const phaseP = phasing ? (t - 0.2) / 0.55 : t >= 0.75 && t < 1.25 ? 1 : 0;
        return {
          x: baseX - 38 + phaseP * 86,
          y: floorY,
          action: phasing ? 'skill' : 'idle',
          actionTime: phasing ? t - 0.2 : 0,
          actionDuration: 0.44,
          comboStep: 1,
          isAttackGlow: t >= 0.65 && t < 0.9,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      // Wind Gale Vault
      const airborne = t >= 0.2 && t < 1.25;
      const arc = airborne ? (t - 0.2) / 1.05 : 0;
      return {
        x: baseX + arc * 32,
        y: floorY - Math.sin(arc * Math.PI) * 68,
        action: airborne ? (arc < 0.35 ? 'skill' : 'jump') : 'idle',
        actionTime: airborne ? t - 0.2 : 0,
        actionDuration: 0.26,
        comboStep: 1,
        isAttackGlow: airborne && arc < 0.35,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'surge': {
      const freezeDur = 0.95;
      const surgeDur = spec.surge.windup + spec.surge.active + spec.surge.recovery + 0.35;
      const pause = 0.55;
      const cycle = freezeDur + surgeDur + pause;
      const t = elapsed % cycle;
      if (t < freezeDur) {
        return {
          x: baseX - 28,
          y: floorY,
          action: 'surge',
          actionTime: Math.min(spec.surge.windup * 0.48, t * 0.25),
          actionDuration: spec.surge.windup + spec.surge.active + spec.surge.recovery,
          comboStep: 1,
          isAttackGlow: true,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: freezeDur / cycle,
          activeRatio: (freezeDur + spec.surge.windup + spec.surge.active) / cycle,
          superFreezeProgress: t / freezeDur,
          activeInputs: t < 0.38 ? ['surge'] : [],
        };
      }
      const st = t - freezeDur;
      const inSurge = st < surgeDur;
      const dashOffset =
        style === 'fire' && inSurge && st > spec.surge.windup
          ? Math.min(1, (st - spec.surge.windup) / (spec.surge.active + 0.1)) * 102
          : 0;
      const active =
        inSurge && st >= spec.surge.windup && st <= spec.surge.windup + spec.surge.active + 0.2;
      return {
        x: baseX - 28 + dashOffset,
        y: floorY,
        action: inSurge ? 'surge' : 'idle',
        actionTime: inSurge
          ? Math.min(st, spec.surge.windup + spec.surge.active + spec.surge.recovery)
          : 0,
        actionDuration: spec.surge.windup + spec.surge.active + spec.surge.recovery,
        comboStep: 1,
        isAttackGlow: active || inSurge,
        isBlock: false,
        isEnergized: true,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail:
          inSurge && st >= spec.surge.windup && st <= spec.surge.windup + spec.surge.active + 0.12,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: (freezeDur + spec.surge.windup) / cycle,
        activeRatio: (freezeDur + spec.surge.windup + spec.surge.active) / cycle,
        activeInputs: [],
      };
    }

    case 'kick_stand': {
      const k = KICK_SPECS.kick_stand;
      const dur = k.windup + k.active + k.recovery;
      const cycle = dur + 0.42;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const active = inAtk && t >= k.windup && t <= k.windup + k.active;
      return {
        x: baseX + (active ? 10 : 0),
        y: floorY,
        action: inAtk ? 'kick_stand' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: inAtk && t >= k.windup * 0.65 && t <= k.windup + k.active + 0.06,
        loopProgress: t / cycle,
        windupRatio: k.windup / cycle,
        activeRatio: (k.windup + k.active) / cycle,
      };
    }

    case 'kick_sweep': {
      const k = KICK_SPECS.kick_sweep;
      const dur = k.windup + k.active + k.recovery;
      const cycle = dur + 0.45;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const active = inAtk && t >= k.windup && t <= k.windup + k.active;
      return {
        x: baseX + (active ? 14 : 0),
        y: floorY,
        action: inAtk ? 'kick_sweep' : 'crouch',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: inAtk && t >= k.windup * 0.7 && t <= k.windup + k.active + 0.08,
        loopProgress: t / cycle,
        windupRatio: k.windup / cycle,
        activeRatio: (k.windup + k.active) / cycle,
      };
    }

    case 'kick_jump': {
      const k = KICK_SPECS.kick_jump;
      const dur = k.windup + k.active + k.recovery;
      const jumpPre = 0.16;
      const cycle = jumpPre + dur + 0.35;
      const t = elapsed % cycle;
      const airborne = t < jumpPre + dur;
      const arcPhase = airborne ? (t / (jumpPre + dur)) : 0;
      const liftY = airborne ? Math.sin(arcPhase * Math.PI) * 58 : 0;
      const diveX = airborne ? arcPhase * 74 - 36 : -36;
      const inKick = t >= jumpPre && t < jumpPre + dur;
      const kt = t - jumpPre;
      const active = inKick && kt >= k.windup && kt <= k.windup + k.active;
      return {
        x: baseX + diveX,
        y: floorY - liftY,
        action: inKick ? 'kick_jump' : airborne ? 'jump' : 'idle',
        actionTime: inKick ? kt : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: inKick && kt >= k.windup * 0.6 && kt <= k.windup + k.active + 0.05,
        loopProgress: t / cycle,
        windupRatio: (jumpPre + k.windup) / cycle,
        activeRatio: (jumpPre + k.windup + k.active) / cycle,
      };
    }

    case 'kick_chain': {
      const d1 = 0.28;
      const d2 = 0.31;
      const d3 = 0.41;
      const cycle = d1 + d2 + d3 + 0.45;
      const t = elapsed % cycle;
      if (t < d1) {
        const active = t >= 0.05 && t <= 0.14;
        return {
          x: baseX - 14 + (active ? 10 : 0),
          y: floorY,
          action: 'kick_stand',
          actionTime: t,
          actionDuration: d1,
          comboStep: 1,
          isAttackGlow: active,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: t >= 0.03 && t <= 0.2,
          loopProgress: t / cycle,
          windupRatio: 0.05 / cycle,
          activeRatio: (d1 + d2 + 0.21) / cycle,
        };
      }
      if (t < d1 + d2) {
        const st = t - d1;
        const active = st >= 0.06 && st <= 0.16;
        return {
          x: baseX + 2 + (active ? 10 : 0),
          y: floorY,
          action: 'kick_stand',
          actionTime: st,
          actionDuration: d2,
          comboStep: 2,
          isAttackGlow: active,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: st >= 0.04 && st <= 0.22,
          loopProgress: t / cycle,
          windupRatio: 0.05 / cycle,
          activeRatio: (d1 + d2 + 0.21) / cycle,
        };
      }
      if (t < d1 + d2 + d3) {
        const st = t - d1 - d2;
        const active = st >= 0.09 && st <= 0.21;
        return {
          x: baseX + 18 + (active ? 12 : 0),
          y: floorY,
          action: 'kick_stand',
          actionTime: st,
          actionDuration: d3,
          comboStep: 3,
          isAttackGlow: active,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: st >= 0.06 && st <= 0.28,
          loopProgress: t / cycle,
          windupRatio: 0.05 / cycle,
          activeRatio: (d1 + d2 + 0.21) / cycle,
        };
      }
      return {
        x: baseX - 14,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0.45,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0.05 / cycle,
        activeRatio: (d1 + d2 + 0.21) / cycle,
      };
    }

    case 'kick_knee': {
      const k = KICK_SPECS.kick_knee;
      const dur = k.windup + k.active + k.recovery;
      const cycle = dur + 0.42;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const active = inAtk && t >= k.windup && t <= k.windup + k.active;
      return {
        x: baseX + (inAtk ? Math.min(18, (t / (k.windup + k.active)) * 18) : 0),
        y: floorY,
        action: inAtk ? 'kick_knee' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: inAtk && t >= k.windup * 0.6 && t <= k.windup + k.active + 0.05,
        loopProgress: t / cycle,
        windupRatio: k.windup / cycle,
        activeRatio: (k.windup + k.active) / cycle,
      };
    }

    case 'kick_back_heel': {
      const k = KICK_SPECS.kick_back_heel;
      const dur = k.windup + k.active + k.recovery;
      const cycle = dur + 0.44;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const active = inAtk && t >= k.windup && t <= k.windup + k.active;
      return {
        x: baseX + (active ? 8 : 0),
        y: floorY,
        action: inAtk ? 'kick_back_heel' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: inAtk && t >= k.windup * 0.6 && t <= k.windup + k.active + 0.06,
        loopProgress: t / cycle,
        windupRatio: k.windup / cycle,
        activeRatio: (k.windup + k.active) / cycle,
      };
    }

    case 'kick_handstand_sweep': {
      const k = KICK_SPECS.kick_handstand_sweep;
      const dur = k.windup + k.active + k.recovery;
      const cycle = dur + 0.46;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const active = inAtk && t >= k.windup && t <= k.windup + k.active;
      return {
        x: baseX - 12 + (inAtk ? Math.min(32, (t / dur) * 32) : 0),
        y: floorY,
        action: inAtk ? 'kick_handstand_sweep' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: inAtk && t >= k.windup * 0.6 && t <= k.windup + k.active + 0.07,
        loopProgress: t / cycle,
        windupRatio: k.windup / cycle,
        activeRatio: (k.windup + k.active) / cycle,
      };
    }

    case 'kick_backflip': {
      const k = KICK_SPECS.kick_backflip;
      const dur = k.windup + k.active + k.recovery;
      const cycle = dur + 0.44;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const p = inAtk ? t / dur : 0;
      const active = inAtk && t >= k.windup && t <= k.windup + k.active;
      return {
        x: baseX + 18 - p * 44,
        y: floorY - Math.sin(p * Math.PI) * 58,
        action: inAtk ? 'kick_backflip' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: inAtk && t >= k.windup * 0.5 && t <= k.windup + k.active + 0.06,
        loopProgress: t / cycle,
        windupRatio: k.windup / cycle,
        activeRatio: (k.windup + k.active) / cycle,
      };
    }

    case 'kick_wall_jump': {
      const k = KICK_SPECS.kick_wall_jump;
      const jumpUp = 0.22;
      const dur = k.windup + k.active + k.recovery;
      const cycle = jumpUp + dur + 0.48;
      const t = elapsed % cycle;
      if (t < jumpUp) {
        const jp = t / jumpUp;
        return {
          x: baseX - 58 - jp * 28,
          y: floorY - jp * 64,
          action: 'jump',
          actionTime: t,
          actionDuration: jumpUp,
          comboStep: 1,
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: (jumpUp + k.windup) / cycle,
          activeRatio: (jumpUp + k.windup + k.active) / cycle,
          showWallProp: true,
          activeInputs: ['back', 'up'],
        };
      }
      const lt = t - jumpUp;
      const inAtk = lt < dur;
      const p = inAtk ? lt / dur : 0;
      const active = inAtk && lt >= k.windup && lt <= k.windup + k.active;
      return {
        x: inAtk ? baseX - 86 + p * 144 : baseX - 58,
        y: inAtk ? floorY - Math.sin(p * Math.PI) * 34 - (1 - p) * 64 : floorY,
        action: inAtk ? 'kick_wall_jump' : 'idle',
        actionTime: inAtk ? lt : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: inAtk,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: inAtk && lt >= k.windup * 0.4 && lt <= k.windup + k.active + 0.08,
        loopProgress: t / cycle,
        windupRatio: (jumpUp + k.windup) / cycle,
        activeRatio: (jumpUp + k.windup + k.active) / cycle,
        showWallProp: true,
        activeInputs: inAtk && lt < k.windup + 0.14 ? ['kick'] : [],
      };
    }

    case 'signature_combo': {
      type SigStep = {
        dur: number;
        action: FighterAction;
        comboStep?: 1 | 2 | 3;
        variant?: AttackVariant;
        dx: number;
        dyArc?: number;
        inputs: PreviewInputToken[];
        weaponTrail?: boolean;
        kickTrail?: boolean;
        energized?: boolean;
      };
      const sequences: Record<ElementStyle, SigStep[]> = {
        fire: [
          {dur: 0.24, action: 'attack_light', comboStep: 1, dx: -18, inputs: ['light'], weaponTrail: true},
          {dur: 0.24, action: 'attack_light', comboStep: 2, dx: -4, inputs: ['light'], weaponTrail: true},
          {dur: 0.44, action: 'attack_heavy', variant: 'forward', dx: 26, inputs: ['fwd', 'heavy'], weaponTrail: true, energized: true},
        ],
        earth: [
          {dur: 0.28, action: 'attack_light', variant: 'forward', dx: -6, inputs: ['fwd', 'light'], weaponTrail: true},
          {dur: 0.38, action: 'attack_heavy', variant: 'neutral', dx: 10, inputs: ['heavy'], weaponTrail: true, energized: true},
          {dur: 0.44, action: 'attack_heavy', variant: 'down', dx: 20, inputs: ['down', 'heavy'], weaponTrail: true, energized: true},
        ],
        water: [
          {dur: 0.22, action: 'kick_stand', comboStep: 1, dx: -14, inputs: ['kick'], kickTrail: true},
          {dur: 0.26, action: 'kick_knee', dx: 6, inputs: ['fwd', 'kick'], kickTrail: true, energized: true},
          {dur: 0.44, action: 'attack_heavy', variant: 'neutral', dx: 22, inputs: ['heavy'], weaponTrail: true, energized: true},
        ],
        wind: [
          {dur: 0.2, action: 'attack_light', comboStep: 1, dx: -20, inputs: ['light'], weaponTrail: true},
          {dur: 0.2, action: 'attack_light', comboStep: 2, dx: -8, inputs: ['light'], weaponTrail: true},
          {dur: 0.24, action: 'kick_stand', comboStep: 1, dx: 4, inputs: ['kick'], kickTrail: true},
          {dur: 0.42, action: 'attack_heavy', variant: 'forward', dx: 30, inputs: ['fwd', 'heavy'], weaponTrail: true, energized: true},
        ],
        lightning: [
          {dur: 0.22, action: 'attack_light', comboStep: 1, dx: -18, inputs: ['light'], weaponTrail: true},
          {dur: 0.22, action: 'kick_stand', comboStep: 1, dx: -6, inputs: ['kick'], kickTrail: true},
          {dur: 0.38, action: 'attack_heavy', variant: 'up', dx: 8, inputs: ['up', 'heavy'], weaponTrail: true, energized: true},
          {dur: 0.36, action: 'attack_light', variant: 'air', dx: 24, dyArc: 72, inputs: ['light'], weaponTrail: true, energized: true},
        ],
        ice: [
          {dur: 0.24, action: 'attack_light', variant: 'forward', dx: -12, inputs: ['fwd', 'light'], weaponTrail: true},
          {dur: 0.36, action: 'kick_handstand_sweep', dx: 12, inputs: ['down', 'kick'], kickTrail: true, energized: true},
          {dur: 0.42, action: 'attack_heavy', variant: 'neutral', dx: 24, inputs: ['heavy'], weaponTrail: true, energized: true},
        ],
        light: [
          {dur: 0.2, action: 'attack_light', comboStep: 1, dx: -22, inputs: ['light'], weaponTrail: true},
          {dur: 0.2, action: 'attack_light', comboStep: 2, dx: -10, inputs: ['light'], weaponTrail: true},
          {dur: 0.24, action: 'attack_light', comboStep: 3, dx: 4, inputs: ['light'], weaponTrail: true, energized: true},
          {dur: 0.34, action: 'kick_knee', dx: 28, inputs: ['fwd', 'kick'], kickTrail: true, energized: true},
        ],
        void: [
          {dur: 0.22, action: 'kick_stand', comboStep: 1, dx: -20, inputs: ['kick'], kickTrail: true},
          {dur: 0.22, action: 'attack_light', comboStep: 1, dx: -8, inputs: ['light'], weaponTrail: true},
          {dur: 0.36, action: 'attack_heavy', variant: 'neutral', dx: 8, inputs: ['heavy'], weaponTrail: true, energized: true},
          {dur: 0.34, action: 'skill', dx: 36, inputs: ['skill'], energized: true},
        ],
        wood: [
          {dur: 0.24, action: 'attack_light', comboStep: 1, dx: -16, inputs: ['light'], weaponTrail: true},
          {dur: 0.24, action: 'attack_light', comboStep: 2, dx: -2, inputs: ['light'], weaponTrail: true},
          {dur: 0.42, action: 'attack_heavy', variant: 'neutral', dx: 24, inputs: ['heavy'], weaponTrail: true, energized: true},
        ],
        metal: [
          {dur: 0.22, action: 'attack_light', comboStep: 1, dx: -18, inputs: ['light'], weaponTrail: true},
          {dur: 0.22, action: 'attack_light', comboStep: 2, dx: -4, inputs: ['light'], weaponTrail: true},
          {dur: 0.4, action: 'attack_heavy', variant: 'forward', dx: 26, inputs: ['fwd', 'heavy'], weaponTrail: true, energized: true},
        ],
        magma: [
          {dur: 0.26, action: 'attack_light', comboStep: 1, dx: -10, inputs: ['light'], weaponTrail: true},
          {dur: 0.38, action: 'attack_heavy', variant: 'neutral', dx: 10, inputs: ['heavy'], weaponTrail: true, energized: true},
          {dur: 0.42, action: 'attack_heavy', variant: 'down', dx: 22, inputs: ['down', 'heavy'], weaponTrail: true, energized: true},
        ],
        venom: [
          {dur: 0.2, action: 'attack_light', comboStep: 1, dx: -18, inputs: ['light'], weaponTrail: true},
          {dur: 0.24, action: 'kick_stand', comboStep: 1, dx: -4, inputs: ['kick'], kickTrail: true},
          {dur: 0.38, action: 'attack_heavy', variant: 'forward', dx: 26, inputs: ['fwd', 'heavy'], weaponTrail: true, energized: true},
        ],
      };
      const steps = sequences[style];
      const activeTotal = steps.reduce((acc, s) => acc + s.dur, 0);
      const cycle = activeTotal + 0.52;
      const t = elapsed % cycle;
      let cursor = 0;
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        if (t < cursor + s.dur) {
          const lt = t - cursor;
          const p = lt / s.dur;
          const prevDx = i > 0 ? steps[i - 1].dx : s.dx - 10;
          return {
            x: baseX + prevDx + (s.dx - prevDx) * Math.min(1, p * 1.15),
            y: s.dyArc ? floorY - Math.sin(p * Math.PI) * s.dyArc : floorY,
            action: s.action,
            actionTime: lt,
            actionDuration: s.dur,
            comboStep: s.comboStep ?? 1,
            attackVariant: s.variant ?? 'neutral',
            isAttackGlow: p >= 0.24 && p <= 0.78,
            isBlock: false,
            isEnergized: Boolean(s.energized),
            isDisarmed: false,
            isIronWillFlash: false,
            showWeaponTrail: Boolean(s.weaponTrail && p >= 0.18 && p <= 0.85),
            showKickTrail: Boolean(s.kickTrail && p >= 0.18 && p <= 0.85),
            loopProgress: t / cycle,
            windupRatio: 0,
            activeRatio: activeTotal / cycle,
            activeInputs: p < 0.72 ? s.inputs : [],
            phaseTag: `hit${i + 1}`,
          };
        }
        cursor += s.dur;
      }
      return {
        x: baseX + steps[steps.length - 1].dx,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0.4,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: activeTotal / cycle,
        activeInputs: [],
      };
    }

    case 'dynamic_cancel': {
      // Live preview: Light -> Knee Strike -> Up Heavy Launcher -> Jump Cancel
      const s1 = 0.22;
      const s2 = 0.24;
      const s3 = 0.36;
      const s4 = 0.26;
      const cycle = s1 + s2 + s3 + s4 + 0.4;
      const t = elapsed % cycle;
      if (t < s1) {
        return {
          x: baseX - 24,
          y: floorY,
          action: 'attack_light',
          actionTime: t,
          actionDuration: s1,
          comboStep: 1,
          isAttackGlow: t >= 0.07,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: t >= 0.05,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0.07 / cycle,
          activeRatio: (s1 + s2 + s3) / cycle,
        };
      }
      if (t < s1 + s2) {
        const st = t - s1;
        return {
          x: baseX - 8 + st * 48,
          y: floorY,
          action: 'kick_knee',
          actionTime: st,
          actionDuration: s2,
          comboStep: 1,
          isAttackGlow: st >= 0.04,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: st >= 0.03,
          loopProgress: t / cycle,
          windupRatio: 0.07 / cycle,
          activeRatio: (s1 + s2 + s3) / cycle,
        };
      }
      if (t < s1 + s2 + s3) {
        const st = t - s1 - s2;
        return {
          x: baseX + 6,
          y: floorY,
          action: 'attack_heavy',
          attackVariant: 'up',
          actionTime: st,
          actionDuration: s3,
          comboStep: 1,
          isAttackGlow: st >= 0.1,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: st >= 0.08,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0.07 / cycle,
          activeRatio: (s1 + s2 + s3) / cycle,
        };
      }
      if (t < s1 + s2 + s3 + s4) {
        const st = t - s1 - s2 - s3;
        const p = st / s4;
        return {
          x: baseX + 6 + p * 34,
          y: floorY - Math.sin(p * Math.PI) * 58,
          action: 'kick_jump',
          actionTime: st,
          actionDuration: s4,
          comboStep: 1,
          isAttackGlow: st >= 0.06,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: st >= 0.05,
          loopProgress: t / cycle,
          windupRatio: 0.07 / cycle,
          activeRatio: (s1 + s2 + s3) / cycle,
        };
      }
      return {
        x: baseX - 24,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0.4,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0.07 / cycle,
        activeRatio: (s1 + s2 + s3) / cycle,
      };
    }

    case 'block': {
      const cycle = 1.6;
      const t = elapsed % cycle;
      const guarding = t > 0.25 && t < 1.3;
      return {
        x: baseX,
        y: floorY,
        action: guarding ? 'block' : 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: guarding,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'dash': {
      const cycle = 1.15;
      const t = elapsed % cycle;
      const dashing = t >= 0.22 && t <= 0.44;
      const dashP = dashing ? (t - 0.22) / 0.22 : t > 0.44 ? 1 : 0;
      return {
        x: baseX - 48 + dashP * 78,
        y: floorY,
        action: dashing ? 'dash' : 'idle',
        actionTime: dashing ? t - 0.22 : 0,
        actionDuration: 0.22,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'dodge': {
      const cycle = 1.25;
      const t = elapsed % cycle;
      const dashing = t >= 0.25 && t <= 0.62;
      const dashP = dashing ? (t - 0.25) / 0.37 : t > 0.62 ? 1 : 0;
      return {
        x: baseX - 58 + dashP * 116,
        y: floorY,
        action: dashing ? 'dodge' : 'idle',
        actionTime: dashing ? t - 0.25 : 0,
        actionDuration: 0.37,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'crouch': {
      const cycle = 1.7;
      const t = elapsed % cycle;
      const crouching = t >= 0.3 && t <= 1.3;
      return {
        x: baseX,
        y: floorY,
        action: crouching ? 'crouch' : 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'wakeup': {
      // Cycles: Trip & Fall -> Flat Down -> Tech Roll Forward -> Knockdown -> Wakeup Rising Kick
      const cycle = 2.6;
      const t = elapsed % cycle;
      if (t < 0.36) {
        const arc = Math.sin((t / 0.36) * Math.PI) * 32;
        return {
          x: baseX - (t / 0.36) * 28,
          y: floorY - arc,
          action: 'knockdown',
          actionTime: t,
          actionDuration: 0.36,
          comboStep: 1,
          knockdownPhase: 'trip',
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (t < 0.78) {
        return {
          x: baseX - 28,
          y: floorY,
          action: 'knockdown',
          actionTime: t - 0.36,
          actionDuration: 0.42,
          comboStep: 1,
          knockdownPhase: 'down',
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (t < 1.12) {
        const rt = t - 0.78;
        const rp = rt / 0.34;
        return {
          x: baseX - 28 + rp * 86,
          y: floorY,
          action: 'wakeup_roll',
          actionTime: rt,
          actionDuration: 0.34,
          comboStep: 1,
          knockdownRollDir: 1,
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (t < 1.55) {
        return {
          x: baseX + 18,
          y: floorY,
          action: 'knockdown',
          actionTime: t - 1.12,
          actionDuration: 0.43,
          comboStep: 1,
          knockdownPhase: 'down',
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (t < 2.02) {
        const kt = t - 1.55;
        return {
          x: baseX + 26,
          y: floorY,
          action: 'wakeup_kick',
          actionTime: kt,
          actionDuration: 0.45,
          comboStep: 1,
          isAttackGlow: kt >= 0.08 && kt <= 0.22,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: kt >= 0.06 && kt <= 0.24,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      return {
        x: baseX + 26,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'clash': {
      const dur = spec.light.windup + spec.light.active + spec.light.recovery;
      const cycle = dur + 0.7;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const hitPoint = spec.light.windup + spec.light.active * 0.5;
      const pushedBack = t > hitPoint && t < dur + 0.35;
      const pushOffset = pushedBack ? Math.sin(((t - hitPoint) / (dur + 0.35 - hitPoint)) * Math.PI) * 26 : 0;
      return {
        x: baseX - 42 - pushOffset,
        y: floorY,
        action: inAtk ? 'attack_light' : 'idle',
        actionTime: inAtk ? Math.min(t, hitPoint + 0.04) : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: inAtk && t >= spec.light.windup,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: inAtk && t >= spec.light.windup * 0.7,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: spec.light.windup / cycle,
        activeRatio: hitPoint / cycle,
      };
    }

    case 'disarmed': {
      const u1 = UNARMED_SPECS.light.windup + UNARMED_SPECS.light.active + 0.08;
      const u2 = UNARMED_SPECS.light2.windup + UNARMED_SPECS.light2.active + 0.09;
      const u3 = UNARMED_SPECS.light3.windup + UNARMED_SPECS.light3.active + UNARMED_SPECS.light3.recovery;
      const cycle = u1 + u2 + u3 + 0.45;
      const t = elapsed % cycle;
      if (t < u1) {
        return {
          x: baseX + 4,
          y: floorY,
          action: 'attack_light',
          actionTime: t,
          actionDuration: UNARMED_SPECS.light.windup + UNARMED_SPECS.light.active + UNARMED_SPECS.light.recovery,
          comboStep: 1,
          isAttackGlow: t >= UNARMED_SPECS.light.windup,
          isBlock: false,
          isEnergized: false,
          isDisarmed: true,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (t < u1 + u2) {
        const lt = t - u1;
        return {
          x: baseX + 16,
          y: floorY,
          action: 'attack_light',
          actionTime: lt,
          actionDuration: UNARMED_SPECS.light2.windup + UNARMED_SPECS.light2.active + UNARMED_SPECS.light2.recovery,
          comboStep: 2,
          isAttackGlow: lt >= UNARMED_SPECS.light2.windup,
          isBlock: false,
          isEnergized: false,
          isDisarmed: true,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      if (t < u1 + u2 + u3) {
        const lt = t - u1 - u2;
        return {
          x: baseX + 26,
          y: floorY,
          action: 'attack_light',
          actionTime: lt,
          actionDuration: u3,
          comboStep: 3,
          isAttackGlow: lt >= UNARMED_SPECS.light3.windup,
          isBlock: false,
          isEnergized: false,
          isDisarmed: true,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
        };
      }
      return {
        x: baseX,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: true,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'enchant_lifesteal': {
      const dur = spec.heavy.windup + spec.heavy.active + spec.heavy.recovery;
      const cycle = dur + 0.55;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const active = inAtk && t >= spec.heavy.windup && t <= spec.heavy.windup + spec.heavy.active;
      return {
        x: baseX + (active ? 12 : 0),
        y: floorY,
        action: inAtk ? 'attack_heavy' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        enchantment: 'lifesteal',
        showWeaponTrail: inAtk && t >= spec.heavy.windup * 0.75,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'enchant_overcharge': {
      const dur = spec.light.windup + spec.light.active + spec.light.recovery;
      const cycle = dur + 0.4;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      return {
        x: baseX,
        y: floorY,
        action: inAtk ? 'attack_light' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: inAtk && t >= spec.light.windup,
        isBlock: false,
        isEnergized: true,
        isDisarmed: false,
        isIronWillFlash: false,
        enchantment: 'overcharge',
        showWeaponTrail: inAtk && t >= spec.light.windup * 0.75,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'enchant_iron_will': {
      const dur = spec.heavy.windup + spec.heavy.active + spec.heavy.recovery;
      const cycle = dur + 0.55;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const poiseFlash = inAtk && t >= spec.heavy.windup * 0.35 && t <= spec.heavy.windup + 0.08;
      return {
        x: baseX,
        y: floorY,
        action: inAtk ? 'attack_heavy' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: inAtk && t >= spec.heavy.windup,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: poiseFlash,
        enchantment: 'iron_will',
        showWeaponTrail: inAtk && t >= spec.heavy.windup * 0.8,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'enchant_keen_edge': {
      const dur = spec.heavy.windup + spec.heavy.active + spec.heavy.recovery;
      const cycle = dur + 0.55;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const active = inAtk && t >= spec.heavy.windup && t <= spec.heavy.windup + spec.heavy.active;
      return {
        x: baseX + (active ? 14 : 0),
        y: floorY,
        action: inAtk ? 'attack_heavy' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        enchantment: 'keen_edge',
        showWeaponTrail: inAtk && t >= spec.heavy.windup * 0.75,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'enchant_elemental_conduit': {
      const skill = getFighterComboSkill(style, 1);
      const dur = skill.steps.reduce((acc, s) => acc + s.duration, 0);
      const cycle = dur + 0.5;
      const t = elapsed % cycle;
      const inSkill = t < dur;
      let acc = 0;
      let visualAction: FighterAction = 'attack_light';
      let visualVariant: AttackVariant = 'neutral';
      let stepTime = 0;
      let stepDur = 0.25;
      let comboStep: 1 | 2 | 3 = 1;
      let isGlow = false;
      for (const s of skill.steps) {
        if (t < acc + s.duration) {
          visualAction = s.visualAction;
          visualVariant = s.attackVariant;
          stepTime = t - acc;
          stepDur = s.duration;
          comboStep = s.comboStep;
          isGlow = s.hitAt >= 0 && stepTime >= s.hitAt && stepTime <= s.hitAt + 0.1;
          break;
        }
        acc += s.duration;
      }
      return {
        x: baseX + (inSkill ? 14 : 0),
        y: floorY,
        action: inSkill ? visualAction : 'idle',
        actionTime: inSkill ? stepTime : 0,
        actionDuration: inSkill ? stepDur : 1,
        comboStep,
        attackVariant: visualVariant,
        isAttackGlow: isGlow,
        isBlock: false,
        isEnergized: inSkill,
        isDisarmed: false,
        isIronWillFlash: false,
        enchantment: 'elemental_conduit',
        showWeaponTrail: inSkill,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
      };
    }

    case 'light_forward':
    case 'light_up':
    case 'light_down':
    case 'light_air': {
      const variant: AttackVariant =
        previewId === 'light_forward'
          ? 'forward'
          : previewId === 'light_up'
            ? 'up'
            : previewId === 'light_down'
              ? 'down'
              : 'air';
      const atk = DIR_LIGHT_SPECS[style][variant];
      const dur = atk.windup + atk.active + atk.recovery;
      const pause = 0.45;
      const cycle = dur + pause;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const p = inAtk ? t / dur : 0;
      const active = inAtk && t >= atk.windup && t <= atk.windup + atk.active;
      const xOff =
        variant === 'forward'
          ? inAtk
            ? Math.sin(Math.min(1, p * 1.4) * Math.PI * 0.5) * 34
            : 0
          : variant === 'air'
            ? inAtk
              ? p * 28 - 10
              : -10
            : 0;
      const yOff = variant === 'air' && inAtk ? -Math.sin(p * Math.PI) * 62 : 0;
      const dirTok: PreviewInputToken =
        variant === 'forward'
          ? 'fwd'
          : variant === 'down'
            ? 'down'
            : 'up';
      return {
        x: baseX + xOff,
        y: floorY + yOff,
        action: inAtk ? 'attack_light' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow: active,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        attackVariant: variant,
        showWeaponTrail:
          inAtk && t >= atk.windup * 0.68 && t <= atk.windup + atk.active + 0.08,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: atk.windup / cycle,
        activeRatio: (atk.windup + atk.active) / cycle,
        activeInputs: inAtk && t < atk.windup + atk.active ? [dirTok, 'light'] : [],
      };
    }

    case 'heavy_forward':
    case 'heavy_up':
    case 'heavy_down':
    case 'heavy_air': {
      const variant: AttackVariant =
        previewId === 'heavy_forward'
          ? 'forward'
          : previewId === 'heavy_up'
            ? 'up'
            : previewId === 'heavy_down'
              ? 'down'
              : 'air';
      const atk = DIR_HEAVY_SPECS[style][variant];
      const dur = atk.windup + atk.active + atk.recovery;
      const pause = 0.54;
      const cycle = dur + pause;
      const t = elapsed % cycle;
      const inAtk = t < dur;
      const p = inAtk ? t / dur : 0;
      const active = inAtk && t >= atk.windup && t <= atk.windup + atk.active;
      const xOff =
        variant === 'forward'
          ? inAtk
            ? Math.sin(Math.min(1, p * 1.35) * Math.PI * 0.5) * 38
            : 0
          : variant === 'air'
            ? inAtk
              ? Math.min(1, p * 1.25) * 36 - 14
              : -14
            : 0;
      const yOff =
        variant === 'air' && inAtk
          ? p < 0.35
            ? -Math.sin((p / 0.35) * Math.PI * 0.5) * 76
            : p < 0.68
              ? -(1 - (p - 0.35) / 0.33) * 76
              : 0
          : 0;
      const dirTok: PreviewInputToken =
        variant === 'forward'
          ? 'fwd'
          : variant === 'down'
            ? 'down'
            : 'up';
      return {
        x: baseX + xOff,
        y: floorY + yOff,
        action: inAtk ? 'attack_heavy' : 'idle',
        actionTime: inAtk ? t : 0,
        actionDuration: dur,
        comboStep: 1,
        isAttackGlow:
          active || (inAtk && t >= atk.windup * 0.65 && t <= atk.windup + atk.active),
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        attackVariant: variant,
        showWeaponTrail:
          inAtk && t >= atk.windup * 0.72 && t <= atk.windup + atk.active + 0.1,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: atk.windup / cycle,
        activeRatio: (atk.windup + atk.active) / cycle,
        activeInputs: inAtk && t < atk.windup + atk.active ? [dirTok, 'heavy'] : [],
      };
    }

    case 'dynamic_cancel_sweep': {
      // Fwd+Light -> Down+Fwd+Kick (Handstand Windmill Sweep) -> Down+Heavy
      const s1 = 0.28;
      const s2 = 0.44;
      const s3 = 0.48;
      const cycle = s1 + s2 + s3 + 0.55;
      const t = elapsed % cycle;
      if (t < s1) {
        return {
          x: baseX - 24 + (t / s1) * 24,
          y: floorY,
          action: 'attack_light',
          actionTime: t,
          actionDuration: s1,
          comboStep: 1,
          attackVariant: 'forward',
          isAttackGlow: t >= 0.08 && t <= 0.22,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: t >= 0.06,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: t < 0.2 ? ['fwd', 'light'] : [],
          phaseTag: 'hit1',
        };
      }
      if (t < s1 + s2) {
        const lt = t - s1;
        return {
          x: baseX + (lt / s2) * 30,
          y: floorY,
          action: 'kick_handstand_sweep',
          actionTime: lt,
          actionDuration: s2,
          comboStep: 1,
          isAttackGlow: lt >= 0.1 && lt <= 0.34,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: lt >= 0.08 && lt <= 0.36,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: lt < 0.24 ? ['down', 'kick'] : [],
          phaseTag: 'hit2',
        };
      }
      if (t < s1 + s2 + s3) {
        const lt = t - s1 - s2;
        return {
          x: baseX + 30 + (lt / s3) * 14,
          y: floorY,
          action: 'attack_heavy',
          actionTime: lt,
          actionDuration: s3,
          comboStep: 1,
          attackVariant: 'down',
          isAttackGlow: lt >= 0.16 && lt <= 0.36,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: lt >= 0.14 && lt <= 0.4,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: lt < 0.26 ? ['down', 'heavy'] : [],
          phaseTag: 'hit3',
        };
      }
      return {
        x: baseX - 24,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
        activeInputs: [],
      };
    }

    case 'dynamic_cancel_launcher': {
      // Light -> Up+Heavy (Launcher) -> Jump Cancel -> Air Kick
      const s1 = 0.24;
      const s2 = 0.42;
      const s3 = 0.2;
      const s4 = 0.38;
      const cycle = s1 + s2 + s3 + s4 + 0.56;
      const t = elapsed % cycle;
      if (t < s1) {
        return {
          x: baseX - 18,
          y: floorY,
          action: 'attack_light',
          actionTime: t,
          actionDuration: s1,
          comboStep: 1,
          isAttackGlow: t >= 0.08 && t <= 0.2,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: t >= 0.06,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: t < 0.18 ? ['light'] : [],
          phaseTag: 'hit1',
        };
      }
      if (t < s1 + s2) {
        const lt = t - s1;
        return {
          x: baseX - 10 + (lt / s2) * 14,
          y: floorY,
          action: 'attack_heavy',
          actionTime: lt,
          actionDuration: s2,
          comboStep: 1,
          attackVariant: 'up',
          isAttackGlow: lt >= 0.14 && lt <= 0.34,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: lt >= 0.12 && lt <= 0.36,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: lt < 0.22 ? ['up', 'heavy'] : [],
          phaseTag: 'hit2',
        };
      }
      if (t < s1 + s2 + s3) {
        const lt = t - s1 - s2;
        const p = lt / s3;
        return {
          x: baseX + 4 + p * 18,
          y: floorY - p * 74,
          action: 'jump',
          actionTime: lt,
          actionDuration: s3,
          comboStep: 1,
          isAttackGlow: false,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: ['up'],
          phaseTag: 'jump',
        };
      }
      if (t < s1 + s2 + s3 + s4) {
        const lt = t - s1 - s2 - s3;
        const p = lt / s4;
        return {
          x: baseX + 22 + p * 26,
          y: floorY - Math.max(0, (1 - p) * 74),
          action: 'kick_jump',
          actionTime: lt,
          actionDuration: s4,
          comboStep: 1,
          isAttackGlow: lt >= 0.06 && lt <= 0.24,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: lt >= 0.05 && lt <= 0.28,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: lt < 0.2 ? ['kick'] : [],
          phaseTag: 'hit3',
        };
      }
      return {
        x: baseX - 18,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
        activeInputs: [],
      };
    }

    case 'grapple_tech': {
      const cycle = 1.45;
      const t = elapsed % cycle;
      const inClinch = t >= 0.24 && t < 0.48;
      const pushT = t >= 0.48 ? Math.min(1, (t - 0.48) / 0.35) : 0;
      const pushX = pushT > 0 ? Math.sin(pushT * Math.PI * 0.5) * -42 : 0;
      return {
        x: baseX + 10 + pushX,
        y: floorY,
        action: inClinch ? 'attack_grapple' : t >= 0.48 && t < 0.78 ? 'block' : 'idle',
        actionTime: inClinch ? t - 0.24 : 0,
        actionDuration: 0.3,
        comboStep: 1,
        grappleDir: 'forward',
        grapplePhase: inClinch ? 'hold' : 'none',
        isAttackGlow: t >= 0.44 && t <= 0.62,
        isBlock: t >= 0.48 && t < 0.78,
        isEnergized: t >= 0.44 && t <= 0.64,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0.24 / cycle,
        activeRatio: 0.48 / cycle,
        activeInputs: t >= 0.36 && t <= 0.6 ? ['grapple'] : [],
      };
    }

    case 'crouch_block': {
      const cycle = 1.25;
      const t = elapsed % cycle;
      const blocking = t >= 0.2 && t <= 0.88;
      const recoil = t >= 0.44 && t <= 0.62 ? -8 * Math.sin(((t - 0.44) / 0.18) * Math.PI) : 0;
      return {
        x: baseX + recoil,
        y: floorY,
        action: blocking ? 'crouch' : 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: blocking,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0.2 / cycle,
        activeRatio: 0.88 / cycle,
        activeInputs: blocking ? ['down'] : [],
      };
    }

    case 'wakeup_stand': {
      const cycle = 1.55;
      const t = elapsed % cycle;
      if (t < 0.26) {
        return {
          x: baseX - 10,
          y: floorY - Math.sin((t / 0.26) * Math.PI) * 20,
          action: 'knockdown',
          actionTime: t,
          actionDuration: 0.26,
          comboStep: 1,
          knockdownPhase: 'trip',
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: [],
        };
      }
      if (t < 0.72) {
        return {
          x: baseX - 18,
          y: floorY,
          action: 'knockdown',
          actionTime: t - 0.26,
          actionDuration: 0.46,
          comboStep: 1,
          knockdownPhase: 'down',
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: [],
        };
      }
      if (t < 1.08) {
        return {
          x: baseX - 18,
          y: floorY,
          action: 'knockdown',
          actionTime: t - 0.72,
          actionDuration: 0.36,
          comboStep: 1,
          knockdownPhase: 'getup',
          isAttackGlow: false,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: [],
        };
      }
      return {
        x: baseX - 18,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
        activeInputs: [],
      };
    }

    case 'wakeup_roll': {
      const cycle = 1.65;
      const t = elapsed % cycle;
      if (t < 0.24) {
        return {
          x: baseX - 12,
          y: floorY - Math.sin((t / 0.24) * Math.PI) * 18,
          action: 'knockdown',
          actionTime: t,
          actionDuration: 0.24,
          comboStep: 1,
          knockdownPhase: 'trip',
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: [],
        };
      }
      if (t < 0.62) {
        return {
          x: baseX - 18,
          y: floorY,
          action: 'knockdown',
          actionTime: t - 0.24,
          actionDuration: 0.38,
          comboStep: 1,
          knockdownPhase: 'down',
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: t > 0.48 ? ['fwd'] : [],
        };
      }
      if (t < 1.08) {
        const lt = t - 0.62;
        const p = lt / 0.46;
        return {
          x: baseX - 18 + p * 118,
          y: floorY,
          action: 'wakeup_roll',
          actionTime: lt,
          actionDuration: 0.46,
          comboStep: 1,
          knockdownRollDir: 1,
          isAttackGlow: false,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: ['fwd'],
        };
      }
      return {
        x: baseX + 100,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
        activeInputs: [],
      };
    }

    case 'wakeup_kick': {
      const cycle = 1.65;
      const t = elapsed % cycle;
      if (t < 0.24) {
        return {
          x: baseX - 10,
          y: floorY - Math.sin((t / 0.24) * Math.PI) * 18,
          action: 'knockdown',
          actionTime: t,
          actionDuration: 0.24,
          comboStep: 1,
          knockdownPhase: 'trip',
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: [],
        };
      }
      if (t < 0.62) {
        return {
          x: baseX - 16,
          y: floorY,
          action: 'knockdown',
          actionTime: t - 0.24,
          actionDuration: 0.38,
          comboStep: 1,
          knockdownPhase: 'down',
          isAttackGlow: false,
          isBlock: false,
          isEnergized: false,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: false,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: t > 0.5 ? ['kick'] : [],
        };
      }
      if (t < 1.1) {
        const lt = t - 0.62;
        const active = lt >= 0.1 && lt <= 0.3;
        return {
          x: baseX - 16 + (active ? 14 : 0),
          y: floorY,
          action: 'wakeup_kick',
          actionTime: lt,
          actionDuration: 0.48,
          comboStep: 1,
          isAttackGlow: active,
          isBlock: false,
          isEnergized: true,
          isDisarmed: false,
          isIronWillFlash: false,
          showWeaponTrail: false,
          showKickTrail: lt >= 0.08 && lt <= 0.34,
          loopProgress: t / cycle,
          windupRatio: 0,
          activeRatio: 1,
          activeInputs: lt < 0.24 ? ['kick'] : [],
        };
      }
      return {
        x: baseX - 12,
        y: floorY,
        action: 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: false,
        isBlock: false,
        isEnergized: false,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0,
        activeRatio: 1,
        activeInputs: [],
      };
    }
  }
}

export interface PreviewDummyState {
  style: ElementStyle;
  x: number;
  y: number;
  action: FighterAction;
  actionTime: number;
  actionDuration: number;
  isBlock?: boolean;
  isAttackGlow?: boolean;
  isHitFlash?: boolean;
  attackVariant?: AttackVariant;
  grappleDir?: GrappleDir;
  grapplePhase?: GrapplePhase;
  knockdownPhase?: 'none' | 'trip' | 'down' | 'getup';
  impact?: {
    x: number;
    y: number;
    color: string;
    ring?: boolean;
    label?: string;
  };
  droppedWeapon?: {
    x: number;
    y: number;
    angle: number;
  };
  chilled?: boolean;
}

function getPreviewKeyStripTokens(
  previewId: MovePreviewId,
  style: ElementStyle = 'fire',
): PreviewInputToken[] {
  switch (previewId) {
    case 'signature_combo': {
      switch (style) {
        case 'fire':
          return ['light', 'fwd', 'heavy'];
        case 'earth':
          return ['fwd', 'light', 'down', 'heavy'];
        case 'water':
          return ['fwd', 'kick', 'heavy'];
        case 'wind':
          return ['light', 'kick', 'fwd', 'heavy'];
        case 'lightning':
          return ['light', 'kick', 'up', 'heavy'];
        case 'ice':
          return ['fwd', 'light', 'down', 'kick', 'heavy'];
        case 'light':
          return ['light', 'fwd', 'kick'];
        case 'void':
          return ['kick', 'light', 'heavy', 'skill'];
      }
    }
    case 'light':
    case 'combo3':
    case 'disarmed':
    case 'enchant_overcharge':
      return ['light'];
    case 'light_forward':
      return ['fwd', 'light'];
    case 'light_up':
    case 'light_air':
      return ['up', 'light'];
    case 'light_down':
      return ['down', 'light'];
    case 'dir_lights':
      return ['fwd', 'up', 'down', 'light'];
    case 'heavy':
    case 'enchant_lifesteal':
    case 'enchant_iron_will':
    case 'enchant_keen_edge':
      return ['heavy'];
    case 'heavy_forward':
      return ['fwd', 'heavy'];
    case 'heavy_up':
    case 'heavy_air':
      return ['up', 'heavy'];
    case 'heavy_down':
      return ['down', 'heavy'];
    case 'dir_heavies':
      return ['fwd', 'up', 'down', 'heavy'];
    case 'throw':
      return ['throw'];
    case 'skill':
    case 'enchant_elemental_conduit':
      return ['skill'];
    case 'skill_1':
      return ['skill1'];
    case 'skill_2':
      return ['skill2'];
    case 'skill_3':
      return ['skill3'];
    case 'surge':
      return ['surge'];
    case 'kick_stand':
    case 'kick_chain':
    case 'wakeup_kick':
      return ['kick'];
    case 'kick_knee':
      return ['fwd', 'kick'];
    case 'kick_back_heel':
      return ['back', 'kick'];
    case 'kick_sweep':
    case 'kick_handstand_sweep':
      return ['down', 'kick'];
    case 'kick_jump':
    case 'kick_wall_jump':
      return ['up', 'kick'];
    case 'kick_backflip':
      return ['back', 'kick'];
    case 'dynamic_cancel':
      return ['light', 'fwd', 'kick', 'heavy'];
    case 'dynamic_cancel_sweep':
      return ['fwd', 'light', 'down', 'kick', 'heavy'];
    case 'dynamic_cancel_launcher':
      return ['light', 'up', 'heavy', 'kick'];
    case 'grapple_forward':
    case 'grapple_tech':
      return ['grapple'];
    case 'grapple_back':
      return ['back', 'grapple'];
    case 'block':
      return [];
    case 'crouch_block':
      return ['down'];
    case 'dash':
    case 'wakeup_roll':
      return ['fwd'];
    case 'dodge':
      return ['dodge'];
    case 'crouch':
      return ['down'];
    case 'wakeup':
      return ['fwd', 'kick'];
    case 'wakeup_stand':
      return [];
    case 'clash':
      return ['light'];
  }
}

function getActivePreviewInputs(
  previewId: MovePreviewId,
  m: PreviewMotionState,
): PreviewInputToken[] {
  if (m.activeInputs) return m.activeInputs;
  const active = m.action !== 'idle';
  if (!active) return [];
  switch (previewId) {
    case 'light':
    case 'combo3':
    case 'clash':
    case 'enchant_overcharge':
      return m.actionTime < 0.16 ? ['light'] : [];
    case 'heavy':
    case 'enchant_lifesteal':
    case 'enchant_iron_will':
    case 'enchant_keen_edge':
      return m.actionTime < 0.22 ? ['heavy'] : [];
    case 'dir_lights': {
      const d: PreviewInputToken =
        m.attackVariant === 'down'
          ? 'down'
          : m.attackVariant === 'up' || m.attackVariant === 'air'
            ? 'up'
            : 'fwd';
      return m.actionTime < 0.18 ? [d, 'light'] : [];
    }
    case 'dir_heavies': {
      const d: PreviewInputToken =
        m.attackVariant === 'down'
          ? 'down'
          : m.attackVariant === 'up' || m.attackVariant === 'air'
            ? 'up'
            : 'fwd';
      return m.actionTime < 0.24 ? [d, 'heavy'] : [];
    }
    case 'throw':
      return m.actionTime < 0.18 ? ['throw'] : [];
    case 'skill':
    case 'enchant_elemental_conduit':
      return m.actionTime < 0.22 ? ['skill'] : [];
    case 'skill_1':
      return m.actionTime < 0.22 ? ['skill1'] : [];
    case 'skill_2':
      return m.actionTime < 0.22 ? ['skill2'] : [];
    case 'skill_3':
      return m.actionTime < 0.22 ? ['skill3'] : [];
    case 'kick_stand':
    case 'kick_chain':
      return m.actionTime < 0.16 ? ['kick'] : [];
    case 'kick_knee':
      return m.actionTime < 0.18 ? ['fwd', 'kick'] : [];
    case 'kick_back_heel':
      return m.actionTime < 0.2 ? ['back', 'kick'] : [];
    case 'kick_sweep':
      return m.actionTime < 0.2 ? ['down', 'kick'] : [];
    case 'kick_handstand_sweep':
      return m.actionTime < 0.24 ? ['down', 'kick'] : [];
    case 'kick_jump':
      return m.actionTime < 0.2 ? ['up', 'kick'] : [];
    case 'kick_backflip':
      return m.actionTime < 0.22 ? ['back', 'kick'] : [];
    case 'dynamic_cancel':
      if (m.action === 'attack_light') return ['light'];
      if (m.action === 'kick_knee') return ['fwd', 'kick'];
      if (m.action === 'attack_heavy') return ['heavy'];
      return [];
    case 'grapple_forward':
      return m.actionTime < 0.2 ? ['grapple'] : [];
    case 'grapple_back':
      return m.actionTime < 0.2 ? ['back', 'grapple'] : [];
    case 'block':
      return [];
    case 'dash':
      return m.action === 'dash' ? ['fwd'] : [];
    case 'dodge':
      return m.action === 'dodge' ? ['dodge'] : [];
    case 'crouch':
      return m.action === 'crouch' ? ['down'] : [];
    case 'disarmed':
      return m.action === 'attack_light' || m.action === 'attack_heavy'
        ? ['light']
        : [];
    case 'wakeup':
      if (m.action === 'wakeup_roll') return ['fwd'];
      if (m.action === 'wakeup_kick') return ['kick'];
      return [];
    default:
      return [];
  }
}

function drawPreviewKeycapStrip(
  ctx: CanvasRenderingContext2D,
  tokens: PreviewInputToken[],
  activeTokens: PreviewInputToken[],
  labels: MovePreviewKeyLabels,
  tone: 'amber' | 'cyan',
) {
  if (tokens.length === 0) return;
  const activeSet = new Set(activeTokens);
  const accentBg =
    tone === 'cyan' ? 'rgba(34, 211, 238, 0.28)' : 'rgba(245, 158, 11, 0.28)';
  const accentBorder = tone === 'cyan' ? '#22d3ee' : '#f59e0b';
  const accentText = tone === 'cyan' ? '#ecfeff' : '#fef3c7';

  ctx.save();
  ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  let cursorX = 10;
  const topY = 10;
  const pillH = 20;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const text = labels[tok] ?? tok.toUpperCase();
    const isPressed = activeSet.has(tok);
    const pillW = Math.max(22, Math.ceil(ctx.measureText(text).width) + 12);
    const r = 5;

    ctx.fillStyle = isPressed ? accentBg : 'rgba(12, 9, 14, 0.84)';
    ctx.strokeStyle = isPressed ? accentBorder : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = isPressed ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(cursorX + r, topY);
    ctx.lineTo(cursorX + pillW - r, topY);
    ctx.quadraticCurveTo(cursorX + pillW, topY, cursorX + pillW, topY + r);
    ctx.lineTo(cursorX + pillW, topY + pillH - r);
    ctx.quadraticCurveTo(cursorX + pillW, topY + pillH, cursorX + pillW - r, topY + pillH);
    ctx.lineTo(cursorX + r, topY + pillH);
    ctx.quadraticCurveTo(cursorX, topY + pillH, cursorX, topY + pillH - r);
    ctx.lineTo(cursorX, topY + r);
    ctx.quadraticCurveTo(cursorX, topY, cursorX + r, topY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isPressed ? accentText : 'rgba(226, 232, 240, 0.58)';
    ctx.fillText(text, cursorX + pillW * 0.5, topY + pillH * 0.5 + 0.5);

    cursorX += pillW + 4;
  }
  ctx.restore();
}

const PREVIEW_TOUCH_BTN_META: Record<
  Exclude<PreviewInputToken, 'fwd' | 'back' | 'up' | 'down'>,
  {label: string; border: string; fill: string; text: string}
> = {
  light: {
    label: 'LIGHT',
    border: '#fcd34d',
    fill: 'rgba(251, 191, 36, 0.36)',
    text: '#fef3c7',
  },
  heavy: {
    label: 'HEAVY',
    border: '#fb923c',
    fill: 'rgba(249, 115, 22, 0.38)',
    text: '#ffedd5',
  },
  kick: {
    label: 'KICK',
    border: '#fb7185',
    fill: 'rgba(244, 63, 94, 0.36)',
    text: '#ffe4e6',
  },
  grapple: {
    label: 'THROW',
    border: '#e879f9',
    fill: 'rgba(217, 70, 239, 0.36)',
    text: '#fae8ff',
  },
  dodge: {
    label: 'DODGE',
    border: '#34d399',
    fill: 'rgba(16, 185, 129, 0.4)',
    text: '#d1fae5',
  },
  throw: {
    label: 'WEAPON',
    border: '#22d3ee',
    fill: 'rgba(6, 182, 212, 0.36)',
    text: '#cffafe',
  },
  skill: {
    label: 'SKILL',
    border: '#fde68a',
    fill: 'rgba(245, 158, 11, 0.4)',
    text: '#fffbeb',
  },
  skill1: {
    label: 'SKILL 1',
    border: '#38bdf8',
    fill: 'rgba(14, 165, 233, 0.38)',
    text: '#e0f2fe',
  },
  skill2: {
    label: 'SKILL 2',
    border: '#fbbf24',
    fill: 'rgba(245, 158, 11, 0.4)',
    text: '#fef3c7',
  },
  skill3: {
    label: 'SKILL 3',
    border: '#f472b6',
    fill: 'rgba(236, 72, 153, 0.4)',
    text: '#fce7f3',
  },
  surge: {
    label: 'SURGE',
    border: '#c4b5fd',
    fill: 'rgba(139, 92, 246, 0.42)',
    text: '#ede9fe',
  },
};

function drawPreviewTouchStrip(
  ctx: CanvasRenderingContext2D,
  tokens: PreviewInputToken[],
  activeTokens: PreviewInputToken[],
) {
  if (tokens.length === 0) return;
  const activeSet = new Set(activeTokens);
  const hasDir = tokens.some(
    (t) => t === 'fwd' || t === 'back' || t === 'up' || t === 'down',
  );
  const actionTokens = tokens.filter(
    (t): t is Exclude<PreviewInputToken, 'fwd' | 'back' | 'up' | 'down'> =>
      t !== 'fwd' && t !== 'back' && t !== 'up' && t !== 'down',
  );

  ctx.save();
  let cursorX = 10;
  const centerY = 23;

  // Mini Virtual D-Pad matching left-hand TouchControls
  if (hasDir) {
    const padR = 14;
    const cx = cursorX + padR;
    const upOn = activeSet.has('up');
    const downOn = activeSet.has('down');
    const backOn = activeSet.has('back');
    const fwdOn = activeSet.has('fwd');
    const anyOn = upOn || downOn || backOn || fwdOn;

    ctx.fillStyle = 'rgba(14, 17, 24, 0.88)';
    ctx.strokeStyle = anyOn
      ? 'rgba(251, 191, 36, 0.88)'
      : 'rgba(253, 230, 138, 0.3)';
    ctx.lineWidth = anyOn ? 1.6 : 1;
    ctx.beginPath();
    ctx.arc(cx, centerY, padR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Directional indicator chevrons
    const drawArrow = (dx: number, dy: number, active: boolean, shown: boolean) => {
      if (!shown && !active) return;
      const tipX = cx + dx * 10.5;
      const tipY = centerY + dy * 10.5;
      const baseX = cx + dx * 6.2;
      const baseY = centerY + dy * 6.2;
      const px = -dy * 3.1;
      const py = dx * 3.1;
      ctx.fillStyle = active ? '#fbbf24' : 'rgba(254, 243, 199, 0.34)';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(baseX + px, baseY + py);
      ctx.lineTo(baseX - px, baseY - py);
      ctx.closePath();
      ctx.fill();
    };

    const tokenSet = new Set(tokens);
    drawArrow(0, -1, upOn, tokenSet.has('up'));
    drawArrow(0, 1, downOn, tokenSet.has('down'));
    drawArrow(-1, 0, backOn, tokenSet.has('back'));
    drawArrow(1, 0, fwdOn, tokenSet.has('fwd'));

    // Live thumb nub shifted toward active direction
    const nubDx = (fwdOn ? 1 : 0) - (backOn ? 1 : 0);
    const nubDy = (downOn ? 1 : 0) - (upOn ? 1 : 0);
    const len = Math.hypot(nubDx, nubDy) || 1;
    const nubX = cx + (nubDx / len) * (anyOn ? 4.2 : 0);
    const nubY = centerY + (nubDy / len) * (anyOn ? 4.2 : 0);
    ctx.fillStyle = anyOn
      ? 'rgba(251, 191, 36, 0.9)'
      : 'rgba(251, 191, 36, 0.25)';
    ctx.beginPath();
    ctx.arc(nubX, nubY, anyOn ? 3.8 : 2.8, 0, Math.PI * 2);
    ctx.fill();

    cursorX += padR * 2 + 6;
  }

  // Mini Virtual Action Button Pills/Circles matching right-hand TouchControls
  ctx.font = '800 8.5px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const seenActions = new Set<string>();
  for (let i = 0; i < actionTokens.length; i++) {
    const tok = actionTokens[i];
    if (seenActions.has(tok)) continue;
    seenActions.add(tok);
    const meta = PREVIEW_TOUCH_BTN_META[tok];
    const isPressed = activeSet.has(tok);
    const pillH = 22;
    const pillW = Math.max(36, Math.ceil(ctx.measureText(meta.label).width) + 12);
    const topY = centerY - pillH * 0.5;
    const r = pillH * 0.5;

    ctx.fillStyle = isPressed ? meta.fill : 'rgba(13, 8, 11, 0.84)';
    ctx.strokeStyle = isPressed ? meta.border : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = isPressed ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(cursorX + r, topY);
    ctx.lineTo(cursorX + pillW - r, topY);
    ctx.arc(cursorX + pillW - r, centerY, r, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.lineTo(cursorX + r, topY + pillH);
    ctx.arc(cursorX + r, centerY, r, Math.PI * 0.5, Math.PI * 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isPressed ? meta.text : 'rgba(245, 239, 230, 0.55)';
    ctx.fillText(meta.label, cursorX + pillW * 0.5, centerY + 0.5);

    cursorX += pillW + 5;
  }

  ctx.restore();
}

function drawPreviewImpactSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  elapsed: number,
  ring?: boolean,
  label?: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = ring ? 2.6 : 2.1;
  if (ring) {
    const r = 14 + ((elapsed * 90) % 16);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 + elapsed * 3.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * 5, y + Math.sin(ang) * 5);
    ctx.lineTo(x + Math.cos(ang) * (ring ? 24 : 18), y + Math.sin(ang) * (ring ? 24 : 18));
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fill();

  if (label) {
    ctx.font = '900 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#09060b';
    ctx.fillText(label, x + 1, y - 23);
    ctx.fillStyle = color;
    ctx.fillText(label, x, y - 24);
  }
  ctx.restore();
}

function drawPreviewHitboxes(
  ctx: CanvasRenderingContext2D,
  pose: WorldPose,
  m: {
    x: number;
    y: number;
    action: FighterAction;
    isAttackGlow?: boolean;
    knockdownPhase?: string;
    showKickTrail?: boolean;
    showWeaponTrail?: boolean;
  },
  isDummy: boolean,
) {
  ctx.save();
  const isLow =
    m.action === 'crouch' ||
    m.action === 'kick_sweep' ||
    m.action === 'kick_handstand_sweep' ||
    m.action === 'wakeup_roll';
  const isDown = m.action === 'knockdown' && m.knockdownPhase === 'down';

  // Blue body hurtbox
  const bw = isDown ? 86 : 44;
  const bh = isDown ? 26 : isLow ? 78 : 114;
  const bx = m.x - bw * 0.5;
  const by = m.y - bh;
  ctx.fillStyle = isDummy ? 'rgba(56, 189, 248, 0.16)' : 'rgba(59, 130, 246, 0.2)';
  ctx.strokeStyle = isDummy ? 'rgba(125, 211, 252, 0.85)' : 'rgba(96, 165, 250, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeRect(bx, by, bw, bh);

  // Yellow head-hit zone
  if (!isDown) {
    const hs = 28;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = 1.4;
    ctx.fillRect(pose.head.x - hs * 0.5, pose.head.y - hs * 0.5, hs, hs);
    ctx.strokeRect(pose.head.x - hs * 0.5, pose.head.y - hs * 0.5, hs, hs);
  }

  // Red active attack hitbox
  const isAttacking =
    m.isAttackGlow &&
    m.action !== 'idle' &&
    m.action !== 'block' &&
    m.action !== 'hitstun' &&
    m.action !== 'knockdown';
  if (isAttacking) {
    const isKick =
      m.action.startsWith('kick_') || m.action === 'wakeup_kick' || m.showKickTrail;
    const tip = isKick ? pose.frontFoot : pose.weaponTip;
    const origin = isKick ? pose.frontKnee : pose.frontHand;
    const minX = Math.min(origin.x, tip.x) - 10;
    const maxX = Math.max(origin.x, tip.x) + 10;
    const minY = Math.min(origin.y, tip.y) - 10;
    const maxY = Math.max(origin.y, tip.y) + 10;
    ctx.fillStyle = 'rgba(239, 68, 68, 0.3)';
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 1.6;
    ctx.fillRect(minX, minY, Math.max(24, maxX - minX), Math.max(20, maxY - minY));
    ctx.strokeRect(minX, minY, Math.max(24, maxX - minX), Math.max(20, maxY - minY));
  }
  ctx.restore();
}

export function computePreviewDummy(
  style: ElementStyle,
  previewId: MovePreviewId,
  elapsed: number,
  baseX: number,
  floorY: number,
  width: number,
  m: PreviewMotionState,
): PreviewDummyState | null {
  const dummyStyle: ElementStyle = style === 'water' ? 'earth' : 'water';
  const dummyBaseX = Math.min(width - 66, baseX + 108);
  const spec = FIGHTER_SPECS[style];

  // Weapon clash (mirrored simultaneous strike)
  if (previewId === 'clash') {
    const p2X = width * 0.62 + (baseX - 42 - m.x);
    return {
      style: dummyStyle,
      x: p2X,
      y: floorY,
      action: m.action,
      actionTime: m.actionTime,
      actionDuration: m.actionDuration,
      isAttackGlow: m.isAttackGlow,
      impact: m.isAttackGlow
        ? {x: (m.x + p2X) * 0.5, y: floorY - 92, color: '#fef08a', ring: true, label: 'CLASH!'}
        : undefined,
    };
  }

  // Forward / Back Grapple Throws
  if (previewId === 'grapple_forward' || previewId === 'grapple_back') {
    const dir: GrappleDir = previewId === 'grapple_back' ? 'back' : 'forward';
    const clinchX = m.x + 48;
    const targetX = dir === 'forward' ? m.x + 104 : Math.max(44, m.x - 98);
    let p2X = m.x + 54;
    let p2Y = floorY;
    let p2Action: FighterAction = 'idle';
    let p2Time = 0;
    let p2Phase: GrapplePhase = 'none';
    if (m.action === 'attack_grapple') {
      p2Action = 'thrown';
      p2Time = m.actionTime;
      p2Phase = m.grapplePhase ?? 'hold';
      if (p2Phase === 'toss') {
        const tossP = Math.min(
          1,
          Math.max(
            0,
            (m.actionTime - GRAPPLE_SPECS.techWindow) / GRAPPLE_SPECS.tossDuration,
          ),
        );
        const easeP = 1 - Math.pow(1 - tossP, 1.45);
        p2X = clinchX + (targetX - clinchX) * easeP;
        p2Y = floorY - Math.sin(tossP * Math.PI) * 86;
      } else if (p2Phase === 'hold') {
        p2X = clinchX;
      } else {
        p2X = targetX;
      }
    }
    const slammed =
      m.action === 'attack_grapple' &&
      m.actionTime >= GRAPPLE_SPECS.techWindow + GRAPPLE_SPECS.tossDuration;
    return {
      style: dummyStyle,
      x: p2X,
      y: p2Y,
      action: p2Action,
      actionTime: p2Time,
      actionDuration: GRAPPLE_SPECS.totalDuration,
      isBlock: m.action === 'idle',
      grappleDir: dir,
      grapplePhase: p2Phase,
      impact: slammed
        ? {x: targetX, y: floorY - 12, color: spec.accentSecondary, ring: true, label: 'SLAM!'}
        : undefined,
    };
  }

  // Throw Tech Escape
  if (previewId === 'grapple_tech') {
    const cycle = 1.45;
    const t = elapsed % cycle;
    const pushT = t >= 0.48 ? Math.min(1, (t - 0.48) / 0.35) : 0;
    const p2X = baseX + 58 + Math.sin(pushT * Math.PI * 0.5) * 44;
    return {
      style: dummyStyle,
      x: p2X,
      y: floorY,
      action: t >= 0.24 && t < 0.48 ? 'attack_grapple' : t >= 0.48 && t < 0.78 ? 'block' : 'idle',
      actionTime: t >= 0.24 ? t - 0.24 : 0,
      actionDuration: 0.3,
      grappleDir: 'forward',
      grapplePhase: t >= 0.24 && t < 0.48 ? 'hold' : 'none',
      isBlock: t >= 0.48 && t < 0.78,
      impact:
        t >= 0.45 && t <= 0.68
          ? {x: (m.x + p2X) * 0.5, y: floorY - 88, color: '#38bdf8', ring: true, label: 'THROW TECH!'}
          : undefined,
    };
  }

  // Standing Guard (dummy attacks high/mid)
  if (previewId === 'block') {
    const cycle = 1.25;
    const t = elapsed % cycle;
    const inAtk = t >= 0.16 && t <= 0.72;
    const hit = t >= 0.38 && t <= 0.54;
    return {
      style: dummyStyle,
      x: baseX + 86 - (inAtk ? 12 : 0),
      y: floorY,
      action: inAtk ? 'attack_light' : 'idle',
      actionTime: inAtk ? t - 0.16 : 0,
      actionDuration: 0.56,
      isAttackGlow: hit,
      impact: hit
        ? {x: m.x + 26, y: floorY - 92, color: '#60a5fa', ring: true, label: 'GUARD'}
        : undefined,
    };
  }

  // Crouch Guard (dummy attacks with Low Sweep)
  if (previewId === 'crouch_block') {
    const cycle = 1.25;
    const t = elapsed % cycle;
    const inAtk = t >= 0.22 && t <= 0.78;
    const hit = t >= 0.42 && t <= 0.58;
    return {
      style: dummyStyle,
      x: baseX + 82 - (inAtk ? 10 : 0),
      y: floorY,
      action: inAtk ? 'kick_sweep' : 'idle',
      actionTime: inAtk ? t - 0.22 : 0,
      actionDuration: 0.56,
      isAttackGlow: hit,
      impact: hit
        ? {x: m.x + 24, y: floorY - 26, color: '#38bdf8', ring: true, label: 'LOW GUARD'}
        : undefined,
    };
  }

  // Infinite Horizontal Dash (solid footwork burst, stops in front of rival)
  if (previewId === 'dash') {
    const p2X = baseX + 86;
    return {
      style: dummyStyle,
      x: p2X,
      y: floorY,
      action: 'idle',
      actionTime: 0,
      actionDuration: 0,
      isBlock: true,
      impact:
        m.action === 'dash' && m.actionTime < 0.14
          ? {x: m.x - 16, y: floorY - 10, color: '#d6cfc4', label: 'FOOTWORK'}
          : undefined,
    };
  }

  // Ducking & Dodge (dummy swings and whiffs)
  if (previewId === 'crouch' || previewId === 'dodge') {
    const cycle = 1.2;
    const t = elapsed % cycle;
    const inAtk = t >= 0.2 && t <= 0.72;
    const active = t >= 0.38 && t <= 0.54;
    return {
      style: dummyStyle,
      x: baseX + 92,
      y: floorY,
      action: inAtk ? 'attack_light' : 'idle',
      actionTime: inAtk ? t - 0.2 : 0,
      actionDuration: 0.52,
      isAttackGlow: active,
      impact:
        active && (m.action === 'crouch' || m.action === 'dodge')
          ? {
              x: m.x + 12,
              y: previewId === 'crouch' ? floorY - 142 : floorY - 88,
              color: '#34d399',
              label: previewId === 'crouch' ? 'DUCKED!' : 'EVADE!',
            }
          : undefined,
    };
  }

  // Disarmed (weapon pops spinning out on loop start, dummy takes punches)
  if (previewId === 'disarmed') {
    const p = m.loopProgress;
    const hit = m.isAttackGlow;
    const dropT = Math.min(1, p / 0.36);
    const showDrop = p < 0.36;
    return {
      style: dummyStyle,
      x: dummyBaseX - 18 + (hit ? 10 : 0),
      y: floorY,
      action: hit ? 'hitstun' : 'idle',
      actionTime: hit ? 0.08 : 0,
      actionDuration: 0.24,
      isHitFlash: hit,
      droppedWeapon: showDrop
        ? {
            x: baseX - 16 - dropT * 46,
            y: floorY - 76 - Math.sin(dropT * Math.PI) * 52 + dropT * 62,
            angle: dropT * Math.PI * 3.5,
          }
        : undefined,
      impact: showDrop && dropT < 0.45
        ? {x: baseX - 12, y: floorY - 96, color: '#fb7185', ring: true, label: 'DISARM!'}
        : hit
          ? {x: dummyBaseX - 30, y: floorY - 92, color: spec.accentSecondary}
          : undefined,
    };
  }

  // Signature Skills: attacking dummy triggers counter/shield for Fire, Ice, Earth!
  if (previewId === 'skill') {
    if (style === 'fire' || style === 'ice' || style === 'earth') {
      const cycle = 1.65;
      const t = elapsed % cycle;
      const dummySwings = t >= 0.22 && t < 0.62;
      const countered = t >= 0.62 && t < 1.18;
      const push = countered ? Math.sin(Math.min(1, (t - 0.62) / 0.32) * Math.PI * 0.5) * 48 : 0;
      const label =
        style === 'fire'
          ? 'COUNTER!'
          : style === 'ice'
            ? 'REFLECT!'
            : 'ARMOR!';
      const sparkColor =
        style === 'fire'
          ? '#fb923c'
          : style === 'ice'
            ? '#38bdf8'
            : '#facc15';
      return {
        style: dummyStyle,
        x: baseX + 84 - (dummySwings ? 14 : 0) + push,
        y: floorY,
        action: dummySwings ? 'attack_light' : countered ? 'hitstun' : 'idle',
        actionTime: dummySwings ? t - 0.22 : countered ? t - 0.62 : 0,
        actionDuration: 0.42,
        isAttackGlow: dummySwings && t >= 0.45,
        isHitFlash: t >= 0.6 && t <= 0.82,
        chilled: style === 'ice' && countered,
        impact:
          t >= 0.58 && t <= 0.86
            ? {x: baseX + 46, y: floorY - 92, color: sparkColor, ring: true, label}
            : undefined,
      };
    }
    const reacted = m.isAttackGlow || m.isSolarFlareFlash;
    return {
      style: dummyStyle,
      x: dummyBaseX + (reacted ? 22 : 0),
      y: floorY,
      action: reacted ? 'hitstun' : 'idle',
      actionTime: reacted ? 0.12 : 0,
      actionDuration: 0.32,
      isHitFlash: reacted,
      impact: reacted
        ? {
            x: dummyBaseX - 8,
            y: floorY - 94,
            color: spec.accentSecondary,
            ring: true,
            label: style === 'light' ? 'BLIND!' : undefined,
          }
        : undefined,
    };
  }

  // Elemental Surge (frozen during 0.95s Super-Freeze, then blasted back!)
  if (previewId === 'surge') {
    if (m.superFreezeProgress !== undefined) {
      return {
        style: dummyStyle,
        x: dummyBaseX + 10,
        y: floorY,
        action: 'block',
        actionTime: 0,
        actionDuration: 0,
        isBlock: true,
      };
    }
    const hitActive = m.action === 'surge' && m.actionTime >= spec.surge.windup;
    const hitP = hitActive
      ? Math.min(1, (m.actionTime - spec.surge.windup) / Math.max(0.24, spec.surge.active + 0.18))
      : 0;
    const isDown = hitP > 0.52;
    return {
      style: dummyStyle,
      x: dummyBaseX + 10 + hitP * 44,
      y: hitActive && !isDown ? floorY - Math.sin(hitP * 2 * Math.PI) * 28 : floorY,
      action: hitActive ? (isDown ? 'knockdown' : 'hitstun') : 'idle',
      actionTime: hitActive ? hitP * 0.45 : 0,
      actionDuration: 0.45,
      knockdownPhase: isDown ? 'down' : 'none',
      isHitFlash: hitActive && hitP < 0.45,
      chilled: style === 'ice' && hitActive,
      impact:
        hitActive && hitP >= 0.08 && hitP <= 0.55
          ? {
              x: dummyBaseX + 4 + hitP * 28,
              y: floorY - 82,
              color: spec.accentSecondary,
              ring: true,
              label: 'GUARD BREAK!',
            }
          : undefined,
    };
  }

  // Wakeups
  if (
    previewId === 'wakeup' ||
    previewId === 'wakeup_stand' ||
    previewId === 'wakeup_roll' ||
    previewId === 'wakeup_kick'
  ) {
    const kickHit = m.action === 'wakeup_kick' && m.isAttackGlow;
    return {
      style: dummyStyle,
      x: dummyBaseX - 24 + (kickHit ? 28 : 0),
      y: floorY,
      action: kickHit ? 'hitstun' : 'idle',
      actionTime: kickHit ? 0.1 : 0,
      actionDuration: 0.28,
      isHitFlash: kickHit,
      impact: kickHit
        ? {x: dummyBaseX - 30, y: floorY - 56, color: '#fbbf24', label: 'REVERSAL!'}
        : undefined,
    };
  }

  // Iron Will poise showcase (dummy pokes during windup and gets absorbed)
  if (previewId === 'enchant_iron_will') {
    const poke = m.isIronWillFlash && !m.isAttackGlow;
    const smashed = m.isAttackGlow;
    return {
      style: dummyStyle,
      x: dummyBaseX - 18 + (smashed ? 30 : poke ? -14 : 0),
      y: floorY,
      action: smashed ? 'hitstun' : poke ? 'attack_light' : 'idle',
      actionTime: 0.1,
      actionDuration: 0.28,
      isAttackGlow: poke,
      isHitFlash: smashed,
      impact: poke
        ? {x: m.x + 18, y: floorY - 88, color: '#94a3b8', ring: true, label: 'POISE!'}
        : smashed
          ? {x: dummyBaseX - 12, y: floorY - 92, color: '#facc15', ring: true, label: 'CRUSH!'}
          : undefined,
    };
  }

  // Up Heavy Launcher (high launch arc)
  if (previewId === 'heavy_up') {
    const lp = m.loopProgress;
    const launched = lp >= m.windupRatio && lp <= Math.min(0.92, m.activeRatio + 0.42);
    const arcP = launched
      ? (lp - m.windupRatio) / Math.max(0.15, Math.min(0.92, m.activeRatio + 0.42) - m.windupRatio)
      : 0;
    return {
      style: dummyStyle,
      x: dummyBaseX - 10 + arcP * 26,
      y: floorY - Math.sin(arcP * Math.PI) * 84,
      action: launched ? 'hitstun' : 'idle',
      actionTime: arcP * 0.4,
      actionDuration: 0.4,
      isHitFlash: m.isAttackGlow,
      impact: m.isAttackGlow
        ? {x: dummyBaseX - 16, y: floorY - 108, color: '#facc15', ring: true, label: 'LAUNCH!'}
        : undefined,
    };
  }

  // Hard Sweep Knockdowns
  if (
    previewId === 'kick_sweep' ||
    previewId === 'kick_handstand_sweep' ||
    previewId === 'heavy_down'
  ) {
    const lp = m.loopProgress;
    const tripped = lp >= m.windupRatio && lp <= 0.9;
    const tripP = tripped ? (lp - m.windupRatio) / Math.max(0.1, 0.9 - m.windupRatio) : 0;
    const phase: 'none' | 'trip' | 'down' | 'getup' = !tripped
      ? 'none'
      : tripP < 0.34
        ? 'trip'
        : tripP < 0.78
          ? 'down'
          : 'getup';
    return {
      style: dummyStyle,
      x: dummyBaseX - 12 + (tripped ? Math.min(1, tripP * 2) * 20 : 0),
      y: phase === 'trip' ? floorY - Math.sin((tripP / 0.34) * Math.PI) * 24 : floorY,
      action: tripped ? 'knockdown' : 'idle',
      actionTime: tripP * 0.45,
      actionDuration: 0.45,
      knockdownPhase: phase,
      isHitFlash: m.isAttackGlow,
      impact: m.isAttackGlow
        ? {x: dummyBaseX - 18, y: floorY - 22, color: '#f97316', ring: true, label: 'SWEEP!'}
        : undefined,
    };
  }

  // Knee Strike (Crumple Stagger)
  if (previewId === 'kick_knee') {
    const stunned = m.loopProgress >= m.windupRatio && m.loopProgress <= 0.84;
    return {
      style: dummyStyle,
      x: dummyBaseX - 28 + (stunned ? 6 : 0),
      y: floorY,
      action: stunned ? 'hitstun' : 'idle',
      actionTime: stunned ? 0.16 : 0,
      actionDuration: 0.36,
      isHitFlash: m.isAttackGlow,
      impact: m.isAttackGlow
        ? {x: dummyBaseX - 32, y: floorY - 76, color: '#fbbf24', label: 'CRUMPLE!'}
        : undefined,
    };
  }

  // Dynamic Cancel Launcher Juggle
  if (previewId === 'dynamic_cancel_launcher') {
    const phase = m.phaseTag;
    const inAir = phase === 'hit2' || phase === 'jump' || phase === 'hit3';
    const yOff =
      phase === 'hit2'
        ? -38
        : phase === 'jump'
          ? -78
          : phase === 'hit3'
            ? -48
            : 0;
    const xOff =
      phase === 'hit1' ? 4 : phase === 'hit2' ? 14 : phase === 'jump' ? 20 : phase === 'hit3' ? 38 : 0;
    return {
      style: dummyStyle,
      x: dummyBaseX - 20 + xOff,
      y: floorY + yOff,
      action: inAir || phase === 'hit1' ? 'hitstun' : 'idle',
      actionTime: 0.14,
      actionDuration: 0.34,
      isHitFlash: m.isAttackGlow,
      impact: m.isAttackGlow
        ? {
            x: dummyBaseX - 24 + xOff,
            y: floorY - 82 + yOff,
            color: phase === 'hit3' ? '#facc15' : spec.accentSecondary,
            ring: phase === 'hit3',
            label: phase === 'hit2' ? 'LAUNCH!' : phase === 'hit3' ? 'AIR JUGGLE!' : undefined,
          }
        : undefined,
    };
  }

  // Dynamic Cancel Sweep Chain
  if (previewId === 'dynamic_cancel_sweep') {
    const phase = m.phaseTag;
    const floored = phase === 'hit2' || phase === 'hit3';
    return {
      style: dummyStyle,
      x: dummyBaseX - 18 + (phase === 'hit2' ? 16 : phase === 'hit3' ? 32 : 0),
      y: floorY,
      action: floored ? 'knockdown' : phase === 'hit1' ? 'hitstun' : 'idle',
      actionTime: 0.18,
      actionDuration: 0.36,
      knockdownPhase: phase === 'hit2' ? 'trip' : phase === 'hit3' ? 'down' : 'none',
      isHitFlash: m.isAttackGlow,
      impact: m.isAttackGlow
        ? {
            x: dummyBaseX - 18 + (phase === 'hit3' ? 24 : 0),
            y: floored ? floorY - 26 : floorY - 88,
            color: spec.accentSecondary,
            ring: phase === 'hit3',
            label: phase === 'hit3' ? 'DYNAMIC!' : undefined,
          }
        : undefined,
    };
  }

  // Throw projectile hit reaction
  if (previewId === 'throw') {
    const atk = THROW_SPECS[style];
    const dur = atk.windup + atk.active + atk.recovery;
    const cycle = dur + 0.65;
    const t = elapsed % cycle;
    const flyT = t - atk.windup;
    const projX = m.x + 34 + flyT * 360;
    const hit = t >= atk.windup && projX >= dummyBaseX - 14 && projX <= dummyBaseX + 95;
    return {
      style: dummyStyle,
      x: dummyBaseX + 12 + (hit ? 14 : 0),
      y: floorY,
      action: hit ? 'hitstun' : 'idle',
      actionTime: hit ? 0.1 : 0,
      actionDuration: 0.24,
      isHitFlash: hit && projX < dummyBaseX + 34,
      impact:
        hit && projX < dummyBaseX + 34
          ? {x: dummyBaseX + 2, y: floorY - 96, color: spec.accentSecondary}
          : undefined,
    };
  }

  // Default reactive sparring dummy for all other strikes, combos & kicks
  const isHeavy =
    previewId === 'heavy' ||
    previewId === 'heavy_forward' ||
    previewId === 'heavy_air' ||
    previewId === 'dir_heavies' ||
    previewId === 'enchant_lifesteal' ||
    previewId === 'enchant_keen_edge';
  const hitNow = m.isAttackGlow;
  const recentRecoil =
    m.action !== 'idle' &&
    m.actionTime >= m.actionDuration * 0.35 &&
    m.actionTime <= m.actionDuration * 0.92;
  const kb = isHeavy ? (recentRecoil ? 26 : 0) : recentRecoil ? 12 : 0;
  const sparkY =
    previewId === 'light_down'
      ? floorY - 30
      : previewId === 'light_up' || previewId === 'kick_jump' || previewId === 'kick_wall_jump'
        ? floorY - 118
        : floorY - 90;

  return {
    style: dummyStyle,
    x: dummyBaseX - (previewId === 'kick_wall_jump' ? 6 : 12) + kb,
    y: floorY,
    action: hitNow || recentRecoil ? 'hitstun' : 'idle',
    actionTime: hitNow ? 0.08 : 0.16,
    actionDuration: 0.3,
    isHitFlash: hitNow,
    impact: hitNow
      ? {
          x: dummyBaseX - 18 + kb * 0.5,
          y: sparkY,
          color: isHeavy ? '#facc15' : spec.accentSecondary,
          ring: isHeavy || m.comboStep === 3,
          label: isHeavy ? 'CRIT!' : previewId === 'dynamic_cancel' && m.action === 'attack_heavy' ? 'DYNAMIC!' : undefined,
        }
      : undefined,
  };
}

export function renderMovePreview(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  previewId: MovePreviewId,
  elapsed: number,
  width: number,
  height: number,
  options?: MovePreviewOptions,
) {
  ctx.clearRect(0, 0, width, height);
  const spec = FIGHTER_SPECS[style];

  // Dark dojo backdrop + subtle elemental radial glow
  const stops = PREVIEW_BG_GRADIENT_STOPS[style] ?? PREVIEW_BG_GRADIENT_STOPS.wind;
  const bg = getCachedRadialGradient(
    ctx,
    `mPrevBg:${style}:${Math.round(width)}:${Math.round(height)}`,
    width * 0.46,
    height * 0.56,
    14,
    width * 0.46,
    height * 0.56,
    width * 0.72,
    (g) => {
      g.addColorStop(0, stops.mInner);
      g.addColorStop(0.6, stops.mMid);
      g.addColorStop(1, 'rgba(10, 6, 9, 0.96)');
    },
  );
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle shoji dojo framing bars (crisp, zero blur)
  ctx.fillStyle = 'rgba(255, 220, 175, 0.035)';
  ctx.fillRect(width * 0.22, 0, 1, height - 28);
  ctx.fillRect(width * 0.5, 0, 1, height - 28);
  ctx.fillRect(width * 0.78, 0, 1, height - 28);

  const floorY = height - 20;
  const baseX = width * 0.36;

  // Floor horizon & sheen
  ctx.fillStyle = 'rgba(255, 195, 120, 0.24)';
  ctx.fillRect(14, floorY, width - 28, 1.5);
  ctx.fillStyle = 'rgba(10, 5, 9, 0.68)';
  ctx.fillRect(14, floorY + 1.5, width - 28, height - floorY);

  const rawM = getPreviewMotion(style, previewId, elapsed, baseX, floorY);
  const m: PreviewMotionState = options?.unarmed
    ? {...rawM, isDisarmed: true}
    : rawM;

  // Frame taller upright fighter & sparring dummy cleanly above the preview floor with room overhead
  const movePreviewScale = 0.84;
  ctx.save();
  ctx.translate(width * 0.5, floorY);
  ctx.scale(movePreviewScale, movePreviewScale);
  ctx.translate(-width * 0.5, -floorY);

  // 0.95s Super-Freeze dark cut-in overlay for Elemental Surge
  if (m.superFreezeProgress !== undefined) {
    const fp = m.superFreezeProgress;
    ctx.save();
    ctx.fillStyle = `rgba(4, 2, 8, ${0.72 * Math.sin(Math.min(1, fp * 1.15) * Math.PI * 0.5)})`;
    ctx.fillRect(0, 0, width, height);

    // Dramatic diagonal speed lines converging on fighter
    ctx.strokeStyle = spec.accentPrimary;
    ctx.globalAlpha = 0.28 + Math.sin(fp * Math.PI) * 0.35;
    ctx.lineWidth = 1.5;
    const cx = m.x;
    const cy = floorY - 82;
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + fp * 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * (42 + (1 - fp) * 28), cy + Math.sin(ang) * (42 + (1 - fp) * 28));
      ctx.lineTo(cx + Math.cos(ang) * 240, cy + Math.sin(ang) * 240);
      ctx.stroke();
    }

    // Crisp cut-in flash band
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = 'rgba(10, 6, 14, 0.85)';
    ctx.fillRect(0, floorY - 126, width, 26);
    ctx.fillStyle = spec.accentSecondary;
    ctx.fillRect(0, floorY - 126, width, 1.5);
    ctx.fillRect(0, floorY - 101.5, width, 1.5);
    ctx.font = '900 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = spec.accentSecondary;
    ctx.fillText(
      `SURGE FREEZE · ${SURGE_CALLOUTS[style] ?? spec.surgeName.toUpperCase()}`,
      width * 0.5 + (1 - Math.min(1, fp * 4)) * 30,
      floorY - 113,
    );
    ctx.restore();
  }

  // Glowing Dojo Wall Pillar prop for Arena Wall-Jump Flying Kick
  if (m.showWallProp) {
    const wallX = 24;
    ctx.save();
    ctx.fillStyle = '#140c16';
    ctx.fillRect(wallX - 16, 12, 18, floorY - 12);
    ctx.fillStyle = spec.accentPrimary;
    ctx.fillRect(wallX + 1, 12, 2.5, floorY - 12);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(wallX + 2.5, 18, 1, floorY - 24);
    // Wall dust burst right after kicking off
    if (m.action === 'kick_wall_jump' && m.actionTime < 0.24) {
      const dp = m.actionTime / 0.24;
      ctx.globalAlpha = Math.max(0, 1 - dp) * 0.78;
      ctx.fillStyle = '#e7e5e4';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(
          wallX + 8 + dp * 26,
          floorY - 72 + i * (8 + dp * 10),
          4 + dp * 6,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Reactive sparring dummy state
  const dummy = computePreviewDummy(style, previewId, elapsed, baseX, floorY, width, m);

  // Dummy contact shadow
  if (dummy) {
    const dLift = Math.max(0, floorY - dummy.y);
    const dScale = Math.max(0.42, 1 - dLift / 220);
    ctx.fillStyle = `rgba(4, 2, 4, ${0.46 * dScale})`;
    ctx.beginPath();
    ctx.ellipse(dummy.x, floorY + 3, 30 * dScale, 6 * dScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Attacker contact shadow + reference-style golden under-foot indicator
  const lift = Math.max(0, floorY - m.y);
  const shadowScale = Math.max(0.45, 1 - lift / 220);
  ctx.fillStyle = `rgba(4, 2, 4, ${0.6 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(m.x, floorY + 3, 34 * shadowScale, 6.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  drawUnderFootIndicator(ctx, m.x, floorY, 'p1', 0.74 * shadowScale, 0.88 * shadowScale);

  // Afterimages for Shadow-Step Dodge or Fire Surge Flame Dash
  if (previewId === 'dodge' && m.action === 'dodge') {
    for (let i = 1; i <= 3; i++) {
      const ghostPose = solveWorldPose(
        m.x - i * 24,
        m.y,
        1,
        style,
        'dodge',
        0,
        0,
        elapsed - i * 0.04,
      );
      drawFighterSilhouette(ctx, style, ghostPose, 1, elapsed, {
        alpha: 0.42 - i * 0.1,
        tint: '#1d1526',
        isDisarmed: m.isDisarmed,
      });
    }
  } else if (
    previewId === 'surge' &&
    style === 'fire' &&
    m.superFreezeProgress === undefined &&
    m.action === 'surge' &&
    m.actionTime > spec.surge.windup
  ) {
    for (let i = 1; i <= 3; i++) {
      const ghostPose = solveWorldPose(
        m.x - i * 26,
        m.y,
        1,
        style,
        'surge',
        m.actionTime,
        m.actionDuration,
        elapsed,
      );
      drawFighterSilhouette(ctx, style, ghostPose, 1, elapsed, {
        alpha: 0.48 - i * 0.12,
        tint: spec.accentPrimary,
        isDisarmed: m.isDisarmed,
      });
    }
  }

  // Draw dummy silhouette behind attacker
  let dummyPose: WorldPose | null = null;
  if (dummy) {
    dummyPose = solveWorldPose(
      dummy.x,
      dummy.y,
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
      `preview_dummy_${style}_${previewId}`,
    );
    drawFighterSilhouette(ctx, dummy.style, dummyPose, -1, elapsed, {
      alpha: dummy.isHitFlash ? 0.92 : 0.72,
      tint: dummy.isHitFlash
        ? '#fca5a5'
        : dummy.chilled
          ? '#38bdf8'
          : '#1e2433',
      isBlock: dummy.isBlock,
      isAttackGlow: dummy.isAttackGlow,
      action: dummy.action,
      clothKey: `preview_dummy_${style}_${previewId}`,
    });
    const isElemTriggerPreview =
      previewId === 'skill_1' ||
      previewId === 'skill_2' ||
      previewId === 'skill_3' ||
      previewId === 'skill' ||
      previewId === 'surge' ||
      previewId === 'heavy' ||
      previewId === 'heavy_forward' ||
      previewId === 'heavy_up' ||
      previewId === 'heavy_down' ||
      previewId === 'heavy_air' ||
      previewId === 'dir_heavies';
    if (isElemTriggerPreview) {
      drawElementalStatusOverlays(ctx, dummyPose, -1, elapsed, {
        isBurned: style === 'fire',
        isCrackedGuard: style === 'earth',
        isSoaked: style === 'water',
        isGaleLift: style === 'wind',
        isShocked: style === 'lightning',
        isChilled: style === 'ice' || dummy.chilled,
        isDazzled: style === 'light',
        isVoidSiphon: style === 'void',
        siphonTargetX: m.x,
        isEntangled: style === 'wood',
        isBleeding: style === 'metal',
        isMeltdown: style === 'magma',
        isEnvenomed: style === 'venom',
      });
    }
    if (dummy.droppedWeapon) {
      ctx.save();
      ctx.translate(dummy.droppedWeapon.x, dummy.droppedWeapon.y);
      ctx.rotate(dummy.droppedWeapon.angle);
      ctx.strokeStyle = spec.accentSecondary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Synthesize smooth recent weapon / kick trail arc from recent timestamps
  if (m.showWeaponTrail || m.showKickTrail) {
    const samples = 6;
    const trailPts: TrailPoint[] = [];
    const offhandPts: TrailPoint[] = [];
    const kickPts: TrailPoint[] = [];
    for (let i = samples; i >= 0; i--) {
      const sampleElapsed = Math.max(0, elapsed - i * 0.016);
      const sm = getPreviewMotion(style, previewId, sampleElapsed, baseX, floorY);
      const smDisarmed = options?.unarmed ? true : sm.isDisarmed;
      const sp = solveWorldPose(
        sm.x,
        sm.y,
        1,
        style,
        sm.action,
        sm.actionTime,
        sm.actionDuration,
        sampleElapsed,
        sm.comboStep,
        smDisarmed,
        sm.attackVariant ?? 'neutral',
        sm.grappleDir ?? 'forward',
        sm.grapplePhase ?? 'none',
        sm.knockdownPhase ?? 'none',
        sm.knockdownRollDir ?? 1,
      );
      const alpha = 1 - i / (samples + 1);
      if (m.showWeaponTrail) {
        trailPts.push({
          x1: sp.frontHand.x,
          y1: sp.frontHand.y,
          x2: smDisarmed ? sp.frontHand.x + 14 : sp.weaponTip.x,
          y2: smDisarmed ? sp.frontHand.y - 4 : sp.weaponTip.y,
          alpha,
        });
        if (
          !smDisarmed &&
          (style === 'wind' ||
            style === 'ice' ||
            style === 'metal' ||
            style === 'magma' ||
            style === 'venom')
        ) {
          offhandPts.push({
            x1: sp.backHand.x,
            y1: sp.backHand.y,
            x2: sp.backWeaponTip.x,
            y2: sp.backWeaponTip.y,
            alpha,
          });
        }
      }
      if (m.showKickTrail) {
        kickPts.push({
          x1: sp.frontKnee.x,
          y1: sp.frontKnee.y,
          x2: sp.frontFoot.x,
          y2: sp.frontFoot.y,
          alpha,
        });
      }
    }
    if (trailPts.length > 1) drawTrailList(ctx, style, trailPts);
    if (offhandPts.length > 1) drawTrailList(ctx, style, offhandPts);
    if (kickPts.length > 1) drawTrailList(ctx, style, kickPts);
  }

  // Current fighter silhouette pose (synced with live pose smoothing & spring cloth physics)
  activeFrameWindX = 0;
  const pose = solveWorldPose(
    m.x,
    m.y,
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
    `preview_${style}_${previewId}`,
  );

  // Floor slam burst ring on Air + Heavy Dive Slam
  if (
    (previewId === 'dir_heavies' || previewId === 'heavy_air') &&
    m.attackVariant === 'air' &&
    m.action === 'attack_heavy' &&
    m.y >= floorY - 2 &&
    m.actionTime >= m.actionDuration * 0.55
  ) {
    ctx.save();
    ctx.strokeStyle = spec.accentSecondary;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(m.x, floorY, 38, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Shadow-Step Dodge phase afterimages (exclusively for dodge, never for footwork dash)
  if (m.action === 'dodge') {
    for (let i = 3; i >= 1; i--) {
      const sampleElapsed = Math.max(0, elapsed - i * 0.04);
      const sm = getPreviewMotion(style, previewId, sampleElapsed, baseX, floorY);
      const sp = solveWorldPose(
        sm.x,
        sm.y,
        1,
        style,
        sm.action,
        sm.actionTime,
        sm.actionDuration,
        sampleElapsed,
        sm.comboStep,
        m.isDisarmed,
        sm.attackVariant ?? 'neutral',
      );
      drawFighterSilhouette(ctx, style, sp, 1, sampleElapsed, {
        alpha: 0.42 - i * 0.09,
        tint: '#16111c',
      });
    }
  }

  // Subtle floor dust puffs on Infinite Horizontal Dash
  if (m.action === 'dash') {
    ctx.save();
    ctx.fillStyle = 'rgba(214, 207, 196, 0.55)';
    for (let i = 0; i < 4; i++) {
      const px = m.x - 14 - i * 11;
      const py = floorY - 4 - (i % 2) * 4;
      ctx.beginPath();
      ctx.arc(px, py, 3.2 - i * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw primary fighter silhouette
  drawFighterSilhouette(ctx, style, pose, 1, elapsed, {
    alpha:
      m.action === 'dodge' || m.action === 'wakeup_roll'
        ? 0.58
        : m.action === 'knockdown' && m.knockdownPhase === 'down'
          ? 0.72
          : 1,
    isEnergized: m.isEnergized,
    isAttackGlow: m.isAttackGlow,
    isBlock: m.isBlock,
    isIronWillFlash: m.isIronWillFlash,
    isDisarmed: m.isDisarmed,
    isCounterStance: m.isCounterStance,
    isStoneArmor: m.isStoneArmor,
    isGlacialMirror: m.isGlacialMirror,
    isSolarFlareFlash: m.isSolarFlareFlash,
    isTailwind:
      style === 'wind' &&
      (previewId === 'skill_1' ||
        previewId === 'skill_2' ||
        previewId === 'skill_3' ||
        previewId === 'skill' ||
        previewId === 'surge' ||
        previewId === 'heavy' ||
        previewId === 'heavy_forward' ||
        previewId === 'heavy_up' ||
        previewId === 'heavy_down' ||
        previewId === 'heavy_air' ||
        previewId === 'dir_heavies'),
    enchantment: m.enchantment,
    action: m.action,
    isCritFlash: previewId === 'enchant_keen_edge' && m.isAttackGlow,
    clothKey: `preview_${style}_${previewId}`,
  });

  // Floor dust burst on sweep floor slam in Wakeup previews
  if (
    (previewId === 'wakeup' ||
      previewId === 'wakeup_stand' ||
      previewId === 'wakeup_roll' ||
      previewId === 'wakeup_kick') &&
    m.action === 'knockdown' &&
    m.knockdownPhase === 'down' &&
    m.actionTime < 0.28
  ) {
    const p = m.actionTime / 0.28;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - p) * 0.7;
    ctx.fillStyle = '#d6cfc4';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(
        m.x + i * (12 + p * 18),
        floorY - 4 - p * 10,
        5 + p * 7,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // Preview extras for Signature Skills (Tidal Blink mist & Gale Vault rings)
  if (previewId === 'skill') {
    if (style === 'water' && elapsed % 1.65 >= 0.45) {
      ctx.save();
      const grad = getCachedRadialGradient(
        ctx,
        'mPrevWaterMist',
        0,
        0,
        6,
        0,
        0,
        54,
        (g) => {
          g.addColorStop(0, 'rgba(103, 232, 249, 0.42)');
          g.addColorStop(1, 'rgba(6, 182, 212, 0)');
        },
      );
      ctx.translate(baseX - 38, floorY - 22);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 6, 54, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (style === 'wind' && m.action === 'skill') {
      ctx.save();
      ctx.strokeStyle = 'rgba(167, 243, 208, 0.85)';
      ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        ctx.ellipse(m.x, m.y - 18 - r * 24, 20 + r * 10, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Ducking Head-Hit visual guide
  if (previewId === 'crouch') {
    ctx.save();
    const highSlashY = floorY - 142;
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(m.x + 88, highSlashY);
    ctx.lineTo(m.x - 42, highSlashY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle =
      m.action === 'crouch'
        ? 'rgba(52, 211, 153, 0.9)'
        : 'rgba(250, 204, 21, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(pose.head.x, pose.head.y, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Elemental Surge visual effects (after 0.95s Super-Freeze ends)
  if (
    previewId === 'surge' &&
    m.superFreezeProgress === undefined &&
    m.action === 'surge' &&
    m.actionTime >= spec.surge.windup
  ) {
    const surgeP = Math.min(
      1,
      (m.actionTime - spec.surge.windup) / Math.max(0.18, spec.surge.active + 0.12),
    );
    ctx.save();
    if (style === 'earth') {
      const waveX = m.x + 48 + surgeP * 120;
      ctx.fillStyle = '#120a0d';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 3; i++) {
        const ox = waveX - i * 18;
        const h = (52 - i * 11) * Math.sin(Math.min(1, surgeP * 1.4) * Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(ox - 12, floorY + 1);
        ctx.lineTo(ox + 2, floorY - h);
        ctx.lineTo(ox + 12, floorY + 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (style === 'water') {
      const tipX = m.x + 42 + surgeP * 145;
      const yMid = floorY - 96;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        const pt = i / 10;
        const px = pose.frontHand.x + (tipX - pose.frontHand.x) * pt;
        const py =
          yMid + Math.sin(pt * Math.PI * 3 - elapsed * 20) * 9 * Math.sin(pt * Math.PI);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (style === 'wind') {
      const cx = m.x + 56 + surgeP * 115;
      const h = 132;
      for (let r = 0; r < 5; r++) {
        const frac = (r / 5 + elapsed * 2.4) % 1;
        const ry = floorY - frac * h;
        const rx = 12 + frac * 26;
        ctx.strokeStyle =
          r % 2 === 0 ? 'rgba(236, 253, 245, 0.85)' : 'rgba(52, 211, 153, 0.8)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(
          cx + Math.sin(elapsed * 16 + r) * 4,
          ry,
          rx,
          5 + frac * 3,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
    } else if (style === 'lightning') {
      const px = m.x + 112;
      const pillarGrad = getCachedLinearGradient(
        ctx,
        'mPrevLightPillar',
        -28,
        0,
        28,
        0,
        (g) => {
          g.addColorStop(0, 'rgba(168, 85, 247, 0)');
          g.addColorStop(0.5, 'rgba(243, 232, 255, 0.92)');
          g.addColorStop(1, 'rgba(168, 85, 247, 0)');
        },
      );
      ctx.save();
      ctx.translate(px, 0);
      ctx.fillStyle = pillarGrad;
      ctx.fillRect(-28, 12, 56, floorY - 12);
      ctx.restore();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(px, 12);
      ctx.lineTo(px + Math.sin(elapsed * 32) * 10, floorY * 0.5);
      ctx.lineTo(px - 6, floorY);
      ctx.stroke();
    } else if (style === 'ice') {
      const waveX = m.x + 42 + surgeP * 130;
      ctx.fillStyle = 'rgba(12, 74, 110, 0.85)';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const ox = waveX - i * 18;
        const h = (58 - i * 12) * Math.sin(Math.min(1, surgeP * 1.4) * Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(ox - 11, floorY + 1);
        ctx.lineTo(ox + 4, floorY - h);
        ctx.lineTo(ox + 11, floorY + 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (style === 'light') {
      const beamY = floorY - 82;
      const beamW = 55 + surgeP * 165;
      const beamGrad = getCachedLinearGradient(
        ctx,
        'mPrevSolarBeam',
        0,
        -24,
        0,
        24,
        (g) => {
          g.addColorStop(0, 'rgba(250, 204, 21, 0)');
          g.addColorStop(0.5, 'rgba(254, 252, 232, 0.95)');
          g.addColorStop(1, 'rgba(250, 204, 21, 0)');
        },
      );
      ctx.save();
      ctx.translate(0, beamY);
      ctx.fillStyle = beamGrad;
      ctx.fillRect(m.x + 24, -24, beamW, 48);
      ctx.restore();
    } else if (style === 'void') {
      const waveX = m.x + 36 + surgeP * 120;
      ctx.fillStyle = '#07020d';
      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const ox = waveX - i * 16;
        const h = (56 - i * 11) * Math.sin(Math.min(1, surgeP * 1.4) * Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(ox - 12, floorY + 1);
        ctx.lineTo(ox + 4, floorY - h);
        ctx.lineTo(ox + 12, floorY + 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (style === 'wood') {
      const waveX = m.x + 42 + surgeP * 130;
      ctx.fillStyle = '#142616';
      ctx.strokeStyle = '#bef264';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const ox = waveX - i * 18;
        const h = (54 - i * 10) * Math.sin(Math.min(1, surgeP * 1.4) * Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(ox - 10, floorY + 1);
        ctx.lineTo(ox + 6, floorY - h);
        ctx.lineTo(ox + 10, floorY + 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (style === 'metal') {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      for (let s = 0; s < 4; s++) {
        const sx = m.x + 56 + surgeP * 120 + (s - 1.5) * 14;
        ctx.beginPath();
        ctx.moveTo(sx - 14, floorY - 96 + s * 16);
        ctx.lineTo(sx + 18, floorY - 54 + s * 12);
        ctx.stroke();
      }
    } else if (style === 'magma') {
      const gx = m.x + 54 + surgeP * 120;
      const gGrad = getCachedLinearGradient(
        ctx,
        'mPrevMagma',
        0,
        0,
        0,
        -124,
        (g) => {
          g.addColorStop(0, 'rgba(239, 68, 68, 0.9)');
          g.addColorStop(1, 'rgba(251, 146, 60, 0)');
        },
      );
      ctx.save();
      ctx.translate(gx, floorY);
      ctx.fillStyle = gGrad;
      ctx.fillRect(-20, -124, 40, 124);
      ctx.restore();
    } else if (style === 'venom') {
      const vx = m.x + 48 + surgeP * 130;
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(vx, floorY - 64, 34, -0.8, 0.8);
      ctx.stroke();
      ctx.strokeStyle = '#bef264';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Tactical Throwing Weapon projectile inside preview viewport
  if (previewId === 'throw') {
    const atk = THROW_SPECS[style];
    const dur = atk.windup + atk.active + atk.recovery;
    const cycle = dur + 0.65;
    const t = elapsed % cycle;
    if (t >= atk.windup) {
      const flyT = t - atk.windup;
      const projX = m.x + 34 + flyT * 360;
      const projY = floorY - 96;
      if (projX < (dummy ? dummy.x + 6 : width + 40)) {
        drawThrowProjectile(ctx, style, projX, projY, 1, elapsed);
      }
    }
  }

  // Rising crimson lifesteal / golden overcharge / keen-edge / elemental conduit particles in enchantment preview
  if (
    previewId === 'enchant_lifesteal' ||
    previewId === 'enchant_overcharge' ||
    previewId === 'enchant_keen_edge' ||
    previewId === 'enchant_elemental_conduit'
  ) {
    const pColor =
      previewId === 'enchant_lifesteal'
        ? '#ef4444'
        : previewId === 'enchant_overcharge'
          ? '#facc15'
          : previewId === 'enchant_keen_edge'
            ? '#fde68a'
            : spec.accentSecondary;
    ctx.save();
    ctx.fillStyle = pColor;
    for (let i = 0; i < 6; i++) {
      const prog = (elapsed * 1.1 + i * 0.17) % 1;
      const px =
        previewId === 'enchant_elemental_conduit'
          ? pose.weaponTip.x + Math.cos(i * 1.9 + elapsed * 5) * 14
          : m.x + Math.sin(i * 2.1 + elapsed * 2) * 26;
      const py =
        previewId === 'enchant_elemental_conduit'
          ? pose.weaponTip.y + Math.sin(i * 1.9 + elapsed * 5) * 14 - prog * 18
          : floorY - 18 - prog * 124;
      ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.85;
      ctx.beginPath();
      ctx.arc(px, py, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Reactive impact sparks & callout badge
  if (dummy?.impact) {
    drawPreviewImpactSpark(
      ctx,
      dummy.impact.x,
      dummy.impact.y,
      dummy.impact.color,
      elapsed,
      dummy.impact.ring,
      dummy.impact.label,
    );
  }

  // Optional crisp Hitbox / Hurtbox / Head-Hit overlay (zero shadowBlur)
  if (options?.showHitboxes) {
    if (dummy && dummyPose) {
      drawPreviewHitboxes(ctx, dummyPose, dummy, true);
    }
    drawPreviewHitboxes(ctx, pose, m, false);
  }

  // Restore unscaled coordinate space for Live Input Strip & loop progress bar
  ctx.restore();

  // Synchronized Live Input Strip (top-left, frame-accurate, zero React re-renders)
  if (options?.inputDisplayMode === 'touch') {
    const stripTokens = getPreviewKeyStripTokens(previewId, style);
    const activeTokens = getActivePreviewInputs(previewId, m);
    drawPreviewTouchStrip(ctx, stripTokens, activeTokens);
  } else if (options?.keyLabels) {
    const stripTokens = getPreviewKeyStripTokens(previewId, style);
    const activeTokens = getActivePreviewInputs(previewId, m);
    drawPreviewKeycapStrip(
      ctx,
      stripTokens,
      activeTokens,
      options.keyLabels,
      options.keycapTone ?? 'amber',
    );
  }

  // Subtle loop progress bar at bottom edge of mini-dojo
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(14, height - 6, width - 28, 2.5);
  ctx.fillStyle = spec.accentPrimary;
  ctx.fillRect(14, height - 6, (width - 28) * Math.max(0, Math.min(1, m.loopProgress)), 2.5);
}
