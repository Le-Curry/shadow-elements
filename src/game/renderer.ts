import {solveWorldPose, Vec2, WorldPose} from './animations';
import {getHighContrastOutlines} from './qolSettings';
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
  THROW_SPECS,
  UNARMED_SPECS,
} from './constants';
import {
  getActiveHitbox,
  getHeadHurtbox,
  getHurtbox,
  getShockwaveRect,
} from './engine';
import {getTrailPalette, getWeaponStyleSpec} from './cosmetics';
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
  drawHandSilhouette,
  drawLegGarmentDrape,
  drawSculptedHead,
  drawSculptedLimb,
  drawSculptedTorso,
  drawStrikerWrapBands,
  drawTabiBoot,
} from './silhouetteAnatomy';
import {
  drawCachedParallaxBackdrop,
  drawCinematicKOAndSurgeFlash2D,
  drawCrystallineRaidShield2D,
  drawFighterDirectionalRim2D,
  drawFighterFloorReflection2D,
  drawForegroundParallaxFraming,
  drawMagicEnergyPillar2D,
  drawRaidTitanCrackedArmor2D,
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
  GameState,
  GrappleDir,
  GrapplePhase,
  HeadgearId,
  KOFinisherCamState,
  SkillSlot,
  StagePropsState,
  SuperFreezeState,
  SurgeClashState,
  TelegraphedHazard,
  TrailPoint,
  TrailStyleId,
  VoidStance,
  WeaponEnchantment,
  WeaponSilhouetteId,
} from './types';

let activeFrameWindX = 0;

function drawCosmeticHeadgear(
  ctx: CanvasRenderingContext2D,
  headgear: HeadgearId | undefined,
  head: Vec2,
  facing: 1 | -1,
  elapsed: number,
  accentColor: string,
  clothKey?: string,
) {
  if (!headgear || headgear === 'none') return;

  // World-space spring-damper ribbons for Straw Kasa & Ninja Scarf (billow naturally with velocity & wind)
  if (headgear === 'kasa' && clothKey) {
    const rNodesA = stepClothChain(
      `${clothKey}_kasa_a`,
      head.x - 16 * facing,
      head.y - 2,
      facing,
      elapsed,
      {
        nodes: 4,
        segLen: 10,
        gravity: 230,
        windX: activeFrameWindX * 1.4,
        flutterAmp: 170,
        flutterFreq: 10.5,
        phaseOffset: 0.2,
      },
    );
    const rNodesB = stepClothChain(
      `${clothKey}_kasa_b`,
      head.x - 11 * facing,
      head.y + 1,
      facing,
      elapsed,
      {
        nodes: 4,
        segLen: 8.5,
        gravity: 250,
        windX: activeFrameWindX * 1.4,
        flutterAmp: 150,
        flutterFreq: 9.2,
        phaseOffset: 1.4,
      },
    );
    ctx.save();
    drawTaperedClothRibbon(ctx, rNodesA, 2.5, 0.7, '#fbbf24', 'rgba(255,251,235,0.45)', 0.7);
    ctx.globalAlpha *= 0.8;
    drawTaperedClothRibbon(ctx, rNodesB, 2.0, 0.6, '#d97706');
    ctx.restore();
  }

  if (headgear === 'scarf') {
    if (clothKey) {
      const upper = stepClothChain(
        `${clothKey}_scarf_u`,
        head.x - 10 * facing,
        head.y + 9,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 15,
          gravity: 135,
          windX: activeFrameWindX * 1.9,
          flutterAmp: 245,
          flutterFreq: 11.4,
          phaseOffset: 0,
          restDirY: 0.14,
        },
      );
      const lower = stepClothChain(
        `${clothKey}_scarf_l`,
        head.x - 9 * facing,
        head.y + 12,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 12.5,
          gravity: 215,
          windX: activeFrameWindX * 1.6,
          flutterAmp: 210,
          flutterFreq: 9.6,
          phaseOffset: 1.1,
          restDirY: 0.42,
        },
      );
      ctx.save();
      ctx.globalAlpha *= 0.82;
      drawTaperedClothRibbon(ctx, lower, 3.8, 1.4, accentColor);
      ctx.restore();
      ctx.save();
      drawTaperedClothRibbon(ctx, upper, 4.4, 1.6, accentColor, '#fffbeb', 0.9);
      ctx.translate(head.x, head.y);
      ctx.scale(facing, 1);
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(-12, 6, 22, 7, 3);
      ctx.fill();
      ctx.restore();
      return;
    }
  }

  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.scale(facing, 1);

  if (headgear === 'kasa') {
    // Wide conical straw kasa hat with layered rim
    ctx.fillStyle = '#0c0a09';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-36, -3);
    ctx.quadraticCurveTo(-12, -16, 0, -26);
    ctx.quadraticCurveTo(12, -16, 36, -3);
    ctx.quadraticCurveTo(0, 2, -36, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle woven bamboo ribs
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-22, -6);
    ctx.lineTo(0, -24);
    ctx.lineTo(22, -6);
    ctx.moveTo(-10, -4);
    ctx.lineTo(0, -24);
    ctx.lineTo(10, -4);
    ctx.stroke();
  } else if (headgear === 'scarf') {
    // Fallback static wave when no clothKey provided
    const w1 = Math.sin(elapsed * 11) * 6;
    const w2 = Math.cos(elapsed * 9.5 + 0.8) * 7;
    ctx.fillStyle = accentColor;
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-12, 6, 22, 7, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-10, 7);
    ctx.quadraticCurveTo(-30, 2 + w1 * 0.5, -52, 10 + w1);
    ctx.lineTo(-47, 17 + w1);
    ctx.quadraticCurveTo(-28, 10 + w1 * 0.4, -10, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha *= 0.82;
    ctx.beginPath();
    ctx.moveTo(-9, 10);
    ctx.quadraticCurveTo(-24, 15 + w2 * 0.5, -42, 26 + w2);
    ctx.lineTo(-36, 31 + w2);
    ctx.quadraticCurveTo(-22, 20 + w2 * 0.4, -8, 14);
    ctx.closePath();
    ctx.fill();
  } else if (headgear === 'oni_mask') {
    // Horned Oni Mask: curved twin ivory/crimson horns + glowing eye slit
    ctx.fillStyle = '#fef2f2';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.4;
    // Back horn
    ctx.beginPath();
    ctx.moveTo(-2, -10);
    ctx.quadraticCurveTo(-8, -24, 4, -30);
    ctx.quadraticCurveTo(2, -20, 4, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Front horn
    ctx.beginPath();
    ctx.moveTo(4, -9);
    ctx.quadraticCurveTo(10, -25, 20, -28);
    ctx.quadraticCurveTo(13, -17, 10, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Mask faceplate + fangs
    ctx.fillStyle = '#450a0a';
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2, -9);
    ctx.lineTo(13, -4);
    ctx.lineTo(12, 8);
    ctx.lineTo(2, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing eye slit
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.lineTo(11, -4);
    ctx.lineTo(10, 0);
    ctx.closePath();
    ctx.fill();
  } else if (headgear === 'celestial_crown') {
    // Floating geometric celestial halo crown (layered crisp strokes, no shadowBlur)
    const bob = Math.sin(elapsed * 4.5) * 2.5;
    ctx.translate(0, -23 + bob);
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3 radiant diamond spires
    ctx.fillStyle = '#fde047';
    const spires = [
      {x: -10, h: 9},
      {x: 0, h: 14},
      {x: 10, h: 9},
    ];
    for (const s of spires) {
      ctx.beginPath();
      ctx.moveTo(s.x - 2.6, -1);
      ctx.lineTo(s.x, -1 - s.h);
      ctx.lineTo(s.x + 2.6, -1);
      ctx.closePath();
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
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 34 * pulse;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(leftX, cy);
  ctx.lineTo(coreX, cy);
  ctx.stroke();

  ctx.strokeStyle = p1Spec.accentSecondary;
  ctx.globalAlpha = 0.92;
  ctx.lineWidth = 14 * pulse;
  ctx.beginPath();
  ctx.moveTo(leftX, cy);
  ctx.lineTo(coreX, cy);
  ctx.stroke();

  // P2 elemental beam (right -> core)
  ctx.strokeStyle = p2Spec.accentPrimary;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 34 * pulse;
  ctx.beginPath();
  ctx.moveTo(rightX, cy);
  ctx.lineTo(coreX, cy);
  ctx.stroke();

  ctx.strokeStyle = p2Spec.accentSecondary;
  ctx.globalAlpha = 0.92;
  ctx.lineWidth = 14 * pulse;
  ctx.beginPath();
  ctx.moveTo(rightX, cy);
  ctx.lineTo(coreX, cy);
  ctx.stroke();

  // Central energy core (layered circles, no shadowBlur)
  const r = 42 * pulse;
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = clash.balance >= 0 ? p1Spec.accentPrimary : p2Spec.accentPrimary;
  ctx.beginPath();
  ctx.arc(coreX, cy, r * 1.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.72;
  ctx.fillStyle = clash.balance >= 0 ? p1Spec.accentSecondary : p2Spec.accentSecondary;
  ctx.beginPath();
  ctx.arc(coreX, cy, r * 1.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.98;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(coreX, cy, r * 0.58, 0, Math.PI * 2);
  ctx.fill();

  // Oscillating tug-of-war energy filament spirals along both beams
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 2.4;
  ctx.globalAlpha = 0.72;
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

function drawTaperedLimb(
  ctx: CanvasRenderingContext2D,
  a: Vec2,
  b: Vec2,
  rA: number,
  rB: number,
) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.beginPath();
  ctx.moveTo(a.x + nx * rA, a.y + ny * rA);
  ctx.lineTo(b.x + nx * rB, b.y + ny * rB);
  ctx.arc(b.x, b.y, rB, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  ctx.lineTo(a.x - nx * rA, a.y - ny * rA);
  ctx.arc(a.x, a.y, rA, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
  ctx.closePath();
  ctx.fill();
}

function drawFoot(
  ctx: CanvasRenderingContext2D,
  ankle: Vec2,
  facing: 1 | -1,
  floorClamp = false,
) {
  const y = floorClamp ? Math.min(FLOOR_Y - 2, ankle.y) : ankle.y;
  ctx.beginPath();
  ctx.moveTo(ankle.x - 5 * facing, y - 4);
  ctx.lineTo(ankle.x + 15 * facing, y + 3);
  ctx.lineTo(ankle.x + 13 * facing, y + 6);
  ctx.lineTo(ankle.x - 7 * facing, y + 5);
  ctx.closePath();
  ctx.fill();
}

function drawSunsetOrVoidBackdrop(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  width: number,
  height: number,
  isVoid: boolean,
) {
  const sunX = width * 0.5;
  const sunY = isVoid ? FLOOR_Y - 150 : FLOOR_Y - 125;

  // 1. Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  if (isVoid) {
    skyGrad.addColorStop(0, '#040208');
    skyGrad.addColorStop(0.32, '#10051e');
    skyGrad.addColorStop(0.65, '#22083a');
    skyGrad.addColorStop(0.88, '#360b52');
    skyGrad.addColorStop(1, '#1c062b');
  } else {
    skyGrad.addColorStop(0, '#130712');
    skyGrad.addColorStop(0.28, '#380f21');
    skyGrad.addColorStop(0.58, '#872427');
    skyGrad.addColorStop(0.82, '#d14d22');
    skyGrad.addColorStop(1, '#f39c38');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, FLOOR_Y);

  // 2. Setting sun OR Void Eclipse & atmospheric bloom
  if (isVoid) {
    const coronaPulse = 1 + Math.sin(elapsed * 2.6) * 0.04;
    const eclipseHalo = ctx.createRadialGradient(
      sunX,
      sunY,
      58,
      sunX,
      sunY,
      390 * coronaPulse,
    );
    eclipseHalo.addColorStop(0, 'rgba(245, 208, 254, 0.92)');
    eclipseHalo.addColorStop(0.18, 'rgba(192, 38, 211, 0.56)');
    eclipseHalo.addColorStop(0.48, 'rgba(107, 33, 168, 0.22)');
    eclipseHalo.addColorStop(1, 'rgba(59, 7, 100, 0)');
    ctx.fillStyle = eclipseHalo;
    ctx.fillRect(0, 0, width, FLOOR_Y);

    ctx.save();
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 106, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#050209';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 102, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(24, 6, 38, 0.36)';
    ctx.fillRect(sunX - 270, sunY + 34, 540, 8);
    ctx.fillRect(sunX - 200, sunY - 54, 400, 5);
  } else {
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 35, sunX, sunY, 360);
    sunHalo.addColorStop(0, 'rgba(255, 224, 150, 0.92)');
    sunHalo.addColorStop(0.25, 'rgba(255, 160, 72, 0.55)');
    sunHalo.addColorStop(0.6, 'rgba(220, 70, 36, 0.18)');
    sunHalo.addColorStop(1, 'rgba(220, 70, 36, 0)');
    ctx.fillStyle = sunHalo;
    ctx.fillRect(0, 0, width, FLOOR_Y);

    ctx.beginPath();
    ctx.arc(sunX, sunY, 108, 0, Math.PI * 2);
    const sunCore = ctx.createLinearGradient(0, sunY - 108, 0, sunY + 108);
    sunCore.addColorStop(0, '#fff4cf');
    sunCore.addColorStop(0.55, '#ffc25c');
    sunCore.addColorStop(1, '#ff7730');
    ctx.fillStyle = sunCore;
    ctx.fill();

    ctx.fillStyle = 'rgba(72, 16, 26, 0.25)';
    ctx.fillRect(sunX - 240, sunY + 24, 480, 9);
    ctx.fillRect(sunX - 180, sunY - 46, 360, 6);
  }

  // 3. Far mountain range silhouette
  ctx.fillStyle = isVoid ? '#130620' : '#2d0d1d';
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y);
  ctx.lineTo(0, 415);
  ctx.lineTo(130, 345);
  ctx.lineTo(255, 398);
  ctx.lineTo(380, 320);
  ctx.lineTo(520, 405);
  ctx.lineTo(645, 372);
  ctx.lineTo(790, 315);
  ctx.lineTo(940, 392);
  ctx.lineTo(1080, 338);
  ctx.lineTo(1200, 385);
  ctx.lineTo(width, 355);
  ctx.lineTo(width, FLOOR_Y);
  ctx.closePath();
  ctx.fill();

  // 4. Midground ridge & misty band
  const mist = ctx.createLinearGradient(0, 380, 0, FLOOR_Y);
  if (isVoid) {
    mist.addColorStop(0, 'rgba(168, 85, 247, 0)');
    mist.addColorStop(1, 'rgba(168, 85, 247, 0.24)');
  } else {
    mist.addColorStop(0, 'rgba(255, 130, 60, 0)');
    mist.addColorStop(1, 'rgba(255, 150, 75, 0.28)');
  }
  ctx.fillStyle = mist;
  ctx.fillRect(0, 380, width, FLOOR_Y - 380);

  ctx.fillStyle = isVoid ? '#0b0413' : '#1b0913';
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y);
  ctx.lineTo(0, 470);
  ctx.lineTo(190, 435);
  ctx.lineTo(340, 480);
  ctx.lineTo(510, 458);
  ctx.lineTo(750, 466);
  ctx.lineTo(930, 430);
  ctx.lineTo(1110, 475);
  ctx.lineTo(width, 448);
  ctx.lineTo(width, FLOOR_Y);
  ctx.closePath();
  ctx.fill();

  // 5. Distant Torii Gate silhouette centered
  ctx.fillStyle = isVoid ? '#07020c' : '#14060d';
  const tx = width * 0.5;
  const ty = FLOOR_Y;
  ctx.fillRect(tx - 88, ty - 208, 16, 208);
  ctx.fillRect(tx + 72, ty - 208, 16, 208);
  ctx.fillRect(tx - 94, ty - 24, 28, 24);
  ctx.fillRect(tx + 66, ty - 24, 28, 24);
  ctx.fillRect(tx - 118, ty - 165, 236, 12);
  ctx.fillRect(tx - 12, ty - 202, 24, 38);
  ctx.beginPath();
  ctx.moveTo(tx - 152, ty - 222);
  ctx.quadraticCurveTo(tx, ty - 204, tx + 152, ty - 222);
  ctx.lineTo(tx + 144, ty - 202);
  ctx.quadraticCurveTo(tx, ty - 190, tx - 144, ty - 202);
  ctx.closePath();
  ctx.fill();

  // 6. Flanking Dojo roof silhouettes
  ctx.fillStyle = isVoid ? '#06020a' : '#10050b';
  ctx.fillRect(0, FLOOR_Y - 195, 118, 195);
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y - 230);
  ctx.lineTo(175, FLOOR_Y - 192);
  ctx.lineTo(148, FLOOR_Y - 180);
  ctx.lineTo(0, FLOOR_Y - 180);
  ctx.closePath();
  ctx.fill();

  ctx.fillRect(width - 118, FLOOR_Y - 195, 118, 195);
  ctx.beginPath();
  ctx.moveTo(width, FLOOR_Y - 230);
  ctx.lineTo(width - 175, FLOOR_Y - 192);
  ctx.lineTo(width - 148, FLOOR_Y - 180);
  ctx.lineTo(width, FLOOR_Y - 180);
  ctx.closePath();
  ctx.fill();

  // 7. Lantern posts & warm sunset OR eerie violet void glow
  const lanternPositions = [182, width - 182];
  const flicker =
    0.88 + Math.sin(elapsed * 7.3) * 0.06 + Math.cos(elapsed * 13.1) * 0.06;
  lanternPositions.forEach((lx) => {
    ctx.fillStyle = isVoid ? '#06020a' : '#0e0509';
    ctx.fillRect(lx - 4, FLOOR_Y - 175, 8, 175);
    ctx.fillRect(lx - 22, FLOOR_Y - 175, 44, 6);
    ctx.beginPath();
    ctx.moveTo(lx - 22, FLOOR_Y - 150);
    ctx.lineTo(lx, FLOOR_Y - 166);
    ctx.lineTo(lx + 22, FLOOR_Y - 150);
    ctx.closePath();
    ctx.fill();

    const glow = ctx.createRadialGradient(
      lx,
      FLOOR_Y - 132,
      4,
      lx,
      FLOOR_Y - 132,
      84 * flicker,
    );
    if (isVoid) {
      glow.addColorStop(0, 'rgba(245, 208, 254, 0.92)');
      glow.addColorStop(0.35, 'rgba(192, 38, 211, 0.48)');
      glow.addColorStop(1, 'rgba(126, 34, 206, 0)');
    } else {
      glow.addColorStop(0, 'rgba(255, 226, 130, 0.95)');
      glow.addColorStop(0.35, 'rgba(255, 145, 50, 0.45)');
      glow.addColorStop(1, 'rgba(255, 110, 20, 0)');
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, FLOOR_Y - 132, 84 * flicker, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isVoid ? '#e879f9' : '#ffd670';
    ctx.fillRect(lx - 11, FLOOR_Y - 148, 22, 30);
    ctx.strokeStyle = isVoid ? '#08030e' : '#12060c';
    ctx.lineWidth = 2;
    ctx.strokeRect(lx - 11, FLOOR_Y - 148, 22, 30);
  });

  // 8. Flat Dojo Floor with sunset OR void eclipse sheen & plank lines
  const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, height);
  if (isVoid) {
    floorGrad.addColorStop(0, '#12071e');
    floorGrad.addColorStop(0.18, '#0b0413');
    floorGrad.addColorStop(1, '#040208');
  } else {
    floorGrad.addColorStop(0, '#1e0e14');
    floorGrad.addColorStop(0.18, '#13080d');
    floorGrad.addColorStop(1, '#080407');
  }
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, FLOOR_Y, width, height - FLOOR_Y);

  const floorSheen = ctx.createRadialGradient(
    sunX,
    FLOOR_Y + 8,
    20,
    sunX,
    FLOOR_Y + 25,
    460,
  );
  if (isVoid) {
    floorSheen.addColorStop(0, 'rgba(192, 38, 211, 0.25)');
    floorSheen.addColorStop(0.55, 'rgba(126, 34, 206, 0.11)');
    floorSheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    floorSheen.addColorStop(0, 'rgba(255, 165, 70, 0.25)');
    floorSheen.addColorStop(0.55, 'rgba(220, 90, 40, 0.1)');
    floorSheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = floorSheen;
  ctx.fillRect(0, FLOOR_Y, width, height - FLOOR_Y);

  ctx.fillStyle = isVoid
    ? 'rgba(232, 121, 249, 0.36)'
    : 'rgba(255, 180, 95, 0.35)';
  ctx.fillRect(0, FLOOR_Y, width, 2);

  ctx.strokeStyle = isVoid
    ? 'rgba(192, 132, 252, 0.09)'
    : 'rgba(255, 160, 90, 0.08)';
  ctx.lineWidth = 1.5;
  for (let i = -8; i <= 8; i++) {
    const topX = width * 0.5 + i * 75;
    const botX = width * 0.5 + i * 165;
    ctx.beginPath();
    ctx.moveTo(topX, FLOOR_Y + 2);
    ctx.lineTo(botX, height);
    ctx.stroke();
  }
  [FLOOR_Y + 24, FLOOR_Y + 58, FLOOR_Y + 102].forEach((py) => {
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(width, py);
    ctx.stroke();
  });
}

function drawBambooForestBackdrop(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  width: number,
  height: number,
) {
  // Periodic distant lightning flash (~7.5s cycle, crisp double-pulse)
  const cycle = elapsed % 7.5;
  const flash1 =
    cycle > 1.1 && cycle < 1.32 ? Math.sin(((cycle - 1.1) / 0.22) * Math.PI) : 0;
  const flash2 =
    cycle > 1.42 && cycle < 1.6 ? Math.sin(((cycle - 1.42) / 0.18) * Math.PI) * 0.72 : 0;
  const lightning = Math.max(flash1, flash2);

  // 1. Stormy teal-slate gradient sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  skyGrad.addColorStop(0, '#040a0e');
  skyGrad.addColorStop(0.36, '#0c1c22');
  skyGrad.addColorStop(0.72, '#173339');
  skyGrad.addColorStop(1, '#254a4d');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, FLOOR_Y);

  // Atmospheric moon-cloud diffusion behind fog
  const cloudGlow = ctx.createRadialGradient(
    width * 0.52,
    FLOOR_Y - 210,
    25,
    width * 0.52,
    FLOOR_Y - 210,
    430,
  );
  cloudGlow.addColorStop(0, `rgba(165, 243, 252, ${0.18 + lightning * 0.26})`);
  cloudGlow.addColorStop(0.5, `rgba(71, 140, 146, ${0.1 + lightning * 0.16})`);
  cloudGlow.addColorStop(1, 'rgba(15, 38, 43, 0)');
  ctx.fillStyle = cloudGlow;
  ctx.fillRect(0, 0, width, FLOOR_Y);

  // Distant lightning bolt & sky flash
  if (lightning > 0.04) {
    ctx.fillStyle = `rgba(207, 250, 254, ${lightning * 0.22})`;
    ctx.fillRect(0, 0, width, FLOOR_Y);

    ctx.save();
    ctx.strokeStyle = `rgba(224, 242, 254, ${lightning * 0.9})`;
    ctx.lineWidth = 2.6;
    const lx = width * 0.68;
    ctx.beginPath();
    ctx.moveTo(lx, 18);
    ctx.lineTo(lx - 26, 95);
    ctx.lineTo(lx + 12, 132);
    ctx.lineTo(lx - 34, 232);
    ctx.lineTo(lx - 8, 282);
    ctx.stroke();

    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(lx + 12, 132);
    ctx.lineTo(lx + 42, 198);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Far misty ridge
  ctx.fillStyle = '#0c1c20';
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y);
  ctx.lineTo(0, 420);
  ctx.lineTo(180, 380);
  ctx.lineTo(390, 430);
  ctx.lineTo(620, 365);
  ctx.lineTo(860, 420);
  ctx.lineTo(1090, 375);
  ctx.lineTo(width, 415);
  ctx.lineTo(width, FLOOR_Y);
  ctx.closePath();
  ctx.fill();

  // 3. Two-layer swaying bamboo silhouettes
  const drawBambooLayer = (
    stalks: Array<{x: number; w: number; tilt: number; phase: number; h: number}>,
    color: string,
    nodeColor: string,
    swayAmp: number,
  ) => {
    stalks.forEach((s, idx) => {
      const sway =
        Math.sin(elapsed * 1.45 + s.phase) * swayAmp +
        Math.cos(elapsed * 0.7 + idx) * (swayAmp * 0.35);
      const segments = 6;
      const segH = s.h / segments;

      ctx.strokeStyle = color;
      ctx.lineWidth = s.w;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(s.x, FLOOR_Y);
      for (let seg = 1; seg <= segments; seg++) {
        const t = seg / segments;
        const bend = t * t * (s.tilt + sway);
        ctx.lineTo(s.x + bend, FLOOR_Y - seg * segH);
      }
      ctx.stroke();

      // Bamboo joint rings & swaying leaf clusters
      for (let seg = 1; seg < segments; seg++) {
        const t = seg / segments;
        const nx = s.x + t * t * (s.tilt + sway);
        const ny = FLOOR_Y - seg * segH;
        ctx.fillStyle = nodeColor;
        ctx.fillRect(nx - s.w * 0.65, ny - 1.5, s.w * 1.3, 3);

        if (seg >= 2 && (seg + idx) % 2 === 0) {
          const dir = (seg + idx) % 4 === 0 ? 1 : -1;
          const leafSway = Math.sin(elapsed * 2.5 + seg + s.phase) * 4;
          ctx.fillStyle = color;
          for (let l = 0; l < 3; l++) {
            ctx.beginPath();
            ctx.moveTo(nx, ny);
            ctx.quadraticCurveTo(
              nx + dir * (20 + l * 8),
              ny - 10 + l * 6 + leafSway,
              nx + dir * (38 + l * 9),
              ny + 4 + l * 9 + leafSway,
            );
            ctx.quadraticCurveTo(
              nx + dir * (18 + l * 6),
              ny + 3 + l * 4,
              nx,
              ny,
            );
            ctx.fill();
          }
        }
      }
    });
  };

  const farStalks = [
    {x: 85, w: 7, tilt: -10, phase: 0.2, h: 520},
    {x: 210, w: 8, tilt: 12, phase: 1.4, h: 540},
    {x: 345, w: 6, tilt: -8, phase: 2.3, h: 500},
    {x: 495, w: 8, tilt: 14, phase: 0.9, h: 530},
    {x: 640, w: 7, tilt: -6, phase: 1.9, h: 515},
    {x: 785, w: 8, tilt: 10, phase: 3.1, h: 545},
    {x: 935, w: 6, tilt: -12, phase: 0.6, h: 510},
    {x: 1075, w: 8, tilt: 8, phase: 2.6, h: 535},
    {x: 1205, w: 7, tilt: -14, phase: 1.2, h: 520},
  ];
  drawBambooLayer(farStalks, '#0b191d', '#152e34', 9);

  // Mist band separating far and near bamboo
  const forestMist = ctx.createLinearGradient(0, 390, 0, FLOOR_Y);
  forestMist.addColorStop(0, 'rgba(103, 232, 249, 0)');
  forestMist.addColorStop(1, `rgba(115, 200, 205, ${0.22 + lightning * 0.16})`);
  ctx.fillStyle = forestMist;
  ctx.fillRect(0, 390, width, FLOOR_Y - 390);

  const nearStalks = [
    {x: 36, w: 15, tilt: 14, phase: 0.4, h: 580},
    {x: 138, w: 12, tilt: -12, phase: 2.0, h: 560},
    {x: 278, w: 11, tilt: 8, phase: 1.1, h: 575},
    {x: 1015, w: 12, tilt: -10, phase: 2.8, h: 575},
    {x: 1152, w: 14, tilt: 12, phase: 0.7, h: 580},
    {x: 1248, w: 16, tilt: -14, phase: 1.7, h: 585},
  ];
  drawBambooLayer(nearStalks, '#060d10', '#102227', 13);

  // 4. Wet stone courtyard floor with subtle reflections
  const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, height);
  floorGrad.addColorStop(0, '#102026');
  floorGrad.addColorStop(0.25, '#091317');
  floorGrad.addColorStop(1, '#04080a');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, FLOOR_Y, width, height - FLOOR_Y);

  // Subtle wet sky & lightning sheen across stone surface
  const wetSheen = ctx.createRadialGradient(
    width * 0.5,
    FLOOR_Y + 12,
    30,
    width * 0.5,
    FLOOR_Y + 35,
    520,
  );
  wetSheen.addColorStop(
    0,
    `rgba(165, 243, 252, ${0.2 + lightning * 0.28})`,
  );
  wetSheen.addColorStop(0.55, `rgba(56, 130, 145, ${0.1 + lightning * 0.12})`);
  wetSheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = wetSheen;
  ctx.fillRect(0, FLOOR_Y, width, height - FLOOR_Y);

  // Vertical bamboo shadow/light shimmer lines on wet stone
  farStalks.forEach((s, idx) => {
    ctx.fillStyle = `rgba(125, 211, 252, ${0.04 + lightning * 0.06})`;
    ctx.fillRect(s.x - 4 + (idx % 3), FLOOR_Y + 6, 8, height - FLOOR_Y - 12);
  });

  ctx.fillStyle = `rgba(165, 243, 252, ${0.34 + lightning * 0.3})`;
  ctx.fillRect(0, FLOOR_Y, width, 2);

  // Stone slab seams
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.08)';
  ctx.lineWidth = 1.5;
  for (let i = -7; i <= 7; i++) {
    const topX = width * 0.5 + i * 95;
    const botX = width * 0.5 + i * 185;
    ctx.beginPath();
    ctx.moveTo(topX, FLOOR_Y + 2);
    ctx.lineTo(botX, height);
    ctx.stroke();
  }
  [FLOOR_Y + 28, FLOOR_Y + 70].forEach((py) => {
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(width, py);
    ctx.stroke();
  });

  // 5. Slanted falling rain streaks + floor splash ripples (capped & path-batched for mobile 60fps)
  ctx.save();
  ctx.lineWidth = 1.15;
  ctx.strokeStyle = `rgba(186, 230, 253, ${0.24 + lightning * 0.14})`;
  ctx.beginPath();
  for (let i = 0; i < 42; i++) {
    const speed = 780 + (i % 5) * 95;
    const progress = ((elapsed * speed + i * 79) % (FLOOR_Y + 60)) / (FLOOR_Y + 60);
    const ry = progress * (FLOOR_Y + 30) - 20;
    const baseRx = ((i * 197 + 43) % (width + 180)) - 40;
    const rx = ((baseRx - progress * 115 + width + 180) % (width + 120)) - 60;
    const len = 18 + (i % 4) * 7;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - len * 0.24, ry + len);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(165, 243, 252, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 42; i += 6) {
    const splashPhase = (elapsed * 3.1 + i * 0.43) % 1;
    const sx = ((i * 229) % (width - 80)) + 40;
    const sy = FLOOR_Y + 8 + (i % 4) * 14;
    const rx = 3 + splashPhase * 11;
    ctx.moveTo(sx + rx, sy);
    ctx.ellipse(sx, sy, rx, 1 + splashPhase * 2.5, 0, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.restore();
}

function drawVolcanicForgeBackdrop(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  width: number,
  height: number,
) {
  const pulse = 0.85 + Math.sin(elapsed * 2.3) * 0.15;

  // 1. Smoky obsidian cavern sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  skyGrad.addColorStop(0, '#070304');
  skyGrad.addColorStop(0.38, '#1b0706');
  skyGrad.addColorStop(0.75, '#451009');
  skyGrad.addColorStop(1, '#7c200c');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, FLOOR_Y);

  // Magma furnace horizon glow
  const magmaBloom = ctx.createRadialGradient(
    width * 0.5,
    FLOOR_Y + 10,
    40,
    width * 0.5,
    FLOOR_Y - 20,
    560,
  );
  magmaBloom.addColorStop(0, `rgba(255, 130, 35, ${0.42 * pulse})`);
  magmaBloom.addColorStop(0.45, `rgba(220, 48, 18, ${0.24 * pulse})`);
  magmaBloom.addColorStop(1, 'rgba(60, 10, 4, 0)');
  ctx.fillStyle = magmaBloom;
  ctx.fillRect(0, 0, width, FLOOR_Y);

  // 2. Hanging cavern stalactites & ceiling arch
  ctx.fillStyle = '#090405';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, 135);
  ctx.lineTo(1185, 84);
  ctx.lineTo(1125, 165);
  ctx.lineTo(1040, 62);
  ctx.lineTo(940, 118);
  ctx.lineTo(860, 44);
  ctx.lineTo(740, 92);
  ctx.lineTo(640, 34);
  ctx.lineTo(540, 88);
  ctx.lineTo(430, 48);
  ctx.lineTo(340, 124);
  ctx.lineTo(240, 56);
  ctx.lineTo(145, 160);
  ctx.lineTo(85, 92);
  ctx.lineTo(0, 145);
  ctx.closePath();
  ctx.fill();

  // 3. Jagged obsidian cavern ridges
  ctx.fillStyle = '#1b0807';
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y);
  ctx.lineTo(0, 390);
  ctx.lineTo(110, 300);
  ctx.lineTo(225, 378);
  ctx.lineTo(355, 282);
  ctx.lineTo(485, 395);
  ctx.lineTo(640, 330);
  ctx.lineTo(790, 392);
  ctx.lineTo(925, 275);
  ctx.lineTo(1065, 372);
  ctx.lineTo(1180, 298);
  ctx.lineTo(width, 380);
  ctx.lineTo(width, FLOOR_Y);
  ctx.closePath();
  ctx.fill();

  // Midground obsidian spires + distant forge arch
  ctx.fillStyle = '#0d0405';
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y);
  ctx.lineTo(0, 450);
  ctx.lineTo(165, 395);
  ctx.lineTo(290, 470);
  ctx.lineTo(465, 442);
  ctx.lineTo(560, 360);
  ctx.lineTo(720, 360);
  ctx.lineTo(815, 442);
  ctx.lineTo(990, 468);
  ctx.lineTo(1120, 392);
  ctx.lineTo(width, 445);
  ctx.lineTo(width, FLOOR_Y);
  ctx.closePath();
  ctx.fill();

  // Glowing forge crucible slit in center background
  ctx.save();
  ctx.fillStyle = `rgba(251, 146, 60, ${0.42 + pulse * 0.25})`;
  ctx.fillRect(width * 0.5 - 32, 392, 64, 96);
  ctx.fillStyle = '#0d0405';
  ctx.fillRect(width * 0.5 - 18, 392, 36, 96);
  ctx.restore();

  // 4. Dark stone bridge floor with glowing magma cracks underneath
  const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, height);
  floorGrad.addColorStop(0, '#1d0c0b');
  floorGrad.addColorStop(0.25, '#110606');
  floorGrad.addColorStop(1, '#070203');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, FLOOR_Y, width, height - FLOOR_Y);

  // Magma glow pooling under the bridge edge
  const underGlow = ctx.createLinearGradient(0, FLOOR_Y, 0, height);
  underGlow.addColorStop(0, `rgba(251, 146, 60, ${0.22 * pulse})`);
  underGlow.addColorStop(0.5, `rgba(234, 88, 12, ${0.14 * pulse})`);
  underGlow.addColorStop(1, 'rgba(124, 45, 18, 0.28)');
  ctx.fillStyle = underGlow;
  ctx.fillRect(0, FLOOR_Y, width, height - FLOOR_Y);

  // Glowing magma cracks across the stone bridge floor
  ctx.save();
  ctx.strokeStyle = `rgba(251, 146, 60, ${0.65 * pulse})`;
  ctx.lineWidth = 3;
  const crackSeeds = [-440, -240, -70, 110, 295, 470];
  crackSeeds.forEach((offset, idx) => {
    const cx = width * 0.5 + offset;
    ctx.beginPath();
    ctx.moveTo(cx, FLOOR_Y + 4);
    ctx.lineTo(cx + (idx % 2 === 0 ? 22 : -18), FLOOR_Y + 34);
    ctx.lineTo(cx + (idx % 2 === 0 ? -12 : 24), FLOOR_Y + 72);
    ctx.lineTo(cx + offset * 0.25, height);
    ctx.stroke();
  });
  ctx.strokeStyle = `rgba(254, 240, 138, ${0.55 * pulse})`;
  ctx.lineWidth = 1.2;
  crackSeeds.forEach((offset, idx) => {
    const cx = width * 0.5 + offset;
    ctx.beginPath();
    ctx.moveTo(cx, FLOOR_Y + 4);
    ctx.lineTo(cx + (idx % 2 === 0 ? 22 : -18), FLOOR_Y + 34);
    ctx.lineTo(cx + (idx % 2 === 0 ? -12 : 24), FLOOR_Y + 72);
    ctx.stroke();
  });
  ctx.restore();

  ctx.fillStyle = `rgba(251, 146, 60, ${0.42 + pulse * 0.16})`;
  ctx.fillRect(0, FLOOR_Y, width, 2);

  // Bridge stone joints
  ctx.strokeStyle = 'rgba(251, 146, 60, 0.09)';
  ctx.lineWidth = 1.5;
  for (let i = -7; i <= 7; i++) {
    const topX = width * 0.5 + i * 95;
    const botX = width * 0.5 + i * 175;
    ctx.beginPath();
    ctx.moveTo(topX, FLOOR_Y + 2);
    ctx.lineTo(botX, height);
    ctx.stroke();
  }

  // 5. Drifting upward ember sparks (capped for mobile 60fps)
  ctx.save();
  for (let i = 0; i < 22; i++) {
    const progress = (elapsed * (0.14 + (i % 5) * 0.035) + i * 0.19) % 1;
    const ex = (i * 157 + Math.sin(elapsed * 1.9 + i) * 34 + width) % width;
    const ey = FLOOR_Y + 25 - progress * (FLOOR_Y - 60);
    const alpha = Math.sin(progress * Math.PI) * 0.85;
    const radius = 1.6 + (i % 3) * 0.9;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = i % 3 === 0 ? '#fef08a' : '#fb923c';
    ctx.beginPath();
    ctx.arc(ex, ey, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCloudPagodaBackdrop(
  ctx: CanvasRenderingContext2D,
  elapsed: number,
  width: number,
  height: number,
) {
  const moonX = width * 0.5;
  const moonY = FLOOR_Y - 215;

  // 1. Deep moonlit indigo night sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  skyGrad.addColorStop(0, '#030612');
  skyGrad.addColorStop(0.35, '#09142c');
  skyGrad.addColorStop(0.7, '#13264c');
  skyGrad.addColorStop(1, '#213c6b');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, FLOOR_Y);

  // Subtle twinkling stars in upper sky
  for (let i = 0; i < 28; i++) {
    const sx = (i * 193 + 47) % width;
    const sy = 22 + ((i * 83) % 210);
    const twinkle = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(elapsed * 2.2 + i * 1.7));
    ctx.fillStyle = `rgba(226, 232, 240, ${twinkle})`;
    ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1.5, i % 4 === 0 ? 2 : 1.5);
  }

  // 2. Full Moon & cool silver-azure halo
  const moonHalo = ctx.createRadialGradient(moonX, moonY, 45, moonX, moonY, 390);
  moonHalo.addColorStop(0, 'rgba(224, 242, 254, 0.85)');
  moonHalo.addColorStop(0.24, 'rgba(125, 211, 252, 0.36)');
  moonHalo.addColorStop(0.58, 'rgba(56, 189, 248, 0.12)');
  moonHalo.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = moonHalo;
  ctx.fillRect(0, 0, width, FLOOR_Y);

  ctx.save();
  ctx.fillStyle = '#f0f9ff';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle moon craters
  ctx.fillStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.beginPath();
  ctx.arc(moonX - 24, moonY - 16, 18, 0, Math.PI * 2);
  ctx.arc(moonX + 26, moonY + 18, 14, 0, Math.PI * 2);
  ctx.arc(moonX + 10, moonY - 32, 9, 0, Math.PI * 2);
  ctx.fill();

  // 3. High-altitude distant peaks
  ctx.fillStyle = '#0d1a34';
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y);
  ctx.lineTo(0, 440);
  ctx.lineTo(145, 368);
  ctx.lineTo(295, 428);
  ctx.lineTo(445, 392);
  ctx.lineTo(640, 445);
  ctx.lineTo(835, 385);
  ctx.lineTo(995, 430);
  ctx.lineTo(1145, 362);
  ctx.lineTo(width, 420);
  ctx.lineTo(width, FLOOR_Y);
  ctx.closePath();
  ctx.fill();

  // 4. Drifting cloud mist layer 1 (behind pagoda)
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 270 - elapsed * 18) % (width + 360) + (width + 360)) % (width + 360) - 180;
    const cy = 468 + (i % 2) * 26;
    const mistGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 190);
    mistGrad.addColorStop(0, 'rgba(186, 230, 253, 0.22)');
    mistGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = mistGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 210, 48, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Silhouetted multi-tier Cloud Pagoda roof centered
  const px = width * 0.5;
  ctx.fillStyle = '#070d1b';
  // Pagoda spire & finial
  ctx.fillRect(px - 3, FLOOR_Y - 325, 6, 46);
  ctx.beginPath();
  ctx.arc(px, FLOOR_Y - 328, 6, 0, Math.PI * 2);
  ctx.fill();

  const drawTierRoof = (topY: number, halfW: number, heightRoof: number, bodyW: number, bodyH: number) => {
    ctx.fillStyle = '#070d1b';
    ctx.fillRect(px - bodyW * 0.5, topY + heightRoof - 2, bodyW, bodyH);
    ctx.beginPath();
    ctx.moveTo(px - halfW * 0.52, topY + 6);
    ctx.quadraticCurveTo(px - halfW * 0.85, topY + heightRoof - 2, px - halfW, topY + heightRoof - 10);
    ctx.quadraticCurveTo(px - halfW * 0.65, topY + heightRoof + 6, px, topY + heightRoof + 4);
    ctx.quadraticCurveTo(px + halfW * 0.65, topY + heightRoof + 6, px + halfW, topY + heightRoof - 10);
    ctx.quadraticCurveTo(px + halfW * 0.85, topY + heightRoof - 2, px + halfW * 0.52, topY + 6);
    ctx.lineTo(px, topY);
    ctx.closePath();
    ctx.fill();

    // Moonlit rim along upper eaves
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px - halfW, topY + heightRoof - 10);
    ctx.quadraticCurveTo(px - halfW * 0.55, topY + heightRoof - 4, px, topY);
    ctx.quadraticCurveTo(px + halfW * 0.55, topY + heightRoof - 4, px + halfW, topY + heightRoof - 10);
    ctx.stroke();
  };

  drawTierRoof(FLOOR_Y - 280, 108, 28, 86, 46);
  drawTierRoof(FLOOR_Y - 216, 146, 32, 126, 56);
  drawTierRoof(FLOOR_Y - 140, 194, 38, 174, 104);

  // Subtle glowing shoji paper windows inside pagoda
  ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
  ctx.fillRect(px - 28, FLOOR_Y - 180, 56, 24);
  ctx.fillRect(px - 44, FLOOR_Y - 94, 88, 36);

  // Drifting mist band across pagoda base
  const lowerMist = ctx.createLinearGradient(0, FLOOR_Y - 95, 0, FLOOR_Y);
  lowerMist.addColorStop(0, 'rgba(148, 197, 255, 0)');
  lowerMist.addColorStop(1, 'rgba(186, 230, 253, 0.25)');
  ctx.fillStyle = lowerMist;
  ctx.fillRect(0, FLOOR_Y - 95, width, 95);

  // 6. Moonlit rooftop terrace floor
  const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, height);
  floorGrad.addColorStop(0, '#101d36');
  floorGrad.addColorStop(0.24, '#091122');
  floorGrad.addColorStop(1, '#040811');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, FLOOR_Y, width, height - FLOOR_Y);

  const moonFloorSheen = ctx.createRadialGradient(
    moonX,
    FLOOR_Y + 10,
    25,
    moonX,
    FLOOR_Y + 30,
    470,
  );
  moonFloorSheen.addColorStop(0, 'rgba(186, 230, 253, 0.24)');
  moonFloorSheen.addColorStop(0.6, 'rgba(56, 189, 248, 0.09)');
  moonFloorSheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = moonFloorSheen;
  ctx.fillRect(0, FLOOR_Y, width, height - FLOOR_Y);

  ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
  ctx.fillRect(0, FLOOR_Y, width, 2);

  ctx.strokeStyle = 'rgba(186, 230, 253, 0.09)';
  ctx.lineWidth = 1.5;
  for (let i = -8; i <= 8; i++) {
    const topX = width * 0.5 + i * 80;
    const botX = width * 0.5 + i * 165;
    ctx.beginPath();
    ctx.moveTo(topX, FLOOR_Y + 2);
    ctx.lineTo(botX, height);
    ctx.stroke();
  }
  [FLOOR_Y + 26, FLOOR_Y + 66].forEach((py) => {
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(width, py);
    ctx.stroke();
  });

  // 7. Floating wind-swept leaves drifting across the sky
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const progress = (elapsed * (0.12 + (i % 4) * 0.03) + i * 0.17) % 1;
    const lx = progress * (width + 120) - 60;
    const ly =
      90 +
      ((i * 71) % 410) +
      Math.sin(elapsed * 2.1 + i * 1.4) * 26;
    const rot = elapsed * 1.8 * (i % 2 === 0 ? 1 : -1) + i;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(167, 243, 208, 0.45)'
        : 'rgba(186, 230, 253, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  _elapsed: number,
  width = ARENA_WIDTH,
  height = ARENA_HEIGHT,
  theme: ArenaStageId = 'sunset',
) {
  const scaledFloorY = Math.round((FLOOR_Y / ARENA_HEIGHT) * height);
  drawPainterlyArenaBackdrop(ctx, theme, width, height, scaledFloorY);
}

export function renderArenaThumbnail(
  ctx: CanvasRenderingContext2D,
  arenaId: ArenaStageId,
  width: number,
  height: number,
  elapsed = 2.4,
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.scale(width / ARENA_WIDTH, height / ARENA_HEIGHT);
  drawBackdrop(ctx, elapsed, ARENA_WIDTH, ARENA_HEIGHT, arenaId);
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
) {
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;

  const hiltEnd = {x: base.x + ux * 12, y: base.y + uy * 12};

  // Hilt
  ctx.strokeStyle = '#070609';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(hiltEnd.x, hiltEnd.y);
  ctx.stroke();

  // Crossguard
  ctx.strokeStyle = isEnergized ? accentSecondary : '#18141c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hiltEnd.x - nx * 6, hiltEnd.y - ny * 6);
  ctx.lineTo(hiltEnd.x + nx * 6, hiltEnd.y + ny * 6);
  ctx.stroke();

  // Sharp curved dagger blade
  ctx.fillStyle = '#070609';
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

  // Translucent white-green wind edge
  ctx.save();
  ctx.strokeStyle = isActiveGlow ? '#ecfdf5' : accentPrimary;
  ctx.lineWidth = isActiveGlow ? 2.6 : 1.8;
  ctx.beginPath();
  ctx.moveTo(hiltEnd.x + nx * 2.5, hiltEnd.y + ny * 2.5);
  ctx.quadraticCurveTo(
    (hiltEnd.x + tip.x) * 0.5 + nx * 4.2,
    (hiltEnd.y + tip.y) * 0.5 + ny * 4.2,
    tip.x,
    tip.y,
  );
  ctx.stroke();
  ctx.restore();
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
) {
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;

  const hiltEnd = {x: base.x + ux * 13, y: base.y + uy * 13};

  // Hilt & pommel
  ctx.strokeStyle = '#070609';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(hiltEnd.x, hiltEnd.y);
  ctx.stroke();

  // Curved trident sai crossguard prongs
  ctx.strokeStyle = isEnergized ? accentSecondary : '#cbd5e1';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(hiltEnd.x - nx * 8 + ux * 9, hiltEnd.y - ny * 8 + uy * 9);
  ctx.quadraticCurveTo(
    hiltEnd.x - nx * 8,
    hiltEnd.y - ny * 8,
    hiltEnd.x,
    hiltEnd.y,
  );
  ctx.quadraticCurveTo(
    hiltEnd.x + nx * 8,
    hiltEnd.y + ny * 8,
    hiltEnd.x + nx * 8 + ux * 9,
    hiltEnd.y + ny * 8 + uy * 9,
  );
  ctx.stroke();

  // Sleek central frost spike
  ctx.fillStyle = '#090d14';
  ctx.beginPath();
  ctx.moveTo(hiltEnd.x - nx * 2.6, hiltEnd.y - ny * 2.6);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(hiltEnd.x + nx * 2.6, hiltEnd.y + ny * 2.6);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = isActiveGlow ? '#f0f9ff' : accentSecondary;
  ctx.lineWidth = isActiveGlow ? 2.4 : 1.7;
  ctx.beginPath();
  ctx.moveTo(hiltEnd.x, hiltEnd.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();
  ctx.restore();
}

function drawWeapon(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  pose: WorldPose,
  facing: 1 | -1,
  elapsed: number,
  isEnergized: boolean,
  isActiveGlow: boolean,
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

  ctx.save();

  if (style === 'fire') {
    const gripLen = 20;
    const guardPos = {x: base.x + ux * gripLen, y: base.y + uy * gripLen};
    const midPos = {
      x: (guardPos.x + tip.x) * 0.5 + nx * 4,
      y: (guardPos.y + tip.y) * 0.5 + ny * 4,
    };

    ctx.strokeStyle = '#070609';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(guardPos.x, guardPos.y);
    ctx.stroke();

    ctx.strokeStyle = isEnergized ? spec.accentSecondary : '#181218';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(guardPos.x - nx * 8, guardPos.y - ny * 8);
    ctx.lineTo(guardPos.x + nx * 8, guardPos.y + ny * 8);
    ctx.stroke();

    ctx.fillStyle = '#050507';
    ctx.beginPath();
    ctx.moveTo(guardPos.x - nx * 3.2, guardPos.y - ny * 3.2);
    ctx.quadraticCurveTo(midPos.x - nx * 2.6, midPos.y - ny * 2.6, tip.x, tip.y);
    ctx.quadraticCurveTo(
      midPos.x + nx * 3.2,
      midPos.y + ny * 3.2,
      guardPos.x + nx * 2.6,
      guardPos.y + ny * 2.6,
    );
    ctx.closePath();
    ctx.fill();

    // Iconic crimson-edged katana spine & white-hot energized edge
    ctx.save();
    ctx.strokeStyle = isActiveGlow ? '#fff7d6' : '#ef4444';
    ctx.lineWidth = isActiveGlow ? 3.2 : 2.1;
    ctx.beginPath();
    ctx.moveTo(guardPos.x + nx * 2.3, guardPos.y + ny * 2.3);
    ctx.quadraticCurveTo(midPos.x + nx * 2.9, midPos.y + ny * 2.9, tip.x, tip.y);
    ctx.stroke();
    ctx.restore();
  } else if (style === 'earth') {
    const headCenter = {
      x: base.x + ux * (len - 12),
      y: base.y + uy * (len - 12),
    };

    ctx.strokeStyle = '#070609';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    const hw = 18;
    const hh = 25;
    ctx.fillStyle = '#070609';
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

    // Iconic iron kanabo studs/spikes protruding along both faces & shaft
    ctx.fillStyle = '#050507';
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

    ctx.save();
    ctx.strokeStyle = isActiveGlow ? '#fef08a' : spec.accentPrimary;
    ctx.lineWidth = isActiveGlow ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(headCenter.x - nx * (hh - 4), headCenter.y - ny * (hh - 4));
    ctx.lineTo(headCenter.x + ux * 9, headCenter.y + uy * 9);
    ctx.lineTo(headCenter.x + nx * (hh - 4), headCenter.y + ny * (hh - 4));
    ctx.stroke();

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
    ctx.restore();
  } else if (style === 'water') {
    // Chained Spear: long shaft + leaf spearhead + flowing chain links from butt to off-hand
    const bladeStart = {x: tip.x - ux * 32, y: tip.y - uy * 32};

    // Flowing chain connecting spear butt (base) toward backHand
    const ctrlX = (base.x + pose.backHand.x) * 0.5 - 16 * facing;
    const ctrlY =
      Math.max(base.y, pose.backHand.y) + 22 + Math.sin(elapsed * 8) * 5;
    ctx.save();
    ctx.strokeStyle = '#070609';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(ctrlX, ctrlY, pose.backHand.x, pose.backHand.y);
    ctx.stroke();

    // Subtle glowing water-sheen along chain
    ctx.strokeStyle = isActiveGlow
      ? 'rgba(103, 232, 249, 0.85)'
      : 'rgba(6, 182, 212, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // Long spear shaft
    ctx.strokeStyle = '#070609';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(bladeStart.x, bladeStart.y);
    ctx.stroke();

    // Decorative tassel ring below spearhead
    ctx.strokeStyle = spec.accentSecondary;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(bladeStart.x - nx * 5, bladeStart.y - ny * 5);
    ctx.lineTo(bladeStart.x + nx * 5, bladeStart.y + ny * 5);
    ctx.stroke();

    // Spearhead silhouette + glowing cyan water edge
    ctx.fillStyle = '#070609';
    ctx.beginPath();
    ctx.moveTo(bladeStart.x - nx * 5.5, bladeStart.y - ny * 5.5);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(bladeStart.x + nx * 5.5, bladeStart.y + ny * 5.5);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = isActiveGlow ? '#cffafe' : spec.accentPrimary;
    ctx.lineWidth = isActiveGlow ? 2.8 : 1.9;
    ctx.beginPath();
    ctx.moveTo(bladeStart.x - nx * 5.5, bladeStart.y - ny * 5.5);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(bladeStart.x + nx * 5.5, bladeStart.y + ny * 5.5);
    ctx.stroke();
    ctx.restore();
  } else if (style === 'void') {
    // Eclipse Blade: long imposing obsidian odachi with crescent guard & dark purple-white aura
    const gripLen = 24;
    const guardPos = {x: base.x + ux * gripLen, y: base.y + uy * gripLen};
    const midPos = {
      x: (guardPos.x + tip.x) * 0.5 + nx * 6.5,
      y: (guardPos.y + tip.y) * 0.5 + ny * 6.5,
    };

    // Long hilt
    ctx.strokeStyle = '#050208';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(guardPos.x, guardPos.y);
    ctx.stroke();

    // Crescent Eclipse guard
    ctx.strokeStyle = isEnergized ? spec.accentSecondary : '#c026d3';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(guardPos.x - nx * 10 - ux * 3, guardPos.y - ny * 10 - uy * 3);
    ctx.quadraticCurveTo(
      guardPos.x + ux * 5,
      guardPos.y + uy * 5,
      guardPos.x + nx * 10 - ux * 3,
      guardPos.y + ny * 10 - uy * 3,
    );
    ctx.stroke();

    // Obsidian blade body with serrated sawtooth dorsal profile
    ctx.fillStyle = '#050507';
    ctx.beginPath();
    ctx.moveTo(guardPos.x - nx * 4.2, guardPos.y - ny * 4.2);
    ctx.quadraticCurveTo(midPos.x - nx * 3.2, midPos.y - ny * 3.2, tip.x, tip.y);
    ctx.quadraticCurveTo(
      midPos.x + nx * 4.6,
      midPos.y + ny * 4.6,
      guardPos.x + nx * 3.8,
      guardPos.y + ny * 3.8,
    );
    ctx.closePath();
    ctx.fill();

    // Jagged sawtooth serrations along the outer edge of the Eclipse greatsword
    for (let s = 1; s <= 6; s++) {
      const f = s / 7.2;
      const omt = 1 - f;
      const ex = omt * omt * (guardPos.x - nx * 3.5) + 2 * omt * f * (midPos.x - nx * 3) + f * f * tip.x;
      const ey = omt * omt * (guardPos.y - ny * 3.5) + 2 * omt * f * (midPos.y - ny * 3) + f * f * tip.y;
      ctx.beginPath();
      ctx.moveTo(ex - ux * 3.6, ey - uy * 3.6);
      ctx.lineTo(ex - ux * 1.2 - nx * 6.4, ey - uy * 1.2 - ny * 6.4);
      ctx.lineTo(ex + ux * 2.4, ey + uy * 2.4);
      ctx.closePath();
      ctx.fill();
    }

    // Luminous dark purple-white edge
    ctx.save();
    ctx.strokeStyle = isActiveGlow ? '#fdf4ff' : spec.accentSecondary;
    ctx.lineWidth = isActiveGlow ? 3.4 : 2.3;
    ctx.beginPath();
    ctx.moveTo(guardPos.x + nx * 3, guardPos.y + ny * 3);
    ctx.quadraticCurveTo(midPos.x + nx * 4, midPos.y + ny * 4, tip.x, tip.y);
    ctx.stroke();
    ctx.restore();
  } else if (style === 'lightning') {
    // Bo Staff: long tapered obsidian staff with glowing violet-indigo caps & electric arcs
    ctx.strokeStyle = '#07060b';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    // Glowing indigo end caps
    ctx.save();
    ctx.strokeStyle = isActiveGlow ? '#f3e8ff' : spec.accentSecondary;
    ctx.lineWidth = isActiveGlow ? 4.4 : 3.4;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(base.x + ux * 16, base.y + uy * 16);
    ctx.moveTo(tip.x - ux * 18, tip.y - uy * 18);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();

    // Crackling lightning arc along staff during energy/attack
    if (isEnergized || isActiveGlow) {
      ctx.strokeStyle = '#e9d5ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const segs = 5;
      for (let i = 0; i <= segs; i++) {
        const frac = i / segs;
        const jitter =
          i === 0 || i === segs
            ? 0
            : Math.sin(elapsed * 32 + i * 2.3) * 6.5;
        const px = base.x + dx * frac + nx * jitter;
        const py = base.y + dy * frac + ny * jitter;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  } else if (style === 'ice') {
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
    );
  } else if (style === 'light') {
    // Nunchaku: twin hardwood batons linked by a flexible golden chain
    const gripEnd = {x: base.x + ux * 22, y: base.y + uy * 22};
    const swing =
      isActiveGlow || isEnergized
        ? Math.sin(elapsed * 22) * 8
        : Math.sin(elapsed * 5) * 4;
    const secondStart = {
      x: base.x + ux * 31 + nx * swing * 0.4,
      y: base.y + uy * 31 + ny * swing * 0.4,
    };
    const outerTip = {
      x: tip.x + nx * swing,
      y: tip.y + ny * swing,
    };

    // First handle
    ctx.strokeStyle = '#090705';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(gripEnd.x, gripEnd.y);
    ctx.stroke();

    // Golden chain link
    ctx.save();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(gripEnd.x, gripEnd.y);
    ctx.lineTo(secondStart.x, secondStart.y);
    ctx.stroke();
    ctx.restore();

    // Second striking baton
    ctx.strokeStyle = '#090705';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(secondStart.x, secondStart.y);
    ctx.lineTo(outerTip.x, outerTip.y);
    ctx.stroke();

    // Luminous golden end bands
    ctx.save();
    ctx.strokeStyle = isActiveGlow ? '#fefce8' : spec.accentSecondary;
    ctx.lineWidth = isActiveGlow ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(base.x + ux * 7, base.y + uy * 7);
    ctx.moveTo(outerTip.x - ux * 10, outerTip.y - uy * 10);
    ctx.lineTo(outerTip.x, outerTip.y);
    ctx.stroke();
    ctx.restore();
  } else {
    // Wind Style: front dagger (back dagger drawn on back arm)
    drawDagger(
      ctx,
      base,
      tip,
      facing,
      isEnergized,
      isActiveGlow,
      spec.accentPrimary,
      spec.accentSecondary,
    );
  }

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
    isParryFlash?: boolean;
    isSecondWindFlash?: boolean;
    isGlacialMirror?: boolean;
    isGlacialMirrorFlash?: boolean;
    isChilled?: boolean;
    isSolarFlareFlash?: boolean;
    isSuperFreeze?: boolean;
    headgear?: HeadgearId;
    trailStyle?: TrailStyleId;
    clothKey?: string;
  },
) {
  const spec = FIGHTER_SPECS[style];
  const alpha = options?.alpha ?? 1;
  const fill = options?.isHitFlash ? '#fff3e0' : options?.tint ?? '#050507';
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
    const aura = ctx.createRadialGradient(
      pose.weaponTip.x,
      pose.weaponTip.y,
      2,
      pose.weaponTip.x,
      pose.weaponTip.y,
      36,
    );
    aura.addColorStop(0, ench.glowColor);
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(pose.weaponTip.x, pose.weaponTip.y, 36, 0, Math.PI * 2);
    ctx.fill();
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
    const aura = ctx.createRadialGradient(
      pose.chest.x,
      pose.chest.y + 12,
      10,
      pose.chest.x,
      pose.chest.y + 12,
      82,
    );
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
                    : 'rgba(52, 211, 153, 0.24)';
    aura.addColorStop(0, auraColor);
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(pose.chest.x, pose.chest.y + 12, 82, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = fill;

  const voidRim =
    options?.voidStance === 'fire'
      ? 'rgba(255, 100, 40, 0.36)'
      : options?.voidStance === 'earth'
        ? 'rgba(250, 185, 40, 0.36)'
        : options?.voidStance === 'water'
          ? 'rgba(34, 211, 238, 0.38)'
          : options?.voidStance === 'wind'
            ? 'rgba(52, 211, 153, 0.36)'
            : 'rgba(217, 70, 239, 0.3)';

  ctx.strokeStyle = options?.tint
    ? 'transparent'
    : isSuperFreeze
      ? spec.accentSecondary
      : style === 'fire'
        ? 'rgba(255, 130, 65, 0.22)'
        : style === 'earth'
          ? 'rgba(250, 195, 70, 0.22)'
          : style === 'water'
            ? 'rgba(34, 211, 238, 0.24)'
            : style === 'lightning'
              ? 'rgba(196, 181, 253, 0.26)'
              : style === 'ice'
                ? 'rgba(125, 211, 252, 0.28)'
                : style === 'light'
                  ? 'rgba(254, 240, 138, 0.28)'
                  : style === 'void'
                    ? voidRim
                    : 'rgba(167, 243, 208, 0.24)';
  ctx.lineWidth = isSuperFreeze ? 2.4 : style === 'void' ? 1.6 : 1.2;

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
  const isLowGfx = gfx.preset === 'low';
  const innerFold =
    gfx.rimLighting && !options?.tint && !options?.isHitFlash
      ? 'rgba(72, 66, 92, 0.56)'
      : null;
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
    showStroke: !options?.tint,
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
  drawLegGarmentDrape(ctx, style, pose.backHip, pose.backKnee, facing, null);
  if (innerFold && build.garment === 'striker') {
    drawStrikerWrapBands(ctx, pose.backKnee, pose.backFoot, build.shinA * 0.92, build.shinB * 0.92, innerFold);
  }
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
  if ((style === 'wind' || style === 'ice') && !options?.tint && !options?.isDisarmed) {
    if (style === 'ice') {
      drawSai(
        ctx,
        pose.backWeaponBase,
        pose.backWeaponTip,
        facing,
        isEnergized,
        isAttackGlow,
        spec.accentPrimary,
        spec.accentSecondary,
      );
    } else {
      drawDagger(
        ctx,
        pose.backWeaponBase,
        pose.backWeaponTip,
        facing,
        isEnergized,
        isAttackGlow,
        spec.accentPrimary,
        spec.accentSecondary,
      );
    }
  }

  // 3. Sculpted anatomical torso, neck column, shoulder guards & subtle inner armor folds
  ctx.fillStyle = fill;
  drawSculptedTorso(ctx, pose, facing, build, {
    showStroke: !options?.tint,
    innerFoldColor: innerFold,
    accentColor: spec.accentPrimary,
    isTinted: Boolean(options?.tint),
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

  // Kage: Subtle levitating dark-violet mist wisps beneath hovering feet
  if (!options?.tint && style === 'void' && options?.action !== 'ko') {
    ctx.save();
    const baseMistX = pose.pelvis.x;
    const baseMistY = Math.max(pose.frontFoot.y, pose.backFoot.y) + 10;
    for (let mi = 0; mi < 3; mi++) {
      const mPhase = elapsed * 2.8 + mi * 2.1;
      const mx = baseMistX + Math.sin(mPhase) * (16 + mi * 6);
      const my = baseMistY - ((elapsed * 22 + mi * 12) % 24);
      const ma = (1 - ((elapsed * 22 + mi * 12) % 24) / 24) * 0.34;
      ctx.fillStyle = mi % 2 === 0 ? `rgba(192, 38, 211, ${ma})` : `rgba(30, 8, 48, ${ma * 1.4})`;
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
        drawTaperedClothRibbon(ctx, scarfNodes, 4.8, 1.5, fill, spec.accentPrimary, 0.75);
      } else {
        const wave = Math.sin(elapsed * 11 + facing) * 6;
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
      }
    } else if (style !== 'void') {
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
        drawTaperedClothRibbon(ctx, sashNodes, 4.2, 1.4, fill);
      } else {
        const wave = Math.sin(elapsed * 7.5 + facing) * 6;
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
      }
    }
    // Secondary weapon spring attachments: Kaito's spear flowing tassel & Sora's nunchaku luminous cord
    if (ck && !options?.isDisarmed) {
      if (style === 'water') {
        const tNodes = stepClothChain(
          `${ck}_spear_chain`,
          pose.weaponTip.x - (pose.weaponTip.x - pose.weaponBase.x) * 0.24,
          pose.weaponTip.y - (pose.weaponTip.y - pose.weaponBase.y) * 0.24,
          facing,
          elapsed,
          {
            nodes: 4,
            segLen: 8.5,
            gravity: 195,
            windX: activeFrameWindX * 1.9,
            flutterAmp: 230,
            flutterFreq: 13.0,
            restDirY: 0.45,
          },
        );
        ctx.save();
        drawTaperedClothRibbon(ctx, tNodes, 2.8, 0.7, '#22d3ee', '#cffafe', 0.6);
        ctx.restore();
      } else if (style === 'light') {
        const cNodes = stepClothChain(
          `${ck}_nunchaku_cord`,
          pose.frontHand.x,
          pose.frontHand.y,
          facing,
          elapsed,
          {
            nodes: 3,
            segLen: 9,
            gravity: 170,
            windX: activeFrameWindX * 1.4,
            flutterAmp: 260,
            flutterFreq: 15.0,
            restDirY: 0.35,
          },
        );
        ctx.save();
        drawTaperedClothRibbon(ctx, cNodes, 2.1, 0.7, '#fde047', '#fef9c3', 0.6);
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
    innerFold,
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
    innerFold,
  );
  drawLegGarmentDrape(ctx, style, pose.frontHip, pose.frontKnee, facing, innerFold);
  if (innerFold && build.garment === 'striker') {
    drawStrikerWrapBands(ctx, pose.frontKnee, pose.frontFoot, build.shinA, build.shinB, innerFold);
  }
  drawTabiBoot(ctx, pose.frontKnee, pose.frontFoot, facing, build, clampFeet, isGroundedStance, innerFold);

  if (
    !options?.tint &&
    isAttackGlow &&
    (options?.action === 'kick_stand' ||
      options?.action === 'kick_sweep' ||
      options?.action === 'kick_jump' ||
      options?.action === 'kick_knee' ||
      options?.action === 'kick_back_heel' ||
      options?.action === 'kick_handstand_sweep' ||
      options?.action === 'kick_backflip' ||
      options?.action === 'kick_wall_jump' ||
      options?.action === 'wakeup_kick')
  ) {
    ctx.save();
    ctx.strokeStyle = spec.accentSecondary;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pose.frontKnee.x, pose.frontKnee.y);
    ctx.lineTo(pose.frontFoot.x + 8 * facing, pose.frontFoot.y);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Sculpted head silhouette (brow/jawline profile) & distinct elemental martial headgear
  ctx.fillStyle = fill;
  drawSculptedHead(ctx, pose.head, facing, pose.torsoAngle + pose.headTilt, build);

  if (style === 'fire') {
    if (!options?.tint && options?.clothKey && !isLowGfx) {
      const hb = stepClothChain(
        `${options.clothKey}_fire_hb`,
        pose.head.x - 10 * facing,
        pose.head.y - 2,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 12.5,
          gravity: 115,
          windX: activeFrameWindX * 2.0,
          flutterAmp: 235,
          flutterFreq: 11.4,
          restDirY: 0.16,
        },
      );
      drawTaperedClothRibbon(ctx, hb, 3.8, 1.0, fill, 'rgba(255, 130, 65, 0.45)', 0.75);
    } else {
      const flutter = Math.sin(elapsed * 9.5) * 5;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 10 * facing, pose.head.y - 3);
      ctx.quadraticCurveTo(
        pose.head.x - 28 * facing,
        pose.head.y - 6 + flutter * 0.5,
        pose.head.x - 44 * facing,
        pose.head.y + 3 + flutter,
      );
      ctx.lineTo(pose.head.x - 41 * facing, pose.head.y + 9 + flutter);
      ctx.quadraticCurveTo(
        pose.head.x - 24 * facing,
        pose.head.y + 2 + flutter * 0.4,
        pose.head.x - 9 * facing,
        pose.head.y + 2,
      );
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'earth') {
    // Tetsu: kabuto horn crest (broad armored pauldrons already sculpted in drawSculptedTorso)
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 4 * facing, pose.head.y - 10);
    ctx.lineTo(pose.head.x + 12 * facing, pose.head.y - 24);
    ctx.lineTo(pose.head.x + 6 * facing, pose.head.y - 9);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'water') {
    // Sleek wide conical kasa hat silhouette
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 28 * facing, pose.head.y - 3);
    ctx.lineTo(pose.head.x + 2 * facing, pose.head.y - 22);
    ctx.lineTo(pose.head.x + 26 * facing, pose.head.y - 4);
    ctx.quadraticCurveTo(
      pose.head.x,
      pose.head.y - 9,
      pose.head.x - 28 * facing,
      pose.head.y - 3,
    );
    ctx.closePath();
    ctx.fill();
    if (!options?.tint) ctx.stroke();
  } else if (style === 'void') {
    // Void Master: horned obsidian cowl + spring-physics tattered scarf ribbon
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 6 * facing, pose.head.y - 9);
    ctx.lineTo(pose.head.x - 16 * facing, pose.head.y - 25);
    ctx.lineTo(pose.head.x - 2 * facing, pose.head.y - 12);
    ctx.lineTo(pose.head.x + 11 * facing, pose.head.y - 24);
    ctx.lineTo(pose.head.x + 7 * facing, pose.head.y - 9);
    ctx.closePath();
    ctx.fill();

    if (!options?.tint && options?.clothKey) {
      const vNodes = stepClothChain(
        `${options.clothKey}_void_cowl`,
        pose.head.x - 9 * facing,
        pose.head.y + 1,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 15.5,
          gravity: 85,
          windX: activeFrameWindX * 2.0,
          flutterAmp: 240,
          flutterFreq: 9.2,
          restDirY: 0.18,
        },
      );
      drawTaperedClothRibbon(ctx, vNodes, 4.6, 1.3, fill, 'rgba(217, 70, 239, 0.55)', 0.9);
    } else {
      const flutter = Math.sin(elapsed * 8.5) * 7;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 10 * facing, pose.head.y - 2);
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
        pose.head.x - 8 * facing,
        pose.head.y + 4,
      );
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'lightning') {
    // Raiden: swept spiky tempest headband ribbons (spring-driven when clothKey set)
    if (!options?.tint && options?.clothKey) {
      const hbA = stepClothChain(
        `${options.clothKey}_hb_a`,
        pose.head.x - 9 * facing,
        pose.head.y - 4,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 11.5,
          gravity: 75,
          windX: activeFrameWindX * 2.2,
          flutterAmp: 290,
          flutterFreq: 15.2,
          restDirY: -0.18,
        },
      );
      const hbB = stepClothChain(
        `${options.clothKey}_hb_b`,
        pose.head.x - 9 * facing,
        pose.head.y,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 10,
          gravity: 120,
          windX: activeFrameWindX * 2.0,
          flutterAmp: 250,
          flutterFreq: 13.6,
          phaseOffset: 1.3,
          restDirY: 0.12,
        },
      );
      drawTaperedClothRibbon(ctx, hbA, 3.2, 0.8, fill, 'rgba(192, 132, 252, 0.5)', 0.7);
      drawTaperedClothRibbon(ctx, hbB, 2.7, 0.7, fill);
    } else {
      const flutter = Math.sin(elapsed * 14) * 5;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 8 * facing, pose.head.y - 6);
      ctx.lineTo(pose.head.x - 34 * facing, pose.head.y - 16 + flutter * 0.4);
      ctx.lineTo(pose.head.x - 22 * facing, pose.head.y - 5);
      ctx.lineTo(pose.head.x - 42 * facing, pose.head.y + 3 + flutter);
      ctx.lineTo(pose.head.x - 10 * facing, pose.head.y + 2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'ice') {
    // Yuki: frost-shinobi hair crest + spring-driven trailing glacial scarf veil
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 4 * facing, pose.head.y - 10);
    ctx.lineTo(pose.head.x - 16 * facing, pose.head.y - 22);
    ctx.lineTo(pose.head.x - 2 * facing, pose.head.y - 11);
    ctx.closePath();
    ctx.fill();

    if (!options?.tint && options?.clothKey) {
      const veil = stepClothChain(
        `${options.clothKey}_ice_veil`,
        pose.head.x - 8 * facing,
        pose.head.y + 2,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 12,
          gravity: 185,
          windX: activeFrameWindX * 1.8,
          flutterAmp: 175,
          flutterFreq: 8.8,
          restDirY: 0.48,
        },
      );
      drawTaperedClothRibbon(ctx, veil, 3.8, 1.1, fill, 'rgba(125, 211, 252, 0.5)', 0.75);
    } else {
      const flutter = Math.sin(elapsed * 8) * 5;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 9 * facing, pose.head.y - 1);
      ctx.quadraticCurveTo(
        pose.head.x - 26 * facing,
        pose.head.y + 6 + flutter * 0.5,
        pose.head.x - 42 * facing,
        pose.head.y + 18 + flutter,
      );
      ctx.lineTo(pose.head.x - 34 * facing, pose.head.y + 24 + flutter);
      ctx.lineTo(pose.head.x - 8 * facing, pose.head.y + 6);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === 'light') {
    // Sora: temple monk circlet knot & subtle halo band
    ctx.beginPath();
    ctx.arc(pose.head.x - 9 * facing, pose.head.y - 7, 5, 0, Math.PI * 2);
    ctx.fill();
    if (!options?.tint) {
      ctx.save();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.75)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(pose.head.x, pose.head.y, 14.5, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Wind (Hayate): sharp ninja cowl peak + spring-driven twin headband ribbons
    if (!options?.tint && options?.clothKey) {
      const wHb = stepClothChain(
        `${options.clothKey}_wind_hb`,
        pose.head.x - 10 * facing,
        pose.head.y - 3,
        facing,
        elapsed,
        {
          nodes: 4,
          segLen: 10.5,
          gravity: 85,
          windX: activeFrameWindX * 2.3,
          flutterAmp: 275,
          flutterFreq: 14.4,
          restDirY: -0.05,
        },
      );
      drawTaperedClothRibbon(ctx, wHb, 3.1, 0.7, fill, 'rgba(110, 231, 183, 0.45)', 0.65);
    } else {
      const flutter = Math.sin(elapsed * 13) * 6;
      ctx.beginPath();
      ctx.moveTo(pose.head.x - 10 * facing, pose.head.y - 6);
      ctx.lineTo(pose.head.x - 36 * facing, pose.head.y - 11 + flutter * 0.5);
      ctx.lineTo(pose.head.x - 12 * facing, pose.head.y + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 6. Sharp, narrow glowing elemental eye slit tucked cleanly inside the obsidian head (no circular halo)
  if (!options?.tint && options?.action !== 'ko') {
    ctx.save();
    const fireFreezeEye = isSuperFreeze && style === 'fire';
    const kageIntroEye =
      options?.action === 'intro' && style === 'void' && introP >= 0.56 && introP <= 0.94;
    const eyeX = pose.head.x + 6.4 * facing;
    const eyeY = pose.head.y - 1.5;
    const eyeScale = kageIntroEye ? 1.35 : fireFreezeEye ? 1.28 : 0.95;
    ctx.fillStyle = fireFreezeEye ? '#ff2a1f' : kageIntroEye ? '#e879f9' : spec.eyeColor;
    ctx.beginPath();
    ctx.moveTo(eyeX - 3.2 * facing * eyeScale, eyeY - 0.8 * eyeScale);
    ctx.lineTo(eyeX + 4.0 * facing * eyeScale, eyeY - 2.3 * eyeScale);
    ctx.lineTo(eyeX + 2.4 * facing * eyeScale, eyeY + 1.0 * eyeScale);
    ctx.closePath();
    ctx.fill();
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
    ctx.strokeStyle = '#070609';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sayaMouth.x, sayaMouth.y);
    ctx.lineTo(sayaTip.x, sayaTip.y);
    ctx.stroke();

    ctx.strokeStyle = spec.accentPrimary;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(sayaMouth.x - 4 * facing, sayaMouth.y + 1.8);
    ctx.lineTo(sayaMouth.x - 11 * facing, sayaMouth.y + 4.8);
    ctx.stroke();
    ctx.restore();
  }

  if (!options?.tint && !options?.isDisarmed) {
    drawWeapon(ctx, style, pose, facing, elapsed, isEnergized, isAttackGlow);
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
    innerFold,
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
    innerFold,
    build.bracerFlare,
  );
  if (innerFold && build.garment === 'striker') {
    drawStrikerWrapBands(ctx, pose.frontElbow, pose.frontHand, build.forearmA, build.forearmB, innerFold);
  }
  drawHandSilhouette(ctx, pose.frontElbow, pose.frontHand, build, isOpenPalm);

  // 9. Block guard arc flash
  if (options?.isBlock && !options?.tint) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 240, 195, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(
      pose.chest.x + 22 * facing,
      pose.chest.y + 6,
      46,
      facing === 1 ? -0.95 : Math.PI - 0.95,
      facing === 1 ? 0.95 : Math.PI + 0.95,
    );
    ctx.stroke();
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

  // 12. Kazan Ember Counter blazing parry stance ring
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

  // 15. Shockwave Guard Perfect Parry white flash ring
  if (options?.isParryFlash && !options?.tint) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pose.chest.x + 14 * facing, pose.chest.y + 6, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 16. Second Wind radiant surge aura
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

  // 18. Chilled frost rim & crystalline aura on chilled targets
  if (options?.isChilled && !options?.tint) {
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.82)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(
      pose.pelvis.x,
      Math.max(pose.frontFoot.y, pose.backFoot.y) + 2,
      38,
      10,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const dropY = ((elapsed * 45 + i * 28) % 90);
      const dropX = pose.chest.x + Math.sin(elapsed * 3 + i * 2.1) * 26;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.8)';
      ctx.beginPath();
      ctx.arc(dropX, pose.head.y + dropY, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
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

  if (!options?.tint && options?.headgear && options.headgear !== 'none') {
    drawCosmeticHeadgear(
      ctx,
      options.headgear,
      pose.head,
      facing,
      elapsed,
      spec.accentSecondary,
      options.clothKey,
    );
  }

  ctx.restore();
}

function drawTrailList(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  pts: TrailPoint[],
  trailStyle?: TrailStyleId,
  elapsed = 0,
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
    const taper = Math.pow(t, 0.72) * Math.min(1, pts[i].alpha * 1.15);
    const ix = pts[i].x2 + (pts[i].x1 - pts[i].x2) * taper;
    const iy = pts[i].y2 + (pts[i].y1 - pts[i].y2) * taper;
    if (i === n - 1) {
      ctx.lineTo(ix, iy);
    } else if (i > 0) {
      const prevT = (i - 1) / denom;
      const prevTaper = Math.pow(prevT, 0.72) * Math.min(1, pts[i - 1].alpha * 1.15);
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
  ctx.globalAlpha = Math.min(0.68, peakAlpha * (pal.isInk ? 0.72 : 0.46));
  ctx.fill();

  // Inner hot ribbon strip along outer 35% of blade arc for crisp katana/spear smear depth
  ctx.beginPath();
  ctx.moveTo(pts[0].x2, pts[0].y2);
  for (let i = 1; i < n; i++) {
    ctx.lineTo(pts[i].x2, pts[i].y2);
  }
  for (let i = n - 1; i >= 0; i--) {
    const t = i / denom;
    const innerTaper = 0.34 * t * Math.min(1, pts[i].alpha * 1.2);
    ctx.lineTo(
      pts[i].x2 + (pts[i].x1 - pts[i].x2) * innerTaper,
      pts[i].y2 + (pts[i].y1 - pts[i].y2) * innerTaper,
    );
  }
  ctx.closePath();
  ctx.fillStyle = pal.secondary;
  ctx.globalAlpha = Math.min(0.92, peakAlpha * 0.72);
  ctx.fill();

  // Razor-crisp tapered white-hot leading-edge core streak (Shadow Fight style)
  const baseW =
    style === 'earth' ? 4.8 : style === 'void' ? 4.4 : style === 'wind' || style === 'ice' ? 3.2 : 3.8;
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
  ctx.restore();
}

function drawDynamicCrescentSmear(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  elapsed = 0,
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
  ctx.translate(fighter.x, fighter.y);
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

  drawCrescentPoly(maxThick, 2, smearPal.primary, (smearPal.isInk ? 0.56 : 0.34) * intensity);
  drawCrescentPoly(maxThick * 0.52, 4, smearPal.secondary, 0.66 * intensity);
  drawCrescentPoly(maxThick * 0.2, 5, '#ffffff', (smearPal.isInk ? 0.4 : 0.78) * intensity);

  ctx.restore();
}

function drawWeaponTrails(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  elapsed = 0,
) {
  if (!getActiveGraphicsSettings().smearsFlashes) return;
  drawTrailList(ctx, fighter.style, fighter.weaponTrail, fighter.trailStyle, elapsed);
  if ((fighter.style === 'wind' || fighter.style === 'ice') && fighter.disarmTimer <= 0) {
    drawTrailList(ctx, fighter.style, fighter.offhandTrail, fighter.trailStyle, elapsed);
  }
  drawTrailList(ctx, fighter.style, fighter.kickTrail, fighter.trailStyle, elapsed);
  drawDynamicCrescentSmear(ctx, fighter, elapsed);
}

function renderSingleFighter(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  animElapsed: number,
  overrideAction?: FighterAction,
  overrideTime?: number,
  overrideDur?: number,
  isSuperFreezeActor?: boolean,
): WorldPose {
  const isDisarmed = f.disarmTimer > 0;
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
  const actionTime = useSkillVisual
    ? f.activeSkillVisualTime
    : (overrideTime ?? f.actionTime);
  const actionDuration = useSkillVisual
    ? (activeSkillStepSpec?.duration ?? f.actionDuration)
    : (overrideDur ?? f.actionDuration);
  const comboStep = useSkillVisual ? f.activeSkillVisualComboStep : f.comboStep;
  const attackVariant = useSkillVisual
    ? f.activeSkillVisualVariant
    : f.attackVariant;

  const pose = solveWorldPose(
    f.x,
    f.y,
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
    ctx.translate(f.x, f.y);
    ctx.scale(totalScaleX, totalScaleY);
    ctx.translate(-f.x, -f.y);
  }

  drawFighterSilhouette(ctx, f.style, pose, f.facing, animElapsed, {
    alpha: isSuperFreezeActor
      ? 1
      : action === 'intro'
        ? introAlpha
        : f.voidPhaseTimer > 0
          ? 0.36
          : f.invulnTimer > 0
            ? 0.58
            : 1,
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
    isHitFlash: !isSuperFreezeActor && f.hitFlashTimer > 0,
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
    isParryFlash: !isSuperFreezeActor && f.parryFlashTimer > 0,
    isSecondWindFlash: !isSuperFreezeActor && f.secondWindFlashTimer > 0,
    isGlacialMirror: !isSuperFreezeActor && f.glacialMirrorTimer > 0,
    isGlacialMirrorFlash: !isSuperFreezeActor && f.glacialMirrorFlashTimer > 0,
    isChilled: !isSuperFreezeActor && f.chillTimer > 0,
    isSolarFlareFlash: !isSuperFreezeActor && f.solarFlareFlashTimer > 0,
    isSuperFreeze: isSuperFreezeActor,
    headgear: f.headgear,
    trailStyle: f.trailStyle,
    clothKey: overrideAction ? undefined : f.id,
  });

  if (!isDisarmed && f.weaponStyle && f.weaponStyle !== 'default') {
    drawCustomWeaponSilhouetteOverlay(
      ctx,
      pose,
      f.facing,
      f.weaponStyle,
      animElapsed,
    );
  }

  if (hasScaleTransform) {
    ctx.restore();
  }

  // Hayate Gale Vault wind vortex rings
  if (f.style === 'wind' && action === 'skill') {
    ctx.save();
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.85)';
    ctx.lineWidth = 2.6;
    for (let r = 0; r < 3; r++) {
      const ry = f.y - 24 - r * 36;
      const rx = 26 + r * 14;
      ctx.beginPath();
      ctx.ellipse(f.x, ry, rx, 9, Math.sin(animElapsed * 20 + r) * 0.15, 0, Math.PI * 2);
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
) {
  const spec = FIGHTER_SPECS[sf.style];
  const progress = Math.min(1, sf.elapsed / Math.max(0.01, sf.duration));
  const cx = actor.x;
  const cy = actor.y - 92;

  // 1. Floor spotlight & actor contact shadow
  ctx.save();
  const floorSpot = ctx.createRadialGradient(actor.x, FLOOR_Y, 8, actor.x, FLOOR_Y, 175);
  floorSpot.addColorStop(0, `${spec.accentPrimary}66`);
  floorSpot.addColorStop(0.55, `${spec.accentPrimary}1f`);
  floorSpot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = floorSpot;
  ctx.beginPath();
  ctx.ellipse(actor.x, FLOOR_Y + 2, 175, 28, 0, 0, Math.PI * 2);
  ctx.fill();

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
    // Void Master Kage: dark-violet solar eclipse halo directly behind silhouette
    const haloY = cy - 18 + Math.sin(sf.elapsed * 5) * 4;
    ctx.save();
    const corona = ctx.createRadialGradient(cx, haloY, 34, cx, haloY, 152);
    corona.addColorStop(0, 'rgba(245, 208, 254, 0.95)');
    corona.addColorStop(0.28, 'rgba(192, 38, 211, 0.72)');
    corona.addColorStop(0.65, 'rgba(88, 28, 135, 0.3)');
    corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(cx, haloY, 152, 0, Math.PI * 2);
    ctx.fill();

    // Jagged rotating corona flares
    ctx.strokeStyle = 'rgba(245, 208, 254, 0.8)';
    ctx.lineWidth = 2.4;
    for (let fIdx = 0; fIdx < 12; fIdx++) {
      const a = sf.elapsed * 2.2 + (fIdx / 12) * Math.PI * 2;
      const flareLen = 84 + Math.sin(sf.elapsed * 14 + fIdx * 1.9) * 18;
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
      const lift = ((sf.elapsed * (46 + rIdx * 9) + rIdx * 24) % 150);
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
      ctx.lineTo(bx + Math.sin(sf.elapsed * 28 + b) * 18, FLOOR_Y * 0.38);
      ctx.lineTo(bx - Math.cos(sf.elapsed * 32 + b) * 16, FLOOR_Y * 0.72);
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
    const sunGrad = ctx.createRadialGradient(cx, haloY, 18, cx, haloY, 145);
    sunGrad.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
    sunGrad.addColorStop(0.35, 'rgba(250, 204, 21, 0.58)');
    sunGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(cx, haloY, 145, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
    ctx.lineWidth = 2.2;
    for (let r = 0; r < 12; r++) {
      const a = sf.elapsed * 1.8 + (r / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 48, haloY + Math.sin(a) * 48);
      ctx.lineTo(cx + Math.cos(a) * 112, haloY + Math.sin(a) * 112);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Active freeze aura particles (no shadowBlur, zero per-particle save/restore)
  ctx.save();
  for (let i = 0; i < sf.particles.length; i++) {
    const p = sf.particles[i];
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
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'rock') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#18100c';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.5;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size * 0.85);
      ctx.strokeRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size * 0.85);
    } else if (p.kind === 'droplet') {
      ctx.globalCompositeOperation = 'lighter';
      const angle = Math.atan2(p.vy, p.vx);
      ctx.fillStyle = '#06b6d4';
      ctx.globalAlpha = a * 0.28;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 1.25, p.size * 1.85, angle, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 0.7, p.size * 1.2, angle, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'wind') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#34d399';
      ctx.globalAlpha = a * 0.3;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
      ctx.stroke();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a * 0.25;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSuperFreezeForegroundProps(
  ctx: CanvasRenderingContext2D,
  actor: Fighter,
  pose: WorldPose,
  sf: SuperFreezeState,
) {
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
        const phase = t * Math.PI * 5 - sf.elapsed * 22 + strand * Math.PI;
        const px = bx + dx * t + nx * Math.sin(phase) * amp;
        const py = by + dy * t + ny * Math.sin(phase) * amp;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Ignition flash at katana tsuba guard
    const tsubaGrad = ctx.createRadialGradient(bx, by, 2, bx, by, 28);
    tsubaGrad.addColorStop(0, 'rgba(255, 245, 190, 0.95)');
    tsubaGrad.addColorStop(0.5, 'rgba(255, 90, 31, 0.55)');
    tsubaGrad.addColorStop(1, 'rgba(255, 90, 31, 0)');
    ctx.fillStyle = tsubaGrad;
    ctx.beginPath();
    ctx.arc(bx, by, 28, 0, Math.PI * 2);
    ctx.fill();
  } else if (sf.style === 'earth') {
    // Tetsu: incandescent amber burst around the overhead warhammer head
    const hx = pose.weaponTip.x;
    const hy = pose.weaponTip.y;
    const pulse = 0.75 + Math.sin(sf.elapsed * 26) * 0.25;
    const hammerGrad = ctx.createRadialGradient(hx, hy, 4, hx, hy, 56);
    hammerGrad.addColorStop(0, `rgba(254, 240, 138, ${0.75 * pulse})`);
    hammerGrad.addColorStop(0.45, `rgba(245, 158, 11, ${0.4 * pulse})`);
    hammerGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = hammerGrad;
    ctx.beginPath();
    ctx.arc(hx, hy, 56, 0, Math.PI * 2);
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
      const start = sf.elapsed * 22 + (arc * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 64 + arc * 4, start, start + 0.95);
      ctx.stroke();
    }

    for (let d = 0; d < 8; d++) {
      const a = sf.elapsed * 16 + (d * Math.PI * 2) / 8;
      const r = 68 + Math.sin(sf.elapsed * 10 + d) * 8;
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
      const a = sf.elapsed * 15 + (b * Math.PI * 2) / 6;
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
        const a = sf.elapsed * 18 + bolt * 2.1 + hIdx * 3.1;
        const midX = hand.x + Math.cos(a) * 18 + Math.sin(sf.elapsed * 45 + bolt) * 6;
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
      const a = sf.elapsed * 24 + (b * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 72, a, a + 0.75);
      ctx.stroke();
    }
  } else if (sf.style === 'ice') {
    // Yuki: swirling frost crystals orbiting crossed Twin Sai
    const cx = pose.chest.x;
    const cy = pose.chest.y + 8;
    for (let c = 0; c < 6; c++) {
      const a = sf.elapsed * 12 + (c * Math.PI * 2) / 6;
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
  }
  ctx.restore();
}

function drawSuperFreezeScreenOverlay(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  sf: SuperFreezeState,
) {
  const actor = sf.actorId === state.p1.id ? state.p1 : state.p2;
  const spec = FIGHTER_SPECS[sf.style];
  const callout = SURGE_CALLOUTS[sf.style];

  const barProgress = Math.min(1, sf.elapsed / 0.13);
  const barEase = 1 - Math.pow(1 - barProgress, 3);
  const exitFade = Math.min(1, (sf.duration - sf.elapsed) / 0.08);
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
  const burstT = Math.min(1, sf.elapsed / Math.max(0.01, sf.duration));
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = spec.accentSecondary;
  ctx.globalAlpha = (1 - burstT * 0.72) * 0.24 * exitFade;
  ctx.lineWidth = 2;
  for (let li = 0; li < 14; li++) {
    const a = (li / 14) * Math.PI * 2 + sf.elapsed * 0.65;
    const r0 = 150 + ((li * 37) % 90) + burstT * 110;
    const r1 = r0 + 180 + ((li * 53) % 120);
    ctx.beginPath();
    ctx.moveTo(ARENA_WIDTH * 0.5 + Math.cos(a) * r0, ARENA_HEIGHT * 0.5 + Math.sin(a) * r0 * 0.62);
    ctx.lineTo(ARENA_WIDTH * 0.5 + Math.cos(a) * r1, ARENA_HEIGHT * 0.5 + Math.sin(a) * r1 * 0.62);
    ctx.stroke();
  }
  const ringProg = (sf.elapsed * 2.1) % 1;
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
  const slideIn = Math.min(1, sf.elapsed / 0.16);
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
) {
  const sf = state.superFreeze;
  const worldElapsed = sf ? state.stageElapsed : state.elapsed;
  activeFrameWindX = state.windGustVx ?? 0;

  ctx.save();

  // Subtle camera zoom toward slow-motion final blow impact point or Super Freeze activator
  if (state.cameraZoom > 1.001) {
    const zoom = state.cameraZoom;
    const halfW = ARENA_WIDTH / (2 * zoom);
    const halfH = ARENA_HEIGHT / (2 * zoom);
    const clampedX = Math.max(halfW, Math.min(ARENA_WIDTH - halfW, state.cameraFocusX));
    const clampedY = Math.max(halfH, Math.min(ARENA_HEIGHT - halfH, state.cameraFocusY));
    ctx.translate(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5);
    ctx.scale(zoom, zoom);
    ctx.translate(-clampedX, -clampedY);
  }

  if (sf) {
    const progress = Math.min(1, sf.elapsed / Math.max(0.01, sf.duration));
    const vib = 2.4 * Math.sin(progress * Math.PI);
    ctx.translate(
      Math.sin(sf.elapsed * 95) * vib,
      Math.cos(sf.elapsed * 112) * vib * 0.75,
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
    state.cameraFocusX,
    gfx,
    drawBackdrop,
  );

  // Interactive midground bamboo stalks & swaying edge lanterns
  drawStageProps(ctx, state.stageProps, worldElapsed);

  // Living elemental stage micro-motion with subtle camera parallax depth (bounded counts, zero shadowBlur)
  const camParallaxX = gfx.parallaxWeather
    ? (ARENA_WIDTH * 0.5 - state.cameraFocusX) * 0.14
    : 0;
  if (gfx.parallaxWeather && (state.arena === 'sunset' || state.arena === 'void_eclipse')) {
    const isVoidArena = state.arena === 'void_eclipse';
    ctx.save();
    for (let i = 0; i < (isVoidArena ? 22 : 14); i++) {
      const px =
        ((i * 173 + worldElapsed * (18 + (i % 4) * 7) + camParallaxX + ARENA_WIDTH * 2) %
          (ARENA_WIDTH + 40)) -
        20;
      const py =
        FLOOR_Y -
        30 -
        ((i * 89 + worldElapsed * (14 + (i % 3) * 6)) % 390) +
        Math.sin(worldElapsed * 2 + i) * 12;
      if (isVoidArena) {
        ctx.fillStyle =
          i % 3 === 0
            ? `rgba(232, 121, 249, ${0.28 + (i % 3) * 0.1})`
            : `rgba(24, 6, 36, ${0.72})`;
        ctx.strokeStyle = 'rgba(192, 38, 211, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, 2 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
        if (i % 3 !== 0) ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(255, 185, 95, ${0.18 + (i % 3) * 0.1})`;
        ctx.beginPath();
        ctx.arc(px, py, 1.5 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Gentle drifting cherry blossom petals in Sunset Dojo
    if (!isVoidArena) {
      const windAdd = (state.windGustVx ?? 0) * 0.55;
      ctx.fillStyle = 'rgba(253, 186, 198, 0.58)';
      for (let p = 0; p < 10; p++) {
        const bx =
          ((p * 197 + worldElapsed * (34 + (p % 3) * 12 + windAdd) + camParallaxX * 1.4 + ARENA_WIDTH * 4) %
            (ARENA_WIDTH + 60)) -
          30;
        const by =
          ((p * 113 + worldElapsed * (24 + (p % 4) * 7)) % (FLOOR_Y - 12)) +
          Math.sin(worldElapsed * 2.4 + p) * 10;
        const rot = worldElapsed * (1.8 + (p % 3) * 0.6) + p;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.2, 2.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  } else if (gfx.parallaxWeather && state.arena === 'bamboo') {
    // Rainy Bamboo Forest: expanding floor rain ripples & crisp angled rain streak layer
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
    // Crisp slanted rain streaks scaled by particle density
    const rainCount = Math.max(10, Math.round(34 * gfx.particleDensity * wInt));
    ctx.strokeStyle = 'rgba(207, 250, 254, 0.22)';
    ctx.lineWidth = 1.05;
    ctx.globalAlpha = 0.7;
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
  } else if (gfx.parallaxWeather && state.arena === 'forge') {
    // Volcanic Forge: subtle rising translucent heat-shimmer wave ribbons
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
  } else if (gfx.parallaxWeather && state.arena === 'pagoda') {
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

  // Contact shadows (skip freeze actor here so their shadow draws bright above the spotlight scrim)
  [state.p1, state.p2].forEach((f) => {
    if (sf && f.id === sf.actorId) return;
    const heightAboveFloor = Math.max(0, FLOOR_Y - f.y);
    const scale = Math.max(0.45, 1 - heightAboveFloor / 320);
    ctx.fillStyle = `rgba(5, 2, 4, ${0.55 * scale})`;
    ctx.beginPath();
    ctx.ellipse(f.x, FLOOR_Y + 3, 44 * scale, 9 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Lingering Tidal Blink mist clouds
  state.mistZones.forEach((mz) => {
    const alpha = Math.min(1, mz.life / 0.5) * 0.72;
    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createRadialGradient(
      mz.x,
      FLOOR_Y - 38,
      10,
      mz.x,
      FLOOR_Y - 38,
      mz.radius,
    );
    grad.addColorStop(0, 'rgba(103, 232, 249, 0.36)');
    grad.addColorStop(0.55, 'rgba(6, 182, 212, 0.2)');
    grad.addColorStop(1, 'rgba(6, 182, 212, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(mz.x, FLOOR_Y - 26, mz.radius, 52, 0, 0, Math.PI * 2);
    ctx.fill();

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
    ctx.restore();
  });

  // Afterimages (Flame Dash, Shadow-Step Dodge, & Eclipse Rift)
  state.afterimages.forEach((img) => {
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
      alpha: img.alpha * 0.55,
      tint:
        img.action === 'dodge' || img.action === 'wakeup_roll'
          ? '#16111c'
          : FIGHTER_SPECS[img.style].accentPrimary,
    });
  });

  // Weapon trails
  drawWeaponTrails(ctx, state.p1, worldElapsed);
  drawWeaponTrails(ctx, state.p2, worldElapsed);

  // Telegraphed floor warning zones (Eclipse Raid boss & stage hazards)
  if (state.hazards.length > 0) {
    drawTelegraphedHazardWarnings(ctx, state.hazards, worldElapsed);
  }

  // Active 3v3 Crew Battle tag-in assist actors
  if (state.activeAssists.length > 0) {
    drawActiveAssistActors(ctx, state.activeAssists, worldElapsed);
  }

  // Fighters (KO rests behind victorious fighter; Super Freeze actor renders after scrim)
  const orderedFighters = [state.p1, state.p2].sort((a, b) => {
    if (a.action === 'ko' && b.action !== 'ko') return -1;
    if (b.action === 'ko' && a.action !== 'ko') return 1;
    return 0;
  });
  orderedFighters.forEach((f) => {
    if (sf && f.id === sf.actorId) return;
    const fScale = f.scale ?? 1;
    const isRaidTitan = Boolean(state.raid?.active && f.id === 'p2');
    const pose = renderSingleFighter(ctx, f, worldElapsed);
    if (gfx.rimLighting) {
      drawFighterFloorReflection2D(
        ctx,
        pose,
        f.style,
        state.arena,
        f.x,
        f.y,
        f.disarmTimer > 0,
        fScale,
      );
      drawFighterDirectionalRim2D(
        ctx,
        pose,
        f.style,
        state.arena,
        f.facing,
        f.disarmTimer > 0,
        f.attackPhase === 'active' || f.action === 'surge' || f.action === 'skill',
        fScale,
        f.x,
        f.y,
      );
    }
    if (getHighContrastOutlines()) {
      const build = FIGHTER_ANATOMY[f.style];
      const outlineColor = f.id === 'p1' ? '#fef08a' : '#67e8f9';
      ctx.save();
      if (fScale !== 1) {
        ctx.translate(f.x, f.y);
        ctx.scale(fScale, fScale);
        ctx.translate(-f.x, -f.y);
      }
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 1.5 / Math.max(0.5, fScale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Crisp head contour
      ctx.beginPath();
      ctx.arc(pose.head.x, pose.head.y, build.headR + 1.1, 0, Math.PI * 2);
      ctx.stroke();
      // Crisp limb/torso outer edge lines (no shadowBlur)
      const strokeCapsuleEdge = (a: Vec2, b: Vec2, rA: number, rB: number) => {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 1) return;
        const nx = (-dy / len);
        const ny = (dx / len);
        ctx.beginPath();
        ctx.moveTo(a.x + nx * rA, a.y + ny * rA);
        ctx.lineTo(b.x + nx * rB, b.y + ny * rB);
        ctx.moveTo(a.x - nx * rA, a.y - ny * rA);
        ctx.lineTo(b.x - nx * rB, b.y - ny * rB);
        ctx.stroke();
      };
      strokeCapsuleEdge(pose.chest, pose.pelvis, build.shoulderW * 0.62, build.hipW * 0.58);
      strokeCapsuleEdge(pose.frontShoulder, pose.frontElbow, build.upperArmA, build.upperArmB);
      strokeCapsuleEdge(pose.frontElbow, pose.frontHand, build.forearmA, build.forearmB);
      strokeCapsuleEdge(pose.backShoulder, pose.backElbow, build.upperArmA * 0.92, build.upperArmB * 0.92);
      strokeCapsuleEdge(pose.backElbow, pose.backHand, build.forearmA * 0.92, build.forearmB * 0.92);
      strokeCapsuleEdge(pose.frontHip, pose.frontKnee, build.thighA, build.thighB);
      strokeCapsuleEdge(pose.frontKnee, pose.frontFoot, build.shinA, build.shinB);
      strokeCapsuleEdge(pose.backHip, pose.backKnee, build.thighA * 0.94, build.thighB * 0.94);
      strokeCapsuleEdge(pose.backKnee, pose.backFoot, build.shinA * 0.94, build.shinB * 0.94);
      ctx.restore();
    }
    if (isRaidTitan && state.raid && f.action !== 'ko') {
      if (gfx.rimLighting) {
        drawRaidTitanCrackedArmor2D(ctx, pose, f, state.raid, worldElapsed);
      }
      if (state.raid.shield > 0) {
        drawCrystallineRaidShield2D(ctx, f, state.raid, worldElapsed);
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
        Boolean(f.headgear && f.headgear !== 'none') ||
        f.style === 'water' ||
        f.style === 'earth' ||
        f.style === 'void';
      drawOverheadFighterTag2D(
        ctx,
        pose.head,
        f.x,
        f.y,
        fScale,
        hasTallHat,
        f.id === 'p1' ? badges.p1 : badges.p2,
        tagAlpha,
      );
    }
  });

  // Active erupting hazard columns/fissures
  if (state.hazards.length > 0) {
    drawEruptingHazards(ctx, state.hazards, worldElapsed);
  }

  // Mid-match wind gust streak lines (Bamboo Forest & Sunset Dojo)
  if (gfx.parallaxWeather && state.windGustTimer > 0) {
    drawWindGustStreaks(ctx, state.windGustVx, worldElapsed);
  }

  // Dropped / Disarmed spinning weapons on the dojo floor
  state.droppedWeapons.forEach((dw) => {
    const halfLen =
      dw.style === 'void'
        ? 58
        : dw.style === 'water' || dw.style === 'lightning'
          ? 76
          : dw.style === 'earth'
            ? 55
            : dw.style === 'fire'
              ? 50
              : dw.style === 'light'
                ? 32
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
    ctx.translate(dw.x, dw.y);
    ctx.rotate(dw.angle);
    drawWeapon(
      ctx,
      dw.style,
      synthPose,
      dw.facing,
      worldElapsed,
      false,
      dw.bounces === 0,
    );
    if (dw.style === 'wind') {
      const spec = FIGHTER_SPECS.wind;
      drawDagger(
        ctx,
        {x: -halfLen * dw.facing - 8, y: 10},
        {x: halfLen * dw.facing - 8, y: 10},
        dw.facing,
        false,
        dw.bounces === 0,
        spec.accentPrimary,
        spec.accentSecondary,
      );
    } else if (dw.style === 'ice') {
      const spec = FIGHTER_SPECS.ice;
      drawSai(
        ctx,
        {x: -halfLen * dw.facing - 8, y: 10},
        {x: halfLen * dw.facing - 8, y: 10},
        dw.facing,
        false,
        dw.bounces === 0,
        spec.accentPrimary,
        spec.accentSecondary,
      );
    }
    ctx.restore();
  });

  // Elemental Surges / Shockwaves / Projectiles
  state.shockwaves.forEach((sw) => {
    ctx.save();
    const dir = sw.vx >= 0 ? 1 : -1;
    const progress = 1 - sw.life / sw.maxLife;
    const alpha = Math.min(1, sw.life * 3.5);
    ctx.globalAlpha = alpha;

    if (sw.kind === 'seismic') {
      const grad = ctx.createRadialGradient(
        sw.x,
        FLOOR_Y - 10,
        4,
        sw.x,
        FLOOR_Y - 18,
        68,
      );
      grad.addColorStop(0, 'rgba(253, 224, 71, 0.9)');
      grad.addColorStop(0.5, 'rgba(245, 158, 11, 0.45)');
      grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sw.x, FLOOR_Y - 14, 68, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#120a0d';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 3; i++) {
        const ox = sw.x - dir * i * 22;
        const h =
          (sw.height - i * 11) * (0.85 + Math.sin(progress * 15 + i) * 0.15);
        ctx.beginPath();
        ctx.moveTo(ox - 16, FLOOR_Y + 2);
        ctx.lineTo(ox + 3 * dir, FLOOR_Y - h);
        ctx.lineTo(ox + 18, FLOOR_Y + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (sw.kind === 'tidal_whip') {
      // Glowing cyan water whip extending horizontally from originX to sw.x
      const yMid = sw.y;
      const segments = 14;

      // Outer luminous water ribbon
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.75)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const px = sw.originX + (sw.x - sw.originX) * t;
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
      ctx.moveTo(sw.x + dir * 24, yMid);
      ctx.lineTo(sw.x - dir * 14, yMid - 12);
      ctx.lineTo(sw.x - dir * 6, yMid);
      ctx.lineTo(sw.x - dir * 14, yMid + 12);
      ctx.closePath();
      ctx.fill();
    } else if (sw.kind === 'gale_tornado') {
      // Tall swirling whirlwind tornado across the floor
      const topY = FLOOR_Y - sw.height;
      const centerX = sw.x;

      // Funnel silhouette glow
      const funnelGrad = ctx.createLinearGradient(centerX, FLOOR_Y, centerX, topY);
      funnelGrad.addColorStop(0, 'rgba(52, 211, 153, 0.35)');
      funnelGrad.addColorStop(0.5, 'rgba(167, 243, 208, 0.45)');
      funnelGrad.addColorStop(1, 'rgba(236, 253, 245, 0.25)');
      ctx.fillStyle = funnelGrad;
      ctx.beginPath();
      ctx.moveTo(centerX - 18, FLOOR_Y);
      ctx.quadraticCurveTo(centerX - 30, FLOOR_Y - sw.height * 0.45, centerX - 52, topY);
      ctx.lineTo(centerX + 52, topY);
      ctx.quadraticCurveTo(centerX + 30, FLOOR_Y - sw.height * 0.45, centerX + 18, FLOOR_Y);
      ctx.closePath();
      ctx.fill();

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
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(centerX + swayX, ry, rxRadius, 7 + frac * 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (sw.kind === 'void_rift') {
      // Dark-violet jagged void energy wave surging across the floor
      const grad = ctx.createRadialGradient(
        sw.x,
        FLOOR_Y - 22,
        6,
        sw.x,
        FLOOR_Y - 26,
        82,
      );
      grad.addColorStop(0, 'rgba(245, 208, 254, 0.92)');
      grad.addColorStop(0.45, 'rgba(192, 38, 211, 0.55)');
      grad.addColorStop(1, 'rgba(107, 33, 168, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sw.x, FLOOR_Y - 24, 82, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#07020d';
      ctx.strokeStyle = '#f5d0fe';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        const ox = sw.x - dir * i * 22;
        const h =
          (sw.height - i * 14) * (0.85 + Math.sin(progress * 18 + i) * 0.15);
        ctx.beginPath();
        ctx.moveTo(ox - 18, FLOOR_Y + 2);
        ctx.lineTo(ox + dir * 10, FLOOR_Y - h);
        ctx.lineTo(ox + 18, FLOOR_Y + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (sw.kind === 'lightning_pillar') {
      // Towering sky-to-ground violet-white lightning pillar
      const pillarGrad = ctx.createLinearGradient(sw.x - 58, 0, sw.x + 58, 0);
      pillarGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
      pillarGrad.addColorStop(0.35, 'rgba(168, 85, 247, 0.55)');
      pillarGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.94)');
      pillarGrad.addColorStop(0.65, 'rgba(168, 85, 247, 0.55)');
      pillarGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = pillarGrad;
      ctx.fillRect(sw.x - 58, 0, 116, FLOOR_Y);

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      for (let bolt = -1; bolt <= 1; bolt++) {
        ctx.beginPath();
        ctx.moveTo(sw.x + bolt * 24, 0);
        for (let seg = 1; seg <= 6; seg++) {
          const sy = (seg / 6) * FLOOR_Y;
          const jitter = Math.sin(worldElapsed * 48 + seg * 2.1 + bolt) * 18;
          ctx.lineTo(sw.x + bolt * 20 + jitter, sy);
        }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(233, 213, 255, 0.8)';
      ctx.beginPath();
      ctx.ellipse(sw.x, FLOOR_Y, 64, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (sw.kind === 'ice_wave') {
      // Traveling wave of jagged glowing cyan ice spikes across the floor
      const grad = ctx.createRadialGradient(
        sw.x,
        FLOOR_Y - 20,
        6,
        sw.x,
        FLOOR_Y - 24,
        74,
      );
      grad.addColorStop(0, 'rgba(224, 242, 254, 0.88)');
      grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.45)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sw.x, FLOOR_Y - 20, 74, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(12, 74, 110, 0.85)';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) {
        const ox = sw.x - dir * i * 20;
        const h =
          (sw.height - i * 14) * (0.85 + Math.sin(progress * 16 + i) * 0.15);
        ctx.beginPath();
        ctx.moveTo(ox - 15, FLOOR_Y + 2);
        ctx.lineTo(ox + dir * 10, FLOOR_Y - h);
        ctx.lineTo(ox + 15, FLOOR_Y + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (sw.kind === 'solar_beam') {
      // Wide horizontal radiant beam of solar energy
      const startX = sw.originX;
      const endX = dir === 1 ? Math.max(sw.originX + sw.width, sw.x) : Math.min(sw.originX - sw.width, sw.x);
      const minX = Math.min(startX, endX);
      const beamW = Math.max(sw.width, Math.abs(endX - startX));
      const beamGrad = ctx.createLinearGradient(0, sw.y - 48, 0, sw.y + 48);
      beamGrad.addColorStop(0, 'rgba(250, 204, 21, 0)');
      beamGrad.addColorStop(0.25, 'rgba(250, 204, 21, 0.65)');
      beamGrad.addColorStop(0.5, 'rgba(255, 255, 240, 0.96)');
      beamGrad.addColorStop(0.75, 'rgba(250, 204, 21, 0.65)');
      beamGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(minX, sw.y - 48, beamW, 96);

      ctx.fillStyle = '#fefce8';
      ctx.fillRect(minX, sw.y - 16, beamW, 32);

      // Blinding orb at beam origin
      ctx.beginPath();
      ctx.arc(startX, sw.y, 34, 0, Math.PI * 2);
      ctx.fill();
    } else if (sw.kind === 'throw_projectile') {
      drawThrowProjectile(
        ctx,
        sw.projectileStyle ?? sw.style,
        sw.x,
        sw.y,
        dir,
        worldElapsed,
      );
    }

    ctx.restore();
  });

  // Particles (filtered deterministically by Graphics Quality Particle Density)
  ctx.save();
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    if (p.kind === 'ring') {
      if (!gfx.smearsFlashes) continue;
    } else if (!shouldRenderParticleIndex(i, gfx.particleDensity)) {
      continue;
    }
    const lifeRatio = p.life / Math.max(0.01, p.maxLife);
    const a = Math.max(0, p.alpha * lifeRatio);
    if (a <= 0.01) continue;
    ctx.globalAlpha = a;
    if (p.kind === 'ring') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      const radius = p.size * (1 + (1 - lifeRatio) * 2.2);
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'rock') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size * 0.8);
    } else if (p.kind === 'droplet') {
      ctx.globalCompositeOperation = 'lighter';
      const angle = Math.atan2(p.vy, p.vx);
      ctx.fillStyle = '#06b6d4';
      ctx.globalAlpha = a * 0.26;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 1.2, p.size * 1.7, angle, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 0.7, p.size * 1.15, angle, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'wind') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
      ctx.stroke();
    } else if (p.kind === 'dust') {
      ctx.globalCompositeOperation = 'source-over';
      const expand = 1 + (1 - lifeRatio) * 0.75;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * expand, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.globalCompositeOperation = 'lighter';
      const tx = p.x - p.vx * 0.028;
      const ty = p.y - p.vy * 0.028;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = a * 0.28;
      ctx.lineWidth = p.size * 2.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.globalAlpha = a;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a * 0.25;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Floating damage & combat callout numbers (viewport-aware scale + edge clamping)
  const clampedTextScale = Math.max(0.95, Math.min(1.24, textScale));
  state.floatingTexts.forEach((ft) => {
    const t = ft.life / ft.maxLife;
    const fontSize = Math.round(22 * ft.scale * clampedTextScale);
    const drawX = Math.max(92, Math.min(ARENA_WIDTH - 92, ft.x));
    const drawY = Math.max(76, ft.y);
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 2);
    ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#070508';
    ctx.fillText(ft.text, drawX + 2, drawY + 2, 340);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, drawX, drawY, 340);
    ctx.restore();
  });

  // Training Mode: translucent blue Body Hurtbox, yellow Head Hurtbox, & red active attack hitboxes
  if (state.mode === 'training' && state.training.showHitboxes) {
    ctx.save();
    [state.p1, state.p2].forEach((f) => {
      const hurt = getHurtbox(f);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.22)';
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.9)';
      ctx.lineWidth = 2;
      ctx.fillRect(hurt.x, hurt.y, hurt.w, hurt.h);
      ctx.strokeRect(hurt.x, hurt.y, hurt.w, hurt.h);

      const head = getHeadHurtbox(f, worldElapsed);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.95)';
      ctx.lineWidth = 2;
      ctx.fillRect(head.x, head.y, head.w, head.h);
      ctx.strokeRect(head.x, head.y, head.w, head.h);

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

  // Super Freeze spotlight scrim + fully illuminated activating fighter & elemental props
  if (sf) {
    const actor = sf.actorId === state.p1.id ? state.p1 : state.p2;
    ctx.save();
    ctx.fillStyle = 'rgba(2, 1, 5, 0.75)';
    ctx.fillRect(-240, -240, ARENA_WIDTH + 480, ARENA_HEIGHT + 480);
    ctx.restore();

    drawSuperFreezeBackdropProps(ctx, actor, sf);
    const actorPose = renderSingleFighter(
      ctx,
      actor,
      sf.elapsed,
      'surge_freeze',
      sf.elapsed,
      sf.duration,
      true,
    );
    drawSuperFreezeForegroundProps(ctx, actor, actorPose, sf);
  }

  // Cinematic Ult-vs-Ult Surge Clash beams & pulsing energy orb
  if (state.surgeClash) {
    drawSurgeClashOverlay(ctx, state, state.surgeClash);
  }

  // Vertical elemental battle-magic pillars & ground-impact shockwaves
  if (gfx.smearsFlashes) {
    drawMagicEnergyPillar2D(ctx, state, worldElapsed);
  }

  // Slow-Mo KO Finisher Cam directional impact lines & high-contrast silhouette flash
  if (state.koFinisherCam && gfx.smearsFlashes) {
    drawKOFinisherCamOverlay(ctx, state.koFinisherCam);
  }

  ctx.restore();

  // Foreground parallax silhouettes & subtle atmospheric vignette (when Parallax & Weather ON)
  if (gfx.parallaxWeather && !sf) {
    drawForegroundParallaxFraming(ctx, state.arena, worldElapsed, state.cameraFocusX);
  }

  // High-contrast inverted ink-flash impact frames & elemental color-grade pulses
  if (gfx.smearsFlashes) {
    drawCinematicKOAndSurgeFlash2D(ctx, state);
  }

  // Screen-space widescreen black letterbox bars & elemental brush-stroke cut-in banner
  if (sf) {
    drawSuperFreezeScreenOverlay(ctx, state, sf);
  }
}

function drawCustomWeaponSilhouetteOverlay(
  ctx: CanvasRenderingContext2D,
  pose: WorldPose,
  facing: 1 | -1,
  weaponStyle: WeaponSilhouetteId,
  elapsed: number,
) {
  const spec = getWeaponStyleSpec(weaponStyle);
  const base = pose.weaponBase;
  const tip = pose.weaponTip;
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy * facing;
  const ny = ux * facing;
  const pulse = 0.78 + 0.22 * Math.sin(elapsed * 7);

  ctx.save();
  ctx.globalAlpha = pulse;
  if (weaponStyle === 'colossus_cleaver') {
    const startX = base.x + ux * (len * 0.28);
    const startY = base.y + uy * (len * 0.28);
    ctx.fillStyle = '#120806';
    ctx.strokeStyle = spec.rimColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(tip.x + ux * 10 + nx * 13, tip.y + uy * 10 + ny * 13);
    ctx.lineTo(tip.x + ux * 14 - nx * 4, tip.y + uy * 14 - ny * 4);
    ctx.lineTo(startX - nx * 3, startY - ny * 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (weaponStyle === 'leviathan_trident') {
    const crownX = tip.x - ux * 16;
    const crownY = tip.y - uy * 16;
    ctx.strokeStyle = spec.rimColor;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x + ux * 14, base.y + uy * 14);
    ctx.lineTo(tip.x + ux * 12, tip.y + uy * 12);
    ctx.moveTo(crownX + nx * 11, crownY + ny * 11);
    ctx.lineTo(tip.x + ux * 6 + nx * 11, tip.y + uy * 6 + ny * 11);
    ctx.moveTo(crownX - nx * 11, crownY - ny * 11);
    ctx.lineTo(tip.x + ux * 6 - nx * 11, tip.y + uy * 6 - ny * 11);
    ctx.moveTo(crownX - nx * 11, crownY - ny * 11);
    ctx.lineTo(crownX + nx * 11, crownY + ny * 11);
    ctx.stroke();
  } else if (weaponStyle === 'archon_scythe') {
    ctx.fillStyle = '#090312';
    ctx.strokeStyle = spec.rimColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(tip.x + ux * 6, tip.y + uy * 6);
    ctx.quadraticCurveTo(
      tip.x + nx * 28,
      tip.y + ny * 28,
      tip.x - ux * 30 + nx * 34,
      tip.y - uy * 30 + ny * 34,
    );
    ctx.quadraticCurveTo(
      tip.x - ux * 8 + nx * 16,
      tip.y - uy * 8 + ny * 16,
      tip.x - ux * 10,
      tip.y - uy * 10,
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Master Gilded / Grandmaster Eclipse crisp metallic blade rim
    ctx.strokeStyle = spec.rimColor;
    ctx.lineWidth = weaponStyle === 'grandmaster_eclipse' ? 3.2 : 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x + ux * 14, base.y + uy * 14);
    ctx.lineTo(tip.x + ux * 4, tip.y + uy * 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawActiveAssistActors(
  ctx: CanvasRenderingContext2D,
  assists: ActiveAssistActor[],
  elapsed: number,
) {
  for (let i = 0; i < assists.length; i++) {
    const a = assists[i];
    const aSpec = FIGHTER_SPECS[a.style];
    // Crisp leap-in / leap-out wind streak lines behind assist actor
    if (a.phase === 'enter' || a.phase === 'exit') {
      const dir = a.phase === 'enter' ? -a.facing : a.facing;
      ctx.save();
      ctx.globalAlpha = a.alpha * 0.55;
      ctx.strokeStyle = aSpec.accentSecondary;
      ctx.lineWidth = 2;
      for (let s = 0; s < 3; s++) {
        const sy = a.y - 44 - s * 32;
        ctx.beginPath();
        ctx.moveTo(a.x + dir * 12, sy);
        ctx.lineTo(a.x + dir * (48 + s * 14), sy - 8);
        ctx.stroke();
      }
      ctx.restore();
    }
    const pose = solveWorldPose(
      a.x,
      a.y,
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
      clothKey: `assist_${a.ownerId}_${i}`,
    });
  }
}

function drawRaidArmorShieldAura(
  ctx: CanvasRenderingContext2D,
  f: Fighter,
  raid: NonNullable<GameState['raid']>,
  elapsed: number,
) {
  const rSpec = RAID_BOSS_SPECS[raid.bossId];
  const ratio = Math.max(0.15, raid.shield / Math.max(1, raid.maxShield));
  const rx = 60 * (f.scale ?? 1.35);
  const ry = 90 * (f.scale ?? 1.35);
  const cy = f.y - ry * 0.92;
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6.5);
  ctx.save();
  // Outer shield progress arc
  ctx.strokeStyle = rSpec.accentPrimary;
  ctx.globalAlpha = 0.28 + 0.2 * pulse;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.ellipse(f.x, cy, rx, ry, 0, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
  ctx.stroke();
  // Inner counter-rotating dashed armor lattice ring
  ctx.strokeStyle = rSpec.accentSecondary;
  ctx.globalAlpha = 0.22 + 0.14 * (1 - pulse);
  ctx.lineWidth = 1.8;
  ctx.setLineDash([12, 10]);
  ctx.lineDashOffset = -elapsed * 42;
  ctx.beginPath();
  ctx.ellipse(f.x, cy, rx * 0.88, ry * 0.88, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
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

function drawKOFinisherCamOverlay(
  ctx: CanvasRenderingContext2D,
  cam: KOFinisherCamState,
) {
  ctx.save();
  if (cam.flashTimer > 0) {
    const f = cam.flashTimer / 0.18;
    ctx.fillStyle = f > 0.55 ? 'rgba(255, 255, 255, 0.48)' : 'rgba(8, 4, 14, 0.42)';
    ctx.fillRect(-240, -240, ARENA_WIDTH + 480, ARENA_HEIGHT + 480);
  }
  // Crisp radial directional impact lines centered on the KO blow
  const lifeRatio = Math.max(0, cam.timer / Math.max(0.01, cam.duration));
  ctx.globalAlpha = Math.min(0.65, lifeRatio * 0.85);
  ctx.strokeStyle = cam.accent;
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.12;
    const r0 = 78 + (1 - lifeRatio) * 55;
    const r1 = r0 + 180 + (i % 3) * 65;
    ctx.beginPath();
    ctx.moveTo(cam.focusX + Math.cos(ang) * r0, cam.focusY + Math.sin(ang) * r0);
    ctx.lineTo(cam.focusX + Math.cos(ang) * r1, cam.focusY + Math.sin(ang) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

export type FighterPreviewAction = 'idle' | 'victory' | 'combo' | 'surge';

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

  const bg = ctx.createRadialGradient(
    width * 0.5,
    height * 0.56,
    12,
    width * 0.5,
    height * 0.56,
    width * (isSurge ? 0.72 : 0.65),
  );
  if (cosmetics?.trailStyle && cosmetics.trailStyle !== 'default') {
    const pal = getTrailPalette(style, cosmetics.trailStyle, elapsed);
    bg.addColorStop(0, pal.isInk ? 'rgba(100, 116, 139, 0.36)' : `${pal.primary}55`);
    bg.addColorStop(0.6, pal.isInk ? 'rgba(15, 23, 42, 0.28)' : `${pal.secondary}24`);
    bg.addColorStop(1, 'rgba(12, 8, 12, 0)');
  } else if (style === 'fire') {
    bg.addColorStop(0, 'rgba(255, 95, 32, 0.34)');
    bg.addColorStop(0.6, 'rgba(130, 32, 24, 0.14)');
    bg.addColorStop(1, 'rgba(12, 8, 12, 0)');
  } else if (style === 'earth') {
    bg.addColorStop(0, 'rgba(245, 158, 11, 0.34)');
    bg.addColorStop(0.6, 'rgba(120, 72, 16, 0.14)');
    bg.addColorStop(1, 'rgba(12, 8, 12, 0)');
  } else if (style === 'water') {
    bg.addColorStop(0, 'rgba(6, 182, 212, 0.34)');
    bg.addColorStop(0.6, 'rgba(14, 116, 144, 0.14)');
    bg.addColorStop(1, 'rgba(12, 8, 12, 0)');
  } else if (style === 'lightning') {
    bg.addColorStop(0, 'rgba(168, 85, 247, 0.34)');
    bg.addColorStop(0.6, 'rgba(91, 33, 182, 0.15)');
    bg.addColorStop(1, 'rgba(12, 8, 12, 0)');
  } else if (style === 'ice') {
    bg.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    bg.addColorStop(0.6, 'rgba(12, 74, 110, 0.15)');
    bg.addColorStop(1, 'rgba(12, 8, 12, 0)');
  } else if (style === 'light') {
    bg.addColorStop(0, 'rgba(250, 204, 21, 0.34)');
    bg.addColorStop(0.6, 'rgba(133, 77, 14, 0.15)');
    bg.addColorStop(1, 'rgba(12, 8, 12, 0)');
  } else if (style === 'void') {
    bg.addColorStop(0, 'rgba(192, 38, 211, 0.36)');
    bg.addColorStop(0.6, 'rgba(88, 28, 135, 0.16)');
    bg.addColorStop(1, 'rgba(12, 8, 12, 0)');
  } else {
    bg.addColorStop(0, 'rgba(52, 211, 153, 0.32)');
    bg.addColorStop(0.6, 'rgba(6, 95, 70, 0.14)');
    bg.addColorStop(1, 'rgba(12, 8, 12, 0)');
  }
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
    const pillarGrad = ctx.createLinearGradient(
      width * 0.5 - pillarW * 0.5,
      0,
      width * 0.5 + pillarW * 0.5,
      0,
    );
    pillarGrad.addColorStop(0, 'rgba(0,0,0,0)');
    pillarGrad.addColorStop(0.5, isAttackGlow ? `${spec.accentPrimary}52` : `${spec.accentSecondary}26`);
    pillarGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pillarGrad;
    ctx.fillRect(width * 0.5 - pillarW * 0.5, 0, pillarW, floorY);
  }

  ctx.fillStyle = 'rgba(255, 195, 120, 0.2)';
  ctx.fillRect(Math.max(12, width * 0.12), floorY, width - Math.max(24, width * 0.24), 1.5);

  // Responsive camera scale so taller upright silhouettes + headgear (e.g. Straw Kasa) & weapons never clip
  const topPad = Math.max(8, Math.round(height * 0.06));
  const availH = Math.max(60, floorY - topPad);
  const hasTallHat =
    Boolean(cosmetics?.headgear && cosmetics.headgear !== 'none') ||
    style === 'water' ||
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
  drawFighterSilhouette(ctx, style, pose, 1, elapsed, {
    isEnergized: true,
    isAttackGlow,
    isDisarmed,
    action: poseAction,
    actionTime: actionTimer,
    headgear: cosmetics?.headgear,
    trailStyle: cosmetics?.trailStyle,
    clothKey: blendKey,
  });
  ctx.restore();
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
) {
  const spec = THROW_SPECS[style];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);

  // Motion streak behind projectile
  const streakGrad = ctx.createLinearGradient(-46, 0, 12, 0);
  streakGrad.addColorStop(0, 'rgba(0,0,0,0)');
  streakGrad.addColorStop(1, spec.color);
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

    case 'dodge': {
      const cycle = 1.25;
      const t = elapsed % cycle;
      const dashing = t >= 0.25 && t <= 0.62;
      const dashP = dashing ? (t - 0.25) / 0.37 : t > 0.62 ? 1 : 0;
      return {
        x: baseX - 58 + dashP * 116,
        y: floorY,
        action: dashing ? 'dodge' : 'idle',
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
        activeInputs: blocking ? ['down', 'back'] : [],
      };
    }

    case 'parry': {
      const cycle = 1.3;
      const t = elapsed % cycle;
      const parryFlash = t >= 0.42 && t <= 0.66;
      return {
        x: baseX,
        y: floorY,
        action: t >= 0.38 && t <= 0.78 ? 'block' : 'idle',
        actionTime: 0,
        actionDuration: 0,
        comboStep: 1,
        isAttackGlow: parryFlash,
        isBlock: t >= 0.38 && t <= 0.78,
        isEnergized: parryFlash,
        isDisarmed: false,
        isIronWillFlash: parryFlash,
        showWeaponTrail: false,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: 0.38 / cycle,
        activeRatio: 0.66 / cycle,
        activeInputs: t >= 0.36 && t <= 0.56 ? ['back'] : [],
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
    case 'parry':
      return ['back'];
    case 'crouch_block':
      return ['down', 'back'];
    case 'dodge':
    case 'wakeup_roll':
      return ['fwd'];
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
      return m.isBlock ? ['back'] : [];
    case 'dodge':
      return m.action === 'dodge' ? ['fwd'] : [];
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

  // Perfect Parry
  if (previewId === 'parry') {
    const cycle = 1.3;
    const t = elapsed % cycle;
    const inAtk = t >= 0.16 && t <= 0.48;
    const stunned = t > 0.48 && t <= 0.92;
    const push = stunned ? Math.min(1, (t - 0.48) / 0.25) * 28 : 0;
    return {
      style: dummyStyle,
      x: baseX + 86 + push,
      y: floorY,
      action: inAtk ? 'attack_heavy' : stunned ? 'hitstun' : 'idle',
      actionTime: inAtk ? t - 0.16 : stunned ? t - 0.48 : 0,
      actionDuration: 0.4,
      isAttackGlow: inAtk && t >= 0.36,
      isHitFlash: t >= 0.42 && t <= 0.58,
      impact:
        t >= 0.42 && t <= 0.66
          ? {x: m.x + 28, y: floorY - 94, color: '#facc15', ring: true, label: 'PERFECT PARRY!'}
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
    previewId === 'enchant_lifesteal';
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
  const bg = ctx.createRadialGradient(
    width * 0.46,
    height * 0.56,
    14,
    width * 0.46,
    height * 0.56,
    width * 0.72,
  );
  if (style === 'fire') {
    bg.addColorStop(0, 'rgba(255, 95, 32, 0.3)');
    bg.addColorStop(0.6, 'rgba(120, 28, 22, 0.14)');
    bg.addColorStop(1, 'rgba(10, 6, 9, 0.96)');
  } else if (style === 'earth') {
    bg.addColorStop(0, 'rgba(245, 158, 11, 0.28)');
    bg.addColorStop(0.6, 'rgba(110, 65, 14, 0.14)');
    bg.addColorStop(1, 'rgba(10, 6, 9, 0.96)');
  } else if (style === 'water') {
    bg.addColorStop(0, 'rgba(6, 182, 212, 0.28)');
    bg.addColorStop(0.6, 'rgba(14, 106, 134, 0.14)');
    bg.addColorStop(1, 'rgba(10, 6, 9, 0.96)');
  } else if (style === 'lightning') {
    bg.addColorStop(0, 'rgba(168, 85, 247, 0.3)');
    bg.addColorStop(0.6, 'rgba(91, 33, 182, 0.15)');
    bg.addColorStop(1, 'rgba(10, 6, 9, 0.96)');
  } else if (style === 'ice') {
    bg.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
    bg.addColorStop(0.6, 'rgba(12, 74, 110, 0.15)');
    bg.addColorStop(1, 'rgba(10, 6, 9, 0.96)');
  } else if (style === 'light') {
    bg.addColorStop(0, 'rgba(250, 204, 21, 0.28)');
    bg.addColorStop(0.6, 'rgba(133, 77, 14, 0.15)');
    bg.addColorStop(1, 'rgba(10, 6, 9, 0.96)');
  } else if (style === 'void') {
    bg.addColorStop(0, 'rgba(192, 38, 211, 0.32)');
    bg.addColorStop(0.6, 'rgba(88, 28, 135, 0.16)');
    bg.addColorStop(1, 'rgba(10, 6, 9, 0.96)');
  } else {
    bg.addColorStop(0, 'rgba(52, 211, 153, 0.28)');
    bg.addColorStop(0.6, 'rgba(6, 95, 70, 0.14)');
    bg.addColorStop(1, 'rgba(10, 6, 9, 0.96)');
  }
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

  // Attacker contact shadow
  const lift = Math.max(0, floorY - m.y);
  const shadowScale = Math.max(0.45, 1 - lift / 220);
  ctx.fillStyle = `rgba(4, 2, 4, ${0.6 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(m.x, floorY + 3, 34 * shadowScale, 6.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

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
        if (!smDisarmed && (style === 'wind' || style === 'ice')) {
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

  // Draw primary fighter silhouette
  drawFighterSilhouette(ctx, style, pose, 1, elapsed, {
    alpha:
      m.action === 'dodge' || m.action === 'wakeup_roll'
        ? 0.65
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
    enchantment: m.enchantment,
    action: m.action,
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
      const grad = ctx.createRadialGradient(
        baseX - 38,
        floorY - 22,
        6,
        baseX - 38,
        floorY - 22,
        54,
      );
      grad.addColorStop(0, 'rgba(103, 232, 249, 0.42)');
      grad.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(baseX - 38, floorY - 16, 54, 24, 0, 0, Math.PI * 2);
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
      const pillarGrad = ctx.createLinearGradient(px - 28, 0, px + 28, 0);
      pillarGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
      pillarGrad.addColorStop(0.5, 'rgba(243, 232, 255, 0.92)');
      pillarGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = pillarGrad;
      ctx.fillRect(px - 28, 12, 56, floorY - 12);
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
      const beamGrad = ctx.createLinearGradient(0, beamY - 24, 0, beamY + 24);
      beamGrad.addColorStop(0, 'rgba(250, 204, 21, 0)');
      beamGrad.addColorStop(0.5, 'rgba(254, 252, 232, 0.95)');
      beamGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(m.x + 24, beamY - 24, beamW, 48);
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

  // Rising crimson lifesteal / golden overcharge particles in enchantment preview
  if (previewId === 'enchant_lifesteal' || previewId === 'enchant_overcharge') {
    const pColor = previewId === 'enchant_lifesteal' ? '#ef4444' : '#facc15';
    ctx.save();
    ctx.fillStyle = pColor;
    for (let i = 0; i < 6; i++) {
      const prog = (elapsed * 1.1 + i * 0.17) % 1;
      const px = m.x + Math.sin(i * 2.1 + elapsed * 2) * 26;
      const py = floorY - 18 - prog * 124;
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
