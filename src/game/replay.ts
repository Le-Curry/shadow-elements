import {
  sanitizeNameplateStyle,
  sanitizeTrailStyle,
  sanitizeWeaponVariant,
} from './cosmetics';
import {
  MARTIAL_PERK_LIST,
  PLAYABLE_STYLES,
  WEAPON_ENCHANTMENT_LIST,
} from './constants';
import {sanitizeMatchMutator, STAGE_WEATHER_LIST} from './mutators';
import {
  AIDifficultyLevel,
  ArenaStageId,
  CrewSubMode,
  ElementStyle,
  FighterCosmetics,
  InputState,
  MartialPerkId,
  MatchMode,
  MatchMutatorId,
  PlayableElementStyle,
  RaidBossId,
  RaidDifficulty,
  StageWeatherPreset,
  WeaponEnchantment,
} from './types';

export const FIXED_SIM_DT = 1 / 60;
export const MAX_SAVED_REPLAYS = 10;
export const REPLAY_STORAGE_KEY = 'shadow_elements_replays_v1';

export type ReplaySpeed = 0.5 | 1 | 2;

export interface ReplayRoundCheckpoint {
  tick: number;
  roundNumber: number;
  p1RoundsWon: number;
  p2RoundsWon: number;
  p1X: number;
  p2X: number;
  rngState: number;
}

export interface SavedReplay {
  id: string;
  createdAt: number;
  seed: number;
  mode: MatchMode;
  tournamentRoundLabel?: string;
  arena: ArenaStageId;
  p1Style: ElementStyle;
  p2Style: ElementStyle;
  p1Crew?: PlayableElementStyle[];
  p2Crew?: PlayableElementStyle[];
  crewSubMode?: CrewSubMode;
  p1CosmeticsMap?: Partial<Record<PlayableElementStyle, FighterCosmetics>>;
  p2CosmeticsMap?: Partial<Record<PlayableElementStyle, FighterCosmetics>>;
  p1Enchantment: WeaponEnchantment;
  p2Enchantment: WeaponEnchantment;
  p1Perks: [MartialPerkId, MartialPerkId];
  p2Perks: [MartialPerkId, MartialPerkId];
  roundsToWin: number;
  arcadeStage?: number;
  isBoss?: boolean;
  stageHazardsEnabled?: boolean;
  stageShuffleEnabled?: boolean;
  mutator?: MatchMutatorId;
  weatherPreset?: StageWeatherPreset;
  raidBossId?: RaidBossId;
  raidDifficulty?: RaidDifficulty;
  aiDifficulty?: number;
  aiDifficultyLevel: AIDifficultyLevel;
  ai1DifficultyLevel: AIDifficultyLevel;
  ai2DifficultyLevel: AIDifficultyLevel;
  winnerId: 'p1' | 'p2' | 'draw';
  p1RoundsWon: number;
  p2RoundsWon: number;
  totalFrames: number;
  skipIntroFrame: number | null;
  skipVictoryPoseFrame?: number | null;
  checkpoints?: ReplayRoundCheckpoint[];
  /** Sparse delta-encoded [frame, p1Bitmask, p2Bitmask] tuples */
  events: Array<[number, number, number]>;
}

export interface SeededRng {
  next: () => number;
  aiNext: () => number;
  fxNext: () => number;
  getState: () => number;
  setState: (state: number) => void;
  reset: () => void;
  readonly seed: number;
}

function stepMulberry32(s: number): [number, number] {
  const nextState = (s + 0x6d2b79f5) >>> 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [nextState, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}

/** Fast deterministic triple-stream Mulberry32 32-bit PRNG (simulation, AI brain, & cosmetic VFX) */
export function createSeededRng(seed: number): SeededRng {
  const initial = seed >>> 0;
  const aiInitial = (initial ^ 0x517cc1b7) >>> 0;
  const fxInitial = (initial ^ 0x9e3779b9) >>> 0;
  let simState = initial;
  let aiState = aiInitial;
  let fxState = fxInitial;
  const next = () => {
    const [n, val] = stepMulberry32(simState);
    simState = n;
    return val;
  };
  const aiNext = () => {
    const [n, val] = stepMulberry32(aiState);
    aiState = n;
    return val;
  };
  const fxNext = () => {
    const [n, val] = stepMulberry32(fxState);
    fxState = n;
    return val;
  };
  return {
    next,
    aiNext,
    fxNext,
    getState: () => simState >>> 0,
    setState: (s: number) => {
      simState = s >>> 0;
    },
    reset: () => {
      simState = initial;
      aiState = aiInitial;
      fxState = fxInitial;
    },
    seed: initial,
  };
}

export function generateMatchSeed(): number {
  return ((Date.now() & 0xfffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

/**
 * Temporarily routes Math.random through a seeded PRNG so legacy calls
 * remain deterministic alongside the isolated simulation stream.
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

// 16-bit InputState bitmask layout
const BIT_LEFT = 1 << 0;
const BIT_RIGHT = 1 << 1;
const BIT_UP = 1 << 2;
const BIT_DOWN = 1 << 3;
const BIT_LIGHT = 1 << 4;
const BIT_HEAVY = 1 << 5;
const BIT_KICK = 1 << 6;
const BIT_GRAPPLE = 1 << 7;
const BIT_SURGE = 1 << 8;
const BIT_SKILL1 = 1 << 9;
const BIT_SKILL2 = 1 << 10;
const BIT_SKILL3 = 1 << 13;
const BIT_ASSIST = 1 << 14;
const BIT_DASH_LEFT = 1 << 11;
const BIT_DASH_RIGHT = 1 << 12;
const BIT_DODGE = 1 << 15;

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
  if (input.skill1Pressed) mask |= BIT_SKILL1;
  if (input.skill2Pressed) mask |= BIT_SKILL2;
  if (input.skill3Pressed) mask |= BIT_SKILL3;
  if (input.assistPressed) mask |= BIT_ASSIST;
  if (input.dodgePressed) mask |= BIT_DODGE;
  if (input.dashDir === -1) mask |= BIT_DASH_LEFT;
  else if (input.dashDir === 1) mask |= BIT_DASH_RIGHT;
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
    skill1Pressed: (mask & BIT_SKILL1) !== 0,
    skill2Pressed: (mask & BIT_SKILL2) !== 0,
    skill3Pressed: (mask & BIT_SKILL3) !== 0,
    assistPressed: (mask & BIT_ASSIST) !== 0,
    dodgePressed: (mask & BIT_DODGE) !== 0,
    dashDir:
      (mask & BIT_DASH_LEFT) !== 0
        ? -1
        : (mask & BIT_DASH_RIGHT) !== 0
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
    skill1Pressed: false,
    skill2Pressed: false,
    skill3Pressed: false,
    assistPressed: false,
    dodgePressed: false,
    dashDir: 0,
  };
}

/** Lightweight sparse recorder storing only input state transitions and round checkpoints */
export class ReplayRecorder {
  public seed: number;
  public frame = 0;
  public skipIntroFrame: number | null = null;
  public skipVictoryPoseFrame: number | null = null;
  private checkpoints: ReplayRoundCheckpoint[] = [];
  private events: Array<[number, number, number]> = [];
  private lastP1Mask = 0;
  private lastP2Mask = 0;
  private frozen = false;

  constructor(seed: number) {
    this.seed = seed;
  }

  reset(nextSeed: number): void {
    this.seed = nextSeed;
    this.frame = 0;
    this.skipIntroFrame = null;
    this.skipVictoryPoseFrame = null;
    this.checkpoints = [];
    this.events = [];
    this.lastP1Mask = 0;
    this.lastP2Mask = 0;
    this.frozen = false;
  }

  markIntroSkipped(): void {
    if (this.frozen) return;
    if (this.skipIntroFrame === null) {
      this.skipIntroFrame = this.frame;
    }
  }

  markVictoryPoseSkipped(): void {
    if (this.frozen) return;
    if (this.skipVictoryPoseFrame === null) {
      this.skipVictoryPoseFrame = this.frame;
    }
  }

  addCheckpoint(cp: ReplayRoundCheckpoint): void {
    if (this.frozen) return;
    this.checkpoints.push({
      tick: cp.tick,
      roundNumber: cp.roundNumber,
      p1RoundsWon: cp.p1RoundsWon,
      p2RoundsWon: cp.p2RoundsWon,
      p1X: Math.round(cp.p1X * 100) / 100,
      p2X: Math.round(cp.p2X * 100) / 100,
      rngState: cp.rngState >>> 0,
    });
  }

  recordFrame(p1: InputState, p2: InputState): void {
    if (this.frozen) return;
    const m1 = encodeInputMask(p1);
    const m2 = encodeInputMask(p2);
    if (m1 !== this.lastP1Mask || m2 !== this.lastP2Mask) {
      this.events.push([this.frame, m1, m2]);
      this.lastP1Mask = m1;
      this.lastP2Mask = m2;
    }
  }

  advanceFrame(): void {
    if (this.frozen) return;
    this.frame += 1;
  }

  freeze(): void {
    this.frozen = true;
  }

  isFrozen(): boolean {
    return this.frozen;
  }

  snapshotCheckpoints(): ReplayRoundCheckpoint[] {
    return this.checkpoints.map((cp) => ({...cp}));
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

const REPLAY_CODE_PREFIX = 'SE1:';
const VALID_MODES = new Set<MatchMode>([
  'versus',
  'local_pvp',
  'ai_vs_ai',
  'training',
  'arcade',
  'survival',
  'eclipse_raid',
]);
const VALID_ARENAS = new Set<ArenaStageId>([
  'sunset',
  'bamboo',
  'forge',
  'pagoda',
  'void_eclipse',
]);
const VALID_STYLES = new Set<ElementStyle>([
  'fire',
  'earth',
  'water',
  'wind',
  'lightning',
  'ice',
  'light',
  'wood',
  'metal',
  'magma',
  'venom',
  'void',
]);
const VALID_ENCHANTS = new Set<WeaponEnchantment>(WEAPON_ENCHANTMENT_LIST);
const VALID_DIFFS = new Set<AIDifficultyLevel>([
  'novice',
  'master',
  'grandmaster',
]);
const VALID_PERKS = new Set<MartialPerkId>(MARTIAL_PERK_LIST);

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  const bin = atob(normalized + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/** Encode a SavedReplay into a compact portable share code (`SE1:...`). */
export function encodeReplayCode(replay: SavedReplay): string {
  // Compact delta-frame payload to keep code shorter
  let prevFrame = 0;
  const deltaEvents: Array<[number, number, number]> = replay.events.map(
    ([f, m1, m2]) => {
      const df = Math.max(0, f - prevFrame);
      prevFrame = f;
      return [df, m1, m2];
    },
  );
  const compactCheckpoints =
    Array.isArray(replay.checkpoints) && replay.checkpoints.length > 0
      ? replay.checkpoints.map((cp) => [
          cp.tick,
          cp.roundNumber,
          cp.p1RoundsWon,
          cp.p2RoundsWon,
          cp.p1X,
          cp.p2X,
          cp.rngState >>> 0,
        ])
      : undefined;
  const compact = {
    v: 1,
    s: replay.seed >>> 0,
    m: replay.mode,
    a: replay.arena,
    p1: replay.p1Style,
    p2: replay.p2Style,
    e1: replay.p1Enchantment,
    e2: replay.p2Enchantment,
    k1: replay.p1Perks,
    k2: replay.p2Perks,
    rw: replay.roundsToWin,
    d: replay.aiDifficultyLevel,
    d1: replay.ai1DifficultyLevel,
    d2: replay.ai2DifficultyLevel,
    w: replay.winnerId,
    r1: replay.p1RoundsWon,
    r2: replay.p2RoundsWon,
    tf: replay.totalFrames,
    si: replay.skipIntroFrame,
    ...(replay.skipVictoryPoseFrame !== undefined &&
    replay.skipVictoryPoseFrame !== null
      ? {sv: replay.skipVictoryPoseFrame}
      : {}),
    ...(compactCheckpoints ? {cp: compactCheckpoints} : {}),
    ev: deltaEvents,
    ...(replay.tournamentRoundLabel ? {tl: replay.tournamentRoundLabel} : {}),
    ...(replay.p1Crew ? {c1: replay.p1Crew} : {}),
    ...(replay.p2Crew ? {c2: replay.p2Crew} : {}),
    ...(replay.crewSubMode ? {cm: replay.crewSubMode} : {}),
    ...(replay.arcadeStage ? {as: replay.arcadeStage} : {}),
    ...(replay.isBoss ? {ib: true} : {}),
    ...(replay.aiDifficulty ? {ad: replay.aiDifficulty} : {}),
    ...(replay.stageHazardsEnabled !== undefined
      ? {sh: replay.stageHazardsEnabled}
      : {}),
    ...(replay.stageShuffleEnabled !== undefined
      ? {ss: replay.stageShuffleEnabled}
      : {}),
    ...(replay.mutator && replay.mutator !== 'standard'
      ? {mu: replay.mutator}
      : {}),
    ...(replay.weatherPreset ? {wp: replay.weatherPreset} : {}),
    ...(replay.raidBossId ? {rb: replay.raidBossId} : {}),
    ...(replay.raidDifficulty ? {rd: replay.raidDifficulty} : {}),
    ...(replay.p1CosmeticsMap ? {cm1: replay.p1CosmeticsMap} : {}),
    ...(replay.p2CosmeticsMap ? {cm2: replay.p2CosmeticsMap} : {}),
  };
  return `${REPLAY_CODE_PREFIX}${toBase64Url(JSON.stringify(compact))}`;
}

export type DecodeReplayResult =
  | {ok: true; replay: SavedReplay}
  | {ok: false; error: string};

/** Safely decode & validate a pasted replay code without throwing. */
export function decodeReplayCode(rawCode: string): DecodeReplayResult {
  try {
    const trimmed = (rawCode ?? '').trim().replace(/\s+/g, '');
    if (!trimmed) {
      return {ok: false, error: 'Please paste a replay code first.'};
    }
    if (!trimmed.startsWith(REPLAY_CODE_PREFIX)) {
      return {
        ok: false,
        error: 'Invalid replay code format (must start with SE1:).',
      };
    }
    if (trimmed.length > 260_000) {
      return {ok: false, error: 'Replay code is too large to import.'};
    }
    const jsonStr = fromBase64Url(trimmed.slice(REPLAY_CODE_PREFIX.length));
    const parsed = JSON.parse(jsonStr) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {ok: false, error: 'Unsupported or corrupted replay version.'};
    }
    const obj = parsed as Record<string, unknown>;
    if (obj.v !== 1) {
      return {ok: false, error: 'Unsupported or corrupted replay version.'};
    }
    if (typeof obj.s !== 'number' || !Number.isFinite(obj.s)) {
      return {ok: false, error: 'Invalid PRNG seed inside replay code.'};
    }
    if (!VALID_MODES.has(obj.m as MatchMode)) {
      return {ok: false, error: 'Unknown match mode inside replay code.'};
    }
    if (!VALID_ARENAS.has(obj.a as ArenaStageId)) {
      return {ok: false, error: 'Unknown stage inside replay code.'};
    }
    if (
      !VALID_STYLES.has(obj.p1 as ElementStyle) ||
      !VALID_STYLES.has(obj.p2 as ElementStyle)
    ) {
      return {ok: false, error: 'Invalid fighter style inside replay code.'};
    }
    if (
      !VALID_ENCHANTS.has(obj.e1 as WeaponEnchantment) ||
      !VALID_ENCHANTS.has(obj.e2 as WeaponEnchantment)
    ) {
      return {ok: false, error: 'Invalid weapon enchantment inside replay code.'};
    }
    if (!Array.isArray(obj.ev) || obj.ev.length > 40_000) {
      return {ok: false, error: 'Corrupted or missing input log.'};
    }
    let accFrame = 0;
    const events: Array<[number, number, number]> = [];
    for (const tuple of obj.ev) {
      if (
        !Array.isArray(tuple) ||
        tuple.length !== 3 ||
        typeof tuple[0] !== 'number' ||
        typeof tuple[1] !== 'number' ||
        typeof tuple[2] !== 'number' ||
        !Number.isFinite(tuple[0]) ||
        !Number.isFinite(tuple[1]) ||
        !Number.isFinite(tuple[2]) ||
        tuple[0] < 0
      ) {
        return {ok: false, error: 'Malformed input event in replay code.'};
      }
      accFrame += Math.floor(tuple[0]);
      events.push([accFrame, tuple[1] >>> 0, tuple[2] >>> 0]);
    }
    const sanitizePerks = (raw: unknown): [MartialPerkId, MartialPerkId] => {
      if (
        Array.isArray(raw) &&
        raw.length === 2 &&
        VALID_PERKS.has(raw[0] as MartialPerkId) &&
        VALID_PERKS.has(raw[1] as MartialPerkId)
      ) {
        return [raw[0] as MartialPerkId, raw[1] as MartialPerkId];
      }
      return ['headhunter', 'energy_siphon'];
    };
    const sanitizeCrew = (
      raw: unknown,
    ): PlayableElementStyle[] | undefined => {
      if (!Array.isArray(raw)) return undefined;
      const list = raw.filter((s): s is PlayableElementStyle =>
        VALID_STYLES.has(s as ElementStyle),
      );
      return list.length === 3 ? list : undefined;
    };
    const sanitizeCheckpoints = (
      raw: unknown,
    ): ReplayRoundCheckpoint[] | undefined => {
      if (!Array.isArray(raw)) return undefined;
      const list: ReplayRoundCheckpoint[] = [];
      for (const item of raw.slice(0, 64)) {
        if (
          Array.isArray(item) &&
          item.length === 7 &&
          item.every((n) => typeof n === 'number' && Number.isFinite(n))
        ) {
          list.push({
            tick: Math.max(0, Math.floor(item[0])),
            roundNumber: Math.max(1, Math.floor(item[1])),
            p1RoundsWon: Math.max(0, Math.floor(item[2])),
            p2RoundsWon: Math.max(0, Math.floor(item[3])),
            p1X: item[4],
            p2X: item[5],
            rngState: item[6] >>> 0,
          });
        }
      }
      return list.length > 0 ? list : undefined;
    };
    const winnerId =
      obj.w === 'p1' || obj.w === 'p2' || obj.w === 'draw' ? obj.w : 'draw';
    const roundsToWin =
      typeof obj.rw === 'number' && obj.rw >= 1 && obj.rw <= 5
        ? Math.floor(obj.rw)
        : 2;
    const totalFrames =
      typeof obj.tf === 'number' && Number.isFinite(obj.tf) && obj.tf >= 0
        ? Math.min(200_000, Math.floor(obj.tf))
        : Math.max(60, accFrame + 60);

    const sanitizeCosmeticsMap = (
      raw: unknown,
    ): Partial<Record<PlayableElementStyle, FighterCosmetics>> | undefined => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return undefined;
      }
      const src = raw as Record<string, unknown>;
      const out: Partial<Record<PlayableElementStyle, FighterCosmetics>> = {};
      let hasAny = false;
      for (const s of PLAYABLE_STYLES) {
        const entry = src[s];
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const eObj = entry as Record<string, unknown>;
        out[s] = {
          trailStyle: sanitizeTrailStyle(eObj.trailStyle),
          nameplateStyle: sanitizeNameplateStyle(eObj.nameplateStyle),
          weaponStyle: sanitizeWeaponVariant(s, eObj.weaponStyle),
        };
        hasAny = true;
      }
      return hasAny ? out : undefined;
    };

    const replay: SavedReplay = {
      id: `imp_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      createdAt: Date.now(),
      seed: obj.s >>> 0,
      mode: obj.m as MatchMode,
      arena: obj.a as ArenaStageId,
      p1Style: obj.p1 as ElementStyle,
      p2Style: obj.p2 as ElementStyle,
      p1CosmeticsMap: sanitizeCosmeticsMap(obj.cm1),
      p2CosmeticsMap: sanitizeCosmeticsMap(obj.cm2),
      p1Enchantment: obj.e1 as WeaponEnchantment,
      p2Enchantment: obj.e2 as WeaponEnchantment,
      p1Perks: sanitizePerks(obj.k1),
      p2Perks: sanitizePerks(obj.k2),
      roundsToWin,
      aiDifficultyLevel: VALID_DIFFS.has(obj.d as AIDifficultyLevel)
        ? (obj.d as AIDifficultyLevel)
        : 'master',
      ai1DifficultyLevel: VALID_DIFFS.has(obj.d1 as AIDifficultyLevel)
        ? (obj.d1 as AIDifficultyLevel)
        : 'master',
      ai2DifficultyLevel: VALID_DIFFS.has(obj.d2 as AIDifficultyLevel)
        ? (obj.d2 as AIDifficultyLevel)
        : 'master',
      winnerId,
      p1RoundsWon:
        typeof obj.r1 === 'number' && obj.r1 >= 0 ? Math.floor(obj.r1) : 0,
      p2RoundsWon:
        typeof obj.r2 === 'number' && obj.r2 >= 0 ? Math.floor(obj.r2) : 0,
      totalFrames,
      skipIntroFrame:
        typeof obj.si === 'number' && obj.si >= 0 ? Math.floor(obj.si) : null,
      skipVictoryPoseFrame:
        typeof obj.sv === 'number' && obj.sv >= 0 ? Math.floor(obj.sv) : null,
      checkpoints: sanitizeCheckpoints(obj.cp),
      events,
      tournamentRoundLabel:
        typeof obj.tl === 'string' ? obj.tl.slice(0, 32) : undefined,
      p1Crew: sanitizeCrew(obj.c1),
      p2Crew: sanitizeCrew(obj.c2),
      crewSubMode:
        obj.cm === 'versus' || obj.cm === 'local_pvp' || obj.cm === 'ai_vs_ai'
          ? obj.cm
          : undefined,
      arcadeStage:
        typeof obj.as === 'number' && obj.as >= 1 && obj.as <= 5
          ? Math.floor(obj.as)
          : undefined,
      isBoss: obj.ib === true ? true : undefined,
      aiDifficulty:
        typeof obj.ad === 'number' && Number.isFinite(obj.ad)
          ? obj.ad
          : undefined,
      stageHazardsEnabled:
        typeof obj.sh === 'boolean' ? obj.sh : undefined,
      stageShuffleEnabled:
        typeof obj.ss === 'boolean' ? obj.ss : undefined,
      mutator: obj.mu ? sanitizeMatchMutator(obj.mu) : undefined,
      weatherPreset:
        typeof obj.wp === 'string' &&
        STAGE_WEATHER_LIST.includes(obj.wp as StageWeatherPreset)
          ? (obj.wp as StageWeatherPreset)
          : undefined,
      raidBossId:
        obj.rb === 'magma_colossus' ||
        obj.rb === 'storm_leviathan' ||
        obj.rb === 'void_archon'
          ? obj.rb
          : undefined,
      raidDifficulty:
        obj.rd === 'normal' || obj.rd === 'heroic' || obj.rd === 'mythic'
          ? obj.rd
          : undefined,
    };
    return {ok: true, replay};
  } catch {
    return {
      ok: false,
      error: 'Could not decode replay code. Please check that it was copied completely.',
    };
  }
}
