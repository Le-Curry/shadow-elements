import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  Award,
  Flame,
  Hand,
  Heart,
  Lock,
  Ruler,
  Shield,
  Sparkles,
  Swords,
  Wind,
  Zap,
} from 'lucide-react';
import {FIGHTER_SPECS} from '../game/constants';
import {
  getFighterCosmetics,
  loadEquippedCosmetics,
} from '../game/cosmetics';
import {useDevUnlockAll} from '../game/devMode';
import {ELEMENTAL_STYLE_EFFECTS} from '../game/elementalEffects';
import {getActiveGraphicsSettings} from '../game/graphicsSettings';
import {
  getMasteryRankInfo,
  MasteryAndBountiesState,
} from '../game/mastery';
import {
  type FighterPreviewAction,
  renderFighterPreview,
} from '../game/renderer';
import {getFighterComboSkillList} from '../game/skills';
import {sound} from '../game/sound';
import {countTotalTrialStars, loadTrialProgress} from '../game/trials';
import {
  ElementStyle,
  FighterCosmetics,
  PlayableElementStyle,
  PlayerStats,
} from '../game/types';

const PLAYABLE_FIGHTERS: PlayableElementStyle[] = [
  'fire',
  'earth',
  'water',
  'wind',
  'lightning',
  'ice',
  'light',
  'void',
  'wood',
  'metal',
  'magma',
  'venom',
];

const POSE_OPTIONS: Array<{id: FighterPreviewAction; label: string}> = [
  {id: 'idle', label: 'IDLE'},
  {id: 'combo', label: 'COMBO'},
  {id: 'surge', label: 'SURGE'},
  {id: 'victory', label: 'VICTORY'},
];

interface FightersStatsTabProps {
  initialStyle?: ElementStyle;
  stats: PlayerStats;
  masteryState?: MasteryAndBountiesState;
  onViewMovelist: (style: PlayableElementStyle) => void;
}

function toPlayableStyle(style?: ElementStyle): PlayableElementStyle {
  if (style && PLAYABLE_FIGHTERS.includes(style as PlayableElementStyle)) {
    return style as PlayableElementStyle;
  }
  return 'fire';
}

function avgStrikeDamage(style: PlayableElementStyle): number {
  const s = FIGHTER_SPECS[style];
  return (s.light.damage + s.light2.damage + s.light3.damage + s.heavy.damage) / 4;
}

function avgEnergyHit(style: PlayableElementStyle): number {
  const s = FIGHTER_SPECS[style];
  return (
    (s.light.energyOnHit +
      s.light2.energyOnHit +
      s.light3.energyOnHit +
      s.heavy.energyOnHit) /
    4
  );
}

function avgEnergyBlock(style: PlayableElementStyle): number {
  const s = FIGHTER_SPECS[style];
  return (
    (s.light.energyOnBlock +
      s.light2.energyOnBlock +
      s.light3.energyOnBlock +
      s.heavy.energyOnBlock) /
    4
  );
}

function scaleToFive(value: number, min: number, max: number): number {
  if (max <= min) return 3;
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return Math.round((1 + t * 4) * 10) / 10;
}

function computeStatBounds() {
  const hps = PLAYABLE_FIGHTERS.map((s) => FIGHTER_SPECS[s].maxHp);
  const speeds = PLAYABLE_FIGHTERS.map((s) => FIGHTER_SPECS[s].walkSpeed);
  const reaches = PLAYABLE_FIGHTERS.map(
    (s) => (FIGHTER_SPECS[s].light.reach + FIGHTER_SPECS[s].heavy.reach) * 0.5,
  );
  const powers = PLAYABLE_FIGHTERS.map((s) => avgStrikeDamage(s));
  const energies = PLAYABLE_FIGHTERS.map((s) => avgEnergyHit(s));
  const poises = PLAYABLE_FIGHTERS.map(
    (s) => FIGHTER_SPECS[s].maxHp * 0.7 + FIGHTER_SPECS[s].heavy.knockback * 0.3,
  );

  return {
    hp: [Math.min(...hps), Math.max(...hps)] as const,
    speed: [Math.min(...speeds), Math.max(...speeds)] as const,
    reach: [Math.min(...reaches), Math.max(...reaches)] as const,
    power: [Math.min(...powers), Math.max(...powers)] as const,
    energy: [Math.min(...energies), Math.max(...energies)] as const,
    poise: [Math.min(...poises), Math.max(...poises)] as const,
    kazanBaseDamage: avgStrikeDamage('fire'),
  };
}

const STAT_BOUNDS = computeStatBounds();

function SegmentedStatBar({
  rating,
  pct,
  accentPrimary,
  accentSecondary,
}: {
  rating?: number;
  pct: number;
  accentPrimary: string;
  accentSecondary: string;
}) {
  const clampedPct = Math.max(8, Math.min(100, pct));
  return (
    <div className="relative h-2.5 w-full rounded-md bg-black/70 border border-amber-100/12 overflow-hidden">
      <div
        className="h-full rounded-sm transition-[width] duration-200"
        style={{
          width: `${clampedPct}%`,
          background: `linear-gradient(90deg, ${accentSecondary}, ${accentPrimary})`,
        }}
      />
      {/* Crisp 5-segment divider ticks */}
      <div className="pointer-events-none absolute inset-0 grid grid-cols-5">
        <span className="border-r border-black/55" />
        <span className="border-r border-black/55" />
        <span className="border-r border-black/55" />
        <span className="border-r border-black/55" />
        <span />
      </div>
      {rating !== undefined && <span className="sr-only">{rating} out of 5</span>}
    </div>
  );
}

export function FightersStatsTab({
  initialStyle,
  stats,
  masteryState,
  onViewMovelist,
}: FightersStatsTabProps) {
  const [selectedStyle, setSelectedStyle] = useState<PlayableElementStyle>(() =>
    toPlayableStyle(initialStyle),
  );
  const [poseAction, setPoseAction] = useState<FighterPreviewAction>('idle');
  const [isDisarmed, setIsDisarmed] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const previewStateRef = useRef<{
    style: PlayableElementStyle;
    action: FighterPreviewAction;
    isDisarmed: boolean;
    cosmetics: FighterCosmetics;
    startTime: number;
  }>({
    style: selectedStyle,
    action: poseAction,
    isDisarmed,
    cosmetics: {trailStyle: 'default'},
    startTime: performance.now(),
  });

  const [devUnlockAll] = useDevUnlockAll();
  const kageUnlocked = (stats.arcadeClears?.length ?? 0) > 0 || devUnlockAll;
  const spec = FIGHTER_SPECS[selectedStyle];
  const skills = useMemo(
    () => getFighterComboSkillList(selectedStyle),
    [selectedStyle],
  );

  const equippedMap = useMemo(() => loadEquippedCosmetics(), []);
  const totalTrialStars = useMemo(
    () => countTotalTrialStars(loadTrialProgress()),
    [],
  );
  const cosmetics = useMemo(
    () =>
      getFighterCosmetics(
        equippedMap,
        selectedStyle,
        stats,
        totalTrialStars,
        false,
      ),
    [devUnlockAll, equippedMap, selectedStyle, stats, totalTrialStars],
  );

  // Sync preview ref without recreating RAF loop
  useEffect(() => {
    const prev = previewStateRef.current;
    const resetClock =
      prev.style !== selectedStyle || prev.action !== poseAction;
    previewStateRef.current = {
      style: selectedStyle,
      action: poseAction,
      isDisarmed,
      cosmetics,
      startTime: resetClock ? performance.now() : prev.startTime,
    };
  }, [selectedStyle, poseAction, isDisarmed, cosmetics]);

  // Locked 60fps canvas render loop (zero React re-renders, zero shadowBlur, DPR capped)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cssW = 300;
    let cssH = 260;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      cssW = Math.max(120, Math.floor(rect.width));
      cssH = Math.max(120, Math.floor(rect.height));
      const gfx = getActiveGraphicsSettings();
      const dpr = Math.min(window.devicePixelRatio || 1, gfx.dprScale || 1.25);
      const nextW = Math.max(1, Math.round(cssW * dpr));
      const nextH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    const tick = (now: number) => {
      const st = previewStateRef.current;
      const elapsed = Math.max(0, (now - st.startTime) / 1000);
      renderFighterPreview(
        ctx,
        st.style,
        elapsed,
        cssW,
        cssH,
        st.action,
        st.cosmetics,
        st.isDisarmed,
      );
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const masteryXp = masteryState?.xpByFighter?.[selectedStyle] ?? 0;
  const masteryInfo = useMemo(
    () => getMasteryRankInfo(masteryXp),
    [devUnlockAll, masteryXp],
  );

  // Derived exact combat stats from FIGHTER_SPECS
  const hpPct = (spec.maxHp / STAT_BOUNDS.hp[1]) * 100;
  const speedRating = scaleToFive(
    spec.walkSpeed,
    STAT_BOUNDS.speed[0],
    STAT_BOUNDS.speed[1],
  );
  const dashSpeedApprox = Math.round(spec.walkSpeed * 2.15);
  const avgReach = (spec.light.reach + spec.heavy.reach) * 0.5;
  const reachRating = scaleToFive(
    avgReach,
    STAT_BOUNDS.reach[0],
    STAT_BOUNDS.reach[1],
  );
  const avgDmg = avgStrikeDamage(selectedStyle);
  const dmgMultiplier = avgDmg / STAT_BOUNDS.kazanBaseDamage;
  const powerRating = scaleToFive(
    avgDmg,
    STAT_BOUNDS.power[0],
    STAT_BOUNDS.power[1],
  );
  const poiseVal = spec.maxHp * 0.7 + spec.heavy.knockback * 0.3;
  const poiseRating = scaleToFive(
    poiseVal,
    STAT_BOUNDS.poise[0],
    STAT_BOUNDS.poise[1],
  );
  const avgHitEnergy = avgEnergyHit(selectedStyle);
  const avgBlockEnergy = avgEnergyBlock(selectedStyle);
  const surgeChargeRating = scaleToFive(
    avgHitEnergy,
    STAT_BOUNDS.energy[0],
    STAT_BOUNDS.energy[1],
  );

  const isLockedKage = selectedStyle === 'void' && !kageUnlocked;
  const hasCosmeticBadge =
    Boolean(cosmetics.trailStyle && cosmetics.trailStyle !== 'default');

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Fighter Quick-Select Strip */}
      <div
        className="flex items-center gap-1.5 sm:gap-2 dojo-scroll-x pb-1 shrink-0"
        role="tablist"
        aria-label="Select fighter to inspect"
      >
        {PLAYABLE_FIGHTERS.map((style) => {
          const f = FIGHTER_SPECS[style];
          const active = selectedStyle === style;
          const isKage = style === 'void';
          const locked = isKage && !kageUnlocked;
          return (
            <button
              key={style}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                sound.unlock();
                setSelectedStyle(style);
              }}
              className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                active
                  ? 'text-amber-50 shadow-sm'
                  : 'bg-black/45 border-amber-100/12 text-amber-100/70 hover:text-amber-50 hover:border-amber-200/30'
              }`}
              style={
                active
                  ? {
                      borderColor: `${f.accentPrimary}cc`,
                      backgroundColor: `${f.accentPrimary}26`,
                    }
                  : undefined
              }
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{backgroundColor: f.accentPrimary}}
              />
              <span>{f.name}</span>
              {locked && (
                <Lock
                  className="w-3 h-3 text-fuchsia-300/80 shrink-0"
                  aria-label="Dojo Preview"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Locked Two-Pane Cutout: Left/Top Live Canvas + Right/Bottom Scrollable Stats */}
      <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[minmax(265px,38%)_1fr] gap-3 overflow-hidden">
        {/* LOCKED LIVE FIGHTER PREVIEW CUTOUT */}
        <section className="relative shrink-0 h-[230px] sm:h-[260px] md:h-full rounded-xl border border-amber-100/16 bg-[#0a070b] overflow-hidden flex flex-col">
          {/* Subtle top accent stripe */}
          <span
            className="absolute inset-x-0 top-0 h-[2px] z-10"
            style={{
              background: `linear-gradient(90deg, transparent, ${spec.accentPrimary}, ${spec.accentSecondary}, transparent)`,
            }}
          />

          {/* Top-left compact element tag + top-right armed/unarmed toggle */}
          <div className="relative z-10 px-2.5 pt-2.5 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider truncate"
                style={{
                  borderColor: `${spec.accentPrimary}66`,
                  backgroundColor: `${spec.accentPrimary}1e`,
                  color: spec.accentPrimary,
                }}
              >
                {spec.title}
              </span>
              {hasCosmeticBadge && (
                <span className="px-1.5 py-0.5 rounded border border-amber-300/35 bg-amber-500/15 text-[9px] font-bold uppercase tracking-wider text-amber-200 whitespace-nowrap">
                  Trail Aura
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                sound.unlock();
                setIsDisarmed((prev) => !prev);
              }}
              className={`min-h-[28px] px-2 py-1 rounded-md border text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isDisarmed
                  ? 'border-amber-300/60 bg-amber-500/20 text-amber-100'
                  : 'border-amber-100/18 bg-black/65 text-amber-100/80 hover:text-amber-50 hover:border-amber-200/40'
              }`}
              aria-pressed={isDisarmed}
              title="Toggle armed weapon or unarmed martial stance"
            >
              {isDisarmed ? (
                <>
                  <Hand className="w-3 h-3 text-amber-300" />
                  <span>Unarmed</span>
                </>
              ) : (
                <>
                  <Swords className="w-3 h-3 text-amber-300" />
                  <span>Armed</span>
                </>
              )}
            </button>
          </div>

          {/* Live 2D Silhouette Canvas */}
          <div ref={containerRef} className="relative flex-1 min-h-0 w-full">
            <canvas
              ref={canvasRef}
              className="block w-full h-full"
              aria-label={`Live animated preview of ${spec.name}`}
            />
          </div>

          {/* Bottom Interactive Pose Switcher */}
          <div className="relative z-10 px-2.5 pb-2.5 pt-1 bg-gradient-to-t from-[#09060a] via-[#09060a]/85 to-transparent shrink-0">
            <div
              className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-black/75 border border-amber-100/12"
              role="group"
              aria-label="Preview showcase pose"
            >
              {POSE_OPTIONS.map((pose) => {
                const active = poseAction === pose.id;
                return (
                  <button
                    key={pose.id}
                    type="button"
                    onClick={() => {
                      sound.unlock();
                      setPoseAction(pose.id);
                    }}
                    className={`min-h-[30px] px-1.5 py-1 rounded text-[10px] font-extrabold tracking-wider uppercase transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'text-[#0a0608]'
                        : 'text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                    }`}
                    style={
                      active
                        ? {
                            background: `linear-gradient(135deg, ${spec.accentPrimary}, ${spec.accentSecondary})`,
                          }
                        : undefined
                    }
                  >
                    {pose.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* SCROLLABLE STATS & KIT BREAKDOWN PANE */}
        <div
          className="flex-1 min-h-0 overflow-y-auto dojo-scroll-y space-y-3 pr-0.5 pb-4"
          style={{touchAction: 'pan-y'}}
        >
          {/* 1. Identity & Mastery Header */}
          <section className="rounded-xl border border-amber-100/14 bg-black/45 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wider text-amber-50 leading-none">
                    {spec.name}
                  </h3>
                  {selectedStyle === 'void' && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${
                        isLockedKage
                          ? 'border-fuchsia-400/45 bg-fuchsia-950/60 text-fuchsia-200'
                          : 'border-emerald-400/45 bg-emerald-950/50 text-emerald-200'
                      }`}
                    >
                      {isLockedKage ? (
                        <>
                          <Lock className="w-2.5 h-2.5" />
                          <span>Dojo Preview · Clear Arcade</span>
                        </>
                      ) : (
                        <span>Unlocked</span>
                      )}
                    </span>
                  )}
                </div>
                <p
                  className="text-xs sm:text-[13px] font-semibold mt-1"
                  style={{color: spec.accentPrimary}}
                >
                  {spec.characterTitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 border border-amber-100/15 text-[11px] font-semibold text-amber-100/90">
                  <Swords className="w-3 h-3 text-amber-300 shrink-0" />
                  <span>{spec.weaponName}</span>
                </span>
              </div>
            </div>

            {/* Mastery Rank & XP Progress Bar */}
            <div className="rounded-lg bg-black/50 border border-amber-100/10 px-3 py-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-amber-100">
                  <Award
                    className="w-3.5 h-3.5 shrink-0"
                    style={{color: masteryInfo.accent}}
                  />
                  <span>Mastery: {masteryInfo.label}</span>
                </span>
                <span className="font-mono-tabular font-semibold text-amber-200/80">
                  {devUnlockAll && masteryXp < 650
                    ? `${masteryXp} XP (Dev Max)`
                    : masteryInfo.nextXp !== null
                      ? `${masteryXp} / ${masteryInfo.nextXp} XP`
                      : `${masteryXp} XP (MAX)`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{
                    width: `${Math.max(masteryXp > 0 ? 4 : 0, masteryInfo.progressPct)}%`,
                    backgroundColor: masteryInfo.accent,
                  }}
                />
              </div>
            </div>

            <p className="text-xs text-amber-100/78 leading-relaxed">
              {spec.bio}
            </p>
            <p className="text-[11px] text-amber-200/70 italic border-l-2 pl-2.5 border-amber-400/40">
              {spec.playstyleLine}
            </p>
          </section>

          {/* 2. Complete Combat Stats */}
          <section className="rounded-xl border border-amber-100/14 bg-black/45 p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-50">
                Combat Stats
              </h4>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/60">
                Exact Engine Values
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Max Health */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-100/90">
                    <Heart className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span>Max Health</span>
                  </span>
                  <span className="font-mono-tabular font-bold text-amber-50">
                    {spec.maxHp} HP
                  </span>
                </div>
                <SegmentedStatBar
                  pct={hpPct}
                  accentPrimary={spec.accentPrimary}
                  accentSecondary={spec.accentSecondary}
                />
              </div>

              {/* Attack Power */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-100/90">
                    <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                    <span>Attack Power</span>
                  </span>
                  <span className="font-mono-tabular font-bold text-amber-50">
                    {powerRating.toFixed(1)}/5 · {dmgMultiplier.toFixed(2)}×
                  </span>
                </div>
                <SegmentedStatBar
                  rating={powerRating}
                  pct={(powerRating / 5) * 100}
                  accentPrimary={spec.accentPrimary}
                  accentSecondary={spec.accentSecondary}
                />
              </div>

              {/* Movement & Dash Speed */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-100/90">
                    <Wind className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Move &amp; Dash</span>
                  </span>
                  <span className="font-mono-tabular font-bold text-amber-50">
                    {speedRating.toFixed(1)}/5 · {spec.walkSpeed} px/s
                  </span>
                </div>
                <SegmentedStatBar
                  rating={speedRating}
                  pct={(speedRating / 5) * 100}
                  accentPrimary={spec.accentPrimary}
                  accentSecondary={spec.accentSecondary}
                />
                <div className="text-[10px] text-amber-100/50">
                  Shadow-Step burst ~{dashSpeedApprox} px/s
                </div>
              </div>

              {/* Weapon Reach */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-100/90">
                    <Ruler className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>Weapon Reach</span>
                  </span>
                  <span className="font-mono-tabular font-bold text-amber-50">
                    {reachRating.toFixed(1)}/5 · {spec.light.reach}–{spec.heavy.reach}px
                  </span>
                </div>
                <SegmentedStatBar
                  rating={reachRating}
                  pct={(reachRating / 5) * 100}
                  accentPrimary={spec.accentPrimary}
                  accentSecondary={spec.accentSecondary}
                />
                <div className="text-[10px] text-amber-100/50">
                  Light {spec.light.reach}px · Heavy {spec.heavy.reach}px
                </div>
              </div>

              {/* Guard Poise */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-100/90">
                    <Shield className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>Guard Poise</span>
                  </span>
                  <span className="font-mono-tabular font-bold text-amber-50">
                    {poiseRating.toFixed(1)}/5
                  </span>
                </div>
                <SegmentedStatBar
                  rating={poiseRating}
                  pct={(poiseRating / 5) * 100}
                  accentPrimary={spec.accentPrimary}
                  accentSecondary={spec.accentSecondary}
                />
              </div>

              {/* Surge Charge */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-amber-100/90">
                    <Zap className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                    <span>Surge Charge</span>
                  </span>
                  <span className="font-mono-tabular font-bold text-amber-50">
                    {surgeChargeRating.toFixed(1)}/5 · +{avgHitEnergy.toFixed(1)}/hit
                  </span>
                </div>
                <SegmentedStatBar
                  rating={surgeChargeRating}
                  pct={(surgeChargeRating / 5) * 100}
                  accentPrimary={spec.accentPrimary}
                  accentSecondary={spec.accentSecondary}
                />
                <div className="text-[10px] text-amber-100/50">
                  +{avgBlockEnergy.toFixed(1)} energy on guarded strike
                </div>
              </div>
            </div>
          </section>

          {/* 2b. Elemental Style Passive Callout */}
          {(() => {
            const elem = ELEMENTAL_STYLE_EFFECTS[selectedStyle];
            return (
              <section
                className="rounded-xl border p-3.5 sm:p-4 space-y-1.5"
                style={{
                  borderColor: elem.borderColor,
                  backgroundColor: 'rgba(10, 7, 13, 0.72)',
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Sparkles
                      className="w-3.5 h-3.5 shrink-0"
                      style={{color: elem.color}}
                    />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/70">
                      Elemental Style Passive
                    </span>
                  </div>
                  <span
                    className="px-1.5 py-0.5 rounded-sm border text-[9.5px] font-extrabold uppercase tracking-wider whitespace-nowrap"
                    style={{
                      color: elem.color,
                      backgroundColor: elem.bgColor,
                      borderColor: elem.borderColor,
                    }}
                  >
                    {elem.badgeLabel}
                  </span>
                </div>
                <div
                  className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider"
                  style={{color: elem.color}}
                >
                  {elem.title}
                </div>
                <p className="text-[11px] text-amber-100/80 leading-snug">
                  {elem.summary}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[10px]">
                  <span
                    className="font-mono-tabular font-bold"
                    style={{color: elem.color}}
                  >
                    {elem.numbersLine}
                  </span>
                  <span className="text-amber-100/50">
                    On: {elem.triggerLabel}
                  </span>
                </div>
              </section>
            );
          })()}

          {/* 3. Signature Kit Summary */}
          <section className="rounded-xl border border-amber-100/14 bg-black/45 p-3.5 sm:p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-50">
                Signature Kit
              </h4>
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  onViewMovelist(selectedStyle);
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-amber-300/45 bg-amber-500/15 hover:bg-amber-500/25 text-[11px] font-bold uppercase tracking-wider text-amber-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>View Full Movelist</span>
                <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {skills.map((skill) => (
                <div
                  key={skill.id}
                  className="rounded-lg border border-amber-100/12 bg-black/55 px-3 py-2 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider text-[#090608] shrink-0"
                        style={{backgroundColor: skill.accent}}
                      >
                        S{skill.slot}
                      </span>
                      <span className="text-xs font-bold text-amber-50 truncate">
                        {skill.name}
                      </span>
                      {skill.isCounterSkill && (
                        <span className="px-1.5 py-0.5 rounded border border-cyan-300/40 bg-cyan-500/15 text-[9px] font-bold uppercase tracking-wider text-cyan-200">
                          Counter
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 font-mono-tabular text-[10px] font-bold shrink-0">
                      <span className="text-amber-100/75">
                        {skill.hitCount}H · {skill.totalRawDamage} DMG
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white/8 border border-amber-100/15 text-amber-200">
                        {skill.cooldown}s CD
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-100/68 leading-snug">
                    {skill.summary}
                  </p>
                </div>
              ))}

              {/* 100% Elemental Surge Card */}
              <div
                className="rounded-lg border px-3 py-2.5 flex flex-col gap-1"
                style={{
                  borderColor: `${spec.accentPrimary}55`,
                  backgroundColor: `${spec.accentPrimary}14`,
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles
                      className="w-3.5 h-3.5 shrink-0"
                      style={{color: spec.accentPrimary}}
                    />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-amber-50 truncate">
                      {spec.surgeName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono-tabular text-[10px] font-bold shrink-0">
                    <span className="text-amber-100">
                      {spec.surge.damage} DMG
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[#0a0608]"
                      style={{backgroundColor: spec.accentPrimary}}
                    >
                      100% SURGE
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-amber-100/80 leading-snug">
                  {spec.surgeSummary}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
