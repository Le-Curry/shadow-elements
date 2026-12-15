import {
  FAVORITE_FIGHTERS_STORAGE_KEY,
  LOADOUT_PRESETS_STORAGE_KEY,
} from './qolSettings';
import {TITLES_STORAGE_KEY} from './titles';
import {TOUCH_LAYOUT_SLOTS_STORAGE_KEY} from './touchLayout';

const BACKUP_PREFIX = 'SEBK1:';
const MAX_BACKUP_LENGTH = 65536;

const ALLOWLISTED_KEYS = {
  stats: 'shadow_elements_stats_v1',
  trials: 'shadow_elements_combo_trials_v2',
  cosmetics: 'shadow_elements_cosmetics_v1',
  mastery: 'shadow_elements_mastery_v1',
  raid: 'shadow_elements_raid_clears_v1',
  titles: TITLES_STORAGE_KEY,
  presets: LOADOUT_PRESETS_STORAGE_KEY,
  favorites: FAVORITE_FIGHTERS_STORAGE_KEY,
  touchLayout: 'shadow_elements_touch_layout_v1',
  touchLayoutSlots: TOUCH_LAYOUT_SLOTS_STORAGE_KEY,
} as const;

type BackupSectionKey = keyof typeof ALLOWLISTED_KEYS;

interface SaveBackupPayload {
  v: 1;
  exportedAt: string;
  data: Partial<Record<BackupSectionKey, unknown>>;
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeUtf8Base64(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function stripUnsafeKeys(obj: unknown, depth = 0): unknown {
  if (depth > 8) return undefined;
  if (
    obj === null ||
    typeof obj === 'string' ||
    typeof obj === 'number' ||
    typeof obj === 'boolean'
  ) {
    return typeof obj === 'number' && !Number.isFinite(obj) ? 0 : obj;
  }
  if (Array.isArray(obj)) {
    return obj.slice(0, 128).map((item) => stripUnsafeKeys(item, depth + 1));
  }
  if (isPlainObject(obj)) {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (
        k === '__proto__' ||
        k === 'constructor' ||
        k === 'prototype' ||
        k === 'headgear'
      ) {
        continue;
      }
      const cleaned = stripUnsafeKeys(v, depth + 1);
      if (cleaned !== undefined) {
        clean[k] = cleaned;
      }
    }
    return clean;
  }
  return undefined;
}

export function exportSaveBackupCode(): string {
  const data: Partial<Record<BackupSectionKey, unknown>> = {};
  for (const [section, storageKey] of Object.entries(ALLOWLISTED_KEYS) as Array<
    [BackupSectionKey, string]
  >) {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        data[section] = stripUnsafeKeys(JSON.parse(raw));
      }
    } catch {
      // Skip unreadable section
    }
  }
  const payload: SaveBackupPayload = {
    v: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
  return BACKUP_PREFIX + encodeUtf8Base64(JSON.stringify(payload));
}

function isSectionShapeValid(
  section: BackupSectionKey,
  val: Record<string, unknown>,
): boolean {
  switch (section) {
    case 'stats':
      return (
        (val.matchesPlayed === undefined ||
          (typeof val.matchesPlayed === 'number' && Number.isFinite(val.matchesPlayed))) &&
        (val.arcadeClears === undefined || Array.isArray(val.arcadeClears))
      );
    case 'mastery':
      return (
        (val.xpByFighter === undefined || isPlainObject(val.xpByFighter)) &&
        (val.bounties === undefined || Array.isArray(val.bounties))
      );
    case 'presets':
      return (
        (val.activeSlotByFighter === undefined || isPlainObject(val.activeSlotByFighter)) &&
        (val.slotsByFighter === undefined || isPlainObject(val.slotsByFighter))
      );
    case 'favorites':
      return val.fighters === undefined || Array.isArray(val.fighters);
    case 'trials':
    case 'cosmetics':
    case 'raid':
    case 'titles':
      return true;
    case 'touchLayout':
      return (
        (val.scale === undefined ||
          (typeof val.scale === 'number' && Number.isFinite(val.scale))) &&
        (val.opacity === undefined ||
          (typeof val.opacity === 'number' && Number.isFinite(val.opacity))) &&
        (val.controls === undefined || isPlainObject(val.controls))
      );
    case 'touchLayoutSlots':
      return (
        (val.activeSlot === undefined ||
          val.activeSlot === 'slot1' ||
          val.activeSlot === 'slot2' ||
          val.activeSlot === 'slot3') &&
        (val.slots === undefined || isPlainObject(val.slots))
      );
  }
}

export function importSaveBackupCode(
  inputRaw: string,
): {ok: true; restoredCount: number; summary: string} | {ok: false; error: string} {
  const trimmed = (inputRaw || '').trim();
  if (!trimmed) {
    return {ok: false, error: 'Please paste a save backup code first.'};
  }
  if (trimmed.length > MAX_BACKUP_LENGTH) {
    return {ok: false, error: 'Save code is too large or corrupted.'};
  }

  let parsed: unknown;
  try {
    const jsonStr = trimmed.startsWith(BACKUP_PREFIX)
      ? decodeUtf8Base64(trimmed.slice(BACKUP_PREFIX.length))
      : trimmed;
    parsed = JSON.parse(jsonStr);
  } catch {
    return {ok: false, error: 'Invalid save code format. Check that the full code was copied.'};
  }

  if (!isPlainObject(parsed) || parsed.v !== 1 || !isPlainObject(parsed.data)) {
    return {ok: false, error: 'Unrecognized backup version or structure.'};
  }

  const sectionLabels: string[] = [];
  const labelMap: Record<BackupSectionKey, string> = {
    stats: 'Battle Records',
    trials: 'Combo Trials',
    cosmetics: 'Cosmetics & Weapon Styles',
    mastery: 'Mastery & Bounties',
    raid: 'Raid Clears',
    titles: 'Titles & Seals',
    presets: 'Loadout Presets',
    favorites: 'Favorite Fighters',
    touchLayout: 'Touch Layout',
    touchLayoutSlots: 'Touch Layout Slots',
  };

  let restoredCount = 0;
  for (const [section, storageKey] of Object.entries(ALLOWLISTED_KEYS) as Array<
    [BackupSectionKey, string]
  >) {
    const rawVal = parsed.data[section];
    if (rawVal === undefined || rawVal === null) continue;
    if (!isPlainObject(rawVal)) continue;
    const safeVal = stripUnsafeKeys(rawVal);
    if (!isPlainObject(safeVal) || !isSectionShapeValid(section, safeVal)) continue;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(safeVal));
      restoredCount += 1;
      sectionLabels.push(labelMap[section]);
    } catch {
      return {ok: false, error: 'Storage quota exceeded while restoring save.'};
    }
  }

  if (restoredCount === 0) {
    return {ok: false, error: 'Backup code contained no restorable save sections.'};
  }

  return {
    ok: true,
    restoredCount,
    summary: `Restored ${sectionLabels.join(', ')}.`,
  };
}
