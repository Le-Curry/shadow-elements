import {ArenaStageId, MatchMutatorId, StageWeatherPreset} from './types';

export interface MatchMutatorSpec {
  id: MatchMutatorId;
  name: string;
  shortName: string;
  summary: string;
  accent: string;
}

export const MATCH_MUTATOR_LIST: MatchMutatorId[] = [
  'standard',
  'sudden_death',
  'bare_knuckle',
  'hyper_surge',
  'low_gravity',
  'titans_scale',
];

export const MATCH_MUTATOR_SPECS: Record<MatchMutatorId, MatchMutatorSpec> = {
  standard: {
    id: 'standard',
    name: 'Standard Rules',
    shortName: 'Standard',
    summary: 'Classic balanced martial arts rules with full elemental gear and pacing.',
    accent: '#fbbf24',
  },
  sudden_death: {
    id: 'sudden_death',
    name: 'Sudden Death',
    shortName: 'Sudden Death',
    summary: 'First solid unblocked hit immediately wins the round. Auto-Guard stays active.',
    accent: '#ef4444',
  },
  bare_knuckle: {
    id: 'bare_knuckle',
    name: 'Bare-Knuckle',
    shortName: 'Bare-Knuckle',
    summary: 'Both fighters fight strictly unarmed with +20% faster strikes and kicks.',
    accent: '#fb923c',
  },
  hyper_surge: {
    id: 'hyper_surge',
    name: 'Hyper Surge',
    shortName: 'Hyper Surge',
    summary: 'Elemental Surge meter charges 3× faster on every clash, block, and strike.',
    accent: '#a855f7',
  },
  low_gravity: {
    id: 'low_gravity',
    name: 'Low Gravity',
    shortName: 'Low Gravity',
    summary: 'Moon-step leaps and floatier mid-air juggle arcs across the arena.',
    accent: '#38bdf8',
  },
  titans_scale: {
    id: 'titans_scale',
    name: 'Titans Scale',
    shortName: 'Titans Scale',
    summary: 'Colossal 1.2× fighter silhouettes with heavier amplified impact freeze frames.',
    accent: '#34d399',
  },
};

export interface StageWeatherSpec {
  id: StageWeatherPreset;
  name: string;
  shortName: string;
  summary: string;
  accent: string;
}

export const STAGE_WEATHER_LIST: StageWeatherPreset[] = [
  'dawn',
  'sunset',
  'night',
  'eclipse',
];

export const STAGE_WEATHER_SPECS: Record<StageWeatherPreset, StageWeatherSpec> = {
  dawn: {
    id: 'dawn',
    name: 'Temple Dawn',
    shortName: 'Dawn',
    summary: 'Warm golden morning sunlight with drifting pink sakura petals.',
    accent: '#f9a8d4',
  },
  sunset: {
    id: 'sunset',
    name: 'Golden Sunset',
    shortName: 'Sunset',
    summary: 'Crimson-amber dusk sky with swirling autumn maple leaves.',
    accent: '#fb923c',
  },
  night: {
    id: 'night',
    name: 'Starlit Night',
    shortName: 'Night',
    summary: 'Deep indigo moonlight with twinkling stars and pale-gold fireflies.',
    accent: '#93c5fd',
  },
  eclipse: {
    id: 'eclipse',
    name: 'Blood Eclipse',
    shortName: 'Eclipse',
    summary: 'Ominous crimson solar corona with rising glowing ember ash.',
    accent: '#f43f5e',
  },
};

export function getDefaultWeatherForArena(arena: ArenaStageId): StageWeatherPreset {
  switch (arena) {
    case 'bamboo':
      return 'dawn';
    case 'pagoda':
      return 'night';
    case 'void_eclipse':
      return 'eclipse';
    case 'forge':
    case 'sunset':
    default:
      return 'sunset';
  }
}

export function sanitizeMatchMutator(raw: unknown): MatchMutatorId {
  return typeof raw === 'string' &&
    MATCH_MUTATOR_LIST.includes(raw as MatchMutatorId)
    ? (raw as MatchMutatorId)
    : 'standard';
}

export function sanitizeStageWeather(
  raw: unknown,
  fallback: StageWeatherPreset = 'sunset',
): StageWeatherPreset {
  return typeof raw === 'string' &&
    STAGE_WEATHER_LIST.includes(raw as StageWeatherPreset)
    ? (raw as StageWeatherPreset)
    : fallback;
}
