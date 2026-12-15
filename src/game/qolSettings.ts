import {useCallback, useSyncExternalStore} from 'react';
import {MARTIAL_PERK_LIST, PLAYABLE_STYLES, WEAPON_ENCHANTMENT_LIST} from './constants';
import {
  sanitizeNameplateStyle,
  sanitizeTrailStyle,
  sanitizeWeaponVariant,
} from './cosmetics';
import {
  ArenaStageId,
  FighterCosmetics,
  MartialPerkId,
  PlayableElementStyle,
  StageWeatherPreset,
  WeaponEnchantment,
} from './types';

export const HAPTICS_STORAGE_KEY = 'shadow_elements_haptics_v1';
export const HIGH_CONTRAST_STORAGE_KEY = 'shadow_elements_high_contrast_v1';
export const LOADOUT_PRESETS_STORAGE_KEY = 'shadow_elements_loadout_presets_v1';

type Listener = () => void;

function isLikelyTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) return true;
    if (window.matchMedia?.('(pointer: coarse)').matches) return true;
  } catch {
    // ignore
  }
  return false;
}

// --- Haptics (Mobile Vibration) ---
const hapticListeners = new Set<Listener>();
function loadHapticsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(HAPTICS_STORAGE_KEY);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // ignore
  }
  return isLikelyTouchDevice();
}
let cachedHaptics = loadHapticsEnabled();
let lastVibrateAt = 0;

export function getHapticsEnabled(): boolean {
  return cachedHaptics;
}

export function setHapticsEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  if (cachedHaptics === next) return;
  cachedHaptics = next;
  try {
    window.localStorage.setItem(HAPTICS_STORAGE_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
  hapticListeners.forEach((fn) => fn());
}

export function useHapticsEnabled(): [boolean, (next: boolean) => void] {
  const enabled = useSyncExternalStore(
    (cb) => {
      hapticListeners.add(cb);
      return () => hapticListeners.delete(cb);
    },
    getHapticsEnabled,
    () => false,
  );
  const update = useCallback((next: boolean) => {
    setHapticsEnabled(next);
  }, []);
  return [enabled, update];
}

export function triggerHaptic(durationMs: number): void {
  if (!cachedHaptics || typeof navigator === 'undefined') return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastVibrateAt < 28) return;
  lastVibrateAt = now;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(Math.max(5, Math.min(60, Math.round(durationMs))));
    }
  } catch {
    // Ignore unsupported or blocked vibration calls
  }
}

// --- High-Contrast Silhouette Outlines (Accessibility) ---
const contrastListeners = new Set<Listener>();
function loadHighContrastOutlines(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(HIGH_CONTRAST_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
let cachedHighContrast = loadHighContrastOutlines();

export function getHighContrastOutlines(): boolean {
  return cachedHighContrast;
}

export function setHighContrastOutlines(enabled: boolean): void {
  const next = Boolean(enabled);
  if (cachedHighContrast === next) return;
  cachedHighContrast = next;
  try {
    window.localStorage.setItem(HIGH_CONTRAST_STORAGE_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
  contrastListeners.forEach((fn) => fn());
}

export function useHighContrastOutlines(): [boolean, (next: boolean) => void] {
  const enabled = useSyncExternalStore(
    (cb) => {
      contrastListeners.add(cb);
      return () => contrastListeners.delete(cb);
    },
    getHighContrastOutlines,
    () => false,
  );
  const update = useCallback((next: boolean) => {
    setHighContrastOutlines(next);
  }, []);
  return [enabled, update];
}

// --- Saved Fighter Loadout Presets (3 Slots per Fighter) ---
export type LoadoutSlotIndex = 0 | 1 | 2;

export interface FighterLoadoutPreset {
  enchantment: WeaponEnchantment;
  perks: [MartialPerkId, MartialPerkId];
  cosmetics: FighterCosmetics;
}

export interface FighterPresetStore {
  activeSlotByFighter: Partial<Record<PlayableElementStyle, LoadoutSlotIndex>>;
  slotsByFighter: Partial<
    Record<PlayableElementStyle, [FighterLoadoutPreset | null, FighterLoadoutPreset | null, FighterLoadoutPreset | null]>
  >;
}

const EMPTY_PRESET_STORE: FighterPresetStore = {
  activeSlotByFighter: {},
  slotsByFighter: {},
};

const VALID_ENCHANTS = new Set<string>(WEAPON_ENCHANTMENT_LIST);
const VALID_PERKS = new Set<string>(MARTIAL_PERK_LIST);

function sanitizePreset(
  raw: unknown,
  style: PlayableElementStyle,
): FighterLoadoutPreset | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const enchantment =
    typeof obj.enchantment === 'string' && VALID_ENCHANTS.has(obj.enchantment)
      ? (obj.enchantment as WeaponEnchantment)
      : 'lifesteal';
  const rawPerks = Array.isArray(obj.perks) ? obj.perks : [];
  const p0: MartialPerkId =
    typeof rawPerks[0] === 'string' && VALID_PERKS.has(rawPerks[0])
      ? (rawPerks[0] as MartialPerkId)
      : 'headhunter';
  const p1: MartialPerkId =
    typeof rawPerks[1] === 'string' &&
    VALID_PERKS.has(rawPerks[1]) &&
    rawPerks[1] !== p0
      ? (rawPerks[1] as MartialPerkId)
      : p0 === 'iron_grip'
        ? 'acrobat'
        : 'iron_grip';
  const rawCos =
    obj.cosmetics &&
    typeof obj.cosmetics === 'object' &&
    !Array.isArray(obj.cosmetics)
      ? (obj.cosmetics as Record<string, unknown>)
      : {};
  const cosmetics: FighterCosmetics = {
    trailStyle: sanitizeTrailStyle(rawCos.trailStyle),
    nameplateStyle: sanitizeNameplateStyle(rawCos.nameplateStyle),
    weaponStyle: sanitizeWeaponVariant(style, rawCos.weaponStyle),
  };
  return {
    enchantment,
    perks: [p0, p1],
    cosmetics,
  };
}

export function loadFighterPresetStore(): FighterPresetStore {
  if (typeof window === 'undefined') return EMPTY_PRESET_STORE;
  try {
    const raw = window.localStorage.getItem(LOADOUT_PRESETS_STORAGE_KEY);
    if (!raw) return {activeSlotByFighter: {}, slotsByFighter: {}};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {activeSlotByFighter: {}, slotsByFighter: {}};
    }
    const parsedObj = parsed as Record<string, unknown>;
    const activeSlotByFighter: FighterPresetStore['activeSlotByFighter'] = {};
    const slotsByFighter: FighterPresetStore['slotsByFighter'] = {};
    const rawActive =
      parsedObj.activeSlotByFighter &&
      typeof parsedObj.activeSlotByFighter === 'object' &&
      !Array.isArray(parsedObj.activeSlotByFighter)
        ? (parsedObj.activeSlotByFighter as Record<string, unknown>)
        : {};
    const rawSlots =
      parsedObj.slotsByFighter &&
      typeof parsedObj.slotsByFighter === 'object' &&
      !Array.isArray(parsedObj.slotsByFighter)
        ? (parsedObj.slotsByFighter as Record<string, unknown>)
        : {};
    for (const s of PLAYABLE_STYLES) {
      const a = rawActive[s];
      if (a === 0 || a === 1 || a === 2) {
        activeSlotByFighter[s] = a;
      }
      const arr = rawSlots[s];
      if (Array.isArray(arr)) {
        slotsByFighter[s] = [
          sanitizePreset(arr[0], s),
          sanitizePreset(arr[1], s),
          sanitizePreset(arr[2], s),
        ];
      }
    }
    return {activeSlotByFighter, slotsByFighter};
  } catch {
    return {activeSlotByFighter: {}, slotsByFighter: {}};
  }
}

export function saveFighterPresetStore(store: FighterPresetStore): void {
  try {
    window.localStorage.setItem(
      LOADOUT_PRESETS_STORAGE_KEY,
      JSON.stringify(store),
    );
  } catch {
    // ignore storage errors
  }
}

// --- Favorite Fighters Roster (Max 3) ---
export const FAVORITE_FIGHTERS_STORAGE_KEY = 'shadow_elements_favorites_v1';
export const MAX_FAVORITE_FIGHTERS = 3;
const VALID_PLAYABLE_STYLE_SET = new Set<string>(PLAYABLE_STYLES);
const favoriteListeners = new Set<Listener>();

function sanitizeFavoriteFighters(raw: unknown): PlayableElementStyle[] {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as {fighters?: unknown}).fighters)
      ? (raw as {fighters: unknown[]}).fighters
      : [];
  const out: PlayableElementStyle[] = [];
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (
      typeof item === 'string' &&
      VALID_PLAYABLE_STYLE_SET.has(item) &&
      !out.includes(item as PlayableElementStyle)
    ) {
      out.push(item as PlayableElementStyle);
      if (out.length >= MAX_FAVORITE_FIGHTERS) break;
    }
  }
  return out;
}

function loadFavoriteFighters(): PlayableElementStyle[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FAVORITE_FIGHTERS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeFavoriteFighters(JSON.parse(raw));
  } catch {
    return [];
  }
}

let cachedFavorites: PlayableElementStyle[] = loadFavoriteFighters();

export function getFavoriteFighters(): PlayableElementStyle[] {
  return cachedFavorites;
}

export function toggleFavoriteFighter(style: PlayableElementStyle): {
  favorites: PlayableElementStyle[];
  added: boolean;
  atLimit: boolean;
} {
  const exists = cachedFavorites.includes(style);
  if (!exists && cachedFavorites.length >= MAX_FAVORITE_FIGHTERS) {
    return {favorites: cachedFavorites, added: false, atLimit: true};
  }
  const next = exists
    ? cachedFavorites.filter((s) => s !== style)
    : [...cachedFavorites, style];
  cachedFavorites = next;
  try {
    window.localStorage.setItem(
      FAVORITE_FIGHTERS_STORAGE_KEY,
      JSON.stringify({fighters: next}),
    );
  } catch {
    // ignore storage errors
  }
  favoriteListeners.forEach((fn) => fn());
  return {favorites: next, added: !exists, atLimit: false};
}

export function useFavoriteFighters(): PlayableElementStyle[] {
  return useSyncExternalStore(
    (cb) => {
      favoriteListeners.add(cb);
      return () => favoriteListeners.delete(cb);
    },
    getFavoriteFighters,
    () => [],
  );
}

export function pickRandomFavoriteFighter(): {
  style: PlayableElementStyle;
  usedFavorites: boolean;
} {
  if (cachedFavorites.length > 0) {
    const picked =
      cachedFavorites[Math.floor(Math.random() * cachedFavorites.length)] ??
      cachedFavorites[0];
    return {style: picked, usedFavorites: true};
  }
  const fallback =
    PLAYABLE_STYLES[Math.floor(Math.random() * PLAYABLE_STYLES.length)] ??
    'fire';
  return {style: fallback, usedFavorites: false};
}

// --- Colorblind-Safe Elemental Contrast Mode ---
export const COLORBLIND_ASSIST_STORAGE_KEY =
  'shadow_elements_colorblind_assist_v1';
const colorblindListeners = new Set<Listener>();

function loadColorblindAssist(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(COLORBLIND_ASSIST_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

let cachedColorblindAssist = loadColorblindAssist();

export function getColorblindAssist(): boolean {
  return cachedColorblindAssist;
}

export function setColorblindAssist(enabled: boolean): void {
  const next = Boolean(enabled);
  if (cachedColorblindAssist === next) return;
  cachedColorblindAssist = next;
  try {
    window.localStorage.setItem(
      COLORBLIND_ASSIST_STORAGE_KEY,
      next ? '1' : '0',
    );
  } catch {
    // ignore
  }
  colorblindListeners.forEach((fn) => fn());
}

export function useColorblindAssist(): [boolean, (next: boolean) => void] {
  const enabled = useSyncExternalStore(
    (cb) => {
      colorblindListeners.add(cb);
      return () => colorblindListeners.delete(cb);
    },
    getColorblindAssist,
    () => false,
  );
  const update = useCallback((next: boolean) => {
    setColorblindAssist(next);
  }, []);
  return [enabled, update];
}

// --- Hit-Spark & Damage Popup Size Toggle ---
export type HitPopupSize = 'off' | 'compact' | 'large';
export const HIT_POPUP_SIZE_STORAGE_KEY = 'shadow_elements_hit_popup_size_v1';
const hitPopupSizeListeners = new Set<Listener>();

function sanitizeHitPopupSize(raw: string | null): HitPopupSize {
  if (raw === 'off' || raw === 'compact' || raw === 'large') return raw;
  return 'compact';
}

function loadHitPopupSize(): HitPopupSize {
  if (typeof window === 'undefined') return 'compact';
  try {
    return sanitizeHitPopupSize(
      window.localStorage.getItem(HIT_POPUP_SIZE_STORAGE_KEY),
    );
  } catch {
    return 'compact';
  }
}

let cachedHitPopupSize: HitPopupSize = loadHitPopupSize();

export function getHitPopupSize(): HitPopupSize {
  return cachedHitPopupSize;
}

export function setHitPopupSize(size: HitPopupSize): void {
  const next = sanitizeHitPopupSize(size);
  if (cachedHitPopupSize === next) return;
  cachedHitPopupSize = next;
  try {
    window.localStorage.setItem(HIT_POPUP_SIZE_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  hitPopupSizeListeners.forEach((fn) => fn());
}

export function useHitPopupSize(): [HitPopupSize, (next: HitPopupSize) => void] {
  const size = useSyncExternalStore(
    (cb) => {
      hitPopupSizeListeners.add(cb);
      return () => hitPopupSizeListeners.delete(cb);
    },
    getHitPopupSize,
    () => 'compact' as HitPopupSize,
  );
  const update = useCallback((next: HitPopupSize) => {
    setHitPopupSize(next);
  }, []);
  return [size, update];
}

// --- Touch Input Style ('thumb_slide' vs 'press_only', Mobile & Tablet Only) ---
export type TouchInputStyle = 'thumb_slide' | 'press_only';
export const TOUCH_INPUT_STYLE_STORAGE_KEY =
  'shadow_elements_touch_input_style_v1';
const touchInputStyleListeners = new Set<Listener>();

function sanitizeTouchInputStyle(raw: string | null): TouchInputStyle {
  return raw === 'press_only' ? 'press_only' : 'thumb_slide';
}

function loadTouchInputStyle(): TouchInputStyle {
  if (typeof window === 'undefined') return 'thumb_slide';
  try {
    return sanitizeTouchInputStyle(
      window.localStorage.getItem(TOUCH_INPUT_STYLE_STORAGE_KEY),
    );
  } catch {
    return 'thumb_slide';
  }
}

let cachedTouchInputStyle: TouchInputStyle = loadTouchInputStyle();

export function getTouchInputStyle(): TouchInputStyle {
  return cachedTouchInputStyle;
}

export function setTouchInputStyle(style: TouchInputStyle): void {
  const next = sanitizeTouchInputStyle(style);
  if (cachedTouchInputStyle === next) return;
  cachedTouchInputStyle = next;
  try {
    window.localStorage.setItem(TOUCH_INPUT_STYLE_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  touchInputStyleListeners.forEach((fn) => fn());
}

export function useTouchInputStyle(): [
  TouchInputStyle,
  (next: TouchInputStyle) => void,
] {
  const style = useSyncExternalStore(
    (cb) => {
      touchInputStyleListeners.add(cb);
      return () => touchInputStyleListeners.delete(cb);
    },
    getTouchInputStyle,
    () => 'thumb_slide' as TouchInputStyle,
  );
  const update = useCallback((next: TouchInputStyle) => {
    setTouchInputStyle(next);
  }, []);
  return [style, update];
}

// --- Negative Edge (Release-to-Trigger Attack/Skill Input) ---
export const NEGATIVE_EDGE_STORAGE_KEY = 'shadow_elements_negative_edge_v1';
const negativeEdgeListeners = new Set<Listener>();

function loadNegativeEdgeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(NEGATIVE_EDGE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

let cachedNegativeEdge = loadNegativeEdgeEnabled();

export function getNegativeEdgeEnabled(): boolean {
  return cachedNegativeEdge;
}

export function setNegativeEdgeEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  if (cachedNegativeEdge === next) return;
  cachedNegativeEdge = next;
  try {
    window.localStorage.setItem(NEGATIVE_EDGE_STORAGE_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
  negativeEdgeListeners.forEach((fn) => fn());
}

export function useNegativeEdgeEnabled(): [boolean, (next: boolean) => void] {
  const enabled = useSyncExternalStore(
    (cb) => {
      negativeEdgeListeners.add(cb);
      return () => negativeEdgeListeners.delete(cb);
    },
    getNegativeEdgeEnabled,
    () => false,
  );
  const update = useCallback((next: boolean) => {
    setNegativeEdgeEnabled(next);
  }, []);
  return [enabled, update];
}

// --- Fighter & Projectile Rim-Light Contrast (0% - 100%, Default 35%) ---
export const RIM_LIGHT_CONTRAST_STORAGE_KEY =
  'shadow_elements_rim_light_contrast_v1';
const rimLightContrastListeners = new Set<Listener>();

function clampRimLightContrast(raw: number): number {
  if (!Number.isFinite(raw)) return 35;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

function loadRimLightContrast(): number {
  if (typeof window === 'undefined') return 35;
  try {
    const raw = window.localStorage.getItem(RIM_LIGHT_CONTRAST_STORAGE_KEY);
    if (raw === null) return 35;
    return clampRimLightContrast(Number(raw));
  } catch {
    return 35;
  }
}

let cachedRimLightContrast = loadRimLightContrast();

export function getRimLightContrast(): number {
  return cachedRimLightContrast;
}

export function setRimLightContrast(pct: number): void {
  const next = clampRimLightContrast(pct);
  if (cachedRimLightContrast === next) return;
  cachedRimLightContrast = next;
  try {
    window.localStorage.setItem(RIM_LIGHT_CONTRAST_STORAGE_KEY, String(next));
  } catch {
    // ignore
  }
  rimLightContrastListeners.forEach((fn) => fn());
}

export function useRimLightContrast(): [number, (next: number) => void] {
  const pct = useSyncExternalStore(
    (cb) => {
      rimLightContrastListeners.add(cb);
      return () => rimLightContrastListeners.delete(cb);
    },
    getRimLightContrast,
    () => 35,
  );
  const update = useCallback((next: number) => {
    setRimLightContrast(next);
  }, []);
  return [pct, update];
}

// --- Matchup Cheat-Sheet Micro-Card Toggle (Default ON) ---
export const MATCHUP_TIPS_STORAGE_KEY = 'shadow_elements_matchup_tips_v1';
const matchupTipsListeners = new Set<Listener>();

function loadMatchupTipsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(MATCHUP_TIPS_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

let cachedMatchupTips = loadMatchupTipsEnabled();

export function getMatchupTipsEnabled(): boolean {
  return cachedMatchupTips;
}

export function setMatchupTipsEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  if (cachedMatchupTips === next) return;
  cachedMatchupTips = next;
  try {
    window.localStorage.setItem(MATCHUP_TIPS_STORAGE_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
  matchupTipsListeners.forEach((fn) => fn());
}

export function useMatchupTipsEnabled(): [boolean, (next: boolean) => void] {
  const enabled = useSyncExternalStore(
    (cb) => {
      matchupTipsListeners.add(cb);
      return () => matchupTipsListeners.delete(cb);
    },
    getMatchupTipsEnabled,
    () => true,
  );
  const update = useCallback((next: boolean) => {
    setMatchupTipsEnabled(next);
  }, []);
  return [enabled, update];
}

// --- Frame Rate Cap Switch ('uncapped' Max Hz vs '60fps' Battery Saver) ---
export type FrameRateCapMode = 'uncapped' | '60fps';
export const FRAME_RATE_CAP_STORAGE_KEY = 'shadow_elements_frame_rate_cap_v1';
const frameRateCapListeners = new Set<Listener>();

function sanitizeFrameRateCap(raw: string | null): FrameRateCapMode {
  return raw === '60fps' ? '60fps' : 'uncapped';
}

function loadFrameRateCapMode(): FrameRateCapMode {
  if (typeof window === 'undefined') return 'uncapped';
  try {
    return sanitizeFrameRateCap(
      window.localStorage.getItem(FRAME_RATE_CAP_STORAGE_KEY),
    );
  } catch {
    return 'uncapped';
  }
}

let cachedFrameRateCap: FrameRateCapMode = loadFrameRateCapMode();

export function getFrameRateCapMode(): FrameRateCapMode {
  return cachedFrameRateCap;
}

export function setFrameRateCapMode(mode: FrameRateCapMode): void {
  const next = sanitizeFrameRateCap(mode);
  if (cachedFrameRateCap === next) return;
  cachedFrameRateCap = next;
  try {
    window.localStorage.setItem(FRAME_RATE_CAP_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  frameRateCapListeners.forEach((fn) => fn());
}

export function useFrameRateCapMode(): [
  FrameRateCapMode,
  (next: FrameRateCapMode) => void,
] {
  const mode = useSyncExternalStore(
    (cb) => {
      frameRateCapListeners.add(cb);
      return () => frameRateCapListeners.delete(cb);
    },
    getFrameRateCapMode,
    () => 'uncapped' as FrameRateCapMode,
  );
  const update = useCallback((next: FrameRateCapMode) => {
    setFrameRateCapMode(next);
  }, []);
  return [mode, update];
}

// --- Stage & Lighting Auto-Shuffle (Every Match, Default OFF) ---
export const STAGE_SHUFFLE_STORAGE_KEY = 'shadow_elements_stage_shuffle_v1';
const stageShuffleListeners = new Set<Listener>();

function loadStageShuffleEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STAGE_SHUFFLE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

let cachedStageShuffle = loadStageShuffleEnabled();

export function getStageShuffleEnabled(): boolean {
  return cachedStageShuffle;
}

export function setStageShuffleEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  if (cachedStageShuffle === next) return;
  cachedStageShuffle = next;
  try {
    window.localStorage.setItem(STAGE_SHUFFLE_STORAGE_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
  stageShuffleListeners.forEach((fn) => fn());
}

export function useStageShuffleEnabled(): [boolean, (next: boolean) => void] {
  const enabled = useSyncExternalStore(
    (cb) => {
      stageShuffleListeners.add(cb);
      return () => stageShuffleListeners.delete(cb);
    },
    getStageShuffleEnabled,
    () => false,
  );
  const update = useCallback((next: boolean) => {
    setStageShuffleEnabled(next);
  }, []);
  return [enabled, update];
}

const SHUFFLED_STAGE_ORDER: readonly ArenaStageId[] = [
  'sunset',
  'bamboo',
  'forge',
  'pagoda',
  'void_eclipse',
];
const SHUFFLED_WEATHER_CYCLE: readonly StageWeatherPreset[] = [
  'dawn',
  'sunset',
  'night',
  'eclipse',
];

export function advanceShuffledArenaAndWeather(
  curArena: ArenaStageId,
  curWeather: StageWeatherPreset,
): {arena: ArenaStageId; weatherPreset: StageWeatherPreset} {
  const curAIdx = SHUFFLED_STAGE_ORDER.indexOf(curArena);
  const curWIdx = SHUFFLED_WEATHER_CYCLE.indexOf(curWeather);
  return {
    arena:
      SHUFFLED_STAGE_ORDER[(curAIdx + 1) % SHUFFLED_STAGE_ORDER.length] ??
      'sunset',
    weatherPreset:
      SHUFFLED_WEATHER_CYCLE[(curWIdx + 1) % SHUFFLED_WEATHER_CYCLE.length] ??
      'sunset',
  };
}

// --- Matchup Cheat-Sheet Micro-Card Tactical Tips (11 Fighters + Sovereign Kurai + 3 Raid Titans) ---
export interface MatchupTipEntry {
  title: string;
  debuff: string;
  counter: string;
}

export const MATCHUP_TIPS_BY_STYLE: Record<PlayableElementStyle | 'void', MatchupTipEntry> = {
  fire: {
    title: 'Kazan · Flame',
    debuff: 'Ignite Burn (DoT)',
    counter: 'Bait his Ember Counter stance before swinging; sweep or throw his recovery.',
  },
  earth: {
    title: 'Tetsu · Earth',
    debuff: 'Cracked Guard (+Heavy & Poise Break)',
    counter: 'Zone with ranged Throws during Stone Skin armor and low-sweep his slow windups.',
  },
  water: {
    title: 'Kaito · Water',
    debuff: 'Soaked (+Surge Gain / +Shock Dmg)',
    counter: 'Dash out of Tidal Mist slows and interrupt his ranged needle zoning with DODGE.',
  },
  wind: {
    title: 'Hayate · Wind',
    debuff: 'Gale Lift (Extended Air Juggles)',
    counter: 'Hold Auto-Guard against rushdowns and anti-air his Gale Vault dive kicks.',
  },
  lightning: {
    title: 'Raiden · Lightning',
    debuff: 'Static Shock (2nd-Hit Stun Jolt)',
    counter: 'Shadow-Step DODGE his Sky Drop & lightning pillars, then punish close.',
  },
  ice: {
    title: 'Yuki · Ice',
    debuff: 'Glacial Chill (-22% Speed & Startup)',
    counter: 'Do not strike blindly into Glacial Mirror parry; use Throw or Wait out the barrier.',
  },
  light: {
    title: 'Sora · Light',
    debuff: 'Solar Dazzle (-22% Outgoing Dmg)',
    counter: 'Crouch-duck high Solar Beams and rush inside his spear tipper sweetspot.',
  },
  wood: {
    title: 'Ren · Wood',
    debuff: 'Briar Entangle (Recoil on Dash/Jump)',
    counter: 'Stay grounded through thorny snare ticks and break his mid-range poke spacing.',
  },
  metal: {
    title: 'Jin · Metal',
    debuff: 'Rending Bleed (DoT)',
    counter: 'Respect his 3-hit Razor Rush frame trap; counter-attack after his 3rd slash whiffs.',
  },
  magma: {
    title: 'Goro · Magma',
    debuff: 'Meltdown (+25% Incoming Dmg)',
    counter: 'Watch floor Volcano Geysers and punish his heavy Eruption recovery frames.',
  },
  venom: {
    title: 'Mei · Venom',
    debuff: 'Toxic Venom (Stacking DoT)',
    counter: 'Shadow-Step through twin Venom Fangs and pressure her before DoT stacks build.',
  },
  void: {
    title: 'Sovereign Kurai · Eclipse Boss',
    debuff: 'Eclipse Void Siphon (Drains Surge)',
    counter: 'Read his Stance color (Flame/Frost/Storm), DODGE Phase-2 Void Portals, punish openings.',
  },
};

export const MATCHUP_TIPS_BY_RAID_BOSS: Record<
  'magma_colossus' | 'storm_leviathan' | 'void_archon',
  MatchupTipEntry
> = {
  magma_colossus: {
    title: 'Magma Colossus · Raid Titan',
    debuff: 'Meltdown & Armor Shield',
    counter: 'Shatter his Armor Shield with Heavy & Combo Skills, and jump over Magma Geysers.',
  },
  storm_leviathan: {
    title: 'Storm Leviathan · Raid Titan',
    debuff: 'Static Shock & Armor Shield',
    counter: 'DODGE sky-to-ground Lightning Pillars and punish immediately during 3s Shield Shatter.',
  },
  void_archon: {
    title: 'Void Archon · Raid Titan',
    debuff: 'Void Siphon & Phase-2 Portals',
    counter: 'Track Void Stance shifts, dodge Astral Crescents, and unleash SURGE after Armor breaks.',
  },
};

export function getMatchupTip(
  style: PlayableElementStyle | 'void',
  raidBossId?: 'magma_colossus' | 'storm_leviathan' | 'void_archon' | null,
): MatchupTipEntry {
  if (raidBossId && MATCHUP_TIPS_BY_RAID_BOSS[raidBossId]) {
    return MATCHUP_TIPS_BY_RAID_BOSS[raidBossId];
  }
  return MATCHUP_TIPS_BY_STYLE[style] ?? MATCHUP_TIPS_BY_STYLE.fire;
}

