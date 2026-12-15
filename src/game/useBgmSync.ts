import {useEffect, useRef} from 'react';
import {BgmSyncOptions} from './bgm';
import {sound} from './sound';

/**
 * Owns the lightweight 40ms Web Audio lookahead scheduler inside a ref so
 * procedural BGM notes stay sample-accurate without any React re-renders.
 */
export function useBgmSchedulerRoot() {
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    sound.setExternalBgmSchedulerActive(true);
    timerRef.current = window.setInterval(() => {
      sound.tickBgmScheduler();
    }, 40);

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      sound.setExternalBgmSchedulerActive(false);
    };
  }, []);
}

/**
 * Synchronizes the desired BGM track/duck/tension state via a ref without
 * scheduling React renders.
 */
export function useBgmSync(opts: BgmSyncOptions) {
  const latestRef = useRef<BgmSyncOptions>(opts);
  latestRef.current = opts;

  const enabled = opts.enabled !== false;
  const track = opts.track;
  const ducked = Boolean(opts.ducked);
  const pauseDucked = Boolean(opts.pauseDucked);
  const paused = Boolean(opts.paused);
  const lowHpTension = Boolean(opts.lowHpTension);
  const bossIntensified = Boolean(opts.bossIntensified);
  const climaxLayer = Boolean(opts.climaxLayer);

  useEffect(() => {
    if (!enabled) return;
    sound.setBgmState({
      track: latestRef.current.track,
      ducked: Boolean(latestRef.current.ducked),
      pauseDucked: Boolean(latestRef.current.pauseDucked),
      paused: Boolean(latestRef.current.paused),
      lowHpTension: Boolean(latestRef.current.lowHpTension),
      bossIntensified: Boolean(latestRef.current.bossIntensified),
      climaxLayer: Boolean(latestRef.current.climaxLayer),
    });
  }, [enabled, track, ducked, pauseDucked, paused, lowHpTension, bossIntensified, climaxLayer]);
}
