import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Bot,
  Check,
  Eye,
  Film,
  Flame,
  Gamepad2,
  Gauge,
  Keyboard,
  Maximize2,
  Minimize2,
  Move,
  Music,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  isFullscreenSupported,
  showFullscreenToast,
  toggleAppFullscreen,
  useAutoFullscreenInMatch,
  useFullscreenStatus,
} from '../game/fullscreen';
import {
  getOverheadTagMode,
  setOverheadTagMode,
  type OverheadTagMode,
} from '../game/controllerTags';
import {
  formatGamepadButton,
  GAMEPAD_ACTION_LABELS,
  GamepadActionId,
  useGamepadMap,
} from '../game/gamepad';
import {
  type FrameRateCapMode,
  type HitPopupSize,
  type TouchInputStyle,
  useColorblindAssist,
  useFrameRateCapMode,
  useHapticsEnabled,
  useHighContrastOutlines,
  useHitPopupSize,
  useMatchupTipsEnabled,
  useNegativeEdgeEnabled,
  useRimLightContrast,
  useStageShuffleEnabled,
  useTouchInputStyle,
} from '../game/qolSettings';
import {
  buildGraphicsPreset,
  type DprScaleOption,
  getActiveGraphicsSettings,
  type GraphicsQualityPreset,
  type GraphicsSettings,
  isDesktopGraphicsDevice,
  type ParticleDensityOption,
  saveGraphicsSettings,
} from '../game/graphicsSettings';
import {
  formatKeyCode,
  getProfileConflicts,
  KEYBIND_ACTION_LIST,
  KeybindAction,
  KeybindConfig,
  KeybindProfileId,
  resetProfileKeybinds,
  saveKeybinds,
} from '../game/keybinds';
import {MovelistTabId} from '../game/movelist';
import {SavedReplay} from '../game/replay';
import {sound} from '../game/sound';
import {
  ComboHudMode,
  ElementStyle,
  MatchMode,
  PlayerStats,
} from '../game/types';
import {TrialProgressMap} from '../game/trials';
import {MasteryAndBountiesState} from '../game/mastery';
import {BattleRecordsContent} from './BattleRecordsModal';
import {FightersStatsTab} from './FightersStatsTab';
import {MatchReplaysContent} from './MatchReplaysContent';
import {MovelistContent} from './MovelistModal';
import {TouchControlCustomizer} from './TouchControlCustomizer';
import {
  countCustomTouchOverrides,
  DEFAULT_TOUCH_LAYOUT,
  TouchLayoutConfig,
  TouchUiPreference,
  useIsMobileOrTabletViewport,
} from './TouchControls';
import {TouchControlsOverview, useTouchControlUi} from './TouchInputBadges';

export type SettingsTabId =
  | 'general'
  | 'controls'
  | 'fighters'
  | 'movelist'
  | 'replays'
  | 'records';

interface SettingsModalProps {
  keybinds: KeybindConfig;
  onUpdateKeybinds: (next: KeybindConfig) => void;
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
  touchLayout?: TouchLayoutConfig;
  onChangeTouchLayout?: (next: TouchLayoutConfig) => void;
  comboHudMode: ComboHudMode;
  onChangeComboHudMode: (next: ComboHudMode) => void;
  showAiInputDisplay: boolean;
  onChangeShowAiInputDisplay: (enabled: boolean) => void;
  showFpsCounter: boolean;
  onChangeShowFpsCounter: (enabled: boolean) => void;
  stats: PlayerStats;
  trialProgress?: TrialProgressMap;
  masteryState?: MasteryAndBountiesState;
  onClaimBounty?: (bountyId: string) => void;
  onRefreshBounties?: () => void;
  onResetStats: () => void;
  replays?: SavedReplay[];
  onWatchReplay?: (replay: SavedReplay) => void;
  onDeleteReplay?: (id: string) => void;
  onImportReplay?: (replay: SavedReplay) => void;
  mode?: MatchMode;
  p1Style?: ElementStyle;
  p2Style?: ElementStyle;
  initialMovelistTab?: MovelistTabId;
  initialTab?: SettingsTabId | KeybindProfileId;
  initialKeybindProfile?: KeybindProfileId;
  onClose: () => void;
}

const SETTINGS_TABS: Array<{
  id: SettingsTabId;
  label: string;
  subtitle: string;
  icon: typeof SlidersHorizontal;
}> = [
  {
    id: 'general',
    label: 'General & Audio',
    subtitle: 'Audio mixer, touch controls, Combo HUD, AI input & FPS counter',
    icon: SlidersHorizontal,
  },
  {
    id: 'controls',
    label: 'Controls & Keybinds',
    subtitle: 'Click any action row and press a key to rebind for 1P or 2P',
    icon: Keyboard,
  },
  {
    id: 'fighters',
    label: 'Fighters & Stats',
    subtitle: 'Live silhouette showcase, exact combat stats, mastery XP & signature kits',
    icon: Swords,
  },
  {
    id: 'movelist',
    label: 'Movelist & Guide',
    subtitle: 'All 12 fighters, directional strikes, throws, skills & live previews',
    icon: BookOpen,
  },
  {
    id: 'replays',
    label: 'Match Replays',
    subtitle: 'Deterministic local replays (up to 10 saved) with live input theater',
    icon: Film,
  },
  {
    id: 'records',
    label: 'Battle Records',
    subtitle:
      'Lifetime Versus AI, Endless Survival & Arcade Gauntlet stats (Training, AI vs. AI & Replays excluded)',
    icon: Trophy,
  },
];

const KEYBIND_SUBTABS: Array<{
  id: KeybindProfileId;
  label: string;
  hint: string;
}> = [
  {
    id: 'single',
    label: '1P Modes',
    hint: 'Versus AI, Arcade Gauntlet, Endless Survival & Dojo Training',
  },
  {
    id: 'p1',
    label: '2P - Player 1',
    hint: 'Player 1 (Left Fighter) in Local 2-Player Mode',
  },
  {
    id: 'p2',
    label: '2P - Player 2',
    hint: 'Player 2 (Right Fighter) in Local 2-Player Mode',
  },
];

const TOUCH_OPTIONS: Array<{
  id: TouchUiPreference;
  label: string;
  detail: string;
}> = [
  {
    id: 'auto',
    label: 'Auto',
    detail: 'Shown automatically on touch-capable devices',
  },
  {
    id: 'on',
    label: 'ON',
    detail: 'Always display virtual D-Pad & martial buttons',
  },
  {
    id: 'off',
    label: 'OFF',
    detail: 'Hide virtual controls (keyboard only)',
  },
];

const COMBO_HUD_OPTIONS: Array<{
  id: ComboHudMode;
  label: string;
  detail: string;
}> = [
  {
    id: 'full',
    label: 'Full',
    detail: 'Hit count, rank, link timer, damage scaling & 4-move chain feed',
  },
  {
    id: 'compact',
    label: 'Compact',
    detail: 'Hit count, rank, link timer & total combo damage only',
  },
  {
    id: 'off',
    label: 'Off',
    detail: 'Hide the live Arcade Combo HUD during matches',
  },
];

const IGNORED_OS_CODES = new Set([
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'ContextMenu',
]);

function isKeybindProfileId(
  tab: SettingsTabId | KeybindProfileId,
): tab is KeybindProfileId {
  return tab === 'single' || tab === 'p1' || tab === 'p2';
}

export function SettingsModal({
  keybinds,
  onUpdateKeybinds,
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
  touchLayout = DEFAULT_TOUCH_LAYOUT,
  onChangeTouchLayout,
  comboHudMode,
  onChangeComboHudMode,
  showAiInputDisplay,
  onChangeShowAiInputDisplay,
  showFpsCounter,
  onChangeShowFpsCounter,
  stats,
  trialProgress,
  masteryState,
  onClaimBounty,
  onRefreshBounties,
  onResetStats,
  replays = [],
  onWatchReplay,
  onDeleteReplay,
  onImportReplay,
  mode = 'versus',
  p1Style = 'fire',
  p2Style = 'wind',
  initialMovelistTab,
  initialTab = 'general',
  initialKeybindProfile,
  onClose,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(() =>
    isKeybindProfileId(initialTab) ? 'controls' : initialTab,
  );
  const [activeProfile, setActiveProfile] = useState<KeybindProfileId>(() => {
    if (initialKeybindProfile) return initialKeybindProfile;
    if (isKeybindProfileId(initialTab)) return initialTab;
    return mode === 'local_pvp' ? 'p1' : 'single';
  });
  const [listeningAction, setListeningAction] = useState<KeybindAction | null>(
    null,
  );
  const [movelistSplitView, setMovelistSplitView] = useState(false);
  const [movelistOverrideTab, setMovelistOverrideTab] = useState<
    MovelistTabId | undefined
  >(undefined);
  const [graphics, setGraphics] = useState<GraphicsSettings>(() =>
    getActiveGraphicsSettings(),
  );
  const [overheadTagMode, setOverheadTagModeState] = useState<OverheadTagMode>(() =>
    getOverheadTagMode(),
  );
  const [hapticsEnabled, setHapticsEnabled] = useHapticsEnabled();
  const [highContrastOutlines, setHighContrastOutlines] =
    useHighContrastOutlines();
  const [colorblindAssist, setColorblindAssist] = useColorblindAssist();
  const [hitPopupSize, setHitPopupSize] = useHitPopupSize();
  const [touchInputStyle, setTouchInputStyle] = useTouchInputStyle();
  const [negativeEdgeEnabled, setNegativeEdgeEnabled] =
    useNegativeEdgeEnabled();
  const [rimLightContrast, setRimLightContrast] = useRimLightContrast();
  const [matchupTipsEnabled, setMatchupTipsEnabled] = useMatchupTipsEnabled();
  const [frameRateCap, setFrameRateCap] = useFrameRateCapMode();
  const [stageShuffleEnabled, setStageShuffleEnabled] =
    useStageShuffleEnabled();
  const [localUiVolume, setLocalUiVolume] = useState<number>(() =>
    sound.getUiVolume(),
  );
  const effectiveUiVolume = uiVolume ?? localUiVolume;
  const handleChangeUiVol = (nextVol: number) => {
    sound.unlock();
    if (onChangeUiVolume) {
      onChangeUiVolume(nextVol);
    } else {
      sound.setUiVolume(nextVol);
      setLocalUiVolume(sound.getUiVolume());
    }
  };
  const [gamepadMap, setGamepadMap, resetGamepad] = useGamepadMap();
  const [listeningGamepadAction, setListeningGamepadAction] =
    useState<GamepadActionId | null>(null);
  const [connectedPadCount, setConnectedPadCount] = useState(0);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [layoutSavedToast, setLayoutSavedToast] = useState(false);
  const layoutSavedTimerRef = useRef<number | null>(null);
  const isFullscreen = useFullscreenStatus();
  const [autoFullscreenInMatch, setAutoFullscreenInMatch] =
    useAutoFullscreenInMatch();

  useEffect(() => {
    return () => {
      if (layoutSavedTimerRef.current !== null) {
        window.clearTimeout(layoutSavedTimerRef.current);
      }
    };
  }, []);

  // Poll connected gamepad count & capture button press when remapping a gamepad action
  useEffect(() => {
    if (activeTab !== 'controls') {
      setListeningGamepadAction(null);
      return;
    }
    const checkCount = () => {
      try {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        let c = 0;
        for (let i = 0; i < pads.length; i++) {
          if (pads[i] && pads[i]?.connected) c++;
        }
        setConnectedPadCount(c);
      } catch {
        setConnectedPadCount(0);
      }
    };
    checkCount();
    const onPadChange = () => checkCount();
    window.addEventListener('gamepadconnected', onPadChange);
    window.addEventListener('gamepaddisconnected', onPadChange);

    let rafId = 0;
    if (listeningGamepadAction) {
      const scan = () => {
        try {
          const pads = navigator.getGamepads ? navigator.getGamepads() : [];
          for (let p = 0; p < pads.length; p++) {
            const pad = pads[p];
            if (!pad || !pad.connected) continue;
            for (let b = 0; b < pad.buttons.length; b++) {
              const btn = pad.buttons[b];
              if (btn && (btn.pressed || btn.value > 0.65)) {
                setGamepadMap({...gamepadMap, [listeningGamepadAction]: b});
                setListeningGamepadAction(null);
                return;
              }
            }
          }
        } catch {
          // ignore
        }
        rafId = window.requestAnimationFrame(scan);
      };
      rafId = window.requestAnimationFrame(scan);
    }

    return () => {
      window.removeEventListener('gamepadconnected', onPadChange);
      window.removeEventListener('gamepaddisconnected', onPadChange);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activeTab, gamepadMap, listeningGamepadAction, setGamepadMap]);

  const handleSelectOverheadTagMode = (next: OverheadTagMode) => {
    setOverheadTagModeState(next);
    setOverheadTagMode(next);
  };
  const isDesktopGfx = useMemo(() => isDesktopGraphicsDevice(), []);

  const applyGraphics = (next: GraphicsSettings) => {
    setGraphics(next);
    saveGraphicsSettings(next);
  };

  const selectGraphicsPreset = (preset: GraphicsQualityPreset) => {
    sound.unlock();
    if (preset === 'custom') {
      applyGraphics({...graphics, preset: 'custom'});
      return;
    }
    applyGraphics(buildGraphicsPreset(preset, isDesktopGfx));
  };

  const patchCustomGraphics = (patch: Partial<GraphicsSettings>) => {
    sound.unlock();
    applyGraphics({
      ...graphics,
      ...patch,
      preset: 'custom',
    });
  };

  const conflictsByProfile = useMemo(
    () => ({
      single: getProfileConflicts(keybinds, 'single'),
      p1: getProfileConflicts(keybinds, 'p1'),
      p2: getProfileConflicts(keybinds, 'p2'),
    }),
    [keybinds],
  );

  const hasAnyConflict =
    conflictsByProfile.single.size > 0 ||
    conflictsByProfile.p1.size > 0 ||
    conflictsByProfile.p2.size > 0;

  const isMobileTablet = useIsMobileOrTabletViewport();
  const isTouchUi = useTouchControlUi(touchUiMode);
  const isControlsTab = activeTab === 'controls';
  const isFightersTab = activeTab === 'fighters';
  const isMovelistTab = activeTab === 'movelist';
  const isLockedTwoPaneTab = isMovelistTab || isFightersTab;
  const showKeyboardRebinds = !isMobileTablet || !isTouchUi;
  const activeConflicts = conflictsByProfile[activeProfile];
  const activeTabMeta =
    SETTINGS_TABS.find((t) => t.id === activeTab) ?? SETTINGS_TABS[0];
  const activeSubtabMeta =
    KEYBIND_SUBTABS.find((t) => t.id === activeProfile) ?? KEYBIND_SUBTABS[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (listeningAction && activeTab === 'controls') {
        e.preventDefault();
        e.stopPropagation();
        if (e.code === 'Escape') {
          setListeningAction(null);
          return;
        }
        if (!e.code || IGNORED_OS_CODES.has(e.code)) {
          return;
        }
        const next: KeybindConfig = {
          single: {...keybinds.single},
          p1: {...keybinds.p1},
          p2: {...keybinds.p2},
        };
        next[activeProfile][listeningAction] = e.code;
        saveKeybinds(next);
        onUpdateKeybinds(next);
        setListeningAction(null);
        return;
      }

      if (e.key === 'Escape') {
        if (customizerOpen) return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    activeProfile,
    activeTab,
    customizerOpen,
    keybinds,
    listeningAction,
    onClose,
    onUpdateKeybinds,
  ]);

  const handleSelectTab = (tab: SettingsTabId) => {
    setListeningAction(null);
    setActiveTab(tab);
    if (tab !== 'movelist') {
      setMovelistSplitView(false);
    }
  };

  const handleSelectProfile = (profile: KeybindProfileId) => {
    setListeningAction(null);
    setActiveProfile(profile);
  };

  const handleResetProfile = () => {
    setListeningAction(null);
    const next = resetProfileKeybinds(keybinds, activeProfile);
    onUpdateKeybinds(next);
  };

  const activeMap = keybinds[activeProfile];
  const activeTouchDetail =
    TOUCH_OPTIONS.find((opt) => opt.id === touchUiMode)?.detail ?? '';
  const activeComboHudDetail =
    COMBO_HUD_OPTIONS.find((opt) => opt.id === comboHudMode)?.detail ?? '';

  const dialogWidthClass = isMovelistTab
    ? mode === 'local_pvp' && movelistSplitView
      ? 'max-w-[1320px]'
      : 'max-w-5xl'
    : isFightersTab
      ? 'max-w-5xl'
      : activeTab === 'replays'
        ? 'max-w-3xl'
        : 'max-w-2xl';

  return (
    <>
      <div
        className="safe-modal-backdrop fixed inset-0 z-50 bg-[#07080d]/90 flex items-center justify-center p-2.5 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={() => {
          if (customizerOpen) return;
          if (listeningAction) {
            setListeningAction(null);
          } else {
            onClose();
          }
        }}
      >
      <div
        className={`mobile-modal-shell desktop-settings-shell ${
          isMovelistTab && mode === 'local_pvp' && movelistSplitView
            ? 'desktop-split-shell'
            : ''
        } relative w-full ${dialogWidthClass} modal-dvh ${
          isLockedTwoPaneTab ? 'h-[92dvh]' : ''
        } flex flex-col bg-[#120b0f]/97 border border-amber-200/25 rounded-2xl shadow-2xl overflow-hidden transition-[max-width] duration-200`}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-400 via-orange-500 to-cyan-400" />

        {/* Header */}
        <div className="modal-header-compact px-4 sm:px-6 pt-4 sm:pt-5 pb-3 border-b border-amber-100/12 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="modal-eyebrow flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-semibold tracking-[0.2em] uppercase text-amber-300/85">
              <span className="inline-flex items-center gap-2 uppercase tracking-[0.2em]">
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Shadow Elements</span>
              </span>
            </div>
            <h2
              id="settings-modal-title" className="mt-0.5 font-display text-modal-heading font-extrabold tracking-wider uppercase text-amber-50 text-balance"
            >
              Settings
            </h2>
            <p className="modal-eyebrow mt-0.5 text-modal-body text-amber-100/68">
              {isTouchUi && activeTab === 'controls'
                ? 'On-screen virtual D-Pad & 7-button multi-touch layout overview'
                : activeTabMeta.subtitle}
            </p>
          </div>
          <button
            type="button" onClick={onClose}
            className="min-w-[42px] min-h-[42px] sm:min-w-[44px] sm:min-h-[44px] inline-flex items-center justify-center text-amber-100/80 bg-black/50 border border-amber-100/20 rounded-lg hover:text-amber-50 hover:bg-white/10 transition-colors cursor-pointer shrink-0" aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 5 Unified Top Tabs (Horizontally scrollable on narrow screens) */}
        <div
          className="modal-tabs-compact px-4 sm:px-6 py-2.5 border-b border-amber-100/10 flex items-center gap-2 dojo-scroll-x shrink-0 bg-black/30" role="tablist" aria-label="Settings Categories"
        >
          {SETTINGS_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const showConflict =
              tab.id === 'controls' && hasAnyConflict && showKeyboardRebinds;
            return (
              <button
                key={tab.id}
                type="button" role="tab" aria-selected={active}
                onClick={() => handleSelectTab(tab.id)}
                className={`min-h-[40px] sm:min-h-[42px] px-3 sm:px-3.5 py-2 rounded-lg border text-modal-tab font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-2 ${
                  active
                    ? 'bg-amber-500/20 border-amber-400/65 text-amber-100 shadow-sm'
                    : 'bg-black/45 border-amber-100/12 text-amber-100/70 hover:text-amber-50 hover:border-amber-200/30'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    active ? 'text-amber-300' : 'text-amber-200/60'
                  }`}
                />
                <span>{tab.label}</span>
                {tab.id === 'replays' && replays.length > 0 && (
                  <span className="font-mono-tabular text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200 border border-amber-300/35">
                    {replays.length}
                  </span>
                )}
                {showConflict && (
                  <AlertTriangle
                    className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-label="Key conflict detected"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div
          className={
            isLockedTwoPaneTab
              ? 'settings-tab-body-movelist flex-1 min-h-0 flex flex-col overflow-hidden px-3 sm:px-6 py-3 sm:py-4'
              : 'settings-tab-body flex-1 min-h-0 dojo-scroll-y px-4 sm:px-6 py-4 pb-8 space-y-4'
          }
        >
          {activeTab === 'general' && (
            <>
              {/* Audio Mixer Section */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                      Dojo Audio Mixer
                    </h3>
                    <p className="text-xs text-amber-100/60 mt-0.5">
                      Procedural combat SFX and synthesized dojo soundtrack
                    </p>
                  </div>
                  <button
                    type="button" onClick={onToggleMute}
                    className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      muted
                        ? 'bg-rose-950/50 border-rose-400/45 text-rose-200 hover:bg-rose-900/60'
                        : 'bg-amber-500/15 border-amber-300/45 text-amber-100 hover:bg-amber-500/25'
                    }`}
                    aria-label={muted ? 'Unmute all audio' : 'Mute all audio'}
                  >
                    {muted ? (
                      <VolumeX className="w-4 h-4 text-rose-300" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-amber-300" />
                    )}
                    <span>{muted ? 'Muted (All)' : 'Mute All'}</span>
                  </button>
                </div>

                {/* Music (BGM) Volume Slider */}
                <div className="pt-3 border-t border-amber-100/10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="settings-music-volume" className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-200/85"
                    >
                      <Music className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Music (BGM) Volume</span>
                    </label>
                    <span className="font-mono-tabular text-xs font-bold text-cyan-200">
                      {muted ? 0 : Math.round(musicVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="settings-music-volume" type="range" min={0}
                    max={100}
                    step={1}
                    value={muted ? 0 : Math.round(musicVolume * 100)}
                    onChange={(e) => {
                      sound.unlock();
                      onChangeMusicVolume(Number(e.target.value) / 100);
                    }}
                    className="w-full h-2 bg-white/15 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                  />
                </div>

                {/* Combat SFX Volume Slider */}
                <div className="pt-3 border-t border-amber-100/10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="settings-sfx-volume" className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-200/85"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                      <span>Combat SFX Volume</span>
                    </label>
                    <span className="font-mono-tabular text-xs font-bold text-amber-200">
                      {muted ? 0 : Math.round(sfxVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="settings-sfx-volume" type="range" min={0}
                    max={100}
                    step={1}
                    value={muted ? 0 : Math.round(sfxVolume * 100)}
                    onChange={(e) => {
                      sound.unlock();
                      onChangeSfxVolume(Number(e.target.value) / 100);
                    }}
                    className="w-full h-2 bg-white/15 rounded-lg appearance-none cursor-pointer accent-amber-400"
                  />
                </div>

                {/* UI & Ready Chimes Volume Slider */}
                <div className="pt-3 border-t border-amber-100/10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="settings-ui-volume" className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-200/85"
                    >
                      <Bell className="w-3.5 h-3.5 text-emerald-300" />
                      <span>UI &amp; Ready Chimes</span>
                    </label>
                    <span className="font-mono-tabular text-xs font-bold text-emerald-200">
                      {muted ? 0 : Math.round(effectiveUiVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="settings-ui-volume" type="range" min={0}
                    max={100}
                    step={1}
                    value={muted ? 0 : Math.round(effectiveUiVolume * 100)}
                    onChange={(e) => {
                      handleChangeUiVol(Number(e.target.value) / 100);
                    }}
                    onPointerUp={() => {
                      sound.unlock();
                      sound.playDodgeReady();
                    }}
                    className="w-full h-2 bg-white/15 rounded-lg appearance-none cursor-pointer accent-emerald-400"
                  />
                  <p className="text-[11px] text-amber-100/55 mt-1">
                    Pause menu automatically ducks BGM smoothly to 50% while open.
                  </p>
                </div>
              </section>

              {/* Display & Fullscreen Section */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                      {isFullscreen ? (
                        <Minimize2 className="w-4 h-4 text-amber-300 shrink-0" />
                      ) : (
                        <Maximize2 className="w-4 h-4 text-amber-300 shrink-0" />
                      )}
                      <span>Display &amp; Fullscreen</span>
                    </h3>
                    <p className="text-xs text-amber-100/65 mt-0.5">
                      Hide the browser address bar and lock landscape view on supported mobile browsers.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.unlock();
                      void toggleAppFullscreen();
                    }}
                    className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isFullscreen
                        ? 'bg-amber-400/20 border-amber-300/60 text-amber-100 hover:bg-amber-400/30'
                        : 'bg-gradient-to-r from-amber-300 to-orange-500 border-amber-300/40 text-[#0b0709] hover:brightness-110'
                    }`}
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}</span>
                  </button>
                </div>

                {/* Frame Rate Cap Switch */}
                <div className="pt-3 border-t border-amber-100/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-50">
                      Frame Rate Cap
                    </div>
                    <div className="text-[11px] text-amber-100/60 leading-snug">
                      {frameRateCap === '60fps'
                        ? '60 FPS (Battery Saver): caps visual draws at 60Hz to reduce mobile heat & battery drain.'
                        : 'Uncapped (Max Hz): renders at your screen’s native refresh rate (120Hz+) while combat physics run at 60Hz.'}
                    </div>
                  </div>
                  <div
                    className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12"
                    role="radiogroup"
                    aria-label="Frame Rate Cap"
                  >
                    {(
                      [
                        {id: 'uncapped', label: 'Uncapped'},
                        {id: '60fps', label: '60 FPS'},
                      ] as Array<{id: FrameRateCapMode; label: string}>
                    ).map((opt) => {
                      const active = frameRateCap === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            sound.unlock();
                            setFrameRateCap(opt.id);
                          }}
                          className={`min-w-[78px] min-h-[34px] px-2.5 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? opt.id === '60fps'
                                ? 'bg-emerald-400 text-[#0b0709]'
                                : 'bg-amber-300 text-[#0b0709]'
                              : 'text-amber-100/65 hover:text-amber-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {isMobileTablet && (
                  <div className="mobile-tablet-only pt-3 border-t border-amber-100/10 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-50">
                        Auto-Fullscreen in Match
                      </div>
                      <div className="text-[11px] text-amber-100/60 leading-snug">
                        Automatically enter fullscreen landscape when launching any match on mobile or tablet.
                      </div>
                    </div>
                    <div
                      className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12"
                      role="radiogroup"
                      aria-label="Auto-Fullscreen in Match"
                    >
                      {([false, true] as const).map((flag) => {
                        const active = autoFullscreenInMatch === flag;
                        return (
                          <button
                            key={String(flag)}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              sound.unlock();
                              if (flag && !isFullscreenSupported()) {
                                showFullscreenToast(
                                  'Fullscreen unavailable in this browser',
                                );
                              }
                              setAutoFullscreenInMatch(flag);
                            }}
                            className={`min-w-[44px] min-h-[34px] px-2 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                              active
                                ? flag
                                  ? 'bg-emerald-400 text-[#0b0709]'
                                  : 'bg-rose-400/85 text-[#0b0709]'
                                : 'text-amber-100/65 hover:text-amber-50'
                            }`}
                          >
                            {flag ? 'ON' : 'OFF'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* On-Screen Touch Controls Section (Mobile & Tablet Only) */}
              {isMobileTablet && (
                <section className="mobile-tablet-only rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3">
                  <div>
                    <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                      <Gamepad2 className="w-4 h-4 text-amber-300" />
                      <span>On-Screen Touch Controls</span>
                    </h3>
                    <p className="text-xs text-amber-100/65 mt-0.5">
                      {activeTouchDetail}
                    </p>
                  </div>

                  <div
                    className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-black/55 border border-amber-100/12" role="radiogroup" aria-label="On-Screen Touch Controls Mode"
                  >
                    {TOUCH_OPTIONS.map((opt) => {
                      const active = touchUiMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button" role="radio" aria-checked={active}
                          onClick={() => {
                            sound.unlock();
                            onChangeTouchUiMode(opt.id);
                          }}
                          className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#0b0709] shadow-sm'
                              : 'text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Combo HUD Display Section */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                    <Flame className="w-4 h-4 text-orange-400" />
                    <span>Combo HUD Display</span>
                  </h3>
                  <p className="text-xs text-amber-100/65 mt-0.5">
                    {activeComboHudDetail}
                  </p>
                </div>

                <div
                  className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-black/55 border border-amber-100/12" role="radiogroup" aria-label="Combo HUD Display Mode"
                >
                  {COMBO_HUD_OPTIONS.map((opt) => {
                    const active = comboHudMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button" role="radio" aria-checked={active}
                        onClick={() => {
                          sound.unlock();
                          onChangeComboHudMode(opt.id);
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#0b0709] shadow-sm'
                            : 'text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Show AI Input Display Section */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                    <Bot className="w-4 h-4 text-violet-300" />
                    <span>Show AI Input Display</span>
                  </h3>
                  <p className="text-xs text-amber-100/65 mt-0.5">
                    {showAiInputDisplay
                      ? 'Displays live AI D-pad, button taps & 5-move history during Versus AI, Arcade, Survival & Dojo Training.'
                      : 'Hidden outside AI vs. AI Spectator Mode (always toggleable in spectator bar).'}
                  </p>
                </div>

                <div
                  className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black/55 border border-amber-100/12" role="radiogroup" aria-label="Show AI Input Display"
                >
                  {[
                    {id: true, label: 'ON'},
                    {id: false, label: 'OFF'},
                  ].map((opt) => {
                    const active = showAiInputDisplay === opt.id;
                    return (
                      <button
                        key={opt.label}
                        type="button" role="radio" aria-checked={active}
                        onClick={() => {
                          sound.unlock();
                          onChangeShowAiInputDisplay(opt.id);
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-violet-400 to-fuchsia-500 text-[#0b0709] shadow-sm'
                            : 'text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Show FPS Counter Section */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                    <Gauge className="w-4 h-4 text-emerald-300" />
                    <span>Show FPS Counter</span>
                  </h3>
                  <p className="text-xs text-amber-100/65 mt-0.5">
                    {showFpsCounter
                      ? 'Shows a zero-overhead live FPS & frame-time readout beneath the round clock (Emerald 55+, Amber 40–54, Crimson <40).'
                      : 'Hidden during matches. Enable to monitor real-time native refresh frame pacing on mobile or desktop.'}
                  </p>
                </div>

                <div
                  className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black/55 border border-amber-100/12"
                  role="radiogroup"
                  aria-label="Show FPS Counter"
                >
                  {[
                    {id: true, label: 'ON'},
                    {id: false, label: 'OFF'},
                  ].map((opt) => {
                    const active = showFpsCounter === opt.id;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          sound.unlock();
                          onChangeShowFpsCounter(opt.id);
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-emerald-400 to-teal-500 text-[#0b0709] shadow-sm'
                            : 'text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Overhead Fighter Tags Section */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Overhead Fighter Tags</span>
                  </h3>
                  <p className="text-xs text-amber-100/65 mt-0.5">
                    {overheadTagMode === 'always'
                      ? 'Shows crisp P1 / P2 / CPU / BOSS / DUMMY pointers above each fighter throughout the match (auto-hides during Super-Freeze, KO Finishers & Victory Poses).'
                      : overheadTagMode === 'round_start'
                        ? 'Displays overhead controller tags at the start of each round for 3 seconds, then fades cleanly out.'
                        : 'Hidden on the arena canvas. Top health-bar controller badges remain visible.'}
                  </p>
                </div>

                <div
                  className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-black/55 border border-amber-100/12"
                  role="radiogroup"
                  aria-label="Overhead Fighter Tags"
                >
                  {(
                    [
                      {id: 'always', label: 'Always'},
                      {id: 'round_start', label: 'Round Start (3s)'},
                      {id: 'off', label: 'OFF'},
                    ] as Array<{id: OverheadTagMode; label: string}>
                  ).map((opt) => {
                    const active = overheadTagMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          sound.unlock();
                          handleSelectOverheadTagMode(opt.id);
                        }}
                        className={`min-h-[44px] px-2.5 py-2 rounded-lg text-[11px] sm:text-xs font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-amber-300 to-orange-400 text-[#0b0709] shadow-sm'
                            : 'text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Graphics Quality Section (Low / Medium / High / Custom) */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      <span>Graphics Quality</span>
                    </h3>
                    <p className="text-xs text-amber-100/65 mt-0.5">
                      {graphics.preset === 'low'
                        ? 'Low: 1.0x DPR, 30% particles, all extra visual layers OFF for maximum battery life & smooth frame pacing on older phones.'
                        : graphics.preset === 'medium'
                          ? 'Medium: 1.25x DPR, 65% particles, rim lighting, parallax & weapon smears ON (balanced mobile default).'
                          : graphics.preset === 'high'
                            ? `High: ${isDesktopGfx ? '2.0x' : '1.5x'} DPR, 100% particles, all layered 2D lighting, reflections & impact flashes ON.`
                            : 'Custom: Fine-tune resolution scale, particle density, and individual 2D visual layers live.'}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-md border border-amber-300/30 bg-amber-400/10 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                    {graphics.dprScale}x · {Math.round(graphics.particleDensity * 100)}% FX
                  </span>
                </div>

                {/* Preset Selector Pills */}
                <div
                  className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 rounded-xl bg-black/55 border border-amber-100/12"
                  role="radiogroup"
                  aria-label="Graphics Quality Preset"
                >
                  {(
                    [
                      {id: 'low', label: 'Low'},
                      {id: 'medium', label: 'Medium'},
                      {id: 'high', label: 'High'},
                      {id: 'custom', label: 'Custom'},
                    ] as const
                  ).map((opt) => {
                    const active = graphics.preset === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => selectGraphicsPreset(opt.id)}
                        className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-gradient-to-r from-amber-300 to-orange-500 text-[#0b0709] shadow-sm'
                            : 'text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {/* Expandable Custom Controls */}
                {graphics.preset === 'custom' && (
                  <div className="pt-2 border-t border-amber-100/12 space-y-3">
                    {/* 1. Resolution Scale (DPR) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold uppercase tracking-wider text-amber-100/85">
                          Resolution Scale (DPR)
                        </span>
                        <span className="text-amber-200/70 font-mono text-[11px]">
                          {graphics.dprScale.toFixed(
                            graphics.dprScale === 1.25 ? 2 : 1,
                          )}
                          x
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-lg bg-black/55 border border-amber-100/10">
                        {(
                          [
                            {val: 1, label: '1.0x', sub: 'Performance'},
                            {val: 1.25, label: '1.25x', sub: 'Balanced'},
                            {val: 1.5, label: '1.5x', sub: 'Sharp'},
                            ...(isDesktopGfx
                              ? [{val: 2 as DprScaleOption, label: '2.0x', sub: 'Ultra'}]
                              : []),
                          ] as Array<{val: DprScaleOption; label: string; sub: string}>
                        ).map((opt) => {
                          const active = graphics.dprScale === opt.val;
                          return (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() =>
                                patchCustomGraphics({dprScale: opt.val})
                              }
                              className={`min-h-[38px] px-2 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wide transition-colors cursor-pointer ${
                                active
                                  ? 'bg-amber-400 text-[#0b0709]'
                                  : 'text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                              }`}
                            >
                              {opt.label}{' '}
                              <span className="opacity-75 font-semibold normal-case">
                                ({opt.sub})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2. Particle Density */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold uppercase tracking-wider text-amber-100/85">
                          Particle Density
                        </span>
                        <span className="text-amber-200/70 font-mono text-[11px]">
                          {Math.round(graphics.particleDensity * 100)}%
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-black/55 border border-amber-100/10">
                        {(
                          [
                            {val: 0.3, label: 'Low (30%)'},
                            {val: 0.65, label: 'Medium (65%)'},
                            {val: 1, label: 'High (100%)'},
                          ] as Array<{val: ParticleDensityOption; label: string}>
                        ).map((opt) => {
                          const active = graphics.particleDensity === opt.val;
                          return (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() =>
                                patchCustomGraphics({particleDensity: opt.val})
                              }
                              className={`min-h-[36px] px-2 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-amber-400 text-[#0b0709]'
                                  : 'text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3–5. Visual Layer Toggles */}
                    <div className="space-y-2">
                      {(
                        [
                          {
                            key: 'rimLighting',
                            title: 'Rim Lighting & Floor Reflections',
                            desc: 'Directional arena rim highlights, weapon energy veins & glossy dojo floor reflections.',
                            value: graphics.rimLighting,
                          },
                          {
                            key: 'parallaxWeather',
                            title: 'Parallax Scenery & Weather',
                            desc: 'Multi-layer background parallax, drifting embers/leaves/rain & dynamic light shafts.',
                            value: graphics.parallaxWeather,
                          },
                          {
                            key: 'smearsFlashes',
                            title: 'Weapon Smears & Impact Flashes',
                            desc: 'Tapered slash ribbons, shockwave rings & Slow-Mo KO ink-flash impact frames.',
                            value: graphics.smearsFlashes,
                          },
                        ] as const
                      ).map((row) => (
                        <div
                          key={row.key}
                          className="flex items-center justify-between gap-3 rounded-lg border border-amber-100/10 bg-black/45 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold uppercase tracking-wider text-amber-50">
                              {row.title}
                            </div>
                            <div className="text-[11px] text-amber-100/60 leading-snug">
                              {row.desc}
                            </div>
                          </div>
                          <div className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12">
                            {([false, true] as const).map((flag) => {
                              const active = row.value === flag;
                              return (
                                <button
                                  key={String(flag)}
                                  type="button"
                                  onClick={() =>
                                    patchCustomGraphics({[row.key]: flag})
                                  }
                                  className={`min-w-[44px] min-h-[32px] px-2 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                                    active
                                      ? flag
                                        ? 'bg-emerald-400 text-[#0b0709]'
                                        : 'bg-rose-400/85 text-[#0b0709]'
                                      : 'text-amber-100/65 hover:text-amber-50'
                                  }`}
                                >
                                  {flag ? 'ON' : 'OFF'}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Haptics & Accessibility Section */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3.5">
                <div>
                  <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                    <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
                    <span>Haptics &amp; Accessibility</span>
                  </h3>
                  <p className="text-xs text-amber-100/65 mt-0.5">
                    Mobile vibration feedback and high-contrast silhouette outlines for maximum readability.
                  </p>
                </div>

                <div className="space-y-2">
                  {/* Mobile Haptic Feedback */}
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-100/10 bg-black/45 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-50">
                        Haptics (Vibration)
                      </div>
                      <div className="text-[11px] text-amber-100/60 leading-snug">
                        Short vibration pulses on heavy hits (12ms), clashes &amp; skills (20ms), and Surges/KOs (30ms).
                      </div>
                    </div>
                    <div
                      className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12"
                      role="radiogroup"
                      aria-label="Haptics Vibration"
                    >
                      {([false, true] as const).map((flag) => {
                        const active = hapticsEnabled === flag;
                        return (
                          <button
                            key={String(flag)}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              sound.unlock();
                              setHapticsEnabled(flag);
                            }}
                            className={`min-w-[44px] min-h-[34px] px-2 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                              active
                                ? flag
                                  ? 'bg-emerald-400 text-[#0b0709]'
                                  : 'bg-rose-400/85 text-[#0b0709]'
                                : 'text-amber-100/65 hover:text-amber-50'
                            }`}
                          >
                            {flag ? 'ON' : 'OFF'}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* High-Contrast Silhouette Outlines */}
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-100/10 bg-black/45 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-50">
                        High-Contrast Outlines
                      </div>
                      <div className="text-[11px] text-amber-100/60 leading-snug">
                        Crisp 1.5px vector contour around both fighters plus geometric icons on controller pills.
                      </div>
                    </div>
                    <div
                      className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12"
                      role="radiogroup"
                      aria-label="High-Contrast Outlines"
                    >
                      {([false, true] as const).map((flag) => {
                        const active = highContrastOutlines === flag;
                        return (
                          <button
                            key={String(flag)}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              sound.unlock();
                              setHighContrastOutlines(flag);
                            }}
                            className={`min-w-[44px] min-h-[34px] px-2 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                              active
                                ? flag
                                  ? 'bg-amber-300 text-[#0b0709]'
                                  : 'bg-rose-400/85 text-[#0b0709]'
                                : 'text-amber-100/65 hover:text-amber-50'
                            }`}
                          >
                            {flag ? 'ON' : 'OFF'}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Colorblind-Safe Elemental Contrast Mode */}
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-100/10 bg-black/45 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-50">
                        Colorblind Assist
                      </div>
                      <div className="text-[11px] text-amber-100/60 leading-snug">
                        Shifts overlapping Fire/Magma &amp; Wood/Wind hues for clearer contrast and adds geometric icons to status badges.
                      </div>
                    </div>
                    <div
                      className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12"
                      role="radiogroup"
                      aria-label="Colorblind Assist"
                    >
                      {([false, true] as const).map((flag) => {
                        const active = colorblindAssist === flag;
                        return (
                          <button
                            key={String(flag)}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              sound.unlock();
                              setColorblindAssist(flag);
                            }}
                            className={`min-w-[44px] min-h-[34px] px-2 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                              active
                                ? flag
                                  ? 'bg-teal-300 text-[#0b0709]'
                                  : 'bg-rose-400/85 text-[#0b0709]'
                                : 'text-amber-100/65 hover:text-amber-50'
                            }`}
                          >
                            {flag ? 'ON' : 'OFF'}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Hit-Spark & Damage Popup Size */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-100/10 bg-black/45 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-50">
                        Hit-Sparks &amp; Popups
                      </div>
                      <div className="text-[11px] text-amber-100/60 leading-snug">
                        Scale impact sparks and floating damage numbers independently of Graphics Quality.
                      </div>
                    </div>
                    <div
                      className="shrink-0 grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12"
                      role="radiogroup"
                      aria-label="Hit-Sparks and Popups Size"
                    >
                      {(
                        [
                          {id: 'off', label: 'Off'},
                          {id: 'compact', label: 'Compact'},
                          {id: 'large', label: 'Large'},
                        ] as ReadonlyArray<{id: HitPopupSize; label: string}>
                      ).map((opt) => {
                        const active = hitPopupSize === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              sound.unlock();
                              setHitPopupSize(opt.id);
                            }}
                            className={`min-w-[58px] min-h-[34px] px-2 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                              active
                                ? opt.id === 'off'
                                  ? 'bg-rose-400/85 text-[#0b0709]'
                                  : opt.id === 'large'
                                    ? 'bg-amber-300 text-[#0b0709]'
                                    : 'bg-cyan-300 text-[#0b0709]'
                                : 'text-amber-100/65 hover:text-amber-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* Arena Contrast, Matchup Tips & Stage Shuffle Section */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3.5">
                <div>
                  <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                    <Eye className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>Arena Contrast &amp; Match Flow</span>
                  </h3>
                  <p className="text-xs text-amber-100/65 mt-0.5">
                    Silhouette rim-light clarity, Round 1/Pause matchup cheat-sheets, and consecutive stage rotation.
                  </p>
                </div>

                {/* Rim-Light Contrast Slider */}
                <div className="rounded-lg border border-amber-100/10 bg-black/45 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="settings-rim-light-contrast"
                      className="text-xs font-bold uppercase tracking-wider text-amber-50"
                    >
                      Rim-Light Contrast
                    </label>
                    <span className="font-mono-tabular text-xs font-bold text-amber-200">
                      {rimLightContrast}%
                    </span>
                  </div>
                  <input
                    id="settings-rim-light-contrast"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={rimLightContrast}
                    onChange={(e) => {
                      sound.unlock();
                      setRimLightContrast(Number(e.target.value));
                    }}
                    className="w-full h-2 bg-white/15 rounded-lg appearance-none cursor-pointer accent-amber-400"
                  />
                  <div className="text-[11px] text-amber-100/60 mt-1">
                    Draws a crisp 1px–2px elemental outer rim around fighters and projectiles for instant visibility on bright stages.
                  </div>
                </div>

                {/* Matchup Tips Toggle */}
                <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-100/10 bg-black/45 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-50">
                      Matchup Tips
                    </div>
                    <div className="text-[11px] text-amber-100/60 leading-snug">
                      Compact 1-line opponent debuff &amp; counter cheat-sheet during Round 1 intros and inside Pause.
                    </div>
                  </div>
                  <div
                    className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12"
                    role="radiogroup"
                    aria-label="Matchup Tips"
                  >
                    {([false, true] as const).map((flag) => {
                      const active = matchupTipsEnabled === flag;
                      return (
                        <button
                          key={String(flag)}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            sound.unlock();
                            setMatchupTipsEnabled(flag);
                          }}
                          className={`min-w-[44px] min-h-[34px] px-2 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                            active
                              ? flag
                                ? 'bg-amber-300 text-[#0b0709]'
                                : 'bg-rose-400/85 text-[#0b0709]'
                              : 'text-amber-100/65 hover:text-amber-50'
                          }`}
                        >
                          {flag ? 'ON' : 'OFF'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Shuffle Stage & Lighting Every Match */}
                <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-100/10 bg-black/45 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-50">
                      <Shuffle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>Shuffle Stage &amp; Lighting (Every Match)</span>
                    </div>
                    <div className="text-[11px] text-amber-100/60 leading-snug">
                      Auto-rotates Temple Dawn, Golden Sunset, Starlit Night &amp; Blood Eclipse across Versus, 2P, Survival &amp; Crew matches.
                    </div>
                  </div>
                  <div
                    className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12"
                    role="radiogroup"
                    aria-label="Shuffle Stage and Lighting Every Match"
                  >
                    {([false, true] as const).map((flag) => {
                      const active = stageShuffleEnabled === flag;
                      return (
                        <button
                          key={String(flag)}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            sound.unlock();
                            setStageShuffleEnabled(flag);
                          }}
                          className={`min-w-[44px] min-h-[34px] px-2 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                            active
                              ? flag
                                ? 'bg-emerald-400 text-[#0b0709]'
                                : 'bg-rose-400/85 text-[#0b0709]'
                              : 'text-amber-100/65 hover:text-amber-50'
                          }`}
                        >
                          {flag ? 'ON' : 'OFF'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            </>
          )}

          {activeTab === 'controls' && (
            <>
              {/* Mobile & Tablet Exclusive: Prominent Customize Controls Card + Mode Switch */}
              {isMobileTablet && (
                <div className="mobile-tablet-only space-y-3">
                  {onChangeTouchLayout && (
                    <section className="rounded-xl border border-amber-300/35 bg-gradient-to-r from-amber-500/12 via-orange-500/8 to-black/55 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="inline-flex items-center gap-2 font-display text-sm font-extrabold tracking-wider uppercase text-amber-200">
                          <Move className="w-4 h-4 text-amber-300 shrink-0" />
                          <span>Touch HUD Layout</span>
                        </h3>
                        <p className="text-[11px] text-amber-100/75 mt-0.5">
                          Reposition, resize (65%–150%), fade (20%–100%) &amp; swap icons for all 10 controls.
                          {countCustomTouchOverrides(touchLayout) > 0
                            ? ` · ${countCustomTouchOverrides(touchLayout)} customized`
                            : ' · Default layout active'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          sound.unlock();
                          setCustomizerOpen(true);
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-[#0b0709] text-xs font-extrabold uppercase tracking-wider shadow-[0_0_20px_rgba(245,158,11,0.35)] hover:brightness-110 active:scale-[0.98] transition-all inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Move className="w-4 h-4 shrink-0" />
                        <span>Customize Controls</span>
                      </button>
                    </section>
                  )}

                  {/* On-Screen Touch Controls Mode Selector */}
                  <section className="rounded-xl border border-amber-100/14 bg-black/40 p-3.5 sm:p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="min-w-0">
                        <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                          <Gamepad2 className="w-4 h-4 text-amber-300 shrink-0" />
                          <span>On-Screen Touch Controls</span>
                        </h3>
                        <p className="text-xs text-amber-100/65 mt-0.5">
                          {activeTouchDetail} · Set to <strong>OFF</strong> to configure an external keyboard.
                        </p>
                      </div>
                    </div>

                    <div
                      className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-black/55 border border-amber-100/12"
                      role="radiogroup"
                      aria-label="On-Screen Touch Controls Mode"
                    >
                      {TOUCH_OPTIONS.map((opt) => {
                        const active = touchUiMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => {
                              sound.unlock();
                              onChangeTouchUiMode(opt.id);
                            }}
                            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#0b0709] shadow-sm'
                                : 'text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Touch Input Style: Thumb Slide vs Press Only (Mobile & Tablet Only) */}
                    <div className="pt-2.5 border-t border-amber-100/10 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-bold uppercase tracking-wider text-amber-50">
                          Touch Input Style
                        </div>
                        <div className="text-[11px] text-amber-100/60 leading-snug">
                          {touchInputStyle === 'thumb_slide'
                            ? 'Thumb Slide: roll thumb across LIGHT → KICK → SKILL 1 without lifting.'
                            : 'Press Only: only triggers buttons on a fresh finger press.'}
                        </div>
                      </div>
                      <div
                        className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12"
                        role="radiogroup"
                        aria-label="Touch Input Style"
                      >
                        {(
                          [
                            {id: 'thumb_slide', label: 'Thumb Slide'},
                            {id: 'press_only', label: 'Press Only'},
                          ] as Array<{id: TouchInputStyle; label: string}>
                        ).map((opt) => {
                          const active = touchInputStyle === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => {
                                sound.unlock();
                                setTouchInputStyle(opt.id);
                              }}
                              className={`min-w-[84px] min-h-[34px] px-2.5 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-emerald-400 text-[#0b0709]'
                                  : 'text-amber-100/65 hover:text-amber-50'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {!showKeyboardRebinds && <TouchControlsOverview />}
                </div>
              )}

              {/* Negative Edge (Release-to-Trigger) Toggle */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-50">
                    Negative Edge (Release Input)
                  </div>
                  <div className="text-[11px] text-amber-100/60 leading-snug">
                    Releasing a held LIGHT, HEAVY, KICK, THROW, or SKILL 1–3 key/button feeds the 4-frame input buffer for frame-1 recovery links.
                  </div>
                </div>
                <div
                  className="shrink-0 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/65 border border-amber-100/12"
                  role="radiogroup"
                  aria-label="Negative Edge Release Input"
                >
                  {([false, true] as const).map((flag) => {
                    const active = negativeEdgeEnabled === flag;
                    return (
                      <button
                        key={String(flag)}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          sound.unlock();
                          setNegativeEdgeEnabled(flag);
                        }}
                        className={`min-w-[44px] min-h-[34px] px-2 rounded-md text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          active
                            ? flag
                              ? 'bg-amber-300 text-[#0b0709]'
                              : 'bg-rose-400/85 text-[#0b0709]'
                            : 'text-amber-100/65 hover:text-amber-50'
                        }`}
                      >
                        {flag ? 'ON' : 'OFF'}
                      </button>
                    );
                  })}
                </div>
              </section>

              {showKeyboardRebinds && (
                <>
              {/* Profile Sub-Tabs: 1P Modes | 2P - Player 1 | 2P - Player 2 */}
              <div
                className="phone-tab-strip flex sm:grid sm:grid-cols-3 items-center gap-1.5 p-1 rounded-xl bg-black/55 border border-amber-100/14 dojo-scroll-x" role="tablist" aria-label="Keybind Profiles"
              >
                {KEYBIND_SUBTABS.map((sub) => {
                  const active = activeProfile === sub.id;
                  const subConflict = conflictsByProfile[sub.id].size > 0;
                  return (
                    <button
                      key={sub.id}
                      type="button" role="tab" aria-selected={active}
                      onClick={() => handleSelectProfile(sub.id)}
                      className={`min-h-[40px] px-3 sm:px-2.5 py-2 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 ${
                        active
                          ? sub.id === 'p2'
                            ? 'bg-cyan-500/25 border border-cyan-400/65 text-cyan-100 shadow-sm'
                            : 'bg-amber-500/25 border border-amber-400/65 text-amber-100 shadow-sm'
                          : 'border border-transparent text-amber-100/70 hover:text-amber-50 hover:bg-white/5'
                      }`}
                    >
                      <span>{sub.label}</span>
                      {subConflict && (
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-label="Key conflict detected"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-amber-100/70">
                  {activeSubtabMeta.hint} · Press Esc to cancel capture.
                </span>
                {activeConflicts.size > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-amber-400/50 bg-amber-950/60 text-amber-200 text-[11px] font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>
                      Key conflict ({activeConflicts.size})
                    </span>
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-amber-100/12 bg-black/40 divide-y divide-amber-100/10">
                {KEYBIND_ACTION_LIST.map((item) => {
                  const isListening = listeningAction === item.action;
                  const isConflict = activeConflicts.has(item.action);
                  const boundCode = activeMap[item.action];
                  const displayLabel = formatKeyCode(boundCode);

                  return (
                    <div
                      key={item.action}
                      className="phone-keybind-row px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="phone-keybind-label text-modal-row font-semibold text-amber-50">
                            {item.label}
                          </span>
                          {isConflict && (
                            <span className="phone-badge inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-400/55 bg-amber-500/15 text-amber-200 text-[10px] font-bold tracking-wide uppercase whitespace-nowrap">
                              <AlertTriangle className="w-3 h-3 text-amber-300 shrink-0" />
                              <span>Key Conflict</span>
                            </span>
                          )}
                        </div>
                        <div className="phone-keybind-hint text-modal-body text-amber-100/60">
                          {item.hint}
                        </div>
                      </div>

                      <button
                        type="button" onClick={() =>
                          setListeningAction((prev) =>
                            prev === item.action ? null : item.action,
                          )
                        }
                        className={`phone-keybind-btn min-w-[116px] sm:min-w-[134px] min-h-[42px] sm:min-h-[44px] px-3 py-1.5 rounded-lg border font-mono-tabular text-modal-keycap font-bold tracking-wider transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                          isListening
                            ? 'border-amber-300 bg-amber-400/25 text-amber-100 ring-2 ring-amber-300/45 shadow-[0_0_18px_rgba(251,191,36,0.35)]'
                            : isConflict
                              ? 'border-amber-400/65 bg-amber-950/45 text-amber-200 hover:bg-amber-900/50'
                              : activeProfile === 'p2'
                                ? 'border-cyan-300/35 bg-black/65 text-cyan-200 hover:border-cyan-300/65 hover:bg-cyan-950/35'
                                : 'border-amber-200/25 bg-black/65 text-amber-200 hover:border-amber-300/60 hover:bg-amber-950/30'
                        }`}
                      >
                        {isListening ? 'Press any key...' : displayLabel}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="text-[11px] text-amber-100/60 leading-relaxed">
                Auto-Guard blocks high and mid attacks whenever Idle or Walking
                Away, and holding Down crouch-guards low sweeps. Double-tap Left
                or Right performs an Infinite Dash (footwork, zero i-frames),
                while your dedicated Dodge key triggers Shadow-Step Dodge
                (260ms i-frames, 2.5s cooldown).
              </div>
                </>
              )}

              {/* Plug-and-Play Bluetooth / USB Gamepad Mapping */}
              <section className="rounded-xl border border-cyan-300/20 bg-black/45 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                      <Gamepad2 className="w-4 h-4 text-cyan-300 shrink-0" />
                      <span>Gamepad / Controller</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                          connectedPadCount > 0
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : 'bg-white/5 border-amber-100/15 text-amber-100/60'
                        }`}
                      >
                        {connectedPadCount > 0
                          ? `${connectedPadCount} Connected`
                          : 'No Pad Detected'}
                      </span>
                    </h3>
                    <p className="text-[11px] text-amber-100/60 mt-0.5">
                      Xbox, PlayStation &amp; mobile clip-on controllers supported (Pad 1 → P1, Pad 2 → P2). D-Pad or Left Stick to move.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.unlock();
                      setListeningGamepadAction(null);
                      resetGamepad();
                    }}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider text-amber-100/80 bg-white/5 border border-amber-100/15 hover:bg-white/10 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Pad</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {GAMEPAD_ACTION_LABELS.map((item) => {
                    const listening = listeningGamepadAction === item.action;
                    return (
                      <div
                        key={item.action}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-black/50 border border-amber-100/10"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-amber-50 truncate">
                            {item.label}
                          </div>
                          <div className="text-[10px] text-amber-100/55 truncate">
                            {item.hint}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setListeningGamepadAction((prev) =>
                              prev === item.action ? null : item.action,
                            )
                          }
                          className={`min-w-[82px] min-h-[34px] px-2 py-1 rounded-md border font-mono-tabular text-[11px] font-bold tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            listening
                              ? 'border-cyan-300 bg-cyan-500/25 text-cyan-100'
                              : 'border-cyan-300/30 bg-black/70 text-cyan-200 hover:border-cyan-300/65'
                          }`}
                        >
                          {listening
                            ? 'Press...'
                            : formatGamepadButton(gamepadMap[item.action])}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {activeTab === 'fighters' && (
            <FightersStatsTab
              initialStyle={p1Style}
              masteryState={masteryState}
              onViewMovelist={(style) => {
                setMovelistOverrideTab(style);
                setActiveTab('movelist');
              }}
            />
          )}

          {activeTab === 'movelist' && (
            <MovelistContent
              key={movelistOverrideTab ?? 'default'}
              mode={mode}
              p1Style={p1Style}
              p2Style={p2Style}
              initialTab={
                movelistOverrideTab ??
                initialMovelistTab ??
                (p1Style === 'void' ? 'universal' : p1Style)
              }
              keybinds={keybinds}
              touchUiMode={touchUiMode}
              onSplitViewChange={setMovelistSplitView}
            />
          )}

          {activeTab === 'replays' && (
            <MatchReplaysContent
              replays={replays}
              onWatchReplay={(replay) => {
                onClose();
                onWatchReplay?.(replay);
              }}
              onDeleteReplay={(id) => onDeleteReplay?.(id)}
              onImportReplay={onImportReplay}
            />
          )}

          {activeTab === 'records' && (
            <BattleRecordsContent
              stats={stats}
              trialProgress={trialProgress}
              masteryState={masteryState}
              onClaimBounty={onClaimBounty}
              onRefreshBounties={onRefreshBounties}
              onResetStats={onResetStats}
              showResetFooter
            />
          )}
        </div>

        {/* Pinned Footer */}
        <div
          className={`modal-footer-compact px-4 sm:px-6 py-3 sm:py-3.5 border-t border-amber-100/14 bg-black/55 shadow-[0_-8px_24px_rgba(0,0,0,0.45)] flex flex-wrap items-center gap-3 shrink-0 ${
            isControlsTab && showKeyboardRebinds ? 'justify-between' : 'justify-end'
          }`}
        >
          {isControlsTab && showKeyboardRebinds && (
            <button
              type="button" onClick={handleResetProfile}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-100/85 bg-white/5 border border-amber-100/15 rounded-lg hover:text-amber-50 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
          )}

          <button
            type="button" onClick={onClose}
            className="phone-primary-btn min-h-[44px] px-6 py-2 text-xs font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 rounded-lg transition-all cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>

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
    </div>

      {customizerOpen && isMobileTablet && onChangeTouchLayout && (
        <TouchControlCustomizer
          initialLayout={touchLayout}
          onSave={(next) => {
            onChangeTouchLayout(next);
            setCustomizerOpen(false);
            setLayoutSavedToast(true);
            if (layoutSavedTimerRef.current !== null) {
              window.clearTimeout(layoutSavedTimerRef.current);
            }
            layoutSavedTimerRef.current = window.setTimeout(() => {
              setLayoutSavedToast(false);
              layoutSavedTimerRef.current = null;
            }, 2200);
          }}
          onCancel={() => setCustomizerOpen(false)}
        />
      )}
    </>
  );
}
