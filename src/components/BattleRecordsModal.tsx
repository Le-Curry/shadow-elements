import {useEffect, useRef, useState} from 'react';
import {
  Award,
  Check,
  Copy,
  Crown,
  Download,
  RefreshCw,
  RotateCcw,
  Star,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {FIGHTER_SPECS, PLAYABLE_STYLES} from '../game/constants';
import {
  getMasteryRankInfo,
  MasteryAndBountiesState,
} from '../game/mastery';
import {
  exportSaveBackupCode,
  importSaveBackupCode,
} from '../game/saveBackup';
import {loadRaidClears, RaidClearsMap} from '../game/raid';
import {
  ALL_TITLES,
  getUnlockedTitleIds,
  loadEquippedTitleId,
  saveEquippedTitleId,
  TitleBadgeId,
} from '../game/titles';
import {
  countFighterTrialStars,
  countTotalTrialStars,
  TOTAL_COMBO_TRIALS,
  TrialProgressMap,
} from '../game/trials';
import {PlayerStats} from '../game/types';

export interface BattleRecordsContentProps {
  stats: PlayerStats;
  trialProgress?: TrialProgressMap;
  masteryState?: MasteryAndBountiesState;
  raidClears?: RaidClearsMap;
  onClaimBounty?: (bountyId: string) => void;
  onRefreshBounties?: () => void;
  onResetStats: () => void;
  showResetFooter?: boolean;
  onDone?: () => void;
}

export function BattleRecordsContent({
  stats,
  trialProgress = {},
  masteryState,
  raidClears,
  onClaimBounty,
  onRefreshBounties,
  onResetStats,
  showResetFooter = true,
  onDone,
}: BattleRecordsContentProps) {
  const resolvedRaidClears = raidClears ?? loadRaidClears();
  const titleUnlockCtx = {
    stats,
    masteryState,
    trialProgress,
    raidClears: resolvedRaidClears,
  };
  const unlockedTitleSet = new Set(getUnlockedTitleIds(titleUnlockCtx));
  const [equippedTitleId, setEquippedTitleId] = useState<TitleBadgeId>(() =>
    loadEquippedTitleId(titleUnlockCtx),
  );
  const [backupOpen, setBackupOpen] = useState(false);
  const [backupInput, setBackupInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);

  const copyTimerRef = useRef<number | null>(null);
  const reloadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current);
      }
    };
  }, []);

  const handleCopySaveCode = async () => {
    try {
      const code = exportSaveBackupCode();
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        setBackupInput(code);
        setBackupOpen(true);
      }
      setCopiedCode(true);
      setBackupStatus({
        kind: 'ok',
        text: 'Save backup code copied to clipboard!',
      });
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedCode(false);
      }, 2200);
    } catch {
      const code = exportSaveBackupCode();
      setBackupInput(code);
      setBackupOpen(true);
      setBackupStatus({
        kind: 'ok',
        text: 'Generated save code below — copy it manually.',
      });
    }
  };

  const handleRestoreSaveCode = () => {
    const res = importSaveBackupCode(backupInput);
    if (!res.ok) {
      setBackupStatus({kind: 'err', text: res.error});
      return;
    }
    setBackupStatus({
      kind: 'ok',
      text: `${res.summary} Reloading saved state...`,
    });
    if (reloadTimerRef.current !== null) {
      window.clearTimeout(reloadTimerRef.current);
    }
    reloadTimerRef.current = window.setTimeout(() => {
      reloadTimerRef.current = null;
      try {
        window.location.reload();
      } catch {
        // ignore
      }
    }, 650);
  };
  const totalTrialStars = countTotalTrialStars(trialProgress);
  const [confirmingReset, setConfirmingReset] = useState(false);

  const winRate =
    stats.matchesPlayed > 0
      ? Math.round((stats.matchesWon / stats.matchesPlayed) * 100)
      : 0;

  return (
    <div className="records-root space-y-5">
      {/* Core Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="col-span-2 bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
          <div className="text-xs font-medium text-amber-100/65">
            Matches Won
          </div>
          <div className="mt-1 font-mono-tabular text-stat-value font-bold text-amber-50 whitespace-nowrap">
            {stats.matchesWon}
            <span className="text-sm font-medium text-amber-200/55">
              {' '}
              / {stats.matchesPlayed}
            </span>
          </div>
          <div className="mt-0.5 font-mono-tabular text-xs text-amber-300/80">
            {winRate}% win rate
          </div>
        </div>

        <div className="bg-black/45 border border-rose-400/20 rounded-xl px-4 py-3">
          <div className="text-xs font-medium text-rose-200/85">
            Best Survival Streak
          </div>
          <div className="mt-1 font-mono-tabular text-stat-value font-bold text-rose-300 whitespace-nowrap">
            {stats.bestSurvivalStreak}
            <span className="text-xs font-semibold text-amber-100/60">
              {' '}
              wins
            </span>
          </div>
          <div className="mt-0.5 text-[11px] sm:text-xs text-amber-100/55">
            Endless Survival record
          </div>
        </div>

        <div className="bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
          <div className="text-xs font-medium text-amber-100/65">
            Perfect Rounds
          </div>
          <div className="mt-1 font-mono-tabular text-stat-value font-bold text-amber-300 whitespace-nowrap">
            {stats.perfectRounds}
          </div>
          <div className="mt-0.5 text-[11px] sm:text-xs text-amber-100/55">
            Won at 100% health
          </div>
        </div>

        <div className="bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
          <div className="text-xs font-medium text-amber-100/65">
            Highest Combo
          </div>
          <div className="mt-1 font-mono-tabular text-stat-value font-bold text-orange-300 whitespace-nowrap">
            {stats.highestCombo}
            <span className="text-xs font-semibold text-amber-100/60">
              {' '}
              hits
            </span>
          </div>
          <div className="mt-0.5 text-[11px] sm:text-xs text-amber-100/55">
            Max consecutive streak
          </div>
        </div>

        <div className="bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
          <div className="text-xs font-medium text-amber-100/65">
            Critical Hits
          </div>
          <div className="mt-1 font-mono-tabular text-stat-value font-bold text-yellow-200 whitespace-nowrap">
            {stats.criticalHits}
          </div>
          <div className="mt-0.5 text-[11px] sm:text-xs text-amber-100/55">
            Unblocked crits landed
          </div>
        </div>

        <div className="bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
          <div className="text-xs font-medium text-amber-100/65">
            Weapon Disarms
          </div>
          <div className="mt-1 font-mono-tabular text-stat-value font-bold text-rose-300 whitespace-nowrap">
            {stats.weaponDisarms}
          </div>
          <div className="mt-0.5 text-[11px] sm:text-xs text-amber-100/55">
            Opponents shocked
          </div>
        </div>

        <div className="bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
          <div className="text-xs font-medium text-amber-100/65">
            Gauntlet Clears
          </div>
          <div className="mt-1 font-mono-tabular text-stat-value font-bold text-fuchsia-300 whitespace-nowrap">
            {stats.arcadeClears.length}
            <span className="text-sm font-medium text-amber-200/55">
              {' '}
              / {PLAYABLE_STYLES.length}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] sm:text-xs text-amber-100/55">
            {stats.grandmasterArcadeClears.length > 0
              ? `${stats.grandmasterArcadeClears.length}/${PLAYABLE_STYLES.length} Grandmaster Crowns`
              : 'Masters crowned'}
          </div>
        </div>

        <div className="col-span-2 sm:col-span-4 bg-black/45 border border-amber-300/22 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-amber-200/85">
              Player Tournament Wins
            </div>
            <div className="mt-0.5 text-[11px] sm:text-xs text-amber-100/58">
              {stats.tournamentClears.length}/{PLAYABLE_STYLES.length} fighters crowned
              {stats.grandmasterTournamentClears.length > 0
                ? ` · ${stats.grandmasterTournamentClears.length}/${PLAYABLE_STYLES.length} Grandmaster Trophies`
                : ' · Grandmaster wins earn Violet Trophy'}
            </div>
          </div>
          <div className="font-mono-tabular text-stat-value font-bold text-amber-300 whitespace-nowrap">
            {stats.tournamentWins}
            <span className="text-xs font-semibold text-amber-100/60">
              {' '}
              {stats.tournamentWins === 1 ? 'title' : 'titles'}
            </span>
          </div>
        </div>

        {/* Combo Trial Stars Summary */}
        <div className="col-span-2 sm:col-span-4 bg-black/45 border border-emerald-400/24 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-200/90">
              <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
              <span>Dojo Combo Trial Stars</span>
            </div>
            <div className="mt-0.5 text-[11px] sm:text-xs text-amber-100/58">
              Complete 4 progressive trials per fighter in Dojo Training · Earn ★ Stars &amp; Mastery XP
            </div>
          </div>
          <div className="font-mono-tabular text-stat-value font-bold text-amber-300 whitespace-nowrap">
            ★ {totalTrialStars}
            <span className="text-sm font-medium text-amber-200/55">
              {' '}
              / {TOTAL_COMBO_TRIALS}
            </span>
          </div>
        </div>
      </div>

      {/* Compact Daily Dojo Bounties Panel */}
      {masteryState && (
        <div className="pt-4 border-t border-amber-100/12">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-cyan-200/90">
                <Award className="w-3.5 h-3.5 text-cyan-300" />
                <span>Dojo Bounties</span>
              </span>
              <span className="ml-2 text-[11px] text-amber-100/55">
                Claim bonus Mastery XP for your active fighter
              </span>
            </div>
            {onRefreshBounties && (
              <button
                type="button"
                onClick={onRefreshBounties}
                className="min-h-[30px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider border border-cyan-400/35 bg-cyan-950/45 text-cyan-200 hover:bg-cyan-900/60 hover:border-cyan-300/65 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh Bounties</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {masteryState.bounties.map((b) => {
              const pct = Math.min(100, Math.round((b.progress / Math.max(1, b.target)) * 100));
              const ready = b.progress >= b.target && !b.claimed;
              return (
                <div
                  key={b.id}
                  className={`rounded-xl px-3 py-2.5 border flex flex-col justify-between gap-2 ${
                    b.claimed
                      ? 'bg-emerald-950/25 border-emerald-400/35 opacity-75'
                      : ready
                        ? 'bg-amber-950/40 border-amber-300/65'
                        : 'bg-black/45 border-amber-100/12'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-amber-50 leading-tight">
                        {b.title}
                      </span>
                      <span className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-300/30 text-cyan-200 whitespace-nowrap">
                        +{b.xpReward} XP
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-amber-100/65 leading-snug">
                      {b.description}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono-tabular text-amber-200/75">
                      <span>Progress</span>
                      <span>
                        {Math.min(b.progress, b.target)} / {b.target}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          b.claimed
                            ? 'bg-emerald-400'
                            : ready
                              ? 'bg-amber-400'
                              : 'bg-cyan-400'
                        }`}
                        style={{width: `${pct}%`}}
                      />
                    </div>
                    {b.claimed ? (
                      <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        <Check className="w-3 h-3" />
                        <span>Claimed</span>
                      </div>
                    ) : ready && onClaimBounty ? (
                      <button
                        type="button"
                        onClick={() => onClaimBounty(b.id)}
                        className="w-full min-h-[28px] rounded-md text-[11px] font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 to-orange-400 hover:brightness-110 cursor-pointer"
                      >
                        Claim +{b.xpReward} XP
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Fighter Mastery Levels */}
      {masteryState && (
        <div className="pt-4 border-t border-amber-100/12">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
            <span className="text-xs font-semibold tracking-wider uppercase text-amber-200/85">
              Fighter Mastery Ranks
            </span>
            <span className="text-[11px] text-amber-100/55">
              Earn XP from matches, Combo Trials &amp; Dojo Bounties · All nameplate borders unlocked
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {PLAYABLE_STYLES.map((style) => {
              const spec = FIGHTER_SPECS[style];
              const xp = masteryState.xpByFighter[style] ?? 0;
              const info = getMasteryRankInfo(xp);
              return (
                <div
                  key={`mastery-${style}`}
                  className={`rounded-xl px-3 py-2 border border-amber-100/15 bg-black/45 ${info.nameplateBorderClass}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-50">
                      {spec.name}
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${info.badgeClass}`}>
                      {info.label}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.round(info.progressPct)}%`,
                        backgroundColor: spec.accentPrimary,
                      }}
                    />
                  </div>
                  <div className="mt-1 font-mono-tabular text-[10px] text-amber-100/65">
                    {xp} XP {info.nextXp ? `/ ${info.nextXp}` : '· MAX'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Arcade Gauntlet Completion by Fighter */}
      <div className="pt-4 border-t border-amber-100/12">
        <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
          <span className="text-xs font-semibold tracking-wider uppercase text-amber-200/80">
            Arcade Gauntlet Mastery
          </span>
          <span className="text-[11px] text-amber-100/55">
            Defeat Sovereign Kurai, The Eclipse Shogun · Grandmaster earns Violet Crown
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {PLAYABLE_STYLES.map((style) => {
            const spec = FIGHTER_SPECS[style];
            const cleared = stats.arcadeClears.includes(style);
            const grandmasterCleared =
              stats.grandmasterArcadeClears.includes(style);
            return (
              <div
                key={style}
                className={`rounded-xl px-3 py-2.5 border transition-colors ${
                  grandmasterCleared
                    ? 'bg-fuchsia-950/35 border-fuchsia-400/55 shadow-[0_0_16px_rgba(232,121,249,0.18)]'
                    : cleared
                      ? 'bg-amber-950/35 border-amber-300/45'
                      : 'bg-black/40 border-amber-100/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-display text-sm font-bold uppercase tracking-wider text-amber-50">
                    {spec.name}
                  </span>
                  <Crown
                    className={`w-4 h-4 shrink-0 ${
                      grandmasterCleared
                        ? 'text-fuchsia-300 fill-fuchsia-400/40'
                        : cleared
                          ? 'text-amber-300 fill-amber-300/35'
                          : 'text-amber-100/20'
                    }`}
                  />
                </div>
                <div className="phone-sub-label phone-wrap-text mt-0.5 text-[11px] text-amber-100/60 truncate">
                  {spec.title}
                </div>
                <div
                  className={`mt-1.5 text-[11px] font-semibold ${
                    grandmasterCleared
                      ? 'text-fuchsia-200'
                      : cleared
                        ? 'text-amber-300'
                        : 'text-amber-100/40'
                  }`}
                >
                  {grandmasterCleared
                    ? 'Grandmaster Crown'
                    : cleared
                      ? 'Eclipse Shogun Slain'
                      : 'Not Yet Cleared'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Player Tournament Trophies by Fighter */}
      <div className="pt-4 border-t border-amber-100/12">
        <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
          <span className="text-xs font-semibold tracking-wider uppercase text-amber-200/80">
            Player Tournament Trophies
          </span>
          <span className="text-[11px] text-amber-100/55">
            Win an 8-fighter bracket · Grandmaster earns Violet Trophy
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {PLAYABLE_STYLES.map((style) => {
            const spec = FIGHTER_SPECS[style];
            const won = stats.tournamentClears.includes(style);
            const gmWon = stats.grandmasterTournamentClears.includes(style);
            return (
              <div
                key={`tourney-${style}`}
                className={`rounded-xl px-3 py-2.5 border transition-colors ${
                  gmWon
                    ? 'bg-fuchsia-950/35 border-fuchsia-400/55 shadow-[0_0_16px_rgba(232,121,249,0.18)]'
                    : won
                      ? 'bg-amber-950/35 border-amber-300/45'
                      : 'bg-black/40 border-amber-100/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-display text-sm font-bold uppercase tracking-wider text-amber-50">
                    {spec.name}
                  </span>
                  <Trophy
                    className={`w-4 h-4 shrink-0 ${
                      gmWon
                        ? 'text-fuchsia-300 fill-fuchsia-400/35'
                        : won
                          ? 'text-amber-300 fill-amber-300/30'
                          : 'text-amber-100/20'
                    }`}
                  />
                </div>
                <div className="phone-sub-label phone-wrap-text mt-0.5 text-[11px] text-amber-100/60 truncate">
                  {spec.title}
                </div>
                <div
                  className={`mt-1.5 text-[11px] font-semibold ${
                    gmWon
                      ? 'text-fuchsia-200'
                      : won
                        ? 'text-amber-300'
                        : 'text-amber-100/40'
                  }`}
                >
                  {gmWon
                    ? 'Grandmaster Trophy'
                    : won
                      ? 'Tournament Champ'
                      : 'No Trophy Yet'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Combo Trial Stars by Fighter */}
      <div className="pt-4 border-t border-amber-100/12">
        <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
          <span className="text-xs font-semibold tracking-wider uppercase text-emerald-200/85">
            Combo Trials Mastery
          </span>
          <span className="text-[11px] text-amber-100/55">
            ★ {totalTrialStars} / {TOTAL_COMBO_TRIALS} stars earned
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {PLAYABLE_STYLES.map((style) => {
            const spec = FIGHTER_SPECS[style];
            const earned = countFighterTrialStars(trialProgress, style);
            const complete = earned === 4;
            return (
              <div
                key={`trial-${style}`}
                className={`rounded-xl px-3 py-2 border transition-colors ${
                  complete
                    ? 'bg-emerald-950/35 border-emerald-400/50'
                    : earned > 0
                      ? 'bg-amber-950/25 border-amber-300/35'
                      : 'bg-black/40 border-amber-100/10'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-50">
                    {spec.name}
                  </span>
                  <span
                    className={`font-mono-tabular text-xs font-bold ${
                      complete
                        ? 'text-emerald-300'
                        : earned > 0
                          ? 'text-amber-300'
                          : 'text-amber-100/35'
                    }`}
                  >
                    ★ {earned}/4
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1" aria-hidden="true">
                  {[1, 2, 3, 4].map((n) => (
                    <Star
                      key={n}
                      className={`w-3 h-3 ${
                        n <= earned
                          ? complete
                            ? 'text-emerald-300 fill-emerald-300'
                            : 'text-amber-300 fill-amber-300'
                          : 'text-amber-100/18'
                      }`}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Martial-Arts Titles & Calligraphy Seals */}
      <div className="pt-4 border-t border-amber-100/12 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-amber-200/85">
            <Award className="w-3.5 h-3.5 text-amber-300" />
            <span>Martial-Arts Titles &amp; Calligraphy Seals</span>
          </div>
          <span className="text-[11px] font-mono-tabular text-amber-100/60">
            {unlockedTitleSet.size} / {ALL_TITLES.length} Unlocked · Shown on Victory Cards
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {ALL_TITLES.map((t) => {
            const unlocked = unlockedTitleSet.has(t.id);
            const equipped = equippedTitleId === t.id;
            return (
              <div
                key={t.id}
                className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2.5 transition-colors ${
                  equipped
                    ? t.borderClass
                    : unlocked
                      ? 'bg-black/45 border-amber-100/18 text-amber-50'
                      : 'bg-black/30 border-white/10 text-amber-100/45 opacity-70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded border flex flex-col items-center justify-center shrink-0 leading-none"
                    style={{
                      backgroundColor: unlocked ? t.bgHex : '#111116',
                      borderColor: unlocked ? t.colorPrimary : 'rgba(255,255,255,0.18)',
                      color: unlocked ? t.colorSecondary : 'rgba(255,255,255,0.4)',
                    }}
                  >
                    <span className="text-[13px] font-black">{t.sealChar}</span>
                    <span className="text-[7px] font-bold opacity-85">{t.kanjiSub}</span>
                  </span>
                  <div className="min-w-0">
                    <div className="font-display text-xs font-extrabold uppercase tracking-wider truncate">
                      {t.title}
                    </div>
                    <div className="text-[10.5px] leading-snug opacity-80 truncate">
                      {t.unlockHint}
                    </div>
                  </div>
                </div>

                {unlocked ? (
                  <button
                    type="button"
                    disabled={equipped}
                    onClick={() => {
                      setEquippedTitleId(t.id);
                      saveEquippedTitleId(t.id);
                    }}
                    className={`min-h-[28px] px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider shrink-0 transition-colors ${
                      equipped
                        ? 'bg-emerald-500/22 border border-emerald-300/60 text-emerald-100 cursor-default'
                        : 'bg-amber-400/18 border border-amber-300/45 text-amber-100 hover:bg-amber-400/30 cursor-pointer'
                    }`}
                  >
                    {equipped ? 'Equipped' : 'Equip'}
                  </button>
                ) : (
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-1 rounded bg-black/45 border border-white/10 shrink-0">
                    Locked
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Portable Save Backup (Export / Import Progress) */}
      <div className="pt-4 border-t border-amber-100/12 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-cyan-200/90">
              <Download className="w-3.5 h-3.5 text-cyan-300" />
              <span>Portable Save Backup</span>
            </div>
            <p className="text-[11px] text-amber-100/60 mt-0.5">
              Export or restore Mastery XP, Crowns, Trophies, Streaks, Trial Stars, Cosmetics, Presets &amp; Touch Layout.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySaveCode}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-300/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-xs font-bold text-cyan-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Copy Save Code</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setBackupOpen((prev) => !prev);
                setBackupStatus(null);
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200/28 bg-black/50 hover:bg-white/10 text-xs font-bold text-amber-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-amber-300" />
              <span>Restore Save</span>
            </button>
          </div>
        </div>

        {backupOpen && (
          <div className="rounded-xl border border-amber-100/15 bg-black/55 p-3 space-y-2">
            <textarea
              value={backupInput}
              onChange={(e) => setBackupInput(e.target.value)}
              placeholder="Paste your SEBK1:... save backup code here"
              rows={3}
              className="w-full rounded-lg bg-black/75 border border-amber-100/20 px-2.5 py-2 font-mono text-[11px] text-amber-50 placeholder:text-amber-100/35 focus:outline-none focus:border-cyan-300/60"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setBackupInput('');
                  setBackupOpen(false);
                  setBackupStatus(null);
                }}
                className="min-h-[34px] px-3 py-1 rounded-lg border border-amber-100/15 bg-white/5 text-[11px] font-semibold text-amber-100/80 hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRestoreSaveCode}
                className="min-h-[34px] px-3.5 py-1 rounded-lg bg-gradient-to-r from-cyan-400 to-teal-500 text-[11px] font-bold text-[#041214] hover:brightness-110 cursor-pointer"
              >
                Apply &amp; Restore
              </button>
            </div>
          </div>
        )}

        {backupStatus && (
          <div
            role="status"
            className={`text-[11px] font-semibold px-3 py-1.5 rounded-lg border ${
              backupStatus.kind === 'ok'
                ? 'bg-emerald-950/50 border-emerald-400/40 text-emerald-200'
                : 'bg-rose-950/50 border-rose-400/40 text-rose-200'
            }`}
          >
            {backupStatus.text}
          </div>
        )}
      </div>

      {/* Reset Stats Confirmation & Optional Done Action */}
      {showResetFooter && (
        <div className="pt-4 border-t border-amber-100/12 flex flex-wrap items-center justify-between gap-3">
          {confirmingReset ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium text-rose-200">
                Erase all battle records?
              </span>
              <button
                type="button" onClick={() => {
                  onResetStats();
                  setConfirmingReset(false);
                }}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Confirm Reset
              </button>
              <button
                type="button" onClick={() => setConfirmingReset(false)}
                className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium text-amber-100/75 hover:text-amber-50 bg-white/5 border border-amber-100/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button" onClick={() => setConfirmingReset(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-200/85 hover:text-rose-100 bg-rose-950/35 hover:bg-rose-950/60 border border-rose-400/25 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Stats</span>
            </button>
          )}

          {onDone && (
            <button
              type="button" onClick={onDone}
              className="min-h-[40px] px-5 py-2 text-xs font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 rounded-lg transition-all cursor-pointer whitespace-nowrap"
            >
              Done
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface BattleRecordsModalProps {
  stats: PlayerStats;
  trialProgress?: TrialProgressMap;
  masteryState?: MasteryAndBountiesState;
  onClaimBounty?: (bountyId: string) => void;
  onRefreshBounties?: () => void;
  onResetStats: () => void;
  onClose: () => void;
}

export function BattleRecordsModal({
  stats,
  trialProgress,
  masteryState,
  onClaimBounty,
  onRefreshBounties,
  onResetStats,
  onClose,
}: BattleRecordsModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 bg-[#07080d]/88 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="battle-records-title" onClick={onClose}
    >
      <div
        className="mobile-modal-shell dojo-scroll-y relative w-full max-w-2xl max-h-[92dvh] overflow-y-auto touch-pan-y overscroll-y-contain bg-[#120b0f]/96 border border-amber-200/25 rounded-2xl p-5 sm:p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}
      >
        <span className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-amber-400 via-orange-500 to-fuchsia-500" />

        {/* Modal Header */}
        <div className="modal-header-compact flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-amber-300/85">
              <Trophy className="w-3.5 h-3.5" />
              <span>Shadow Elements</span>
            </div>
            <h2
              id="battle-records-title" className="mt-1 font-display text-modal-heading font-extrabold tracking-wider uppercase text-amber-50"
            >
              Battle Records
            </h2>
            <p className="mt-0.5 text-modal-body text-amber-100/68">
              Lifetime Versus AI, Endless Survival, Arcade Gauntlet &amp; Player Tournament stats (Training, AI vs. AI, AI Tournament &amp; Replays excluded).
            </p>
          </div>
          <button
            type="button" onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-amber-100/75 bg-black/50 border border-amber-100/15 rounded-lg hover:text-amber-50 hover:bg-white/10 transition-colors cursor-pointer shrink-0" aria-label="Close battle records"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <BattleRecordsContent
          stats={stats}
          trialProgress={trialProgress}
          masteryState={masteryState}
          onClaimBounty={onClaimBounty}
          onRefreshBounties={onRefreshBounties}
          onResetStats={onResetStats}
          onDone={onClose}
        />
      </div>
    </div>
  );
}
