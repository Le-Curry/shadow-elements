import {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronRight,
  Crown,
  Flame,
  Infinity as InfinityIcon,
  SlidersHorizontal,
  Swords,
  Target,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {ARENA_HEIGHT, ARENA_WIDTH} from '../game/constants';
import {hasModeKeybindConflicts, KeybindConfig} from '../game/keybinds';
import {renderTitleBackdrop} from '../game/renderer';
import {
  ArenaSelection,
  ArenaStageId,
  ComboHudMode,
  MatchMode,
  PlayableElementStyle,
  PlayerStats,
} from '../game/types';
import {BattleRecordsModal} from './BattleRecordsModal';
import {MovelistModal} from './MovelistModal';
import {SettingsModal} from './SettingsModal';
import {TouchUiPreference} from './TouchControls';

interface TitleScreenProps {
  onSelectMode: (mode: MatchMode) => void;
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
  muted: boolean;
  onToggleMute: () => void;
  touchUiMode: TouchUiPreference;
  onChangeTouchUiMode: (next: TouchUiPreference) => void;
  comboHudMode: ComboHudMode;
  onChangeComboHudMode: (next: ComboHudMode) => void;
}

const MODE_STACK: Array<{
  id: MatchMode;
  label: string;
  subtitle: string;
  icon: typeof Swords;
  accentHover: string;
  iconTone: string;
}> = [
  {
    id: 'versus',
    label: 'Versus AI',
    subtitle: '1v1 Tactical Duel',
    icon: Swords,
    accentHover:
      'hover:border-amber-400/70 hover:bg-[#191012]/92 hover:shadow-[0_0_26px_rgba(245,158,11,0.22)]',
    iconTone: 'text-amber-300',
  },
  {
    id: 'local_pvp',
    label: 'Local 2-Player',
    subtitle: 'Shared Keyboard PvP',
    icon: Users,
    accentHover:
      'hover:border-cyan-400/70 hover:bg-[#0d141a]/92 hover:shadow-[0_0_26px_rgba(6,182,212,0.22)]',
    iconTone: 'text-cyan-300',
  },
  {
    id: 'arcade',
    label: 'Arcade Gauntlet',
    subtitle: '5-Stage Boss Ladder',
    icon: Crown,
    accentHover:
      'hover:border-fuchsia-400/70 hover:bg-[#170b1a]/92 hover:shadow-[0_0_26px_rgba(192,38,211,0.24)]',
    iconTone: 'text-fuchsia-300',
  },
  {
    id: 'survival',
    label: 'Endless Survival',
    subtitle: 'Rising Challengers',
    icon: InfinityIcon,
    accentHover:
      'hover:border-rose-400/70 hover:bg-[#1a0b10]/92 hover:shadow-[0_0_26px_rgba(244,63,94,0.22)]',
    iconTone: 'text-rose-300',
  },
  {
    id: 'training',
    label: 'Dojo Training',
    subtitle: 'Combos & Hitboxes',
    icon: Target,
    accentHover:
      'hover:border-emerald-400/70 hover:bg-[#0b1612]/92 hover:shadow-[0_0_26px_rgba(52,211,153,0.22)]',
    iconTone: 'text-emerald-300',
  },
];

export function TitleScreen({
  onSelectMode,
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
  muted,
  onToggleMute,
  touchUiMode,
  onChangeTouchUiMode,
  comboHudMode,
  onChangeComboHudMode,
}: TitleScreenProps) {
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [movelistOpen, setMovelistOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);

  const voidUnlocked = stats.arcadeClears.length > 0;
  const backdropTheme: ArenaStageId =
    arenaSelection === 'random'
      ? 'sunset'
      : arenaSelection === 'void_eclipse' && !voidUnlocked
        ? 'sunset'
        : arenaSelection;

  const hasAnyConflict =
    hasModeKeybindConflicts(keybinds, 'versus') ||
    hasModeKeybindConflicts(keybinds, 'local_pvp');

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();
    const renderBg = (now: number) => {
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
    <div className="relative w-full h-[100dvh] flex flex-col items-center justify-between overflow-y-auto touch-pan-y overscroll-y-contain bg-[#09070a] px-4 sm:px-6 py-6 sm:py-10">
      {/* Animated Silhouette Dojo Backdrop */}
      <canvas
        ref={bgCanvasRef}
        width={ARENA_WIDTH}
        height={ARENA_HEIGHT}
        className="fixed inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="fixed inset-0 bg-gradient-to-b from-[#09070a]/72 via-[#09070a]/46 to-[#09070a]/88 pointer-events-none" />
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_center,rgba(9,7,10,0.48)_0%,rgba(9,7,10,0.1)_62%,rgba(9,7,10,0.6)_100%)] pointer-events-none" />

      {/* 1. Stylized Title Header */}
      <header className="relative z-10 w-full max-w-2xl text-center pt-2 sm:pt-4">
        <div className="mx-auto w-24 h-px bg-gradient-to-r from-transparent via-amber-400/75 to-transparent mb-3" />
        <div className="inline-flex items-center justify-center gap-2 text-[11px] sm:text-xs font-semibold tracking-[0.28em] uppercase text-amber-300/85 mb-1.5">
          <Flame className="w-3.5 h-3.5 text-orange-400" />
          <span>Dojo Silhouette Combat</span>
        </div>
        <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-[0.1em] text-amber-50 drop-shadow-[0_6px_26px_rgba(0,0,0,0.85)]">
          SHADOW ELEMENTS
        </h1>
        <div className="mt-3 mx-auto w-56 sm:w-72 h-[2px] bg-gradient-to-r from-orange-500/0 via-amber-300/80 to-cyan-400/0" />
      </header>

      {/* 2. Primary Mode Stack (Center) */}
      <nav
        aria-label="Game Modes"
        className="relative z-10 w-full max-w-sm my-auto py-5 flex flex-col gap-2.5"
      >
        {MODE_STACK.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectMode(item.id)}
              className={`group w-full min-h-[54px] px-4 sm:px-5 py-3 rounded-xl bg-[#100a0e]/82 border border-amber-100/16 backdrop-blur-md flex items-center justify-between gap-3 text-left transition-all duration-150 cursor-pointer active:scale-[0.99] ${item.accentHover}`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${item.iconTone}`} />
                <div className="min-w-0">
                  <div className="font-display text-sm sm:text-base font-bold tracking-wider uppercase text-amber-50 group-hover:text-white truncate">
                    {item.label}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-medium text-amber-100/55 group-hover:text-amber-100/80 whitespace-nowrap">
                  {item.subtitle}
                </span>
                <ChevronRight className="w-4 h-4 text-amber-200/45 group-hover:text-amber-200 group-hover:translate-x-0.5 transition-all" />
              </div>
            </button>
          );
        })}
      </nav>

      {/* 3. Compact 4-Button Utility Dock (Bottom) */}
      <footer className="relative z-10 w-full max-w-2xl pb-1 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={() => setMovelistOpen(true)}
          className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-100 bg-[#100a0e]/78 border border-amber-200/20 rounded-xl backdrop-blur-md hover:text-amber-50 hover:bg-black/80 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
          <span>Movelist</span>
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-100 bg-[#100a0e]/78 border border-amber-200/20 rounded-xl backdrop-blur-md hover:text-amber-50 hover:bg-black/80 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4 text-amber-300 shrink-0" />
          <span>Settings &amp; Controls</span>
          {hasAnyConflict && (
            <AlertTriangle
              className="w-3.5 h-3.5 text-amber-400 shrink-0"
              aria-label="Keybind conflict detected"
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => setRecordsOpen(true)}
          className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-100 bg-[#100a0e]/78 border border-amber-200/20 rounded-xl backdrop-blur-md hover:text-amber-50 hover:bg-black/80 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
          <span>Battle Records</span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-100 bg-[#100a0e]/78 border border-amber-200/20 rounded-xl backdrop-blur-md hover:text-amber-50 hover:bg-black/80 hover:border-amber-300/45 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {muted ? (
            <VolumeX className="w-4 h-4 text-rose-300 shrink-0" />
          ) : (
            <Volume2 className="w-4 h-4 text-amber-300 shrink-0" />
          )}
          <span>{muted ? 'Sound Off' : 'Sound On'}</span>
        </button>
      </footer>

      {movelistOpen && (
        <MovelistModal
          mode="versus"
          p1Style={selectedStyle}
          p2Style={p2Style}
          initialTab={selectedStyle}
          keybinds={keybinds}
          onClose={() => setMovelistOpen(false)}
        />
      )}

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
          comboHudMode={comboHudMode}
          onChangeComboHudMode={onChangeComboHudMode}
          initialTab="general"
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {recordsOpen && (
        <BattleRecordsModal
          stats={stats}
          onResetStats={onResetStats}
          onClose={() => setRecordsOpen(false)}
        />
      )}
    </div>
  );
}
