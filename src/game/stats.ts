import {PLAYABLE_STYLES} from './constants';
import {
  AIDifficultyLevel,
  PendingStatDeltas,
  PlayableElementStyle,
  PlayerStats,
} from './types';

const STATS_STORAGE_KEY = 'shadow_elements_stats_v1';

export function createDefaultStats(): PlayerStats {
  return {
    matchesPlayed: 0,
    matchesWon: 0,
    perfectRounds: 0,
    criticalHits: 0,
    weaponDisarms: 0,
    highestCombo: 0,
    bestSurvivalStreak: 0,
    arcadeClears: [],
    grandmasterArcadeClears: [],
    tournamentWins: 0,
    tournamentClears: [],
    grandmasterTournamentClears: [],
  };
}

function sanitizeStylesList(raw: unknown): PlayableElementStyle[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw.filter((item): item is PlayableElementStyle =>
        (PLAYABLE_STYLES as readonly string[]).includes(String(item)),
      ),
    ),
  );
}

function sanitizeStats(raw: unknown): PlayerStats {
  const defaults = createDefaultStats();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaults;
  const obj = raw as Record<string, unknown>;

  const toCount = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

  return {
    matchesPlayed: toCount(obj.matchesPlayed),
    matchesWon: toCount(obj.matchesWon),
    perfectRounds: toCount(obj.perfectRounds),
    criticalHits: toCount(obj.criticalHits),
    weaponDisarms: toCount(obj.weaponDisarms),
    highestCombo: toCount(obj.highestCombo),
    bestSurvivalStreak: toCount(obj.bestSurvivalStreak),
    arcadeClears: sanitizeStylesList(obj.arcadeClears),
    grandmasterArcadeClears: sanitizeStylesList(obj.grandmasterArcadeClears),
    tournamentWins: toCount(obj.tournamentWins),
    tournamentClears: sanitizeStylesList(obj.tournamentClears),
    grandmasterTournamentClears: sanitizeStylesList(
      obj.grandmasterTournamentClears,
    ),
  };
}

export function loadStats(): PlayerStats {
  if (typeof window === 'undefined') return createDefaultStats();
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return createDefaultStats();
    return sanitizeStats(JSON.parse(raw));
  } catch {
    return createDefaultStats();
  }
}

export function saveStats(stats: PlayerStats): PlayerStats {
  const clean = sanitizeStats(stats);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage quota or security restrictions cleanly
    }
  }
  return clean;
}

export function applyMatchStatDeltas(
  current: PlayerStats,
  deltas: PendingStatDeltas,
): PlayerStats {
  const next: PlayerStats = {
    ...current,
    matchesPlayed:
      current.matchesPlayed + (deltas.matchResult !== null ? 1 : 0),
    matchesWon: current.matchesWon + (deltas.matchResult === 'win' ? 1 : 0),
    perfectRounds: current.perfectRounds + deltas.perfectRounds,
    criticalHits: current.criticalHits + deltas.criticalHits,
    weaponDisarms: current.weaponDisarms + deltas.weaponDisarms,
    highestCombo: Math.max(current.highestCombo, deltas.maxCombo),
    bestSurvivalStreak: Math.max(
      current.bestSurvivalStreak,
      deltas.bestSurvivalStreak,
    ),
  };
  return saveStats(next);
}

export function recordArcadeClearStat(
  current: PlayerStats,
  style: PlayableElementStyle,
  difficultyLevel: AIDifficultyLevel = 'master',
): PlayerStats {
  const hasClear = current.arcadeClears.includes(style);
  const isGrandmaster = difficultyLevel === 'grandmaster';
  const hasGrandmasterClear = current.grandmasterArcadeClears.includes(style);

  if (hasClear && (!isGrandmaster || hasGrandmasterClear)) {
    return current;
  }

  const next: PlayerStats = {
    ...current,
    arcadeClears: hasClear
      ? current.arcadeClears
      : [...current.arcadeClears, style],
    grandmasterArcadeClears:
      isGrandmaster && !hasGrandmasterClear
        ? [...current.grandmasterArcadeClears, style]
        : current.grandmasterArcadeClears,
  };
  return saveStats(next);
}

export function recordTournamentWinStat(
  current: PlayerStats,
  style: PlayableElementStyle,
  difficultyLevel: AIDifficultyLevel = 'master',
): PlayerStats {
  const hasClear = current.tournamentClears.includes(style);
  const isGrandmaster = difficultyLevel === 'grandmaster';
  const hasGrandmasterClear =
    current.grandmasterTournamentClears.includes(style);

  const next: PlayerStats = {
    ...current,
    tournamentWins: current.tournamentWins + 1,
    tournamentClears: hasClear
      ? current.tournamentClears
      : [...current.tournamentClears, style],
    grandmasterTournamentClears:
      isGrandmaster && !hasGrandmasterClear
        ? [...current.grandmasterTournamentClears, style]
        : current.grandmasterTournamentClears,
  };
  return saveStats(next);
}

export function resetAllStats(): PlayerStats {
  const fresh = createDefaultStats();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STATS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return fresh;
}
