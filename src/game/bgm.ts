export type BgmTrackId =
  | 'title'
  | 'prep'
  | 'training'
  | 'battle'
  | 'boss'
  | 'victory'
  | 'defeat';

export interface BgmSyncOptions {
  track: BgmTrackId;
  ducked?: boolean;
  pauseDucked?: boolean;
  paused?: boolean;
  lowHpTension?: boolean;
  bossIntensified?: boolean;
  climaxLayer?: boolean;
  enabled?: boolean;
}

export interface BgmTrackSpec {
  id: BgmTrackId;
  label: string;
  baseBpm: number;
  totalSteps: number;
  supportsTension: boolean;
}

export const BGM_CROSSFADE_SEC = 0.4;

export const BGM_TRACK_SPECS: Record<BgmTrackId, BgmTrackSpec> = {
  title: {
    id: 'title',
    label: 'Temple Dawn',
    baseBpm: 74,
    totalSteps: 64,
    supportsTension: false,
  },
  prep: {
    id: 'prep',
    label: "Warrior's Preparation",
    baseBpm: 94,
    totalSteps: 64,
    supportsTension: false,
  },
  training: {
    id: 'training',
    label: 'Disciplined Focus',
    baseBpm: 84,
    totalSteps: 64,
    supportsTension: false,
  },
  battle: {
    id: 'battle',
    label: 'Clash of Shadows',
    baseBpm: 108,
    totalSteps: 64,
    supportsTension: true,
  },
  boss: {
    id: 'boss',
    label: 'Eclipse Ascension',
    baseBpm: 122,
    totalSteps: 64,
    supportsTension: true,
  },
  victory: {
    id: 'victory',
    label: "Honor's Echo",
    baseBpm: 104,
    totalSteps: 64,
    supportsTension: false,
  },
  defeat: {
    id: 'defeat',
    label: 'Fallen Leaf',
    baseBpm: 68,
    totalSteps: 64,
    supportsTension: false,
  },
};

export interface BgmSynthesisHost {
  ctx: AudioContext;
  out: AudioNode;
  getNoiseBuffer: (ctx: AudioContext) => AudioBuffer;
  bindAutoDisconnect: (
    src: AudioScheduledSourceNode,
    ...nodes: AudioNode[]
  ) => void;
}

// ============================================================================
// Track 1: Temple Dawn (Title Screen & Main Menu) — D In-Sen (D Eb G A C)
// ============================================================================
const TITLE_KOTO_PATTERN: ReadonlyArray<number | null> = [
  293.66, null, 311.13, null, 392.0, null, 440.0, null,
  523.25, null, 440.0, null, 392.0, null, 311.13, null,
  293.66, null, 392.0, null, 440.0, null, 587.33, null,
  523.25, null, 440.0, null, 392.0, null, 311.13, null,
  261.63, null, 293.66, null, 392.0, null, 440.0, null,
  523.25, null, 587.33, null, 440.0, null, 392.0, null,
  311.13, null, 392.0, null, 440.0, null, 392.0, null,
  311.13, null, 293.66, null, 220.0, null, 293.66, null,
];

const TITLE_FLUTE_NOTES: Record<number, {freq: number; dur: number}> = {
  0: {freq: 587.33, dur: 1.55},
  16: {freq: 523.25, dur: 1.0},
  24: {freq: 440.0, dur: 1.3},
  32: {freq: 392.0, dur: 1.15},
  40: {freq: 523.25, dur: 1.15},
  48: {freq: 622.25, dur: 0.95},
  56: {freq: 587.33, dur: 1.45},
};

const TITLE_CHIMES: Record<number, number> = {
  0: 587.33,
  32: 440.0,
};

// ============================================================================
// Track 2: Warrior's Preparation (Select, Crew, Tournament, Settings)
// ============================================================================
const PREP_KOTO_PATTERN: ReadonlyArray<number | null> = [
  293.66, null, 440.0, null, 392.0, null, 440.0, 466.16,
  440.0, null, 392.0, null, 311.13, null, 293.66, null,
  293.66, null, 392.0, null, 440.0, null, 523.25, null,
  440.0, null, 392.0, 349.23, 311.13, null, 293.66, null,
  261.63, null, 392.0, null, 440.0, null, 523.25, null,
  587.33, null, 523.25, null, 440.0, null, 392.0, null,
  311.13, null, 392.0, null, 440.0, null, 392.0, 349.23,
  311.13, null, 293.66, null, 220.0, null, 261.63, null,
];

const PREP_SHAMISEN_ACCENTS: Record<number, number> = {
  4: 293.66,
  12: 392.0,
  20: 440.0,
  28: 311.13,
  36: 392.0,
  44: 440.0,
  52: 349.23,
  60: 293.66,
};

// ============================================================================
// Track 3: Disciplined Focus (Dojo Training) — Calm minimalist koto + woodblock
// ============================================================================
const TRAINING_KOTO_PATTERN: ReadonlyArray<number | null> = [
  293.66, null, null, null, 392.0, null, 440.0, null,
  null, null, 523.25, null, 440.0, null, null, null,
  392.0, null, null, null, 349.23, null, 392.0, null,
  null, null, 293.66, null, null, null, 220.0, null,
  293.66, null, null, null, 440.0, null, 523.25, null,
  587.33, null, null, null, 440.0, null, null, null,
  392.0, null, 349.23, null, 293.66, null, null, null,
  null, null, 220.0, null, 293.66, null, null, null,
];

const TRAINING_FLUTE_NOTES: Record<number, {freq: number; dur: number}> = {
  0: {freq: 587.33, dur: 1.25},
  32: {freq: 523.25, dur: 1.15},
};

// ============================================================================
// Track 4: Clash of Shadows (Standard Battle) — Driving shamisen + taiko
// ============================================================================
const BATTLE_SHAMISEN_PATTERN: ReadonlyArray<number | null> = [
  293.66, null, 311.13, 392.0, null, 440.0, 392.0, null,
  466.16, null, 440.0, 392.0, 311.13, null, 293.66, null,
  293.66, 392.0, null, 440.0, 587.33, null, 466.16, 440.0,
  392.0, null, 440.0, 392.0, 311.13, 293.66, null, 220.0,
  293.66, null, 440.0, 392.0, null, 523.25, 440.0, null,
  587.33, null, 523.25, 440.0, 392.0, null, 349.23, null,
  293.66, 349.23, null, 392.0, 440.0, null, 523.25, 440.0,
  392.0, null, 349.23, 311.13, 293.66, null, 220.0, 293.66,
];

const BATTLE_FLUTE_NOTES: Record<number, {freq: number; dur: number}> = {
  0: {freq: 587.33, dur: 0.95},
  16: {freq: 622.25, dur: 0.72},
  32: {freq: 698.46, dur: 0.9},
  48: {freq: 523.25, dur: 0.85},
};

// ============================================================================
// Track 5: Eclipse Ascension (Void Kage Boss, Eclipse Raid, Tournament Finals)
// ============================================================================
const BOSS_BASS_PATTERN: ReadonlyArray<number | null> = [
  65.41, null, 65.41, null, 69.3, null, 65.41, null,
  65.41, null, 98.0, null, 103.83, null, 69.3, null,
  65.41, null, 65.41, null, 69.3, null, 77.78, null,
  65.41, 69.3, 65.41, null, 98.0, null, 103.83, 69.3,
  65.41, null, 65.41, null, 77.78, null, 69.3, null,
  65.41, null, 103.83, null, 98.0, null, 77.78, null,
  65.41, null, 69.3, null, 98.0, null, 103.83, null,
  98.0, null, 77.78, null, 69.3, 65.41, 98.0, null,
];

const BOSS_LEAD_PATTERN: ReadonlyArray<number | null> = [
  261.63, null, null, 277.18, null, 392.0, null, 415.3,
  392.0, null, 277.18, null, 261.63, null, null, null,
  523.25, null, 415.3, null, 392.0, null, 277.18, null,
  311.13, null, 277.18, 261.63, null, 196.0, 261.63, null,
  261.63, null, 311.13, null, 392.0, null, 415.3, null,
  523.25, null, 554.37, null, 523.25, null, 392.0, null,
  415.3, null, 392.0, null, 311.13, null, 277.18, null,
  261.63, 277.18, 311.13, null, 392.0, null, 261.63, null,
];

const BOSS_SWELLS: Record<number, {root: number; fifth: number; dur: number}> = {
  0: {root: 130.81, fifth: 196.0, dur: 1.45},
  32: {root: 138.59, fifth: 207.65, dur: 1.45},
};

// ============================================================================
// Track 6: Honor's Echo (Post-Match Victory) — Bright D Yo Pentatonic (D E F# A B)
// ============================================================================
const VICTORY_KOTO_PATTERN: ReadonlyArray<number | null> = [
  293.66, null, 329.63, null, 369.99, null, 440.0, null,
  587.33, null, 493.88, null, 440.0, null, 369.99, null,
  293.66, null, 369.99, null, 440.0, null, 587.33, null,
  659.25, null, 587.33, null, 493.88, null, 440.0, null,
  493.88, null, 440.0, null, 369.99, null, 440.0, null,
  587.33, null, 659.25, null, 739.99, null, 587.33, null,
  440.0, null, 493.88, null, 587.33, null, 440.0, null,
  369.99, null, 329.63, null, 293.66, null, 440.0, null,
];

const VICTORY_FANFARE_NOTES: Record<number, {freq: number; dur: number}> = {
  0: {freq: 587.33, dur: 0.9},
  8: {freq: 739.99, dur: 0.85},
  16: {freq: 880.0, dur: 1.05},
  28: {freq: 739.99, dur: 0.65},
  32: {freq: 659.25, dur: 0.85},
  40: {freq: 880.0, dur: 0.95},
  48: {freq: 987.77, dur: 0.7},
  56: {freq: 1174.66, dur: 1.25},
};

// ============================================================================
// Track 7: Fallen Leaf (Post-Match Defeat) — Somber solo koto in D In-Sen
// ============================================================================
const DEFEAT_KOTO_PATTERN: ReadonlyArray<number | null> = [
  440.0, null, null, null, 392.0, null, null, null,
  311.13, null, null, null, 293.66, null, null, null,
  null, null, 261.63, null, null, null, 293.66, null,
  311.13, null, null, null, 220.0, null, null, null,
  392.0, null, null, null, 349.23, null, null, null,
  311.13, null, null, null, 293.66, null, null, null,
  261.63, null, null, null, 220.0, null, null, null,
  196.0, null, null, null, 220.0, null, null, null,
];

// ============================================================================
// Low-Overhead Procedural Instrument Voices (auto-disconnected via onended)
// ============================================================================

function scheduleTaiko(
  host: BgmSynthesisHost,
  time: number,
  variant: 'deep' | 'rim' | 'war',
  amp: number,
) {
  const {ctx, out} = host;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = variant === 'rim' ? 'triangle' : 'sine';

  const startFreq = variant === 'war' ? 96 : variant === 'deep' ? 114 : 162;
  const endFreq = variant === 'war' ? 32 : variant === 'deep' ? 40 : 66;
  const decay = variant === 'war' ? 0.34 : variant === 'deep' ? 0.26 : 0.15;

  osc.frequency.setValueAtTime(startFreq, time);
  osc.frequency.exponentialRampToValueAtTime(endFreq, time + decay * 0.72);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(amp, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

  host.bindAutoDisconnect(osc, gain);
  osc.connect(gain);
  gain.connect(out);
  osc.start(time);
  osc.stop(time + decay + 0.02);

  if (variant === 'war') {
    const snap = ctx.createBufferSource();
    snap.buffer = host.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(380, time);
    bp.Q.value = 1.6;
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.001, time);
    sGain.gain.linearRampToValueAtTime(amp * 0.34, time + 0.004);
    sGain.gain.exponentialRampToValueAtTime(0.001, time + 0.07);
    host.bindAutoDisconnect(snap, bp, sGain);
    snap.connect(bp);
    bp.connect(sGain);
    sGain.connect(out);
    snap.start(time);
    snap.stop(time + 0.09);
  }
}

function scheduleWoodblock(
  host: BgmSynthesisHost,
  time: number,
  pitchMult: number,
  amp: number,
) {
  const {ctx, out} = host;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  const startF = 880 * pitchMult;
  osc.frequency.setValueAtTime(startF, time);
  osc.frequency.exponentialRampToValueAtTime(startF * 0.62, time + 0.036);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(amp, time + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.052);

  host.bindAutoDisconnect(osc, gain);
  osc.connect(gain);
  gain.connect(out);
  osc.start(time);
  osc.stop(time + 0.07);
}

function scheduleKoto(
  host: BgmSynthesisHost,
  time: number,
  freq: number,
  amp: number,
  dur = 0.48,
) {
  const {ctx, out} = host;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq * 1.016, time);
  osc.frequency.exponentialRampToValueAtTime(freq, time + 0.026);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(5200, freq * 5.2), time);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(240, freq * 1.25),
    time + dur,
  );
  filter.Q.value = 1.4;

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(amp, time + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  host.bindAutoDisconnect(osc, filter, gain);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  osc.start(time);
  osc.stop(time + dur + 0.03);
}

function scheduleShamisen(
  host: BgmSynthesisHost,
  time: number,
  freq: number,
  amp: number,
  darkEdge: boolean,
) {
  const {ctx, out} = host;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = darkEdge ? 'sawtooth' : 'triangle';
  osc.frequency.setValueAtTime(freq * 1.018, time);
  osc.frequency.exponentialRampToValueAtTime(freq, time + 0.032);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(darkEdge ? 2350 : 1900, time);
  filter.frequency.exponentialRampToValueAtTime(420, time + 0.22);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(amp, time + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

  host.bindAutoDisconnect(osc, filter, gain);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  osc.start(time);
  osc.stop(time + 0.26);
}

function scheduleShakuhachi(
  host: BgmSynthesisHost,
  time: number,
  freq: number,
  dur: number,
  amp = 0.068,
) {
  const {ctx, out} = host;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq * 0.968, time);
  osc.frequency.linearRampToValueAtTime(freq, time + 0.11);
  osc.frequency.linearRampToValueAtTime(freq * 1.004, time + dur * 0.6);
  osc.frequency.linearRampToValueAtTime(freq * 0.996, time + dur);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(amp, time + 0.14);
  gain.gain.setValueAtTime(amp * 0.85, time + dur * 0.65);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  host.bindAutoDisconnect(osc, gain);
  osc.connect(gain);
  gain.connect(out);
  osc.start(time);
  osc.stop(time + dur + 0.04);

  const noise = ctx.createBufferSource();
  noise.buffer = host.getNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(freq * 1.5, time);
  bp.Q.value = 4.8;
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.001, time);
  nGain.gain.linearRampToValueAtTime(amp * 0.24, time + 0.12);
  nGain.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.56, dur * 0.85));

  host.bindAutoDisconnect(noise, bp, nGain);
  noise.connect(bp);
  bp.connect(nGain);
  nGain.connect(out);
  noise.start(time);
  noise.stop(time + Math.min(0.58, dur));
}

function scheduleTempleChime(
  host: BgmSynthesisHost,
  time: number,
  freq: number,
  amp = 0.055,
  dur = 1.45,
) {
  const {ctx, out} = host;
  const partials = [
    {mult: 1, scale: 1.0},
    {mult: 2.756, scale: 0.34},
  ];
  for (let i = 0; i < partials.length; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * partials[i].mult, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(amp * partials[i].scale, time + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur / (i + 1));
    host.bindAutoDisconnect(osc, gain);
    osc.connect(gain);
    gain.connect(out);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }
}

function scheduleTempleWind(
  host: BgmSynthesisHost,
  time: number,
  dur = 1.65,
  amp = 0.022,
) {
  const {ctx, out} = host;
  const noise = ctx.createBufferSource();
  noise.buffer = host.getNoiseBuffer(ctx);
  noise.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(260, time);
  bp.frequency.linearRampToValueAtTime(520, time + dur * 0.45);
  bp.frequency.linearRampToValueAtTime(240, time + dur);
  bp.Q.value = 1.7;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(amp, time + dur * 0.35);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  host.bindAutoDisconnect(noise, bp, gain);
  noise.connect(bp);
  bp.connect(gain);
  gain.connect(out);
  noise.start(time);
  noise.stop(time + dur + 0.02);
}

function scheduleBossBass(
  host: BgmSynthesisHost,
  time: number,
  freq: number,
  dur: number,
) {
  const {ctx, out} = host;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, time);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(350, time);
  filter.frequency.exponentialRampToValueAtTime(110, time + dur);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.18, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  host.bindAutoDisconnect(osc, filter, gain);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  osc.start(time);
  osc.stop(time + dur + 0.02);
}

function scheduleHarmonicSwell(
  host: BgmSynthesisHost,
  time: number,
  freqs: readonly number[],
  dur: number,
  amp: number,
  bright = false,
) {
  const {ctx, out} = host;
  for (let i = 0; i < freqs.length; i++) {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = bright ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(freqs[i], time);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(bright ? 480 : 210, time);
    lp.frequency.linearRampToValueAtTime(bright ? 2100 : 880, time + dur * 0.55);
    lp.frequency.exponentialRampToValueAtTime(bright ? 640 : 240, time + dur);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(amp / freqs.length, time + dur * 0.38);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    host.bindAutoDisconnect(osc, lp, gain);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }
}

export function scheduleVictoryIntro(host: BgmSynthesisHost, startTime: number) {
  // Uplifting ceremonial taiko roll rising into triumphant D-major pentatonic chord
  const rollOffsets = [0, 0.075, 0.145, 0.21, 0.27];
  for (let i = 0; i < rollOffsets.length; i++) {
    scheduleTaiko(
      host,
      startTime + rollOffsets[i],
      i === rollOffsets.length - 1 ? 'deep' : 'rim',
      0.11 + i * 0.032,
    );
  }
  const hitTime = startTime + 0.34;
  scheduleTaiko(host, hitTime, 'deep', 0.28);
  scheduleTempleChime(host, hitTime, 587.33, 0.085, 1.5);
  scheduleHarmonicSwell(host, hitTime, [293.66, 440.0, 587.33], 0.95, 0.14, true);
}

export function scheduleBgmStep(
  host: BgmSynthesisHost,
  trackId: BgmTrackId,
  step: number,
  time: number,
  stepDur: number,
  intensified = false,
) {
  const localStep = step % 16;

  if (trackId === 'title') {
    const kotoFreq = TITLE_KOTO_PATTERN[step];
    if (kotoFreq) {
      scheduleKoto(host, time, kotoFreq, 0.09, 0.62);
    }
    const flute = TITLE_FLUTE_NOTES[step];
    if (flute) {
      scheduleShakuhachi(host, time, flute.freq, flute.dur, 0.068);
    }
    const chime = TITLE_CHIMES[step];
    if (chime) {
      scheduleTempleChime(host, time, chime, 0.052, 1.5);
    }
    if (step === 0 || step === 32) {
      scheduleTempleWind(host, time, 1.6, 0.02);
    }
    return;
  }

  if (trackId === 'prep') {
    // Muted taiko heartbeat pulse + subtle woodblock + focused koto ostinato
    if (localStep === 0 || localStep === 8) {
      scheduleTaiko(host, time, 'deep', 0.14);
    } else if (localStep === 2 || localStep === 10) {
      scheduleTaiko(host, time, 'rim', 0.085);
    } else if (localStep === 4 || localStep === 12) {
      scheduleWoodblock(host, time, 0.92, 0.042);
    }

    const kotoFreq = PREP_KOTO_PATTERN[step];
    if (kotoFreq) {
      scheduleKoto(host, time, kotoFreq, 0.095, 0.42);
    }
    const shamisenFreq = PREP_SHAMISEN_ACCENTS[step];
    if (shamisenFreq) {
      scheduleShamisen(host, time, shamisenFreq, 0.075, false);
    }
    return;
  }

  if (trackId === 'training') {
    // Calm steady bamboo woodblock rhythm + minimalist koto phrases
    if (localStep === 0) {
      scheduleWoodblock(host, time, 0.78, 0.075);
    } else if (localStep === 4 || localStep === 8 || localStep === 12) {
      scheduleWoodblock(host, time, 1.05, 0.052);
    } else if (localStep === 6 || localStep === 14) {
      scheduleWoodblock(host, time, 1.25, 0.032);
    }

    const kotoFreq = TRAINING_KOTO_PATTERN[step];
    if (kotoFreq) {
      scheduleKoto(host, time, kotoFreq, 0.088, 0.65);
    }
    const flute = TRAINING_FLUTE_NOTES[step];
    if (flute) {
      scheduleShakuhachi(host, time, flute.freq, flute.dur, 0.045);
    }
    return;
  }

  if (trackId === 'battle') {
    if (localStep === 0 || localStep === 8) {
      scheduleTaiko(host, time, intensified ? 'war' : 'deep', intensified ? 0.28 : 0.24);
    } else if (intensified && (localStep === 4 || localStep === 12)) {
      scheduleTaiko(host, time, 'war', 0.21);
    } else if (
      localStep === 6 ||
      localStep === 14 ||
      (intensified && (localStep === 2 || localStep === 10))
    ) {
      scheduleTaiko(host, time, 'rim', intensified ? 0.165 : 0.15);
    } else if (localStep === 3 || localStep === 11) {
      scheduleWoodblock(host, time, 1.04, 0.065);
    }

    const shamisenFreq = BATTLE_SHAMISEN_PATTERN[step];
    if (shamisenFreq) {
      scheduleShamisen(host, time, shamisenFreq, intensified ? 0.135 : 0.115, intensified);
    } else if (intensified && (localStep === 1 || localStep === 7 || localStep === 13 || localStep === 15)) {
      const ostinatoFreq = step >= 32 ? 440.0 : 392.0;
      scheduleShamisen(host, time, ostinatoFreq, 0.088, true);
    }
    if (localStep === 0) {
      scheduleKoto(host, time, step >= 32 ? 196.0 : 146.83, 0.07, 0.34);
    }
    const flute = BATTLE_FLUTE_NOTES[step];
    if (flute) {
      scheduleShakuhachi(host, time, flute.freq, flute.dur, 0.058);
    }
    return;
  }

  if (trackId === 'boss') {
    const isWarBeat =
      localStep === 0 ||
      localStep === 6 ||
      localStep === 8 ||
      localStep === 12 ||
      (intensified && (localStep === 4 || localStep === 14));
    const isRimBeat =
      localStep === 3 ||
      localStep === 10 ||
      localStep === 14 ||
      localStep === 15 ||
      (intensified && (localStep === 2 || localStep === 7 || localStep === 11));
    if (isWarBeat) {
      scheduleTaiko(host, time, 'war', intensified ? 0.32 : 0.29);
    } else if (isRimBeat) {
      scheduleTaiko(host, time, 'rim', intensified ? 0.17 : 0.14);
    }

    const swell = BOSS_SWELLS[step];
    if (swell) {
      scheduleHarmonicSwell(
        host,
        time,
        [swell.root, swell.fifth],
        swell.dur,
        intensified ? 0.155 : 0.13,
        false,
      );
    }

    const bassFreq = BOSS_BASS_PATTERN[step];
    if (bassFreq) {
      scheduleBossBass(host, time, bassFreq, stepDur * 1.9);
    }
    const leadFreq = BOSS_LEAD_PATTERN[step];
    if (leadFreq) {
      scheduleShamisen(host, time, leadFreq, intensified ? 0.145 : 0.125, true);
    } else if (intensified && (localStep === 2 || localStep === 10)) {
      scheduleShamisen(host, time, step >= 32 ? 277.18 : 261.63, 0.085, true);
    }
    return;
  }

  if (trackId === 'victory') {
    if (localStep === 0 || localStep === 8) {
      scheduleTaiko(host, time, 'deep', 0.18);
    } else if (localStep === 12 || localStep === 14) {
      scheduleTaiko(host, time, 'rim', 0.1);
    }
    if (step === 0 || step === 32) {
      scheduleHarmonicSwell(
        host,
        time,
        step === 0 ? [293.66, 440.0, 587.33] : [329.63, 493.88, 659.25],
        1.15,
        0.11,
        true,
      );
    }
    const kotoFreq = VICTORY_KOTO_PATTERN[step];
    if (kotoFreq) {
      scheduleKoto(host, time, kotoFreq, 0.105, 0.56);
    }
    const fanfare = VICTORY_FANFARE_NOTES[step];
    if (fanfare) {
      scheduleShakuhachi(host, time, fanfare.freq, fanfare.dur, 0.068);
    }
    return;
  }

  // 'defeat' — Fallen Leaf: respectful, somber solo koto cadence + soft breeze
  const defeatKoto = DEFEAT_KOTO_PATTERN[step];
  if (defeatKoto) {
    scheduleKoto(host, time, defeatKoto, 0.095, 0.92);
  }
  if (step === 0 || step === 32) {
    scheduleTempleWind(host, time, 1.4, 0.015);
  }
}
