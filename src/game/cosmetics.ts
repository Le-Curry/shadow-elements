import {
  ElementStyle,
  FighterCosmetics,
  NameplateStyleId,
  PlayableElementStyle,
  PlayerStats,
  TrailStyleId,
  WeaponVariantId,
} from './types';
import {FIGHTER_SPECS, PLAYABLE_STYLES} from './constants';

const COSMETICS_STORAGE_KEY = 'shadow_elements_cosmetics_v1';

export type EquippedCosmeticsMap = Partial<
  Record<PlayableElementStyle, FighterCosmetics>
>;

export const DEFAULT_FIGHTER_COSMETICS: FighterCosmetics = {
  trailStyle: 'default',
  nameplateStyle: 'default',
  weaponStyle: 'default',
};

export interface WeaponVariantSpec {
  id: WeaponVariantId;
  name: string;
  shortName: string;
  silhouetteNote: string;
}

export const WEAPON_VARIANTS_BY_STYLE: Record<
  PlayableElementStyle,
  WeaponVariantSpec[]
> = {
  fire: [
    {id: 'default', name: 'Katana', shortName: 'Katana', silhouetteNote: 'Classic curved forge blade'},
    {id: 'nodachi', name: 'Nodachi', shortName: 'Nodachi', silhouetteNote: 'Sweeping long great-katana'},
  ],
  earth: [
    {id: 'default', name: 'Warhammer', shortName: 'Hammer', silhouetteNote: 'Rune-inlaid obsidian maul'},
    {id: 'kanabo', name: 'Kanabo', shortName: 'Kanabo', silhouetteNote: 'Studded iron-spiked war club'},
  ],
  water: [
    {id: 'default', name: 'Chained Spear', shortName: 'Spear', silhouetteNote: 'Crescent-head tethered spear'},
    {id: 'trident', name: 'Trident Spear', shortName: 'Trident', silhouetteNote: 'Three-pronged sea-king polearm'},
  ],
  wind: [
    {id: 'default', name: 'Twin Daggers', shortName: 'Daggers', silhouetteNote: 'Curved jade shinobi daggers'},
    {id: 'tanto', name: 'Twin Tanto', shortName: 'Tanto', silhouetteNote: 'Straight chiselled assassin blades'},
  ],
  lightning: [
    {id: 'default', name: 'Bo Staff', shortName: 'Bo Staff', silhouetteNote: 'Banded thunder-conductor staff'},
    {id: 'naginata', name: 'Naginata', shortName: 'Naginata', silhouetteNote: 'Curved storm-polearm glaive'},
  ],
  ice: [
    {id: 'default', name: 'Twin Sai', shortName: 'Twin Sai', silhouetteNote: 'Crystalline trident daggers'},
    {id: 'kama', name: 'Twin Kama', shortName: 'Twin Kama', silhouetteNote: 'Hooked glacial war sickles'},
  ],
  light: [
    {id: 'default', name: 'Nunchaku', shortName: 'Nunchaku', silhouetteNote: 'Solar-gold chained batons'},
    {id: 'tonfa', name: 'Tonfa', shortName: 'Tonfa', silhouetteNote: 'Side-handled martial guard batons'},
  ],
  wood: [
    {id: 'default', name: 'Three-Section Staff', shortName: '3-Staff', silhouetteNote: 'Linked bamboo-iron flail'},
    {id: 'glaive', name: 'Leaf Glaive', shortName: 'Glaive', silhouetteNote: 'Broad emerald willow guandao'},
  ],
  metal: [
    {id: 'default', name: 'Hook Swords', shortName: 'Hooks', silhouetteNote: 'Twin crescent-hook blades'},
    {id: 'dual_sabers', name: 'Dual Sabers', shortName: 'Sabers', silhouetteNote: 'Heavy-curved steel twin dao'},
  ],
  magma: [
    {id: 'default', name: 'Great Cleaver', shortName: 'Cleaver', silhouetteNote: 'Twin volcanic crescent axes'},
    {id: 'tetsubo', name: 'Obsidian Tetsubo', shortName: 'Tetsubo', silhouetteNote: 'Spiked molten war-clubs'},
  ],
  venom: [
    {id: 'default', name: 'War Fans', shortName: 'War Fans', silhouetteNote: 'Razor-rimmed steel tessen'},
    {id: 'kunai', name: 'Twin Kunai', shortName: 'Kunai', silhouetteNote: 'Ring-pommel toxin throwing daggers'},
  ],
};

export function getWeaponVariantsForStyle(
  style: ElementStyle,
): WeaponVariantSpec[] {
  if (style === 'void') {
    return [{id: 'default', name: 'Astral Odachi', shortName: 'Odachi', silhouetteNote: 'Eclipse Shogun twin blades'}];
  }
  return WEAPON_VARIANTS_BY_STYLE[style] ?? WEAPON_VARIANTS_BY_STYLE.fire;
}

export function sanitizeWeaponVariant(
  style: ElementStyle,
  raw: unknown,
): WeaponVariantId {
  if (style === 'void' || typeof raw !== 'string') return 'default';
  const list = WEAPON_VARIANTS_BY_STYLE[style];
  if (list && list.some((v) => v.id === raw)) {
    return raw as WeaponVariantId;
  }
  return 'default';
}

export function getWeaponVariantSpec(
  style: ElementStyle,
  weaponStyle?: WeaponVariantId,
): WeaponVariantSpec {
  const list = getWeaponVariantsForStyle(style);
  return list.find((v) => v.id === weaponStyle) ?? list[0];
}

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

const VALID_TRAILS = new Set<TrailStyleId>(
  TRAIL_STYLE_SPECS.map((s) => s.id),
);
const VALID_NAMEPLATES = new Set<NameplateStyleId>(
  NAMEPLATE_STYLE_SPECS.map((s) => s.id),
);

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
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const obj = parsed as Record<string, unknown>;
    const out: EquippedCosmeticsMap = {};
    for (const style of PLAYABLE_STYLES) {
      const entry = obj[style] as
        | {trailStyle?: string; nameplateStyle?: string; weaponStyle?: string}
        | undefined;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      out[style] = {
        trailStyle: sanitizeTrailStyle(entry.trailStyle),
        nameplateStyle: sanitizeNameplateStyle(entry.nameplateStyle),
        weaponStyle: sanitizeWeaponVariant(style, entry.weaponStyle),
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
    for (const style of PLAYABLE_STYLES) {
      const entry = map[style];
      if (!entry) continue;
      clean[style] = {
        trailStyle: sanitizeTrailStyle(entry.trailStyle),
        nameplateStyle: sanitizeNameplateStyle(entry.nameplateStyle),
        weaponStyle: sanitizeWeaponVariant(style, entry.weaponStyle),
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
    weaponStyle: sanitizeWeaponVariant(style, raw.weaponStyle),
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
