import {isMobileTouchDevice} from './canvas';

export type GraphicsQualityPreset = 'low' | 'medium' | 'high' | 'custom';
export type DprScaleOption = 1 | 1.25 | 1.5 | 2;
export type ParticleDensityOption = 0.3 | 0.65 | 1;

export interface GraphicsSettings {
  preset: GraphicsQualityPreset;
  dprScale: DprScaleOption;
  particleDensity: ParticleDensityOption;
  rimLighting: boolean;
  parallaxWeather: boolean;
  smearsFlashes: boolean;
}

const STORAGE_KEY = 'shadow_elements_graphics_quality_v1';

/** True ONLY on desktop-class devices (fine pointer, no touch points, and short edge > 1024px). */
export function isDesktopGraphicsDevice(): boolean {
  if (typeof window === 'undefined') return true;
  const maxTouchPoints =
    typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0;
  const shortEdge = Math.min(window.innerWidth, window.innerHeight);
  try {
    const coarse =
      window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(any-pointer: coarse)').matches;
    return !coarse && maxTouchPoints === 0 && shortEdge > 1024;
  } catch {
    return maxTouchPoints === 0 && shortEdge > 1024;
  }
}

export function buildGraphicsPreset(
  preset: Exclude<GraphicsQualityPreset, 'custom'>,
  desktop = isDesktopGraphicsDevice(),
): GraphicsSettings {
  if (preset === 'low') {
    return {
      preset: 'low',
      dprScale: 1,
      particleDensity: 0.3,
      rimLighting: false,
      parallaxWeather: false,
      smearsFlashes: false,
    };
  }
  if (preset === 'medium') {
    return {
      preset: 'medium',
      dprScale: 1.25,
      particleDensity: 0.65,
      rimLighting: true,
      parallaxWeather: true,
      smearsFlashes: true,
    };
  }
  return {
    preset: 'high',
    dprScale: desktop ? 2 : 1.5,
    particleDensity: 1,
    rimLighting: true,
    parallaxWeather: true,
    smearsFlashes: true,
  };
}

export function getDefaultGraphicsSettings(): GraphicsSettings {
  const desktop = isDesktopGraphicsDevice();
  return buildGraphicsPreset(desktop ? 'high' : 'medium', desktop);
}

const VALID_DPR = new Set<number>([1, 1.25, 1.5, 2]);
const VALID_PARTICLES = new Set<number>([0.3, 0.65, 1]);
const VALID_PRESETS = new Set<string>(['low', 'medium', 'high', 'custom']);

export function loadGraphicsSettings(): GraphicsSettings {
  const fallback = getDefaultGraphicsSettings();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const preset: GraphicsQualityPreset = VALID_PRESETS.has(
      String(parsed.preset),
    )
      ? (parsed.preset as GraphicsQualityPreset)
      : fallback.preset;
    if (preset !== 'custom') {
      return buildGraphicsPreset(preset, isDesktopGraphicsDevice());
    }
    const desktop = isDesktopGraphicsDevice();
    let dprScale: DprScaleOption = VALID_DPR.has(Number(parsed.dprScale))
      ? (Number(parsed.dprScale) as DprScaleOption)
      : fallback.dprScale;
    if (!desktop && dprScale > 1.5) {
      dprScale = 1.5;
    }
    const particleDensity: ParticleDensityOption = VALID_PARTICLES.has(
      Number(parsed.particleDensity),
    )
      ? (Number(parsed.particleDensity) as ParticleDensityOption)
      : fallback.particleDensity;
    return {
      preset: 'custom',
      dprScale,
      particleDensity,
      rimLighting:
        typeof parsed.rimLighting === 'boolean'
          ? parsed.rimLighting
          : fallback.rimLighting,
      parallaxWeather:
        typeof parsed.parallaxWeather === 'boolean'
          ? parsed.parallaxWeather
          : fallback.parallaxWeather,
      smearsFlashes:
        typeof parsed.smearsFlashes === 'boolean'
          ? parsed.smearsFlashes
          : fallback.smearsFlashes,
    };
  } catch {
    return fallback;
  }
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  setActiveGraphicsSettings(settings);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Safe ignore in private/restricted storage modes
  }
}

// Module-level mutable singleton read directly inside the 60fps canvas loop (zero React re-renders)
let activeGraphicsSettings: GraphicsSettings = loadGraphicsSettings();

export function getActiveGraphicsSettings(): GraphicsSettings {
  return activeGraphicsSettings;
}

export function setActiveGraphicsSettings(next: GraphicsSettings): void {
  activeGraphicsSettings = next;
}

/** Resolves effective DPR cap taking into account devicePixelRatio and user Graphics Quality. */
export function getEffectiveCanvasDprCap(
  settings: GraphicsSettings = activeGraphicsSettings,
): number {
  if (isMobileTouchDevice()) return 1;
  const desktop = isDesktopGraphicsDevice();
  if (!desktop && settings.dprScale > 1.5) return 1.5;
  return settings.dprScale;
}

/** Deterministic density filter so reducing particle rendering never alters simulation RNG or replays. */
export function shouldRenderParticleIndex(
  index: number,
  density: ParticleDensityOption = activeGraphicsSettings.particleDensity,
): boolean {
  if (density >= 0.99) return true;
  if (density >= 0.6) return index % 3 !== 2; // ~66.7%
  return index % 10 < 3; // 30%
}
