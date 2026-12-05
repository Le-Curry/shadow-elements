import {solveWorldPose, Vec2, WorldPose} from './animations';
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
import {MovePreviewId} from './movelist';
import {
  ArenaStageId,
  AttackVariant,
  ElementStyle,
  Fighter,
  FighterAction,
  GameState,
  GrappleDir,
  GrapplePhase,
  SuperFreezeState,
  TrailPoint,
  VoidStance,
  WeaponEnchantment,
} from './types';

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
    ctx.shadowColor = '#c026d3';
    ctx.shadowBlur = 28;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 106, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 0;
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
    ctx.shadowColor = '#67e8f9';
    ctx.shadowBlur = 18;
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

  // 5. Slanted falling rain streaks + floor splash ripples
  ctx.save();
  for (let i = 0; i < 68; i++) {
    const speed = 780 + (i % 5) * 95;
    const progress = ((elapsed * speed + i * 79) % (FLOOR_Y + 60)) / (FLOOR_Y + 60);
    const ry = progress * (FLOOR_Y + 30) - 20;
    const baseRx = ((i * 197 + 43) % (width + 180)) - 40;
    const rx = (baseRx - progress * 115 + width + 180) % (width + 120) - 60;
    const len = 18 + (i % 4) * 7;
    ctx.strokeStyle = `rgba(186, 230, 253, ${0.18 + (i % 3) * 0.08 + lightning * 0.14})`;
    ctx.lineWidth = i % 3 === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - len * 0.24, ry + len);
    ctx.stroke();

    if (i % 5 === 0) {
      const splashPhase = (elapsed * 3.1 + i * 0.43) % 1;
      const sx = ((i * 229) % (width - 80)) + 40;
      const sy = FLOOR_Y + 8 + (i % 4) * 14;
      ctx.strokeStyle = `rgba(165, 243, 252, ${(1 - splashPhase) * 0.24})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(
        sx,
        sy,
        3 + splashPhase * 11,
        1 + splashPhase * 2.5,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
  }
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
  ctx.shadowColor = '#f97316';
  ctx.shadowBlur = 22;
  ctx.fillRect(width * 0.5 - 32, 392, 64, 96);
  ctx.fillStyle = '#0d0405';
  ctx.shadowBlur = 0;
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
  ctx.shadowColor = '#ea580c';
  ctx.shadowBlur = 14;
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

  // 5. Drifting upward ember sparks
  ctx.save();
  for (let i = 0; i < 32; i++) {
    const progress = ((elapsed * (0.14 + (i % 5) * 0.035) + i * 0.19) % 1);
    const ex =
      ((i * 157 + Math.sin(elapsed * 1.9 + i) * 34 + width) % width);
    const ey = FLOOR_Y + 25 - progress * (FLOOR_Y - 60);
    const alpha = Math.sin(progress * Math.PI) * 0.85;
    const radius = 1.6 + (i % 3) * 0.9;
    ctx.fillStyle =
      i % 3 === 0
        ? `rgba(254, 240, 138, ${alpha})`
        : `rgba(251, 146, 60, ${alpha})`;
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
  ctx.shadowColor = '#bae6fd';
  ctx.shadowBlur = 24;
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
  elapsed: number,
  width = ARENA_WIDTH,
  height = ARENA_HEIGHT,
  theme: ArenaStageId = 'sunset',
) {
  switch (theme) {
    case 'bamboo':
      drawBambooForestBackdrop(ctx, elapsed, width, height);
      return;
    case 'forge':
      drawVolcanicForgeBackdrop(ctx, elapsed, width, height);
      return;
    case 'pagoda':
      drawCloudPagodaBackdrop(ctx, elapsed, width, height);
      return;
    case 'void_eclipse':
      drawSunsetOrVoidBackdrop(ctx, elapsed, width, height, true);
      return;
    case 'sunset':
    default:
      drawSunsetOrVoidBackdrop(ctx, elapsed, width, height, false);
      return;
  }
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
  ctx.shadowColor = accentPrimary;
  ctx.shadowBlur = isActiveGlow ? 16 : isEnergized ? 11 : 6;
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
  ctx.shadowColor = accentPrimary;
  ctx.shadowBlur = isActiveGlow ? 16 : isEnergized ? 11 : 6;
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

    ctx.fillStyle = '#070609';
    ctx.beginPath();
    ctx.moveTo(guardPos.x - nx * 3, guardPos.y - ny * 3);
    ctx.quadraticCurveTo(midPos.x - nx * 2.5, midPos.y - ny * 2.5, tip.x, tip.y);
    ctx.quadraticCurveTo(
      midPos.x + nx * 3,
      midPos.y + ny * 3,
      guardPos.x + nx * 2.5,
      guardPos.y + ny * 2.5,
    );
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = isActiveGlow ? '#fff2b2' : spec.accentPrimary;
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = isActiveGlow ? 18 : isEnergized ? 12 : 7;
    ctx.lineWidth = isActiveGlow ? 3.2 : 2;
    ctx.beginPath();
    ctx.moveTo(guardPos.x + nx * 2.2, guardPos.y + ny * 2.2);
    ctx.quadraticCurveTo(midPos.x + nx * 2.8, midPos.y + ny * 2.8, tip.x, tip.y);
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

    ctx.save();
    ctx.strokeStyle = isActiveGlow ? '#fef08a' : spec.accentPrimary;
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = isActiveGlow ? 20 : isEnergized ? 13 : 6;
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
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = isActiveGlow ? 18 : isEnergized ? 12 : 7;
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

    // Obsidian blade body
    ctx.fillStyle = '#050208';
    ctx.beginPath();
    ctx.moveTo(guardPos.x - nx * 4, guardPos.y - ny * 4);
    ctx.quadraticCurveTo(midPos.x - nx * 3, midPos.y - ny * 3, tip.x, tip.y);
    ctx.quadraticCurveTo(
      midPos.x + nx * 4.2,
      midPos.y + ny * 4.2,
      guardPos.x + nx * 3.5,
      guardPos.y + ny * 3.5,
    );
    ctx.closePath();
    ctx.fill();

    // Luminous dark purple-white edge
    ctx.save();
    ctx.strokeStyle = isActiveGlow ? '#fdf4ff' : spec.accentSecondary;
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = isActiveGlow ? 22 : isEnergized ? 15 : 9;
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
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = isActiveGlow ? 18 : isEnergized ? 12 : 7;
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
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = isActiveGlow ? 14 : 7;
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
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = isActiveGlow ? 18 : isEnergized ? 12 : 6;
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
  },
) {
  const spec = FIGHTER_SPECS[style];
  const alpha = options?.alpha ?? 1;
  const fill = options?.isHitFlash ? '#fff3e0' : options?.tint ?? '#070609';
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
    ctx.shadowColor = stanceSpec.accentPrimary;
    ctx.shadowBlur = 22;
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
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 12;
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
      ctx.shadowColor = '#d97706';
      ctx.shadowBlur = 14;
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
      ctx.shadowColor = '#06b6d4';
      ctx.shadowBlur = 14;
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
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 12;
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
        ctx.shadowColor = '#8b5cf6';
        ctx.shadowBlur = 24;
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
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 16;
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
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 10;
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
      ctx.shadowColor = '#c026d3';
      ctx.shadowBlur = 20;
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
      ctx.shadowColor = '#c026d3';
      ctx.shadowBlur = 20;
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
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(hx, hy, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Tattered flowing cape behind Kage
  if (style === 'void') {
    const capeWave = Math.sin(elapsed * 6.5) * 8;
    const capeWave2 = Math.cos(elapsed * 8.2) * 10;
    ctx.beginPath();
    ctx.moveTo(pose.chest.x - 6 * facing, pose.chest.y - 6);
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
    if (!options?.tint) ctx.stroke();
  }

  // 1. Back leg
  const clampFeet = options?.action === 'knockdown' || options?.action === 'ko';
  drawTaperedLimb(ctx, pose.backHip, pose.backKnee, 12.5, 9.5);
  drawTaperedLimb(ctx, pose.backKnee, pose.backFoot, 9, 5);
  drawFoot(ctx, pose.backFoot, facing, clampFeet);

  // 2. Back arm + Wind off-hand dagger / Ice off-hand sai
  drawTaperedLimb(ctx, pose.backShoulder, pose.backElbow, 8.5, 6.5);
  drawTaperedLimb(ctx, pose.backElbow, pose.backHand, 6.5, 5.5);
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

  // 3. Torso
  ctx.fillStyle = fill;
  const shoulderW =
    style === 'earth'
      ? 17
      : style === 'void'
        ? 16
        : style === 'wind'
          ? 13
          : 14.5;
  const waistW = style === 'earth' ? 11.5 : style === 'void' ? 10.5 : 9.5;
  const tx = Math.cos(pose.torsoAngle);
  const ty = Math.sin(pose.torsoAngle) * facing;

  ctx.beginPath();
  ctx.moveTo(pose.chest.x - tx * shoulderW, pose.chest.y - ty * shoulderW);
  ctx.lineTo(pose.chest.x + tx * shoulderW, pose.chest.y + ty * shoulderW);
  ctx.lineTo(pose.pelvis.x + tx * waistW, pose.pelvis.y + ty * waistW);
  ctx.lineTo(pose.pelvis.x + tx * (waistW + 6), pose.pelvis.y + 14);
  ctx.lineTo(pose.pelvis.x - tx * (waistW + 6), pose.pelvis.y + 14);
  ctx.lineTo(pose.pelvis.x - tx * waistW, pose.pelvis.y - ty * waistW);
  ctx.closePath();
  ctx.fill();
  if (!options?.tint) ctx.stroke();

  // Tetsu Earth Super Freeze: glowing amber tectonic cracks surging up torso
  if (isSuperFreeze && style === 'earth' && !options?.tint) {
    ctx.save();
    const pulse = 0.72 + Math.sin(elapsed * 24) * 0.28;
    ctx.strokeStyle = `rgba(253, 224, 71, ${pulse})`;
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 16;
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

  // Flowing obi sash / Wind scarf tail
  if (!options?.tint) {
    const wave = Math.sin(elapsed * (style === 'wind' ? 11 : 7.5) + facing) * 6;
    if (style === 'wind') {
      // Swept-back wind scarf from shoulders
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
    } else if (style !== 'void') {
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

  // 4. Front leg
  drawTaperedLimb(ctx, pose.frontHip, pose.frontKnee, 13.5, 10.5);
  drawTaperedLimb(ctx, pose.frontKnee, pose.frontFoot, 9.5, 5.2);
  drawFoot(ctx, pose.frontFoot, facing, clampFeet);

  if (
    !options?.tint &&
    isAttackGlow &&
    (options?.action === 'kick_stand' ||
      options?.action === 'kick_sweep' ||
      options?.action === 'kick_jump' ||
      options?.action === 'wakeup_kick')
  ) {
    ctx.save();
    ctx.strokeStyle = spec.accentSecondary;
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pose.frontKnee.x, pose.frontKnee.y);
    ctx.lineTo(pose.frontFoot.x + 8 * facing, pose.frontFoot.y);
    ctx.stroke();
    ctx.restore();
  }

  // 5. Head & distinct elemental martial silhouette headgear
  ctx.beginPath();
  ctx.arc(pose.head.x, pose.head.y, 13, 0, Math.PI * 2);
  ctx.fill();

  if (style === 'fire') {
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
  } else if (style === 'earth') {
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 4 * facing, pose.head.y - 10);
    ctx.lineTo(pose.head.x + 12 * facing, pose.head.y - 24);
    ctx.lineTo(pose.head.x + 6 * facing, pose.head.y - 9);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(pose.frontShoulder.x, pose.frontShoulder.y - 2, 12, Math.PI, 0);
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
    // Void Master: horned obsidian cowl + swept tattered scarf ribbon
    const flutter = Math.sin(elapsed * 8.5) * 7;
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 6 * facing, pose.head.y - 9);
    ctx.lineTo(pose.head.x - 16 * facing, pose.head.y - 25);
    ctx.lineTo(pose.head.x - 2 * facing, pose.head.y - 12);
    ctx.lineTo(pose.head.x + 11 * facing, pose.head.y - 24);
    ctx.lineTo(pose.head.x + 7 * facing, pose.head.y - 9);
    ctx.closePath();
    ctx.fill();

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
  } else if (style === 'lightning') {
    // Raiden: swept spiky tempest headband ribbons
    const flutter = Math.sin(elapsed * 14) * 5;
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 8 * facing, pose.head.y - 6);
    ctx.lineTo(pose.head.x - 34 * facing, pose.head.y - 16 + flutter * 0.4);
    ctx.lineTo(pose.head.x - 22 * facing, pose.head.y - 5);
    ctx.lineTo(pose.head.x - 42 * facing, pose.head.y + 3 + flutter);
    ctx.lineTo(pose.head.x - 10 * facing, pose.head.y + 2);
    ctx.closePath();
    ctx.fill();
  } else if (style === 'ice') {
    // Yuki: frost-shinobi hair crest + trailing glacial scarf veil
    const flutter = Math.sin(elapsed * 8) * 5;
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 4 * facing, pose.head.y - 10);
    ctx.lineTo(pose.head.x - 16 * facing, pose.head.y - 22);
    ctx.lineTo(pose.head.x - 2 * facing, pose.head.y - 11);
    ctx.closePath();
    ctx.fill();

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
    // Wind: sharp ninja cowl peak + swept twin ribbons
    const flutter = Math.sin(elapsed * 13) * 6;
    ctx.beginPath();
    ctx.moveTo(pose.head.x - 10 * facing, pose.head.y - 6);
    ctx.lineTo(pose.head.x - 36 * facing, pose.head.y - 11 + flutter * 0.5);
    ctx.lineTo(pose.head.x - 12 * facing, pose.head.y + 2);
    ctx.closePath();
    ctx.fill();
  }

  // 6. Glowing elemental eye (crimson flare for Kazan during Super Freeze, magenta flare for Kage intro)
  if (!options?.tint && options?.action !== 'ko') {
    ctx.save();
    const fireFreezeEye = isSuperFreeze && style === 'fire';
    const kageIntroEye =
      options?.action === 'intro' && style === 'void' && introP >= 0.56 && introP <= 0.94;
    ctx.fillStyle = fireFreezeEye ? '#ff2a1f' : kageIntroEye ? '#e879f9' : spec.eyeColor;
    ctx.shadowColor = fireFreezeEye ? '#ff3b1f' : kageIntroEye ? '#d946ef' : spec.accentPrimary;
    ctx.shadowBlur = kageIntroEye ? 24 : isSuperFreeze ? 22 : 11;
    const eyeX = pose.head.x + 7.5 * facing;
    const eyeY = pose.head.y - 1.5;
    const eyeScale = kageIntroEye ? 1.45 : fireFreezeEye ? 1.38 : 1;
    ctx.beginPath();
    ctx.moveTo(eyeX - 3.5 * facing * eyeScale, eyeY - 1.2 * eyeScale);
    ctx.lineTo(eyeX + 4.8 * facing * eyeScale, eyeY - 2.9 * eyeScale);
    ctx.lineTo(eyeX + 2.5 * facing * eyeScale, eyeY + 1.4 * eyeScale);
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
      ctx.shadowColor = '#f97316';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pose.weaponBase.x, pose.weaponBase.y);
      ctx.lineTo(pose.weaponTip.x, pose.weaponTip.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 8. Front arm
  ctx.fillStyle = fill;
  drawTaperedLimb(ctx, pose.frontShoulder, pose.frontElbow, 9, 7);
  drawTaperedLimb(ctx, pose.frontElbow, pose.frontHand, 7, 5.8);

  // 9. Block guard arc flash
  if (options?.isBlock && !options?.tint) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 240, 195, 0.72)';
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = 12;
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
    ctx.shadowColor = '#cbd5e1';
    ctx.shadowBlur = 18;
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
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = 20;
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
    ctx.shadowColor = '#ff5a1f';
    ctx.shadowBlur = 18;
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
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 16;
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
    ctx.shadowColor = '#06b6d4';
    ctx.shadowBlur = 10;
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
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 22;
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
    ctx.shadowColor = '#a78bfa';
    ctx.shadowBlur = 22;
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
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 18;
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
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 12;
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
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 22;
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
) {
  if (pts.length < 2) return;
  const spec = FIGHTER_SPECS[style];
  ctx.save();
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const alpha = Math.min(prev.alpha, curr.alpha);
    if (alpha <= 0.02) continue;

    ctx.fillStyle =
      style === 'fire'
        ? `rgba(255, 95, 30, ${alpha * 0.55})`
        : style === 'earth'
          ? `rgba(245, 165, 20, ${alpha * 0.45})`
          : style === 'water'
            ? `rgba(6, 182, 212, ${alpha * 0.5})`
            : style === 'lightning'
              ? `rgba(168, 85, 247, ${alpha * 0.52})`
              : style === 'ice'
                ? `rgba(56, 189, 248, ${alpha * 0.48})`
                : style === 'light'
                  ? `rgba(250, 204, 21, ${alpha * 0.5})`
                  : style === 'void'
                    ? `rgba(147, 51, 234, ${alpha * 0.58})`
                    : `rgba(167, 243, 208, ${alpha * 0.34})`;

    ctx.beginPath();
    ctx.moveTo(prev.x1, prev.y1);
    ctx.lineTo(prev.x2, prev.y2);
    ctx.lineTo(curr.x2, curr.y2);
    ctx.lineTo(curr.x1, curr.y1);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle =
      style === 'fire'
        ? `rgba(255, 225, 130, ${alpha * 0.88})`
        : style === 'earth'
          ? `rgba(254, 240, 138, ${alpha * 0.85})`
          : style === 'water'
            ? `rgba(165, 243, 252, ${alpha * 0.9})`
            : style === 'lightning'
              ? `rgba(233, 213, 255, ${alpha * 0.92})`
              : style === 'ice'
                ? `rgba(224, 242, 254, ${alpha * 0.92})`
                : style === 'light'
                  ? `rgba(254, 249, 195, ${alpha * 0.94})`
                  : style === 'void'
                    ? `rgba(245, 208, 254, ${alpha * 0.94})`
                    : `rgba(236, 253, 245, ${alpha * 0.85})`;
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = style === 'void' ? 14 : 10;
    ctx.lineWidth =
      style === 'earth'
        ? 3.5
        : style === 'void'
          ? 3.1
          : style === 'wind' || style === 'ice'
            ? 2.0
            : 2.5;
    ctx.beginPath();
    ctx.moveTo(prev.x2, prev.y2);
    ctx.lineTo(curr.x2, curr.y2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWeaponTrails(ctx: CanvasRenderingContext2D, fighter: Fighter) {
  drawTrailList(ctx, fighter.style, fighter.weaponTrail);
  if ((fighter.style === 'wind' || fighter.style === 'ice') && fighter.disarmTimer <= 0) {
    drawTrailList(ctx, fighter.style, fighter.offhandTrail);
  }
  drawTrailList(ctx, fighter.style, fighter.kickTrail);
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
  const action = overrideAction ?? f.action;
  const actionTime = overrideTime ?? f.actionTime;
  const actionDuration = overrideDur ?? f.actionDuration;

  const pose = solveWorldPose(
    f.x,
    f.y,
    f.facing,
    f.style,
    action,
    actionTime,
    actionDuration,
    animElapsed,
    f.comboStep,
    isDisarmed,
    f.attackVariant,
    f.grappleDir,
    f.grapplePhase,
    action === 'knockdown' ? f.knockdownPhase : 'none',
    (f.knockdownRollDir * f.facing) as -1 | 1,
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
  });

  // Hayate Gale Vault wind vortex rings
  if (f.style === 'wind' && action === 'skill') {
    ctx.save();
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.85)';
    ctx.shadowColor = '#34d399';
    ctx.shadowBlur = 14;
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
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 8;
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
  ctx.shadowColor = spec.accentPrimary;
  ctx.shadowBlur = 24;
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
    ctx.shadowColor = '#c026d3';
    ctx.shadowBlur = 20;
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
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 16;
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
    ctx.shadowColor = '#a855f7';
    ctx.shadowBlur = 18;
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
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 16;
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

  // 4. Active freeze aura particles
  sf.particles.forEach((p) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha * (p.life / p.maxLife));
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.6;
      const radius = p.size * (1 + (1 - p.life / p.maxLife) * 2.1);
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'rock') {
      ctx.fillStyle = '#18100c';
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.5;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size * 0.85);
      ctx.strokeRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size * 0.85);
    } else if (p.kind === 'droplet') {
      ctx.fillStyle = p.color;
      ctx.shadowColor = '#06b6d4';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 0.7, p.size * 1.2, Math.atan2(p.vy, p.vx), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'wind') {
      ctx.strokeStyle = p.color;
      ctx.shadowColor = '#34d399';
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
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

    ctx.shadowColor = '#ff5a1f';
    ctx.shadowBlur = 18;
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
    ctx.shadowColor = '#06b6d4';
    ctx.shadowBlur = 20;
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
    ctx.shadowColor = '#34d399';
    ctx.shadowBlur = 16;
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
    ctx.shadowColor = '#c026d3';
    ctx.shadowBlur = 18;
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
    ctx.shadowColor = '#a855f7';
    ctx.shadowBlur = 20;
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
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 16;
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
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 22;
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
  ctx.shadowColor = spec.accentPrimary;
  ctx.shadowBlur = 14;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, barH);
  ctx.lineTo(ARENA_WIDTH, barH);
  ctx.moveTo(0, ARENA_HEIGHT - barH);
  ctx.lineTo(ARENA_WIDTH, ARENA_HEIGHT - barH);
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
  ctx.shadowColor = spec.accentPrimary;
  ctx.shadowBlur = 24;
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
  ctx.shadowBlur = 8;
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = callout.secondary;
  ctx.fillText(
    `${spec.name.toUpperCase()}  •  ${playerLabel}  •  ELEMENTAL SURGE`,
    0,
    -10,
    520,
  );

  // Main cut-in Surge Callout (maxWidth prevents clipping on any viewport)
  ctx.font = '900 32px "Cinzel", Georgia, serif';
  ctx.shadowColor = callout.glow;
  ctx.shadowBlur = 20;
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

  drawBackdrop(
    ctx,
    worldElapsed,
    ARENA_WIDTH,
    ARENA_HEIGHT,
    state.arena,
  );

  // Ambient dust/embers for Sunset Dojo & Void Eclipse (Forge/Bamboo/Pagoda render their weather inside drawBackdrop)
  if (state.arena === 'sunset' || state.arena === 'void_eclipse') {
    const isVoidArena = state.arena === 'void_eclipse';
    ctx.save();
    for (let i = 0; i < (isVoidArena ? 22 : 14); i++) {
      const px =
        ((i * 173 + worldElapsed * (18 + (i % 4) * 7)) % (ARENA_WIDTH + 40)) - 20;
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
  drawWeaponTrails(ctx, state.p1);
  drawWeaponTrails(ctx, state.p2);

  // Fighters (KO rests behind victorious fighter; Super Freeze actor renders after scrim)
  const orderedFighters = [state.p1, state.p2].sort((a, b) => {
    if (a.action === 'ko' && b.action !== 'ko') return -1;
    if (b.action === 'ko' && a.action !== 'ko') return 1;
    return 0;
  });
  orderedFighters.forEach((f) => {
    if (sf && f.id === sf.actorId) return;
    renderSingleFighter(ctx, f, worldElapsed);
  });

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
      ctx.shadowColor = '#06b6d4';
      ctx.shadowBlur = 16;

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
      ctx.shadowColor = '#34d399';
      ctx.shadowBlur = 18;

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

      ctx.shadowColor = '#c026d3';
      ctx.shadowBlur = 16;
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

      ctx.shadowColor = '#a855f7';
      ctx.shadowBlur = 22;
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

      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 16;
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

      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 22;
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

  // Particles
  state.particles.forEach((p) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha * (p.life / p.maxLife));
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      const radius = p.size * (1 + (1 - p.life / p.maxLife) * 2.2);
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'rock') {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size * 0.8);
    } else if (p.kind === 'droplet') {
      ctx.fillStyle = p.color;
      ctx.shadowColor = '#06b6d4';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 0.7, p.size * 1.15, Math.atan2(p.vy, p.vx), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'wind') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
      ctx.stroke();
    } else if (p.kind === 'dust') {
      const expand = 1 + (1 - p.life / Math.max(0.01, p.maxLife)) * 0.75;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * expand, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.strokeStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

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

  ctx.restore();

  // Screen-space widescreen black letterbox bars & elemental brush-stroke cut-in banner
  if (sf) {
    drawSuperFreezeScreenOverlay(ctx, state, sf);
  }
}

export function renderFighterPreview(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  elapsed: number,
  width: number,
  height: number,
  action: 'idle' | 'victory' = 'idle',
) {
  ctx.clearRect(0, 0, width, height);

  const bg = ctx.createRadialGradient(
    width * 0.5,
    height * 0.56,
    12,
    width * 0.5,
    height * 0.56,
    width * 0.65,
  );
  if (style === 'fire') {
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

  const floorY = height - 22;
  ctx.fillStyle = 'rgba(255, 195, 120, 0.2)';
  ctx.fillRect(24, floorY, width - 48, 1.5);

  const isVictory = action === 'victory';
  const actionTimer = isVictory ? elapsed % 3.2 : 0;
  const actionProgress = isVictory ? Math.min(1, actionTimer / 0.85) : 0;

  const pose = solveWorldPose(
    width * 0.48,
    floorY,
    1,
    style,
    action,
    actionTimer,
    actionProgress,
    elapsed,
  );
  drawFighterSilhouette(ctx, style, pose, 1, elapsed, {
    isEnergized: true,
    action,
  });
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
  );
  drawFighterSilhouette(ctx, 'fire', leftPose, 1, elapsed, {
    isEnergized: true,
    action: 'idle',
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
  );
  drawFighterSilhouette(ctx, 'water', rightPose, -1, elapsed + 0.9, {
    isEnergized: true,
    action: 'idle',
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
  ctx.shadowColor = spec.color;
  ctx.shadowBlur = 14;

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

function getPreviewMotion(
  style: ElementStyle,
  previewId: MovePreviewId,
  elapsed: number,
  baseX: number,
  floorY: number,
): {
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
} {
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
      const dur = spec.surge.windup + spec.surge.active + spec.surge.recovery + 0.25;
      const pause = 0.55;
      const cycle = dur + pause;
      const t = elapsed % cycle;
      const inSurge = t < dur;
      const dashOffset =
        style === 'fire' && inSurge && t > spec.surge.windup
          ? Math.min(1, (t - spec.surge.windup) / (spec.surge.active + 0.1)) * 96 - 32
          : 0;
      const active =
        inSurge && t >= spec.surge.windup && t <= spec.surge.windup + spec.surge.active + 0.2;
      return {
        x: baseX - 24 + dashOffset,
        y: floorY,
        action: inSurge ? 'surge' : 'idle',
        actionTime: inSurge ? Math.min(t, spec.surge.windup + spec.surge.active + spec.surge.recovery) : 0,
        actionDuration: spec.surge.windup + spec.surge.active + spec.surge.recovery,
        comboStep: 1,
        isAttackGlow: active || inSurge,
        isBlock: false,
        isEnergized: true,
        isDisarmed: false,
        isIronWillFlash: false,
        showWeaponTrail: inSurge && t >= spec.surge.windup && t <= spec.surge.windup + spec.surge.active + 0.1,
        showKickTrail: false,
        loopProgress: t / cycle,
        windupRatio: spec.surge.windup / cycle,
        activeRatio: (spec.surge.windup + spec.surge.active) / cycle,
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
  }
}

export function renderMovePreview(
  ctx: CanvasRenderingContext2D,
  style: ElementStyle,
  previewId: MovePreviewId,
  elapsed: number,
  width: number,
  height: number,
) {
  ctx.clearRect(0, 0, width, height);
  const spec = FIGHTER_SPECS[style];

  // Dark dojo backdrop + subtle elemental radial glow
  const bg = ctx.createRadialGradient(
    width * 0.45,
    height * 0.56,
    14,
    width * 0.45,
    height * 0.56,
    width * 0.68,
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

  const floorY = height - 30;
  const baseX = width * 0.39;

  // Floor horizon & sheen
  ctx.fillStyle = 'rgba(255, 195, 120, 0.22)';
  ctx.fillRect(20, floorY, width - 40, 1.5);
  ctx.fillStyle = 'rgba(12, 6, 10, 0.6)';
  ctx.fillRect(20, floorY + 1.5, width - 40, height - floorY);

  const m = getPreviewMotion(style, previewId, elapsed, baseX, floorY);

  // Contact shadow
  const lift = Math.max(0, floorY - m.y);
  const shadowScale = Math.max(0.45, 1 - lift / 220);
  ctx.fillStyle = `rgba(4, 2, 4, ${0.58 * shadowScale})`;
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
      });
    }
  } else if (previewId === 'surge' && style === 'fire' && m.action === 'surge' && m.actionTime > spec.surge.windup) {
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
      });
    }
  }

  // Synthesize smooth recent weapon / kick trail arc from recent timestamps
  if (m.showWeaponTrail || m.showKickTrail) {
    const samples = 6;
    const trailPts: TrailPoint[] = [];
    const offhandPts: TrailPoint[] = [];
    const kickPts: TrailPoint[] = [];
    for (let i = samples; i >= 0; i--) {
      const sampleElapsed = elapsed - i * 0.016;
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
        sm.isDisarmed,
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
          x2: sp.weaponTip.x,
          y2: sp.weaponTip.y,
          alpha,
        });
        if (style === 'wind' || style === 'ice') {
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

  // Current fighter silhouette pose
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
  );

  // Special preview overlays: Weapon Clash partner & spark burst
  if (previewId === 'clash') {
    const p2X = width * 0.61 + (baseX - 42 - m.x);
    const p2Pose = solveWorldPose(
      p2X,
      floorY,
      -1,
      'water',
      m.action,
      m.actionTime,
      m.actionDuration,
      elapsed,
      1,
      false,
    );
    drawFighterSilhouette(ctx, 'water', p2Pose, -1, elapsed, {
      isAttackGlow: m.isAttackGlow,
      action: m.action,
    });
    if (m.isAttackGlow) {
      const cx = (pose.weaponTip.x + p2Pose.weaponTip.x) * 0.5;
      const cy = (pose.weaponTip.y + p2Pose.weaponTip.y) * 0.5;
      ctx.save();
      ctx.strokeStyle = '#fef08a';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4 + elapsed * 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 6, cy + Math.sin(ang) * 6);
        ctx.lineTo(cx + Math.cos(ang) * 24, cy + Math.sin(ang) * 24);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Special preview overlays: Grapple Dummy Partner & Floor Slam Ring
  if (previewId === 'grapple_forward' || previewId === 'grapple_back') {
    const partnerStyle: ElementStyle = style === 'water' ? 'fire' : 'water';
    const dir: GrappleDir = previewId === 'grapple_back' ? 'back' : 'forward';
    const clinchX = m.x + 48;
    const targetX = dir === 'forward' ? m.x + 102 : m.x - 102;
    let p2X = clinchX;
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
      }
    } else {
      p2X = m.x + 54;
    }
    const p2Pose = solveWorldPose(
      p2X,
      p2Y,
      -1,
      partnerStyle,
      p2Action,
      p2Time,
      GRAPPLE_SPECS.totalDuration,
      elapsed,
      1,
      false,
      'neutral',
      dir,
      p2Phase,
    );
    drawFighterSilhouette(ctx, partnerStyle, p2Pose, -1, elapsed, {
      action: p2Action,
      isBlock: m.action === 'idle',
    });

    if (
      m.action === 'attack_grapple' &&
      m.actionTime >= GRAPPLE_SPECS.techWindow + GRAPPLE_SPECS.tossDuration
    ) {
      const impactP = Math.min(
        1,
        (m.actionTime - (GRAPPLE_SPECS.techWindow + GRAPPLE_SPECS.tossDuration)) /
          0.18,
      );
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - impactP);
      ctx.strokeStyle = spec.accentSecondary;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(targetX, floorY, 16 + impactP * 38, 6 + impactP * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Floor slam burst ring on Air + Heavy Dive Slam in Directional Heavies preview
  if (
    previewId === 'dir_heavies' &&
    m.attackVariant === 'air' &&
    m.action === 'attack_heavy' &&
    m.y >= floorY - 2
  ) {
    ctx.save();
    ctx.strokeStyle = spec.accentSecondary;
    ctx.shadowColor = spec.accentPrimary;
    ctx.shadowBlur = 12;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(m.x, floorY, 34, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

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
  });

  // Floor dust burst on sweep floor slam in Wakeup Recovery preview
  if (
    previewId === 'wakeup' &&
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

  // Preview extras for Signature Skills (Tidal Blink mist cloud & Gale Vault vortex rings)
  if (previewId === 'skill') {
    if (style === 'water' && (elapsed % 1.65) >= 0.45) {
      ctx.save();
      const grad = ctx.createRadialGradient(baseX - 38, floorY - 22, 6, baseX - 38, floorY - 22, 54);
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

  // Ducking Head-Hit visual guide (shows high slash trajectory passing above crouching head)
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

  // Elemental Surge visual effects inside preview viewport
  if (previewId === 'surge' && m.action === 'surge' && m.actionTime >= spec.surge.windup) {
    const surgeP = Math.min(
      1,
      (m.actionTime - spec.surge.windup) / Math.max(0.18, spec.surge.active + 0.12),
    );
    ctx.save();
    if (style === 'earth') {
      const waveX = m.x + 48 + surgeP * 120;
      ctx.fillStyle = '#120a0d';
      ctx.strokeStyle = '#fbbf24';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 14;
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
      ctx.shadowColor = '#06b6d4';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        const pt = i / 10;
        const px = pose.frontHand.x + (tipX - pose.frontHand.x) * pt;
        const py = yMid + Math.sin(pt * Math.PI * 3 - elapsed * 20) * 9 * Math.sin(pt * Math.PI);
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
      ctx.shadowColor = '#34d399';
      ctx.shadowBlur = 14;
      for (let r = 0; r < 5; r++) {
        const frac = (r / 5 + elapsed * 2.4) % 1;
        const ry = floorY - frac * h;
        const rx = 12 + frac * 26;
        ctx.strokeStyle =
          r % 2 === 0 ? 'rgba(236, 253, 245, 0.85)' : 'rgba(52, 211, 153, 0.8)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(cx + Math.sin(elapsed * 16 + r) * 4, ry, rx, 5 + frac * 3, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (style === 'lightning') {
      const px = m.x + 92;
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
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 14;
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
      const beamW = 55 + surgeP * 155;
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
      ctx.shadowColor = '#c026d3';
      ctx.shadowBlur = 14;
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
      if (projX < width + 40) {
        drawThrowProjectile(ctx, style, projX, projY, 1, elapsed);
      }
    }
  }

  // Rising crimson lifesteal / golden overcharge particles in enchantment preview
  if (previewId === 'enchant_lifesteal' || previewId === 'enchant_overcharge') {
    const pColor =
      previewId === 'enchant_lifesteal' ? '#ef4444' : '#facc15';
    ctx.save();
    ctx.fillStyle = pColor;
    ctx.shadowColor = pColor;
    ctx.shadowBlur = 8;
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
}
