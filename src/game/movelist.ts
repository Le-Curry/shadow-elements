import {
  DIR_HEAVY_SPECS,
  DIR_LIGHT_SPECS,
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
  GRAPPLE_SPECS,
  KICK_CHAIN_SPECS,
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
  | 'light_forward'
  | 'light_up'
  | 'light_down'
  | 'light_air'
  | 'dir_lights'
  | 'heavy'
  | 'heavy_forward'
  | 'heavy_up'
  | 'heavy_down'
  | 'heavy_air'
  | 'dir_heavies'
  | 'throw'
  | 'skill'
  | 'surge'
  | 'kick_stand'
  | 'kick_chain'
  | 'kick_knee'
  | 'kick_back_heel'
  | 'kick_sweep'
  | 'kick_handstand_sweep'
  | 'kick_jump'
  | 'kick_backflip'
  | 'kick_wall_jump'
  | 'dynamic_cancel'
  | 'dynamic_cancel_sweep'
  | 'dynamic_cancel_launcher'
  | 'grapple_forward'
  | 'grapple_back'
  | 'grapple_tech'
  | 'block'
  | 'crouch_block'
  | 'parry'
  | 'wakeup'
  | 'wakeup_stand'
  | 'wakeup_roll'
  | 'wakeup_kick'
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

  const kickKey = formatKeyCode(keybinds.kick);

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
      id: 'light_forward',
      name: 'Forward Light — Lunging Strike',
      category: 'Directional Light · Advancing',
      keys: [`Fwd (${leftKey}/${rightKey}) + ${lightKey}`],
      touchHint: 'Touch: Fwd + LIGHT',
      damageLabel: `${dirLights.forward.damage} DMG · +${dirLights.forward.energyOnHit}% Surge`,
      timingLabel: `Windup ${ms(dirLights.forward.windup)} · Reach ${dirLights.forward.reach}px`,
      description: `Advancing ${spec.weaponName.toLowerCase()} lunge that closes distance quickly. Becomes a Double-Jab & Palm Thrust while unarmed.`,
    },
    {
      id: 'light_up',
      name: 'Up Light — Rising Anti-Air',
      category: 'Directional Light · Anti-Air',
      keys: [`${upKey} + ${lightKey}`],
      touchHint: 'Touch: ↑ + LIGHT',
      damageLabel: `${dirLights.up.damage} DMG · Head Hit Threat`,
      timingLabel: `Windup ${ms(dirLights.up.windup)} · Hits Jumpers`,
      description: `Upward ${spec.weaponName.toLowerCase()} slash that snipes airborne rivals and threatens 1.25× Head Hits. Becomes a Rising Uppercut unarmed.`,
    },
    {
      id: 'light_down',
      name: 'Down Light — Low Ankle Slash',
      category: 'Directional Light · Low',
      keys: [`${downKey} + ${lightKey}`],
      touchHint: 'Touch: ↓ + LIGHT',
      damageLabel: `${dirLights.down.damage} DMG · Forces Crouch Guard`,
      timingLabel: `Windup ${ms(dirLights.down.windup)} · Low Profile`,
      description: `Quick low-profile strike targeting the shins to beat standing guard. Becomes a Crouching Low Jab unarmed.`,
    },
    {
      id: 'light_air',
      name: 'Air Light — Mid-Air Swipe',
      category: 'Directional Light · Aerial',
      keys: [`Air (${upKey}) + ${lightKey}`],
      touchHint: 'Touch: Jump + LIGHT',
      damageLabel: `${dirLights.air.damage} DMG · Fast Air Check`,
      timingLabel: `Windup ${ms(dirLights.air.windup)} · Air-to-Air`,
      description: `Crisp airborne ${spec.weaponName.toLowerCase()} swipe for winning air-to-air exchanges or following up a Jump Cancel. Becomes a Flying Punch unarmed.`,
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
      id: 'heavy_forward',
      name: 'Forward Heavy — Power Cleave',
      category: 'Directional Heavy · Breaker',
      keys: [`Fwd (${leftKey}/${rightKey}) + ${heavyKey}`],
      touchHint: 'Touch: Fwd + HEAVY',
      damageLabel: `${dirHeavies.forward.damage} DMG · Crit & Disarm`,
      timingLabel: `Windup ${ms(dirHeavies.forward.windup)} · Reach ${dirHeavies.forward.reach}px`,
      description: `Stepping power cleave with high knockback and full 25% Weapon Disarm chance. Becomes a Spinning Elbow Strike unarmed.`,
    },
    {
      id: 'heavy_up',
      name: 'Up Heavy — Overhead Launcher',
      category: 'Directional Heavy · Launcher',
      keys: [`${upKey} + ${heavyKey}`],
      touchHint: 'Touch: ↑ + HEAVY',
      damageLabel: `${dirHeavies.up.damage} DMG · Jump-Cancelable`,
      timingLabel: `Windup ${ms(dirHeavies.up.windup)} · Launches Foe`,
      description: `Skyward head-hunter strike that pops foes into the air and can be Jump-Canceled on hit into aerial juggles. Becomes a Dragon Uppercut unarmed.`,
    },
    {
      id: 'heavy_down',
      name: 'Down Heavy — Heavy Low Sweep',
      category: 'Directional Heavy · Knockdown',
      keys: [`${downKey} + ${heavyKey}`],
      touchHint: 'Touch: ↓ + HEAVY',
      damageLabel: `${dirHeavies.down.damage} DMG · Hard Knockdown`,
      timingLabel: `Windup ${ms(dirHeavies.down.windup)} · Hits Low`,
      description: `Crushing low floor sweep that trips grounded rivals into a hard knockdown unless crouch-blocked (↓ + Away).`,
    },
    {
      id: 'heavy_air',
      name: 'Air Heavy — Diving Floor Slam',
      category: 'Directional Heavy · Aerial Slam',
      keys: [`Air (${upKey}) + ${heavyKey}`],
      touchHint: 'Touch: Jump + HEAVY',
      damageLabel: `${dirHeavies.air.damage} DMG · Shock Burst`,
      timingLabel: `Windup ${ms(dirHeavies.air.windup)} · Ground Impact`,
      description: `Plunging downward slam that crashes onto the mat and emits an elemental shockwave burst on landing.`,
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
      timingLabel: `0.95s Super-Freeze · Guard Break`,
      description: surgeEffects[style],
      isSignature: true,
    },
    {
      id: 'dynamic_cancel',
      name: 'Cancel Route: Stagger Breaker',
      category: 'Dynamic Cancel · +10% Surge',
      keys: [`${lightKey} → Fwd+${kickKey} → Fwd+${heavyKey}`],
      touchHint: 'LIGHT → Fwd+KICK → Fwd+HEAVY',
      damageLabel: '3-Type Mix · +10% Surge Bonus',
      timingLabel: '120ms Buffer · Cancel on Hit',
      description: `Open with a quick Light, cancel directly into Close-Range Knee Strike for crumple hit-stun, then finish with a stepping Forward Heavy Power Cleave.`,
      isSignature: true,
    },
    {
      id: 'dynamic_cancel_sweep',
      name: 'Cancel Route: Low-Profile Sweep',
      category: 'Dynamic Cancel · Hard Knockdown',
      keys: [`Fwd+${lightKey} → ${downKey}+Fwd+${kickKey} → ${downKey}+${heavyKey}`],
      touchHint: 'Fwd+LIGHT → ↘+KICK → ↓+HEAVY',
      damageLabel: 'Low Mixup · Floor Knockdown',
      timingLabel: '120ms Buffer · Ducks Highs',
      description: `Close space with a lunging Forward Light, drop into a Handstand Windmill Sweep that trips the target, and seal with a crushing Heavy Low Sweep.`,
      isSignature: true,
    },
    {
      id: 'dynamic_cancel_launcher',
      name: 'Cancel Route: Aerial Launcher',
      category: 'Dynamic Cancel · Jump Cancel',
      keys: [`${lightKey} → ${upKey}+${heavyKey} → ${upKey} → Air ${kickKey}`],
      touchHint: 'LIGHT → ↑+HEAVY → JUMP → KICK',
      damageLabel: 'Aerial Juggle · Head Hit Bonus',
      timingLabel: 'Jump-Cancel on Launcher Hit',
      description: `Confirm a Light into Up + Heavy Overhead Launcher, immediately tap Jump to chase the airborne rival, and spike them down with a Flying Jump Kick.`,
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
  const lightKey = formatKeyCode(keybinds.light);
  const heavyKey = formatKeyCode(keybinds.heavy);
  const kickKey = formatKeyCode(keybinds.kick);
  const skillKey = formatKeyCode(keybinds.skill);
  const leftKey = formatKeyCode(keybinds.left);
  const rightKey = formatKeyCode(keybinds.right);
  const downKey = formatKeyCode(keybinds.down);
  const upKey = formatKeyCode(keybinds.up);
  const chainDmg =
    KICK_CHAIN_SPECS[1].damage +
    KICK_CHAIN_SPECS[2].damage +
    KICK_CHAIN_SPECS[3].damage;

  return [
    {
      id: 'kick_stand',
      name: 'Standing Snap Kick',
      category: 'Fast Opener / Chain I',
      keys: [kickKey],
      touchHint: 'Touch: KICK',
      damageLabel: `${KICK_SPECS.kick_stand.damage} DMG · Fast Interrupt`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_stand.windup)} · Reach ${KICK_SPECS.kick_stand.reach}px`,
      description:
        'Ultra-fast close-range snap kick with minimal startup. Interrupts slow Heavy wind-ups and cancels directly into Heavy, Signature Skill, or the 3-Hit Kick Chain.',
    },
    {
      id: 'kick_chain',
      name: '3-Hit Kick Chain',
      category: 'Acrobatic Martial Chain',
      keys: [`${kickKey} → ${kickKey} → ${kickKey}`],
      touchHint: 'Touch: KICK × 3',
      damageLabel: `${chainDmg} Total DMG · Overhead Slam`,
      timingLabel: 'Snap → Roundhouse → Crescent Axe',
      description:
        'Fluid 3-hit martial arts kick combo usable armed or unarmed. The final Overhead Crescent Axe Kick slams airborne or standing foes downward.',
      comboSteps: [
        `Hit 1 — Standing Snap Kick (${KICK_CHAIN_SPECS[1].damage} DMG · ${ms(KICK_CHAIN_SPECS[1].windup)} startup)`,
        `Hit 2 — Spinning Roundhouse Kick (${KICK_CHAIN_SPECS[2].damage} DMG · ${KICK_CHAIN_SPECS[2].reach}px wide arc)`,
        `Hit 3 — Overhead Crescent Axe Kick (${KICK_CHAIN_SPECS[3].damage} DMG · slams airborne foes down)`,
      ],
    },
    {
      id: 'kick_knee',
      name: 'Close-Range Knee Strike',
      category: 'Crumple Stagger ("Sucker Kick")',
      keys: [`Fwd (${leftKey}/${rightKey}) + ${kickKey}`],
      touchHint: 'Touch: Fwd + KICK (Close)',
      damageLabel: `${KICK_SPECS.kick_knee.damage} DMG · Long Crumple Stun`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_knee.windup)} · Close Range`,
      description:
        'Fast lunging gut-knee executed at close range. Inflicts brief crumple hit-stun with minimal pushback, opening wide cancels into Heavy attacks, Launchers, or Signature Skills.',
    },
    {
      id: 'kick_back_heel',
      name: 'Spinning Back Heel Kick',
      category: 'Counter-Spin Kick',
      keys: [`Back + ${kickKey}`],
      touchHint: 'Touch: Back + KICK',
      damageLabel: `${KICK_SPECS.kick_back_heel.damage} DMG · Lowers Hurtbox`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_back_heel.windup)} · Reach ${KICK_SPECS.kick_back_heel.reach}px`,
      description:
        'Rapid 180-degree spinning back-heel kick that ducks slightly under high horizontal slashes while catching advancing foes.',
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
      id: 'kick_handstand_sweep',
      name: 'Handstand Windmill Sweep',
      category: 'Low-Profile Acrobatic Sweep',
      keys: [`${downKey} + Fwd + ${kickKey}`],
      touchHint: 'Touch: ↘/↙ + KICK',
      damageLabel: `${KICK_SPECS.kick_handstand_sweep.damage} DMG · Ducks Projectiles`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_handstand_sweep.windup)} · Reach ${KICK_SPECS.kick_handstand_sweep.reach}px`,
      description:
        'Low-profile acrobatic handstand spin that surges forward, ducks beneath high throwing projectiles, and sweeps the opponent off their feet into hard knockdown.',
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
    {
      id: 'kick_backflip',
      name: 'Backflip Somersault Kick',
      category: 'Evasive Aerial Kick',
      keys: [`Back + ${upKey} + ${kickKey}`],
      touchHint: 'Touch: Back + Jump + KICK',
      damageLabel: `${KICK_SPECS.kick_backflip.damage} DMG · Upward Chin Pop`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_backflip.windup)} · Evades Lunges`,
      description:
        'Arcing backward somersault kick that retreats away from forward lunges while clipping aggressive attackers upward under the chin.',
    },
    {
      id: 'kick_wall_jump',
      name: 'Arena Wall-Jump Flying Kick',
      category: 'Corner Escape Stunt Kick',
      keys: [`Air near Wall Edge + ${kickKey}`],
      touchHint: 'Touch: Jump near Edge + KICK',
      damageLabel: `${KICK_SPECS.kick_wall_jump.damage} DMG · High-Speed Dive`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_wall_jump.windup)} · Cross-Screen`,
      description:
        'While airborne near the left or right dojo boundary, kick off the wall with a dust burst and launch diagonally across the arena in a blazing flying dive kick.',
    },
    {
      id: 'dynamic_cancel',
      name: 'Dynamic Combo Cancel Routes',
      category: 'Free-Flow System · +10% Surge',
      keys: [
        `${lightKey} → ${kickKey} → ${heavyKey}`,
        `${upKey}+${heavyKey} → ${upKey} → Air ${kickKey}`,
      ],
      touchHint: '120ms Input Buffer Active',
      damageLabel: 'DYNAMIC COMBO! · +10% Surge',
      timingLabel: '4+ Hits · 3+ Distinct Move Types',
      description:
        'Press follow-ups up to 120ms early to buffer smooth free-flow cancels on hit (armed or unarmed). Combining 3+ move types in a 4+ hit chain awards +10% bonus Elemental Surge energy.',
      comboSteps: [
        `Light → Kick / Dir Kick (${lightKey} → ${lightKey} → Fwd+${kickKey})`,
        `Light → Dir Heavy (${lightKey} → ${upKey}+${heavyKey} or ${downKey}+${lightKey} → Fwd+${heavyKey})`,
        `Kick → Heavy or Skill (${kickKey} → ${heavyKey} or Fwd+${kickKey} → ${skillKey})`,
        `Launcher → Jump Cancel (${upKey}+${heavyKey} on hit → ${upKey} → Air ${lightKey}/${kickKey})`,
      ],
      isSignature: true,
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
      id: 'grapple_tech',
      name: 'Throw Tech Escape',
      category: 'Grapple Defense',
      keys: [grappleKey, `${lightKey} + ${kickKey}`],
      touchHint: 'Touch: GRAB on Contact',
      damageLabel: '0 DMG · Safe Pushback',
      timingLabel: `${ms(GRAPPLE_SPECS.techWindow)} Tech Window`,
      description:
        'Press Grab (or Light + Kick) within 200ms of being clinched to break the opponent’s grip and reset both fighters cleanly to neutral.',
    },
    {
      id: 'block',
      name: 'Standing Guard',
      category: 'High & Mid Defense',
      keys: [`Hold Away (${leftKey} / ${rightKey})`],
      touchHint: 'Touch: Hold Away',
      damageLabel: 'Blocks 80% DMG',
      timingLabel: 'Stops High, Mid & Aerial Hits',
      description:
        'Hold Away while standing to guard high slashes, kicks, throwing weapons (0 chip), and diving aerial attacks. Vulnerable to Low Sweeps and Throws.',
    },
    {
      id: 'crouch_block',
      name: 'Crouch Guard',
      category: 'Low & Sweep Defense',
      keys: [`${downKey} + Away`],
      touchHint: 'Touch: ↓ + Away',
      damageLabel: 'Blocks 80% DMG · Stops Sweeps',
      timingLabel: 'Prevents Sweep Knockdowns',
      description:
        'Hold Down + Away to crouch-block Low Sweeps, Handstand Windmill Sweeps, and Down Light/Heavy strikes without getting tripped.',
    },
    {
      id: 'parry',
      name: 'Perfect Parry',
      category: 'Just-Frame Guard',
      keys: [`Tap Away on Impact`],
      touchHint: 'Touch: Timed Away',
      damageLabel: '0 DMG · +Surge & Advantage',
      timingLabel: 'Tight Impact Window',
      description:
        'Tap Away right as a strike connects to deflect the blow in a golden shockwave, negating chip damage and opening a rapid counter window.',
    },
    {
      id: 'wakeup_stand',
      name: 'Neutral Wakeup Stand',
      category: 'Ground Recovery',
      keys: ['Neutral'],
      touchHint: 'Release Pad',
      damageLabel: '0.65s Ground i-Frames',
      timingLabel: 'Safe In-Place Rise',
      description:
        'After a sweep knockdown, leave inputs neutral to rise directly in place with brief invulnerability frames and resume guard immediately.',
    },
    {
      id: 'wakeup_roll',
      name: 'Tech Roll Recovery',
      category: 'Ground Recovery',
      keys: [`${leftKey} / ${rightKey}`],
      touchHint: 'Touch: ← or → on Floor',
      damageLabel: 'Invulnerable Ground Roll',
      timingLabel: 'Escapes Corner Pressure',
      description:
        'Hold Left or Right while floored to execute a fast phase-roll across the mat, escaping corner traps or switching sides through oncoming pressure.',
    },
    {
      id: 'wakeup_kick',
      name: 'Rising Wakeup Kick',
      category: 'Ground Recovery Attack',
      keys: [kickKey],
      touchHint: 'Touch: KICK on Floor',
      damageLabel: '10 DMG · Knockback Reversal',
      timingLabel: 'Fast i-Frame Startup',
      description:
        'Press Kick while rising from a knockdown to launch a sweeping reversal kick that punishes overly aggressive opponents crowding your wakeup.',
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
