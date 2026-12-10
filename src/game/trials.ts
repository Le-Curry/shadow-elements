import {DEFAULT_KEYBINDS, formatKeyCode, KeybindMap} from './keybinds';
import {getFighterComboSkill} from './skills';
import {PlayableElementStyle, SkillSlot, TrialHitEvent} from './types';
import type {TouchActionButton} from '../components/TouchInputBadges';

const TRIALS_STORAGE_KEY = 'shadow_elements_combo_trials_v2';

export type TrialStepToken =
  | {kind: 'dir'; label: string}
  | {kind: 'btn'; button: TouchActionButton}
  | {kind: 'op'; label: string};

export interface ComboTrialStep {
  id: string;
  label: string;
  touchTokens: TrialStepToken[];
  getKeyLabel: (keys: KeybindMap) => string;
  matches: (ev: TrialHitEvent) => boolean;
}

export interface ComboTrialSpec {
  id: string;
  fighter: PlayableElementStyle;
  index: 1 | 2 | 3 | 4;
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Signature' | 'Master';
  autoFillSurge: boolean;
  hint: string;
  steps: ComboTrialStep[];
}

export type TrialProgressMap = Record<string, boolean>;

const btn = (button: TouchActionButton): TrialStepToken => ({
  kind: 'btn',
  button,
});

function lightStep(id: string, stepNum?: 1 | 2 | 3): ComboTrialStep {
  return {
    id,
    label: stepNum ? `Light ${stepNum}` : 'Light',
    touchTokens: [btn('LIGHT')],
    getKeyLabel: (k) => formatKeyCode(k.light),
    matches: (ev) =>
      ev.action === 'attack_light' && (!stepNum || ev.comboStep === stepNum),
  };
}

function kickStep(id: string): ComboTrialStep {
  return {
    id,
    label: 'Kick',
    touchTokens: [btn('KICK')],
    getKeyLabel: (k) => formatKeyCode(k.kick),
    matches: (ev) => ev.action === 'kick_stand',
  };
}

function skillSlotStep(
  id: string,
  slot: SkillSlot,
  shortName: string,
): ComboTrialStep {
  const buttonName: TouchActionButton =
    slot === 1 ? 'SKILL 1' : slot === 2 ? 'SKILL 2' : 'SKILL 3';
  return {
    id,
    label: `Skill ${slot}: ${shortName}`,
    touchTokens: [btn(buttonName)],
    getKeyLabel: (k) =>
      formatKeyCode(slot === 1 ? k.skill1 : slot === 2 ? k.skill2 : k.skill3),
    matches: (ev) => Boolean(ev.isSkill && ev.skillSlot === slot),
  };
}

function surgeStep(id: string): ComboTrialStep {
  return {
    id,
    label: 'Surge',
    touchTokens: [btn('SURGE')],
    getKeyLabel: (k) => formatKeyCode(k.surge),
    matches: (ev) => ev.isSurge || ev.action === 'surge',
  };
}

function buildFighterTrials(
  fighter: PlayableElementStyle,
  surgeTitle: string,
): ComboTrialSpec[] {
  const s1 = getFighterComboSkill(fighter, 1);
  const s2 = getFighterComboSkill(fighter, 2);
  const s3 = getFighterComboSkill(fighter, 3);

  return [
    {
      id: `${fighter}_t1`,
      fighter,
      index: 1,
      title: s1.name,
      difficulty: 'Beginner',
      autoFillSurge: false,
      hint: `Tap Light, then immediately tap Skill 1 to unleash ${s1.name} (${s1.hitCount}-hit auto-combo).`,
      steps: [
        lightStep('s1', 1),
        skillSlotStep('s2', 1, s1.shortLabel),
      ],
    },
    {
      id: `${fighter}_t2`,
      fighter,
      index: 2,
      title: s2.name,
      difficulty: 'Intermediate',
      autoFillSurge: false,
      hint: s2.isCounterSkill
        ? `Tap Light or Kick, then press Skill 2 for ${s2.name}. It deflects strikes or auto-slashes forward!`
        : `Open with a quick Kick, then tap Skill 2 to cancel directly into ${s2.name}.`,
      steps: [
        kickStep('s1'),
        skillSlotStep('s2', 2, s2.shortLabel),
      ],
    },
    {
      id: `${fighter}_t3`,
      fighter,
      index: 3,
      title: s3.name,
      difficulty: 'Signature',
      autoFillSurge: false,
      hint: s3.isCounterSkill
        ? `Land Light → Light and tap Skill 3 (${s3.name}) to trigger its fiery counter-flurry or cross-slash.`
        : `Chain Light → Light, then tap Skill 3 to cancel into ${s3.name} (${s3.hitCount} hits).`,
      steps: [
        lightStep('s1', 1),
        lightStep('s2', 2),
        skillSlotStep('s3', 3, s3.shortLabel),
      ],
    },
    {
      id: `${fighter}_t4`,
      fighter,
      index: 4,
      title: surgeTitle,
      difficulty: 'Master',
      autoFillSurge: true,
      hint: 'Chain Light → Light and tap Surge before hitstun ends for an effortless ultimate finish.',
      steps: [
        lightStep('s1', 1),
        lightStep('s2', 2),
        surgeStep('s_surge'),
      ],
    },
  ];
}

export const COMBO_TRIALS_BY_FIGHTER: Record<
  PlayableElementStyle,
  ComboTrialSpec[]
> = {
  fire: buildFighterTrials('fire', 'Inferno Surge Finale'),
  earth: buildFighterTrials('earth', 'Cataclysm Surge Finale'),
  water: buildFighterTrials('water', 'Tidal Surge Finale'),
  wind: buildFighterTrials('wind', 'Tempest Surge Finale'),
  lightning: buildFighterTrials('lightning', 'Thunderclap Surge Finale'),
  ice: buildFighterTrials('ice', 'Absolute Zero Finale'),
  light: buildFighterTrials('light', 'Supernova Surge Finale'),
  wood: buildFighterTrials('wood', 'Ancient Grove Finale'),
  metal: buildFighterTrials('metal', 'Blade Storm Finale'),
  magma: buildFighterTrials('magma', 'Magma Fissure Finale'),
  venom: buildFighterTrials('venom', 'Viper Dance Finale'),
  void: buildFighterTrials('void', 'Event Horizon Finale'),
};

export const TOTAL_COMBO_TRIALS = 48;

export function loadTrialProgress(): TrialProgressMap {
  try {
    const raw = window.localStorage.getItem(TRIALS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: TrialProgressMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === true) out[k] = true;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveTrialProgress(progress: TrialProgressMap): void {
  try {
    window.localStorage.setItem(TRIALS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage errors
  }
}

export function markTrialCompleted(
  progress: TrialProgressMap,
  trialId: string,
): TrialProgressMap {
  if (progress[trialId]) return progress;
  const next = {...progress, [trialId]: true};
  saveTrialProgress(next);
  return next;
}

export function countFighterTrialStars(
  progress: TrialProgressMap,
  fighter: PlayableElementStyle,
): number {
  const list = COMBO_TRIALS_BY_FIGHTER[fighter];
  let count = 0;
  for (const t of list) {
    if (progress[t.id]) count++;
  }
  return count;
}

export function countTotalTrialStars(progress: TrialProgressMap): number {
  let count = 0;
  for (const list of Object.values(COMBO_TRIALS_BY_FIGHTER)) {
    for (const t of list) {
      if (progress[t.id]) count++;
    }
  }
  return count;
}

export function formatTrialStepKey(
  step: ComboTrialStep,
  keybinds: KeybindMap = DEFAULT_KEYBINDS.single,
): string {
  return step.getKeyLabel(keybinds);
}
