import {useCallback, useSyncExternalStore} from 'react';
import {InputState} from './types';

export type GamepadActionId =
  | 'light'
  | 'heavy'
  | 'kick'
  | 'throw'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'surge'
  | 'dodge'
  | 'tag'
  | 'pause';

export type GamepadButtonMap = Record<GamepadActionId, number>;

export const GAMEPAD_MAP_STORAGE_KEY = 'shadow_elements_gamepad_map_v1';

/** Standard W3C Gamepad mapping (Xbox / PlayStation / Mobile clip-on pads) */
export const DEFAULT_GAMEPAD_MAP: GamepadButtonMap = {
  light: 2, // X / Square
  heavy: 3, // Y / Triangle
  kick: 0, // A / Cross
  throw: 1, // B / Circle
  skill1: 4, // LB / L1
  skill2: 5, // RB / R1
  skill3: 6, // LT / L2
  surge: 7, // RT / R2
  dodge: 11, // R3 (or rebindable to RB / R1)
  tag: 8, // Back / Select / Share
  pause: 9, // Start / Options
};

export const GAMEPAD_ACTION_LABELS: Array<{
  action: GamepadActionId;
  label: string;
  hint: string;
}> = [
  {action: 'light', label: 'Light Strike', hint: 'Quick slash / 3-hit combo'},
  {action: 'heavy', label: 'Heavy Strike', hint: 'Power blow / Down+H sweep'},
  {action: 'kick', label: 'Kick / Sweep', hint: 'Martial kick / Down+K low sweep'},
  {action: 'throw', label: 'Close Throw', hint: 'Break guard at close range'},
  {action: 'dodge', label: 'Shadow-Step Dodge', hint: 'Invulnerable evade & phase-through (2.5s CD)'},
  {action: 'skill1', label: 'Skill 1 (S1)', hint: 'Signature Combo Skill 1 (10s CD)'},
  {action: 'skill2', label: 'Skill 2 (S2)', hint: 'Signature Combo Skill 2 (13s CD)'},
  {action: 'skill3', label: 'Skill 3 (S3)', hint: 'Signature Combo Skill 3 (16s CD)'},
  {action: 'surge', label: 'Elemental Surge', hint: '100% Super Move'},
  {action: 'tag', label: 'Tag Assist', hint: 'Swap / Assist in 3v3 Crew Battle'},
  {action: 'pause', label: 'Pause Menu', hint: 'Pause or resume active match'},
];

export function formatGamepadButton(btnIndex: number): string {
  switch (btnIndex) {
    case 0:
      return 'A / ✕';
    case 1:
      return 'B / ○';
    case 2:
      return 'X / □';
    case 3:
      return 'Y / △';
    case 4:
      return 'LB / L1';
    case 5:
      return 'RB / R1';
    case 6:
      return 'LT / L2';
    case 7:
      return 'RT / R2';
    case 8:
      return 'SELECT';
    case 9:
      return 'START';
    case 10:
      return 'L3';
    case 11:
      return 'R3';
    case 12:
      return 'D-UP';
    case 13:
      return 'D-DOWN';
    case 14:
      return 'D-LEFT';
    case 15:
      return 'D-RIGHT';
    default:
      return `BTN ${btnIndex}`;
  }
}

type Listener = () => void;
const listeners = new Set<Listener>();

export function loadGamepadMap(): GamepadButtonMap {
  if (typeof window === 'undefined') return {...DEFAULT_GAMEPAD_MAP};
  try {
    const raw = window.localStorage.getItem(GAMEPAD_MAP_STORAGE_KEY);
    if (!raw) return {...DEFAULT_GAMEPAD_MAP};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {...DEFAULT_GAMEPAD_MAP};
    }
    const obj = parsed as Record<string, unknown>;
    const out: GamepadButtonMap = {...DEFAULT_GAMEPAD_MAP};
    for (const key of Object.keys(DEFAULT_GAMEPAD_MAP) as GamepadActionId[]) {
      const val = obj[key];
      if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 24) {
        out[key] = val;
      }
    }
    return out;
  } catch {
    return {...DEFAULT_GAMEPAD_MAP};
  }
}

let cachedMap: GamepadButtonMap = loadGamepadMap();

export function getGamepadMap(): GamepadButtonMap {
  return cachedMap;
}

export function saveGamepadMap(next: GamepadButtonMap): void {
  cachedMap = {...next};
  try {
    window.localStorage.setItem(GAMEPAD_MAP_STORAGE_KEY, JSON.stringify(cachedMap));
  } catch {
    // ignore
  }
  listeners.forEach((fn) => fn());
}

export function resetGamepadMap(): GamepadButtonMap {
  const next = {...DEFAULT_GAMEPAD_MAP};
  saveGamepadMap(next);
  return next;
}

export function useGamepadMap(): [
  GamepadButtonMap,
  (next: GamepadButtonMap) => void,
  () => void,
] {
  const map = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getGamepadMap,
    () => DEFAULT_GAMEPAD_MAP,
  );
  const update = useCallback((next: GamepadButtonMap) => {
    saveGamepadMap(next);
  }, []);
  const reset = useCallback(() => {
    resetGamepadMap();
  }, []);
  return [map, update, reset];
}

export interface GamepadPollTracker {
  prevButtons: boolean[];
  prevLeft: boolean;
  prevRight: boolean;
  prevUp: boolean;
  lastLeftTapAt: number;
  lastRightTapAt: number;
}

export function createGamepadPollTracker(): GamepadPollTracker {
  return {
    prevButtons: new Array(24).fill(false),
    prevLeft: false,
    prevRight: false,
    prevUp: false,
    lastLeftTapAt: -9999,
    lastRightTapAt: -9999,
  };
}

export function resetGamepadPollTracker(tracker: GamepadPollTracker): void {
  tracker.prevButtons.fill(false);
  tracker.prevLeft = false;
  tracker.prevRight = false;
  tracker.prevUp = false;
  tracker.lastLeftTapAt = -9999;
  tracker.lastRightTapAt = -9999;
}

function isBtnPressed(pad: Gamepad, index: number): boolean {
  const btn = pad.buttons[index];
  if (!btn) return false;
  return btn.pressed || btn.value > 0.45;
}

/**
 * Merges connected gamepad state directly into a FighterInput object (zero allocations, zero React state).
 * Returns true if Pause button was just pressed this frame.
 */
export function mergeGamepadIntoInput(
  pad: Gamepad | null | undefined,
  tracker: GamepadPollTracker,
  input: InputState,
  nowMs: number,
  map: GamepadButtonMap = cachedMap,
): {pausePressed: boolean; tagPressed: boolean} {
  if (!pad || !pad.connected) {
    return {pausePressed: false, tagPressed: false};
  }

  const axisX = pad.axes[0] ?? 0;
  const axisY = pad.axes[1] ?? 0;
  const dLeft = isBtnPressed(pad, 14);
  const dRight = isBtnPressed(pad, 15);
  const dUp = isBtnPressed(pad, 12);
  const dDown = isBtnPressed(pad, 13);

  const left = dLeft || axisX < -0.4;
  const right = dRight || axisX > 0.4;
  const up = dUp || axisY < -0.48;
  const down = dDown || axisY > 0.42;

  if (left) input.left = true;
  if (right) input.right = true;
  if (down) input.down = true;
  if (up) input.up = true;

  // Double-tap left/right for Infinite Horizontal Dash (footwork)
  if (left && !tracker.prevLeft) {
    if (nowMs - tracker.lastLeftTapAt <= 260) {
      input.dashDir = -1;
      tracker.lastLeftTapAt = -9999;
    } else {
      tracker.lastLeftTapAt = nowMs;
    }
  }
  if (right && !tracker.prevRight) {
    if (nowMs - tracker.lastRightTapAt <= 260) {
      input.dashDir = 1;
      tracker.lastRightTapAt = -9999;
    } else {
      tracker.lastRightTapAt = nowMs;
    }
  }

  tracker.prevLeft = left;
  tracker.prevRight = right;
  tracker.prevUp = up;

  const justPressed = (idx: number): boolean => {
    const downNow = isBtnPressed(pad, idx);
    const wasDown = tracker.prevButtons[idx] ?? false;
    return downNow && !wasDown;
  };

  if (justPressed(map.light)) input.lightPressed = true;
  if (justPressed(map.heavy)) input.heavyPressed = true;
  if (justPressed(map.kick)) input.kickPressed = true;
  if (justPressed(map.throw)) input.grapplePressed = true;
  if (justPressed(map.dodge)) input.dodgePressed = true;
  if (justPressed(map.skill1)) input.skill1Pressed = true;
  if (justPressed(map.skill2)) input.skill2Pressed = true;
  if (justPressed(map.skill3)) input.skill3Pressed = true;
  if (justPressed(map.surge)) input.surgePressed = true;

  const tagPressed = justPressed(map.tag);
  if (tagPressed) {
    input.assistPressed = true;
  }
  const pausePressed = justPressed(map.pause);

  // Snapshot current button states
  const len = Math.min(24, pad.buttons.length);
  for (let i = 0; i < len; i++) {
    tracker.prevButtons[i] = isBtnPressed(pad, i);
  }

  return {pausePressed, tagPressed};
}

// --- Zero-re-render Canvas Scrolling Input History Tape ---
export interface InputHistoryEntry {
  dir: string; // '→' | '←' | '↑' | '↓' | '↘' | '↙' | '↗' | '↖' | '•'
  buttons: string[]; // ['L', 'H', 'K', 'T', 'S1', 'S2', 'S3', 'SURGE', 'STEP', 'TAG']
  gapFrames: number;
}

export interface InputHistoryBuffer {
  entries: InputHistoryEntry[];
  prevDir: string;
  framesSinceLast: number;
}

export function createInputHistoryBuffer(): InputHistoryBuffer {
  return {
    entries: [],
    prevDir: '•',
    framesSinceLast: 0,
  };
}

const MAX_HISTORY_ENTRIES = 10;

export function pushInputHistoryFrame(
  buf: InputHistoryBuffer,
  input: InputState,
): void {
  buf.framesSinceLast = Math.min(999, buf.framesSinceLast + 1);

  const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  let dir = '•';
  if (dx === 1 && dy === 0) dir = '→';
  else if (dx === -1 && dy === 0) dir = '←';
  else if (dx === 0 && dy === -1) dir = '↑';
  else if (dx === 0 && dy === 1) dir = '↓';
  else if (dx === 1 && dy === 1) dir = '↘';
  else if (dx === -1 && dy === 1) dir = '↙';
  else if (dx === 1 && dy === -1) dir = '↗';
  else if (dx === -1 && dy === -1) dir = '↖';

  const buttons: string[] = [];
  if (input.dashDir !== 0) buttons.push('2x Dash');
  if (input.dodgePressed) buttons.push('DODGE');
  if (input.lightPressed) buttons.push('LIGHT');
  if (input.heavyPressed) buttons.push('HEAVY');
  if (input.kickPressed) buttons.push('KICK');
  if (input.grapplePressed) buttons.push('THROW');
  if (input.skill1Pressed) buttons.push('SK 1');
  if (input.skill2Pressed) buttons.push('SK 2');
  if (input.skill3Pressed) buttons.push('SK 3');
  if (input.surgePressed) buttons.push('SURGE');
  if (input.assistPressed) buttons.push('TAG');

  const dirChanged = dir !== buf.prevDir && dir !== '•';
  buf.prevDir = dir;

  if (buttons.length === 0 && !dirChanged) return;

  buf.entries.unshift({
    dir,
    buttons,
    gapFrames: buf.framesSinceLast,
  });
  if (buf.entries.length > MAX_HISTORY_ENTRIES) {
    buf.entries.length = MAX_HISTORY_ENTRIES;
  }
  buf.framesSinceLast = 0;
}

const BTN_COLORS: Record<string, {bg: string; fg: string}> = {
  LIGHT: {bg: '#f59e0b', fg: '#0a0608'},
  HEAVY: {bg: '#f97316', fg: '#0a0608'},
  KICK: {bg: '#10b981', fg: '#04120c'},
  THROW: {bg: '#fb7185', fg: '#160409'},
  'SK 1': {bg: '#38bdf8', fg: '#04101a'},
  'SK 2': {bg: '#fb923c', fg: '#120804'},
  'SK 3': {bg: '#e879f9', fg: '#15041a'},
  SURGE: {bg: '#fde047', fg: '#0a0608'},
  DODGE: {bg: '#2dd4bf', fg: '#041412'},
  '2x Dash': {bg: '#94a3b8', fg: '#0a0d12'},
  TAG: {bg: '#2dd4bf', fg: '#041412'},
};

/**
 * Draws the vertical scrolling input history strip directly onto the arena canvas.
 * Zero ctx.shadowBlur, crisp flat vector badges for uncapped 120+ FPS performance.
 */
export function drawInputHistoryTape(
  ctx: CanvasRenderingContext2D,
  buf: InputHistoryBuffer,
  arenaHeight: number,
): void {
  const x = 12;
  const startY = Math.max(122, Math.round(arenaHeight * 0.21));
  const rowH = 22;
  const panelW = 158;
  const rows = Math.min(buf.entries.length, MAX_HISTORY_ENTRIES);
  const panelH = rows > 0 ? 22 + rows * rowH + 6 : 44;

  ctx.save();
  ctx.fillStyle = 'rgba(8, 7, 12, 0.74)';
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, startY, panelW, panelH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 9px monospace';
  ctx.fillStyle = 'rgba(253, 230, 138, 0.78)';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('INPUT HISTORY', x + 8, startY + 11);

  if (rows === 0) {
    ctx.font = '600 9.5px sans-serif';
    ctx.fillStyle = 'rgba(253, 230, 138, 0.45)';
    ctx.fillText('Awaiting input...', x + 8, startY + 30);
    ctx.restore();
    return;
  }

  for (let i = 0; i < rows; i++) {
    const entry = buf.entries[i];
    const ry = startY + 22 + i * rowH;
    const alpha = Math.max(0.38, 1 - i * 0.06);
    ctx.globalAlpha = alpha;

    if (i === 0) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
      ctx.fillRect(x + 2, ry, panelW - 4, rowH - 2);
    }

    // Frame gap readout (e.g., 4f)
    ctx.font = '700 9px monospace';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.textAlign = 'right';
    const gapLabel = entry.gapFrames >= 99 ? '99+f' : `${entry.gapFrames}f`;
    ctx.fillText(gapLabel, x + 31, ry + rowH * 0.48);

    // Direction arrow
    ctx.font = '700 13px sans-serif';
    ctx.fillStyle = entry.dir === '•' ? 'rgba(253, 230, 138, 0.32)' : '#fef3c7';
    ctx.textAlign = 'center';
    ctx.fillText(entry.dir, x + 44, ry + rowH * 0.48);

    // Button badges
    let bx = x + 56;
    ctx.font = '800 8.5px monospace';
    for (let b = 0; b < entry.buttons.length; b++) {
      const tag = entry.buttons[b];
      const pal = BTN_COLORS[tag] ?? {bg: '#e2e8f0', fg: '#0a0a0c'};
      const bw = Math.max(24, Math.round(tag.length * 5.8 + 8));
      if (bx + bw > x + panelW - 5) break;
      ctx.fillStyle = pal.bg;
      ctx.beginPath();
      ctx.roundRect(bx, ry + 3, bw, rowH - 8, 3);
      ctx.fill();
      ctx.fillStyle = pal.fg;
      ctx.textAlign = 'center';
      ctx.fillText(tag, bx + bw * 0.5, ry + rowH * 0.48);
      bx += bw + 3;
    }
  }

  ctx.restore();
}

export interface FrameAdvantageCanvasReadout {
  seq: number;
  frames: number;
  x: number;
  y: number;
  isBlock: boolean;
  age: number;
}

/**
 * Draws the crisp Dojo Frame-Advantage callout badge directly onto the canvas
 * near the impact point. Zero ctx.shadowBlur, zero React re-renders.
 */
export function drawFrameAdvantageBadge(
  ctx: CanvasRenderingContext2D,
  readout: FrameAdvantageCanvasReadout | null,
  arenaWidth: number,
  arenaHeight: number,
): void {
  if (!readout || readout.age >= 2.2) return;

  const fadeAlpha =
    readout.age > 1.75 ? Math.max(0, 1 - (readout.age - 1.75) / 0.45) : 1;
  if (fadeAlpha <= 0.01) return;

  const popScale =
    readout.age < 0.1
      ? 1 + 0.12 * Math.sin((readout.age / 0.1) * Math.PI)
      : 1;

  const f = readout.frames;
  let mainText: string;
  let borderColor: string;
  let bgColor: string;
  let textColor: string;

  if (f > 0) {
    mainText = `+${f}F ADVANTAGE`;
    borderColor = '#34d399';
    bgColor = 'rgba(6, 36, 26, 0.92)';
    textColor = '#6ee7b7';
  } else if (f === 0) {
    mainText = '0F NEUTRAL';
    borderColor = '#fbbf24';
    bgColor = 'rgba(42, 26, 6, 0.92)';
    textColor = '#fde68a';
  } else {
    mainText = `${f}F PUNISHABLE`;
    borderColor = '#fb7185';
    bgColor = 'rgba(52, 8, 18, 0.92)';
    textColor = '#fda4af';
  }

  const subText = readout.isBlock ? 'ON BLOCK' : 'ON HIT';
  const badgeW = 148;
  const badgeH = 38;
  const clampedX = Math.max(
    badgeW * 0.5 + 16,
    Math.min(arenaWidth - badgeW * 0.5 - 16, readout.x),
  );
  const clampedY = Math.max(
    118,
    Math.min(arenaHeight - 130, readout.y),
  );

  ctx.save();
  ctx.globalAlpha = fadeAlpha;
  ctx.translate(clampedX, clampedY);
  if (popScale !== 1) {
    ctx.scale(popScale, popScale);
  }

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-badgeW * 0.5, -badgeH * 0.5, badgeW, badgeH, 7);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 11.5px monospace';
  ctx.fillStyle = textColor;
  ctx.fillText(mainText, 0, -5);

  ctx.font = '700 8.5px monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillText(subText, 0, 9);

  ctx.restore();
}
