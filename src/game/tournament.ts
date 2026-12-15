import {
  BASE_ARENA_IDS,
  DEFAULT_P1_PERKS,
  FIGHTER_SPECS,
  MARTIAL_PERK_LIST,
  PLAYABLE_STYLES,
  WEAPON_ENCHANTMENT_LIST,
} from './constants';
import {
  AIDifficultyLevel,
  ArenaStageId,
  MartialPerkId,
  MatchMutatorId,
  PlayableElementStyle,
  StageWeatherPreset,
  WeaponEnchantment,
} from './types';

export type TournamentDifficultyPreset = 'master' | 'grandmaster' | 'mixed';
export type TournamentLoadoutPreset = 'random' | 'balanced';
export type TournamentRoundFormat = 1 | 3;

export type TournamentKind = 'ai' | 'player';
export type TournamentRoundTitle =
  | 'Quarterfinals'
  | 'Semifinals'
  | 'Grand Final';

export interface TournamentCompetitor {
  style: PlayableElementStyle;
  seed: number;
  enchantment: WeaponEnchantment;
  perks: [MartialPerkId, MartialPerkId];
  difficulty: AIDifficultyLevel;
  isHuman?: boolean;
}

export interface TournamentMatchNode {
  id: string;
  round: 'qf' | 'sf' | 'final';
  slotIndex: number;
  label: string;
  p1: TournamentCompetitor | null;
  p2: TournamentCompetitor | null;
  arena: ArenaStageId;
  p1Score: number;
  p2Score: number;
  winner: TournamentCompetitor | null;
  completed: boolean;
  simulated: boolean;
}

export interface TournamentState {
  id: string;
  kind: TournamentKind;
  difficultyPreset: TournamentDifficultyPreset;
  playerDifficulty?: AIDifficultyLevel;
  roundFormat: TournamentRoundFormat;
  loadoutPreset: TournamentLoadoutPreset;
  mutator?: MatchMutatorId;
  weatherPreset?: StageWeatherPreset;
  matches: TournamentMatchNode[];
  started: boolean;
  champion: TournamentCompetitor | null;
  playerEliminatedRound: TournamentRoundTitle | null;
}

const ALL_ENCHANTMENTS: WeaponEnchantment[] = [...WEAPON_ENCHANTMENT_LIST];

const ALL_TOURNAMENT_ARENAS: ArenaStageId[] = [
  ...BASE_ARENA_IDS,
  'void_eclipse',
];

const BALANCED_ENCHANTMENT_BY_STYLE: Record<
  PlayableElementStyle,
  WeaponEnchantment
> = {
  fire: 'elemental_conduit',
  earth: 'iron_will',
  water: 'lifesteal',
  wind: 'overcharge',
  lightning: 'overcharge',
  ice: 'elemental_conduit',
  light: 'keen_edge',
  wood: 'iron_will',
  metal: 'keen_edge',
  magma: 'iron_will',
  venom: 'elemental_conduit',
};

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandomEnchantment(): WeaponEnchantment {
  return ALL_ENCHANTMENTS[Math.floor(Math.random() * ALL_ENCHANTMENTS.length)];
}

function pickRandomPerks(): [MartialPerkId, MartialPerkId] {
  const pool = shuffleArray(MARTIAL_PERK_LIST);
  return [pool[0], pool[1]];
}

function pickRandomArena(): ArenaStageId {
  return ALL_TOURNAMENT_ARENAS[
    Math.floor(Math.random() * ALL_TOURNAMENT_ARENAS.length)
  ];
}

function resolveDifficultyForSeed(
  preset: TournamentDifficultyPreset,
  seedIndex: number,
): AIDifficultyLevel {
  if (preset === 'master') return 'master';
  if (preset === 'grandmaster') return 'grandmaster';
  // Mixed Tiers: 2 Grandmasters, 4 Masters, 2 Novices shuffled across bracket
  const tiers: AIDifficultyLevel[] = [
    'grandmaster',
    'master',
    'master',
    'novice',
    'grandmaster',
    'master',
    'master',
    'novice',
  ];
  return tiers[seedIndex % tiers.length];
}

export function createTournamentState(options: {
  difficultyPreset?: TournamentDifficultyPreset;
  roundFormat?: TournamentRoundFormat;
  loadoutPreset?: TournamentLoadoutPreset;
  mutator?: MatchMutatorId;
} = {}): TournamentState {
  const difficultyPreset = options.difficultyPreset ?? 'master';
  const roundFormat = options.roundFormat ?? 3;
  const loadoutPreset = options.loadoutPreset ?? 'random';
  const mutator = options.mutator ?? 'standard';

  // Pick 8 shuffled contenders from the 11 playable elemental fighters
  const shuffledStyles = shuffleArray(PLAYABLE_STYLES).slice(0, 8);
  const mixedTiers = shuffleArray<AIDifficultyLevel>([
    'grandmaster',
    'grandmaster',
    'master',
    'master',
    'master',
    'master',
    'novice',
    'novice',
  ]);

  const competitors: TournamentCompetitor[] = shuffledStyles.map(
    (style, idx) => ({
      style,
      seed: idx + 1,
      enchantment:
        loadoutPreset === 'random'
          ? pickRandomEnchantment()
          : BALANCED_ENCHANTMENT_BY_STYLE[style],
      perks:
        loadoutPreset === 'random' ? pickRandomPerks() : [...DEFAULT_P1_PERKS],
      difficulty:
        difficultyPreset === 'mixed'
          ? mixedTiers[idx]
          : resolveDifficultyForSeed(difficultyPreset, idx),
    }),
  );

  const qfMatches: TournamentMatchNode[] = [0, 1, 2, 3].map((slot) => ({
    id: `qf-${slot}`,
    round: 'qf',
    slotIndex: slot,
    label: `Quarterfinal ${slot + 1}`,
    p1: competitors[slot * 2],
    p2: competitors[slot * 2 + 1],
    arena: pickRandomArena(),
    p1Score: 0,
    p2Score: 0,
    winner: null,
    completed: false,
    simulated: false,
  }));

  const sfMatches: TournamentMatchNode[] = [0, 1].map((slot) => ({
    id: `sf-${slot}`,
    round: 'sf',
    slotIndex: slot,
    label: `Semifinal ${slot + 1}`,
    p1: null,
    p2: null,
    arena: pickRandomArena(),
    p1Score: 0,
    p2Score: 0,
    winner: null,
    completed: false,
    simulated: false,
  }));

  const finalMatch: TournamentMatchNode = {
    id: 'final-0',
    round: 'final',
    slotIndex: 0,
    label: 'Grand Final',
    p1: null,
    p2: null,
    arena: 'void_eclipse',
    p1Score: 0,
    p2Score: 0,
    winner: null,
    completed: false,
    simulated: false,
  };

  return {
    id: `tourney-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    kind: 'ai',
    difficultyPreset,
    roundFormat,
    loadoutPreset,
    mutator,
    matches: [...qfMatches, ...sfMatches, finalMatch],
    started: false,
    champion: null,
    playerEliminatedRound: null,
  };
}

export function createPlayerTournamentState(options: {
  playerStyle: PlayableElementStyle;
  playerEnchantment: WeaponEnchantment;
  playerPerks: [MartialPerkId, MartialPerkId];
  aiDifficulty: AIDifficultyLevel;
  roundFormat: TournamentRoundFormat;
  mutator?: MatchMutatorId;
  weatherPreset?: StageWeatherPreset;
}): TournamentState {
  const {
    playerStyle,
    playerEnchantment,
    playerPerks,
    aiDifficulty,
    roundFormat,
    mutator = 'standard',
    weatherPreset,
  } = options;

  // Pick 7 shuffled rivals from the remaining 10 playable fighters
  const rivalStyles = shuffleArray(
    PLAYABLE_STYLES.filter((s) => s !== playerStyle),
  ).slice(0, 7);

  const playerEntry: TournamentCompetitor = {
    style: playerStyle,
    seed: 1,
    enchantment: playerEnchantment,
    perks: [...playerPerks] as [MartialPerkId, MartialPerkId],
    difficulty: aiDifficulty,
    isHuman: true,
  };

  const rivalEntries: TournamentCompetitor[] = rivalStyles.map((style, i) => ({
    style,
    seed: i + 2,
    enchantment: pickRandomEnchantment(),
    perks: pickRandomPerks(),
    difficulty: aiDifficulty,
    isHuman: false,
  }));

  const allSeeded = shuffleArray([playerEntry, ...rivalEntries]).map(
    (entry, idx) => ({
      ...entry,
      seed: idx + 1,
    }),
  );

  const qfMatches: TournamentMatchNode[] = [0, 1, 2, 3].map((slot) => ({
    id: `qf-${slot}`,
    round: 'qf',
    slotIndex: slot,
    label: `Quarterfinal ${slot + 1}`,
    p1: allSeeded[slot * 2],
    p2: allSeeded[slot * 2 + 1],
    arena: pickRandomArena(),
    p1Score: 0,
    p2Score: 0,
    winner: null,
    completed: false,
    simulated: false,
  }));

  const sfMatches: TournamentMatchNode[] = [0, 1].map((slot) => ({
    id: `sf-${slot}`,
    round: 'sf',
    slotIndex: slot,
    label: `Semifinal ${slot + 1}`,
    p1: null,
    p2: null,
    arena: pickRandomArena(),
    p1Score: 0,
    p2Score: 0,
    winner: null,
    completed: false,
    simulated: false,
  }));

  const finalMatch: TournamentMatchNode = {
    id: 'final-0',
    round: 'final',
    slotIndex: 0,
    label: 'Grand Final',
    p1: null,
    p2: null,
    arena: pickRandomArena(),
    p1Score: 0,
    p2Score: 0,
    winner: null,
    completed: false,
    simulated: false,
  };

  return {
    id: `ptourney-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    kind: 'player',
    difficultyPreset: aiDifficulty === 'grandmaster' ? 'grandmaster' : 'master',
    playerDifficulty: aiDifficulty,
    roundFormat,
    loadoutPreset: 'random',
    mutator,
    weatherPreset,
    matches: [...qfMatches, ...sfMatches, finalMatch],
    started: false,
    champion: null,
    playerEliminatedRound: null,
  };
}

export function isHumanMatch(match: TournamentMatchNode): boolean {
  return Boolean(match.p1?.isHuman || match.p2?.isHuman);
}

export function getPlayerActiveMatch(
  state: TournamentState,
): TournamentMatchNode | null {
  if (state.kind !== 'player') return null;
  return (
    state.matches.find(
      (m) =>
        !m.completed &&
        m.p1 !== null &&
        m.p2 !== null &&
        (m.p1.isHuman || m.p2.isHuman),
    ) ?? null
  );
}

export function getPendingRivalMatchesInCurrentRound(
  state: TournamentState,
): TournamentMatchNode[] {
  const order: Array<'qf' | 'sf' | 'final'> = ['qf', 'sf', 'final'];
  for (const r of order) {
    const roundMatches = state.matches.filter((m) => m.round === r);
    const hasIncomplete = roundMatches.some((m) => !m.completed);
    if (hasIncomplete) {
      return roundMatches.filter(
        (m) =>
          !m.completed &&
          m.p1 !== null &&
          m.p2 !== null &&
          !isHumanMatch(m),
      );
    }
  }
  return [];
}

export function getNextTournamentMatch(
  state: TournamentState,
): TournamentMatchNode | null {
  return (
    state.matches.find((m) => !m.completed && m.p1 !== null && m.p2 !== null) ??
    null
  );
}

export function recordTournamentMatchResult(
  state: TournamentState,
  matchId: string,
  winnerSide: 'p1' | 'p2',
  p1Score: number,
  p2Score: number,
  simulated: boolean,
): TournamentState {
  const matches = state.matches.map((m) => ({...m}));
  const target = matches.find((m) => m.id === matchId);
  if (!target || !target.p1 || !target.p2 || target.completed) {
    return state;
  }

  const winner = winnerSide === 'p1' ? target.p1 : target.p2;
  const loser = winnerSide === 'p1' ? target.p2 : target.p1;
  target.p1Score = p1Score;
  target.p2Score = p2Score;
  target.winner = winner;
  target.completed = true;
  target.simulated = simulated;

  let champion = state.champion;
  let playerEliminatedRound = state.playerEliminatedRound;

  if (state.kind === 'player' && loser.isHuman) {
    playerEliminatedRound =
      target.round === 'qf'
        ? 'Quarterfinals'
        : target.round === 'sf'
          ? 'Semifinals'
          : 'Grand Final';
  }

  if (target.round === 'qf') {
    const sfIndex = Math.floor(target.slotIndex / 2);
    const sfMatch = matches.find((m) => m.id === `sf-${sfIndex}`);
    if (sfMatch) {
      if (target.slotIndex % 2 === 0) sfMatch.p1 = winner;
      else sfMatch.p2 = winner;
    }
  } else if (target.round === 'sf') {
    const finalMatch = matches.find((m) => m.id === 'final-0');
    if (finalMatch) {
      if (target.slotIndex === 0) finalMatch.p1 = winner;
      else finalMatch.p2 = winner;
    }
  } else {
    champion = winner;
  }

  return {
    ...state,
    matches,
    started: true,
    champion,
    playerEliminatedRound,
  };
}

function getCompetitorPowerScore(c: TournamentCompetitor): number {
  const diffBonus =
    c.difficulty === 'grandmaster' ? 1.18 : c.difficulty === 'master' ? 1.0 : 0.84;
  const spec = FIGHTER_SPECS[c.style];
  const statBase =
    0.92 + (spec.maxHp / 130) * 0.08 + (spec.walkSpeed / 360) * 0.06;
  return diffBonus * statBase;
}

export function quickSimulateTournamentMatch(
  match: TournamentMatchNode,
  roundFormat: TournamentRoundFormat,
): {winnerSide: 'p1' | 'p2'; p1Score: number; p2Score: number} {
  const roundsToWin = roundFormat === 1 ? 1 : 2;
  const p1Power = match.p1 ? getCompetitorPowerScore(match.p1) : 1;
  const p2Power = match.p2 ? getCompetitorPowerScore(match.p2) : 1;
  const p1WinProb = Math.max(
    0.28,
    Math.min(0.72, p1Power / (p1Power + p2Power)),
  );

  let p1Score = 0;
  let p2Score = 0;
  while (p1Score < roundsToWin && p2Score < roundsToWin) {
    if (Math.random() < p1WinProb) p1Score += 1;
    else p2Score += 1;
  }

  return {
    winnerSide: p1Score > p2Score ? 'p1' : 'p2',
    p1Score,
    p2Score,
  };
}

/** Instantly resolves all remaining CPU vs. CPU matches in the current tournament round */
export function simulateRivalMatchesInRound(
  state: TournamentState,
): TournamentState {
  let next = state;
  const pending = getPendingRivalMatchesInCurrentRound(next);
  for (const m of pending) {
    const res = quickSimulateTournamentMatch(m, next.roundFormat);
    next = recordTournamentMatchResult(
      next,
      m.id,
      res.winnerSide,
      res.p1Score,
      res.p2Score,
      true,
    );
  }
  return next;
}

/** Simulates every remaining match in the bracket to completion (e.g. after P1 elimination) */
export function simulateRemainingTournament(
  state: TournamentState,
): TournamentState {
  let next = state;
  let guard = 0;
  while (!next.champion && guard < 12) {
    guard += 1;
    const match = getNextTournamentMatch(next);
    if (!match || isHumanMatch(match)) break;
    const res = quickSimulateTournamentMatch(match, next.roundFormat);
    next = recordTournamentMatchResult(
      next,
      match.id,
      res.winnerSide,
      res.p1Score,
      res.p2Score,
      true,
    );
  }
  return next;
}
