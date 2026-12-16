import {useEffect, useRef} from 'react';
import {
  ArrowLeft,
  Check,
  Crown,
  FastForward,
  Film,
  Play,
  RotateCcw,
  Shuffle,
  Skull,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import {syncCanvasDpr} from '../game/canvas';
import {
  AI_DIFFICULTY_OPTIONS,
  ARENA_HEIGHT,
  ARENA_SPECS,
  ARENA_WIDTH,
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
} from '../game/constants';
import {renderFighterPreview, renderTitleBackdrop} from '../game/renderer';
import {SavedReplay} from '../game/replay';
import {
  getNextTournamentMatch,
  getPendingRivalMatchesInCurrentRound,
  getPlayerActiveMatch,
  isHumanMatch,
  TournamentCompetitor,
  TournamentDifficultyPreset,
  TournamentLoadoutPreset,
  TournamentMatchNode,
  TournamentRoundFormat,
  TournamentState,
} from '../game/tournament';
import {MATCH_MUTATOR_LIST, MATCH_MUTATOR_SPECS} from '../game/mutators';
import {
  AIDifficultyLevel,
  ArenaSelection,
  ArenaStageId,
  MatchMutatorId,
} from '../game/types';

interface TournamentBracketScreenProps {
  tournament: TournamentState;
  arenaSelection: ArenaSelection;
  onBack: () => void;
  onShuffle: () => void;
  onNewTournament: () => void;
  onChangeDifficultyPreset: (preset: TournamentDifficultyPreset) => void;
  onChangeRoundFormat: (format: TournamentRoundFormat) => void;
  onChangeLoadoutPreset: (preset: TournamentLoadoutPreset) => void;
  onChangeMutator?: (mutator: MatchMutatorId) => void;
  onWatchMatch: (match: TournamentMatchNode) => void;
  onQuickSimulate: (match: TournamentMatchNode) => void;
  onPlayMatch?: (match: TournamentMatchNode) => void;
  onSimulateRoundRivals?: () => void;
  onSimulateRestOfBracket?: () => void;
  onExitToMenu?: () => void;
  grandFinalReplay?: SavedReplay | null;
  grandFinalReplaySaved?: boolean;
  onSaveGrandFinalReplay?: () => void;
}

const DIFF_SHORT: Record<AIDifficultyLevel, {label: string; cls: string}> = {
  novice: {
    label: 'NOV',
    cls: 'text-emerald-300 border-emerald-400/35 bg-emerald-950/60',
  },
  master: {
    label: 'MST',
    cls: 'text-amber-300 border-amber-400/35 bg-amber-950/60',
  },
  grandmaster: {
    label: 'GM',
    cls: 'text-fuchsia-200 border-fuchsia-400/45 bg-fuchsia-950/60',
  },
};

function ChampionShowcase({
  champion,
  playerDifficulty,
  grandFinalReplay,
  grandFinalReplaySaved,
  onSaveGrandFinalReplay,
  onNewTournament,
}: {
  champion: TournamentCompetitor;
  playerDifficulty?: AIDifficultyLevel;
  grandFinalReplay?: SavedReplay | null;
  grandFinalReplaySaved?: boolean;
  onSaveGrandFinalReplay?: () => void;
  onNewTournament: () => void;
}) {
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<HTMLCanvasElement | null>(null);
  const spec = FIGHTER_SPECS[champion.style];
  const isGrandmasterHumanWin =
    Boolean(champion.isHuman) && playerDifficulty === 'grandmaster';

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      syncCanvasDpr(canvas, ctx, 240, 180, 1.5);
      renderFighterPreview(
        ctx,
        champion.style,
        (now - start) / 1000,
        240,
        180,
        'victory',
      );
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [champion.style]);

  // Ambient elemental celebration particles behind champion banner
  useEffect(() => {
    const canvas = particlesRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles = Array.from({length: 44}, () => ({
      x: Math.random() * 800,
      y: Math.random() * 220,
      vx: (Math.random() - 0.5) * 32,
      vy: -24 - Math.random() * 52,
      r: 1.5 + Math.random() * 3.2,
      alpha: 0.35 + Math.random() * 0.65,
      primary: Math.random() < 0.6,
    }));

    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      syncCanvasDpr(canvas, ctx, 800, 220, 1.5);
      ctx.clearRect(0, 0, 800, 220);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -10) {
          p.y = 230;
          p.x = Math.random() * 800;
        }
        if (p.x < -10) p.x = 810;
        if (p.x > 810) p.x = -10;
        const color = p.primary ? spec.accentPrimary : spec.accentSecondary;
        ctx.fillStyle = color;
        ctx.globalAlpha = p.alpha * 0.24;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [spec.accentPrimary, spec.accentSecondary]);

  return (
    <section
      className="relative overflow-hidden rounded-2xl border bg-[#130a11]/92 p-5 sm:p-6 shadow-2xl" style={{
        borderColor: `${spec.accentPrimary}88`,
        boxShadow: `0 0 44px ${spec.accentPrimary}33`,
      }}
    >
      <canvas
        ref={particlesRef}
        width={800}
        height={220}
        className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-75"
      />
      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6">
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
          <div
            className="rounded-xl border bg-black/55 p-1.5 shrink-0" style={{borderColor: `${spec.accentSecondary}66`}}
          >
            <canvas
              ref={previewRef}
              width={240}
              height={180}
              className="w-[128px] h-[96px] sm:w-[152px] sm:h-[114px] block rounded-lg"
            />
          </div>
          <div>
            <div className="inline-flex flex-wrap items-center justify-center sm:justify-start gap-1.5 text-xs font-bold tracking-[0.2em] uppercase text-amber-300">
              <Crown className="w-4 h-4 fill-amber-300/40" />
              <span>
                {champion.isHuman ? 'TOURNAMENT CHAMPION!' : 'Tournament Champion'}
              </span>
              <Sparkles className="w-3.5 h-3.5" />
              {champion.isHuman && (
                <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-300 text-[#0b0709] text-[9px] font-black tracking-widest">
                  YOU / P1
                </span>
              )}
            </div>
            <h2 className="mt-1 font-display text-mode-heading font-extrabold uppercase tracking-wider text-amber-50">
              {spec.name}
            </h2>
            <p className="text-mode-sub text-amber-100/75">
              {spec.characterTitle} · {spec.weaponName} ·{' '}
              {ENCHANTMENT_SPECS[champion.enchantment].name}
            </p>
            {champion.isHuman && (
              <p
                className={`mt-1 text-xs font-semibold ${
                  isGrandmasterHumanWin ? 'text-fuchsia-300' : 'text-amber-200/85'
                }`}
              >
                {isGrandmasterHumanWin
                  ? 'Grandmaster Tournament Trophy recorded in Battle Records!'
                  : 'Tournament Trophy recorded in Battle Records!'}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-2 shrink-0 w-full sm:w-auto">
          <button
            type="button" onClick={onNewTournament}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl font-display text-sm font-extrabold tracking-[0.16em] uppercase text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_24px_rgba(245,158,11,0.4)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>New Tournament</span>
          </button>
          {champion.isHuman && grandFinalReplay && onSaveGrandFinalReplay && (
            <button
              type="button" disabled={grandFinalReplaySaved}
              onClick={onSaveGrandFinalReplay}
              className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-lg border text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap ${
                grandFinalReplaySaved
                  ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 cursor-default'
                  : 'bg-black/60 border-amber-300/40 text-amber-100 hover:bg-amber-500/15 hover:border-amber-300/70 cursor-pointer'
              }`}
            >
              {grandFinalReplaySaved ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>Final Replay Saved</span>
                </>
              ) : (
                <>
                  <Film className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Save Final Replay</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function CompetitorRow({
  competitor,
  score,
  isWinner,
  isLoser,
  showScore,
}: {
  competitor: TournamentCompetitor | null;
  score: number;
  isWinner: boolean;
  isLoser: boolean;
  showScore: boolean;
}) {
  if (!competitor) {
    return (
      <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-100/30 italic">
        <span>Awaiting Winner…</span>
        <span className="font-mono-tabular">–</span>
      </div>
    );
  }
  const spec = FIGHTER_SPECS[competitor.style];
  const diff = DIFF_SHORT[competitor.difficulty];
  const isHuman = Boolean(competitor.isHuman);
  return (
    <div
      className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
        isWinner
          ? 'bg-amber-400/14'
          : isHuman && !isLoser
            ? 'bg-amber-500/10'
            : isLoser
              ? 'opacity-48'
              : ''
      }`}
      style={
        isHuman && !isLoser
          ? {boxShadow: `inset 2.5px 0 0 ${spec.accentPrimary}`}
          : undefined
      }
    >
      <div className="flex items-center gap-2 min-w-0">
        <span
          className="w-1.5 h-5 rounded-full shrink-0" style={{
            backgroundColor: spec.accentPrimary,
            boxShadow:
              isWinner || isHuman ? `0 0 8px ${spec.accentPrimary}` : undefined,
          }}
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wide text-amber-50 whitespace-nowrap truncate">
              {spec.name}
            </span>
            {isHuman ? (
              <span
                className="px-1.5 py-[1px] rounded text-[8.5px] font-black tracking-wider uppercase text-[#0b0709] whitespace-nowrap shrink-0" style={{
                  backgroundColor: spec.accentSecondary,
                  boxShadow: `0 0 8px ${spec.accentPrimary}88`,
                }}
              >
                PLAYER 1 (YOU)
              </span>
            ) : (
              <span className="px-1 py-[1px] rounded bg-rose-500/15 border border-rose-400/35 text-[8px] font-bold tracking-wider uppercase text-rose-200/90 whitespace-nowrap shrink-0">
                CPU
              </span>
            )}
            {isWinner && (
              <Crown className="w-3 h-3 text-amber-300 fill-amber-300/40 shrink-0" />
            )}
          </div>
          <div className="text-[10px] text-amber-100/58 truncate">
            {ENCHANTMENT_SPECS[competitor.enchantment].name}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!isHuman && (
          <span
            className={`px-1.5 py-[1px] rounded border font-mono text-[9px] font-bold leading-tight whitespace-nowrap ${diff.cls}`}
          >
            {diff.label}
          </span>
        )}
        <span
          className={`w-5 text-right font-mono-tabular text-xs font-extrabold ${
            isWinner ? 'text-amber-300' : 'text-amber-100/65'
          }`}
        >
          {showScore ? score : '–'}
        </span>
      </div>
    </div>
  );
}

function BracketMatchCard({
  match,
  tournamentKind,
  isNext,
  onPlay,
  onWatch,
  onSimulate,
}: {
  match: TournamentMatchNode;
  tournamentKind: 'ai' | 'player';
  isNext: boolean;
  onPlay?: () => void;
  onWatch: () => void;
  onSimulate: () => void;
}) {
  const arenaName = ARENA_SPECS[match.arena]?.name ?? match.arena;
  const p1Won =
    match.completed && match.winner !== null && match.p1?.style === match.winner.style;
  const p2Won =
    match.completed && match.winner !== null && match.p2?.style === match.winner.style;
  const hasHuman = isHumanMatch(match);
  const isReady = !match.completed && match.p1 !== null && match.p2 !== null;
  const isPlayableHumanMatch = hasHuman && isReady && Boolean(onPlay);
  const showCpuActions =
    !hasHuman && isReady && (tournamentKind === 'player' || isNext);
  const humanStyle = match.p1?.isHuman
    ? match.p1.style
    : match.p2?.isHuman
      ? match.p2.style
      : null;
  const humanAccent = humanStyle ? FIGHTER_SPECS[humanStyle].accentPrimary : null;

  return (
    <div
      className={`rounded-xl border overflow-hidden transition-all ${
        isPlayableHumanMatch
          ? 'bg-[#1a1012]/95 border-amber-300/85 shadow-[0_0_28px_rgba(245,158,11,0.34)]'
          : isNext
            ? 'bg-[#170e15]/94 border-amber-300/75 shadow-[0_0_26px_rgba(245,158,11,0.28)]'
            : hasHuman
              ? 'bg-[#150d11]/90 border-amber-300/42'
              : match.completed
                ? 'bg-[#110c12]/92 border-amber-100/18'
                : 'bg-[#0e080c]/74 border-amber-100/12'
      }`}
      style={
        isPlayableHumanMatch && humanAccent
          ? {
              borderColor: humanAccent,
              boxShadow: `0 0 26px ${humanAccent}44`,
            }
          : undefined
      }
    >
      {/* Match Header */}
      <div
        className={`px-2.5 py-1.5 border-b flex flex-wrap items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-wide ${
          isPlayableHumanMatch
            ? 'bg-amber-500/22 border-amber-300/40 text-amber-100'
            : isNext
              ? 'bg-amber-500/18 border-amber-300/35 text-amber-200'
              : hasHuman
                ? 'bg-amber-500/10 border-amber-300/20 text-amber-200/85'
                : 'bg-black/45 border-amber-100/10 text-amber-100/55'
        }`}
      >
        <span className="whitespace-normal break-normal leading-tight">
          {match.label} · {arenaName}
        </span>
        {isPlayableHumanMatch ? (
          <span className="px-1.5 py-0.5 rounded bg-amber-300 text-[#0b0709] text-[9px] font-black tracking-widest whitespace-nowrap shrink-0">
            YOUR MATCH
          </span>
        ) : isNext && tournamentKind === 'ai' ? (
          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#0b0709] text-[9px] font-black tracking-widest whitespace-nowrap shrink-0">
            NEXT MATCH
          </span>
        ) : match.completed ? (
          <span className="text-[9px] text-amber-200/70 whitespace-nowrap shrink-0">
            {match.simulated ? 'SIMMED' : 'FINAL'}
          </span>
        ) : null}
      </div>

      {/* Competitor Rows */}
      <div className="divide-y divide-amber-100/10">
        <CompetitorRow
          competitor={match.p1}
          score={match.p1Score}
          isWinner={p1Won}
          isLoser={p2Won}
          showScore={match.completed}
        />
        <CompetitorRow
          competitor={match.p2}
          score={match.p2Score}
          isWinner={p2Won}
          isLoser={p1Won}
          showScore={match.completed}
        />
      </div>

      {/* Inline Action Buttons */}
      {isPlayableHumanMatch && onPlay && (
        <div className="p-2 bg-black/55 border-t border-amber-300/30">
          <button
            type="button" onClick={onPlay}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap shadow-[0_0_18px_rgba(245,158,11,0.32)]"
          >
            <Swords className="w-3.5 h-3.5 shrink-0" />
            <span>PLAY YOUR MATCH</span>
          </button>
        </div>
      )}

      {showCpuActions && (
        <div className="p-2 bg-black/50 border-t border-amber-100/14 grid grid-cols-2 gap-1.5">
          <button
            type="button" onClick={onWatch}
            className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
              tournamentKind === 'ai'
                ? 'text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 hover:brightness-110'
                : 'border border-violet-300/35 bg-violet-500/16 text-violet-100 hover:bg-violet-500/28'
            }`}
          >
            <Play className="w-3 h-3 fill-current shrink-0" />
            <span>Watch Live</span>
          </button>
          <button
            type="button" onClick={onSimulate}
            className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-200/25 bg-white/5 hover:bg-white/12 text-[11px] font-bold uppercase tracking-wider text-amber-100 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <FastForward className="w-3 h-3 text-amber-300 shrink-0" />
            <span>Quick Sim</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function TournamentBracketScreen({
  tournament,
  arenaSelection,
  onBack,
  onShuffle,
  onNewTournament,
  onChangeDifficultyPreset,
  onChangeRoundFormat,
  onChangeLoadoutPreset,
  onChangeMutator,
  onWatchMatch,
  onQuickSimulate,
  onPlayMatch,
  onSimulateRoundRivals,
  onSimulateRestOfBracket,
  onExitToMenu,
  grandFinalReplay,
  grandFinalReplaySaved = false,
  onSaveGrandFinalReplay,
}: TournamentBracketScreenProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const actionLockUntilRef = useRef(0);
  const runGuardedAction = (fn: () => void) => {
    const now = performance.now();
    if (now < actionLockUntilRef.current) return;
    actionLockUntilRef.current = now + 350;
    fn();
  };

  const backdropTheme: ArenaStageId =
    arenaSelection === 'random' ? 'sunset' : arenaSelection;

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();
    const renderBg = (now: number) => {
      syncCanvasDpr(canvas, ctx, ARENA_WIDTH, ARENA_HEIGHT, 1.5);
      renderTitleBackdrop(
        ctx,
        (now - start) / 1000,
        ARENA_WIDTH,
        ARENA_HEIGHT,
        backdropTheme,
      );
      rafId = requestAnimationFrame(renderBg);
    };
    rafId = requestAnimationFrame(renderBg);
    return () => cancelAnimationFrame(rafId);
  }, [backdropTheme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  const isPlayerMode = tournament.kind === 'player';
  const qfMatches = tournament.matches.filter((m) => m.round === 'qf');
  const sfMatches = tournament.matches.filter((m) => m.round === 'sf');
  const finalMatch = tournament.matches.find((m) => m.round === 'final')!;
  const nextMatch = getNextTournamentMatch(tournament);
  const playerActiveMatch = isPlayerMode ? getPlayerActiveMatch(tournament) : null;
  const pendingRivals = isPlayerMode
    ? getPendingRivalMatchesInCurrentRound(tournament)
    : [];
  const humanSeed = isPlayerMode
    ? qfMatches
        .flatMap((m) => [m.p1, m.p2])
        .find((c): c is TournamentCompetitor => Boolean(c?.isHuman)) ?? null
    : null;
  const playerDiffLabel =
    AI_DIFFICULTY_OPTIONS.find(
      (opt) => opt.id === (tournament.playerDifficulty ?? 'master'),
    )?.label ?? 'Master';
  const setupLocked = tournament.started;

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden bg-[#09070a]">
      {/* Animated Silhouette Dojo Backdrop */}
      <canvas
        ref={bgCanvasRef}
        width={ARENA_WIDTH}
        height={ARENA_HEIGHT}
        className="fixed inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#09070a]/82 via-[#09070a]/64 to-[#09070a]/92 pointer-events-none" />

      {/* Pinned Top Bar */}
      <header className="relative z-10 shrink-0 w-full bg-[#09080c]/92 border-b border-amber-100/12">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <button
            type="button" onClick={onBack}
            className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-100 bg-[#0e1118]/90 border border-amber-200/24 rounded-xl hover:text-amber-50 hover:bg-black/80 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-amber-300" />
            <span>Back to Modes</span>
          </button>

          <div className="flex items-center gap-2.5 text-right min-w-0">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300/85">
                <Trophy className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">8-Fighter Single Elimination</span>
              </div>
              <h1 className="font-display text-mode-title font-extrabold tracking-wider uppercase text-amber-50 truncate">
                {isPlayerMode ? 'Player Tournament' : 'AI vs. AI Tournament'}
              </h1>
            </div>
          </div>
        </div>
      </header>

      {/* Scrollable Middle Region */}
      <main className="tournament-scroll-main relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden touch-pan-y overscroll-y-contain dojo-scroll-y">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 pb-28 flex flex-col gap-4">
        {/* Compact Setup / Contestant Info Bar */}
        {isPlayerMode ? (
          <section className="rounded-xl border border-amber-300/24 bg-[#120d13]/93 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-amber-100/80">
              {humanSeed && (
                <div className="inline-flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0" style={{
                      backgroundColor: FIGHTER_SPECS[humanSeed.style].accentPrimary,
                      boxShadow: `0 0 8px ${FIGHTER_SPECS[humanSeed.style].accentPrimary}`,
                    }}
                  />
                  <span className="font-display font-extrabold uppercase tracking-wider text-amber-50">
                    {FIGHTER_SPECS[humanSeed.style].name}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-300 text-[#0b0709] text-[9px] font-black tracking-widest uppercase">
                    YOU / P1
                  </span>
                  <span className="text-amber-100/60">
                    · {ENCHANTMENT_SPECS[humanSeed.enchantment].name}
                  </span>
                </div>
              )}
              <span className="text-amber-100/30 hidden sm:inline">|</span>
              <span className="font-semibold text-amber-200/85">
                {playerDiffLabel} AI
              </span>
              <span className="text-amber-100/30">·</span>
              <span className="font-mono-tabular text-amber-100/75">
                Best of {tournament.roundFormat}
              </span>
              {tournament.mutator && tournament.mutator !== 'standard' && (
                <>
                  <span className="text-amber-100/30">·</span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/18 border border-amber-300/40 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                    {MATCH_MUTATOR_SPECS[tournament.mutator].shortName}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!setupLocked && (
                <button
                  type="button" onClick={onShuffle}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300/35 bg-amber-500/14 hover:bg-amber-500/25 text-xs font-bold text-amber-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Shuffle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Shuffle Seeding</span>
                </button>
              )}
              <button
                type="button" onClick={() => runGuardedAction(onNewTournament)}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200/25 bg-white/5 hover:bg-white/12 text-xs font-semibold text-amber-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>New Tournament</span>
              </button>
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-amber-100/16 bg-[#120d13]/93 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {/* AI Difficulty */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/70 whitespace-nowrap">
                  AI Tier:
                </span>
                <div className="inline-flex p-0.5 rounded-lg bg-black/55 border border-amber-100/12">
                  {(
                    [
                      {id: 'master', label: 'Master'},
                      {id: 'grandmaster', label: 'Grandmaster'},
                      {id: 'mixed', label: 'Mixed'},
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button" disabled={setupLocked}
                      onClick={() => onChangeDifficultyPreset(opt.id)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                        tournament.difficultyPreset === opt.id
                          ? 'bg-amber-500/28 text-amber-100 border border-amber-400/55'
                          : 'text-amber-100/60 hover:text-amber-50 border border-transparent'
                      } ${setupLocked ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Round Format */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/70 whitespace-nowrap">
                  Format:
                </span>
                <div className="inline-flex p-0.5 rounded-lg bg-black/55 border border-amber-100/12">
                  {(
                    [
                      {id: 1, label: 'Best of 1'},
                      {id: 3, label: 'Best of 3'},
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button" disabled={setupLocked}
                      onClick={() => onChangeRoundFormat(opt.id)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                        tournament.roundFormat === opt.id
                          ? 'bg-amber-500/28 text-amber-100 border border-amber-400/55'
                          : 'text-amber-100/60 hover:text-amber-50 border border-transparent'
                      } ${setupLocked ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Loadouts */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/70 whitespace-nowrap">
                  Loadouts:
                </span>
                <div className="inline-flex p-0.5 rounded-lg bg-black/55 border border-amber-100/12">
                  {(
                    [
                      {id: 'random', label: 'Random'},
                      {id: 'balanced', label: 'Balanced'},
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button" disabled={setupLocked}
                      onClick={() => onChangeLoadoutPreset(opt.id)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap ${
                        tournament.loadoutPreset === opt.id
                          ? 'bg-amber-500/28 text-amber-100 border border-amber-400/55'
                          : 'text-amber-100/60 hover:text-amber-50 border border-transparent'
                      } ${setupLocked ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {onChangeMutator && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/70 whitespace-nowrap">
                    Rules:
                  </span>
                  <div className="inline-flex flex-wrap p-0.5 rounded-lg bg-black/55 border border-amber-100/12">
                    {MATCH_MUTATOR_LIST.map((mId) => {
                      const active = (tournament.mutator ?? 'standard') === mId;
                      return (
                        <button
                          key={mId}
                          type="button"
                          disabled={setupLocked}
                          onClick={() => onChangeMutator(mId)}
                          className={`min-h-[32px] px-2 py-1 rounded-md text-[10.5px] font-bold transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-amber-500/28 text-amber-100 border border-amber-400/55'
                              : 'text-amber-100/60 hover:text-amber-50 border border-transparent'
                          } ${setupLocked ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          {MATCH_MUTATOR_SPECS[mId].shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!setupLocked ? (
                <button
                  type="button" onClick={onShuffle}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300/35 bg-amber-500/14 hover:bg-amber-500/25 text-xs font-bold text-amber-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Shuffle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Shuffle Seeding</span>
                </button>
              ) : (
                <button
                  type="button" onClick={onNewTournament}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200/25 bg-white/5 hover:bg-white/12 text-xs font-semibold text-amber-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>New Tournament</span>
                </button>
              )}
            </div>
          </section>
        )}

        {/* Elimination Banner when Player 1 loses in Player Tournament */}
        {isPlayerMode && tournament.playerEliminatedRound && (
          <section className="rounded-xl border border-rose-400/55 bg-gradient-to-r from-[#1f0b12]/94 via-[#160a10]/94 to-[#1b0b12]/94 px-4 sm:px-5 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3 shadow-[0_0_28px_rgba(244,63,94,0.22)]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-rose-500/18 border border-rose-400/40 flex items-center justify-center shrink-0">
                <Skull className="w-5 h-5 text-rose-300" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wider text-rose-200">
                  ELIMINATED — {tournament.playerEliminatedRound}
                </div>
                <p className="text-xs text-amber-100/72">
                  {tournament.champion
                    ? 'The tournament has concluded. Enter a new bracket to claim the trophy.'
                    : 'Simulate the rest of the bracket to see who wins, or start a new tournament.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!tournament.champion && onSimulateRestOfBracket && (
                <button
                  type="button" onClick={() => runGuardedAction(onSimulateRestOfBracket)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300/45 bg-amber-500/18 hover:bg-amber-500/28 text-xs font-bold uppercase tracking-wider text-amber-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FastForward className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Simulate Rest of Bracket</span>
                </button>
              )}
              <button
                type="button" onClick={() => runGuardedAction(onNewTournament)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-display text-xs font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>New Tournament</span>
              </button>
              <button
                type="button" onClick={onExitToMenu ?? onBack}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-100/20 bg-white/5 hover:bg-white/12 text-xs font-semibold text-amber-100/85 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Exit to Menu</span>
              </button>
            </div>
          </section>
        )}

        {/* Champion Finale Banner */}
        {tournament.champion && (
          <ChampionShowcase
            champion={tournament.champion}
            playerDifficulty={tournament.playerDifficulty}
            grandFinalReplay={grandFinalReplay}
            grandFinalReplaySaved={grandFinalReplaySaved}
            onSaveGrandFinalReplay={onSaveGrandFinalReplay}
            onNewTournament={() => runGuardedAction(onNewTournament)}
          />
        )}

        {/* Active Next Match Quick Callout Bar */}
        {isPlayerMode ? (
          !tournament.champion &&
          !tournament.playerEliminatedRound &&
          (playerActiveMatch || pendingRivals.length > 0) && (
            <section className="rounded-xl border border-amber-300/45 bg-gradient-to-r from-[#1a1014]/92 via-[#150c12]/94 to-[#1a1014]/92 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_0_24px_rgba(245,158,11,0.16)]">
              {playerActiveMatch && playerActiveMatch.p1 && playerActiveMatch.p2 ? (
                <>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
                      Your Active Match · {playerActiveMatch.label} ·{' '}
                      {ARENA_SPECS[playerActiveMatch.arena]?.name ??
                        playerActiveMatch.arena}
                    </div>
                    <div className="mt-0.5 font-display text-mode-title font-extrabold uppercase tracking-wider text-amber-50 truncate">
                      {FIGHTER_SPECS[playerActiveMatch.p1.style].name}{' '}
                      <span className="text-amber-300/75 text-sm">VS</span>{' '}
                      {FIGHTER_SPECS[playerActiveMatch.p2.style].name}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onPlayMatch && (
                      <button
                        type="button" onClick={() => runGuardedAction(() => onPlayMatch(playerActiveMatch))}
                        className="min-h-[42px] inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <Swords className="w-4 h-4 shrink-0" />
                        <span>PLAY YOUR MATCH</span>
                      </button>
                    )}
                    {pendingRivals.length > 0 && onSimulateRoundRivals && (
                      <button
                        type="button" onClick={() => runGuardedAction(onSimulateRoundRivals)}
                        className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-200/30 bg-black/55 hover:bg-white/10 text-xs sm:text-sm font-bold text-amber-100 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <FastForward className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>Simulate Rival Matches ({pendingRivals.length})</span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
                      Awaiting Next Opponent
                    </div>
                    <div className="mt-0.5 text-xs sm:text-sm text-amber-100/85">
                      {pendingRivals.length} rival CPU{' '}
                      {pendingRivals.length === 1 ? 'match' : 'matches'} remaining this round. Scout live or simulate to advance.
                    </div>
                  </div>
                  {onSimulateRoundRivals && (
                    <button
                      type="button" onClick={() => runGuardedAction(onSimulateRoundRivals)}
                      className="min-h-[42px] inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <FastForward className="w-4 h-4 shrink-0" />
                      <span>Simulate Rival Matches ({pendingRivals.length})</span>
                    </button>
                  )}
                </>
              )}
            </section>
          )
        ) : (
          nextMatch &&
          nextMatch.p1 &&
          nextMatch.p2 && (
            <section className="rounded-xl border border-amber-300/45 bg-gradient-to-r from-[#1a1014]/92 via-[#150c12]/94 to-[#1a1014]/92 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_0_24px_rgba(245,158,11,0.16)]">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
                  Up Next · {nextMatch.label} ·{' '}
                  {ARENA_SPECS[nextMatch.arena]?.name ?? nextMatch.arena}
                </div>
                <div className="mt-0.5 font-display text-mode-title font-extrabold uppercase tracking-wider text-amber-50 truncate">
                  {FIGHTER_SPECS[nextMatch.p1.style].name}{' '}
                  <span className="text-amber-300/75 text-sm">VS</span>{' '}
                  {FIGHTER_SPECS[nextMatch.p2.style].name}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button" onClick={() => runGuardedAction(() => onWatchMatch(nextMatch))}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>Watch Match Live</span>
                </button>
                <button
                  type="button" onClick={() => runGuardedAction(() => onQuickSimulate(nextMatch))}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-amber-200/30 bg-black/55 hover:bg-white/10 text-xs sm:text-sm font-bold text-amber-100 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FastForward className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>Quick Simulate</span>
                </button>
              </div>
            </section>
          )
        )}

        {/* 3-Column Single-Elimination Tournament Tree (Horizontally scrollable on narrow phones) */}
        <section className="w-full overflow-x-auto tournament-bracket-x pb-3">
          <div className="lg:hidden mb-2 text-[11px] font-medium text-amber-200/60 flex items-center justify-between gap-2">
            <span>Swipe horizontally to pan Quarterfinals → Semifinals → Grand Final</span>
          </div>
          <div className="bracket-columns-grid min-w-[680px] lg:min-w-0 grid grid-cols-3 gap-4 lg:gap-7 items-stretch">
            {/* Column 1: Quarterfinals (4) */}
            <div className="flex flex-col gap-3">
              <div className="text-center font-display text-xs font-extrabold uppercase tracking-[0.2em] text-amber-200/80 pb-1 border-b border-amber-100/12">
                Quarterfinals
              </div>
              <div className="flex-1 flex flex-col justify-between gap-3">
                {qfMatches.map((m) => (
                  <BracketMatchCard
                    key={m.id}
                    match={m}
                    tournamentKind={tournament.kind}
                    isNext={nextMatch?.id === m.id}
                    onPlay={
                      onPlayMatch ? () => runGuardedAction(() => onPlayMatch(m)) : undefined
                    }
                    onWatch={() => runGuardedAction(() => onWatchMatch(m))}
                    onSimulate={() => runGuardedAction(() => onQuickSimulate(m))}
                  />
                ))}
              </div>
            </div>

            {/* Column 2: Semifinals (2) */}
            <div className="flex flex-col gap-3">
              <div className="text-center font-display text-xs font-extrabold uppercase tracking-[0.2em] text-amber-200/80 pb-1 border-b border-amber-100/12">
                Semifinals
              </div>
              <div className="flex-1 flex flex-col justify-around gap-6 py-4">
                {sfMatches.map((m) => (
                  <BracketMatchCard
                    key={m.id}
                    match={m}
                    tournamentKind={tournament.kind}
                    isNext={nextMatch?.id === m.id}
                    onPlay={
                      onPlayMatch ? () => runGuardedAction(() => onPlayMatch(m)) : undefined
                    }
                    onWatch={() => runGuardedAction(() => onWatchMatch(m))}
                    onSimulate={() => runGuardedAction(() => onQuickSimulate(m))}
                  />
                ))}
              </div>
            </div>

            {/* Column 3: Grand Final (1) */}
            <div className="flex flex-col gap-3">
              <div className="text-center font-display text-xs font-extrabold uppercase tracking-[0.2em] text-amber-300 pb-1 border-b border-amber-300/30">
                Grand Final
              </div>
              <div className="flex-1 flex flex-col justify-center">
                <BracketMatchCard
                  match={finalMatch}
                  tournamentKind={tournament.kind}
                  isNext={nextMatch?.id === finalMatch.id}
                  onPlay={
                    onPlayMatch
                      ? () => runGuardedAction(() => onPlayMatch(finalMatch))
                      : undefined
                  }
                  onWatch={() => runGuardedAction(() => onWatchMatch(finalMatch))}
                  onSimulate={() => runGuardedAction(() => onQuickSimulate(finalMatch))}
                />
                {tournament.champion && (
                  <div className="mt-4 rounded-xl border border-amber-300/45 bg-amber-950/35 px-4 py-3 text-center">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
                      <Crown className="w-3.5 h-3.5 fill-amber-300/40" />
                      <span>Crowned Winner</span>
                    </div>
                    <div className="mt-0.5 font-display text-lg font-extrabold uppercase tracking-wider text-amber-50">
                      {FIGHTER_SPECS[tournament.champion.style].name}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
        </div>
      </main>

      {/* Pinned Bottom Tournament Action Bar */}
      {(nextMatch?.p1 && nextMatch?.p2) || tournament.champion ? (
        <footer className="relative z-10 shrink-0 w-full bg-[#09070a]/88 border-t border-amber-200/18 shadow-[0_-10px_28px_rgba(0,0,0,0.65)] px-4 sm:px-6 py-2.5 sm:py-3">
          <div className="w-full max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            {isPlayerMode ? (
              playerActiveMatch && playerActiveMatch.p1 && playerActiveMatch.p2 && onPlayMatch ? (
                <>
                  <div className="min-w-0 hidden sm:block">
                    <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
                      Your Match · {playerActiveMatch.label}
                    </div>
                    <div className="font-display text-sm font-extrabold uppercase tracking-wider text-amber-50 truncate">
                      {FIGHTER_SPECS[playerActiveMatch.p1.style].name} VS{' '}
                      {FIGHTER_SPECS[playerActiveMatch.p2.style].name}
                    </div>
                  </div>
                  <div className="w-full sm:w-auto flex items-center gap-2">
                    <button
                      type="button" onClick={() => onPlayMatch(playerActiveMatch)}
                      className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-2 rounded-xl font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Swords className="w-4 h-4 shrink-0" />
                      <span>PLAY YOUR MATCH</span>
                    </button>
                    {pendingRivals.length > 0 && onSimulateRoundRivals && (
                      <button
                        type="button" onClick={onSimulateRoundRivals}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl border border-amber-200/30 bg-black/55 hover:bg-white/10 text-xs sm:text-sm font-bold text-amber-100 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <FastForward className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>Sim Rivals ({pendingRivals.length})</span>
                      </button>
                    )}
                  </div>
                </>
              ) : pendingRivals.length > 0 &&
                !tournament.playerEliminatedRound &&
                onSimulateRoundRivals ? (
                <div className="w-full flex justify-center">
                  <button
                    type="button" onClick={onSimulateRoundRivals}
                    className="w-full max-w-md min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl font-display text-sm font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <FastForward className="w-4 h-4 shrink-0" />
                    <span>Simulate Rival Matches ({pendingRivals.length})</span>
                  </button>
                </div>
              ) : tournament.playerEliminatedRound &&
                !tournament.champion &&
                onSimulateRestOfBracket ? (
                <div className="w-full flex flex-wrap justify-center gap-2">
                  <button
                    type="button" onClick={onSimulateRestOfBracket}
                    className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl border border-amber-300/45 bg-amber-500/18 hover:bg-amber-500/28 text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-100 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FastForward className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>Simulate Rest of Bracket</span>
                  </button>
                  <button
                    type="button" onClick={onNewTournament}
                    className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2 rounded-xl font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>New Tournament</span>
                  </button>
                </div>
              ) : (
                <div className="w-full flex flex-wrap justify-center gap-2">
                  <button
                    type="button" onClick={onNewTournament}
                    className="w-full sm:w-auto min-w-[220px] min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl font-display text-sm font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>New Tournament</span>
                  </button>
                  {tournament.champion?.isHuman &&
                    grandFinalReplay &&
                    onSaveGrandFinalReplay && (
                      <button
                        type="button" disabled={grandFinalReplaySaved}
                        onClick={onSaveGrandFinalReplay}
                        className={`min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border text-xs sm:text-sm font-bold uppercase tracking-wider transition-colors whitespace-nowrap ${
                          grandFinalReplaySaved
                            ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 cursor-default'
                            : 'bg-black/60 border-amber-300/40 text-amber-100 hover:bg-amber-500/15 cursor-pointer'
                        }`}
                      >
                        {grandFinalReplaySaved ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-300 shrink-0" />
                            <span>Final Replay Saved</span>
                          </>
                        ) : (
                          <>
                            <Film className="w-4 h-4 text-amber-300 shrink-0" />
                            <span>Save Final Replay</span>
                          </>
                        )}
                      </button>
                    )}
                </div>
              )
            ) : nextMatch && nextMatch.p1 && nextMatch.p2 ? (
              <>
                <div className="min-w-0 hidden sm:block">
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
                    Next · {nextMatch.label}
                  </div>
                  <div className="font-display text-sm font-extrabold uppercase tracking-wider text-amber-50 truncate">
                    {FIGHTER_SPECS[nextMatch.p1.style].name} VS{' '}
                    {FIGHTER_SPECS[nextMatch.p2.style].name}
                  </div>
                </div>
                <div className="w-full sm:w-auto flex items-center gap-2">
                  <button
                    type="button" onClick={() => onWatchMatch(nextMatch)}
                    className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-2 rounded-xl font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current shrink-0" />
                    <span>
                      {tournament.started ? 'Watch Next Match' : 'Start Tournament'}
                    </span>
                  </button>
                  <button
                    type="button" onClick={() => onQuickSimulate(nextMatch)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl border border-amber-200/30 bg-black/55 hover:bg-white/10 text-xs sm:text-sm font-bold text-amber-100 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FastForward className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>Quick Sim</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="w-full flex justify-center">
                <button
                  type="button" onClick={onNewTournament}
                  className="w-full max-w-md min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl font-display text-sm font-extrabold uppercase tracking-wider text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>New Tournament</span>
                </button>
              </div>
            )}
          </div>
        </footer>
      ) : null}
    </div>
  );
}
