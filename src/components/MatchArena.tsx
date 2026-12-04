import {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  DUMMY_BEHAVIOR_OPTIONS,
  ELEMENTAL_MASTER_STYLES,
} from '../game/constants';
import {
  createMatchState,
  drainPendingStats,
  extractHUDSnapshot,
  stepGame,
} from '../game/engine';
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
import {renderGameFrame} from '../game/renderer';
import {sound} from '../game/sound';
import {
  AIDifficultyLevel,
  AnnouncerKind,
  ArenaStageId,
  ComboHudMode,
  DummyBehavior,
  ElementStyle,
  GameState,
  HUDStateSnapshot,
  InputState,
  MartialPerkId,
  MatchMode,
  PendingStatDeltas,
  WeaponEnchantment,
} from '../game/types';
import {MovelistTabId} from '../game/movelist';
import {MatchHUD} from './MatchHUD';
import {MovelistModal} from './MovelistModal';
import {SettingsModal} from './SettingsModal';
import {
  TouchControls,
  TouchInputState,
  TouchUiPreference,
} from './TouchControls';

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
  roundsToWin?: number;
  continuesRemaining?: number;
  onArcadeStageWin?: () => void;
  onArcadeUseContinue?: () => void;
  onArcadeRestartRun?: () => void;
  onRecordStats?: (deltas: PendingStatDeltas) => void;
  sfxVolume: number;
  onChangeSfxVolume: (nextVolume: number) => void;
  musicVolume: number;
  onChangeMusicVolume: (nextVolume: number) => void;
  muted: boolean;
  onToggleMute: () => void;
  touchUiMode: TouchUiPreference;
  onChangeTouchUiMode: (next: TouchUiPreference) => void;
  comboHudMode: ComboHudMode;
  onChangeComboHudMode: (next: ComboHudMode) => void;
  highestComboRecord: number;
  keybinds: KeybindConfig;
  onUpdateKeybinds: (next: KeybindConfig) => void;
  onExitToSelect: () => void;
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
    glow: 'drop-shadow-[0_4px_16px_rgba(245,158,11,0.42)]',
  },
  counter_hit: {
    brushFill: '#1e080c',
    accentStroke: '#fb7185',
    titleClass: 'text-rose-300',
    subClass: 'text-orange-100/90',
    glow: 'drop-shadow-[0_4px_16px_rgba(244,63,94,0.45)]',
  },
  unstoppable: {
    brushFill: '#170a1e',
    accentStroke: '#e879f9',
    titleClass: 'text-yellow-200',
    subClass: 'text-fuchsia-200/95',
    glow: 'drop-shadow-[0_4px_18px_rgba(232,121,249,0.5)]',
  },
};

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
  roundsToWin,
  continuesRemaining = 0,
  onArcadeStageWin,
  onArcadeUseContinue,
  onArcadeRestartRun,
  onRecordStats,
  sfxVolume,
  onChangeSfxVolume,
  musicVolume,
  onChangeMusicVolume,
  muted,
  onToggleMute,
  touchUiMode,
  onChangeTouchUiMode,
  comboHudMode,
  onChangeComboHudMode,
  highestComboRecord,
  keybinds,
  onUpdateKeybinds,
  onExitToSelect,
}: MatchArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<GameState>(
    createMatchState(p1Style, p2Style, p1Enchantment, p2Enchantment, mode, {
      arcadeStage,
      isBoss,
      aiDifficulty,
      aiDifficultyLevel,
      roundsToWin,
      arena,
      p1Perks,
      p2Perks,
      initialHighestCombo: highestComboRecord,
    }),
  );
  const [paused, setPaused] = useState(false);
  const [trainingPanelOpen, setTrainingPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [hasTouchDevice, setHasTouchDevice] = useState(
    () =>
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0),
  );
  const [isNarrowPortrait, setIsNarrowPortrait] = useState(() =>
    typeof window !== 'undefined'
      ? window.innerWidth < 768 && window.innerHeight > window.innerWidth * 1.05
      : false,
  );
  const [landscapeHintDismissed, setLandscapeHintDismissed] = useState(false);
  const [movelistOpen, setMovelistOpen] = useState(false);
  const [keybindsOpen, setKeybindsOpen] = useState(false);

  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const movelistOpenRef = useRef(false);
  movelistOpenRef.current = movelistOpen;
  const keybindsOpenRef = useRef(false);
  keybindsOpenRef.current = keybindsOpen;
  const keybindsRef = useRef(keybinds);
  keybindsRef.current = keybinds;
  const wasPausedBeforeModalRef = useRef(false);
  const lastTimeRef = useRef<number>(performance.now());
  const bossVictoryHandledRef = useRef(false);
  const onRecordStatsRef = useRef(onRecordStats);
  onRecordStatsRef.current = onRecordStats;

  const [hud, setHud] = useState<HUDStateSnapshot>(() =>
    extractHUDSnapshot(gameRef.current),
  );

  // Track held keys & edge-triggered attack/dodge presses for P1 and P2
  const keysHeldRef = useRef<Set<string>>(new Set());
  const edgePressP1Ref = useRef<{
    light: boolean;
    heavy: boolean;
    kick: boolean;
    grapple: boolean;
    throw: boolean;
    skill: boolean;
    surge: boolean;
    dodgeDir: -1 | 0 | 1;
  }>({
    light: false,
    heavy: false,
    kick: false,
    grapple: false,
    throw: false,
    skill: false,
    surge: false,
    dodgeDir: 0,
  });
  const edgePressP2Ref = useRef<{
    light: boolean;
    heavy: boolean;
    kick: boolean;
    grapple: boolean;
    throw: boolean;
    skill: boolean;
    surge: boolean;
    dodgeDir: -1 | 0 | 1;
  }>({
    light: false,
    heavy: false,
    kick: false,
    grapple: false,
    throw: false,
    skill: false,
    surge: false,
    dodgeDir: 0,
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
    throwPressed: false,
    skillPressed: false,
    surgePressed: false,
    dodgeDir: 0,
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
    const checkViewport = () => {
      const narrow =
        window.innerWidth < 768 && window.innerHeight > window.innerWidth * 1.05;
      setIsNarrowPortrait(narrow);
    };
    const handleFirstTouch = () => {
      sound.unlock();
      setHasTouchDevice(true);
    };
    window.addEventListener('resize', checkViewport);
    window.addEventListener('orientationchange', checkViewport);
    window.addEventListener('touchstart', handleFirstTouch, {
      once: true,
      passive: true,
    });
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('orientationchange', checkViewport);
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
      throw: false,
      skill: false,
      surge: false,
      dodgeDir: 0,
    };
    edgePressP2Ref.current = {
      light: false,
      heavy: false,
      kick: false,
      grapple: false,
      throw: false,
      skill: false,
      surge: false,
      dodgeDir: 0,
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
      throwPressed: false,
      skillPressed: false,
      surgePressed: false,
      dodgeDir: 0,
    };
    lastTapP1Ref.current = {left: 0, right: 0};
    lastTapP2Ref.current = {left: 0, right: 0};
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

  const handleRestartMatch = () => {
    sound.unlock();
    setMovelistOpen(false);
    setKeybindsOpen(false);
    const pending = drainPendingStats(gameRef.current);
    if (pending) {
      onRecordStatsRef.current?.(pending);
    }
    bossVictoryHandledRef.current = false;
    let nextP2Style = p2Style;
    let nextP2Enchantment = p2Enchantment;
    if (mode === 'survival') {
      const others = ELEMENTAL_MASTER_STYLES.filter((s) => s !== p1Style);
      nextP2Style =
        others[Math.floor(Math.random() * others.length)] ?? p2Style;
      const enchList: WeaponEnchantment[] = [
        'lifesteal',
        'overcharge',
        'iron_will',
      ];
      nextP2Enchantment =
        enchList[Math.floor(Math.random() * enchList.length)] ?? p2Enchantment;
    }
    gameRef.current = createMatchState(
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
        roundsToWin,
        arena,
        p1Perks,
        p2Perks,
        initialHighestCombo: highestComboRecord,
      },
    );
    applyPausedState(false);
    setHud(extractHUDSnapshot(gameRef.current));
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
      state.p1.skillCooldown = 0;
      state.p2.skillCooldown = 0;
    }
    setHud(extractHUDSnapshot(state));
  };

  const toggleDamageScaling = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    state.training.damageScalingEnabled = !state.training.damageScalingEnabled;
    setHud(extractHUDSnapshot(state));
  };

  const cycleDummyBehavior = (
    delta: -1 | 1,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    e.currentTarget.blur();
    const state = gameRef.current;
    const idx = DUMMY_BEHAVIOR_OPTIONS.findIndex(
      (opt) => opt.id === state.training.dummyBehavior,
    );
    const nextIdx =
      (idx + delta + DUMMY_BEHAVIOR_OPTIONS.length) %
      DUMMY_BEHAVIOR_OPTIONS.length;
    const nextBehavior: DummyBehavior = DUMMY_BEHAVIOR_OPTIONS[nextIdx].id;
    state.training.dummyBehavior = nextBehavior;
    state.ai.dummyBlockHoldTimer = 0;
    state.ai.dummyWasInHitstun = false;
    state.ai.dummyJumpCooldown = 0;
    setHud(extractHUDSnapshot(state));
  };

  useEffect(() => {
    const isLocalPvP = mode === 'local_pvp';

    const onKeyDown = (e: KeyboardEvent) => {
      sound.unlock();
      if (movelistOpenRef.current || keybindsOpenRef.current) return;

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

      const isPauseTrigger =
        code === 'Escape' || (code === 'KeyP' && !boundKeys.has('KeyP'));
      if (isPauseTrigger) {
        if (gameRef.current.phase !== 'MATCH_END') {
          applyPausedState((prev) => !prev);
        }
        return;
      }

      if (pausedRef.current) return;
      keysHeldRef.current.add(code);

      const now = performance.now();
      if (isLocalPvP) {
        // Player 1 custom bindings
        if (isActionCodeMatch(code, 'left', kb.p1, DEFAULT_KEYBINDS.p1)) {
          if (now - lastTapP1Ref.current.left <= DOUBLE_TAP_MS) {
            edgePressP1Ref.current.dodgeDir = -1;
            lastTapP1Ref.current.left = 0;
          } else {
            lastTapP1Ref.current.left = now;
          }
        } else if (
          isActionCodeMatch(code, 'right', kb.p1, DEFAULT_KEYBINDS.p1)
        ) {
          if (now - lastTapP1Ref.current.right <= DOUBLE_TAP_MS) {
            edgePressP1Ref.current.dodgeDir = 1;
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
        if (isActionCodeMatch(code, 'throw', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.throw = true;
        }
        if (isActionCodeMatch(code, 'skill', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.skill = true;
        }
        if (isActionCodeMatch(code, 'surge', kb.p1, DEFAULT_KEYBINDS.p1)) {
          edgePressP1Ref.current.surge = true;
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
            edgePressP2Ref.current.dodgeDir = -1;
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
            edgePressP2Ref.current.dodgeDir = 1;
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
            'throw',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.throw = true;
        }
        if (
          isActionCodeMatch(
            code,
            'skill',
            kb.p2,
            DEFAULT_KEYBINDS.p2,
            P2_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP2Ref.current.skill = true;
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
            edgePressP1Ref.current.dodgeDir = -1;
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
            edgePressP1Ref.current.dodgeDir = 1;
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
            'throw',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.throw = true;
        }
        if (
          isActionCodeMatch(
            code,
            'skill',
            kb.single,
            DEFAULT_KEYBINDS.single,
            SINGLE_LEGACY_FALLBACKS,
          )
        ) {
          edgePressP1Ref.current.skill = true;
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
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysHeldRef.current.clear();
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
    lastTimeRef.current = performance.now();
    let hudAccumulator = 0;
    const isLocalPvP = mode === 'local_pvp';

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;

      if (!pausedRef.current) {
        const held = keysHeldRef.current;
        const touch = touchInputRef.current;
        const kb = keybindsRef.current;
        if (isLocalPvP) {
          const p1Input: InputState = {
            left: isActionHeld(held, 'left', kb.p1, DEFAULT_KEYBINDS.p1) || touch.left,
            right:
              isActionHeld(held, 'right', kb.p1, DEFAULT_KEYBINDS.p1) ||
              touch.right,
            up: isActionHeld(held, 'up', kb.p1, DEFAULT_KEYBINDS.p1) || touch.up,
            down:
              isActionHeld(held, 'down', kb.p1, DEFAULT_KEYBINDS.p1) ||
              touch.down,
            lightPressed: edgePressP1Ref.current.light || touch.lightPressed,
            heavyPressed: edgePressP1Ref.current.heavy || touch.heavyPressed,
            kickPressed: edgePressP1Ref.current.kick || touch.kickPressed,
            grapplePressed:
              edgePressP1Ref.current.grapple || touch.grapplePressed,
            throwPressed: edgePressP1Ref.current.throw || touch.throwPressed,
            skillPressed: edgePressP1Ref.current.skill || touch.skillPressed,
            surgePressed: edgePressP1Ref.current.surge || touch.surgePressed,
            dodgeDir:
              edgePressP1Ref.current.dodgeDir !== 0
                ? edgePressP1Ref.current.dodgeDir
                : touch.dodgeDir,
          };
          const p2Input: InputState = {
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
            lightPressed: edgePressP2Ref.current.light,
            heavyPressed: edgePressP2Ref.current.heavy,
            kickPressed: edgePressP2Ref.current.kick,
            grapplePressed: edgePressP2Ref.current.grapple,
            throwPressed: edgePressP2Ref.current.throw,
            skillPressed: edgePressP2Ref.current.skill,
            surgePressed: edgePressP2Ref.current.surge,
            dodgeDir: edgePressP2Ref.current.dodgeDir,
          };
          edgePressP1Ref.current = {
            light: false,
            heavy: false,
            kick: false,
            grapple: false,
            throw: false,
            skill: false,
            surge: false,
            dodgeDir: 0,
          };
          edgePressP2Ref.current = {
            light: false,
            heavy: false,
            kick: false,
            grapple: false,
            throw: false,
            skill: false,
            surge: false,
            dodgeDir: 0,
          };
          touch.lightPressed = false;
          touch.heavyPressed = false;
          touch.kickPressed = false;
          touch.grapplePressed = false;
          touch.throwPressed = false;
          touch.skillPressed = false;
          touch.surgePressed = false;
          touch.dodgeDir = 0;
          stepGame(gameRef.current, p1Input, dt, p2Input);
        } else {
          const input: InputState = {
            left:
              isActionHeld(
                held,
                'left',
                kb.single,
                DEFAULT_KEYBINDS.single,
                SINGLE_LEGACY_FALLBACKS,
              ) || touch.left,
            right:
              isActionHeld(
                held,
                'right',
                kb.single,
                DEFAULT_KEYBINDS.single,
                SINGLE_LEGACY_FALLBACKS,
              ) || touch.right,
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
            lightPressed: edgePressP1Ref.current.light || touch.lightPressed,
            heavyPressed: edgePressP1Ref.current.heavy || touch.heavyPressed,
            kickPressed: edgePressP1Ref.current.kick || touch.kickPressed,
            grapplePressed:
              edgePressP1Ref.current.grapple || touch.grapplePressed,
            throwPressed: edgePressP1Ref.current.throw || touch.throwPressed,
            skillPressed: edgePressP1Ref.current.skill || touch.skillPressed,
            surgePressed: edgePressP1Ref.current.surge || touch.surgePressed,
            dodgeDir:
              edgePressP1Ref.current.dodgeDir !== 0
                ? edgePressP1Ref.current.dodgeDir
                : touch.dodgeDir,
          };
          edgePressP1Ref.current = {
            light: false,
            heavy: false,
            kick: false,
            grapple: false,
            throw: false,
            skill: false,
            surge: false,
            dodgeDir: 0,
          };
          touch.lightPressed = false;
          touch.heavyPressed = false;
          touch.kickPressed = false;
          touch.grapplePressed = false;
          touch.throwPressed = false;
          touch.skillPressed = false;
          touch.surgePressed = false;
          touch.dodgeDir = 0;
          stepGame(gameRef.current, input, dt);
        }

        const pending = drainPendingStats(gameRef.current);
        if (pending) {
          onRecordStatsRef.current?.(pending);
        }
      }

      renderGameFrame(ctx, gameRef.current);

      hudAccumulator += dt;
      if (hudAccumulator >= 0.032) {
        hudAccumulator = 0;
        setHud(extractHUDSnapshot(gameRef.current));
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      const remaining = drainPendingStats(gameRef.current);
      if (remaining) {
        onRecordStatsRef.current?.(remaining);
      }
    };
  }, [mode]);

  // Procedural dojo soundtrack & dynamic low-HP final-round tension
  useEffect(() => {
    const isMatchDecidingRound =
      hud.p1.roundsWon + 1 >= hud.roundsToWin ||
      hud.p2.roundsWon + 1 >= hud.roundsToWin;
    const lowHpTension =
      hud.phase === 'FIGHTING' &&
      isMatchDecidingRound &&
      (hud.p1.hp / hud.p1.maxHp < 0.25 || hud.p2.hp / hud.p2.maxHp < 0.25);

    sound.updateMusicState({
      playing: hud.phase !== 'MATCH_END',
      paused,
      isBoss: hud.isBossMatch,
      lowHpTension,
    });
  }, [
    paused,
    hud.phase,
    hud.isBossMatch,
    hud.p1.hp,
    hud.p1.maxHp,
    hud.p1.roundsWon,
    hud.p2.hp,
    hud.p2.maxHp,
    hud.p2.roundsWon,
    hud.roundsToWin,
  ]);

  useEffect(() => {
    return () => {
      sound.stopMusic();
    };
  }, []);

  // Automatically open Arcade Champion screen after Slow-Motion KO finishes against Kage
  useEffect(() => {
    if (
      mode === 'arcade' &&
      hud.isBossMatch &&
      hud.phase === 'MATCH_END' &&
      hud.winnerId === 'p1' &&
      !bossVictoryHandledRef.current
    ) {
      bossVictoryHandledRef.current = true;
      onArcadeStageWin?.();
    }
  }, [mode, hud.isBossMatch, hud.phase, hud.winnerId, onArcadeStageWin]);

  const currentBehaviorLabel =
    DUMMY_BEHAVIOR_OPTIONS.find(
      (opt) => opt.id === hud.training.dummyBehavior,
    )?.label ?? 'Stand Still';

  const initialMovelistTab: MovelistTabId = p1Style;

  const showTouchControls =
    touchUiMode === 'on' || (touchUiMode === 'auto' && hasTouchDevice);

  return (
    <div className="relative w-full h-[100dvh] bg-[#09070a] flex items-center justify-center overflow-hidden touch-none select-none">
      {/* Scaled 16:9 Arena Canvas (Fixed 1280x720 Logical Coordinates) */}
      <div className="relative w-full max-w-[177.78dvh] max-h-[56.25vw] aspect-video shadow-2xl overflow-hidden">
        <canvas
          ref={canvasRef}
          width={ARENA_WIDTH}
          height={ARENA_HEIGHT}
          className="w-full h-full block touch-none"
        />

        {/* Arcade Announcer Brush-Stroke Callout & Disarm Banner (Upper Sky Zone - Non-Obstructing) */}
        {((hud.announcer || hud.disarmBannerTimer > 0) &&
          hud.phase === 'FIGHTING' &&
          !paused &&
          !hud.isSuperFreeze) && (
          <div className="pointer-events-none absolute inset-x-0 top-[13.5%] flex flex-col items-center gap-2 z-20 px-4">
            {hud.announcer && (() => {
              const ann = hud.announcer;
              const theme = ANNOUNCER_STYLES[ann.kind];
              const fadeOut = Math.min(1, ann.timer / 0.34);
              return (
                <div
                  key={ann.id}
                  style={{opacity: fadeOut}}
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
                      className={`font-display text-lg sm:text-2xl font-black tracking-[0.18em] uppercase ${theme.titleClass}`}
                    >
                      {ann.title}
                    </div>
                    <div
                      className={`text-[9px] sm:text-[11px] font-semibold tracking-[0.14em] uppercase ${theme.subClass}`}
                    >
                      {ann.subtitle}
                    </div>
                  </div>
                </div>
              );
            })()}

            {hud.disarmBannerTimer > 0 && (
              <div className="animate-combo-pop px-5 py-1.5 sm:px-6 sm:py-2 rounded-lg bg-gradient-to-r from-red-950/90 via-[#1b0d12]/92 to-amber-950/90 border border-yellow-300/55 shadow-[0_0_28px_rgba(250,204,21,0.35)] backdrop-blur-sm text-center">
                <div className="font-display text-xl sm:text-3xl font-black tracking-[0.2em] uppercase text-yellow-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
                  DISARMED!
                </div>
                {hud.disarmBannerText && (
                  <div className="mt-0.5 text-[10px] sm:text-xs font-bold tracking-[0.16em] uppercase text-amber-100/90">
                    {hud.disarmBannerText} · 8s Unarmed Combat
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Center Round / KO / Perfect Round Banner */}
        {hud.bannerText && hud.phase !== 'MATCH_END' && !paused && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center z-20 px-4">
            <div
              className={`px-5 py-2.5 sm:px-8 sm:py-4 rounded-xl backdrop-blur-sm text-center ${
                hud.isPerfectRoundBanner
                  ? 'animate-announcer-brush bg-gradient-to-r from-amber-950/88 via-[#180d0b]/92 to-amber-950/88 border border-amber-300/65 shadow-[0_0_40px_rgba(251,191,36,0.38)]'
                  : 'bg-black/55 border border-amber-200/20'
              }`}
            >
              <div
                className={`font-display font-extrabold tracking-widest drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] ${
                  hud.isPerfectRoundBanner
                    ? 'text-2xl sm:text-5xl text-amber-300'
                    : hud.bannerText.includes(' VS ')
                      ? 'text-xl sm:text-5xl text-amber-50'
                      : 'text-2xl sm:text-6xl text-amber-50'
                }`}
              >
                {hud.bannerText}
              </div>
              {hud.bannerSubtext && (
                <div
                  className={`mt-1 text-[10px] sm:text-sm font-semibold tracking-[0.2em] uppercase ${
                    hud.isPerfectRoundBanner
                      ? 'text-yellow-100'
                      : 'text-amber-200/85'
                  }`}
                >
                  {hud.bannerSubtext}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Symmetrical Top HUD (Viewport-Anchored so Portrait Phones Never Crush Arena Fighters) */}
      <MatchHUD
        hud={hud}
        keybinds={keybinds}
        comboHudMode={comboHudMode}
        touchControlsVisible={showTouchControls}
      />

      {/* Dismissible Mobile Portrait Landscape Recommendation Banner */}
      {isNarrowPortrait && !landscapeHintDismissed && (
        <div className="absolute top-[152px] inset-x-3 z-[25] flex justify-center pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#181014]/92 border border-amber-300/35 text-amber-100 text-[11px] font-medium shadow-lg backdrop-blur-md">
            <RotateCw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Rotate to Landscape for Best Experience</span>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setLandscapeHintDismissed(true);
              }}
              aria-label="Dismiss rotate hint"
              className="p-0.5 text-amber-200/70 hover:text-amber-50 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Top-Right Corner Audio, Pause & Training Exit Controls */}
      <div className="absolute top-2 right-2.5 sm:top-3.5 sm:right-4 z-20 flex items-center gap-1.5">

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="p-2 text-amber-100/85 bg-black/60 border border-amber-100/20 rounded-lg hover:text-amber-50 hover:bg-black/80 transition-colors cursor-pointer"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          title={muted ? 'Unmute audio' : 'Mute audio'}
        >
          {muted ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>

        {mode === 'training' && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onExitToSelect();
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-2 text-xs font-semibold text-amber-100 bg-black/65 border border-amber-200/25 rounded-lg hover:text-amber-50 hover:bg-black/85 hover:border-amber-200/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit to Menu</span>
            <span className="sm:hidden">Exit</span>
          </button>
        )}

        {hud.phase !== 'MATCH_END' && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              applyPausedState((p) => !p);
            }}
            className="p-2 text-amber-100/85 bg-black/60 border border-amber-100/20 rounded-lg hover:text-amber-50 hover:bg-black/80 transition-colors cursor-pointer"
            aria-label={paused ? 'Resume match' : 'Pause match'}
            title={paused ? 'Resume match (Esc / P)' : 'Pause match (Esc / P)'}
          >
            {paused ? (
              <Play className="w-4 h-4" />
            ) : (
              <Pause className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Collapsible Training Options Panel */}
      {mode === 'training' && (
        <div className="absolute top-12 right-2.5 sm:top-16 sm:right-4 z-20 w-[224px] sm:w-[236px] max-h-[58dvh] overflow-y-auto bg-black/78 border border-amber-200/25 rounded-lg backdrop-blur-md shadow-xl">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setTrainingPanelOpen((prev) => !prev);
            }}
            className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold tracking-wide text-amber-100 hover:bg-white/5 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
              <span>Training Options</span>
            </span>
            {trainingPanelOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-amber-200/70" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-amber-200/70" />
            )}
          </button>

            {trainingPanelOpen && (
              <div className="px-3 pb-3 pt-1.5 border-t border-amber-100/10 flex flex-col gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={toggleInfiniteHealth}
                  className="flex items-center justify-between gap-2 py-1 text-left text-amber-100/85 hover:text-amber-50 cursor-pointer"
                >
                  <span>Infinite Health</span>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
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
                  className="flex items-center justify-between gap-2 py-1 text-left text-amber-100/85 hover:text-amber-50 cursor-pointer"
                >
                  <span>Infinite Energy</span>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
                      hud.training.infiniteEnergy
                        ? 'bg-amber-500/25 border-amber-400/50 text-amber-300'
                        : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                    }`}
                  >
                    {hud.training.infiniteEnergy ? 'ON' : 'OFF'}
                  </span>
                </button>

                <div className="pt-1 border-t border-amber-100/10">
                  <div className="text-[10px] uppercase tracking-wider text-amber-200/60 font-semibold mb-1">
                    Dummy Behavior
                  </div>
                  <div className="flex items-center justify-between gap-1 bg-black/50 border border-amber-100/15 rounded-md p-0.5">
                    <button
                      type="button"
                      onClick={(e) => cycleDummyBehavior(-1, e)}
                      className="p-1 text-amber-200/75 hover:text-amber-50 hover:bg-white/10 rounded cursor-pointer"
                      aria-label="Previous dummy behavior"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => cycleDummyBehavior(1, e)}
                      className="flex-1 text-center font-medium text-amber-100 truncate px-1 cursor-pointer"
                      title="Click to cycle dummy behavior"
                    >
                      {currentBehaviorLabel}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => cycleDummyBehavior(1, e)}
                      className="p-1 text-amber-200/75 hover:text-amber-50 hover:bg-white/10 rounded cursor-pointer"
                      aria-label="Next dummy behavior"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={toggleShowHitboxes}
                  className="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-100/10 text-left text-amber-100/85 hover:text-amber-50 cursor-pointer"
                >
                  <span>Show Hitboxes</span>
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
                  onClick={toggleForceCritDisarm}
                  className="flex items-center justify-between gap-2 py-1 text-left text-amber-100/85 hover:text-amber-50 cursor-pointer"
                >
                  <span>Force Crit / Disarm</span>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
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
                  onClick={toggleInstantSkillCooldown}
                  className="flex items-center justify-between gap-2 py-1 text-left text-amber-100/85 hover:text-amber-50 cursor-pointer"
                >
                  <span>Instant Skill Cooldown</span>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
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
                  onClick={toggleDamageScaling}
                  className="flex items-center justify-between gap-2 py-1 text-left text-amber-100/85 hover:text-amber-50 cursor-pointer"
                >
                  <span>Damage Scaling</span>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-mono-tabular text-[10px] font-bold border ${
                      hud.training.damageScalingEnabled
                        ? 'bg-amber-500/25 border-amber-400/55 text-amber-200'
                        : 'bg-white/5 border-amber-100/20 text-amber-100/50'
                    }`}
                  >
                    {hud.training.damageScalingEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={openMovelist}
                  className="mt-1 w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-amber-400/15 border border-amber-300/35 text-amber-200 font-semibold hover:bg-amber-400/25 hover:text-amber-50 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber-300" />
                  <span>Movelist &amp; Combos</span>
                </button>
              </div>
            )}
          </div>
        )}

      {/* Pause Overlay */}
      {paused && hud.phase !== 'MATCH_END' && (
        <div
          className="fixed inset-0 z-30 bg-black/74 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-modal-title"
        >
          <div className="relative w-full max-w-md bg-[#140c10]/96 border border-amber-200/25 rounded-xl p-5 sm:p-6 shadow-2xl max-h-[90dvh] overflow-y-auto touch-pan-y overscroll-y-contain">
            <span className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-amber-400 via-orange-500 to-fuchsia-500" />

            <div className="text-center">
              <h2
                id="pause-modal-title"
                className="font-display text-2xl font-extrabold tracking-wider text-amber-50"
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

            {/* Master SFX & Music Volume Sliders */}
            <div className="mt-4 bg-black/45 border border-amber-100/12 rounded-lg px-3.5 py-2.5 flex flex-col gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/80">
                    Master SFX Volume
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-amber-200">
                    {muted ? 0 : Math.round(sfxVolume * 100)}%
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="p-1.5 text-amber-100/85 bg-white/5 border border-amber-100/15 rounded-md hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                    title={muted ? 'Unmute audio' : 'Mute audio'}
                  >
                    {muted || sfxVolume <= 0 ? (
                      <VolumeX className="w-4 h-4 text-rose-300" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-amber-300" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={muted ? 0 : Math.round(sfxVolume * 100)}
                    onChange={(e) => {
                      sound.unlock();
                      onChangeSfxVolume(Number(e.target.value) / 100);
                    }}
                    aria-label="Master SFX Volume"
                    className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-amber-400"
                  />
                </div>
              </div>

              <div className="pt-2.5 border-t border-amber-100/10">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-200/80">
                    Music Volume
                  </span>
                  <span className="font-mono-tabular text-xs font-bold text-cyan-200">
                    {muted ? 0 : Math.round(musicVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={muted ? 0 : Math.round(musicVolume * 100)}
                  onChange={(e) => {
                    sound.unlock();
                    onChangeMusicVolume(Number(e.target.value) / 100);
                  }}
                  aria-label="Music Volume"
                  className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
              </div>
            </div>

            {/* Compact Controls Card */}
            <div className="mt-3 bg-black/45 border border-amber-100/12 rounded-lg px-3.5 py-2.5 text-left">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/70 mb-1.5">
                {showTouchControls
                  ? 'Touch Controls Active'
                  : mode === 'local_pvp'
                    ? 'Local 2-Player Controls'
                    : 'Dojo Controls'}
              </div>
              {showTouchControls ? (
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-amber-100/80">
                  <div>
                    <span className="font-semibold text-amber-200">Left Pad:</span>{' '}
                    Move · Block · Jump · Crouch
                  </div>
                  <div>
                    <span className="font-semibold text-amber-200">2× Left/Right:</span>{' '}
                    Shadow-Step
                  </div>
                  <div>
                    <span className="font-semibold text-amber-200">LIGHT / HEAVY / KICK:</span>{' '}
                    Directional &amp; Combo
                  </div>
                  <div>
                    <span className="font-semibold text-cyan-200">GRAB / THROW / SKILL / SURGE:</span>{' '}
                    Close Throw · Weapon · Skill · Burst
                  </div>
                </div>
              ) : mode === 'local_pvp' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-amber-100/80">
                  <div>
                    <div className="font-bold text-amber-300">P1 (Left)</div>
                    <div>
                      {`${formatKeyCode(keybinds.p1.left)}/${formatKeyCode(keybinds.p1.right)} Move/Block · ${formatKeyCode(keybinds.p1.up)}/${formatKeyCode(keybinds.p1.down)} Jump/Crouch`}
                    </div>
                    <div>
                      {`${formatKeyCode(keybinds.p1.light)}×3 Light · ${formatKeyCode(keybinds.p1.heavy)} Heavy · ${formatKeyCode(keybinds.p1.kick)} Kick · ${formatKeyCode(keybinds.p1.grapple)} Grab · ${formatKeyCode(keybinds.p1.throw)} Throw · ${formatKeyCode(keybinds.p1.skill)} Skill · ${formatKeyCode(keybinds.p1.surge)} Surge`}
                    </div>
                  </div>
                  <div>
                    <div className="font-bold text-cyan-300">P2 (Right)</div>
                    <div>
                      {`${formatKeyCode(keybinds.p2.left)}/${formatKeyCode(keybinds.p2.right)} Move/Block · ${formatKeyCode(keybinds.p2.up)}/${formatKeyCode(keybinds.p2.down)} Jump/Crouch`}
                    </div>
                    <div>
                      {`${formatKeyCode(keybinds.p2.light)}×3 Light · ${formatKeyCode(keybinds.p2.heavy)} Heavy · ${formatKeyCode(keybinds.p2.kick)} Kick · ${formatKeyCode(keybinds.p2.grapple)} Grab · ${formatKeyCode(keybinds.p2.throw)} Throw · ${formatKeyCode(keybinds.p2.skill)} Skill · ${formatKeyCode(keybinds.p2.surge)} Surge`}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-amber-100/80">
                  <div>
                    <kbd className="font-mono-tabular text-amber-200">
                      {`${formatKeyCode(keybinds.single.left)} / ${formatKeyCode(keybinds.single.right)}`}
                    </kbd>{' '}
                    Move / Block
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-amber-200">
                      {`2× ${formatKeyCode(keybinds.single.left)}/${formatKeyCode(keybinds.single.right)}`}
                    </kbd>{' '}
                    Shadow-Step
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
                    Dir. Light / Combo
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-amber-200">
                      {formatKeyCode(keybinds.single.heavy)}
                    </kbd>{' '}
                    Dir. Heavy ·{' '}
                    <kbd className="font-mono-tabular text-amber-200">
                      {formatKeyCode(keybinds.single.kick)}
                    </kbd>{' '}
                    Dir. Kick
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-fuchsia-200">
                      {formatKeyCode(keybinds.single.grapple)}
                    </kbd>{' '}
                    Close Grab / Tech
                  </div>
                  <div>
                    <kbd className="font-mono-tabular text-cyan-200">
                      {formatKeyCode(keybinds.single.throw)}
                    </kbd>{' '}
                    Throw (6s) ·{' '}
                    <kbd className="font-mono-tabular text-amber-200">
                      {formatKeyCode(keybinds.single.skill)}
                    </kbd>{' '}
                    Skill (8s)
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
                type="button"
                onClick={() => applyPausedState(false)}
                className="w-full py-2.5 px-4 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 transition-colors cursor-pointer"
              >
                {mode === 'training' ? 'Resume Training' : 'Resume Match'}
              </button>
              <button
                type="button"
                onClick={openMovelist}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-amber-200 bg-amber-500/12 border border-amber-300/30 rounded-lg hover:bg-amber-500/22 hover:text-amber-50 transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-amber-300" />
                <span>Movelist</span>
              </button>
              <button
                type="button"
                onClick={openKeybinds}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-200/25 rounded-lg hover:bg-white/10 hover:text-amber-50 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-amber-300" />
                <span>Settings &amp; Controls</span>
                {hasModeKeybindConflicts(keybinds, mode) && (
                  <AlertTriangle
                    className="w-4 h-4 text-amber-400 shrink-0"
                    aria-label="Keybind conflict detected"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={handleRestartMatch}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-100/15 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{mode === 'training' ? 'Reset Dojo' : 'Restart Match'}</span>
              </button>
              <button
                type="button"
                onClick={onExitToSelect}
                className="w-full py-2 px-4 text-sm font-medium text-amber-100/75 hover:text-amber-50 transition-colors cursor-pointer"
              >
                Exit to Fighter Select
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Versus AI, Local 2-Player & Endless Survival Victory / Defeat Screen */}
      {(mode === 'versus' || mode === 'local_pvp' || mode === 'survival') &&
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
            <div className="w-full max-w-[420px] sm:max-w-[440px] bg-[#140c10]/90 backdrop-blur-md border border-amber-200/25 rounded-xl p-5 sm:p-6 text-center shadow-2xl max-h-[90dvh] overflow-y-auto touch-pan-y overscroll-y-contain">
              <div
                className={`text-xs font-bold tracking-[0.25em] uppercase ${
                  mode === 'survival'
                    ? 'text-rose-300/90'
                    : mode === 'local_pvp' || hud.winnerId === 'p1'
                      ? 'text-amber-200/80'
                      : 'text-orange-300/80'
                }`}
              >
                {mode === 'survival'
                  ? 'ENDLESS SURVIVAL ENDED'
                  : mode === 'local_pvp'
                    ? hud.winnerId === 'p1'
                      ? 'PLAYER 1 VICTORY'
                      : 'PLAYER 2 VICTORY'
                    : hud.winnerId === 'p1'
                      ? 'VICTORY'
                      : 'DEFEAT'}
              </div>
              <div
                className={`mt-1.5 font-display text-2xl sm:text-3xl font-extrabold tracking-wider uppercase text-balance ${
                  mode === 'survival'
                    ? 'text-amber-300'
                    : mode === 'local_pvp'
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
                  : hud.bannerSubtext}
              </p>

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
                      {mode === 'local_pvp' ? `P1 — ${hud.p1.name}` : hud.p1.name}
                    </div>
                    <div className="font-mono-tabular text-2xl font-bold text-amber-50">
                      {hud.p1.roundsWon}
                    </div>
                  </div>
                  <span className="text-amber-200/35 text-lg font-display">—</span>
                  <div className="text-center">
                    <div className="text-xs text-amber-100/60">
                      {mode === 'local_pvp' ? `P2 — ${hud.p2.name}` : hud.p2.name}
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
                    {mode === 'local_pvp' ? `P1 · ${hud.p1.name}` : hud.p1.name}
                  </span>
                  <span className="text-amber-100/50 px-2">Match Stats</span>
                  <span className="text-right text-cyan-300 truncate">
                    {mode === 'survival'
                      ? 'Rivals Total'
                      : mode === 'local_pvp'
                        ? `P2 · ${hud.p2.name}`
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

              <div className="mt-5 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={handleRestartMatch}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 transition-all cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Rematch</span>
                </button>
                <button
                  type="button"
                  onClick={onExitToSelect}
                  className="flex-1 py-2.5 px-5 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-100/20 rounded-lg hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Fighter Select
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Arcade Gauntlet Stage End / Continue / Game Over Screen */}
      {mode === 'arcade' &&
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
            <div className="w-full max-w-[420px] sm:max-w-[440px] bg-[#140c10]/90 backdrop-blur-md border border-amber-200/25 rounded-xl p-5 sm:p-6 text-center shadow-2xl max-h-[90dvh] overflow-y-auto">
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
                      type="button"
                      onClick={onArcadeStageWin}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <span>Next Match</span>
                    </button>
                    <button
                      type="button"
                      onClick={onExitToSelect}
                      className="flex-1 py-2.5 px-5 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-100/20 rounded-lg hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Exit to Menu
                    </button>
                  </div>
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
                        type="button"
                        onClick={() => {
                          onArcadeUseContinue?.();
                          handleRestartMatch();
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Use Continue ({continuesRemaining} Left)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onArcadeRestartRun}
                        className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-5 text-sm font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg hover:from-amber-300 hover:to-orange-400 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Play Again</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onExitToSelect}
                      className="flex-1 py-2.5 px-5 text-sm font-semibold text-amber-100 bg-white/5 border border-amber-100/20 rounded-lg hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Exit to Menu
                    </button>
                  </div>
                </>
              )}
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
          throwCooldown={hud.p1.throwCooldown}
          skillCooldown={hud.p1.skillCooldown}
          disabled={paused || movelistOpen || keybindsOpen || hud.phase === 'MATCH_END'}
        />
      )}

      {/* Quiet Bottom-Right Keyboard Hint (Hidden when Touch UI is active) */}
      {!showTouchControls && (
        <div className="pointer-events-none hidden md:block absolute bottom-3 right-4 z-20 text-[11px] text-amber-100/45">
          {mode === 'local_pvp'
            ? `P1: ${formatKeyCode(keybinds.p1.left)}/${formatKeyCode(keybinds.p1.right)}/${formatKeyCode(keybinds.p1.up)}/${formatKeyCode(keybinds.p1.down)} · ${formatKeyCode(keybinds.p1.light)}/${formatKeyCode(keybinds.p1.heavy)}/${formatKeyCode(keybinds.p1.surge)}/${formatKeyCode(keybinds.p1.kick)}/${formatKeyCode(keybinds.p1.grapple)}/${formatKeyCode(keybinds.p1.throw)}/${formatKeyCode(keybinds.p1.skill)}   |   P2: ${formatKeyCode(keybinds.p2.left)}/${formatKeyCode(keybinds.p2.right)}/${formatKeyCode(keybinds.p2.up)}/${formatKeyCode(keybinds.p2.down)} · ${formatKeyCode(keybinds.p2.light)}/${formatKeyCode(keybinds.p2.heavy)}/${formatKeyCode(keybinds.p2.surge)}/${formatKeyCode(keybinds.p2.kick)}/${formatKeyCode(keybinds.p2.grapple)}/${formatKeyCode(keybinds.p2.throw)}/${formatKeyCode(keybinds.p2.skill)}`
            : `${formatKeyCode(keybinds.single.left)}/${formatKeyCode(keybinds.single.right)} Move · 2× Step · Away Block · ${formatKeyCode(keybinds.single.light)}×3 Light · ${formatKeyCode(keybinds.single.heavy)} Heavy · ${formatKeyCode(keybinds.single.kick)} Kick · ${formatKeyCode(keybinds.single.grapple)} Grab · ${formatKeyCode(keybinds.single.throw)} Throw · ${formatKeyCode(keybinds.single.skill)} Skill · ${formatKeyCode(keybinds.single.surge)} Surge`}
        </div>
      )}

      {movelistOpen && (
        <MovelistModal
          mode={mode}
          p1Style={hud.p1.style}
          p2Style={hud.p2.style}
          initialTab={initialMovelistTab}
          keybinds={keybinds}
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
          muted={muted}
          onToggleMute={onToggleMute}
          touchUiMode={touchUiMode}
          onChangeTouchUiMode={onChangeTouchUiMode}
          comboHudMode={comboHudMode}
          onChangeComboHudMode={onChangeComboHudMode}
          initialTab="general"
          onClose={closeKeybinds}
        />
      )}
    </div>
  );
}
