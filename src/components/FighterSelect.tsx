import {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  BookOpen,
  Crown,
  Keyboard,
  Lock,
  Shuffle,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AI_DIFFICULTY_OPTIONS,
  ARENA_HEIGHT,
  ARENA_SPECS,
  ARENA_WIDTH,
  BASE_ARENA_IDS,
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
  MARTIAL_PERK_LIST,
  MARTIAL_PERK_SPECS,
  PLAYABLE_STYLES,
  ROUND_FORMAT_OPTIONS,
  SIGNATURE_SKILL_SPECS,
} from '../game/constants';
import {
  formatKeyCode,
  hasModeKeybindConflicts,
  KeybindConfig,
  KeybindMap,
} from '../game/keybinds';
import {
  drawBackdrop,
  renderArenaThumbnail,
  renderFighterPreview,
} from '../game/renderer';
import {
  AIDifficultyLevel,
  ArenaSelection,
  ArenaStageId,
  MartialPerkId,
  MatchMode,
  PlayableElementStyle,
  PlayerStats,
  RoundFormat,
  WeaponEnchantment,
} from '../game/types';
import {BattleRecordsModal} from './BattleRecordsModal';
import {KeybindModal} from './KeybindModal';
import {MovelistModal} from './MovelistModal';

export type OpponentChoice = 'random' | PlayableElementStyle;

interface FighterSelectProps {
  mode: MatchMode;
  onSelectMode: (mode: MatchMode) => void;
  selectedStyle: PlayableElementStyle;
  onSelectStyle: (style: PlayableElementStyle) => void;
  selectedEnchantment: WeaponEnchantment;
  onSelectEnchantment: (enchantment: WeaponEnchantment) => void;
  p1Perks: [MartialPerkId, MartialPerkId];
  onChangeP1Perks: (perks: [MartialPerkId, MartialPerkId]) => void;
  opponentChoice: OpponentChoice;
  onSelectOpponent: (choice: OpponentChoice) => void;
  aiEnchantment: WeaponEnchantment;
  aiPerks: [MartialPerkId, MartialPerkId];
  dummyStyle: PlayableElementStyle;
  onSelectDummyStyle: (style: PlayableElementStyle) => void;
  dummyEnchantment: WeaponEnchantment;
  onSelectDummyEnchantment: (enchantment: WeaponEnchantment) => void;
  dummyPerks: [MartialPerkId, MartialPerkId];
  onChangeDummyPerks: (perks: [MartialPerkId, MartialPerkId]) => void;
  p2Style: PlayableElementStyle;
  onSelectP2Style: (style: PlayableElementStyle) => void;
  p2Enchantment: WeaponEnchantment;
  onSelectP2Enchantment: (enchantment: WeaponEnchantment) => void;
  p2Perks: [MartialPerkId, MartialPerkId];
  onChangeP2Perks: (perks: [MartialPerkId, MartialPerkId]) => void;
  arenaSelection: ArenaSelection;
  onSelectArena: (arena: ArenaSelection) => void;
  roundFormat: RoundFormat;
  onSelectRoundFormat: (format: RoundFormat) => void;
  aiDifficultyLevel: AIDifficultyLevel;
  onSelectAiDifficultyLevel: (level: AIDifficultyLevel) => void;
  stats: PlayerStats;
  onResetStats: () => void;
  keybinds: KeybindConfig;
  onUpdateKeybinds: (next: KeybindConfig) => void;
  onStartMatch: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

function togglePerkSlot(
  current: [MartialPerkId, MartialPerkId],
  clicked: MartialPerkId,
): [MartialPerkId, MartialPerkId] {
  if (current.includes(clicked)) return current;
  return [current[1], clicked];
}

function SilhouettePortrait({
  style,
  compact = false,
}: {
  style: PlayableElementStyle;
  compact?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const frame = (now: number) => {
      const elapsed = (now - start) / 1000;
      renderFighterPreview(ctx, style, elapsed, canvas.width, canvas.height);
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [style]);

  return (
    <canvas
      ref={canvasRef}
      width={200}
      height={164}
      className={
        compact
          ? 'w-[104px] h-[86px] shrink-0 mx-auto'
          : 'w-[140px] h-[116px] shrink-0 mx-auto'
      }
    />
  );
}

function ArenaPreviewThumb({
  arenaId,
  locked = false,
}: {
  arenaId: ArenaStageId;
  locked?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderArenaThumbnail(ctx, arenaId, canvas.width, canvas.height, 2.3);
  }, [arenaId]);

  return (
    <div className="relative w-full h-12 rounded overflow-hidden bg-black/70">
      <canvas
        ref={canvasRef}
        width={192}
        height={108}
        className={`w-full h-full object-cover block ${locked ? 'brightness-35 saturate-50' : ''}`}
      />
      {locked && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45">
          <Lock className="w-4 h-4 text-fuchsia-300/85" />
        </div>
      )}
    </div>
  );
}

function buildLegendControls(map: KeybindMap, compact: boolean) {
  const left = formatKeyCode(map.left);
  const right = formatKeyCode(map.right);
  const up = formatKeyCode(map.up);
  const down = formatKeyCode(map.down);
  const light = formatKeyCode(map.light);
  const heavy = formatKeyCode(map.heavy);
  const kick = formatKeyCode(map.kick);
  const thr = formatKeyCode(map.throw);
  const skill = formatKeyCode(map.skill);
  const surge = formatKeyCode(map.surge);

  if (compact) {
    return [
      {keys: `${left} / ${right}`, action: 'Walk / Block'},
      {keys: `2× ${left} / ${right}`, action: 'Shadow-Step'},
      {keys: `${up} / ${down}`, action: 'Jump / Crouch'},
      {keys: `${light} (×3)`, action: 'Light Combo'},
      {keys: heavy, action: 'Heavy'},
      {keys: kick, action: 'Kick'},
      {keys: thr, action: 'Throw (6s)'},
      {keys: skill, action: 'Skill (8s)'},
      {keys: surge, action: 'Surge'},
    ];
  }
  return [
    {keys: `${left} / ${right}`, action: 'Walk · Hold Away to Block'},
    {keys: `2× ${left} / ${right}`, action: 'Shadow-Step Dodge'},
    {keys: `${up} / ${down}`, action: 'Jump · Crouch'},
    {keys: `${light} (×3)`, action: 'Light · 3-Hit Combo'},
    {keys: heavy, action: 'Heavy Attack'},
    {keys: kick, action: 'Kick (Neutral / Crouch / Air)'},
    {keys: thr, action: 'Throwing Weapon (6s CD)'},
    {keys: skill, action: 'Signature Skill (8s CD)'},
    {keys: surge, action: 'Elemental Surge (100%)'},
  ];
}

const STYLE_ACCENTS: Record<
  PlayableElementStyle,
  {
    selectedCard: string;
    label: string;
    titleGlow: string;
    surgeText: string;
    glowBar: string;
  }
> = {
  fire: {
    selectedCard:
      'bg-[#190d10]/90 border-orange-500/85 shadow-[0_0_24px_rgba(255,90,31,0.24)]',
    label: 'text-orange-400',
    titleGlow: 'text-orange-400 drop-shadow-[0_0_8px_rgba(255,90,31,0.6)]',
    surgeText: 'text-orange-300/90',
    glowBar: 'bg-orange-500',
  },
  earth: {
    selectedCard:
      'bg-[#17120b]/90 border-amber-400/85 shadow-[0_0_24px_rgba(245,158,11,0.24)]',
    label: 'text-amber-300',
    titleGlow: 'text-amber-300 drop-shadow-[0_0_8px_rgba(245,158,11,0.6)]',
    surgeText: 'text-amber-200/90',
    glowBar: 'bg-amber-400',
  },
  water: {
    selectedCard:
      'bg-[#0a141a]/90 border-cyan-400/85 shadow-[0_0_24px_rgba(6,182,212,0.24)]',
    label: 'text-cyan-300',
    titleGlow: 'text-cyan-300 drop-shadow-[0_0_8px_rgba(6,182,212,0.65)]',
    surgeText: 'text-cyan-200/90',
    glowBar: 'bg-cyan-400',
  },
  wind: {
    selectedCard:
      'bg-[#0b1612]/90 border-emerald-400/85 shadow-[0_0_24px_rgba(52,211,153,0.24)]',
    label: 'text-emerald-300',
    titleGlow: 'text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.6)]',
    surgeText: 'text-emerald-200/90',
    glowBar: 'bg-emerald-400',
  },
};

const ENCHANTMENT_ACCENTS: Record<
  WeaponEnchantment,
  {
    selectedCard: string;
    topBar: string;
    title: string;
    aura: string;
    dot: string;
  }
> = {
  lifesteal: {
    selectedCard:
      'bg-[#1c0b0e]/90 border-red-500/80 shadow-[0_0_20px_rgba(239,68,68,0.22)]',
    topBar: 'bg-red-500',
    title: 'text-red-300',
    aura: 'text-red-400/90',
    dot: 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)]',
  },
  overcharge: {
    selectedCard:
      'bg-[#19150a]/90 border-yellow-400/80 shadow-[0_0_20px_rgba(250,204,21,0.2)]',
    topBar: 'bg-yellow-400',
    title: 'text-yellow-200',
    aura: 'text-yellow-300/90',
    dot: 'bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.9)]',
  },
  iron_will: {
    selectedCard:
      'bg-[#11161f]/90 border-slate-300/80 shadow-[0_0_20px_rgba(203,213,225,0.2)]',
    topBar: 'bg-slate-200',
    title: 'text-slate-100',
    aura: 'text-slate-300/90',
    dot: 'bg-slate-200 shadow-[0_0_8px_rgba(226,232,240,0.85)]',
  },
};

export function FighterSelect({
  mode,
  onSelectMode,
  selectedStyle,
  onSelectStyle,
  selectedEnchantment,
  onSelectEnchantment,
  p1Perks,
  onChangeP1Perks,
  opponentChoice,
  onSelectOpponent,
  aiEnchantment,
  aiPerks,
  dummyStyle,
  onSelectDummyStyle,
  dummyEnchantment,
  onSelectDummyEnchantment,
  dummyPerks,
  onChangeDummyPerks,
  p2Style,
  onSelectP2Style,
  p2Enchantment,
  onSelectP2Enchantment,
  p2Perks,
  onChangeP2Perks,
  arenaSelection,
  onSelectArena,
  roundFormat,
  onSelectRoundFormat,
  aiDifficultyLevel,
  onSelectAiDifficultyLevel,
  stats,
  onResetStats,
  keybinds,
  onUpdateKeybinds,
  onStartMatch,
  muted,
  onToggleMute,
}: FighterSelectProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [movelistOpen, setMovelistOpen] = useState(false);
  const [keybindsOpen, setKeybindsOpen] = useState(false);

  const isTraining = mode === 'training';
  const isArcade = mode === 'arcade';
  const isLocalPvP = mode === 'local_pvp';
  const isSurvival = mode === 'survival';
  const voidUnlocked = stats.arcadeClears.length > 0;
  const activeDifficultySpec =
    AI_DIFFICULTY_OPTIONS.find((opt) => opt.id === aiDifficultyLevel) ??
    AI_DIFFICULTY_OPTIONS[1];

  const backdropTheme: ArenaStageId = isArcade
    ? 'sunset'
    : arenaSelection === 'random'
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
      drawBackdrop(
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

  const enchantments: WeaponEnchantment[] = [
    'lifesteal',
    'overcharge',
    'iron_will',
  ];

  const activeRightEnchantment = isTraining ? dummyEnchantment : aiEnchantment;
  const aiEnchantSpec = ENCHANTMENT_SPECS[activeRightEnchantment];
  const aiEnchantAccent = ENCHANTMENT_ACCENTS[activeRightEnchantment];
  const aiFighterSpec = isTraining
    ? FIGHTER_SPECS[dummyStyle]
    : opponentChoice === 'random'
      ? null
      : FIGHTER_SPECS[opponentChoice];

  const arenaChoices: ArenaStageId[] = [...BASE_ARENA_IDS, 'void_eclipse'];

  return (
    <div className="relative w-full h-[100dvh] flex flex-col justify-between overflow-y-auto touch-pan-y overscroll-y-contain bg-[#09070a]">
      {/* Live Dynamic Arena Canvas Backdrop */}
      <canvas
        ref={bgCanvasRef}
        width={ARENA_WIDTH}
        height={ARENA_HEIGHT}
        className="fixed inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#09070a]/78 via-[#09070a]/60 to-[#09070a]/90 pointer-events-none" />

      {/* Top Audio Control, Battle Records & Match Format */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-[11px] sm:text-xs tracking-wider text-amber-200/70">
          {isArcade
            ? `Arcade Gauntlet · Best of 3 · 5-Stage Ladder · ${activeDifficultySpec.label} AI`
            : isSurvival
              ? 'Endless Survival · 1-Round Bouts · +25% HP Heal · Escalating AI'
              : isTraining
                ? 'Dojo Training · Unlimited Time · Live Hitboxes & Combos'
                : isLocalPvP
                  ? `Local 2-Player · Best of ${roundFormat} ${roundFormat === 1 ? 'Round' : 'Rounds'} · Split Keyboard`
                  : `Versus AI · ${activeDifficultySpec.label} AI · Best of ${roundFormat} ${roundFormat === 1 ? 'Round' : 'Rounds'} · 60s Timer`}
        </span>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setKeybindsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-amber-100 bg-black/50 border border-amber-200/25 rounded-lg hover:text-amber-50 hover:bg-black/75 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Keyboard className="w-3.5 h-3.5 text-amber-300" />
            <span>Controls &amp; Keybinds</span>
            {hasModeKeybindConflicts(keybinds, mode) && (
              <AlertTriangle
                className="w-3.5 h-3.5 text-amber-400 shrink-0"
                aria-label="Keybind conflict detected"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMovelistOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-amber-100 bg-black/50 border border-amber-200/25 rounded-lg hover:text-amber-50 hover:bg-black/75 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-300" />
            <span>Movelist &amp; Guide</span>
          </button>
          <button
            type="button"
            onClick={() => setRecordsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-amber-200 bg-black/50 border border-amber-300/25 rounded-lg hover:bg-black/75 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-300" />
            <span>Battle Records</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex items-center gap-2 px-3 py-2 sm:py-1.5 text-xs font-medium text-amber-100/85 bg-black/45 border border-amber-200/15 rounded-lg hover:bg-black/65 transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
      </div>

      {/* Main Content */}
      <main className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-2 pb-6 flex flex-col items-center gap-3 my-auto">
        <div className="flex flex-col items-center text-center gap-2">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-wider text-amber-50 drop-shadow-md">
              SHADOW ELEMENTS
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-amber-100/75">
              {isArcade
                ? 'Select your elemental master and weapon aura to challenge the 5-stage Gauntlet.'
                : isSurvival
                  ? 'Pick your elemental master, weapon aura, and arena to endure endless rising challengers.'
                  : isTraining
                    ? 'Configure your fighter, training dummy, arena, and weapon enchantments.'
                    : isLocalPvP
                      ? 'Player 1 and Player 2 each pick a fighter, weapon aura, and arena on one keyboard.'
                      : 'Choose your elemental fighter, weapon enchantment, arena, and opponent.'}
            </p>
          </div>

          {/* Mode Selector */}
          <div
            className="inline-flex flex-wrap items-center justify-center gap-1 p-1 bg-black/60 border border-amber-200/15 rounded-lg backdrop-blur-md"
            role="tablist"
            aria-label="Game Mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'versus'}
              onClick={() => onSelectMode('versus')}
              className={`px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'versus'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#0b0709] shadow-sm'
                  : 'text-amber-100/70 hover:text-amber-50'
              }`}
            >
              Versus AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'local_pvp'}
              onClick={() => onSelectMode('local_pvp')}
              className={`px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'local_pvp'
                  ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-cyan-400 text-[#0b0709] shadow-sm'
                  : 'text-amber-100/70 hover:text-amber-50'
              }`}
            >
              Local 2-Player
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'arcade'}
              onClick={() => onSelectMode('arcade')}
              className={`px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'arcade'
                  ? 'bg-gradient-to-r from-fuchsia-500 via-purple-500 to-amber-400 text-[#0b0709] shadow-sm'
                  : 'text-amber-100/70 hover:text-amber-50'
              }`}
            >
              Arcade Gauntlet
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'survival'}
              onClick={() => onSelectMode('survival')}
              className={`px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'survival'
                  ? 'bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400 text-[#0b0709] shadow-sm'
                  : 'text-amber-100/70 hover:text-amber-50'
              }`}
            >
              Endless Survival
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'training'}
              onClick={() => onSelectMode('training')}
              className={`px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'training'
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#0b0709] shadow-sm'
                  : 'text-amber-100/70 hover:text-amber-50'
              }`}
            >
              Dojo Training Mode
            </button>
          </div>
        </div>

        {/* Local 2-Player Independent Fighter + Enchantment Panels OR Single-Player 4-Card Grid */}
        {isLocalPvP ? (
          <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-stretch">
            {(
              [
                {
                  label: 'Player 1 (Left)',
                  badgeColor: 'text-amber-300 border-amber-400/35 bg-amber-950/50',
                  panelBorder: 'border-amber-400/25',
                  style: selectedStyle,
                  onStyle: onSelectStyle,
                  enchantment: selectedEnchantment,
                  onEnchantment: onSelectEnchantment,
                  perks: p1Perks,
                  onPerks: onChangeP1Perks,
                },
                {
                  label: 'Player 2 (Right)',
                  badgeColor: 'text-cyan-300 border-cyan-400/35 bg-cyan-950/50',
                  panelBorder: 'border-cyan-400/25',
                  style: p2Style,
                  onStyle: onSelectP2Style,
                  enchantment: p2Enchantment,
                  onEnchantment: onSelectP2Enchantment,
                  perks: p2Perks,
                  onPerks: onChangeP2Perks,
                },
              ] as const
            ).map((playerPanel) => {
              const chosenSpec = FIGHTER_SPECS[playerPanel.style];
              const chosenAccent = STYLE_ACCENTS[playerPanel.style];
              const chosenSkill = SIGNATURE_SKILL_SPECS[playerPanel.style];
              return (
                <div
                  key={playerPanel.label}
                  className={`bg-[#120b0f]/86 border ${playerPanel.panelBorder} rounded-xl p-3.5 backdrop-blur-md flex flex-col gap-3`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-0.5 text-[11px] font-bold tracking-wider uppercase rounded border ${playerPanel.badgeColor}`}
                    >
                      {playerPanel.label}
                    </span>
                    <div className="text-xs font-semibold text-amber-100/85 truncate">
                      <span className="uppercase font-bold">
                        {chosenSpec.name}
                      </span>
                      <span className="text-amber-200/65 font-normal">
                        {` · ${chosenSpec.weaponName} · ${chosenSpec.maxHp} HP`}
                      </span>
                    </div>
                  </div>

                  {/* 4 Fighter Picker Mini-Cards + Live Preview */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {PLAYABLE_STYLES.map((style) => {
                      const spec = FIGHTER_SPECS[style];
                      const active = playerPanel.style === style;
                      const accent = STYLE_ACCENTS[style];
                      return (
                        <button
                          key={style}
                          type="button"
                          onClick={() => playerPanel.onStyle(style)}
                          className={`relative rounded-lg p-2 border text-left transition-all cursor-pointer overflow-hidden flex flex-col items-center ${
                            active
                              ? accent.selectedCard
                              : 'bg-black/45 border-amber-100/12 hover:border-amber-100/30 hover:bg-black/60'
                          }`}
                        >
                          <span
                            className={`absolute inset-x-0 top-0 h-[2px] ${accent.glowBar} ${
                              active ? 'opacity-100' : 'opacity-30'
                            }`}
                          />
                          <div className="w-full flex items-center justify-between gap-1">
                            <span className="font-display text-xs font-extrabold uppercase tracking-wider text-amber-50 truncate">
                              {spec.name}
                            </span>
                            {(stats.grandmasterArcadeClears.includes(style) ||
                              stats.arcadeClears.includes(style)) && (
                              <Crown
                                className={`w-3 h-3 shrink-0 ${
                                  stats.grandmasterArcadeClears.includes(style)
                                    ? 'text-fuchsia-300 fill-fuchsia-400/40'
                                    : 'text-amber-300 fill-amber-300/35'
                                }`}
                              />
                            )}
                          </div>
                          <SilhouettePortrait style={style} compact />
                          <span
                            className={`text-[10px] font-semibold truncate w-full text-center ${
                              active ? accent.label : 'text-amber-100/55'
                            }`}
                          >
                            {spec.weaponName}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Fighter Bio, Skill & Surge Summary */}
                  <div className="px-3 py-2 rounded-lg bg-black/45 border border-amber-100/10 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3">
                    <div className="min-w-0">
                      <div className={`text-xs font-bold ${chosenAccent.titleGlow}`}>
                        {chosenSpec.characterTitle}
                      </div>
                      <p className="text-[11px] text-amber-100/70 line-clamp-2 sm:truncate">
                        {chosenSpec.bio}
                      </p>
                    </div>
                    <div className="text-right whitespace-nowrap shrink-0">
                      <div
                        className={`text-[11px] font-semibold ${chosenAccent.surgeText}`}
                      >
                        Skill: {chosenSkill.name}
                      </div>
                      <div className="text-[10px] text-amber-100/60">
                        Surge: {chosenSpec.surgeName}
                      </div>
                    </div>
                  </div>

                  {/* Enchantment Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {enchantments.map((enchId) => {
                      const spec = ENCHANTMENT_SPECS[enchId];
                      const accent = ENCHANTMENT_ACCENTS[enchId];
                      const active = playerPanel.enchantment === enchId;
                      return (
                        <button
                          key={enchId}
                          type="button"
                          onClick={() => playerPanel.onEnchantment(enchId)}
                          className={`relative rounded-lg px-2.5 py-2 border text-left transition-all cursor-pointer overflow-hidden ${
                            active
                              ? accent.selectedCard
                              : 'bg-black/45 border-amber-100/12 hover:border-amber-100/30 hover:bg-black/60'
                          }`}
                          title={spec.summary}
                        >
                          <span
                            className={`absolute inset-x-0 top-0 h-[2px] ${accent.topBar} ${
                              active ? 'opacity-100' : 'opacity-35'
                            }`}
                          />
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`w-1.5 h-1.5 rotate-45 shrink-0 ${accent.dot}`}
                            />
                            <span
                              className={`text-xs font-bold truncate ${
                                active ? accent.title : 'text-amber-50/90'
                              }`}
                            >
                              {spec.name}
                            </span>
                          </div>
                          <div
                            className={`mt-0.5 text-[10px] truncate ${accent.aura}`}
                          >
                            {spec.auraLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Martial Arts Skill Perks (Select 2) */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold tracking-wider uppercase text-amber-200/75">
                        Martial Skill Perks
                      </span>
                      <span className="text-[10px] font-mono-tabular text-amber-100/55">
                        2 / 2 Equipped
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {MARTIAL_PERK_LIST.map((perkId) => {
                        const perk = MARTIAL_PERK_SPECS[perkId];
                        const slotIdx = playerPanel.perks.indexOf(perkId);
                        const active = slotIdx !== -1;
                        return (
                          <button
                            key={perkId}
                            type="button"
                            onClick={() =>
                              playerPanel.onPerks(
                                togglePerkSlot(playerPanel.perks, perkId),
                              )
                            }
                            title={perk.summary}
                            className={`rounded-md px-2 py-1.5 border text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 min-h-[34px] ${
                              active
                                ? 'bg-amber-500/15 border-amber-300/60 text-amber-50 shadow-[0_0_12px_rgba(245,158,11,0.16)]'
                                : 'bg-black/40 border-amber-100/10 text-amber-100/65 hover:border-amber-100/30 hover:text-amber-100'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{backgroundColor: perk.accent}}
                              />
                              <span className="text-[11px] font-semibold truncate">
                                {perk.name}
                              </span>
                            </div>
                            <span className="text-[9px] font-mono-tabular uppercase shrink-0 opacity-75">
                              {active ? `#${slotIdx + 1}` : perk.tag}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {/* 4 Elemental Fighter Cards */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
              {PLAYABLE_STYLES.map((style) => {
                const spec = FIGHTER_SPECS[style];
                const isSelected = selectedStyle === style;
                const accent = STYLE_ACCENTS[style];

                return (
                  <button
                    key={style}
                    type="button"
                    onClick={() => onSelectStyle(style)}
                    className={`group relative text-left rounded-xl p-3.5 transition-all duration-150 cursor-pointer border backdrop-blur-md flex flex-col justify-between overflow-hidden ${
                      isSelected
                        ? accent.selectedCard
                        : 'bg-[#120b0f]/75 border-amber-100/12 hover:border-amber-100/30 hover:bg-[#160e12]/85'
                    }`}
                  >
                    <span
                      className={`absolute inset-x-0 top-0 h-[2px] transition-opacity ${accent.glowBar} ${
                        isSelected
                          ? 'opacity-100'
                          : 'opacity-45 group-hover:opacity-80'
                      }`}
                    />

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h2 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wider text-amber-50 truncate">
                            {spec.name}
                          </h2>
                          {(stats.grandmasterArcadeClears.includes(style) ||
                            stats.arcadeClears.includes(style)) && (
                            <span
                              title={
                                stats.grandmasterArcadeClears.includes(style)
                                  ? 'Arcade Gauntlet Cleared (Grandmaster Crown)'
                                  : 'Arcade Gauntlet Cleared'
                              }
                              className="inline-flex items-center shrink-0"
                            >
                              <Crown
                                className={`w-4 h-4 ${
                                  stats.grandmasterArcadeClears.includes(style)
                                    ? 'text-fuchsia-300 fill-fuchsia-400/40 drop-shadow-[0_0_9px_rgba(232,121,249,0.95)]'
                                    : 'text-amber-300 fill-amber-300/35 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                                }`}
                                aria-label={
                                  stats.grandmasterArcadeClears.includes(style)
                                    ? 'Grandmaster Arcade Gauntlet Cleared'
                                    : 'Arcade Gauntlet Cleared'
                                }
                              />
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-xs font-semibold whitespace-nowrap ${
                            isSelected ? accent.label : 'text-amber-100/45'
                          }`}
                        >
                          {isSelected ? 'Selected' : 'Select'}
                        </span>
                      </div>

                      <div
                        className={`mt-0.5 text-xs font-semibold tracking-wide ${accent.titleGlow}`}
                      >
                        {spec.characterTitle}
                      </div>

                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-amber-200/75">
                        <span>{spec.title}</span>
                        <span aria-hidden="true">·</span>
                        <span>{spec.weaponName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {spec.maxHp} HP
                        </span>
                      </div>

                      <div className="my-1.5">
                        <SilhouettePortrait style={style} />
                      </div>

                      <p className="text-[11px] leading-snug text-amber-100/75">
                        {spec.bio}
                      </p>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-amber-100/10 flex flex-col gap-0.5">
                      <div className={`text-xs font-semibold ${accent.surgeText}`}>
                        Skill: {SIGNATURE_SKILL_SPECS[style].name}
                      </div>
                      <div className="text-[11px] text-amber-100/65">
                        Surge: {spec.surgeName}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Weapon Enchantments + Mode Action Card */}
            <div className="w-full grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-3.5 items-stretch">
              {/* Player Weapon Enchantment Selector */}
              <div className="bg-[#120b0f]/82 border border-amber-100/12 rounded-xl p-3.5 backdrop-blur-md flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-semibold tracking-wider uppercase text-amber-200/80">
                    Your Weapon Enchantment
                  </span>
                  <span className="text-[11px] text-amber-100/55">
                    Pick 1 Aura for the Match
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
                  {enchantments.map((enchId) => {
                    const spec = ENCHANTMENT_SPECS[enchId];
                    const accent = ENCHANTMENT_ACCENTS[enchId];
                    const active = selectedEnchantment === enchId;

                    return (
                      <button
                        key={enchId}
                        type="button"
                        onClick={() => onSelectEnchantment(enchId)}
                        className={`relative text-left rounded-lg p-3 border transition-all duration-150 cursor-pointer flex flex-col justify-between overflow-hidden ${
                          active
                            ? accent.selectedCard
                            : 'bg-black/45 border-amber-100/12 hover:border-amber-100/30 hover:bg-black/60'
                        }`}
                      >
                        <span
                          className={`absolute inset-x-0 top-0 h-[2px] ${accent.topBar} ${
                            active ? 'opacity-100' : 'opacity-35'
                          }`}
                        />
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`w-2 h-2 rotate-45 shrink-0 ${accent.dot}`}
                              />
                              <span
                                className={`text-sm font-bold ${
                                  active ? accent.title : 'text-amber-50/90'
                                }`}
                              >
                                {spec.name}
                              </span>
                            </div>
                          </div>
                          <div
                            className={`mt-0.5 text-[11px] font-medium ${accent.aura}`}
                          >
                            {spec.auraLabel}
                          </div>
                          <p className="mt-1.5 text-[11px] leading-snug text-amber-100/70">
                            {spec.summary}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Card: Arcade Gauntlet OR Endless Survival OR Versus/Training Setup */}
              {isArcade ? (
                <div className="bg-[#120b15]/88 border border-fuchsia-400/25 rounded-xl p-3.5 backdrop-blur-md flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tracking-wider uppercase text-fuchsia-300/90">
                      Arcade Gauntlet
                    </span>
                    <span className="text-[11px] font-mono-tabular text-amber-200/75">
                      5 Stages · 2 Continues
                    </span>
                  </div>

                  <div className="relative rounded-lg bg-black/55 border border-fuchsia-300/15 px-3.5 py-2.5 flex flex-col gap-1.5 overflow-hidden">
                    <span className="absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b from-amber-400 via-fuchsia-500 to-purple-700" />
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-amber-50">
                        Stages 1–4 · Elemental Masters
                      </span>
                      <span className="text-[11px] text-amber-200/70">
                        Best of 3 · Escalating AI
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-fuchsia-300">
                        Stage 5 · ??? — Final Boss
                      </span>
                      <span className="text-[11px] text-fuchsia-300/80">
                        Void Eclipse
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-amber-100/65">
                      Battle all four masters in Best-of-3 rounds with random
                      weapon auras, then survive the secret final boss. You have
                      2 Continues to retry a lost stage.
                    </p>
                  </div>

                  {/* Arcade AI Difficulty Selector */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-fuchsia-200/80">
                        AI Difficulty
                      </span>
                      <div className="flex flex-wrap items-center gap-1 p-0.5 bg-black/50 rounded-lg border border-fuchsia-300/15">
                        {AI_DIFFICULTY_OPTIONS.map((opt) => {
                          const active = aiDifficultyLevel === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onSelectAiDifficultyLevel(opt.id)}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                active
                                  ? opt.id === 'grandmaster'
                                    ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/50'
                                    : opt.id === 'novice'
                                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                                      : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                  : 'text-amber-100/60 hover:text-amber-100 border border-transparent'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="text-[10px] text-amber-100/60 text-right">
                      {aiDifficultyLevel === 'grandmaster'
                        ? `${activeDifficultySpec.summary} · Unlocks Grandmaster Crown`
                        : activeDifficultySpec.summary}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onStartMatch}
                    className="w-full py-2.5 px-6 text-sm font-bold tracking-wide text-[#0b0709] bg-gradient-to-r from-amber-400 via-orange-400 to-fuchsia-400 rounded-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-fuchsia-950/40 whitespace-nowrap shrink-0"
                  >
                    Begin Arcade Gauntlet
                  </button>
                </div>
              ) : isSurvival ? (
                <div className="bg-[#170b10]/88 border border-rose-400/30 rounded-xl p-3.5 backdrop-blur-md flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tracking-wider uppercase text-rose-300">
                      Endless Survival
                    </span>
                    <span className="px-2 py-0.5 rounded bg-black/55 border border-rose-400/25 text-[11px] font-mono-tabular font-semibold text-amber-200">
                      Best Streak: {stats.bestSurvivalStreak}
                    </span>
                  </div>

                  <div className="rounded-lg bg-black/55 border border-rose-300/15 px-3.5 py-2.5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-amber-50">
                        Single-Round Bouts · Endless Rivals
                      </span>
                      <span className="text-[11px] text-rose-300/90 font-semibold">
                        +25% HP / Win
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-amber-200/90">
                        AI Scales Every 3 Wins
                      </span>
                      <span className="text-[11px] text-amber-100/70">
                        Novice → Master → Grandmaster
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-amber-100/65">
                      Face randomized masters in non-stop 1-round bouts. Your
                      remaining HP and Elemental Surge energy carry over between
                      bouts, restoring 25% Max HP on every victory.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={onStartMatch}
                    className="w-full py-2.5 px-6 text-sm font-bold tracking-wide text-[#0b0709] bg-gradient-to-r from-rose-400 via-orange-400 to-amber-400 rounded-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-rose-950/40 whitespace-nowrap shrink-0"
                  >
                    Begin Endless Survival
                  </button>
                </div>
              ) : (
                <div className="bg-[#120b0f]/82 border border-amber-100/12 rounded-xl p-3.5 backdrop-blur-md flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold tracking-wider uppercase text-amber-200/80">
                      {isTraining ? 'Training Dummy' : 'AI Opponent'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1 p-0.5 bg-black/50 rounded-lg border border-amber-100/10">
                      {(isTraining
                        ? ([
                            {id: 'fire', label: FIGHTER_SPECS.fire.name},
                            {id: 'earth', label: FIGHTER_SPECS.earth.name},
                            {id: 'water', label: FIGHTER_SPECS.water.name},
                            {id: 'wind', label: FIGHTER_SPECS.wind.name},
                          ] as const)
                        : ([
                            {id: 'fire', label: FIGHTER_SPECS.fire.name},
                            {id: 'earth', label: FIGHTER_SPECS.earth.name},
                            {id: 'water', label: FIGHTER_SPECS.water.name},
                            {id: 'wind', label: FIGHTER_SPECS.wind.name},
                            {id: 'random', label: 'Random'},
                          ] as const)
                      ).map((opt) => {
                        const active = isTraining
                          ? dummyStyle === opt.id
                          : opponentChoice === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              isTraining
                                ? onSelectDummyStyle(
                                    opt.id as PlayableElementStyle,
                                  )
                                : onSelectOpponent(opt.id)
                            }
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                                : 'text-amber-100/60 hover:text-amber-100 border border-transparent'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {isTraining && (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-medium text-amber-100/65">
                          Dummy Aura
                        </span>
                        <div className="flex flex-wrap items-center gap-1 p-0.5 bg-black/50 rounded-lg border border-amber-100/10">
                          {enchantments.map((enchId) => {
                            const spec = ENCHANTMENT_SPECS[enchId];
                            const accent = ENCHANTMENT_ACCENTS[enchId];
                            const active = dummyEnchantment === enchId;
                            return (
                              <button
                                key={enchId}
                                type="button"
                                onClick={() => onSelectDummyEnchantment(enchId)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                  active
                                    ? 'bg-white/10 text-amber-50 border border-amber-300/35'
                                    : 'text-amber-100/60 hover:text-amber-100 border border-transparent'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rotate-45 shrink-0 ${accent.dot}`}
                                />
                                <span>{spec.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-medium text-amber-100/65">
                          Dummy Perks (2)
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          {MARTIAL_PERK_LIST.map((perkId) => {
                            const perk = MARTIAL_PERK_SPECS[perkId];
                            const active = dummyPerks.includes(perkId);
                            return (
                              <button
                                key={perkId}
                                type="button"
                                onClick={() =>
                                  onChangeDummyPerks(
                                    togglePerkSlot(dummyPerks, perkId),
                                  )
                                }
                                title={perk.summary}
                                className={`px-2 py-0.5 text-[10px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                  active
                                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                                    : 'bg-black/45 text-amber-100/55 border-amber-100/10 hover:text-amber-100'
                                }`}
                              >
                                {perk.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {!isTraining && (
                    <div className="flex flex-col gap-1.5 pt-0.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-medium text-amber-100/70">
                          AI Difficulty
                        </span>
                        <div className="flex flex-wrap items-center gap-1 p-0.5 bg-black/50 rounded-lg border border-amber-100/10">
                          {AI_DIFFICULTY_OPTIONS.map((opt) => {
                            const active = aiDifficultyLevel === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => onSelectAiDifficultyLevel(opt.id)}
                                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                  active
                                    ? opt.id === 'grandmaster'
                                      ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/45'
                                      : opt.id === 'novice'
                                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                                        : 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                                    : 'text-amber-100/60 hover:text-amber-100 border border-transparent'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-medium text-amber-100/70">
                          Round Format
                        </span>
                        <div className="flex flex-wrap items-center gap-1 p-0.5 bg-black/50 rounded-lg border border-amber-100/10">
                          {ROUND_FORMAT_OPTIONS.map((opt) => {
                            const active = roundFormat === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => onSelectRoundFormat(opt.id)}
                                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                  active
                                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                                    : 'text-amber-100/60 hover:text-amber-100 border border-transparent'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Opponent / Dummy Card with Active Enchantment */}
                  <div className="relative rounded-lg bg-black/50 border border-amber-100/12 px-3.5 py-2 flex flex-col gap-1 overflow-hidden">
                    <span
                      className={`absolute inset-y-0 left-0 w-[3px] ${aiEnchantAccent.topBar}`}
                    />
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-xs font-semibold text-amber-50">
                        {aiFighterSpec ? (
                          <>
                            <span className="uppercase tracking-wide font-bold">
                              {aiFighterSpec.name}
                            </span>
                            <span className="text-amber-200/75 font-normal">
                              {`, ${aiFighterSpec.characterTitle} · ${aiFighterSpec.weaponName}`}
                            </span>
                          </>
                        ) : (
                          'Random Challenger'
                        )}
                      </div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                        <span
                          className={`w-2 h-2 rotate-45 shrink-0 ${aiEnchantAccent.dot}`}
                        />
                        <span className={aiEnchantAccent.title}>
                          {aiEnchantSpec.name}
                        </span>
                        <span
                          className={`text-[11px] font-normal ${aiEnchantAccent.aura}`}
                        >
                          ({aiEnchantSpec.auraLabel})
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] leading-snug text-amber-100/65">
                      {aiEnchantSpec.summary}
                    </p>
                    {!isTraining && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-amber-100/60">
                        <span className="uppercase tracking-wider font-semibold text-amber-200/70">
                          Perks:
                        </span>
                        {aiPerks.map((perkId) => (
                          <span
                            key={perkId}
                            className="px-1.5 py-0.5 rounded bg-black/55 border border-amber-100/15 text-amber-100/80"
                          >
                            {MARTIAL_PERK_SPECS[perkId].name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={onStartMatch}
                    className="w-full py-2.5 px-6 text-sm font-bold tracking-wide text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-orange-950/50 whitespace-nowrap shrink-0"
                  >
                    {isTraining ? 'Enter Training Dojo' : 'Start Match'}
                  </button>
                </div>
              )}
            </div>

            {/* Equipable Martial Arts Skill Perks (Select 2) */}
            <div className="w-full bg-[#120b0f]/82 border border-amber-100/12 rounded-xl p-3.5 backdrop-blur-md flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold tracking-wider uppercase text-amber-200/80">
                    Martial Arts Skill Perks
                  </span>
                  <span className="text-[11px] text-amber-100/55">
                    Pick 2 Passive Loadout Perks for {FIGHTER_SPECS[selectedStyle].name}
                  </span>
                </div>
                <span className="text-[11px] font-mono-tabular font-semibold text-amber-300">
                  2 / 2 Equipped
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {MARTIAL_PERK_LIST.map((perkId) => {
                  const perk = MARTIAL_PERK_SPECS[perkId];
                  const slotIdx = p1Perks.indexOf(perkId);
                  const active = slotIdx !== -1;
                  return (
                    <button
                      key={perkId}
                      type="button"
                      onClick={() =>
                        onChangeP1Perks(togglePerkSlot(p1Perks, perkId))
                      }
                      className={`relative rounded-lg px-3 py-2.5 border text-left transition-all cursor-pointer flex flex-col gap-1 overflow-hidden ${
                        active
                          ? 'bg-[#1a120d]/92 border-amber-400/75 shadow-[0_0_18px_rgba(245,158,11,0.18)]'
                          : 'bg-black/45 border-amber-100/12 hover:border-amber-100/30 hover:bg-black/60'
                      }`}
                    >
                      <span
                        className={`absolute inset-x-0 top-0 h-[2px] ${
                          active ? 'opacity-100' : 'opacity-35'
                        }`}
                        style={{backgroundColor: perk.accent}}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{backgroundColor: perk.accent}}
                          />
                          <span
                            className={`text-xs font-bold truncate ${
                              active ? 'text-amber-100' : 'text-amber-50/85'
                            }`}
                          >
                            {perk.name}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                            active
                              ? 'bg-amber-400/20 text-amber-200 border border-amber-300/40'
                              : 'text-amber-100/50 bg-black/40 border border-amber-100/10'
                          }`}
                        >
                          {active ? `SLOT ${slotIdx + 1}` : perk.tag}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-amber-100/68">
                        {perk.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Dynamic Elemental Stage Selector (Versus AI, Local 2-Player, Dojo Training) */}
        {!isArcade && (
          <div className="w-full bg-[#120b0f]/82 border border-amber-100/12 rounded-xl p-3.5 backdrop-blur-md flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold tracking-wider uppercase text-amber-200/80">
                  Arena Stage
                </span>
                <span className="text-[11px] text-amber-100/55">
                  {arenaSelection === 'random'
                    ? 'Random Unlocked Arena'
                    : ARENA_SPECS[arenaSelection].name}
                </span>
              </div>
              {isLocalPvP && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1 p-0.5 bg-black/50 rounded-lg border border-amber-100/12">
                    {ROUND_FORMAT_OPTIONS.map((opt) => {
                      const active = roundFormat === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSelectRoundFormat(opt.id)}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                              : 'text-amber-100/60 hover:text-amber-100 border border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={onStartMatch}
                    className="inline-flex items-center gap-2 py-2 px-6 text-sm font-bold tracking-wide text-[#0b0709] bg-gradient-to-r from-amber-400 via-orange-400 to-cyan-400 rounded-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-orange-950/40 whitespace-nowrap shrink-0"
                  >
                    <Swords className="w-4 h-4" />
                    <span>Start 2-Player Match</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {arenaChoices.map((stageId) => {
                const spec = ARENA_SPECS[stageId];
                const isVoid = stageId === 'void_eclipse';
                const locked = isVoid && !voidUnlocked;
                const active = arenaSelection === stageId;

                return (
                  <button
                    key={stageId}
                    type="button"
                    disabled={locked}
                    onClick={() => !locked && onSelectArena(stageId)}
                    title={
                      locked
                        ? 'Defeat Kage in Arcade Gauntlet Stage 5 to unlock'
                        : spec.subtitle
                    }
                    className={`rounded-lg p-2 border text-left transition-all flex flex-col gap-1.5 ${
                      locked
                        ? 'bg-black/40 border-fuchsia-300/10 opacity-60 cursor-not-allowed'
                        : active
                          ? isVoid
                            ? 'bg-[#1a0924]/90 border-fuchsia-400/80 shadow-[0_0_18px_rgba(192,38,211,0.28)] cursor-pointer'
                            : 'bg-[#1a100c]/90 border-amber-400/80 shadow-[0_0_16px_rgba(245,158,11,0.22)] cursor-pointer'
                          : 'bg-black/45 border-amber-100/12 hover:border-amber-100/30 hover:bg-black/60 cursor-pointer'
                    }`}
                  >
                    <ArenaPreviewThumb arenaId={stageId} locked={locked} />
                    <div className="min-w-0">
                      <div
                        className={`text-[11px] font-bold truncate ${
                          locked
                            ? 'text-fuchsia-200/70'
                            : active
                              ? isVoid
                                ? 'text-fuchsia-200'
                                : 'text-amber-300'
                              : 'text-amber-50/90'
                        }`}
                      >
                        {spec.name}
                      </div>
                      <div className="text-[10px] text-amber-100/55 truncate">
                        {locked ? 'Defeat Kage to Unlock' : spec.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Random Stage Option */}
              <button
                type="button"
                onClick={() => onSelectArena('random')}
                className={`rounded-lg p-2 border text-left transition-all flex flex-col gap-1.5 cursor-pointer ${
                  arenaSelection === 'random'
                    ? 'bg-[#1a100c]/90 border-amber-400/80 shadow-[0_0_16px_rgba(245,158,11,0.22)]'
                    : 'bg-black/45 border-amber-100/12 hover:border-amber-100/30 hover:bg-black/60'
                }`}
              >
                <div className="w-full h-12 rounded bg-gradient-to-br from-[#2d121c] via-[#131f2e] to-[#261036] border border-amber-200/15 flex items-center justify-center">
                  <Shuffle className="w-5 h-5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-[11px] font-bold truncate ${
                      arenaSelection === 'random'
                        ? 'text-amber-300'
                        : 'text-amber-50/90'
                    }`}
                  >
                    Random Arena
                  </div>
                  <div className="text-[10px] text-amber-100/55 truncate">
                    Any unlocked stage
                  </div>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Controls Legend (Side-by-side P1 vs P2 in Local 2P, or Single-Player Legend) */}
        {isLocalPvP ? (
          <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-[#100a0d]/82 border border-amber-400/20 rounded-xl px-4 py-2.5 backdrop-blur-md">
              <div className="text-[10px] font-bold tracking-wider uppercase text-amber-300 mb-1.5">
                Player 1 Controls (Left Fighter)
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
                {buildLegendControls(keybinds.p1, true).map((item) => (
                  <div key={item.action} className="flex flex-col gap-0.5">
                    <kbd className="inline-block w-fit px-1.5 py-0.5 text-[10px] font-mono-tabular font-semibold text-amber-200 bg-black/65 border border-amber-200/20 rounded">
                      {item.keys}
                    </kbd>
                    <span className="text-[10px] text-amber-100/70 leading-tight">
                      {item.action}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#100a0d]/82 border border-cyan-400/20 rounded-xl px-4 py-2.5 backdrop-blur-md">
              <div className="text-[10px] font-bold tracking-wider uppercase text-cyan-300 mb-1.5">
                Player 2 Controls (Right Fighter)
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
                {buildLegendControls(keybinds.p2, true).map((item) => (
                  <div key={item.action} className="flex flex-col gap-0.5">
                    <kbd className="inline-block w-fit px-1.5 py-0.5 text-[10px] font-mono-tabular font-semibold text-cyan-200 bg-black/65 border border-cyan-300/20 rounded">
                      {item.keys}
                    </kbd>
                    <span className="text-[10px] text-amber-100/70 leading-tight">
                      {item.action}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full bg-[#100a0d]/80 border border-amber-100/10 rounded-xl px-5 py-2.5 backdrop-blur-md">
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-3">
              {buildLegendControls(keybinds.single, false).map((item) => (
                <div key={item.action} className="flex flex-col gap-0.5">
                  <kbd className="inline-block w-fit px-2 py-0.5 text-[11px] font-mono-tabular font-semibold text-amber-200 bg-black/60 border border-amber-200/20 rounded">
                    {item.keys}
                  </kbd>
                  <span className="text-[11px] text-amber-100/70 leading-snug">
                    {item.action}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <div className="h-1.5 shrink-0" />

      {recordsOpen && (
        <BattleRecordsModal
          stats={stats}
          onResetStats={onResetStats}
          onClose={() => setRecordsOpen(false)}
        />
      )}

      {movelistOpen && (
        <MovelistModal
          mode={mode}
          p1Style={selectedStyle}
          p2Style={
            isLocalPvP
              ? p2Style
              : isTraining
                ? dummyStyle
                : opponentChoice === 'random'
                  ? 'water'
                  : opponentChoice
          }
          initialTab={selectedStyle}
          keybinds={keybinds}
          onClose={() => setMovelistOpen(false)}
        />
      )}

      {keybindsOpen && (
        <KeybindModal
          keybinds={keybinds}
          mode={mode}
          onUpdateKeybinds={onUpdateKeybinds}
          onClose={() => setKeybindsOpen(false)}
        />
      )}
    </div>
  );
}
