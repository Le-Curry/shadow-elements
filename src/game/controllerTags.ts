/**
 * Unified controller badge metadata (HUD pills + 2D Canvas overhead markers)
 * and zero-overhead localStorage preference for Overhead Fighter Tags.
 * Strictly avoids React state in the 60fps loop and avoids ctx.shadowBlur.
 */
import type {Vec2} from './animations';
import {getHighContrastOutlines} from './qolSettings';
import {ROUND_TIME_SECONDS} from './constants';
import type {
  AIDifficultyLevel,
  DummyBehavior,
  FighterAction,
  GameState,
  MatchMode,
} from './types';

export type OverheadTagMode = 'always' | 'round_start' | 'off';

const STORAGE_KEY = 'shadow_elements_overhead_tags_v1';

let cachedOverheadTagMode: OverheadTagMode | null = null;

export function getOverheadTagMode(): OverheadTagMode {
  if (cachedOverheadTagMode) return cachedOverheadTagMode;
  try {
    const raw =
      typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
    if (raw === 'always' || raw === 'round_start' || raw === 'off') {
      cachedOverheadTagMode = raw;
      return raw;
    }
  } catch {
    // Safe fallback in restricted iframes / private browsing
  }
  cachedOverheadTagMode = 'always';
  return cachedOverheadTagMode;
}

export function setOverheadTagMode(mode: OverheadTagMode): void {
  cachedOverheadTagMode = mode;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage quota / sandbox errors
  }
}

export interface ControllerBadgeSpec {
  /** Full crisp top HUD pill text (e.g. "P1 • YOU", "CPU • MASTER", "DUMMY • BLOCK") */
  hudLabel: string;
  /** Compact mobile-safe HUD pill text for narrow viewports */
  hudShortLabel: string;
  /** Tailwind color classes for the top health-bar badge */
  hudClass: string;
  /** Compact overhead 2D canvas label (e.g. "YOU (P1)", "P2", "CPU", "BOSS", "DUMMY") */
  canvasLabel: string;
  /** Canvas tag fill / border / text colors (no shadowBlur) */
  canvasFill: string;
  canvasBorder: string;
  canvasText: string;
  canvasChevron: string;
}

function formatDiffLabel(level: AIDifficultyLevel): string {
  if (level === 'novice') return 'NOVICE';
  if (level === 'grandmaster') return 'GM';
  return 'MASTER';
}

function formatDiffFull(level: AIDifficultyLevel): string {
  if (level === 'novice') return 'NOVICE';
  if (level === 'grandmaster') return 'GRANDMASTER';
  return 'MASTER';
}

function formatDummyState(
  behavior: DummyBehavior,
  p2Action?: FighterAction,
): string {
  if (behavior === 'crouch' || p2Action === 'crouch') return 'CROUCH';
  if (behavior === 'counter_on_hit') return 'COUNTER';
  if (behavior === 'block_always') return 'GUARD';
  if (behavior === 'block_after_first') return 'GUARD 2ND';
  if (behavior === 'sparring') return 'CPU';
  if (behavior === 'jump_loop') return 'JUMP';
  return 'STAND';
}

const GOLD_YOU_THEME = {
  hudClass:
    'bg-amber-400/22 border-amber-300/75 text-amber-200',
  canvasFill: 'rgba(18, 13, 6, 0.88)',
  canvasBorder: '#fbbf24',
  canvasText: '#fef3c7',
  canvasChevron: '#fbbf24',
};

const GOLD_P1_THEME = {
  hudClass:
    'bg-amber-400/24 border-amber-300/80 text-amber-200',
  canvasFill: 'rgba(18, 13, 6, 0.88)',
  canvasBorder: '#f59e0b',
  canvasText: '#fde68a',
  canvasChevron: '#fbbf24',
};

const CYAN_P2_THEME = {
  hudClass:
    'bg-cyan-400/22 border-cyan-300/75 text-cyan-200',
  canvasFill: 'rgba(5, 16, 24, 0.88)',
  canvasBorder: '#22d3ee',
  canvasText: '#cffafe',
  canvasChevron: '#22d3ee',
};

const CPU_THEME = {
  hudClass:
    'bg-rose-500/20 border-rose-400/65 text-rose-200',
  canvasFill: 'rgba(20, 8, 14, 0.86)',
  canvasBorder: '#fb7185',
  canvasText: '#ffe4e6',
  canvasChevron: '#fb7185',
};

const CPU1_THEME = {
  hudClass:
    'bg-slate-600/35 border-amber-300/55 text-amber-100',
  canvasFill: 'rgba(14, 14, 22, 0.86)',
  canvasBorder: '#fbbf24',
  canvasText: '#fef3c7',
  canvasChevron: '#fbbf24',
};

const BOSS_THEME = {
  hudClass:
    'bg-fuchsia-500/25 border-fuchsia-300/80 text-fuchsia-100',
  canvasFill: 'rgba(22, 6, 28, 0.88)',
  canvasBorder: '#e879f9',
  canvasText: '#fae8ff',
  canvasChevron: '#e879f9',
};

const DUMMY_THEME = {
  hudClass:
    'bg-teal-400/20 border-teal-300/70 text-teal-200',
  canvasFill: 'rgba(5, 20, 20, 0.86)',
  canvasBorder: '#2dd4bf',
  canvasText: '#ccfbf1',
  canvasChevron: '#2dd4bf',
};

const REPLAY_P1_THEME = {
  hudClass:
    'bg-amber-400/18 border-amber-300/60 text-amber-100',
  canvasFill: 'rgba(16, 12, 8, 0.86)',
  canvasBorder: '#fbbf24',
  canvasText: '#fef3c7',
  canvasChevron: '#fbbf24',
};

export function resolveControllerBadges(input: {
  mode: MatchMode;
  isReplayMode?: boolean;
  isBoss?: boolean;
  isRaid?: boolean;
  aiDifficultyLevel: AIDifficultyLevel;
  ai1DifficultyLevel: AIDifficultyLevel;
  ai2DifficultyLevel: AIDifficultyLevel;
  dummyBehavior?: DummyBehavior;
  p2Action?: FighterAction;
}): {p1: ControllerBadgeSpec; p2: ControllerBadgeSpec} {
  const {
    mode,
    isReplayMode = false,
    isBoss = false,
    isRaid = false,
    aiDifficultyLevel,
    ai1DifficultyLevel,
    ai2DifficultyLevel,
    dummyBehavior = 'stand',
    p2Action,
  } = input;

  if (isReplayMode) {
    const p2IsHuman = mode === 'local_pvp';
    return {
      p1: {
        hudLabel: 'REPLAY • P1',
        hudShortLabel: 'P1',
        canvasLabel: mode === 'ai_vs_ai' ? 'CPU 1' : 'P1',
        ...REPLAY_P1_THEME,
      },
      p2: p2IsHuman
        ? {
            hudLabel: 'REPLAY • P2',
            hudShortLabel: 'P2',
            canvasLabel: 'P2',
            ...CYAN_P2_THEME,
          }
        : {
            hudLabel: 'REPLAY • CPU',
            hudShortLabel: 'CPU',
            canvasLabel: isBoss || isRaid ? 'BOSS' : mode === 'ai_vs_ai' ? 'CPU 2' : 'CPU',
            ...(isBoss || isRaid ? BOSS_THEME : CPU_THEME),
          },
    };
  }

  if (mode === 'local_pvp') {
    return {
      p1: {
        hudLabel: 'P1',
        hudShortLabel: 'P1',
        canvasLabel: 'P1',
        ...GOLD_P1_THEME,
      },
      p2: {
        hudLabel: 'P2',
        hudShortLabel: 'P2',
        canvasLabel: 'P2',
        ...CYAN_P2_THEME,
      },
    };
  }

  if (mode === 'ai_vs_ai') {
    return {
      p1: {
        hudLabel: `CPU 1 • ${formatDiffFull(ai1DifficultyLevel)}`,
        hudShortLabel: `CPU 1 • ${formatDiffLabel(ai1DifficultyLevel)}`,
        canvasLabel: 'CPU 1',
        ...CPU1_THEME,
      },
      p2: {
        hudLabel: `CPU 2 • ${formatDiffFull(ai2DifficultyLevel)}`,
        hudShortLabel: `CPU 2 • ${formatDiffLabel(ai2DifficultyLevel)}`,
        canvasLabel: 'CPU 2',
        ...CPU_THEME,
      },
    };
  }

  if (mode === 'training') {
    const dummyState = formatDummyState(dummyBehavior, p2Action);
    const hc = getHighContrastOutlines();
    return {
      p1: {
        hudLabel: hc ? '◆ P1 • YOU' : 'P1 • YOU',
        hudShortLabel: hc ? '◆ YOU' : 'YOU',
        canvasLabel: hc ? '◆ YOU (P1)' : 'YOU (P1)',
        ...GOLD_YOU_THEME,
      },
      p2: {
        hudLabel: hc ? `● DUMMY • ${dummyState}` : `DUMMY • ${dummyState}`,
        hudShortLabel: hc ? `● ${dummyState}` : `DUMMY`,
        canvasLabel: hc ? '● DUMMY' : 'DUMMY',
        ...DUMMY_THEME,
      },
    };
  }

  // Versus AI, Arcade Gauntlet, Endless Survival, Eclipse Raid, Player Tournament Match, 3v3 Player vs AI
  const hc = getHighContrastOutlines();
  return {
    p1: {
      hudLabel: hc ? '◆ P1 • YOU' : 'P1 • YOU',
      hudShortLabel: 'YOU',
      canvasLabel: 'YOU (P1)',
      ...GOLD_YOU_THEME,
    },
    p2:
      isBoss || isRaid
        ? {
            hudLabel: 'BOSS',
            hudShortLabel: 'BOSS',
            canvasLabel: 'BOSS',
            ...BOSS_THEME,
          }
        : {
            hudLabel: `CPU • ${formatDiffFull(aiDifficultyLevel)}`,
            hudShortLabel: `CPU • ${formatDiffLabel(aiDifficultyLevel)}`,
            canvasLabel: 'CPU',
            ...CPU_THEME,
          },
  };
}

/**
 * Computes opacity (0..1) for overhead canvas fighter markers based on active setting,
 * round start 3s fade window, and automatic hiding during cinematic/victory moments.
 */
export function computeOverheadTagAlpha(
  state: GameState,
  action: FighterAction,
): number {
  const pref = getOverheadTagMode();
  if (pref === 'off') return 0;

  // Automatically hide during cinematic Super-Freezes, Slow-Mo KO Finishers, Surge Clashes, KO, and Victory Poses
  if (
    state.superFreeze ||
    state.koFinisherCam ||
    (state.surgeClash && !state.surgeClash.resolved) ||
    state.phase === 'MATCH_END' ||
    action === 'ko' ||
    action === 'victory'
  ) {
    return 0;
  }

  if (state.phase === 'ROUND_END') {
    return 0;
  }

  if (pref === 'round_start') {
    if (state.phase === 'ROUND_INTRO') return 0.95;
    if (state.mode === 'training') {
      // Show briefly at session start in training mode
      if (state.elapsed <= 3.0) return 0.95;
      if (state.elapsed >= 3.55) return 0;
      return (1 - (state.elapsed - 3.0) / 0.55) * 0.95;
    }
    const fightElapsed = Math.max(0, ROUND_TIME_SECONDS - state.roundTimer);
    if (fightElapsed <= 3.0) return 0.95;
    if (fightElapsed >= 3.6) return 0;
    return (1 - (fightElapsed - 3.0) / 0.6) * 0.95;
  }

  return 0.94;
}

/**
 * Draws a crisp, zero-shadowBlur downward vector chevron (▼) and pill tag
 * floating above a fighter's head on the 2D arena Canvas.
 */
export function drawOverheadFighterTag2D(
  ctx: CanvasRenderingContext2D,
  head: Vec2,
  rootX: number,
  rootY: number,
  fighterScale: number,
  hasTallHeadgear: boolean,
  badge: ControllerBadgeSpec,
  alpha: number,
): void {
  if (alpha <= 0.02) return;

  const hx = rootX + (head.x - rootX) * fighterScale;
  const hy = rootY + (head.y - rootY) * fighterScale;
  const clearance = (hasTallHeadgear ? 50 : 35) * fighterScale;
  const tipY = Math.max(46, hy - clearance);

  const label = badge.canvasLabel;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '800 10.5px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const textW = ctx.measureText(label).width;
  const padX = 6.5;
  const boxW = Math.max(30, textW + padX * 2);
  const boxH = 17;
  const chevH = 5.5;
  const chevHalfW = 4.6;
  const boxY = tipY - chevH - boxH;
  const boxX = hx - boxW * 0.5;
  const r = 4.5;

  // Rounded crisp pill background
  ctx.fillStyle = badge.canvasFill;
  ctx.strokeStyle = badge.canvasBorder;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(boxX + r, boxY);
  ctx.lineTo(boxX + boxW - r, boxY);
  ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + r);
  ctx.lineTo(boxX + boxW, boxY + boxH - r);
  ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - r, boxY + boxH);
  ctx.lineTo(boxX + r, boxY + boxH);
  ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - r);
  ctx.lineTo(boxX, boxY + r);
  ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Downward pointer chevron (▼)
  ctx.fillStyle = badge.canvasChevron;
  ctx.beginPath();
  ctx.moveTo(hx - chevHalfW, tipY - chevH + 0.5);
  ctx.lineTo(hx + chevHalfW, tipY - chevH + 0.5);
  ctx.lineTo(hx, tipY);
  ctx.closePath();
  ctx.fill();

  // Crisp label text
  ctx.fillStyle = badge.canvasText;
  ctx.fillText(label, hx, boxY + boxH * 0.5 + 0.5);
  ctx.restore();
}
