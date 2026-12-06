import {
  AIDifficultyLevel,
  ArenaStageId,
  ElementStyle,
  RaidBossId,
  RaidDifficulty,
  WeaponSilhouetteId,
} from './types';

const RAID_CLEARS_KEY = 'shadow_elements_raid_clears_v1';

export interface RaidBossSpec {
  id: RaidBossId;
  name: string;
  title: string;
  baseStyle: ElementStyle;
  arena: ArenaStageId;
  scale: number;
  maxPhases: 3;
  baseHp: number;
  baseShield: number;
  accentPrimary: string;
  accentSecondary: string;
  hazardKind: 'magma_fissure' | 'lightning_pillar' | 'void_rift';
  hazardLabel: string;
  hazardInterval: number;
  rewardWeaponId: WeaponSilhouetteId;
  rewardWeaponName: string;
  description: string;
}

export const RAID_BOSS_LIST: RaidBossId[] = [
  'magma_colossus',
  'storm_leviathan',
  'void_archon',
];

export const RAID_BOSS_SPECS: Record<RaidBossId, RaidBossSpec> = {
  magma_colossus: {
    id: 'magma_colossus',
    name: 'Magma Colossus',
    title: 'Titan of the Sundered Forge',
    baseStyle: 'earth',
    arena: 'forge',
    scale: 1.38,
    maxPhases: 3,
    baseHp: 210,
    baseShield: 58,
    accentPrimary: '#f97316',
    accentSecondary: '#fde047',
    hazardKind: 'magma_fissure',
    hazardLabel: 'Magma Fissure',
    hazardInterval: 6.2,
    rewardWeaponId: 'colossus_cleaver',
    rewardWeaponName: 'Colossus Cleaver',
    description:
      'Armored volcanic juggernaut. Shatter its poise shield with Heavy & Skill strikes and Shadow-Step past erupting floor fissures.',
  },
  storm_leviathan: {
    id: 'storm_leviathan',
    name: 'Storm Leviathan',
    title: 'Sovereign of the Monsoon Peak',
    baseStyle: 'lightning',
    arena: 'pagoda',
    scale: 1.35,
    maxPhases: 3,
    baseHp: 195,
    baseShield: 54,
    accentPrimary: '#38bdf8',
    accentSecondary: '#bae6fd',
    hazardKind: 'lightning_pillar',
    hazardLabel: 'Lightning Pillar',
    hazardInterval: 5.4,
    rewardWeaponId: 'leviathan_trident',
    rewardWeaponName: 'Leviathan Trident',
    description:
      'Relentless tempest titan wielding long-reach arcs and telegraphed sky-lightning pillars that stun anyone caught inside.',
  },
  void_archon: {
    id: 'void_archon',
    name: 'Void Archon',
    title: 'Eclipse Sovereign of Nothingness',
    baseStyle: 'void',
    arena: 'void_eclipse',
    scale: 1.4,
    maxPhases: 3,
    baseHp: 230,
    baseShield: 64,
    accentPrimary: '#c084fc',
    accentSecondary: '#f0abfc',
    hazardKind: 'void_rift',
    hazardLabel: 'Eclipse Rift',
    hazardInterval: 5.0,
    rewardWeaponId: 'archon_scythe',
    rewardWeaponName: 'Archon Scythe',
    description:
      'Towering shadow deity cycling aggressive combo skills and dual-sided Eclipse Rifts. Defeat to claim the Archon Scythe.',
  },
};

export interface RaidDifficultyMeta {
  id: RaidDifficulty;
  label: string;
  hpMult: number;
  shieldMult: number;
  damageMult: number;
  aiLevel: AIDifficultyLevel;
  xpReward: number;
  badgeClass: string;
}

export const RAID_DIFFICULTY_META: Record<RaidDifficulty, RaidDifficultyMeta> =
  {
    normal: {
      id: 'normal',
      label: 'Normal',
      hpMult: 1.0,
      shieldMult: 1.0,
      damageMult: 0.9,
      aiLevel: 'novice',
      xpReward: 75,
      badgeClass: 'border-emerald-400/50 bg-emerald-950/60 text-emerald-200',
    },
    heroic: {
      id: 'heroic',
      label: 'Heroic',
      hpMult: 1.25,
      shieldMult: 1.2,
      damageMult: 1.1,
      aiLevel: 'master',
      xpReward: 120,
      badgeClass: 'border-amber-400/55 bg-amber-950/60 text-amber-200',
    },
    mythic: {
      id: 'mythic',
      label: 'Mythic',
      hpMult: 1.5,
      shieldMult: 1.4,
      damageMult: 1.28,
      aiLevel: 'grandmaster',
      xpReward: 185,
      badgeClass: 'border-fuchsia-400/60 bg-fuchsia-950/65 text-fuchsia-200',
    },
  };

export type RaidClearsMap = Partial<Record<RaidBossId, RaidDifficulty[]>>;

export function loadRaidClears(): RaidClearsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(RAID_CLEARS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: RaidClearsMap = {};
    for (const id of RAID_BOSS_LIST) {
      const arr = parsed[id];
      if (Array.isArray(arr)) {
        out[id] = arr.filter(
          (d): d is RaidDifficulty =>
            d === 'normal' || d === 'heroic' || d === 'mythic',
        );
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function recordRaidClear(
  current: RaidClearsMap,
  bossId: RaidBossId,
  difficulty: RaidDifficulty,
): RaidClearsMap {
  const existing = current[bossId] ?? [];
  if (existing.includes(difficulty)) return current;
  const next: RaidClearsMap = {
    ...current,
    [bossId]: [...existing, difficulty],
  };
  try {
    window.localStorage.setItem(RAID_CLEARS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function hasClearedRaidBoss(
  clears: RaidClearsMap | undefined,
  bossId: RaidBossId,
): boolean {
  return Boolean(clears?.[bossId] && clears[bossId]!.length > 0);
}
