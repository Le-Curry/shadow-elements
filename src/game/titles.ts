import {PLAYABLE_STYLES} from './constants';
import {
  getMasteryRankInfo,
  MASTERY_THRESHOLDS,
  MasteryAndBountiesState,
} from './mastery';
import {RaidClearsMap} from './raid';
import {countTotalTrialStars, TOTAL_COMBO_TRIALS, TrialProgressMap} from './trials';
import {PlayerStats} from './types';

export const TITLES_STORAGE_KEY = 'shadow_elements_titles_v1';

export type TitleBadgeId =
  | 'shadow_initiate'
  | 'bounty_hunter'
  | 'trial_adept'
  | 'combo_savant'
  | 'elemental_disciple'
  | 'elemental_grandmaster'
  | 'eclipse_slayer'
  | 'survival_ironheart'
  | 'arena_champion'
  | 'titan_breaker';

export interface TitleUnlockContext {
  stats: PlayerStats;
  masteryState?: MasteryAndBountiesState;
  trialProgress?: TrialProgressMap;
  raidClears?: RaidClearsMap;
}

export interface TitleBadgeSpec {
  id: TitleBadgeId;
  title: string;
  sealChar: string;
  kanjiSub: string;
  colorPrimary: string;
  colorSecondary: string;
  bgHex: string;
  borderClass: string;
  unlockHint: string;
  checkUnlocked: (ctx: TitleUnlockContext) => boolean;
}

function getMaxMasteryRankIndex(ms?: MasteryAndBountiesState): number {
  if (!ms) return 0;
  let best = 0;
  for (const style of PLAYABLE_STYLES) {
    const xp = ms.xpByFighter[style] ?? 0;
    const rank = getMasteryRankInfo(xp);
    const idx = Math.max(
      0,
      MASTERY_THRESHOLDS.findIndex((t) => t.id === rank.id),
    );
    if (idx > best) best = idx;
  }
  return best;
}

export const ALL_TITLES: TitleBadgeSpec[] = [
  {
    id: 'shadow_initiate',
    title: 'Shadow Initiate',
    sealChar: '影',
    kanjiSub: '初段',
    colorPrimary: '#f59e0b',
    colorSecondary: '#fef3c7',
    bgHex: '#27130d',
    borderClass: 'border-amber-300/45 bg-amber-950/35 text-amber-100',
    unlockHint: 'Unlocked by default',
    checkUnlocked: () => true,
  },
  {
    id: 'bounty_hunter',
    title: 'Ashen Blade',
    sealChar: '灰',
    kanjiSub: '討伐',
    colorPrimary: '#fb923c',
    colorSecondary: '#fed7aa',
    bgHex: '#2c110a',
    borderClass: 'border-orange-400/50 bg-orange-950/35 text-orange-100',
    unlockHint: 'Claim 1 Dojo Bounty',
    checkUnlocked: ({masteryState}) =>
      (masteryState?.bountiesCompletedTotal ?? 0) >= 1,
  },
  {
    id: 'trial_adept',
    title: 'Form Apprentice',
    sealChar: '技',
    kanjiSub: '修練',
    colorPrimary: '#34d399',
    colorSecondary: '#a7f3d0',
    bgHex: '#06261d',
    borderClass: 'border-emerald-400/50 bg-emerald-950/35 text-emerald-100',
    unlockHint: 'Earn 12 Combo Trial stars',
    checkUnlocked: ({trialProgress}) =>
      countTotalTrialStars(trialProgress ?? {}) >= 12,
  },
  {
    id: 'combo_savant',
    title: 'Combo Virtuoso',
    sealChar: '極',
    kanjiSub: '皆伝',
    colorPrimary: '#2dd4bf',
    colorSecondary: '#ccfbf1',
    bgHex: '#052826',
    borderClass: 'border-teal-300/60 bg-teal-950/40 text-teal-100',
    unlockHint: `Complete all ${TOTAL_COMBO_TRIALS} Combo Trials`,
    checkUnlocked: ({trialProgress}) =>
      countTotalTrialStars(trialProgress ?? {}) >= TOTAL_COMBO_TRIALS,
  },
  {
    id: 'elemental_disciple',
    title: 'Elemental Adept',
    sealChar: '道',
    kanjiSub: '師範',
    colorPrimary: '#38bdf8',
    colorSecondary: '#e0f2fe',
    bgHex: '#082032',
    borderClass: 'border-sky-400/55 bg-sky-950/35 text-sky-100',
    unlockHint: 'Reach Mastery Rank II (Adept) on any fighter',
    checkUnlocked: ({masteryState}) => getMaxMasteryRankIndex(masteryState) >= 1,
  },
  {
    id: 'elemental_grandmaster',
    title: 'Grandmaster Seal',
    sealChar: '宗',
    kanjiSub: '宗家',
    colorPrimary: '#e879f9',
    colorSecondary: '#fae8ff',
    bgHex: '#290934',
    borderClass: 'border-fuchsia-400/60 bg-fuchsia-950/40 text-fuchsia-100',
    unlockHint: 'Reach Mastery Rank IV (Grandmaster) on any fighter',
    checkUnlocked: ({masteryState}) => getMaxMasteryRankIndex(masteryState) >= 3,
  },
  {
    id: 'eclipse_slayer',
    title: 'Shogun Slayer',
    sealChar: '蝕',
    kanjiSub: '覇者',
    colorPrimary: '#f43f5e',
    colorSecondary: '#ffe4e6',
    bgHex: '#330815',
    borderClass: 'border-rose-400/60 bg-rose-950/40 text-rose-100',
    unlockHint: 'Defeat Sovereign Kurai in Arcade Gauntlet',
    checkUnlocked: ({stats}) => (stats.arcadeClears?.length ?? 0) >= 1,
  },
  {
    id: 'survival_ironheart',
    title: 'Untouchable Shadow',
    sealChar: '無',
    kanjiSub: '影極',
    colorPrimary: '#fbbf24',
    colorSecondary: '#fef9c3',
    bgHex: '#2b1b06',
    borderClass: 'border-amber-300/60 bg-amber-950/40 text-amber-100',
    unlockHint: 'Earn 1 Perfect Round or reach a 5-Bout Survival Streak',
    checkUnlocked: ({stats}) =>
      (stats.perfectRounds ?? 0) >= 1 || (stats.bestSurvivalStreak ?? 0) >= 5,
  },
  {
    id: 'arena_champion',
    title: 'Dojo Sovereign',
    sealChar: '王',
    kanjiSub: '優勝',
    colorPrimary: '#facc15',
    colorSecondary: '#fffbeb',
    bgHex: '#292005',
    borderClass: 'border-yellow-300/65 bg-yellow-950/40 text-yellow-100',
    unlockHint: 'Win a Player Tournament championship',
    checkUnlocked: ({stats}) =>
      (stats.tournamentWins ?? 0) >= 1 ||
      (stats.tournamentClears?.length ?? 0) >= 1,
  },
  {
    id: 'titan_breaker',
    title: 'Titan Breaker',
    sealChar: '神',
    kanjiSub: '滅星',
    colorPrimary: '#c084fc',
    colorSecondary: '#f3e8ff',
    bgHex: '#1f0b38',
    borderClass: 'border-purple-400/60 bg-purple-950/40 text-purple-100',
    unlockHint: 'Clear any Eclipse Raid Titan encounter',
    checkUnlocked: ({raidClears}) =>
      Boolean(
        raidClears &&
          Object.values(raidClears).some((list) => Array.isArray(list) && list.length > 0),
      ),
  },
];

const VALID_TITLE_IDS = new Set<string>(ALL_TITLES.map((t) => t.id));

export function sanitizeTitleBadgeId(raw: unknown): TitleBadgeId {
  return typeof raw === 'string' && VALID_TITLE_IDS.has(raw)
    ? (raw as TitleBadgeId)
    : 'shadow_initiate';
}

export function getTitleBadgeSpec(id?: TitleBadgeId | string): TitleBadgeSpec {
  return ALL_TITLES.find((t) => t.id === id) ?? ALL_TITLES[0];
}

export function getUnlockedTitleIds(ctx: TitleUnlockContext): TitleBadgeId[] {
  return ALL_TITLES.filter((t) => t.checkUnlocked(ctx)).map((t) => t.id);
}

export function loadEquippedTitleId(ctx?: TitleUnlockContext): TitleBadgeId {
  if (typeof window === 'undefined') return 'shadow_initiate';
  try {
    const raw = window.localStorage.getItem(TITLES_STORAGE_KEY);
    if (!raw) return 'shadow_initiate';
    const parsed = JSON.parse(raw) as unknown;
    const candidate =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? sanitizeTitleBadgeId((parsed as {equippedId?: unknown}).equippedId)
        : sanitizeTitleBadgeId(parsed);
    if (ctx) {
      const spec = getTitleBadgeSpec(candidate);
      if (!spec.checkUnlocked(ctx)) {
        return 'shadow_initiate';
      }
    }
    return candidate;
  } catch {
    return 'shadow_initiate';
  }
}

export function saveEquippedTitleId(id: TitleBadgeId): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = sanitizeTitleBadgeId(id);
    window.localStorage.setItem(
      TITLES_STORAGE_KEY,
      JSON.stringify({equippedId: clean}),
    );
  } catch {
    // Ignore storage errors
  }
}
