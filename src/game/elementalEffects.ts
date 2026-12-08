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
  | 'siphon';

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
    color: '#c084fc',
    bgColor: 'rgba(59, 7, 100, 0.76)',
    borderColor: 'rgba(192, 132, 252, 0.82)',
    triggerLabel: 'Signature Skills, Heavy Finishers & Surge',
    summary:
      'Corrupts the opponent with void tendrils that continuously drain their Elemental Surge meter directly into Kage’s gauge.',
    numbersLine: 'Drains 4% Surge/sec to Kage • 3.5s',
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

export function getActiveElementalStatusPills(f: {
  burnTimer: number;
  crackedGuardTimer: number;
  soakedTimer: number;
  tailwindTimer: number;
  shockTimer: number;
  chillTimer: number;
  dazzleTimer: number;
  voidSiphonTimer: number;
}): ActiveStatusPillItem[] {
  const pills: ActiveStatusPillItem[] = [];
  if (f.tailwindTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.wind;
    pills.push({
      id: 'tailwind',
      label: s.badgeLabel,
      remaining: f.tailwindTimer,
      maxDuration: s.duration,
      color: s.color,
      bgColor: s.bgColor,
      borderColor: s.borderColor,
      isBuff: true,
    });
  }
  if (f.burnTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.fire;
    pills.push({
      id: 'burn',
      label: s.badgeLabel,
      remaining: f.burnTimer,
      maxDuration: s.duration,
      color: s.color,
      bgColor: s.bgColor,
      borderColor: s.borderColor,
    });
  }
  if (f.crackedGuardTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.earth;
    pills.push({
      id: 'cracked',
      label: s.badgeLabel,
      remaining: f.crackedGuardTimer,
      maxDuration: s.duration,
      color: s.color,
      bgColor: s.bgColor,
      borderColor: s.borderColor,
    });
  }
  if (f.soakedTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.water;
    pills.push({
      id: 'soaked',
      label: s.badgeLabel,
      remaining: f.soakedTimer,
      maxDuration: s.duration,
      color: s.color,
      bgColor: s.bgColor,
      borderColor: s.borderColor,
    });
  }
  if (f.shockTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.lightning;
    pills.push({
      id: 'shocked',
      label: s.badgeLabel,
      remaining: f.shockTimer,
      maxDuration: s.duration,
      color: s.color,
      bgColor: s.bgColor,
      borderColor: s.borderColor,
    });
  }
  if (f.chillTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.ice;
    pills.push({
      id: 'chilled',
      label: s.badgeLabel,
      remaining: f.chillTimer,
      maxDuration: s.duration,
      color: s.color,
      bgColor: s.bgColor,
      borderColor: s.borderColor,
    });
  }
  if (f.dazzleTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.light;
    pills.push({
      id: 'dazzled',
      label: s.badgeLabel,
      remaining: f.dazzleTimer,
      maxDuration: s.duration,
      color: s.color,
      bgColor: s.bgColor,
      borderColor: s.borderColor,
    });
  }
  if (f.voidSiphonTimer > 0) {
    const s = ELEMENTAL_STYLE_EFFECTS.void;
    pills.push({
      id: 'siphon',
      label: s.badgeLabel,
      remaining: f.voidSiphonTimer,
      maxDuration: s.duration,
      color: s.color,
      bgColor: s.bgColor,
      borderColor: s.borderColor,
    });
  }
  return pills;
}
