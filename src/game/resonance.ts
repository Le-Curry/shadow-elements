import {
  ElementalResonanceId,
  ElementStyle,
  PlayableElementStyle,
} from './types';

export interface ElementalResonanceSpec {
  id: ElementalResonanceId;
  name: string;
  shortLabel: string;
  requirement: string;
  effectLabel: string;
  accent: string;
  badgeClass: string;
}

export interface ResonanceModifiers {
  moveSpeedMult: number;
  energyGainMult: number;
  chipDamageMult: number;
  skillCdMult: number;
  damageMult: number;
  rallyHealMult: number;
  active: ElementalResonanceSpec[];
}

export const ASSIST_COOLDOWN = 12.0;

export const ELEMENTAL_RESONANCES: Record<
  ElementalResonanceId,
  ElementalResonanceSpec
> = {
  blazing_gale: {
    id: 'blazing_gale',
    name: 'Blazing Gale',
    shortLabel: 'Blazing Gale',
    requirement: 'Fire + Wind',
    effectLabel: '+15% Move & Dash Speed',
    accent: '#fb923c',
    badgeClass: 'border-orange-400/55 bg-orange-950/65 text-orange-200',
  },
  tempest_surge: {
    id: 'tempest_surge',
    name: 'Tempest Surge',
    shortLabel: 'Tempest Surge',
    requirement: 'Water + Lightning',
    effectLabel: '+20% Surge Energy Gain',
    accent: '#38bdf8',
    badgeClass: 'border-sky-400/55 bg-sky-950/65 text-sky-200',
  },
  glacial_bastion: {
    id: 'glacial_bastion',
    name: 'Glacial Bastion',
    shortLabel: 'Glacial Bastion',
    requirement: 'Earth + Ice',
    effectLabel: '+25% Block Poise / -25% Chip',
    accent: '#67e8f9',
    badgeClass: 'border-cyan-300/55 bg-cyan-950/65 text-cyan-100',
  },
  eclipse_harmony: {
    id: 'eclipse_harmony',
    name: 'Eclipse Harmony',
    shortLabel: 'Eclipse Harmony',
    requirement: 'Light + Void',
    effectLabel: '15% Faster Skill Cooldowns',
    accent: '#e879f9',
    badgeClass: 'border-fuchsia-400/55 bg-fuchsia-950/65 text-fuchsia-200',
  },
  tri_unity: {
    id: 'tri_unity',
    name: 'Tri-Elemental Unity',
    shortLabel: 'Tri-Unity',
    requirement: '3 Distinct Elements',
    effectLabel: '+8% DMG & Rally Heal',
    accent: '#fde047',
    badgeClass: 'border-amber-300/55 bg-amber-950/65 text-amber-200',
  },
};

export function computeTeamResonanceIds(
  team: PlayableElementStyle[] | undefined,
): ElementalResonanceId[] {
  if (!team || team.length === 0) return [];
  const set = new Set(team);
  const out: ElementalResonanceId[] = [];
  if (set.has('fire') && set.has('wind')) out.push('blazing_gale');
  if (set.has('water') && set.has('lightning')) out.push('tempest_surge');
  if (set.has('earth') && set.has('ice')) out.push('glacial_bastion');
  if (set.has('light') && (set as Set<ElementStyle>).has('void')) {
    out.push('eclipse_harmony');
  }
  if (team.length >= 3 && set.size >= 3) out.push('tri_unity');
  return out;
}

export function getResonanceModifiers(
  ids: ElementalResonanceId[] | undefined,
): ResonanceModifiers {
  let moveSpeedMult = 1;
  let energyGainMult = 1;
  let chipDamageMult = 1;
  let skillCdMult = 1;
  let damageMult = 1;
  let rallyHealMult = 1;
  const active: ElementalResonanceSpec[] = [];

  if (ids && ids.length > 0) {
    for (const id of ids) {
      const spec = ELEMENTAL_RESONANCES[id];
      if (!spec) continue;
      active.push(spec);
      if (id === 'blazing_gale') moveSpeedMult *= 1.15;
      else if (id === 'tempest_surge') energyGainMult *= 1.2;
      else if (id === 'glacial_bastion') chipDamageMult *= 0.75;
      else if (id === 'eclipse_harmony') skillCdMult *= 0.85;
      else if (id === 'tri_unity') {
        damageMult *= 1.08;
        rallyHealMult *= 1.08;
      }
    }
  }

  return {
    moveSpeedMult,
    energyGainMult,
    chipDamageMult,
    skillCdMult,
    damageMult,
    rallyHealMult,
    active,
  };
}
