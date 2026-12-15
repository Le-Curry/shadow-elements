import {
  BGM_CROSSFADE_SEC,
  BGM_TRACK_SPECS,
  BgmSyncOptions,
  BgmTrackId,
  scheduleBgmStep,
  scheduleVictoryIntro,
} from './bgm';
import {ElementStyle, WeaponVariantId} from './types';

const VOLUME_STORAGE_KEY = 'shadow_elements_sfx_volume_v1';
const MUSIC_VOLUME_STORAGE_KEY = 'shadow_elements_music_volume_v1';
const UI_VOLUME_STORAGE_KEY = 'shadow_elements_ui_volume_v1';
const MUTED_STORAGE_KEY = 'shadow_elements_sfx_muted_v1';

interface TrackBus {
  id: BgmTrackId;
  gain: GainNode;
  fadeStartLevel: number;
  fadeTargetLevel: number;
  fadeStartTime: number;
  fadeEndTime: number;
  stepIndex: number;
  nextNoteTime: number;
  currentTempoMult: number;
  introPending: boolean;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterMuteGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private silentUnlocked = false;
  private volume = 0.85;
  private lastNonZeroVolume = 0.85;
  private musicVolume = 0.55;
  private lastNonZeroMusicVolume = 0.55;
  private uiVolume = 0.85;
  private lastNonZeroUiVolume = 0.85;
  public muted = false;

  // Procedural multi-track BGM state
  private trackBuses = new Map<BgmTrackId, TrackBus>();
  private bgmTargetTrack: BgmTrackId | null = null;
  private bgmDucked = false;
  private bgmPauseDucked = false;
  private bgmPaused = false;
  private bgmTargetTempoMult = 1.0;
  private musicDuckUntil = 0;
  private tabHidden = false;
  private externalSchedulerActive = false;
  private musicTimerId: number | null = null;
  private lastReadyChimeTimes = {
    dodge: 0,
    sk1: 0,
    sk2: 0,
    sk3: 0,
  };
  private unlockListenersAttached = false;
  private visibilityListenerAttached = false;
  private readonly handleGestureUnlock = () => {
    this.unlock();
  };
  private readonly handleVisibilityChange = () => {
    this.onVisibilityChange();
  };
  private readonly getNoiseBufferBound = (ctx: AudioContext) =>
    this.getNoiseBuffer(ctx);
  private readonly bindAutoDisconnectBound = (
    src: AudioScheduledSourceNode,
    ...nodes: AudioNode[]
  ) => this.bindAutoDisconnect(src, ...nodes);

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedVol = window.localStorage.getItem(VOLUME_STORAGE_KEY);
        if (savedVol !== null) {
          const parsed = Number(savedVol);
          if (Number.isFinite(parsed)) {
            const clamped = Math.max(0, Math.min(1, parsed));
            this.volume = clamped;
            if (clamped > 0) {
              this.lastNonZeroVolume = clamped;
            }
          }
        }
        const savedMusicVol = window.localStorage.getItem(
          MUSIC_VOLUME_STORAGE_KEY,
        );
        if (savedMusicVol !== null) {
          const parsed = Number(savedMusicVol);
          if (Number.isFinite(parsed)) {
            const clamped = Math.max(0, Math.min(1, parsed));
            this.musicVolume = clamped;
            if (clamped > 0) {
              this.lastNonZeroMusicVolume = clamped;
            }
          }
        }
        const savedUiVol = window.localStorage.getItem(UI_VOLUME_STORAGE_KEY);
        if (savedUiVol !== null) {
          const parsed = Number(savedUiVol);
          if (Number.isFinite(parsed)) {
            const clamped = Math.max(0, Math.min(1, parsed));
            this.uiVolume = clamped;
            if (clamped > 0) {
              this.lastNonZeroUiVolume = clamped;
            }
          }
        }
        const savedMuted = window.localStorage.getItem(MUTED_STORAGE_KEY);
        if (
          savedMuted === 'true' ||
          (this.volume === 0 && this.musicVolume === 0 && this.uiVolume === 0)
        ) {
          this.muted = true;
        }
      } catch {
        // Ignore storage read errors
      }
      this.attachUnlockListeners();
      this.attachVisibilityListener();
    }
  }

  private attachUnlockListeners() {
    if (typeof window === 'undefined' || this.unlockListenersAttached) return;
    this.unlockListenersAttached = true;
    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'pointerup',
      'touchstart',
      'touchend',
      'click',
      'keydown',
    ];
    for (let i = 0; i < events.length; i++) {
      window.addEventListener(events[i], this.handleGestureUnlock, {
        capture: true,
        passive: true,
      });
    }
  }

  private detachUnlockListeners() {
    if (typeof window === 'undefined' || !this.unlockListenersAttached) return;
    this.unlockListenersAttached = false;
    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'pointerup',
      'touchstart',
      'touchend',
      'click',
      'keydown',
    ];
    for (let i = 0; i < events.length; i++) {
      window.removeEventListener(events[i], this.handleGestureUnlock, {
        capture: true,
      });
    }
  }

  private attachVisibilityListener() {
    if (typeof document === 'undefined' || this.visibilityListenerAttached) {
      return;
    }
    this.visibilityListenerAttached = true;
    this.tabHidden = document.visibilityState === 'hidden';
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private onVisibilityChange() {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') {
      this.tabHidden = true;
      if (this.ctx) {
        const now = this.ctx.currentTime;
        if (this.bgmDuckGain) {
          this.bgmDuckGain.gain.cancelScheduledValues(now);
          this.bgmDuckGain.gain.setTargetAtTime(0, now, 0.02);
        }
        if (this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      }
      return;
    }

    this.tabHidden = false;
    if (!this.ctx) return;
    const ctxRef = this.ctx;
    if ((ctxRef.state as string) !== 'running') {
      ctxRef
        .resume()
        .then(() => {
          if (this.tabHidden || this.ctx !== ctxRef) return;
          this.resyncBgmAfterResume();
        })
        .catch(() => {});
    } else {
      this.resyncBgmAfterResume();
    }
  }

  private resyncBgmAfterResume() {
    if (!this.ctx || this.tabHidden) return;
    const now = this.ctx.currentTime;
    for (const bus of this.trackBuses.values()) {
      if (bus.nextNoteTime < now + 0.03) {
        bus.nextNoteTime = now + 0.045;
      }
    }
    this.syncBuses();
    if (!this.externalSchedulerActive && this.bgmTargetTrack) {
      this.ensureFallbackScheduler();
    }
  }

  private bindAutoDisconnect(
    src: AudioScheduledSourceNode,
    ...nodes: AudioNode[]
  ) {
    src.onended = () => {
      src.onended = null;
      try {
        src.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      for (let i = 0; i < nodes.length; i++) {
        try {
          nodes[i].disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }
    };
  }

  private getTargetDuckMultiplier(): number {
    if (this.tabHidden || this.bgmPaused || !this.bgmTargetTrack) return 0;
    const base = this.bgmDucked ? 0.28 : 1.0;
    return this.bgmPauseDucked ? base * 0.5 : base;
  }

  private syncBuses() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterMuteGain) {
      this.masterMuteGain.gain.cancelScheduledValues(now);
      this.masterMuteGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.015);
    }
    if (this.sfxGain) {
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(this.volume, now, 0.012);
    }
    if (this.uiGain) {
      this.uiGain.gain.cancelScheduledValues(now);
      this.uiGain.gain.setTargetAtTime(this.uiVolume, now, 0.012);
    }
    if (this.musicGain) {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.035);
    }
    if (this.bgmDuckGain) {
      const curGain = this.bgmDuckGain.gain.value;
      this.bgmDuckGain.gain.cancelScheduledValues(now);
      const normalDuck = this.getTargetDuckMultiplier();
      if (this.tabHidden || this.bgmPaused || !this.bgmTargetTrack) {
        this.musicDuckUntil = 0;
        this.bgmDuckGain.gain.setTargetAtTime(0, now, 0.04);
      } else if (now < this.musicDuckUntil) {
        const superFreezeDuck = Math.min(normalDuck, 0.14);
        this.bgmDuckGain.gain.setTargetAtTime(superFreezeDuck, now, 0.02);
        this.bgmDuckGain.gain.setValueAtTime(
          superFreezeDuck,
          Math.max(now + 0.01, this.musicDuckUntil - 0.18),
        );
        this.bgmDuckGain.gain.linearRampToValueAtTime(
          normalDuck,
          this.musicDuckUntil,
        );
      } else {
        // Smooth 0.2s ramp when entering/exiting Pause Auto-Duck (50%) or standard state
        this.bgmDuckGain.gain.setValueAtTime(curGain, now);
        this.bgmDuckGain.gain.linearRampToValueAtTime(normalDuck, now + 0.2);
      }
    }
  }

  private persistAudioPrefs() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(this.volume));
      window.localStorage.setItem(
        MUSIC_VOLUME_STORAGE_KEY,
        String(this.musicVolume),
      );
      window.localStorage.setItem(UI_VOLUME_STORAGE_KEY, String(this.uiVolume));
      window.localStorage.setItem(MUTED_STORAGE_KEY, String(this.muted));
    } catch {
      // Ignore storage write errors
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public getUiVolume(): number {
    return this.uiVolume;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(nextVol: number) {
    const clamped = Math.max(0, Math.min(1, nextVol));
    this.volume = clamped;
    if (clamped > 0) {
      this.lastNonZeroVolume = clamped;
      this.muted = false;
    } else if (this.musicVolume <= 0 && this.uiVolume <= 0) {
      this.muted = true;
    }
    this.syncBuses();
    this.persistAudioPrefs();
  }

  public setMusicVolume(nextVol: number) {
    const clamped = Math.max(0, Math.min(1, nextVol));
    this.musicVolume = clamped;
    if (clamped > 0) {
      this.lastNonZeroMusicVolume = clamped;
      this.muted = false;
    } else if (this.volume <= 0 && this.uiVolume <= 0) {
      this.muted = true;
    }
    this.syncBuses();
    this.persistAudioPrefs();
  }

  public setUiVolume(nextVol: number) {
    const clamped = Math.max(0, Math.min(1, nextVol));
    this.uiVolume = clamped;
    if (clamped > 0) {
      this.lastNonZeroUiVolume = clamped;
      this.muted = false;
    } else if (this.volume <= 0 && this.musicVolume <= 0) {
      this.muted = true;
    }
    this.syncBuses();
    this.persistAudioPrefs();
  }

  public setMuted(nextMuted: boolean) {
    this.muted = nextMuted;
    if (
      !nextMuted &&
      this.volume <= 0 &&
      this.musicVolume <= 0 &&
      this.uiVolume <= 0
    ) {
      this.volume = this.lastNonZeroVolume > 0 ? this.lastNonZeroVolume : 0.8;
      this.musicVolume =
        this.lastNonZeroMusicVolume > 0 ? this.lastNonZeroMusicVolume : 0.55;
      this.uiVolume =
        this.lastNonZeroUiVolume > 0 ? this.lastNonZeroUiVolume : 0.85;
    }
    this.syncBuses();
    this.persistAudioPrefs();
  }

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext})
          .webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
          const now = this.ctx.currentTime;

          this.masterMuteGain = this.ctx.createGain();
          this.masterMuteGain.gain.setValueAtTime(this.muted ? 0 : 1, now);
          this.masterMuteGain.connect(this.ctx.destination);

          this.sfxGain = this.ctx.createGain();
          this.sfxGain.gain.setValueAtTime(this.volume, now);
          this.sfxGain.connect(this.masterMuteGain);

          this.uiGain = this.ctx.createGain();
          this.uiGain.gain.setValueAtTime(this.uiVolume, now);
          this.uiGain.connect(this.masterMuteGain);

          this.musicGain = this.ctx.createGain();
          this.musicGain.gain.setValueAtTime(this.musicVolume, now);
          this.musicGain.connect(this.masterMuteGain);

          this.bgmDuckGain = this.ctx.createGain();
          this.bgmDuckGain.gain.setValueAtTime(this.getTargetDuckMultiplier(), now);
          this.bgmDuckGain.connect(this.musicGain);
        } catch {
          this.ctx = null;
        }
      }
    }
    if (!this.ctx) return;
    const finishUnlock = (ctx: AudioContext) => {
      if (this.ctx !== ctx || ctx.state !== 'running') return;
      if (!this.silentUnlocked) {
        try {
          const buf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          this.bindAutoDisconnect(src);
          src.connect(ctx.destination);
          src.start(0);
          this.silentUnlocked = true;
          this.detachUnlockListeners();
        } catch {
          // Ignore if context cannot start yet
        }
      } else {
        this.detachUnlockListeners();
      }
      if (this.tabHidden) return;
      if (this.bgmTargetTrack && !this.trackBuses.has(this.bgmTargetTrack)) {
        this.crossfadeToTrack(this.bgmTargetTrack, BGM_CROSSFADE_SEC);
      }
      this.syncBuses();
      if (!this.externalSchedulerActive && this.bgmTargetTrack) {
        this.ensureFallbackScheduler();
      }
    };

    if ((this.ctx.state as string) !== 'running') {
      const ctxRef = this.ctx;
      this.ctx
        .resume()
        .then(() => {
          finishUnlock(ctxRef);
        })
        .catch(() => {});
    } else {
      finishUnlock(this.ctx);
    }
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.sfxGain ?? this.masterMuteGain ?? ctx.destination;
  }

  private getUiOutputNode(ctx: AudioContext): AudioNode {
    return this.uiGain ?? this.sfxGain ?? this.masterMuteGain ?? ctx.destination;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted || this.volume <= 0 || typeof window === 'undefined') {
      return null;
    }
    this.unlock();
    return this.ctx;
  }

  private ensureUiCtx(): AudioContext | null {
    if (this.muted || this.uiVolume <= 0 || typeof window === 'undefined') {
      return null;
    }
    this.unlock();
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Use a local deterministic xorshift32 PRNG so lazy noise buffer creation
    // during combat SFX never consumes seeded replay Math.random() calls.
    let s = 0x6d2b79f5;
    for (let i = 0; i < length; i++) {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      data[i] = (s >>> 0) / 0x80000000 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public playSwing(
    style: ElementStyle,
    heavy: boolean,
    comboStep: 1 | 2 | 3 = 1,
    weaponStyle?: WeaponVariantId,
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const isFinisher = comboStep === 3 || heavy;

    const variant = weaponStyle ?? 'signature';
    const isBladedSwift =
      variant === 'tanto' ||
      variant === 'kunai' ||
      variant === 'dual_sabers' ||
      variant === 'kama';
    const isHeavyBlunt = variant === 'kanabo' || variant === 'tetsubo';
    const isPolearm =
      variant === 'naginata' ||
      variant === 'glaive' ||
      variant === 'trident' ||
      variant === 'nodachi';

    const duration = isHeavyBlunt
      ? isFinisher
        ? 0.27
        : 0.165
      : isBladedSwift
        ? isFinisher
          ? 0.15
          : 0.08
        : isPolearm
          ? isFinisher
            ? 0.21
            : 0.12
          : style === 'wind' || style === 'ice' || style === 'venom' || style === 'metal'
            ? isFinisher
              ? 0.16
              : 0.085
            : style === 'earth' || style === 'magma'
              ? isFinisher
                ? 0.26
                : 0.16
              : style === 'light' || style === 'wood'
                ? isFinisher
                  ? 0.18
                  : 0.095
                : isFinisher
                  ? 0.22
                  : 0.12;

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const stepShift = comboStep === 2 ? 1.15 : comboStep === 3 ? 1.3 : 1.0;
    const baseStart =
      style === 'wind'
        ? 2300
        : style === 'lightning'
          ? 2050
          : style === 'ice'
            ? 2450
            : style === 'metal'
              ? 2750
              : style === 'venom'
                ? 2500
                : style === 'light'
                  ? 1850
                  : style === 'wood'
                    ? 1480
                    : style === 'fire' || style === 'magma'
                      ? 1550
                      : style === 'water'
                        ? 1300
                        : 620;
    const baseEnd =
      style === 'wind'
        ? 750
        : style === 'lightning'
          ? 540
          : style === 'ice'
            ? 880
            : style === 'metal'
              ? 1040
              : style === 'venom'
                ? 820
                : style === 'light'
                  ? 620
                  : style === 'wood'
                    ? 460
                    : style === 'fire' || style === 'magma'
                      ? 340
                      : style === 'water'
                        ? 290
                        : 130;

    const weaponFreqMult = isBladedSwift
      ? 1.24
      : isHeavyBlunt
        ? 0.72
        : isPolearm
          ? 0.92
          : variant === 'tonfa'
            ? 1.12
            : 1.0;

    filter.frequency.setValueAtTime(baseStart * stepShift * weaponFreqMult, now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(70, baseEnd * (heavy ? 0.8 : 1) * weaponFreqMult),
      now + duration,
    );
    filter.Q.value = isBladedSwift
      ? 3.8
      : isHeavyBlunt
        ? 1.35
        : style === 'wind' || style === 'ice' || style === 'metal' || style === 'venom'
          ? 3.4
          : style === 'fire' || style === 'lightning' || style === 'light' || style === 'wood'
            ? 2.4
            : 1.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isFinisher ? 0.22 : 0.14, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    this.bindAutoDisconnect(noise, filter, gain);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + duration + 0.02);

    // Subtle metallic blade ring or polearm/club air resonance per weapon family
    if (isBladedSwift || variant === 'nodachi' || style === 'metal' || style === 'fire' || style === 'ice' || style === 'void') {
      const shing = ctx.createOscillator();
      const sGain = ctx.createGain();
      shing.type = 'triangle';
      const shingFreq = isBladedSwift ? 2350 : 1580;
      shing.frequency.setValueAtTime(shingFreq * stepShift, now);
      shing.frequency.exponentialRampToValueAtTime(shingFreq * 0.72, now + 0.075);
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(isFinisher ? 0.036 : 0.02, now + 0.01);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      this.bindAutoDisconnect(shing, sGain);
      shing.connect(sGain);
      sGain.connect(out);
      shing.start(now);
      shing.stop(now + 0.09);
    } else if (isHeavyBlunt) {
      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(160, now);
      thump.frequency.exponentialRampToValueAtTime(54, now + 0.12);
      tGain.gain.setValueAtTime(0.001, now);
      tGain.gain.linearRampToValueAtTime(isFinisher ? 0.09 : 0.05, now + 0.018);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      this.bindAutoDisconnect(thump, tGain);
      thump.connect(tGain);
      tGain.connect(out);
      thump.start(now);
      thump.stop(now + 0.14);
    }
  }

  public playKiai(
    style: ElementStyle,
    intensity: 'heavy' | 'skill' | 'throw' = 'heavy',
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const isLowVoice = style === 'earth' || style === 'magma' || style === 'void';
    const isSharpVoice =
      style === 'wind' || style === 'ice' || style === 'venom' || style === 'light';
    const baseHz = isLowVoice ? 132 : isSharpVoice ? 245 : 184;
    const dur = intensity === 'skill' ? 0.14 : intensity === 'throw' ? 0.16 : 0.11;

    // Breath-formant martial exhale + subtle vocal cord resonance
    const breath = ctx.createBufferSource();
    breath.buffer = this.getNoiseBuffer(ctx);
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(isLowVoice ? 620 : isSharpVoice ? 1280 : 940, now);
    formant.frequency.exponentialRampToValueAtTime(isLowVoice ? 420 : 720, now + dur);
    formant.Q.value = 3.2;

    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime(intensity === 'heavy' ? 0.075 : 0.095, now + 0.015);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    this.bindAutoDisconnect(breath, formant, bGain);
    breath.connect(formant);
    formant.connect(bGain);
    bGain.connect(out);
    breath.start(now);
    breath.stop(now + dur + 0.02);

    const cord = ctx.createOscillator();
    const cFilter = ctx.createBiquadFilter();
    const cGain = ctx.createGain();
    cord.type = 'sawtooth';
    cord.frequency.setValueAtTime(baseHz * (intensity === 'skill' ? 1.12 : 1), now);
    cord.frequency.exponentialRampToValueAtTime(baseHz * 0.68, now + dur);
    cFilter.type = 'bandpass';
    cFilter.frequency.setValueAtTime(isLowVoice ? 520 : 980, now);
    cFilter.Q.value = 2.6;
    cGain.gain.setValueAtTime(0.001, now);
    cGain.gain.linearRampToValueAtTime(0.045, now + 0.012);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    this.bindAutoDisconnect(cord, cFilter, cGain);
    cord.connect(cFilter);
    cFilter.connect(cGain);
    cGain.connect(out);
    cord.start(now);
    cord.stop(now + dur + 0.02);
  }

  public playWallBounce() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(148, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    tGain.gain.setValueAtTime(0.32, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    this.bindAutoDisconnect(thud, tGain);
    thud.connect(tGain);
    tGain.connect(out);
    thud.start(now);
    thud.stop(now + 0.21);

    const crack = ctx.createBufferSource();
    crack.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(760, now);
    bp.frequency.exponentialRampToValueAtTime(210, now + 0.14);
    bp.Q.value = 1.6;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.22, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    this.bindAutoDisconnect(crack, bp, cGain);
    crack.connect(bp);
    bp.connect(cGain);
    cGain.connect(out);
    crack.start(now);
    crack.stop(now + 0.16);
  }

  public playElementalReaction(
    kind: 'electro_surge' | 'firestorm' | 'shatterstrike' | 'wildfire' | 'toxic_gale',
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const notes =
      kind === 'electro_surge'
        ? [523.25, 783.99, 1046.5]
        : kind === 'firestorm'
          ? [293.66, 440.0, 659.25]
          : kind === 'shatterstrike'
            ? [659.25, 987.77, 1318.5]
            : kind === 'wildfire'
              ? [349.23, 523.25, 698.46]
              : [392.0, 587.33, 880.0];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'shatterstrike' || kind === 'electro_surge' ? 'triangle' : 'sawtooth';
      const t0 = now + idx * 0.032;
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t0 + 0.18);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  public playSurgeFinisher(style: ElementStyle) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const boom = ctx.createOscillator();
    const bGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(145, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.55);
    bGain.gain.setValueAtTime(0.45, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    this.bindAutoDisconnect(boom, bGain);
    boom.connect(bGain);
    bGain.connect(out);
    boom.start(now);
    boom.stop(now + 0.64);

    const shimmer = ctx.createOscillator();
    const sGain = ctx.createGain();
    shimmer.type = 'triangle';
    const pitch = style === 'ice' || style === 'lightning' ? 740 : style === 'void' ? 370 : 520;
    shimmer.frequency.setValueAtTime(pitch, now);
    shimmer.frequency.exponentialRampToValueAtTime(pitch * 1.5, now + 0.42);
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.18, now + 0.04);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    this.bindAutoDisconnect(shimmer, sGain);
    shimmer.connect(sGain);
    sGain.connect(out);
    shimmer.start(now);
    shimmer.stop(now + 0.54);
  }

  public playHit(style: ElementStyle, heavy: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Punchy low-frequency body thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const thudStart = style === 'earth' || style === 'magma' ? 120 : 175;
    osc.frequency.setValueAtTime(thudStart, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + (heavy ? 0.22 : 0.12));

    gain.gain.setValueAtTime(heavy ? 0.36 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.24 : 0.13));

    this.bindAutoDisconnect(osc, gain);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + (heavy ? 0.25 : 0.14));

    // 2. Subtle elemental texture layer (crackle / splash / rumble / slice / zap / crystal / chime)
    const texNoise = ctx.createBufferSource();
    texNoise.buffer = this.getNoiseBuffer(ctx);
    const texFilter = ctx.createBiquadFilter();
    const texGain = ctx.createGain();

    if (style === 'fire' || style === 'magma') {
      texFilter.type = style === 'magma' ? 'lowpass' : 'highpass';
      texFilter.frequency.setValueAtTime(style === 'magma' ? 680 : 1900, now);
      texGain.gain.setValueAtTime(heavy ? 0.22 : 0.13, now);
      texGain.gain.exponentialRampToValueAtTime(0.001, now + (style === 'magma' ? 0.2 : 0.14));
    } else if (style === 'water') {
      texFilter.type = 'bandpass';
      texFilter.frequency.setValueAtTime(1100, now);
      texFilter.frequency.exponentialRampToValueAtTime(420, now + 0.18);
      texFilter.Q.value = 3.0;
      texGain.gain.setValueAtTime(heavy ? 0.22 : 0.13, now);
      texGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    } else if (style === 'earth') {
      texFilter.type = 'lowpass';
      texFilter.frequency.setValueAtTime(340, now);
      texGain.gain.setValueAtTime(heavy ? 0.28 : 0.16, now);
      texGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    } else if (style === 'lightning') {
      texFilter.type = 'bandpass';
      texFilter.frequency.setValueAtTime(3100, now);
      texFilter.frequency.exponentialRampToValueAtTime(900, now + 0.14);
      texFilter.Q.value = 3.8;
      texGain.gain.setValueAtTime(heavy ? 0.21 : 0.13, now);
      texGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    } else if (style === 'ice' || style === 'metal') {
      texFilter.type = 'highpass';
      texFilter.frequency.setValueAtTime(style === 'metal' ? 3700 : 3400, now);
      texGain.gain.setValueAtTime(heavy ? 0.2 : 0.12, now);
      texGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    } else if (style === 'light' || style === 'wood') {
      texFilter.type = 'bandpass';
      texFilter.frequency.setValueAtTime(style === 'wood' ? 1450 : 2150, now);
      texFilter.Q.value = 2.6;
      texGain.gain.setValueAtTime(heavy ? 0.19 : 0.12, now);
      texGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    } else if (style === 'void' || style === 'venom') {
      texFilter.type = 'bandpass';
      texFilter.frequency.setValueAtTime(style === 'venom' ? 1950 : 1450, now);
      texFilter.frequency.exponentialRampToValueAtTime(style === 'venom' ? 540 : 220, now + 0.2);
      texFilter.Q.value = 3.4;
      texGain.gain.setValueAtTime(heavy ? 0.22 : 0.13, now);
      texGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else {
      // Wind crisp slice
      texFilter.type = 'bandpass';
      texFilter.frequency.setValueAtTime(2600, now);
      texFilter.Q.value = 2.5;
      texGain.gain.setValueAtTime(heavy ? 0.18 : 0.11, now);
      texGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    }

    this.bindAutoDisconnect(texNoise, texFilter, texGain);
    texNoise.connect(texFilter);
    texFilter.connect(texGain);
    texGain.connect(out);
    texNoise.start(now);
    texNoise.stop(now + 0.26);
  }

  public playPunchWhoosh(heavy: boolean, comboStep: 1 | 2 | 3 = 1) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const duration = heavy ? 0.14 : comboStep === 3 ? 0.125 : 0.075;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const startFreq = heavy ? 1350 : comboStep === 2 ? 2100 : 1850;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + duration);
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(heavy ? 0.19 : 0.13, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    this.bindAutoDisconnect(noise, filter, gain);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  public playCriticalHit(style: ElementStyle, heavy: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    // Layer base strike impact
    this.playHit(style, true);

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    // Sharp high-impact transient crack + bright metallic ring
    const crackOsc = ctx.createOscillator();
    const crackGain = ctx.createGain();
    crackOsc.type = 'sawtooth';
    crackOsc.frequency.setValueAtTime(heavy ? 980 : 1160, now);
    crackOsc.frequency.exponentialRampToValueAtTime(110, now + 0.14);
    crackGain.gain.setValueAtTime(0.22, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    this.bindAutoDisconnect(crackOsc, crackGain);
    crackOsc.connect(crackGain);
    crackGain.connect(out);
    crackOsc.start(now);
    crackOsc.stop(now + 0.16);

    [1680, 2520].forEach((freq, idx) => {
      const ring = ctx.createOscillator();
      const ringGain = ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(freq, now);
      ring.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.24);
      ringGain.gain.setValueAtTime(idx === 0 ? 0.14 : 0.09, now);
      ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      this.bindAutoDisconnect(ring, ringGain);
      ring.connect(ringGain);
      ringGain.connect(out);
      ring.start(now);
      ring.stop(now + 0.26);
    });
  }

  public playDisarm() {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    // Staggered loud metallic weapon-drop clatter (initial shock + 2 floor bounces)
    const impacts = [
      {offset: 0, gainScale: 1.0, pitchMult: 1.0, decay: 0.34},
      {offset: 0.22, gainScale: 0.65, pitchMult: 0.92, decay: 0.26},
      {offset: 0.37, gainScale: 0.38, pitchMult: 1.06, decay: 0.2},
    ];

    impacts.forEach(({offset, gainScale, pitchMult, decay}) => {
      const t = now + offset;
      const partials = [760, 1340, 2180, 3120];
      partials.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq * pitchMult, t);
        osc.frequency.exponentialRampToValueAtTime(
          freq * pitchMult * 0.88,
          t + decay,
        );
        const amp = (idx === 0 ? 0.22 : 0.14 / idx) * gainScale;
        gain.gain.setValueAtTime(amp, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + decay);
        this.bindAutoDisconnect(osc, gain);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + decay + 0.02);
      });

      const clatterNoise = ctx.createBufferSource();
      clatterNoise.buffer = this.getNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600 * pitchMult, t);
      filter.Q.value = 1.6;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.16 * gainScale, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      this.bindAutoDisconnect(clatterNoise, filter, nGain);
      clatterNoise.connect(filter);
      filter.connect(nGain);
      nGain.connect(out);
      clatterNoise.start(t);
      clatterNoise.stop(t + 0.12);
    });
  }

  public playWeaponReturn(style: ElementStyle) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const base =
      style === 'earth' || style === 'magma'
        ? 392
        : style === 'water' || style === 'wood'
          ? 523.25
          : style === 'wind' || style === 'venom'
            ? 659.25
            : style === 'lightning'
              ? 698.46
              : style === 'ice' || style === 'metal'
                ? 783.99
                : style === 'light'
                  ? 587.33
                  : style === 'void'
                    ? 349.23
                    : 440;

    [base, base * 1.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      osc.frequency.exponentialRampToValueAtTime(
        freq * 1.12,
        now + idx * 0.05 + 0.26,
      );
      gain.gain.setValueAtTime(0.001, now + idx * 0.05);
      gain.gain.linearRampToValueAtTime(0.14, now + idx * 0.05 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.28);
      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.3);
    });
  }

  public playKatanaSheathe(delaySec = 0.28) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const slideTime = now + Math.max(0.02, delaySec * 0.35);
    const lockTime = now + Math.max(0.08, delaySec + 0.14);

    // Metallic blade slide along scabbard mouth
    const slideNoise = ctx.createBufferSource();
    slideNoise.buffer = this.getNoiseBuffer(ctx);
    const slideFilter = ctx.createBiquadFilter();
    slideFilter.type = 'bandpass';
    slideFilter.frequency.setValueAtTime(4200, slideTime);
    slideFilter.frequency.exponentialRampToValueAtTime(2150, slideTime + 0.14);
    slideFilter.Q.value = 5.5;
    const slideGain = ctx.createGain();
    slideGain.gain.setValueAtTime(0.001, slideTime);
    slideGain.gain.linearRampToValueAtTime(0.11, slideTime + 0.025);
    slideGain.gain.exponentialRampToValueAtTime(0.001, slideTime + 0.15);
    this.bindAutoDisconnect(slideNoise, slideFilter, slideGain);
    slideNoise.connect(slideFilter);
    slideFilter.connect(slideGain);
    slideGain.connect(out);
    slideNoise.start(slideTime);
    slideNoise.stop(slideTime + 0.17);

    // Crisp metallic "shing" + tsuba lock click
    [2240, 3360].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, lockTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, lockTime + 0.22);
      gain.gain.setValueAtTime(0.001, lockTime);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.08, lockTime + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, lockTime + 0.24);
      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(lockTime);
      osc.stop(lockTime + 0.26);
    });

    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(620, lockTime);
    clickOsc.frequency.exponentialRampToValueAtTime(190, lockTime + 0.045);
    clickGain.gain.setValueAtTime(0.16, lockTime);
    clickGain.gain.exponentialRampToValueAtTime(0.001, lockTime + 0.05);
    this.bindAutoDisconnect(clickOsc, clickGain);
    clickOsc.connect(clickGain);
    clickGain.connect(out);
    clickOsc.start(lockTime);
    clickOsc.stop(lockTime + 0.06);
  }

  public playFighterIntro(style: ElementStyle, delaySec = 0, gainScale = 0.8) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + Math.max(0, delaySec);
    const out = this.getOutputNode(ctx);
    const s = Math.max(0.25, Math.min(1, gainScale));

    if (style === 'fire') {
      // Ember swirl whoosh + sharp katana draw "shing"
      const drawTime = now + 0.62;
      const emberNoise = ctx.createBufferSource();
      emberNoise.buffer = this.getNoiseBuffer(ctx);
      const emberFilter = ctx.createBiquadFilter();
      emberFilter.type = 'bandpass';
      emberFilter.frequency.setValueAtTime(320, now);
      emberFilter.frequency.exponentialRampToValueAtTime(1150, now + 0.45);
      emberFilter.Q.value = 1.6;
      const emberGain = ctx.createGain();
      emberGain.gain.setValueAtTime(0.001, now);
      emberGain.gain.linearRampToValueAtTime(0.09 * s, now + 0.14);
      emberGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      this.bindAutoDisconnect(emberNoise, emberFilter, emberGain);
      emberNoise.connect(emberFilter);
      emberFilter.connect(emberGain);
      emberGain.connect(out);
      emberNoise.start(now);
      emberNoise.stop(now + 0.58);

      const slide = ctx.createBufferSource();
      slide.buffer = this.getNoiseBuffer(ctx);
      const slideFilter = ctx.createBiquadFilter();
      slideFilter.type = 'bandpass';
      slideFilter.frequency.setValueAtTime(1800, drawTime);
      slideFilter.frequency.exponentialRampToValueAtTime(4800, drawTime + 0.16);
      slideFilter.Q.value = 5.2;
      const slideGain = ctx.createGain();
      slideGain.gain.setValueAtTime(0.001, drawTime);
      slideGain.gain.linearRampToValueAtTime(0.13 * s, drawTime + 0.03);
      slideGain.gain.exponentialRampToValueAtTime(0.001, drawTime + 0.22);
      this.bindAutoDisconnect(slide, slideFilter, slideGain);
      slide.connect(slideFilter);
      slideFilter.connect(slideGain);
      slideGain.connect(out);
      slide.start(drawTime);
      slide.stop(drawTime + 0.25);

      [2520, 3780].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, drawTime + 0.08);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.04, drawTime + 0.36);
        gain.gain.setValueAtTime(0.001, drawTime + 0.08);
        gain.gain.linearRampToValueAtTime((idx === 0 ? 0.11 : 0.065) * s, drawTime + 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, drawTime + 0.38);
        this.bindAutoDisconnect(osc, gain);
        osc.connect(gain);
        gain.connect(out);
        osc.start(drawTime + 0.08);
        osc.stop(drawTime + 0.4);
      });
      return;
    }

    if (style === 'earth') {
      // Heavy drop thud + resonant rock dust rumble
      const impactTime = now + 0.48;
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(135, impactTime);
      thud.frequency.exponentialRampToValueAtTime(34, impactTime + 0.3);
      thudGain.gain.setValueAtTime(0.001, impactTime);
      thudGain.gain.linearRampToValueAtTime(0.32 * s, impactTime + 0.01);
      thudGain.gain.exponentialRampToValueAtTime(0.001, impactTime + 0.34);
      this.bindAutoDisconnect(thud, thudGain);
      thud.connect(thudGain);
      thudGain.connect(out);
      thud.start(impactTime);
      thud.stop(impactTime + 0.36);

      const rumble = ctx.createBufferSource();
      rumble.buffer = this.getNoiseBuffer(ctx);
      const rf = ctx.createBiquadFilter();
      rf.type = 'lowpass';
      rf.frequency.setValueAtTime(420, impactTime);
      rf.frequency.exponentialRampToValueAtTime(95, impactTime + 0.34);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.001, impactTime);
      rg.gain.linearRampToValueAtTime(0.18 * s, impactTime + 0.02);
      rg.gain.exponentialRampToValueAtTime(0.001, impactTime + 0.36);
      this.bindAutoDisconnect(rumble, rf, rg);
      rumble.connect(rf);
      rf.connect(rg);
      rg.connect(out);
      rumble.start(impactTime);
      rumble.stop(impactTime + 0.38);
      return;
    }

    if (style === 'water') {
      // Swirling droplet rise + figure-8 spear whooshes
      [0, 0.24, 0.56].forEach((offset, idx) => {
        const t = now + offset;
        const n = ctx.createBufferSource();
        n.buffer = this.getNoiseBuffer(ctx);
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(idx === 0 ? 480 : 620, t);
        f.frequency.exponentialRampToValueAtTime(idx === 0 ? 1550 : 1900, t + 0.2);
        f.Q.value = 3.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.095 * s, t + 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        this.bindAutoDisconnect(n, f, g);
        n.connect(f);
        f.connect(g);
        g.connect(out);
        n.start(t);
        n.stop(t + 0.26);
      });

      const drop = ctx.createOscillator();
      const dg = ctx.createGain();
      drop.type = 'sine';
      drop.frequency.setValueAtTime(520, now + 0.08);
      drop.frequency.exponentialRampToValueAtTime(980, now + 0.26);
      dg.gain.setValueAtTime(0.001, now + 0.08);
      dg.gain.linearRampToValueAtTime(0.08 * s, now + 0.11);
      dg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      this.bindAutoDisconnect(drop, dg);
      drop.connect(dg);
      dg.connect(out);
      drop.start(now + 0.08);
      drop.stop(now + 0.3);
      return;
    }

    if (style === 'wind') {
      // Horizontal emerald gust + twin dagger metallic flicks
      const gust = ctx.createBufferSource();
      gust.buffer = this.getNoiseBuffer(ctx);
      const gf = ctx.createBiquadFilter();
      gf.type = 'bandpass';
      gf.frequency.setValueAtTime(420, now);
      gf.frequency.exponentialRampToValueAtTime(2200, now + 0.32);
      gf.frequency.exponentialRampToValueAtTime(750, now + 0.62);
      gf.Q.value = 2.4;
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0.001, now);
      gg.gain.linearRampToValueAtTime(0.14 * s, now + 0.12);
      gg.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      this.bindAutoDisconnect(gust, gf, gg);
      gust.connect(gf);
      gf.connect(gg);
      gg.connect(out);
      gust.start(now);
      gust.stop(now + 0.68);

      [0.62, 0.78].forEach((offset, idx) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(idx === 0 ? 2900 : 3400, t);
        osc.frequency.exponentialRampToValueAtTime(1600, t + 0.09);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.09 * s, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        this.bindAutoDisconnect(osc, g);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.12);
      });
      return;
    }

    if (style === 'lightning') {
      // Vertical lightning bolt snap + staff plant spark
      const boltTime = now + 0.08;
      const crack = ctx.createBufferSource();
      crack.buffer = this.getNoiseBuffer(ctx);
      const cf = ctx.createBiquadFilter();
      cf.type = 'highpass';
      cf.frequency.setValueAtTime(1400, boltTime);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, boltTime);
      cg.gain.linearRampToValueAtTime(0.22 * s, boltTime + 0.008);
      cg.gain.exponentialRampToValueAtTime(0.001, boltTime + 0.24);
      this.bindAutoDisconnect(crack, cf, cg);
      crack.connect(cf);
      cf.connect(cg);
      cg.connect(out);
      crack.start(boltTime);
      crack.stop(boltTime + 0.26);

      const zap = ctx.createOscillator();
      const zg = ctx.createGain();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(860, boltTime);
      zap.frequency.exponentialRampToValueAtTime(140, boltTime + 0.2);
      zg.gain.setValueAtTime(0.11 * s, boltTime);
      zg.gain.exponentialRampToValueAtTime(0.001, boltTime + 0.22);
      this.bindAutoDisconnect(zap, zg);
      zap.connect(zg);
      zg.connect(out);
      zap.start(boltTime);
      zap.stop(boltTime + 0.24);

      const plant = ctx.createOscillator();
      const pg = ctx.createGain();
      plant.type = 'triangle';
      plant.frequency.setValueAtTime(320, now + 1.15);
      plant.frequency.exponentialRampToValueAtTime(95, now + 1.28);
      pg.gain.setValueAtTime(0.13 * s, now + 1.15);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
      this.bindAutoDisconnect(plant, pg);
      plant.connect(pg);
      pg.connect(out);
      plant.start(now + 1.15);
      plant.stop(now + 1.32);
      return;
    }

    if (style === 'ice') {
      // Shimmering frost glide chime + twin sai spin
      const glide = ctx.createBufferSource();
      glide.buffer = this.getNoiseBuffer(ctx);
      const gf = ctx.createBiquadFilter();
      gf.type = 'highpass';
      gf.frequency.setValueAtTime(3200, now);
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0.001, now);
      gg.gain.linearRampToValueAtTime(0.075 * s, now + 0.14);
      gg.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      this.bindAutoDisconnect(glide, gf, gg);
      glide.connect(gf);
      gf.connect(gg);
      gg.connect(out);
      glide.start(now);
      glide.stop(now + 0.66);

      [1568, 2093, 2637].forEach((freq, idx) => {
        const t = now + 0.12 + idx * 0.12;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.065 * s, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        this.bindAutoDisconnect(osc, g);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.45);
      });
      return;
    }

    if (style === 'light' || style === 'wood') {
      // Warm temple chime chord + wooden staff snap
      [587.33, 880, 1174.66].forEach((freq, idx) => {
        const t = now + idx * 0.06;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(style === 'wood' ? freq * 0.85 : freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime((idx === 0 ? 0.095 : 0.055) * s, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
        this.bindAutoDisconnect(osc, g);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.95);
      });

      const snapTime = now + 1.08;
      const snap = ctx.createOscillator();
      const sg = ctx.createGain();
      snap.type = 'triangle';
      snap.frequency.setValueAtTime(920, snapTime);
      snap.frequency.exponentialRampToValueAtTime(280, snapTime + 0.06);
      sg.gain.setValueAtTime(0.14 * s, snapTime);
      sg.gain.exponentialRampToValueAtTime(0.001, snapTime + 0.075);
      this.bindAutoDisconnect(snap, sg);
      snap.connect(sg);
      sg.connect(out);
      snap.start(snapTime);
      snap.stop(snapTime + 0.085);
      return;
    }

    if (style === 'metal') {
      [880, 1320, 1980].forEach((freq, idx) => {
        const t = now + idx * 0.08;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.03, t + 0.24);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.1 * s, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        this.bindAutoDisconnect(osc, g);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.3);
      });
      return;
    }

    if (style === 'magma') {
      const rumble = ctx.createOscillator();
      const rg = ctx.createGain();
      rumble.type = 'sine';
      rumble.frequency.setValueAtTime(118, now + 0.3);
      rumble.frequency.exponentialRampToValueAtTime(34, now + 0.72);
      rg.gain.setValueAtTime(0.001, now + 0.3);
      rg.gain.linearRampToValueAtTime(0.32 * s, now + 0.34);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
      this.bindAutoDisconnect(rumble, rg);
      rumble.connect(rg);
      rg.connect(out);
      rumble.start(now + 0.3);
      rumble.stop(now + 0.78);
      return;
    }

    if (style === 'venom') {
      const sweep = ctx.createOscillator();
      const sg = ctx.createGain();
      sweep.type = 'sine';
      sweep.frequency.setValueAtTime(740, now + 0.14);
      sweep.frequency.exponentialRampToValueAtTime(1480, now + 0.38);
      sweep.frequency.exponentialRampToValueAtTime(620, now + 0.68);
      sg.gain.setValueAtTime(0.001, now + 0.14);
      sg.gain.linearRampToValueAtTime(0.11 * s, now + 0.24);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      this.bindAutoDisconnect(sweep, sg);
      sweep.connect(sg);
      sg.connect(out);
      sweep.start(now + 0.14);
      sweep.stop(now + 0.74);
      return;
    }

    // Void (Kage): Deep eclipse rift drone + eerie magenta flare shimmer
    const drone = ctx.createOscillator();
    const dg = ctx.createGain();
    drone.type = 'sawtooth';
    drone.frequency.setValueAtTime(92, now);
    drone.frequency.exponentialRampToValueAtTime(54, now + 0.95);
    const df = ctx.createBiquadFilter();
    df.type = 'lowpass';
    df.frequency.setValueAtTime(260, now);
    df.frequency.exponentialRampToValueAtTime(620, now + 0.55);
    df.frequency.exponentialRampToValueAtTime(160, now + 1.0);
    dg.gain.setValueAtTime(0.001, now);
    dg.gain.linearRampToValueAtTime(0.12 * s, now + 0.2);
    dg.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    this.bindAutoDisconnect(drone, df, dg);
    drone.connect(df);
    df.connect(dg);
    dg.connect(out);
    drone.start(now);
    drone.stop(now + 1.08);

    const flareTime = now + 0.92;
    const flare = ctx.createOscillator();
    const fg = ctx.createGain();
    flare.type = 'sine';
    flare.frequency.setValueAtTime(698.46, flareTime);
    flare.frequency.exponentialRampToValueAtTime(1046.5, flareTime + 0.28);
    fg.gain.setValueAtTime(0.001, flareTime);
    fg.gain.linearRampToValueAtTime(0.085 * s, flareTime + 0.03);
    fg.gain.exponentialRampToValueAtTime(0.001, flareTime + 0.34);
    this.bindAutoDisconnect(flare, fg);
    flare.connect(fg);
    fg.connect(out);
    flare.start(flareTime);
    flare.stop(flareTime + 0.36);
  }

  public playKickWhoosh(variant: 'stand' | 'sweep' | 'jump') {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const duration =
      variant === 'stand' ? 0.095 : variant === 'sweep' ? 0.145 : 0.135;

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const startFreq =
      variant === 'stand' ? 1480 : variant === 'sweep' ? 980 : 1720;
    const endFreq =
      variant === 'stand' ? 490 : variant === 'sweep' ? 290 : 580;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    filter.Q.value = variant === 'sweep' ? 2.1 : 2.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    this.bindAutoDisconnect(noise, filter, gain);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + duration + 0.02);
  }

  public playKickHit(heavyKick = false) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Blunt martial-arts pad/body thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavyKick ? 210 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + (heavyKick ? 0.16 : 0.115));

    gain.gain.setValueAtTime(heavyKick ? 0.34 : 0.27, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavyKick ? 0.17 : 0.125));

    this.bindAutoDisconnect(osc, gain);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.19);

    // Crisp cloth/leather snap transient
    const snap = ctx.createBufferSource();
    snap.buffer = this.getNoiseBuffer(ctx);
    const snapFilter = ctx.createBiquadFilter();
    snapFilter.type = 'bandpass';
    snapFilter.frequency.setValueAtTime(840, now);
    snapFilter.Q.value = 1.9;
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(heavyKick ? 0.2 : 0.15, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    this.bindAutoDisconnect(snap, snapFilter, snapGain);
    snap.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(out);
    snap.start(now);
    snap.stop(now + 0.09);
  }

  public playBlock() {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    // Sharp metallic clang using inharmonic partials
    const partials = [920, 1480, 2190];
    partials.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 0.16);

      const amp = idx === 0 ? 0.18 : idx === 1 ? 0.12 : 0.08;
      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.18);
    });
  }

  public playGuardPoiseCrack() {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Strained wood/steel creak + sharp fracture snap when Auto-Guard poise drops below 25%
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(148, now + 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    this.bindAutoDisconnect(osc, gain);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.18);

    const crackNoise = ctx.createBufferSource();
    crackNoise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850, now + 0.02);
    bp.frequency.exponentialRampToValueAtTime(720, now + 0.13);
    bp.Q.value = 3.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now + 0.02);
    nGain.gain.linearRampToValueAtTime(0.22, now + 0.032);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    this.bindAutoDisconnect(crackNoise, bp, nGain);
    crackNoise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    crackNoise.start(now + 0.02);
    crackNoise.stop(now + 0.15);
  }

  public playClash() {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    // Sharp, resonant double-metallic ring staggered 55ms apart
    [0, 0.055].forEach((offset, strikeIdx) => {
      const t = now + offset;
      const baseFreqs =
        strikeIdx === 0 ? [1180, 1890, 2940] : [1360, 2140, 3260];
      baseFreqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.96, t + 0.36);

        const amp = idx === 0 ? 0.18 : idx === 1 ? 0.13 : 0.08;
        gain.gain.setValueAtTime(amp, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

        this.bindAutoDisconnect(osc, gain);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.4);
      });
    });
  }

  public playPoise() {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    [540, 1080, 1620].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.88, now + 0.22);

      gain.gain.setValueAtTime(idx === 0 ? 0.2 : 0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.25);
    });
  }

  public playDodge() {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(500, now);
    filter.frequency.exponentialRampToValueAtTime(1900, now + 0.09);
    filter.frequency.exponentialRampToValueAtTime(600, now + 0.18);
    filter.Q.value = 2.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    this.bindAutoDisconnect(noise, filter, gain);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 0.2);
  }

  public playShadowReflex() {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const oscA = ctx.createOscillator();
    const gainA = ctx.createGain();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(740, now);
    oscA.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
    gainA.gain.setValueAtTime(0.001, now);
    gainA.gain.linearRampToValueAtTime(0.09, now + 0.012);
    gainA.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    this.bindAutoDisconnect(oscA, gainA);
    oscA.connect(gainA);
    gainA.connect(out);
    oscA.start(now);
    oscA.stop(now + 0.18);

    const oscB = ctx.createOscillator();
    const gainB = ctx.createGain();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(1480, now + 0.03);
    oscB.frequency.exponentialRampToValueAtTime(2220, now + 0.13);
    gainB.gain.setValueAtTime(0.001, now + 0.03);
    gainB.gain.linearRampToValueAtTime(0.048, now + 0.045);
    gainB.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    this.bindAutoDisconnect(oscB, gainB);
    oscB.connect(gainB);
    gainB.connect(out);
    oscB.start(now + 0.03);
    oscB.stop(now + 0.18);
  }

  public playDodgeReady() {
    const ctx = this.ensureUiCtx();
    if (!ctx) return;

    const nowMs =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastReadyChimeTimes.dodge < 110) return;
    this.lastReadyChimeTimes.dodge = nowMs;

    const now = ctx.currentTime;
    const out = this.getUiOutputNode(ctx);

    // Nimble wind-step whoosh-chime (~880Hz -> 1320Hz quick sine/triangle harmonic)
    const sineOsc = ctx.createOscillator();
    const sineGain = ctx.createGain();
    sineOsc.type = 'sine';
    sineOsc.frequency.setValueAtTime(880, now);
    sineOsc.frequency.exponentialRampToValueAtTime(1320, now + 0.085);
    sineGain.gain.setValueAtTime(0.001, now);
    sineGain.gain.linearRampToValueAtTime(0.075, now + 0.01);
    sineGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    this.bindAutoDisconnect(sineOsc, sineGain);
    sineOsc.connect(sineGain);
    sineGain.connect(out);
    sineOsc.start(now);
    sineOsc.stop(now + 0.16);

    const triOsc = ctx.createOscillator();
    const triGain = ctx.createGain();
    triOsc.type = 'triangle';
    triOsc.frequency.setValueAtTime(1320, now + 0.02);
    triOsc.frequency.exponentialRampToValueAtTime(1760, now + 0.11);
    triGain.gain.setValueAtTime(0.001, now + 0.02);
    triGain.gain.linearRampToValueAtTime(0.038, now + 0.032);
    triGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    this.bindAutoDisconnect(triOsc, triGain);
    triOsc.connect(triGain);
    triGain.connect(out);
    triOsc.start(now + 0.02);
    triOsc.stop(now + 0.15);

    // Soft air step breath
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(2800, now + 0.09);
    bp.Q.value = 3.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.042, now + 0.015);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    this.bindAutoDisconnect(noise, bp, nGain);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.11);
  }

  public playSkillReady(slot: 1 | 2 | 3, style: ElementStyle) {
    const ctx = this.ensureUiCtx();
    if (!ctx) return;

    const nowMs =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    const key = slot === 1 ? 'sk1' : slot === 2 ? 'sk2' : 'sk3';
    if (nowMs - this.lastReadyChimeTimes[key] < 110) return;
    this.lastReadyChimeTimes[key] = nowMs;

    const now = ctx.currentTime;
    const out = this.getUiOutputNode(ctx);

    const stylePitchMult =
      style === 'earth'
        ? 0.88
        : style === 'magma'
          ? 0.91
          : style === 'void'
            ? 0.93
            : style === 'water'
              ? 0.98
              : style === 'wood'
                ? 1.0
                : style === 'fire'
                  ? 1.02
                  : style === 'wind'
                    ? 1.06
                    : style === 'venom'
                      ? 1.08
                      : style === 'lightning'
                        ? 1.11
                        : style === 'ice'
                          ? 1.14
                          : style === 'light'
                            ? 1.16
                            : 1.18; // metal

    // Ascending martial-blade shing: SK1 low-mid, SK2 mid, SK3 bright high
    const baseFreq =
      (slot === 1 ? 620 : slot === 2 ? 840 : 1120) * stylePitchMult;
    const topFreq = baseFreq * 1.5;

    const blade = ctx.createOscillator();
    const bladeGain = ctx.createGain();
    blade.type = 'triangle';
    blade.frequency.setValueAtTime(baseFreq, now);
    blade.frequency.exponentialRampToValueAtTime(topFreq, now + 0.07);
    bladeGain.gain.setValueAtTime(0.001, now);
    bladeGain.gain.linearRampToValueAtTime(0.068, now + 0.006);
    bladeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    this.bindAutoDisconnect(blade, bladeGain);
    blade.connect(bladeGain);
    bladeGain.connect(out);
    blade.start(now);
    blade.stop(now + 0.2);

    const shimmer = ctx.createOscillator();
    const shimmerGain = ctx.createGain();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(topFreq, now + 0.025);
    shimmer.frequency.exponentialRampToValueAtTime(topFreq * 1.12, now + 0.16);
    shimmerGain.gain.setValueAtTime(0.001, now + 0.025);
    shimmerGain.gain.linearRampToValueAtTime(0.055, now + 0.036);
    shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    this.bindAutoDisconnect(shimmer, shimmerGain);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(out);
    shimmer.start(now + 0.025);
    shimmer.stop(now + 0.23);
  }

  public playDash() {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.11);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    this.bindAutoDisconnect(noise, filter, gain);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 0.13);
  }

  public playSurge(style: ElementStyle) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Dramatic rising whoosh burst shared across Surges
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.22);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.44);
    filter.Q.value = 2.4;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.22, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    this.bindAutoDisconnect(noise, filter, noiseGain);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.46);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (style === 'fire' || style === 'magma') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(style === 'magma' ? 165 : 220, now);
      osc.frequency.exponentialRampToValueAtTime(style === 'magma' ? 620 : 880, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(style === 'magma' ? 110 : 180, now + 0.36);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    } else if (style === 'earth') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.46);
      gain.gain.setValueAtTime(0.36, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    } else if (style === 'water' || style === 'wood') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(style === 'wood' ? 420 : 520, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.32);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    } else if (style === 'lightning') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.34);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    } else if (style === 'ice' || style === 'metal') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(style === 'metal' ? 1320 : 1180, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.42);
      gain.gain.setValueAtTime(0.21, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    } else if (style === 'light') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.45);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    } else if (style === 'void' || style === 'venom') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(style === 'venom' ? 540 : 420, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.24);
      osc.frequency.exponentialRampToValueAtTime(style === 'venom' ? 92 : 46, now + 0.52);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.26);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.44);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    }
    this.bindAutoDisconnect(osc, gain);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playSuperFreeze(style: ElementStyle) {
    // Duck background dojo music smoothly during the 0.95s Super Freeze even if SFX are soft
    if (typeof window !== 'undefined') {
      this.unlock();
      if (
        this.ctx &&
        this.bgmDuckGain &&
        this.bgmTargetTrack &&
        !this.tabHidden &&
        !this.muted &&
        this.musicVolume > 0
      ) {
        const mNow = this.ctx.currentTime;
        const restoreLevel = this.getTargetDuckMultiplier();
        const duckLevel = Math.min(restoreLevel, 0.14);
        this.musicDuckUntil = mNow + 0.98;
        this.bgmDuckGain.gain.cancelScheduledValues(mNow);
        this.bgmDuckGain.gain.setValueAtTime(this.bgmDuckGain.gain.value, mNow);
        this.bgmDuckGain.gain.linearRampToValueAtTime(duckLevel, mNow + 0.05);
        this.bgmDuckGain.gain.setValueAtTime(duckLevel, mNow + 0.8);
        this.bgmDuckGain.gain.linearRampToValueAtTime(restoreLevel, mNow + 0.98);
      }
    }

    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Deep sub-bass impact drop (time-lock weight)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(128, now);
    subOsc.frequency.exponentialRampToValueAtTime(32, now + 0.42);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.42, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
    this.bindAutoDisconnect(subOsc, subGain);
    subOsc.connect(subGain);
    subGain.connect(out);
    subOsc.start(now);
    subOsc.stop(now + 0.92);

    // Sub punch body transient
    const punchOsc = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punchOsc.type = 'triangle';
    punchOsc.frequency.setValueAtTime(210, now);
    punchOsc.frequency.exponentialRampToValueAtTime(48, now + 0.18);
    punchGain.gain.setValueAtTime(0.28, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    this.bindAutoDisconnect(punchOsc, punchGain);
    punchOsc.connect(punchGain);
    punchGain.connect(out);
    punchOsc.start(now);
    punchOsc.stop(now + 0.24);

    // 2. Time-lock downward vacuum -> rising tension shimmer sweep
    const vacNoise = ctx.createBufferSource();
    vacNoise.buffer = this.getNoiseBuffer(ctx);
    const vacFilter = ctx.createBiquadFilter();
    vacFilter.type = 'bandpass';
    vacFilter.frequency.setValueAtTime(2800, now);
    vacFilter.frequency.exponentialRampToValueAtTime(150, now + 0.22);
    vacFilter.Q.value = 2.6;
    const vacGain = ctx.createGain();
    vacGain.gain.setValueAtTime(0.22, now);
    vacGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    this.bindAutoDisconnect(vacNoise, vacFilter, vacGain);
    vacNoise.connect(vacFilter);
    vacFilter.connect(vacGain);
    vacGain.connect(out);
    vacNoise.start(now);
    vacNoise.stop(now + 0.26);

    const riseNoise = ctx.createBufferSource();
    riseNoise.buffer = this.getNoiseBuffer(ctx);
    const riseFilter = ctx.createBiquadFilter();
    riseFilter.type = 'bandpass';
    riseFilter.frequency.setValueAtTime(240, now + 0.22);
    riseFilter.frequency.exponentialRampToValueAtTime(2450, now + 0.92);
    riseFilter.Q.value = 3.2;
    const riseGain = ctx.createGain();
    riseGain.gain.setValueAtTime(0.001, now + 0.22);
    riseGain.gain.linearRampToValueAtTime(0.16, now + 0.78);
    riseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.94);
    this.bindAutoDisconnect(riseNoise, riseFilter, riseGain);
    riseNoise.connect(riseFilter);
    riseFilter.connect(riseGain);
    riseGain.connect(out);
    riseNoise.start(now + 0.22);
    riseNoise.stop(now + 0.95);

    // 3. Shimmering elemental harmonic swell tailored to each fighter
    const chord =
      style === 'fire'
        ? [220, 329.63, 440, 659.25]
        : style === 'earth'
          ? [146.83, 220, 293.66, 440]
          : style === 'water'
            ? [329.63, 493.88, 659.25, 987.77]
            : style === 'wind'
              ? [392, 587.33, 783.99, 1174.66]
              : style === 'lightning'
                ? [293.66, 440, 587.33, 880]
                : style === 'ice'
                  ? [440, 659.25, 880, 1318.5]
                  : style === 'light'
                    ? [261.63, 392, 523.25, 783.99]
                    : style === 'wood'
                      ? [246.94, 369.99, 493.88, 739.99]
                      : style === 'metal'
                        ? [349.23, 523.25, 783.99, 1174.66]
                        : style === 'magma'
                          ? [164.81, 246.94, 329.63, 493.88]
                          : style === 'venom'
                            ? [277.18, 415.3, 554.37, 830.61]
                            : [130.81, 185.0, 277.18, 523.25];

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type =
        idx === chord.length - 1
          ? 'sine'
          : style === 'void' || style === 'fire' || style === 'magma'
            ? 'sawtooth'
            : 'triangle';
      osc.frequency.setValueAtTime(freq * 0.96, now + 0.04);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + 0.92);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now + 0.04);
      filter.frequency.exponentialRampToValueAtTime(
        style === 'earth' || style === 'magma' ? 1650 : 3200,
        now + 0.88,
      );

      const peakAmp = idx === 0 ? 0.11 : idx === chord.length - 1 ? 0.095 : 0.07;
      gain.gain.setValueAtTime(0.001, now + 0.04);
      gain.gain.linearRampToValueAtTime(peakAmp, now + 0.42);
      gain.gain.setValueAtTime(peakAmp * 0.95, now + 0.78);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.94);

      this.bindAutoDisconnect(osc, filter, gain);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(now + 0.04);
      osc.stop(now + 0.96);
    });
  }

  public playGong(ko = false, isBoss = false) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const freqs = isBoss
      ? ko
        ? [82.4, 123.5, 164.8, 220]
        : [98.0, 146.8, 196.0, 261.6]
      : ko
        ? [130.8, 196, 261.6, 330]
        : [174.6, 261.6, 349.2, 440];
    const decay = isBoss ? (ko ? 1.75 : 1.35) : ko ? 1.25 : 0.8;
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.98, now + decay);

      gain.gain.setValueAtTime(
        idx === 0 ? (isBoss ? 0.3 : 0.24) : isBoss ? 0.11 : 0.08,
        now,
      );
      gain.gain.exponentialRampToValueAtTime(0.001, now + decay + 0.04);

      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + decay + 0.08);
    });
  }

  public playAnnouncerCallout(
    kind:
      | 'first_strike'
      | 'counter_hit'
      | 'unstoppable'
      | 'perfect_round'
      | 'reaction'
      | 'throw_break'
      | 'wall_bounce',
  ) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const notes =
      kind === 'first_strike'
        ? [587.33, 880]
        : kind === 'counter_hit'
          ? [659.25, 987.77]
          : kind === 'reaction'
            ? [587.33, 783.99, 1174.66]
            : kind === 'throw_break'
              ? [783.99, 587.33, 987.77]
              : kind === 'wall_bounce'
                ? [392.0, 587.33, 783.99]
                : kind === 'unstoppable'
                  ? [523.25, 659.25, 783.99, 1046.5]
                  : [523.25, 659.25, 783.99, 1046.5, 1318.5];

    const step =
      kind === 'unstoppable' || kind === 'perfect_round' || kind === 'reaction'
        ? 0.055
        : 0.045;
    notes.forEach((freq, idx) => {
      const t = now + idx * step;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(
        idx === notes.length - 1 ? 0.13 : 0.09,
        t + 0.015,
      );
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playThrow(style: ElementStyle) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const startFreq =
      style === 'wind' || style === 'lightning'
        ? 3200
        : style === 'water' || style === 'ice'
          ? 2600
          : 1950;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.11);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    this.bindAutoDisconnect(noise, filter, gain);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 0.14);

    // Metallic flick ping
    const ping = ctx.createOscillator();
    const pGain = ctx.createGain();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(style === 'earth' ? 680 : 1240, now);
    ping.frequency.exponentialRampToValueAtTime(420, now + 0.08);
    pGain.gain.setValueAtTime(0.08, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    this.bindAutoDisconnect(ping, pGain);
    ping.connect(pGain);
    pGain.connect(out);
    ping.start(now);
    ping.stop(now + 0.1);
  }

  public playDeflect() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    [1520, 2380, 3440].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + 0.24);
      gain.gain.setValueAtTime(idx === 0 ? 0.2 : 0.12 / idx, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.28);
    });
  }

  public playSignatureSkill(style: ElementStyle) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    if (style === 'fire') {
      // Blazing steel counter chime + ember flare
      const chime = ctx.createOscillator();
      const cGain = ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(880, now);
      chime.frequency.exponentialRampToValueAtTime(1320, now + 0.14);
      cGain.gain.setValueAtTime(0.18, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      this.bindAutoDisconnect(chime, cGain);
      chime.connect(cGain);
      cGain.connect(out);
      chime.start(now);
      chime.stop(now + 0.25);

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1400, now);
      hp.Q.value = 2.0;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.16, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      this.bindAutoDisconnect(noise, hp, nGain);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.2);
    } else if (style === 'earth') {
      // Heavy granite lock thud
      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(160, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.28);
      sGain.gain.setValueAtTime(0.32, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      this.bindAutoDisconnect(sub, sGain);
      sub.connect(sGain);
      sGain.connect(out);
      sub.start(now);
      sub.stop(now + 0.32);

      const crunch = ctx.createOscillator();
      const crGain = ctx.createGain();
      crunch.type = 'triangle';
      crunch.frequency.setValueAtTime(360, now);
      crunch.frequency.exponentialRampToValueAtTime(180, now + 0.16);
      crGain.gain.setValueAtTime(0.18, now);
      crGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      this.bindAutoDisconnect(crunch, crGain);
      crunch.connect(crGain);
      crGain.connect(out);
      crunch.start(now);
      crunch.stop(now + 0.2);
    } else if (style === 'water') {
      // Fluid droplet blink sweep
      const sweep = ctx.createOscillator();
      const gain = ctx.createGain();
      sweep.type = 'sine';
      sweep.frequency.setValueAtTime(480, now);
      sweep.frequency.exponentialRampToValueAtTime(1440, now + 0.11);
      sweep.frequency.exponentialRampToValueAtTime(720, now + 0.22);
      gain.gain.setValueAtTime(0.19, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      this.bindAutoDisconnect(sweep, gain);
      sweep.connect(gain);
      gain.connect(out);
      sweep.start(now);
      sweep.stop(now + 0.25);

      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1900, now);
      bp.frequency.exponentialRampToValueAtTime(620, now + 0.2);
      bp.Q.value = 3.2;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.15, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      this.bindAutoDisconnect(noise, bp, nGain);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.24);
    } else if (style === 'wind') {
      // Rising gale vortex whoosh
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(680, now);
      bp.frequency.exponentialRampToValueAtTime(2800, now + 0.2);
      bp.Q.value = 2.8;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.22, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      this.bindAutoDisconnect(noise, bp, nGain);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.26);

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.2);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (style === 'lightning') {
      // Volt Step electric zip + static snap
      const bolt = ctx.createOscillator();
      const bGain = ctx.createGain();
      bolt.type = 'sawtooth';
      bolt.frequency.setValueAtTime(1450, now);
      bolt.frequency.exponentialRampToValueAtTime(340, now + 0.16);
      bGain.gain.setValueAtTime(0.18, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      this.bindAutoDisconnect(bolt, bGain);
      bolt.connect(bGain);
      bGain.connect(out);
      bolt.start(now);
      bolt.stop(now + 0.2);

      const crack = ctx.createBufferSource();
      crack.buffer = this.getNoiseBuffer(ctx);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(3400, now);
      hp.Q.value = 3.2;
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.18, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      this.bindAutoDisconnect(crack, hp, cGain);
      crack.connect(hp);
      hp.connect(cGain);
      cGain.connect(out);
      crack.start(now);
      crack.stop(now + 0.18);
    } else if (style === 'ice') {
      // Glacial Mirror crystalline shield chime
      [1046.5, 1567.98, 2093].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.02);
        gain.gain.setValueAtTime(0.12 / (idx + 1), now + idx * 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        this.bindAutoDisconnect(osc, gain);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now + idx * 0.02);
        osc.stop(now + 0.3);
      });
    } else if (style === 'light' || style === 'wood') {
      // Solar Flare / Wood chime burst
      [587.33, 880, 1174.66].forEach((freq, idx) => {
        const f = style === 'wood' ? freq * 0.88 : freq;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + 0.2);
        gain.gain.setValueAtTime(0.14 / (idx + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        this.bindAutoDisconnect(osc, gain);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.26);
      });
    } else if (style === 'metal') {
      [1320, 1980, 2640].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.015);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.94, now + 0.22);
        gain.gain.setValueAtTime(0.13 / (idx + 1), now + idx * 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        this.bindAutoDisconnect(osc, gain);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now + idx * 0.015);
        osc.stop(now + 0.26);
      });
    } else if (style === 'magma') {
      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(145, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.26);
      sGain.gain.setValueAtTime(0.3, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      this.bindAutoDisconnect(sub, sGain);
      sub.connect(sGain);
      sGain.connect(out);
      sub.start(now);
      sub.stop(now + 0.3);
    } else if (style === 'venom') {
      const sweep = ctx.createOscillator();
      const gain = ctx.createGain();
      sweep.type = 'sine';
      sweep.frequency.setValueAtTime(640, now);
      sweep.frequency.exponentialRampToValueAtTime(1520, now + 0.14);
      sweep.frequency.exponentialRampToValueAtTime(520, now + 0.24);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      this.bindAutoDisconnect(sweep, gain);
      sweep.connect(gain);
      gain.connect(out);
      sweep.start(now);
      sweep.stop(now + 0.28);
    } else {
      // Void phase shimmer
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.28);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1200, now);
      gain.gain.setValueAtTime(0.17, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      this.bindAutoDisconnect(osc, lp, gain);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.32);
    }
  }

  public playGlacialShatter() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    [1318.5, 1975.5, 2637, 3520].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.012);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.24);
      gain.gain.setValueAtTime(0.15 / (idx + 1), now + idx * 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.012);
      osc.stop(now + 0.28);
    });
  }

  public playEmberCounterTrigger() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.playHit('fire', true);
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    [660, 990, 1320].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.16, now + idx * 0.025 + 0.16);
      gain.gain.setValueAtTime(0.15, now + idx * 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.025 + 0.18);
      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.025);
      osc.stop(now + idx * 0.025 + 0.2);
    });
  }

  public playSecondWind() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      const t = now + idx * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      this.bindAutoDisconnect(osc, gain);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playEnergySiphon() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.14);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    this.bindAutoDisconnect(osc, gain);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playStoneTremor() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    this.bindAutoDisconnect(osc, gain);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playGrappleGrab() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Crisp cloth/collar clinch snap + low grab punch
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1250, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + 0.09);
    bp.Q.value = 1.9;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.2, now + 0.01);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    this.bindAutoDisconnect(noise, bp, nGain);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.11);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.11);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    this.bindAutoDisconnect(osc, gain);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playThrowTech() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Crisp dual metallic clash for Throw Tech break
    [0, 0.032].forEach((offset, stepIdx) => {
      const t = now + offset;
      const freqs = stepIdx === 0 ? [1260, 2020, 3080] : [1480, 2360, 3520];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.04, t + 0.22);
        gain.gain.setValueAtTime(idx === 0 ? 0.2 : 0.11 / idx, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        this.bindAutoDisconnect(osc, gain);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    });
  }

  public playThrowSlam(style: ElementStyle) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Heavy floor slam taiko/sub-thud
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(style === 'earth' ? 128 : 152, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    subGain.gain.setValueAtTime(0.4, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    this.bindAutoDisconnect(sub, subGain);
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.32);

    // Wooden dojo floor crack + elemental burst
    const crack = ctx.createBufferSource();
    crack.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = style === 'earth' ? 'lowpass' : 'bandpass';
    filter.frequency.setValueAtTime(
      style === 'earth' ? 420 : style === 'wind' ? 1900 : 1250,
      now,
    );
    filter.Q.value = 1.6;
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.28, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    this.bindAutoDisconnect(crack, filter, cGain);
    crack.connect(filter);
    filter.connect(cGain);
    cGain.connect(out);
    crack.start(now);
    crack.stop(now + 0.22);
  }

  public playSweepThud(style: ElementStyle) {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Heavy low-end body-slam impact thud
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(style === 'earth' ? 115 : 138, now);
    subOsc.frequency.exponentialRampToValueAtTime(34, now + 0.26);
    subGain.gain.setValueAtTime(0.42, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    this.bindAutoDisconnect(subOsc, subGain);
    subOsc.connect(subGain);
    subGain.connect(out);
    subOsc.start(now);
    subOsc.stop(now + 0.3);

    // 2. Wooden dojo mat resonance
    const plankOsc = ctx.createOscillator();
    const plankGain = ctx.createGain();
    plankOsc.type = 'triangle';
    plankOsc.frequency.setValueAtTime(92, now);
    plankOsc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    plankGain.gain.setValueAtTime(0.24, now);
    plankGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    this.bindAutoDisconnect(plankOsc, plankGain);
    plankOsc.connect(plankGain);
    plankGain.connect(out);
    plankOsc.start(now);
    plankOsc.stop(now + 0.2);

    // 3. Dojo dust & mat scuff burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, now);
    bp.frequency.exponentialRampToValueAtTime(135, now + 0.2);
    bp.Q.value = 1.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    this.bindAutoDisconnect(noise, bp, nGain);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.24);
  }

  public playWakeupRoll() {
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(720, now);
    bp.frequency.exponentialRampToValueAtTime(1350, now + 0.08);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.22);
    bp.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    this.bindAutoDisconnect(noise, bp, gain);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    noise.start(now);
    noise.stop(now + 0.25);
  }

  public setExternalBgmSchedulerActive(active: boolean) {
    this.externalSchedulerActive = active;
    if (active && this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    } else if (!active && this.bgmTargetTrack) {
      this.ensureFallbackScheduler();
    }
  }

  private bgmIntensified = false;

  public setBgmState(opts: BgmSyncOptions) {
    if (typeof window === 'undefined') return;
    const prevTrack = this.bgmTargetTrack;
    const nextTrack = opts.track;
    const nextDucked = Boolean(opts.ducked);
    const nextPauseDucked = Boolean(opts.pauseDucked);
    const nextPaused = Boolean(opts.paused);
    const nextIntensified = Boolean(opts.bossIntensified || opts.climaxLayer);
    const nextTempoMult =
      opts.lowHpTension && nextIntensified
        ? 1.22
        : nextIntensified
          ? 1.12
          : opts.lowHpTension
            ? 1.18
            : 1.0;

    this.bgmTargetTrack = nextTrack;
    this.bgmDucked = nextDucked;
    this.bgmPauseDucked = nextPauseDucked;
    this.bgmPaused = nextPaused;
    this.bgmIntensified = nextIntensified;
    this.bgmTargetTempoMult = nextTempoMult;

    if (this.ctx && this.bgmDuckGain) {
      if (prevTrack !== nextTrack || !this.trackBuses.has(nextTrack)) {
        this.crossfadeToTrack(nextTrack, BGM_CROSSFADE_SEC);
      }
      this.syncBuses();
    }
    if (!this.externalSchedulerActive) {
      this.ensureFallbackScheduler();
    }
  }

  public stopMusic() {
    this.bgmTargetTrack = null;
    this.bgmDucked = false;
    this.bgmPauseDucked = false;
    this.bgmPaused = false;
    this.bgmIntensified = false;
    this.bgmTargetTempoMult = 1.0;
    this.musicDuckUntil = 0;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      const isRunning = this.ctx.state === 'running';
      for (const [id, bus] of this.trackBuses.entries()) {
        if (!isRunning) {
          try {
            bus.gain.gain.cancelScheduledValues(now);
            bus.gain.gain.setValueAtTime(0, now);
            bus.gain.disconnect();
          } catch {
            // Ignore disconnect errors
          }
          this.trackBuses.delete(id);
          continue;
        }
        const cur = this.computeBusLevel(bus, now);
        bus.gain.gain.cancelScheduledValues(now);
        bus.gain.gain.setValueAtTime(cur, now);
        bus.gain.gain.linearRampToValueAtTime(0, now + BGM_CROSSFADE_SEC);
        bus.fadeStartLevel = cur;
        bus.fadeTargetLevel = 0;
        bus.fadeStartTime = now;
        bus.fadeEndTime = now + BGM_CROSSFADE_SEC;
      }
    }
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    this.syncBuses();
  }

  private ensureFallbackScheduler() {
    if (typeof window === 'undefined' || this.externalSchedulerActive) return;
    if (this.musicTimerId !== null) return;
    this.musicTimerId = window.setInterval(() => {
      this.tickBgmScheduler();
    }, 40);
  }

  private computeBusLevel(bus: TrackBus, now: number): number {
    const dur = bus.fadeEndTime - bus.fadeStartTime;
    if (dur <= 0 || now >= bus.fadeEndTime) return bus.fadeTargetLevel;
    if (now <= bus.fadeStartTime) return bus.fadeStartLevel;
    const t = (now - bus.fadeStartTime) / dur;
    return bus.fadeStartLevel + (bus.fadeTargetLevel - bus.fadeStartLevel) * t;
  }

  private getOrCreateTrackBus(trackId: BgmTrackId): TrackBus | null {
    if (!this.ctx || !this.bgmDuckGain) return null;
    const existing = this.trackBuses.get(trackId);
    if (existing) return existing;

    const now = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(this.bgmDuckGain);

    const bus: TrackBus = {
      id: trackId,
      gain,
      fadeStartLevel: 0,
      fadeTargetLevel: 0,
      fadeStartTime: now,
      fadeEndTime: now,
      stepIndex: 0,
      nextNoteTime: now + 0.04,
      currentTempoMult: 1.0,
      introPending: trackId === 'victory',
    };
    this.trackBuses.set(trackId, bus);
    return bus;
  }

  private crossfadeToTrack(trackId: BgmTrackId, fadeSec = BGM_CROSSFADE_SEC) {
    if (!this.ctx || !this.bgmDuckGain) return;
    const now = this.ctx.currentTime;
    const targetBus = this.getOrCreateTrackBus(trackId);
    if (!targetBus) return;

    const curIn = this.computeBusLevel(targetBus, now);
    if (curIn <= 0.005) {
      targetBus.stepIndex = 0;
      targetBus.nextNoteTime = now + 0.04;
      targetBus.currentTempoMult = 1.0;
      targetBus.introPending = trackId === 'victory';
    }
    targetBus.gain.gain.cancelScheduledValues(now);
    targetBus.gain.gain.setValueAtTime(curIn, now);
    targetBus.gain.gain.linearRampToValueAtTime(1, now + fadeSec);
    targetBus.fadeStartLevel = curIn;
    targetBus.fadeTargetLevel = 1;
    targetBus.fadeStartTime = now;
    targetBus.fadeEndTime = now + fadeSec;

    for (const [id, otherBus] of this.trackBuses.entries()) {
      if (id === trackId) continue;
      const curOut = this.computeBusLevel(otherBus, now);
      if (curOut > 0.001 || otherBus.fadeTargetLevel > 0) {
        otherBus.gain.gain.cancelScheduledValues(now);
        otherBus.gain.gain.setValueAtTime(curOut, now);
        otherBus.gain.gain.linearRampToValueAtTime(0, now + fadeSec);
        otherBus.fadeStartLevel = curOut;
        otherBus.fadeTargetLevel = 0;
        otherBus.fadeStartTime = now;
        otherBus.fadeEndTime = now + fadeSec;
      }
    }
  }

  public tickBgmScheduler() {
    if (!this.bgmTargetTrack) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    if (this.tabHidden) return;
    if (this.muted || this.musicVolume <= 0 || this.bgmPaused) {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        for (const bus of this.trackBuses.values()) {
          bus.nextNoteTime = now + 0.05;
        }
      }
      return;
    }
    if (!this.ctx || !this.musicGain || !this.bgmDuckGain) return;
    if (this.ctx.state !== 'running') {
      const now = this.ctx.currentTime;
      for (const bus of this.trackBuses.values()) {
        bus.nextNoteTime = now + 0.05;
      }
      return;
    }

    if (!this.trackBuses.has(this.bgmTargetTrack)) {
      this.crossfadeToTrack(this.bgmTargetTrack, BGM_CROSSFADE_SEC);
    }

    const now = this.ctx.currentTime;
    for (const [id, bus] of this.trackBuses.entries()) {
      const isTarget = bus.id === this.bgmTargetTrack;
      if (!isTarget && bus.fadeTargetLevel === 0 && now >= bus.fadeEndTime + 0.05) {
        try {
          bus.gain.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        this.trackBuses.delete(id);
        continue;
      }
      const isFadingOut = bus.fadeTargetLevel === 0 && now < bus.fadeEndTime;
      if (!isTarget && !isFadingOut) continue;

      if (bus.nextNoteTime < now - 0.12) {
        bus.nextNoteTime = now + 0.04;
      }

      if (bus.introPending && isTarget) {
        bus.introPending = false;
        scheduleVictoryIntro(
          {
            ctx: this.ctx,
            out: bus.gain,
            getNoiseBuffer: this.getNoiseBufferBound,
            bindAutoDisconnect: this.bindAutoDisconnectBound,
          },
          bus.nextNoteTime,
        );
        bus.nextNoteTime += 0.36;
        bus.stepIndex = 0;
      }

      const spec = BGM_TRACK_SPECS[bus.id];
      const targetMult = spec.supportsTension ? this.bgmTargetTempoMult : 1.0;
      bus.currentTempoMult += (targetMult - bus.currentTempoMult) * 0.25;
      const effectiveBpm = spec.baseBpm * bus.currentTempoMult;
      const sixteenthDur = 60 / effectiveBpm / 4;

      const lookaheadEnd = isFadingOut
        ? Math.min(now + 0.12, bus.fadeEndTime)
        : now + 0.135;

      while (bus.nextNoteTime < lookaheadEnd) {
        scheduleBgmStep(
          {
            ctx: this.ctx,
            out: bus.gain,
            getNoiseBuffer: this.getNoiseBufferBound,
            bindAutoDisconnect: this.bindAutoDisconnectBound,
          },
          bus.id,
          bus.stepIndex,
          bus.nextNoteTime,
          sixteenthDur,
          this.bgmIntensified,
        );
        bus.nextNoteTime += sixteenthDur;
        bus.stepIndex = (bus.stepIndex + 1) % spec.totalSteps;
      }
    }
  }
}

export const sound = new SoundEngine();
