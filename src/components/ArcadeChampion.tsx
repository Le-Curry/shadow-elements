import {useEffect, useRef} from 'react';
import {Crown, LogOut, RotateCcw, Trophy, Volume2, VolumeX} from 'lucide-react';
import {
  AI_DIFFICULTY_OPTIONS,
  ARCADE_CONTINUES,
  ARENA_HEIGHT,
  ARENA_WIDTH,
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
} from '../game/constants';
import {drawBackdrop, renderFighterPreview} from '../game/renderer';
import {ArcadeRunState} from '../game/types';

interface ArcadeChampionProps {
  run: ArcadeRunState;
  onPlayAgain: () => void;
  onExitToMenu: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function ArcadeChampion({
  run,
  onPlayAgain,
  onExitToMenu,
  muted,
  onToggleMute,
}: ArcadeChampionProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const portraitRef = useRef<HTMLCanvasElement | null>(null);

  const spec = FIGHTER_SPECS[run.playerStyle];
  const enchSpec = ENCHANTMENT_SPECS[run.playerEnchantment];
  const difficultyLabel =
    AI_DIFFICULTY_OPTIONS.find((opt) => opt.id === run.aiDifficultyLevel)
      ?.label ?? 'Master';
  const isGrandmasterClear = run.aiDifficultyLevel === 'grandmaster';

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();
    const renderBg = (now: number) => {
      drawBackdrop(
        ctx,
        (now - start) / 1000,
        ARENA_WIDTH,
        ARENA_HEIGHT,
        'sunset',
      );
      rafId = requestAnimationFrame(renderBg);
    };
    rafId = requestAnimationFrame(renderBg);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    const canvas = portraitRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();
    const renderPortrait = (now: number) => {
      renderFighterPreview(
        ctx,
        run.playerStyle,
        (now - start) / 1000,
        canvas.width,
        canvas.height,
      );
      rafId = requestAnimationFrame(renderPortrait);
    };
    rafId = requestAnimationFrame(renderPortrait);
    return () => cancelAnimationFrame(rafId);
  }, [run.playerStyle]);

  return (
    <div className="relative w-full h-[100dvh] flex flex-col justify-between overflow-y-auto touch-pan-y overscroll-y-contain bg-[#09070a]">
      <canvas
        ref={bgCanvasRef}
        width={ARENA_WIDTH}
        height={ARENA_HEIGHT}
        className="fixed inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#09070a]/72 via-[#09070a]/58 to-[#09070a]/90 pointer-events-none" />

      {/* Top Audio Control */}
      <div className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-6 pt-3 sm:pt-4 flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-[11px] sm:text-xs tracking-wider text-amber-200/75">
          Arcade Gauntlet Complete · {difficultyLabel} AI · Void Master Defeated
        </span>
        <button
          type="button"
          onClick={onToggleMute}
          className="inline-flex items-center gap-2 px-3 py-2 sm:py-1.5 text-xs font-medium text-amber-100/85 bg-black/50 border border-amber-200/15 rounded-lg hover:bg-black/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
        >
          {muted ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
          <span>{muted ? 'Sound Off' : 'Sound On'}</span>
        </button>
      </div>

      {/* Champion Card */}
      <main className="relative z-10 w-full max-w-2xl mx-auto px-4 sm:px-6 py-4 pb-6 my-auto">
        <div
          className={`relative bg-[#130b10]/92 rounded-2xl p-5 sm:p-8 text-center backdrop-blur-md overflow-hidden border ${
            isGrandmasterClear
              ? 'border-fuchsia-400/50 shadow-[0_0_65px_rgba(232,121,249,0.26)]'
              : 'border-amber-300/35 shadow-[0_0_60px_rgba(245,158,11,0.2)]'
          }`}
        >
          <span className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-amber-400 via-fuchsia-400 to-amber-400" />

          <div className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.26em] uppercase text-amber-300">
            <Trophy className="w-4 h-4 text-amber-300" />
            <span>All 5 Stages Conquered</span>
          </div>

          <h1 className="mt-2 font-display text-3xl sm:text-5xl font-extrabold tracking-wider text-amber-50 drop-shadow-[0_4px_20px_rgba(251,191,36,0.35)]">
            ARCADE CHAMPION
          </h1>
          {isGrandmasterClear && (
            <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-sm border border-fuchsia-400/50 bg-fuchsia-950/60 text-fuchsia-200 text-xs font-bold tracking-wider uppercase">
              <Crown className="w-3.5 h-3.5 text-fuchsia-300 fill-fuchsia-400/40" />
              <span>Grandmaster Crown Unlocked</span>
            </div>
          )}
          <p className="mt-1.5 text-xs sm:text-sm text-amber-100/75">
            Kage, The Void Master has fallen and the Void Eclipse fades into dawn.
          </p>

          <div className="my-4">
            <canvas
              ref={portraitRef}
              width={240}
              height={190}
              className="w-[180px] h-[142px] mx-auto"
            />
          </div>

          <div className="font-display text-2xl font-extrabold uppercase tracking-wider text-amber-50">
            {spec.name}
          </div>
          <div
            className="text-sm font-semibold"
            style={{color: spec.accentSecondary}}
          >
            {spec.characterTitle}
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-left bg-black/45 border border-amber-100/12 rounded-xl p-4">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/60">
                Martial Style
              </div>
              <div className="mt-0.5 text-xs font-semibold text-amber-50">
                {spec.title} · {spec.weaponName}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/60">
                Weapon Enchantment
              </div>
              <div className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-50">
                <span
                  className="w-2 h-2 rotate-45 shrink-0"
                  style={{backgroundColor: enchSpec.color}}
                />
                <span>{enchSpec.name}</span>
                <span className="text-[11px] font-normal text-amber-100/65">
                  ({enchSpec.auraLabel})
                </span>
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/60">
                Remaining Continues
              </div>
              <div className="mt-0.5 font-mono-tabular text-xs font-bold text-amber-300">
                {run.continuesRemaining} / {ARCADE_CONTINUES}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={onPlayAgain}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-6 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
            <button
              type="button"
              onClick={onExitToMenu}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-6 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-100/20 rounded-lg hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>Exit to Menu</span>
            </button>
          </div>
        </div>
      </main>

      <div className="h-2 shrink-0" />
    </div>
  );
}
