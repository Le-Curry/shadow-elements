// Painterly, atmospheric multi-layer offscreen-cached arena backdrops.
// Designed for a single static bake per stage (1 drawImage blit per frame)
// with zero ctx.shadowBlur for locked 60 FPS Android performance.

import {getDefaultWeatherForArena} from './mutators';
import type {ArenaStageId, StageWeatherPreset} from './types';

export function drawPainterlyArenaBackdrop(
  ctx: CanvasRenderingContext2D,
  theme: string,
  w: number,
  h: number,
  floorY: number,
  weatherPreset?: StageWeatherPreset,
): void {
  const activeWeather =
    weatherPreset ?? getDefaultWeatherForArena(theme as ArenaStageId);
  ctx.save();
  switch (theme) {
    case 'bamboo':
      drawJungleCanopyArena(ctx, w, h, floorY);
      break;
    case 'forge':
      drawDemonWastelandArena(ctx, w, h, floorY);
      break;
    case 'pagoda':
      drawTwilightPagodaArena(ctx, w, h, floorY);
      break;
    case 'void_eclipse':
      drawEclipseSanctuaryArena(ctx, w, h, floorY);
      break;
    case 'sunset':
    default:
      drawDesertShipwreckArena(ctx, w, h, floorY);
      break;
  }
  drawWeatherStageArchitecture(ctx, w, h, floorY, activeWeather);
  applyWeatherLightingVariant(ctx, theme, w, h, floorY, activeWeather);
  ctx.restore();
}

function drawWeatherStageArchitecture(
  ctx: CanvasRenderingContext2D,
  w: number,
  _h: number,
  floorY: number,
  weather: StageWeatherPreset,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, floorY + 2);
  ctx.clip();

  if (weather === 'dawn') {
    // Misty distant mountain peaks + layered Pagoda Rooftop silhouettes
    ctx.fillStyle = 'rgba(72, 46, 78, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(0, floorY * 0.64);
    ctx.lineTo(w * 0.14, floorY * 0.42);
    ctx.lineTo(w * 0.29, floorY * 0.56);
    ctx.lineTo(w * 0.48, floorY * 0.39);
    ctx.lineTo(w * 0.67, floorY * 0.55);
    ctx.lineTo(w * 0.85, floorY * 0.41);
    ctx.lineTo(w, floorY * 0.54);
    ctx.lineTo(w, floorY);
    ctx.closePath();
    ctx.fill();

    // Soft rose-gold horizon mist between mountain ridge & pagoda eaves
    const dawnMist = ctx.createLinearGradient(0, floorY * 0.52, 0, floorY);
    dawnMist.addColorStop(0, 'rgba(254, 215, 170, 0)');
    dawnMist.addColorStop(0.65, 'rgba(253, 186, 116, 0.20)');
    dawnMist.addColorStop(1, 'rgba(254, 240, 199, 0.32)');
    ctx.fillStyle = dawnMist;
    ctx.fillRect(0, floorY * 0.52, w, floorY * 0.48);

    const drawPagodaSilhouette = (px: number, baseY: number, sc: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(px - 2.2 * sc, baseY - 196 * sc, 4.4 * sc, 30 * sc);
      const tiers = [
        {y: -168, rw: 58, rh: 20, bw: 34, bh: 28},
        {y: -120, rw: 82, rh: 24, bw: 48, bh: 34},
        {y: -66, rw: 108, rh: 26, bw: 66, bh: 66},
      ];
      for (const t of tiers) {
        ctx.beginPath();
        ctx.moveTo(px - t.rw * sc, baseY + (t.y + t.rh * 0.52) * sc);
        ctx.quadraticCurveTo(px - t.rw * 0.4 * sc, baseY + (t.y + t.rh * 0.86) * sc, px, baseY + t.y * sc);
        ctx.quadraticCurveTo(px + t.rw * 0.4 * sc, baseY + (t.y + t.rh * 0.86) * sc, px + t.rw * sc, baseY + (t.y + t.rh * 0.52) * sc);
        ctx.quadraticCurveTo(px + t.rw * 0.48 * sc, baseY + (t.y + t.rh * 1.15) * sc, px + t.bw * sc, baseY + (t.y + t.rh) * sc);
        ctx.lineTo(px - t.bw * sc, baseY + (t.y + t.rh) * sc);
        ctx.quadraticCurveTo(px - t.rw * 0.48 * sc, baseY + (t.y + t.rh * 1.15) * sc, px - t.rw * sc, baseY + (t.y + t.rh * 0.52) * sc);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(px - t.bw * sc, baseY + (t.y + t.rh - 2) * sc, t.bw * 2 * sc, t.bh * sc);
      }
    };
    drawPagodaSilhouette(w * 0.14, floorY * 0.96, 0.72, 'rgba(42, 24, 48, 0.52)');
    drawPagodaSilhouette(w * 0.84, floorY * 0.98, 0.88, 'rgba(34, 18, 42, 0.62)');
  } else if (weather === 'sunset') {
    // Mist-Shrouded Bamboo Bridge spanning the midground ravine
    const bridgeLeft = w * 0.18;
    const bridgeRight = w * 0.82;
    const deckY = (t: number) => floorY * 0.78 - Math.sin(t * Math.PI) * (floorY * 0.08);
    ctx.strokeStyle = 'rgba(44, 22, 16, 0.58)';
    ctx.lineCap = 'round';
    // Curved upper handrail & deck arch
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const bx = bridgeLeft + (bridgeRight - bridgeLeft) * t;
      const by = deckY(t);
      if (i === 0) ctx.moveTo(bx, by);
      else ctx.lineTo(bx, by);
    }
    ctx.stroke();

    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const bx = bridgeLeft + (bridgeRight - bridgeLeft) * t;
      const by = deckY(t) - 24;
      if (i === 0) ctx.moveTo(bx, by);
      else ctx.lineTo(bx, by);
    }
    ctx.stroke();

    // Vertical bamboo bridge posts & diagonal cross lashings
    ctx.lineWidth = 3.0;
    for (let p = 0; p <= 8; p++) {
      const t = p / 8;
      const bx = bridgeLeft + (bridgeRight - bridgeLeft) * t;
      const by = deckY(t);
      ctx.beginPath();
      ctx.moveTo(bx, by - 26);
      ctx.lineTo(bx, floorY + 2);
      ctx.stroke();
    }

    // Golden sunset valley mist veiling the bridge base
    const bridgeMist = ctx.createLinearGradient(0, floorY * 0.74, 0, floorY);
    bridgeMist.addColorStop(0, 'rgba(254, 215, 170, 0)');
    bridgeMist.addColorStop(1, 'rgba(251, 146, 60, 0.24)');
    ctx.fillStyle = bridgeMist;
    ctx.fillRect(0, floorY * 0.74, w, floorY * 0.26);
  } else if (weather === 'night') {
    // Moonlit Waterfall Cliffside silhouette on upper-left/mid-right crags + mist gorge
    ctx.fillStyle = 'rgba(10, 22, 46, 0.62)';
    ctx.beginPath();
    ctx.moveTo(w * 0.68, floorY);
    ctx.lineTo(w * 0.72, floorY * 0.42);
    ctx.lineTo(w * 0.79, floorY * 0.30);
    ctx.lineTo(w * 0.88, floorY * 0.34);
    ctx.lineTo(w * 0.96, floorY * 0.24);
    ctx.lineTo(w, floorY * 0.28);
    ctx.lineTo(w, floorY);
    ctx.closePath();
    ctx.fill();

    // Secondary left-ridge crag silhouette
    ctx.fillStyle = 'rgba(12, 26, 52, 0.46)';
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(0, floorY * 0.46);
    ctx.lineTo(w * 0.09, floorY * 0.40);
    ctx.lineTo(w * 0.16, floorY * 0.62);
    ctx.lineTo(w * 0.22, floorY);
    ctx.closePath();
    ctx.fill();

    // Base waterfall channel backing (animated sheen overlaid dynamically in renderer)
    const wfGrad = ctx.createLinearGradient(w * 0.81, floorY * 0.34, w * 0.84, floorY);
    wfGrad.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
    wfGrad.addColorStop(0.65, 'rgba(125, 211, 252, 0.26)');
    wfGrad.addColorStop(1, 'rgba(224, 242, 254, 0.44)');
    ctx.fillStyle = wfGrad;
    ctx.fillRect(w * 0.805, floorY * 0.34, w * 0.036, floorY * 0.66);
  } else {
    // Blood Eclipse: Shattered Eclipse Shrine (broken tilted torii gate & fractured pillars)
    ctx.fillStyle = 'rgba(20, 6, 24, 0.68)';
    // Left standing cracked torii pillar
    const lx = w * 0.32;
    const rx = w * 0.68;
    ctx.beginPath();
    ctx.moveTo(lx - 11, floorY);
    ctx.lineTo(lx - 8, floorY * 0.38);
    ctx.lineTo(lx + 9, floorY * 0.38);
    ctx.lineTo(lx + 11, floorY);
    ctx.closePath();
    ctx.fill();
    // Right snapped pillar (broken mid-height)
    ctx.beginPath();
    ctx.moveTo(rx - 11, floorY);
    ctx.lineTo(rx - 8, floorY * 0.56);
    ctx.lineTo(rx + 6, floorY * 0.49);
    ctx.lineTo(rx + 12, floorY);
    ctx.closePath();
    ctx.fill();

    // Tilted broken upper kasagi beam resting diagonally on left pillar
    ctx.save();
    ctx.translate(lx + 2, floorY * 0.40);
    ctx.rotate(0.24);
    ctx.beginPath();
    ctx.moveTo(-88, -14);
    ctx.quadraticCurveTo(80, -4, 245, -18);
    ctx.lineTo(232, 6);
    ctx.lineTo(-76, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Crimson shrine mist along floor horizon
    const shrineMist = ctx.createLinearGradient(0, floorY * 0.72, 0, floorY);
    shrineMist.addColorStop(0, 'rgba(225, 29, 72, 0)');
    shrineMist.addColorStop(1, 'rgba(190, 18, 60, 0.24)');
    ctx.fillStyle = shrineMist;
    ctx.fillRect(0, floorY * 0.72, w, floorY * 0.28);
  }

  ctx.restore();
}

function applyWeatherLightingVariant(
  ctx: CanvasRenderingContext2D,
  theme: string,
  w: number,
  h: number,
  floorY: number,
  weather: StageWeatherPreset,
): void {
  const defaultWeather = getDefaultWeatherForArena(theme as ArenaStageId);
  if (weather === defaultWeather) {
    // Even on matching defaults, ensure Blood Eclipse & Dawn keep distinct atmospheric punch
    if (weather === 'eclipse') {
      const eMist = ctx.createLinearGradient(0, floorY * 0.65, 0, floorY);
      eMist.addColorStop(0, 'rgba(225, 29, 72, 0)');
      eMist.addColorStop(1, 'rgba(225, 29, 72, 0.22)');
      ctx.fillStyle = eMist;
      ctx.fillRect(0, floorY * 0.65, w, floorY * 0.35);
    }
    return;
  }

  ctx.save();
  if (weather === 'dawn') {
    // Temple Dawn: rose-gold morning sky glaze + warm bright horizon mist so silhouettes stay razor sharp
    const skyTint = ctx.createLinearGradient(0, 0, 0, floorY);
    skyTint.addColorStop(0, 'rgba(88, 28, 86, 0.34)');
    skyTint.addColorStop(0.45, 'rgba(244, 114, 182, 0.26)');
    skyTint.addColorStop(0.82, 'rgba(253, 186, 116, 0.34)');
    skyTint.addColorStop(1, 'rgba(254, 240, 199, 0.46)');
    ctx.fillStyle = skyTint;
    ctx.fillRect(0, 0, w, floorY + 2);

    const sunBloom = ctx.createRadialGradient(
      w * 0.30, floorY * 0.28, 8,
      w * 0.30, floorY * 0.30, w * 0.42,
    );
    sunBloom.addColorStop(0, 'rgba(255, 248, 220, 0.68)');
    sunBloom.addColorStop(0.35, 'rgba(251, 191, 36, 0.32)');
    sunBloom.addColorStop(1, 'rgba(244, 114, 182, 0)');
    ctx.fillStyle = sunBloom;
    ctx.fillRect(0, 0, w, floorY);
  } else if (weather === 'sunset') {
    // Golden Sunset: fiery crimson-amber dusk wash + warm horizon haze
    const skyTint = ctx.createLinearGradient(0, 0, 0, floorY);
    skyTint.addColorStop(0, 'rgba(69, 10, 10, 0.34)');
    skyTint.addColorStop(0.45, 'rgba(194, 65, 12, 0.32)');
    skyTint.addColorStop(0.84, 'rgba(245, 158, 11, 0.36)');
    skyTint.addColorStop(1, 'rgba(254, 215, 170, 0.44)');
    ctx.fillStyle = skyTint;
    ctx.fillRect(0, 0, w, floorY + 2);

    const duskGlow = ctx.createRadialGradient(
      w * 0.72, floorY * 0.44, 10,
      w * 0.72, floorY * 0.46, w * 0.42,
    );
    duskGlow.addColorStop(0, 'rgba(254, 240, 138, 0.56)');
    duskGlow.addColorStop(0.42, 'rgba(249, 115, 22, 0.28)');
    duskGlow.addColorStop(1, 'rgba(124, 45, 18, 0)');
    ctx.fillStyle = duskGlow;
    ctx.fillRect(0, 0, w, floorY);
  } else if (weather === 'night') {
    // Starlit Night: deep indigo-navy nocturnal canopy + bright moonlight horizon mist
    const nightTint = ctx.createLinearGradient(0, 0, 0, floorY);
    nightTint.addColorStop(0, 'rgba(5, 10, 34, 0.66)');
    nightTint.addColorStop(0.5, 'rgba(17, 34, 84, 0.48)');
    nightTint.addColorStop(0.86, 'rgba(59, 130, 246, 0.24)');
    nightTint.addColorStop(1, 'rgba(186, 230, 253, 0.34)');
    ctx.fillStyle = nightTint;
    ctx.fillRect(0, 0, w, floorY + 2);

    // Silver-blue moon halo & crisp disc in upper-right sky
    const mx = w * 0.76;
    const my = floorY * 0.24;
    const mr = Math.min(w, h) * 0.085;
    const moonGlow = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 3.4);
    moonGlow.addColorStop(0, 'rgba(224, 242, 254, 0.84)');
    moonGlow.addColorStop(0.35, 'rgba(147, 197, 253, 0.34)');
    moonGlow.addColorStop(1, 'rgba(30, 58, 138, 0)');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, w, floorY);

    ctx.fillStyle = 'rgba(239, 246, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();

    // Crisp static starfield pinpricks
    ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
    for (let i = 0; i < 32; i++) {
      const sx = (((i * 197.7 + 43) % 100) / 100) * w;
      const sy = (((i * 73.3 + 11) % 48) / 100) * floorY;
      ctx.beginPath();
      ctx.arc(sx, sy, 0.8 + (i % 3) * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Blood Eclipse: ominous crimson sky veil + blazing scarlet eclipse solar corona + bright crimson horizon rim
    const eclipseTint = ctx.createLinearGradient(0, 0, 0, floorY);
    eclipseTint.addColorStop(0, 'rgba(12, 2, 16, 0.68)');
    eclipseTint.addColorStop(0.45, 'rgba(127, 13, 38, 0.52)');
    eclipseTint.addColorStop(0.85, 'rgba(225, 29, 72, 0.38)');
    eclipseTint.addColorStop(1, 'rgba(253, 164, 175, 0.42)');
    ctx.fillStyle = eclipseTint;
    ctx.fillRect(0, 0, w, floorY + 2);

    const ex = w * 0.5;
    const ey = floorY * 0.30;
    const er = Math.min(w, h) * 0.115;
    const corona = ctx.createRadialGradient(ex, ey, er * 0.82, ex, ey, er * 3.8);
    corona.addColorStop(0, 'rgba(255, 228, 230, 0.94)');
    corona.addColorStop(0.24, 'rgba(244, 63, 94, 0.64)');
    corona.addColorStop(0.58, 'rgba(168, 85, 247, 0.24)');
    corona.addColorStop(1, 'rgba(30, 4, 24, 0)');
    ctx.fillStyle = corona;
    ctx.fillRect(0, 0, w, floorY);

    ctx.fillStyle = '#060208';
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(254, 205, 211, 0.94)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(ex, ey, er + 1, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Re-anchor crisp dark foreground silhouette edge along floorY
  drawGroundSilhouette(
    ctx,
    w,
    h,
    floorY,
    weather === 'eclipse'
      ? 'rgba(244, 63, 94, 0.44)'
      : weather === 'night'
        ? 'rgba(147, 197, 253, 0.38)'
        : weather === 'dawn'
          ? 'rgba(253, 186, 116, 0.42)'
          : 'rgba(251, 146, 60, 0.40)',
    '#050307',
  );
  ctx.restore();
}

function drawGroundSilhouette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
  rimColor: string,
  baseColor = '#070608',
): void {
  // Subtle uneven terrain edge so the ink-black silhouette floor feels painterly
  ctx.beginPath();
  ctx.moveTo(0, floorY + 2);
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * w;
    const wave =
      Math.sin(i * 1.45) * 2.2 +
      Math.cos(i * 3.1) * 1.1;
    ctx.lineTo(x, floorY + wave);
  }
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fillStyle = baseColor;
  ctx.fill();

  // Crisp subtle horizon rim glow
  const rimGrad = ctx.createLinearGradient(0, floorY - 3, 0, floorY + 10);
  rimGrad.addColorStop(0, rimColor);
  rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, floorY - 2, w, 12);
}

// ============================================================================
// 1. BAMBOO -> LUSH SUNLIT JUNGLE CANOPY
// ============================================================================
function drawJungleCanopyArena(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
): void {
  // Sunlit emerald-gold sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, floorY);
  sky.addColorStop(0.0, '#2a6240');
  sky.addColorStop(0.14, '#3d7c4c');
  sky.addColorStop(0.28, '#549956');
  sky.addColorStop(0.42, '#71b063');
  sky.addColorStop(0.56, '#8ac070');
  sky.addColorStop(0.70, '#6eab6b');
  sky.addColorStop(0.84, '#4c8c62');
  sky.addColorStop(1.0, '#24523c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, floorY + 8);
  // Subtle diagonal atmospheric wash to prevent 8-bit gradient banding
  const skyWash = ctx.createLinearGradient(0, 0, w, floorY);
  skyWash.addColorStop(0, 'rgba(224, 248, 172, 0.06)');
  skyWash.addColorStop(0.5, 'rgba(130, 198, 134, 0.03)');
  skyWash.addColorStop(1, 'rgba(20, 56, 40, 0.09)');
  ctx.fillStyle = skyWash;
  ctx.fillRect(0, 0, w, floorY + 8);

  // Warm sunlit canopy bloom upper-left / center
  const bloom = ctx.createRadialGradient(
    w * 0.36, floorY * 0.28, 10,
    w * 0.36, floorY * 0.34, w * 0.48,
  );
  bloom.addColorStop(0, 'rgba(246, 250, 178, 0.78)');
  bloom.addColorStop(0.35, 'rgba(202, 232, 128, 0.42)');
  bloom.addColorStop(0.7, 'rgba(116, 186, 98, 0.12)');
  bloom.addColorStop(1, 'rgba(40, 96, 62, 0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, w, floorY);

  // Far misty receding tree trunks
  const drawTrunks = (
    count: number,
    color: string,
    minW: number,
    maxW: number,
    seed: number,
    tiltMax: number,
  ) => {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const r1 = Math.sin(i * 12.9898 + seed) * 43758.5453;
      const frac = r1 - Math.floor(r1);
      const r2 = Math.sin(i * 78.233 + seed * 1.7) * 43758.5453;
      const f2 = r2 - Math.floor(r2);
      const x = ((i + 0.15 + frac * 0.7) / count) * w;
      const tw = minW + f2 * (maxW - minW);
      const tilt = (frac - 0.5) * tiltMax;
      ctx.beginPath();
      ctx.moveTo(x - tw * 0.55, floorY + 6);
      ctx.lineTo(x - tw * 0.4 + tilt, 0);
      ctx.lineTo(x + tw * 0.4 + tilt, 0);
      ctx.lineTo(x + tw * 0.65, floorY + 6);
      ctx.closePath();
      ctx.fill();
    }
  };

  drawTrunks(20, 'rgba(56, 124, 82, 0.28)', w * 0.012, w * 0.028, 1.3, 18);
  drawTrunks(13, 'rgba(34, 96, 68, 0.42)', w * 0.022, w * 0.048, 4.7, 26);

  // Soft sunlit mist band separating distant trunks
  const mist = ctx.createLinearGradient(0, floorY * 0.25, 0, floorY);
  mist.addColorStop(0, 'rgba(218, 240, 165, 0.0)');
  mist.addColorStop(0.55, 'rgba(182, 224, 152, 0.26)');
  mist.addColorStop(1, 'rgba(110, 178, 134, 0.48)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, floorY * 0.25, w, floorY * 0.75);

  // Diagonal sunlit god-rays (clamped so overlapping shafts stay translucent)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rays = [
    { x: 0.18, width: 0.09, alpha: 0.07 },
    { x: 0.34, width: 0.13, alpha: 0.09 },
    { x: 0.52, width: 0.08, alpha: 0.06 },
    { x: 0.68, width: 0.06, alpha: 0.04 },
  ];
  for (const ray of rays) {
    const g = ctx.createLinearGradient(w * ray.x, 0, w * (ray.x + 0.14), floorY);
    g.addColorStop(0, `rgba(255, 252, 195, ${ray.alpha})`);
    g.addColorStop(0.7, `rgba(220, 245, 160, ${ray.alpha * 0.35})`);
    g.addColorStop(1, 'rgba(220, 245, 160, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w * (ray.x - ray.width * 0.5), 0);
    ctx.lineTo(w * (ray.x + ray.width * 0.5), 0);
    ctx.lineTo(w * (ray.x + 0.2 + ray.width * 0.8), floorY);
    ctx.lineTo(w * (ray.x + 0.2 - ray.width * 0.8), floorY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.restore();

  // Closer right & left trunks
  drawTrunks(7, 'rgba(22, 68, 52, 0.46)', w * 0.035, w * 0.068, 9.2, 22);

  // Giant sweeping moss-covered arching tree branch (iconic center-piece)
  const drawArchBranch = () => {
    // Deep right trunk base sweeping up-left across the arena
    const trunkGrad = ctx.createLinearGradient(w * 0.15, floorY * 0.12, w * 0.82, floorY * 0.92);
    trunkGrad.addColorStop(0, '#eef0a8');
    trunkGrad.addColorStop(0.32, '#c8c470');
    trunkGrad.addColorStop(0.62, '#6e7b49');
    trunkGrad.addColorStop(0.85, '#2b5848');
    trunkGrad.addColorStop(1, '#173732');

    ctx.beginPath();
    ctx.moveTo(w * 0.01, floorY * 0.68);
    ctx.bezierCurveTo(w * 0.18, floorY * 0.36, w * 0.46, floorY * 0.31, w * 0.65, floorY * 0.34);
    ctx.bezierCurveTo(w * 0.80, floorY * 0.37, w * 0.92, floorY * 0.56, w * 1.02, floorY * 0.86);
    ctx.lineTo(w * 1.02, floorY + 8);
    ctx.lineTo(w * 0.68, floorY + 8);
    ctx.bezierCurveTo(w * 0.68, floorY * 0.72, w * 0.65, floorY * 0.55, w * 0.54, floorY * 0.49);
    ctx.bezierCurveTo(w * 0.38, floorY * 0.42, w * 0.18, floorY * 0.48, w * 0.01, floorY * 0.72);
    ctx.closePath();
    ctx.fillStyle = trunkGrad;
    ctx.fill();

    // Upper high secondary arch limb
    const upperLimb = ctx.createLinearGradient(w * 0.28, floorY * 0.1, w * 0.78, floorY * 0.46);
    upperLimb.addColorStop(0, '#f3f2b6');
    upperLimb.addColorStop(0.45, '#d7cb78');
    upperLimb.addColorStop(1, '#586942');
    ctx.beginPath();
    ctx.moveTo(w * 0.25, floorY * 0.12);
    ctx.bezierCurveTo(w * 0.48, floorY * 0.10, w * 0.66, floorY * 0.20, w * 0.79, floorY * 0.42);
    ctx.lineTo(w * 0.62, floorY * 0.43);
    ctx.bezierCurveTo(w * 0.56, floorY * 0.26, w * 0.44, floorY * 0.17, w * 0.25, floorY * 0.135);
    ctx.closePath();
    ctx.fillStyle = upperLimb;
    ctx.fill();

    // Bark grain highlights & grooves along main arch
    ctx.strokeStyle = 'rgba(56, 62, 34, 0.42)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.lineWidth = 1.6 + (i % 2);
      const off = i * 7;
      ctx.beginPath();
      ctx.moveTo(w * 0.22, floorY * 0.44 + off * 0.55);
      ctx.bezierCurveTo(
        w * 0.46, floorY * 0.37 + off,
        w * 0.66, floorY * 0.41 + off * 1.15,
        w * 0.82, floorY * 0.66 + off * 1.3,
      );
      ctx.stroke();
    }

    // Vibrant sunlit lime-green moss cushions hugging upper arch
    const mossGrad = ctx.createLinearGradient(0, floorY * 0.18, 0, floorY * 0.42);
    mossGrad.addColorStop(0, '#9ef024');
    mossGrad.addColorStop(0.6, '#58bf14');
    mossGrad.addColorStop(1, '#2b7a12');
    ctx.fillStyle = mossGrad;

    ctx.beginPath();
    ctx.moveTo(w * 0.49, floorY * 0.175);
    ctx.bezierCurveTo(w * 0.61, floorY * 0.20, w * 0.71, floorY * 0.29, w * 0.79, floorY * 0.41);
    ctx.bezierCurveTo(w * 0.72, floorY * 0.38, w * 0.66, floorY * 0.35, w * 0.62, floorY * 0.30);
    ctx.bezierCurveTo(w * 0.57, floorY * 0.25, w * 0.53, floorY * 0.22, w * 0.49, floorY * 0.175);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * 0.41, floorY * 0.36);
    ctx.bezierCurveTo(w * 0.48, floorY * 0.30, w * 0.54, floorY * 0.24, w * 0.53, floorY * 0.20);
    ctx.bezierCurveTo(w * 0.56, floorY * 0.26, w * 0.54, floorY * 0.34, w * 0.49, floorY * 0.37);
    ctx.closePath();
    ctx.fill();

    // Lower left root branch
    const rootGrad = ctx.createLinearGradient(0, floorY * 0.68, w * 0.48, floorY);
    rootGrad.addColorStop(0, '#3e5e2f');
    rootGrad.addColorStop(0.5, '#b6aa62');
    rootGrad.addColorStop(1, '#dfd894');
    ctx.beginPath();
    ctx.moveTo(-10, floorY * 0.74);
    ctx.bezierCurveTo(w * 0.16, floorY * 0.68, w * 0.34, floorY * 0.78, w * 0.47, floorY + 4);
    ctx.lineTo(w * 0.42, floorY + 4);
    ctx.bezierCurveTo(w * 0.30, floorY * 0.85, w * 0.14, floorY * 0.80, -10, floorY * 0.88);
    ctx.closePath();
    ctx.fillStyle = rootGrad;
    ctx.fill();
  };
  drawArchBranch();

  // Hanging jungle vines
  ctx.strokeStyle = 'rgba(42, 108, 34, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.46, floorY * 0.34);
  ctx.quadraticCurveTo(w * 0.60, floorY * 0.58, w * 0.80, floorY * 0.37);
  ctx.stroke();

  ctx.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) {
    const vx = w * (0.58 + i * 0.022);
    const vy = floorY * (0.42 + (i % 3) * 0.03);
    const vLen = floorY * (0.14 + (i % 4) * 0.045);
    ctx.beginPath();
    ctx.moveTo(vx, vy);
    ctx.quadraticCurveTo(vx + Math.sin(i * 2) * 8, vy + vLen * 0.5, vx - 3, vy + vLen);
    ctx.stroke();
  }

  // Sunlit foliage leaf clusters (left branch & upper-left canopy)
  const drawLeafCluster = (cx: number, cy: number, r: number, color: string, count: number) => {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + cx * 0.01;
      const dist = ((i * 37) % 100) / 100 * r;
      const lx = cx + Math.cos(a) * dist * 1.45;
      const ly = cy + Math.sin(a) * dist * 0.72;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 7 + (i % 5) * 2.2, 3.2 + (i % 3), a * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawLeafCluster(w * 0.14, floorY * 0.54, 48, 'rgba(34, 92, 24, 0.75)', 24);
  drawLeafCluster(w * 0.16, floorY * 0.51, 36, 'rgba(112, 186, 36, 0.7)', 18);
  drawLeafCluster(w * 0.32, floorY * 0.19, 44, 'rgba(182, 224, 68, 0.65)', 20);
  drawLeafCluster(w * 0.06, floorY * 0.66, 42, 'rgba(26, 78, 22, 0.8)', 20);
  drawLeafCluster(w * 0.36, floorY * 0.56, 26, 'rgba(24, 68, 34, 0.7)', 14);

  // Soft sunlit floating pollen motes
  ctx.fillStyle = 'rgba(255, 255, 210, 0.55)';
  for (let i = 0; i < 28; i++) {
    const px = ((i * 197.3) % 1) * w;
    const py = ((i * 83.7) % 0.88) * floorY;
    ctx.beginPath();
    ctx.arc(px, py, 1 + (i % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle grass tufts along horizon
  ctx.fillStyle = 'rgba(14, 42, 28, 0.55)';
  for (let i = 0; i < 90; i++) {
    const gx = (i / 90) * w;
    const gh = 8 + ((i * 19) % 22);
    ctx.beginPath();
    ctx.moveTo(gx - 2, floorY + 2);
    ctx.quadraticCurveTo(gx + ((i % 3) - 1) * 6, floorY - gh * 0.6, gx + ((i % 5) - 2) * 4, floorY - gh);
    ctx.lineTo(gx + 2, floorY + 2);
    ctx.closePath();
    ctx.fill();
  }

  drawGroundSilhouette(ctx, w, h, floorY, 'rgba(155, 212, 128, 0.25)', '#050806');
}

// ============================================================================
// 2. FORGE -> CRIMSON DEMON WASTELAND (COLOSSAL SKULL & LIGHTNING)
// ============================================================================
function drawDemonWastelandArena(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
): void {
  // Boiling crimson storm sky
  const sky = ctx.createLinearGradient(0, 0, 0, floorY);
  sky.addColorStop(0.0, '#360403');
  sky.addColorStop(0.12, '#570a05');
  sky.addColorStop(0.25, '#7a1007');
  sky.addColorStop(0.40, '#99190a');
  sky.addColorStop(0.55, '#b6240c');
  sky.addColorStop(0.70, '#cf3810');
  sky.addColorStop(0.85, '#e64f15');
  sky.addColorStop(1.0, '#fd7b24');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, floorY + 8);
  const emberHaze = ctx.createLinearGradient(0, 0, w, floorY * 0.9);
  emberHaze.addColorStop(0, 'rgba(255, 118, 42, 0.06)');
  emberHaze.addColorStop(0.5, 'rgba(160, 28, 12, 0.02)');
  emberHaze.addColorStop(1, 'rgba(40, 4, 4, 0.1)');
  ctx.fillStyle = emberHaze;
  ctx.fillRect(0, 0, w, floorY + 8);

  // Fiery central storm glow behind the demon skull
  const centerGlow = ctx.createRadialGradient(
    w * 0.5, floorY * 0.36, 16,
    w * 0.5, floorY * 0.44, w * 0.44,
  );
  centerGlow.addColorStop(0, 'rgba(255, 164, 52, 0.68)');
  centerGlow.addColorStop(0.42, 'rgba(235, 62, 16, 0.34)');
  centerGlow.addColorStop(1, 'rgba(70, 6, 4, 0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, w, floorY);

  // Turbulent layered storm clouds near top
  for (let band = 0; band < 4; band++) {
    const by = floorY * (0.04 + band * 0.055);
    ctx.fillStyle = band % 2 === 0 ? 'rgba(62, 6, 4, 0.45)' : 'rgba(218, 52, 12, 0.26)';
    ctx.beginPath();
    ctx.moveTo(0, by);
    for (let i = 0; i <= 18; i++) {
      const cx = (i / 18) * w;
      const cy = by + Math.sin(i * 1.6 + band * 2.1) * 14 + Math.cos(i * 0.7) * 8;
      ctx.lineTo(cx, cy);
    }
    ctx.lineTo(w, by + 26);
    ctx.lineTo(0, by + 26);
    ctx.closePath();
    ctx.fill();
  }

  // Jagged branching lightning helper
  const drawBolt = (
    pts: Array<[number, number]>,
    coreColor: string,
    glowColor: string,
    width: number,
  ) => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = width * 3.2;
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();

    ctx.strokeStyle = coreColor;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.restore();
  };

  // Faint distant crimson lightning veins
  drawBolt(
    [[w * 0.16, floorY * 0.12], [w * 0.20, floorY * 0.24], [w * 0.17, floorY * 0.36], [w * 0.24, floorY * 0.50]],
    'rgba(255, 110, 48, 0.55)', 'rgba(255, 48, 12, 0.18)', 1.2,
  );
  drawBolt(
    [[w * 0.80, floorY * 0.14], [w * 0.74, floorY * 0.28], [w * 0.78, floorY * 0.42], [w * 0.72, floorY * 0.56]],
    'rgba(255, 110, 48, 0.52)', 'rgba(255, 48, 12, 0.18)', 1.2,
  );
  // Bright golden-amber lightning striking the twin demon skull horns
  drawBolt(
    [[w * 0.43, floorY * 0.04], [w * 0.415, floorY * 0.13], [w * 0.432, floorY * 0.20], [w * 0.418, floorY * 0.28]],
    '#fff2a6', 'rgba(255, 154, 28, 0.42)', 1.7,
  );
  drawBolt(
    [[w * 0.51, floorY * 0.02], [w * 0.54, floorY * 0.12], [w * 0.565, floorY * 0.18], [w * 0.578, floorY * 0.27]],
    '#fff2a6', 'rgba(255, 154, 28, 0.42)', 1.6,
  );

  // Far craggy volcanic cliffs left & right
  ctx.fillStyle = '#47100b';
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(0, floorY * 0.46);
  ctx.lineTo(w * 0.08, floorY * 0.54);
  ctx.lineTo(w * 0.13, floorY * 0.44);
  ctx.lineTo(w * 0.19, floorY * 0.59);
  ctx.lineTo(w * 0.28, floorY * 0.64);
  ctx.lineTo(w * 0.34, floorY * 0.49);
  ctx.lineTo(w * 0.66, floorY * 0.49);
  ctx.lineTo(w * 0.73, floorY * 0.62);
  ctx.lineTo(w * 0.83, floorY * 0.58);
  ctx.lineTo(w * 0.88, floorY * 0.48);
  ctx.lineTo(w * 0.94, floorY * 0.36);
  ctx.lineTo(w, floorY * 0.44);
  ctx.lineTo(w, floorY);
  ctx.closePath();
  ctx.fill();

  // Colossal Horned Demon Skull in center mist
  const sx = w * 0.5;
  const sy = floorY * 0.50;
  const sr = Math.min(w * 0.135, floorY * 0.34);

  // Twin curved horns
  const hornGrad = ctx.createLinearGradient(sx, sy - sr * 1.05, sx, sy - sr * 0.15);
  hornGrad.addColorStop(0, '#ff8838');
  hornGrad.addColorStop(0.45, '#7e2618');
  hornGrad.addColorStop(1, '#2b0d0a');
  ctx.fillStyle = hornGrad;
  for (let dir = -1; dir <= 1; dir += 2) {
    ctx.beginPath();
    ctx.moveTo(sx + dir * sr * 0.58, sy - sr * 0.28);
    ctx.bezierCurveTo(
      sx + dir * sr * 0.98, sy - sr * 0.55,
      sx + dir * sr * 0.86, sy - sr * 0.98,
      sx + dir * sr * 0.60, sy - sr * 1.10,
    );
    ctx.bezierCurveTo(
      sx + dir * sr * 0.72, sy - sr * 0.84,
      sx + dir * sr * 0.66, sy - sr * 0.56,
      sx + dir * sr * 0.42, sy - sr * 0.46,
    );
    ctx.closePath();
    ctx.fill();
  }

  // Main skull cranium & cheekbones
  const skullGrad = ctx.createLinearGradient(sx, sy - sr * 0.9, sx, sy + sr * 0.95);
  skullGrad.addColorStop(0, '#f76e31');
  skullGrad.addColorStop(0.32, '#9e2e1d');
  skullGrad.addColorStop(0.68, '#461510');
  skullGrad.addColorStop(1, '#220908');
  ctx.fillStyle = skullGrad;
  ctx.beginPath();
  ctx.moveTo(sx, sy - sr * 0.86);
  ctx.bezierCurveTo(sx + sr * 0.68, sy - sr * 0.84, sx + sr * 0.88, sy - sr * 0.24, sx + sr * 0.82, sy + sr * 0.18);
  ctx.lineTo(sx + sr * 0.92, sy + sr * 0.30);
  ctx.lineTo(sx + sr * 0.64, sy + sr * 0.62);
  ctx.lineTo(sx + sr * 0.52, sy + sr * 0.98);
  ctx.lineTo(sx - sr * 0.52, sy + sr * 0.98);
  ctx.lineTo(sx - sr * 0.64, sy + sr * 0.62);
  ctx.lineTo(sx - sr * 0.92, sy + sr * 0.30);
  ctx.lineTo(sx - sr * 0.82, sy + sr * 0.18);
  ctx.bezierCurveTo(sx - sr * 0.88, sy - sr * 0.24, sx - sr * 0.68, sy - sr * 0.84, sx, sy - sr * 0.86);
  ctx.closePath();
  ctx.fill();

  // Heavy furrowed brow & cranium fracture cracks
  ctx.strokeStyle = 'rgba(26, 6, 5, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(sx - sr * 0.12, sy - sr * 0.82);
  ctx.lineTo(sx + sr * 0.08, sy - sr * 0.55);
  ctx.lineTo(sx - sr * 0.06, sy - sr * 0.34);
  ctx.lineTo(sx + sr * 0.18, sy - sr * 0.18);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(sx + sr * 0.28, sy - sr * 0.72);
  ctx.lineTo(sx + sr * 0.12, sy - sr * 0.44);
  ctx.stroke();

  // Deep cavernous eye sockets & glowing fiery-red eyes
  for (let dir = -1; dir <= 1; dir += 2) {
    const ex = sx + dir * sr * 0.32;
    const ey = sy + sr * 0.04;
    ctx.fillStyle = '#140404';
    ctx.beginPath();
    ctx.ellipse(ex, ey, sr * 0.22, sr * 0.16, dir * -0.18, 0, Math.PI * 2);
    ctx.fill();

    // Soft red eye bloom (radial gradient, zero shadowBlur)
    const eyeGlow = ctx.createRadialGradient(ex, ey, 1, ex, ey, sr * 0.26);
    eyeGlow.addColorStop(0, '#ffea75');
    eyeGlow.addColorStop(0.28, '#ff2600');
    eyeGlow.addColorStop(0.65, 'rgba(220, 18, 0, 0.35)');
    eyeGlow.addColorStop(1, 'rgba(180, 0, 0, 0)');
    ctx.fillStyle = eyeGlow;
    ctx.beginPath();
    ctx.arc(ex, ey, sr * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nasal cavity
  ctx.fillStyle = '#140404';
  ctx.beginPath();
  ctx.moveTo(sx, sy + sr * 0.12);
  ctx.lineTo(sx + sr * 0.13, sy + sr * 0.40);
  ctx.lineTo(sx, sy + sr * 0.35);
  ctx.lineTo(sx - sr * 0.13, sy + sr * 0.40);
  ctx.closePath();
  ctx.fill();

  // Shadowed gaping maw & jagged teeth ridge
  ctx.fillStyle = '#190505';
  ctx.beginPath();
  ctx.moveTo(sx - sr * 0.40, sy + sr * 0.60);
  ctx.lineTo(sx + sr * 0.40, sy + sr * 0.60);
  ctx.lineTo(sx + sr * 0.34, sy + sr * 0.98);
  ctx.lineTo(sx - sr * 0.34, sy + sr * 0.98);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#5a1c14';
  for (let t = -3; t <= 3; t++) {
    const tx = sx + t * sr * 0.105;
    ctx.beginPath();
    ctx.moveTo(tx - sr * 0.04, sy + sr * 0.58);
    ctx.lineTo(tx, sy + sr * 0.72);
    ctx.lineTo(tx + sr * 0.04, sy + sr * 0.58);
    ctx.closePath();
    ctx.fill();
  }

  // Fiery atmospheric mist band across lower battlefield
  const mist = ctx.createLinearGradient(0, floorY * 0.64, 0, floorY);
  mist.addColorStop(0, 'rgba(255, 92, 24, 0)');
  mist.addColorStop(0.55, 'rgba(220, 68, 22, 0.46)');
  mist.addColorStop(1, 'rgba(135, 32, 12, 0.75)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, floorY * 0.64, w, floorY * 0.36);

  // Colossal buried greatsword on the left horizon
  ctx.save();
  ctx.translate(w * 0.21, floorY * 0.74);
  ctx.rotate(-0.78);
  ctx.fillStyle = '#4a1810';
  ctx.fillRect(-10, -24, 20, 96);
  ctx.fillStyle = '#752b1b';
  ctx.fillRect(-2, -24, 5, 96);
  ctx.fillStyle = '#36100b';
  ctx.fillRect(-28, -32, 56, 10);
  ctx.fillRect(-5, -72, 10, 42);
  ctx.beginPath();
  ctx.arc(0, -76, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Scattered battlefield halberds, broken wagon wheels & tattered banners
  const drawBattleHalberd = (bx: number, by: number, tilt: number, scale: number, col: string) => {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(tilt);
    ctx.scale(scale, scale);
    ctx.fillStyle = col;
    ctx.fillRect(-2, -56, 4, 58);
    ctx.beginPath();
    ctx.moveTo(2, -54);
    ctx.quadraticCurveTo(18, -46, 16, -32);
    ctx.quadraticCurveTo(8, -37, 2, -35);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-2, -48);
    ctx.lineTo(-12, -44);
    ctx.lineTo(-2, -40);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawBattleHalberd(w * 0.08, floorY + 2, -0.05, 1.15, '#1d0706');
  drawBattleHalberd(w * 0.47, floorY * 0.96, -0.18, 0.78, '#38100c');
  drawBattleHalberd(w * 0.56, floorY * 0.97, 0.14, 0.65, '#3b110d');
  drawBattleHalberd(w * 0.89, floorY * 0.98, 0.08, 0.92, '#240907');

  // Broken wagon wheels
  const drawWheel = (wx: number, wy: number, r: number, col: string) => {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.beginPath();
    ctx.arc(wx, wy, r, Math.PI * 0.9, Math.PI * 2.15);
    ctx.stroke();
    ctx.lineWidth = Math.max(1.2, r * 0.08);
    for (let s = 0; s < 6; s++) {
      const a = Math.PI + (s / 5) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + Math.cos(a) * r, wy + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();
  };
  drawWheel(w * 0.22, floorY * 0.95, 22, '#3a110b');
  drawWheel(w * 0.71, floorY * 0.98, 30, '#220806');

  // Tattered war banners
  const drawBanner = (bx: number, hLen: number, tilt: number, col: string) => {
    ctx.save();
    ctx.translate(bx, floorY);
    ctx.rotate(tilt);
    ctx.fillStyle = '#240806';
    ctx.fillRect(-1.5, -hLen, 3, hLen);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(1.5, -hLen + 6);
    ctx.lineTo(18, -hLen + 26);
    ctx.lineTo(11, -hLen + 48);
    ctx.lineTo(16, -hLen + 62);
    ctx.lineTo(1.5, -hLen + 52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawBanner(w * 0.34, 72, -0.15, '#2b1218');
  drawBanner(w * 0.60, 86, 0.06, '#5c0e0e');
  drawBanner(w * 0.81, 66, -0.22, '#380c0a');

  drawGroundSilhouette(ctx, w, h, floorY, 'rgba(255, 118, 42, 0.35)', '#070303');
}

// ============================================================================
// 3. PAGODA -> TWILIGHT PAGODA & SNOWY DOJO
// ============================================================================
function drawTwilightPagodaArena(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
): void {
  // Twilight teal-slate sky
  const sky = ctx.createLinearGradient(0, 0, w * 0.78, floorY);
  sky.addColorStop(0.0, '#508491');
  sky.addColorStop(0.14, '#447482');
  sky.addColorStop(0.28, '#386472');
  sky.addColorStop(0.42, '#2d5563');
  sky.addColorStop(0.57, '#244755');
  sky.addColorStop(0.72, '#1d3c49');
  sky.addColorStop(0.86, '#173340');
  sky.addColorStop(1.0, '#132a36');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, floorY + 8);
  const moonVeil = ctx.createLinearGradient(0, 0, 0, floorY);
  moonVeil.addColorStop(0, 'rgba(186, 230, 253, 0.05)');
  moonVeil.addColorStop(0.6, 'rgba(56, 112, 130, 0.04)');
  moonVeil.addColorStop(1, 'rgba(12, 28, 38, 0.12)');
  ctx.fillStyle = moonVeil;
  ctx.fillRect(0, 0, w, floorY + 8);

  // Giant luminous moon halo on upper-left
  const mx = w * 0.24;
  const my = floorY * 0.30;
  const mr = Math.min(w, h) * 0.36;
  const moonHalo = ctx.createRadialGradient(mx, my, mr * 0.3, mx, my, mr * 1.9);
  moonHalo.addColorStop(0, 'rgba(232, 249, 245, 0.92)');
  moonHalo.addColorStop(0.46, 'rgba(182, 224, 222, 0.56)');
  moonHalo.addColorStop(0.68, 'rgba(102, 162, 170, 0.22)');
  moonHalo.addColorStop(1, 'rgba(24, 56, 68, 0)');
  ctx.fillStyle = moonHalo;
  ctx.fillRect(0, 0, w, floorY);

  // Crisp giant pale moon disc
  ctx.fillStyle = 'rgba(236, 250, 248, 0.82)';
  ctx.beginPath();
  ctx.arc(mx, my, mr * 0.78, 0, Math.PI * 2);
  ctx.fill();

  // Pinprick twilight stars on upper right
  ctx.fillStyle = 'rgba(224, 244, 250, 0.65)';
  for (let i = 0; i < 36; i++) {
    const sx = w * (0.44 + ((i * 67.3) % 0.54));
    const sy = floorY * (0.04 + ((i * 29.7) % 0.42));
    ctx.beginPath();
    ctx.arc(sx, sy, 0.8 + (i % 3) * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Painted dusk cloud ribbon crossing the moon
  const cloudGrad = ctx.createLinearGradient(w * 0.16, floorY * 0.16, w * 0.62, floorY * 0.24);
  cloudGrad.addColorStop(0, 'rgba(116, 152, 158, 0.35)');
  cloudGrad.addColorStop(0.5, 'rgba(58, 92, 102, 0.62)');
  cloudGrad.addColorStop(1, 'rgba(30, 58, 68, 0.0)');
  ctx.fillStyle = cloudGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.12, floorY * 0.24);
  ctx.bezierCurveTo(w * 0.28, floorY * 0.18, w * 0.45, floorY * 0.11, w * 0.62, floorY * 0.20);
  ctx.bezierCurveTo(w * 0.50, floorY * 0.28, w * 0.28, floorY * 0.27, w * 0.12, floorY * 0.24);
  ctx.closePath();
  ctx.fill();

  // Distant misty mountain temples
  ctx.fillStyle = 'rgba(92, 152, 160, 0.45)';
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(0, floorY * 0.62);
  ctx.quadraticCurveTo(w * 0.14, floorY * 0.46, w * 0.28, floorY * 0.58);
  ctx.quadraticCurveTo(w * 0.46, floorY * 0.42, w * 0.66, floorY * 0.56);
  ctx.lineTo(w, floorY * 0.48);
  ctx.lineTo(w, floorY);
  ctx.closePath();
  ctx.fill();

  // Mid-ground classic curved multi-tiered pagoda silhouette
  const drawTieredPagoda = (px: number, baseY: number, scale: number, col: string) => {
    ctx.fillStyle = col;
    // Spire finial
    ctx.fillRect(px - 2 * scale, baseY - 210 * scale, 4 * scale, 34 * scale);
    const tiers = [
      { y: -176, rw: 66, rh: 24, bw: 40, bh: 32 },
      { y: -124, rw: 92, rh: 26, bw: 56, bh: 38 },
      { y: -64, rw: 118, rh: 28, bw: 74, bh: 64 },
    ];
    for (const t of tiers) {
      // Sweeping upturned roof eave
      ctx.beginPath();
      ctx.moveTo(px - t.rw * scale, baseY + (t.y + t.rh * 0.55) * scale);
      ctx.quadraticCurveTo(px - t.rw * 0.42 * scale, baseY + (t.y + t.rh * 0.85) * scale, px, baseY + t.y * scale);
      ctx.quadraticCurveTo(px + t.rw * 0.42 * scale, baseY + (t.y + t.rh * 0.85) * scale, px + t.rw * scale, baseY + (t.y + t.rh * 0.55) * scale);
      ctx.quadraticCurveTo(px + t.rw * 0.5 * scale, baseY + (t.y + t.rh * 1.18) * scale, px + t.bw * scale, baseY + (t.y + t.rh) * scale);
      ctx.lineTo(px - t.bw * scale, baseY + (t.y + t.rh) * scale);
      ctx.quadraticCurveTo(px - t.rw * 0.5 * scale, baseY + (t.y + t.rh * 1.18) * scale, px - t.rw * scale, baseY + (t.y + t.rh * 0.55) * scale);
      ctx.closePath();
      ctx.fill();
      // Core story wall
      ctx.fillRect(px - t.bw * scale, baseY + (t.y + t.rh - 2) * scale, t.bw * 2 * scale, t.bh * scale);
    }
  };
  drawTieredPagoda(w * 0.16, floorY * 0.86, 0.55, 'rgba(66, 126, 136, 0.55)');
  drawTieredPagoda(w * 0.44, floorY * 0.96, 1.08, '#264d59');

  // Dark pine foliage ridge between mid pagoda & right pavilion
  ctx.fillStyle = '#142f36';
  for (let i = 0; i < 16; i++) {
    const fx = w * (0.28 + i * 0.032);
    const fy = floorY * (0.86 - Math.sin(i * 0.45) * 0.24);
    ctx.beginPath();
    ctx.arc(fx, fy, 26 + (i % 3) * 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Right foreground wooden dojo pavilion with glowing amber shoji paper windows
  const dx = w * 0.62;
  const dw = w * 0.40;
  const wallTop = floorY * 0.64;
  // Wall body
  ctx.fillStyle = '#241a18';
  ctx.fillRect(dx + dw * 0.14, wallTop, dw * 0.86, floorY - wallTop + 4);

  // Glowing warm orange-amber shoji screen windows
  const shojiX = dx + dw * 0.20;
  const shojiW = dw * 0.74;
  const shojiY = wallTop + 14;
  const shojiH = Math.max(36, (floorY - wallTop) * 0.56);
  const shojiGlow = ctx.createLinearGradient(shojiX, shojiY, shojiX, shojiY + shojiH);
  shojiGlow.addColorStop(0, '#ffae34');
  shojiGlow.addColorStop(0.55, '#ff7d1a');
  shojiGlow.addColorStop(1, '#d9480f');
  ctx.fillStyle = shojiGlow;
  ctx.fillRect(shojiX, shojiY, shojiW, shojiH);

  // Warm radial light bounce around shoji windows
  const bounce = ctx.createRadialGradient(
    shojiX + shojiW * 0.4, shojiY + shojiH * 0.5, 10,
    shojiX + shojiW * 0.4, shojiY + shojiH * 0.5, shojiW * 0.95,
  );
  bounce.addColorStop(0, 'rgba(255, 146, 48, 0.28)');
  bounce.addColorStop(1, 'rgba(255, 110, 20, 0)');
  ctx.fillStyle = bounce;
  ctx.fillRect(shojiX - 80, shojiY - 50, shojiW + 160, shojiH + 120);

  // Shoji lattice mullions
  ctx.strokeStyle = 'rgba(72, 32, 14, 0.68)';
  ctx.lineWidth = 1.6;
  const cols = 10;
  for (let c = 0; c <= cols; c++) {
    const lx = shojiX + (c / cols) * shojiW;
    ctx.beginPath();
    ctx.moveTo(lx, shojiY);
    ctx.lineTo(lx, shojiY + shojiH);
    ctx.stroke();
  }
  const rows = 4;
  for (let r = 0; r <= rows; r++) {
    const ly = shojiY + (r / rows) * shojiH;
    ctx.beginPath();
    ctx.moveTo(shojiX, ly);
    ctx.lineTo(shojiX + shojiW, ly);
    ctx.stroke();
  }

  // Sweeping curved wooden gable roof above pavilion
  const roofPeakX = dx + dw * 0.44;
  const roofPeakY = floorY * 0.25;
  ctx.fillStyle = '#4e3528';
  ctx.beginPath();
  ctx.moveTo(roofPeakX, roofPeakY);
  ctx.lineTo(w + 20, wallTop - 4);
  ctx.lineTo(dx + dw * 0.08, wallTop + 2);
  ctx.closePath();
  ctx.fill();

  // Blue-slate curved roof eave cap
  const eaveGrad = ctx.createLinearGradient(dx, roofPeakY, w, wallTop);
  eaveGrad.addColorStop(0, '#6a9ea8');
  eaveGrad.addColorStop(0.4, '#2d525c');
  eaveGrad.addColorStop(1, '#142b33');
  ctx.fillStyle = eaveGrad;
  ctx.beginPath();
  ctx.moveTo(dx - 24, wallTop + 4);
  ctx.quadraticCurveTo(dx + dw * 0.26, wallTop - 16, roofPeakX, roofPeakY - 12);
  ctx.quadraticCurveTo(dx + dw * 0.66, roofPeakY + 42, w + 24, wallTop - 14);
  ctx.lineTo(w + 24, wallTop + 12);
  ctx.quadraticCurveTo(dx + dw * 0.50, wallTop - 10, dx - 18, wallTop + 16);
  ctx.closePath();
  ctx.fill();

  // Crisp snow trim along left dojo eave & snowbanks
  ctx.fillStyle = 'rgba(222, 242, 248, 0.85)';
  ctx.beginPath();
  ctx.moveTo(0, floorY * 0.28);
  ctx.lineTo(w * 0.14, floorY * 0.36);
  ctx.quadraticCurveTo(w * 0.07, floorY * 0.40, 0, floorY * 0.37);
  ctx.closePath();
  ctx.fill();

  // Left wooden snowy veranda post
  ctx.fillStyle = '#182b34';
  ctx.fillRect(0, floorY * 0.34, w * 0.13, 12);
  ctx.fillRect(w * 0.085, floorY * 0.35, 10, floorY * 0.65);

  // Soft twilight floor mist
  const floorMist = ctx.createLinearGradient(0, floorY * 0.78, 0, floorY);
  floorMist.addColorStop(0, 'rgba(170, 218, 224, 0)');
  floorMist.addColorStop(1, 'rgba(170, 218, 224, 0.32)');
  ctx.fillStyle = floorMist;
  ctx.fillRect(0, floorY * 0.78, w, floorY * 0.22);

  drawGroundSilhouette(ctx, w, h, floorY, 'rgba(198, 232, 240, 0.38)', '#060a0d');
}

// ============================================================================
// 4. SUNSET -> GOLDEN DESERT SHIPWRECK
// ============================================================================
function drawDesertShipwreckArena(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
): void {
  // Crisp azure-blue upper sky to warm sunlit ivory horizon
  const sky = ctx.createLinearGradient(0, 0, 0, floorY * 0.64);
  sky.addColorStop(0.0, '#0b6db4');
  sky.addColorStop(0.14, '#1e80bf');
  sky.addColorStop(0.28, '#3694ca');
  sky.addColorStop(0.44, '#5faed2');
  sky.addColorStop(0.58, '#88c4d9');
  sky.addColorStop(0.72, '#afd5db');
  sky.addColorStop(0.86, '#d6e2d6');
  sky.addColorStop(1.0, '#f4ebd0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, floorY * 0.65);
  const sunWash = ctx.createLinearGradient(0, 0, w, floorY * 0.65);
  sunWash.addColorStop(0, 'rgba(255, 248, 220, 0.07)');
  sunWash.addColorStop(0.5, 'rgba(255, 255, 255, 0.03)');
  sunWash.addColorStop(1, 'rgba(14, 90, 150, 0.06)');
  ctx.fillStyle = sunWash;
  ctx.fillRect(0, 0, w, floorY * 0.65);

  // Billowing painted cream-white cumulus clouds
  const drawCloudBank = (col: string, yOff: number, puffs: Array<[number, number, number]>) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, floorY * 0.62);
    for (const [cx, cy, r] of puffs) {
      ctx.arc(w * cx, floorY * cy + yOff, r, 0, Math.PI * 2);
    }
    ctx.fill();
  };
  drawCloudBank('#fffdf2', 0, [
    [0.24, 0.44, 58], [0.33, 0.34, 74], [0.43, 0.26, 86],
    [0.54, 0.24, 92], [0.66, 0.30, 82], [0.76, 0.38, 66], [0.88, 0.45, 52],
  ]);
  drawCloudBank('rgba(232, 214, 174, 0.62)', 18, [
    [0.28, 0.47, 52], [0.40, 0.38, 70], [0.52, 0.36, 78],
    [0.64, 0.40, 68], [0.78, 0.46, 56],
  ]);

  // Distant sunlit sandstone desert buttes & slanted cliff monoliths
  const butteGrad = ctx.createLinearGradient(0, floorY * 0.28, 0, floorY * 0.64);
  butteGrad.addColorStop(0, '#f2d99b');
  butteGrad.addColorStop(1, '#cfa45e');
  ctx.fillStyle = butteGrad;
  // Left slanted cliff
  ctx.beginPath();
  ctx.moveTo(w * 0.08, floorY * 0.60);
  ctx.lineTo(w * 0.13, floorY * 0.38);
  ctx.lineTo(w * 0.28, floorY * 0.46);
  ctx.lineTo(w * 0.38, floorY * 0.58);
  ctx.closePath();
  ctx.fill();
  // Center-right jagged mesa
  ctx.beginPath();
  ctx.moveTo(w * 0.52, floorY * 0.58);
  ctx.lineTo(w * 0.57, floorY * 0.43);
  ctx.lineTo(w * 0.60, floorY * 0.28);
  ctx.lineTo(w * 0.635, floorY * 0.30);
  ctx.lineTo(w * 0.67, floorY * 0.56);
  ctx.closePath();
  ctx.fill();

  // Golden desert sand sea
  const sand = ctx.createLinearGradient(0, floorY * 0.54, 0, floorY);
  sand.addColorStop(0, '#f3de9f');
  sand.addColorStop(0.45, '#e8c474');
  sand.addColorStop(0.82, '#d8aa54');
  sand.addColorStop(1, '#c4903c');
  ctx.fillStyle = sand;
  ctx.fillRect(0, floorY * 0.54, w, floorY * 0.48);

  // Soft painted sand dune ridges
  ctx.fillStyle = 'rgba(182, 128, 52, 0.22)';
  for (let d = 0; d < 4; d++) {
    const dy = floorY * (0.60 + d * 0.09);
    ctx.beginPath();
    ctx.moveTo(0, dy);
    ctx.quadraticCurveTo(w * 0.28, dy - 16, w * 0.56, dy + 6);
    ctx.quadraticCurveTo(w * 0.80, dy + 22, w, dy - 10);
    ctx.lineTo(w, dy + 22);
    ctx.lineTo(0, dy + 22);
    ctx.closePath();
    ctx.fill();
  }

  // Weathered leaning shipwreck masts & rigging in left-center distance
  ctx.save();
  ctx.strokeStyle = 'rgba(138, 102, 56, 0.56)';
  ctx.lineCap = 'round';
  // Left wreck hull & tilted mast
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.36, floorY * 0.62);
  ctx.lineTo(w * 0.40, floorY * 0.30);
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.30, floorY * 0.44);
  ctx.lineTo(w * 0.47, floorY * 0.34);
  ctx.stroke();
  // Tattered pale sail shred
  ctx.fillStyle = 'rgba(240, 224, 184, 0.58)';
  ctx.beginPath();
  ctx.moveTo(w * 0.40, floorY * 0.38);
  ctx.lineTo(w * 0.47, floorY * 0.34);
  ctx.lineTo(w * 0.48, floorY * 0.46);
  ctx.lineTo(w * 0.42, floorY * 0.43);
  ctx.closePath();
  ctx.fill();
  // Hull silhouette
  ctx.fillStyle = 'rgba(148, 108, 56, 0.42)';
  ctx.beginPath();
  ctx.moveTo(w * 0.22, floorY * 0.62);
  ctx.quadraticCurveTo(w * 0.34, floorY * 0.69, w * 0.45, floorY * 0.60);
  ctx.lineTo(w * 0.43, floorY * 0.64);
  ctx.lineTo(w * 0.24, floorY * 0.65);
  ctx.closePath();
  ctx.fill();
  // Far right secondary mast
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.77, floorY * 0.62);
  ctx.lineTo(w * 0.80, floorY * 0.34);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.74, floorY * 0.44);
  ctx.lineTo(w * 0.84, floorY * 0.40);
  ctx.stroke();
  ctx.restore();

  // Giant curved pale-ivory leviathan ribcage bones arching across mid-ground
  ctx.strokeStyle = 'rgba(196, 158, 96, 0.66)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const rx = w * (0.44 + i * 0.052);
    const rh = floorY * (0.16 + Math.sin(i * 0.6) * 0.05);
    ctx.lineWidth = 7 - i * 0.4;
    ctx.beginPath();
    ctx.moveTo(rx, floorY * 0.86);
    ctx.quadraticCurveTo(rx - 14, floorY * 0.86 - rh * 0.8, rx + 26, floorY * 0.86 - rh);
    ctx.stroke();
  }

  // Far left leafless desert tree silhouette
  ctx.save();
  ctx.strokeStyle = 'rgba(166, 128, 72, 0.55)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, floorY * 0.68);
  ctx.quadraticCurveTo(w * 0.09, floorY * 0.55, w * 0.075, floorY * 0.44);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.084, floorY * 0.56);
  ctx.lineTo(w * 0.12, floorY * 0.48);
  ctx.moveTo(w * 0.08, floorY * 0.52);
  ctx.lineTo(w * 0.045, floorY * 0.46);
  ctx.moveTo(w * 0.076, floorY * 0.46);
  ctx.lineTo(w * 0.105, floorY * 0.41);
  ctx.stroke();
  ctx.restore();

  // Foreground right sunlit ruined sandstone timber wall & dark framing dock post
  ctx.fillStyle = '#f2da9a';
  ctx.beginPath();
  ctx.moveTo(w * 0.72, floorY + 2);
  ctx.lineTo(w * 0.84, floorY * 0.56);
  ctx.lineTo(w * 0.94, floorY * 0.58);
  ctx.lineTo(w, floorY * 0.78);
  ctx.lineTo(w, floorY + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#b98842';
  ctx.beginPath();
  ctx.moveTo(w * 0.76, floorY + 2);
  ctx.lineTo(w * 0.87, floorY * 0.62);
  ctx.lineTo(w, floorY * 0.78);
  ctx.lineTo(w, floorY + 2);
  ctx.closePath();
  ctx.fill();

  // Crisp dark foreground wooden ship pillar on far right edge
  ctx.fillStyle = '#090707';
  ctx.beginPath();
  ctx.moveTo(w * 0.935, 0);
  ctx.lineTo(w * 0.985, 0);
  ctx.lineTo(w * 0.978, floorY + 4);
  ctx.lineTo(w * 0.918, floorY + 4);
  ctx.closePath();
  ctx.fill();

  // Warm dust haze right above floor so obsidian fighters pop sharply
  const dust = ctx.createLinearGradient(0, floorY * 0.76, 0, floorY);
  dust.addColorStop(0, 'rgba(255, 238, 186, 0)');
  dust.addColorStop(1, 'rgba(255, 234, 174, 0.44)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, floorY * 0.76, w, floorY * 0.24);

  drawGroundSilhouette(ctx, w, h, floorY, 'rgba(255, 224, 142, 0.42)', '#060504');
}

// ============================================================================
// 5. VOID_ECLIPSE -> GOLDEN-VIOLET CAVERN SANCTUARY & ECLIPSE RIFT
// ============================================================================
function drawEclipseSanctuaryArena(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  floorY: number,
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, floorY);
  sky.addColorStop(0.0, '#130722');
  sky.addColorStop(0.14, '#220c3a');
  sky.addColorStop(0.28, '#341353');
  sky.addColorStop(0.44, '#4f1b63');
  sky.addColorStop(0.58, '#6a246e');
  sky.addColorStop(0.72, '#8f396e');
  sky.addColorStop(0.84, '#b85c62');
  sky.addColorStop(0.93, '#da8458');
  sky.addColorStop(1.0, '#f4ba68');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, floorY + 8);
  const duskShaft = ctx.createLinearGradient(0, 0, w, floorY);
  duskShaft.addColorStop(0, 'rgba(244, 186, 104, 0.05)');
  duskShaft.addColorStop(0.5, 'rgba(180, 92, 140, 0.03)');
  duskShaft.addColorStop(1, 'rgba(16, 6, 30, 0.09)');
  ctx.fillStyle = duskShaft;
  ctx.fillRect(0, 0, w, floorY + 8);

  // Radiant Eclipse Corona high center
  const ex = w * 0.5;
  const ey = floorY * 0.34;
  const er = Math.min(w, h) * 0.14;

  const corona = ctx.createRadialGradient(ex, ey, er * 0.85, ex, ey, er * 3.6);
  corona.addColorStop(0, 'rgba(255, 244, 200, 0.92)');
  corona.addColorStop(0.22, 'rgba(245, 162, 78, 0.58)');
  corona.addColorStop(0.55, 'rgba(182, 62, 214, 0.24)');
  corona.addColorStop(1, 'rgba(40, 10, 72, 0)');
  ctx.fillStyle = corona;
  ctx.fillRect(0, 0, w, floorY);

  // Dark eclipse moon core with thin white-gold rim
  ctx.fillStyle = '#07040c';
  ctx.beginPath();
  ctx.arc(ex, ey, er, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 244, 198, 0.92)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(ex, ey, er + 1, 0, Math.PI * 2);
  ctx.stroke();

  // Cathedral-like organic cavern arches left & right
  ctx.fillStyle = 'rgba(34, 12, 54, 0.78)';
  for (let dir = -1; dir <= 1; dir += 2) {
    const base = dir === -1 ? 0 : w;
    ctx.beginPath();
    ctx.moveTo(base, 0);
    ctx.lineTo(base - dir * w * 0.36, 0);
    ctx.bezierCurveTo(
      base - dir * w * 0.18, floorY * 0.22,
      base - dir * w * 0.16, floorY * 0.62,
      base - dir * w * 0.24, floorY + 4,
    );
    ctx.lineTo(base, floorY + 4);
    ctx.closePath();
    ctx.fill();
  }

  // Floating runic monolith pillars
  const pillars = [
    { x: 0.22, y: 0.58, pw: 26, ph: 112 },
    { x: 0.32, y: 0.66, pw: 18, ph: 82 },
    { x: 0.68, y: 0.66, pw: 18, ph: 82 },
    { x: 0.78, y: 0.58, pw: 26, ph: 112 },
  ];
  for (const p of pillars) {
    const px = w * p.x;
    const py = floorY * p.y;
    ctx.fillStyle = '#1b0a2c';
    ctx.beginPath();
    ctx.moveTo(px, py - p.ph * 0.55);
    ctx.lineTo(px + p.pw * 0.5, py - p.ph * 0.32);
    ctx.lineTo(px + p.pw * 0.42, py + p.ph * 0.45);
    ctx.lineTo(px, py + p.ph * 0.62);
    ctx.lineTo(px - p.pw * 0.42, py + p.ph * 0.45);
    ctx.lineTo(px - p.pw * 0.5, py - p.ph * 0.32);
    ctx.closePath();
    ctx.fill();

    // Glowing vertical runic seam
    ctx.strokeStyle = 'rgba(255, 206, 118, 0.68)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, py - p.ph * 0.28);
    ctx.lineTo(px, py + p.ph * 0.30);
    ctx.stroke();
  }

  // Luminous golden-violet horizon mist so obsidian silhouettes stay razor sharp
  const mist = ctx.createLinearGradient(0, floorY * 0.66, 0, floorY);
  mist.addColorStop(0, 'rgba(244, 176, 108, 0)');
  mist.addColorStop(1, 'rgba(244, 176, 108, 0.46)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, floorY * 0.66, w, floorY * 0.34);

  drawGroundSilhouette(ctx, w, h, floorY, 'rgba(255, 198, 116, 0.42)', '#050308');
}
