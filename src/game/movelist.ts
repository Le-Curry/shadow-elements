import {
  DIR_HEAVY_SPECS,
  DIR_LIGHT_SPECS,
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
  GRAPPLE_SPECS,
  KICK_SPECS,
  MARTIAL_PERK_LIST,
  MARTIAL_PERK_SPECS,
  UNARMED_SPECS,
} from './constants';
import {DEFAULT_KEYBINDS, formatKeyCode, KeybindMap} from './keybinds';
import {getFighterComboSkill, SignatureComboSkillSpec} from './skills';
import {
  MartialPerkId,
  PlayableElementStyle,
  SkillSlot,
  WeaponEnchantment,
} from './types';

export type MovelistTabId = PlayableElementStyle | 'universal';

export type MovePreviewId =
  | 'light'
  | 'combo3'
  | 'signature_combo'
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
  | 'skill_1'
  | 'skill_2'
  | 'skill_3'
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
  | 'wakeup'
  | 'wakeup_stand'
  | 'wakeup_roll'
  | 'wakeup_kick'
  | 'dash'
  | 'dodge'
  | 'crouch'
  | 'clash'
  | 'disarmed'
  | 'enchant_lifesteal'
  | 'enchant_overcharge'
  | 'enchant_iron_will'
  | 'enchant_keen_edge'
  | 'enchant_elemental_conduit';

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

function describeSkillSteps(skill: SignatureComboSkillSpec): string[] {
  const out: string[] = [];
  if (skill.isCounterSkill) {
    out.push(
      `Stance — ${skill.counterKind === 'ice' ? 'Glacial Mirror shield' : 'Cinder Counter guard'} (${skill.counterDuration?.toFixed(2) ?? '0.55'}s window)`,
    );
  }
  let hitIdx = 0;
  for (const s of skill.steps) {
    if (s.hitAt < 0) continue;
    hitIdx++;
    const tags: string[] = [];
    if (s.teleportBehind) tags.push('Teleport Cross-Up');
    if (s.isPull) tags.push('Pulls Foe');
    if (s.isArmor) tags.push('Super Armor');
    if (s.isLow) tags.push('Hits Low');
    if (s.isKnockdown) tags.push('Knockdown');
    if (s.chill) tags.push('Chill Slow');
    if (s.blindFlash) tags.push('Solar Flash');
    if (s.extraStun && s.extraStun > 0) tags.push('Stun');
    if (s.spawnShockwave) tags.push('Shockwave');
    const suffix = tags.length > 0 ? ` · ${tags.join(' + ')}` : '';
    out.push(`Hit ${hitIdx} — ${s.damage} DMG${suffix}`);
  }
  if (skill.isCounterSkill && skill.fallbackSteps && skill.fallbackSteps.length > 0) {
    const fbHits = skill.fallbackSteps.filter((s) => s.hitAt >= 0).length;
    out.push(
      `If unhit — Automatically fires a ${fbHits}-hit forward counter-slash`,
    );
  }
  return out;
}

function buildSkillMoveEntry(
  style: PlayableElementStyle,
  slot: SkillSlot,
  keyLabel: string,
): MoveEntrySpec {
  const skill = getFighterComboSkill(style, slot);
  const previewId: MovePreviewId =
    slot === 1 ? 'skill_1' : slot === 2 ? 'skill_2' : 'skill_3';
  const roleTag = skill.isCounterSkill
    ? 'Counter Combo'
    : skill.steps.some((s) => s.isArmor)
      ? 'Armored Combo'
      : skill.steps.some((s) => s.teleportBehind)
        ? 'Blink Cross-Up'
        : skill.steps.some((s) => s.isPull)
          ? 'Pull Combo'
          : 'Auto Combo';

  return {
    id: previewId,
    name: `Skill ${slot}: ${skill.name}`,
    category: `One-Tap Signature Skill · ${roleTag}`,
    keys: [keyLabel],
    touchHint: `Touch: SKILL ${slot}`,
    damageLabel: `${skill.totalRawDamage} Raw DMG · ${skill.hitCount}-Hit`,
    timingLabel: `${skill.cooldown.toFixed(0)}s Cooldown · Forward Tracking`,
    description: skill.summary,
    comboSteps: describeSkillSteps(skill),
    isSignature: true,
  };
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
  const kickKey = formatKeyCode(keybinds.kick);
  const upKey = formatKeyCode(keybinds.up);
  const downKey = formatKeyCode(keybinds.down);
  const skill1Key = formatKeyCode(keybinds.skill1);
  const skill2Key = formatKeyCode(keybinds.skill2);
  const skill3Key = formatKeyCode(keybinds.skill3);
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
    wood: [
      `1. Extended Ironwood Whip (${spec.light.damage} dmg)`,
      `2. Sweeping Mid-Section Snap (${spec.light2.damage} dmg)`,
      `3. Triple-Link Whirl Finisher (${spec.light3.damage} dmg · Wide midrange launch)`,
    ],
    metal: [
      `1. Lead Hook Sword Slice (${spec.light.damage} dmg)`,
      `2. Off-Hand Crescent Rip (${spec.light2.damage} dmg)`,
      `3. Twin-Hook Cross Finisher (${spec.light3.damage} dmg · High-crit laceration)`,
    ],
    magma: [
      `1. Heavy Magma Axe Chop (${spec.light.damage} dmg)`,
      `2. Reverse Cinder Cleave (${spec.light2.damage} dmg)`,
      `3. Twin-Ono Volcanic Smash (${spec.light3.damage} dmg · Crushing knockback)`,
    ],
    venom: [
      `1. Snapping War Fan Slice (${spec.light.damage} dmg)`,
      `2. Dual-Fan Pirouette Cut (${spec.light2.damage} dmg)`,
      `3. Venomous Fan Gale (${spec.light3.damage} dmg · Swift combo launcher)`,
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
    wood: `${spec.surgeSummary} Entangles foes and pierces standard guards.`,
    metal: `${spec.surgeSummary} Multi-slash steel barrage that pierces standard guards.`,
    magma: `${spec.surgeSummary} Erupting lava geyser that pierces standard guards.`,
    venom: `${spec.surgeSummary} Four-angle toxic rush that pierces standard guards.`,
  };

  return [
    buildSkillMoveEntry(style, 1, skill1Key),
    buildSkillMoveEntry(style, 2, skill2Key),
    buildSkillMoveEntry(style, 3, skill3Key),
    {
      id: 'surge',
      name: spec.surgeName,
      category: 'Elemental Surge · 100% Energy',
      keys: [surgeKey],
      touchHint: 'Touch: SURGE',
      damageLabel:
        style === 'wind'
          ? 'Up to 32 DMG (4×8 Hits)'
          : style === 'metal'
            ? '33 DMG (3×11 Hits)'
            : style === 'venom'
              ? '36 DMG (4×9 Hits)'
              : `${spec.surge.damage} DMG · Block-Piercing`,
      timingLabel: `0.95s Super-Freeze · Guard Break`,
      description: surgeEffects[style],
      isSignature: true,
    },
    {
      id: 'light',
      name: 'Light Attack',
      category: 'Core Normal · Fast Opener',
      keys: [lightKey],
      touchHint: 'Touch: LIGHT',
      damageLabel: `${spec.light.damage} DMG · +${spec.light.energyOnHit}% Surge`,
      timingLabel: `Windup ${ms(spec.light.windup)} · Reach ${spec.light.reach}px`,
      description: `Fast opening ${spec.weaponName.toLowerCase()} strike. Cancel cleanly on hit straight into Skill 1 (${skill1Key}), Skill 2 (${skill2Key}), Skill 3 (${skill3Key}), or Surge (${surgeKey}).`,
    },
    {
      id: 'combo3',
      name: '3-Tap Auto-Combo',
      category: 'Core Normal · Auto-String',
      keys: [`${lightKey} → ${lightKey} → ${lightKey}`],
      touchHint: 'Touch: LIGHT × 3',
      damageLabel: `${comboDamage} Total DMG · +${spec.light.energyOnHit + spec.light2.energyOnHit + spec.light3.energyOnHit}% Surge`,
      timingLabel: `Simple 3-Tap Rhythm`,
      description: `Effortless 3-hit ${spec.weaponName.toLowerCase()} string ending in ${spec.name}'s signature finisher. Triggers Lifesteal healing on the final strike.`,
      comboSteps: comboStepsMap[style],
    },
    {
      id: 'light_air',
      name: 'Air Light Swipe',
      category: 'Core Normal · Aerial',
      keys: [`Air (${upKey}) + ${lightKey}`],
      touchHint: 'Touch: Jump + LIGHT',
      damageLabel: `${dirLights.air.damage} DMG · Fast Air Check`,
      timingLabel: `Windup ${ms(dirLights.air.windup)} · Air-to-Air`,
      description: `Crisp mid-air ${spec.weaponName.toLowerCase()} swipe for winning air exchanges. Becomes a flying punch while disarmed.`,
    },
    {
      id: 'heavy',
      name: 'Heavy Attack',
      category: 'Core Normal · Power Strike',
      keys: [heavyKey],
      touchHint: 'Touch: HEAVY',
      damageLabel: `${spec.heavy.damage} DMG · 25% Base Crit`,
      timingLabel: `Windup ${ms(spec.heavy.windup)} · Reach ${spec.heavy.reach}px`,
      description: `High-impact ${spec.weaponName.toLowerCase()} blow with heavy knockback, elevated Critical Hit chance, and 25% Weapon Disarm potential. Cancels on hit into any Skill or Surge.`,
    },
    {
      id: 'heavy_down',
      name: 'Low Heavy Sweep',
      category: 'Core Normal · Low Knockdown',
      keys: [`${downKey} + ${heavyKey}`],
      touchHint: 'Touch: ↓ + HEAVY',
      damageLabel: `${dirHeavies.down.damage} DMG · Hard Knockdown`,
      timingLabel: `Windup ${ms(dirHeavies.down.windup)} · Hits Low`,
      description: `Clean low floor sweep that trips standing guards into a hard knockdown unless crouch-blocked (Hold ${downKey}).`,
    },
    {
      id: 'kick_stand',
      name: 'Fast Snap Kick',
      category: 'Core Normal · Fast Kick',
      keys: [kickKey],
      touchHint: 'Touch: KICK',
      damageLabel: `${KICK_SPECS.kick_stand.damage} DMG · Fast Interrupt`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_stand.windup)} · Reach ${KICK_SPECS.kick_stand.reach}px`,
      description: `Single fast snap kick usable armed or unarmed to interrupt slow attacks and cancel straight into Skill 1, 2, 3, or Surge.`,
    },
    {
      id: 'kick_sweep',
      name: 'Low Kick Sweep',
      category: 'Core Normal · Low Sweep',
      keys: [`${downKey} + ${kickKey}`],
      touchHint: 'Touch: ↓ + KICK',
      damageLabel: `${KICK_SPECS.kick_sweep.damage} DMG · Trip Knockdown`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_sweep.windup)} · Hits Low`,
      description: `Simple low sweeping kick that trips standing opponents onto the mat. Beat standing guard or finish close pressure.`,
    },
    {
      id: 'kick_jump',
      name: 'Jump Kick',
      category: 'Core Normal · Aerial Kick',
      keys: [`Air (${upKey}) + ${kickKey}`],
      touchHint: 'Touch: Jump + KICK',
      damageLabel: `${KICK_SPECS.kick_jump.damage} DMG · Head Hit Threat`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_jump.windup)} · Forward Dive`,
      description: `Angled downward aerial kick carrying forward momentum. Great for landing 1.25× Head Hits on grounded foes.`,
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
  wood: {
    style: 'wood',
    stats: {speed: 4, reach: 5, power: 3},
    moves: getFighterMovesForKeybinds('wood'),
  },
  metal: {
    style: 'metal',
    stats: {speed: 4, reach: 4, power: 4},
    moves: getFighterMovesForKeybinds('metal'),
  },
  magma: {
    style: 'magma',
    stats: {speed: 2, reach: 4, power: 5},
    moves: getFighterMovesForKeybinds('magma'),
  },
  venom: {
    style: 'venom',
    stats: {speed: 5, reach: 3, power: 3},
    moves: getFighterMovesForKeybinds('venom'),
  },
};

export function getUniversalKickMovesForKeybinds(
  keybinds: KeybindMap = DEFAULT_KEYBINDS.single,
): MoveEntrySpec[] {
  const lightKey = formatKeyCode(keybinds.light);
  const heavyKey = formatKeyCode(keybinds.heavy);
  const kickKey = formatKeyCode(keybinds.kick);
  const skill1Key = formatKeyCode(keybinds.skill1);
  const skill2Key = formatKeyCode(keybinds.skill2);
  const skill3Key = formatKeyCode(keybinds.skill3);
  const surgeKey = formatKeyCode(keybinds.surge);
  const downKey = formatKeyCode(keybinds.down);
  const upKey = formatKeyCode(keybinds.up);

  return [
    {
      id: 'kick_stand',
      name: 'Fast Snap Kick',
      category: 'Core Normal · Universal',
      keys: [kickKey],
      touchHint: 'Touch: KICK',
      damageLabel: `${KICK_SPECS.kick_stand.damage} DMG · Fast Interrupt`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_stand.windup)} · Reach ${KICK_SPECS.kick_stand.reach}px`,
      description:
        'Ultra-fast close-range snap kick usable armed or unarmed. Interrupts slow wind-ups and cancels directly into any Signature Combo Skill or Surge.',
    },
    {
      id: 'kick_sweep',
      name: 'Low Kick Sweep',
      category: 'Low Knockdown · Universal',
      keys: [`${downKey} + ${kickKey}`],
      touchHint: 'Touch: ↓ + KICK',
      damageLabel: `${KICK_SPECS.kick_sweep.damage} DMG · Hard Knockdown`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_sweep.windup)} · Hits Low`,
      description:
        'Clean single-direction Down + Kick sweep that trips standing rivals into a hard knockdown unless crouch-blocked.',
    },
    {
      id: 'kick_jump',
      name: 'Flying Jump Kick',
      category: 'Aerial Kick · Universal',
      keys: [`Air (${upKey}) + ${kickKey}`],
      touchHint: 'Touch: Jump + KICK',
      damageLabel: `${KICK_SPECS.kick_jump.damage} DMG · Head Hit Threat`,
      timingLabel: `Windup ${ms(KICK_SPECS.kick_jump.windup)} · Forward Dive`,
      description:
        'Angled downward aerial kick carrying forward momentum. Strikes jumping foes or lands 1.25× Head Hits on grounded rivals.',
    },
    {
      id: 'heavy_down',
      name: 'Low Heavy Sweep',
      category: 'Heavy Knockdown · Universal',
      keys: [`${downKey} + ${heavyKey}`],
      touchHint: 'Touch: ↓ + HEAVY',
      damageLabel: `Heavy Low DMG · Hard Knockdown`,
      timingLabel: `Beats Standing Guard`,
      description:
        'Longer-reach low weapon sweep that knocks standing opponents flat on the mat for wakeup pressure.',
    },
    {
      id: 'skill_1',
      name: 'Easy One-Tap Skill Cancels',
      category: 'One-Tap Combo System',
      keys: [`${lightKey} / ${kickKey} / ${heavyKey} → ${skill1Key} / ${skill2Key} / ${skill3Key}`],
      touchHint: 'LIGHT → SKILL 1 / 2 / 3',
      damageLabel: 'Seamless Multi-Hit Auto-Combos',
      timingLabel: '10s / 13s / 16s Cooldowns',
      description:
        'No complex directional holds or strict frame links needed. Cancel any Light, Kick, or Heavy hit directly into Skill 1, Skill 2, Skill 3, or Elemental Surge.',
      comboSteps: [
        `Skill 1 (${skill1Key}) — Fast 10s cooldown combo opener / gap-closer`,
        `Skill 2 (${skill2Key}) — Mid 13s cooldown signature combo / counter`,
        `Skill 3 (${skill3Key}) — Heavy 16s cooldown finisher barrage`,
        `Surge (${surgeKey}) — 100% energy block-piercing cinematic ultimate`,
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
  const dodgeKey = formatKeyCode(keybinds.dodge);

  return [
    {
      id: 'grapple_forward',
      name: 'Martial Throw (Forward Toss)',
      category: 'Close-Range Grapple',
      keys: [grappleKey, `${lightKey} + ${kickKey}`],
      touchHint: 'Touch: THROW',
      damageLabel: `${GRAPPLE_SPECS.damage} DMG · Unblockable (+${GRAPPLE_SPECS.energyGain}% Surge)`,
      timingLabel: `Range ${GRAPPLE_SPECS.range}px · ${ms(GRAPPLE_SPECS.techWindow)} Tech Window`,
      description:
        'Breaks standard guards at close range to slam grounded foes forward onto the mat. Defenders can break free within 0.20s by pressing Throw or Light+Kick (Throw Tech).',
    },
    {
      id: 'grapple_back',
      name: 'Back Suplex Throw',
      category: 'Directional Grapple',
      keys: [`Away + ${grappleKey}`, `Away + ${lightKey} + ${kickKey}`],
      touchHint: 'Touch: Away + THROW',
      damageLabel: `${GRAPPLE_SPECS.damage} DMG · Side Switch (+${GRAPPLE_SPECS.energyGain}% Surge)`,
      timingLabel: `Range ${GRAPPLE_SPECS.range}px · Corner Escape`,
      description:
        'Hold Away from a close grounded rival while pressing Throw (or Light+Kick) to arch backward and flip them over your shoulder behind you.',
    },
    {
      id: 'grapple_tech',
      name: 'Throw Tech Escape',
      category: 'Grapple Defense',
      keys: [grappleKey, `${lightKey} + ${kickKey}`],
      touchHint: 'Touch: THROW on Contact',
      damageLabel: '0 DMG · Safe Pushback',
      timingLabel: `${ms(GRAPPLE_SPECS.techWindow)} Tech Window`,
      description:
        'Press Throw (or Light + Kick) within 200ms of being clinched to break the opponent’s grip and reset both fighters cleanly to neutral.',
    },
    {
      id: 'block',
      name: 'Standing Auto-Guard',
      category: 'High & Mid Defense',
      keys: [`Idle / Walk Back (${leftKey} / ${rightKey})`],
      touchHint: 'Auto-Guard (Idle / Back)',
      damageLabel: 'Blocks 80% DMG',
      timingLabel: 'Stops High, Mid & Aerial Hits',
      description:
        'Automatically guards high slashes, kicks, skills, and projectiles whenever grounded and Idle or Walking Back. Walking forward opens guard. Vulnerable to Low Sweeps and Throws.',
    },
    {
      id: 'crouch_block',
      name: 'Crouch Auto-Guard',
      category: 'Low & Sweep Defense',
      keys: [`Hold ${downKey}`],
      touchHint: 'Touch: Hold ↓',
      damageLabel: 'Blocks 80% DMG · Stops Sweeps',
      timingLabel: 'Ducks Highs · Stops Lows',
      description:
        'Hold Down to duck under high strikes and automatically block Low Kick Sweeps and Low Heavy Sweeps. Vulnerable to Overhead/Heavy blows and Throws.',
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
      id: 'dash',
      name: 'Infinite Horizontal Dash',
      category: 'Footwork & Spacing',
      keys: [`2× ${leftKey}`, `2× ${rightKey}`],
      touchHint: 'Touch: 2× Pad',
      damageLabel: 'Zero Cooldown · Solid Body',
      timingLabel: '190ms Burst Step · 0 i-Frames',
      description:
        'Double-tap Left or Right anytime to close distance or retreat at will with zero cooldown. Pure footwork: maintains a solid hurtbox, has no invulnerability, and stops on contact.',
    },
    {
      id: 'dodge',
      name: 'Shadow-Step Dodge',
      category: 'Invulnerable Evasion',
      keys: [dodgeKey, `${leftKey}/${rightKey} + ${dodgeKey}`],
      touchHint: 'Touch: DODGE',
      damageLabel: 'Invulnerable Phase-Dash',
      timingLabel: '260ms i-Frames · 2.5s Cooldown',
      description:
        'Press the dedicated Dodge button (with Left/Right to steer, or Neutral to evade back) to phase straight through strikes, shockwaves, and rivals with full invulnerability.',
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
  {
    id: 'enchant_keen_edge',
    enchantment: 'keen_edge',
    auraColor: ENCHANTMENT_SPECS.keen_edge.color,
    name: ENCHANTMENT_SPECS.keen_edge.name,
    category: ENCHANTMENT_SPECS.keen_edge.auraLabel,
    keys: ['Pre-Match Aura'],
    touchHint: 'Crit / Clash Edge',
    damageLabel: '+20% Crit/Head · Auto-Win Clash',
    timingLabel: 'Active While Armed',
    description: ENCHANTMENT_SPECS.keen_edge.summary,
  },
  {
    id: 'enchant_elemental_conduit',
    enchantment: 'elemental_conduit',
    auraColor: ENCHANTMENT_SPECS.elemental_conduit.color,
    name: ENCHANTMENT_SPECS.elemental_conduit.name,
    category: ENCHANTMENT_SPECS.elemental_conduit.auraLabel,
    keys: ['Pre-Match Aura'],
    touchHint: 'Elemental Amplifier',
    damageLabel: '+25% Status · +15% vs Debuffed',
    timingLabel: 'Active While Armed',
    description: ENCHANTMENT_SPECS.elemental_conduit.summary,
  },
];

export const UNIVERSAL_PERKS: Array<{
  id: MartialPerkId;
  name: string;
  tag: string;
  summary: string;
  accent: string;
}> = MARTIAL_PERK_LIST.map((id) => MARTIAL_PERK_SPECS[id]);
