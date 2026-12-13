import {useEffect, useState} from 'react';

export type TouchUiPreference = 'auto' | 'on' | 'off';

export const TOUCH_UI_STORAGE_KEY = 'shadow_elements_touch_ui_pref';
export const TOUCH_LAYOUT_STORAGE_KEY = 'shadow_elements_touch_layout_v1';
export const TOUCH_LAYOUT_SLOTS_STORAGE_KEY = 'shadow_elements_touch_layout_slots_v1';

export type TouchLayoutSlotId = 'slot1' | 'slot2' | 'slot3';

export const TOUCH_LAYOUT_SLOT_META: ReadonlyArray<{
  id: TouchLayoutSlotId;
  label: string;
  shortLabel: string;
}> = [
  {id: 'slot1', label: 'Slot 1: Standard 2-Thumb', shortLabel: 'Slot 1: 2-Thumb'},
  {id: 'slot2', label: 'Slot 2: 3-Finger Claw', shortLabel: 'Slot 2: 3-Claw'},
  {id: 'slot3', label: 'Slot 3: Custom', shortLabel: 'Slot 3: Custom'},
];

export type TouchSpacing = 'compact' | 'standard' | 'wide';
export type TouchJoystickMode = 'fixed' | 'floating';

export const TOUCH_JOYSTICK_DEADZONE_MIN = 0.1;
export const TOUCH_JOYSTICK_DEADZONE_MAX = 0.35;
export const TOUCH_JOYSTICK_DEADZONE_DEFAULT = 0.18;

export type CustomizableTouchControlId =
  | 'joystick'
  | 'dash'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'grapple'
  | 'kick'
  | 'light'
  | 'dodge'
  | 'surge'
  | 'heavy';

export type TouchActionButtonId = Exclude<CustomizableTouchControlId, 'joystick'>;

export type TouchButtonIconId =
  | 'fist'
  | 'katana'
  | 'kick'
  | 'shuriken'
  | 'dash'
  | 'flame'
  | 'cleave'
  | 'lightning'
  | 'lotus'
  | 'label';

export const CUSTOMIZABLE_TOUCH_CONTROL_IDS: readonly CustomizableTouchControlId[] = [
  'joystick',
  'dash',
  'skill1',
  'skill2',
  'skill3',
  'grapple',
  'kick',
  'light',
  'dodge',
  'surge',
  'heavy',
];

export const TOUCH_ICON_CHOICES: readonly {
  id: TouchButtonIconId;
  label: string;
}[] = [
  {id: 'fist', label: 'Iron Fist'},
  {id: 'katana', label: 'Katana Slash'},
  {id: 'kick', label: 'Crescent Kick'},
  {id: 'shuriken', label: 'Grapple Star'},
  {id: 'dash', label: 'Shadow Dash'},
  {id: 'flame', label: 'Flame Burst'},
  {id: 'cleave', label: 'Heavy Cleave'},
  {id: 'lightning', label: 'Lightning Bolt'},
  {id: 'lotus', label: 'Lotus Spirit'},
  {id: 'label', label: 'Text Label'},
];

const VALID_ICON_IDS = new Set<string>(TOUCH_ICON_CHOICES.map((c) => c.id));

export const DEFAULT_TOUCH_CONTROL_ICONS: Record<
  TouchActionButtonId,
  TouchButtonIconId
> = {
  dash: 'dash',
  light: 'fist',
  heavy: 'katana',
  kick: 'kick',
  grapple: 'shuriken',
  dodge: 'dash',
  surge: 'flame',
  skill1: 'label',
  skill2: 'label',
  skill3: 'label',
};

export interface TouchControlMeta {
  id: CustomizableTouchControlId;
  label: string;
  shortLabel: string;
  sizeTier: 'dpad' | 'primary' | 'util';
  ringColor: string;
  inheritRingColor: boolean;
}

export const TOUCH_CONTROL_META: Record<CustomizableTouchControlId, TouchControlMeta> = {
  joystick: {
    id: 'joystick',
    label: 'Left Virtual Joystick',
    shortLabel: 'Joystick',
    sizeTier: 'dpad',
    ringColor: '#f59e0b',
    inheritRingColor: false,
  },
  dash: {
    id: 'dash',
    label: '1-Tap Dash',
    shortLabel: 'DASH',
    sizeTier: 'util',
    ringColor: '#38bdf8',
    inheritRingColor: true,
  },
  skill1: {
    id: 'skill1',
    label: 'Skill 1',
    shortLabel: 'SK 1',
    sizeTier: 'util',
    ringColor: '#38bdf8',
    inheritRingColor: true,
  },
  skill2: {
    id: 'skill2',
    label: 'Skill 2',
    shortLabel: 'SK 2',
    sizeTier: 'util',
    ringColor: '#fb923c',
    inheritRingColor: true,
  },
  skill3: {
    id: 'skill3',
    label: 'Skill 3',
    shortLabel: 'SK 3',
    sizeTier: 'util',
    ringColor: '#e879f9',
    inheritRingColor: true,
  },
  grapple: {
    id: 'grapple',
    label: 'Throw / Grab',
    shortLabel: 'THROW',
    sizeTier: 'util',
    ringColor: '#e879f9',
    inheritRingColor: false,
  },
  kick: {
    id: 'kick',
    label: 'Kick Attack',
    shortLabel: 'KICK',
    sizeTier: 'primary',
    ringColor: '#fb7185',
    inheritRingColor: false,
  },
  light: {
    id: 'light',
    label: 'Light Attack',
    shortLabel: 'LIGHT',
    sizeTier: 'primary',
    ringColor: '#fcd34d',
    inheritRingColor: false,
  },
  dodge: {
    id: 'dodge',
    label: 'Shadow-Step Dodge',
    shortLabel: 'DODGE',
    sizeTier: 'util',
    ringColor: '#2dd4bf',
    inheritRingColor: true,
  },
  surge: {
    id: 'surge',
    label: 'Elemental Surge',
    shortLabel: 'SURGE',
    sizeTier: 'primary',
    ringColor: '#fbbf24',
    inheritRingColor: true,
  },
  heavy: {
    id: 'heavy',
    label: 'Heavy Attack',
    shortLabel: 'HEAVY',
    sizeTier: 'primary',
    ringColor: '#fb923c',
    inheritRingColor: false,
  },
};

export interface TouchControlItemConfig {
  /** Scale multiplier from 0.65 (65%) to 1.50 (150%) */
  scale: number;
  /** Opacity from 0.20 (20%) to 1.00 (100%) */
  opacity: number;
  /** Custom normalized viewport center X in [0.04..0.96], or null for exact default screenshot layout */
  xPct: number | null;
  /** Custom normalized viewport center Y in [0.06..0.94], or null for exact default screenshot layout */
  yPct: number | null;
  /** Selected SVG icon (or 'label' for text label only) */
  icon: TouchButtonIconId;
}

export interface TouchLayoutConfig {
  version: 2;
  /** Global baseline scale synced when Apply to All is used (0.65 to 1.50) */
  scale: number;
  /** Global baseline opacity synced when Apply to All is used (0.20 to 1.00) */
  opacity: number;
  spacing: TouchSpacing;
  /** Virtual joystick radial deadzone as a fraction of pad radius (0.10 to 0.35, default 0.18) */
  joystickDeadzone: number;
  /** Virtual joystick anchor behavior: fixed anchor vs floating under initial touch */
  joystickMode: TouchJoystickMode;
  /** Optional 1-tap horizontal DASH button toggle (Mobile & Tablet only, default OFF) */
  showDashButton?: boolean;
  controls: Record<CustomizableTouchControlId, TouchControlItemConfig>;
}

export const TOUCH_SCALE_MIN = 0.65;
export const TOUCH_SCALE_MAX = 1.5;
export const TOUCH_OPACITY_MIN = 0.2;
export const TOUCH_OPACITY_MAX = 1.0;

export function hasCoarseOrTouchInput(): boolean {
  if (typeof window === 'undefined') return false;
  let coarse = false;
  if (typeof window.matchMedia === 'function') {
    try {
      coarse =
        window.matchMedia('(pointer: coarse)').matches ||
        window.matchMedia('(any-pointer: coarse)').matches;
    } catch {
      coarse = false;
    }
  }
  const maxTouchPoints =
    typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0;
  return coarse || maxTouchPoints > 0;
}

/**
 * Unified Mobile & Tablet detection:
 * - Mobile/Tablet whenever coarse/touch input is present OR short edge <= 1024px
 *   (stays true across both Portrait and Landscape even when Landscape width > 1024px).
 * - Desktop UI ONLY when fine pointer (!coarse && maxTouchPoints === 0) AND short edge > 1024px.
 */
export function isTouchMobileOrTablet(): boolean {
  if (typeof window === 'undefined') return false;
  const shortEdge = Math.min(window.innerWidth, window.innerHeight);
  return hasCoarseOrTouchInput() || shortEdge <= 1024;
}

export function isDesktopClassDevice(): boolean {
  return typeof window !== 'undefined' && !isTouchMobileOrTablet();
}

export function isMobileOrTabletViewport(): boolean {
  return isTouchMobileOrTablet();
}

export function syncDocumentDeviceMode(): boolean {
  const mobile = isTouchMobileOrTablet();
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    const root = document.documentElement;
    root.dataset.deviceMode = mobile ? 'mobile' : 'desktop';
    root.dataset.viewportOrientation =
      window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
  }
  return mobile;
}

let globalDeviceModeListenersBound = false;
function ensureGlobalDeviceModeSync(): void {
  if (typeof window === 'undefined') return;
  syncDocumentDeviceMode();
  if (globalDeviceModeListenersBound) return;
  globalDeviceModeListenersBound = true;
  const sync = () => {
    syncDocumentDeviceMode();
  };
  const onOrientation = () => {
    sync();
    window.requestAnimationFrame(sync);
    window.setTimeout(sync, 120);
  };
  window.addEventListener('resize', sync, {passive: true});
  window.addEventListener('orientationchange', onOrientation, {passive: true});
  window.visualViewport?.addEventListener('resize', sync, {passive: true});
  if (typeof window.matchMedia === 'function') {
    for (const q of ['(pointer: coarse)', '(any-pointer: coarse)']) {
      try {
        window.matchMedia(q).addEventListener?.('change', sync);
      } catch {
        // Ignore unsupported media query listeners
      }
    }
  }
}

if (typeof window !== 'undefined') {
  ensureGlobalDeviceModeSync();
}

export function useIsMobileOrTabletViewport(): boolean {
  const [matches, setMatches] = useState<boolean>(() => syncDocumentDeviceMode());

  useEffect(() => {
    ensureGlobalDeviceModeSync();
    let timerId: number | null = null;
    let rafId: number | null = null;
    const update = () => setMatches(syncDocumentDeviceMode());
    const onOrientation = () => {
      update();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(update);
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(update, 120);
    };
    update();
    if (typeof window === 'undefined') return;
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', onOrientation);
    window.visualViewport?.addEventListener('resize', update);
    const mqs: MediaQueryList[] = [];
    if (typeof window.matchMedia === 'function') {
      for (const q of ['(pointer: coarse)', '(any-pointer: coarse)']) {
        try {
          const mq = window.matchMedia(q);
          mq.addEventListener?.('change', update);
          mqs.push(mq);
        } catch {
          // Ignore unsupported media query
        }
      }
    }
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', onOrientation);
      window.visualViewport?.removeEventListener('resize', update);
      for (const mq of mqs) {
        mq.removeEventListener?.('change', update);
      }
    };
  }, []);

  return matches;
}

function clampScale(val: unknown, fallback = 1): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.round(Math.max(TOUCH_SCALE_MIN, Math.min(TOUCH_SCALE_MAX, num)) * 100) / 100;
}

function clampOpacity(val: unknown, fallback = 0.92): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.round(Math.max(TOUCH_OPACITY_MIN, Math.min(TOUCH_OPACITY_MAX, num)) * 100) / 100;
}

function clampCoordPct(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  return Math.round(Math.max(min, Math.min(max, val)) * 10000) / 10000;
}

function clampJoystickDeadzone(val: unknown, fallback = TOUCH_JOYSTICK_DEADZONE_DEFAULT): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return (
    Math.round(
      Math.max(TOUCH_JOYSTICK_DEADZONE_MIN, Math.min(TOUCH_JOYSTICK_DEADZONE_MAX, num)) * 100,
    ) / 100
  );
}

function defaultIconForControl(id: CustomizableTouchControlId): TouchButtonIconId {
  if (id === 'joystick') return 'dash';
  return DEFAULT_TOUCH_CONTROL_ICONS[id];
}

export function createDefaultTouchLayout(): TouchLayoutConfig {
  return {
    version: 2,
    scale: 1,
    opacity: 0.92,
    spacing: 'standard',
    joystickDeadzone: TOUCH_JOYSTICK_DEADZONE_DEFAULT,
    joystickMode: 'fixed',
    showDashButton: false,
    controls: {
      joystick: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'dash'},
      dash: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'dash'},
      skill1: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'label'},
      skill2: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'label'},
      skill3: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'label'},
      grapple: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'shuriken'},
      kick: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'kick'},
      light: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'fist'},
      dodge: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'dash'},
      surge: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'flame'},
      heavy: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'katana'},
    },
  };
}

export function createClaw3FingerTouchLayout(): TouchLayoutConfig {
  return {
    version: 2,
    scale: 1,
    opacity: 0.92,
    spacing: 'standard',
    joystickDeadzone: TOUCH_JOYSTICK_DEADZONE_DEFAULT,
    joystickMode: 'fixed',
    showDashButton: false,
    controls: {
      joystick: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'dash'},
      dash: {scale: 0.95, opacity: 0.92, xPct: 0.67, yPct: 0.85, icon: 'dash'},
      // Upper-right index-finger zone (clear of top HUD HP bars & top-right action buttons)
      skill1: {scale: 0.95, opacity: 0.92, xPct: 0.74, yPct: 0.27, icon: 'label'},
      skill2: {scale: 0.95, opacity: 0.92, xPct: 0.81, yPct: 0.24, icon: 'label'},
      skill3: {scale: 0.95, opacity: 0.92, xPct: 0.88, yPct: 0.27, icon: 'label'},
      dodge: {scale: 1.0, opacity: 0.92, xPct: 0.93, yPct: 0.37, icon: 'dash'},
      // Lower-right thumb arc
      grapple: {scale: 0.95, opacity: 0.92, xPct: 0.74, yPct: 0.69, icon: 'shuriken'},
      kick: {scale: 1.0, opacity: 0.92, xPct: 0.78, yPct: 0.85, icon: 'kick'},
      light: {scale: 1.1, opacity: 0.95, xPct: 0.86, yPct: 0.85, icon: 'fist'},
      surge: {scale: 1.05, opacity: 0.95, xPct: 0.86, yPct: 0.65, icon: 'flame'},
      heavy: {scale: 1.05, opacity: 0.95, xPct: 0.93, yPct: 0.76, icon: 'katana'},
    },
  };
}

export function createDefaultLayoutForSlot(slot: TouchLayoutSlotId): TouchLayoutConfig {
  if (slot === 'slot2') {
    return createClaw3FingerTouchLayout();
  }
  return createDefaultTouchLayout();
}

export const DEFAULT_TOUCH_LAYOUT: TouchLayoutConfig = createDefaultTouchLayout();

export function cloneTouchLayout(src: TouchLayoutConfig): TouchLayoutConfig {
  const copy = createDefaultTouchLayout();
  copy.scale = src.scale;
  copy.opacity = src.opacity;
  copy.spacing = src.spacing;
  copy.joystickDeadzone = clampJoystickDeadzone(src.joystickDeadzone);
  copy.joystickMode = src.joystickMode === 'floating' ? 'floating' : 'fixed';
  copy.showDashButton = Boolean(src.showDashButton);
  for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
    const id = CUSTOMIZABLE_TOUCH_CONTROL_IDS[i];
    const item = src.controls[id];
    copy.controls[id] = {
      scale: item.scale,
      opacity: item.opacity,
      xPct: item.xPct,
      yPct: item.yPct,
      icon: item.icon,
    };
  }
  return copy;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

export function clampTouchLayout(raw: unknown): TouchLayoutConfig {
  const defaults = createDefaultTouchLayout();
  if (!isPlainObject(raw)) return defaults;

  const baseScale = clampScale(raw.scale, 1);
  const baseOpacity = clampOpacity(raw.opacity, 0.92);
  const spacing: TouchSpacing =
    raw.spacing === 'compact' || raw.spacing === 'wide' || raw.spacing === 'standard'
      ? raw.spacing
      : 'standard';
  const joystickDeadzone = clampJoystickDeadzone(raw.joystickDeadzone);
  const joystickMode: TouchJoystickMode =
    raw.joystickMode === 'floating' ? 'floating' : 'fixed';

  const showDashButton = Boolean(raw.showDashButton);

  const rawControls = isPlainObject(raw.controls) ? raw.controls : null;
  const controls = defaults.controls;

  for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
    const id = CUSTOMIZABLE_TOUCH_CONTROL_IDS[i];
    const rawItem =
      rawControls && Object.prototype.hasOwnProperty.call(rawControls, id) && isPlainObject(rawControls[id])
        ? rawControls[id]
        : null;
    const defIcon = defaultIconForControl(id);
    if (!rawItem) {
      controls[id] = {
        scale: baseScale,
        opacity: baseOpacity,
        xPct: null,
        yPct: null,
        icon: defIcon,
      };
      continue;
    }
    const rawIcon = typeof rawItem.icon === 'string' && VALID_ICON_IDS.has(rawItem.icon)
      ? (rawItem.icon as TouchButtonIconId)
      : defIcon;
    controls[id] = {
      scale: clampScale(rawItem.scale, baseScale),
      opacity: clampOpacity(rawItem.opacity, baseOpacity),
      xPct: clampCoordPct(rawItem.xPct, 0.04, 0.96),
      yPct: clampCoordPct(rawItem.yPct, 0.08, 0.94),
      icon: id === 'joystick' ? 'dash' : rawIcon,
    };
  }

  return {
    version: 2,
    scale: baseScale,
    opacity: baseOpacity,
    spacing,
    joystickDeadzone,
    joystickMode,
    showDashButton,
    controls,
  };
}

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

export function loadTouchLayoutConfig(): TouchLayoutConfig {
  if (typeof window === 'undefined') return createDefaultTouchLayout();
  try {
    const raw = window.localStorage.getItem(TOUCH_LAYOUT_STORAGE_KEY);
    if (!raw) return createDefaultTouchLayout();
    return clampTouchLayout(JSON.parse(raw));
  } catch {
    return createDefaultTouchLayout();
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

export interface TouchLayoutSlotsStore {
  version: 1;
  activeSlot: TouchLayoutSlotId;
  slots: Record<TouchLayoutSlotId, TouchLayoutConfig>;
}

function isTouchLayoutSlotId(val: unknown): val is TouchLayoutSlotId {
  return val === 'slot1' || val === 'slot2' || val === 'slot3';
}

export function loadTouchLayoutSlotsStore(): TouchLayoutSlotsStore {
  const defaultStore = (): TouchLayoutSlotsStore => ({
    version: 1,
    activeSlot: 'slot1',
    slots: {
      slot1: createDefaultTouchLayout(),
      slot2: createClaw3FingerTouchLayout(),
      slot3: createDefaultTouchLayout(),
    },
  });

  if (typeof window === 'undefined') return defaultStore();

  try {
    const raw = window.localStorage.getItem(TOUCH_LAYOUT_SLOTS_STORAGE_KEY);
    if (!raw) {
      const migrated = defaultStore();
      migrated.slots.slot1 = loadTouchLayoutConfig();
      return migrated;
    }
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return defaultStore();
    const activeSlot: TouchLayoutSlotId = isTouchLayoutSlotId(parsed.activeSlot)
      ? parsed.activeSlot
      : 'slot1';
    const rawSlots = isPlainObject(parsed.slots) ? parsed.slots : null;
    return {
      version: 1,
      activeSlot,
      slots: {
        slot1:
          rawSlots && isPlainObject(rawSlots.slot1)
            ? clampTouchLayout(rawSlots.slot1)
            : createDefaultTouchLayout(),
        slot2:
          rawSlots && isPlainObject(rawSlots.slot2)
            ? clampTouchLayout(rawSlots.slot2)
            : createClaw3FingerTouchLayout(),
        slot3:
          rawSlots && isPlainObject(rawSlots.slot3)
            ? clampTouchLayout(rawSlots.slot3)
            : createDefaultTouchLayout(),
      },
    };
  } catch {
    return defaultStore();
  }
}

export function saveTouchLayoutSlotsStore(store: TouchLayoutSlotsStore): void {
  if (typeof window === 'undefined') return;
  try {
    const clean: TouchLayoutSlotsStore = {
      version: 1,
      activeSlot: isTouchLayoutSlotId(store.activeSlot) ? store.activeSlot : 'slot1',
      slots: {
        slot1: clampTouchLayout(store.slots.slot1),
        slot2: clampTouchLayout(store.slots.slot2),
        slot3: clampTouchLayout(store.slots.slot3),
      },
    };
    window.localStorage.setItem(TOUCH_LAYOUT_SLOTS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage write errors
  }
}

const TOUCH_LAYOUT_CODE_PREFIX = 'SELC1:';
const MAX_TOUCH_LAYOUT_CODE_LENGTH = 8192;

function encodeLayoutUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeLayoutUtf8Base64(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function stripUnsafeLayoutKeys(obj: unknown, depth = 0): unknown {
  if (depth > 5) return undefined;
  if (
    obj === null ||
    typeof obj === 'string' ||
    typeof obj === 'number' ||
    typeof obj === 'boolean'
  ) {
    return typeof obj === 'number' && !Number.isFinite(obj) ? 0 : obj;
  }
  if (isPlainObject(obj)) {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
        continue;
      }
      const nextVal = stripUnsafeLayoutKeys(v, depth + 1);
      if (nextVal !== undefined) {
        clean[k] = nextVal;
      }
    }
    return clean;
  }
  return undefined;
}

export function exportTouchLayoutCode(layout: TouchLayoutConfig): string {
  const clean = clampTouchLayout(layout);
  return TOUCH_LAYOUT_CODE_PREFIX + encodeLayoutUtf8Base64(JSON.stringify(clean));
}

export function importTouchLayoutCode(
  inputRaw: string,
): {ok: true; layout: TouchLayoutConfig} | {ok: false; error: string} {
  const trimmed = (inputRaw || '').trim();
  if (!trimmed) {
    return {ok: false, error: 'Please paste a layout share code first.'};
  }
  if (trimmed.length > MAX_TOUCH_LAYOUT_CODE_LENGTH) {
    return {ok: false, error: 'Layout share code is too long or corrupted.'};
  }

  let parsed: unknown;
  try {
    const jsonStr = trimmed.startsWith(TOUCH_LAYOUT_CODE_PREFIX)
      ? decodeLayoutUtf8Base64(trimmed.slice(TOUCH_LAYOUT_CODE_PREFIX.length))
      : trimmed.startsWith('{')
        ? trimmed
        : decodeLayoutUtf8Base64(trimmed);
    parsed = JSON.parse(jsonStr);
  } catch {
    return {
      ok: false,
      error: 'Invalid layout share code. Make sure the full SELC1 code was copied.',
    };
  }

  const safe = stripUnsafeLayoutKeys(parsed);
  if (!isPlainObject(safe) || !isPlainObject(safe.controls)) {
    return {
      ok: false,
      error: 'Unrecognized layout code structure.',
    };
  }

  let validControlCount = 0;
  for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
    const id = CUSTOMIZABLE_TOUCH_CONTROL_IDS[i];
    if (Object.prototype.hasOwnProperty.call(safe.controls, id) && isPlainObject(safe.controls[id])) {
      validControlCount++;
    }
  }
  if (validControlCount === 0) {
    return {
      ok: false,
      error: 'Layout code contains no valid touch control definitions.',
    };
  }

  return {
    ok: true,
    layout: clampTouchLayout(safe),
  };
}

export interface TouchViewportMetrics {
  vw: number;
  vh: number;
  dpad: number;
  nub: number;
  primary: number;
  util: number;
  gap: number;
}

export function computeTouchMetrics(
  vw = typeof window !== 'undefined' ? window.innerWidth : 844,
  vh = typeof window !== 'undefined' ? window.innerHeight : 390,
): TouchViewportMetrics {
  const vmin = Math.min(vw, vh);
  const dpad = Math.max(88, Math.min(138, Math.round(vmin * 0.27)));
  const nub = Math.max(32, Math.round(dpad * 0.36));
  const primary = Math.max(42, Math.min(66, Math.round(vmin * 0.13)));
  const util = Math.max(38, Math.min(58, Math.round(vmin * 0.112)));
  const gap = vmin < 400 ? 6 : vmin < 520 ? 8 : 10;
  return {vw, vh, dpad, nub, primary, util, gap};
}

export interface ResolvedTouchControlPos {
  id: CustomizableTouchControlId;
  cx: number;
  cy: number;
  baseSize: number;
  scale: number;
  scaledSize: number;
  opacity: number;
  icon: TouchButtonIconId;
  isCustomPos: boolean;
}

export interface SafeViewportInsets {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

let safeInsetProbeEl: HTMLDivElement | null = null;
export function readSafeViewportInsets(): SafeViewportInsets {
  if (typeof document === 'undefined' || !document.body) {
    return {top: 0, right: 0, bottom: 0, left: 0};
  }
  if (!safeInsetProbeEl) {
    safeInsetProbeEl = document.createElement('div');
    safeInsetProbeEl.setAttribute('aria-hidden', 'true');
    safeInsetProbeEl.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top,0px);' +
      'padding-right:env(safe-area-inset-right,0px);' +
      'padding-bottom:env(safe-area-inset-bottom,0px);' +
      'padding-left:env(safe-area-inset-left,0px);';
    document.body.appendChild(safeInsetProbeEl);
  }
  const cs = window.getComputedStyle(safeInsetProbeEl);
  return {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
}

export function resolveSafeBoundsForControl(
  scaledSize: number,
  vw: number,
  vh: number,
  insets?: SafeViewportInsets,
  extraTopMargin = 12,
): {minX: number; maxX: number; minY: number; maxY: number} {
  const r = scaledSize * 0.5;
  const edgePad = 8;
  const leftPad = Math.max(edgePad, insets?.left ?? 0);
  const rightPad = Math.max(edgePad, insets?.right ?? 0);
  const topPad = Math.max(extraTopMargin, insets?.top ?? 0);
  const bottomPad = Math.max(edgePad, insets?.bottom ?? 0);

  const minX = Math.min(vw * 0.5, leftPad + r);
  const maxX = Math.max(minX, vw - rightPad - r);
  const minY = Math.min(vh * 0.5, topPad + r);
  const maxY = Math.max(minY, vh - bottomPad - r);
  return {minX, maxX, minY, maxY};
}

export function resolveAllControlPositions(
  layout: TouchLayoutConfig,
  metrics: TouchViewportMetrics,
  insets?: SafeViewportInsets,
  extraTopMargin = 12,
): Record<CustomizableTouchControlId, ResolvedTouchControlPos> {
  const {vw, vh, dpad, primary, util, gap} = metrics;
  const spacingMult =
    layout.spacing === 'compact' ? 0.65 : layout.spacing === 'wide' ? 1.55 : 1;
  const edgeRemPx =
    layout.spacing === 'compact' ? 7.2 : layout.spacing === 'wide' ? 21.6 : 12;

  const padLeft = Math.max(edgeRemPx, insets?.left ?? 0);
  const padRight = Math.max(edgeRemPx, insets?.right ?? 0);
  const padBottom = Math.max(edgeRemPx, insets?.bottom ?? 0);

  const baseGap = Math.max(4, Math.round(gap * spacingMult));
  const skillBaseGap = Math.max(4, baseGap - 2);

  const c = layout.controls;

  // Dynamic breathing factor when controls in the default right cluster scale above 1.0,
  // preserving 1:1 screenshot geometry at scale === 1.0 while preventing ugly overlap at 150%
  const col3MaxScale = Math.max(1, c.dodge.scale, c.surge.scale, c.heavy.scale);
  const col2MaxScale = Math.max(1, c.grapple.scale, c.kick.scale, c.light.scale);
  const col1MaxScale = Math.max(1, c.skill1.scale, c.skill2.scale, c.skill3.scale);

  const col3RadiusX = (primary * c.heavy.scale + primary * c.surge.scale) * 0.25;
  const col2RadiusX = (primary * c.light.scale + primary * c.kick.scale) * 0.25;
  const col1RadiusX = util * col1MaxScale * 0.5;

  const col3RightClear = Math.max(
    primary * 0.5,
    primary * Math.max(c.dodge.scale, c.surge.scale, c.heavy.scale) * 0.5,
  );
  const col3X = vw - padRight - col3RightClear;
  const col2X =
    col3X -
    (Math.max(primary * 0.5, col3RadiusX) +
      baseGap +
      Math.max(primary * 0.5, col2RadiusX));
  const col1X =
    col2X -
    (Math.max(primary * 0.5, col2RadiusX) +
      baseGap +
      Math.max(util * 0.5, col1RadiusX));

  // Column 3 (rightmost): HEAVY, SURGE, DODGE
  const heavyY =
    vh - padBottom - primary * Math.max(1, c.heavy.scale) * 0.5;
  const surgeY =
    heavyY -
    (primary * Math.max(1, c.heavy.scale) * 0.5 +
      baseGap * col3MaxScale +
      primary * Math.max(1, c.surge.scale) * 0.5);
  const dodgeY =
    surgeY -
    (primary * Math.max(1, c.surge.scale) * 0.5 +
      baseGap * col3MaxScale +
      util * Math.max(1, c.dodge.scale) * 0.5);

  // Column 2 (middle): LIGHT, KICK, THROW
  const lightY =
    vh - padBottom - primary * Math.max(1, c.light.scale) * 0.5;
  const kickY =
    lightY -
    (primary * Math.max(1, c.light.scale) * 0.5 +
      baseGap * col2MaxScale +
      primary * Math.max(1, c.kick.scale) * 0.5);
  const grappleY =
    kickY -
    (primary * Math.max(1, c.kick.scale) * 0.5 +
      baseGap * col2MaxScale +
      util * Math.max(1, c.grapple.scale) * 0.5);

  // Column 1 (skills): SK 1, SK 2, SK 3
  const skill1Y =
    vh - padBottom - util * Math.max(1, c.skill1.scale) * 0.5;
  const skill2Y =
    skill1Y -
    (util * Math.max(1, c.skill1.scale) * 0.5 +
      skillBaseGap * col1MaxScale +
      util * Math.max(1, c.skill2.scale) * 0.5);
  const skill3Y =
    skill2Y -
    (util * Math.max(1, c.skill2.scale) * 0.5 +
      skillBaseGap * col1MaxScale +
      util * Math.max(1, c.skill3.scale) * 0.5);

  // Optional 1-Tap DASH button sits cleanly to the left of SK 1 on the bottom row
  const dashRadiusX = util * Math.max(1, c.dash.scale) * 0.5;
  const dashX =
    col1X - (Math.max(util * 0.5, col1RadiusX) + baseGap + dashRadiusX);
  const dashY = vh - padBottom - util * Math.max(1, c.dash.scale) * 0.5;

  // Left Virtual Joystick (with 18px bottom space for "Auto-Guard · 2x Dash" caption)
  const joyCaptionH = 18;
  const joyHalf = dpad * Math.max(1, c.joystick.scale) * 0.5;
  const joyX = padLeft + joyHalf;
  const joyY = vh - padBottom - joyCaptionH - joyHalf;

  const defaultCenters: Record<CustomizableTouchControlId, {cx: number; cy: number; baseSize: number}> = {
    joystick: {cx: joyX, cy: joyY, baseSize: dpad},
    dash: {cx: dashX, cy: dashY, baseSize: util},
    skill1: {cx: col1X, cy: skill1Y, baseSize: util},
    skill2: {cx: col1X, cy: skill2Y, baseSize: util},
    skill3: {cx: col1X, cy: skill3Y, baseSize: util},
    grapple: {cx: col2X, cy: grappleY, baseSize: util},
    kick: {cx: col2X, cy: kickY, baseSize: primary},
    light: {cx: col2X, cy: lightY, baseSize: primary},
    dodge: {cx: col3X, cy: dodgeY, baseSize: util},
    surge: {cx: col3X, cy: surgeY, baseSize: primary},
    heavy: {cx: col3X, cy: heavyY, baseSize: primary},
  };

  const resolved = {} as Record<CustomizableTouchControlId, ResolvedTouchControlPos>;
  for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
    const id = CUSTOMIZABLE_TOUCH_CONTROL_IDS[i];
    const item = c[id];
    const def = defaultCenters[id];
    const scaledSize = def.baseSize * item.scale;
    const isCustomPos = item.xPct !== null && item.yPct !== null;
    const rawCx = isCustomPos ? (item.xPct as number) * vw : def.cx;
    const rawCy = isCustomPos ? (item.yPct as number) * vh : def.cy;

    const bounds = resolveSafeBoundsForControl(
      scaledSize,
      vw,
      vh,
      insets,
      extraTopMargin,
    );
    const cx = Math.max(bounds.minX, Math.min(bounds.maxX, rawCx));
    const cy = Math.max(bounds.minY, Math.min(bounds.maxY, rawCy));

    resolved[id] = {
      id,
      cx,
      cy,
      baseSize: def.baseSize,
      scale: item.scale,
      scaledSize,
      opacity: item.opacity,
      icon: item.icon,
      isCustomPos,
    };
  }

  return resolved;
}

export function mirrorTouchLayout(
  src: TouchLayoutConfig,
  metrics: TouchViewportMetrics,
  insets?: SafeViewportInsets,
  extraTopMargin = 12,
): TouchLayoutConfig {
  const resolved = resolveAllControlPositions(src, metrics, insets, extraTopMargin);
  const next = cloneTouchLayout(src);
  const vw = Math.max(1, metrics.vw);
  const vh = Math.max(1, metrics.vh);
  for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
    const id = CUSTOMIZABLE_TOUCH_CONTROL_IDS[i];
    const pos = resolved[id];
    const bounds = resolveSafeBoundsForControl(
      pos.scaledSize,
      vw,
      vh,
      insets,
      extraTopMargin,
    );
    const mirroredCx = Math.max(bounds.minX, Math.min(bounds.maxX, vw - pos.cx));
    const safeCy = Math.max(bounds.minY, Math.min(bounds.maxY, pos.cy));
    next.controls[id].xPct = clampCoordPct(mirroredCx / vw, 0.04, 0.96);
    next.controls[id].yPct = clampCoordPct(safeCy / vh, 0.08, 0.94);
  }
  return next;
}

export function countCustomTouchOverrides(layout: TouchLayoutConfig): number {
  let count = 0;
  if (
    Math.abs((layout.joystickDeadzone ?? TOUCH_JOYSTICK_DEADZONE_DEFAULT) - TOUCH_JOYSTICK_DEADZONE_DEFAULT) >
    0.005
  ) {
    count++;
  }
  if (layout.joystickMode === 'floating') {
    count++;
  }
  if (layout.showDashButton) {
    count++;
  }
  for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
    const id = CUSTOMIZABLE_TOUCH_CONTROL_IDS[i];
    if (id === 'dash' && !layout.showDashButton) continue;
    const item = layout.controls[id];
    const defIcon = defaultIconForControl(id);
    if (
      Math.abs(item.scale - 1) > 0.005 ||
      Math.abs(item.opacity - 0.92) > 0.005 ||
      item.xPct !== null ||
      item.yPct !== null ||
      (id !== 'joystick' && item.icon !== defIcon)
    ) {
      count++;
    }
  }
  return count;
}
