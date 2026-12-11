import {useEffect, useRef, useState} from 'react';
import {Check, Copy, Crown, Download, Film, Play, Trash2, X} from 'lucide-react';
import {ARENA_SPECS, FIGHTER_SPECS} from '../game/constants';
import {
  decodeReplayCode,
  encodeReplayCode,
  formatReplayDuration,
  MAX_SAVED_REPLAYS,
  SavedReplay,
} from '../game/replay';

interface MatchReplaysContentProps {
  replays: SavedReplay[];
  onWatchReplay: (replay: SavedReplay) => void;
  onDeleteReplay: (id: string) => void;
  onImportReplay?: (replay: SavedReplay) => void;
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
    case 'eclipse_raid':
      return {
        label: `Eclipse Raid${replay.raidDifficulty ? ` · ${replay.raidDifficulty}` : ''}`,
        cls: 'border-orange-400/50 bg-orange-950/60 text-orange-200',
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
  onImportReplay,
}: MatchReplaysContentProps) {
  const [importOpen, setImportOpen] = useState(false);
  const [importCode, setImportCode] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, []);

  const handleCopyCode = async (replay: SavedReplay) => {
    try {
      const code = encodeReplayCode(replay);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedId(replay.id);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        setCopiedId((prev) => (prev === replay.id ? null : prev));
      }, 2000);
    } catch {
      setImportError('Could not access clipboard. Please allow clipboard permission.');
    }
  };

  const handleImportSubmit = () => {
    setImportError(null);
    setImportSuccess(null);
    if (!importCode.trim()) {
      setImportError('Paste a replay code starting with SE1: first.');
      return;
    }
    try {
      const result = decodeReplayCode(importCode);
      if (!result.ok) {
        setImportError(result.error);
        return;
      }
      onImportReplay?.(result.replay);
      setImportCode('');
      setImportSuccess('Replay imported into your local library!');
      setImportOpen(false);
    } catch {
      setImportError('Invalid or corrupted replay code.');
    }
  };

  return (
    <div className="replays-root space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-modal-body text-amber-100/70">
          Deterministic input-log replays saved locally ({replays.length} /{' '}
          {MAX_SAVED_REPLAYS} slots). Watching replays does not affect Battle Records.
        </p>
        {onImportReplay && (
          <button
            type="button"
            onClick={() => {
              setImportOpen((v) => !v);
              setImportError(null);
              setImportSuccess(null);
            }}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border border-cyan-400/45 bg-cyan-950/50 text-cyan-200 hover:bg-cyan-900/60 hover:border-cyan-300/70 transition-colors cursor-pointer whitespace-nowrap"
          >
            {importOpen ? <X className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
            <span>{importOpen ? 'Close Import' : 'Import Code'}</span>
          </button>
        )}
      </div>

      {importSuccess && (
        <div className="rounded-lg border border-emerald-400/45 bg-emerald-950/55 px-3 py-2 text-xs font-medium text-emerald-200">
          {importSuccess}
        </div>
      )}

      {importOpen && onImportReplay && (
        <div className="rounded-xl border border-cyan-400/35 bg-black/55 p-3.5 space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-cyan-200">
            Paste Shareable Replay Code
          </div>
          <textarea
            rows={3}
            value={importCode}
            onChange={(e) => {
              setImportCode(e.target.value);
              if (importError) setImportError(null);
            }}
            placeholder="SE1:..."
            className="w-full rounded-lg border border-amber-100/18 bg-[#09070c] px-3 py-2 text-xs font-mono text-amber-50 placeholder:text-amber-100/35 focus:outline-none focus:border-cyan-400/70"
          />
          {importError && (
            <div className="text-xs font-medium text-rose-300">{importError}</div>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setImportOpen(false);
                setImportError(null);
              }}
              className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold text-amber-100/75 bg-white/5 border border-amber-100/15 hover:text-amber-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImportSubmit}
              className="min-h-[34px] px-3.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider text-[#081016] bg-gradient-to-r from-cyan-300 to-sky-400 hover:brightness-110 cursor-pointer"
            >
              Validate &amp; Import
            </button>
          </div>
        </div>
      )}

      {replays.length === 0 ? (
        <div className="rounded-xl border border-amber-100/14 bg-black/45 px-5 py-10 text-center flex flex-col items-center gap-2.5">
          <div className="w-11 h-11 rounded-xl border border-amber-200/20 bg-amber-500/10 flex items-center justify-center">
            <Film className="w-5 h-5 text-amber-300/80" />
          </div>
          <h3 className="font-display text-modal-row font-bold uppercase tracking-wider text-amber-50">
            No Saved Replays Yet
          </h3>
          <p className="max-w-md text-modal-body text-amber-100/62">
            Finish any match and press{' '}
            <strong className="text-amber-200">Save Replay</strong> on the
            post-match screen, or click{' '}
            <strong className="text-cyan-200">Import Code</strong> above to load a shared replay.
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
            const isCopied = copiedId === replay.id;

            return (
              <div
                key={replay.id}
                className="replays-card rounded-xl border border-amber-100/14 bg-black/45 hover:border-amber-200/30 transition-colors p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1.5">
                  {/* Matchup title + winner crown */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-modal-row font-extrabold tracking-wide uppercase text-amber-50 inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className="w-2 h-2 rounded-full shrink-0" style={{backgroundColor: p1.accentPrimary}}
                      />
                      <span className={p1Won ? 'text-amber-200' : ''}>
                        {p1.name}
                      </span>
                      {p1Won && (
                        <Crown
                          className="w-3.5 h-3.5 text-amber-300 fill-amber-300/35 shrink-0" aria-label={`${p1.name} won`}
                        />
                      )}
                    </span>

                    <span className="text-xs font-semibold text-amber-200/45 uppercase">
                      vs
                    </span>

                    <span className="font-display text-modal-row font-extrabold tracking-wide uppercase text-amber-50 inline-flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className="w-2 h-2 rounded-full shrink-0" style={{backgroundColor: p2.accentPrimary}}
                      />
                      <span className={p2Won ? 'text-amber-200' : ''}>
                        {p2.name}
                      </span>
                      {p2Won && (
                        <Crown
                          className="w-3.5 h-3.5 text-amber-300 fill-amber-300/35 shrink-0" aria-label={`${p2.name} won`}
                        />
                      )}
                    </span>

                    <span className="font-mono-tabular text-xs font-bold px-1.5 py-0.5 rounded bg-white/5 border border-amber-100/12 text-amber-100/85 whitespace-nowrap">
                      {replay.p1RoundsWon} – {replay.p2RoundsWon}
                    </span>
                  </div>

                  {/* Metadata line */}
                  <div className="phone-sub-label flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-amber-100/65">
                    <span
                      className={`phone-badge inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold whitespace-nowrap ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="phone-wrap-text whitespace-nowrap">{arenaName}</span>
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
                    <span className="phone-wrap-text whitespace-nowrap">
                      {formatReplayDate(replay.createdAt)}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button" onClick={() => onWatchReplay(replay)}
                    className="min-h-[40px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>Watch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(replay)}
                    className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isCopied
                        ? 'border-emerald-400/60 bg-emerald-950/60 text-emerald-200'
                        : 'border-cyan-400/35 bg-cyan-950/40 text-cyan-200 hover:bg-cyan-900/55 hover:border-cyan-300/65'
                    }`}
                    title="Copy shareable replay code"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button" onClick={() => onDeleteReplay(replay.id)}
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
