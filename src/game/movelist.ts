import {
  DIR_HEAVY_SPECS,
  DIR_LIGHT_SPECS,
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
  GRAPPLE_SPECS,
  KICK_SPECS,
  MARTIAL_PERK_LIST,
  MARTIAL_PERK_SPECS,
  SIGNATURE_SKILL_SPECS,
  SKILL_COOLDOWN,
  THROW_COOLDOWN,
  THROW_SPECS,
  UNARMED_SPECS,
} from './constants';
import {DEFAULT_KEYBINDS, formatKeyCode, KeybindMap} from './keybinds';
import {
  MartialPerkId,
  PlayableElementStyle,
  WeaponEnchantment,
} from './types';

export type MovelistTabId = PlayableElementStyle | 'universal';

export type MovePreviewId =
  | 'light'
  | 'combo3'
  | 'dir_lights'
  | 'heavy'
  | 'dir_heavies'
  | 'throw'
  | 'skill'
  | 'surge'
  | 'kick_stand'
  | 'kick_sweep'
  | 'kick_jump'
  | 'grapple_forward'
  | 'grapple_back'
  | 'block'
  | 'wakeup'
  | 'dodge'
  | 'crouch'
  | 'clash'
  | 'disarmed'
  | 'enchant_lifesteal'
  | 'enchant_overcharge'
  | 'enchant_iron_will';

export interface MoveEntrySpec {
  id: MovePreviewId;
  name: string;
  category: string;
  keys: string[];
  touchHint: string;
  damageLabel: string;
  timingLabel: string;
  description: string;
  comboSteps?: string[];
  isSignature?: boolean;
}

export interface FighterMovelistProfile {
  style: PlayableElementStyle;
  stats: {
    speed: 1 | 2 | 3 | 4 | 5;
    reach: 1 | 2 | 3 | 4 | 5;
    power: 1 | 2 | 3 | 4 | 5;
  };
  moves: MoveEntrySpec[];
}

function ms(seconds: number): string {
  return `${Math.round(seconds * 1000)}ms`;
}

export function getFighterMovesForKeybinds(
  style: PlayableElementStyle,
  keybinds: KeybindMap = DEFAULT_KEYBINDS.single,
): MoveEntrySpec[] {
  const spec = FIGHTER_SPECS[style];
  const comboDamage =
    spec.light.damage + spec.light2.damage + spec.light3.damage;

  const lightKey = formatKeyCode(keybinds.light);
  const heavyKey = formatKeyCode(keybinds.heavy);
  const upKey = formatKeyCode(keybinds.up);
  const downKey = formatKeyCode(keybinds.down);
  const leftKey = formatKeyCode(keybinds.left);
  const rightKey = formatKeyCode(keybinds.right);
  const throwKey = formatKeyCode(keybinds.throw);
  const skillKey = formatKeyCode(keybinds.skill);
  const surgeKey = formatKeyCode(keybinds.surge);
  const dirLights = DIR_LIGHT_SPECS[style];
  const dirHeavies = DIR_HEAVY_SPECS[style];

  const comboStepsMap: Record<PlayableElementStyle, string[]> = {
    fire: [
      `1. Horizontal Katana Slash (${spec.light.damage} dmg)`,
      `2. Reverse Rising Cut (${spec.light2.damage} dmg)`,
      `3. Spinning Upward Finisher (${spec.light3.damage} dmg · High launch & Head Hit threat)`,
    ],
    earth: [
      `1. Crushing Forehand Swing (${spec.light.damage} dmg)`,
      `2. Reverse Warhammer Backhand (${spec.light2.damage} dmg)`,
      `3. Seismic Hammer Uppercut (${spec.light3.damage} dmg · Massive knockback)`,
    ],
    water: [
      `1. Long-Range Spear Thrust (${spec.light.damage} dmg)`,
      `2. Diagonal Spear Flick (${spec.light2.damage} dmg)`,
      `3. Low Sweeping Spear Trip (${spec.light3.damage} dmg · Wide floor knockdown)`,
    ],
    wind: [
      `1. Rapid Lead Dagger Jab (${spec.light.damage} dmg)`,
      `2. Off-Hand Reverse Whip (${spec.light2.damage} dmg)`,
      `3. Twin-Dagger Cross Slash (${spec.light3.damage} dmg · Fast burst knockback)`,
    ],
    lightning: [
      `1. Long Bo Staff Thrust (${spec.light.damage} dmg)`,
      `2. Overhead Twirling Staff Strike (${spec.light2.damage} dmg)`,
      `3. Spinning Tempest Sweep (${spec.light3.damage} dmg · Wide electric arc & knockback)`,
    ],
    ice: [
      `1. Quick Lead Sai Thrust (${spec.light.damage} dmg)`,
      `2. Off-Hand Crossed Hook (${spec.light2.damage} dmg)`,
      `3. Twin-Sai Frost Scissor (${spec.light3.damage} dmg · Crisp launch knockback)`,
    ],
    light: [
      `1. Whipping Nunchaku Snap (${spec.light.damage} dmg)`,
      `2. Reverse Chain Figure-Eight (${spec.light2.damage} dmg)`,
      `3. Radiant Solar Whirl Finisher (${spec.light3.damage} dmg · High Surge flow & launch)`,
    ],
    void: [
      `1. Eclipse Blade Slash (${spec.light.damage} dmg)`,
      `2. Reverse Shadow Cut (${spec.light2.damage} dmg)`,
      `3. Void Crescent Finisher (${spec.light3.damage} dmg · High knockback & Head Hit threat)`,
    ],
  };

  const surgeEffects: Record<PlayableElementStyle, string> = {
    fire: `${spec.surgeSummary} Pierces standard guards.`,
    earth: `${spec.surgeSummary} Travels across the floor and pierces standard guards.`,
    water: `${spec.surgeSummary} Long-range lash that pierces standard guards.`,
    wind: `${spec.surgeSummary} Multi-hit cyclone that pierces standard guards.`,
    lightning: `${spec.surgeSummary} Pierces standard guards and delivers heavy electric stun.`,
    ice: `${spec.surgeSummary} Pierces standard guards and chills rivals for 2.5s.`,
    light: `${spec.surgeSummary} Wide solar beam that pierces standard guards.`,
    void: `${spec.surgeSummary} Dual-sided rift shockwaves pierce standard guards.`,
  };

  const throwSpec = THROW_SPECS[style];

  return [
    {
      id: 'light',
      name: 'Light Attack',
      category: 'Fast Opener',
      keys: [lightKey],
      touchHint: 'Touch: LIGHT',
      damageLabel: `${spec.light.damage} DMG · +${spec.light.energyOnHit}% Surge`,
      timingLabel: `Windup ${ms(spec.light.windup)} · Reach ${spec.light.reach}px`,
      description: `Fast opening ${spec.weaponName.toLowerCase()} strike that safely checks approaches and builds Elemental Surge energy.`,
    },
    {
      id: 'combo3',
      name: '3-Hit Martial Arts Combo',
      category: 'Combo String',
      keys: [`${lightKey} → ${lightKey} → ${lightKey}`],
      touchHint: 'Touch: LIGHT × 3',
      damageLabel: `${comboDamage} Total DMG · +${spec.light.energyOnHit + spec.light2.energyOnHit + spec.light3.energyOnHit}% Surge`,
      timingLabel: `Chain within ${ms(0.28)} on hit`,
      description: `Rhythmic 3-step weapon string ending in ${spec.name}'s signature finisher. Finisher also triggers Lifesteal healing.`,
      comboSteps: comboStepsMap[style],
    },
    {
      id: 'dir_lights',
      name: 'Directional Light Attacks',
      category: 'Armed & Unarmed Variants',
      keys: [
        `${leftKey}/${rightKey} + ${lightKey}`,
        `${upKey} + ${lightKey}`,
        `${downKey} + ${lightKey}`,
        `Air + ${lightKey}`,
      ],
      touchHint: 'Pad Dir + LIGHT',
      damageLabel: `${dirLights.down.damage}–${dirLights.forward.damage} DMG · +${dirLights.forward.energyOnHit}% Surge`,
      timingLabel: `Low ${dirLights.down.damage} · Anti-Air ${dirLights.up.damage} · Fwd ${dirLights.forward.damage}`,
      description: `Directional Light inputs adapt whether armed or disarmed—covering advancing lunges, rising anti-airs, low guards, and mid-air swipes.`,
      comboSteps: [
        `Forward + ${lightKey}: Lunging ${spec.weaponName} Strike (${dirLights.forward.damage} DMG) / Double-Jab & Palm Thrust unarmed`,
        `Up + ${lightKey}: Rising Anti-Air Slash (${dirLights.up.damage} DMG · Hits jumpers & Head) / Rising Uppercut unarmed`,
        `Down + ${lightKey}: Low Ankle Slash (${dirLights.down.damage} DMG · Forces crouch block) / Crouching Low Jab unarmed`,
        `Air + ${lightKey}: Mid-Air Weapon Swipe (${dirLights.air.damage} DMG) / Flying Punch unarmed`,
      ],
    },
    {
      id: 'heavy',
      name: 'Heavy Attack',
      category: 'Power Strike',
      keys: [heavyKey],
      touchHint: 'Touch: HEAVY',
      damageLabel: `${spec.heavy.damage} DMG · 25% Base Crit`,
      timingLabel: `Windup ${ms(spec.heavy.windup)} · Reach ${spec.heavy.reach}px`,
      description: `Telegraphed high-impact ${spec.weaponName.toLowerCase()} blow with heavy knockback, elevated Critical Hit chance, and 25% Weapon Disarm potential.`,
    },
    {
      id: 'dir_heavies',
      name: 'Directional Heavy Attacks',
      category: 'Power & Dive Variants',
      keys: [
        `${leftKey}/${rightKey} + ${heavyKey}`,
        `${upKey} + ${heavyKey}`,
        `${downKey} + ${heavyKey}`,
        `Air + ${heavyKey}`,
      ],
      touchHint: 'Pad Dir + HEAVY',
      damageLabel: `${dirHeavies.down.damage}–${dirHeavies.forward.damage} DMG · Crit & Disarm`,
      timingLabel: `Windup ${ms(dirHeavies.forward.windup)} · Air Dive Slam`,
      description: `Heavy directional attacks preserve full Critical Hit and Weapon Disarm potential across ground, anti-air, low, and diving aerial angles.`,
      comboSteps: [
        `Forward + ${heavyKey}: Power Cleave (${dirHeavies.forward.damage} DMG) / Spinning Elbow Strike unarmed`,
        `Up + ${heavyKey}: Overhead Head-Hunter Launcher (${dirHeavies.up.damage} DMG) / Dragon Uppercut unarmed`,
        `Down + ${heavyKey}: Heavy Low Sweep (${dirHeavies.down.damage} DMG · Sweep Knockdown; crouch-block ↓+Away)`,
        `Air + ${heavyKey}: Diving Floor Slam (${dirHeavies.air.damage} DMG · Emits elemental shock burst on landing)`,
      ],
    },
    {
      id: 'throw',
      name: throwSpec.name,
      category: 'Tactical Throwing Weapon',
      keys: [throwKey],
      touchHint: 'Touch: THROW',
      damageLabel: `${throwSpec.damage} DMG · 0 Chip on Block`,
      timingLabel: `${THROW_COOLDOWN.toFixed(0)}s Cooldown · Usable Disarmed`,
      description: `${throwSpec.summary} Usable even while disarmed, deals 0 damage on guard, and can be deflected mid-air by a timed Light or Heavy swing.`,
    },
    {
      id: 'skill',
      name: SIGNATURE_SKILL_SPECS[style].name,
      category: 'Active Signature Skill',
      keys: [skillKey],
      touchHint: 'Touch: SKILL',
      damageLabel: SIGNATURE_SKILL_SPECS[style].damageLabel,
      timingLabel: `${SKILL_COOLDOWN.toFixed(0)}s Cooldown · Usable Disarmed`,
      description: SIGNATURE_SKILL_SPECS[style].summary,
      isSignature: true,
    },
    {
      id: 'surge',
      name: spec.surgeName,
      category: 'Elemental Surge · 100% Energy',
      keys: [surgeKey],
      touchHint: 'Touch: SURGE',
      damageLabel:
        style === 'wind'
          ? 'Up to 32 DMG (4×8 Hits)'
          : `${spec.surge.damage} DMG · Block-Piercing`,
      timingLabel: `Windup ${ms(spec.surge.windup)} · Guard Break`,
      description: surgeEffects[style],
      isSignature: true,
    },
  ];
}

export const FIGHTER_MOVELIST: Record<
  PlayableElementStyle,
  FighterMovelistProfile
> = {
  fire: {
    style: 'fire',
    stats: {speed: 4, reach: 3, power: 3},
    moves: getFighterMovesForKeybinds('fire'),
  },
  earth: {
    style: 'earth',
    stats: {speed: 2, reach: 4, power: 5},
    moves: getFighterMovesForKeybinds('earth'),
  },
  water: {
    style: 'water',
    stats: {speed: 3, reach: 5, power: 3},
    moves: getFighterMovesForKeybinds('water'),
  },
  wind: {
    style: 'wind',
    stats: {speed: 5, reach: 2, power: 3},
    moves: getFighterMovesForKeybinds('wind'),
  },
  lightning: {
    style: 'lightning',
    stats: {speed: 4, reach: 4, power: 3},
    moves: getFighterMovesForKeybinds('lightning'),
  },
  ice: {
    style: 'ice',
    stats: {speed: 4, reach: 3, power: 3},
    moves: getFighterMovesForKeybinds('ice'),
  },
  light: {
    style: 'light',
    stats: {speed: 4, reach: 3, power: 3},
    moves: getFighterMovesForKeybinds('light'),
  },
  void: {
    style: 'void',
    stats: {speed: 4, reach: 4, power: 4},
    moves: getFighterMovesForKeybinds('void'),
  },
};

export function getUniversalKickMovesForKeybinds(
  keybinds: KeybindMap = DEFAULT_KEYBINDS.single,
): MoveEntrySpec[] {
  const kickKey = formatKeyCode(keybinds.kick);
  const downKey = formatKeyCode(keybinds.down);
  const upKey = formatKeyCode(keybinds.up);

  return [
    {
      id: 'kick_stand',
      name: 'Standing Snap Kick',
      category: 'Directional Kick',
      keys: [kickKey],
      touchHint: 'Touch: KICK',
      damageLabel: `${KICK_SPECS.kick_stand.damage} DMG · Fast Interrupt`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_stand.windup)} · Reach ${KICK_SPECS.kick_stand.reach}px`,
      description:
        'Ultra-fast close-range snap kick with minimal startup. Pushes rivals back and interrupts slow Heavy wind-ups.',
    },
    {
      id: 'kick_sweep',
      name: 'Low Sweep Kick',
      category: 'Crouching Sweep Knockdown',
      keys: [`${downKey} + ${kickKey}`],
      touchHint: 'Touch: ↓ + KICK',
      damageLabel: `${KICK_SPECS.kick_sweep.damage} DMG · Hard Knockdown`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_sweep.windup)} · Hits Low`,
      description:
        'Spinning floor sweep performed while crouching. Trips grounded rivals off their feet unless crouch-blocked (↓ + Away) or absorbed by poise armor.',
    },
    {
      id: 'kick_jump',
      name: 'Flying Jump Kick',
      category: 'Aerial Dive Kick',
      keys: [`Air (${upKey}) + ${kickKey}`],
      touchHint: 'Touch: Jump + KICK',
      damageLabel: `${KICK_SPECS.kick_jump.damage} DMG · Head Hit Threat`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_jump.windup)} · Forward Dive`,
      description:
        'Angled downward aerial kick carrying forward momentum. Strikes jumping foes or lands devastating 1.25× Head Hits on grounded rivals.',
    },
  ];
}

export function getUniversalCombatMechanicsForKeybinds(
  keybinds: KeybindMap = DEFAULT_KEYBINDS.single,
): MoveEntrySpec[] {
  const leftKey = formatKeyCode(keybinds.left);
  const rightKey = formatKeyCode(keybinds.right);
  const downKey = formatKeyCode(keybinds.down);
  const lightKey = formatKeyCode(keybinds.light);
  const heavyKey = formatKeyCode(keybinds.heavy);
  const kickKey = formatKeyCode(keybinds.kick);
  const grappleKey = formatKeyCode(keybinds.grapple);

  return [
    {
      id: 'grapple_forward',
      name: 'Martial Throw (Forward Toss)',
      category: 'Close-Range Grapple',
      keys: [grappleKey, `${lightKey} + ${kickKey}`],
      touchHint: 'Touch: GRAB',
      damageLabel: `${GRAPPLE_SPECS.damage} DMG · Unblockable (+${GRAPPLE_SPECS.energyGain}% Surge)`,
      timingLabel: `Range ${GRAPPLE_SPECS.range}px · ${ms(GRAPPLE_SPECS.techWindow)} Tech Window`,
      description:
        'Breaks standard guards at close range to slam grounded foes forward onto the mat. Defenders can break free within 0.20s by pressing Grab or Light+Kick (Throw Tech).',
    },
    {
      id: 'grapple_back',
      name: 'Back Suplex Throw',
      category: 'Directional Grapple',
      keys: [`Away + ${grappleKey}`, `Away + ${lightKey} + ${kickKey}`],
      touchHint: 'Touch: Away + GRAB',
      damageLabel: `${GRAPPLE_SPECS.damage} DMG · Side Switch (+${GRAPPLE_SPECS.energyGain}% Surge)`,
      timingLabel: `Range ${GRAPPLE_SPECS.range}px · Corner Escape`,
      description:
        'Hold Away from a close grounded rival while pressing Grab (or Light+Kick) to arch backward and flip them over your shoulder behind you.',
    },
    {
      id: 'block',
      name: 'Directional & Crouch Guard',
      category: 'Defense',
      keys: [`Away (${leftKey} / ${rightKey})`, `${downKey} + Away`],
      touchHint: 'Touch: Away / ↓+Away',
      damageLabel: 'Blocks 80% DMG',
      timingLabel: 'Standing vs High · Crouch vs Sweeps',
      description:
        'Hold Away to block standing and jumping strikes by 80%. Hold Down + Away to crouch-block Low Sweeps and crouching attacks.',
    },
    {
      id: 'wakeup',
      name: 'Knockdown & Wakeup Options',
      category: 'Ground Recovery',
      keys: ['Neutral', `${leftKey} / ${rightKey}`, kickKey],
      touchHint: 'Idle / ←→ Roll / KICK',
      damageLabel: '0.65s Ground i-Frames · 10 DMG Kick',
      timingLabel: 'Stand / Tech Roll / Wakeup Kick',
      description:
        'Swept fighters gain 0.65s of floor and get-up invulnerability. Leave inputs neutral to stand, hold Left/Right to Tech Roll past corner pressure, or press Kick for a rising Wakeup Kick.',
    },
    {
      id: 'dodge',
      name: 'Shadow-Step Dodge',
      category: 'Evasion',
      keys: [`2× ${leftKey}`, `2× ${rightKey}`],
      touchHint: 'Touch: 2× Pad',
      damageLabel: 'Invulnerable Dash',
      timingLabel: '190ms i-Frames · 1.5s Cooldown',
      description:
        'Double-tap Left or Right to phase through enemies and projectiles with afterimage invulnerability frames.',
    },
    {
      id: 'crouch',
      name: 'Ducking & Head Hits',
      category: 'Spacing & Precision',
      keys: [downKey],
      touchHint: 'Touch: Pad Down',
      damageLabel: '1.25× Head Hit Bonus',
      timingLabel: 'Lowers Head Hurtbox',
      description:
        'High slashes and Flying Jump Kicks hitting the head deal 1.25× damage. Hold Down to duck cleanly beneath high horizontal swings.',
    },
    {
      id: 'clash',
      name: 'Mid-Fight Weapon Clashes',
      category: 'Counter Clash',
      keys: ['Simultaneous Hit'],
      touchHint: 'Matching Swing',
      damageLabel: '0 DMG · +10% Surge Each',
      timingLabel: 'Spark Shockwave + Reset',
      description:
        'When both fighters strike with weapons during active frames, steel clashes in a burst of sparks, pushing both back safely with +10% Surge energy.',
    },
    {
      id: 'disarmed',
      name: 'Disarmed Bare-Handed Combat',
      category: '8-Second Shock State',
      keys: [`${lightKey} (×3)`, heavyKey],
      touchHint: 'Touch: LIGHT / HEAVY',
      damageLabel: `${UNARMED_SPECS.light.damage}/${UNARMED_SPECS.light2.damage}/${UNARMED_SPECS.light3.damage} Jab-Cross-Uppercut · ${UNARMED_SPECS.heavy.damage} Heavy`,
      timingLabel: '8.0s Until Weapon Returns',
      description:
        'Heavy Attacks carry a 25% chance to shock and disarm the opponent for 8 seconds. Disarmed fighters switch to fast martial punches, rising uppercuts, and kicks.',
    },
  ];
}

export const UNIVERSAL_KICK_MOVES: MoveEntrySpec[] =
  getUniversalKickMovesForKeybinds();

export const UNIVERSAL_COMBAT_MECHANICS: MoveEntrySpec[] =
  getUniversalCombatMechanicsForKeybinds();

export const UNIVERSAL_ENCHANTMENTS: Array<
  MoveEntrySpec & {enchantment: WeaponEnchantment; auraColor: string}
> = [
  {
    id: 'enchant_lifesteal',
    enchantment: 'lifesteal',
    auraColor: ENCHANTMENT_SPECS.lifesteal.color,
    name: ENCHANTMENT_SPECS.lifesteal.name,
    category: ENCHANTMENT_SPECS.lifesteal.auraLabel,
    keys: ['Pre-Match Aura'],
    touchHint: 'Heavy & Combo 3',
    damageLabel: 'Heals 25% of DMG',
    timingLabel: 'Active on Finisher & Heavy',
    description: ENCHANTMENT_SPECS.lifesteal.summary,
  },
  {
    id: 'enchant_overcharge',
    enchantment: 'overcharge',
    auraColor: ENCHANTMENT_SPECS.overcharge.color,
    name: ENCHANTMENT_SPECS.overcharge.name,
    category: ENCHANTMENT_SPECS.overcharge.auraLabel,
    keys: ['Pre-Match Aura'],
    touchHint: 'Fast Surge Charge',
    damageLabel: '+30% Surge Gain',
    timingLabel: 'On Hit & On Block',
    description: ENCHANTMENT_SPECS.overcharge.summary,
  },
  {
    id: 'enchant_iron_will',
    enchantment: 'iron_will',
    auraColor: ENCHANTMENT_SPECS.iron_will.color,
    name: ENCHANTMENT_SPECS.iron_will.name,
    category: ENCHANTMENT_SPECS.iron_will.auraLabel,
    keys: ['Pre-Match Aura'],
    touchHint: 'Heavy Windup Poise',
    damageLabel: 'Absorbs 1 Light Hit',
    timingLabel: '4.0s Cooldown',
    description: ENCHANTMENT_SPECS.iron_will.summary,
  },
];

export const UNIVERSAL_PERKS: Array<{
  id: MartialPerkId;
  name: string;
  tag: string;
  summary: string;
  accent: string;
}> = MARTIAL_PERK_LIST.map((id) => MARTIAL_PERK_SPECS[id]);
