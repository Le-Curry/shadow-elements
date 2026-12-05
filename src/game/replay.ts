import {
  AIDifficultyLevel,
  ArenaStageId,
  ElementStyle,
  InputState,
  MartialPerkId,
  MatchMode,
  WeaponEnchantment,
} from './types';

export const FIXED_SIM_DT = 1 / 60;
export const MAX_SAVED_REPLAYS = 10;
export const REPLAY_STORAGE_KEY = 'shadow_elements_replays_v1';

export type ReplaySpeed = 0.5 | 1 | 2;

export interface SavedReplay {
  id: string;
  createdAt: number;
  seed: number;
  mode: MatchMode;
  tournamentRoundLabel?: string;
  arena: ArenaStageId;
  p1Style: ElementStyle;
  p2Style: ElementStyle;
  p1Enchantment: WeaponEnchantment;
  p2Enchantment: WeaponEnchantment;
  p1Perks: [MartialPerkId, MartialPerkId];
  p2Perks: [MartialPerkId, MartialPerkId];
  roundsToWin: number;
  arcadeStage?: number;
  isBoss?: boolean;
  aiDifficulty?: number;
  aiDifficultyLevel: AIDifficultyLevel;
  ai1DifficultyLevel: AIDifficultyLevel;
  ai2DifficultyLevel: AIDifficultyLevel;
  winnerId: 'p1' | 'p2' | 'draw';
  p1RoundsWon: number;
  p2RoundsWon: number;
  totalFrames: number;
  skipIntroFrame: number | null;
  /** Sparse delta-encoded [frame, p1Bitmask, p2Bitmask] tuples */
  events: Array<[number, number, number]>;
}

export interface SeededRng {
  next: () => number;
  reset: () => void;
  readonly seed: number;
}

/** Fast deterministic Mulberry32 32-bit PRNG */
export function createSeededRng(seed: number): SeededRng {
  const initial = seed >>> 0;
  let state = initial;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    reset: () => {
      state = initial;
    },
    seed: initial,
  };
}

export function generateMatchSeed(): number {
  return ((Date.now() & 0xfffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

/**
 * Temporarily routes Math.random through a seeded PRNG so the entire engine
 * (combat crits, disarms, AI, particles) runs bit-for-bit deterministically.
 */
export function withSeededRandom<T>(rng: SeededRng, fn: () => T): T {
  const originalRandom = Math.random;
  Math.random = rng.next;
  try {
    return fn();
  } finally {
    Math.random = originalRandom;
  }
}

// 13-bit InputState bitmask layout
const BIT_LEFT = 1 << 0;
const BIT_RIGHT = 1 << 1;
const BIT_UP = 1 << 2;
const BIT_DOWN = 1 << 3;
const BIT_LIGHT = 1 << 4;
const BIT_HEAVY = 1 << 5;
const BIT_KICK = 1 << 6;
const BIT_GRAPPLE = 1 << 7;
const BIT_SURGE = 1 << 8;
const BIT_THROW = 1 << 9;
const BIT_SKILL = 1 << 10;
const BIT_DODGE_LEFT = 1 << 11;
const BIT_DODGE_RIGHT = 1 << 12;

export function encodeInputMask(input: InputState): number {
  let mask = 0;
  if (input.left) mask |= BIT_LEFT;
  if (input.right) mask |= BIT_RIGHT;
  if (input.up) mask |= BIT_UP;
  if (input.down) mask |= BIT_DOWN;
  if (input.lightPressed) mask |= BIT_LIGHT;
  if (input.heavyPressed) mask |= BIT_HEAVY;
  if (input.kickPressed) mask |= BIT_KICK;
  if (input.grapplePressed) mask |= BIT_GRAPPLE;
  if (input.surgePressed) mask |= BIT_SURGE;
  if (input.throwPressed) mask |= BIT_THROW;
  if (input.skillPressed) mask |= BIT_SKILL;
  if (input.dodgeDir === -1) mask |= BIT_DODGE_LEFT;
  else if (input.dodgeDir === 1) mask |= BIT_DODGE_RIGHT;
  return mask;
}

export function decodeInputMask(mask: number): InputState {
  return {
    left: (mask & BIT_LEFT) !== 0,
    right: (mask & BIT_RIGHT) !== 0,
    up: (mask & BIT_UP) !== 0,
    down: (mask & BIT_DOWN) !== 0,
    lightPressed: (mask & BIT_LIGHT) !== 0,
    heavyPressed: (mask & BIT_HEAVY) !== 0,
    kickPressed: (mask & BIT_KICK) !== 0,
    grapplePressed: (mask & BIT_GRAPPLE) !== 0,
    surgePressed: (mask & BIT_SURGE) !== 0,
    throwPressed: (mask & BIT_THROW) !== 0,
    skillPressed: (mask & BIT_SKILL) !== 0,
    dodgeDir:
      (mask & BIT_DODGE_LEFT) !== 0
        ? -1
        : (mask & BIT_DODGE_RIGHT) !== 0
          ? 1
          : 0,
  };
}

export function createEmptyInput(): InputState {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    lightPressed: false,
    heavyPressed: false,
    kickPressed: false,
    grapplePressed: false,
    surgePressed: false,
    throwPressed: false,
    skillPressed: false,
    dodgeDir: 0,
  };
}

/** Lightweight sparse recorder storing only input state transitions */
export class ReplayRecorder {
  public seed: number;
  public frame = 0;
  public skipIntroFrame: number | null = null;
  private events: Array<[number, number, number]> = [];
  private lastP1Mask = 0;
  private lastP2Mask = 0;

  constructor(seed: number) {
    this.seed = seed;
  }

  reset(nextSeed: number): void {
    this.seed = nextSeed;
    this.frame = 0;
    this.skipIntroFrame = null;
    this.events = [];
    this.lastP1Mask = 0;
    this.lastP2Mask = 0;
  }

  markIntroSkipped(): void {
    if (this.skipIntroFrame === null) {
      this.skipIntroFrame = this.frame;
    }
  }

  recordFrame(p1: InputState, p2: InputState): void {
    const m1 = encodeInputMask(p1);
    const m2 = encodeInputMask(p2);
    if (m1 !== this.lastP1Mask || m2 !== this.lastP2Mask) {
      this.events.push([this.frame, m1, m2]);
      this.lastP1Mask = m1;
      this.lastP2Mask = m2;
    }
  }

  advanceFrame(): void {
    this.frame += 1;
  }

  snapshotEvents(): Array<[number, number, number]> {
    return this.events.map(([f, m1, m2]) => [f, m1, m2]);
  }
}

/** O(1) sequential frame reader for SavedReplay playback */
export class ReplayCursor {
  private readonly events: Array<[number, number, number]>;
  private idx = 0;
  private curP1Mask = 0;
  private curP2Mask = 0;

  constructor(events: Array<[number, number, number]>) {
    this.events = events;
  }

  reset(): void {
    this.idx = 0;
    this.curP1Mask = 0;
    this.curP2Mask = 0;
  }

  getInputsForFrame(frame: number): {p1: InputState; p2: InputState} {
    while (this.idx < this.events.length && this.events[this.idx][0] <= frame) {
      this.curP1Mask = this.events[this.idx][1];
      this.curP2Mask = this.events[this.idx][2];
      this.idx += 1;
    }
    return {
      p1: decodeInputMask(this.curP1Mask),
      p2: decodeInputMask(this.curP2Mask),
    };
  }
}

export function loadReplays(): SavedReplay[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REPLAY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedReplay =>
          item &&
          typeof item.id === 'string' &&
          typeof item.seed === 'number' &&
          Array.isArray(item.events),
      )
      .slice(0, MAX_SAVED_REPLAYS);
  } catch {
    return [];
  }
}

function persistReplays(list: SavedReplay[]): SavedReplay[] {
  if (typeof window === 'undefined') return list;
  let trimmed = list.slice(0, MAX_SAVED_REPLAYS);
  while (trimmed.length > 0) {
    try {
      window.localStorage.setItem(REPLAY_STORAGE_KEY, JSON.stringify(trimmed));
      return trimmed;
    } catch {
      // Storage quota hit — evict oldest replay and retry safely
      trimmed = trimmed.slice(0, trimmed.length - 1);
    }
  }
  try {
    window.localStorage.removeItem(REPLAY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function saveReplayToStorage(
  current: SavedReplay[],
  replay: SavedReplay,
): SavedReplay[] {
  const withoutDup = current.filter((r) => r.id !== replay.id);
  const next = [replay, ...withoutDup].slice(0, MAX_SAVED_REPLAYS);
  return persistReplays(next);
}

export function deleteReplayFromStorage(
  current: SavedReplay[],
  id: string,
): SavedReplay[] {
  const next = current.filter((r) => r.id !== id);
  return persistReplays(next);
}

export function formatReplayDuration(totalFrames: number): string {
  const totalSeconds = Math.max(1, Math.round(totalFrames * FIXED_SIM_DT));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
