import {getDevUnlockAll} from './devMode';
import {PlayableElementStyle} from './types';

const MASTERY_STORAGE_KEY = 'shadow_elements_mastery_v1';

export type MasteryRankId = 'initiate' | 'adept' | 'master' | 'grandmaster';

export interface MasteryRankInfo {
  id: MasteryRankId;
  label: string;
  minXp: number;
  nextXp: number | null;
  progressPct: number;
  badgeClass: string;
  nameplateBorderClass: string;
  accent: string;
}

export const MASTERY_THRESHOLDS: Array<{
  id: MasteryRankId;
  label: string;
  minXp: number;
  badgeClass: string;
  nameplateBorderClass: string;
  accent: string;
}> = [
  {
    id: 'initiate',
    label: 'Initiate',
    minXp: 0,
    badgeClass: 'border-slate-400/35 bg-slate-900/70 text-slate-200',
    nameplateBorderClass: '',
    accent: '#94a3b8',
  },
  {
    id: 'adept',
    label: 'Adept',
    minXp: 100,
    badgeClass: 'border-emerald-400/50 bg-emerald-950/65 text-emerald-200',
    nameplateBorderClass: 'ring-1 ring-emerald-400/30',
    accent: '#34d399',
  },
  {
    id: 'master',
    label: 'Master',
    minXp: 300,
    badgeClass: 'border-amber-300/75 bg-amber-950/75 text-amber-200',
    nameplateBorderClass:
      'ring-1 ring-amber-300/75 border-amber-300/80 shadow-[0_0_10px_rgba(251,191,36,0.28)]',
    accent: '#fbbf24',
  },
  {
    id: 'grandmaster',
    label: 'Grandmaster',
    minXp: 650,
    badgeClass: 'border-fuchsia-300/80 bg-fuchsia-950/80 text-fuchsia-100',
    nameplateBorderClass:
      'ring-1 ring-fuchsia-300/80 border-amber-200/85 shadow-[0_0_14px_rgba(232,121,249,0.34)]',
    accent: '#f0abfc',
  },
];

export function getMasteryRankInfo(
  xpRaw: number,
  respectDevUnlock = true,
): MasteryRankInfo {
  const xp = Math.max(0, Math.floor(xpRaw || 0));
  if (respectDevUnlock && getDevUnlockAll()) {
    const gm = MASTERY_THRESHOLDS[MASTERY_THRESHOLDS.length - 1];
    return {
      id: gm.id,
      label: gm.label,
      minXp: gm.minXp,
      nextXp: null,
      progressPct: 100,
      badgeClass: gm.badgeClass,
      nameplateBorderClass: gm.nameplateBorderClass,
      accent: gm.accent,
    };
  }
  let tierIdx = 0;
  for (let i = MASTERY_THRESHOLDS.length - 1; i >= 0; i--) {
    if (xp >= MASTERY_THRESHOLDS[i].minXp) {
      tierIdx = i;
      break;
    }
  }
  const cur = MASTERY_THRESHOLDS[tierIdx];
  const next = MASTERY_THRESHOLDS[tierIdx + 1] ?? null;
  const progressPct = next
    ? Math.max(
        0,
        Math.min(100, ((xp - cur.minXp) / (next.minXp - cur.minXp)) * 100),
      )
    : 100;
  return {
    id: cur.id,
    label: cur.label,
    minXp: cur.minXp,
    nextXp: next ? next.minXp : null,
    progressPct,
    badgeClass: cur.badgeClass,
    nameplateBorderClass: cur.nameplateBorderClass,
    accent: cur.accent,
  };
}

export type DojoBountyKind =
  | 'win_no_chip_round'
  | 'land_all_three_skills'
  | 'surge_ko_finish'
  | 'win_matches_2'
  | 'combo_5_hits'
  | 'raid_or_boss_win'
  | 'critical_hits_3'
  | 'shield_shatter'
  | 'crew_assist_hit';

export interface DojoBountyTemplate {
  kind: DojoBountyKind;
  title: string;
  description: string;
  target: number;
  xpReward: number;
}

export const DOJO_BOUNTY_POOL: DojoBountyTemplate[] = [
  {
    kind: 'win_no_chip_round',
    title: 'Iron Guard Master',
    description: 'Win a round without taking guard chip damage.',
    target: 1,
    xpReward: 70,
  },
  {
    kind: 'land_all_three_skills',
    title: 'Triple Art Flow',
    description: 'Land Skill 1, Skill 2, and Skill 3 in a single match.',
    target: 1,
    xpReward: 75,
  },
  {
    kind: 'surge_ko_finish',
    title: 'Elemental Finisher',
    description: 'Defeat a rival or boss with an Elemental Surge.',
    target: 1,
    xpReward: 85,
  },
  {
    kind: 'win_matches_2',
    title: 'Dojo Victor',
    description: 'Win 2 matches in any playable mode.',
    target: 2,
    xpReward: 80,
  },
  {
    kind: 'combo_5_hits',
    title: 'Relentless Chain',
    description: 'Land a 5+ hit combo during a real match.',
    target: 1,
    xpReward: 65,
  },
  {
    kind: 'raid_or_boss_win',
    title: 'Titan Slayer',
    description: 'Defeat an Eclipse Raid Titan or Void Master Kage.',
    target: 1,
    xpReward: 110,
  },
  {
    kind: 'critical_hits_3',
    title: 'Razor Precision',
    description: 'Land 3 Critical Hits across matches.',
    target: 3,
    xpReward: 65,
  },
  {
    kind: 'shield_shatter',
    title: 'Armor Breaker',
    description: 'Shatter an Eclipse Raid boss armor shield.',
    target: 1,
    xpReward: 90,
  },
  {
    kind: 'crew_assist_hit',
    title: 'Squad Synergy',
    description: 'Call a Tag Assist in 3v3 Crew Battle.',
    target: 1,
    xpReward: 60,
  },
];

export interface ActiveDojoBounty {
  id: string;
  kind: DojoBountyKind;
  title: string;
  description: string;
  target: number;
  progress: number;
  xpReward: number;
  claimed: boolean;
}

export interface MasteryAndBountiesState {
  xpByFighter: Record<PlayableElementStyle, number>;
  bounties: ActiveDojoBounty[];
  lastRefreshDay: string;
  bountiesCompletedTotal: number;
  lastActiveFighter: PlayableElementStyle;
}

export interface MatchBountyReport {
  fighter: PlayableElementStyle;
  won: boolean;
  wonRoundNoChip: boolean;
  landedSkill1: boolean;
  landedSkill2: boolean;
  landedSkill3: boolean;
  finishedWithSurge: boolean;
  highestCombo: number;
  criticalHits: number;
  defeatedBossOrRaid: boolean;
  shatteredRaidShield: boolean;
  usedCrewAssist: boolean;
  bonusXp?: number;
}

const ALL_STYLES: PlayableElementStyle[] = [
  'fire',
  'earth',
  'water',
  'wind',
  'lightning',
  'ice',
  'light',
  'wood',
  'metal',
  'magma',
  'venom',
  'void',
];

function getTodayKey(): string {
  try {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  } catch {
    return 'default';
  }
}

function emptyXpMap(): Record<PlayableElementStyle, number> {
  return {
    fire: 0,
    earth: 0,
    water: 0,
    wind: 0,
    lightning: 0,
    ice: 0,
    light: 0,
    wood: 0,
    metal: 0,
    magma: 0,
    venom: 0,
    void: 0,
  };
}

export function rollThreeBounties(
  excludeKinds: DojoBountyKind[] = [],
): ActiveDojoBounty[] {
  const preferred = DOJO_BOUNTY_POOL.filter(
    (b) => !excludeKinds.includes(b.kind),
  );
  const pool =
    preferred.length >= 3 ? [...preferred] : [...DOJO_BOUNTY_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const stamp = Date.now();
  return pool.slice(0, 3).map((tpl, idx) => ({
    id: `${tpl.kind}_${stamp}_${idx}`,
    kind: tpl.kind,
    title: tpl.title,
    description: tpl.description,
    target: tpl.target,
    progress: 0,
    xpReward: tpl.xpReward,
    claimed: false,
  }));
}

export function createDefaultMasteryState(): MasteryAndBountiesState {
  // Start with the 3 iconic example bounties so players see them right away
  const initialKinds: DojoBountyKind[] = [
    'win_no_chip_round',
    'land_all_three_skills',
    'surge_ko_finish',
  ];
  const stamp = Date.now();
  const bounties: ActiveDojoBounty[] = initialKinds.map((kind, idx) => {
    const tpl = DOJO_BOUNTY_POOL.find((b) => b.kind === kind)!;
    return {
      id: `${tpl.kind}_${stamp}_${idx}`,
      kind: tpl.kind,
      title: tpl.title,
      description: tpl.description,
      target: tpl.target,
      progress: 0,
      xpReward: tpl.xpReward,
      claimed: false,
    };
  });
  return {
    xpByFighter: emptyXpMap(),
    bounties,
    lastRefreshDay: getTodayKey(),
    bountiesCompletedTotal: 0,
    lastActiveFighter: 'fire',
  };
}

export function loadMasteryState(): MasteryAndBountiesState {
  if (typeof window === 'undefined') return createDefaultMasteryState();
  try {
    const raw = window.localStorage.getItem(MASTERY_STORAGE_KEY);
    if (!raw) return createDefaultMasteryState();
    const parsed = JSON.parse(raw) as Partial<MasteryAndBountiesState>;
    if (!parsed || typeof parsed !== 'object') {
      return createDefaultMasteryState();
    }
    const xpByFighter = emptyXpMap();
    if (parsed.xpByFighter && typeof parsed.xpByFighter === 'object') {
      for (const s of ALL_STYLES) {
        const val = (parsed.xpByFighter as Record<string, unknown>)[s];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
          xpByFighter[s] = Math.floor(val);
        }
      }
    }
    const today = getTodayKey();
    const validBounties = Array.isArray(parsed.bounties)
      ? parsed.bounties.filter(
          (b): b is ActiveDojoBounty =>
            Boolean(b) &&
            typeof b.id === 'string' &&
            typeof b.kind === 'string' &&
            typeof b.title === 'string' &&
            typeof b.target === 'number',
        )
      : [];
    const bounties =
      validBounties.length === 3 ? validBounties : rollThreeBounties();
    const lastActiveFighter: PlayableElementStyle = ALL_STYLES.includes(
      parsed.lastActiveFighter as PlayableElementStyle,
    )
      ? (parsed.lastActiveFighter as PlayableElementStyle)
      : 'fire';
    return {
      xpByFighter,
      bounties,
      lastRefreshDay:
        typeof parsed.lastRefreshDay === 'string'
          ? parsed.lastRefreshDay
          : today,
      bountiesCompletedTotal:
        typeof parsed.bountiesCompletedTotal === 'number'
          ? Math.max(0, Math.floor(parsed.bountiesCompletedTotal))
          : 0,
      lastActiveFighter,
    };
  } catch {
    return createDefaultMasteryState();
  }
}

export function saveMasteryState(state: MasteryAndBountiesState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function awardFighterMasteryXp(
  state: MasteryAndBountiesState,
  fighter: PlayableElementStyle,
  xpDelta: number,
): MasteryAndBountiesState {
  if (xpDelta <= 0) return state;
  const next: MasteryAndBountiesState = {
    ...state,
    lastActiveFighter: fighter,
    xpByFighter: {
      ...state.xpByFighter,
      [fighter]: (state.xpByFighter[fighter] ?? 0) + Math.round(xpDelta),
    },
  };
  saveMasteryState(next);
  return next;
}

export function applyMatchBountyProgress(
  state: MasteryAndBountiesState,
  report: MatchBountyReport,
): {next: MasteryAndBountiesState; xpEarned: number} {
  const baseXp = report.won ? 45 : 18;
  const comboXp = report.highestCombo >= 5 ? 10 : 0;
  const xpEarned = baseXp + comboXp + (report.bonusXp ?? 0);

  const nextBounties = state.bounties.map((b) => {
    if (b.claimed || b.progress >= b.target) return b;
    let inc = 0;
    switch (b.kind) {
      case 'win_no_chip_round':
        if (report.wonRoundNoChip) inc = 1;
        break;
      case 'land_all_three_skills':
        if (report.landedSkill1 && report.landedSkill2 && report.landedSkill3) {
          inc = 1;
        }
        break;
      case 'surge_ko_finish':
        if (report.won && report.finishedWithSurge) inc = 1;
        break;
      case 'win_matches_2':
        if (report.won) inc = 1;
        break;
      case 'combo_5_hits':
        if (report.highestCombo >= 5) inc = 1;
        break;
      case 'raid_or_boss_win':
        if (report.won && report.defeatedBossOrRaid) inc = 1;
        break;
      case 'critical_hits_3':
        inc = report.criticalHits;
        break;
      case 'shield_shatter':
        if (report.shatteredRaidShield) inc = 1;
        break;
      case 'crew_assist_hit':
        if (report.usedCrewAssist) inc = 1;
        break;
    }
    if (inc <= 0) return b;
    return {...b, progress: Math.min(b.target, b.progress + inc)};
  });

  const next: MasteryAndBountiesState = {
    ...state,
    lastActiveFighter: report.fighter,
    xpByFighter: {
      ...state.xpByFighter,
      [report.fighter]: (state.xpByFighter[report.fighter] ?? 0) + xpEarned,
    },
    bounties: nextBounties,
  };
  saveMasteryState(next);
  return {next, xpEarned};
}

export function claimDojoBounty(
  state: MasteryAndBountiesState,
  bountyId: string,
  targetFighter?: PlayableElementStyle,
): MasteryAndBountiesState {
  const found = state.bounties.find((b) => b.id === bountyId);
  if (!found || found.claimed || found.progress < found.target) return state;
  const recipient = targetFighter ?? state.lastActiveFighter ?? 'fire';
  const next: MasteryAndBountiesState = {
    ...state,
    bountiesCompletedTotal: state.bountiesCompletedTotal + 1,
    xpByFighter: {
      ...state.xpByFighter,
      [recipient]: (state.xpByFighter[recipient] ?? 0) + found.xpReward,
    },
    bounties: state.bounties.map((b) =>
      b.id === bountyId ? {...b, claimed: true} : b,
    ),
  };
  saveMasteryState(next);
  return next;
}

export function refreshDojoBounties(
  state: MasteryAndBountiesState,
): MasteryAndBountiesState {
  const prevKinds = state.bounties.map((b) => b.kind);
  const next: MasteryAndBountiesState = {
    ...state,
    bounties: rollThreeBounties(prevKinds),
    lastRefreshDay: getTodayKey(),
  };
  saveMasteryState(next);
  return next;
}

export function hasAnyMasteryRank(
  state: MasteryAndBountiesState | undefined,
  minRank: 'master' | 'grandmaster',
): boolean {
  if (getDevUnlockAll()) return true;
  if (!state) return false;
  const threshold = minRank === 'grandmaster' ? 650 : 300;
  return Object.values(state.xpByFighter).some((xp) => xp >= threshold);
}
