import {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Keyboard, RotateCcw, X} from 'lucide-react';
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
import {MatchMode} from '../game/types';

interface KeybindModalProps {
  keybinds: KeybindConfig;
  onUpdateKeybinds: (next: KeybindConfig) => void;
  mode?: MatchMode;
  onClose: () => void;
}

const PROFILE_TABS: Array<{
  id: KeybindProfileId;
  label: string;
  subtitle: string;
}> = [
  {
    id: 'single',
    label: 'Single-Player (1P)',
    subtitle: 'Versus AI, Arcade Gauntlet, Endless Survival & Dojo Training',
  },
  {
    id: 'p1',
    label: 'Local 2P — Player 1',
    subtitle: 'Player 1 (Left Fighter) in Local 2-Player Mode',
  },
  {
    id: 'p2',
    label: 'Local 2P — Player 2',
    subtitle: 'Player 2 (Right Fighter) in Local 2-Player Mode',
  },
];

const IGNORED_OS_CODES = new Set([
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'ContextMenu',
]);

export function KeybindModal({
  keybinds,
  onUpdateKeybinds,
  mode = 'versus',
  onClose,
}: KeybindModalProps) {
  const [activeProfile, setActiveProfile] = useState<KeybindProfileId>(
    mode === 'local_pvp' ? 'p1' : 'single',
  );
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

  const activeConflicts = conflictsByProfile[activeProfile];
  const activeProfileMeta =
    PROFILE_TABS.find((t) => t.id === activeProfile) ?? PROFILE_TABS[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (listeningAction) {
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
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activeProfile, keybinds, listeningAction, onClose, onUpdateKeybinds]);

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

  return (
    <div
      className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="keybind-modal-title"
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
        <span className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-amber-400 via-orange-500 to-cyan-400" />

        {/* Header */}
        <div className="px-4 sm:px-6 pt-4 sm:pt-5 pb-3 border-b border-amber-100/12 flex items-start justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-amber-300/85">
              <Keyboard className="w-3.5 h-3.5" />
              <span>Shadow Elements</span>
            </div>
            <h2
              id="keybind-modal-title"
              className="mt-0.5 font-display text-xl sm:text-2xl font-extrabold tracking-wider uppercase text-amber-50 text-balance"
            >
              Controls &amp; Keybinds
            </h2>
            <p className="mt-0.5 text-xs text-amber-100/65">
              Click any input button and press a physical key to rebind. Press Esc to cancel capture.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-amber-100/80 bg-black/50 border border-amber-100/20 rounded-lg hover:text-amber-50 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Close keybind settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Tabs */}
        <div
          className="px-4 sm:px-6 py-2.5 border-b border-amber-100/10 flex items-center gap-2 overflow-x-auto touch-pan-x shrink-0 bg-black/30"
          role="tablist"
          aria-label="Control Profiles"
        >
          {PROFILE_TABS.map((tab) => {
            const active = activeProfile === tab.id;
            const hasConflict = conflictsByProfile[tab.id].size > 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectProfile(tab.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-2 ${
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

        {/* Scrollable Rebind List */}
        <div className="flex-1 overflow-y-auto touch-pan-y overscroll-y-contain px-4 sm:px-6 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-amber-100/75">{activeProfileMeta.subtitle}</span>
            {activeConflicts.size > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-amber-400/50 bg-amber-950/60 text-amber-200 text-[11px] font-semibold">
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
                    className={`min-w-[126px] min-h-[40px] px-3 py-1.5 rounded-lg border font-mono-tabular text-xs font-bold tracking-wider transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      isListening
                        ? 'border-amber-300 bg-amber-400/25 text-amber-100 shadow-[0_0_18px_rgba(251,191,36,0.45)] animate-pulse'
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
            Block automatically activates by holding away from your rival, and
            Shadow-Step Dodge automatically uses double-tap Left or Right based
            on your bound movement keys.
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-amber-100/12 bg-black/35 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleResetProfile}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-100/85 bg-white/5 border border-amber-100/15 rounded-lg hover:text-amber-50 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 text-xs font-bold text-[#0b0709] bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 rounded-lg transition-all cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
