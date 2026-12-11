import {useEffect, useState} from 'react';

export type TouchUiPreference = 'auto' | 'on' | 'off';

export const TOUCH_UI_STORAGE_KEY = 'shadow_elements_touch_ui_pref';
export const TOUCH_LAYOUT_STORAGE_KEY = 'shadow_elements_touch_layout_v1';

export type TouchSpacing = 'compact' | 'standard' | 'wide';

export type CustomizableTouchControlId =
  | 'joystick'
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
  controls: Record<CustomizableTouchControlId, TouchControlItemConfig>;
}

export const TOUCH_SCALE_MIN = 0.65;
export const TOUCH_SCALE_MAX = 1.5;
export const TOUCH_OPACITY_MIN = 0.2;
export const TOUCH_OPACITY_MAX = 1.0;

export function isMobileOrTabletViewport(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(max-width: 1024px)').matches;
  }
  return window.innerWidth <= 1024;
}

export function useIsMobileOrTabletViewport(): boolean {
  const [matches, setMatches] = useState<boolean>(() => isMobileOrTabletViewport());

  useEffect(() => {
    const update = () => setMatches(isMobileOrTabletViewport());
    update();
    if (typeof window === 'undefined') return;
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(max-width: 1024px)')
        : null;
    mq?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mq?.removeEventListener?.('change', update);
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
    controls: {
      joystick: {scale: 1, opacity: 0.92, xPct: null, yPct: null, icon: 'dash'},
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

export const DEFAULT_TOUCH_LAYOUT: TouchLayoutConfig = createDefaultTouchLayout();

export function cloneTouchLayout(src: TouchLayoutConfig): TouchLayoutConfig {
  const copy = createDefaultTouchLayout();
  copy.scale = src.scale;
  copy.opacity = src.opacity;
  copy.spacing = src.spacing;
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

  // Left Virtual Joystick (with 18px bottom space for "Auto-Guard · 2x Dash" caption)
  const joyCaptionH = 18;
  const joyHalf = dpad * Math.max(1, c.joystick.scale) * 0.5;
  const joyX = padLeft + joyHalf;
  const joyY = vh - padBottom - joyCaptionH - joyHalf;

  const defaultCenters: Record<CustomizableTouchControlId, {cx: number; cy: number; baseSize: number}> = {
    joystick: {cx: joyX, cy: joyY, baseSize: dpad},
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

export function countCustomTouchOverrides(layout: TouchLayoutConfig): number {
  let count = 0;
  for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
    const id = CUSTOMIZABLE_TOUCH_CONTROL_IDS[i];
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
