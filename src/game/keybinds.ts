import {ComboHudMode, MatchMode} from './types';

export type KeybindAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'dodge'
  | 'light'
  | 'heavy'
  | 'kick'
  | 'grapple'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'surge';

export type KeybindProfileId = 'single' | 'p1' | 'p2';

export type KeybindMap = Record<KeybindAction, string>;

export interface KeybindConfig {
  single: KeybindMap;
  p1: KeybindMap;
  p2: KeybindMap;
}

export interface KeybindActionMeta {
  action: KeybindAction;
  label: string;
  hint: string;
}

export const KEYBIND_ACTION_LIST: KeybindActionMeta[] = [
  {action: 'left', label: 'Move Left', hint: 'Auto-Guard when Idle/Away · 2× Dash'},
  {action: 'right', label: 'Move Right', hint: 'Auto-Guard when Idle/Away · 2× Dash'},
  {action: 'up', label: 'Jump', hint: 'Leap over lows and shockwaves'},
  {action: 'down', label: 'Crouch', hint: 'Crouch Auto-Guard · Down+Heavy/Kick Low Sweep'},
  {action: 'dodge', label: 'Shadow-Step Dodge', hint: 'Invulnerable evade & phase-through (2.5s CD)'},
  {action: 'light', label: 'Light Attack', hint: 'Simple 3-tap auto-combo (tap ×3)'},
  {action: 'heavy', label: 'Heavy Attack', hint: 'Power strike · Down+Heavy Low Sweep'},
  {action: 'kick', label: 'Kick Attack', hint: 'Fast kick · Down+Kick Low Sweep'},
  {action: 'grapple', label: 'Throw / Grapple', hint: 'Close-range Guard Break'},
  {action: 'skill1', label: 'Skill 1 (10s CD)', hint: 'One-tap Signature Combo Skill 1'},
  {action: 'skill2', label: 'Skill 2 (13s CD)', hint: 'One-tap Signature Combo Skill 2'},
  {action: 'skill3', label: 'Skill 3 (16s CD)', hint: 'One-tap Signature Combo Skill 3'},
  {action: 'surge', label: 'Elemental Surge', hint: 'Unleash at 100% Surge energy'},
];

export const DEFAULT_KEYBINDS: KeybindConfig = {
  single: {
    left: 'KeyA',
    right: 'KeyD',
    up: 'KeyW',
    down: 'KeyS',
    dodge: 'ShiftLeft',
    light: 'KeyJ',
    heavy: 'KeyK',
    kick: 'KeyH',
    grapple: 'KeyY',
    skill1: 'KeyU',
    skill2: 'KeyI',
    skill3: 'KeyO',
    surge: 'KeyL',
  },
  p1: {
    left: 'KeyA',
    right: 'KeyD',
    up: 'KeyW',
    down: 'KeyS',
    dodge: 'ShiftLeft',
    light: 'KeyF',
    heavy: 'KeyG',
    kick: 'KeyV',
    grapple: 'KeyC',
    skill1: 'KeyU',
    skill2: 'KeyI',
    skill3: 'KeyO',
    surge: 'KeyH',
  },
  p2: {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    up: 'ArrowUp',
    down: 'ArrowDown',
    dodge: 'ControlRight',
    light: 'Numpad1',
    heavy: 'Numpad2',
    kick: 'Numpad0',
    grapple: 'Numpad7',
    skill1: 'Numpad4',
    skill2: 'Numpad5',
    skill3: 'Numpad6',
    surge: 'Numpad3',
  },
};

// Convenience fallback keys honored ONLY while an action remains on its factory default
// AND the fallback code has not been explicitly bound to any action in that profile.
export const SINGLE_LEGACY_FALLBACKS: Partial<Record<KeybindAction, string>> = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  dodge: 'Space',
  light: 'KeyZ',
  heavy: 'KeyX',
  kick: 'KeyV',
  surge: 'KeyC',
};

export const P2_LEGACY_FALLBACKS: Partial<Record<KeybindAction, string>> = {
  light: 'KeyJ',
  heavy: 'KeyK',
  kick: 'KeyM',
  surge: 'KeyL',
};

const STORAGE_KEY = 'shadow_elements_keybinds_v2';

function cloneDefaults(): KeybindConfig {
  return {
    single: {...DEFAULT_KEYBINDS.single},
    p1: {...DEFAULT_KEYBINDS.p1},
    p2: {...DEFAULT_KEYBINDS.p2},
  };
}

function sanitizeProfile(
  raw: unknown,
  fallback: KeybindMap,
): KeybindMap {
  const result: KeybindMap = {...fallback};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  const obj = raw as Record<string, unknown>;
  for (const {action} of KEYBIND_ACTION_LIST) {
    const val = obj[action];
    if (
      typeof val === 'string' &&
      val.length > 0 &&
      val !== 'Escape' &&
      val !== 'MetaLeft' &&
      val !== 'MetaRight'
    ) {
      result[action] = val;
    }
  }
  return result;
}

export function loadKeybinds(): KeybindConfig {
  const defaults = cloneDefaults();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaults;
    }
    const obj = parsed as Record<string, unknown>;
    return {
      single: sanitizeProfile(obj.single, defaults.single),
      p1: sanitizeProfile(obj.p1, defaults.p1),
      p2: sanitizeProfile(obj.p2, defaults.p2),
    };
  } catch {
    return defaults;
  }
}

export function saveKeybinds(config: KeybindConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage write errors
  }
}

export function resetProfileKeybinds(
  config: KeybindConfig,
  profile: KeybindProfileId,
): KeybindConfig {
  const next: KeybindConfig = {
    single: {...config.single},
    p1: {...config.p1},
    p2: {...config.p2},
  };
  next[profile] = {...DEFAULT_KEYBINDS[profile]};
  saveKeybinds(next);
  return next;
}

const SPECIAL_CODE_LABELS: Record<string, string> = {
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  Space: 'SPACE',
  Enter: 'ENTER',
  NumpadEnter: 'NUM ENTER',
  NumpadAdd: 'NUM +',
  NumpadSubtract: 'NUM -',
  NumpadMultiply: 'NUM *',
  NumpadDivide: 'NUM /',
  NumpadDecimal: 'NUM .',
  ShiftLeft: 'L SHIFT',
  ShiftRight: 'R SHIFT',
  ControlLeft: 'L CTRL',
  ControlRight: 'R CTRL',
  AltLeft: 'L ALT',
  AltRight: 'R ALT',
  Tab: 'TAB',
  Backspace: 'BACKSPACE',
  CapsLock: 'CAPS',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
};

export function formatKeyCode(code: string): string {
  if (!code) return '—';
  if (SPECIAL_CODE_LABELS[code]) return SPECIAL_CODE_LABELS[code];
  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  if (code.startsWith('Numpad') && code.length === 7) {
    return `NUM ${code.slice(6)}`;
  }
  return code.toUpperCase();
}

export function getProfileConflicts(
  config: KeybindConfig,
  profile: KeybindProfileId,
): Set<KeybindAction> {
  const conflicts = new Set<KeybindAction>();
  const target = config[profile];
  const entries = KEYBIND_ACTION_LIST.map((m) => ({
    action: m.action,
    code: target[m.action],
  }));

  // 1. Intra-profile duplicates
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      if (entries[i].code === entries[j].code) {
        conflicts.add(entries[i].action);
        conflicts.add(entries[j].action);
      }
    }
  }

  // 2. Cross-player collisions in Local 2-Player mode (P1 vs P2)
  if (profile === 'p1' || profile === 'p2') {
    const other = config[profile === 'p1' ? 'p2' : 'p1'];
    const otherCodes = new Set(Object.values(other));
    for (const item of entries) {
      if (otherCodes.has(item.code)) {
        conflicts.add(item.action);
      }
    }
  }

  return conflicts;
}

export function hasModeKeybindConflicts(
  config: KeybindConfig,
  mode: MatchMode,
): boolean {
  if (mode === 'local_pvp') {
    return (
      getProfileConflicts(config, 'p1').size > 0 ||
      getProfileConflicts(config, 'p2').size > 0
    );
  }
  return getProfileConflicts(config, 'single').size > 0;
}

export function isActionCodeMatch(
  code: string,
  action: KeybindAction,
  map: KeybindMap,
  defaultMap: KeybindMap,
  legacyFallbacks?: Partial<Record<KeybindAction, string>>,
): boolean {
  if (code === map[action]) return true;
  if (!legacyFallbacks) return false;
  const alt = legacyFallbacks[action];
  if (!alt || code !== alt) return false;
  // Only allow the legacy alias if this action is still on its factory default
  // and no action in this profile has explicitly bound the legacy code.
  if (map[action] !== defaultMap[action]) return false;
  return !Object.values(map).includes(alt);
}

export function isActionHeld(
  held: Set<string>,
  action: KeybindAction,
  map: KeybindMap,
  defaultMap: KeybindMap,
  legacyFallbacks?: Partial<Record<KeybindAction, string>>,
): boolean {
  if (held.has(map[action])) return true;
  if (!legacyFallbacks) return false;
  const alt = legacyFallbacks[action];
  if (!alt || !held.has(alt)) return false;
  if (map[action] !== defaultMap[action]) return false;
  return !Object.values(map).includes(alt);
}

export function getBoundKeySetForMode(
  config: KeybindConfig,
  mode: MatchMode,
): Set<string> {
  const set = new Set<string>();
  if (mode === 'local_pvp') {
    for (const code of Object.values(config.p1)) set.add(code);
    for (const code of Object.values(config.p2)) set.add(code);
    for (const [action, alt] of Object.entries(P2_LEGACY_FALLBACKS)) {
      if (alt && config.p2[action as KeybindAction] === DEFAULT_KEYBINDS.p2[action as KeybindAction]) {
        set.add(alt);
      }
    }
  } else {
    for (const code of Object.values(config.single)) set.add(code);
    for (const [action, alt] of Object.entries(SINGLE_LEGACY_FALLBACKS)) {
      if (alt && config.single[action as KeybindAction] === DEFAULT_KEYBINDS.single[action as KeybindAction]) {
        set.add(alt);
      }
    }
  }
  return set;
}

const COMBO_HUD_STORAGE_KEY = 'shadow_elements_combo_hud_v1';

export function loadComboHudMode(): ComboHudMode {
  if (typeof window === 'undefined') return 'full';
  try {
    const raw = window.localStorage.getItem(COMBO_HUD_STORAGE_KEY);
    if (raw === 'full' || raw === 'compact' || raw === 'off') {
      return raw;
    }
    return 'full';
  } catch {
    return 'full';
  }
}

export function saveComboHudMode(mode: ComboHudMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(COMBO_HUD_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write errors
  }
}

const AI_INPUT_DISPLAY_STORAGE_KEY = 'shadow_elements_ai_input_display_v1';

export function loadShowAiInputDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(AI_INPUT_DISPLAY_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveShowAiInputDisplay(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      AI_INPUT_DISPLAY_STORAGE_KEY,
      enabled ? 'on' : 'off',
    );
  } catch {
    // Ignore storage write errors
  }
}

const FPS_COUNTER_STORAGE_KEY = 'shadow_elements_fps_counter_v1';

export function loadShowFpsCounter(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(FPS_COUNTER_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveShowFpsCounter(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      FPS_COUNTER_STORAGE_KEY,
      enabled ? 'on' : 'off',
    );
  } catch {
    // Ignore storage write errors
  }
}
