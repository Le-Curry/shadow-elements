import {useEffect, useRef, useState} from 'react';
import {Maximize2, Minimize2, SlidersHorizontal, Swords} from 'lucide-react';
import {syncCanvasDpr} from '../game/canvas';
import {ARENA_HEIGHT, ARENA_WIDTH} from '../game/constants';
import {toggleAppFullscreen, useFullscreenStatus} from '../game/fullscreen';
import {getEffectiveCanvasDprCap} from '../game/graphicsSettings';
import {KeybindConfig} from '../game/keybinds';
import {renderTitleBackdrop} from '../game/renderer';
import {MasteryAndBountiesState} from '../game/mastery';
import {SavedReplay} from '../game/replay';
import {
  ArenaSelection,
  ArenaStageId,
  ComboHudMode,
  PlayableElementStyle,
  PlayerStats,
} from '../game/types';
import {SettingsModal, SettingsTabId} from './SettingsModal';
import {TouchLayoutConfig, TouchUiPreference} from './TouchControls';

interface TitleScreenProps {
  onPlay: () => void;
  arenaSelection: ArenaSelection;
  selectedStyle: PlayableElementStyle;
  p2Style: PlayableElementStyle;
  stats: PlayerStats;
  onResetStats: () => void;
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
  replays: SavedReplay[];
  onWatchReplay: (replay: SavedReplay) => void;
  onDeleteReplay: (id: string) => void;
  onImportReplay?: (replay: SavedReplay) => void;
  masteryState?: MasteryAndBountiesState;
  onClaimBounty?: (bountyId: string) => void;
  onRefreshBounties?: () => void;
  autoOpenSettingsTab?: SettingsTabId | null;
  onConsumeAutoOpenSettings?: () => void;
  onSettingsOpenChange?: (open: boolean) => void;
}

export function TitleScreen({
  onPlay,
  arenaSelection,
  selectedStyle,
  p2Style,
  stats,
  onResetStats,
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
  masteryState,
  onClaimBounty,
  onRefreshBounties,
  autoOpenSettingsTab,
  onConsumeAutoOpenSettings,
  onSettingsOpenChange,
}: TitleScreenProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const playGuardUntilRef = useRef(0);
  const isFullscreen = useFullscreenStatus();
  const [settingsOpen, setSettingsOpen] = useState(
    () => autoOpenSettingsTab !== null && autoOpenSettingsTab !== undefined,
  );
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId>(
    () => autoOpenSettingsTab ?? 'general',
  );

  const handlePlayGuarded = () => {
    const now = performance.now();
    if (now < playGuardUntilRef.current) return;
    playGuardUntilRef.current = now + 350;
    onPlay();
  };

  useEffect(() => {
    onSettingsOpenChange?.(settingsOpen);
    return () => {
      onSettingsOpenChange?.(false);
    };
  }, [settingsOpen, onSettingsOpenChange]);

  useEffect(() => {
    if (autoOpenSettingsTab) {
      setSettingsInitialTab(autoOpenSettingsTab);
      setSettingsOpen(true);
      onConsumeAutoOpenSettings?.();
    }
  }, [autoOpenSettingsTab, onConsumeAutoOpenSettings]);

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
      syncCanvasDpr(
        canvas,
        ctx,
        ARENA_WIDTH,
        ARENA_HEIGHT,
        getEffectiveCanvasDprCap(),
      );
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

  return (
    <div className="relative w-full screen-dvh safe-screen flex items-center justify-center overflow-hidden bg-[#09070a] px-6">
      {/* Animated Silhouette Dojo Backdrop */}
      <canvas
        ref={bgCanvasRef}
        width={ARENA_WIDTH}
        height={ARENA_HEIGHT}
        className="fixed inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#09070a]/62 via-[#09070a]/34 to-[#09070a]/78 pointer-events-none" />
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_center,rgba(9,7,10,0.42)_0%,rgba(9,7,10,0.08)_58%,rgba(9,7,10,0.62)_100%)] pointer-events-none" />

      {/* Sleek Corner Fullscreen Toggle */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-5 z-20">
        <button
          type="button"
          onClick={() => {
            void toggleAppFullscreen();
          }}
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          title={
            isFullscreen
              ? 'Exit Fullscreen'
              : 'Fullscreen Mode (Hide Browser Bar)'
          }
          className={`min-h-[40px] min-w-[40px] px-3 py-1.5 rounded-xl border text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            isFullscreen
              ? 'bg-amber-400/20 border-amber-300/60 text-amber-100 hover:bg-amber-400/30'
              : 'bg-[#110c12]/88 border-amber-200/25 text-amber-100/85 hover:text-white hover:border-amber-300/55 hover:bg-[#1a1016]/92'
          }`}
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          )}
          <span className="hidden xs:inline sm:inline">
            {isFullscreen ? 'Exit FS' : 'Fullscreen'}
          </span>
        </button>
      </div>

      {/* Centered Minimalist Stack: Title, PLAY, SETTINGS */}
      <main className="title-stack-compact relative z-10 w-full max-w-3xl flex flex-col items-center text-center gap-8 sm:gap-11 md:gap-12 px-2">
        {/* 1. Stylized Game Title */}
        <header className="w-full">
          <h1 className="font-display text-title-logo font-extrabold tracking-[0.1em] sm:tracking-[0.12em] uppercase text-amber-50 text-balance">
            SHADOW ELEMENTS
          </h1>
          <div className="mt-3 sm:mt-4 mx-auto w-44 sm:w-64 md:w-80 h-[2px] bg-gradient-to-r from-orange-500/0 via-amber-300/85 to-cyan-400/0" />
        </header>

        {/* 2 & 3. Primary PLAY + Secondary SETTINGS */}
        <div className="w-full max-w-[240px] sm:max-w-[280px] md:max-w-[300px] flex flex-col gap-3 sm:gap-3.5">
          <button
            type="button" onClick={handlePlayGuarded}
            className="w-full min-h-[52px] sm:min-h-[58px] px-6 sm:px-8 py-3 sm:py-3.5 rounded-xl font-display text-title-cta font-extrabold tracking-[0.2em] sm:tracking-[0.22em] uppercase text-[#0b0709] bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 shadow-[0_0_32px_rgba(245,158,11,0.42)] hover:brightness-110 hover:shadow-[0_0_44px_rgba(251,191,36,0.58)] active:scale-[0.985] transition-all duration-150 cursor-pointer inline-flex items-center justify-center gap-2.5 sm:gap-3 whitespace-nowrap"
          >
            <Swords className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span>PLAY</span>
          </button>

          <button
            type="button" onClick={() => {
              setSettingsInitialTab('general');
              setSettingsOpen(true);
            }}
            className="w-full min-h-[46px] sm:min-h-[50px] px-6 sm:px-7 py-2.5 sm:py-3 rounded-xl font-display text-title-secondary font-bold tracking-[0.18em] sm:tracking-[0.2em] uppercase text-amber-100 bg-[#110c12]/92 border border-amber-200/28 hover:text-white hover:bg-[#1a1016]/88 hover:border-amber-300/55 active:scale-[0.985] transition-all duration-150 cursor-pointer inline-flex items-center justify-center gap-2 sm:gap-2.5 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4 text-amber-300 shrink-0" />
            <span>SETTINGS</span>
          </button>
        </div>
      </main>

      {settingsOpen && (
        <SettingsModal
          keybinds={keybinds}
          onUpdateKeybinds={onUpdateKeybinds}
          sfxVolume={sfxVolume}
          onChangeSfxVolume={onChangeSfxVolume}
          musicVolume={musicVolume}
          onChangeMusicVolume={onChangeMusicVolume}
          uiVolume={uiVolume}
          onChangeUiVolume={onChangeUiVolume}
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
          onResetStats={onResetStats}
          replays={replays}
          onWatchReplay={onWatchReplay}
          onDeleteReplay={onDeleteReplay}
          onImportReplay={onImportReplay}
          masteryState={masteryState}
          onClaimBounty={onClaimBounty}
          onRefreshBounties={onRefreshBounties}
          mode="versus" p1Style={selectedStyle}
          p2Style={p2Style}
          initialMovelistTab={selectedStyle}
          initialTab={settingsInitialTab}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
