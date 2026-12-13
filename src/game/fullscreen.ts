import {useCallback, useSyncExternalStore} from 'react';
import {isMobileOrTabletViewport} from './touchLayout';

export const AUTO_FULLSCREEN_MATCH_STORAGE_KEY =
  'shadow_elements_auto_fullscreen_match_v1';

type Listener = () => void;

const fullscreenListeners = new Set<Listener>();
const autoFsListeners = new Set<Listener>();
const toastListeners = new Set<Listener>();

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface ScreenOrientationWithLock {
  lock?: (orientation: string) => Promise<void>;
}

let fsListenersAttached = false;
function attachFullscreenListeners() {
  if (typeof document === 'undefined' || fsListenersAttached) return;
  fsListenersAttached = true;
  const notify = () => {
    fullscreenListeners.forEach((fn) => fn());
  };
  document.addEventListener('fullscreenchange', notify);
  document.addEventListener('webkitfullscreenchange', notify);
}

export function isCurrentlyFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  const el = document.documentElement as FullscreenElement | null;
  if (!el) return false;
  const hasMethod =
    typeof el.requestFullscreen === 'function' ||
    typeof el.webkitRequestFullscreen === 'function';
  if (!hasMethod) return false;
  if (doc.fullscreenEnabled === false || doc.webkitFullscreenEnabled === false) {
    return false;
  }
  return true;
}

export function useFullscreenStatus(): boolean {
  if (typeof document !== 'undefined') {
    attachFullscreenListeners();
  }
  return useSyncExternalStore(
    (cb) => {
      attachFullscreenListeners();
      fullscreenListeners.add(cb);
      return () => fullscreenListeners.delete(cb);
    },
    isCurrentlyFullscreen,
    () => false,
  );
}

let activeToastMessage: string | null = null;
let toastTimerId: number | null = null;

export function showFullscreenToast(message: string, durationMs = 2400): void {
  activeToastMessage = message;
  toastListeners.forEach((fn) => fn());
  if (typeof window !== 'undefined') {
    if (toastTimerId !== null) {
      window.clearTimeout(toastTimerId);
    }
    toastTimerId = window.setTimeout(() => {
      toastTimerId = null;
      activeToastMessage = null;
      toastListeners.forEach((fn) => fn());
    }, durationMs);
  }
}

export function getFullscreenToast(): string | null {
  return activeToastMessage;
}

export function useFullscreenToast(): string | null {
  return useSyncExternalStore(
    (cb) => {
      toastListeners.add(cb);
      return () => toastListeners.delete(cb);
    },
    getFullscreenToast,
    () => null,
  );
}

function attemptMobileLandscapeLock(): void {
  if (typeof window === 'undefined' || !isMobileOrTabletViewport()) return;
  try {
    const orientation = window.screen
      ?.orientation as unknown as ScreenOrientationWithLock | undefined;
    orientation?.lock?.('landscape')?.catch?.(() => {});
  } catch {
    // Ignore unsupported orientation lock
  }
}

export async function requestAppFullscreen(
  showErrorToast = true,
): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (isCurrentlyFullscreen()) {
    attemptMobileLandscapeLock();
    return true;
  }
  const el = document.documentElement as FullscreenElement | null;
  if (!el || !isFullscreenSupported()) {
    if (showErrorToast) {
      showFullscreenToast('Fullscreen unavailable in this browser');
    }
    return false;
  }
  try {
    if (typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen();
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      await Promise.resolve(el.webkitRequestFullscreen());
    } else {
      if (showErrorToast) {
        showFullscreenToast('Fullscreen unavailable in this browser');
      }
      return false;
    }
    attemptMobileLandscapeLock();
    return true;
  } catch {
    if (showErrorToast) {
      showFullscreenToast('Fullscreen unavailable in this browser');
    }
    return false;
  }
}

export async function exitAppFullscreen(): Promise<void> {
  if (typeof document === 'undefined' || !isCurrentlyFullscreen()) return;
  const doc = document as FullscreenDocument;
  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await Promise.resolve(doc.webkitExitFullscreen());
    }
  } catch {
    // Ignore exit fullscreen failures
  }
}

export async function toggleAppFullscreen(): Promise<boolean> {
  if (isCurrentlyFullscreen()) {
    await exitAppFullscreen();
    return false;
  }
  return requestAppFullscreen(true);
}

function loadAutoFullscreenInMatch(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(AUTO_FULLSCREEN_MATCH_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

let cachedAutoFsInMatch = loadAutoFullscreenInMatch();

export function getAutoFullscreenInMatch(): boolean {
  return cachedAutoFsInMatch;
}

export function setAutoFullscreenInMatch(enabled: boolean): void {
  const next = Boolean(enabled);
  if (cachedAutoFsInMatch === next) return;
  cachedAutoFsInMatch = next;
  try {
    window.localStorage.setItem(
      AUTO_FULLSCREEN_MATCH_STORAGE_KEY,
      next ? '1' : '0',
    );
  } catch {
    // Ignore storage errors
  }
  autoFsListeners.forEach((fn) => fn());
}

export function useAutoFullscreenInMatch(): [boolean, (next: boolean) => void] {
  const enabled = useSyncExternalStore(
    (cb) => {
      autoFsListeners.add(cb);
      return () => autoFsListeners.delete(cb);
    },
    getAutoFullscreenInMatch,
    () => false,
  );
  const update = useCallback((next: boolean) => {
    setAutoFullscreenInMatch(next);
  }, []);
  return [enabled, update];
}

export function triggerAutoFullscreenForMatch(): void {
  if (!cachedAutoFsInMatch || !isMobileOrTabletViewport()) return;
  if (isCurrentlyFullscreen()) {
    attemptMobileLandscapeLock();
    return;
  }
  void requestAppFullscreen(false);
}
