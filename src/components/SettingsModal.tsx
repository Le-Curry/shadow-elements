import {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  Gamepad2,
  Music,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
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
import {Flame} from 'lucide-react';
import {sound} from '../game/sound';
import {ComboHudMode} from '../game/types';
import {TouchUiPreference} from './TouchControls';

export type SettingsTabId = 'general' | KeybindProfileId;

interface SettingsModalProps {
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
  initialTab?: SettingsTabId;
  onClose: () => void;
}

const SETTINGS_TABS: Array<{
  id: SettingsTabId;
  label: string;
  subtitle: string;
}> = [
  {
    id: 'general',
    label: 'General & Audio',
    subtitle: 'Audio mixer, Combo HUD display & touch controls',
  },
  {
    id: 'single',
    label: '1P Keybinds',
    subtitle: 'Versus AI, Arcade Gauntlet, Endless Survival & Dojo Training',
  },
  {
    id: 'p1',
    label: '2P - Player 1',
    subtitle: 'Player 1 (Left Fighter) in Local 2-Player Mode',
  },
  {
    id: 'p2',
    label: '2P - Player 2',
    subtitle: 'Player 2 (Right Fighter) in Local 2-Player Mode',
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

export function SettingsModal({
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
  initialTab = 'general',
  onClose,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [listeningAction, setListeningAction] = useState<KeybindAction | null>(
    null,
  );

  const conflictsByProfile = useMemo(
    () => ({
      single: getProfileConflicts(keybinds, 'single'),
      p1: getProfileConflicts(keybinds, 'p1'),
      p2: getProfileConflicts(keybinds, 'p2'),
    }),
    [keybinds],
  );

  const isKeybindTab = activeTab !== 'general';
  const activeProfile: KeybindProfileId =
    activeTab === 'general' ? 'single' : activeTab;
  const activeConflicts = conflictsByProfile[activeProfile];
  const activeTabMeta =
    SETTINGS_TABS.find((t) => t.id === activeTab) ?? SETTINGS_TABS[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (listeningAction && activeTab !== 'general') {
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
        next[activeTab][listeningAction] = e.code;
        saveKeybinds(next);
        onUpdateKeybinds(next);
        setListeningAction(null);
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activeTab, keybinds, listeningAction, onClose, onUpdateKeybinds]);

  const handleSelectTab = (tab: SettingsTabId) => {
    setListeningAction(null);
    setActiveTab(tab);
  };

  const handleResetProfile = () => {
    if (activeTab === 'general') return;
    setListeningAction(null);
    const next = resetProfileKeybinds(keybinds, activeTab);
    onUpdateKeybinds(next);
  };

  const activeMap = keybinds[activeProfile];
  const activeTouchDetail =
    TOUCH_OPTIONS.find((opt) => opt.id === touchUiMode)?.detail ?? '';
  const activeComboHudDetail =
    COMBO_HUD_OPTIONS.find((opt) => opt.id === comboHudMode)?.detail ?? '';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={() => {
        if (listeningAction) {
          setListeningAction(null);
        } else {
          onClose();
        }
      }}
    >
      <div
        className="relative w-full max-w-2xl max-h-[92dvh] flex flex-col bg-[#120b0f]/97 border border-amber-200/25 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-400 via-orange-500 to-cyan-400" />

        {/* Header */}
        <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-3 border-b border-amber-100/12 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-amber-300/85">
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Shadow Elements</span>
            </div>
            <h2
              id="settings-modal-title"
              className="mt-0.5 font-display text-xl sm:text-2xl font-extrabold tracking-wider uppercase text-amber-50 text-balance"
            >
              Settings &amp; Controls
            </h2>
            <p className="mt-0.5 text-xs text-amber-100/65">
              {activeTabMeta.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-amber-100/80 bg-black/50 border border-amber-100/20 rounded-lg hover:text-amber-50 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Unified Tabs */}
        <div
          className="px-4 sm:px-6 py-2.5 border-b border-amber-100/10 flex items-center gap-2 overflow-x-auto touch-pan-x shrink-0 bg-black/30"
          role="tablist"
          aria-label="Settings Categories"
        >
          {SETTINGS_TABS.map((tab) => {
            const active = activeTab === tab.id;
            const hasConflict =
              tab.id !== 'general' && conflictsByProfile[tab.id].size > 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectTab(tab.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-2 ${
                  active
                    ? tab.id === 'p2'
                      ? 'bg-cyan-500/20 border-cyan-400/65 text-cyan-100 shadow-sm'
                      : 'bg-amber-500/20 border-amber-400/65 text-amber-100 shadow-sm'
                    : 'bg-black/45 border-amber-100/12 text-amber-100/70 hover:text-amber-50 hover:border-amber-200/30'
                }`}
              >
                <span>{tab.label}</span>
                {hasConflict && (
                  <AlertTriangle
                    className="w-3.5 h-3.5 text-amber-300 shrink-0"
                    aria-label="Key conflict detected"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto touch-pan-y overscroll-y-contain px-4 sm:px-6 py-4 space-y-4">
          {activeTab === 'general' ? (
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
                    type="button"
                    onClick={onToggleMute}
                    className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      muted
                        ? 'bg-rose-950/50 border-rose-400/45 text-rose-200 hover:bg-rose-900/60'
                        : 'bg-amber-500/15 border-amber-300/45 text-amber-100 hover:bg-amber-500/25'
                    }`}
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  >
                    {muted ? (
                      <VolumeX className="w-4 h-4 text-rose-300" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-amber-300" />
                    )}
                    <span>{muted ? 'Audio Muted' : 'Audio Active'}</span>
                  </button>
                </div>

                {/* SFX Volume Slider */}
                <div className="pt-3 border-t border-amber-100/10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="settings-sfx-volume"
                      className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-200/85"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                      <span>SFX Volume</span>
                    </label>
                    <span className="font-mono-tabular text-xs font-bold text-amber-200">
                      {muted ? 0 : Math.round(sfxVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="settings-sfx-volume"
                    type="range"
                    min={0}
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

                {/* Music Volume Slider */}
                <div className="pt-3 border-t border-amber-100/10">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="settings-music-volume"
                      className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-200/85"
                    >
                      <Music className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Music Volume</span>
                    </label>
                    <span className="font-mono-tabular text-xs font-bold text-cyan-200">
                      {muted ? 0 : Math.round(musicVolume * 100)}%
                    </span>
                  </div>
                  <input
                    id="settings-music-volume"
                    type="range"
                    min={0}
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
              </section>

              {/* On-Screen Touch Controls Section */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                      <Gamepad2 className="w-4 h-4 text-amber-300" />
                      <span>On-Screen Touch Controls</span>
                    </h3>
                    <p className="text-xs text-amber-100/65 mt-0.5">
                      {activeTouchDetail}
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

              {/* Arcade Combo HUD Section */}
              <section className="rounded-xl border border-amber-100/14 bg-black/40 p-4 sm:p-5 space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-wider uppercase text-amber-50">
                      <Flame className="w-4 h-4 text-orange-400" />
                      <span>Arcade Combo HUD</span>
                    </h3>
                    <p className="text-xs text-amber-100/65 mt-0.5">
                      {activeComboHudDetail}
                    </p>
                  </div>
                </div>

                <div
                  className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-black/55 border border-amber-100/12"
                  role="radiogroup"
                  aria-label="Arcade Combo HUD Display Mode"
                >
                  {COMBO_HUD_OPTIONS.map((opt) => {
                    const active = comboHudMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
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
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-amber-100/75">
                  Click any input button and press a physical key to rebind. Press Esc to cancel capture.
                </span>
                {activeConflicts.size > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-amber-400/50 bg-amber-950/60 text-amber-200 text-[11px] font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>
                      Duplicate or cross-player key conflict ({activeConflicts.size})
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
                      className="px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-amber-50">
                            {item.label}
                          </span>
                          {isConflict && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-400/55 bg-amber-500/15 text-amber-200 text-[10px] font-bold tracking-wide uppercase">
                              <AlertTriangle className="w-3 h-3 text-amber-300 shrink-0" />
                              <span>Key Conflict</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-amber-100/55 truncate">
                          {item.hint}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setListeningAction((prev) =>
                            prev === item.action ? null : item.action,
                          )
                        }
                        className={`min-w-[126px] min-h-[44px] px-3 py-1.5 rounded-lg border font-mono-tabular text-xs font-bold tracking-wider transition-all cursor-pointer whitespace-nowrap shrink-0 ${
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
                Block activates automatically by holding away from your rival, and
                Shadow-Step Dodge uses double-tap Left or Right based on your bound
                movement keys.
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-4 sm:px-6 py-3.5 border-t border-amber-100/12 bg-black/35 flex flex-wrap items-center gap-3 shrink-0 ${
            isKeybindTab ? 'justify-between' : 'justify-end'
          }`}
        >
          {isKeybindTab && (
            <button
              type="button"
              onClick={handleResetProfile}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-100/85 bg-white/5 border border-amber-100/15 rounded-lg hover:text-amber-50 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 py-2 text-xs font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 rounded-lg transition-all cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
