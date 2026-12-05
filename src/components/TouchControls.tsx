import {useEffect, useRef, useState, type MutableRefObject} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from 'lucide-react';
import {
  SIGNATURE_SKILL_SPECS,
  SKILL_COOLDOWN,
  THROW_COOLDOWN,
} from '../game/constants';
import {sound} from '../game/sound';
import {ElementStyle} from '../game/types';

export type TouchUiPreference = 'auto' | 'on' | 'off';

export const TOUCH_UI_STORAGE_KEY = 'shadow_elements_touch_ui_pref';

export function loadTouchUiPreference(): TouchUiPreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const val = window.localStorage.getItem(TOUCH_UI_STORAGE_KEY);
    if (val === 'auto' || val === 'on' || val === 'off') return val;
  } catch {
    // Ignore storage access errors
  }
  return 'auto';
}

export function saveTouchUiPreference(pref: TouchUiPreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOUCH_UI_STORAGE_KEY, pref);
  } catch {
    // Ignore storage write errors
  }
}

export interface TouchInputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  lightPressed: boolean;
  heavyPressed: boolean;
  kickPressed: boolean;
  grapplePressed: boolean;
  throwPressed: boolean;
  skillPressed: boolean;
  surgePressed: boolean;
  dodgeDir: -1 | 0 | 1;
}

type ActionButtonId =
  | 'light'
  | 'heavy'
  | 'kick'
  | 'grapple'
  | 'throw'
  | 'skill'
  | 'surge';

interface TouchControlsProps {
  inputRef: MutableRefObject<TouchInputState>;
  fighterStyle: ElementStyle;
  surgeReady: boolean;
  energyPct: number;
  throwCooldown: number;
  skillCooldown: number;
  disabled?: boolean;
}

interface DpadVisual {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  nubX: number;
  nubY: number;
}

const SURGE_ACCENTS: Record<
  ElementStyle,
  {
    readyClass: string;
    labelClass: string;
  }
> = {
  fire: {
    readyClass:
      'border-orange-400 bg-orange-500/35 text-orange-100 shadow-[0_0_22px_rgba(255,90,31,0.75)]',
    labelClass: 'text-orange-200',
  },
  earth: {
    readyClass:
      'border-amber-300 bg-amber-500/35 text-amber-50 shadow-[0_0_22px_rgba(245,158,11,0.75)]',
    labelClass: 'text-amber-100',
  },
  water: {
    readyClass:
      'border-cyan-300 bg-cyan-500/35 text-cyan-50 shadow-[0_0_22px_rgba(6,182,212,0.78)]',
    labelClass: 'text-cyan-100',
  },
  wind: {
    readyClass:
      'border-emerald-300 bg-emerald-500/35 text-emerald-50 shadow-[0_0_22px_rgba(52,211,153,0.78)]',
    labelClass: 'text-emerald-100',
  },
  lightning: {
    readyClass:
      'border-indigo-300 bg-indigo-500/35 text-indigo-50 shadow-[0_0_22px_rgba(99,102,241,0.8)]',
    labelClass: 'text-indigo-100',
  },
  ice: {
    readyClass:
      'border-sky-300 bg-sky-500/35 text-sky-50 shadow-[0_0_22px_rgba(56,189,248,0.8)]',
    labelClass: 'text-sky-100',
  },
  light: {
    readyClass:
      'border-yellow-200 bg-yellow-500/35 text-yellow-50 shadow-[0_0_22px_rgba(234,179,8,0.8)]',
    labelClass: 'text-yellow-100',
  },
  void: {
    readyClass:
      'border-fuchsia-300 bg-fuchsia-500/35 text-fuchsia-50 shadow-[0_0_22px_rgba(192,38,211,0.8)]',
    labelClass: 'text-fuchsia-100',
  },
};

const DOUBLE_TAP_MS = 280;

function compute8WayFromClient(
  clientX: number,
  clientY: number,
  rect: DOMRect,
): DpadVisual {
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const dx = clientX - cx;
  const dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  const maxOffset = rect.width * 0.27;
  const deadzone = rect.width * 0.11;

  if (dist < deadzone) {
    return {
      left: false,
      right: false,
      up: false,
      down: false,
      nubX: 0,
      nubY: 0,
    };
  }

  const clamped = Math.min(dist, maxOffset);
  const nubX = (dx / dist) * clamped;
  const nubY = (dy / dist) * clamped;

  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const right = Math.abs(deg) <= 67.5;
  const left = Math.abs(deg) >= 112.5;
  const down = deg >= 22.5 && deg <= 157.5;
  const up = deg <= -22.5 && deg >= -157.5;

  return {left, right, up, down, nubX, nubY};
}

function computeTouchMetrics() {
  if (typeof window === 'undefined') {
    return {dpad: 116, nub: 42, primary: 56, util: 48, gap: 8};
  }
  const vmin = Math.min(window.innerWidth, window.innerHeight);
  const dpad = Math.max(88, Math.min(138, Math.round(vmin * 0.27)));
  const nub = Math.max(32, Math.round(dpad * 0.36));
  const primary = Math.max(42, Math.min(66, Math.round(vmin * 0.13)));
  const util = Math.max(38, Math.min(58, Math.round(vmin * 0.112)));
  const gap = vmin < 400 ? 6 : vmin < 520 ? 8 : 10;
  return {dpad, nub, primary, util, gap};
}

export function TouchControls({
  inputRef,
  fighterStyle,
  surgeReady,
  energyPct,
  throwCooldown,
  skillCooldown,
  disabled = false,
}: TouchControlsProps) {
  const [metrics, setMetrics] = useState(computeTouchMetrics);

  useEffect(() => {
    const update = () => setMetrics(computeTouchMetrics());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  const dpadRef = useRef<HTMLDivElement | null>(null);
  const lightBtnRef = useRef<HTMLButtonElement | null>(null);
  const heavyBtnRef = useRef<HTMLButtonElement | null>(null);
  const kickBtnRef = useRef<HTMLButtonElement | null>(null);
  const grabBtnRef = useRef<HTMLButtonElement | null>(null);
  const throwBtnRef = useRef<HTMLButtonElement | null>(null);
  const skillBtnRef = useRef<HTMLButtonElement | null>(null);
  const surgeBtnRef = useRef<HTMLButtonElement | null>(null);

  const dpadTouchIdRef = useRef<number | null>(null);
  const dpadMouseActiveRef = useRef(false);
  const buttonTouchMapRef = useRef<Map<number, ActionButtonId>>(new Map());
  const mouseActiveButtonRef = useRef<ActionButtonId | null>(null);
  const lastTouchTimeRef = useRef(0);
  const lastDpadTapRef = useRef<{left: number; right: number}>({
    left: 0,
    right: 0,
  });

  const [dpadVisual, setDpadVisual] = useState<DpadVisual>({
    left: false,
    right: false,
    up: false,
    down: false,
    nubX: 0,
    nubY: 0,
  });
  const [pressedBtns, setPressedBtns] = useState<
    Record<ActionButtonId, boolean>
  >({
    light: false,
    heavy: false,
    kick: false,
    grapple: false,
    throw: false,
    skill: false,
    surge: false,
  });

  const syncPressedButtonsState = () => {
    const active: Record<ActionButtonId, boolean> = {
      light: false,
      heavy: false,
      kick: false,
      grapple: false,
      throw: false,
      skill: false,
      surge: false,
    };
    buttonTouchMapRef.current.forEach((btnId) => {
      active[btnId] = true;
    });
    if (mouseActiveButtonRef.current) {
      active[mouseActiveButtonRef.current] = true;
    }
    setPressedBtns((prev) => {
      if (
        prev.light === active.light &&
        prev.heavy === active.heavy &&
        prev.kick === active.kick &&
        prev.grapple === active.grapple &&
        prev.throw === active.throw &&
        prev.skill === active.skill &&
        prev.surge === active.surge
      ) {
        return prev;
      }
      return active;
    });
  };

  const applyDpadVector = (next: DpadVisual) => {
    inputRef.current.left = next.left;
    inputRef.current.right = next.right;
    inputRef.current.up = next.up;
    inputRef.current.down = next.down;
    setDpadVisual(next);
  };

  const resetDpad = () => {
    dpadTouchIdRef.current = null;
    dpadMouseActiveRef.current = false;
    applyDpadVector({
      left: false,
      right: false,
      up: false,
      down: false,
      nubX: 0,
      nubY: 0,
    });
  };

  const checkDpadDoubleTap = (vec: DpadVisual) => {
    const now = performance.now();
    if (vec.left && !vec.right) {
      if (now - lastDpadTapRef.current.left <= DOUBLE_TAP_MS) {
        inputRef.current.dodgeDir = -1;
        lastDpadTapRef.current.left = 0;
      } else {
        lastDpadTapRef.current.left = now;
      }
    } else if (vec.right && !vec.left) {
      if (now - lastDpadTapRef.current.right <= DOUBLE_TAP_MS) {
        inputRef.current.dodgeDir = 1;
        lastDpadTapRef.current.right = 0;
      } else {
        lastDpadTapRef.current.right = now;
      }
    }
  };

  const triggerActionButton = (btnId: ActionButtonId) => {
    if (btnId === 'light') inputRef.current.lightPressed = true;
    else if (btnId === 'heavy') inputRef.current.heavyPressed = true;
    else if (btnId === 'kick') inputRef.current.kickPressed = true;
    else if (btnId === 'grapple') inputRef.current.grapplePressed = true;
    else if (btnId === 'throw') inputRef.current.throwPressed = true;
    else if (btnId === 'skill') inputRef.current.skillPressed = true;
    else if (btnId === 'surge') inputRef.current.surgePressed = true;
  };

  useEffect(() => {
    if (disabled) {
      resetDpad();
      buttonTouchMapRef.current.clear();
      mouseActiveButtonRef.current = null;
      syncPressedButtonsState();
    }
  }, [disabled]);

  // Multi-touch DOM listeners with { passive: false } so iOS/Android never scroll or delay
  useEffect(() => {
    const dpadEl = dpadRef.current;
    const btnEntries: Array<[HTMLButtonElement | null, ActionButtonId]> = [
      [lightBtnRef.current, 'light'],
      [heavyBtnRef.current, 'heavy'],
      [kickBtnRef.current, 'kick'],
      [grabBtnRef.current, 'grapple'],
      [throwBtnRef.current, 'throw'],
      [skillBtnRef.current, 'skill'],
      [surgeBtnRef.current, 'surge'],
    ];

    const onDpadTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      lastTouchTimeRef.current = Date.now();
      sound.unlock();
      if (disabled || !dpadEl) return;

      const touch = e.changedTouches[0];
      if (!touch) return;
      dpadTouchIdRef.current = touch.identifier;
      const vec = compute8WayFromClient(
        touch.clientX,
        touch.clientY,
        dpadEl.getBoundingClientRect(),
      );
      applyDpadVector(vec);
      checkDpadDoubleTap(vec);
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      if (dpadTouchIdRef.current === null || !dpadEl) return;
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (t.identifier === dpadTouchIdRef.current) {
          e.preventDefault();
          const vec = compute8WayFromClient(
            t.clientX,
            t.clientY,
            dpadEl.getBoundingClientRect(),
          );
          applyDpadVector(vec);
          return;
        }
      }
    };

    const onWindowTouchEndOrCancel = (e: TouchEvent) => {
      let buttonsChanged = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const id = e.changedTouches[i].identifier;
        if (id === dpadTouchIdRef.current) {
          resetDpad();
        }
        if (buttonTouchMapRef.current.delete(id)) {
          buttonsChanged = true;
        }
      }

      // Defensive sweep against any lost touch identifiers
      const activeIds = new Set<number>();
      for (let i = 0; i < e.touches.length; i++) {
        activeIds.add(e.touches[i].identifier);
      }
      if (
        dpadTouchIdRef.current !== null &&
        !activeIds.has(dpadTouchIdRef.current)
      ) {
        resetDpad();
      }
      buttonTouchMapRef.current.forEach((_, id) => {
        if (!activeIds.has(id)) {
          buttonTouchMapRef.current.delete(id);
          buttonsChanged = true;
        }
      });

      if (buttonsChanged) {
        syncPressedButtonsState();
      }
    };

    const buttonHandlers = btnEntries.map(([el, btnId]) => {
      const handler = (e: TouchEvent) => {
        e.preventDefault();
        lastTouchTimeRef.current = Date.now();
        sound.unlock();
        if (disabled) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          buttonTouchMapRef.current.set(t.identifier, btnId);
        }
        triggerActionButton(btnId);
        syncPressedButtonsState();
      };
      el?.addEventListener('touchstart', handler, {passive: false});
      return {el, handler};
    });

    const onWindowBlur = () => {
      resetDpad();
      buttonTouchMapRef.current.clear();
      mouseActiveButtonRef.current = null;
      syncPressedButtonsState();
    };

    dpadEl?.addEventListener('touchstart', onDpadTouchStart, {passive: false});
    window.addEventListener('touchmove', onWindowTouchMove, {passive: false});
    window.addEventListener('touchend', onWindowTouchEndOrCancel, {
      passive: false,
    });
    window.addEventListener('touchcancel', onWindowTouchEndOrCancel, {
      passive: false,
    });
    window.addEventListener('blur', onWindowBlur);

    return () => {
      dpadEl?.removeEventListener('touchstart', onDpadTouchStart);
      buttonHandlers.forEach(({el, handler}) => {
        el?.removeEventListener('touchstart', handler);
      });
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEndOrCancel);
      window.removeEventListener('touchcancel', onWindowTouchEndOrCancel);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [disabled]);

  // Desktop mouse fallback so desktop users can test Touch UI when toggled ON
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dpadMouseActiveRef.current || !dpadRef.current) return;
      const vec = compute8WayFromClient(
        e.clientX,
        e.clientY,
        dpadRef.current.getBoundingClientRect(),
      );
      applyDpadVector(vec);
    };

    const onMouseUp = () => {
      if (dpadMouseActiveRef.current) {
        resetDpad();
      }
      if (mouseActiveButtonRef.current !== null) {
        mouseActiveButtonRef.current = null;
        syncPressedButtonsState();
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const handleDpadMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - lastTouchTimeRef.current < 600 || disabled) return;
    e.preventDefault();
    sound.unlock();
    dpadMouseActiveRef.current = true;
    const vec = compute8WayFromClient(
      e.clientX,
      e.clientY,
      e.currentTarget.getBoundingClientRect(),
    );
    applyDpadVector(vec);
    checkDpadDoubleTap(vec);
  };

  const handleButtonMouseDown =
    (btnId: ActionButtonId) => (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.blur();
      if (Date.now() - lastTouchTimeRef.current < 600 || disabled) return;
      e.preventDefault();
      sound.unlock();
      mouseActiveButtonRef.current = btnId;
      triggerActionButton(btnId);
      syncPressedButtonsState();
    };

  const surgeTheme = SURGE_ACCENTS[fighterStyle];

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-3 pb-3 sm:px-6 sm:pb-5 select-none touch-none ${
        disabled ? 'opacity-30' : 'opacity-100'
      }`}
      style={{
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      {/* Left Thumb Zone: 8-Way Virtual D-Pad */}
      <div className="pointer-events-auto touch-none select-none flex flex-col items-center gap-1">
        <div
          ref={dpadRef}
          onMouseDown={handleDpadMouseDown}
          role="application" aria-label="8-way movement pad"
          style={{width: metrics.dpad, height: metrics.dpad}}
          className="relative rounded-full bg-[#0e1118]/86 border border-amber-200/25 shadow-[0_8px_28px_rgba(0,0,0,0.65)] flex items-center justify-center touch-none select-none cursor-pointer"
        >
          {/* Crosshair guide lines */}
          <span className="pointer-events-none absolute inset-x-5 h-px bg-amber-200/12" />
          <span className="pointer-events-none absolute inset-y-5 w-px bg-amber-200/12" />
          <span className="pointer-events-none absolute inset-4 rounded-full border border-amber-100/10" />

          {/* Diagonal markers */}
          <span
            className={`pointer-events-none absolute top-4 left-4 w-1.5 h-1.5 rotate-45 transition-colors ${
              dpadVisual.up && dpadVisual.left
                ? 'bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                : 'bg-amber-100/20'
            }`}
          />
          <span
            className={`pointer-events-none absolute top-4 right-4 w-1.5 h-1.5 rotate-45 transition-colors ${
              dpadVisual.up && dpadVisual.right
                ? 'bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                : 'bg-amber-100/20'
            }`}
          />
          <span
            className={`pointer-events-none absolute bottom-4 left-4 w-1.5 h-1.5 rotate-45 transition-colors ${
              dpadVisual.down && dpadVisual.left
                ? 'bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                : 'bg-amber-100/20'
            }`}
          />
          <span
            className={`pointer-events-none absolute bottom-4 right-4 w-1.5 h-1.5 rotate-45 transition-colors ${
              dpadVisual.down && dpadVisual.right
                ? 'bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                : 'bg-amber-100/20'
            }`}
          />

          {/* Cardinal directional icons */}
          <ChevronUp
            className={`pointer-events-none absolute top-1.5 w-4 h-4 transition-all ${
              dpadVisual.up
                ? 'text-amber-300 scale-125'
                : 'text-amber-100/45'
            }`}
          />
          <ChevronDown
            className={`pointer-events-none absolute bottom-1.5 w-4 h-4 transition-all ${
              dpadVisual.down
                ? 'text-amber-300 scale-125'
                : 'text-amber-100/45'
            }`}
          />
          <ChevronLeft
            className={`pointer-events-none absolute left-1.5 w-4 h-4 transition-all ${
              dpadVisual.left
                ? 'text-amber-300 scale-125'
                : 'text-amber-100/45'
            }`}
          />
          <ChevronRight
            className={`pointer-events-none absolute right-1.5 w-4 h-4 transition-all ${
              dpadVisual.right
                ? 'text-amber-300 scale-125'
                : 'text-amber-100/45'
            }`}
          />

          {/* Responsive Thumb Nub */}
          <div
            className={`pointer-events-none rounded-full border transition-colors duration-75 flex items-center justify-center ${
              dpadVisual.left ||
              dpadVisual.right ||
              dpadVisual.up ||
              dpadVisual.down
                ? 'bg-amber-400/30 border-amber-300/80 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                : 'bg-black/65 border-amber-200/30'
            }`}
            style={{
              width: metrics.nub,
              height: metrics.nub,
              transform: `translate3d(${dpadVisual.nubX}px, ${dpadVisual.nubY}px, 0)`,
            }}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-amber-200/70" />
          </div>
        </div>
        <span className="text-touch-sub font-medium tracking-wide text-amber-100/55 whitespace-nowrap">
          Away Block · 2× Dodge
        </span>
      </div>

      {/* Right Thumb Zone: Ergonomic 7-Button Martial Arts Cluster */}
      <div
        className="pointer-events-auto touch-none select-none flex items-end"
        style={{gap: metrics.gap}}
      >
        {/* Tactical Utility Column: Signature Skill (Top), Throwing Weapon (Middle), Close Grab (Bottom) */}
        <div
          className="flex flex-col items-center"
          style={{gap: Math.max(5, metrics.gap - 2)}}
        >
          {(() => {
            const skillReady = skillCooldown <= 0;
            const skillAccent = SIGNATURE_SKILL_SPECS[fighterStyle].accent;
            const radius = 21;
            const circumference = 2 * Math.PI * radius;
            const progress = skillReady
              ? 1
              : Math.max(
                  0,
                  Math.min(1, (SKILL_COOLDOWN - skillCooldown) / SKILL_COOLDOWN),
                );
            const dashOffset = circumference * (1 - progress);
            return (
              <button
                ref={skillBtnRef}
                type="button" onMouseDown={handleButtonMouseDown('skill')}
                style={{width: metrics.util, height: metrics.util}}
                aria-label="Signature Skill" className={`relative overflow-hidden rounded-full border flex flex-col items-center justify-center gap-0.5 transition-transform duration-75 touch-none select-none cursor-pointer ${
                  skillReady
                    ? pressedBtns.skill
                      ? 'scale-[0.92] border-amber-200 bg-amber-500/40 text-amber-50 shadow-[0_0_20px_rgba(251,191,36,0.75)]'
                      : 'border-amber-300/50 bg-[#0d080b]/70 text-amber-100 hover:border-amber-300/80'
                    : 'border-amber-100/18 bg-[#0d080b]/55 text-amber-100/55'
                }`}
              >
                <svg
                  viewBox="0 0 48 48" aria-hidden="true" className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
                >
                  <circle
                    cx="24" cy="24" r={radius}
                    fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="2.5"
                  />
                  <circle
                    cx="24" cy="24" r={radius}
                    fill="none" stroke={skillAccent}
                    strokeWidth="2.5" strokeLinecap="round" strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    strokeOpacity={skillReady ? 0.92 : 0.72}
                  />
                </svg>
                <span className="relative font-display text-touch-secondary font-extrabold tracking-wide whitespace-nowrap text-center">
                  SKILL
                </span>
                {!skillReady && (
                  <span className="relative font-mono-tabular text-touch-sub font-semibold text-amber-200/85 whitespace-nowrap">
                    {skillCooldown.toFixed(1)}s
                  </span>
                )}
              </button>
            );
          })()}

          {(() => {
            const throwReady = throwCooldown <= 0;
            const fillPct = throwReady
              ? 100
              : Math.max(
                  0,
                  Math.min(
                    100,
                    ((THROW_COOLDOWN - throwCooldown) / THROW_COOLDOWN) * 100,
                  ),
                );
            return (
              <button
                ref={throwBtnRef}
                type="button" onMouseDown={handleButtonMouseDown('throw')}
                style={{width: metrics.util, height: metrics.util}}
                aria-label="Throw tactical weapon" className={`relative overflow-hidden rounded-full border flex flex-col items-center justify-center gap-0.5 transition-transform duration-75 touch-none select-none cursor-pointer ${
                  throwReady
                    ? pressedBtns.throw
                      ? 'scale-[0.92] border-cyan-200 bg-cyan-500/45 text-cyan-50 shadow-[0_0_20px_rgba(34,211,238,0.7)]'
                      : 'border-cyan-300/45 bg-[#0d080b]/68 text-cyan-100 hover:border-cyan-300/75'
                    : 'border-amber-100/18 bg-[#0d080b]/55 text-amber-100/50'
                }`}
              >
                {!throwReady && (
                  <span
                    className="pointer-events-none absolute inset-x-0 bottom-0 bg-cyan-500/20 transition-[height] duration-75" style={{height: `${fillPct}%`}}
                  />
                )}
                <span className="relative font-display text-touch-secondary font-extrabold tracking-tight whitespace-nowrap text-center">
                  WEAPON
                </span>
                {!throwReady && (
                  <span className="relative font-mono-tabular text-touch-sub font-semibold text-cyan-200/80 whitespace-nowrap">
                    {throwCooldown.toFixed(1)}s
                  </span>
                )}
              </button>
            );
          })()}

          <button
            ref={grabBtnRef}
            type="button" onMouseDown={handleButtonMouseDown('grapple')}
            style={{width: metrics.util, height: metrics.util}}
            aria-label="Close-range throw or grapple" className={`rounded-full border flex flex-col items-center justify-center transition-transform duration-75 touch-none select-none cursor-pointer ${
              pressedBtns.grapple
                ? 'scale-[0.92] border-fuchsia-300 bg-fuchsia-500/40 text-fuchsia-50 shadow-[0_0_20px_rgba(217,70,239,0.7)]'
                : 'border-fuchsia-300/40 bg-[#0d080b]/68 text-fuchsia-100 hover:border-fuchsia-300/75'
            }`}
          >
            <span className="font-display text-touch-secondary font-extrabold tracking-wide whitespace-nowrap text-center">
              THROW
            </span>
          </button>
        </div>

        <div
          className="grid grid-cols-2 items-center"
          style={{gap: metrics.gap}}
        >
          {/* Top Row: KICK + SURGE */}
          <button
            ref={kickBtnRef}
            type="button" onMouseDown={handleButtonMouseDown('kick')}
            style={{width: metrics.primary, height: metrics.primary}}
            aria-label="Kick attack" className={`rounded-full border flex flex-col items-center justify-center transition-transform duration-75 touch-none select-none cursor-pointer ${
              pressedBtns.kick
                ? 'scale-[0.92] border-rose-300 bg-rose-500/40 text-rose-50 shadow-[0_0_20px_rgba(244,63,94,0.65)]'
                : 'border-amber-200/25 bg-[#0d080b]/62 text-amber-100/90 hover:border-rose-300/50'
            }`}
          >
            <span className="font-display text-touch-primary font-extrabold tracking-wide whitespace-nowrap text-center">
              KICK
            </span>
          </button>

          <button
            ref={surgeBtnRef}
            type="button" onMouseDown={handleButtonMouseDown('surge')}
            style={{width: metrics.primary, height: metrics.primary}}
            aria-label="Elemental Surge" className={`rounded-full border flex flex-col items-center justify-center gap-0.5 transition-transform duration-75 touch-none select-none cursor-pointer ${
              surgeReady
                ? `${surgeTheme.readyClass} ${pressedBtns.surge ? 'scale-[0.92]' : 'animate-pulse'}`
                : pressedBtns.surge
                  ? 'scale-[0.92] border-amber-200/35 bg-black/75 text-amber-100/65'
                  : 'border-amber-200/15 bg-[#0d080b]/50 text-amber-100/45 opacity-60'
            }`}
          >
            <span
              className={`font-display text-touch-secondary font-extrabold tracking-wide whitespace-nowrap text-center ${
                surgeReady ? surgeTheme.labelClass : ''
              }`}
            >
              SURGE
            </span>
            {!surgeReady && (
              <span className="font-mono-tabular text-touch-sub text-amber-100/60 whitespace-nowrap">
                {Math.floor(energyPct)}%
              </span>
            )}
          </button>

          {/* Bottom Row: LIGHT + HEAVY */}
          <button
            ref={lightBtnRef}
            type="button" onMouseDown={handleButtonMouseDown('light')}
            style={{width: metrics.primary, height: metrics.primary}}
            aria-label="Light attack" className={`rounded-full border flex flex-col items-center justify-center transition-transform duration-75 touch-none select-none cursor-pointer ${
              pressedBtns.light
                ? 'scale-[0.92] border-amber-300 bg-amber-400/40 text-amber-50 shadow-[0_0_20px_rgba(251,191,36,0.68)]'
                : 'border-amber-300/30 bg-[#0d080b]/65 text-amber-100 hover:border-amber-300/60'
            }`}
          >
            <span className="font-display text-touch-primary font-extrabold tracking-wide whitespace-nowrap text-center">
              LIGHT
            </span>
          </button>

          <button
            ref={heavyBtnRef}
            type="button" onMouseDown={handleButtonMouseDown('heavy')}
            style={{width: metrics.primary, height: metrics.primary}}
            aria-label="Heavy attack" className={`rounded-full border flex flex-col items-center justify-center transition-transform duration-75 touch-none select-none cursor-pointer ${
              pressedBtns.heavy
                ? 'scale-[0.92] border-orange-300 bg-orange-500/45 text-orange-50 shadow-[0_0_20px_rgba(249,115,22,0.7)]'
                : 'border-orange-300/30 bg-[#0d080b]/65 text-orange-100 hover:border-orange-300/60'
            }`}
          >
            <span className="font-display text-touch-primary font-extrabold tracking-wide whitespace-nowrap text-center">
              HEAVY
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
