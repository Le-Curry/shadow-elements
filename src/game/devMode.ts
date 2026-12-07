import {useCallback, useSyncExternalStore} from 'react';

const DEV_UNLOCK_ALL_KEY = 'shadow_elements_dev_unlock_all_v1';

type Listener = () => void;
const listeners = new Set<Listener>();

function loadDevUnlockAll(): boolean {
  try {
    return window.localStorage.getItem(DEV_UNLOCK_ALL_KEY) === '1';
  } catch {
    return false;
  }
}

let cachedDevUnlockAll: boolean =
  typeof window !== 'undefined' ? loadDevUnlockAll() : false;

export function getDevUnlockAll(): boolean {
  return cachedDevUnlockAll;
}

export function setDevUnlockAll(enabled: boolean): void {
  const next = Boolean(enabled);
  if (cachedDevUnlockAll === next) return;
  cachedDevUnlockAll = next;
  try {
    if (next) {
      window.localStorage.setItem(DEV_UNLOCK_ALL_KEY, '1');
    } else {
      window.localStorage.removeItem(DEV_UNLOCK_ALL_KEY);
    }
  } catch {
    // Ignore storage errors (private browsing / quota exceeded)
  }
  listeners.forEach((fn) => fn());
}

export function subscribeDevUnlockAll(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDevUnlockAll(): [boolean, (next: boolean) => void] {
  const enabled = useSyncExternalStore(
    subscribeDevUnlockAll,
    getDevUnlockAll,
    () => false,
  );
  const update = useCallback((next: boolean) => {
    setDevUnlockAll(next);
  }, []);
  return [enabled, update];
}
