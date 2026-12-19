import {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Check,
  Eye,
  EyeOff,
  Film,
  Gamepad2,
  Home,
  LogOut,
  Move,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  RotateCw,
  Save,
  Shuffle,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  DUMMY_BEHAVIOR_OPTIONS,
  ENCHANTMENT_SPECS,
  MARTIAL_PERK_LIST,
  MARTIAL_PERK_SPECS,
  PLAYABLE_STYLES,
  WEAPON_ENCHANTMENT_LIST,
} from '../game/constants';
import {
  createMatchState,
  drainPendingStats,
  extractHUDSnapshot,
  isCinematicMoment,
  loadTrainingSpotState,
  resetTrainingPositions,
  skipRound1Intro,
  skipVictoryPose,
  stepGame,
} from '../game/engine';
import {
  COMBO_TRIALS_BY_FIGHTER,
  countFighterTrialStars,
  formatTrialStepKey,
  TrialProgressMap,
} from '../game/trials';
import {
  DEFAULT_KEYBINDS,
  formatKeyCode,
  getBoundKeySetForMode,
  hasModeKeybindConflicts,
  isActionCodeMatch,
  isActionHeld,
  KeybindConfig,
  P2_LEGACY_FALLBACKS,
  SINGLE_LEGACY_FALLBACKS,
} from '../game/keybinds';
import {
  DEFAULT_P1_PERKS,
  DEFAULT_P2_PERKS,
} from '../game/constants';
import {getCanvasTextScale, isMobileTouchDevice, syncCanvasDpr} from '../game/canvas';
import {createVfxObjectPools, type VfxObjectPools} from '../game/vfxPools';
import {
  createGamepadPollTracker,
  createInputHistoryBuffer,
  drawFrameAdvantageBadge,
  drawInputHistoryTape,
  type FrameAdvantageCanvasReadout,
  mergeGamepadIntoInput,
  pushInputHistoryFrame,
  resetGamepadPollTracker,
} from '../game/gamepad';
import {
  createEmptyInput,
  createSeededRng,
  FIXED_SIM_DT,
  formatReplayDuration,
  generateMatchSeed,
  ReplayCursor,
  ReplayRecorder,
  ReplaySpeed,
  SavedReplay,
  SeededRng,
  withSeededRandom,
} from '../game/replay';
import {renderGameFrame} from '../game/renderer';
import {getEffectiveCanvasDprCap} from '../game/graphicsSettings';
import {
  advanceShuffledArenaAndWeather,
  getFrameRateCapMode,
  getMatchupTip,
  getNegativeEdgeEnabled,
  getStageShuffleEnabled,
  useMatchupTipsEnabled,
} from '../game/qolSettings';
import {BgmTrackId} from '../game/bgm';
import {loadRaidClears, RAID_BOSS_SPECS, RAID_DIFFICULTY_META} from '../game/raid';
import {sound} from '../game/sound';
import {getTitleBadgeSpec, loadEquippedTitleId} from '../game/titles';
import {useBgmSync} from '../game/useBgmSync';
import {STAGE_WEATHER_LIST, STAGE_WEATHER_SPECS} from '../game/mutators';
import {
  AIDifficultyLevel,
  AnnouncerKind,
  ArenaStageId,
  ComboHudMode,
  CrewSubMode,
  DummyBehavior,
  ElementStyle,
  FighterCosmetics,
  GameState,
  HUDStateSnapshot,
  InputState,
  MartialPerkId,
  MatchMode,
  MatchMutatorId,
  PendingStatDeltas,
  PlayableElementStyle,
  PlayerStats,
  RaidBossId,
  RaidDifficulty,
  SpectatorSpeed,
  StageWeatherPreset,
  WeaponEnchantment,
} from '../game/types';
import {
  MasteryAndBountiesState,
  MatchBountyReport,
} from '../game/mastery';
import {MovelistTabId} from '../game/movelist';
import {AIInputVisualizer} from './AIInputVisualizer';
import {MatchHUD, MatchHUDLiveRefs} from './MatchHUD';
import {MovelistModal} from './MovelistModal';
import {SettingsModal} from './SettingsModal';
import {TouchControlCustomizer} from './TouchControlCustomizer';
import {
  DEFAULT_TOUCH_LAYOUT,
  TouchControls,
  TouchInputState,
  TouchLayoutConfig,
  TouchUiPreference,
  useIsMobileOrTabletViewport,
} from './TouchControls';
import {TouchActionPill, TouchDirPill} from './TouchInputBadges';

interface MatchArenaProps {
  mode: MatchMode;
  arena?: ArenaStageId;
  p1Style: ElementStyle;
  p2Style: ElementStyle;
  p1Enchantment: WeaponEnchantment;
  p2Enchantment: WeaponEnchantment;
  p1Perks?: [MartialPerkId, MartialPerkId];
  p2Perks?: [MartialPerkId, MartialPerkId];
  arcadeStage?: number;
  isBoss?: boolean;
  aiDifficulty?: number;
  aiDifficultyLevel?: AIDifficultyLevel;
  ai1DifficultyLevel?: AIDifficultyLevel;
  ai2DifficultyLevel?: AIDifficultyLevel;
  roundsToWin?: number;
  continuesRemaining?: number;
  onArcadeStageWin?: () => void;
  onArcadeUseContinue?: () => void;
  onArcadeRestartRun?: () => void;
  onRandomizeSpectatorRematch?: () => void;
  onRecordStats?: (deltas: PendingStatDeltas) => void;
  sfxVolume: number;
  onChangeSfxVolume: (nextVolume: number) => void;
  musicVolume: number;
  onChangeMusicVolume: (nextVolume: number) => void;
  uiVolume?: number;
  onChangeUiVolume?: (nextVolume: number) => void;
  muted: boolean;
  onToggleMute: () => void;
  touchUiMode: TouchUiPreference;
  onChangeTouchUiMode: (next: TouchUiPreference) => void;
  comboHudMode: ComboHudMode;
  onChangeComboHudMode: (next: ComboHudMode) => void;
  showAiInputDisplay: boolean;
  onChangeShowAiInputDisplay: (enabled: boolean) => void;
  showFpsCounter: boolean;
  onChangeShowFpsCounter: (enabled: boolean) => void;
  highestComboRecord: number;
  stats: PlayerStats;
  onResetStats: () => void;
  keybinds: KeybindConfig;
  onUpdateKeybinds: (next: KeybindConfig) => void;
  onStageShuffled?: (
    arena: ArenaStageId,
    weather: StageWeatherPreset,
  ) => void;
  onExitToSelect: () => void;
  onExitToTitle?: () => void;
  replayData?: SavedReplay;
  onExitReplay?: () => void;
  onSaveReplay?: (replay: SavedReplay) => void;
  tournamentMatchLabel?: string;
  onTournamentMatchComplete?: (
    winnerSide: 'p1' | 'p2',
    p1Score: number,
    p2Score: number,
    replay?: SavedReplay | null,
    alreadySaved?: boolean,
  ) => void;
  replays?: SavedReplay[];
  onWatchReplay?: (replay: SavedReplay) => void;
  onDeleteReplay?: (id: string) => void;
  p1Crew?: PlayableElementStyle[];
  p2Crew?: PlayableElementStyle[];
  crewSubMode?: CrewSubMode;
  p1CosmeticsMap?: Partial<Record<PlayableElementStyle, FighterCosmetics>>;
  p2CosmeticsMap?: Partial<Record<PlayableElementStyle, FighterCosmetics>>;
  touchLayout?: TouchLayoutConfig;
  onChangeTouchLayout?: (next: TouchLayoutConfig) => void;
  trialProgress?: TrialProgressMap;
  onCompleteTrial?: (trialId: string) => void;
  stageHazardsEnabled?: boolean;
  mutator?: MatchMutatorId;
  weatherPreset?: StageWeatherPreset;
  raidBossId?: RaidBossId;
  raidDifficulty?: RaidDifficulty;
  p1MasteryXp?: number;
  masteryState?: MasteryAndBountiesState;
  onClaimBounty?: (id: string) => void;
  onRefreshBounties?: () => void;
  onImportReplay?: (replay: SavedReplay) => void;
  onMatchBountyReport?: (report: MatchBountyReport) => void;
  onRaidVictory?: (bossId: RaidBossId, difficulty: RaidDifficulty) => void;
}

const ANNOUNCER_STYLES: Record<
  AnnouncerKind,
  {
    brushFill: string;
    accentStroke: string;
    titleClass: string;
    subClass: string;
    glow: string;
  }
> = {
  first_strike: {
    brushFill: '#190e09',
    accentStroke: '#f59e0b',
    titleClass: 'text-amber-300',
    subClass: 'text-amber-100/90',
    glow: '',
  },
  counter_hit: {
    brushFill: '#1e080c',
    accentStroke: '#fb7185',
    titleClass: 'text-rose-300',
    subClass: 'text-orange-100/90',
    glow: '',
  },
  unstoppable: {
    brushFill: '#170a1e',
    accentStroke: '#e879f9',
    titleClass: 'text-yellow-200',
    subClass: 'text-fuchsia-200/95',
    glow: '',
  },
  reaction: {
    brushFill: '#0e1326',
    accentStroke: '#38bdf8',
    titleClass: 'text-sky-200',
    subClass: 'text-amber-100/95',
    glow: '',
  },
  throw_break: {
    brushFill: '#0f1726',
    accentStroke: '#facc15',
    titleClass: 'text-yellow-200',
    subClass: 'text-sky-100/90',
    glow: '',
  },
  wall_bounce: {
    brushFill: '#210e0a',
    accentStroke: '#fb923c',
    titleClass: 'text-orange-200',
    subClass: 'text-amber-100/90',
    glow: '',
  },
};

type ActiveCalloutKind = AnnouncerKind | 'disarm' | 'phase2';

interface ActiveCalloutBanner {
  slotKey: string;
  kind: ActiveCalloutKind;
  title: string;
  subtitle: string;
}

const DOUBLE_TAP_MS = 260;

export function MatchArena({
  mode,
  arena,
  p1Style,
  p2Style,
  p1Enchantment,
  p2Enchantment,
  p1Perks,
  p2Perks,
  arcadeStage,
  isBoss,
  aiDifficulty,
  aiDifficultyLevel = 'master',
  ai1DifficultyLevel = 'master',
  ai2DifficultyLevel = 'master',
  roundsToWin,
  continuesRemaining = 0,
  onArcadeStageWin,
  onArcadeUseContinue,
  onArcadeRestartRun,
  onRandomizeSpectatorRematch,
  onRecordStats,
  sfxVolume,
  onChangeSfxVolume,
  musicVolume,
  onChangeMusicVolume,
  uiVolume,
  onChangeUiVolume,
  muted,
  onToggleMute,
  touchUiMode,
  onChangeTouchUiMode,
  comboHudMode,
  onChangeComboHudMode,
  showAiInputDisplay,
  onChangeShowAiInputDisplay,
  showFpsCounter,
  onChangeShowFpsCounter,
  highestComboRecord,
  stats,
  onResetStats,
  keybinds,
  onUpdateKeybinds,
  onStageShuffled,
  onExitToSelect,
  onExitToTitle,
  replayData,
  onExitReplay,
  onSaveReplay,
  tournamentMatchLabel,
  onTournamentMatchComplete,
  replays = [],
  onWatchReplay,
  onDeleteReplay,
  p1Crew,
  p2Crew,
  crewSubMode,
  p1CosmeticsMap,
  p2CosmeticsMap,
  touchLayout = DEFAULT_TOUCH_LAYOUT,
  onChangeTouchLayout,
  trialProgress = {},
  onCompleteTrial,
  stageHazardsEnabled,
  mutator = 'standard',
  weatherPreset,
  raidBossId,
  raidDifficulty,
  p1MasteryXp,
  masteryState,
  onClaimBounty,
  onRefreshBounties,
  onImportReplay,
  onMatchBountyReport,
  onRaidVictory,
}: MatchArenaProps) {
  const isReplayMode = Boolean(replayData);
  const [matchupTipsEnabled] = useMatchupTipsEnabled();
  const [localUiVolume, setLocalUiVolume] = useState<number>(() =>
    sound.getUiVolume(),
  );
  const resolvedUiVolume = uiVolume ?? localUiVolume;
  const handleUiVolumeChange = (nextVolume: number) => {
    sound.unlock();
    if (onChangeUiVolume) {
      onChangeUiVolume(nextVolume);
    } else {
      sound.setUiVolume(nextVolume);
      setLocalUiVolume(sound.getUiVolume());
    }
  };
  const shuffledArenaRef = useRef<ArenaStageId>(
    replayData?.arena ?? arena ?? 'sunset',
  );
  const shuffledWeatherRef = useRef<StageWeatherPreset>(
    replayData?.weatherPreset ?? weatherPreset ?? 'sunset',
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaCanvasWrapRef = useRef<HTMLDivElement | null>(null);
  const rngRef = useRef<SeededRng | null>(null);
  if (!rngRef.current) {
    rngRef.current = createSeededRng(
      replayData ? replayData.seed : generateMatchSeed(),
    );
  }
  const recorderRef = useRef<ReplayRecorder | null>(null);
  if (!recorderRef.current) {
    recorderRef.current = new ReplayRecorder(rngRef.current.seed);
  }
  const frozenReplayRef = useRef<SavedReplay | null>(null);
  const replayCursorRef = useRef<ReplayCursor | null>(null);
  if (!replayCursorRef.current) {
    replayCursorRef.current = new ReplayCursor(replayData?.events ?? []);
  }
  const replayFrameRef = useRef(0);
  const simAccumRef = useRef(0);
  const skipInputLockUntilRef = useRef(0);
  const transitionLockUntilRef = useRef(0);
  const guardTransitionAction = (fn: () => void) => {
    const now = performance.now();
    if (now < transitionLockUntilRef.current) return;
    transitionLockUntilRef.current = now + 350;
    fn();
  };
  const vfxPoolsRef = useRef<VfxObjectPools | null>(null);
  if (!vfxPoolsRef.current) {
    vfxPoolsRef.current = createVfxObjectPools();
  }

  const gameRef = useRef<GameState>(null as unknown as GameState);
  if (!gameRef.current) {
    const initStageShuffle = replayData
      ? Boolean(replayData.stageShuffleEnabled)
      : getStageShuffleEnabled();
    gameRef.current = withSeededRandom(rngRef.current, () =>
      createMatchState(p1Style, p2Style, p1Enchantment, p2Enchantment, mode, {
        arcadeStage: replayData?.arcadeStage ?? arcadeStage,
        isBoss: replayData?.isBoss ?? isBoss,
        aiDifficulty: replayData?.aiDifficulty ?? aiDifficulty,
        aiDifficultyLevel: replayData?.aiDifficultyLevel ?? aiDifficultyLevel,
        ai1DifficultyLevel: replayData?.ai1DifficultyLevel ?? ai1DifficultyLevel,
        ai2DifficultyLevel: replayData?.ai2DifficultyLevel ?? ai2DifficultyLevel,
        roundsToWin: replayData?.roundsToWin ?? roundsToWin,
        arena: replayData?.arena ?? arena,
        p1Perks: replayData?.p1Perks ?? p1Perks,
        p2Perks: replayData?.p2Perks ?? p2Perks,
        initialHighestCombo: replayData ? 0 : highestComboRecord,
        p1Crew: replayData?.p1Crew ?? p1Crew,
        p2Crew: replayData?.p2Crew ?? p2Crew,
        crewSubMode: replayData?.crewSubMode ?? crewSubMode,
        p1CosmeticsMap: replayData?.p1CosmeticsMap ?? p1CosmeticsMap,
        p2CosmeticsMap: replayData?.p2CosmeticsMap ?? p2CosmeticsMap,
        stageHazardsEnabled:
          replayData?.stageHazardsEnabled ?? stageHazardsEnabled,
        stageShuffleEnabled: initStageShuffle,
        mutator: replayData?.mutator ?? mutator,
        weatherPreset: replayData?.weatherPreset ?? weatherPreset,
        raidBossId: replayData?.raidBossId ?? raidBossId,
        raidDifficulty: replayData?.raidDifficulty ?? raidDifficulty,
        simRng: rngRef.current ?? undefined,
        vfxPools: vfxPoolsRef.current ?? undefined,
      }),
    );
    if (!replayData && mode !== 'training' && recorderRef.current && rngRef.current) {
      const gs = gameRef.current;
      recorderRef.current.addCheckpoint({
        tick: 0,
        roundNumber: gs.roundNumber,
        p1RoundsWon: gs.p1.roundsWon,
        p2RoundsWon: gs.p2.roundsWon,
        p1X: gs.p1.x,
        p2X: gs.p2.x,
        rngState: rngRef.current.getState(),
      });
    }
  }
  const initialMatchMetaRef = useRef<{
    p2Style: ElementStyle;
    p2Enchantment: WeaponEnchantment;
    arena: ArenaStageId;
    weatherPreset: StageWeatherPreset;
    p1Perks: [MartialPerkId, MartialPerkId];
    p2Perks: [MartialPerkId, MartialPerkId];
    roundsToWin: number;
    arcadeStage?: number;
    isBoss?: boolean;
    aiDifficulty?: number;
    aiDifficultyLevel: AIDifficultyLevel;
    ai1DifficultyLevel: AIDifficultyLevel;
    ai2DifficultyLevel: AIDifficultyLevel;
    stageHazardsEnabled: boolean;
    stageShuffleEnabled: boolean;
    mutator?: MatchMutatorId;
    raidBossId?: RaidBossId;
    raidDifficulty?: RaidDifficulty;
  }>({
    p2Style,
    p2Enchantment,
    arena: gameRef.current.arena,
    weatherPreset: gameRef.current.weatherPreset,
    p1Perks: [...gameRef.current.p1.perks] as [MartialPerkId, MartialPerkId],
    p2Perks: [...gameRef.current.p2.perks] as [MartialPerkId, MartialPerkId],
    roundsToWin: gameRef.current.roundsToWin,
    arcadeStage: gameRef.current.arcadeStage,
    isBoss: gameRef.current.isBossMatch,
    aiDifficulty: gameRef.current.aiDifficulty,
    aiDifficultyLevel: gameRef.current.aiDifficultyLevel,
    ai1DifficultyLevel: gameRef.current.ai1DifficultyLevel,
    ai2DifficultyLevel: gameRef.current.ai2DifficultyLevel,
    stageHazardsEnabled: gameRef.current.stageHazardsEnabled,
    stageShuffleEnabled: Boolean(gameRef.current.stageShuffleEnabled),
    mutator: gameRef.current.mutator,
    raidBossId: gameRef.current.raid?.bossId ?? raidBossId,
    raidDifficulty: gameRef.current.raid?.difficulty ?? raidDifficulty,
  });
  const [paused, setPaused] = useState(false);
  const [comboTrialsOpen, setComboTrialsOpen] = useState(false);
  const [activeTrialIdx, setActiveTrialIdx] = useState(0);
  const [trialStepIdx, setTrialStepIdx] = useState(0);
  const [trialCompletedBanner, setTrialCompletedBanner] = useState(false);
  const comboTrialsOpenRef = useRef(false);
  const activeTrialIdxRef = useRef(0);
  const trialStepIdxRef = useRef(0);
  const trialCompletedRef = useRef(false);
  const lastProcessedHitSeqRef = useRef(0);
  const onCompleteTrialRef = useRef(onCompleteTrial);
  onCompleteTrialRef.current = onCompleteTrial;
  const fighterTrials =
    COMBO_TRIALS_BY_FIGHTER[p1Style as PlayableElementStyle] ??
    COMBO_TRIALS_BY_FIGHTER.fire;
  const activeTrial = fighterTrials[activeTrialIdx] ?? fighterTrials[0];
  const [spectatorShowTaps, setSpectatorShowTaps] = useState(true);
  const [spectatorSpeed, setSpectatorSpeed] = useState<SpectatorSpeed>(1);
  const [replaySaved, setReplaySaved] = useState(false);
  const [replayPlaying, setReplayPlaying] = useState(true);
  const [replaySpeed, setReplaySpeed] = useState<ReplaySpeed>(1);
  const [replayShowTaps, setReplayShowTaps] = useState(true);
  const [replayFinished, setReplayFinished] = useState(false);
  const [replayDisplayFrame, setReplayDisplayFrame] = useState(0);
  const [trainingPanelOpen, setTrainingPanelOpen] = useState(false);
  const [labLoadoutSide, setLabLoadoutSide] = useState<'p1' | 'p2'>('p1');
  const [isNarrowPortrait, setIsNarrowPortrait] = useState(() =>
    typeof window !== 'undefined'
      ? window.innerWidth < 768 && window.innerHeight > window.innerWidth
      : false,
  );
  const [landscapeHintDismissed, setLandscapeHintDismissed] = useState(false);
  const [movelistOpen, setMovelistOpen] = useState(false);
  const [keybindsOpen, setKeybindsOpen] = useState(false);
  const [touchCustomizerOpen, setTouchCustomizerOpen] = useState(false);
  const [activeCallout, setActiveCallout] = useState<ActiveCalloutBanner | null>(null);
  const calloutBannerElRef = useRef<HTMLDivElement | null>(null);
  const calloutSlotRef = useRef<{
    slotKey: string;
    kind: ActiveCalloutKind;
    title: string;
    subtitle: string;
    elapsedMs: number;
    durationMs: number;
    prevAnnId: number | null;
    prevDisarmActive: boolean;
    prevPhase2Active: boolean;
  }>({
    slotKey: '',
    kind: 'first_strike',
    title: '',
    subtitle: '',
    elapsedMs: 0,
    durationMs: 1200,
    prevAnnId: null,
    prevDisarmActive: false,
    prevPhase2Active: false,
  });
  const isMobileTablet = useIsMobileOrTabletViewport();

  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const spectatorSpeedRef = useRef<SpectatorSpeed>(1);
  spectatorSpeedRef.current = spectatorSpeed;
  const replayPlayingRef = useRef(true);
  replayPlayingRef.current = replayPlaying;
  const replaySpeedRef = useRef<ReplaySpeed>(1);
  replaySpeedRef.current = replaySpeed;
  const replayShowTapsRef = useRef(true);
  replayShowTapsRef.current = replayShowTaps;
  const replayDataRef = useRef<SavedReplay | undefined>(replayData);
  replayDataRef.current = replayData;
  const showAiInputDisplayRef = useRef(showAiInputDisplay);
  showAiInputDisplayRef.current = showAiInputDisplay;
  const showFpsCounterRef = useRef(showFpsCounter);
  showFpsCounterRef.current = showFpsCounter;
  const spectatorShowTapsRef = useRef(spectatorShowTaps);
  spectatorShowTapsRef.current = spectatorShowTaps;
  const movelistOpenRef = useRef(false);
  movelistOpenRef.current = movelistOpen;
  const keybindsOpenRef = useRef(false);
  keybindsOpenRef.current = keybindsOpen;
  const touchCustomizerOpenRef = useRef(false);
  touchCustomizerOpenRef.current = touchCustomizerOpen;
  const keybindsRef = useRef(keybinds);
  keybindsRef.current = keybinds;
  const wasPausedBeforeModalRef = useRef(false);

  // QoL: Gamepad polling trackers, connected toast, Canvas Input History tape, and Dojo Save/Load Spot
  const gamepadP1Ref = useRef(createGamepadPollTracker());
  const gamepadP2Ref = useRef(createGamepadPollTracker());
  const [gamepadToast, setGamepadToast] = useState<string | null>(null);
  const gamepadToastTimerRef = useRef<number | null>(null);
  const [layoutSavedToast, setLayoutSavedToast] = useState(false);
  const layoutSavedTimerRef = useRef<number | null>(null);
  const [showInputHistory, setShowInputHistory] = useState(false);
  const showInputHistoryRef = useRef(false);
  showInputHistoryRef.current = showInputHistory;
  const inputHistoryBufRef = useRef(createInputHistoryBuffer());
  const frameAdvantageRef = useRef<FrameAdvantageCanvasReadout | null>(null);
  const [hasSavedSpot, setHasSavedSpot] = useState(false);
  const savedSpotRef = useRef<{
    p1X: number;
    p1Y: number;
    p1Facing: 1 | -1;
    p1Hp: number;
    p1Energy: number;
    p1Cooldowns: [number, number, number];
    p1DisarmTimer: number;
    p2X: number;
    p2Y: number;
    p2Facing: 1 | -1;
    p2Hp: number;
    p2Energy: number;
    p2Cooldowns: [number, number, number];
    p2DisarmTimer: number;
  } | null>(null);

  const DUMMY_RECORD_MAX_TICKS = 180; // 3.0s at 60Hz
  const DUMMY_LOOP_PAUSE_TICKS = 48; // 0.8s pause between dummy loops
  const [dummyRecUiMode, setDummyRecUiMode] = useState<'idle' | 'recording' | 'looping'>('idle');
  const dummyRecBufferRef = useRef<InputState[]>(
    Array.from({length: 180}, () => createEmptyInput()),
  );
  const dummyRecStateRef = useRef<{
    mode: 'idle' | 'recording' | 'looping';
    tick: number;
    length: number;
    pauseTicks: number;
  }>({mode: 'idle', tick: 0, length: 0, pauseTicks: 0});

  const applyPausedStateRef = useRef<(next: boolean | ((prev: boolean) => boolean)) => void>(() => {});
  const shouldAutoPauseRef = useRef<() => boolean>(() => false);

  useEffect(() => {
    const showToast = (msg: string) => {
      setGamepadToast(msg);
      if (gamepadToastTimerRef.current !== null) {
        window.clearTimeout(gamepadToastTimerRef.current);
      }
      gamepadToastTimerRef.current = window.setTimeout(() => {
        setGamepadToast(null);
        gamepadToastTimerRef.current = null;
      }, 2500);
    };
    const onConnect = (e: GamepadEvent) => {
      const slot = (e.gamepad?.index ?? 0) + 1;
      showToast(`Controller Connected (P${Math.min(2, slot)})`);
    };
    const onDisconnect = (e: GamepadEvent) => {
      const slot = (e.gamepad?.index ?? 0) + 1;
      showToast(`Controller Disconnected (P${Math.min(2, slot)})`);
      if (shouldAutoPauseRef.current() && !pausedRef.current) {
        applyPausedStateRef.current(true);
      }
    };
    window.addEventListener('gamepadconnected', onConnect);
    window.addEventListener('gamepaddisconnected', onDisconnect);
    return () => {
      window.removeEventListener('gamepadconnected', onConnect);
      window.removeEventListener('gamepaddisconnected', onDisconnect);
      if (gamepadToastTimerRef.current !== null) {
        window.clearTimeout(gamepadToastTimerRef.current);
      }
      if (layoutSavedTimerRef.current !== null) {
        window.clearTimeout(layoutSavedTimerRef.current);
      }
    };
  }, []);
  const lastTimeRef = useRef<number>(performance.now());
  const bossVictoryHandledRef = useRef(false);
  const bountyReportedRef = useRef(false);
  const onRecordStatsRef = useRef(onRecordStats);
  onRecordStatsRef.current = onRecordStats;

  const [hud, setHud] = useState<HUDStateSnapshot>(() =>
    extractHUDSnapshot(gameRef.current),
  );
  const hudLiveRefs = useRef<MatchHUDLiveRefs>({
    p1HpBar: null,
    p1TrailBar: null,
    p1EnergyBar: null,
    p2HpBar: null,
    p2TrailBar: null,
    p2EnergyBar: null,
    p1ComboRoot: null,
    p1ComboBar: null,
    p2ComboRoot: null,
    p2ComboBar: null,
    fpsCounterBadge: null,
    fpsCounterText: null,
  });

  // Track held keys & edge-triggered attack/dash/dodge presses for P1 and P2
  const keysHeldRef = useRef<Set<string>>(new Set());
  const edgePressP1Ref = useRef<{
    light: boolean;
    heavy: boolean;
    kick: boolean;
    grapple: boolean;
    dodge: boolean;
    skill1: boolean;
    skill2: boolean;
    skill3: boolean;
    surge: boolean;
    assist: boolean;
    dashDir: -1 | 0 | 1;
  }>({
    light: false,
    heavy: false,
    kick: false,
    grapple: false,
    dodge: false,
    skill1: false,
    skill2: false,
    skill3: false,
    surge: false,
    assist: false,
    dashDir: 0,
  });
  const edgePressP2Ref = useRef<{
    light: boolean;
    heavy: boolean;
    kick: boolean;
    grapple: boolean;
    dodge: boolean;
    skill1: boolean;
    skill2: boolean;
    skill3: boolean;
    surge: boolean;
    assist: boolean;
    dashDir: -1 | 0 | 1;
  }>({
    light: false,
    heavy: false,
    kick: false,
    grapple: false,
    dodge: false,
    skill1: false,
    skill2: false,
    skill3: false,
    surge: false,
    assist: false,
    dashDir: 0,
  });

  const touchInputRef = useRef<TouchInputState>({
    left: false,
    right: false,
    up: false,
    down: false,
    lightPressed: false,
    heavyPressed: false,
    kickPressed: false,
    grapplePressed: false,
    dodgePressed: false,
    skill1Pressed: false,
    skill2Pressed: false,
    skill3Pressed: false,
    surgePressed: false,
    assistPressed: false,
    dashButtonPressed: false,
    dashDir: 0,
  });

  const lastTapP1Ref = useRef<{left: number; right: number}>({
    left: 0,
    right: 0,
  });
  const lastTapP2Ref = useRef<{left: number; right: number}>({
    left: 0,
    right: 0,
  });

  useEffect(() => {
    let rafId: number | null = null;
    let timerId: number | null = null;
    const checkViewport = () => {
      const narrow =
        window.innerWidth < 768 && window.innerHeight > window.innerWidth;
      setIsNarrowPortrait(narrow);
    };
    const onOrientation = () => {
      checkViewport();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(checkViewport);
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(checkViewport, 120);
    };
    const handleFirstTouch = () => {
      sound.unlock();
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    window.addEventListener('orientationchange', onOrientation);
    window.visualViewport?.addEventListener('resize', checkViewport);
    window.addEventListener('touchstart', handleFirstTouch, {
      once: true,
      passive: true,
    });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('orientationchange', onOrientation);
      window.visualViewport?.removeEventListener('resize', checkViewport);
      window.removeEventListener('touchstart', handleFirstTouch);
    };
  }, []);

  const clearPendingInputs = () => {
    keysHeldRef.current.clear();
    edgePressP1Ref.current = {
      light: false,
      heavy: false,
      kick: false,
      grapple: false,
      dodge: false,
      skill1: false,
      skill2: false,
      skill3: false,
      surge: false,
      assist: false,
      dashDir: 0,
    };
    edgePressP2Ref.current = {
      light: false,
      heavy: false,
      kick: false,
      grapple: false,
      dodge: false,
      skill1: false,
      skill2: false,
      skill3: false,
      surge: false,
      assist: false,
      dashDir: 0,
    };
    touchInputRef.current = {
      left: false,
      right: false,
      up: false,
      down: false,
      lightPressed: false,
      heavyPressed: false,
      kickPressed: false,
      grapplePressed: false,
      dodgePressed: false,
      skill1Pressed: false,
      skill2Pressed: false,
      skill3Pressed: false,
      surgePressed: false,
      assistPressed: false,
      dashButtonPressed: false,
      dashDir: 0,
    };
    lastTapP1Ref.current = {left: 0, right: 0};
    lastTapP2Ref.current = {left: 0, right: 0};
    resetGamepadPollTracker(gamepadP1Ref.current);
    resetGamepadPollTracker(gamepadP2Ref.current);
  };

  const applyPausedState = (next: boolean | ((prev: boolean) => boolean)) => {
    setPaused((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      pausedRef.current = resolved;
      lastTimeRef.current = performance.now();
      clearPendingInputs();
      return resolved;
    });
  };
  applyPausedStateRef.current = applyPausedState;
  shouldAutoPauseRef.current = () => {
    const st = gameRef.current;
    if (!st) return false;
    if (mode === 'ai_vs_ai' || Boolean(replayDataRef.current)) return false;
    if (st.phase === 'MATCH_END') return false;
    return true;
  };

  const openMovelist = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    wasPausedBeforeModalRef.current = pausedRef.current;
    if (!pausedRef.current) {
      applyPausedState(true);
    } else {
      clearPendingInputs();
    }
    setMovelistOpen(true);
  };

  const closeMovelist = () => {
    setMovelistOpen(false);
    applyPausedState(wasPausedBeforeModalRef.current);
  };

  const openKeybinds = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    wasPausedBeforeModalRef.current = pausedRef.current;
    if (!pausedRef.current) {
      applyPausedState(true);
    } else {
      clearPendingInputs();
    }
    setKeybindsOpen(true);
  };

  const closeKeybinds = () => {
    setKeybindsOpen(false);
    applyPausedState(wasPausedBeforeModalRef.current);
  };

  const copyInputStateInto = (dst: InputState, src: InputState) => {
    dst.left = src.left;
    dst.right = src.right;
    dst.up = src.up;
    dst.down = src.down;
    dst.lightPressed = src.lightPressed;
    dst.heavyPressed = src.heavyPressed;
    dst.kickPressed = src.kickPressed;
    dst.grapplePressed = src.grapplePressed;
    dst.surgePressed = src.surgePressed;
    dst.skill1Pressed = src.skill1Pressed;
    dst.skill2Pressed = src.skill2Pressed;
    dst.skill3Pressed = src.skill3Pressed;
    dst.assistPressed = Boolean(src.assistPressed);
    dst.dodgePressed = Boolean(src.dodgePressed);
    dst.dashDir = src.dashDir;
  };

  const stopDummyRecordingOrLoop = () => {
    dummyRecStateRef.current.mode = 'idle';
    dummyRecStateRef.current.tick = 0;
    dummyRecStateRef.current.length = 0;
    dummyRecStateRef.current.pauseTicks = 0;
    setDummyRecUiMode('idle');
  };

  const handleRestartMatch = () => {
    sound.unlock();
    stopDummyRecordingOrLoop();
    setMovelistOpen(false);
    setKeybindsOpen(false);
    const pending = isReplayMode ? null : drainPendingStats(gameRef.current!);
    if (pending) {
      onRecordStatsRef.current?.(pending);
    }
    bossVictoryHandledRef.current = false;
    bountyReportedRef.current = false;
    const stageShuffleActive = !isReplayMode && getStageShuffleEnabled();
    const shuffleStageActive =
      stageShuffleActive &&
      (mode === 'versus' || mode === 'local_pvp' || mode === 'survival');
    if (shuffleStageActive) {
      const nextStage = advanceShuffledArenaAndWeather(
        shuffledArenaRef.current,
        shuffledWeatherRef.current,
      );
      shuffledArenaRef.current = nextStage.arena;
      shuffledWeatherRef.current = nextStage.weatherPreset;
      onStageShuffled?.(nextStage.arena, nextStage.weatherPreset);
    } else {
      shuffledArenaRef.current = arena ?? shuffledArenaRef.current;
      shuffledWeatherRef.current = weatherPreset ?? shuffledWeatherRef.current;
    }
    let nextP2Style = p2Style;
    let nextP2Enchantment = p2Enchantment;
    if (mode === 'survival') {
      const others = PLAYABLE_STYLES.filter((s) => s !== p1Style);
      nextP2Style =
        others[Math.floor(Math.random() * others.length)] ?? p2Style;
      nextP2Enchantment =
        WEAPON_ENCHANTMENT_LIST[
          Math.floor(Math.random() * WEAPON_ENCHANTMENT_LIST.length)
        ] ?? p2Enchantment;
    }
    const nextSeed = generateMatchSeed();
    rngRef.current = createSeededRng(nextSeed);
    recorderRef.current?.reset(nextSeed);
    frozenReplayRef.current = null;
    simAccumRef.current = 0;
    setReplaySaved(false);
    gameRef.current = withSeededRandom(rngRef.current, () =>
      createMatchState(
        p1Style,
        nextP2Style,
        p1Enchantment,
        nextP2Enchantment,
        mode,
        {
          arcadeStage,
          isBoss,
          aiDifficulty,
          aiDifficultyLevel,
          ai1DifficultyLevel,
          ai2DifficultyLevel,
          roundsToWin,
          arena: shuffleStageActive ? shuffledArenaRef.current : arena,
          p1Perks,
          p2Perks,
          initialHighestCombo: highestComboRecord,
          p1Crew,
          p2Crew,
          crewSubMode,
          p1CosmeticsMap,
          p2CosmeticsMap,
          stageHazardsEnabled,
          stageShuffleEnabled: stageShuffleActive,
          mutator,
          weatherPreset: shuffleStageActive
            ? shuffledWeatherRef.current
            : weatherPreset,
          raidBossId,
          raidDifficulty,
          simRng: rngRef.current ?? undefined,
          vfxPools: vfxPoolsRef.current ?? undefined,
        },
      ),
    );
    const gs = gameRef.current;
    initialMatchMetaRef.current = {
      p2Style: nextP2Style,
      p2Enchantment: nextP2Enchantment,
      arena: gs.arena,
      weatherPreset: gs.weatherPreset,
      p1Perks: [...gs.p1.perks] as [MartialPerkId, MartialPerkId],
      p2Perks: [...gs.p2.perks] as [MartialPerkId, MartialPerkId],
      roundsToWin: gs.roundsToWin,
      arcadeStage: gs.arcadeStage,
      isBoss: gs.isBossMatch,
      aiDifficulty: gs.aiDifficulty,
      aiDifficultyLevel: gs.aiDifficultyLevel,
      ai1DifficultyLevel: gs.ai1DifficultyLevel,
      ai2DifficultyLevel: gs.ai2DifficultyLevel,
      stageHazardsEnabled: gs.stageHazardsEnabled,
      stageShuffleEnabled: Boolean(gs.stageShuffleEnabled),
      mutator: gs.mutator,
      raidBossId: gs.raid?.bossId ?? raidBossId,
      raidDifficulty: gs.raid?.difficulty ?? raidDifficulty,
    };
    if (!isReplayMode && mode !== 'training' && recorderRef.current && rngRef.current) {
      recorderRef.current.addCheckpoint({
        tick: 0,
        roundNumber: gs.roundNumber,
        p1RoundsWon: gs.p1.roundsWon,
        p2RoundsWon: gs.p2.roundsWon,
        p1X: gs.p1.x,
        p2X: gs.p2.x,
        rngState: rngRef.current.getState(),
      });
    }
    applyPausedState(false);
    setHud(extractHUDSnapshot(gameRef.current));
  };

  const handleRestartReplay = () => {
    if (!replayData || !rngRef.current) return;
    sound.unlock();
    rngRef.current.reset();
    replayCursorRef.current?.reset();
    replayFrameRef.current = 0;
    simAccumRef.current = 0;
    lastTimeRef.current = performance.now();
    gameRef.current = withSeededRandom(rngRef.current, () =>
      createMatchState(p1Style, p2Style, p1Enchantment, p2Enchantment, mode, {
        arcadeStage: replayData.arcadeStage ?? arcadeStage,
        isBoss: replayData.isBoss ?? isBoss,
        aiDifficulty: replayData.aiDifficulty ?? aiDifficulty,
        aiDifficultyLevel: replayData.aiDifficultyLevel ?? aiDifficultyLevel,
        ai1DifficultyLevel: replayData.ai1DifficultyLevel ?? ai1DifficultyLevel,
        ai2DifficultyLevel: replayData.ai2DifficultyLevel ?? ai2DifficultyLevel,
        roundsToWin: replayData.roundsToWin ?? roundsToWin,
        arena: replayData.arena ?? arena,
        p1Perks: replayData.p1Perks ?? p1Perks,
        p2Perks: replayData.p2Perks ?? p2Perks,
        initialHighestCombo: 0,
        p1Crew: replayData.p1Crew,
        p2Crew: replayData.p2Crew,
        crewSubMode: replayData.crewSubMode,
        p1CosmeticsMap: replayData.p1CosmeticsMap,
        p2CosmeticsMap: replayData.p2CosmeticsMap,
        stageHazardsEnabled: replayData.stageHazardsEnabled,
        stageShuffleEnabled: Boolean(replayData.stageShuffleEnabled),
        mutator: replayData.mutator,
        weatherPreset: replayData.weatherPreset,
        raidBossId: replayData.raidBossId,
        raidDifficulty: replayData.raidDifficulty,
        simRng: rngRef.current ?? undefined,
        vfxPools: vfxPoolsRef.current ?? undefined,
      }),
    );
    replayPlayingRef.current = true;
    setReplayFinished(false);
    setReplayPlaying(true);
    setReplayDisplayFrame(0);
    applyPausedState(false);
    setHud(extractHUDSnapshot(gameRef.current));
  };

  const buildReplaySnapshot = (
    state: GameState,
    rec: ReplayRecorder,
  ): SavedReplay => {
    const meta = initialMatchMetaRef.current;
    return {
      id: `replay-${Date.now()}-${rec.seed.toString(16)}`,
      createdAt: Date.now(),
      seed: rec.seed,
      mode,
      tournamentRoundLabel: tournamentMatchLabel,
      arena: meta.arena,
      p1Style,
      p2Style: meta.p2Style,
      p1Crew: p1Crew && p1Crew.length === 3 ? [...p1Crew] : undefined,
      p2Crew: p2Crew && p2Crew.length === 3 ? [...p2Crew] : undefined,
      crewSubMode: p1Crew && p1Crew.length === 3 ? crewSubMode : undefined,
      p1CosmeticsMap,
      p2CosmeticsMap,
      p1Enchantment,
      p2Enchantment: meta.p2Enchantment,
      p1Perks: meta.p1Perks ?? DEFAULT_P1_PERKS,
      p2Perks: meta.p2Perks ?? DEFAULT_P2_PERKS,
      roundsToWin: meta.roundsToWin,
      arcadeStage: meta.arcadeStage,
      isBoss: meta.isBoss,
      aiDifficulty: meta.aiDifficulty,
      aiDifficultyLevel: meta.aiDifficultyLevel,
      ai1DifficultyLevel: meta.ai1DifficultyLevel,
      ai2DifficultyLevel: meta.ai2DifficultyLevel,
      winnerId: state.winnerId ?? 'draw',
      p1RoundsWon: state.p1.roundsWon,
      p2RoundsWon: state.p2.roundsWon,
      totalFrames: rec.frame,
      skipIntroFrame: rec.skipIntroFrame,
      skipVictoryPoseFrame: rec.skipVictoryPoseFrame,
      stageHazardsEnabled: meta.stageHazardsEnabled,
      stageShuffleEnabled: meta.stageShuffleEnabled ? true : undefined,
      mutator:
        meta.mutator && meta.mutator !== 'standard' ? meta.mutator : undefined,
      weatherPreset: meta.weatherPreset,
      raidBossId: meta.raidBossId,
      raidDifficulty: meta.raidDifficulty,
      checkpoints: rec.snapshotCheckpoints(),
      events: rec.snapshotEvents(),
    };
  };

  const freezeReplaySnapshot = (state: GameState) => {
    if (isReplayMode || mode === 'training' || !recorderRef.current) return;
    const rec = recorderRef.current;
    if (rec.isFrozen() || state.phase !== 'MATCH_END') return;
    rec.freeze();
    frozenReplayRef.current = buildReplaySnapshot(state, rec);
  };
  const freezeReplaySnapshotRef = useRef(freezeReplaySnapshot);
  freezeReplaySnapshotRef.current = freezeReplaySnapshot;

  const buildCurrentReplay = (): SavedReplay | null => {
    if (isReplayMode || !recorderRef.current || !gameRef.current) {
      return null;
    }
    if (frozenReplayRef.current) {
      return frozenReplayRef.current;
    }
    return buildReplaySnapshot(gameRef.current, recorderRef.current);
  };

  const handleSaveCurrentReplay = () => {
    if (!onSaveReplay) return;
    const saved = buildCurrentReplay();
    if (!saved) return;
    onSaveReplay(saved);
    setReplaySaved(true);
  };

  const toggleInfiniteHealth = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    const next = !state.training.infiniteHealth;
    state.training.infiniteHealth = next;
    if (next) {
      state.p1.hp = state.p1.maxHp;
      state.p1.displayHp = state.p1.maxHp;
      state.p2.hp = state.p2.maxHp;
      state.p2.displayHp = state.p2.maxHp;
    }
    setHud(extractHUDSnapshot(state));
  };

  const toggleInfiniteEnergy = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    const next = !state.training.infiniteEnergy;
    state.training.infiniteEnergy = next;
    if (next) {
      state.p1.energy = state.p1.maxEnergy;
      state.p2.energy = state.p2.maxEnergy;
    }
    setHud(extractHUDSnapshot(state));
  };

  const toggleShowHitboxes = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    state.training.showHitboxes = !state.training.showHitboxes;
    setHud(extractHUDSnapshot(state));
  };

  const toggleShowWakeupReversalArc = (
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    state.training.showWakeupReversalArc =
      !state.training.showWakeupReversalArc;
    setHud(extractHUDSnapshot(state));
  };

  const toggleForceCritDisarm = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    state.training.forceCritDisarm = !state.training.forceCritDisarm;
    setHud(extractHUDSnapshot(state));
  };

  const toggleInstantSkillCooldown = (
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    const next = !state.training.instantSkillCooldown;
    state.training.instantSkillCooldown = next;
    if (next) {
      state.p1.skillCooldowns = [0, 0, 0];
      state.p2.skillCooldowns = [0, 0, 0];
    }
    setHud(extractHUDSnapshot(state));
  };

  const toggleDamageScaling = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    state.training.damageScalingEnabled = !state.training.damageScalingEnabled;
    setHud(extractHUDSnapshot(state));
  };

  const setDummyBehavior = (
    nextBehavior: DummyBehavior,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    e.currentTarget.blur();
    stopDummyRecordingOrLoop();
    const state = gameRef.current;
    state.training.dummyBehavior = nextBehavior;
    state.ai.dummyBlockHoldTimer = 0;
    state.ai.dummyWasInHitstun = false;
    state.ai.dummyJumpCooldown = 0;
    setHud(extractHUDSnapshot(state));
  };

  const setLabFighterEnchantment = (
    side: 'p1' | 'p2',
    nextEnch: WeaponEnchantment,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    const f = side === 'p1' ? state.p1 : state.p2;
    f.enchantment = nextEnch;
    f.ironWillCooldown = 0;
    setHud(extractHUDSnapshot(state));
  };

  const toggleLabFighterPerk = (
    side: 'p1' | 'p2',
    perkId: MartialPerkId,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    const f = side === 'p1' ? state.p1 : state.p2;
    const cur = f.perks;
    if (cur[0] === perkId || cur[1] === perkId) return;
    f.perks = [cur[1], perkId];
    if (!f.perks.includes('shadow_reflex')) {
      f.shadowReflexTimer = 0;
    }
    setHud(extractHUDSnapshot(state));
  };

  const handleToggleDummyRecord = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    if (mode !== 'training') return;
    const rec = dummyRecStateRef.current;
    if (rec.mode === 'recording') {
      if (rec.tick >= 6) {
        rec.mode = 'looping';
        rec.length = rec.tick;
        rec.tick = 0;
        rec.pauseTicks = DUMMY_LOOP_PAUSE_TICKS;
        clearPendingInputs();
        setDummyRecUiMode('looping');
        setTrainingPanelOpen(false);
      } else {
        stopDummyRecordingOrLoop();
      }
      return;
    }
    if (rec.mode === 'looping') {
      stopDummyRecordingOrLoop();
      return;
    }
    const state = gameRef.current;
    if (
      state.training.dummyBehavior === 'block_always' ||
      state.training.dummyBehavior === 'block_after_first'
    ) {
      state.training.dummyBehavior = 'stand';
      state.ai.dummyBlockHoldTimer = 0;
      setHud(extractHUDSnapshot(state));
    }
    clearPendingInputs();
    rec.mode = 'recording';
    rec.tick = 0;
    rec.length = 0;
    rec.pauseTicks = 0;
    setDummyRecUiMode('recording');
    setTrainingPanelOpen(false);
  };

  const handleQuickResetSpot = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    stopDummyRecordingOrLoop();
    const state = gameRef.current;
    resetTrainingPositions(state, true);
    state.p1.hp = state.p1.maxHp;
    state.p1.displayHp = state.p1.maxHp;
    state.p2.hp = state.p2.maxHp;
    state.p2.displayHp = state.p2.maxHp;
    state.p1.energy = state.p1.maxEnergy;
    state.p2.energy = state.p2.maxEnergy;
    state.p1.skillCooldowns = [0, 0, 0];
    state.p2.skillCooldowns = [0, 0, 0];
    setHud(extractHUDSnapshot(state));
  };

  const handleQuickSaveSpot = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    savedSpotRef.current = {
      p1X: state.p1.x,
      p1Y: state.p1.y,
      p1Facing: state.p1.facing,
      p1Hp: state.p1.hp,
      p1Energy: state.p1.energy,
      p1Cooldowns: [...state.p1.skillCooldowns] as [number, number, number],
      p1DisarmTimer: state.p1.disarmTimer,
      p2X: state.p2.x,
      p2Y: state.p2.y,
      p2Facing: state.p2.facing,
      p2Hp: state.p2.hp,
      p2Energy: state.p2.energy,
      p2Cooldowns: [...state.p2.skillCooldowns] as [number, number, number],
      p2DisarmTimer: state.p2.disarmTimer,
    };
    setHasSavedSpot(true);
  };

  const handleQuickLoadSpot = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const snap = savedSpotRef.current;
    if (!snap) return;
    const state = gameRef.current;
    loadTrainingSpotState(state, snap);
    setHud(extractHUDSnapshot(state));
  };

  const toggleQuickAutoRefill = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    const next = state.training.autoRefill === false;
    state.training.autoRefill = next;
    state.training.infiniteHealth = next;
    setHud(extractHUDSnapshot(state));
  };

  const toggleHitAdvantage = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    const next = !state.training.showHitAdvantage;
    state.training.showHitAdvantage = next;
    if (!next) {
      frameAdvantageRef.current = null;
    }
    setHud(extractHUDSnapshot(state));
  };

  useEffect(() => {
    const isLocalPvP = mode === 'local_pvp';

    const onKeyDown = (e: KeyboardEvent) => {
      sound.unlock();
      if (
        movelistOpenRef.current ||
        keybindsOpenRef.current ||
        touchCustomizerOpenRef.current
      ) {
        return;
      }

      const code = e.code;
      const kb = keybindsRef.current;
      const boundKeys = getBoundKeySetForMode(kb, mode);

      if (
        boundKeys.has(code) ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      if (e.repeat) return;

      if (replayDataRef.current) {
        if (code === 'Escape') {
          e.preventDefault();
          onExitReplay?.();
        } else if (code === 'Space') {
          e.preventDefault();
          setReplayPlaying((prev) => !prev);
        }
        return;
      }

      const isPauseTrigger =
        code === 'Escape' || (code === 'KeyP' && !boundKeys.has('KeyP'));
      if (isPauseTrigger) {
        if (gameRef.current!.phase !== 'MATCH_END') {
          applyPausedState((prev) => !prev);
        }
        return;
      }

      if (pausedRef.current) return;

      // Instant Round 1 entrance or Victory Pose skip on any attack key, Space, or Enter
      const isRoundIntroSkip =
        gameRef.current!.phase === 'ROUND_INTRO' && gameRef.current!.introActive;
      const isVictoryPoseSkip =
        mode !== 'training' && gameRef.current!.phase === 'ROUND_END';
      if (isRoundIntroSkip || isVictoryPoseSkip) {
        const attackActions = [
          'light',
          'heavy',
          'kick',
          'grapple',
          'skill1',
          'skill2',
          'skill3',
          'surge',
        ] as const;
        const isSkipKey =
          code === 'Space' ||
          code === 'Enter' ||
          (isLocalPvP
            ? attackActions.some(
                (act) =>
                  isActionCodeMatch(code, act, kb.p1, DEFAULT_KEYBINDS.p1) ||
                  isActionCodeMatch(
                    code,
                    act,
                    kb.p2,
                    DEFAULT_KEYBINDS.p2,
                    P2_LEGACY_FALLBACKS,
                  ),
              )
            : attackActions.some((act) =>
                isActionCodeMatch(
                  code,
                  act,
                  kb.single,
                  DEFAULT_KEYBINDS.single,
                  SINGLE_LEGACY_FALLBACKS,
                ),
              ));
        if (isSkipKey) {
          if (isRoundIntroSkip) {
            e.preventDefault();
            const skipped = rngRef.current
              ? withSeededRandom(rngRef.current, () =>
                  skipRound1Intro(gameRef.current!),
                )
              : skipRound1Intro(gameRef.current!);
            if (skipped) {
              recorderRef.current?.markIntroSkipped();
              skipInputLockUntilRef.current = performance.now() + 260;
              clearPendingInputs();
              setHud(extractHUDSnapshot(gameRef.current!));
            }
            return;
          }
          if (isVictoryPoseSkip && skipVictoryPose(gameRef.current!)) {
            e.preventDefault();
            recorderRef.current?.markVictoryPoseSkipped();
            freezeReplaySnapshot(gameRef.current!);
            skipInputLockUntilRef.current = performance.now() + 260;
            clearPendingInputs();
            setHud(extractHUDSnapshot(gameRef.current!));
            return;
          }
        }
      }

      keysHeldRef.current.add(code);

      const now = performance.now();
      if (now < skipInputLockUntilRef.current) return;
      if (isLocalPvP) {
        // Player 1 custom bindings
        if (isActionCodeMatch(code, 'left', kb.p1, DEFAULT_KEYBINDS.p1)) {
          if (now - lastTapP1Ref.current.left <= DOUBLE_TAP_MS) {
            edgePressP1Ref.current.dashDir = -1;
            lastTapP1Ref.current.left = 0;
          } else {
            lastTapP1Ref.current.left = now;
          }
        } else if (
          isActionCodeMatch(code, 'right', kb.p1, DEFAULT_KEYBINDS.p1)
        ) {
          if (now - lastTapP1Ref.current.right <= DOUBLE_TAP_MS) {
            edgePressP1Ref.current.dashDir = 1;
            lastTapP1Ref.current.right = 0;
          } else {
            lastTapP1Ref.current.right = now;
          }
        }

        if (isActionCodeMatch(code, 'light', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.light = true;
        }
        if (isActionCodeMatch(code, 'heavy', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.heavy = true;
        }
        if (isActionCodeMatch(code, 'kick', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.kick = true;
        }
        if (isActionCodeMatch(code, 'grapple', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.grapple = true;
        }
        if (isActionCodeMatch(code, 'dodge', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.dodge = true;
        }
        if (isActionCodeMatch(code, 'skill1', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.skill1 = true;
        }
        if (isActionCodeMatch(code, 'skill2', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.skill2 = true;
        }
        if (isActionCodeMatch(code, 'skill3', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.skill3 = true;
        }
        if (isActionCodeMatch(code, 'surge', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.surge = true;
        }
        if (code === 'KeyQ') {
          edgePressP1Ref.current.assist = true;
        }

        // Player 2 custom bindings
        if (
          isActionCodeMatch(
            code,
            'left',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          if (now - lastTapP2Ref.current.left <= DOUBLE_TAP_MS) {
            edgePressP2Ref.current.dashDir = -1;
            lastTapP2Ref.current.left = 0;
          } else {
            lastTapP2Ref.current.left = now;
          }
        } else if (
          isActionCodeMatch(
            code,
            'right',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          if (now - lastTapP2Ref.current.right <= DOUBLE_TAP_MS) {
            edgePressP2Ref.current.dashDir = 1;
            lastTapP2Ref.current.right = 0;
          } else {
            lastTapP2Ref.current.right = now;
          }
        }

        if (
          isActionCodeMatch(
            code,
            'light',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.light = true;
        }
        if (
          isActionCodeMatch(
            code,
            'heavy',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.heavy = true;
        }
        if (
          isActionCodeMatch(
            code,
            'kick',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.kick = true;
        }
        if (
          isActionCodeMatch(
            code,
            'grapple',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.grapple = true;
        }
        if (
          isActionCodeMatch(
            code,
            'dodge',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.dodge = true;
        }
        if (
          isActionCodeMatch(
            code,
            'skill1',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.skill1 = true;
        }
        if (
          isActionCodeMatch(
            code,
            'skill2',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.skill2 = true;
        }
        if (
          isActionCodeMatch(
            code,
            'skill3',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.skill3 = true;
        }
        if (
          isActionCodeMatch(
            code,
            'surge',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.surge = true;
        }
        if (code === 'ShiftRight') {
          edgePressP2Ref.current.assist = true;
        }
      } else {
        // Single-Player modes (Versus AI, Arcade Gauntlet, Endless Survival, Training)
        if (
          isActionCodeMatch(
            code,
            'left',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          if (now - lastTapP1Ref.current.left <= DOUBLE_TAP_MS) {
            edgePressP1Ref.current.dashDir = -1;
            lastTapP1Ref.current.left = 0;
          } else {
            lastTapP1Ref.current.left = now;
          }
        } else if (
          isActionCodeMatch(
            code,
            'right',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          if (now - lastTapP1Ref.current.right <= DOUBLE_TAP_MS) {
            edgePressP1Ref.current.dashDir = 1;
            lastTapP1Ref.current.right = 0;
          } else {
            lastTapP1Ref.current.right = now;
          }
        }

        if (
          isActionCodeMatch(
            code,
            'light',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.light = true;
        }
        if (
          isActionCodeMatch(
            code,
            'heavy',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.heavy = true;
        }
        if (
          isActionCodeMatch(
            code,
            'kick',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.kick = true;
        }
        if (
          isActionCodeMatch(
            code,
            'grapple',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.grapple = true;
        }
        if (
          isActionCodeMatch(
            code,
            'dodge',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.dodge = true;
        }
        if (
          isActionCodeMatch(
            code,
            'skill1',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.skill1 = true;
        }
        if (
          isActionCodeMatch(
            code,
            'skill2',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.skill2 = true;
        }
        if (
          isActionCodeMatch(
            code,
            'skill3',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.skill3 = true;
        }
        if (
          isActionCodeMatch(
            code,
            'surge',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.surge = true;
        }
        if (code === 'KeyQ') {
          edgePressP1Ref.current.assist = true;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      keysHeldRef.current.delete(code);
      if (
        !getNegativeEdgeEnabled() ||
        replayDataRef.current ||
        pausedRef.current ||
        movelistOpenRef.current ||
        keybindsOpenRef.current ||
        touchCustomizerOpenRef.current
      ) {
        return;
      }
      const st = gameRef.current;
      if (!st || st.phase !== 'FIGHTING') return;
      if (performance.now() < skipInputLockUntilRef.current) return;

      const kb = keybindsRef.current;
      const negActions = [
        'light',
        'heavy',
        'kick',
        'grapple',
        'skill1',
        'skill2',
        'skill3',
      ] as const;
      if (isLocalPvP) {
        for (const act of negActions) {
          if (isActionCodeMatch(code, act, kb.p1, DEFAULT_KEYBINDS.p1)) {
            edgePressP1Ref.current[act] = true;
          }
          if (
            isActionCodeMatch(
              code,
              act,
              kb.p2,
              DEFAULT_KEYBINDS.p2,
              P2_LEGACY_FALLBACKS,
            )
          ) {
            edgePressP2Ref.current[act] = true;
          }
        }
      } else {
        for (const act of negActions) {
          if (
            isActionCodeMatch(
              code,
              act,
              kb.single,
              DEFAULT_KEYBINDS.single,
              SINGLE_LEGACY_FALLBACKS,
            )
          ) {
            edgePressP1Ref.current[act] = true;
          }
        }
      }
    };

    const onBlur = () => {
      clearPendingInputs();
      if (shouldAutoPauseRef.current() && !pausedRef.current) {
        applyPausedStateRef.current(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let resizeRafId: number | null = null;
    let resizeTimerId: number | null = null;
    lastTimeRef.current = performance.now();
    let cachedTextScale = getCanvasTextScale(canvas, ARENA_WIDTH);
    const syncArenaCanvasViewport = () => {
      syncCanvasDpr(
        canvas,
        ctx,
        ARENA_WIDTH,
        ARENA_HEIGHT,
        getEffectiveCanvasDprCap(),
      );
      cachedTextScale = getCanvasTextScale(canvas, ARENA_WIDTH);
    };
    const handleOrientationCanvasSync = () => {
      syncArenaCanvasViewport();
      if (resizeRafId !== null) window.cancelAnimationFrame(resizeRafId);
      resizeRafId = window.requestAnimationFrame(syncArenaCanvasViewport);
      if (resizeTimerId !== null) window.clearTimeout(resizeTimerId);
      resizeTimerId = window.setTimeout(syncArenaCanvasViewport, 120);
    };
    syncArenaCanvasViewport();
    let canvasResizeObserver: ResizeObserver | null = null;
    const observeTarget = arenaCanvasWrapRef.current ?? canvas.parentElement ?? canvas;
    if (typeof ResizeObserver !== 'undefined' && observeTarget) {
      canvasResizeObserver = new ResizeObserver(() => {
        syncArenaCanvasViewport();
      });
      canvasResizeObserver.observe(observeTarget);
    }
    const handleVisibilityChange = () => {
      if (document.hidden || document.visibilityState !== 'visible') {
        clearPendingInputs();
        if (shouldAutoPauseRef.current() && !pausedRef.current) {
          applyPausedStateRef.current(true);
        }
      } else {
        lastTimeRef.current = performance.now();
        simAccumRef.current = 0;
      }
    };
    window.addEventListener('resize', syncArenaCanvasViewport, {passive: true});
    window.addEventListener('orientationchange', handleOrientationCanvasSync, {
      passive: true,
    });
    window.visualViewport?.addEventListener('resize', syncArenaCanvasViewport, {
      passive: true,
    });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    let lastHudKey = '';
    let lastCalloutKey = '';
    let lastRenderTimeMs = 0;
    let replayUiAccum = 0;
    let fpsElapsedMs = 0;
    let fpsFrameCount = 0;
    let lastFpsTier: '' | 'good' | 'warn' | 'bad' = '';
    let lastPulse1 = gameRef.current!.ai1InputLog.pulseSeq;
    let lastPulse2 = gameRef.current!.ai2InputLog.pulseSeq;
    const isLocalPvP = mode === 'local_pvp';
    const isAiVsAi = mode === 'ai_vs_ai';
    const spectatorEmptyInput = createEmptyInput();

    const stripEdges = (inp: InputState): InputState => ({
      left: inp.left,
      right: inp.right,
      up: inp.up,
      down: inp.down,
      lightPressed: false,
      heavyPressed: false,
      kickPressed: false,
      grapplePressed: false,
      surgePressed: false,
      skill1Pressed: false,
      skill2Pressed: false,
      skill3Pressed: false,
      assistPressed: false,
      dashDir: 0,
      dodgePressed: false,
    });

    const tick = (now: number) => {
      const rawDeltaMs = Math.max(0, now - lastTimeRef.current);
      const dt = Math.min(0.05, rawDeltaMs / 1000);
      lastTimeRef.current = now;

      // Zero-overhead rolling FPS & frame-time monitor (updated every 500ms via DOM refs only)
      if (showFpsCounterRef.current) {
        const fpsTextEl = hudLiveRefs.current.fpsCounterText;
        const fpsBadgeEl = hudLiveRefs.current.fpsCounterBadge;
        if (fpsTextEl && fpsBadgeEl) {
          if (rawDeltaMs > 0 && rawDeltaMs < 1000) {
            fpsElapsedMs += rawDeltaMs;
            fpsFrameCount += 1;
          }
          if (fpsElapsedMs >= 500 && fpsFrameCount > 0) {
            const avgMs = fpsElapsedMs / fpsFrameCount;
            const avgFps = Math.round(1000 / Math.max(0.1, avgMs));
            fpsTextEl.textContent = `${avgFps} FPS (${avgMs.toFixed(1)} ms)`;
            const nextTier: 'good' | 'warn' | 'bad' =
              avgFps >= 55 ? 'good' : avgFps >= 40 ? 'warn' : 'bad';
            if (nextTier !== lastFpsTier) {
              lastFpsTier = nextTier;
              if (nextTier === 'good') {
                fpsBadgeEl.style.color = '#34d399';
                fpsBadgeEl.style.borderColor = 'rgba(52, 211, 153, 0.45)';
              } else if (nextTier === 'warn') {
                fpsBadgeEl.style.color = '#fbbf24';
                fpsBadgeEl.style.borderColor = 'rgba(251, 191, 36, 0.48)';
              } else {
                fpsBadgeEl.style.color = '#fb7185';
                fpsBadgeEl.style.borderColor = 'rgba(251, 113, 133, 0.58)';
              }
            }
            fpsElapsedMs = 0;
            fpsFrameCount = 0;
          }
        } else {
          lastFpsTier = '';
        }
      } else if (lastFpsTier !== '' || fpsFrameCount !== 0) {
        fpsElapsedMs = 0;
        fpsFrameCount = 0;
        lastFpsTier = '';
      }

      const state = gameRef.current!;
      const rng = rngRef.current!;
      const activeReplayData = replayDataRef.current;

      if (activeReplayData) {
        if (replayPlayingRef.current && !pausedRef.current) {
          const speed = replaySpeedRef.current;
          simAccumRef.current = Math.min(
            simAccumRef.current + dt * speed,
            FIXED_SIM_DT * 6,
          );
          const cursor = replayCursorRef.current!;
          const maxEndFrame = activeReplayData.totalFrames;
          while (simAccumRef.current >= FIXED_SIM_DT) {
            simAccumRef.current -= FIXED_SIM_DT;
            const frame = replayFrameRef.current;
            if (
              activeReplayData.skipVictoryPoseFrame !== null &&
              activeReplayData.skipVictoryPoseFrame !== undefined &&
              activeReplayData.skipVictoryPoseFrame === frame
            ) {
              skipVictoryPose(state);
            }
            if (frame >= maxEndFrame) {
              replayPlayingRef.current = false;
              setReplayFinished(true);
              setReplayPlaying(false);
              setReplayDisplayFrame(maxEndFrame);
              setHud(extractHUDSnapshot(state));
              simAccumRef.current = 0;
              break;
            }
            const prevRound = state.roundNumber;
            withSeededRandom(rng, () => {
              if (
                activeReplayData.skipIntroFrame !== null &&
                activeReplayData.skipIntroFrame === frame
              ) {
                skipRound1Intro(state);
              }
              const {p1, p2} = cursor.getInputsForFrame(frame);
              if (showInputHistoryRef.current) {
                pushInputHistoryFrame(inputHistoryBufRef.current, p1);
              }
              stepGame(state, p1, FIXED_SIM_DT, p2, {isReplay: true});
            });
            replayFrameRef.current += 1;
            if (
              state.roundNumber !== prevRound &&
              state.phase === 'ROUND_INTRO' &&
              activeReplayData.checkpoints
            ) {
              const cp = activeReplayData.checkpoints.find(
                (c) =>
                  c.tick === replayFrameRef.current &&
                  c.roundNumber === state.roundNumber,
              );
              if (cp) {
                rng.setState(cp.rngState);
              }
            }
          }
        }
      } else if (!pausedRef.current) {
        const held = keysHeldRef.current;
        const touch = touchInputRef.current;
        const kb = keybindsRef.current;
        const recorder = recorderRef.current!;
        const shouldRecord = mode !== 'training' && !recorder.isFrozen();
        const stepOpts = shouldRecord
          ? {
              onResolvedInputs: (p1: InputState, p2: InputState) => {
                recorder.recordFrame(p1, p2);
              },
            }
          : undefined;

        const mult = isAiVsAi
          ? isCinematicMoment(state)
            ? 1
            : spectatorSpeedRef.current
          : 1;
        simAccumRef.current = Math.min(
          simAccumRef.current + dt * mult,
          FIXED_SIM_DT * 4,
        );

        const anyTouchActionPressed =
          touch.lightPressed ||
          touch.heavyPressed ||
          touch.kickPressed ||
          touch.grapplePressed ||
          touch.dodgePressed ||
          touch.skill1Pressed ||
          touch.skill2Pressed ||
          touch.skill3Pressed ||
          touch.surgePressed ||
          Boolean(touch.dashButtonPressed);

        if (anyTouchActionPressed) {
          if (state.phase === 'ROUND_INTRO' && state.introActive) {
            const skipped = withSeededRandom(rng, () => skipRound1Intro(state));
            if (skipped) {
              recorder.markIntroSkipped();
              skipInputLockUntilRef.current = now + 260;
              clearPendingInputs();
            }
          } else if (mode !== 'training' && state.phase === 'ROUND_END') {
            if (skipVictoryPose(state)) {
              recorder.markVictoryPoseSkipped();
              freezeReplaySnapshotRef.current(state);
              skipInputLockUntilRef.current = now + 260;
              clearPendingInputs();
            }
          }
        }
        const inputLocked = now < skipInputLockUntilRef.current;

        let firstSubstep = true;
        while (simAccumRef.current >= FIXED_SIM_DT) {
          simAccumRef.current -= FIXED_SIM_DT;
          const prevRound = state.roundNumber;
          const activeStepOpts =
            shouldRecord && !recorder.isFrozen() ? stepOpts : undefined;
          if (isLocalPvP) {
            const p1Left =
              isActionHeld(held, 'left', kb.p1, DEFAULT_KEYBINDS.p1) ||
              touch.left;
            const p1Right =
              isActionHeld(held, 'right', kb.p1, DEFAULT_KEYBINDS.p1) ||
              touch.right;
            const touchDashDir: -1 | 0 | 1 =
              !inputLocked && touch.dashButtonPressed
                ? p1Left && !p1Right
                  ? -1
                  : p1Right && !p1Left
                    ? 1
                    : state.p1.facing
                : 0;
            const p1Raw: InputState = {
              left: p1Left,
              right: p1Right,
              up:
                isActionHeld(held, 'up', kb.p1, DEFAULT_KEYBINDS.p1) ||
                touch.up,
              down:
                isActionHeld(held, 'down', kb.p1, DEFAULT_KEYBINDS.p1) ||
                touch.down,
              lightPressed:
                !inputLocked && (edgePressP1Ref.current.light || touch.lightPressed),
              heavyPressed:
                !inputLocked && (edgePressP1Ref.current.heavy || touch.heavyPressed),
              kickPressed:
                !inputLocked && (edgePressP1Ref.current.kick || touch.kickPressed),
              grapplePressed:
                !inputLocked &&
                (edgePressP1Ref.current.grapple || touch.grapplePressed),
              skill1Pressed:
                !inputLocked &&
                (edgePressP1Ref.current.skill1 || touch.skill1Pressed),
              skill2Pressed:
                !inputLocked &&
                (edgePressP1Ref.current.skill2 || touch.skill2Pressed),
              skill3Pressed:
                !inputLocked &&
                (edgePressP1Ref.current.skill3 || touch.skill3Pressed),
              surgePressed:
                !inputLocked && (edgePressP1Ref.current.surge || touch.surgePressed),
              assistPressed:
                !inputLocked &&
                (edgePressP1Ref.current.assist || Boolean(touch.assistPressed)),
              dashDir: inputLocked
                ? 0
                : edgePressP1Ref.current.dashDir !== 0
                  ? edgePressP1Ref.current.dashDir
                  : touch.dashDir !== 0
                    ? touch.dashDir
                    : touchDashDir,
              dodgePressed:
                !inputLocked &&
                (edgePressP1Ref.current.dodge || Boolean(touch.dodgePressed)),
            };
            const p2Raw: InputState = {
              left: isActionHeld(
                held,
                'left',
                kb.p2,
                DEFAULT_KEYBINDS.p2,
                P2_LEGACY_FALLBACKS,
              ),
              right: isActionHeld(
                held,
                'right',
                kb.p2,
                DEFAULT_KEYBINDS.p2,
                P2_LEGACY_FALLBACKS,
              ),
              up: isActionHeld(
                held,
                'up',
                kb.p2,
                DEFAULT_KEYBINDS.p2,
                P2_LEGACY_FALLBACKS,
              ),
              down: isActionHeld(
                held,
                'down',
                kb.p2,
                DEFAULT_KEYBINDS.p2,
                P2_LEGACY_FALLBACKS,
              ),
              lightPressed: !inputLocked && edgePressP2Ref.current.light,
              heavyPressed: !inputLocked && edgePressP2Ref.current.heavy,
              kickPressed: !inputLocked && edgePressP2Ref.current.kick,
              grapplePressed: !inputLocked && edgePressP2Ref.current.grapple,
              skill1Pressed: !inputLocked && edgePressP2Ref.current.skill1,
              skill2Pressed: !inputLocked && edgePressP2Ref.current.skill2,
              skill3Pressed: !inputLocked && edgePressP2Ref.current.skill3,
              surgePressed: !inputLocked && edgePressP2Ref.current.surge,
              assistPressed: !inputLocked && edgePressP2Ref.current.assist,
              dashDir: inputLocked ? 0 : edgePressP2Ref.current.dashDir,
              dodgePressed: !inputLocked && edgePressP2Ref.current.dodge,
            };
            if (firstSubstep) {
              edgePressP1Ref.current = {
                light: false,
                heavy: false,
                kick: false,
                grapple: false,
                dodge: false,
                skill1: false,
                skill2: false,
                skill3: false,
                surge: false,
                assist: false,
                dashDir: 0,
              };
              edgePressP2Ref.current = {
                light: false,
                heavy: false,
                kick: false,
                grapple: false,
                dodge: false,
                skill1: false,
                skill2: false,
                skill3: false,
                surge: false,
                assist: false,
                dashDir: 0,
              };
              touch.lightPressed = false;
              touch.heavyPressed = false;
              touch.kickPressed = false;
              touch.grapplePressed = false;
              touch.dodgePressed = false;
              touch.skill1Pressed = false;
              touch.skill2Pressed = false;
              touch.skill3Pressed = false;
              touch.surgePressed = false;
              touch.assistPressed = false;
              touch.dashButtonPressed = false;
              touch.dashDir = 0;
            }
            if (firstSubstep) {
              try {
                const pads = navigator.getGamepads ? navigator.getGamepads() : [];
                let pad0: Gamepad | null = null;
                let pad1: Gamepad | null = null;
                for (let pi = 0; pi < pads.length; pi++) {
                  const gp = pads[pi];
                  if (gp && gp.connected) {
                    if (!pad0) {
                      pad0 = gp;
                    } else {
                      pad1 = gp;
                      break;
                    }
                  }
                }
                if (pad0) {
                  const r1 = mergeGamepadIntoInput(pad0, gamepadP1Ref.current, p1Raw, now);
                  if (r1.pausePressed) applyPausedState((prev) => !prev);
                }
                if (pad1) {
                  const r2 = mergeGamepadIntoInput(pad1, gamepadP2Ref.current, p2Raw, now);
                  if (r2.pausePressed) applyPausedState((prev) => !prev);
                }
              } catch {
                // ignore
              }
            }
            const p1Use = firstSubstep ? p1Raw : stripEdges(p1Raw);
            const p2Use = firstSubstep ? p2Raw : stripEdges(p2Raw);
            withSeededRandom(rng, () => {
              stepGame(state, p1Use, FIXED_SIM_DT, p2Use, activeStepOpts);
            });
          } else if (isAiVsAi) {
            withSeededRandom(rng, () => {
              stepGame(
                state,
                spectatorEmptyInput,
                FIXED_SIM_DT,
                undefined,
                activeStepOpts,
              );
            });
          } else {
            const p1Left =
              isActionHeld(
                held,
                'left',
                kb.single,
                DEFAULT_KEYBINDS.single,
                SINGLE_LEGACY_FALLBACKS,
              ) || touch.left;
            const p1Right =
              isActionHeld(
                held,
                'right',
                kb.single,
                DEFAULT_KEYBINDS.single,
                SINGLE_LEGACY_FALLBACKS,
              ) || touch.right;
            const touchDashDir: -1 | 0 | 1 =
              !inputLocked && touch.dashButtonPressed
                ? p1Left && !p1Right
                  ? -1
                  : p1Right && !p1Left
                    ? 1
                    : state.p1.facing
                : 0;
            const rawInput: InputState = {
              left: p1Left,
              right: p1Right,
              up:
                isActionHeld(
                  held,
                  'up',
                  kb.single,
                  DEFAULT_KEYBINDS.single,
                  SINGLE_LEGACY_FALLBACKS,
                ) || touch.up,
              down:
                isActionHeld(
                  held,
                  'down',
                  kb.single,
                  DEFAULT_KEYBINDS.single,
                  SINGLE_LEGACY_FALLBACKS,
                ) || touch.down,
              lightPressed:
                !inputLocked && (edgePressP1Ref.current.light || touch.lightPressed),
              heavyPressed:
                !inputLocked && (edgePressP1Ref.current.heavy || touch.heavyPressed),
              kickPressed:
                !inputLocked && (edgePressP1Ref.current.kick || touch.kickPressed),
              grapplePressed:
                !inputLocked &&
                (edgePressP1Ref.current.grapple || touch.grapplePressed),
              skill1Pressed:
                !inputLocked &&
                (edgePressP1Ref.current.skill1 || touch.skill1Pressed),
              skill2Pressed:
                !inputLocked &&
                (edgePressP1Ref.current.skill2 || touch.skill2Pressed),
              skill3Pressed:
                !inputLocked &&
                (edgePressP1Ref.current.skill3 || touch.skill3Pressed),
              surgePressed:
                !inputLocked && (edgePressP1Ref.current.surge || touch.surgePressed),
              assistPressed:
                !inputLocked &&
                (edgePressP1Ref.current.assist || Boolean(touch.assistPressed)),
              dashDir: inputLocked
                ? 0
                : edgePressP1Ref.current.dashDir !== 0
                  ? edgePressP1Ref.current.dashDir
                  : touch.dashDir !== 0
                    ? touch.dashDir
                    : touchDashDir,
              dodgePressed:
                !inputLocked &&
                (edgePressP1Ref.current.dodge || Boolean(touch.dodgePressed)),
            };
            if (firstSubstep) {
              edgePressP1Ref.current = {
                light: false,
                heavy: false,
                kick: false,
                grapple: false,
                dodge: false,
                skill1: false,
                skill2: false,
                skill3: false,
                surge: false,
                assist: false,
                dashDir: 0,
              };
              touch.lightPressed = false;
              touch.heavyPressed = false;
              touch.kickPressed = false;
              touch.grapplePressed = false;
              touch.dodgePressed = false;
              touch.skill1Pressed = false;
              touch.skill2Pressed = false;
              touch.skill3Pressed = false;
              touch.surgePressed = false;
              touch.assistPressed = false;
              touch.dashButtonPressed = false;
              touch.dashDir = 0;
            }
            if (firstSubstep) {
              try {
                const pads = navigator.getGamepads ? navigator.getGamepads() : [];
                for (let pi = 0; pi < pads.length; pi++) {
                  const gp = pads[pi];
                  if (gp && gp.connected) {
                    const r1 = mergeGamepadIntoInput(gp, gamepadP1Ref.current, rawInput, now);
                    if (r1.pausePressed) applyPausedState((prev) => !prev);
                    break;
                  }
                }
              } catch {
                // ignore
              }
              if (mode === 'training' && showInputHistoryRef.current) {
                pushInputHistoryFrame(inputHistoryBufRef.current, rawInput);
              }
            }
            const useInput = firstSubstep ? rawInput : stripEdges(rawInput);
            let p1SimInput = useInput;
            let p2SimOverride: InputState | undefined;
            if (mode === 'training') {
              const rec = dummyRecStateRef.current;
              if (rec.mode === 'recording') {
                if (rec.tick < DUMMY_RECORD_MAX_TICKS) {
                  copyInputStateInto(dummyRecBufferRef.current[rec.tick], useInput);
                  rec.tick += 1;
                }
                p1SimInput = spectatorEmptyInput;
                p2SimOverride = useInput;
                if (rec.tick >= DUMMY_RECORD_MAX_TICKS) {
                  rec.mode = 'looping';
                  rec.length = DUMMY_RECORD_MAX_TICKS;
                  rec.tick = 0;
                  rec.pauseTicks = DUMMY_LOOP_PAUSE_TICKS;
                  clearPendingInputs();
                  setDummyRecUiMode('looping');
                }
              } else if (rec.mode === 'looping' && rec.length > 0) {
                if (rec.pauseTicks > 0) {
                  rec.pauseTicks -= 1;
                  p2SimOverride = spectatorEmptyInput;
                } else {
                  p2SimOverride = dummyRecBufferRef.current[rec.tick] ?? spectatorEmptyInput;
                  rec.tick += 1;
                  if (rec.tick >= rec.length) {
                    rec.tick = 0;
                    rec.pauseTicks = DUMMY_LOOP_PAUSE_TICKS;
                  }
                }
              }
            }
            withSeededRandom(rng, () => {
              stepGame(
                state,
                p1SimInput,
                FIXED_SIM_DT,
                p2SimOverride,
                activeStepOpts,
              );
            });
          }

          if (shouldRecord && !recorder.isFrozen()) {
            recorder.advanceFrame();
            if (state.roundNumber !== prevRound && state.phase === 'ROUND_INTRO') {
              recorder.addCheckpoint({
                tick: recorder.frame,
                roundNumber: state.roundNumber,
                p1RoundsWon: state.p1.roundsWon,
                p2RoundsWon: state.p2.roundsWon,
                p1X: state.p1.x,
                p2X: state.p2.x,
                rngState: rng.getState(),
              });
            }
            if (state.phase === 'MATCH_END') {
              freezeReplaySnapshotRef.current(state);
            }
          }
          firstSubstep = false;
          if (isAiVsAi && isCinematicMoment(state)) {
            simAccumRef.current = Math.min(simAccumRef.current, FIXED_SIM_DT);
            break;
          }
        }

        const pending = drainPendingStats(state);
        if (pending) {
          onRecordStatsRef.current?.(pending);
        }

        // Interactive Combo Trials step evaluation (training mode, zero per-frame React re-renders)
        if (state.mode === 'training' && comboTrialsOpenRef.current) {
          const list =
            COMBO_TRIALS_BY_FIGHTER[state.p1.style as PlayableElementStyle] ??
            COMBO_TRIALS_BY_FIGHTER.fire;
          const curTrial = list[activeTrialIdxRef.current] ?? list[0];
          const ev = state.lastP1HitEvent;
          if (ev && ev.seq !== lastProcessedHitSeqRef.current) {
            lastProcessedHitSeqRef.current = ev.seq;
            if (!trialCompletedRef.current) {
              const expected = curTrial.steps[trialStepIdxRef.current];
              if (expected && expected.matches(ev)) {
                const nextStep = trialStepIdxRef.current + 1;
                if (nextStep >= curTrial.steps.length) {
                  trialStepIdxRef.current = curTrial.steps.length;
                  trialCompletedRef.current = true;
                  setTrialStepIdx(curTrial.steps.length);
                  setTrialCompletedBanner(true);
                  sound.playGong(false, false);
                  onCompleteTrialRef.current?.(curTrial.id);
                } else {
                  trialStepIdxRef.current = nextStep;
                  setTrialStepIdx(nextStep);
                }
              } else if (curTrial.steps[0]?.matches(ev)) {
                trialStepIdxRef.current = 1;
                setTrialStepIdx(1);
              } else if (trialStepIdxRef.current > 0) {
                trialStepIdxRef.current = 0;
                setTrialStepIdx(0);
              }
            }
          } else if (
            !trialCompletedRef.current &&
            trialStepIdxRef.current > 0 &&
            !state.p1Combo.isActive &&
            state.p2.action !== 'hitstun' &&
            state.p2.action !== 'stunned' &&
            state.p2.action !== 'knockdown'
          ) {
            trialStepIdxRef.current = 0;
            setTrialStepIdx(0);
          }
        }
      }

      const frameCap60 = getFrameRateCapMode() === '60fps' || isMobileTouchDevice();
      const shouldRenderCanvas =
        !frameCap60 ||
        lastRenderTimeMs === 0 ||
        now - lastRenderTimeMs >= 1000 / 60 - 0.5;

      if (shouldRenderCanvas) {
        lastRenderTimeMs = now;
        syncCanvasDpr(
          canvas,
          ctx,
          ARENA_WIDTH,
          ARENA_HEIGHT,
          getEffectiveCanvasDprCap(),
        );
        const isSimPaused =
          pausedRef.current ||
          (Boolean(activeReplayData) && !replayPlayingRef.current);
        const renderAlpha = isSimPaused
          ? 1
          : Math.max(0, Math.min(1, simAccumRef.current / FIXED_SIM_DT));
        renderGameFrame(ctx, state, cachedTextScale, renderAlpha);
        if (
          (mode === 'training' || isReplayMode) &&
          showInputHistoryRef.current
        ) {
          drawInputHistoryTape(ctx, inputHistoryBufRef.current, ARENA_HEIGHT);
        }

        if (mode === 'training' && state.training.showHitAdvantage && !isReplayMode) {
          const latestAdv = state.lastFrameAdvantage;
          if (
            latestAdv &&
            latestAdv.seq !== frameAdvantageRef.current?.seq
          ) {
            frameAdvantageRef.current = {
              seq: latestAdv.seq,
              frames: latestAdv.frames,
              x: latestAdv.x,
              y: latestAdv.y,
              isBlock: latestAdv.isBlock,
              age: 0,
            };
          } else if (frameAdvantageRef.current && !isSimPaused) {
            frameAdvantageRef.current.age += dt;
            if (frameAdvantageRef.current.age >= 2.2) {
              frameAdvantageRef.current = null;
            }
          }
          if (frameAdvantageRef.current) {
            drawFrameAdvantageBadge(
              ctx,
              frameAdvantageRef.current,
              ARENA_WIDTH,
              ARENA_HEIGHT,
            );
          }
        } else if (frameAdvantageRef.current !== null) {
          frameAdvantageRef.current = null;
        }

        if (mode === 'training' && !isReplayMode && dummyRecStateRef.current.mode !== 'idle') {
          const rec = dummyRecStateRef.current;
          const isRec = rec.mode === 'recording';
          const remSec = ((DUMMY_RECORD_MAX_TICKS - rec.tick) / 60).toFixed(1);
          const label = isRec ? `REC DUMMY ${remSec}s` : 'LOOP DUMMY';
          ctx.save();
          ctx.font = '700 13px "Chakra Petch", system-ui, sans-serif';
          const textW = ctx.measureText(label).width;
          const boxW = Math.ceil(textW + 34);
          const boxH = 26;
          const boxX = Math.round(ARENA_WIDTH * 0.5 - boxW * 0.5);
          const boxY = 128;
          ctx.fillStyle = 'rgba(10, 6, 8, 0.86)';
          ctx.strokeStyle = isRec ? 'rgba(244, 63, 94, 0.85)' : 'rgba(45, 212, 191, 0.8)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxW, boxH, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isRec ? '#f43f5e' : '#2dd4bf';
          ctx.beginPath();
          ctx.arc(boxX + 14, boxY + boxH * 0.5, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = isRec ? '#ffe4e6' : '#ccfbf1';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, boxX + 24, boxY + boxH * 0.5 + 0.5);
          ctx.restore();
        }
      }

      // Direct native-refresh GPU-composited DOM bar & combo fade updates (zero React re-renders)
      const refs = hudLiveRefs.current;
      const p1 = state.p1;
      const p2 = state.p2;
      if (refs.p1HpBar) {
        const s = Math.max(0, Math.min(1, p1.hp / Math.max(1, p1.maxHp)));
        refs.p1HpBar.style.transform = `scaleX(${s})`;
      }
      if (refs.p1TrailBar) {
        const s = Math.max(
          0,
          Math.min(1, p1.displayHp / Math.max(1, p1.maxHp)),
        );
        refs.p1TrailBar.style.transform = `scaleX(${s})`;
      }
      if (refs.p1EnergyBar) {
        const s = Math.max(
          0,
          Math.min(1, p1.energy / Math.max(1, p1.maxEnergy)),
        );
        refs.p1EnergyBar.style.transform = `scaleX(${s})`;
      }
      if (refs.p2HpBar) {
        const s = Math.max(0, Math.min(1, p2.hp / Math.max(1, p2.maxHp)));
        refs.p2HpBar.style.transform = `scaleX(${s})`;
      }
      if (refs.p2TrailBar) {
        const s = Math.max(
          0,
          Math.min(1, p2.displayHp / Math.max(1, p2.maxHp)),
        );
        refs.p2TrailBar.style.transform = `scaleX(${s})`;
      }
      if (refs.p2EnergyBar) {
        const s = Math.max(
          0,
          Math.min(1, p2.energy / Math.max(1, p2.maxEnergy)),
        );
        refs.p2EnergyBar.style.transform = `scaleX(${s})`;
      }
      const c1 = state.p1Combo;
      if (refs.p1ComboBar) {
        const ratio = c1.isActive
          ? Math.max(
              0,
              Math.min(1, c1.linkTimer / Math.max(0.01, c1.linkMaxDuration)),
            )
          : 0;
        refs.p1ComboBar.style.transform = `scaleX(${ratio})`;
      }
      if (refs.p1ComboRoot) {
        const op =
          c1.isActive || c1.holdTimer > 0
            ? 1
            : Math.max(0, Math.min(1, c1.fadeTimer / 0.35));
        refs.p1ComboRoot.style.opacity = `${op}`;
      }
      const c2 = state.p2Combo;
      if (refs.p2ComboBar) {
        const ratio = c2.isActive
          ? Math.max(
              0,
              Math.min(1, c2.linkTimer / Math.max(0.01, c2.linkMaxDuration)),
            )
          : 0;
        refs.p2ComboBar.style.transform = `scaleX(${ratio})`;
      }
      if (refs.p2ComboRoot) {
        const op =
          c2.isActive || c2.holdTimer > 0
            ? 1
            : Math.max(0, Math.min(1, c2.fadeTimer / 0.35));
        refs.p2ComboRoot.style.opacity = `${op}`;
      }

      const curPulse1 = state.ai1InputLog.pulseSeq;
      const curPulse2 = state.ai2InputLog.pulseSeq;
      const trackP1Input =
        (activeReplayData && replayShowTapsRef.current) ||
        (!activeReplayData && isAiVsAi && spectatorShowTapsRef.current);
      const trackP2Input =
        trackP1Input ||
        (!activeReplayData &&
          !isLocalPvP &&
          !isAiVsAi &&
          showAiInputDisplayRef.current);
      const inputTriggered =
        (trackP1Input && curPulse1 !== lastPulse1) ||
        (trackP2Input && curPulse2 !== lastPulse2);

      const q10 = (v: number) => (v > 0 ? Math.ceil(v * 10) : 0);
      const c1Vis =
        c1.hits >= 2 && (c1.isActive || c1.holdTimer > 0 || c1.fadeTimer > 0)
          ? 1
          : 0;
      const c2Vis =
        c2.hits >= 2 && (c2.isActive || c2.holdTimer > 0 || c2.fadeTimer > 0)
          ? 1
          : 0;
      const hudKey =
        `${state.phase}|${state.roundNumber}|${Math.ceil(state.roundTimer)}|` +
        `${state.arcadeStage}|${state.survivalStreak}|${state.bannerText}|${state.bannerSubtext}|` +
        `${state.isPerfectRoundBanner ? 1 : 0}|${state.announcer?.id ?? ''}|` +
        `${state.disarmBannerTimer > 0 ? state.disarmBannerText : ''}|` +
        `${state.superFreeze !== null ? 1 : 0}|${state.introActive ? 1 : 0}|` +
        `${state.winnerId ?? ''}|` +
        `${Math.ceil(p1.hp)}|${Math.floor((p1.energy / Math.max(1, p1.maxEnergy)) * 100)}|` +
        `${p1.roundsWon}|${p1.disarmTimer > 0 ? 1 : 0}|${p1.secondWindUsed ? 1 : 0}|` +
        `${q10(p1.ironWillCooldown)}|${q10(p1.disarmTimer)}|` +
        `${q10(p1.skillCooldowns[0])},${q10(p1.skillCooldowns[1])},${q10(p1.skillCooldowns[2])}|${q10(p1.counterStanceTimer)}|${q10(p1.stoneArmorTimer)}|` +
        `${q10(p1.glacialMirrorTimer)}|${q10(p1.chillTimer)}|${q10(p1.burnTimer)}|${q10(p1.crackedGuardTimer)}|${q10(p1.soakedTimer)}|${q10(p1.tailwindTimer)}|${q10(p1.shockTimer)}|${q10(p1.dazzleTimer)}|${q10(p1.voidSiphonTimer)}|${q10(p1.entangleTimer)}|${q10(p1.bleedTimer)}|${q10(p1.meltdownTimer)}|${q10(p1.venomTimer)}|${p1.mistSlowTimer > 0 ? 1 : 0}|${q10(p1.dodgeCooldown)}|` +
        `${Math.ceil(p2.hp)}|${Math.floor((p2.energy / Math.max(1, p2.maxEnergy)) * 100)}|` +
        `${p2.roundsWon}|${p2.disarmTimer > 0 ? 1 : 0}|${p2.voidStance ?? ''}|${p2.secondWindUsed ? 1 : 0}|` +
        `${q10(p2.ironWillCooldown)}|${q10(p2.disarmTimer)}|` +
        `${q10(p2.skillCooldowns[0])},${q10(p2.skillCooldowns[1])},${q10(p2.skillCooldowns[2])}|${q10(p2.counterStanceTimer)}|${q10(p2.stoneArmorTimer)}|` +
        `${q10(p2.glacialMirrorTimer)}|${q10(p2.chillTimer)}|${q10(p2.burnTimer)}|${q10(p2.crackedGuardTimer)}|${q10(p2.soakedTimer)}|${q10(p2.tailwindTimer)}|${q10(p2.shockTimer)}|${q10(p2.dazzleTimer)}|${q10(p2.voidSiphonTimer)}|${q10(p2.entangleTimer)}|${q10(p2.bleedTimer)}|${q10(p2.meltdownTimer)}|${q10(p2.venomTimer)}|${p2.mistSlowTimer > 0 ? 1 : 0}|${q10(p2.dodgeCooldown)}|` +
        `${c1Vis}:${c1.hits}:${c1.hitPulseId}:${c1.isActive ? 1 : 0}:${c1.totalDamage}:${c1.isNewRecord ? 1 : 0}:${c1.dynamicBonusTriggered ? 1 : 0}|` +
        `${c2Vis}:${c2.hits}:${c2.hitPulseId}:${c2.isActive ? 1 : 0}:${c2.totalDamage}:${c2.isNewRecord ? 1 : 0}:${c2.dynamicBonusTriggered ? 1 : 0}|` +
        `${q10(p1.assistCooldown)}:${q10(p2.assistCooldown)}|${state.koFinisherCam ? 1 : 0}|` +
        `${state.raid ? `${Math.ceil(state.raid.shield)}:${state.raid.phase}:${q10(state.raid.staggerTimer)}` : ''}|` +
        `${state.weatherPreset}|${state.bossPhase2Awakened ? 1 : 0}|${state.bossPhase2Timer > 0 ? 1 : 0}|` +
        `${trackP1Input ? curPulse1 : 0}:${trackP2Input ? curPulse2 : 0}`;

      if (inputTriggered || hudKey !== lastHudKey) {
        lastHudKey = hudKey;
        lastPulse1 = curPulse1;
        lastPulse2 = curPulse2;
        setHud(extractHUDSnapshot(state));
      }

      // Single-slot replacement callout queue: newer callouts immediately replace active ones
      const cSlot = calloutSlotRef.current;
      if (state.phase !== 'FIGHTING') {
        cSlot.slotKey = '';
        cSlot.prevAnnId = null;
        cSlot.prevDisarmActive = false;
        cSlot.prevPhase2Active = false;
      } else if (!pausedRef.current && state.superFreeze === null) {
        if (cSlot.slotKey) {
          cSlot.elapsedMs += Math.min(50, rawDeltaMs);
        }

        const ann = state.announcer;
        const annId = ann ? ann.id : null;
        const disarmActive = state.disarmBannerTimer > 0;
        const phase2Active = state.bossPhase2Timer > 0;

        if (ann && annId !== cSlot.prevAnnId) {
          cSlot.slotKey = `ann-${ann.id}`;
          cSlot.kind = ann.kind;
          cSlot.title = ann.title;
          cSlot.subtitle = ann.subtitle;
          cSlot.elapsedMs = 0;
          cSlot.durationMs = Math.max(850, ann.duration * 1000);
        } else if (disarmActive && !cSlot.prevDisarmActive) {
          cSlot.slotKey = `disarm-${state.nextEntityId}-${Math.round(state.elapsed * 60)}`;
          cSlot.kind = 'disarm';
          cSlot.title = 'DISARMED!';
          cSlot.subtitle = state.disarmBannerText
            ? `${state.disarmBannerText} · 8s Unarmed Combat`
            : '8s Unarmed Combat';
          cSlot.elapsedMs = 0;
          cSlot.durationMs = 1250;
        } else if (phase2Active && !cSlot.prevPhase2Active) {
          cSlot.slotKey = `phase2-${state.roundNumber}-${state.arcadeStage}`;
          cSlot.kind = 'phase2';
          cSlot.title = 'PHASE II • AWAKENED';
          cSlot.subtitle = `Blood Eclipse · ${state.p2.name} Unleashed`;
          cSlot.elapsedMs = 0;
          cSlot.durationMs = 1250;
        }

        cSlot.prevAnnId = annId;
        cSlot.prevDisarmActive = disarmActive;
        cSlot.prevPhase2Active = phase2Active;

        if (cSlot.slotKey && cSlot.elapsedMs >= cSlot.durationMs) {
          cSlot.slotKey = '';
        }

        if (calloutBannerElRef.current && cSlot.slotKey) {
          const remMs = Math.max(0, cSlot.durationMs - cSlot.elapsedMs);
          calloutBannerElRef.current.style.opacity = String(
            Math.min(1, remMs / 300),
          );
        }
      }

      if (cSlot.slotKey !== lastCalloutKey) {
        lastCalloutKey = cSlot.slotKey;
        setActiveCallout(
          cSlot.slotKey
            ? {
                slotKey: cSlot.slotKey,
                kind: cSlot.kind,
                title: cSlot.title,
                subtitle: cSlot.subtitle,
              }
            : null,
        );
      }

      if (activeReplayData) {
        replayUiAccum += dt;
        if (replayUiAccum >= 0.1) {
          replayUiAccum = 0;
          setReplayDisplayFrame(replayFrameRef.current);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (resizeRafId !== null) window.cancelAnimationFrame(resizeRafId);
      if (resizeTimerId !== null) window.clearTimeout(resizeTimerId);
      canvasResizeObserver?.disconnect();
      window.removeEventListener('resize', syncArenaCanvasViewport);
      window.removeEventListener('orientationchange', handleOrientationCanvasSync);
      window.visualViewport?.removeEventListener('resize', syncArenaCanvasViewport);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (!replayDataRef.current && gameRef.current) {
        const remaining = drainPendingStats(gameRef.current);
        if (remaining) {
          onRecordStatsRef.current?.(remaining);
        }
      }
    };
  }, [mode]);

  // Unified multi-track procedural BGM & dynamic low-HP / final-round climax
  const isMatchDecidingRound =
    hud.p1.roundsWon + 1 >= hud.roundsToWin ||
    hud.p2.roundsWon + 1 >= hud.roundsToWin;
  const isFinalDecidingRound =
    hud.roundsToWin > 1 &&
    hud.p1.roundsWon === hud.roundsToWin - 1 &&
    hud.p2.roundsWon === hud.roundsToWin - 1;
  const isLowHpClimax =
    (hud.p1.maxHp > 0 && hud.p1.hp / hud.p1.maxHp < 0.25) ||
    (hud.p2.maxHp > 0 && hud.p2.hp / hud.p2.maxHp < 0.25);
  const lowHpTension =
    hud.phase === 'FIGHTING' && isMatchDecidingRound && isLowHpClimax;
  const bgmClimaxActive =
    hud.phase === 'FIGHTING' && (isFinalDecidingRound || isLowHpClimax);

  const isSoloPlayerMode = mode !== 'local_pvp' && mode !== 'ai_vs_ai';
  const isFinalsMatch = Boolean(
    tournamentMatchLabel?.toLowerCase().includes('final'),
  );
  let matchBgmTrack: BgmTrackId;
  if (paused && (movelistOpen || keybindsOpen || touchCustomizerOpen)) {
    matchBgmTrack = 'prep';
  } else if (hud.phase === 'MATCH_END') {
    const won = isSoloPlayerMode
      ? hud.winnerId === 'p1'
      : hud.winnerId === 'p1' || hud.winnerId === 'p2';
    matchBgmTrack = won ? 'victory' : 'defeat';
  } else if (mode === 'training') {
    matchBgmTrack = 'training';
  } else if (
    hud.isBossMatch ||
    mode === 'eclipse_raid' ||
    isFinalsMatch ||
    (isSoloPlayerMode && hud.p2.style === 'void')
  ) {
    matchBgmTrack = 'boss';
  } else {
    matchBgmTrack = 'battle';
  }

  const isPauseMenuOpen =
    paused && !(movelistOpen || keybindsOpen || touchCustomizerOpen);
  const matchBgmDucked =
    !isPauseMenuOpen &&
    isReplayMode &&
    !replayPlaying &&
    !replayFinished &&
    hud.phase !== 'MATCH_END';

  useBgmSync({
    track: matchBgmTrack,
    ducked: matchBgmDucked,
    pauseDucked: isPauseMenuOpen,
    paused: false,
    lowHpTension:
      (matchBgmTrack === 'battle' || matchBgmTrack === 'boss') && lowHpTension,
    climaxLayer:
      (matchBgmTrack === 'battle' || matchBgmTrack === 'boss') && bgmClimaxActive,
    bossIntensified: hud.bossPhase2Awakened,
  });

  // Automatically open Arcade Champion screen after Slow-Motion KO finishes against Sovereign Kurai
  useEffect(() => {
    if (
      mode === 'arcade' &&
      hud.isBossMatch &&
      hud.phase === 'MATCH_END' &&
      hud.winnerId === 'p1' &&
      !bossVictoryHandledRef.current
    ) {
      if (!isReplayMode) {
        bossVictoryHandledRef.current = true;
        onArcadeStageWin?.();
      }
    }
  }, [isReplayMode, mode, hud.isBossMatch, hud.phase, hud.winnerId, onArcadeStageWin]);

  // Emit Mastery XP, Dojo Bounty progress, and Eclipse Raid clear once per completed match
  useEffect(() => {
    if (
      isReplayMode ||
      mode === 'training' ||
      mode === 'ai_vs_ai' ||
      hud.phase !== 'MATCH_END' ||
      bountyReportedRef.current
    ) {
      return;
    }
    const state = gameRef.current;
    if (!state) return;
    bountyReportedRef.current = true;
    const won = state.winnerId === 'p1';
    const bt = state.bountyTracker;
    const p1Stats = state.combatStats.p1;
    const isRaid = state.mode === 'eclipse_raid' && Boolean(state.raid);
    const fighter: PlayableElementStyle = PLAYABLE_STYLES.includes(
      state.p1.style as PlayableElementStyle,
    )
      ? (state.p1.style as PlayableElementStyle)
      : 'fire';
    onMatchBountyReport?.({
      fighter,
      won,
      wonRoundNoChip: bt.p1WonRoundNoChip,
      landedSkill1: bt.p1LandedSkill1,
      landedSkill2: bt.p1LandedSkill2,
      landedSkill3: bt.p1LandedSkill3,
      finishedWithSurge: bt.p1FinishedWithSurge,
      highestCombo: p1Stats.highestCombo,
      criticalHits: p1Stats.criticalHits,
      defeatedBossOrRaid: won && (state.isBossMatch || isRaid),
      shatteredRaidShield: bt.p1ShatteredRaidShield,
      usedCrewAssist: bt.p1UsedCrewAssist,
    });
    if (isRaid && won && state.raid) {
      onRaidVictory?.(state.raid.bossId, state.raid.difficulty);
    }
  }, [isReplayMode, mode, hud.phase, onMatchBountyReport, onRaidVictory]);

  const currentBehaviorLabel =
    DUMMY_BEHAVIOR_OPTIONS.find(
      (opt) => opt.id === hud.training.dummyBehavior,
    )?.label ?? 'Stand Still';

  const initialMovelistTab: MovelistTabId =
    p1Style === 'void' ? 'universal' : p1Style;

  const showTouchControls =
    !isReplayMode &&
    mode !== 'ai_vs_ai' &&
    hud.phase !== 'MATCH_END' &&
    isMobileTablet &&
    touchUiMode !== 'off';

  const handleArenaPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isReplayMode || pausedRef.current) return;
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    const state = gameRef.current!;
    if (state.phase === 'ROUND_INTRO' && state.introActive) {
      sound.unlock();
      const skipped = rngRef.current
        ? withSeededRandom(rngRef.current, () => skipRound1Intro(state))
        : skipRound1Intro(state);
      if (skipped) {
        recorderRef.current?.markIntroSkipped();
        skipInputLockUntilRef.current = performance.now() + 260;
        clearPendingInputs();
        setHud(extractHUDSnapshot(state));
      }
      return;
    }
    if (mode !== 'training' && state.phase === 'ROUND_END') {
      sound.unlock();
      if (skipVictoryPose(state)) {
        recorderRef.current?.markVictoryPoseSkipped();
        freezeReplaySnapshot(state);
        skipInputLockUntilRef.current = performance.now() + 260;
        clearPendingInputs();
        setHud(extractHUDSnapshot(state));
      }
    }
  };

  return (
    <div
      onPointerDown={handleArenaPointerDown}
      className={`relative w-full screen-dvh bg-[#09070a] flex items-center justify-center overflow-hidden select-none ${
        movelistOpen || keybindsOpen || touchCustomizerOpen || paused
          ? 'touch-auto'
          : 'touch-none'
      }`}
    >
      {/* Scaled 16:9 Arena Canvas (Fixed 1280x720 Logical Coordinates) */}
      <div
        ref={arenaCanvasWrapRef}
        className="relative w-full max-w-[177.78dvh] max-h-[56.25dvw] aspect-video shadow-2xl overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          width={ARENA_WIDTH}
          height={ARENA_HEIGHT}
          className="w-full h-full block touch-none"
        />

        {/* Single-Slot Center Callout Banner (Lowered Below Top HUD & Non-Stacking) */}
        {activeCallout &&
          hud.phase === 'FIGHTING' &&
          !paused &&
          !hud.isSuperFreeze && (
            <div
              className={`pointer-events-none absolute inset-x-0 hud-callout-safe flex justify-center z-20 px-4 ${
                showFpsCounter ? 'mt-3' : ''
              }`}
            >
              {activeCallout.kind === 'phase2' ? (
                <div
                  key={activeCallout.slotKey}
                  ref={calloutBannerElRef}
                  className="animate-combo-pop px-5 py-1.5 sm:px-7 sm:py-2 rounded-lg bg-[#1d060f]/94 border border-rose-400/75 text-center shadow-[0_0_24px_rgba(225,29,72,0.45)]"
                >
                  <div className="font-display text-announcer-title font-black tracking-[0.22em] uppercase text-rose-300 whitespace-nowrap">
                    {activeCallout.title}
                  </div>
                  <div className="mt-0.5 text-announcer-sub font-bold tracking-[0.16em] uppercase text-fuchsia-200/90">
                    {activeCallout.subtitle}
                  </div>
                </div>
              ) : activeCallout.kind === 'disarm' ? (
                <div
                  key={activeCallout.slotKey}
                  ref={calloutBannerElRef}
                  className="animate-combo-pop px-4 py-1.5 sm:px-6 sm:py-2 rounded-lg bg-gradient-to-r from-red-950/90 via-[#1b0d12]/92 to-amber-950/90 border border-yellow-300/55 shadow-[0_0_28px_rgba(250,204,21,0.35)] text-center"
                >
                  <div className="font-display text-announcer-title font-black tracking-[0.2em] uppercase text-yellow-300 whitespace-nowrap">
                    {activeCallout.title}
                  </div>
                  {activeCallout.subtitle && (
                    <div className="mt-0.5 text-announcer-sub font-bold tracking-[0.16em] uppercase text-amber-100/90">
                      {activeCallout.subtitle}
                    </div>
                  )}
                </div>
              ) : (
                (() => {
                  const theme = ANNOUNCER_STYLES[activeCallout.kind];
                  return (
                    <div
                      key={activeCallout.slotKey}
                      ref={calloutBannerElRef}
                      className={`animate-announcer-brush relative px-6 sm:px-9 py-1.5 sm:py-2 text-center transition-opacity duration-75 ${theme.glow}`}
                    >
                      <svg
                        viewBox="0 0 420 74"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                      >
                        <path
                          d="M18 14 L398 6 L414 26 L388 33 L406 58 L24 66 L6 46 L26 36 Z"
                          fill={theme.brushFill}
                          fillOpacity="0.9"
                        />
                        <path
                          d="M22 15 L394 8 M30 62 L398 55"
                          stroke={theme.accentStroke}
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="relative">
                        <div
                          className={`font-display text-announcer-title font-black tracking-[0.16em] sm:tracking-[0.18em] uppercase whitespace-nowrap ${theme.titleClass}`}
                        >
                          {activeCallout.title}
                        </div>
                        <div
                          className={`text-announcer-sub font-semibold tracking-[0.14em] uppercase ${theme.subClass}`}
                        >
                          {activeCallout.subtitle}
                        </div>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          )}

        {/* Center Round / KO / Perfect Round Banner */}
        {hud.bannerText && hud.phase !== 'MATCH_END' && !paused && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center z-20 px-4">
            <div
              className={`max-w-[92%] px-5 py-2.5 sm:px-8 sm:py-4 rounded-xl text-center ${
                hud.isPerfectRoundBanner
                  ? 'animate-announcer-brush bg-gradient-to-r from-amber-950/88 via-[#180d0b]/92 to-amber-950/88 border border-amber-300/65 shadow-[0_0_40px_rgba(251,191,36,0.38)]'
                  : 'bg-black/55 border border-amber-200/20'
              }`}
            >
              <div
                className={`font-display font-extrabold tracking-widest ${
                  hud.isPerfectRoundBanner
                    ? 'text-banner-vs text-amber-300'
                    : hud.bannerText.includes(' VS ')
                      ? 'text-banner-vs text-amber-50'
                      : 'text-banner-main text-amber-50'
                }`}
              >
                {hud.bannerText}
              </div>
              {hud.bannerSubtext && (
                <div
                  className={`mt-1 text-banner-sub font-semibold tracking-[0.18em] sm:tracking-[0.2em] uppercase ${
                    hud.isPerfectRoundBanner
                      ? 'text-yellow-100'
                      : 'text-amber-200/85'
                  }`}
                >
                  {hud.bannerSubtext}
                </div>
              )}
              {!isReplayMode &&
                mode !== 'training' &&
                hud.phase === 'ROUND_END' &&
                (mode === 'survival'
                  ? hud.p2.roundsWon >= hud.roundsToWin
                  : hud.crew?.active
                    ? !hud.crew.p1Team.some(
                        (m, idx) =>
                          !m.defeated &&
                          !(idx === hud.crew!.p1Index && hud.p1.hp <= 0),
                      ) ||
                      !hud.crew.p2Team.some(
                        (m, idx) =>
                          !m.defeated &&
                          !(idx === hud.crew!.p2Index && hud.p2.hp <= 0),
                      )
                    : hud.p1.roundsWon >= hud.roundsToWin ||
                      hud.p2.roundsWon >= hud.roundsToWin) && (
                  <div className="mt-2 inline-block px-3 py-1 rounded-full bg-black/75 border border-amber-200/35 text-announcer-sub font-semibold tracking-[0.18em] uppercase text-amber-50 shadow-md">
                    {showTouchControls || isMobileTablet
                      ? 'Tap Anywhere to Skip Victory Pose'
                      : 'Tap Anywhere or Press Attack to Skip Victory Pose'}
                  </div>
                )}
            </div>
            {hud.isRound1Intro && !isReplayMode && (
              <>
                <div className="mt-2.5 text-announcer-sub font-medium tracking-[0.18em] uppercase text-amber-100/75">
                  {showTouchControls
                    ? 'Tap Any Button or Arena to Skip'
                    : 'Press Attack, Space, or Tap to Skip'}
                </div>
                {matchupTipsEnabled &&
                  mode !== 'training' &&
                  (() => {
                    const tip = getMatchupTip(
                      hud.p2.style as PlayableElementStyle | 'void',
                      hud.raid?.bossId,
                    );
                    return (
                      <div className="mt-2.5 max-w-[92%] sm:max-w-xl px-3.5 py-2 rounded-lg bg-[#120b10]/90 border border-amber-300/35 text-center shadow-lg">
                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300">
                          {tip.title} · Debuff: <span className="text-rose-200">{tip.debuff}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-amber-50/90 leading-snug">
                          Counter: {tip.counter}
                        </div>
                      </div>
                    );
                  })()}
              </>
            )}
          </div>
        )}
      </div>

      {/* Symmetrical Top HUD (Viewport-Anchored so Portrait Phones Never Crush Arena Fighters) */}
      <MatchHUD
        hud={hud}
        keybinds={keybinds}
        comboHudMode={comboHudMode}
        touchControlsVisible={showTouchControls}
        showFpsCounter={showFpsCounter}
        isReplayMode={isReplayMode}
        liveRefs={hudLiveRefs}
        p1MasteryXp={p1MasteryXp}
        p1NameplateStyle={
          (
            (replayData?.p1CosmeticsMap ?? p1CosmeticsMap) as
              | Partial<Record<ElementStyle, FighterCosmetics>>
              | undefined
          )?.[hud.p1.style]?.nameplateStyle
        }
        onPause={() => applyPausedState((prev) => !prev)}
      />

      {/* Dismissible Mobile Portrait Landscape Recommendation Banner (auto-hidden in Landscape) */}
      {isNarrowPortrait && isMobileTablet && !landscapeHintDismissed && (
        <div className="absolute top-[152px] inset-x-3 z-[25] flex justify-center pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#181014]/92 border border-amber-300/35 text-amber-100 text-[11px] font-medium shadow-lg">
            <RotateCw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Rotate to Landscape for Best Experience</span>
            <button
              type="button" onClick={(e) => {
                e.currentTarget.blur();
                setLandscapeHintDismissed(true);
              }}
              aria-label="Dismiss rotate hint" className="p-0.5 text-amber-200/70 hover:text-amber-50 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Top-Right Corner Audio, Pause & Training Exit Controls */}
      <div className="hud-corner-safe absolute top-2 right-2.5 sm:top-3.5 sm:right-4 z-20 flex items-center gap-1.5">

        <button
          type="button" onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="p-2 text-amber-100/85 bg-black/60 border border-amber-100/20 rounded-lg hover:text-amber-50 hover:bg-black/80 transition-colors cursor-pointer" aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          title={muted ? 'Unmute audio' : 'Mute audio'}
        >
          {muted ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>

        {mode === 'training' && !isReplayMode && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setTrainingPanelOpen((prev) => !prev);
            }}
            aria-label="Dojo Training Options"
            aria-expanded={trainingPanelOpen}
            title="Dojo Training Options"
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              trainingPanelOpen
                ? 'bg-amber-500/28 border-amber-300/75 text-amber-100'
                : 'bg-black/65 border-amber-200/30 text-amber-200 hover:text-amber-50 hover:bg-black/85 hover:border-amber-300/55'
            }`}
          >
            <Pencil className="w-4 h-4" />
          </button>
        )}

        {mode === 'training' && (
          <button
            type="button" onClick={(e) => {
              e.currentTarget.blur();
              onExitToSelect();
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-2 text-xs font-semibold text-amber-100 bg-black/65 border border-amber-200/25 rounded-lg hover:text-amber-50 hover:bg-black/85 hover:border-amber-200/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit to Menu</span>
            <span className=" sm:hidden">Exit</span>
          </button>
        )}

        {hud.phase !== 'MATCH_END' && !isReplayMode && (
          <button
            type="button" onClick={(e) => {
              e.currentTarget.blur();
              applyPausedState((p) => !p);
            }}
            className="p-2 text-amber-100/85 bg-black/60 border border-amber-100/20 rounded-lg hover:text-amber-50 hover:bg-black/80 transition-colors cursor-pointer" aria-label={paused ? 'Resume match' : 'Pause match'}
            title={
              isMobileTablet
                ? paused
                  ? 'Resume match'
                  : 'Pause match'
                : paused
                  ? 'Resume match (Esc / P)'
                  : 'Pause match (Esc / P)'
            }
          >
            {paused ? (
              <Play className="w-4 h-4" />
            ) : (
              <Pause className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Brief Gamepad Connected / Disconnected Toast */}
      {gamepadToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed sm:absolute top-14 sm:top-16 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-cyan-300/60 bg-[#08121a]/95 text-cyan-100 text-[10.5px] font-bold uppercase tracking-wider shadow-lg whitespace-nowrap"
        >
          <Gamepad2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span>{gamepadToast}</span>
        </div>
      )}

      {/* Brief Touch Layout Saved Toast (when returning cleanly to Pause Menu) */}
      {layoutSavedToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-[60] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-emerald-400/55 bg-[#091812]/96 text-emerald-200 text-xs font-bold uppercase tracking-wider shadow-[0_10px_28px_rgba(0,0,0,0.7)] whitespace-nowrap"
        >
          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Touch Layout Saved</span>
        </div>
      )}

      {/* Expandable Floating Dojo Lab Popover (triggered by top-right Pencil icon) */}
      {mode === 'training' && !isReplayMode && !paused && trainingPanelOpen && (
        <>
          <div
            aria-hidden="true"
            onPointerDown={(e) => {
              e.stopPropagation();
              setTrainingPanelOpen(false);
            }}
            className="fixed inset-0 z-[24] bg-black/25"
          />
          <div
            role="dialog"
            aria-label="Dojo Lab"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-12 right-2.5 sm:top-14 sm:right-4 z-[25] w-[min(90vw,360px)] max-h-[75vh] max-h-[75dvh] flex flex-col overflow-hidden rounded-xl bg-[#0e0b12]/96 border border-amber-300/35 shadow-2xl"
          >
            <span className="h-[2px] w-full shrink-0 bg-gradient-to-r from-amber-400 via-orange-400 to-cyan-400" />

            {/* Header */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-amber-100/12">
              <div className="flex items-center gap-2 min-w-0">
                <Pencil className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="font-display text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-amber-100 truncate">
                  Dojo Lab
                </span>
                <span className="px-1.5 py-0.5 rounded bg-teal-500/20 border border-teal-300/40 text-[9.5px] font-bold uppercase tracking-wide text-teal-200 truncate">
                  {currentBehaviorLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTrainingPanelOpen(false);
                }}
                className="min-h-[30px] px-2.5 py-1 rounded-md bg-amber-400/20 border border-amber-300/50 text-[11px] font-bold uppercase tracking-wider text-amber-100 hover:bg-amber-400/30 transition-colors cursor-pointer shrink-0"
              >
                Done
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto touch-pan-y dojo-scroll-y px-3.5 py-3 space-y-3.5 text-[11px]">
              {/* Position & Meter Quick Actions */}
              <div className="space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/65">
                  Position &amp; Meter
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={handleQuickResetSpot}
                    className="min-h-[36px] px-2 py-1.5 rounded-lg bg-amber-500/18 border border-amber-300/45 text-[10.5px] font-bold uppercase tracking-wide text-amber-100 hover:bg-amber-500/30 transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                    title="Reset both fighters to center stage at full HP, Surge & ready cooldowns"
                  >
                    <RotateCcw className="w-3 h-3 text-amber-300 shrink-0" />
                    <span>Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickSaveSpot}
                    className="min-h-[36px] px-2 py-1.5 rounded-lg bg-black/55 border border-amber-100/22 text-[10.5px] font-bold uppercase tracking-wide text-amber-100/90 hover:text-amber-50 hover:border-cyan-300/50 transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                    title="Save exact fighter positions, facing direction & meters"
                  >
                    <Save className="w-3 h-3 text-cyan-300 shrink-0" />
                    <span>Save Spot</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasSavedSpot}
                    onClick={handleQuickLoadSpot}
                    className={`min-h-[36px] px-2 py-1.5 rounded-lg border text-[10.5px] font-bold uppercase tracking-wide transition-colors inline-flex items-center justify-center ${
                      hasSavedSpot
                        ? 'bg-cyan-500/20 border-cyan-300/50 text-cyan-100 hover:bg-cyan-500/30 cursor-pointer'
                        : 'bg-black/35 border-amber-100/10 text-amber-100/35 cursor-not-allowed'
                    }`}
                    title="Restore saved training spot"
                  >
                    Load Spot
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={toggleQuickAutoRefill}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-black/45 border border-amber-100/12 flex items-center justify-between gap-2 text-left text-amber-100/90 hover:border-amber-200/30 cursor-pointer"
                    title="Automatically refill HP, Surge, and SKILL 1/2/3 cooldowns 1s after a combo ends"
                  >
                    <span>Auto-Refill (HP / Surge / Skills)</span>
                    <span
                      className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
                        hud.training.autoRefill !== false
                          ? 'bg-emerald-500/25 border-emerald-400/55 text-emerald-200'
                          : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                      }`}
                    >
                      {hud.training.autoRefill !== false ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={toggleInfiniteHealth}
                    className="min-h-[34px] px-2 py-1 rounded-lg bg-black/40 border border-amber-100/12 flex items-center justify-between gap-1 text-left text-[10.5px] text-amber-100/85 hover:border-amber-200/30 cursor-pointer"
                  >
                    <span className="truncate">Infinite HP</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-sm font-mono-tabular text-[9.5px] font-bold border shrink-0 ${
                        hud.training.infiniteHealth
                          ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                          : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                      }`}
                    >
                      {hud.training.infiniteHealth ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleInfiniteEnergy}
                    className="min-h-[34px] px-2 py-1 rounded-lg bg-black/40 border border-amber-100/12 flex items-center justify-between gap-1 text-left text-[10.5px] text-amber-100/85 hover:border-amber-200/30 cursor-pointer"
                  >
                    <span className="truncate">Infinite Surge</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-sm font-mono-tabular text-[9.5px] font-bold border shrink-0 ${
                        hud.training.infiniteEnergy
                          ? 'bg-amber-500/25 border-amber-400/50 text-amber-300'
                          : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                      }`}
                    >
                      {hud.training.infiniteEnergy ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleInstantSkillCooldown}
                    className="min-h-[34px] px-2 py-1 rounded-lg bg-black/40 border border-amber-100/12 flex items-center justify-between gap-1 text-left text-[10.5px] text-amber-100/85 hover:border-amber-200/30 cursor-pointer"
                  >
                    <span className="truncate">0s Skill CD</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-sm font-mono-tabular text-[9.5px] font-bold border shrink-0 ${
                        hud.training.instantSkillCooldown
                          ? 'bg-cyan-500/25 border-cyan-400/55 text-cyan-200'
                          : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                      }`}
                    >
                      {hud.training.instantSkillCooldown ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleForceCritDisarm}
                    className="min-h-[34px] px-2 py-1 rounded-lg bg-black/40 border border-amber-100/12 flex items-center justify-between gap-1 text-left text-[10.5px] text-amber-100/85 hover:border-amber-200/30 cursor-pointer"
                  >
                    <span className="truncate">Force Crit</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-sm font-mono-tabular text-[9.5px] font-bold border shrink-0 ${
                        hud.training.forceCritDisarm
                          ? 'bg-yellow-500/25 border-yellow-400/55 text-yellow-200'
                          : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                      }`}
                    >
                      {hud.training.forceCritDisarm ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleDamageScaling}
                    className="col-span-2 min-h-[34px] px-2.5 py-1 rounded-lg bg-black/40 border border-amber-100/12 flex items-center justify-between gap-2 text-left text-[10.5px] text-amber-100/85 hover:border-amber-200/30 cursor-pointer"
                  >
                    <span>Combo Damage Scaling</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-sm font-mono-tabular text-[9.5px] font-bold border shrink-0 ${
                        hud.training.damageScalingEnabled
                          ? 'bg-amber-500/25 border-amber-400/55 text-amber-200'
                          : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                      }`}
                    >
                      {hud.training.damageScalingEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Live Enchantment & Perks Loadout */}
              <div className="pt-2.5 border-t border-amber-100/12 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/65">
                    Live Loadout
                  </span>
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-md bg-black/55 border border-amber-100/15">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setLabLoadoutSide('p1');
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                        labLoadoutSide === 'p1'
                          ? 'bg-amber-500/28 text-amber-100 border border-amber-400/55'
                          : 'text-amber-100/60 hover:text-amber-50 border border-transparent'
                      }`}
                    >
                      P1
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setLabLoadoutSide('p2');
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                        labLoadoutSide === 'p2'
                          ? 'bg-cyan-500/28 text-cyan-100 border border-cyan-400/55'
                          : 'text-amber-100/60 hover:text-amber-50 border border-transparent'
                      }`}
                    >
                      Dummy
                    </button>
                  </div>
                </div>
                {(() => {
                  const targetHud = labLoadoutSide === 'p1' ? hud.p1 : hud.p2;
                  return (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1">
                        {WEAPON_ENCHANTMENT_LIST.map((enchId) => {
                          const spec = ENCHANTMENT_SPECS[enchId];
                          const active = targetHud.enchantment === enchId;
                          return (
                            <button
                              key={enchId}
                              type="button"
                              title={spec.summary}
                              onClick={(e) =>
                                setLabFighterEnchantment(labLoadoutSide, enchId, e)
                              }
                              className={`min-h-[28px] px-2 py-0.5 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                active
                                  ? 'bg-amber-500/24 border-amber-300/75 text-amber-100'
                                  : 'bg-black/45 border-amber-100/14 text-amber-100/70 hover:text-amber-50 hover:border-amber-200/35'
                              }`}
                            >
                              <span
                                className="w-1.5 h-1.5 rotate-45 shrink-0"
                                style={{backgroundColor: spec.color}}
                              />
                              <span>{spec.name}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {MARTIAL_PERK_LIST.map((perkId) => {
                          const perk = MARTIAL_PERK_SPECS[perkId];
                          const active = targetHud.perks.includes(perkId);
                          return (
                            <button
                              key={perkId}
                              type="button"
                              title={perk.summary}
                              onClick={(e) =>
                                toggleLabFighterPerk(labLoadoutSide, perkId, e)
                              }
                              className={`min-h-[28px] px-2 py-0.5 rounded-md border text-[10px] font-semibold inline-flex items-center gap-1.5 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-cyan-500/22 border-cyan-300/65 text-cyan-100'
                                  : 'bg-black/45 border-amber-100/12 text-amber-100/68 hover:text-amber-50 hover:border-amber-200/30'
                              }`}
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{backgroundColor: perk.accent}}
                              />
                              <span className="truncate">{perk.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Training Dummy Behavior */}
              <div className="pt-2.5 border-t border-amber-100/12 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/65">
                  Dummy Mode
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DUMMY_BEHAVIOR_OPTIONS.map((opt) => {
                    const active = hud.training.dummyBehavior === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={(e) => setDummyBehavior(opt.id, e)}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-teal-500/28 border-teal-300/70 text-teal-100'
                            : 'bg-black/45 border-amber-100/15 text-amber-100/75 hover:text-amber-50 hover:border-amber-200/35'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleToggleDummyRecord}
                  className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-lg border text-[10.5px] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    dummyRecUiMode === 'recording'
                      ? 'bg-rose-500/28 border-rose-400/75 text-rose-100 hover:bg-rose-500/38'
                      : dummyRecUiMode === 'looping'
                        ? 'bg-teal-500/28 border-teal-300/75 text-teal-100 hover:bg-teal-500/38'
                        : 'bg-black/50 border-rose-300/35 text-rose-100 hover:border-rose-300/65 hover:bg-rose-500/15'
                  }`}
                  title="Steer the Dummy directly for up to 3.0s, then automatically loop its recorded inputs"
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      dummyRecUiMode === 'recording'
                        ? 'bg-rose-400'
                        : dummyRecUiMode === 'looping'
                          ? 'bg-teal-300'
                          : 'bg-rose-500'
                    }`}
                  />
                  <span>
                    {dummyRecUiMode === 'recording'
                      ? 'Stop & Loop Recording'
                      : dummyRecUiMode === 'looping'
                        ? 'Stop Loop'
                        : 'Record Dummy (3s)'}
                  </span>
                </button>
              </div>

              {/* Stage Lighting & Weather */}
              <div className="pt-2.5 border-t border-amber-100/12 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/65">
                  Stage Lighting &amp; Weather
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {STAGE_WEATHER_LIST.map((wId) => {
                    const spec = STAGE_WEATHER_SPECS[wId];
                    const active = hud.weatherPreset === wId;
                    return (
                      <button
                        key={wId}
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          gameRef.current.weatherPreset = wId;
                          setHud(extractHUDSnapshot(gameRef.current));
                        }}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[10.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500/26 border-amber-300/75 text-amber-100'
                            : 'bg-black/45 border-amber-100/15 text-amber-100/75 hover:text-amber-50 hover:border-amber-200/35'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{backgroundColor: spec.accent}}
                        />
                        <span>{spec.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Lab Overlays & Modes */}
              <div className="pt-2.5 border-t border-amber-100/12 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/65 mb-1">
                  Lab Overlays &amp; Modes
                </div>

                <div className="rounded-lg bg-black/45 border border-amber-100/12 overflow-hidden">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      const next = !comboTrialsOpen;
                      comboTrialsOpenRef.current = next;
                      setComboTrialsOpen(next);
                      trialStepIdxRef.current = 0;
                      trialCompletedRef.current = false;
                      setTrialStepIdx(0);
                      setTrialCompletedBanner(false);
                      if (next) {
                        resetTrainingPositions(gameRef.current, activeTrial.autoFillSurge);
                        gameRef.current.training.dummyBehavior = 'stand';
                        setHud(extractHUDSnapshot(gameRef.current));
                      }
                    }}
                    className="w-full min-h-[36px] px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-amber-100/90 hover:text-amber-50 cursor-pointer"
                  >
                    <span>
                      Combo Trials (★{countFighterTrialStars(trialProgress, p1Style as PlayableElementStyle)}/4)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
                        comboTrialsOpen
                          ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                          : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                      }`}
                    >
                      {comboTrialsOpen ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {comboTrialsOpen && (
                    <div className="px-2.5 pb-2 pt-1.5 border-t border-amber-100/10 flex flex-wrap items-center gap-1.5">
                      {fighterTrials.map((tr, i) => {
                        const done = Boolean(trialProgress[tr.id]);
                        const cur = i === activeTrialIdx;
                        return (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={(e) => {
                              e.currentTarget.blur();
                              activeTrialIdxRef.current = i;
                              trialStepIdxRef.current = 0;
                              trialCompletedRef.current = false;
                              setActiveTrialIdx(i);
                              setTrialStepIdx(0);
                              setTrialCompletedBanner(false);
                              resetTrainingPositions(gameRef.current, tr.autoFillSurge);
                              setHud(extractHUDSnapshot(gameRef.current));
                            }}
                            className={`min-w-[34px] min-h-[30px] px-2 rounded text-[10.5px] font-mono-tabular font-bold border cursor-pointer ${
                              cur
                                ? 'bg-emerald-400 text-[#07120e] border-emerald-300'
                                : done
                                  ? 'bg-amber-500/25 border-amber-300/55 text-amber-200'
                                  : 'bg-black/55 border-white/15 text-amber-100/75'
                            }`}
                          >
                            {done ? `★${tr.index}` : `T${tr.index}`}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          const nextIdx = (activeTrialIdx + 1) % fighterTrials.length;
                          const nextTrial = fighterTrials[nextIdx];
                          activeTrialIdxRef.current = nextIdx;
                          trialStepIdxRef.current = 0;
                          trialCompletedRef.current = false;
                          setActiveTrialIdx(nextIdx);
                          setTrialStepIdx(0);
                          setTrialCompletedBanner(false);
                          resetTrainingPositions(gameRef.current, nextTrial.autoFillSurge);
                          setHud(extractHUDSnapshot(gameRef.current));
                        }}
                        className="min-h-[30px] px-2.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 border border-emerald-300/45 text-emerald-100 hover:bg-emerald-500/30 cursor-pointer"
                      >
                        Next
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          trialStepIdxRef.current = 0;
                          trialCompletedRef.current = false;
                          setTrialStepIdx(0);
                          setTrialCompletedBanner(false);
                          resetTrainingPositions(gameRef.current, activeTrial.autoFillSurge);
                          setHud(extractHUDSnapshot(gameRef.current));
                        }}
                        className="min-h-[30px] px-2.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white/8 border border-amber-100/20 text-amber-100/85 hover:bg-white/15 cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={toggleShowHitboxes}
                  className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-black/45 border border-amber-100/12 flex items-center justify-between gap-2 text-left text-amber-100/90 hover:border-amber-200/30 cursor-pointer"
                >
                  <span>Hitbox &amp; I-Frame Viewer</span>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
                      hud.training.showHitboxes
                        ? 'bg-red-500/25 border-red-400/50 text-red-300'
                        : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                    }`}
                  >
                    {hud.training.showHitboxes ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleShowWakeupReversalArc}
                  className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-black/45 border border-amber-100/12 flex items-center justify-between gap-2 text-left text-amber-100/90 hover:border-amber-200/30 cursor-pointer"
                >
                  <span>Wake-Up Reversal Arc</span>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
                      hud.training.showWakeupReversalArc
                        ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                        : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                    }`}
                  >
                    {hud.training.showWakeupReversalArc ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleHitAdvantage}
                  className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-black/45 border border-amber-100/12 flex items-center justify-between gap-2 text-left text-amber-100/90 hover:border-amber-200/30 cursor-pointer"
                >
                  <span>Frame Data</span>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
                      hud.training.showHitAdvantage
                        ? 'bg-amber-400/25 border-amber-300/55 text-amber-100'
                        : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                    }`}
                  >
                    {hud.training.showHitAdvantage ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowInputHistory((prev) => {
                      const next = !prev;
                      if (next) {
                        inputHistoryBufRef.current = createInputHistoryBuffer();
                      }
                      return next;
                    });
                  }}
                  className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-black/45 border border-amber-100/12 flex items-center justify-between gap-2 text-left text-amber-100/90 hover:border-amber-200/30 cursor-pointer"
                >
                  <span>Input History</span>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
                      showInputHistory
                        ? 'bg-violet-500/25 border-violet-300/55 text-violet-100'
                        : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                    }`}
                  >
                    {showInputHistory ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onChangeShowAiInputDisplay(!showAiInputDisplay);
                  }}
                  className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-black/45 border border-amber-100/12 flex items-center justify-between gap-2 text-left text-amber-100/90 hover:border-amber-200/30 cursor-pointer"
                >
                  <span>AI Input Display</span>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
                      showAiInputDisplay
                        ? 'bg-violet-500/25 border-violet-400/55 text-violet-200'
                        : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                    }`}
                  >
                    {showAiInputDisplay ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </div>

            {/* Footer */}
            <div className="shrink-0 px-3.5 py-2.5 border-t border-amber-100/12 flex items-center gap-2 bg-black/35">
              <button
                type="button"
                onClick={(e) => {
                  setTrainingPanelOpen(false);
                  openMovelist(e);
                }}
                className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400/15 border border-amber-300/35 text-[11px] text-amber-200 font-semibold hover:bg-amber-400/25 hover:text-amber-50 transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-300" />
                <span>Movelist &amp; Combos</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTrainingPanelOpen(false);
                }}
                className="min-h-[36px] px-4 py-1.5 rounded-lg bg-amber-500/25 border border-amber-300/55 text-[11px] font-bold uppercase tracking-wider text-amber-100 hover:bg-amber-500/35 transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </>
      )}

      {/* Pause Overlay */}
      {paused && hud.phase !== 'MATCH_END' && (
        <div
          className="fixed inset-0 z-30 bg-[#07080d]/88 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="pause-modal-title"
        >
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="relative w-full max-w-md bg-[#140c10]/96 border border-amber-200/25 rounded-xl p-4 sm:p-6 pb-6 shadow-2xl modal-dvh dojo-scroll-y"
          >
            <span className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-amber-400 via-orange-500 to-fuchsia-500" />

            <div className="text-center">
              <h2
                id="pause-modal-title" className="font-display text-2xl font-extrabold tracking-wider text-amber-50"
              >
                PAUSED
              </h2>
              <p className="mt-0.5 text-xs text-amber-100/65">
                {mode === 'training'
                  ? 'Dojo Training Mode · Unlimited Timer'
                  : mode === 'arcade'
                    ? `Arcade Stage ${hud.arcadeStage}/5 · Round ${hud.roundNumber} · ${hud.roundTimer}s left`
                    : mode === 'survival'
                      ? `Endless Survival · Win Streak: ${hud.survivalStreak} · ${hud.roundTimer}s left`
                      : `Round ${hud.roundNumber} · Best of ${hud.roundsToWin * 2 - 1} · ${hud.roundTimer}s left`}
              </p>
            </div>

            {/* Granular Audio Mixer (Music, Combat SFX, UI & Ready Chimes) */}
            <div className="mt-4 bg-black/45 border border-amber-100/12 rounded-lg px-3.5 py-2.5 flex flex-col gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/80">
                    Combat SFX Volume
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-amber-200">
                    {muted ? 0 : Math.round(sfxVolume * 100)}%
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button" onClick={onToggleMute}
                    className="p-1.5 text-amber-100/85 bg-white/5 border border-amber-100/15 rounded-md hover:bg-white/10 transition-colors cursor-pointer shrink-0" aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                    title={muted ? 'Unmute audio' : 'Mute audio'}
                  >
                    {muted || sfxVolume <= 0 ? (
                      <VolumeX className="w-4 h-4 text-rose-300" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-amber-300" />
                    )}
                  </button>
                  <input
                    type="range" min={0}
                    max={100}
                    step={1}
                    value={muted ? 0 : Math.round(sfxVolume * 100)}
                    onChange={(e) => {
                      sound.unlock();
                      onChangeSfxVolume(Number(e.target.value) / 100);
                    }}
                    aria-label="Combat SFX Volume" className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-amber-400"
                  />
                </div>
              </div>

              <div className="pt-2.5 border-t border-amber-100/10">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-200/80">
                    Music (BGM) Volume
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-cyan-200">
                    {muted ? 0 : Math.round(musicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range" min={0}
                  max={100}
                  step={1}
                  value={muted ? 0 : Math.round(musicVolume * 100)}
                  onChange={(e) => {
                    sound.unlock();
                    onChangeMusicVolume(Number(e.target.value) / 100);
                  }}
                  aria-label="Music (BGM) Volume" className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
              </div>

              <div className="pt-2.5 border-t border-amber-100/10">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-200/85">
                    <Bell className="w-3.5 h-3.5 text-emerald-300" />
                    <span>UI &amp; Ready Chimes</span>
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-emerald-200">
                    {muted ? 0 : Math.round(resolvedUiVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range" min={0}
                  max={100}
                  step={1}
                  value={muted ? 0 : Math.round(resolvedUiVolume * 100)}
                  onChange={(e) => {
                    handleUiVolumeChange(Number(e.target.value) / 100);
                  }}
                  onPointerUp={() => {
                    sound.unlock();
                    sound.playDodgeReady();
                  }}
                  onKeyUp={() => {
                    sound.unlock();
                    sound.playDodgeReady();
                  }}
                  aria-label="UI and Ready Chimes Volume" className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-emerald-400"
                />
              </div>
            </div>

            {matchupTipsEnabled &&
              mode !== 'training' &&
              (() => {
                const tip = getMatchupTip(
                  hud.p2.style as PlayableElementStyle | 'void',
                  hud.raid?.bossId,
                );
                return (
                  <div className="mt-3 bg-[#100a10] border border-amber-300/28 rounded-lg px-3.5 py-2.5 text-left">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Matchup Tip · {tip.title}
                    </div>
                    <div className="mt-1 text-[11px] text-rose-200/90 font-semibold">
                      Debuff: <span className="text-amber-50/90 font-normal">{tip.debuff}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-emerald-200/90 font-semibold">
                      Counter: <span className="text-amber-100/85 font-normal">{tip.counter}</span>
                    </div>
                  </div>
                );
              })()}

            {/* Compact Controls Card */}
            <div className="mt-3 bg-black/45 border border-amber-100/12 rounded-lg px-3.5 py-2.5 text-left">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/70 mb-1.5">
                {mode === 'ai_vs_ai'
                  ? 'AI vs. AI Spectator Mode'
                  : showTouchControls
                    ? 'Touch Controls Active'
                    : mode === 'local_pvp'
                      ? 'Local 2-Player Controls'
                      : 'Dojo Controls'}
              </div>
              {mode === 'ai_vs_ai' ? (
                <div className="text-[11px] text-amber-100/80 space-y-1">
                  <div>
                    Both fighters are controlled by independent AI tiers ({hud.ai1DifficultyLevel} vs. {hud.ai2DifficultyLevel}).
                  </div>
                  <div className="text-amber-100/60">
                    {showTouchControls
                      ? 'Use the bottom spectator bar to toggle Live AI Taps or switch speed (0.5x / 1.0x / 1.5x). Tap anywhere during Round 1 intros to skip.'
                      : 'Use the bottom spectator bar to toggle Live AI Taps or switch speed (0.5x / 1.0x / 1.5x). Press Space/Enter or tap during Round 1 intros to skip.'}
                  </div>
                </div>
              ) : showTouchControls ? (
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-amber-100/80">
                  <div>
                    <span className="font-semibold text-amber-200">Left Pad:</span>{' '}
                    Move · Auto-Guard · Jump · Crouch
                  </div>
                  <div>
                    <span className="font-semibold text-amber-200">2× Left/Right:</span>{' '}
                    Infinite Dash
                  </div>
                  <div>
                    <span className="font-semibold text-emerald-200">DODGE:</span>{' '}
                    Shadow-Step (2.5s CD)
                  </div>
                  <div>
                    <span className="font-semibold text-amber-200">LIGHT / HEAVY / KICK:</span>{' '}
                    Directional &amp; Combo
                  </div>
                  <div>
                    <span className="font-semibold text-cyan-200">THROW / SKILL / SURGE:</span>{' '}
                    Close Throw · Skill · Burst
                  </div>
                </div>
              ) : mode === 'local_pvp' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-amber-100/80">
                  <div>
                    <div className="font-bold text-amber-300">P1 (Left)</div>
                    <div>
                      {`${formatKeyCode(keybinds.p1.left)}/${formatKeyCode(keybinds.p1.right)} Move (2× Dash) · Auto-Guard · ${formatKeyCode(keybinds.p1.up)}/${formatKeyCode(keybinds.p1.down)} Jump/Crouch`}
                    </div>
                    <div>
                      {`${formatKeyCode(keybinds.p1.light)}×3 Light · ${formatKeyCode(keybinds.p1.heavy)} Heavy · ${formatKeyCode(keybinds.p1.kick)} Kick · ${formatKeyCode(keybinds.p1.grapple)} Throw · ${formatKeyCode(keybinds.p1.dodge)} Dodge · ${formatKeyCode(keybinds.p1.skill1)}/${formatKeyCode(keybinds.p1.skill2)}/${formatKeyCode(keybinds.p1.skill3)} Skills · ${formatKeyCode(keybinds.p1.surge)} Surge`}
                    </div>
                  </div>
                  <div>
                    <div className="font-bold text-cyan-300">P2 (Right)</div>
                    <div>
                      {`${formatKeyCode(keybinds.p2.left)}/${formatKeyCode(keybinds.p2.right)} Move (2× Dash) · Auto-Guard · ${formatKeyCode(keybinds.p2.up)}/${formatKeyCode(keybinds.p2.down)} Jump/Crouch`}
                    </div>
                    <div>
                      {`${formatKeyCode(keybinds.p2.light)}×3 Light · ${formatKeyCode(keybinds.p2.heavy)} Heavy · ${formatKeyCode(keybinds.p2.kick)} Kick · ${formatKeyCode(keybinds.p2.grapple)} Throw · ${formatKeyCode(keybinds.p2.dodge)} Dodge · ${formatKeyCode(keybinds.p2.skill1)}/${formatKeyCode(keybinds.p2.skill2)}/${formatKeyCode(keybinds.p2.skill3)} Skills · ${formatKeyCode(keybinds.p2.surge)} Surge`}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-amber-100/80">
                  <div>
                    <kbd className="font-mono-tabular text-amber-200">
                      {`${formatKeyCode(keybinds.single.left)} / ${formatKeyCode(keybinds.single.right)}`}
                    </kbd>{' '}
                    Walk · 2× Infinite Dash
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-emerald-200">
                      {formatKeyCode(keybinds.single.dodge)}
                    </kbd>{' '}
                    Shadow-Step Dodge (2.5s CD)
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-amber-200">
                      {`${formatKeyCode(keybinds.single.up)} / ${formatKeyCode(keybinds.single.down)}`}
                    </kbd>{' '}
                    Jump / Crouch
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-amber-200">
                      {`${formatKeyCode(keybinds.single.light)} (×3)`}
                    </kbd>{' '}
                    Auto-Combo
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-amber-200">
                      {formatKeyCode(keybinds.single.heavy)}
                    </kbd>{' '}
                    Heavy ·{' '}
                    <kbd className="font-mono-tabular text-amber-200">
                      {formatKeyCode(keybinds.single.kick)}
                    </kbd>{' '}
                    Kick (↓ Sweep)
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-fuchsia-200">
                      {formatKeyCode(keybinds.single.grapple)}
                    </kbd>{' '}
                    Close Throw / Tech
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-sky-200">
                      {formatKeyCode(keybinds.single.skill1)}
                    </kbd>
                    /
                    <kbd className="font-mono-tabular text-amber-200">
                      {formatKeyCode(keybinds.single.skill2)}
                    </kbd>
                    /
                    <kbd className="font-mono-tabular text-pink-200">
                      {formatKeyCode(keybinds.single.skill3)}
                    </kbd>{' '}
                    Skills 1·2·3
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-amber-200">
                      {formatKeyCode(keybinds.single.surge)}
                    </kbd>{' '}
                    Surge · <kbd className="font-mono-tabular text-amber-200">Esc</kbd> Pause
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button" onClick={() => applyPausedState(false)}
                className="w-full py-2.5 px-4 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 transition-colors cursor-pointer"
              >
                {mode === 'training' ? 'Resume Training' : 'Resume Match'}
              </button>
              <button
                type="button" onClick={openMovelist}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-amber-200 bg-amber-500/12 border border-amber-300/30 rounded-lg hover:bg-amber-500/22 hover:text-amber-50 transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-amber-300" />
                <span>Movelist</span>
              </button>
              <button
                type="button" onClick={openKeybinds}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-200/25 rounded-lg hover:bg-white/10 hover:text-amber-50 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-amber-300" />
                <span>Settings &amp; Controls</span>
                {hasModeKeybindConflicts(keybinds, mode) && (
                  <AlertTriangle
                    className="w-4 h-4 text-amber-400 shrink-0" aria-label="Keybind conflict detected"
                  />
                )}
              </button>
              {isMobileTablet && !isReplayMode && mode !== 'ai_vs_ai' && onChangeTouchLayout && (
                <button
                  type="button"
                  onClick={() => {
                    sound.unlock();
                    setTouchCustomizerOpen(true);
                  }}
                  className="mobile-tablet-only w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-bold text-amber-200 bg-amber-500/15 border border-amber-300/40 rounded-lg hover:bg-amber-500/25 hover:text-white transition-colors cursor-pointer"
                >
                  <Move className="w-4 h-4 text-amber-300" />
                  <span>Customize Controls</span>
                </button>
              )}
              <button
                type="button" onClick={handleRestartMatch}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-100/15 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{mode === 'training' ? 'Reset Dojo' : 'Restart Match'}</span>
              </button>
              <button
                type="button" onClick={onExitToSelect}
                className="w-full py-2 px-4 text-sm font-medium text-amber-100/75 hover:text-amber-50 transition-colors cursor-pointer"
              >
                {tournamentMatchLabel
                  ? 'Return to Bracket'
                  : 'Exit to Fighter Select'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Versus AI, Local 2-Player, AI vs. AI Spectator, Eclipse Raid & Endless Survival Victory / Defeat Screen */}
      {!isReplayMode &&
        (mode === 'versus' ||
          mode === 'local_pvp' ||
          mode === 'ai_vs_ai' ||
          mode === 'survival' ||
          mode === 'eclipse_raid') &&
        hud.phase === 'MATCH_END' && (
          <div
            className={`absolute inset-0 z-30 bg-black/22 flex items-center p-4 ${
              hud.winnerX === null
                ? 'justify-center'
                : hud.winnerX >= ARENA_WIDTH * 0.5
                  ? 'justify-center sm:justify-start sm:pl-6 md:pl-10'
                  : 'justify-center sm:justify-end sm:pr-6 md:pr-10'
            }`}
          >
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="w-full max-w-[420px] sm:max-w-[440px] bg-[#140c10]/92 border border-amber-200/25 rounded-xl p-4 sm:p-6 pb-6 text-center shadow-2xl modal-dvh dojo-scroll-y"
            >
              <div
                className={`text-xs font-bold tracking-[0.25em] uppercase ${
                  mode === 'survival'
                    ? 'text-rose-300/90'
                    : mode === 'ai_vs_ai'
                      ? 'text-violet-300/90'
                      : mode === 'eclipse_raid'
                        ? hud.winnerId === 'p1'
                          ? 'text-emerald-300/90'
                          : 'text-rose-300/90'
                        : mode === 'local_pvp' || hud.winnerId === 'p1'
                          ? 'text-amber-200/80'
                          : 'text-orange-300/80'
                }`}
              >
                {tournamentMatchLabel
                  ? mode === 'ai_vs_ai'
                    ? `AI TOURNAMENT · ${tournamentMatchLabel}`
                    : `TOURNAMENT · ${tournamentMatchLabel}`
                  : mode === 'survival'
                    ? 'ENDLESS SURVIVAL ENDED'
                    : mode === 'eclipse_raid'
                      ? hud.winnerId === 'p1'
                        ? 'ECLIPSE RAID CLEARED'
                        : 'ECLIPSE RAID FAILED'
                      : mode === 'local_pvp'
                        ? hud.winnerId === 'p1'
                          ? 'PLAYER 1 VICTORY'
                          : 'PLAYER 2 VICTORY'
                        : mode === 'ai_vs_ai'
                          ? hud.winnerId === 'p1'
                            ? 'AI 1 VICTORY · SPECTATOR'
                            : 'AI 2 VICTORY · SPECTATOR'
                          : hud.winnerId === 'p1'
                            ? 'VICTORY'
                            : 'DEFEAT'}
              </div>
              <div
                className={`mt-1.5 font-display text-2xl sm:text-3xl font-extrabold tracking-wider uppercase text-balance ${
                  mode === 'survival'
                    ? 'text-amber-300'
                    : mode === 'local_pvp' || mode === 'ai_vs_ai'
                      ? hud.winnerId === 'p1'
                        ? 'text-amber-300'
                        : 'text-cyan-300'
                      : hud.winnerId === 'p1'
                        ? 'text-amber-300'
                        : 'text-orange-400'
                }`}
              >
                {mode === 'survival'
                  ? `WIN STREAK: ${hud.survivalStreak}`
                  : hud.bannerText}
              </div>
              <p className="mt-1.5 text-sm text-amber-100/80">
                {mode === 'survival'
                  ? `Defeated by ${hud.p2.name} on Bout ${hud.roundNumber}`
                  : mode === 'eclipse_raid' && hud.raid
                    ? `${RAID_BOSS_SPECS[hud.raid.bossId].title} · ${RAID_DIFFICULTY_META[hud.raid.difficulty].label}`
                    : hud.bannerSubtext}
              </p>
              {hud.victoryQuote && (
                <p className="mt-2 px-3 py-1.5 rounded-lg bg-black/45 border border-amber-200/14 text-xs italic text-amber-200/90 leading-snug">
                  “{hud.victoryQuote}”
                </p>
              )}
              {(mode === 'versus' || mode === 'eclipse_raid' || mode === 'local_pvp') &&
                (mode === 'local_pvp'
                  ? hud.winnerId === 'p1' || hud.winnerId === 'p2'
                  : hud.winnerId === 'p1') &&
                (() => {
                  const titleId = loadEquippedTitleId({
                    stats,
                    masteryState,
                    trialProgress,
                    raidClears: loadRaidClears(),
                  });
                  const badge = getTitleBadgeSpec(titleId);
                  return (
                    <div
                      className={`mt-2.5 inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border ${badge.borderClass}`}
                    >
                      <span
                        className="w-7 h-7 rounded border flex flex-col items-center justify-center shrink-0 leading-none"
                        style={{
                          backgroundColor: badge.bgHex,
                          borderColor: badge.colorPrimary,
                          color: badge.colorSecondary,
                        }}
                      >
                        <span className="text-[12px] font-black">{badge.sealChar}</span>
                        <span className="text-[7px] font-bold opacity-85">{badge.kanjiSub}</span>
                      </span>
                      <div className="text-left leading-tight">
                        <div className="text-[9px] font-bold uppercase tracking-[0.18em] opacity-75">
                          Calligraphy Seal
                        </div>
                        <div className="font-display text-xs font-extrabold uppercase tracking-wider">
                          {badge.title}
                        </div>
                      </div>
                    </div>
                  );
                })()}

              {/* Score / Streak Summary */}
              {mode === 'survival' ? (
                <div className="mt-4 py-2.5 px-4 bg-black/45 border border-rose-400/20 rounded-lg flex items-center justify-around gap-4">
                  <div className="text-center">
                    <div className="text-[11px] uppercase tracking-wider text-amber-100/60">
                      Fighter
                    </div>
                    <div className="font-display text-base font-bold text-amber-50 uppercase">
                      {hud.p1.name}
                    </div>
                  </div>
                  <div className="h-7 w-px bg-amber-100/12" />
                  <div className="text-center">
                    <div className="text-[11px] uppercase tracking-wider text-rose-200/75">
                      Bouts Won
                    </div>
                    <div className="font-mono-tabular text-xl font-bold text-rose-300">
                      {hud.survivalStreak}
                    </div>
                  </div>
                  <div className="h-7 w-px bg-amber-100/12" />
                  <div className="text-center">
                    <div className="text-[11px] uppercase tracking-wider text-amber-100/60">
                      Final Bout
                    </div>
                    <div className="font-mono-tabular text-xl font-bold text-amber-100">
                      #{hud.roundNumber}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 py-2.5 px-4 bg-black/45 border border-amber-100/10 rounded-lg flex items-center justify-center gap-6">
                  <div className="text-center">
                    <div className="text-xs text-amber-100/60">
                      {mode === 'local_pvp'
                        ? `P1 — ${hud.p1.name}`
                        : mode === 'ai_vs_ai'
                          ? `AI 1 — ${hud.p1.name}`
                          : hud.p1.name}
                    </div>
                    <div className="font-mono-tabular text-2xl font-bold text-amber-50">
                      {hud.p1.roundsWon}
                    </div>
                  </div>
                  <span className="text-amber-200/35 text-lg font-display">—</span>
                  <div className="text-center">
                    <div className="text-xs text-amber-100/60">
                      {mode === 'local_pvp'
                        ? `P2 — ${hud.p2.name}`
                        : mode === 'ai_vs_ai'
                          ? `AI 2 — ${hud.p2.name}`
                          : hud.p2.name}
                    </div>
                    <div className="font-mono-tabular text-2xl font-bold text-amber-50">
                      {hud.p2.roundsWon}
                    </div>
                  </div>
                </div>
              )}

              {/* Post-Match Combat Breakdown Card */}
              <div className="mt-3.5 bg-black/50 border border-amber-100/12 rounded-lg px-3.5 py-2.5 text-left">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center pb-1.5 mb-1.5 border-b border-amber-100/10 text-[10px] font-bold tracking-wider uppercase">
                  <span className="text-amber-300 truncate">
                    {mode === 'local_pvp'
                      ? `P1 · ${hud.p1.name}`
                      : mode === 'ai_vs_ai'
                        ? `AI 1 · ${hud.p1.name}`
                        : hud.p1.name}
                  </span>
                  <span className="text-amber-100/50 px-2">Match Stats</span>
                  <span className="text-right text-cyan-300 truncate">
                    {mode === 'survival'
                      ? 'Rivals Total'
                      : mode === 'local_pvp'
                        ? `P2 · ${hud.p2.name}`
                        : mode === 'ai_vs_ai'
                          ? `AI 2 · ${hud.p2.name}`
                          : hud.p2.name}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5 text-xs">
                  {(
                    [
                      {
                        label: 'Hits Landed',
                        p1Val: hud.combatStats.p1.hitsLanded,
                        p2Val: hud.combatStats.p2.hitsLanded,
                      },
                      {
                        label: 'Critical Hits',
                        p1Val: hud.combatStats.p1.criticalHits,
                        p2Val: hud.combatStats.p2.criticalHits,
                      },
                      {
                        label: 'Weapon Disarms',
                        p1Val: hud.combatStats.p1.weaponDisarms,
                        p2Val: hud.combatStats.p2.weaponDisarms,
                      },
                      {
                        label: 'Highest Combo',
                        p1Val: hud.combatStats.p1.highestCombo,
                        p2Val: hud.combatStats.p2.highestCombo,
                      },
                    ] as const
                  ).map((row) => (
                    <div
                      key={row.label}
                      className="grid grid-cols-[1fr_auto_1fr] items-center"
                    >
                      <span
                        className={`font-mono-tabular font-bold ${
                          row.p1Val >= row.p2Val && row.p1Val > 0
                            ? 'text-amber-200'
                            : 'text-amber-100/75'
                        }`}
                      >
                        {row.p1Val}
                      </span>
                      <span className="text-[11px] text-amber-100/60 px-3">
                        {row.label}
                      </span>
                      <span
                        className={`font-mono-tabular font-bold text-right ${
                          row.p2Val > row.p1Val
                            ? 'text-cyan-200'
                            : 'text-amber-100/75'
                        }`}
                      >
                        {row.p2Val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-2.5">
                {tournamentMatchLabel && onTournamentMatchComplete ? (
                  <button
                    type="button" onClick={() =>
                      guardTransitionAction(() =>
                        onTournamentMatchComplete(
                          hud.winnerId === 'p2' ? 'p2' : 'p1',
                          hud.p1.roundsWon,
                          hud.p2.roundsWon,
                          buildCurrentReplay(),
                          replaySaved,
                        ),
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 rounded-lg hover:brightness-110 transition-all cursor-pointer whitespace-nowrap shadow-[0_0_24px_rgba(245,158,11,0.35)]"
                  >
                    <Trophy className="w-4 h-4" />
                    <span>Advance Bracket</span>
                  </button>
                ) : (
                  <>
                    {mode === 'ai_vs_ai' && onRandomizeSpectatorRematch && (
                      <button
                        type="button" onClick={() => guardTransitionAction(onRandomizeSpectatorRematch)}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-violet-400 via-fuchsia-400 to-amber-300 rounded-lg hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <Shuffle className="w-4 h-4" />
                        <span>Randomize Both &amp; Rematch</span>
                      </button>
                    )}
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="button" onClick={() => guardTransitionAction(handleRestartMatch)}
                        className={`flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                          mode === 'ai_vs_ai'
                            ? 'text-amber-100 bg-amber-500/20 border border-amber-400/50 hover:bg-amber-500/30'
                            : 'text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400'
                        }`}
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Rematch</span>
                      </button>
                      <button
                        type="button" onClick={() => guardTransitionAction(onExitToSelect)}
                        className="flex-1 py-2.5 px-5 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-100/20 rounded-lg hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Fighter Select
                      </button>
                    </div>
                  </>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  {onSaveReplay && (
                    <button
                      type="button" disabled={replaySaved}
                      onClick={handleSaveCurrentReplay}
                      className={`flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-bold tracking-wider uppercase rounded-lg border transition-colors whitespace-nowrap ${
                        replaySaved
                          ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 cursor-default'
                          : 'bg-black/50 border-amber-200/25 text-amber-100/85 hover:text-amber-50 hover:border-amber-300/55 hover:bg-amber-500/12 cursor-pointer'
                      }`}
                    >
                      {replaySaved ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-300" />
                          <span>Replay Saved</span>
                        </>
                      ) : (
                        <>
                          <Film className="w-3.5 h-3.5 text-amber-300" />
                          <span>Save Replay</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      guardTransitionAction(onExitToTitle ?? onExitToSelect)
                    }
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-bold tracking-wider uppercase rounded-lg border border-amber-200/25 bg-black/50 text-amber-100/85 hover:text-amber-50 hover:border-amber-300/55 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Home className="w-3.5 h-3.5 text-amber-300" />
                    <span>Main Menu</span>
                  </button>
                </div>
              </div>
              {mode === 'ai_vs_ai' && (
                <div className="mt-2.5 text-[10px] tracking-wider uppercase text-amber-100/45">
                  {tournamentMatchLabel
                    ? 'AI Tournament · Not saved to Battle Records'
                    : 'Spectator match · Not saved to Battle Records'}
                </div>
              )}
            </div>
          </div>
        )}

      {/* Arcade Gauntlet Stage End / Continue / Game Over Screen */}
      {!isReplayMode &&
        mode === 'arcade' &&
        hud.phase === 'MATCH_END' &&
        !(hud.isBossMatch && hud.winnerId === 'p1') && (
          <div
            className={`absolute inset-0 z-30 bg-black/22 flex items-center p-4 ${
              hud.winnerX === null
                ? 'justify-center'
                : hud.winnerX >= ARENA_WIDTH * 0.5
                  ? 'justify-center sm:justify-start sm:pl-6 md:pl-10'
                  : 'justify-center sm:justify-end sm:pr-6 md:pr-10'
            }`}
          >
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="w-full max-w-[420px] sm:max-w-[440px] bg-[#140c10]/92 border border-amber-200/25 rounded-xl p-4 sm:p-6 pb-6 text-center shadow-2xl modal-dvh dojo-scroll-y"
            >
              {hud.winnerId === 'p1' ? (
                <>
                  <div className="text-xs font-bold tracking-[0.25em] uppercase text-emerald-300/90">
                    STAGE {hud.arcadeStage} CLEARED
                  </div>
                  <div className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold tracking-wider uppercase text-amber-300 text-balance">
                    {hud.bannerText}
                  </div>
                  <p className="mt-2 text-sm text-amber-100/80">
                    {hud.bannerSubtext}
                  </p>
                  {hud.victoryQuote && (
                    <p className="mt-2 px-3 py-1.5 rounded-lg bg-black/45 border border-amber-200/14 text-xs italic text-amber-200/90 leading-snug">
                      “{hud.victoryQuote}”
                    </p>
                  )}
                  {(() => {
                    const titleId = loadEquippedTitleId({
                      stats,
                      masteryState,
                      trialProgress,
                      raidClears: loadRaidClears(),
                    });
                    const badge = getTitleBadgeSpec(titleId);
                    return (
                      <div
                        className={`mt-2.5 inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border ${badge.borderClass}`}
                      >
                        <span
                          className="w-7 h-7 rounded border flex flex-col items-center justify-center shrink-0 leading-none"
                          style={{
                            backgroundColor: badge.bgHex,
                            borderColor: badge.colorPrimary,
                            color: badge.colorSecondary,
                          }}
                        >
                          <span className="text-[12px] font-black">{badge.sealChar}</span>
                          <span className="text-[7px] font-bold opacity-85">{badge.kanjiSub}</span>
                        </span>
                        <div className="text-left leading-tight">
                          <div className="text-[9px] font-bold uppercase tracking-[0.18em] opacity-75">
                            Calligraphy Seal
                          </div>
                          <div className="font-display text-xs font-extrabold uppercase tracking-wider">
                            {badge.title}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="mt-5 py-3 px-4 bg-black/45 border border-amber-100/10 rounded-lg flex items-center justify-center gap-6">
                    <div className="text-center">
                      <div className="text-xs text-amber-100/60">
                        {hud.p1.name}
                      </div>
                      <div className="font-mono-tabular text-2xl font-bold text-amber-50">
                        {hud.p1.roundsWon}
                      </div>
                    </div>
                    <span className="text-amber-200/35 text-lg font-display">
                      —
                    </span>
                    <div className="text-center">
                      <div className="text-xs text-amber-100/60">
                        {hud.p2.name}
                      </div>
                      <div className="font-mono-tabular text-2xl font-bold text-amber-50">
                        {hud.p2.roundsWon}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex flex-col sm:flex-row gap-3">
                    <button
                      type="button" onClick={() => onArcadeStageWin && guardTransitionAction(onArcadeStageWin)}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <span>Next Match</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        guardTransitionAction(onExitToTitle ?? onExitToSelect)
                      }
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-100/20 rounded-lg hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Home className="w-4 h-4 text-amber-300" />
                      <span>Main Menu</span>
                    </button>
                  </div>
                  {onSaveReplay && (
                    <button
                      type="button" disabled={replaySaved}
                      onClick={handleSaveCurrentReplay}
                      className={`mt-2.5 w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-bold tracking-wider uppercase rounded-lg border transition-colors whitespace-nowrap ${
                        replaySaved
                          ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 cursor-default'
                          : 'bg-black/50 border-amber-200/25 text-amber-100/85 hover:text-amber-50 hover:border-amber-300/55 hover:bg-amber-500/12 cursor-pointer'
                      }`}
                    >
                      {replaySaved ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-300" />
                          <span>Replay Saved</span>
                        </>
                      ) : (
                        <>
                          <Film className="w-3.5 h-3.5 text-amber-300" />
                          <span>Save Replay</span>
                        </>
                      )}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div className="text-xs font-bold tracking-[0.25em] uppercase text-orange-300/85">
                    {continuesRemaining > 0
                      ? `DEFEAT · STAGE ${hud.arcadeStage}`
                      : 'GAUNTLET ENDED'}
                  </div>
                  <div className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold tracking-wider uppercase text-orange-400 text-balance">
                    {continuesRemaining > 0
                      ? `${hud.p2.name} PREVAILS`
                      : 'GAME OVER'}
                  </div>
                  <p className="mt-2 text-sm text-amber-100/80">
                    {continuesRemaining > 0
                      ? `${continuesRemaining} ${continuesRemaining === 1 ? 'Continue' : 'Continues'} remaining to retry Stage ${hud.arcadeStage}.`
                      : 'No Continues remaining. Start a new Arcade Gauntlet run.'}
                  </p>

                  <div className="mt-6 flex flex-col sm:flex-row gap-3">
                    {continuesRemaining > 0 ? (
                      <button
                        type="button" onClick={() =>
                          guardTransitionAction(() => {
                            onArcadeUseContinue?.();
                            handleRestartMatch();
                          })
                        }
                        className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Use Continue ({continuesRemaining} Left)</span>
                      </button>
                    ) : (
                      <button
                        type="button" onClick={() => onArcadeRestartRun && guardTransitionAction(onArcadeRestartRun)}
                        className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Play Again</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        guardTransitionAction(onExitToTitle ?? onExitToSelect)
                      }
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-100/20 rounded-lg hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Home className="w-4 h-4 text-amber-300" />
                      <span>Main Menu</span>
                    </button>
                  </div>
                  {onSaveReplay && (
                    <button
                      type="button" disabled={replaySaved}
                      onClick={handleSaveCurrentReplay}
                      className={`mt-2.5 w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-bold tracking-wider uppercase rounded-lg border transition-colors whitespace-nowrap ${
                        replaySaved
                          ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 cursor-default'
                          : 'bg-black/50 border-amber-200/25 text-amber-100/85 hover:text-amber-50 hover:border-amber-300/55 hover:bg-amber-500/12 cursor-pointer'
                      }`}
                    >
                      {replaySaved ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-300" />
                          <span>Replay Saved</span>
                        </>
                      ) : (
                        <>
                          <Film className="w-3.5 h-3.5 text-amber-300" />
                          <span>Save Replay</span>
                        </>
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}

      {/* Interactive Combo Trials Live Sequence HUD (Dojo Training) */}
      {mode === 'training' && comboTrialsOpen && !hud.isSuperFreeze && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-[74px] sm:top-[84px] left-1/2 -translate-x-1/2 z-20 w-[min(94vw,620px)] rounded-xl border border-emerald-300/35 bg-[#0a0f12]/90 px-3 py-2 shadow-xl space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-display text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-emerald-200 truncate">
                Trial {activeTrial.index}/4: {activeTrial.title}
              </span>
              {trialProgress[activeTrial.id] && (
                <span className="text-amber-300 text-xs font-bold">★</span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {fighterTrials.map((tr, i) => {
                const done = Boolean(trialProgress[tr.id]);
                const cur = i === activeTrialIdx;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      activeTrialIdxRef.current = i;
                      trialStepIdxRef.current = 0;
                      trialCompletedRef.current = false;
                      setActiveTrialIdx(i);
                      setTrialStepIdx(0);
                      setTrialCompletedBanner(false);
                      resetTrainingPositions(gameRef.current, tr.autoFillSurge);
                      setHud(extractHUDSnapshot(gameRef.current));
                    }}
                    className={`min-w-[26px] h-[22px] px-1.5 rounded text-[10px] font-mono-tabular font-bold border cursor-pointer ${
                      cur
                        ? 'bg-emerald-400 text-[#07120e] border-emerald-300'
                        : done
                          ? 'bg-amber-500/25 border-amber-300/55 text-amber-200'
                          : 'bg-black/50 border-white/15 text-amber-100/70'
                    }`}
                  >
                    {done ? `★${tr.index}` : `T${tr.index}`}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  trialStepIdxRef.current = 0;
                  trialCompletedRef.current = false;
                  setTrialStepIdx(0);
                  setTrialCompletedBanner(false);
                  resetTrainingPositions(gameRef.current, activeTrial.autoFillSurge);
                  setHud(extractHUDSnapshot(gameRef.current));
                }}
                className="h-[22px] px-2 rounded text-[10px] font-bold uppercase tracking-wider bg-white/8 border border-amber-100/20 text-amber-100/85 hover:bg-white/14 cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 py-0.5">
            {activeTrial.steps.map((step, sIdx) => {
              const hit = sIdx < trialStepIdx || trialCompletedBanner;
              const isNext = sIdx === trialStepIdx && !trialCompletedBanner;
              return (
                <div key={step.id} className="inline-flex items-center gap-1">
                  {sIdx > 0 && (
                    <span className="text-xs font-bold text-amber-200/55">→</span>
                  )}
                  <div
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border transition-colors ${
                      hit
                        ? 'bg-emerald-500/32 border-emerald-300 text-emerald-100'
                        : isNext
                          ? 'bg-amber-500/20 border-amber-300/75 text-amber-50'
                          : 'bg-black/55 border-amber-100/18 text-amber-100/65'
                    }`}
                  >
                    {showTouchControls ? (
                      step.touchTokens.map((tok, tIdx) =>
                        tok.kind === 'btn' ? (
                          <TouchActionPill key={tIdx} button={tok.button} compact />
                        ) : tok.kind === 'dir' ? (
                          <TouchDirPill key={tIdx} label={tok.label} compact />
                        ) : (
                          <span key={tIdx} className="text-[10px] font-bold opacity-80">
                            {tok.label}
                          </span>
                        ),
                      )
                    ) : (
                      <span className="font-mono-tabular text-[11px] font-extrabold tracking-wide whitespace-nowrap">
                        {formatTrialStepKey(step, keybinds.single)}
                      </span>
                    )}
                    {hit && <Check className="w-3 h-3 text-emerald-300 shrink-0" />}
                  </div>
                </div>
              );
            })}
          </div>

          {trialCompletedBanner ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-500/22 border border-emerald-300/65 px-2.5 py-1.5">
              <span className="font-display text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                ★ TRIAL COMPLETE!
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    trialStepIdxRef.current = 0;
                    trialCompletedRef.current = false;
                    setTrialStepIdx(0);
                    setTrialCompletedBanner(false);
                    resetTrainingPositions(gameRef.current, activeTrial.autoFillSurge);
                    setHud(extractHUDSnapshot(gameRef.current));
                  }}
                  className="px-2 py-0.5 rounded bg-black/55 border border-emerald-200/40 text-[10px] font-bold uppercase text-emerald-100 cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    const nextIdx = (activeTrialIdx + 1) % fighterTrials.length;
                    const nextTr = fighterTrials[nextIdx];
                    activeTrialIdxRef.current = nextIdx;
                    trialStepIdxRef.current = 0;
                    trialCompletedRef.current = false;
                    setActiveTrialIdx(nextIdx);
                    setTrialStepIdx(0);
                    setTrialCompletedBanner(false);
                    resetTrainingPositions(gameRef.current, nextTr.autoFillSurge);
                    setHud(extractHUDSnapshot(gameRef.current));
                  }}
                  className="px-2.5 py-0.5 rounded bg-emerald-400 text-[#06130e] text-[10px] font-extrabold uppercase cursor-pointer"
                >
                  Next Trial
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center text-[10px] text-amber-100/65 truncate">
              {activeTrial.hint}
            </div>
          )}
        </div>
      )}

      {/* Cinematic Ult-vs-Ult Surge Clash Prompt Banner */}
      {hud.surgeClash && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            touchInputRef.current.lightPressed = true;
          }}
          className="absolute top-[24%] left-1/2 -translate-x-1/2 z-30 w-[min(90vw,420px)] rounded-xl border-2 border-yellow-300/85 bg-[#0b0612]/92 px-4 py-2.5 text-center shadow-2xl select-none cursor-pointer"
        >
          <div className="font-display text-lg sm:text-2xl font-black uppercase tracking-[0.14em] text-yellow-200">
            CLASH! TAP FAST!
          </div>
          <div className="mt-1.5 relative h-3 rounded-full bg-black/80 border border-white/25 overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-75"
              style={{width: `${Math.round(((hud.surgeClash.balance + 1) / 2) * 100)}%`}}
            />
            <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/80" />
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] font-mono-tabular font-bold uppercase text-amber-100/85">
            <span>P1 Taps: {hud.surgeClash.p1Taps}</span>
            <span className="text-yellow-300">{hud.surgeClash.timeLeft.toFixed(1)}s</span>
            <span>P2 Taps: {hud.surgeClash.p2Taps}</span>
          </div>
        </div>
      )}

      {/* Multi-Touch Virtual Controls (Left 8-Way D-Pad & Right Action Buttons) */}
      {showTouchControls && (
        <TouchControls
          inputRef={touchInputRef}
          fighterStyle={hud.p1.style}
          surgeReady={hud.p1.energy >= hud.p1.maxEnergy}
          energyPct={(hud.p1.energy / hud.p1.maxEnergy) * 100}
          skillCooldowns={hud.p1.skillCooldowns}
          dodgeCooldown={hud.p1.dodgeCooldown}
          assistAvailable={Boolean(
            hud.crew?.active && hud.crew.p1NextAssistStyle,
          )}
          assistCooldown={hud.p1.assistCooldown}
          assistStyle={hud.crew?.p1NextAssistStyle ?? undefined}
          layout={touchLayout}
          disabled={
            paused ||
            movelistOpen ||
            keybindsOpen ||
            touchCustomizerOpen ||
            hud.phase === 'MATCH_END'
          }
        />
      )}

      {/* Replay Theater Dual Live Input Visualizer */}
      {isReplayMode && !hud.isSuperFreeze && replayShowTaps && (
        <>
          <div className="pointer-events-none fixed sm:absolute bottom-16 sm:bottom-14 left-2 sm:left-3 z-20 max-w-[48vw]">
            <AIInputVisualizer
              side="left" slotLabel={mode === 'ai_vs_ai' ? 'AI 1' : 'P1'}
              fighterName={hud.p1.name}
              style={hud.p1.style}
              difficultyLabel={
                mode === 'ai_vs_ai' ? hud.ai1DifficultyLevel : undefined
              }
              input={hud.p1Input}
            />
          </div>
          <div className="pointer-events-none fixed sm:absolute bottom-16 sm:bottom-14 right-2 sm:right-3 z-20 max-w-[48vw]">
            <AIInputVisualizer
              side="right" slotLabel={
                mode === 'ai_vs_ai'
                  ? 'AI 2'
                  : mode === 'local_pvp'
                    ? 'P2'
                    : 'AI'
              }
              fighterName={hud.p2.name}
              style={hud.p2.style}
              difficultyLabel={
                mode === 'ai_vs_ai'
                  ? hud.ai2DifficultyLevel
                  : mode === 'local_pvp'
                    ? undefined
                    : hud.aiDifficultyLevel
              }
              input={hud.p2Input}
            />
          </div>
        </>
      )}

      {/* Replay Theater Bottom Playback HUD */}
      {isReplayMode && replayData && (
        <div className="fixed sm:absolute bottom-2.5 sm:bottom-3 inset-x-0 z-[26] flex justify-center pointer-events-none px-2">
          <div className="pointer-events-auto max-w-full dojo-scroll-x inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#0d0811]/92 border border-amber-300/35 shadow-[0_8px_32px_rgba(0,0,0,0.75)]">
            <span className="hidden md:inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-400/15 border border-amber-300/35 text-[10px] font-bold tracking-wider uppercase text-amber-200 whitespace-nowrap shrink-0">
              <Film className="w-3 h-3 text-amber-300" />
              <span>{replayFinished ? 'Ended' : 'Replay'}</span>
              <span className="font-mono-tabular text-amber-100/80">
                {formatReplayDuration(replayDisplayFrame)} /{' '}
                {formatReplayDuration(replayData.totalFrames)}
              </span>
            </span>
            {replayFinished && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-300/45 text-[10px] font-extrabold tracking-wider uppercase text-emerald-100 whitespace-nowrap shrink-0">
                <Trophy className="w-3 h-3 text-amber-300" />
                <span>
                  {replayData.winnerId === 'p1'
                    ? hud.p1.name
                    : replayData.winnerId === 'p2'
                      ? hud.p2.name
                      : 'Draw'}{' '}
                  {replayData.p1RoundsWon}–{replayData.p2RoundsWon}
                </span>
              </span>
            )}

            <button
              type="button" onClick={(e) => {
                e.currentTarget.blur();
                if (replayFinished) {
                  handleRestartReplay();
                } else {
                  setReplayPlaying((prev) => !prev);
                }
              }}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 text-[#0b0709] text-[10px] sm:text-[11px] font-extrabold tracking-wider uppercase hover:brightness-110 transition-all cursor-pointer whitespace-nowrap shrink-0" title={replayPlaying ? 'Pause replay (Space)' : 'Play replay (Space)'}
            >
              {replayPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>{replayFinished ? 'Replay' : 'Play'}</span>
                </>
              )}
            </button>

            <div
              className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-black/55 border border-amber-100/12 shrink-0" role="group" aria-label="Replay Playback Speed"
            >
              {([0.5, 1, 2] as const).map((spd) => {
                const active = replaySpeed === spd;
                return (
                  <button
                    key={spd}
                    type="button" onClick={(e) => {
                      e.currentTarget.blur();
                      setReplaySpeed(spd);
                    }}
                    className={`min-h-[30px] px-2 py-0.5 rounded-md font-mono text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-amber-400/90 text-[#0b0709]'
                        : 'text-amber-100/65 hover:text-amber-50 hover:bg-white/5'
                    }`}
                  >
                    {spd === 0.5 ? '0.5x' : spd === 1 ? '1.0x' : '2.0x'}
                  </button>
                );
              })}
            </div>

            <button
              type="button" onClick={(e) => {
                e.currentTarget.blur();
                handleRestartReplay();
              }}
              className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/50 border border-amber-100/18 text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-amber-100/85 hover:text-amber-50 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap shrink-0" title="Restart replay from frame 0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">Restart</span>
            </button>

            <button
              type="button" onClick={(e) => {
                e.currentTarget.blur();
                setReplayShowTaps((prev) => !prev);
              }}
              className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold tracking-wider uppercase border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                replayShowTaps
                  ? 'bg-violet-500/25 border-violet-300/60 text-violet-100'
                  : 'bg-black/45 border-amber-100/15 text-amber-100/60 hover:text-amber-50'
              }`}
              title="Toggle live input taps for both fighters"
            >
              {replayShowTaps ? (
                <Eye className="w-3.5 h-3.5 text-violet-300" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-amber-100/50" />
              )}
              <span>Taps: {replayShowTaps ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button" onClick={(e) => {
                e.currentTarget.blur();
                setShowInputHistory((prev) => !prev);
              }}
              className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold tracking-wider uppercase border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                showInputHistory
                  ? 'bg-cyan-500/25 border-cyan-300/60 text-cyan-100'
                  : 'bg-black/45 border-amber-100/15 text-amber-100/60 hover:text-amber-50'
              }`}
              title="Toggle scrolling input history tape"
            >
              <span>Tape: {showInputHistory ? 'ON' : 'OFF'}</span>
            </button>

            <div className="h-4 w-px bg-amber-100/15 shrink-0" />

            <button
              type="button" onClick={(e) => {
                e.currentTarget.blur();
                onExitReplay?.();
              }}
              className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/55 border border-rose-400/40 text-[10px] sm:text-[11px] font-bold tracking-wider uppercase text-rose-100 hover:bg-rose-900/65 hover:border-rose-300/60 transition-colors cursor-pointer whitespace-nowrap shrink-0" title="Exit replay and return to Match Replays"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-300" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      )}

      {/* Real-Time AI Input Visualizer Panels (Lower-Left & Lower-Right) */}
      {!isReplayMode &&
        !paused &&
        !hud.isSuperFreeze &&
        hud.phase !== 'MATCH_END' &&
        mode === 'ai_vs_ai' &&
        spectatorShowTaps && (
          <>
            <div className="pointer-events-none fixed sm:absolute bottom-14 sm:bottom-3 left-2 sm:left-3 z-20 max-w-[48vw]">
              <AIInputVisualizer
                side="left" slotLabel="AI 1" fighterName={hud.p1.name}
                style={hud.p1.style}
                difficultyLabel={hud.ai1DifficultyLevel}
                input={hud.p1Input}
              />
            </div>
            <div className="pointer-events-none fixed sm:absolute bottom-14 sm:bottom-3 right-2 sm:right-3 z-20 max-w-[48vw]">
              <AIInputVisualizer
                side="right" slotLabel="AI 2" fighterName={hud.p2.name}
                style={hud.p2.style}
                difficultyLabel={hud.ai2DifficultyLevel}
                input={hud.p2Input}
              />
            </div>
          </>
        )}

      {!isReplayMode &&
        !paused &&
        !hud.isSuperFreeze &&
        hud.phase !== 'MATCH_END' &&
        mode !== 'ai_vs_ai' &&
        mode !== 'local_pvp' &&
        showAiInputDisplay && (
          <div
            className={`pointer-events-none fixed sm:absolute right-2 sm:right-3 z-20 ${
              showTouchControls ? 'bottom-44 sm:bottom-48' : 'bottom-8 sm:bottom-9'
            }`}
          >
            <AIInputVisualizer
              side="right" slotLabel={mode === 'training' ? 'DUMMY' : 'AI'}
              fighterName={hud.p2.name}
              style={hud.p2.style}
              difficultyLabel={mode === 'training' ? undefined : hud.aiDifficultyLevel}
              input={hud.p2Input}
              compact
            />
          </div>
        )}

      {/* Compact Spectator Control Bar (Bottom Center in AI vs. AI Mode) */}
      {!isReplayMode &&
        mode === 'ai_vs_ai' &&
        !paused &&
        !hud.isSuperFreeze &&
        hud.phase !== 'MATCH_END' && (
          <div className="fixed sm:absolute bottom-2.5 sm:bottom-3 inset-x-0 z-[24] flex justify-center pointer-events-none px-2">
            <div className="pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 rounded-xl bg-[#0d0811]/86 border border-violet-300/28 shadow-[0_8px_28px_rgba(0,0,0,0.65)]">
              <button
                type="button" onClick={(e) => {
                  e.currentTarget.blur();
                  setSpectatorShowTaps((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold tracking-wider uppercase border transition-colors cursor-pointer whitespace-nowrap ${
                  spectatorShowTaps
                    ? 'bg-violet-500/25 border-violet-300/60 text-violet-100'
                    : 'bg-black/45 border-amber-100/15 text-amber-100/60 hover:text-amber-50'
                }`}
                title="Toggle Live AI Input Visualizer"
              >
                {spectatorShowTaps ? (
                  <Eye className="w-3.5 h-3.5 text-violet-300" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 text-amber-100/50" />
                )}
                <span>AI Taps: {spectatorShowTaps ? 'ON' : 'OFF'}</span>
              </button>

              <div className="h-4 w-px bg-amber-100/15" />

              <div
                className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-black/55 border border-amber-100/12" role="group" aria-label="Spectator Match Speed"
              >
                {([0.5, 1, 1.5] as const).map((spd) => {
                  const active = spectatorSpeed === spd;
                  return (
                    <button
                      key={spd}
                      type="button" onClick={(e) => {
                        e.currentTarget.blur();
                        setSpectatorSpeed(spd);
                      }}
                      className={`px-2 py-1 rounded-md font-mono text-[10px] sm:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-amber-400/90 text-[#0b0709]'
                          : 'text-amber-100/65 hover:text-amber-50 hover:bg-white/5'
                      }`}
                      title={`Set match speed to ${spd}x`}
                    >
                      {spd === 0.5 ? '0.5x' : spd === 1 ? '1.0x' : '1.5x'}
                    </button>
                  );
                })}
              </div>

              {onRandomizeSpectatorRematch && (
                <>
                  <div className="hidden sm:block h-4 w-px bg-amber-100/15" />
                  <button
                    type="button" onClick={(e) => {
                      e.currentTarget.blur();
                      onRandomizeSpectatorRematch();
                    }}
                    className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/45 border border-amber-100/15 text-[10px] font-bold tracking-wider uppercase text-amber-100/75 hover:text-amber-50 hover:border-violet-300/45 transition-colors cursor-pointer whitespace-nowrap" title="Randomize both fighters and restart"
                  >
                    <Shuffle className="w-3 h-3 text-violet-300" />
                    <span>Reroll</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}

      {/* Quiet Bottom-Right Keyboard Hint (Desktop only — hidden on Mobile & Tablet Portrait/Landscape) */}
      {!isReplayMode && !showTouchControls && !isMobileTablet && mode !== 'ai_vs_ai' && (
        <div className="pointer-events-none hidden md:block absolute bottom-3 right-4 z-20 text-[11px] text-amber-100/45">
          {mode === 'local_pvp'
            ? `P1: ${formatKeyCode(keybinds.p1.left)}/${formatKeyCode(keybinds.p1.right)}/${formatKeyCode(keybinds.p1.up)}/${formatKeyCode(keybinds.p1.down)} · ${formatKeyCode(keybinds.p1.light)}/${formatKeyCode(keybinds.p1.heavy)}/${formatKeyCode(keybinds.p1.kick)}/${formatKeyCode(keybinds.p1.grapple)} · ${formatKeyCode(keybinds.p1.dodge)} Dodge · Skills ${formatKeyCode(keybinds.p1.skill1)}/${formatKeyCode(keybinds.p1.skill2)}/${formatKeyCode(keybinds.p1.skill3)} · ${formatKeyCode(keybinds.p1.surge)} | P2: ${formatKeyCode(keybinds.p2.left)}/${formatKeyCode(keybinds.p2.right)}/${formatKeyCode(keybinds.p2.up)}/${formatKeyCode(keybinds.p2.down)} · ${formatKeyCode(keybinds.p2.light)}/${formatKeyCode(keybinds.p2.heavy)}/${formatKeyCode(keybinds.p2.kick)}/${formatKeyCode(keybinds.p2.grapple)} · ${formatKeyCode(keybinds.p2.dodge)} Dodge · Skills ${formatKeyCode(keybinds.p2.skill1)}/${formatKeyCode(keybinds.p2.skill2)}/${formatKeyCode(keybinds.p2.skill3)} · ${formatKeyCode(keybinds.p2.surge)}`
            : `${formatKeyCode(keybinds.single.left)}/${formatKeyCode(keybinds.single.right)} Move · 2× Dash · ${formatKeyCode(keybinds.single.dodge)} Dodge · Auto-Guard · ${formatKeyCode(keybinds.single.light)}×3 Auto · ${formatKeyCode(keybinds.single.heavy)} Heavy · ${formatKeyCode(keybinds.single.kick)} Kick · ${formatKeyCode(keybinds.single.grapple)} Throw · ${formatKeyCode(keybinds.single.skill1)}/${formatKeyCode(keybinds.single.skill2)}/${formatKeyCode(keybinds.single.skill3)} Skills · ${formatKeyCode(keybinds.single.surge)} Surge`}
        </div>
      )}

      {movelistOpen && (
        <MovelistModal
          mode={mode}
          p1Style={hud.p1.style}
          p2Style={hud.p2.style}
          initialTab={initialMovelistTab}
          keybinds={keybinds}
          touchUiMode={touchUiMode}
          onClose={closeMovelist}
        />
      )}

      {keybindsOpen && (
        <SettingsModal
          keybinds={keybinds}
          onUpdateKeybinds={onUpdateKeybinds}
          sfxVolume={sfxVolume}
          onChangeSfxVolume={onChangeSfxVolume}
          musicVolume={musicVolume}
          onChangeMusicVolume={onChangeMusicVolume}
          uiVolume={resolvedUiVolume}
          onChangeUiVolume={handleUiVolumeChange}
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
          onResetStats={onResetStats}
          replays={replays}
          onWatchReplay={onWatchReplay}
          onDeleteReplay={onDeleteReplay}
          onImportReplay={onImportReplay}
          masteryState={masteryState}
          onClaimBounty={onClaimBounty}
          onRefreshBounties={onRefreshBounties}
          mode={mode}
          p1Style={hud.p1.style}
          p2Style={hud.p2.style}
          initialMovelistTab={initialMovelistTab}
          initialTab="general" onClose={closeKeybinds}
        />
      )}

      {touchCustomizerOpen && isMobileTablet && onChangeTouchLayout && (
        <TouchControlCustomizer
          initialLayout={touchLayout}
          onSave={(next) => {
            onChangeTouchLayout(next);
            setTouchCustomizerOpen(false);
            setLayoutSavedToast(true);
            if (layoutSavedTimerRef.current !== null) {
              window.clearTimeout(layoutSavedTimerRef.current);
            }
            layoutSavedTimerRef.current = window.setTimeout(() => {
              setLayoutSavedToast(false);
              layoutSavedTimerRef.current = null;
            }, 2200);
          }}
          onCancel={() => setTouchCustomizerOpen(false)}
        />
      )}
    </div>
  );
}
