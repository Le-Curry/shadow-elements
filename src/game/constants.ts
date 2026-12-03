import {
  ArenaStageId,
  AttackVariant,
  ElementStyle,
  MartialPerkId,
  PlayableElementStyle,
  VoidStance,
  WeaponEnchantment,
} from './types';

export const PLAYABLE_STYLES: PlayableElementStyle[] = [
  'fire',
  'earth',
  'water',
  'wind',
];

export const BASE_ARENA_IDS: ArenaStageId[] = [
  'sunset',
  'bamboo',
  'forge',
  'pagoda',
];

export interface ArenaSpec {
  id: ArenaStageId;
  name: string;
  subtitle: string;
}

export const ARENA_SPECS: Record<ArenaStageId, ArenaSpec> = {
  sunset: {
    id: 'sunset',
    name: 'Sunset Dojo',
    subtitle: 'Torii gate · Warm lantern glow',
  },
  bamboo: {
    id: 'bamboo',
    name: 'Rainy Bamboo Forest',
    subtitle: 'Swaying bamboo · Rain & lightning',
  },
  forge: {
    id: 'forge',
    name: 'Volcanic Forge',
    subtitle: 'Obsidian cavern · Magma & embers',
  },
  pagoda: {
    id: 'pagoda',
    name: 'Cloud Pagoda',
    subtitle: 'Moonlit roof · Drifting mist & leaves',
  },
  void_eclipse: {
    id: 'void_eclipse',
    name: 'Void Eclipse',
    subtitle: 'Eclipsed sun · Violet void flames',
  },
};

export const VOID_STANCE_CYCLE: VoidStance[] = [
  'fire',
  'earth',
  'water',
  'wind',
];

export const ARENA_WIDTH = 1280;
export const ARENA_HEIGHT = 720;
export const FLOOR_Y = 588;
export const STAGE_LEFT = 76;
export const STAGE_RIGHT = 1204;

export const GRAVITY = 2150;
export const ROUND_TIME_SECONDS = 60;
export const INPUT_BUFFER_WINDOW = 0.16; // 160ms (~10 frames at 60fps)
export const COMBO_LINK_WINDOW = 0.28; // Rhythm window after light hit to chain next combo step
export const ROUNDS_TO_WIN = 2;

export const DODGE_DURATION = 0.22;
export const DODGE_INVULN_DURATION = 0.19;
export const DODGE_SPEED = 860;
export const DODGE_COOLDOWN = 1.5;

export const SLOW_MO_DURATION = 1.2;
export const SLOW_MO_SCALE = 0.2;

export const SUPER_FREEZE_DURATION = 0.95;

export interface SurgeCalloutSpec {
  text: string;
  primary: string;
  secondary: string;
  glow: string;
}

export const SURGE_CALLOUTS: Record<ElementStyle, SurgeCalloutSpec> = {
  fire: {
    text: 'FLAME DASH!',
    primary: '#ff5a1f',
    secondary: '#ffb830',
    glow: 'rgba(255, 90, 31, 0.92)',
  },
  earth: {
    text: 'SEISMIC SLAM!',
    primary: '#f59e0b',
    secondary: '#fde047',
    glow: 'rgba(245, 158, 11, 0.92)',
  },
  water: {
    text: 'TIDAL PULL!',
    primary: '#06b6d4',
    secondary: '#a5f3fc',
    glow: 'rgba(6, 182, 212, 0.92)',
  },
  wind: {
    text: 'GALE TEMPEST!',
    primary: '#34d399',
    secondary: '#d1fae5',
    glow: 'rgba(52, 211, 153, 0.92)',
  },
  void: {
    text: 'ECLIPSE RIFT!',
    primary: '#c026d3',
    secondary: '#f5d0fe',
    glow: 'rgba(192, 38, 211, 0.95)',
  },
};

export const IRON_WILL_COOLDOWN = 4.0;
export const CLASH_ENERGY_BONUS = 10;
export const TRAINING_RESET_DELAY = 1.5;
export const VOID_STANCE_DURATION = 10.0;
export const ARCADE_CONTINUES = 2;

export const HEAD_HIT_MULTIPLIER = 1.25;
export const CRIT_DAMAGE_MULTIPLIER = 1.5;
export const CRIT_CHANCE_LIGHT = 0.15;
export const CRIT_CHANCE_HEAVY = 0.25;
export const CRIT_WINDUP_BONUS = 0.1;
export const DISARM_CHANCE = 0.25;
export const DISARM_DURATION = 8.0;
export const THROW_COOLDOWN = 6.0;

export const SKILL_COOLDOWN = 8.0;
export const EMBER_COUNTER_DURATION = 0.6;
export const STONE_SKIN_DURATION = 2.5;
export const MIST_ZONE_DURATION = 2.4;
export const VOID_PHASE_DURATION = 0.45;
export const PERFECT_PARRY_WINDOW = 0.2;

export interface SignatureSkillSpec {
  name: string;
  shortLabel: string;
  summary: string;
  damageLabel: string;
  timingLabel: string;
  accent: string;
}

export const SIGNATURE_SKILL_SPECS: Record<ElementStyle, SignatureSkillSpec> = {
  fire: {
    name: 'Ember Counter',
    shortLabel: 'Counter Stance',
    summary:
      'Enters a 0.6s blazing parry stance. If struck by a non-Surge melee attack or projectile, negates all damage and flashes forward for an automatic fiery counter-slash.',
    damageLabel: '18 Dmg Counter',
    timingLabel: '0.6s Parry · 8.0s CD',
    accent: '#ff6a1f',
  },
  earth: {
    name: 'Stone Skin',
    shortLabel: 'Rock Armor',
    summary:
      'Coats the body in glowing amber rock armor for 2.5s—reducing incoming damage by 60%, preventing hit-stun, and dealing light tremor damage on close body contact.',
    damageLabel: '-60% Dmg · 4 Contact',
    timingLabel: '2.5s Armor · 8.0s CD',
    accent: '#f59e0b',
  },
  water: {
    name: 'Tidal Blink',
    shortLabel: 'Water Blink',
    summary:
      'Dissolves into water droplets to teleport behind the opponent (or dash back if holding Away), leaving a mist cloud that briefly slows rival movement speed.',
    damageLabel: '-40% Rival Speed',
    timingLabel: 'Instant Blink · 8.0s CD',
    accent: '#06b6d4',
  },
  wind: {
    name: 'Gale Vault',
    shortLabel: 'Wind Leap',
    summary:
      'Launches upward in a cutting wind vortex that damages nearby foes and refreshes your airborne jump and Flying Jump Kick in mid-air.',
    damageLabel: '10 Vortex Dmg',
    timingLabel: 'Air Reset · 8.0s CD',
    accent: '#34d399',
  },
  void: {
    name: 'Void Phase',
    shortLabel: 'Shadow Phase',
    summary:
      'Turns briefly intangible to phase through incoming strikes before erupting in a dark-violet eclipse burst.',
    damageLabel: '14 Void Burst',
    timingLabel: '0.45s Phase · 8.0s CD',
    accent: '#c026d3',
  },
};

export interface MartialPerkSpec {
  id: MartialPerkId;
  name: string;
  tag: string;
  summary: string;
  accent: string;
}

export const MARTIAL_PERK_LIST: MartialPerkId[] = [
  'shockwave_guard',
  'headhunter',
  'iron_grip',
  'acrobat',
  'energy_siphon',
  'second_wind',
];

export const MARTIAL_PERK_SPECS: Record<MartialPerkId, MartialPerkSpec> = {
  shockwave_guard: {
    id: 'shockwave_guard',
    name: 'Shockwave Guard',
    tag: 'Parry',
    summary:
      'Pressing Away within 0.2s of an incoming strike triggers a Perfect Parry—negating all chip damage and pushing the attacker back.',
    accent: '#e2e8f0',
  },
  headhunter: {
    id: 'headhunter',
    name: 'Headhunter',
    tag: 'Precision',
    summary: 'Increases Head Hit and Critical Hit damage by +20%.',
    accent: '#fb7185',
  },
  iron_grip: {
    id: 'iron_grip',
    name: 'Iron Grip',
    tag: 'Brawler',
    summary:
      'Cuts Weapon Disarm recovery time in half and boosts bare-handed punches and kicks by +30% damage.',
    accent: '#f59e0b',
  },
  acrobat: {
    id: 'acrobat',
    name: 'Acrobat',
    tag: 'Mobility',
    summary:
      'Reduces Shadow-Step Dodge cooldown by 35% and slightly increases jump speed.',
    accent: '#34d399',
  },
  energy_siphon: {
    id: 'energy_siphon',
    name: 'Energy Siphon',
    tag: 'Meter',
    summary:
      'Landing directional Kicks or Throwing Weapons drains 8% Elemental Surge energy from the opponent and transfers it to you.',
    accent: '#22d3ee',
  },
  second_wind: {
    id: 'second_wind',
    name: 'Second Wind',
    tag: 'Clutch',
    summary:
      'Once per match, dropping below 25% HP triggers an elemental surge aura that restores 15% HP and grants +25% Surge energy.',
    accent: '#a78bfa',
  },
};

export const DEFAULT_P1_PERKS: [MartialPerkId, MartialPerkId] = [
  'shockwave_guard',
  'headhunter',
];

export const DEFAULT_P2_PERKS: [MartialPerkId, MartialPerkId] = [
  'acrobat',
  'second_wind',
];

export const DEFAULT_DUMMY_PERKS: [MartialPerkId, MartialPerkId] = [
  'iron_grip',
  'shockwave_guard',
];

export interface ThrowWeaponSpec {
  name: string;
  summary: string;
  speed: number;
  damage: number;
  knockback: number;
  hitstun: number;
  energyOnHit: number;
  width: number;
  height: number;
  windup: number;
  active: number;
  recovery: number;
  color: string;
  secondary: string;
}

export const THROW_SPECS: Record<ElementStyle, ThrowWeaponSpec> = {
  fire: {
    name: 'Fire Kunai',
    summary: 'Blazing throwing blade that streaks horizontally across the arena.',
    speed: 980,
    damage: 8,
    knockback: 140,
    hitstun: 0.2,
    energyOnHit: 7,
    width: 48,
    height: 18,
    windup: 0.08,
    active: 0.08,
    recovery: 0.14,
    color: '#ff6a1f',
    secondary: '#fde047',
  },
  earth: {
    name: 'Stone Dart',
    summary: 'Heavy earthen shard with extra impact force and pushback.',
    speed: 820,
    damage: 9,
    knockback: 285,
    hitstun: 0.25,
    energyOnHit: 8,
    width: 52,
    height: 22,
    windup: 0.09,
    active: 0.08,
    recovery: 0.15,
    color: '#f59e0b',
    secondary: '#fef08a',
  },
  water: {
    name: 'Water Needle',
    summary: 'High-velocity pressurized water lance that checks distant foes.',
    speed: 1140,
    damage: 7,
    knockback: 120,
    hitstun: 0.19,
    energyOnHit: 7,
    width: 56,
    height: 16,
    windup: 0.07,
    active: 0.08,
    recovery: 0.13,
    color: '#06b6d4',
    secondary: '#a5f3fc',
  },
  wind: {
    name: 'Wind Shuriken',
    summary: 'Rapid spinning four-point star launched with swift ninja recovery.',
    speed: 1030,
    damage: 8,
    knockback: 150,
    hitstun: 0.21,
    energyOnHit: 7,
    width: 34,
    height: 34,
    windup: 0.06,
    active: 0.08,
    recovery: 0.12,
    color: '#34d399',
    secondary: '#ecfdf5',
  },
  void: {
    name: 'Void Kunai',
    summary: 'Shadow-forged rift blade hurled straight through the eclipse mist.',
    speed: 1040,
    damage: 9,
    knockback: 175,
    hitstun: 0.22,
    energyOnHit: 7,
    width: 50,
    height: 20,
    windup: 0.08,
    active: 0.08,
    recovery: 0.14,
    color: '#c026d3',
    secondary: '#f5d0fe',
  },
};

export const ROUND_FORMAT_OPTIONS = [
  {id: 1, label: 'Best of 1', roundsToWin: 1},
  {id: 3, label: 'Best of 3', roundsToWin: 2},
  {id: 5, label: 'Best of 5', roundsToWin: 3},
] as const;

export const AI_DIFFICULTY_OPTIONS = [
  {
    id: 'novice',
    label: 'Novice',
    summary: 'Relaxed pacing · Rare blocks & dodges',
  },
  {
    id: 'master',
    label: 'Master',
    summary: 'Balanced spacing · Kicks, combos & surges',
  },
  {
    id: 'grandmaster',
    label: 'Grandmaster',
    summary: 'Sharp reactions · Whiff punishes & 3-hit strings',
  },
] as const;

export const DUMMY_BEHAVIOR_OPTIONS = [
  {id: 'stand', label: 'Stand Still'},
  {id: 'block_always', label: 'Always Block'},
  {id: 'block_after_first', label: 'Block After First Hit'},
  {id: 'jump_loop', label: 'Jump Loop'},
  {id: 'sparring', label: 'Active Sparring AI'},
] as const;

export interface EnchantmentSpec {
  id: WeaponEnchantment;
  name: string;
  auraLabel: string;
  color: string;
  glowColor: string;
  summary: string;
}

export const ENCHANTMENT_SPECS: Record<WeaponEnchantment, EnchantmentSpec> = {
  lifesteal: {
    id: 'lifesteal',
    name: 'Lifesteal',
    auraLabel: 'Crimson Aura',
    color: '#ef4444',
    glowColor: 'rgba(239, 68, 68, 0.32)',
    summary:
      'Heavy Attacks and 3-hit combo finishers restore 25% of damage dealt as HP.',
  },
  overcharge: {
    id: 'overcharge',
    name: 'Overcharge',
    auraLabel: 'Gold Aura',
    color: '#facc15',
    glowColor: 'rgba(250, 204, 21, 0.32)',
    summary:
      'Dealing or blocking damage fills your Elemental Surge meter 30% faster.',
  },
  iron_will: {
    id: 'iron_will',
    name: 'Iron Will',
    auraLabel: 'Silver Aura',
    color: '#cbd5e1',
    glowColor: 'rgba(203, 213, 225, 0.32)',
    summary:
      'Poise through 1 Light Attack during Heavy wind-up without flinching (4s cooldown).',
  },
};

export interface AttackSpec {
  windup: number;
  active: number;
  recovery: number;
  damage: number;
  knockback: number;
  hitstun: number;
  energyOnHit: number;
  energyOnBlock: number;
  reach: number;
  hitboxHeight: number;
  hitboxOffsetY: number;
}

export type KickVariant = 'kick_stand' | 'kick_sweep' | 'kick_jump';

export const KICK_SPECS: Record<KickVariant, AttackSpec> = {
  kick_stand: {
    windup: 0.05,
    active: 0.09,
    recovery: 0.14,
    damage: 6,
    knockback: 185,
    hitstun: 0.24,
    energyOnHit: 10,
    energyOnBlock: 4,
    reach: 88,
    hitboxHeight: 54,
    hitboxOffsetY: -124,
  },
  kick_sweep: {
    windup: 0.08,
    active: 0.11,
    recovery: 0.19,
    damage: 8,
    knockback: 315,
    hitstun: 0.34,
    energyOnHit: 12,
    energyOnBlock: 5,
    reach: 96,
    hitboxHeight: 46,
    hitboxOffsetY: -48,
  },
  kick_jump: {
    windup: 0.06,
    active: 0.24,
    recovery: 0.14,
    damage: 10,
    knockback: 230,
    hitstun: 0.29,
    energyOnHit: 13,
    energyOnBlock: 5,
    reach: 88,
    hitboxHeight: 64,
    hitboxOffsetY: -68,
  },
};

export const UNARMED_SPECS: {
  light: AttackSpec;
  light2: AttackSpec;
  light3: AttackSpec;
  heavy: AttackSpec;
} = {
  light: {
    windup: 0.06,
    active: 0.08,
    recovery: 0.11,
    damage: 6,
    knockback: 105,
    hitstun: 0.21,
    energyOnHit: 11,
    energyOnBlock: 4,
    reach: 78,
    hitboxHeight: 44,
    hitboxOffsetY: -124,
  },
  light2: {
    windup: 0.06,
    active: 0.08,
    recovery: 0.12,
    damage: 7,
    knockback: 120,
    hitstun: 0.23,
    energyOnHit: 13,
    energyOnBlock: 5,
    reach: 84,
    hitboxHeight: 36,
    hitboxOffsetY: -150,
  },
  light3: {
    windup: 0.1,
    active: 0.11,
    recovery: 0.19,
    damage: 12,
    knockback: 310,
    hitstun: 0.34,
    energyOnHit: 21,
    energyOnBlock: 8,
    reach: 90,
    hitboxHeight: 82,
    hitboxOffsetY: -158,
  },
  heavy: {
    windup: 0.18,
    active: 0.12,
    recovery: 0.22,
    damage: 15,
    knockback: 340,
    hitstun: 0.36,
    energyOnHit: 23,
    energyOnBlock: 9,
    reach: 96,
    hitboxHeight: 88,
    hitboxOffsetY: -154,
  },
};

export type DirAttackVariant = Exclude<AttackVariant, 'neutral'>;

export const GRAPPLE_SPECS = {
  range: 96,
  techWindow: 0.2,
  tossDuration: 0.34,
  holdDuration: 0.54,
  totalDuration: 0.72,
  whiffDuration: 0.34,
  damage: 15,
  energyGain: 12,
  forwardTossOffset: 118,
  backTossOffset: 126,
} as const;

export const DIR_UNARMED_LIGHT_SPECS: Record<DirAttackVariant, AttackSpec> = {
  forward: {
    windup: 0.07,
    active: 0.1,
    recovery: 0.13,
    damage: 8,
    knockback: 165,
    hitstun: 0.25,
    energyOnHit: 13,
    energyOnBlock: 5,
    reach: 96,
    hitboxHeight: 48,
    hitboxOffsetY: -132,
  },
  up: {
    windup: 0.06,
    active: 0.1,
    recovery: 0.14,
    damage: 9,
    knockback: 195,
    hitstun: 0.29,
    energyOnHit: 14,
    energyOnBlock: 5,
    reach: 78,
    hitboxHeight: 106,
    hitboxOffsetY: -202,
  },
  down: {
    windup: 0.06,
    active: 0.09,
    recovery: 0.12,
    damage: 7,
    knockback: 120,
    hitstun: 0.22,
    energyOnHit: 11,
    energyOnBlock: 4,
    reach: 86,
    hitboxHeight: 50,
    hitboxOffsetY: -58,
  },
  air: {
    windup: 0.06,
    active: 0.13,
    recovery: 0.12,
    damage: 8,
    knockback: 145,
    hitstun: 0.24,
    energyOnHit: 13,
    energyOnBlock: 5,
    reach: 86,
    hitboxHeight: 64,
    hitboxOffsetY: -120,
  },
};

export const DIR_UNARMED_HEAVY_SPECS: Record<DirAttackVariant, AttackSpec> = {
  forward: {
    windup: 0.18,
    active: 0.13,
    recovery: 0.23,
    damage: 17,
    knockback: 365,
    hitstun: 0.38,
    energyOnHit: 24,
    energyOnBlock: 9,
    reach: 108,
    hitboxHeight: 62,
    hitboxOffsetY: -140,
  },
  up: {
    windup: 0.17,
    active: 0.13,
    recovery: 0.24,
    damage: 17,
    knockback: 325,
    hitstun: 0.4,
    energyOnHit: 24,
    energyOnBlock: 9,
    reach: 88,
    hitboxHeight: 120,
    hitboxOffsetY: -214,
  },
  down: {
    windup: 0.18,
    active: 0.12,
    recovery: 0.23,
    damage: 15,
    knockback: 330,
    hitstun: 0.36,
    energyOnHit: 21,
    energyOnBlock: 8,
    reach: 104,
    hitboxHeight: 52,
    hitboxOffsetY: -56,
  },
  air: {
    windup: 0.1,
    active: 0.36,
    recovery: 0.16,
    damage: 17,
    knockback: 315,
    hitstun: 0.38,
    energyOnHit: 23,
    energyOnBlock: 9,
    reach: 94,
    hitboxHeight: 108,
    hitboxOffsetY: -96,
  },
};

export const DIR_LIGHT_SPECS: Record<
  ElementStyle,
  Record<DirAttackVariant, AttackSpec>
> = {
  fire: {
    forward: {
      windup: 0.08,
      active: 0.11,
      recovery: 0.16,
      damage: 10,
      knockback: 185,
      hitstun: 0.27,
      energyOnHit: 16,
      energyOnBlock: 7,
      reach: 136,
      hitboxHeight: 52,
      hitboxOffsetY: -144,
    },
    up: {
      windup: 0.07,
      active: 0.11,
      recovery: 0.16,
      damage: 9,
      knockback: 205,
      hitstun: 0.3,
      energyOnHit: 16,
      energyOnBlock: 6,
      reach: 108,
      hitboxHeight: 118,
      hitboxOffsetY: -214,
    },
    down: {
      windup: 0.08,
      active: 0.1,
      recovery: 0.15,
      damage: 8,
      knockback: 145,
      hitstun: 0.24,
      energyOnHit: 14,
      energyOnBlock: 6,
      reach: 124,
      hitboxHeight: 52,
      hitboxOffsetY: -56,
    },
    air: {
      windup: 0.07,
      active: 0.13,
      recovery: 0.14,
      damage: 9,
      knockback: 165,
      hitstun: 0.26,
      energyOnHit: 15,
      energyOnBlock: 6,
      reach: 120,
      hitboxHeight: 70,
      hitboxOffsetY: -130,
    },
  },
  earth: {
    forward: {
      windup: 0.12,
      active: 0.12,
      recovery: 0.19,
      damage: 12,
      knockback: 225,
      hitstun: 0.31,
      energyOnHit: 16,
      energyOnBlock: 7,
      reach: 146,
      hitboxHeight: 62,
      hitboxOffsetY: -142,
    },
    up: {
      windup: 0.11,
      active: 0.12,
      recovery: 0.19,
      damage: 11,
      knockback: 235,
      hitstun: 0.33,
      energyOnHit: 16,
      energyOnBlock: 7,
      reach: 120,
      hitboxHeight: 122,
      hitboxOffsetY: -218,
    },
    down: {
      windup: 0.11,
      active: 0.11,
      recovery: 0.18,
      damage: 10,
      knockback: 185,
      hitstun: 0.28,
      energyOnHit: 14,
      energyOnBlock: 6,
      reach: 136,
      hitboxHeight: 54,
      hitboxOffsetY: -56,
    },
    air: {
      windup: 0.1,
      active: 0.14,
      recovery: 0.16,
      damage: 11,
      knockback: 195,
      hitstun: 0.29,
      energyOnHit: 15,
      energyOnBlock: 6,
      reach: 128,
      hitboxHeight: 74,
      hitboxOffsetY: -132,
    },
  },
  water: {
    forward: {
      windup: 0.09,
      active: 0.11,
      recovery: 0.16,
      damage: 10,
      knockback: 190,
      hitstun: 0.28,
      energyOnHit: 16,
      energyOnBlock: 7,
      reach: 186,
      hitboxHeight: 44,
      hitboxOffsetY: -144,
    },
    up: {
      windup: 0.08,
      active: 0.11,
      recovery: 0.17,
      damage: 9,
      knockback: 205,
      hitstun: 0.3,
      energyOnHit: 16,
      energyOnBlock: 6,
      reach: 142,
      hitboxHeight: 118,
      hitboxOffsetY: -216,
    },
    down: {
      windup: 0.09,
      active: 0.1,
      recovery: 0.15,
      damage: 8,
      knockback: 155,
      hitstun: 0.25,
      energyOnHit: 14,
      energyOnBlock: 6,
      reach: 168,
      hitboxHeight: 48,
      hitboxOffsetY: -54,
    },
    air: {
      windup: 0.08,
      active: 0.13,
      recovery: 0.15,
      damage: 9,
      knockback: 170,
      hitstun: 0.27,
      energyOnHit: 15,
      energyOnBlock: 6,
      reach: 156,
      hitboxHeight: 66,
      hitboxOffsetY: -130,
    },
  },
  wind: {
    forward: {
      windup: 0.06,
      active: 0.09,
      recovery: 0.12,
      damage: 9,
      knockback: 145,
      hitstun: 0.24,
      energyOnHit: 15,
      energyOnBlock: 6,
      reach: 114,
      hitboxHeight: 56,
      hitboxOffsetY: -138,
    },
    up: {
      windup: 0.06,
      active: 0.1,
      recovery: 0.13,
      damage: 8,
      knockback: 185,
      hitstun: 0.28,
      energyOnHit: 15,
      energyOnBlock: 6,
      reach: 96,
      hitboxHeight: 112,
      hitboxOffsetY: -208,
    },
    down: {
      windup: 0.06,
      active: 0.09,
      recovery: 0.12,
      damage: 7,
      knockback: 115,
      hitstun: 0.22,
      energyOnHit: 13,
      energyOnBlock: 5,
      reach: 104,
      hitboxHeight: 50,
      hitboxOffsetY: -54,
    },
    air: {
      windup: 0.05,
      active: 0.13,
      recovery: 0.11,
      damage: 8,
      knockback: 140,
      hitstun: 0.24,
      energyOnHit: 14,
      energyOnBlock: 6,
      reach: 102,
      hitboxHeight: 68,
      hitboxOffsetY: -124,
    },
  },
  void: {
    forward: {
      windup: 0.08,
      active: 0.11,
      recovery: 0.15,
      damage: 11,
      knockback: 195,
      hitstun: 0.28,
      energyOnHit: 16,
      energyOnBlock: 7,
      reach: 148,
      hitboxHeight: 54,
      hitboxOffsetY: -146,
    },
    up: {
      windup: 0.08,
      active: 0.11,
      recovery: 0.15,
      damage: 10,
      knockback: 215,
      hitstun: 0.31,
      energyOnHit: 16,
      energyOnBlock: 7,
      reach: 120,
      hitboxHeight: 122,
      hitboxOffsetY: -218,
    },
    down: {
      windup: 0.08,
      active: 0.1,
      recovery: 0.14,
      damage: 9,
      knockback: 160,
      hitstun: 0.25,
      energyOnHit: 14,
      energyOnBlock: 6,
      reach: 136,
      hitboxHeight: 52,
      hitboxOffsetY: -56,
    },
    air: {
      windup: 0.07,
      active: 0.13,
      recovery: 0.14,
      damage: 10,
      knockback: 175,
      hitstun: 0.27,
      energyOnHit: 15,
      energyOnBlock: 6,
      reach: 130,
      hitboxHeight: 72,
      hitboxOffsetY: -134,
    },
  },
};

export const DIR_HEAVY_SPECS: Record<
  ElementStyle,
  Record<DirAttackVariant, AttackSpec>
> = {
  fire: {
    forward: {
      windup: 0.24,
      active: 0.13,
      recovery: 0.28,
      damage: 23,
      knockback: 420,
      hitstun: 0.42,
      energyOnHit: 30,
      energyOnBlock: 12,
      reach: 164,
      hitboxHeight: 96,
      hitboxOffsetY: -148,
    },
    up: {
      windup: 0.23,
      active: 0.14,
      recovery: 0.29,
      damage: 22,
      knockback: 360,
      hitstun: 0.43,
      energyOnHit: 29,
      energyOnBlock: 11,
      reach: 128,
      hitboxHeight: 132,
      hitboxOffsetY: -224,
    },
    down: {
      windup: 0.24,
      active: 0.13,
      recovery: 0.28,
      damage: 19,
      knockback: 365,
      hitstun: 0.4,
      energyOnHit: 26,
      energyOnBlock: 10,
      reach: 154,
      hitboxHeight: 54,
      hitboxOffsetY: -56,
    },
    air: {
      windup: 0.12,
      active: 0.36,
      recovery: 0.18,
      damage: 20,
      knockback: 350,
      hitstun: 0.4,
      energyOnHit: 27,
      energyOnBlock: 11,
      reach: 122,
      hitboxHeight: 108,
      hitboxOffsetY: -96,
    },
  },
  earth: {
    forward: {
      windup: 0.34,
      active: 0.15,
      recovery: 0.34,
      damage: 30,
      knockback: 525,
      hitstun: 0.5,
      energyOnHit: 34,
      energyOnBlock: 13,
      reach: 188,
      hitboxHeight: 106,
      hitboxOffsetY: -152,
    },
    up: {
      windup: 0.33,
      active: 0.15,
      recovery: 0.34,
      damage: 28,
      knockback: 440,
      hitstun: 0.5,
      energyOnHit: 32,
      energyOnBlock: 12,
      reach: 142,
      hitboxHeight: 138,
      hitboxOffsetY: -228,
    },
    down: {
      windup: 0.33,
      active: 0.14,
      recovery: 0.34,
      damage: 25,
      knockback: 455,
      hitstun: 0.46,
      energyOnHit: 30,
      energyOnBlock: 12,
      reach: 174,
      hitboxHeight: 56,
      hitboxOffsetY: -58,
    },
    air: {
      windup: 0.14,
      active: 0.38,
      recovery: 0.2,
      damage: 26,
      knockback: 420,
      hitstun: 0.46,
      energyOnHit: 30,
      energyOnBlock: 12,
      reach: 134,
      hitboxHeight: 114,
      hitboxOffsetY: -98,
    },
  },
  water: {
    forward: {
      windup: 0.26,
      active: 0.14,
      recovery: 0.28,
      damage: 22,
      knockback: 355,
      hitstun: 0.41,
      energyOnHit: 29,
      energyOnBlock: 11,
      reach: 212,
      hitboxHeight: 76,
      hitboxOffsetY: -146,
    },
    up: {
      windup: 0.25,
      active: 0.14,
      recovery: 0.28,
      damage: 21,
      knockback: 335,
      hitstun: 0.41,
      energyOnHit: 28,
      energyOnBlock: 11,
      reach: 154,
      hitboxHeight: 130,
      hitboxOffsetY: -224,
    },
    down: {
      windup: 0.26,
      active: 0.14,
      recovery: 0.28,
      damage: 19,
      knockback: 345,
      hitstun: 0.39,
      energyOnHit: 26,
      energyOnBlock: 10,
      reach: 194,
      hitboxHeight: 54,
      hitboxOffsetY: -56,
    },
    air: {
      windup: 0.12,
      active: 0.36,
      recovery: 0.18,
      damage: 20,
      knockback: 330,
      hitstun: 0.39,
      energyOnHit: 27,
      energyOnBlock: 10,
      reach: 138,
      hitboxHeight: 108,
      hitboxOffsetY: -96,
    },
  },
  wind: {
    forward: {
      windup: 0.18,
      active: 0.15,
      recovery: 0.22,
      damage: 21,
      knockback: 325,
      hitstun: 0.38,
      energyOnHit: 28,
      energyOnBlock: 11,
      reach: 142,
      hitboxHeight: 88,
      hitboxOffsetY: -144,
    },
    up: {
      windup: 0.17,
      active: 0.14,
      recovery: 0.22,
      damage: 20,
      knockback: 310,
      hitstun: 0.39,
      energyOnHit: 27,
      energyOnBlock: 10,
      reach: 116,
      hitboxHeight: 126,
      hitboxOffsetY: -218,
    },
    down: {
      windup: 0.18,
      active: 0.13,
      recovery: 0.22,
      damage: 17,
      knockback: 315,
      hitstun: 0.36,
      energyOnHit: 24,
      energyOnBlock: 10,
      reach: 128,
      hitboxHeight: 52,
      hitboxOffsetY: -54,
    },
    air: {
      windup: 0.1,
      active: 0.36,
      recovery: 0.16,
      damage: 19,
      knockback: 300,
      hitstun: 0.36,
      energyOnHit: 25,
      energyOnBlock: 10,
      reach: 110,
      hitboxHeight: 106,
      hitboxOffsetY: -94,
    },
  },
  void: {
    forward: {
      windup: 0.23,
      active: 0.14,
      recovery: 0.26,
      damage: 25,
      knockback: 440,
      hitstun: 0.44,
      energyOnHit: 30,
      energyOnBlock: 12,
      reach: 178,
      hitboxHeight: 100,
      hitboxOffsetY: -152,
    },
    up: {
      windup: 0.22,
      active: 0.14,
      recovery: 0.27,
      damage: 24,
      knockback: 390,
      hitstun: 0.44,
      energyOnHit: 29,
      energyOnBlock: 11,
      reach: 140,
      hitboxHeight: 134,
      hitboxOffsetY: -228,
    },
    down: {
      windup: 0.23,
      active: 0.13,
      recovery: 0.26,
      damage: 21,
      knockback: 395,
      hitstun: 0.42,
      energyOnHit: 27,
      energyOnBlock: 11,
      reach: 166,
      hitboxHeight: 54,
      hitboxOffsetY: -56,
    },
    air: {
      windup: 0.12,
      active: 0.36,
      recovery: 0.18,
      damage: 23,
      knockback: 380,
      hitstun: 0.42,
      energyOnHit: 28,
      energyOnBlock: 11,
      reach: 130,
      hitboxHeight: 110,
      hitboxOffsetY: -98,
    },
  },
};

export interface FighterSpec {
  style: ElementStyle;
  name: string;
  characterTitle: string;
  bio: string;
  title: string;
  weaponName: string;
  playstyleLine: string;
  surgeName: string;
  surgeSummary: string;
  accentPrimary: string;
  accentSecondary: string;
  eyeColor: string;
  maxHp: number;
  walkSpeed: number;
  jumpVelocity: number;
  light: AttackSpec;
  light2: AttackSpec;
  light3: AttackSpec;
  heavy: AttackSpec;
  surge: {
    windup: number;
    active: number;
    recovery: number;
    damage: number;
    knockback: number;
    hitstun: number;
  };
}

export const FIGHTER_SPECS: Record<ElementStyle, FighterSpec> = {
  fire: {
    style: 'fire',
    name: 'Kazan',
    characterTitle: 'The Ember Ronin',
    bio: 'A disciplined wandering swordsman whose blazing katana strikes with balanced speed and lethal precision.',
    title: 'Fire Style',
    weaponName: 'Katana',
    playstyleLine: 'Balanced speed, crisp recovery, and relentless dash pressure.',
    surgeName: 'Flame Dash',
    surgeSummary:
      'Dashes swiftly across the arena in a blazing streak, slicing the opponent from behind.',
    accentPrimary: '#ff5a1f',
    accentSecondary: '#ffb830',
    eyeColor: '#ff7b29',
    maxHp: 100,
    walkSpeed: 355,
    jumpVelocity: -775,
    light: {
      windup: 0.09,
      active: 0.1,
      recovery: 0.15,
      damage: 8,
      knockback: 135,
      hitstun: 0.24,
      energyOnHit: 14,
      energyOnBlock: 6,
      reach: 116,
      hitboxHeight: 38,
      hitboxOffsetY: -152,
    },
    light2: {
      windup: 0.08,
      active: 0.1,
      recovery: 0.16,
      damage: 10,
      knockback: 155,
      hitstun: 0.26,
      energyOnHit: 16,
      energyOnBlock: 7,
      reach: 122,
      hitboxHeight: 40,
      hitboxOffsetY: -154,
    },
    light3: {
      windup: 0.13,
      active: 0.12,
      recovery: 0.24,
      damage: 16,
      knockback: 360,
      hitstun: 0.38,
      energyOnHit: 26,
      energyOnBlock: 10,
      reach: 132,
      hitboxHeight: 104,
      hitboxOffsetY: -164,
    },
    heavy: {
      windup: 0.26,
      active: 0.12,
      recovery: 0.28,
      damage: 21,
      knockback: 380,
      hitstun: 0.4,
      energyOnHit: 28,
      energyOnBlock: 11,
      reach: 144,
      hitboxHeight: 102,
      hitboxOffsetY: -154,
    },
    surge: {
      windup: 0.2,
      active: 0.22,
      recovery: 0.22,
      damage: 32,
      knockback: 350,
      hitstun: 0.52,
    },
  },
  earth: {
    style: 'earth',
    name: 'Tetsu',
    characterTitle: 'The Stone Warden',
    bio: 'An immovable heavy-hitter who shatters enemy guards with seismic warhammer blows.',
    title: 'Earth Style',
    weaponName: 'Warhammer',
    playstyleLine: 'Deliberate wind-up with crushing damage, reach, and knockback.',
    surgeName: 'Seismic Slam',
    surgeSummary:
      'Crushes the dojo floor to unleash a low rock shockwave that damages and stuns.',
    accentPrimary: '#f59e0b',
    accentSecondary: '#fde047',
    eyeColor: '#fbbf24',
    maxHp: 112,
    walkSpeed: 285,
    jumpVelocity: -725,
    light: {
      windup: 0.13,
      active: 0.11,
      recovery: 0.18,
      damage: 10,
      knockback: 170,
      hitstun: 0.28,
      energyOnHit: 14,
      energyOnBlock: 6,
      reach: 128,
      hitboxHeight: 66,
      hitboxOffsetY: -124,
    },
    light2: {
      windup: 0.12,
      active: 0.11,
      recovery: 0.19,
      damage: 12,
      knockback: 195,
      hitstun: 0.3,
      energyOnHit: 16,
      energyOnBlock: 7,
      reach: 134,
      hitboxHeight: 38,
      hitboxOffsetY: -152,
    },
    light3: {
      windup: 0.18,
      active: 0.13,
      recovery: 0.28,
      damage: 20,
      knockback: 430,
      hitstun: 0.44,
      energyOnHit: 28,
      energyOnBlock: 11,
      reach: 148,
      hitboxHeight: 108,
      hitboxOffsetY: -164,
    },
    heavy: {
      windup: 0.36,
      active: 0.14,
      recovery: 0.34,
      damage: 28,
      knockback: 490,
      hitstun: 0.48,
      energyOnHit: 32,
      energyOnBlock: 12,
      reach: 168,
      hitboxHeight: 114,
      hitboxOffsetY: -156,
    },
    surge: {
      windup: 0.34,
      active: 0.12,
      recovery: 0.32,
      damage: 30,
      knockback: 320,
      hitstun: 0.45,
    },
  },
  water: {
    style: 'water',
    name: 'Kaito',
    characterTitle: 'The Tide Weaver',
    bio: 'A fluid mid-range master who controls arena spacing and yanks rivals off balance.',
    title: 'Water Style',
    weaponName: 'Chained Spear',
    playstyleLine: 'Long horizontal reach and fluid mid-range spacing control.',
    surgeName: 'Tidal Pull',
    surgeSummary:
      'Launches a glowing water whip across the arena, bursting on hit and yanking foes close.',
    accentPrimary: '#06b6d4',
    accentSecondary: '#67e8f9',
    eyeColor: '#22d3ee',
    maxHp: 102,
    walkSpeed: 335,
    jumpVelocity: -760,
    light: {
      windup: 0.1,
      active: 0.1,
      recovery: 0.15,
      damage: 8,
      knockback: 145,
      hitstun: 0.25,
      energyOnHit: 14,
      energyOnBlock: 6,
      reach: 164,
      hitboxHeight: 36,
      hitboxOffsetY: -150,
    },
    light2: {
      windup: 0.09,
      active: 0.11,
      recovery: 0.17,
      damage: 10,
      knockback: 165,
      hitstun: 0.27,
      energyOnHit: 16,
      energyOnBlock: 7,
      reach: 172,
      hitboxHeight: 38,
      hitboxOffsetY: -152,
    },
    light3: {
      windup: 0.15,
      active: 0.13,
      recovery: 0.25,
      damage: 17,
      knockback: 375,
      hitstun: 0.42,
      energyOnHit: 27,
      energyOnBlock: 10,
      reach: 184,
      hitboxHeight: 66,
      hitboxOffsetY: -70,
    },
    heavy: {
      windup: 0.27,
      active: 0.14,
      recovery: 0.28,
      damage: 20,
      knockback: 315,
      hitstun: 0.39,
      energyOnHit: 27,
      energyOnBlock: 10,
      reach: 188,
      hitboxHeight: 96,
      hitboxOffsetY: -146,
    },
    surge: {
      windup: 0.22,
      active: 0.16,
      recovery: 0.24,
      damage: 28,
      knockback: 0,
      hitstun: 0.56,
    },
  },
  wind: {
    style: 'wind',
    name: 'Hayate',
    characterTitle: 'The Phantom Gale',
    bio: 'A swift shadow assassin who overwhelms opponents with relentless close-range dagger flurries.',
    title: 'Wind Style',
    weaponName: 'Dual Daggers',
    playstyleLine: 'Highest agility, jump height, and rapid close-range combos.',
    surgeName: 'Gale Tempest',
    surgeSummary:
      'Summons a tall, fast whirlwind tornado across the floor for rapid multi-hit damage.',
    accentPrimary: '#34d399',
    accentSecondary: '#d1fae5',
    eyeColor: '#a7f3d0',
    maxHp: 94,
    walkSpeed: 425,
    jumpVelocity: -845,
    light: {
      windup: 0.06,
      active: 0.08,
      recovery: 0.11,
      damage: 7,
      knockback: 95,
      hitstun: 0.22,
      energyOnHit: 13,
      energyOnBlock: 5,
      reach: 90,
      hitboxHeight: 64,
      hitboxOffsetY: -122,
    },
    light2: {
      windup: 0.06,
      active: 0.08,
      recovery: 0.12,
      damage: 9,
      knockback: 115,
      hitstun: 0.24,
      energyOnHit: 15,
      energyOnBlock: 6,
      reach: 96,
      hitboxHeight: 36,
      hitboxOffsetY: -150,
    },
    light3: {
      windup: 0.1,
      active: 0.12,
      recovery: 0.21,
      damage: 15,
      knockback: 345,
      hitstun: 0.37,
      energyOnHit: 25,
      energyOnBlock: 9,
      reach: 112,
      hitboxHeight: 94,
      hitboxOffsetY: -154,
    },
    heavy: {
      windup: 0.19,
      active: 0.15,
      recovery: 0.22,
      damage: 19,
      knockback: 285,
      hitstun: 0.36,
      energyOnHit: 26,
      energyOnBlock: 10,
      reach: 118,
      hitboxHeight: 96,
      hitboxOffsetY: -150,
    },
    surge: {
      windup: 0.22,
      active: 0.14,
      recovery: 0.26,
      damage: 8,
      knockback: 320,
      hitstun: 0.28,
    },
  },
  void: {
    style: 'void',
    name: 'Kage',
    characterTitle: 'The Void Master',
    bio: 'Master of the Void Eclipse who cycles elemental stances and tears the arena apart.',
    title: 'Void Style',
    weaponName: 'Eclipse Blade',
    playstyleLine: 'Shifting elemental stances with overwhelming Eclipse Rift power.',
    surgeName: 'Eclipse Rift',
    surgeSummary:
      'Vanishes into void shadow, reappears high above center stage, and slams down with dual void shockwaves.',
    accentPrimary: '#c026d3',
    accentSecondary: '#f5d0fe',
    eyeColor: '#e879f9',
    maxHp: 125,
    walkSpeed: 365,
    jumpVelocity: -790,
    light: {
      windup: 0.09,
      active: 0.1,
      recovery: 0.14,
      damage: 9,
      knockback: 140,
      hitstun: 0.25,
      energyOnHit: 14,
      energyOnBlock: 6,
      reach: 128,
      hitboxHeight: 40,
      hitboxOffsetY: -154,
    },
    light2: {
      windup: 0.08,
      active: 0.1,
      recovery: 0.15,
      damage: 11,
      knockback: 165,
      hitstun: 0.27,
      energyOnHit: 16,
      energyOnBlock: 7,
      reach: 136,
      hitboxHeight: 42,
      hitboxOffsetY: -156,
    },
    light3: {
      windup: 0.12,
      active: 0.13,
      recovery: 0.22,
      damage: 18,
      knockback: 380,
      hitstun: 0.4,
      energyOnHit: 26,
      energyOnBlock: 10,
      reach: 148,
      hitboxHeight: 112,
      hitboxOffsetY: -168,
    },
    heavy: {
      windup: 0.24,
      active: 0.13,
      recovery: 0.26,
      damage: 23,
      knockback: 410,
      hitstun: 0.42,
      energyOnHit: 28,
      energyOnBlock: 11,
      reach: 158,
      hitboxHeight: 108,
      hitboxOffsetY: -158,
    },
    surge: {
      windup: 0.24,
      active: 0.44,
      recovery: 0.28,
      damage: 28,
      knockback: 390,
      hitstun: 0.48,
    },
  },
};
