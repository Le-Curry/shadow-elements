import {
  ElementStyle,
  FighterCosmetics,
  HeadgearId,
  PlayableElementStyle,
  PlayerStats,
  TrailStyleId,
  WeaponSilhouetteId,
} from './types';
import {FIGHTER_SPECS} from './constants';
import {getDevUnlockAll} from './devMode';
import {hasAnyMasteryRank, MasteryAndBountiesState} from './mastery';
import {hasClearedRaidBoss, RaidClearsMap} from './raid';

const COSMETICS_STORAGE_KEY = 'shadow_elements_cosmetics_v1';

export type EquippedCosmeticsMap = Partial<
  Record<PlayableElementStyle, FighterCosmetics>
>;

export const DEFAULT_FIGHTER_COSMETICS: FighterCosmetics = {
  headgear: 'none',
  trailStyle: 'default',
  weaponStyle: 'default',
};

export interface WeaponSilhouetteSpec {
  id: WeaponSilhouetteId;
  name: string;
  shortName: string;
  swatch: string;
  rimColor: string;
  unlockHint: string;
  checkUnlocked: (
    raidClears?: RaidClearsMap,
    mastery?: MasteryAndBountiesState,
  ) => boolean;
}

export const WEAPON_SILHOUETTE_SPECS: WeaponSilhouetteSpec[] = [
  {
    id: 'default',
    name: 'Signature Weapon',
    shortName: 'Default',
    swatch: '#94a3b8',
    rimColor: '#e2e8f0',
    unlockHint: 'Unlocked by default',
    checkUnlocked: () => true,
  },
  {
    id: 'colossus_cleaver',
    name: 'Colossus Cleaver',
    shortName: 'Cleaver',
    swatch: '#f97316',
    rimColor: '#fde047',
    unlockHint: 'Defeat Magma Colossus in Eclipse Raid',
    checkUnlocked: (clears) => hasClearedRaidBoss(clears, 'magma_colossus'),
  },
  {
    id: 'leviathan_trident',
    name: 'Leviathan Trident',
    shortName: 'Trident',
    swatch: '#38bdf8',
    rimColor: '#e0f2fe',
    unlockHint: 'Defeat Storm Leviathan in Eclipse Raid',
    checkUnlocked: (clears) => hasClearedRaidBoss(clears, 'storm_leviathan'),
  },
  {
    id: 'archon_scythe',
    name: 'Archon Scythe',
    shortName: 'Scythe',
    swatch: '#c084fc',
    rimColor: '#f5d0fe',
    unlockHint: 'Defeat Void Archon in Eclipse Raid',
    checkUnlocked: (clears) => hasClearedRaidBoss(clears, 'void_archon'),
  },
  {
    id: 'master_gilded',
    name: 'Gilded Masterwork',
    shortName: 'Gilded',
    swatch: '#fbbf24',
    rimColor: '#fef3c7',
    unlockHint: 'Reach Master Rank on any fighter',
    checkUnlocked: (_clears, mastery) => hasAnyMasteryRank(mastery, 'master'),
  },
  {
    id: 'grandmaster_eclipse',
    name: 'Eclipse Sovereign',
    shortName: 'Sovereign',
    swatch: '#e879f9',
    rimColor: '#fde047',
    unlockHint: 'Reach Grandmaster Rank on any fighter',
    checkUnlocked: (_clears, mastery) =>
      hasAnyMasteryRank(mastery, 'grandmaster'),
  },
];

export function isWeaponStyleUnlocked(
  id: WeaponSilhouetteId | undefined,
  raidClears?: RaidClearsMap,
  mastery?: MasteryAndBountiesState,
  inTraining = false,
): boolean {
  if (!id || id === 'default' || inTraining || getDevUnlockAll()) return true;
  const spec = WEAPON_SILHOUETTE_SPECS.find((s) => s.id === id);
  return spec ? spec.checkUnlocked(raidClears, mastery) : false;
}

export function getWeaponStyleSpec(
  id: WeaponSilhouetteId | undefined,
): WeaponSilhouetteSpec {
  return (
    WEAPON_SILHOUETTE_SPECS.find((s) => s.id === id) ??
    WEAPON_SILHOUETTE_SPECS[0]
  );
}

export interface HeadgearSpec {
  id: HeadgearId;
  name: string;
  shortName: string;
  unlockHint: string;
  checkUnlocked: (stats: PlayerStats, trialStars: number) => boolean;
}

export interface TrailStyleSpec {
  id: TrailStyleId;
  name: string;
  shortName: string;
  swatch: string;
  unlockHint: string;
  checkUnlocked: (stats: PlayerStats, trialStars: number) => boolean;
}

export const HEADGEAR_SPECS: HeadgearSpec[] = [
  {
    id: 'none',
    name: 'Default',
    shortName: 'None',
    unlockHint: 'Unlocked by default',
    checkUnlocked: () => true,
  },
  {
    id: 'kasa',
    name: 'Straw Kasa Hat',
    shortName: 'Kasa Hat',
    unlockHint: 'Earn 1 Arcade Crown',
    checkUnlocked: (stats) => stats.arcadeClears.length >= 1,
  },
  {
    id: 'scarf',
    name: 'Flowing Ninja Scarf',
    shortName: 'Ninja Scarf',
    unlockHint: 'Reach 5 Survival Wins',
    checkUnlocked: (stats) => stats.bestSurvivalStreak >= 5,
  },
  {
    id: 'oni_mask',
    name: 'Horned Oni Mask',
    shortName: 'Oni Mask',
    unlockHint: 'Win 1 Tournament Trophy',
    checkUnlocked: (stats) => stats.tournamentWins >= 1,
  },
  {
    id: 'celestial_crown',
    name: 'Celestial Crown',
    shortName: 'Celestial',
    unlockHint: 'Earn 16 Combo Trial Stars',
    checkUnlocked: (_stats, trialStars) => trialStars >= 16,
  },
];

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
    unlockHint: 'Earn 8 Combo Trial Stars',
    checkUnlocked: (_stats, trialStars) => trialStars >= 8,
  },
  {
    id: 'shadow_ink',
    name: 'Shadow Ink',
    shortName: 'Shadow Ink',
    swatch: '#475569',
    unlockHint: 'Earn 3 Arcade Crowns',
    checkUnlocked: (stats) => stats.arcadeClears.length >= 3,
  },
  {
    id: 'prismatic',
    name: 'Prismatic Edge',
    shortName: 'Prismatic',
    swatch: '#e879f9',
    unlockHint: 'Win 3 Tournament Trophies',
    checkUnlocked: (stats) => stats.tournamentWins >= 3,
  },
];

export function isHeadgearUnlocked(
  id: HeadgearId,
  stats: PlayerStats,
  trialStars: number,
  inTraining = false,
): boolean {
  if (inTraining || id === 'none' || getDevUnlockAll()) return true;
  const spec = HEADGEAR_SPECS.find((s) => s.id === id);
  return spec ? spec.checkUnlocked(stats, trialStars) : false;
}

export function isTrailStyleUnlocked(
  id: TrailStyleId,
  stats: PlayerStats,
  trialStars: number,
  inTraining = false,
): boolean {
  if (inTraining || id === 'default' || getDevUnlockAll()) return true;
  const spec = TRAIL_STYLE_SPECS.find((s) => s.id === id);
  return spec ? spec.checkUnlocked(stats, trialStars) : false;
}

export function getHeadgearSpec(id: HeadgearId): HeadgearSpec {
  return HEADGEAR_SPECS.find((s) => s.id === id) ?? HEADGEAR_SPECS[0];
}

export function getTrailStyleSpec(id: TrailStyleId): TrailStyleSpec {
  return TRAIL_STYLE_SPECS.find((s) => s.id === id) ?? TRAIL_STYLE_SPECS[0];
}

const VALID_HEADGEAR = new Set<HeadgearId>([
  'none',
  'kasa',
  'scarf',
  'oni_mask',
  'celestial_crown',
]);
const VALID_TRAILS = new Set<TrailStyleId>([
  'default',
  'solar_gold',
  'shadow_ink',
  'prismatic',
]);
const VALID_STYLES: PlayableElementStyle[] = [
  'fire',
  'earth',
  'water',
  'wind',
  'lightning',
  'ice',
  'light',
  'void',
];

const VALID_WEAPONS = new Set<WeaponSilhouetteId>([
  'default',
  'colossus_cleaver',
  'leviathan_trident',
  'archon_scythe',
  'master_gilded',
  'grandmaster_eclipse',
]);

export function loadEquippedCosmetics(): EquippedCosmeticsMap {
  try {
    const raw = window.localStorage.getItem(COSMETICS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: EquippedCosmeticsMap = {};
    for (const style of VALID_STYLES) {
      const entry = parsed[style] as
        | {headgear?: string; trailStyle?: string; weaponStyle?: string}
        | undefined;
      if (!entry || typeof entry !== 'object') continue;
      const headgear = VALID_HEADGEAR.has(entry.headgear as HeadgearId)
        ? (entry.headgear as HeadgearId)
        : 'none';
      const trailStyle = VALID_TRAILS.has(entry.trailStyle as TrailStyleId)
        ? (entry.trailStyle as TrailStyleId)
        : 'default';
      const weaponStyle = VALID_WEAPONS.has(
        entry.weaponStyle as WeaponSilhouetteId,
      )
        ? (entry.weaponStyle as WeaponSilhouetteId)
        : 'default';
      out[style] = {headgear, trailStyle, weaponStyle};
    }
    return out;
  } catch {
    return {};
  }
}

export function saveEquippedCosmetics(map: EquippedCosmeticsMap): void {
  try {
    window.localStorage.setItem(COSMETICS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors (private browsing / quota exceeded)
  }
}

export function getFighterCosmetics(
  map: EquippedCosmeticsMap | undefined,
  style: PlayableElementStyle,
  stats?: PlayerStats,
  trialStars = 0,
  allowPreview = false,
  raidClears?: RaidClearsMap,
  mastery?: MasteryAndBountiesState,
): FighterCosmetics {
  const raw = map?.[style] ?? DEFAULT_FIGHTER_COSMETICS;
  if (!stats || allowPreview) {
    return {
      headgear: raw.headgear ?? 'none',
      trailStyle: raw.trailStyle ?? 'default',
      weaponStyle: raw.weaponStyle ?? 'default',
    };
  }
  return {
    headgear: isHeadgearUnlocked(raw.headgear, stats, trialStars, false)
      ? raw.headgear
      : 'none',
    trailStyle: isTrailStyleUnlocked(raw.trailStyle, stats, trialStars, false)
      ? raw.trailStyle
      : 'default',
    weaponStyle:
      raidClears || mastery
        ? isWeaponStyleUnlocked(raw.weaponStyle, raidClears, mastery, false)
          ? (raw.weaponStyle ?? 'default')
          : 'default'
        : (raw.weaponStyle ?? 'default'),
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
