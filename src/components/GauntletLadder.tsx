import {useEffect, useRef} from 'react';
import {Check, Lock, LogOut, Swords, Volume2, VolumeX} from 'lucide-react';
import {
  AI_DIFFICULTY_OPTIONS,
  ARCADE_CONTINUES,
  ARENA_HEIGHT,
  ARENA_WIDTH,
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
} from '../game/constants';
import {drawBackdrop, renderFighterPreview} from '../game/renderer';
import {ArcadeRunState, ElementStyle} from '../game/types';

interface GauntletLadderProps {
  run: ArcadeRunState;
  onStartNextMatch: () => void;
  onExitToMenu: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

const DIFFICULTY_ROMAN = ['I', 'II', 'III', 'IV', 'V'] as const;

function StageSilhouette({
  style,
  isSecret,
}: {
  style: ElementStyle;
  isSecret: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (isSecret) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();
    const frame = (now: number) => {
      renderFighterPreview(
        ctx,
        style,
        (now - start) / 1000,
        canvas.width,
        canvas.height,
      );
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [style, isSecret]);

  if (isSecret) {
    return (
      <div className="w-[120px] h-[100px] mx-auto flex items-center justify-center">
        <div className="relative w-20 h-20 rounded-full bg-[#06020a] border-2 border-fuchsia-400/80 shadow-[0_0_28px_rgba(192,38,211,0.55)] flex items-center justify-center">
          <span className="font-display text-2xl font-extrabold tracking-widest text-fuchsia-200">
            ???
          </span>
        </div>
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={160}
      height={132}
      className="w-[120px] h-[100px] mx-auto"
    />
  );
}

export function GauntletLadder({
  run,
  onStartNextMatch,
  onExitToMenu,
  muted,
  onToggleMute,
}: GauntletLadderProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const currentStage = run.stages[run.currentStageIndex];
  const isBossNext = currentStage?.isBoss ?? false;
  const playerSpec = FIGHTER_SPECS[run.playerStyle];
  const playerEnchantSpec = ENCHANTMENT_SPECS[run.playerEnchantment];
  const difficultyLabel =
    AI_DIFFICULTY_OPTIONS.find((opt) => opt.id === run.aiDifficultyLevel)
      ?.label ?? 'Master';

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
        isBossNext ? 'void_eclipse' : 'sunset',
      );
      rafId = requestAnimationFrame(renderBg);
    };
    rafId = requestAnimationFrame(renderBg);
    return () => cancelAnimationFrame(rafId);
  }, [isBossNext]);

  return (
    <div className="relative w-full h-[100dvh] flex flex-col justify-between overflow-y-auto touch-pan-y overscroll-y-contain bg-[#09070a]">
      <canvas
        ref={bgCanvasRef}
        width={ARENA_WIDTH}
        height={ARENA_HEIGHT}
        className="fixed inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#09070a]/80 via-[#09070a]/62 to-[#09070a]/92 pointer-events-none" />

      {/* Top Controls */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 sm:pt-4 flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-[11px] sm:text-xs tracking-wider text-amber-200/75">
          Arcade Gauntlet · 5-Stage Best-of-3 Ladder · {difficultyLabel} AI
        </span>
        <div className="flex items-center gap-2 shrink-0">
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
          <button
            type="button"
            onClick={onExitToMenu}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-amber-100 bg-black/55 border border-amber-200/20 rounded-lg hover:bg-black/75 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Exit to Menu</span>
          </button>
        </div>
      </div>

      {/* Main Ladder Content */}
      <main className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 pb-6 flex flex-col items-center gap-5 my-auto">
        <div className="text-center">
          <div className="text-xs font-bold tracking-[0.25em] uppercase text-amber-300/85">
            {isBossNext ? 'Final Threshold' : `Stage ${currentStage.stageNumber} of 5`}
          </div>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold tracking-wider text-amber-50">
            GAUNTLET LADDER
          </h1>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-amber-100/80">
            <span>
              Challenger:{' '}
              <strong className="text-amber-200 uppercase">
                {playerSpec.name}
              </strong>
              , {playerSpec.characterTitle}
            </span>
            <span aria-hidden="true" className="text-amber-200/35">
              ·
            </span>
            <span>
              Aura:{' '}
              <strong style={{color: playerEnchantSpec.color}}>
                {playerEnchantSpec.name}
              </strong>
            </span>
            <span aria-hidden="true" className="text-amber-200/35">
              ·
            </span>
            <span>
              AI:{' '}
              <strong
                className={
                  run.aiDifficultyLevel === 'grandmaster'
                    ? 'text-fuchsia-300'
                    : run.aiDifficultyLevel === 'novice'
                      ? 'text-emerald-300'
                      : 'text-amber-200'
                }
              >
                {difficultyLabel}
              </strong>
            </span>
            <span aria-hidden="true" className="text-amber-200/35">
              ·
            </span>
            <span className="inline-flex items-center gap-2">
              <span>Continues:</span>
              <span className="inline-flex items-center gap-1.5">
                {Array.from({length: ARCADE_CONTINUES}, (_, idx) => {
                  const active = idx < run.continuesRemaining;
                  return (
                    <span
                      key={idx}
                      className={`w-2.5 h-2.5 rotate-45 border ${
                        active
                          ? 'bg-amber-400 border-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.85)]'
                          : 'bg-black/60 border-amber-100/25'
                      }`}
                    />
                  );
                })}
                <span className="font-mono-tabular font-semibold text-amber-100">
                  {run.continuesRemaining}/{ARCADE_CONTINUES}
                </span>
              </span>
            </span>
          </div>
        </div>

        {/* 5-Stage Ladder Cards */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-stretch">
          {run.stages.map((stage, idx) => {
            const isCompleted = run.completedStages.includes(stage.stageNumber);
            const isCurrent = idx === run.currentStageIndex;
            const spec = FIGHTER_SPECS[stage.style];
            const enchSpec = ENCHANTMENT_SPECS[stage.enchantment];
            const diffLabel = DIFFICULTY_ROMAN[stage.difficulty - 1] ?? 'V';

            return (
              <div
                key={stage.stageNumber}
                className={`relative rounded-xl p-4 border backdrop-blur-md flex flex-col justify-between overflow-hidden transition-all ${
                  stage.isBoss
                    ? isCurrent
                      ? 'bg-[#170921]/92 border-fuchsia-400/85 shadow-[0_0_28px_rgba(192,38,211,0.34)]'
                      : 'bg-[#110818]/80 border-fuchsia-500/30'
                    : isCurrent
                      ? 'bg-[#1a1013]/92 border-amber-400/85 shadow-[0_0_24px_rgba(245,158,11,0.25)]'
                      : isCompleted
                        ? 'bg-[#0c1411]/82 border-emerald-400/45'
                        : 'bg-[#110b0e]/72 border-amber-100/12 opacity-75'
                }`}
              >
                <span
                  className={`absolute inset-x-0 top-0 h-[2.5px] ${
                    stage.isBoss
                      ? 'bg-gradient-to-r from-purple-600 via-fuchsia-400 to-purple-600'
                      : isCompleted
                        ? 'bg-emerald-400'
                        : isCurrent
                          ? 'bg-amber-400'
                          : 'bg-amber-100/20'
                  }`}
                />

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-mono-tabular font-bold tracking-wider uppercase ${
                        stage.isBoss
                          ? 'text-fuchsia-300'
                          : isCurrent
                            ? 'text-amber-300'
                            : isCompleted
                              ? 'text-emerald-300'
                              : 'text-amber-100/55'
                      }`}
                    >
                      Stage {stage.stageNumber}
                    </span>

                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                        <Check className="w-3.5 h-3.5" />
                        <span>Cleared</span>
                      </span>
                    ) : isCurrent ? (
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          stage.isBoss ? 'text-fuchsia-300' : 'text-amber-300'
                        }`}
                      >
                        Next Bout
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-100/45">
                        <Lock className="w-3 h-3" />
                        <span>Locked</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5">
                    {stage.isBoss ? (
                      <>
                        <h2 className="font-display text-xl font-extrabold tracking-wider text-fuchsia-200">
                          ???
                        </h2>
                        <div className="text-xs font-semibold tracking-wider uppercase text-fuchsia-400">
                          FINAL BOSS
                        </div>
                      </>
                    ) : (
                      <>
                        <h2 className="font-display text-xl font-extrabold uppercase tracking-wider text-amber-50">
                          {spec.name}
                        </h2>
                        <div
                          className="text-xs font-semibold"
                          style={{color: spec.accentSecondary}}
                        >
                          {spec.characterTitle}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="my-2">
                    <StageSilhouette
                      style={stage.style}
                      isSecret={stage.isBoss}
                    />
                  </div>
                </div>

                <div className="pt-2.5 border-t border-amber-100/10 flex flex-col gap-1 text-[11px]">
                  {stage.isBoss ? (
                    <>
                      <div className="flex items-center justify-between text-fuchsia-200/80">
                        <span>Arena</span>
                        <span className="font-semibold">Void Eclipse</span>
                      </div>
                      <div className="flex items-center justify-between text-fuchsia-200/75">
                        <span>Threat</span>
                        <span className="font-mono-tabular font-semibold">
                          Difficulty {diffLabel}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-amber-100/75">
                        <span>{spec.title}</span>
                        <span>{spec.weaponName}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-medium text-amber-100/85">
                          <span
                            className="w-1.5 h-1.5 rotate-45 shrink-0"
                            style={{backgroundColor: enchSpec.color}}
                          />
                          <span>{enchSpec.name}</span>
                        </span>
                        <span className="font-mono-tabular text-amber-200/75">
                          AI {diffLabel}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Next Match CTA */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <button
            type="button"
            onClick={onStartNextMatch}
            className={`inline-flex items-center justify-center gap-2.5 py-3 px-10 text-sm font-bold tracking-wide text-[#0b0709] rounded-lg active:scale-[0.98] transition-all cursor-pointer shadow-xl whitespace-nowrap shrink-0 ${
              isBossNext
                ? 'bg-gradient-to-r from-fuchsia-400 via-purple-300 to-amber-300 hover:brightness-110 shadow-fuchsia-950/50'
                : 'bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 shadow-orange-950/50'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span>Next Match</span>
          </button>
        </div>
      </main>

      <div className="h-2 shrink-0" />
    </div>
  );
}
