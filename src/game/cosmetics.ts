import {
  ElementStyle,
  FighterCosmetics,
  NameplateStyleId,
  PlayableElementStyle,
  PlayerStats,
  TrailStyleId,
} from './types';
import {FIGHTER_SPECS} from './constants';

const COSMETICS_STORAGE_KEY = 'shadow_elements_cosmetics_v1';

export type EquippedCosmeticsMap = Partial<
  Record<PlayableElementStyle, FighterCosmetics>
>;

export const DEFAULT_FIGHTER_COSMETICS: FighterCosmetics = {
  trailStyle: 'default',
  nameplateStyle: 'default',
};

export interface TrailStyleSpec {
  id: TrailStyleId;
  name: string;
  shortName: string;
  swatch: string;
  unlockHint: string;
  checkUnlocked: (stats: PlayerStats, trialStars: number) => boolean;
}

export const TRAIL_STYLE_SPECS: TrailStyleSpec[] = [
  {
    id: 'default',
    name: 'Default Element',
    shortName: 'Element',
    swatch: '#fbbf24',
    unlockHint: 'Unlocked by default',
    checkUnlocked: () => true,
  },
  {
    id: 'solar_gold',
    name: 'Solar Gold',
    shortName: 'Solar Gold',
    swatch: '#fde047',
    unlockHint: 'Unlocked by default',
    checkUnlocked: () => true,
  },
  {
    id: 'shadow_ink',
    name: 'Shadow Ink',
    shortName: 'Shadow Ink',
    swatch: '#475569',
    unlockHint: 'Unlocked by default',
    checkUnlocked: () => true,
  },
  {
    id: 'prismatic',
    name: 'Prismatic Edge',
    shortName: 'Prismatic',
    swatch: '#e879f9',
    unlockHint: 'Unlocked by default',
    checkUnlocked: () => true,
  },
];

export interface NameplateStyleSpec {
  id: NameplateStyleId;
  name: string;
  shortName: string;
  swatch: string;
  borderClass: string;
}

export const NAMEPLATE_STYLE_SPECS: NameplateStyleSpec[] = [
  {
    id: 'default',
    name: 'Standard',
    shortName: 'Standard',
    swatch: '#94a3b8',
    borderClass: '',
  },
  {
    id: 'adept',
    name: 'Adept Jade',
    shortName: 'Jade',
    swatch: '#34d399',
    borderClass: 'ring-1 ring-emerald-400/50 border-emerald-300/70',
  },
  {
    id: 'master',
    name: 'Master Gold',
    shortName: 'Gold',
    swatch: '#fbbf24',
    borderClass:
      'ring-1 ring-amber-300/75 border-amber-300/80 shadow-[0_0_10px_rgba(251,191,36,0.28)]',
  },
  {
    id: 'grandmaster',
    name: 'Grandmaster Void',
    shortName: 'Violet',
    swatch: '#f0abfc',
    borderClass:
      'ring-1 ring-fuchsia-300/80 border-amber-200/85 shadow-[0_0_14px_rgba(232,121,249,0.34)]',
  },
];

export function isTrailStyleUnlocked(
  id: TrailStyleId,
  _stats?: PlayerStats,
  _trialStars?: number,
  _inTraining?: boolean,
): boolean {
  return TRAIL_STYLE_SPECS.some((s) => s.id === id);
}

export function getTrailStyleSpec(id: TrailStyleId): TrailStyleSpec {
  return TRAIL_STYLE_SPECS.find((s) => s.id === id) ?? TRAIL_STYLE_SPECS[0];
}

export function getNameplateStyleSpec(
  id?: NameplateStyleId,
): NameplateStyleSpec {
  return (
    NAMEPLATE_STYLE_SPECS.find((s) => s.id === id) ?? NAMEPLATE_STYLE_SPECS[0]
  );
}

const VALID_TRAILS = new Set<TrailStyleId>([
  'default',
  'solar_gold',
  'shadow_ink',
  'prismatic',
]);
const VALID_NAMEPLATES = new Set<NameplateStyleId>([
  'default',
  'adept',
  'master',
  'grandmaster',
]);
const VALID_STYLES: PlayableElementStyle[] = [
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

export function sanitizeTrailStyle(raw: unknown): TrailStyleId {
  return typeof raw === 'string' && VALID_TRAILS.has(raw as TrailStyleId)
    ? (raw as TrailStyleId)
    : 'default';
}

export function sanitizeNameplateStyle(raw: unknown): NameplateStyleId {
  return typeof raw === 'string' &&
    VALID_NAMEPLATES.has(raw as NameplateStyleId)
    ? (raw as NameplateStyleId)
    : 'default';
}

export function loadEquippedCosmetics(): EquippedCosmeticsMap {
  try {
    const raw = window.localStorage.getItem(COSMETICS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: EquippedCosmeticsMap = {};
    for (const style of VALID_STYLES) {
      const entry = parsed[style] as
        | {trailStyle?: string; nameplateStyle?: string}
        | undefined;
      if (!entry || typeof entry !== 'object') continue;
      out[style] = {
        trailStyle: sanitizeTrailStyle(entry.trailStyle),
        nameplateStyle: sanitizeNameplateStyle(entry.nameplateStyle),
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function saveEquippedCosmetics(map: EquippedCosmeticsMap): void {
  try {
    const clean: EquippedCosmeticsMap = {};
    for (const style of VALID_STYLES) {
      const entry = map[style];
      if (!entry) continue;
      clean[style] = {
        trailStyle: sanitizeTrailStyle(entry.trailStyle),
        nameplateStyle: sanitizeNameplateStyle(entry.nameplateStyle),
      };
    }
    window.localStorage.setItem(COSMETICS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage errors (private browsing / quota exceeded)
  }
}

export function getFighterCosmetics(
  map: EquippedCosmeticsMap | undefined,
  style: PlayableElementStyle,
  _stats?: PlayerStats,
  _trialStars = 0,
  _allowPreview = false,
): FighterCosmetics {
  const raw = map?.[style] ?? DEFAULT_FIGHTER_COSMETICS;
  return {
    trailStyle: sanitizeTrailStyle(raw.trailStyle),
    nameplateStyle: sanitizeNameplateStyle(raw.nameplateStyle),
  };
}

const PRISMATIC_RING = [
  '#f43f5e',
  '#fb923c',
  '#facc15',
  '#34d399',
  '#38bdf8',
  '#a78bfa',
  '#f472b6',
];

export function getTrailPalette(
  style: ElementStyle,
  trailStyle: TrailStyleId | undefined,
  elapsed: number,
): {primary: string; secondary: string; core: string; isInk: boolean} {
  const base = FIGHTER_SPECS[style];
  if (!trailStyle || trailStyle === 'default') {
    return {
      primary: base.accentPrimary,
      secondary: base.accentSecondary,
      core: '#fffbeb',
      isInk: false,
    };
  }
  if (trailStyle === 'solar_gold') {
    return {
      primary: '#f59e0b',
      secondary: '#fde047',
      core: '#ffffff',
      isInk: false,
    };
  }
  if (trailStyle === 'shadow_ink') {
    return {
      primary: '#09090b',
      secondary: '#64748b',
      core: '#e2e8f0',
      isInk: true,
    };
  }
  if (trailStyle === 'prismatic') {
    const safeElapsed = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
    const len = PRISMATIC_RING.length;
    const idx = ((Math.floor(safeElapsed * 8) % len) + len) % len;
    const nextIdx = (idx + 2) % len;
    return {
      primary: PRISMATIC_RING[idx] ?? '#f472b6',
      secondary: PRISMATIC_RING[nextIdx] ?? '#38bdf8',
      core: '#ffffff',
      isInk: false,
    };
  }
  return {
    primary: base?.accentPrimary ?? '#fbbf24',
    secondary: base?.accentSecondary ?? '#f59e0b',
    core: '#fffbeb',
    isInk: false,
  };
}
