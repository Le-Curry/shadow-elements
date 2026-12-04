import {useEffect, useState} from 'react';
import {Crown, RotateCcw, Trophy, X} from 'lucide-react';
import {FIGHTER_SPECS, PLAYABLE_STYLES} from '../game/constants';
import {PlayerStats} from '../game/types';

interface BattleRecordsModalProps {
  stats: PlayerStats;
  onResetStats: () => void;
  onClose: () => void;
}

export function BattleRecordsModal({
  stats,
  onResetStats,
  onClose,
}: BattleRecordsModalProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const winRate =
    stats.matchesPlayed > 0
      ? Math.round((stats.matchesWon / stats.matchesPlayed) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/78 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="battle-records-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[92dvh] overflow-y-auto touch-pan-y overscroll-y-contain bg-[#120b0f]/96 border border-amber-200/25 rounded-2xl p-5 sm:p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-amber-400 via-orange-500 to-fuchsia-500" />

        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-amber-300/85">
              <Trophy className="w-3.5 h-3.5" />
              <span>Shadow Elements</span>
            </div>
            <h2
              id="battle-records-title"
              className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-wider uppercase text-amber-50"
            >
              Battle Records
            </h2>
            <p className="mt-0.5 text-xs text-amber-100/65">
              Lifetime Versus AI, Endless Survival &amp; Arcade Gauntlet statistics (Training Mode excluded).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-amber-100/75 bg-black/50 border border-amber-100/15 rounded-lg hover:text-amber-50 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Close battle records"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Core Stats Grid */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="col-span-2 bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
            <div className="text-[11px] font-medium text-amber-100/60">
              Matches Won
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-amber-50">
              {stats.matchesWon}
              <span className="text-sm font-medium text-amber-200/55">
                {' '}
                / {stats.matchesPlayed}
              </span>
            </div>
            <div className="mt-0.5 font-mono-tabular text-[11px] text-amber-300/80">
              {winRate}% win rate
            </div>
          </div>

          <div className="bg-black/45 border border-rose-400/20 rounded-xl px-4 py-3">
            <div className="text-[11px] font-medium text-rose-200/80">
              Best Survival Streak
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-rose-300">
              {stats.bestSurvivalStreak}
              <span className="text-xs font-semibold text-amber-100/60">
                {' '}
                wins
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-amber-100/50">
              Endless Survival record
            </div>
          </div>

          <div className="bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
            <div className="text-[11px] font-medium text-amber-100/60">
              Perfect Rounds
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-amber-300">
              {stats.perfectRounds}
            </div>
            <div className="mt-0.5 text-[11px] text-amber-100/50">
              Won at 100% health
            </div>
          </div>

          <div className="bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
            <div className="text-[11px] font-medium text-amber-100/60">
              Highest Combo
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-orange-300">
              {stats.highestCombo}
              <span className="text-xs font-semibold text-amber-100/60">
                {' '}
                hits
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-amber-100/50">
              Max consecutive streak
            </div>
          </div>

          <div className="bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
            <div className="text-[11px] font-medium text-amber-100/60">
              Critical Hits
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-yellow-200">
              {stats.criticalHits}
            </div>
            <div className="mt-0.5 text-[11px] text-amber-100/50">
              Unblocked crits landed
            </div>
          </div>

          <div className="bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
            <div className="text-[11px] font-medium text-amber-100/60">
              Weapon Disarms
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-rose-300">
              {stats.weaponDisarms}
            </div>
            <div className="mt-0.5 text-[11px] text-amber-100/50">
              Opponents shocked
            </div>
          </div>

          <div className="bg-black/45 border border-amber-100/12 rounded-xl px-4 py-3">
            <div className="text-[11px] font-medium text-amber-100/60">
              Gauntlet Clears
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-fuchsia-300">
              {stats.arcadeClears.length}
              <span className="text-sm font-medium text-amber-200/55">
                {' '}
                / {PLAYABLE_STYLES.length}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-amber-100/50">
              {stats.grandmasterArcadeClears.length > 0
                ? `${stats.grandmasterArcadeClears.length}/${PLAYABLE_STYLES.length} Grandmaster Crowns`
                : 'Masters crowned'}
            </div>
          </div>
        </div>

        {/* Arcade Gauntlet Completion by Fighter */}
        <div className="mt-5 pt-4 border-t border-amber-100/12">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
            <span className="text-xs font-semibold tracking-wider uppercase text-amber-200/80">
              Arcade Gauntlet Mastery
            </span>
            <span className="text-[11px] text-amber-100/55">
              Defeat Kage, The Void Master · Grandmaster earns Violet Crown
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
                          ? 'text-fuchsia-300 fill-fuchsia-400/40 drop-shadow-[0_0_8px_rgba(232,121,249,0.95)]'
                          : cleared
                            ? 'text-amber-300 fill-amber-300/35 drop-shadow-[0_0_8px_rgba(251,191,36,0.85)]'
                            : 'text-amber-100/20'
                      }`}
                    />
                  </div>
                  <div className="mt-0.5 text-[11px] text-amber-100/60 truncate">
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
                        ? 'Void Master Slain'
                        : 'Not Yet Cleared'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Actions & Confirmation Reset */}
        <div className="mt-5 pt-4 border-t border-amber-100/12 flex flex-wrap items-center justify-between gap-3">
          {confirmingReset ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium text-rose-200">
                Erase all battle records?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetStats();
                  setConfirmingReset(false);
                }}
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="px-3 py-1.5 text-xs font-medium text-amber-100/75 hover:text-amber-50 bg-white/5 border border-amber-100/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-200/85 hover:text-rose-100 bg-rose-950/35 hover:bg-rose-950/60 border border-rose-400/25 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Stats</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 rounded-lg transition-all cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
