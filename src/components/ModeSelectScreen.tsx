import {useEffect, useRef} from 'react';
import {
  ArrowLeft,
  Bot,
  ChevronRight,
  Crown,
  Infinity as InfinityIcon,
  Skull,
  Swords,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import {syncCanvasDpr} from '../game/canvas';
import {ARENA_HEIGHT, ARENA_WIDTH} from '../game/constants';
import {renderTitleBackdrop} from '../game/renderer';
import {ArenaSelection, ArenaStageId, MatchMode} from '../game/types';

interface ModeSelectScreenProps {
  onSelectMode: (mode: MatchMode) => void;
  onOpenCrewBattle?: () => void;
  onOpenPlayerTournament: () => void;
  onOpenTournament: () => void;
  onBack: () => void;
  arenaSelection: ArenaSelection;
  voidUnlocked: boolean;
}

const MODE_CARDS: Array<{
  id: MatchMode;
  label: string;
  subtitle: string;
  icon: typeof Swords;
  accentBorder: string;
  iconBg: string;
  iconTone: string;
}> = [
  {
    id: 'versus',
    label: 'Versus AI',
    subtitle: 'Duel a customizable CPU opponent',
    icon: Swords,
    accentBorder:
      'hover:border-amber-400/75 hover:bg-[#191012]/92 hover:shadow-[0_0_28px_rgba(245,158,11,0.22)]',
    iconBg: 'bg-amber-500/15 border-amber-400/35',
    iconTone: 'text-amber-300',
  },
  {
    id: 'local_pvp',
    label: 'Local 2-Player',
    subtitle: 'Same-keyboard battle for P1 vs. P2',
    icon: Users,
    accentBorder:
      'hover:border-cyan-400/75 hover:bg-[#0d141a]/92 hover:shadow-[0_0_28px_rgba(6,182,212,0.22)]',
    iconBg: 'bg-cyan-500/15 border-cyan-400/35',
    iconTone: 'text-cyan-300',
  },
  {
    id: 'arcade',
    label: 'Arcade Gauntlet',
    subtitle: 'Defeat 4 rivals and Void Master Kage',
    icon: Crown,
    accentBorder:
      'hover:border-fuchsia-400/75 hover:bg-[#170b1a]/92 hover:shadow-[0_0_28px_rgba(192,38,211,0.24)]',
    iconBg: 'bg-fuchsia-500/15 border-fuchsia-400/35',
    iconTone: 'text-fuchsia-300',
  },
  {
    id: 'survival',
    label: 'Endless Survival',
    subtitle: 'One health bar against an endless streak',
    icon: InfinityIcon,
    accentBorder:
      'hover:border-rose-400/75 hover:bg-[#1a0b10]/92 hover:shadow-[0_0_28px_rgba(244,63,94,0.22)]',
    iconBg: 'bg-rose-500/15 border-rose-400/35',
    iconTone: 'text-rose-300',
  },
  {
    id: 'ai_vs_ai',
    label: 'AI vs. AI',
    subtitle: 'Spectate CPU battles with live input taps',
    icon: Bot,
    accentBorder:
      'hover:border-violet-400/75 hover:bg-[#130c1c]/92 hover:shadow-[0_0_28px_rgba(139,92,246,0.24)]',
    iconBg: 'bg-violet-500/15 border-violet-400/35',
    iconTone: 'text-violet-300',
  },
  {
    id: 'training',
    label: 'Dojo Training',
    subtitle: 'Practice combos, hitboxes, and moves',
    icon: Target,
    accentBorder:
      'hover:border-emerald-400/75 hover:bg-[#0b1612]/92 hover:shadow-[0_0_28px_rgba(52,211,153,0.22)]',
    iconBg: 'bg-emerald-500/15 border-emerald-400/35',
    iconTone: 'text-emerald-300',
  },
];

export function ModeSelectScreen({
  onSelectMode,
  onOpenCrewBattle,
  onOpenPlayerTournament,
  onOpenTournament,
  onBack,
  arenaSelection,
  voidUnlocked,
}: ModeSelectScreenProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const backdropTheme: ArenaStageId =
    arenaSelection === 'random'
      ? 'sunset'
      : arenaSelection === 'void_eclipse' && !voidUnlocked
        ? 'sunset'
        : arenaSelection;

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

  return (
    <div className="relative w-full screen-dvh flex flex-col overflow-hidden bg-[#09070a]">
      {/* Animated Silhouette Dojo Backdrop */}
      <canvas
        ref={bgCanvasRef}
        width={ARENA_WIDTH}
        height={ARENA_HEIGHT}
        className="fixed inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#09070a]/78 via-[#09070a]/58 to-[#09070a]/90 pointer-events-none" />
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_center,rgba(9,7,10,0.42)_0%,rgba(9,7,10,0.14)_60%,rgba(9,7,10,0.68)_100%)] pointer-events-none" />

      {/* Pinned Top-Left Back Header */}
      <header className="relative z-10 shrink-0 w-full bg-[#09080c]/92 border-b border-amber-100/10 safe-header">
        <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-3">
          <button
            type="button" onClick={onBack}
            className="phone-primary-btn min-h-[42px] sm:min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-100 bg-[#0e1118]/90 border border-amber-200/24 rounded-xl hover:text-amber-50 hover:bg-black/80 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 text-amber-300" />
            <span>Back</span>
          </button>
          <span className="font-display text-xs sm:text-sm font-bold tracking-[0.18em] uppercase text-amber-200/75 truncate">
            Shadow Elements
          </span>
        </div>
      </header>

      {/* Scrollable Mode Selection Grid */}
      <main className="relative z-10 flex-1 min-h-0 dojo-scroll-y px-4 sm:px-6">
        <div className="mode-select-wrap w-full max-w-3xl lg:max-w-4xl min-h-full mx-auto py-5 sm:py-8 pb-8 sm:pb-12 flex flex-col items-center justify-center">
          <div className="text-center mb-5 sm:mb-7">
            <h1 className="font-display text-mode-heading font-extrabold tracking-[0.12em] sm:tracking-[0.14em] uppercase text-amber-50">
              Select Mode
            </h1>
            <div className="mt-2.5 mx-auto w-32 sm:w-40 h-[2px] bg-gradient-to-r from-orange-500/0 via-amber-300/80 to-cyan-400/0" />
          </div>

          <nav
            aria-label="Game Modes" className="mode-select-grid w-full grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5 lg:gap-4"
          >
            {MODE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button" onClick={() => onSelectMode(card.id)}
                  className={`mode-select-card group w-full min-h-[76px] sm:min-h-[90px] lg:min-h-[98px] px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl bg-[#110c12]/92 border border-amber-100/16 flex items-center justify-between gap-3 sm:gap-4 text-left transition-all duration-150 cursor-pointer active:scale-[0.99] ${card.accentBorder}`}
                >
                  <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                    <div
                      className={`w-10 h-10 sm:w-11 sm:h-11 rounded-lg border flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${card.iconBg}`}
                    >
                      <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${card.iconTone}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-mode-title font-bold tracking-wider uppercase text-amber-50 group-hover:text-white whitespace-nowrap truncate">
                        {card.label}
                      </div>
                      <p className="mt-0.5 text-mode-sub text-amber-100/68 group-hover:text-amber-100/88 truncate">
                        {card.subtitle}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-amber-200/45 group-hover:text-amber-200 group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              );
            })}

            {/* 8-Fighter Playable Player vs. AI Tournament Bracket Card */}
            <button
              type="button" onClick={onOpenPlayerTournament}
              className="mode-select-card group w-full min-h-[76px] sm:min-h-[90px] lg:min-h-[98px] px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl bg-gradient-to-r from-[#19100a]/90 to-[#140b10]/90 border border-amber-300/35 flex items-center justify-between gap-3 sm:gap-4 text-left transition-all duration-150 cursor-pointer active:scale-[0.99] hover:border-amber-300/85 hover:shadow-[0_0_30px_rgba(245,158,11,0.28)]"
            >
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg border bg-gradient-to-br from-amber-500/28 to-orange-500/20 border-amber-300/50 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                  <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-mode-title font-bold tracking-wider uppercase text-amber-50 group-hover:text-white whitespace-nowrap truncate">
                    Player Tournament
                  </div>
                  <p className="mt-0.5 text-mode-sub text-amber-100/72 group-hover:text-amber-100/92 truncate">
                    Fight through an 8-fighter elimination bracket
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-amber-200/55 group-hover:text-amber-200 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>

            {/* 8-Fighter AI vs. AI Tournament Bracket Card */}
            <button
              type="button" onClick={onOpenTournament}
              className="mode-select-card group w-full min-h-[76px] sm:min-h-[90px] lg:min-h-[98px] px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl bg-gradient-to-r from-[#140c18]/90 to-[#120b0f]/90 border border-fuchsia-300/28 flex items-center justify-between gap-3 sm:gap-4 text-left transition-all duration-150 cursor-pointer active:scale-[0.99] hover:border-fuchsia-300/75 hover:shadow-[0_0_30px_rgba(192,38,211,0.25)]"
            >
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg border bg-gradient-to-br from-violet-500/25 to-fuchsia-500/20 border-fuchsia-300/40 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                  <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-fuchsia-300" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-mode-title font-bold tracking-wider uppercase text-amber-50 group-hover:text-white whitespace-nowrap truncate">
                    AI Tournament
                  </div>
                  <p className="mt-0.5 text-mode-sub text-amber-100/72 group-hover:text-amber-100/92 truncate">
                    8-fighter CPU bracket — watch or quick sim
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-amber-200/55 group-hover:text-amber-200 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
            {/* 3v3 Elimination Crew Battle Card */}
            {onOpenCrewBattle && (
              <button
                type="button"
                onClick={onOpenCrewBattle}
                className="mode-select-card group w-full min-h-[76px] sm:min-h-[90px] lg:min-h-[98px] px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl bg-gradient-to-r from-[#0c1619]/92 to-[#15101a]/92 border border-teal-300/35 flex items-center justify-between gap-3 sm:gap-4 text-left transition-all duration-150 cursor-pointer active:scale-[0.99] hover:border-teal-300/80 hover:shadow-[0_0_28px_rgba(45,212,191,0.24)]"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg border bg-gradient-to-br from-teal-500/28 to-amber-500/20 border-teal-300/45 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                    <Users className="w-4 h-4 sm:w-5 sm:h-5 text-teal-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-mode-title font-bold tracking-wider uppercase text-amber-50 group-hover:text-white whitespace-nowrap truncate">
                      3v3 Crew Battle
                    </div>
                    <p className="mt-0.5 text-mode-sub text-amber-100/72 group-hover:text-amber-100/92 truncate">
                      Tag assists, elemental resonance &amp; rally tag-ins
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-teal-200/55 group-hover:text-teal-200 group-hover:translate-x-0.5 transition-all shrink-0" />
              </button>
            )}

            {/* Shadow Titan Eclipse Raid Boss Mode Card */}
            <button
              type="button"
              onClick={() => onSelectMode('eclipse_raid')}
              className="mode-select-card group w-full min-h-[76px] sm:min-h-[90px] lg:min-h-[98px] px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl bg-gradient-to-r from-[#1c0c0a]/92 via-[#190915]/92 to-[#12081c]/92 border border-orange-400/40 flex items-center justify-between gap-3 sm:gap-4 text-left transition-all duration-150 cursor-pointer active:scale-[0.99] hover:border-orange-300/85 hover:shadow-[0_0_30px_rgba(249,115,22,0.28)]"
            >
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg border bg-gradient-to-br from-orange-500/30 to-fuchsia-600/25 border-orange-300/50 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                  <Skull className="w-4 h-4 sm:w-5 sm:h-5 text-orange-300" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-mode-title font-bold tracking-wider uppercase text-amber-50 group-hover:text-white whitespace-nowrap truncate">
                    Eclipse Raid
                  </div>
                  <p className="mt-0.5 text-mode-sub text-amber-100/72 group-hover:text-amber-100/92 truncate">
                    Challenge oversized multi-phase Shadow Titans
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-orange-200/55 group-hover:text-orange-200 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          </nav>
        </div>
      </main>
    </div>
  );
}
