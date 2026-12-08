import {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Crown,
  Keyboard,
  Lock,
  Shuffle,
  SlidersHorizontal,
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
  BASE_ARENA_IDS,
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
  MARTIAL_PERK_LIST,
  MARTIAL_PERK_SPECS,
  PLAYABLE_STYLES,
  ROUND_FORMAT_OPTIONS,
} from '../game/constants';
import {getFighterComboSkillList} from '../game/skills';
import {
  formatKeyCode,
  hasModeKeybindConflicts,
  KeybindConfig,
  KeybindMap,
  KeybindProfileId,
} from '../game/keybinds';
import {
  drawBackdrop,
  renderArenaThumbnail,
  renderFighterPreview,
} from '../game/renderer';
import {SavedReplay} from '../game/replay';
import {sound} from '../game/sound';
import {TournamentRoundFormat} from '../game/tournament';
import {
  EquippedCosmeticsMap,
  getFighterCosmetics,
  HEADGEAR_SPECS,
  isHeadgearUnlocked,
  isTrailStyleUnlocked,
  isWeaponStyleUnlocked,
  TRAIL_STYLE_SPECS,
  WEAPON_SILHOUETTE_SPECS,
} from '../game/cosmetics';
import {useDevUnlockAll} from '../game/devMode';
import {
  FighterLoadoutPreset,
  FighterPresetStore,
  loadFighterPresetStore,
  LoadoutSlotIndex,
  saveFighterPresetStore,
} from '../game/qolSettings';
import {
  getMasteryRankInfo,
  MasteryAndBountiesState,
} from '../game/mastery';
import {
  hasClearedRaidBoss,
  RAID_BOSS_LIST,
  RAID_BOSS_SPECS,
  RAID_DIFFICULTY_META,
  RaidClearsMap,
} from '../game/raid';
import {
  computeTeamResonanceIds,
  ELEMENTAL_RESONANCES,
} from '../game/resonance';
import {
  countTotalTrialStars,
  TrialProgressMap,
} from '../game/trials';
import {
  AIDifficultyLevel,
  ArenaSelection,
  ArenaStageId,
  ComboHudMode,
  CrewSubMode,
  FighterCosmetics,
  MartialPerkId,
  MatchMode,
  PlayableElementStyle,
  PlayerStats,
  RaidBossId,
  RaidDifficulty,
  RoundFormat,
  WeaponEnchantment,
} from '../game/types';
import {SettingsModal} from './SettingsModal';
import {TouchLayoutConfig, TouchUiPreference} from './TouchControls';
import {TouchControlsOverview, useTouchControlUi} from './TouchInputBadges';

export type OpponentChoice = 'random' | PlayableElementStyle;

type LoadoutDrawerTab = 'loadout' | 'arena' | 'controls';

interface FighterSelectProps {
  mode: MatchMode;
  onBackToTitle: () => void;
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
  ai1DifficultyLevel: AIDifficultyLevel;
  onSelectAi1DifficultyLevel: (level: AIDifficultyLevel) => void;
  ai2DifficultyLevel: AIDifficultyLevel;
  onSelectAi2DifficultyLevel: (level: AIDifficultyLevel) => void;
  stats: PlayerStats;
  onResetStats: () => void;
  keybinds: KeybindConfig;
  onUpdateKeybinds: (next: KeybindConfig) => void;
  sfxVolume: number;
  onChangeSfxVolume: (nextVolume: number) => void;
  musicVolume: number;
  onChangeMusicVolume: (nextVolume: number) => void;
  muted: boolean;
  onToggleMute: () => void;
  touchUiMode: TouchUiPreference;
  onChangeTouchUiMode: (next: TouchUiPreference) => void;
  touchLayout?: TouchLayoutConfig;
  onChangeTouchLayout?: (next: TouchLayoutConfig) => void;
  comboHudMode: ComboHudMode;
  onChangeComboHudMode: (next: ComboHudMode) => void;
  showAiInputDisplay: boolean;
  onChangeShowAiInputDisplay: (enabled: boolean) => void;
  showFpsCounter: boolean;
  onChangeShowFpsCounter: (enabled: boolean) => void;
  replays: SavedReplay[];
  onWatchReplay: (replay: SavedReplay) => void;
  onDeleteReplay: (id: string) => void;
  onImportReplay?: (replay: SavedReplay) => void;
  onStartMatch: () => void;
  tournamentSetup?: boolean;
  tournamentRoundFormat?: TournamentRoundFormat;
  onSelectTournamentRoundFormat?: (format: TournamentRoundFormat) => void;
  equippedCosmetics?: EquippedCosmeticsMap;
  onChangeFighterCosmetics?: (
    style: PlayableElementStyle,
    next: FighterCosmetics,
  ) => void;
  trialProgress?: TrialProgressMap;
  crewMode?: boolean;
  crewSubMode?: CrewSubMode;
  onChangeCrewSubMode?: (sub: CrewSubMode) => void;
  p1Crew?: PlayableElementStyle[];
  onChangeP1Crew?: (crew: PlayableElementStyle[]) => void;
  p2Crew?: PlayableElementStyle[];
  onChangeP2Crew?: (crew: PlayableElementStyle[]) => void;
  stageHazardsEnabled?: boolean;
  onChangeStageHazardsEnabled?: (enabled: boolean) => void;
  raidBossId?: RaidBossId;
  onChangeRaidBossId?: (bossId: RaidBossId) => void;
  raidDifficulty?: RaidDifficulty;
  onChangeRaidDifficulty?: (diff: RaidDifficulty) => void;
  raidClears?: RaidClearsMap;
  masteryState?: MasteryAndBountiesState;
  onClaimBounty?: (bountyId: string) => void;
  onRefreshBounties?: () => void;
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
  cosmetics,
}: {
  style: PlayableElementStyle;
  compact?: boolean;
  cosmetics?: FighterCosmetics;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const headgear = cosmetics?.headgear ?? 'none';
  const trailStyle = cosmetics?.trailStyle ?? 'default';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const frame = (now: number) => {
      syncCanvasDpr(canvas, ctx, 180, 144, 1.5);
      const elapsed = Math.max(0, (now - start) / 1000);
      renderFighterPreview(ctx, style, elapsed, 180, 144, 'idle', {
        headgear,
        trailStyle,
      });
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [style, headgear, trailStyle]);

  return (
    <canvas
      ref={canvasRef}
      width={180}
      height={144}
      className={
        compact
          ? 'w-[70px] h-[56px] shrink-0 mx-auto'
          : 'w-[92px] h-[74px] shrink-0 mx-auto'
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
    syncCanvasDpr(canvas, ctx, 192, 108, 1.5);
    renderArenaThumbnail(ctx, arenaId, 192, 108, 2.3);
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

function buildControlsSummary(map: KeybindMap) {
  const left = formatKeyCode(map.left);
  const right = formatKeyCode(map.right);
  const up = formatKeyCode(map.up);
  const down = formatKeyCode(map.down);
  const light = formatKeyCode(map.light);
  const heavy = formatKeyCode(map.heavy);
  const kick = formatKeyCode(map.kick);
  const grapple = formatKeyCode(map.grapple);
  const skill1 = formatKeyCode(map.skill1);
  const skill2 = formatKeyCode(map.skill2);
  const skill3 = formatKeyCode(map.skill3);
  const surge = formatKeyCode(map.surge);

  return [
    {keys: `${left} / ${right}`, action: 'Walk · Block (Away)'},
    {keys: `2× ${left} / ${right}`, action: 'Shadow-Step Dodge'},
    {keys: `${up} / ${down}`, action: 'Jump · Crouch'},
    {keys: `${light} (×3)`, action: '3-Tap Auto-Combo'},
    {keys: heavy, action: 'Heavy (↓ Low Sweep)'},
    {keys: kick, action: 'Kick (↓ Low Sweep)'},
    {keys: grapple, action: 'Close Throw / Tech'},
    {keys: `${skill1} / ${skill2} / ${skill3}`, action: 'Skills 1·2·3 (5/7/9s)'},
    {keys: surge, action: 'Elemental Surge (100%)'},
  ];
}

const STYLE_ACCENTS: Record<
  PlayableElementStyle,
  {
    selectedCard: string;
    label: string;
    titleGlow: string;
    glowBar: string;
  }
> = {
  fire: {
    selectedCard:
      'bg-[#1b0d10]/92 border-orange-500/85 shadow-[0_0_22px_rgba(255,90,31,0.25)]',
    label: 'text-orange-300',
    titleGlow: 'text-orange-300',
    glowBar: 'bg-orange-500',
  },
  earth: {
    selectedCard:
      'bg-[#18120b]/92 border-amber-400/85 shadow-[0_0_22px_rgba(245,158,11,0.24)]',
    label: 'text-amber-300',
    titleGlow: 'text-amber-300',
    glowBar: 'bg-amber-400',
  },
  water: {
    selectedCard:
      'bg-[#0a141b]/92 border-cyan-400/85 shadow-[0_0_22px_rgba(6,182,212,0.24)]',
    label: 'text-cyan-300',
    titleGlow: 'text-cyan-300',
    glowBar: 'bg-cyan-400',
  },
  wind: {
    selectedCard:
      'bg-[#0b1713]/92 border-emerald-400/85 shadow-[0_0_22px_rgba(52,211,153,0.24)]',
    label: 'text-emerald-300',
    titleGlow: 'text-emerald-300',
    glowBar: 'bg-emerald-400',
  },
  lightning: {
    selectedCard:
      'bg-[#0d0f20]/92 border-indigo-400/85 shadow-[0_0_22px_rgba(99,102,241,0.28)]',
    label: 'text-indigo-300',
    titleGlow: 'text-indigo-300',
    glowBar: 'bg-indigo-400',
  },
  ice: {
    selectedCard:
      'bg-[#09141d]/92 border-sky-300/85 shadow-[0_0_22px_rgba(56,189,248,0.26)]',
    label: 'text-sky-300',
    titleGlow: 'text-sky-300',
    glowBar: 'bg-sky-400',
  },
  light: {
    selectedCard:
      'bg-[#191509]/92 border-yellow-300/85 shadow-[0_0_22px_rgba(234,179,8,0.26)]',
    label: 'text-yellow-300',
    titleGlow: 'text-yellow-300',
    glowBar: 'bg-yellow-400',
  },
  void: {
    selectedCard:
      'bg-[#16081d]/92 border-fuchsia-400/85 shadow-[0_0_22px_rgba(192,38,211,0.3)]',
    label: 'text-fuchsia-300',
    titleGlow: 'text-fuchsia-300',
    glowBar: 'bg-fuchsia-500',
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
      'bg-[#1d0b0f]/92 border-red-500/80 shadow-[0_0_18px_rgba(239,68,68,0.22)]',
    topBar: 'bg-red-500',
    title: 'text-red-200',
    aura: 'text-red-300/90',
    dot: 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)]',
  },
  overcharge: {
    selectedCard:
      'bg-[#19150a]/92 border-yellow-400/80 shadow-[0_0_18px_rgba(250,204,21,0.2)]',
    topBar: 'bg-yellow-400',
    title: 'text-yellow-200',
    aura: 'text-yellow-300/90',
    dot: 'bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.9)]',
  },
  iron_will: {
    selectedCard:
      'bg-[#11161f]/92 border-slate-300/80 shadow-[0_0_18px_rgba(203,213,225,0.2)]',
    topBar: 'bg-slate-200',
    title: 'text-slate-100',
    aura: 'text-slate-300/90',
    dot: 'bg-slate-200 shadow-[0_0_8px_rgba(226,232,240,0.85)]',
  },
};

const MODE_META: Record<
  MatchMode,
  {
    title: string;
    ctaGlow: string;
  }
> = {
  versus: {
    title: 'Versus AI',
    ctaGlow:
      'from-amber-400 to-orange-500 shadow-[0_0_30px_rgba(245,158,11,0.32)]',
  },
  local_pvp: {
    title: 'Local 2-Player',
    ctaGlow:
      'from-amber-400 via-orange-400 to-cyan-400 shadow-[0_0_30px_rgba(6,182,212,0.28)]',
  },
  ai_vs_ai: {
    title: 'AI vs. AI Spectator',
    ctaGlow:
      'from-violet-400 via-fuchsia-400 to-amber-300 shadow-[0_0_30px_rgba(139,92,246,0.34)]',
  },
  arcade: {
    title: 'Arcade Gauntlet',
    ctaGlow:
      'from-amber-400 via-orange-400 to-fuchsia-400 shadow-[0_0_30px_rgba(192,38,211,0.32)]',
  },
  survival: {
    title: 'Endless Survival',
    ctaGlow:
      'from-rose-400 via-orange-400 to-amber-400 shadow-[0_0_30px_rgba(244,63,94,0.32)]',
  },
  eclipse_raid: {
    title: 'Eclipse Raid',
    ctaGlow:
      'from-orange-400 via-amber-400 to-fuchsia-400 shadow-[0_0_32px_rgba(249,115,22,0.38)]',
  },
  training: {
    title: 'Dojo Training',
    ctaGlow:
      'from-emerald-400 to-amber-400 shadow-[0_0_30px_rgba(52,211,153,0.28)]',
  },
};

export function FighterSelect({
  mode,
  onBackToTitle,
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
  ai1DifficultyLevel,
  onSelectAi1DifficultyLevel,
  ai2DifficultyLevel,
  onSelectAi2DifficultyLevel,
  stats,
  onResetStats,
  keybinds,
  onUpdateKeybinds,
  sfxVolume,
  onChangeSfxVolume,
  musicVolume,
  onChangeMusicVolume,
  muted,
  onToggleMute,
  touchUiMode,
  onChangeTouchUiMode,
  touchLayout,
  onChangeTouchLayout,
  comboHudMode,
  onChangeComboHudMode,
  showAiInputDisplay,
  onChangeShowAiInputDisplay,
  showFpsCounter,
  onChangeShowFpsCounter,
  replays,
  onWatchReplay,
  onDeleteReplay,
  onImportReplay,
  onStartMatch,
  tournamentSetup = false,
  tournamentRoundFormat = 3,
  onSelectTournamentRoundFormat,
  equippedCosmetics = {},
  onChangeFighterCosmetics,
  trialProgress = {},
  crewMode = false,
  crewSubMode = 'versus',
  onChangeCrewSubMode,
  p1Crew = ['fire', 'wind', 'water'],
  onChangeP1Crew,
  p2Crew = ['earth', 'lightning', 'ice'],
  onChangeP2Crew,
  stageHazardsEnabled = true,
  onChangeStageHazardsEnabled,
  raidBossId = 'magma_colossus',
  onChangeRaidBossId,
  raidDifficulty = 'normal',
  onChangeRaidDifficulty,
  raidClears,
  masteryState,
  onClaimBounty,
  onRefreshBounties,
}: FighterSelectProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeTab, setActiveTab] = useState<LoadoutDrawerTab>('loadout');
  const [loadoutOwner, setLoadoutOwner] = useState<'p1' | 'p2'>('p1');
  const [crewDraftTarget, setCrewDraftTarget] = useState<{
    side: 'p1' | 'p2';
    slot: number;
  }>({side: 'p1', slot: 0});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsProfile, setSettingsProfile] =
    useState<KeybindProfileId>('single');
  const isTouchUi = useTouchControlUi(touchUiMode);
  const totalTrialStars = countTotalTrialStars(trialProgress);

  const isTraining = mode === 'training';
  const isArcade = mode === 'arcade';
  const isLocalPvP = mode === 'local_pvp';
  const isAiVsAi = mode === 'ai_vs_ai';
  const isDualRoster = !crewMode && (isLocalPvP || isAiVsAi);
  const isSurvival = mode === 'survival';
  const isRaid = mode === 'eclipse_raid';
  const isVersus = mode === 'versus';
  const [devUnlockAll] = useDevUnlockAll();
  const voidUnlocked = stats.arcadeClears.length > 0 || devUnlockAll;
  const [presetStore, setPresetStore] = useState<FighterPresetStore>(() =>
    loadFighterPresetStore(),
  );
  const [randomFlashMsg, setRandomFlashMsg] = useState<string | null>(null);
  const suppressPresetAutoSaveRef = useRef(false);
  const activeDifficultySpec =
    AI_DIFFICULTY_OPTIONS.find((opt) => opt.id === aiDifficultyLevel) ??
    AI_DIFFICULTY_OPTIONS[1];
  const ai1DifficultySpec =
    AI_DIFFICULTY_OPTIONS.find((opt) => opt.id === ai1DifficultyLevel) ??
    AI_DIFFICULTY_OPTIONS[1];
  const ai2DifficultySpec =
    AI_DIFFICULTY_OPTIONS.find((opt) => opt.id === ai2DifficultyLevel) ??
    AI_DIFFICULTY_OPTIONS[1];

  const backdropTheme: ArenaStageId = isRaid
    ? RAID_BOSS_SPECS[raidBossId].arena
    : isArcade
      ? 'sunset'
      : arenaSelection === 'random'
        ? 'sunset'
        : arenaSelection === 'void_eclipse' && !voidUnlocked
          ? 'sunset'
          : arenaSelection;

  useEffect(() => {
    setLoadoutOwner('p1');
  }, [mode]);

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();
    const renderBg = (now: number) => {
      syncCanvasDpr(canvas, ctx, ARENA_WIDTH, ARENA_HEIGHT, 1.5);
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
  const arenaChoices: ArenaStageId[] = [...BASE_ARENA_IDS, 'void_eclipse'];

  const modeSubtitle = tournamentSetup
    ? `${activeDifficultySpec.label} AI · Best of ${tournamentRoundFormat} · 8-Fighter Elimination`
    : isArcade
      ? `${activeDifficultySpec.label} AI · Best of 3 · 5-Stage Gauntlet`
      : isSurvival
        ? `1-Round Bouts · +25% HP/Win · Best Streak: ${stats.bestSurvivalStreak}`
        : isTraining
          ? 'Unlimited Time · Live Hitboxes & Dummy Controls'
          : isLocalPvP
            ? `Best of ${roundFormat} ${roundFormat === 1 ? 'Round' : 'Rounds'} · Shared Keyboard`
            : isAiVsAi
              ? `${ai1DifficultySpec.label} AI vs. ${ai2DifficultySpec.label} AI · Best of ${roundFormat} · Live Input Taps`
              : `${activeDifficultySpec.label} AI · Best of ${roundFormat} ${roundFormat === 1 ? 'Round' : 'Rounds'}`;

  const editingP2OrDummy = (isDualRoster || isTraining) && loadoutOwner === 'p2';
  const activeEnchantment = editingP2OrDummy
    ? isDualRoster
      ? p2Enchantment
      : dummyEnchantment
    : selectedEnchantment;
  const onChangeActiveEnchantment = editingP2OrDummy
    ? isDualRoster
      ? onSelectP2Enchantment
      : onSelectDummyEnchantment
    : onSelectEnchantment;
  const activePerks = editingP2OrDummy
    ? isDualRoster
      ? p2Perks
      : dummyPerks
    : p1Perks;
  const onChangeActivePerks = editingP2OrDummy
    ? isDualRoster
      ? onChangeP2Perks
      : onChangeDummyPerks
    : onChangeP1Perks;
  const activeOwnerStyle = editingP2OrDummy
    ? isDualRoster
      ? p2Style
      : dummyStyle
    : selectedStyle;

  const p1Spec = FIGHTER_SPECS[selectedStyle];
  const p1Skills = getFighterComboSkillList(selectedStyle);

  const openKeybindsEditor = (profile: KeybindProfileId) => {
    setSettingsProfile(profile);
    setSettingsOpen(true);
  };

  const pickRandomUnlocked = (): PlayableElementStyle => {
    const pool = voidUnlocked
      ? PLAYABLE_STYLES
      : PLAYABLE_STYLES.filter((s) => s !== 'void');
    return pool[Math.floor(Math.random() * pool.length)] ?? 'fire';
  };

  const activePresetSlot: LoadoutSlotIndex =
    presetStore.activeSlotByFighter[activeOwnerStyle] ?? 0;
  const activeFighterSlots = presetStore.slotsByFighter[activeOwnerStyle] ?? [
    null,
    null,
    null,
  ];

  // Auto-save active loadout changes into the selected fighter's active slot (Slot 1 / 2 / 3)
  useEffect(() => {
    if (suppressPresetAutoSaveRef.current) {
      suppressPresetAutoSaveRef.current = false;
      return;
    }
    const cos = getFighterCosmetics(
      equippedCosmetics,
      activeOwnerStyle,
      stats,
      totalTrialStars,
      isTraining,
      raidClears,
      masteryState,
    );
    const nextPreset: FighterLoadoutPreset = {
      enchantment: activeEnchantment,
      perks: [activePerks[0], activePerks[1]],
      cosmetics: {
        headgear: cos.headgear,
        trailStyle: cos.trailStyle,
        weaponStyle: cos.weaponStyle,
      },
    };
    setPresetStore((prev) => {
      const slotIdx: LoadoutSlotIndex =
        prev.activeSlotByFighter[activeOwnerStyle] ?? 0;
      const curArr: [
        FighterLoadoutPreset | null,
        FighterLoadoutPreset | null,
        FighterLoadoutPreset | null,
      ] = [...(prev.slotsByFighter[activeOwnerStyle] ?? [null, null, null])] as [
        FighterLoadoutPreset | null,
        FighterLoadoutPreset | null,
        FighterLoadoutPreset | null,
      ];
      const existing = curArr[slotIdx];
      if (
        existing &&
        existing.enchantment === nextPreset.enchantment &&
        existing.perks[0] === nextPreset.perks[0] &&
        existing.perks[1] === nextPreset.perks[1] &&
        existing.cosmetics.headgear === nextPreset.cosmetics.headgear &&
        existing.cosmetics.trailStyle === nextPreset.cosmetics.trailStyle &&
        existing.cosmetics.weaponStyle === nextPreset.cosmetics.weaponStyle
      ) {
        return prev;
      }
      curArr[slotIdx] = nextPreset;
      const updated: FighterPresetStore = {
        activeSlotByFighter: {
          ...prev.activeSlotByFighter,
          [activeOwnerStyle]: slotIdx,
        },
        slotsByFighter: {
          ...prev.slotsByFighter,
          [activeOwnerStyle]: curArr,
        },
      };
      saveFighterPresetStore(updated);
      return updated;
    });
  }, [
    activeEnchantment,
    activeOwnerStyle,
    activePerks,
    equippedCosmetics,
    isTraining,
    masteryState,
    raidClears,
    stats,
    totalTrialStars,
  ]);

  const handleSelectPresetSlot = (slotIdx: LoadoutSlotIndex) => {
    sound.unlock();
    const curArr = presetStore.slotsByFighter[activeOwnerStyle] ?? [
      null,
      null,
      null,
    ];
    const saved = curArr[slotIdx];
    const nextStore: FighterPresetStore = {
      activeSlotByFighter: {
        ...presetStore.activeSlotByFighter,
        [activeOwnerStyle]: slotIdx,
      },
      slotsByFighter: {...presetStore.slotsByFighter},
    };
    if (saved) {
      suppressPresetAutoSaveRef.current = true;
      onChangeActiveEnchantment(saved.enchantment);
      onChangeActivePerks([saved.perks[0], saved.perks[1]]);
      if (onChangeFighterCosmetics) {
        onChangeFighterCosmetics(activeOwnerStyle, saved.cosmetics);
      }
    } else {
      const cos = getFighterCosmetics(
        equippedCosmetics,
        activeOwnerStyle,
        stats,
        totalTrialStars,
        isTraining,
        raidClears,
        masteryState,
      );
      const snapshot: [
        FighterLoadoutPreset | null,
        FighterLoadoutPreset | null,
        FighterLoadoutPreset | null,
      ] = [...curArr] as [
        FighterLoadoutPreset | null,
        FighterLoadoutPreset | null,
        FighterLoadoutPreset | null,
      ];
      snapshot[slotIdx] = {
        enchantment: activeEnchantment,
        perks: [activePerks[0], activePerks[1]],
        cosmetics: cos,
      };
      nextStore.slotsByFighter[activeOwnerStyle] = snapshot;
    }
    setPresetStore(nextStore);
    saveFighterPresetStore(nextStore);
  };

  const handleRandomizeFighter = (
    onPick: (style: PlayableElementStyle) => void,
    isPrimaryStrip: boolean,
  ) => {
    sound.unlock();
    const picked = pickRandomUnlocked();
    onPick(picked);
    if (isPrimaryStrip) {
      const savedSlots = (
        presetStore.slotsByFighter[picked] ?? [null, null, null]
      ).filter((s): s is FighterLoadoutPreset => s !== null);
      if (savedSlots.length > 0) {
        const chosen =
          savedSlots[Math.floor(Math.random() * savedSlots.length)];
        suppressPresetAutoSaveRef.current = true;
        onSelectEnchantment(chosen.enchantment);
        onChangeP1Perks([chosen.perks[0], chosen.perks[1]]);
      } else {
        const randEnch =
          enchantments[Math.floor(Math.random() * enchantments.length)] ??
          'lifesteal';
        onSelectEnchantment(randEnch);
      }
    }
    setRandomFlashMsg(`Rolled ${FIGHTER_SPECS[picked].name}!`);
    window.setTimeout(() => setRandomFlashMsg(null), 1400);
  };

  const handleRandomizeStage = () => {
    sound.unlock();
    const pool: ArenaStageId[] = voidUnlocked
      ? [...BASE_ARENA_IDS, 'void_eclipse']
      : [...BASE_ARENA_IDS];
    const picked = pool[Math.floor(Math.random() * pool.length)] ?? 'sunset';
    onSelectArena(picked);
    setRandomFlashMsg(`Stage: ${ARENA_SPECS[picked].name}`);
    window.setTimeout(() => setRandomFlashMsg(null), 1400);
  };

  const renderFighterStrip = (
    title: string,
    activeStyle: PlayableElementStyle,
    onPick: (style: PlayableElementStyle) => void,
    tone: 'amber' | 'cyan' = 'amber',
    aiOptions?: {
      difficulty: AIDifficultyLevel;
      onSelectDifficulty: (level: AIDifficultyLevel) => void;
    },
  ) => (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`text-xs font-bold tracking-[0.14em] uppercase ${
              tone === 'cyan' ? 'text-cyan-300' : 'text-amber-200/85'
            }`}
          >
            {title}
          </span>
          <button
            type="button"
            onClick={() => handleRandomizeFighter(onPick, tone === 'amber' && !aiOptions)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/60 border text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
              aiOptions
                ? 'border-violet-300/35 text-violet-200 hover:bg-violet-950/60 hover:border-violet-300/65'
                : 'border-amber-300/40 text-amber-200 hover:bg-amber-950/50 hover:border-amber-300/75'
            }`}
            title={`Pick random unlocked fighter & loadout for ${title}`}
          >
            <Shuffle className="w-3 h-3" />
            <span>Random Fighter</span>
          </button>
          {randomFlashMsg && tone === 'amber' && (
            <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/60 text-[10px] font-extrabold uppercase tracking-wider text-amber-200 animate-pulse">
              {randomFlashMsg}
            </span>
          )}
        </div>
        <span className="text-xs text-amber-100/70 truncate">
          {FIGHTER_SPECS[activeStyle].name} ·{' '}
          {FIGHTER_SPECS[activeStyle].characterTitle} ·{' '}
          {FIGHTER_SPECS[activeStyle].weaponName}
        </span>
      </div>

      {aiOptions && (
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-black/55 border border-amber-100/12">
          {AI_DIFFICULTY_OPTIONS.map((opt) => {
            const active = aiOptions.difficulty === opt.id;
            return (
              <button
                key={opt.id}
                type="button" onClick={() => aiOptions.onSelectDifficulty(opt.id)}
                className={`min-h-[30px] px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? opt.id === 'grandmaster'
                      ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/50'
                      : opt.id === 'novice'
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                        : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                    : 'text-amber-100/60 hover:text-amber-50 border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      <div
        className={`fighter-roster-grid grid ${
          isDualRoster
            ? 'grid-cols-2 sm:grid-cols-4 gap-1.5'
            : 'grid-cols-2 sm:grid-cols-4 gap-2'
        }`}
      >
        {PLAYABLE_STYLES.map((style) => {
          const spec = FIGHTER_SPECS[style];
          const isKage = style === 'void';
          const locked = isKage && !voidUnlocked && !isTraining;
          const freeTrainingPreview = isKage && !voidUnlocked && isTraining;
          const selected = !locked && activeStyle === style;
          const accent = STYLE_ACCENTS[style];
          const hasGmCrown = stats.grandmasterArcadeClears.includes(style);
          const hasCrown = stats.arcadeClears.includes(style);

          return (
            <button
              key={style}
              type="button" disabled={locked}
              title={
                locked
                  ? 'Clear Arcade Gauntlet to Unlock Kage'
                  : `${spec.name} — ${spec.characterTitle}`
              }
              onClick={() => !locked && onPick(style)}
              className={`phone-fighter-tile group relative rounded-xl ${
                isDualRoster ? 'p-2' : 'p-2 sm:p-2.5'
              } border text-left transition-all overflow-hidden flex flex-col justify-between ${
                locked
                  ? 'bg-[#0e0812]/72 border-fuchsia-400/15 opacity-70 cursor-not-allowed'
                  : selected
                    ? `${accent.selectedCard} cursor-pointer`
                    : 'bg-[#120b0f]/78 border-amber-100/14 hover:border-amber-100/32 hover:bg-[#170f13]/88 cursor-pointer'
              }`}
            >
              <span
                className={`absolute inset-x-0 top-0 h-[2px] transition-opacity ${accent.glowBar} ${
                  locked
                    ? 'opacity-25'
                    : selected
                      ? 'opacity-100'
                      : 'opacity-40 group-hover:opacity-75'
                }`}
              />
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-fighter-name font-extrabold uppercase tracking-wider text-amber-50 whitespace-nowrap truncate">
                  {spec.name}
                </span>
                {locked ? (
                  <Lock className="w-3.5 h-3.5 text-fuchsia-300/80 shrink-0" />
                ) : (
                  (hasGmCrown || hasCrown) && (
                    <Crown
                      className={`w-3.5 h-3.5 shrink-0 ${
                        hasGmCrown
                          ? 'text-fuchsia-300 fill-fuchsia-400/40'
                          : 'text-amber-300 fill-amber-300/35'
                      }`}
                      aria-label={
                        hasGmCrown
                          ? 'Grandmaster Arcade Crown'
                          : 'Arcade Gauntlet Crown'
                      }
                    />
                  )
                )}
              </div>

              <div className={`phone-fighter-sub text-fighter-title font-semibold truncate ${accent.titleGlow}`}>
                {locked
                  ? 'Locked · Clear Arcade'
                  : freeTrainingPreview
                    ? 'Dojo Preview Unlocked'
                    : spec.characterTitle}
              </div>

              <div className={`relative my-0.5 ${locked ? 'brightness-40 saturate-50' : ''}`}>
                <SilhouettePortrait
                  style={style}
                  compact={isDualRoster}
                  cosmetics={getFighterCosmetics(
                    equippedCosmetics,
                    style,
                    stats,
                    totalTrialStars,
                    isTraining,
                    raidClears,
                    masteryState,
                  )}
                />
                {locked && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="px-1.5 py-0.5 rounded bg-black/80 border border-fuchsia-400/40 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-fuchsia-200 text-center leading-tight">
                      Clear Arcade Gauntlet to Unlock
                    </span>
                  </div>
                )}
              </div>

              <div className="phone-fighter-sub flex items-center justify-between gap-1 text-[10px] sm:text-[11px] text-amber-100/72">
                <span className="truncate">
                  {spec.title.replace(' Style', '')} · {spec.weaponName}
                </span>
                <span className="font-mono-tabular whitespace-nowrap shrink-0">
                  {spec.maxHp} HP
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="relative w-full screen-dvh flex flex-col overflow-hidden bg-[#09070a]">
      {/* Live Arena Backdrop */}
      <canvas
        ref={bgCanvasRef}
        width={ARENA_WIDTH}
        height={ARENA_HEIGHT}
        className="fixed inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#09070a]/80 via-[#09070a]/62 to-[#09070a]/92 pointer-events-none" />

      {/* Pinned Top Navigation Bar */}
      <header className="relative z-10 shrink-0 w-full bg-[#09080c]/92 border-b border-amber-100/12 safe-header">
        <div className="fighter-header-compact w-full max-w-5xl mx-auto px-4 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <button
            type="button" onClick={onBackToTitle}
            className="phone-primary-btn min-h-[36px] sm:min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-100 bg-[#0e1118]/90 border border-amber-200/24 rounded-xl hover:text-amber-50 hover:bg-black/75 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-amber-300" />
            <span>Back to Modes</span>
          </button>

          <div className="text-right min-w-0 flex-1">
            <div className="flex items-center justify-end gap-2">
              {devUnlockAll && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-amber-400/60 bg-amber-500/20 text-[9.5px] sm:text-[10px] font-extrabold uppercase tracking-wider text-amber-200 whitespace-nowrap shrink-0">
                  DEV UNLOCK ACTIVE
                </span>
              )}
              <h1 className="phone-screen-heading phone-wrap-text font-display text-mode-title font-extrabold tracking-wider uppercase text-amber-50 truncate">
                {tournamentSetup ? 'Player Tournament' : MODE_META[mode].title}
              </h1>
            </div>
            <p className="phone-wrap-text text-mode-sub text-amber-200/72 truncate">
              {modeSubtitle}
            </p>
          </div>
        </div>
      </header>

      {/* Scrollable Middle Region: Fighter Strip + Tabbed Loadout Drawer */}
      <main className="fighter-loadout-main relative z-10 flex-1 min-h-0 dojo-scroll-y">
        <div className="fighter-loadout-shell w-full max-w-5xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 pb-6 flex flex-col gap-3.5">
        {/* Top Fighter Strip (Left 45% in mobile landscape) */}
        <div className="fighter-loadout-left flex flex-col gap-2.5">
        {isLocalPvP ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {renderFighterStrip('PLAYER 1 (LEFT)', selectedStyle, onSelectStyle, 'amber')}
            {renderFighterStrip('PLAYER 2 (RIGHT)', p2Style, onSelectP2Style, 'cyan')}
          </div>
        ) : isAiVsAi ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {renderFighterStrip('CPU 1 (LEFT)', selectedStyle, onSelectStyle, 'amber', {
              difficulty: ai1DifficultyLevel,
              onSelectDifficulty: onSelectAi1DifficultyLevel,
            })}
            {renderFighterStrip('CPU 2 (RIGHT)', p2Style, onSelectP2Style, 'cyan', {
              difficulty: ai2DifficultyLevel,
              onSelectDifficulty: onSelectAi2DifficultyLevel,
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {crewMode && onChangeP1Crew && onChangeP2Crew ? (
              <>
                {/* 3v3 Crew Battle Sub-Mode & Squad Draft Slots */}
                <div className="bg-[#101418]/94 border border-teal-300/32 rounded-xl px-3.5 py-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-teal-200">
                        3v3 Crew Draft
                      </span>
                      <span className="text-[10.5px] text-amber-100/65">
                        Click a slot, then pick a fighter below
                      </span>
                    </div>
                    {onChangeCrewSubMode && (
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/55 border border-amber-100/14">
                        {(
                          [
                            {id: 'versus', label: 'Player vs AI'},
                            {id: 'local_pvp', label: 'Local 2P'},
                            {id: 'ai_vs_ai', label: 'AI vs AI'},
                          ] as Array<{id: CrewSubMode; label: string}>
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeCrewSubMode(opt.id)}
                            className={`min-h-[30px] px-2.5 py-1 rounded-md text-[10.5px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                              crewSubMode === opt.id
                                ? 'bg-teal-400 text-[#071012]'
                                : 'text-amber-100/70 hover:text-amber-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        {
                          side: 'p1' as const,
                          title:
                            crewSubMode === 'ai_vs_ai'
                              ? 'CPU 1 SQUAD'
                              : crewSubMode === 'local_pvp'
                                ? 'PLAYER 1 SQUAD'
                                : 'PLAYER 1 (YOU) SQUAD',
                          team: p1Crew,
                          onChange: onChangeP1Crew,
                          accent: 'border-amber-400/75 bg-amber-500/18 text-amber-100',
                        },
                        {
                          side: 'p2' as const,
                          title:
                            crewSubMode === 'local_pvp'
                              ? 'PLAYER 2 SQUAD'
                              : crewSubMode === 'ai_vs_ai'
                                ? 'CPU 2 SQUAD'
                                : 'CPU OPPONENT SQUAD',
                          team: p2Crew,
                          onChange: onChangeP2Crew,
                          accent: 'border-cyan-400/75 bg-cyan-500/18 text-cyan-100',
                        },
                      ]
                    ).map((grp) => (
                      <div
                        key={grp.side}
                        className="rounded-lg bg-black/45 border border-amber-100/12 p-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-200/85">
                            {grp.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const pool = [
                                ...(voidUnlocked
                                  ? PLAYABLE_STYLES
                                  : PLAYABLE_STYLES.filter((s) => s !== 'void')),
                              ];
                              const next: PlayableElementStyle[] = [];
                              for (let i = 0; i < 3; i++) {
                                const idx = Math.floor(Math.random() * pool.length);
                                next.push(pool.splice(idx, 1)[0] ?? 'fire');
                              }
                              grp.onChange(next);
                              if (grp.side === 'p1') onSelectStyle(next[0]);
                              else onSelectP2Style(next[0]);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 border border-amber-100/18 text-[10px] font-bold uppercase tracking-wider text-amber-100/85 hover:bg-white/10 cursor-pointer"
                          >
                            <Shuffle className="w-2.5 h-2.5" />
                            <span>Randomize Team</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[0, 1, 2].map((slotIdx) => {
                            const fStyle = grp.team[slotIdx] ?? 'fire';
                            const focused =
                              crewDraftTarget.side === grp.side &&
                              crewDraftTarget.slot === slotIdx;
                            return (
                              <button
                                key={slotIdx}
                                type="button"
                                onClick={() =>
                                  setCrewDraftTarget({side: grp.side, slot: slotIdx})
                                }
                                className={`px-2 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                                  focused
                                    ? grp.accent
                                    : 'border-amber-100/14 bg-black/45 text-amber-100/75 hover:border-amber-200/35'
                                }`}
                              >
                                <div className="text-[9px] font-mono-tabular uppercase opacity-75">
                                  Slot {slotIdx + 1}
                                </div>
                                <div className="font-display text-xs font-bold uppercase truncate">
                                  {FIGHTER_SPECS[fStyle].name}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        {/* Active Elemental Resonance Synergy Badges */}
                        {(() => {
                          const resIds = computeTeamResonanceIds(grp.team);
                          if (resIds.length === 0) return null;
                          return (
                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                              {resIds.map((rid) => {
                                const r = ELEMENTAL_RESONANCES[rid];
                                return (
                                  <span
                                    key={`${grp.side}-${rid}`}
                                    title={`${r.requirement}: ${r.effectLabel}`}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${r.badgeClass}`}
                                  >
                                    <span>{r.shortLabel}</span>
                                    <span className="opacity-75 font-normal">
                                      · {r.effectLabel}
                                    </span>
                                  </span>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                </div>

                {renderFighterStrip(
                  `Picking ${
                    crewDraftTarget.side === 'p1'
                      ? crewSubMode === 'ai_vs_ai'
                        ? 'CPU 1'
                        : crewSubMode === 'local_pvp'
                          ? 'PLAYER 1'
                          : 'PLAYER 1 (YOU)'
                      : crewSubMode === 'local_pvp'
                        ? 'PLAYER 2'
                        : crewSubMode === 'ai_vs_ai'
                          ? 'CPU 2'
                          : 'CPU OPPONENT'
                  } · Slot ${crewDraftTarget.slot + 1}`,
                  crewDraftTarget.side === 'p1'
                    ? (p1Crew[crewDraftTarget.slot] ?? selectedStyle)
                    : (p2Crew[crewDraftTarget.slot] ?? p2Style),
                  (picked) => {
                    if (crewDraftTarget.side === 'p1') {
                      const next = [...p1Crew];
                      next[crewDraftTarget.slot] = picked;
                      onChangeP1Crew(next);
                      if (crewDraftTarget.slot === 0) onSelectStyle(picked);
                    } else {
                      const next = [...p2Crew];
                      next[crewDraftTarget.slot] = picked;
                      onChangeP2Crew(next);
                      if (crewDraftTarget.slot === 0) onSelectP2Style(picked);
                    }
                    setCrewDraftTarget((prev) =>
                      prev.slot < 2
                        ? {side: prev.side, slot: prev.slot + 1}
                        : {side: prev.side === 'p1' ? 'p2' : 'p1', slot: 0},
                    );
                  },
                  crewDraftTarget.side === 'p1' ? 'amber' : 'cyan',
                )}
              </>
            ) : (
              renderFighterStrip('PLAYER 1 (YOU) — Choose Fighter', selectedStyle, onSelectStyle, 'amber')
            )}

            {/* Fighter Mastery XP Badge Strip for P1 */}
            {masteryState && !isAiVsAi && !crewMode && (() => {
              const xp = masteryState.xpByFighter[selectedStyle] ?? 0;
              const info = getMasteryRankInfo(xp);
              return (
                <div className={`rounded-xl bg-[#120d13]/88 border border-amber-100/18 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 ${info.nameplateBorderClass}`}>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-display font-bold uppercase tracking-wider text-amber-50">
                      {FIGHTER_SPECS[selectedStyle].name} Mastery
                    </span>
                    <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${info.badgeClass}`}>
                      {info.label}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-amber-100/70">
                    {xp} XP {info.nextXp ? `/ ${info.nextXp} to next rank` : '· Max Rank'}
                  </span>
                </div>
              );
            })()}

            {/* Eclipse Raid Shadow Titan & Difficulty Selector */}
            {isRaid && (
              <div className="bg-[#160b10]/94 border border-orange-400/35 rounded-xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-display font-extrabold uppercase tracking-wider text-orange-200">
                      Select Shadow Titan
                    </div>
                    <p className="text-[11px] text-amber-100/65">
                      Shatter elemental armor with Heavy &amp; Combo Skills · Dodge telegraphed floor hazards
                    </p>
                  </div>
                  {onChangeRaidDifficulty && (
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-black/55 border border-amber-100/14">
                      {(['normal', 'heroic', 'mythic'] as RaidDifficulty[]).map((diff) => {
                        const meta = RAID_DIFFICULTY_META[diff];
                        const active = raidDifficulty === diff;
                        return (
                          <button
                            key={diff}
                            type="button"
                            onClick={() => onChangeRaidDifficulty(diff)}
                            className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-all ${
                              active
                                ? 'bg-gradient-to-r from-orange-400 to-amber-400 text-[#0b0709]'
                                : 'text-amber-100/70 hover:text-amber-50'
                            }`}
                          >
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {RAID_BOSS_LIST.map((bId) => {
                    const spec = RAID_BOSS_SPECS[bId];
                    const active = raidBossId === bId;
                    const cleared = hasClearedRaidBoss(raidClears, bId);
                    return (
                      <button
                        key={bId}
                        type="button"
                        onClick={() => onChangeRaidBossId?.(bId)}
                        className={`rounded-xl p-3 border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-orange-950/55 border-orange-300/80 shadow-[0_0_20px_rgba(249,115,22,0.25)]'
                            : 'bg-black/45 border-amber-100/14 hover:border-orange-300/45'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-display text-xs sm:text-sm font-extrabold uppercase text-amber-50">
                            {spec.name}
                          </span>
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{backgroundColor: spec.accentPrimary}}
                          />
                        </div>
                        <div className="text-[10.5px] text-amber-200/70 mt-0.5">
                          {spec.title}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-1 text-[10px] font-semibold">
                          <span className="text-orange-200/85 truncate">
                            Reward: {spec.rewardWeaponName}
                          </span>
                          {cleared && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 shrink-0">
                              Cleared
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Compact AI Opponent / Training Dummy Selector Row */}
            {!crewMode && !isRaid && ((isVersus && !tournamentSetup) || isTraining) && (
              <div className="bg-[#120d13]/92 border border-amber-100/14 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-200/85">
                  <span>{isTraining ? 'TRAINING DUMMY:' : 'CPU OPPONENT:'}</span>
                  {isVersus && (
                    <span className="text-[11px] font-normal text-amber-100/65">
                      {opponentChoice === 'random'
                        ? 'Random Master'
                        : `${FIGHTER_SPECS[opponentChoice].name} (${ENCHANTMENT_SPECS[aiEnchantment].name})`}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(isTraining
                    ? PLAYABLE_STYLES.map((s) => ({
                        id: s,
                        label: FIGHTER_SPECS[s].name,
                        locked: false,
                      }))
                    : [
                        ...PLAYABLE_STYLES.map((s) => ({
                          id: s as OpponentChoice,
                          label: FIGHTER_SPECS[s].name,
                          locked: s === 'void' && !voidUnlocked,
                        })),
                        {
                          id: 'random'as OpponentChoice,
                          label: 'Random',
                          locked: false,
                        },
                      ]
                  ).map((opt) => {
                    const active =
                      !opt.locked &&
                      (isTraining
                        ? dummyStyle === opt.id
                        : opponentChoice === opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button" disabled={opt.locked}
                        title={
                          opt.locked
                            ? 'Clear Arcade Gauntlet to Unlock'
                            : opt.label
                        }
                        onClick={() =>
                          !opt.locked &&
                          (isTraining
                            ? onSelectDummyStyle(opt.id as PlayableElementStyle)
                            : onSelectOpponent(opt.id as OpponentChoice))
                        }
                        className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                          opt.locked
                            ? 'bg-black/35 border-fuchsia-300/12 text-fuchsia-200/40 cursor-not-allowed'
                            : active
                              ? 'bg-amber-500/22 border-amber-400/60 text-amber-100 cursor-pointer'
                              : 'bg-black/45 border-amber-100/12 text-amber-100/65 hover:text-amber-50 hover:border-amber-200/30 cursor-pointer'
                        }`}
                      >
                        {opt.locked && <Lock className="w-3 h-3 shrink-0" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Concise Selected Fighter Skill & Surge Line */}
            <div className="phone-sub-label px-1 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100/70">
              <span className="phone-wrap-text">
                <strong className="text-amber-200">{p1Spec.name}:</strong>{' '}
                {p1Spec.bio}
              </span>
              <span className="phone-wrap-text font-medium text-amber-300/90 whitespace-nowrap">
                Skills: {p1Skills.map((s) => s.shortLabel).join(' · ')} · Surge: {p1Spec.surgeName}
              </span>
            </div>
          </div>
        )}
        </div>

        {/* 3-Tab Loadout & Match Drawer (Right 55% in mobile landscape) */}
        <section className="fighter-loadout-right bg-[#120d13]/93 border border-amber-100/16 rounded-2xl overflow-hidden shadow-xl">
          {/* Drawer Tabs */}
          <div
            className="phone-tab-strip px-3 sm:px-4 py-2.5 border-b border-amber-100/12 bg-black/35 flex items-center gap-2 dojo-scroll-x" role="tablist" aria-label="Pre-Match Loadout & Rules"
          >
            <button
              type="button" role="tab" aria-selected={activeTab === 'loadout'}
              onClick={() => setActiveTab('loadout')}
              className={`min-h-[42px] sm:min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-loadout-tab font-bold tracking-wide transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'loadout'
                  ? 'bg-amber-500/20 border-amber-400/65 text-amber-100'
                  : 'bg-black/40 border-amber-100/10 text-amber-100/65 hover:text-amber-50 hover:border-amber-200/30'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>Enchantment &amp; Skills</span>
            </button>

            <button
              type="button" role="tab" aria-selected={activeTab === 'arena'}
              onClick={() => setActiveTab('arena')}
              className={`min-h-[42px] sm:min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-loadout-tab font-bold tracking-wide transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'arena'
                  ? 'bg-amber-500/20 border-amber-400/65 text-amber-100'
                  : 'bg-black/40 border-amber-100/10 text-amber-100/65 hover:text-amber-50 hover:border-amber-200/30'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>Arena &amp; Rules</span>
            </button>

            <button
              type="button" role="tab" aria-selected={activeTab === 'controls'}
              onClick={() => setActiveTab('controls')}
              className={`min-h-[42px] sm:min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-loadout-tab font-bold tracking-wide transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'controls'
                  ? 'bg-amber-500/20 border-amber-400/65 text-amber-100'
                  : 'bg-black/40 border-amber-100/10 text-amber-100/65 hover:text-amber-50 hover:border-amber-200/30'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>Active Controls</span>
              {!isTouchUi && hasModeKeybindConflicts(keybinds, mode) && (
                <AlertTriangle
                  className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="Keybind conflict detected"
                />
              )}
            </button>
          </div>

          {/* Drawer Content */}
          <div className="p-4 sm:p-5">
            {activeTab === 'loadout' && (
              <div className="flex flex-col gap-4">
                {/* 3 Saved Loadout Preset Slots per Fighter (auto-saved in localStorage) */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-amber-100/10">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
                    {FIGHTER_SPECS[activeOwnerStyle].name} Presets
                    <span className="ml-1.5 font-normal normal-case text-amber-100/50">
                      (auto-saved)
                    </span>
                  </span>
                  <div
                    className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-black/55 border border-amber-100/14"
                    role="tablist"
                    aria-label="Saved fighter loadout presets"
                  >
                    {([0, 1, 2] as LoadoutSlotIndex[]).map((slotIdx) => {
                      const active = activePresetSlot === slotIdx;
                      const hasSaved = Boolean(activeFighterSlots[slotIdx]);
                      return (
                        <button
                          key={slotIdx}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => handleSelectPresetSlot(slotIdx)}
                          className={`min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wider uppercase transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                            active
                              ? 'bg-amber-400/25 border border-amber-300/65 text-amber-100'
                              : 'border border-transparent text-amber-100/65 hover:text-amber-50 hover:bg-white/5'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              active
                                ? 'bg-amber-300'
                                : hasSaved
                                  ? 'bg-emerald-400/80'
                                  : 'bg-amber-100/25'
                            }`}
                          />
                          <span>Slot {slotIdx + 1}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(isDualRoster || isTraining) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-amber-100/10">
                    <span className="text-xs font-semibold text-amber-100/75">
                      Customizing Loadout for{' '}
                      <strong className="text-amber-200">
                        {FIGHTER_SPECS[activeOwnerStyle].name}
                      </strong>
                    </span>
                    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-black/55 border border-amber-100/15">
                      <button
                        type="button" onClick={() => setLoadoutOwner('p1')}
                        className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          loadoutOwner === 'p1'
                            ? 'bg-amber-500/25 text-amber-100 border border-amber-400/50'
                            : 'text-amber-100/65 hover:text-amber-50 border border-transparent'
                        }`}
                      >
                        {isAiVsAi ? 'CPU 1 (LEFT)' : isLocalPvP ? 'PLAYER 1' : 'PLAYER 1 (YOU)'}
                      </button>
                      <button
                        type="button" onClick={() => setLoadoutOwner('p2')}
                        className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          loadoutOwner === 'p2'
                            ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-400/50'
                            : 'text-amber-100/65 hover:text-amber-50 border border-transparent'
                        }`}
                      >
                        {isAiVsAi ? 'CPU 2 (RIGHT)' : isLocalPvP ? 'PLAYER 2' : 'TRAINING DUMMY'}
                      </button>
                    </div>
                  </div>
                )}

                {/* 1 Weapon Enchantment */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-200/85">
                      Weapon Enchantment (Pick 1)
                    </span>
                    <span className="text-[11px] text-amber-100/55">
                      {ENCHANTMENT_SPECS[activeEnchantment].auraLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {enchantments.map((enchId) => {
                      const spec = ENCHANTMENT_SPECS[enchId];
                      const accent = ENCHANTMENT_ACCENTS[enchId];
                      const active = activeEnchantment === enchId;

                      return (
                        <button
                          key={enchId}
                          type="button" title={spec.summary}
                          onClick={() => onChangeActiveEnchantment(enchId)}
                          className={`relative rounded-xl p-3 border text-left transition-all cursor-pointer overflow-hidden ${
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
                          <div className="flex items-center gap-2">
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
                          <div className={`mt-0.5 text-[11px] font-medium ${accent.aura}`}>
                            {spec.auraLabel}
                          </div>
                          <p className="mt-1 text-[11px] leading-snug text-amber-100/70">
                            {spec.summary}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2 Martial Arts Skill Perks */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-200/85">
                      Martial Arts Skill Perks (Pick 2)
                    </span>
                    <span className="text-[11px] font-mono-tabular font-semibold text-amber-300">
                      2 / 2 Equipped
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {MARTIAL_PERK_LIST.map((perkId) => {
                      const perk = MARTIAL_PERK_SPECS[perkId];
                      const slotIdx = activePerks.indexOf(perkId);
                      const active = slotIdx !== -1;

                      return (
                        <button
                          key={perkId}
                          type="button" title={perk.summary}
                          onClick={() =>
                            onChangeActivePerks(togglePerkSlot(activePerks, perkId))
                          }
                          className={`relative rounded-xl px-3 py-2.5 border text-left transition-all cursor-pointer flex flex-col gap-1 overflow-hidden ${
                            active
                              ? 'bg-[#1a120d]/92 border-amber-400/75 shadow-[0_0_16px_rgba(245,158,11,0.18)]'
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
                                className="w-2 h-2 rounded-full shrink-0" style={{backgroundColor: perk.accent}}
                              />
                              <span
                                className={`phone-card-title phone-wrap-text text-xs font-bold truncate ${
                                  active ? 'text-amber-100' : 'text-amber-50/85'
                                }`}
                              >
                                {perk.name}
                              </span>
                            </div>
                            <span
                              className={`phone-badge text-[10px] font-mono-tabular font-semibold shrink-0 ${
                                active ? 'text-amber-300' : 'text-amber-100/50'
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

                {/* Unlockable Silhouette Cosmetics & Elemental Trail Styles */}
                {onChangeFighterCosmetics && (
                  <div className="pt-2 border-t border-amber-100/12 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-200/85">
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                        <span>
                          Cosmetics — {FIGHTER_SPECS[activeOwnerStyle].name}
                        </span>
                      </span>
                      <span className="text-[10.5px] text-emerald-300/85">
                        {isTraining
                          ? 'Free Preview in Dojo Training'
                          : `★ ${totalTrialStars}/32 Trial Stars`}
                      </span>
                    </div>

                    {(() => {
                      const currentCos = getFighterCosmetics(
                        equippedCosmetics,
                        activeOwnerStyle,
                        stats,
                        totalTrialStars,
                        isTraining,
                        raidClears,
                        masteryState,
                      );
                      return (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                          {/* Headgear */}
                          <div className="space-y-1">
                            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-100/65">
                              Headgear &amp; Accessories
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {HEADGEAR_SPECS.map((hg) => {
                                const unlocked = isHeadgearUnlocked(
                                  hg.id,
                                  stats,
                                  totalTrialStars,
                                  isTraining,
                                );
                                const active = currentCos.headgear === hg.id;
                                return (
                                  <button
                                    key={hg.id}
                                    type="button"
                                    disabled={!unlocked}
                                    title={
                                      unlocked
                                        ? hg.name
                                        : `Locked: ${hg.unlockHint}`
                                    }
                                    onClick={() =>
                                      unlocked &&
                                      onChangeFighterCosmetics(
                                        activeOwnerStyle,
                                        {...currentCos, headgear: hg.id},
                                      )
                                    }
                                    className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                      !unlocked
                                        ? 'bg-black/30 border-amber-100/10 text-amber-100/35 cursor-not-allowed'
                                        : active
                                          ? 'bg-amber-500/24 border-amber-400/75 text-amber-100 cursor-pointer'
                                          : 'bg-black/45 border-amber-100/14 text-amber-100/72 hover:border-amber-200/40 cursor-pointer'
                                    }`}
                                  >
                                    {!unlocked && (
                                      <Lock className="w-2.5 h-2.5 shrink-0" />
                                    )}
                                    <span>{hg.shortName}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Trail Style */}
                          <div className="space-y-1">
                            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-100/65">
                              Motion-Trail &amp; Aura Style
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {TRAIL_STYLE_SPECS.map((tr) => {
                                const unlocked = isTrailStyleUnlocked(
                                  tr.id,
                                  stats,
                                  totalTrialStars,
                                  isTraining,
                                );
                                const active = currentCos.trailStyle === tr.id;
                                return (
                                  <button
                                    key={tr.id}
                                    type="button"
                                    disabled={!unlocked}
                                    title={
                                      unlocked
                                        ? tr.name
                                        : `Locked: ${tr.unlockHint}`
                                    }
                                    onClick={() =>
                                      unlocked &&
                                      onChangeFighterCosmetics(
                                        activeOwnerStyle,
                                        {...currentCos, trailStyle: tr.id},
                                      )
                                    }
                                    className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                      !unlocked
                                        ? 'bg-black/30 border-amber-100/10 text-amber-100/35 cursor-not-allowed'
                                        : active
                                          ? 'bg-amber-500/24 border-amber-400/75 text-amber-100 cursor-pointer'
                                          : 'bg-black/45 border-amber-100/14 text-amber-100/72 hover:border-amber-200/40 cursor-pointer'
                                    }`}
                                  >
                                    {!unlocked ? (
                                      <Lock className="w-2.5 h-2.5 shrink-0" />
                                    ) : (
                                      <span
                                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                                        style={{backgroundColor: tr.swatch}}
                                      />
                                    )}
                                    <span>{tr.shortName}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Weapon Silhouette Cosmetics (Unlocked via Eclipse Raid & Fighter Mastery) */}
                          <div>
                            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-200/70 mb-1.5">
                              Weapon Silhouette
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {WEAPON_SILHOUETTE_SPECS.map((ws) => {
                                const unlocked = isWeaponStyleUnlocked(
                                  ws.id,
                                  raidClears,
                                  masteryState,
                                  isTraining,
                                );
                                const active = (currentCos.weaponStyle ?? 'default') === ws.id;
                                return (
                                  <button
                                    key={ws.id}
                                    type="button"
                                    disabled={!unlocked}
                                    title={
                                      unlocked
                                        ? ws.name
                                        : `Locked: ${ws.unlockHint}`
                                    }
                                    onClick={() =>
                                      unlocked &&
                                      onChangeFighterCosmetics(
                                        activeOwnerStyle,
                                        {...currentCos, weaponStyle: ws.id},
                                      )
                                    }
                                    className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                      !unlocked
                                        ? 'bg-black/30 border-amber-100/10 text-amber-100/35 cursor-not-allowed'
                                        : active
                                          ? 'bg-orange-500/24 border-orange-300/75 text-orange-100 cursor-pointer'
                                          : 'bg-black/45 border-amber-100/14 text-amber-100/72 hover:border-amber-200/40 cursor-pointer'
                                    }`}
                                  >
                                    {!unlocked ? (
                                      <Lock className="w-2.5 h-2.5 shrink-0" />
                                    ) : (
                                      <span
                                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                                        style={{backgroundColor: ws.swatch}}
                                      />
                                    )}
                                    <span>{ws.shortName}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'arena' && (
              <div className="flex flex-col gap-4">
                {/* Conditional Rules Controls */}
                {(isVersus || isArcade || isDualRoster) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(isVersus || isArcade) && (
                      <div className="rounded-xl bg-black/45 border border-amber-100/12 p-3.5 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-amber-200/85">
                            AI Difficulty
                          </span>
                          <span className="text-[11px] text-amber-100/60">
                            {activeDifficultySpec.summary}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-black/55 border border-amber-100/12">
                          {AI_DIFFICULTY_OPTIONS.map((opt) => {
                            const active = aiDifficultyLevel === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button" onClick={() => onSelectAiDifficultyLevel(opt.id)}
                                className={`min-h-[40px] px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                                  active
                                    ? opt.id === 'grandmaster'
                                      ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/50'
                                      : opt.id === 'novice'
                                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                                        : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                    : 'text-amber-100/65 hover:text-amber-50 border border-transparent'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                        {isArcade && aiDifficultyLevel === 'grandmaster' && (
                          <div className="text-[11px] text-fuchsia-300/90">
                            Clearing Arcade on Grandmaster unlocks the Violet Crown.
                          </div>
                        )}
                        {tournamentSetup && aiDifficultyLevel === 'grandmaster' && (
                          <div className="text-[11px] text-fuchsia-300/90">
                            Winning on Grandmaster earns the Violet Tournament Trophy.
                          </div>
                        )}
                      </div>
                    )}

                    {isAiVsAi && (
                      <div className="rounded-xl bg-black/45 border border-violet-400/20 p-3.5 flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-violet-200">
                            Independent AI Tiers
                          </span>
                          <span className="text-[11px] text-amber-100/55">
                            Unranked Spectator
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {[
                            {
                              label: 'AI 1 (Left)',
                              val: ai1DifficultyLevel,
                              set: onSelectAi1DifficultyLevel,
                              tone: 'text-amber-300',
                            },
                            {
                              label: 'AI 2 (Right)',
                              val: ai2DifficultyLevel,
                              set: onSelectAi2DifficultyLevel,
                              tone: 'text-cyan-300',
                            },
                          ].map((side) => (
                            <div key={side.label} className="flex flex-col gap-1">
                              <span className={`text-[10px] font-bold uppercase tracking-wider ${side.tone}`}>
                                {side.label}
                              </span>
                              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-black/55 border border-amber-100/12">
                                {AI_DIFFICULTY_OPTIONS.map((opt) => {
                                  const active = side.val === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button" onClick={() => side.set(opt.id)}
                                      className={`min-h-[32px] px-1 py-1 text-[10px] font-bold rounded transition-colors cursor-pointer ${
                                        active
                                          ? opt.id === 'grandmaster'
                                            ? 'bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/50'
                                            : opt.id === 'novice'
                                              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                                              : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                          : 'text-amber-100/60 hover:text-amber-50 border border-transparent'
                                      }`}
                                      title={opt.label}
                                    >
                                      {opt.id === 'grandmaster' ? 'GM' : opt.id === 'master' ? 'MST' : 'NOV'}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(isVersus || isDualRoster) && (
                      <div className="rounded-xl bg-black/45 border border-amber-100/12 p-3.5 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-amber-200/85">
                            Round Format
                          </span>
                          <span className="text-[11px] text-amber-100/60">
                            60s round timer
                          </span>
                        </div>
                        {tournamentSetup && onSelectTournamentRoundFormat ? (
                          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-black/55 border border-amber-100/12">
                            {(
                              [
                                {id: 1, label: 'Best of 1'},
                                {id: 3, label: 'Best of 3'},
                              ] as const
                            ).map((opt) => {
                              const active = tournamentRoundFormat === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button" onClick={() => onSelectTournamentRoundFormat(opt.id)}
                                  className={`min-h-[40px] px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                                    active
                                      ? 'bg-amber-500/20 text-amber-200 border border-amber-400/45'
                                      : 'text-amber-100/65 hover:text-amber-50 border border-transparent'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-black/55 border border-amber-100/12">
                            {ROUND_FORMAT_OPTIONS.map((opt) => {
                              const active = roundFormat === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button" onClick={() => onSelectRoundFormat(opt.id)}
                                  className={`min-h-[40px] px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                                    active
                                      ? 'bg-amber-500/20 text-amber-200 border border-amber-400/45'
                                      : 'text-amber-100/65 hover:text-amber-50 border border-transparent'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Elemental Stage Selector (hidden in Arcade Gauntlet & Player Tournament) */}
                {tournamentSetup ? (
                  <div className="rounded-xl bg-black/45 border border-amber-300/25 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Randomized Bracket Seeding &amp; Stages
                      </span>
                      <span className="text-xs font-mono-tabular text-amber-200/80">
                        8 Fighters · 3 Rounds · Single Elimination
                      </span>
                    </div>
                    <p className="text-xs text-amber-100/75 leading-relaxed">
                      You will be seeded alongside all 7 remaining fighters (including Void Master Kage) equipped with randomized Weapon Enchantments and Martial Arts Perks. Every bracket match takes place on a randomized Dynamic Elemental Stage.
                    </p>
                  </div>
                ) : isArcade ? (
                  <div className="rounded-xl bg-black/45 border border-fuchsia-400/25 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold uppercase tracking-wider text-fuchsia-300">
                        Gauntlet Stage Progression
                      </span>
                      <span className="text-xs font-mono-tabular text-amber-200/80">
                        5 Stages · Best of 3 · 2 Continues
                      </span>
                    </div>
                    <p className="text-xs text-amber-100/75 leading-relaxed">
                      Stages 1–4 take place in the Sunset Dojo against four Elemental Masters with escalating AI. Stage 5 culminates at Void Eclipse against Kage, The Void Master.
                    </p>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-200/85">
                          Elemental Stage
                        </span>
                        <button
                          type="button"
                          onClick={handleRandomizeStage}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/60 border border-amber-300/40 text-[10px] font-bold uppercase tracking-wider text-amber-200 hover:bg-amber-950/50 hover:border-amber-300/75 transition-colors cursor-pointer"
                          title="Pick a random unlocked stage immediately"
                        >
                          <Shuffle className="w-3 h-3" />
                          <span>Random Stage</span>
                        </button>
                      </div>
                      <span className="text-xs text-amber-100/65">
                        {arenaSelection === 'random'
                          ? 'Random Unlocked Arena'
                          : ARENA_SPECS[arenaSelection].name}
                      </span>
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
                            type="button" disabled={locked}
                            onClick={() => !locked && onSelectArena(stageId)}
                            title={
                              locked
                                ? 'Defeat Kage in Arcade Gauntlet Stage 5 to unlock'
                                : spec.subtitle
                            }
                            className={`rounded-xl p-2 border text-left transition-all flex flex-col gap-1.5 ${
                              locked
                                ? 'bg-black/40 border-fuchsia-300/10 opacity-60 cursor-not-allowed'
                                : active
                                  ? isVoid
                                    ? 'bg-[#1a0924]/90 border-fuchsia-400/80 shadow-[0_0_16px_rgba(192,38,211,0.28)] cursor-pointer'
                                    : 'bg-[#1a100c]/90 border-amber-400/80 shadow-[0_0_16px_rgba(245,158,11,0.22)] cursor-pointer'
                                  : 'bg-black/45 border-amber-100/12 hover:border-amber-100/30 hover:bg-black/60 cursor-pointer'
                            }`}
                          >
                            <ArenaPreviewThumb arenaId={stageId} locked={locked} />
                            <div className="min-w-0">
                              <div
                                className={`phone-card-title phone-wrap-text text-[11px] font-bold truncate ${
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
                              <div className="phone-sub-label phone-wrap-text text-[10px] text-amber-100/55 truncate">
                                {locked ? 'Defeat Kage to Unlock' : spec.subtitle}
                              </div>
                            </div>
                          </button>
                        );
                      })}

                      <button
                        type="button" onClick={() => onSelectArena('random')}
                        className={`rounded-xl p-2 border text-left transition-all flex flex-col gap-1.5 cursor-pointer ${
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
                            className={`phone-card-title phone-wrap-text text-[11px] font-bold truncate ${
                              arenaSelection === 'random'
                                ? 'text-amber-300'
                                : 'text-amber-50/90'
                            }`}
                          >
                            Random Arena
                          </div>
                          <div className="phone-sub-label phone-wrap-text text-[10px] text-amber-100/55 truncate">
                            Any unlocked stage
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {isSurvival && (
                  <div className="rounded-xl bg-black/45 border border-rose-400/20 px-3.5 py-2.5 text-xs text-amber-100/75 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Endless 1-round bouts · Carry HP &amp; Surge · +25% Max HP restored per win · AI scales every 3 wins
                    </span>
                    <span className="font-mono-tabular font-bold text-rose-300">
                      Best Streak: {stats.bestSurvivalStreak}
                    </span>
                  </div>
                )}

                {onChangeStageHazardsEnabled && (
                  <div className="rounded-xl bg-black/45 border border-amber-100/14 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-100">
                        Stage Hazards &amp; Weather Shifts
                      </div>
                      <p className="text-[11px] text-amber-100/60 mt-0.5">
                        Storm Peak lightning, Volcanic Forge steam vents &amp; Bamboo/Sunset wind gusts
                      </p>
                    </div>
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-black/60 border border-amber-100/14">
                      {[true, false].map((val) => {
                        const active = stageHazardsEnabled === val;
                        return (
                          <button
                            key={String(val)}
                            type="button"
                            onClick={() => onChangeStageHazardsEnabled(val)}
                            className={`min-h-[30px] px-3 py-1 rounded text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-all ${
                              active
                                ? val
                                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#0b0709]'
                                  : 'bg-white/20 text-amber-50'
                                : 'text-amber-100/65 hover:text-amber-50'
                            }`}
                          >
                            {val ? 'ON' : 'OFF'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isTraining && (
                  <div className="rounded-xl bg-black/45 border border-emerald-400/20 px-3.5 py-2.5 text-xs text-amber-100/75">
                    Dojo Training features unlimited time, toggleable hitboxes, dummy behaviors, and instant skill cooldown inside the Training Options drawer.
                  </div>
                )}
              </div>
            )}

            {activeTab === 'controls' && (
              isTouchUi ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-200/85">
                        Active On-Screen Touch Controls
                      </div>
                      <p className="text-xs text-amber-100/60 mt-0.5">
                        Mode: <strong className="text-amber-200 uppercase">{touchUiMode}</strong> · Tap the top-right Pause button anytime during combat
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openKeybindsEditor(isLocalPvP ? 'p1' : 'single')}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/18 border border-amber-300/45 text-xs font-bold text-amber-100 hover:bg-amber-500/28 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
                      <span>Touch Settings</span>
                    </button>
                  </div>
                  <TouchControlsOverview compact />
                </div>
              ) : (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-200/85">
                      {isLocalPvP
                        ? 'Active Local 2-Player Keybinds'
                        : 'Active 1-Player Keybinds'}
                    </div>
                    <p className="text-xs text-amber-100/60 mt-0.5">
                      On-Screen Touch UI: <strong className="text-amber-200 uppercase">{touchUiMode}</strong> · Pause anytime with Esc or P
                    </p>
                  </div>

                  <button
                    type="button" onClick={() =>
                      openKeybindsEditor(isLocalPvP ? 'p1' : 'single')
                    }
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/18 border border-amber-300/45 text-xs font-bold text-amber-100 hover:bg-amber-500/28 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Keyboard className="w-4 h-4 text-amber-300" />
                    <span>Edit Keybinds</span>
                    {hasModeKeybindConflicts(keybinds, mode) && (
                      <AlertTriangle
                        className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-label="Keybind conflict detected"
                      />
                    )}
                  </button>
                </div>

                {isLocalPvP ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-black/45 border border-amber-400/25 p-3.5">
                      <div className="text-[11px] font-bold tracking-wider uppercase text-amber-300 mb-2.5">
                        Player 1 (Left Fighter)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {buildControlsSummary(keybinds.p1).map((item) => (
                          <div key={item.action} className="flex flex-col gap-0.5">
                            <kbd className="inline-block w-fit px-1.5 py-0.5 text-[10px] font-mono-tabular font-semibold text-amber-200 bg-black/70 border border-amber-200/25 rounded">
                              {item.keys}
                            </kbd>
                            <span className="text-[10px] text-amber-100/70 leading-tight">
                              {item.action}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl bg-black/45 border border-cyan-400/25 p-3.5">
                      <div className="text-[11px] font-bold tracking-wider uppercase text-cyan-300 mb-2.5">
                        Player 2 (Right Fighter)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {buildControlsSummary(keybinds.p2).map((item) => (
                          <div key={item.action} className="flex flex-col gap-0.5">
                            <kbd className="inline-block w-fit px-1.5 py-0.5 text-[10px] font-mono-tabular font-semibold text-cyan-200 bg-black/70 border border-cyan-300/25 rounded">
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
                  <div className="rounded-xl bg-black/45 border border-amber-100/12 p-3.5">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {buildControlsSummary(keybinds.single).map((item) => (
                        <div key={item.action} className="flex flex-col gap-0.5">
                          <kbd className="inline-block w-fit px-2 py-0.5 text-[11px] font-mono-tabular font-semibold text-amber-200 bg-black/70 border border-amber-200/25 rounded">
                            {item.keys}
                          </kbd>
                          <span className="text-[11px] text-amber-100/75 leading-snug">
                            {item.action}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              )
            )}
          </div>
        </section>

        </div>
      </main>

      {/* Pinned Bottom FIGHT! Action Bar */}
      <footer className="fighter-footer-compact safe-footer relative z-10 shrink-0 w-full bg-[#09070a]/86 border-t border-amber-200/18 shadow-[0_-10px_28px_rgba(0,0,0,0.65)] px-4 sm:px-6 py-2.5 sm:py-3">
        <div className="w-full max-w-5xl mx-auto flex justify-center">
          <button
            type="button" onClick={onStartMatch}
            className={`w-full max-w-md min-h-[42px] sm:min-h-[52px] inline-flex items-center justify-center gap-2.5 px-6 sm:px-8 py-2 sm:py-3 rounded-xl font-display text-fight-cta font-extrabold tracking-[0.18em] sm:tracking-[0.2em] uppercase text-[#0b0709] bg-gradient-to-r hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap ${MODE_META[mode].ctaGlow}`}
          >
            {tournamentSetup ? (
              <>
                <Trophy className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>GENERATE BRACKET</span>
              </>
            ) : (
              <>
                <Swords className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>{isAiVsAi ? 'WATCH FIGHT!' : 'FIGHT!'}</span>
              </>
            )}
          </button>
        </div>
      </footer>

      {settingsOpen && (
        <SettingsModal
          keybinds={keybinds}
          onUpdateKeybinds={onUpdateKeybinds}
          sfxVolume={sfxVolume}
          onChangeSfxVolume={onChangeSfxVolume}
          musicVolume={musicVolume}
          onChangeMusicVolume={onChangeMusicVolume}
          muted={muted}
          onToggleMute={onToggleMute}
          touchUiMode={touchUiMode}
          onChangeTouchUiMode={onChangeTouchUiMode}
          touchLayout={touchLayout}
          onChangeTouchLayout={onChangeTouchLayout}
          comboHudMode={comboHudMode}
          onChangeComboHudMode={onChangeComboHudMode}
          showAiInputDisplay={showAiInputDisplay}
          onChangeShowAiInputDisplay={onChangeShowAiInputDisplay}
          showFpsCounter={showFpsCounter}
          onChangeShowFpsCounter={onChangeShowFpsCounter}
          stats={stats}
          trialProgress={trialProgress}
          masteryState={masteryState}
          onClaimBounty={onClaimBounty}
          onRefreshBounties={onRefreshBounties}
          onResetStats={onResetStats}
          replays={replays}
          onWatchReplay={onWatchReplay}
          onDeleteReplay={onDeleteReplay}
          onImportReplay={onImportReplay}
          mode={mode}
          p1Style={selectedStyle}
          p2Style={p2Style}
          initialMovelistTab={selectedStyle}
          initialTab="controls" initialKeybindProfile={settingsProfile}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
