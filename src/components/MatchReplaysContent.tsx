import {Crown, Film, Play, Trash2} from 'lucide-react';
import {ARENA_SPECS, FIGHTER_SPECS} from '../game/constants';
import {
  formatReplayDuration,
  MAX_SAVED_REPLAYS,
  SavedReplay,
} from '../game/replay';

interface MatchReplaysContentProps {
  replays: SavedReplay[];
  onWatchReplay: (replay: SavedReplay) => void;
  onDeleteReplay: (id: string) => void;
}

function getModeBadge(replay: SavedReplay): {label: string; cls: string} {
  if (replay.tournamentRoundLabel) {
    return {
      label: `Tournament · ${replay.tournamentRoundLabel}`,
      cls: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    };
  }
  switch (replay.mode) {
    case 'versus':
      return {
        label: 'Versus AI',
        cls: 'border-amber-300/40 bg-amber-950/55 text-amber-200',
      };
    case 'local_pvp':
      return {
        label: 'Local 2P',
        cls: 'border-cyan-400/45 bg-cyan-950/55 text-cyan-200',
      };
    case 'arcade':
      return {
        label: replay.isBoss
          ? 'Arcade Boss'
          : `Arcade Stg ${replay.arcadeStage ?? 1}`,
        cls: 'border-fuchsia-400/45 bg-fuchsia-950/55 text-fuchsia-200',
      };
    case 'survival':
      return {
        label: 'Survival',
        cls: 'border-rose-400/45 bg-rose-950/55 text-rose-200',
      };
    case 'ai_vs_ai':
      return {
        label: 'AI vs. AI',
        cls: 'border-violet-400/45 bg-violet-950/55 text-violet-200',
      };
    default:
      return {
        label: 'Dojo',
        cls: 'border-emerald-400/45 bg-emerald-950/55 text-emerald-200',
      };
  }
}

function formatReplayDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function MatchReplaysContent({
  replays,
  onWatchReplay,
  onDeleteReplay,
}: MatchReplaysContentProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-modal-body text-amber-100/70">
          Deterministic input-log replays saved locally ({replays.length} /{' '}
          {MAX_SAVED_REPLAYS} slots). Watching replays does not affect Battle Records.
        </p>
      </div>

      {replays.length === 0 ? (
        <div className="rounded-xl border border-amber-100/14 bg-black/45 px-5 py-10 text-center flex flex-col items-center gap-2.5">
          <div className="w-11 h-11 rounded-xl border border-amber-200/20 bg-amber-500/10 flex items-center justify-center">
            <Film className="w-5 h-5 text-amber-300/80" />
          </div>
          <h3 className="font-display text-modal-row font-bold uppercase tracking-wider text-amber-50">
            No Saved Replays Yet
          </h3>
          <p className="max-w-md text-modal-body text-amber-100/62">
            Finish any Versus AI, Local 2-Player, Arcade Gauntlet, Endless
            Survival, AI vs. AI, or AI Tournament match and press{' '}
            <strong className="text-amber-200">Save Replay</strong> on the
            post-match screen to store it here.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {replays.map((replay) => {
            const p1 = FIGHTER_SPECS[replay.p1Style];
            const p2 = FIGHTER_SPECS[replay.p2Style];
            const arenaName = ARENA_SPECS[replay.arena]?.name ?? replay.arena;
            const badge = getModeBadge(replay);
            const p1Won = replay.winnerId === 'p1';
            const p2Won = replay.winnerId === 'p2';
            const winnerName = p1Won
              ? p1.name
              : p2Won
                ? p2.name
                : 'Draw';

            return (
              <div
                key={replay.id}
                className="rounded-xl border border-amber-100/14 bg-black/45 hover:border-amber-200/30 transition-colors p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1.5">
                  {/* Matchup title + winner crown */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-modal-row font-extrabold tracking-wide uppercase text-amber-50 inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{backgroundColor: p1.accentPrimary}}
                      />
                      <span className={p1Won ? 'text-amber-200' : ''}>
                        {p1.name}
                      </span>
                      {p1Won && (
                        <Crown
                          className="w-3.5 h-3.5 text-amber-300 fill-amber-300/35 shrink-0"
                          aria-label={`${p1.name} won`}
                        />
                      )}
                    </span>

                    <span className="text-xs font-semibold text-amber-200/45 uppercase">
                      vs
                    </span>

                    <span className="font-display text-modal-row font-extrabold tracking-wide uppercase text-amber-50 inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{backgroundColor: p2.accentPrimary}}
                      />
                      <span className={p2Won ? 'text-amber-200' : ''}>
                        {p2.name}
                      </span>
                      {p2Won && (
                        <Crown
                          className="w-3.5 h-3.5 text-amber-300 fill-amber-300/35 shrink-0"
                          aria-label={`${p2.name} won`}
                        />
                      )}
                    </span>

                    <span className="font-mono-tabular text-xs font-bold px-1.5 py-0.5 rounded bg-white/5 border border-amber-100/12 text-amber-100/85 whitespace-nowrap">
                      {replay.p1RoundsWon} – {replay.p2RoundsWon}
                    </span>
                  </div>

                  {/* Metadata line */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-amber-100/65">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="whitespace-nowrap">{arenaName}</span>
                    <span aria-hidden="true" className="text-amber-100/30">
                      ·
                    </span>
                    <span className="whitespace-nowrap inline-flex items-center gap-1 text-amber-200/85">
                      <Crown className="w-3 h-3 text-amber-300 shrink-0" />
                      <span>{winnerName}</span>
                    </span>
                    <span aria-hidden="true" className="text-amber-100/30">
                      ·
                    </span>
                    <span className="font-mono-tabular whitespace-nowrap">
                      {formatReplayDuration(replay.totalFrames)}
                    </span>
                    <span aria-hidden="true" className="text-amber-100/30">
                      ·
                    </span>
                    <span className="whitespace-nowrap">
                      {formatReplayDate(replay.createdAt)}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onWatchReplay(replay)}
                    className="min-h-[40px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>Watch Replay</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteReplay(replay.id)}
                    aria-label={`Delete replay ${p1.name} vs ${p2.name}`}
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center px-2.5 py-2 rounded-lg border border-rose-400/25 bg-rose-950/35 text-rose-200/85 hover:text-rose-100 hover:bg-rose-950/65 hover:border-rose-400/50 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
