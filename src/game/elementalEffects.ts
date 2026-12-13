import type {ElementStyle} from './types';

export type ElementalStatusId =
  | 'burn'
  | 'cracked'
  | 'soaked'
  | 'tailwind'
  | 'gale_lift'
  | 'shocked'
  | 'chilled'
  | 'dazzled'
  | 'siphon'
  | 'entangle'
  | 'bleed'
  | 'meltdown'
  | 'venom';

export interface ElementalStyleEffectSpec {
  style: ElementStyle;
  id: ElementalStatusId;
  title: string;
  badgeLabel: string;
  duration: number;
  isBuff?: boolean;
  secondaryBadgeLabel?: string;
  color: string;
  bgColor: string;
  borderColor: string;
  triggerLabel: string;
  summary: string;
  numbersLine: string;
}

export const ELEMENTAL_STATUS_DURATIONS = {
  burn: 3.5,
  burnTickInterval: 0.5,
  burnTickDamage: 2,
  cracked: 4.0,
  crackedPoiseReduction: 0.35,
  crackedHeavySkillBonus: 0.12,
  soaked: 4.0,
  soakedCooldownSlow: 0.3,
  soakedSurgeGainBonus: 0.25,
  tailwind: 3.5,
  tailwindSpeedBonus: 0.18,
  galeLift: 3.5,
  galeLiftGravityMult: 0.76,
  shocked: 3.0,
  shockJoltDuration: 0.22,
  shockArcDamage: 2,
  chilled: 3.5,
  chillSlowPenalty: 0.2,
  dazzled: 3.0,
  dazzleDamagePenalty: 0.15,
  dazzleHealAmount: 3,
  siphon: 3.5,
  siphonRatePerSec: 4,
  entangle: 3.0,
  entangleDashSlow: 0.35,
  entangleRecoilDamage: 2,
  bleed: 3.5,
  bleedTickInterval: 0.5,
  bleedTickDamage: 2,
  bleedCritBonus: 0.2,
  meltdown: 3.5,
  meltdownDamageVuln: 0.15,
  meltdownPatchDuration: 2.2,
  meltdownPatchTickInterval: 0.45,
  meltdownPatchDamage: 2,
  venom: 4.0,
  venomTickInterval: 0.5,
  venomTickDamage: 1.5,
  venomCooldownSlow: 0.25,
} as const;

export const ELEMENTAL_STYLE_EFFECTS: Record<
  ElementStyle,
  ElementalStyleEffectSpec
> = {
  fire: {
    style: 'fire',
    id: 'burn',
    title: 'Ignite • Burn',
    badgeLabel: 'BURN',
    duration: ELEMENTAL_STATUS_DURATIONS.burn,
    color: '#fb923c',
    bgColor: 'rgba(154, 52, 18, 0.72)',
    borderColor: 'rgba(251, 146, 60, 0.78)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Sets the opponent ablaze with searing embers that deal non-lethal fire damage over time (stops at 1 HP).',
    numbersLine: '2 HP / 0.5s • 3.5s duration • Non-lethal',
  },
  earth: {
    style: 'earth',
    id: 'cracked',
    title: 'Shatter • Cracked Guard',
    badgeLabel: 'CRACKED',
    duration: ELEMENTAL_STATUS_DURATIONS.cracked,
    color: '#fbbf24',
    bgColor: 'rgba(120, 53, 15, 0.72)',
    borderColor: 'rgba(251, 191, 36, 0.78)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Fractures the opponent’s stance, weakening block poise so guards break easier and amplifying incoming Heavy and Skill strikes.',
    numbersLine: '-35% block poise • +12% Heavy/Skill dmg • 4.0s',
  },
  water: {
    style: 'water',
    id: 'soaked',
    title: 'Riptide • Soaked',
    badgeLabel: 'SOAKED',
    duration: ELEMENTAL_STATUS_DURATIONS.soaked,
    color: '#38bdf8',
    bgColor: 'rgba(12, 74, 110, 0.72)',
    borderColor: 'rgba(56, 189, 248, 0.78)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Drenches the opponent to slow their Signature Combo Skill cooldown recovery while fueling extra Surge energy on every hit.',
    numbersLine: '-30% Skill CD recovery • +25% Surge gain • 4.0s',
  },
  wind: {
    style: 'wind',
    id: 'tailwind',
    title: 'Zephyr • Tailwind & Gale Lift',
    badgeLabel: 'TAILWIND',
    secondaryBadgeLabel: 'GALE',
    duration: ELEMENTAL_STATUS_DURATIONS.tailwind,
    isBuff: true,
    color: '#34d399',
    bgColor: 'rgba(6, 78, 59, 0.72)',
    borderColor: 'rgba(52, 211, 153, 0.78)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Surrounds Hayate with a rushing Tailwind speed boost while uplifting currents extend airborne juggle float time on the target.',
    numbersLine: '+18% move & dash speed • Longer air juggles • 3.5s',
  },
  lightning: {
    style: 'lightning',
    id: 'shocked',
    title: 'Volt • Static Shock',
    badgeLabel: 'SHOCKED',
    duration: ELEMENTAL_STATUS_DURATIONS.shocked,
    color: '#fde047',
    bgColor: 'rgba(113, 63, 18, 0.74)',
    borderColor: 'rgba(253, 224, 71, 0.82)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Electrifies the opponent so every 2nd hit triggers a micro-paralyze jolt that interrupts slow wind-ups and arcs bonus damage.',
    numbersLine: 'Every 2nd hit: 0.22s jolt & +2 arc dmg • 3.0s',
  },
  ice: {
    style: 'ice',
    id: 'chilled',
    title: 'Permafrost • Chill',
    badgeLabel: 'CHILLED',
    duration: ELEMENTAL_STATUS_DURATIONS.chilled,
    color: '#7dd3fc',
    bgColor: 'rgba(8, 51, 68, 0.74)',
    borderColor: 'rgba(125, 211, 252, 0.8)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Coats the opponent in biting frost, slowing their movement speed, dash distance, and attack startup frames.',
    numbersLine: '-20% move, dash & attack startup • 3.5s',
  },
  light: {
    style: 'light',
    id: 'dazzled',
    title: 'Radiance • Solar Dazzle',
    badgeLabel: 'DAZZLED',
    duration: ELEMENTAL_STATUS_DURATIONS.dazzled,
    color: '#fef08a',
    bgColor: 'rgba(133, 77, 14, 0.72)',
    borderColor: 'rgba(254, 240, 138, 0.84)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Blinds the opponent with radiant light, lowering outgoing damage, disabling critical hits, and restoring HP to Sora on trigger.',
    numbersLine: '-15% dmg • No Crits • +3 HP on trigger • 3.0s',
  },
  void: {
    style: 'void',
    id: 'siphon',
    title: 'Eclipse • Void Siphon',
    badgeLabel: 'SIPHON',
    duration: ELEMENTAL_STATUS_DURATIONS.siphon,
    color: '#e11d48',
    bgColor: 'rgba(69, 10, 36, 0.80)',
    borderColor: 'rgba(225, 29, 72, 0.85)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Corrupts the opponent with eclipse tendrils that drain Elemental Surge energy directly into Sovereign Kurai’s gauge.',
    numbersLine: 'Drains 4% Surge/sec & -2% on blocked Heavy • 3.5s',
  },
  wood: {
    style: 'wood',
    id: 'entangle',
    title: 'Overgrowth • Entangle',
    badgeLabel: 'ENTANGLED',
    duration: ELEMENTAL_STATUS_DURATIONS.entangle,
    color: '#4ade80',
    bgColor: 'rgba(20, 83, 45, 0.76)',
    borderColor: 'rgba(74, 222, 128, 0.8)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Traps the opponent’s ankles in shadowy thorn-vines that restrict dashes and deal thorny recoil whenever they dash or jump.',
    numbersLine: '-35% dash distance • 2 HP thorn recoil on dash/jump • 3.0s',
  },
  metal: {
    style: 'metal',
    id: 'bleed',
    title: 'Shatter-Edge • Bleed',
    badgeLabel: 'BLEEDING',
    duration: ELEMENTAL_STATUS_DURATIONS.bleed,
    color: '#e2e8f0',
    bgColor: 'rgba(51, 65, 85, 0.78)',
    borderColor: 'rgba(226, 232, 240, 0.82)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Inflicts deep steel-rending lacerations that deal non-lethal bleed damage over time and expose targets to lethal critical strikes.',
    numbersLine: '2 HP / 0.5s • +20% incoming Crit chance • 3.5s · Non-lethal',
  },
  magma: {
    style: 'magma',
    id: 'meltdown',
    title: 'Magma • Meltdown',
    badgeLabel: 'MELTDOWN',
    duration: ELEMENTAL_STATUS_DURATIONS.meltdown,
    color: '#fb923c',
    bgColor: 'rgba(127, 29, 29, 0.78)',
    borderColor: 'rgba(248, 113, 113, 0.82)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Coats the opponent in searing volcanic slag that weakens armor resistance and leaves a bubbling molten floor patch beneath them.',
    numbersLine: '+15% incoming dmg • Molten patch burns 2 HP · 3.5s',
  },
  venom: {
    style: 'venom',
    id: 'venom',
    title: 'Miasma • Neuro-Venom',
    badgeLabel: 'ENVENOMED',
    duration: ELEMENTAL_STATUS_DURATIONS.venom,
    color: '#d946ef',
    bgColor: 'rgba(74, 4, 78, 0.78)',
    borderColor: 'rgba(192, 132, 252, 0.82)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Injects paralyzing serpent toxins that inflict non-lethal poison ticks while clouding nervous reflexes to slow cooldown recovery.',
    numbersLine: '1.5 HP / 0.5s • -25% Dodge & Skill CD rate • 4.0s · Non-lethal',
  },
};

export interface ActiveStatusPillItem {
  id: ElementalStatusId;
  label: string;
  remaining: number;
  maxDuration: number;
  color: string;
  bgColor: string;
  borderColor: string;
  isBuff?: boolean;
}

const COLORBLIND_STATUS_OVERRIDES: Partial<
  Record<
    ElementStyle,
    {color: string; bgColor: string; borderColor: string}
  >
> = {
  fire: {
    color: '#fbbf24',
    bgColor: 'rgba(180, 83, 9, 0.78)',
    borderColor: 'rgba(251, 191, 36, 0.88)',
  },
  magma: {
    color: '#f43f5e',
    bgColor: 'rgba(136, 19, 55, 0.82)',
    borderColor: 'rgba(244, 63, 94, 0.90)',
  },
  wood: {
    color: '#bef264',
    bgColor: 'rgba(63, 98, 18, 0.80)',
    borderColor: 'rgba(163, 230, 53, 0.90)',
  },
  wind: {
    color: '#2dd4bf',
    bgColor: 'rgba(17, 94, 89, 0.80)',
    borderColor: 'rgba(45, 212, 191, 0.90)',
  },
};

function resolveStatusPalette(
  style: ElementStyle,
  colorblind: boolean,
): {color: string; bgColor: string; borderColor: string} {
  if (colorblind) {
    const override = COLORBLIND_STATUS_OVERRIDES[style];
    if (override) return override;
  }
  const s = ELEMENTAL_STYLE_EFFECTS[style];
  return {color: s.color, bgColor: s.bgColor, borderColor: s.borderColor};
}

export function getActiveElementalStatusPills(
  f: {
    burnTimer: number;
    crackedGuardTimer: number;
    soakedTimer: number;
    tailwindTimer: number;
    shockTimer: number;
    chillTimer: number;
    dazzleTimer: number;
    voidSiphonTimer: number;
    entangleTimer: number;
    bleedTimer: number;
    meltdownTimer: number;
    venomTimer: number;
  },
  colorblind = false,
): ActiveStatusPillItem[] {
  const pills: ActiveStatusPillItem[] = [];
  if (f.tailwindTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.wind;
    const pal = resolveStatusPalette('wind', colorblind);
    pills.push({
      id: 'tailwind',
      label: s.badgeLabel,
      remaining: f.tailwindTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
      isBuff: true,
    });
  }
  if (f.burnTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.fire;
    const pal = resolveStatusPalette('fire', colorblind);
    pills.push({
      id: 'burn',
      label: s.badgeLabel,
      remaining: f.burnTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  if (f.crackedGuardTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.earth;
    const pal = resolveStatusPalette('earth', colorblind);
    pills.push({
      id: 'cracked',
      label: s.badgeLabel,
      remaining: f.crackedGuardTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  if (f.soakedTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.water;
    const pal = resolveStatusPalette('water', colorblind);
    pills.push({
      id: 'soaked',
      label: s.badgeLabel,
      remaining: f.soakedTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  if (f.shockTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.lightning;
    const pal = resolveStatusPalette('lightning', colorblind);
    pills.push({
      id: 'shocked',
      label: s.badgeLabel,
      remaining: f.shockTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  if (f.chillTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.ice;
    const pal = resolveStatusPalette('ice', colorblind);
    pills.push({
      id: 'chilled',
      label: s.badgeLabel,
      remaining: f.chillTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  if (f.dazzleTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.light;
    const pal = resolveStatusPalette('light', colorblind);
    pills.push({
      id: 'dazzled',
      label: s.badgeLabel,
      remaining: f.dazzleTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  if (f.voidSiphonTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.void;
    const pal = resolveStatusPalette('void', colorblind);
    pills.push({
      id: 'siphon',
      label: s.badgeLabel,
      remaining: f.voidSiphonTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  if (f.entangleTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.wood;
    const pal = resolveStatusPalette('wood', colorblind);
    pills.push({
      id: 'entangle',
      label: s.badgeLabel,
      remaining: f.entangleTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  if (f.bleedTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.metal;
    const pal = resolveStatusPalette('metal', colorblind);
    pills.push({
      id: 'bleed',
      label: s.badgeLabel,
      remaining: f.bleedTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  if (f.meltdownTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.magma;
    const pal = resolveStatusPalette('magma', colorblind);
    pills.push({
      id: 'meltdown',
      label: s.badgeLabel,
      remaining: f.meltdownTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  if (f.venomTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.venom;
    const pal = resolveStatusPalette('venom', colorblind);
    pills.push({
      id: 'venom',
      label: s.badgeLabel,
      remaining: f.venomTimer,
      maxDuration: s.duration,
      color: pal.color,
      bgColor: pal.bgColor,
      borderColor: pal.borderColor,
    });
  }
  return pills;
}
