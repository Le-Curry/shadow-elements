import {useEffect, useRef, useState, type MutableRefObject} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from 'lucide-react';
import {DODGE_COOLDOWN, FIGHTER_SPECS} from '../game/constants';
import {ASSIST_COOLDOWN} from '../game/resonance';
import {getFighterComboSkill, SKILL_SLOT_COOLDOWNS} from '../game/skills';
import {sound} from '../game/sound';
import {ElementStyle, PlayableElementStyle, SkillSlot} from '../game/types';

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

export type TouchSpacing = 'compact' | 'standard' | 'wide';

export interface TouchLayoutConfig {
  /** 0.80 to 1.25 */
  scale: number;
  /** 0.35 to 1.00 */
  opacity: number;
  spacing: TouchSpacing;
}

export const TOUCH_LAYOUT_STORAGE_KEY = 'shadow_elements_touch_layout_v1';

export const DEFAULT_TOUCH_LAYOUT: TouchLayoutConfig = {
  scale: 1,
  opacity: 0.92,
  spacing: 'standard',
};

export function clampTouchLayout(raw: Partial<TouchLayoutConfig>): TouchLayoutConfig {
  const scaleNum = typeof raw.scale === 'number' && Number.isFinite(raw.scale) ? raw.scale : 1;
  const opacityNum =
    typeof raw.opacity === 'number' && Number.isFinite(raw.opacity) ? raw.opacity : 0.92;
  const spacing: TouchSpacing =
    raw.spacing === 'compact' || raw.spacing === 'wide' || raw.spacing === 'standard'
      ? raw.spacing
      : 'standard';
  return {
    scale: Math.round(Math.max(0.8, Math.min(1.25, scaleNum)) * 100) / 100,
    opacity: Math.round(Math.max(0.35, Math.min(1, opacityNum)) * 100) / 100,
    spacing,
  };
}

export function loadTouchLayoutConfig(): TouchLayoutConfig {
  if (typeof window === 'undefined') return DEFAULT_TOUCH_LAYOUT;
  try {
    const raw = window.localStorage.getItem(TOUCH_LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_TOUCH_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<TouchLayoutConfig>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_TOUCH_LAYOUT;
    return clampTouchLayout(parsed);
  } catch {
    return DEFAULT_TOUCH_LAYOUT;
  }
}

export function saveTouchLayoutConfig(cfg: TouchLayoutConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      TOUCH_LAYOUT_STORAGE_KEY,
      JSON.stringify(clampTouchLayout(cfg)),
    );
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
  skill1Pressed: boolean;
  skill2Pressed: boolean;
  skill3Pressed: boolean;
  surgePressed: boolean;
  assistPressed?: boolean;
  dashDir: -1 | 0 | 1;
  dodgePressed?: boolean;
}

type ActionButtonId =
  | 'light'
  | 'heavy'
  | 'kick'
  | 'grapple'
  | 'dodge'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'surge'
  | 'assist';

interface TouchControlsProps {
  inputRef: MutableRefObject<TouchInputState>;
  fighterStyle: ElementStyle;
  surgeReady: boolean;
  energyPct: number;
  skillCooldowns: [number, number, number];
  dodgeCooldown?: number;
  assistAvailable?: boolean;
  assistCooldown?: number;
  assistStyle?: PlayableElementStyle | null;
  disabled?: boolean;
  layout?: TouchLayoutConfig;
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
  wood: {
    readyClass:
      'border-green-300 bg-green-500/35 text-green-50 shadow-[0_0_22px_rgba(34,197,94,0.8)]',
    labelClass: 'text-green-100',
  },
  metal: {
    readyClass:
      'border-slate-200 bg-slate-400/35 text-slate-50 shadow-[0_0_22px_rgba(203,213,225,0.78)]',
    labelClass: 'text-slate-100',
  },
  magma: {
    readyClass:
      'border-red-300 bg-red-500/35 text-red-50 shadow-[0_0_22px_rgba(239,68,68,0.82)]',
    labelClass: 'text-orange-100',
  },
  venom: {
    readyClass:
      'border-purple-300 bg-purple-500/35 text-purple-50 shadow-[0_0_22px_rgba(168,85,247,0.82)]',
    labelClass: 'text-lime-100',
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
  skillCooldowns,
  dodgeCooldown = 0,
  assistAvailable = false,
  assistCooldown = 0,
  assistStyle = null,
  disabled = false,
  layout = DEFAULT_TOUCH_LAYOUT,
}: TouchControlsProps) {
  const [baseMetrics, setBaseMetrics] = useState(computeTouchMetrics);

  useEffect(() => {
    const update = () => setBaseMetrics(computeTouchMetrics());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  const scale = Math.max(0.8, Math.min(1.25, layout.scale));
  const spacingGapMult =
    layout.spacing === 'compact' ? 0.65 : layout.spacing === 'wide' ? 1.55 : 1;
  const edgePadRem =
    layout.spacing === 'compact'
      ? '0.45rem'
      : layout.spacing === 'wide'
        ? '1.35rem'
        : '0.75rem';
  const metrics = {
    dpad: Math.round(baseMetrics.dpad * scale),
    nub: Math.round(baseMetrics.nub * scale),
    primary: Math.round(baseMetrics.primary * scale),
    util: Math.round(baseMetrics.util * scale),
    gap: Math.max(4, Math.round(baseMetrics.gap * spacingGapMult)),
  };

  const dpadRef = useRef<HTMLDivElement | null>(null);
  const lightBtnRef = useRef<HTMLButtonElement | null>(null);
  const heavyBtnRef = useRef<HTMLButtonElement | null>(null);
  const kickBtnRef = useRef<HTMLButtonElement | null>(null);
  const grabBtnRef = useRef<HTMLButtonElement | null>(null);
  const dodgeBtnRef = useRef<HTMLButtonElement | null>(null);
  const skill1BtnRef = useRef<HTMLButtonElement | null>(null);
  const skill2BtnRef = useRef<HTMLButtonElement | null>(null);
  const skill3BtnRef = useRef<HTMLButtonElement | null>(null);
  const surgeBtnRef = useRef<HTMLButtonElement | null>(null);
  const assistBtnRef = useRef<HTMLButtonElement | null>(null);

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
    dodge: false,
    skill1: false,
    skill2: false,
    skill3: false,
    surge: false,
    assist: false,
  });

  const syncPressedButtonsState = () => {
    const active: Record<ActionButtonId, boolean> = {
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
        prev.dodge === active.dodge &&
        prev.skill1 === active.skill1 &&
        prev.skill2 === active.skill2 &&
        prev.skill3 === active.skill3 &&
        prev.surge === active.surge &&
        prev.assist === active.assist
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
        inputRef.current.dashDir = -1;
        lastDpadTapRef.current.left = 0;
      } else {
        lastDpadTapRef.current.left = now;
      }
    } else if (vec.right && !vec.left) {
      if (now - lastDpadTapRef.current.right <= DOUBLE_TAP_MS) {
        inputRef.current.dashDir = 1;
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
    else if (btnId === 'dodge') inputRef.current.dodgePressed = true;
    else if (btnId === 'skill1') inputRef.current.skill1Pressed = true;
    else if (btnId === 'skill2') inputRef.current.skill2Pressed = true;
    else if (btnId === 'skill3') inputRef.current.skill3Pressed = true;
    else if (btnId === 'surge') inputRef.current.surgePressed = true;
    else if (btnId === 'assist') inputRef.current.assistPressed = true;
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
      [dodgeBtnRef.current, 'dodge'],
      [skill1BtnRef.current, 'skill1'],
      [skill2BtnRef.current, 'skill2'],
      [skill3BtnRef.current, 'skill3'],
      [surgeBtnRef.current, 'surge'],
      [assistBtnRef.current, 'assist'],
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
      lastDpadTapRef.current = {left: 0, right: 0};
      buttonTouchMapRef.current.clear();
      mouseActiveButtonRef.current = null;
      syncPressedButtonsState();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        onWindowBlur();
      }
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
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      dpadEl?.removeEventListener('touchstart', onDpadTouchStart);
      buttonHandlers.forEach(({el, handler}) => {
        el?.removeEventListener('touchstart', handler);
      });
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEndOrCancel);
      window.removeEventListener('touchcancel', onWindowTouchEndOrCancel);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [disabled, assistAvailable]);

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

  const controlOpacity = disabled
    ? 0.28
    : Math.max(0.35, Math.min(1, layout.opacity));

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between select-none touch-none transition-opacity duration-150"
      style={{
        opacity: controlOpacity,
        paddingBottom: `max(${edgePadRem}, env(safe-area-inset-bottom))`,
        paddingLeft: `max(${edgePadRem}, env(safe-area-inset-left))`,
        paddingRight: `max(${edgePadRem}, env(safe-area-inset-right))`,
      }}
    >
      {/* Left Thumb Zone: Translucent Circular Analog Pad with Amber Thumb Puck */}
      <div className="pointer-events-auto touch-none select-none flex flex-col items-center gap-1">
        <div
          ref={dpadRef}
          onMouseDown={handleDpadMouseDown}
          role="application"
          aria-label="8-way movement pad"
          style={{width: metrics.dpad, height: metrics.dpad}}
          className="relative rounded-full bg-[#0e1d24]/56 border-2 border-[#05080a]/85 shadow-[0_6px_22px_rgba(0,0,0,0.48)] flex items-center justify-center touch-none select-none cursor-pointer"
        >
          {/* Subtle inner guide ring & dark center socket */}
          <span className="pointer-events-none absolute inset-1.5 rounded-full border border-white/12" />
          <span
            className="pointer-events-none absolute rounded-full bg-[#060c10]/55"
            style={{width: metrics.nub * 0.88, height: metrics.nub * 0.88}}
          />

          {/* 4 Diagonal triangular pips */}
          <span
            className={`pointer-events-none absolute top-[17%] left-[17%] w-2 h-2 -rotate-45 transition-colors ${
              dpadVisual.up && dpadVisual.left ? 'text-amber-300' : 'text-[#05090c]/75'
            }`}
          >
            <svg viewBox="0 0 10 10" className="w-full h-full fill-current">
              <polygon points="5,1 9,8 1,8" />
            </svg>
          </span>
          <span
            className={`pointer-events-none absolute top-[17%] right-[17%] w-2 h-2 rotate-45 transition-colors ${
              dpadVisual.up && dpadVisual.right ? 'text-amber-300' : 'text-[#05090c]/75'
            }`}
          >
            <svg viewBox="0 0 10 10" className="w-full h-full fill-current">
              <polygon points="5,1 9,8 1,8" />
            </svg>
          </span>
          <span
            className={`pointer-events-none absolute bottom-[17%] left-[17%] w-2 h-2 -rotate-[135deg] transition-colors ${
              dpadVisual.down && dpadVisual.left ? 'text-amber-300' : 'text-[#05090c]/75'
            }`}
          >
            <svg viewBox="0 0 10 10" className="w-full h-full fill-current">
              <polygon points="5,1 9,8 1,8" />
            </svg>
          </span>
          <span
            className={`pointer-events-none absolute bottom-[17%] right-[17%] w-2 h-2 rotate-[135deg] transition-colors ${
              dpadVisual.down && dpadVisual.right ? 'text-amber-300' : 'text-[#05090c]/75'
            }`}
          >
            <svg viewBox="0 0 10 10" className="w-full h-full fill-current">
              <polygon points="5,1 9,8 1,8" />
            </svg>
          </span>

          {/* 4 Cardinal directional chevron icons */}
          <ChevronUp
            className={`pointer-events-none absolute top-1.5 w-4 h-4 transition-all ${
              dpadVisual.up
                ? 'text-amber-300 scale-125'
                : 'text-[#05090c]/85'
            }`}
            strokeWidth={3}
          />
          <ChevronDown
            className={`pointer-events-none absolute bottom-1.5 w-4 h-4 transition-all ${
              dpadVisual.down
                ? 'text-amber-300 scale-125'
                : 'text-[#05090c]/85'
            }`}
            strokeWidth={3}
          />
          <ChevronLeft
            className={`pointer-events-none absolute left-1.5 w-4 h-4 transition-all ${
              dpadVisual.left
                ? 'text-amber-300 scale-125'
                : 'text-[#05090c]/85'
            }`}
            strokeWidth={3}
          />
          <ChevronRight
            className={`pointer-events-none absolute right-1.5 w-4 h-4 transition-all ${
              dpadVisual.right
                ? 'text-amber-300 scale-125'
                : 'text-[#05090c]/85'
            }`}
            strokeWidth={3}
          />

          {/* Warm Amber Radial Analog Thumb Puck */}
          <div
            className={`pointer-events-none rounded-full border-2 flex items-center justify-center transition-shadow duration-75 ${
              dpadVisual.left ||
              dpadVisual.right ||
              dpadVisual.up ||
              dpadVisual.down
                ? 'border-[#3b1504] shadow-[0_0_16px_rgba(245,158,11,0.65)]'
                : 'border-[#271005]/90 shadow-[0_3px_10px_rgba(0,0,0,0.65)]'
            }`}
            style={{
              width: metrics.nub,
              height: metrics.nub,
              transform: `translate3d(${dpadVisual.nubX}px, ${dpadVisual.nubY}px, 0)`,
              background:
                dpadVisual.left ||
                dpadVisual.right ||
                dpadVisual.up ||
                dpadVisual.down
                  ? 'radial-gradient(circle at 38% 32%, #fde68a 0%, #f59e0b 32%, #b45309 70%, #451a03 100%)'
                  : 'radial-gradient(circle at 38% 32%, #f59e0b 0%, #c26a1d 38%, #7c3a12 74%, #2d1205 100%)',
            }}
          >
            <span className="w-[62%] h-[62%] rounded-full border border-amber-100/25" />
          </div>
        </div>
        <span className="text-touch-sub font-medium tracking-wide text-amber-100/70 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] whitespace-nowrap">
          Auto-Guard · 2× Dash
        </span>
      </div>

      {/* Right Thumb Zone: Translucent Circular Martial-Arts Action Cluster */}
      <div
        className="pointer-events-auto touch-none select-none flex items-end"
        style={{gap: metrics.gap}}
      >
        {assistAvailable && (
          <div className="flex flex-col items-center">
            <button
              ref={assistBtnRef}
              type="button"
              onMouseDown={handleButtonMouseDown('assist')}
              style={{width: metrics.util, height: metrics.util}}
              aria-label={
                assistStyle
                  ? `Call ${FIGHTER_SPECS[assistStyle].name} tag assist`
                  : 'Call crew tag assist'
              }
              className={`relative rounded-full border-2 flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-transform duration-75 touch-none select-none cursor-pointer ${
                assistCooldown <= 0
                  ? pressedBtns.assist
                    ? 'scale-[0.91] border-teal-200 bg-teal-500/45 text-teal-50 shadow-[0_0_20px_rgba(45,212,191,0.75)]'
                    : 'border-[#05080a]/85 bg-teal-950/65 text-teal-100 hover:border-teal-200'
                  : 'border-[#05080a]/75 bg-[#0b151a]/50 text-teal-100/50'
              }`}
            >
              <svg
                className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
                viewBox="0 0 44 44"
              >
                <circle
                  cx="22"
                  cy="22"
                  r="19"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="2.6"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="19"
                  fill="none"
                  stroke={assistStyle ? FIGHTER_SPECS[assistStyle].accentPrimary : '#2dd4bf'}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 19}
                  strokeDashoffset={
                    2 *
                    Math.PI *
                    19 *
                    Math.max(0, Math.min(1, assistCooldown / ASSIST_COOLDOWN))
                  }
                />
              </svg>
              <span className="relative font-display text-touch-secondary font-extrabold tracking-tight leading-none whitespace-nowrap text-center">
                TAG
              </span>
              {assistCooldown > 0 && (
                <span className="relative font-mono-tabular text-touch-sub font-semibold text-teal-100/85 leading-none mt-0.5 whitespace-nowrap">
                  {assistCooldown.toFixed(1)}s
                </span>
              )}
            </button>
          </div>
        )}
        {/* Column 1: 3 Stacked One-Tap Signature Combo Skills (SKILL 3 Top, SKILL 2 Mid, SKILL 1 Bottom) */}
        <div
          className="flex flex-col items-center"
          style={{gap: Math.max(4, metrics.gap - 2)}}
        >
          {([3, 2, 1] as SkillSlot[]).map((slot) => {
            const btnId: ActionButtonId =
              slot === 1 ? 'skill1' : slot === 2 ? 'skill2' : 'skill3';
            const btnRef =
              slot === 1
                ? skill1BtnRef
                : slot === 2
                  ? skill2BtnRef
                  : skill3BtnRef;
            const cd = skillCooldowns[slot - 1] ?? 0;
            const maxCd = SKILL_SLOT_COOLDOWNS[slot];
            const ready = cd <= 0;
            const spec = getFighterComboSkill(fighterStyle, slot);
            const radius = 21;
            const circumference = 2 * Math.PI * radius;
            const progress = ready
              ? 1
              : Math.max(0, Math.min(1, (maxCd - cd) / maxCd));
            const dashOffset = circumference * (1 - progress);
            const slotRingColor =
              slot === 1 ? '#38bdf8' : slot === 2 ? spec.accent : '#f472b6';
            const readyCls =
              slot === 1
                ? pressedBtns[btnId]
                  ? 'scale-[0.91] border-sky-200 bg-sky-500/45 text-sky-50 shadow-[0_0_18px_rgba(56,189,248,0.75)]'
                  : 'border-[#05080a]/85 bg-[#0e1f26]/62 text-sky-100 hover:border-sky-200/80'
                : slot === 2
                  ? pressedBtns[btnId]
                    ? 'scale-[0.91] border-amber-200 bg-amber-500/45 text-amber-50 shadow-[0_0_18px_rgba(251,191,36,0.75)]'
                    : 'border-[#05080a]/85 bg-[#0e1f26]/62 text-amber-100 hover:border-amber-200/80'
                  : pressedBtns[btnId]
                    ? 'scale-[0.91] border-pink-200 bg-pink-500/45 text-pink-50 shadow-[0_0_18px_rgba(244,114,182,0.75)]'
                    : 'border-[#05080a]/85 bg-[#0e1f26]/62 text-pink-100 hover:border-pink-200/80';

            return (
              <button
                key={btnId}
                ref={btnRef}
                type="button"
                onMouseDown={handleButtonMouseDown(btnId)}
                style={{width: metrics.util, height: metrics.util}}
                aria-label={`Skill ${slot}: ${spec.name}`}
                className={`relative overflow-hidden rounded-full border-2 flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-transform duration-75 touch-none select-none cursor-pointer ${
                  ready
                    ? readyCls
                    : 'border-[#05080a]/75 bg-[#0b151a]/48 text-amber-100/52'
                }`}
              >
                <svg
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
                >
                  <circle
                    cx="24"
                    cy="24"
                    r={radius}
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="2.8"
                  />
                  <circle
                    cx="24"
                    cy="24"
                    r={radius}
                    fill="none"
                    stroke={slotRingColor}
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    strokeOpacity={ready ? 0.94 : 0.72}
                  />
                </svg>
                <span className="relative font-display text-touch-secondary font-extrabold tracking-tight leading-none whitespace-nowrap text-center drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                  SK {slot}
                </span>
                {!ready && (
                  <span className="relative font-mono-tabular text-touch-sub font-semibold text-amber-100/90 leading-none mt-0.5 whitespace-nowrap">
                    {cd.toFixed(1)}s
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Column 2: THROW (Top), KICK (Mid), LIGHT (Bottom) */}
        <div
          className="flex flex-col items-center"
          style={{gap: metrics.gap}}
        >
          {/* THROW (Shuriken / Grapple Star Icon) */}
          <button
            ref={grabBtnRef}
            type="button"
            onMouseDown={handleButtonMouseDown('grapple')}
            style={{width: metrics.util, height: metrics.util}}
            aria-label="Close-range throw or grapple"
            className={`relative rounded-full border-2 flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-transform duration-75 touch-none select-none cursor-pointer ${
              pressedBtns.grapple
                ? 'scale-[0.91] border-fuchsia-300 bg-fuchsia-500/45 text-fuchsia-50 shadow-[0_0_20px_rgba(217,70,239,0.7)]'
                : 'border-[#05080a]/85 bg-[#12252c]/58 text-slate-950/90 hover:border-amber-200/70'
            }`}
          >
            <span className="pointer-events-none absolute inset-0.5 rounded-full border border-white/15" />
            <svg viewBox="0 0 36 36" aria-hidden="true" className="w-[52%] h-[52%] fill-current">
              <path d="M18 2 L21 12.5 L31.5 9.5 L24 18 L31.5 26.5 L21 23.5 L18 34 L15 23.5 L4.5 26.5 L12 18 L4.5 9.5 L15 12.5 Z" />
              <circle cx="18" cy="18" r="3" fill="rgba(226,232,240,0.8)" />
            </svg>
            <span className="text-[8px] font-display font-extrabold tracking-wider uppercase text-amber-50/90 leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
              THROW
            </span>
          </button>

          {/* KICK (Martial-Arts Bare Foot Silhouette Icon) */}
          <button
            ref={kickBtnRef}
            type="button"
            onMouseDown={handleButtonMouseDown('kick')}
            style={{width: metrics.primary, height: metrics.primary}}
            aria-label="Kick attack"
            className={`relative rounded-full border-2 flex flex-col items-center justify-center shadow-[0_5px_16px_rgba(0,0,0,0.48)] transition-transform duration-75 touch-none select-none cursor-pointer ${
              pressedBtns.kick
                ? 'scale-[0.91] border-rose-300 bg-rose-500/45 text-rose-50 shadow-[0_0_20px_rgba(244,63,94,0.68)]'
                : 'border-[#05080a]/85 bg-[#11242b]/58 text-[#060b0e]/90 hover:border-rose-300/60'
            }`}
          >
            <span className="pointer-events-none absolute inset-1 rounded-full border border-white/14" />
            <svg viewBox="0 0 40 40" aria-hidden="true" className="w-[50%] h-[50%] fill-current">
              <ellipse cx="14" cy="9" rx="2.6" ry="3.2" />
              <ellipse cx="19.5" cy="8.5" rx="1.8" ry="2.5" />
              <ellipse cx="23.6" cy="9.7" rx="1.5" ry="2.2" />
              <ellipse cx="27" cy="11.5" rx="1.3" ry="1.9" />
              <ellipse cx="29.6" cy="13.8" rx="1.1" ry="1.6" />
              <path d="M13 14 C19 12, 27 14, 27.5 19 C28 24, 23 26, 23.5 31 C24 35, 20 37, 16.5 36.5 C13 36, 11.5 32.5, 13 28 C14.2 24.5, 11 20, 13 14 Z" />
            </svg>
            <span className="text-[8.5px] font-display font-extrabold tracking-wider uppercase text-amber-50/92 leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
              KICK
            </span>
          </button>

          {/* LIGHT (Clenched Martial-Arts Fist Silhouette Icon) */}
          <button
            ref={lightBtnRef}
            type="button"
            onMouseDown={handleButtonMouseDown('light')}
            style={{width: metrics.primary, height: metrics.primary}}
            aria-label="Light attack"
            className={`relative rounded-full border-2 flex flex-col items-center justify-center shadow-[0_5px_16px_rgba(0,0,0,0.48)] transition-transform duration-75 touch-none select-none cursor-pointer ${
              pressedBtns.light
                ? 'scale-[0.91] border-amber-300 bg-amber-400/45 text-amber-50 shadow-[0_0_20px_rgba(251,191,36,0.7)]'
                : 'border-[#05080a]/85 bg-[#12262e]/60 text-[#060b0e]/90 hover:border-amber-300/65'
            }`}
          >
            <span className="pointer-events-none absolute inset-1 rounded-full border border-white/14" />
            <svg viewBox="0 0 40 40" aria-hidden="true" className="w-[52%] h-[52%] fill-current">
              <rect x="8" y="13" width="5.2" height="12" rx="2.4" />
              <rect x="14" y="10.5" width="5.4" height="14" rx="2.5" />
              <rect x="20.2" y="11" width="5.4" height="13.5" rx="2.5" />
              <rect x="26.4" y="13.5" width="5" height="11.5" rx="2.3" />
              <path d="M9.5 23.5 H30.5 C31.5 23.5 32 28 29 31.5 C26.5 34.2 14 34.2 11.5 31.5 C8.5 28 8.5 23.5 9.5 23.5 Z" />
              <rect x="13" y="21" width="13.5" height="4.8" rx="2.4" fill="rgba(226,232,240,0.28)" />
            </svg>
            <span className="text-[8.5px] font-display font-extrabold tracking-wider uppercase text-amber-50/92 leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
              LIGHT
            </span>
          </button>
        </div>

        {/* Column 3: DODGE (Top), SURGE (Mid), HEAVY (Bottom) */}
        <div
          className="flex flex-col items-center"
          style={{gap: metrics.gap}}
        >
          {(() => {
            const dodgeReady = dodgeCooldown <= 0;
            const dodgeRadius = 21;
            const dodgeCircumference = 2 * Math.PI * dodgeRadius;
            const dodgeProgress = dodgeReady
              ? 1
              : Math.max(0, Math.min(1, (DODGE_COOLDOWN - dodgeCooldown) / DODGE_COOLDOWN));
            const dodgeDashOffset = dodgeCircumference * (1 - dodgeProgress);
            return (
              <button
                ref={dodgeBtnRef}
                type="button"
                onMouseDown={handleButtonMouseDown('dodge')}
                style={{width: metrics.util, height: metrics.util}}
                aria-label="Shadow-Step Dodge"
                className={`relative overflow-hidden rounded-full border-2 flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-transform duration-75 touch-none select-none cursor-pointer ${
                  dodgeReady
                    ? pressedBtns.dodge
                      ? 'scale-[0.91] border-emerald-200 bg-emerald-500/45 text-emerald-50 shadow-[0_0_18px_rgba(52,211,153,0.78)]'
                      : 'border-[#05080a]/85 bg-[#0e2422]/65 text-emerald-100 hover:border-emerald-200/80'
                    : 'border-[#05080a]/75 bg-[#0b151a]/48 text-emerald-100/50'
                }`}
              >
                <svg
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
                >
                  <circle
                    cx="24"
                    cy="24"
                    r={dodgeRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="2.8"
                  />
                  <circle
                    cx="24"
                    cy="24"
                    r={dodgeRadius}
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeDasharray={dodgeCircumference}
                    strokeDashoffset={dodgeDashOffset}
                    strokeOpacity={dodgeReady ? 0.94 : 0.7}
                  />
                </svg>
                {dodgeReady ? (
                  <>
                    <svg
                      viewBox="0 0 32 32"
                      aria-hidden="true"
                      className="relative w-[42%] h-[42%] fill-none stroke-current"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M7 10 H16 M5 16 H14 M7 22 H16" opacity="0.65" />
                      <path d="M19 8 L26 16 L19 24" />
                    </svg>
                    <span className="relative text-[7.5px] font-display font-extrabold tracking-wider uppercase text-emerald-100 leading-none mt-0.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                      DODGE
                    </span>
                  </>
                ) : (
                  <>
                    <span className="relative text-[7.5px] font-display font-extrabold tracking-wider uppercase text-emerald-100/80 leading-none">
                      DODGE
                    </span>
                    <span className="relative font-mono-tabular text-touch-sub font-semibold text-emerald-100/90 leading-none mt-0.5 whitespace-nowrap">
                      {dodgeCooldown.toFixed(1)}s
                    </span>
                  </>
                )}
              </button>
            );
          })()}

          {/* SURGE (Elemental Magic Crest Icon + Radial Charge Ring) */}
          <button
            ref={surgeBtnRef}
            type="button"
            onMouseDown={handleButtonMouseDown('surge')}
            style={{width: metrics.primary, height: metrics.primary}}
            aria-label="Elemental Surge"
            className={`relative overflow-hidden rounded-full border-2 flex flex-col items-center justify-center shadow-[0_5px_16px_rgba(0,0,0,0.48)] transition-transform duration-75 touch-none select-none cursor-pointer ${
              surgeReady
                ? `${surgeTheme.readyClass} ${pressedBtns.surge ? 'scale-[0.91]' : 'animate-pulse'}`
                : pressedBtns.surge
                  ? 'scale-[0.91] border-amber-200/45 bg-[#0e1d24]/75 text-amber-100/75'
                  : 'border-[#05080a]/85 bg-[#0f1f26]/52 text-[#060b0e]/85 opacity-80'
            }`}
          >
            {/* Radial Surge Charge Ring */}
            <svg
              viewBox="0 0 48 48"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
            >
              <circle
                cx="24"
                cy="24"
                r="21"
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="2.8"
              />
              <circle
                cx="24"
                cy="24"
                r="21"
                fill="none"
                stroke={surgeReady ? '#fde047' : '#f59e0b'}
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 21}
                strokeDashoffset={
                  2 * Math.PI * 21 * (1 - Math.max(0, Math.min(1, energyPct / 100)))
                }
              />
            </svg>
            <svg
              viewBox="0 0 36 36"
              aria-hidden="true"
              className={`relative w-[46%] h-[46%] fill-current ${surgeReady ? 'text-amber-100' : 'text-[#05090c]/85'}`}
            >
              <path d="M18 4 C20 12, 26 15, 31 24 C25 21, 21 19, 18 20 C15 19, 11 21, 5 24 C10 15, 16 12, 18 4 Z" />
              <path d="M18 14 L22 28 L18 24 L14 28 Z" />
            </svg>
            <span
              className={`relative text-[8px] font-display font-extrabold tracking-wider uppercase leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)] ${
                surgeReady ? surgeTheme.labelClass : 'text-amber-100/85'
              }`}
            >
              {surgeReady ? 'SURGE' : `${Math.floor(energyPct)}%`}
            </span>
          </button>

          {/* HEAVY (Curved Katana / Blade Icon) */}
          <button
            ref={heavyBtnRef}
            type="button"
            onMouseDown={handleButtonMouseDown('heavy')}
            style={{width: metrics.primary, height: metrics.primary}}
            aria-label="Heavy attack"
            className={`relative rounded-full border-2 flex flex-col items-center justify-center shadow-[0_5px_16px_rgba(0,0,0,0.48)] transition-transform duration-75 touch-none select-none cursor-pointer ${
              pressedBtns.heavy
                ? 'scale-[0.91] border-orange-300 bg-orange-500/45 text-orange-50 shadow-[0_0_20px_rgba(249,115,22,0.72)]'
                : 'border-[#05080a]/85 bg-[#12262e]/60 text-[#060b0e]/90 hover:border-orange-300/65'
            }`}
          >
            <span className="pointer-events-none absolute inset-1 rounded-full border border-white/14" />
            <svg viewBox="0 0 40 40" aria-hidden="true" className="w-[52%] h-[52%] fill-current">
              <path d="M32 7 C26 11, 19 18, 13.5 24.5 L16.5 27.5 C23 21.5, 29.5 14.5, 32 7 Z" />
              <rect x="9.5" y="21.5" width="11" height="3.2" rx="1.2" transform="rotate(45 15 23.1)" />
              <rect x="6.5" y="27" width="8.5" height="3.6" rx="1.4" transform="rotate(-45 10.7 28.8)" />
            </svg>
            <span className="text-[8.5px] font-display font-extrabold tracking-wider uppercase text-amber-50/92 leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
              HEAVY
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
