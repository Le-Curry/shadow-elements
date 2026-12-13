import {useEffect, useMemo, useRef, useState, type MutableRefObject} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from 'lucide-react';
import {DODGE_COOLDOWN, FIGHTER_SPECS} from '../game/constants';
import {
  useNegativeEdgeEnabled,
  useTouchInputStyle,
} from '../game/qolSettings';
import {ASSIST_COOLDOWN} from '../game/resonance';
import {getFighterComboSkill, SKILL_SLOT_COOLDOWNS} from '../game/skills';
import {sound} from '../game/sound';
import {
  computeTouchMetrics,
  DEFAULT_TOUCH_CONTROL_ICONS,
  DEFAULT_TOUCH_LAYOUT,
  readSafeViewportInsets,
  resolveAllControlPositions,
  resolveSafeBoundsForControl,
  type SafeViewportInsets,
  TOUCH_JOYSTICK_DEADZONE_DEFAULT,
  type TouchLayoutConfig,
  type TouchViewportMetrics,
  useIsMobileOrTabletViewport,
} from '../game/touchLayout';
import {ElementStyle, PlayableElementStyle, SkillSlot} from '../game/types';
import {TouchButtonIcon} from './TouchControlIcons';

export {
  clampTouchLayout,
  cloneTouchLayout,
  countCustomTouchOverrides,
  createDefaultTouchLayout,
  DEFAULT_TOUCH_LAYOUT,
  isMobileOrTabletViewport,
  loadTouchLayoutConfig,
  loadTouchUiPreference,
  saveTouchLayoutConfig,
  saveTouchUiPreference,
  TOUCH_LAYOUT_STORAGE_KEY,
  TOUCH_UI_STORAGE_KEY,
  useIsMobileOrTabletViewport,
  type CustomizableTouchControlId,
  type TouchActionButtonId,
  type TouchButtonIconId,
  type TouchControlItemConfig,
  type TouchLayoutConfig,
  type TouchSpacing,
  type TouchUiPreference,
} from '../game/touchLayout';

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
  dashButtonPressed?: boolean;
  dodgePressed?: boolean;
}

type ActionButtonId =
  | 'dash'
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

const NEGATIVE_EDGE_BTNS = new Set<ActionButtonId>([
  'light',
  'heavy',
  'kick',
  'grapple',
  'skill1',
  'skill2',
  'skill3',
]);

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
  cx: number,
  cy: number,
  padWidth: number,
  deadzonePct = TOUCH_JOYSTICK_DEADZONE_DEFAULT,
): DpadVisual {
  const dx = clientX - cx;
  const dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  const maxOffset = padWidth * 0.27;
  const deadzone = padWidth * 0.5 * deadzonePct;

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
  // Require a deliberate downward cone & radial threshold past deadzone so slight horizontal walk drifts never crouch
  const crouchMinDist = Math.max(deadzone * 1.15, padWidth * 0.11);
  const down = deg >= 38 && deg <= 142 && dist >= crouchMinDist;
  const up = deg <= -28 && deg >= -152;

  return {left, right, up, down, nubX, nubY};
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
  const isMobileOrTablet = useIsMobileOrTabletViewport();
  const [baseMetrics, setBaseMetrics] = useState<TouchViewportMetrics>(() =>
    computeTouchMetrics(),
  );
  const [safeInsets, setSafeInsets] = useState<SafeViewportInsets>(() =>
    readSafeViewportInsets(),
  );

  useEffect(() => {
    let rafId: number | null = null;
    let timerId: number | null = null;
    const update = () => {
      setBaseMetrics(computeTouchMetrics());
      setSafeInsets(readSafeViewportInsets());
    };
    const onOrientation = () => {
      update();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(update);
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(update, 120);
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', onOrientation);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', onOrientation);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  const topClearance =
    baseMetrics.vw > baseMetrics.vh
      ? Math.max(76, (safeInsets.top ?? 0) + 68)
      : 12;

  const positions = useMemo(
    () => resolveAllControlPositions(layout, baseMetrics, safeInsets, topClearance),
    [layout, baseMetrics, safeInsets, topClearance],
  );

  const assistPosition = useMemo(() => {
    const sk1 = positions.skill1;
    const sk2 = positions.skill2;
    const scale = layout.scale;
    const scaledSize = baseMetrics.util * scale;
    const rawCx = sk1.cx - (sk1.scaledSize * 0.5 + baseMetrics.gap + scaledSize * 0.5);
    const rawCy = sk2.cy;
    const bounds = resolveSafeBoundsForControl(
      scaledSize,
      baseMetrics.vw,
      baseMetrics.vh,
      safeInsets,
      topClearance,
    );
    return {
      cx: Math.max(bounds.minX, Math.min(bounds.maxX, rawCx)),
      cy: Math.max(bounds.minY, Math.min(bounds.maxY, rawCy)),
      baseSize: baseMetrics.util,
      scale,
      opacity: layout.opacity,
    };
  }, [positions, layout.scale, layout.opacity, baseMetrics, safeInsets, topClearance]);

  const dpadRef = useRef<HTMLDivElement | null>(null);
  const floatingZoneRef = useRef<HTMLDivElement | null>(null);
  const dashBtnRef = useRef<HTMLButtonElement | null>(null);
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

  const [touchInputStyle] = useTouchInputStyle();
  const [negativeEdgeEnabled] = useNegativeEdgeEnabled();
  const touchInputStyleRef = useRef(touchInputStyle);
  touchInputStyleRef.current = touchInputStyle;
  const negativeEdgeRef = useRef(negativeEdgeEnabled);
  negativeEdgeRef.current = negativeEdgeEnabled;
  const showDashButton = Boolean(layout.showDashButton);

  const dpadTouchIdRef = useRef<number | null>(null);
  const dpadMouseActiveRef = useRef(false);
  const floatingCenterRef = useRef<{cx: number; cy: number} | null>(null);
  const [floatingCenter, setFloatingCenter] = useState<{
    cx: number;
    cy: number;
  } | null>(null);

  const deadzonePct = layout.joystickDeadzone ?? TOUCH_JOYSTICK_DEADZONE_DEFAULT;
  const joystickMode = layout.joystickMode ?? 'fixed';
  const deadzonePctRef = useRef(deadzonePct);
  deadzonePctRef.current = deadzonePct;
  const joystickModeRef = useRef(joystickMode);
  joystickModeRef.current = joystickMode;
  const joyRestRef = useRef({
    cx: positions.joystick.cx,
    cy: positions.joystick.cy,
    scaledSize: positions.joystick.scaledSize,
    vw: baseMetrics.vw,
    vh: baseMetrics.vh,
  });
  joyRestRef.current = {
    cx: positions.joystick.cx,
    cy: positions.joystick.cy,
    scaledSize: positions.joystick.scaledSize,
    vw: baseMetrics.vw,
    vh: baseMetrics.vh,
  };

  const buttonTouchMapRef = useRef<Map<number, ActionButtonId | null>>(new Map());
  const cachedBtnCirclesRef = useRef<
    Array<{btnId: ActionButtonId; cx: number; cy: number; r: number}>
  >([]);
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
    dash: false,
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
      dash: false,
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
      if (btnId) active[btnId] = true;
    });
    if (mouseActiveButtonRef.current) {
      active[mouseActiveButtonRef.current] = true;
    }
    setPressedBtns((prev) => {
      if (
        prev.dash === active.dash &&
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
    floatingCenterRef.current = null;
    setFloatingCenter(null);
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
    if (btnId === 'dash') inputRef.current.dashButtonPressed = true;
    else if (btnId === 'light') inputRef.current.lightPressed = true;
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
    if (disabled || !isMobileOrTablet) {
      resetDpad();
      buttonTouchMapRef.current.clear();
      mouseActiveButtonRef.current = null;
      syncPressedButtonsState();
    }
  }, [disabled, isMobileOrTablet]);

  // Multi-touch DOM listeners with { passive: false } so iOS/Android never scroll or delay
  useEffect(() => {
    if (!isMobileOrTablet) return;

    const dpadEl = dpadRef.current;
    const floatingZoneEl = floatingZoneRef.current;
    const btnEntries: Array<[HTMLButtonElement | null, ActionButtonId]> = [
      [dashBtnRef.current, 'dash'],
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

    const refreshButtonCircles = () => {
      const circles: Array<{
        btnId: ActionButtonId;
        cx: number;
        cy: number;
        r: number;
      }> = [];
      for (let i = 0; i < btnEntries.length; i++) {
        const [el, btnId] = btnEntries[i];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        circles.push({
          btnId,
          cx: (r.left + r.right) * 0.5,
          cy: (r.top + r.bottom) * 0.5,
          r: Math.max(r.width, r.height) * 0.5 * 1.06,
        });
      }
      cachedBtnCirclesRef.current = circles;
    };

    const hitTestActionButton = (
      x: number,
      y: number,
    ): ActionButtonId | null => {
      const circles = cachedBtnCirclesRef.current;
      let bestId: ActionButtonId | null = null;
      let bestDistSq = Infinity;
      for (let i = 0; i < circles.length; i++) {
        const c = circles[i];
        const dx = x - c.cx;
        const dy = y - c.cy;
        const distSq = dx * dx + dy * dy;
        if (distSq <= c.r * c.r && distSq < bestDistSq) {
          bestDistSq = distSq;
          bestId = c.btnId;
        }
      }
      return bestId;
    };

    refreshButtonCircles();

    const getCurrentJoyGeom = () => {
      const fc = floatingCenterRef.current;
      if (fc && joystickModeRef.current === 'floating') {
        return {
          cx: fc.cx,
          cy: fc.cy,
          width: joyRestRef.current.scaledSize,
        };
      }
      if (dpadEl) {
        const r = dpadEl.getBoundingClientRect();
        return {
          cx: r.left + r.width * 0.5,
          cy: r.top + r.height * 0.5,
          width: r.width,
        };
      }
      return {
        cx: joyRestRef.current.cx,
        cy: joyRestRef.current.cy,
        width: joyRestRef.current.scaledSize,
      };
    };

    const onDpadTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      lastTouchTimeRef.current = Date.now();
      sound.unlock();
      if (disabled || !dpadEl) return;
      if (dpadTouchIdRef.current !== null) return;

      const touch = e.changedTouches[0];
      if (!touch) return;
      dpadTouchIdRef.current = touch.identifier;

      if (joystickModeRef.current === 'floating') {
        const rest = joyRestRef.current;
        const bounds = resolveSafeBoundsForControl(
          rest.scaledSize,
          rest.vw,
          rest.vh,
        );
        const fc = {
          cx: Math.max(bounds.minX, Math.min(bounds.maxX, touch.clientX)),
          cy: Math.max(bounds.minY, Math.min(bounds.maxY, touch.clientY)),
        };
        floatingCenterRef.current = fc;
        setFloatingCenter(fc);
        const vec = compute8WayFromClient(
          touch.clientX,
          touch.clientY,
          fc.cx,
          fc.cy,
          rest.scaledSize,
          deadzonePctRef.current,
        );
        applyDpadVector(vec);
        checkDpadDoubleTap(vec);
        return;
      }

      const g = getCurrentJoyGeom();
      const vec = compute8WayFromClient(
        touch.clientX,
        touch.clientY,
        g.cx,
        g.cy,
        g.width,
        deadzonePctRef.current,
      );
      applyDpadVector(vec);
      checkDpadDoubleTap(vec);
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      if (dpadTouchIdRef.current !== null && dpadEl) {
        for (let i = 0; i < e.touches.length; i++) {
          const t = e.touches[i];
          if (t.identifier === dpadTouchIdRef.current) {
            e.preventDefault();
            const g = getCurrentJoyGeom();
            const vec = compute8WayFromClient(
              t.clientX,
              t.clientY,
              g.cx,
              g.cy,
              g.width,
              deadzonePctRef.current,
            );
            applyDpadVector(vec);
            break;
          }
        }
      }

      if (
        !disabled &&
        touchInputStyleRef.current === 'thumb_slide' &&
        buttonTouchMapRef.current.size > 0
      ) {
        let slideChanged = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === dpadTouchIdRef.current) continue;
          if (!buttonTouchMapRef.current.has(t.identifier)) continue;
          e.preventDefault();
          const prevBtn = buttonTouchMapRef.current.get(t.identifier) ?? null;
          const nextBtn = hitTestActionButton(t.clientX, t.clientY);
          if (nextBtn !== prevBtn) {
            if (
              prevBtn &&
              negativeEdgeRef.current &&
              NEGATIVE_EDGE_BTNS.has(prevBtn)
            ) {
              triggerActionButton(prevBtn);
            }
            buttonTouchMapRef.current.set(t.identifier, nextBtn);
            if (nextBtn) {
              triggerActionButton(nextBtn);
            }
            slideChanged = true;
          }
        }
        if (slideChanged) {
          syncPressedButtonsState();
        }
      }
    };

    const onWindowTouchEndOrCancel = (e: TouchEvent) => {
      const isCancel = e.type === 'touchcancel';
      let buttonsChanged = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const id = e.changedTouches[i].identifier;
        if (id === dpadTouchIdRef.current) {
          resetDpad();
        }
        if (buttonTouchMapRef.current.has(id)) {
          const releasedBtn = buttonTouchMapRef.current.get(id) ?? null;
          buttonTouchMapRef.current.delete(id);
          if (
            !isCancel &&
            !disabled &&
            releasedBtn &&
            negativeEdgeRef.current &&
            NEGATIVE_EDGE_BTNS.has(releasedBtn)
          ) {
            triggerActionButton(releasedBtn);
          }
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
        refreshButtonCircles();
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
    floatingZoneEl?.addEventListener('touchstart', onDpadTouchStart, {
      passive: false,
    });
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
      floatingZoneEl?.removeEventListener('touchstart', onDpadTouchStart);
      buttonHandlers.forEach(({el, handler}) => {
        el?.removeEventListener('touchstart', handler);
      });
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEndOrCancel);
      window.removeEventListener('touchcancel', onWindowTouchEndOrCancel);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [disabled, assistAvailable, showDashButton, isMobileOrTablet, joystickMode, positions]);

  // Pointer fallback for touch-device browsers firing mouse emulation events
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dpadMouseActiveRef.current || !dpadRef.current) return;
      const fc = floatingCenterRef.current;
      if (fc && joystickModeRef.current === 'floating') {
        const vec = compute8WayFromClient(
          e.clientX,
          e.clientY,
          fc.cx,
          fc.cy,
          joyRestRef.current.scaledSize,
          deadzonePctRef.current,
        );
        applyDpadVector(vec);
        return;
      }
      const r = dpadRef.current.getBoundingClientRect();
      const vec = compute8WayFromClient(
        e.clientX,
        e.clientY,
        r.left + r.width * 0.5,
        r.top + r.height * 0.5,
        r.width,
        deadzonePctRef.current,
      );
      applyDpadVector(vec);
    };

    const onMouseUp = () => {
      if (dpadMouseActiveRef.current) {
        resetDpad();
      }
      if (mouseActiveButtonRef.current !== null) {
        const released = mouseActiveButtonRef.current;
        mouseActiveButtonRef.current = null;
        if (
          !disabled &&
          negativeEdgeRef.current &&
          NEGATIVE_EDGE_BTNS.has(released)
        ) {
          triggerActionButton(released);
        }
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

  // Strictly hidden on Desktop (fine pointer & short edge > 1024px)
  if (!isMobileOrTablet) {
    return null;
  }

  const handleDpadMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - lastTouchTimeRef.current < 600 || disabled) return;
    e.preventDefault();
    sound.unlock();
    dpadMouseActiveRef.current = true;
    if (joystickMode === 'floating') {
      const rest = joyRestRef.current;
      const bounds = resolveSafeBoundsForControl(
        rest.scaledSize,
        rest.vw,
        rest.vh,
      );
      const fc = {
        cx: Math.max(bounds.minX, Math.min(bounds.maxX, e.clientX)),
        cy: Math.max(bounds.minY, Math.min(bounds.maxY, e.clientY)),
      };
      floatingCenterRef.current = fc;
      setFloatingCenter(fc);
      const vec = compute8WayFromClient(
        e.clientX,
        e.clientY,
        fc.cx,
        fc.cy,
        rest.scaledSize,
        deadzonePct,
      );
      applyDpadVector(vec);
      checkDpadDoubleTap(vec);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const vec = compute8WayFromClient(
      e.clientX,
      e.clientY,
      r.left + r.width * 0.5,
      r.top + r.height * 0.5,
      r.width,
      deadzonePct,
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
  const opacityMult = disabled ? 0.28 : 1;

  const joyPos = positions.joystick;
  const dodgePos = positions.dodge;
  const dodgeReady = dodgeCooldown <= 0;
  const dodgeRadius = 21;
  const dodgeCircumference = 2 * Math.PI * dodgeRadius;
  const dodgeProgress = dodgeReady
    ? 1
    : Math.max(0, Math.min(1, (DODGE_COOLDOWN - dodgeCooldown) / DODGE_COOLDOWN));
  const dodgeDashOffset = dodgeCircumference * (1 - dodgeProgress);

  const dashPos = positions.dash;
  const surgePos = positions.surge;
  const lightPos = positions.light;
  const heavyPos = positions.heavy;
  const kickPos = positions.kick;
  const grabPos = positions.grapple;

  const isDashCustomIcon = dashPos.icon !== DEFAULT_TOUCH_CONTROL_ICONS.dash;
  const isLightCustomIcon = lightPos.icon !== DEFAULT_TOUCH_CONTROL_ICONS.light;
  const isHeavyCustomIcon = heavyPos.icon !== DEFAULT_TOUCH_CONTROL_ICONS.heavy;
  const isKickCustomIcon = kickPos.icon !== DEFAULT_TOUCH_CONTROL_ICONS.kick;
  const isGrabCustomIcon = grabPos.icon !== DEFAULT_TOUCH_CONTROL_ICONS.grapple;

  const activeJoyCx =
    joystickMode === 'floating' && floatingCenter ? floatingCenter.cx : joyPos.cx;
  const activeJoyCy =
    joystickMode === 'floating' && floatingCenter ? floatingCenter.cy : joyPos.cy;
  const isJoyOnRightHalf = joyPos.cx > baseMetrics.vw * 0.5;

  return (
    <div className="mobile-tablet-only pointer-events-none fixed inset-0 z-20 select-none touch-none">
      {/* Floating Joystick Touch Capture Zone (covers joystick's half of the screen when Floating mode is enabled) */}
      {joystickMode === 'floating' && !disabled && (
        <div
          ref={floatingZoneRef}
          onMouseDown={handleDpadMouseDown}
          aria-hidden="true"
          className={`pointer-events-auto fixed top-14 bottom-0 z-0 touch-none select-none ${
            isJoyOnRightHalf ? 'left-1/2 right-0' : 'left-0 right-1/2'
          }`}
        />
      )}

      {/* Left/Mirrored Thumb Zone: Translucent Circular Analog Pad with Amber Thumb Puck */}
      <div
        ref={dpadRef}
        onMouseDown={handleDpadMouseDown}
        role="application"
        aria-label="8-way movement pad"
        style={{
          left: activeJoyCx,
          top: activeJoyCy,
          width: baseMetrics.dpad,
          height: baseMetrics.dpad,
          opacity: joyPos.opacity * opacityMult,
          transform: `translate3d(-50%, -50%, 0) scale(${joyPos.scale})`,
        }}
        className={`pointer-events-auto absolute z-10 rounded-full bg-[#0e1d24]/56 border-2 shadow-[0_6px_22px_rgba(0,0,0,0.48)] flex items-center justify-center touch-none select-none cursor-pointer ${
          joystickMode === 'floating' && floatingCenter
            ? 'border-cyan-300/75'
            : 'border-[#05080a]/85'
        }`}
      >
        <span className="pointer-events-none absolute inset-1.5 rounded-full border border-white/12" />
        <span
          className="pointer-events-none absolute rounded-full bg-[#060c10]/55"
          style={{width: baseMetrics.nub * 0.88, height: baseMetrics.nub * 0.88}}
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
            dpadVisual.up ? 'text-amber-300 scale-125' : 'text-[#05090c]/85'
          }`}
          strokeWidth={3}
        />
        <ChevronDown
          className={`pointer-events-none absolute bottom-1.5 w-4 h-4 transition-all ${
            dpadVisual.down ? 'text-amber-300 scale-125' : 'text-[#05090c]/85'
          }`}
          strokeWidth={3}
        />
        <ChevronLeft
          className={`pointer-events-none absolute left-1.5 w-4 h-4 transition-all ${
            dpadVisual.left ? 'text-amber-300 scale-125' : 'text-[#05090c]/85'
          }`}
          strokeWidth={3}
        />
        <ChevronRight
          className={`pointer-events-none absolute right-1.5 w-4 h-4 transition-all ${
            dpadVisual.right ? 'text-amber-300 scale-125' : 'text-[#05090c]/85'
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
            width: baseMetrics.nub,
            height: baseMetrics.nub,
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

        <span className="pointer-events-none absolute -bottom-4 left-1/2 -translate-x-1/2 text-touch-sub font-medium tracking-wide text-amber-100/70 whitespace-nowrap">
          Auto-Guard · 2× Dash
        </span>
      </div>

      {/* Crew Tag Assist (only when 3v3 Crew Battle active) */}
      {assistAvailable && (
        <button
          ref={assistBtnRef}
          type="button"
          onMouseDown={handleButtonMouseDown('assist')}
          style={{
            left: assistPosition.cx,
            top: assistPosition.cy,
            width: assistPosition.baseSize,
            height: assistPosition.baseSize,
            opacity: assistPosition.opacity * opacityMult,
            transform: `translate3d(-50%, -50%, 0) scale(${
              assistPosition.scale * (pressedBtns.assist ? 0.91 : 1)
            })`,
          }}
          aria-label={
            assistStyle
              ? `Call ${FIGHTER_SPECS[assistStyle].name} tag assist`
              : 'Call crew tag assist'
          }
          className={`pointer-events-auto absolute rounded-full border-2 flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-transform duration-75 touch-none select-none cursor-pointer ${
            assistCooldown <= 0
              ? pressedBtns.assist
                ? 'border-teal-200 bg-teal-500/45 text-teal-50 shadow-[0_0_20px_rgba(45,212,191,0.75)]'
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
              stroke={
                assistStyle
                  ? FIGHTER_SPECS[assistStyle].accentPrimary
                  : '#2dd4bf'
              }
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
      )}

      {/* Optional 1-Tap Horizontal DASH Button (Mobile & Tablet only) */}
      {showDashButton && (
        <button
          ref={dashBtnRef}
          type="button"
          onMouseDown={handleButtonMouseDown('dash')}
          style={{
            left: dashPos.cx,
            top: dashPos.cy,
            width: dashPos.baseSize,
            height: dashPos.baseSize,
            opacity: dashPos.opacity * opacityMult,
            transform: `translate3d(-50%, -50%, 0) scale(${
              dashPos.scale * (pressedBtns.dash ? 0.91 : 1)
            })`,
          }}
          aria-label="1-Tap Horizontal Dash"
          className={`pointer-events-auto absolute overflow-hidden rounded-full border-2 flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-transform duration-75 touch-none select-none cursor-pointer ${
            pressedBtns.dash
              ? 'border-sky-200 bg-sky-500/45 text-sky-50 shadow-[0_0_20px_rgba(56,189,248,0.75)]'
              : 'border-[#05080a]/85 bg-[#0e1f26]/62 text-sky-100 hover:border-sky-200/80'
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
              r="21"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="2.6"
              strokeOpacity={0.9}
            />
          </svg>
          {dashPos.icon !== 'label' && (
            <span
              className="relative w-[44%] h-[44%] flex items-center justify-center"
              style={{
                color:
                  isDashCustomIcon || !pressedBtns.dash ? '#38bdf8' : '#e0f2fe',
              }}
            >
              <TouchButtonIcon icon={dashPos.icon} className="w-full h-full" />
            </span>
          )}
          <span
            className={`relative font-display font-extrabold tracking-wider uppercase text-sky-100 leading-none ${
              dashPos.icon === 'label' ? 'text-[9.5px]' : 'text-[7.5px] mt-0.5'
            }`}
          >
            DASH
          </span>
        </button>
      )}

      {/* Signature Combo Skills: SK 1 (Cyan), SK 2 (Orange), SK 3 (Magenta) */}
      {([3, 2, 1] as SkillSlot[]).map((slot) => {
        const btnId: 'skill1' | 'skill2' | 'skill3' =
          slot === 1 ? 'skill1' : slot === 2 ? 'skill2' : 'skill3';
        const btnRef =
          slot === 1
            ? skill1BtnRef
            : slot === 2
              ? skill2BtnRef
              : skill3BtnRef;
        const pos = positions[btnId];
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
          slot === 1 ? '#38bdf8' : slot === 2 ? '#fb923c' : '#e879f9';
        const readyCls =
          slot === 1
            ? pressedBtns[btnId]
              ? 'border-sky-200 bg-sky-500/45 text-sky-50 shadow-[0_0_18px_rgba(56,189,248,0.75)]'
              : 'border-[#05080a]/85 bg-[#0e1f26]/62 text-sky-100 hover:border-sky-200/80'
            : slot === 2
              ? pressedBtns[btnId]
                ? 'border-orange-200 bg-orange-500/45 text-orange-50 shadow-[0_0_18px_rgba(251,146,60,0.75)]'
                : 'border-[#05080a]/85 bg-[#0e1f26]/62 text-orange-100 hover:border-orange-200/80'
              : pressedBtns[btnId]
                ? 'border-fuchsia-200 bg-fuchsia-500/45 text-fuchsia-50 shadow-[0_0_18px_rgba(232,121,249,0.75)]'
                : 'border-[#05080a]/85 bg-[#0e1f26]/62 text-fuchsia-100 hover:border-fuchsia-200/80';

        const showIcon = pos.icon !== 'label';

        return (
          <button
            key={btnId}
            ref={btnRef}
            type="button"
            onMouseDown={handleButtonMouseDown(btnId)}
            style={{
              left: pos.cx,
              top: pos.cy,
              width: pos.baseSize,
              height: pos.baseSize,
              opacity: pos.opacity * opacityMult,
              transform: `translate3d(-50%, -50%, 0) scale(${
                pos.scale * (pressedBtns[btnId] ? 0.91 : 1)
              })`,
            }}
            aria-label={`Skill ${slot}: ${spec.name}`}
            className={`pointer-events-auto absolute overflow-hidden rounded-full border-2 flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-transform duration-75 touch-none select-none cursor-pointer ${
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
            {showIcon && ready && (
              <span
                className="relative flex items-center justify-center w-[40%] h-[40%]"
                style={{color: slotRingColor}}
              >
                <TouchButtonIcon icon={pos.icon} className="w-full h-full" />
              </span>
            )}
            <span
              className={`relative font-display font-extrabold tracking-tight leading-none whitespace-nowrap text-center ${
                showIcon && ready ? 'text-[7.5px] mt-0.5' : 'text-touch-secondary'
              }`}
            >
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

      {/* THROW */}
      <button
        ref={grabBtnRef}
        type="button"
        onMouseDown={handleButtonMouseDown('grapple')}
        style={{
          left: grabPos.cx,
          top: grabPos.cy,
          width: grabPos.baseSize,
          height: grabPos.baseSize,
          opacity: grabPos.opacity * opacityMult,
          transform: `translate3d(-50%, -50%, 0) scale(${
            grabPos.scale * (pressedBtns.grapple ? 0.91 : 1)
          })`,
        }}
        aria-label="Close-range throw or grapple"
        className={`pointer-events-auto absolute rounded-full border-2 flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-transform duration-75 touch-none select-none cursor-pointer ${
          pressedBtns.grapple
            ? 'border-fuchsia-300 bg-fuchsia-500/45 text-fuchsia-50 shadow-[0_0_20px_rgba(217,70,239,0.7)]'
            : 'border-[#05080a]/85 bg-[#12252c]/58 text-slate-950/90 hover:border-amber-200/70'
        }`}
      >
        <span className="pointer-events-none absolute inset-0.5 rounded-full border border-white/15" />
        {grabPos.icon !== 'label' && (
          <span
            className="w-[52%] h-[52%] flex items-center justify-center"
            style={
              isGrabCustomIcon && !pressedBtns.grapple
                ? {color: '#e879f9'}
                : undefined
            }
          >
            <TouchButtonIcon icon={grabPos.icon} className="w-full h-full" />
          </span>
        )}
        <span
          className={`font-display font-extrabold tracking-wider uppercase text-amber-50/90 leading-none ${
            grabPos.icon === 'label' ? 'text-[9.5px]' : 'text-[8px]'
          }`}
        >
          THROW
        </span>
      </button>

      {/* KICK */}
      <button
        ref={kickBtnRef}
        type="button"
        onMouseDown={handleButtonMouseDown('kick')}
        style={{
          left: kickPos.cx,
          top: kickPos.cy,
          width: kickPos.baseSize,
          height: kickPos.baseSize,
          opacity: kickPos.opacity * opacityMult,
          transform: `translate3d(-50%, -50%, 0) scale(${
            kickPos.scale * (pressedBtns.kick ? 0.91 : 1)
          })`,
        }}
        aria-label="Kick attack"
        className={`pointer-events-auto absolute rounded-full border-2 flex flex-col items-center justify-center shadow-[0_5px_16px_rgba(0,0,0,0.48)] transition-transform duration-75 touch-none select-none cursor-pointer ${
          pressedBtns.kick
            ? 'border-rose-300 bg-rose-500/45 text-rose-50 shadow-[0_0_20px_rgba(244,63,94,0.68)]'
            : 'border-[#05080a]/85 bg-[#11242b]/58 text-[#060b0e]/90 hover:border-rose-300/60'
        }`}
      >
        <span className="pointer-events-none absolute inset-1 rounded-full border border-white/14" />
        {kickPos.icon !== 'label' && (
          <span
            className="w-[50%] h-[50%] flex items-center justify-center"
            style={
              isKickCustomIcon && !pressedBtns.kick
                ? {color: '#fb7185'}
                : undefined
            }
          >
            <TouchButtonIcon icon={kickPos.icon} className="w-full h-full" />
          </span>
        )}
        <span
          className={`font-display font-extrabold tracking-wider uppercase text-amber-50/92 leading-none ${
            kickPos.icon === 'label' ? 'text-[10px]' : 'text-[8.5px]'
          }`}
        >
          KICK
        </span>
      </button>

      {/* LIGHT */}
      <button
        ref={lightBtnRef}
        type="button"
        onMouseDown={handleButtonMouseDown('light')}
        style={{
          left: lightPos.cx,
          top: lightPos.cy,
          width: lightPos.baseSize,
          height: lightPos.baseSize,
          opacity: lightPos.opacity * opacityMult,
          transform: `translate3d(-50%, -50%, 0) scale(${
            lightPos.scale * (pressedBtns.light ? 0.91 : 1)
          })`,
        }}
        aria-label="Light attack"
        className={`pointer-events-auto absolute rounded-full border-2 flex flex-col items-center justify-center shadow-[0_5px_16px_rgba(0,0,0,0.48)] transition-transform duration-75 touch-none select-none cursor-pointer ${
          pressedBtns.light
            ? 'border-amber-300 bg-amber-400/45 text-amber-50 shadow-[0_0_20px_rgba(251,191,36,0.7)]'
            : 'border-[#05080a]/85 bg-[#12262e]/60 text-[#060b0e]/90 hover:border-amber-300/65'
        }`}
      >
        <span className="pointer-events-none absolute inset-1 rounded-full border border-white/14" />
        {lightPos.icon !== 'label' && (
          <span
            className="w-[52%] h-[52%] flex items-center justify-center"
            style={
              isLightCustomIcon && !pressedBtns.light
                ? {color: '#fcd34d'}
                : undefined
            }
          >
            <TouchButtonIcon icon={lightPos.icon} className="w-full h-full" />
          </span>
        )}
        <span
          className={`font-display font-extrabold tracking-wider uppercase text-amber-50/92 leading-none ${
            lightPos.icon === 'label' ? 'text-[10px]' : 'text-[8.5px]'
          }`}
        >
          LIGHT
        </span>
      </button>

      {/* DODGE (Teal Signature Ring) */}
      <button
        ref={dodgeBtnRef}
        type="button"
        onMouseDown={handleButtonMouseDown('dodge')}
        style={{
          left: dodgePos.cx,
          top: dodgePos.cy,
          width: dodgePos.baseSize,
          height: dodgePos.baseSize,
          opacity: dodgePos.opacity * opacityMult,
          transform: `translate3d(-50%, -50%, 0) scale(${
            dodgePos.scale * (pressedBtns.dodge ? 0.91 : 1)
          })`,
        }}
        aria-label="Shadow-Step Dodge"
        className={`pointer-events-auto absolute overflow-hidden rounded-full border-2 flex flex-col items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] transition-transform duration-75 touch-none select-none cursor-pointer ${
          dodgeReady
            ? pressedBtns.dodge
              ? 'border-teal-200 bg-teal-500/45 text-teal-50 shadow-[0_0_18px_rgba(45,212,191,0.78)]'
              : 'border-[#05080a]/85 bg-[#0e2422]/65 text-teal-200 hover:border-teal-200/80'
            : 'border-[#05080a]/75 bg-[#0b151a]/48 text-teal-100/50'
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
            stroke="#2dd4bf"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeDasharray={dodgeCircumference}
            strokeDashoffset={dodgeDashOffset}
            strokeOpacity={dodgeReady ? 0.94 : 0.7}
          />
        </svg>
        {dodgeReady ? (
          <>
            {dodgePos.icon !== 'label' && (
              <span
                className="relative w-[42%] h-[42%] flex items-center justify-center"
                style={{color: '#2dd4bf'}}
              >
                <TouchButtonIcon icon={dodgePos.icon} className="w-full h-full" />
              </span>
            )}
            <span
              className={`relative font-display font-extrabold tracking-wider uppercase text-teal-100 leading-none ${
                dodgePos.icon === 'label' ? 'text-[9px]' : 'text-[7.5px] mt-0.5'
              }`}
            >
              DODGE
            </span>
          </>
        ) : (
          <>
            <span className="relative text-[7.5px] font-display font-extrabold tracking-wider uppercase text-teal-100/80 leading-none">
              DODGE
            </span>
            <span className="relative font-mono-tabular text-touch-sub font-semibold text-teal-100/90 leading-none mt-0.5 whitespace-nowrap">
              {dodgeCooldown.toFixed(1)}s
            </span>
          </>
        )}
      </button>

      {/* SURGE (Gold Signature Ring) */}
      <button
        ref={surgeBtnRef}
        type="button"
        onMouseDown={handleButtonMouseDown('surge')}
        style={{
          left: surgePos.cx,
          top: surgePos.cy,
          width: surgePos.baseSize,
          height: surgePos.baseSize,
          opacity: surgePos.opacity * opacityMult,
          transform: `translate3d(-50%, -50%, 0) scale(${
            surgePos.scale * (pressedBtns.surge ? 0.91 : 1)
          })`,
        }}
        aria-label="Elemental Surge"
        className={`pointer-events-auto absolute overflow-hidden rounded-full border-2 flex flex-col items-center justify-center shadow-[0_5px_16px_rgba(0,0,0,0.48)] transition-transform duration-75 touch-none select-none cursor-pointer ${
          surgeReady
            ? `${surgeTheme.readyClass} ${pressedBtns.surge ? '' : 'animate-pulse'}`
            : pressedBtns.surge
              ? 'border-amber-200/45 bg-[#0e1d24]/75 text-amber-100/75'
              : 'border-[#05080a]/85 bg-[#0f1f26]/52 text-[#fbbf24]/90'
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
        {surgePos.icon !== 'label' && (
          <span
            className="relative w-[46%] h-[46%] flex items-center justify-center"
            style={{color: surgeReady ? '#fde047' : '#fbbf24'}}
          >
            <TouchButtonIcon icon={surgePos.icon} className="w-full h-full" />
          </span>
        )}
        <span
          className={`relative font-display font-extrabold tracking-wider uppercase leading-none ${
            surgePos.icon === 'label' ? 'text-[9.5px]' : 'text-[8px]'
          } ${surgeReady ? surgeTheme.labelClass : 'text-amber-100/85'}`}
        >
          {surgeReady ? 'SURGE' : `${Math.floor(energyPct)}%`}
        </span>
      </button>

      {/* HEAVY */}
      <button
        ref={heavyBtnRef}
        type="button"
        onMouseDown={handleButtonMouseDown('heavy')}
        style={{
          left: heavyPos.cx,
          top: heavyPos.cy,
          width: heavyPos.baseSize,
          height: heavyPos.baseSize,
          opacity: heavyPos.opacity * opacityMult,
          transform: `translate3d(-50%, -50%, 0) scale(${
            heavyPos.scale * (pressedBtns.heavy ? 0.91 : 1)
          })`,
        }}
        aria-label="Heavy attack"
        className={`pointer-events-auto absolute rounded-full border-2 flex flex-col items-center justify-center shadow-[0_5px_16px_rgba(0,0,0,0.48)] transition-transform duration-75 touch-none select-none cursor-pointer ${
          pressedBtns.heavy
            ? 'border-orange-300 bg-orange-500/45 text-orange-50 shadow-[0_0_20px_rgba(249,115,22,0.72)]'
            : 'border-[#05080a]/85 bg-[#12262e]/60 text-[#060b0e]/90 hover:border-orange-300/65'
        }`}
      >
        <span className="pointer-events-none absolute inset-1 rounded-full border border-white/14" />
        {heavyPos.icon !== 'label' && (
          <span
            className="w-[52%] h-[52%] flex items-center justify-center"
            style={
              isHeavyCustomIcon && !pressedBtns.heavy
                ? {color: '#fb923c'}
                : undefined
            }
          >
            <TouchButtonIcon icon={heavyPos.icon} className="w-full h-full" />
          </span>
        )}
        <span
          className={`font-display font-extrabold tracking-wider uppercase text-amber-50/92 leading-none ${
            heavyPos.icon === 'label' ? 'text-[10px]' : 'text-[8.5px]'
          }`}
        >
          HEAVY
        </span>
      </button>
    </div>
  );
}
