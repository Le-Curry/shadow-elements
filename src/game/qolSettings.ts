import {useCallback, useSyncExternalStore} from 'react';
import {
  FighterCosmetics,
  MartialPerkId,
  PlayableElementStyle,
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

const VALID_ENCHANTS = new Set<string>(['lifesteal', 'overcharge', 'iron_will']);

function sanitizePreset(raw: unknown): FighterLoadoutPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const enchantment =
    typeof obj.enchantment === 'string' && VALID_ENCHANTS.has(obj.enchantment)
      ? (obj.enchantment as WeaponEnchantment)
      : 'lifesteal';
  const rawPerks = Array.isArray(obj.perks) ? obj.perks : [];
  const validPerks = new Set<string>([
    'shockwave_guard',
    'headhunter',
    'iron_grip',
    'acrobat',
    'energy_siphon',
    'second_wind',
  ]);
  const p0: MartialPerkId =
    typeof rawPerks[0] === 'string' && validPerks.has(rawPerks[0])
      ? (rawPerks[0] as MartialPerkId)
      : 'headhunter';
  const p1: MartialPerkId =
    typeof rawPerks[1] === 'string' &&
    validPerks.has(rawPerks[1]) &&
    rawPerks[1] !== p0
      ? (rawPerks[1] as MartialPerkId)
      : p0 === 'iron_grip'
        ? 'acrobat'
        : 'iron_grip';
  const rawCos =
    obj.cosmetics && typeof obj.cosmetics === 'object'
      ? (obj.cosmetics as Record<string, unknown>)
      : {};
  const validTrails = new Set(['default', 'solar_gold', 'shadow_ink', 'prismatic']);
  const validNameplates = new Set(['default', 'adept', 'master', 'grandmaster']);
  const cosmetics: FighterCosmetics = {
    trailStyle:
      typeof rawCos.trailStyle === 'string' && validTrails.has(rawCos.trailStyle)
        ? (rawCos.trailStyle as FighterCosmetics['trailStyle'])
        : 'default',
    nameplateStyle:
      typeof rawCos.nameplateStyle === 'string' &&
      validNameplates.has(rawCos.nameplateStyle)
        ? (rawCos.nameplateStyle as FighterCosmetics['nameplateStyle'])
        : 'default',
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
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return {activeSlotByFighter: {}, slotsByFighter: {}};
    }
    const activeSlotByFighter: FighterPresetStore['activeSlotByFighter'] = {};
    const slotsByFighter: FighterPresetStore['slotsByFighter'] = {};
    const rawActive =
      parsed.activeSlotByFighter && typeof parsed.activeSlotByFighter === 'object'
        ? (parsed.activeSlotByFighter as Record<string, unknown>)
        : {};
    const rawSlots =
      parsed.slotsByFighter && typeof parsed.slotsByFighter === 'object'
        ? (parsed.slotsByFighter as Record<string, unknown>)
        : {};
    const styles: PlayableElementStyle[] = [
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
    ];
    for (const s of styles) {
      const a = rawActive[s];
      if (a === 0 || a === 1 || a === 2) {
        activeSlotByFighter[s] = a;
      }
      const arr = rawSlots[s];
      if (Array.isArray(arr)) {
        slotsByFighter[s] = [
          sanitizePreset(arr[0]),
          sanitizePreset(arr[1]),
          sanitizePreset(arr[2]),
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
