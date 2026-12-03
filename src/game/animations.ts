import {
  DIR_HEAVY_SPECS,
  DIR_LIGHT_SPECS,
  DIR_UNARMED_HEAVY_SPECS,
  DIR_UNARMED_LIGHT_SPECS,
  FIGHTER_SPECS,
  GRAPPLE_SPECS,
  KICK_SPECS,
  THROW_SPECS,
  UNARMED_SPECS,
} from './constants';
import {
  AttackVariant,
  ElementStyle,
  FighterAction,
  GrappleDir,
  GrapplePhase,
} from './types';

export interface Vec2 {
  x: number;
  y: number;
}

export interface JointAngles {
  pelvisY: number;
  pelvisX: number;
  torsoAngle: number;
  headTilt: number;
  frontThigh: number;
  frontShin: number;
  backThigh: number;
  backShin: number;
  frontShoulder: number;
  frontElbow: number;
  backShoulder: number;
  backElbow: number;
  weaponAngleOffset: number;
  backWeaponAngleOffset: number;
}

export interface WorldPose {
  pelvis: Vec2;
  chest: Vec2;
  head: Vec2;
  frontShoulder: Vec2;
  frontElbow: Vec2;
  frontHand: Vec2;
  backShoulder: Vec2;
  backElbow: Vec2;
  backHand: Vec2;
  frontHip: Vec2;
  frontKnee: Vec2;
  frontFoot: Vec2;
  backHip: Vec2;
  backKnee: Vec2;
  backFoot: Vec2;
  weaponBase: Vec2;
  weaponTip: Vec2;
  backWeaponBase: Vec2;
  backWeaponTip: Vec2;
  torsoAngle: number;
  headTilt: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function lerpAngles(a: JointAngles, b: JointAngles, t: number): JointAngles {
  const k = clamp01(t);
  return {
    pelvisY: lerp(a.pelvisY, b.pelvisY, k),
    pelvisX: lerp(a.pelvisX, b.pelvisX, k),
    torsoAngle: lerp(a.torsoAngle, b.torsoAngle, k),
    headTilt: lerp(a.headTilt, b.headTilt, k),
    frontThigh: lerp(a.frontThigh, b.frontThigh, k),
    frontShin: lerp(a.frontShin, b.frontShin, k),
    backThigh: lerp(a.backThigh, b.backThigh, k),
    backShin: lerp(a.backShin, b.backShin, k),
    frontShoulder: lerp(a.frontShoulder, b.frontShoulder, k),
    frontElbow: lerp(a.frontElbow, b.frontElbow, k),
    backShoulder: lerp(a.backShoulder, b.backShoulder, k),
    backElbow: lerp(a.backElbow, b.backElbow, k),
    weaponAngleOffset: lerp(a.weaponAngleOffset, b.weaponAngleOffset, k),
    backWeaponAngleOffset: lerp(
      a.backWeaponAngleOffset,
      b.backWeaponAngleOffset,
      k,
    ),
  };
}

function getBaseStance(style: ElementStyle, time: number): JointAngles {
  const breathe = Math.sin(time * 3.1) * 0.5 + 0.5;
  if (style === 'fire' || style === 'void') {
    return {
      pelvisY: style === 'void' ? -80 + breathe * 2.5 : -78 + breathe * 2.5,
      pelvisX: 0,
      torsoAngle: style === 'void' ? 0.1 + breathe * 0.02 : 0.16 + breathe * 0.02,
      headTilt: -0.05,
      frontThigh: 0.45,
      frontShin: 0.52,
      backThigh: -0.48,
      backShin: 0.34,
      frontShoulder: (style === 'void' ? 0.78 : 0.9) + breathe * 0.04,
      frontElbow: 0.72,
      backShoulder: style === 'void' ? -0.15 : 0.35,
      backElbow: 1.05,
      weaponAngleOffset: style === 'void' ? -0.72 : -0.58,
      backWeaponAngleOffset: 0.2,
    };
  }
  if (style === 'earth') {
    return {
      pelvisY: -75 + breathe * 2,
      pelvisX: -2,
      torsoAngle: 0.22 + breathe * 0.02,
      headTilt: -0.08,
      frontThigh: 0.52,
      frontShin: 0.6,
      backThigh: -0.56,
      backShin: 0.38,
      frontShoulder: 0.68 + breathe * 0.03,
      frontElbow: 0.92,
      backShoulder: -0.18,
      backElbow: 0.65,
      weaponAngleOffset: -1.15,
      backWeaponAngleOffset: 0.2,
    };
  }
  if (style === 'water') {
    return {
      pelvisY: -77 + breathe * 2.5,
      pelvisX: -2,
      torsoAngle: 0.18 + breathe * 0.02,
      headTilt: -0.06,
      frontThigh: 0.5,
      frontShin: 0.56,
      backThigh: -0.54,
      backShin: 0.36,
      frontShoulder: 0.85 + breathe * 0.04,
      frontElbow: 0.65,
      backShoulder: -0.25,
      backElbow: 1.1,
      weaponAngleOffset: 0.04,
      backWeaponAngleOffset: 0.2,
    };
  }
  return {
    pelvisY: -71 + breathe * 3,
    pelvisX: 4,
    torsoAngle: 0.34 + breathe * 0.025,
    headTilt: -0.14,
    frontThigh: 0.65,
    frontShin: 0.82,
    backThigh: -0.52,
    backShin: 0.52,
    frontShoulder: 1.08 + breathe * 0.04,
    frontElbow: 0.88,
    backShoulder: -0.38,
    backElbow: 0.96,
    weaponAngleOffset: -0.45,
    backWeaponAngleOffset: 2.35,
  };
}

export function getJointAngles(
  style: ElementStyle,
  action: FighterAction,
  actionTime: number,
  actionDuration: number,
  elapsed: number,
  comboStep: 1 | 2 | 3 = 1,
  isDisarmed = false,
  attackVariant: AttackVariant = 'neutral',
  grappleDir: GrappleDir = 'forward',
  grapplePhase: GrapplePhase = 'none',
): JointAngles {
  const baseIdle = getBaseStance(style, elapsed);
  const idle: JointAngles = isDisarmed
    ? {
        ...baseIdle,
        frontShoulder: 1.02 + Math.sin(elapsed * 3.1) * 0.04,
        frontElbow: 1.56,
        backShoulder: 0.68,
        backElbow: 1.72,
      }
    : baseIdle;
  const spec = FIGHTER_SPECS[style];

  switch (action) {
    case 'idle':
      return idle;

    case 'walk': {
      const cycle =
        elapsed *
        (style === 'wind'
          ? 12.5
          : style === 'fire'
            ? 10.5
            : style === 'water'
              ? 9.8
              : 8.5);
      const s = Math.sin(cycle);
      const c = Math.cos(cycle);
      return {
        ...idle,
        pelvisY: idle.pelvisY + Math.abs(c) * 4,
        torsoAngle: idle.torsoAngle + 0.08,
        frontThigh: 0.14 + s * 0.48,
        frontShin: 0.34 + Math.max(0, -c) * 0.46,
        backThigh: 0.14 - s * 0.48,
        backShin: 0.34 + Math.max(0, c) * 0.46,
        frontShoulder: idle.frontShoulder - s * 0.1,
        backShoulder: idle.backShoulder + s * 0.14,
      };
    }

    case 'dodge': {
      return {
        ...idle,
        pelvisY: -58,
        pelvisX: 14,
        torsoAngle: 0.68,
        headTilt: -0.25,
        frontThigh: 0.95,
        frontShin: 1.15,
        backThigh: -0.95,
        backShin: 0.45,
        frontShoulder: -0.45,
        frontElbow: 0.55,
        backShoulder: -0.75,
        backElbow: 0.45,
        weaponAngleOffset: -0.35,
        backWeaponAngleOffset: 0.4,
      };
    }

    case 'jump': {
      return {
        ...idle,
        pelvisY: -82,
        torsoAngle: 0.28,
        frontThigh: 0.95,
        frontShin: 1.15,
        backThigh: -0.15,
        backShin: 1.25,
        frontShoulder: style === 'fire' || style === 'wind' ? 1.25 : 0.85,
        frontElbow: 0.95,
        backShoulder: -0.45,
        backElbow: 0.85,
        weaponAngleOffset:
          style === 'fire'
            ? -0.8
            : style === 'earth'
              ? -1.3
              : style === 'water'
                ? 0.2
                : -0.5,
      };
    }

    case 'crouch': {
      return {
        ...idle,
        pelvisY: -42,
        pelvisX: 6,
        torsoAngle: 0.62,
        headTilt: -0.18,
        frontThigh: 1.18,
        frontShin: 1.74,
        backThigh: -0.28,
        backShin: 1.42,
        frontShoulder: 0.78,
        frontElbow: 1.18,
        backShoulder: 0.3,
        backElbow: 1.2,
        weaponAngleOffset:
          style === 'fire'
            ? -0.35
            : style === 'earth'
              ? -0.9
              : style === 'water'
                ? 0.1
                : -0.4,
      };
    }

    case 'block': {
      return {
        ...idle,
        pelvisY: -70,
        pelvisX: -8,
        torsoAngle: -0.05,
        headTilt: 0.05,
        frontThigh: 0.56,
        frontShin: 0.72,
        backThigh: -0.62,
        backShin: 0.45,
        frontShoulder: 1.48,
        frontElbow: 1.22,
        backShoulder: 1.15,
        backElbow: 1.35,
        weaponAngleOffset: style === 'fire' || style === 'wind' ? 0.65 : 0.4,
        backWeaponAngleOffset: 0.7,
      };
    }

    case 'skill': {
      if (style === 'fire') {
        // Ember Counter blazing parry guard
        return {
          ...idle,
          pelvisY: -64,
          pelvisX: -6,
          torsoAngle: 0.14,
          headTilt: -0.08,
          frontThigh: 0.76,
          frontShin: 0.94,
          backThigh: -0.74,
          backShin: 0.52,
          frontShoulder: 1.62,
          frontElbow: 1.12,
          backShoulder: 0.48,
          backElbow: 1.35,
          weaponAngleOffset: 0.72,
        };
      }
      if (style === 'earth') {
        // Stone Skin rooted iron fortress brace
        const t = clamp01(actionTime / Math.max(0.16, actionDuration));
        const brace: JointAngles = {
          ...idle,
          pelvisY: -62,
          pelvisX: 0,
          torsoAngle: 0.16,
          headTilt: -0.06,
          frontThigh: 0.84,
          frontShin: 0.98,
          backThigh: -0.84,
          backShin: 0.72,
          frontShoulder: 1.05,
          frontElbow: 1.18,
          backShoulder: 0.92,
          backElbow: 1.22,
          weaponAngleOffset: -0.25,
        };
        return lerpAngles(idle, brace, easeOutCubic(Math.min(1, t * 2)));
      }
      if (style === 'water') {
        // Tidal Blink fluid mist crouch-lunge
        return {
          ...idle,
          pelvisY: -60,
          pelvisX: 12,
          torsoAngle: 0.44,
          headTilt: -0.18,
          frontThigh: 0.92,
          frontShin: 1.06,
          backThigh: -0.82,
          backShin: 0.45,
          frontShoulder: 1.35,
          frontElbow: 0.55,
          backShoulder: -0.65,
          backElbow: 0.6,
          weaponAngleOffset: 0.15,
        };
      }
      if (style === 'wind') {
        // Gale Vault ascending wind vortex spin
        return {
          ...idle,
          pelvisY: -88,
          pelvisX: 4,
          torsoAngle: -0.12,
          headTilt: 0.08,
          frontThigh: 1.54,
          frontShin: 1.48,
          backThigh: -0.32,
          backShin: 1.18,
          frontShoulder: 2.35,
          frontElbow: 0.35,
          backShoulder: -0.95,
          backElbow: 0.4,
          weaponAngleOffset: 0.32,
          backWeaponAngleOffset: -0.32,
        };
      }
      // Void Phase shadowy glide
      return {
        ...idle,
        pelvisY: -64,
        pelvisX: 16,
        torsoAngle: 0.62,
        headTilt: -0.22,
        frontThigh: 0.88,
        frontShin: 0.98,
        backThigh: -0.92,
        backShin: 0.42,
        frontShoulder: -0.45,
        frontElbow: 0.45,
        backShoulder: -0.78,
        backElbow: 0.38,
        weaponAngleOffset: -0.35,
      };
    }

    case 'attack_light': {
      if (attackVariant !== 'neutral') {
        if (isDisarmed) {
          const atkSpec = DIR_UNARMED_LIGHT_SPECS[attackVariant];
          const {windup, active, recovery} = atkSpec;

          if (attackVariant === 'forward') {
            // Advancing double-jab / palm thrust
            const windPose: JointAngles = {
              ...idle,
              pelvisY: -70,
              pelvisX: -4,
              torsoAngle: 0.24,
              frontShoulder: 0.72,
              frontElbow: 1.78,
              backShoulder: 0.35,
              backElbow: 1.72,
            };
            const activePose: JointAngles = {
              ...idle,
              pelvisY: -68,
              pelvisX: 22,
              torsoAngle: 0.44,
              frontThigh: 0.86,
              frontShin: 0.78,
              backThigh: -0.82,
              backShin: 0.22,
              frontShoulder: 1.68,
              frontElbow: 0.06,
              backShoulder: 1.48,
              backElbow: 0.28,
            };
            if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
            if (actionTime < windup + active)
              return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
            return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
          }

          if (attackVariant === 'up') {
            // Crisp rising anti-air uppercut
            const windPose: JointAngles = {
              ...idle,
              pelvisY: -56,
              pelvisX: -4,
              torsoAngle: 0.44,
              frontThigh: 0.92,
              frontShin: 1.24,
              frontShoulder: -0.32,
              frontElbow: 1.45,
              backShoulder: 0.55,
              backElbow: 1.5,
            };
            const activePose: JointAngles = {
              ...idle,
              pelvisY: -86,
              pelvisX: 16,
              torsoAngle: -0.2,
              headTilt: 0.14,
              frontThigh: 0.62,
              frontShin: 0.4,
              backThigh: -0.72,
              backShin: 0.24,
              frontShoulder: 2.74,
              frontElbow: 0.42,
              backShoulder: -0.42,
              backElbow: 1.18,
            };
            if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
            if (actionTime < windup + active)
              return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
            return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
          }

          if (attackVariant === 'down') {
            // Crouching low punch / body jab
            const windPose: JointAngles = {
              ...idle,
              pelvisY: -44,
              pelvisX: 2,
              torsoAngle: 0.58,
              frontThigh: 1.18,
              frontShin: 1.72,
              backThigh: -0.32,
              backShin: 1.38,
              frontShoulder: 0.42,
              frontElbow: 1.65,
              backShoulder: 0.32,
              backElbow: 1.5,
            };
            const activePose: JointAngles = {
              ...idle,
              pelvisY: -42,
              pelvisX: 18,
              torsoAngle: 0.64,
              frontThigh: 1.14,
              frontShin: 1.64,
              backThigh: -0.58,
              backShin: 1.08,
              frontShoulder: 1.26,
              frontElbow: 0.08,
              backShoulder: 0.22,
              backElbow: 1.45,
            };
            if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
            if (actionTime < windup + active)
              return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
            return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
          }

          // Aerial flying punch
          const airIdle: JointAngles = {
            ...idle,
            pelvisY: -82,
            torsoAngle: 0.28,
            frontThigh: 0.95,
            frontShin: 1.15,
            backThigh: -0.15,
            backShin: 1.25,
          };
          const windPose: JointAngles = {
            ...airIdle,
            frontShoulder: 0.45,
            frontElbow: 1.65,
          };
          const activePose: JointAngles = {
            ...airIdle,
            pelvisX: 14,
            torsoAngle: 0.42,
            frontThigh: 1.12,
            frontShin: 1.28,
            backThigh: -0.35,
            backShin: 1.35,
            frontShoulder: 1.66,
            frontElbow: 0.06,
            backShoulder: -0.52,
            backElbow: 1.2,
          };
          if (actionTime < windup) return lerpAngles(airIdle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, airIdle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        // Armed Directional Light Attacks
        const atkSpec = DIR_LIGHT_SPECS[style][attackVariant];
        const {windup, active, recovery} = atkSpec;

        if (attackVariant === 'forward') {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -70,
            pelvisX: -8,
            torsoAngle: 0.14,
            frontShoulder: 0.35,
            frontElbow: 1.38,
            backShoulder: -0.35,
            backElbow: 1.0,
            weaponAngleOffset: style === 'earth' ? -1.1 : -0.35,
            backWeaponAngleOffset: 0.4,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -66,
            pelvisX: 24,
            torsoAngle: 0.46,
            frontThigh: 0.9,
            frontShin: 0.84,
            backThigh: -0.84,
            backShin: 0.22,
            frontShoulder: 1.64,
            frontElbow: 0.06,
            backShoulder: style === 'wind' ? 1.56 : -0.65,
            backElbow: style === 'wind' ? 0.12 : 0.48,
            weaponAngleOffset: style === 'earth' ? -0.05 : style === 'water' ? 0.0 : 0.12,
            backWeaponAngleOffset: 0.06,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (attackVariant === 'up') {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -58,
            pelvisX: -6,
            torsoAngle: 0.42,
            frontThigh: 0.92,
            frontShin: 1.2,
            frontShoulder: 0.18,
            frontElbow: 0.65,
            backShoulder: -0.45,
            backElbow: 0.95,
            weaponAngleOffset: 0.85,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -86,
            pelvisX: 16,
            torsoAngle: -0.22,
            headTilt: 0.14,
            frontThigh: 0.64,
            frontShin: 0.42,
            backThigh: -0.76,
            backShin: 0.24,
            frontShoulder: 2.68,
            frontElbow: 0.12,
            backShoulder: style === 'earth' ? 2.15 : -0.65,
            backElbow: style === 'earth' ? 0.25 : 0.55,
            weaponAngleOffset: style === 'earth' ? -0.15 : -0.1,
            backWeaponAngleOffset: -0.15,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (attackVariant === 'down') {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -44,
            pelvisX: -4,
            torsoAngle: 0.54,
            frontThigh: 1.18,
            frontShin: 1.72,
            backThigh: -0.34,
            backShin: 1.38,
            frontShoulder: 0.18,
            frontElbow: 1.15,
            weaponAngleOffset: -0.55,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -42,
            pelvisX: 20,
            torsoAngle: 0.68,
            frontThigh: 1.16,
            frontShin: 1.68,
            backThigh: -0.68,
            backShin: 1.02,
            frontShoulder: 1.14,
            frontElbow: 0.1,
            backShoulder: style === 'wind' ? 1.05 : -0.58,
            backElbow: style === 'wind' ? 0.14 : 0.6,
            weaponAngleOffset: style === 'earth' ? 0.22 : 0.18,
            backWeaponAngleOffset: 0.18,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        // Armed Aerial Light Attack
        const airIdle: JointAngles = {
          ...idle,
          pelvisY: -82,
          torsoAngle: 0.28,
          frontThigh: 0.95,
          frontShin: 1.15,
          backThigh: -0.15,
          backShin: 1.25,
        };
        const windPose: JointAngles = {
          ...airIdle,
          frontShoulder: 0.42,
          frontElbow: 1.35,
          weaponAngleOffset: -0.85,
        };
        const activePose: JointAngles = {
          ...airIdle,
          pelvisX: 16,
          torsoAngle: 0.42,
          frontThigh: 1.08,
          frontShin: 1.22,
          backThigh: -0.35,
          backShin: 1.35,
          frontShoulder: 1.72,
          frontElbow: 0.08,
          backShoulder: style === 'wind' ? 1.54 : -0.58,
          backElbow: style === 'wind' ? 0.12 : 0.6,
          weaponAngleOffset: style === 'earth' ? 0.14 : 0.06,
          backWeaponAngleOffset: -0.1,
        };
        if (actionTime < windup) return lerpAngles(airIdle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, airIdle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (isDisarmed) {
        const atkSpec =
          comboStep === 3
            ? UNARMED_SPECS.light3
            : comboStep === 2
              ? UNARMED_SPECS.light2
              : UNARMED_SPECS.light;
        const {windup, active, recovery} = atkSpec;

        if (comboStep === 2) {
          // Rear cross punch
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -73,
            pelvisX: -4,
            torsoAngle: 0.14,
            frontShoulder: 0.52,
            frontElbow: 1.45,
            backShoulder: -0.15,
            backElbow: 1.65,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -72,
            pelvisX: 16,
            torsoAngle: 0.34,
            frontThigh: 0.72,
            frontShin: 0.68,
            backThigh: -0.68,
            backShin: 0.24,
            frontShoulder: 0.25,
            frontElbow: 1.4,
            backShoulder: 1.78,
            backElbow: 0.08,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (comboStep === 3) {
          // Rising martial uppercut finisher
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -54,
            pelvisX: -6,
            torsoAngle: 0.48,
            frontThigh: 0.94,
            frontShin: 1.28,
            frontShoulder: -0.25,
            frontElbow: 1.4,
            backShoulder: 0.45,
            backElbow: 1.5,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -86,
            pelvisX: 20,
            torsoAngle: -0.16,
            frontThigh: 0.68,
            frontShin: 0.42,
            backThigh: -0.78,
            backShin: 0.22,
            frontShoulder: 2.52,
            frontElbow: 0.58,
            backShoulder: -0.45,
            backElbow: 1.2,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        // Hit 1: Snappy lead jab
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -74,
          pelvisX: -4,
          torsoAngle: 0.14,
          frontShoulder: 0.65,
          frontElbow: 1.72,
          backShoulder: 0.58,
          backElbow: 1.65,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -72,
          pelvisX: 12,
          torsoAngle: 0.26,
          frontThigh: 0.64,
          frontShin: 0.64,
          backThigh: -0.64,
          backShin: 0.24,
          frontShoulder: 1.68,
          frontElbow: 0.08,
          backShoulder: 0.62,
          backElbow: 1.65,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      const atkSpec =
        comboStep === 3
          ? spec.light3
          : comboStep === 2
            ? spec.light2
            : spec.light;
      const {windup, active, recovery} = atkSpec;

      if (style === 'fire' || style === 'void') {
        if (comboStep === 2) {
          // Fast reverse rising slash
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -70,
            pelvisX: 4,
            torsoAngle: 0.3,
            frontShoulder: 0.65,
            frontElbow: 0.55,
            backShoulder: -0.4,
            backElbow: 0.85,
            weaponAngleOffset: 0.85,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -76,
            pelvisX: 18,
            torsoAngle: 0.14,
            frontThigh: 0.75,
            frontShin: 0.68,
            backThigh: -0.72,
            backShin: 0.24,
            frontShoulder: 2.05,
            frontElbow: 0.16,
            backShoulder: -0.65,
            backElbow: 0.55,
            weaponAngleOffset: -0.15,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (comboStep === 3) {
          // Hit 3 Finisher: Spinning upward katana slash
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -56,
            pelvisX: -8,
            torsoAngle: 0.52,
            frontThigh: 0.95,
            frontShin: 1.25,
            frontShoulder: 0.15,
            frontElbow: 0.7,
            backShoulder: -0.5,
            backElbow: 0.9,
            weaponAngleOffset: 1.1,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -88,
            pelvisX: 24,
            torsoAngle: -0.18,
            frontThigh: 0.75,
            frontShin: 0.45,
            backThigh: -0.85,
            backShin: 0.25,
            frontShoulder: 2.65,
            frontElbow: 0.08,
            backShoulder: -0.75,
            backElbow: 0.4,
            weaponAngleOffset: -0.25,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        const windPose: JointAngles = {
          ...idle,
          pelvisY: -74,
          pelvisX: -8,
          torsoAngle: -0.1,
          frontShoulder: 0.32,
          frontElbow: 1.45,
          backShoulder: -0.3,
          backElbow: 0.9,
          weaponAngleOffset: -0.95,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -72,
          pelvisX: 16,
          torsoAngle: 0.36,
          frontThigh: 0.72,
          frontShin: 0.72,
          backThigh: -0.7,
          backShin: 0.2,
          frontShoulder: 1.62,
          frontElbow: 0.14,
          backShoulder: -0.55,
          backElbow: 0.55,
          weaponAngleOffset: 0.08,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'earth') {
        if (comboStep === 2) {
          // Fast reverse horizontal backhand hammer swing
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -72,
            pelvisX: 6,
            torsoAngle: 0.32,
            frontShoulder: 0.55,
            frontElbow: 0.75,
            weaponAngleOffset: 0.65,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -72,
            pelvisX: 20,
            torsoAngle: 0.18,
            frontThigh: 0.72,
            frontShin: 0.72,
            frontShoulder: 1.92,
            frontElbow: 0.16,
            backShoulder: 1.35,
            backElbow: 0.38,
            weaponAngleOffset: -0.22,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (comboStep === 3) {
          // Hit 3 Finisher: Heavy hammer uppercut
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -54,
            pelvisX: -12,
            torsoAngle: 0.62,
            frontThigh: 0.96,
            frontShin: 1.35,
            frontShoulder: 0.25,
            frontElbow: 0.55,
            backShoulder: 0.1,
            backElbow: 0.7,
            weaponAngleOffset: 0.95,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -88,
            pelvisX: 22,
            torsoAngle: -0.24,
            frontThigh: 0.65,
            frontShin: 0.4,
            backThigh: -0.82,
            backShin: 0.24,
            frontShoulder: 2.55,
            frontElbow: 0.12,
            backShoulder: 2.15,
            backElbow: 0.28,
            weaponAngleOffset: -0.35,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        const windPose: JointAngles = {
          ...idle,
          pelvisY: -72,
          pelvisX: -10,
          torsoAngle: -0.14,
          frontShoulder: 0.2,
          frontElbow: 1.25,
          backShoulder: -0.35,
          backElbow: 1.1,
          weaponAngleOffset: -1.35,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -70,
          pelvisX: 18,
          torsoAngle: 0.38,
          frontThigh: 0.7,
          frontShin: 0.75,
          backThigh: -0.7,
          backShin: 0.25,
          frontShoulder: 1.55,
          frontElbow: 0.22,
          backShoulder: 1.18,
          backElbow: 0.45,
          weaponAngleOffset: -0.12,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'water') {
        if (comboStep === 2) {
          // Fast reverse diagonal spear flick
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -75,
            pelvisX: -8,
            torsoAngle: 0.1,
            frontShoulder: 1.95,
            frontElbow: 0.75,
            weaponAngleOffset: -0.35,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -70,
            pelvisX: 22,
            torsoAngle: 0.44,
            frontThigh: 0.85,
            frontShin: 0.82,
            frontShoulder: 1.48,
            frontElbow: 0.08,
            weaponAngleOffset: 0.08,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (comboStep === 3) {
          // Hit 3 Finisher: Low sweeping spear trip along the floor
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -54,
            pelvisX: -12,
            torsoAngle: 0.38,
            frontThigh: 1.02,
            frontShin: 1.45,
            frontShoulder: -0.35,
            frontElbow: 0.65,
            weaponAngleOffset: 0.45,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -44,
            pelvisX: 26,
            torsoAngle: 0.72,
            frontThigh: 1.15,
            frontShin: 1.65,
            backThigh: -0.88,
            backShin: 0.35,
            frontShoulder: 1.12,
            frontElbow: 0.08,
            backShoulder: -0.65,
            backElbow: 0.55,
            weaponAngleOffset: 0.32,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        const windPose: JointAngles = {
          ...idle,
          pelvisY: -74,
          pelvisX: -12,
          torsoAngle: 0.06,
          frontShoulder: 0.48,
          frontElbow: 1.28,
          backShoulder: -0.35,
          backElbow: 0.95,
          weaponAngleOffset: -0.22,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: 24,
          torsoAngle: 0.46,
          frontThigh: 0.85,
          frontShin: 0.85,
          backThigh: -0.82,
          backShin: 0.22,
          frontShoulder: 1.62,
          frontElbow: 0.08,
          backShoulder: -0.6,
          backElbow: 0.42,
          weaponAngleOffset: -0.02,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      // Wind: 3-hit twin dagger chain
      if (comboStep === 2) {
        // Off-hand reverse dagger whip
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: 6,
          torsoAngle: 0.35,
          frontShoulder: 0.2,
          frontElbow: 1.1,
          backShoulder: 0.15,
          backElbow: 1.35,
          weaponAngleOffset: -0.4,
          backWeaponAngleOffset: -0.8,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -70,
          pelvisX: 18,
          torsoAngle: 0.48,
          frontShoulder: 0.55,
          frontElbow: 0.9,
          backShoulder: 1.85,
          backElbow: 0.12,
          weaponAngleOffset: -0.3,
          backWeaponAngleOffset: 0.18,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (comboStep === 3) {
        // Hit 3 Finisher: Rapid twin-dagger cross slash
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -62,
          pelvisX: -8,
          torsoAngle: 0.52,
          frontShoulder: 2.05,
          frontElbow: 1.0,
          backShoulder: 1.9,
          backElbow: 1.05,
          weaponAngleOffset: -0.7,
          backWeaponAngleOffset: 0.7,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -76,
          pelvisX: 26,
          torsoAngle: 0.58,
          frontThigh: 0.88,
          frontShin: 0.78,
          backThigh: -0.92,
          backShin: 0.25,
          frontShoulder: 1.25,
          frontElbow: 0.08,
          backShoulder: 1.92,
          backElbow: 0.1,
          weaponAngleOffset: 0.38,
          backWeaponAngleOffset: -0.38,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      const windPose: JointAngles = {
        ...idle,
        pelvisY: -69,
        pelvisX: -4,
        torsoAngle: 0.18,
        frontShoulder: 0.4,
        frontElbow: 1.5,
        backShoulder: 0.8,
        backElbow: 1.2,
        weaponAngleOffset: -0.9,
        backWeaponAngleOffset: 0.5,
      };
      const activePose: JointAngles = {
        ...idle,
        pelvisY: -68,
        pelvisX: 16,
        torsoAngle: 0.46,
        frontThigh: 0.78,
        frontShin: 0.85,
        backThigh: -0.68,
        backShin: 0.35,
        frontShoulder: 1.72,
        frontElbow: 0.12,
        backShoulder: 1.38,
        backElbow: 0.35,
        weaponAngleOffset: 0.18,
        backWeaponAngleOffset: 0.15,
      };
      if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
      if (actionTime < windup + active)
        return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
      return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
    }

    case 'attack_heavy': {
      if (attackVariant !== 'neutral') {
        if (isDisarmed) {
          const {windup, active, recovery} = DIR_UNARMED_HEAVY_SPECS[attackVariant];
          if (attackVariant === 'forward') {
            // Advancing spinning elbow strike
            const windPose: JointAngles = {
              ...idle,
              pelvisY: -66,
              pelvisX: -10,
              torsoAngle: 0.12,
              frontShoulder: -0.35,
              frontElbow: 1.85,
              backShoulder: 0.6,
              backElbow: 1.5,
            };
            const activePose: JointAngles = {
              ...idle,
              pelvisY: -68,
              pelvisX: 28,
              torsoAngle: 0.46,
              frontThigh: 0.92,
              frontShin: 0.88,
              backThigh: -0.86,
              backShin: 0.22,
              frontShoulder: 1.58,
              frontElbow: 1.88,
              backShoulder: -0.55,
              backElbow: 0.72,
            };
            if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
            if (actionTime < windup + active)
              return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
            return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
          }

          if (attackVariant === 'up') {
            // Rising dragon uppercut
            const windPose: JointAngles = {
              ...idle,
              pelvisY: -48,
              pelvisX: -8,
              torsoAngle: 0.52,
              frontThigh: 1.05,
              frontShin: 1.44,
              frontShoulder: -0.55,
              frontElbow: 1.32,
            };
            const activePose: JointAngles = {
              ...idle,
              pelvisY: -94,
              pelvisX: 20,
              torsoAngle: -0.24,
              headTilt: 0.16,
              frontThigh: 1.22,
              frontShin: 1.1,
              backThigh: -0.68,
              backShin: 0.34,
              frontShoulder: 2.86,
              frontElbow: 0.34,
              backShoulder: -0.64,
              backElbow: 0.88,
            };
            if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
            if (actionTime < windup + active)
              return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
            return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
          }

          if (attackVariant === 'down') {
            // Low spinning floor palm sweep
            const windPose: JointAngles = {
              ...idle,
              pelvisY: -42,
              pelvisX: -8,
              torsoAngle: 0.45,
              frontThigh: 1.15,
              frontShin: 1.65,
              frontShoulder: -0.45,
              frontElbow: 1.2,
            };
            const activePose: JointAngles = {
              ...idle,
              pelvisY: -38,
              pelvisX: 24,
              torsoAngle: 0.72,
              frontThigh: 1.22,
              frontShin: 1.72,
              backThigh: -0.92,
              backShin: 0.35,
              frontShoulder: 1.02,
              frontElbow: 0.12,
              backShoulder: -0.78,
              backElbow: 0.38,
            };
            if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
            if (actionTime < windup + active)
              return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
            return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
          }

          // Unarmed Aerial Dive Slam (Meteor Fist Plunge)
          const airIdle: JointAngles = {
            ...idle,
            pelvisY: -82,
            torsoAngle: 0.28,
            frontThigh: 0.95,
            frontShin: 1.15,
            backThigh: -0.15,
            backShin: 1.25,
          };
          const windPose: JointAngles = {
            ...airIdle,
            pelvisY: -86,
            torsoAngle: -0.18,
            frontShoulder: 2.5,
            frontElbow: 0.55,
          };
          const divePose: JointAngles = {
            ...airIdle,
            pelvisY: -66,
            pelvisX: 18,
            torsoAngle: 0.86,
            frontThigh: 1.18,
            frontShin: 1.48,
            backThigh: -0.58,
            backShin: 0.72,
            frontShoulder: 0.62,
            frontElbow: 0.1,
            backShoulder: -0.72,
            backElbow: 0.45,
          };
          if (actionTime < windup) return lerpAngles(airIdle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, divePose, easeOutCubic(Math.min(1, (actionTime - windup) / 0.12)));
          return lerpAngles(divePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        // Armed Directional Heavy Attacks
        const {windup, active, recovery} = DIR_HEAVY_SPECS[style][attackVariant];
        if (attackVariant === 'forward') {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -72,
            pelvisX: -16,
            torsoAngle: -0.24,
            frontShoulder: 2.55,
            frontElbow: 0.55,
            backShoulder: 2.05,
            backElbow: 0.8,
            weaponAngleOffset: -0.82,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -62,
            pelvisX: 30,
            torsoAngle: 0.58,
            frontThigh: 0.96,
            frontShin: 0.98,
            backThigh: -0.9,
            backShin: 0.2,
            frontShoulder: 1.38,
            frontElbow: 0.08,
            backShoulder: style === 'earth' ? 0.95 : style === 'wind' ? 1.72 : -0.68,
            backElbow: style === 'wind' ? 0.14 : 0.35,
            weaponAngleOffset: 0.24,
            backWeaponAngleOffset: -0.2,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (attackVariant === 'up') {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -54,
            pelvisX: -12,
            torsoAngle: 0.58,
            frontThigh: 1.0,
            frontShin: 1.38,
            frontShoulder: -0.18,
            frontElbow: 0.6,
            backShoulder: -0.45,
            backElbow: 0.85,
            weaponAngleOffset: 0.95,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -90,
            pelvisX: 22,
            torsoAngle: -0.28,
            headTilt: 0.16,
            frontThigh: 0.65,
            frontShin: 0.42,
            backThigh: -0.82,
            backShin: 0.22,
            frontShoulder: 2.82,
            frontElbow: 0.08,
            backShoulder: style === 'earth' ? 2.35 : -0.75,
            backElbow: style === 'earth' ? 0.22 : 0.42,
            weaponAngleOffset: -0.22,
            backWeaponAngleOffset: 0.22,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (attackVariant === 'down') {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -44,
            pelvisX: -10,
            torsoAngle: 0.46,
            frontThigh: 1.15,
            frontShin: 1.65,
            frontShoulder: -0.35,
            frontElbow: 0.8,
            weaponAngleOffset: -0.55,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -40,
            pelvisX: 26,
            torsoAngle: 0.74,
            frontThigh: 1.2,
            frontShin: 1.68,
            backThigh: -0.9,
            backShin: 0.34,
            frontShoulder: 0.96,
            frontElbow: 0.1,
            backShoulder: style === 'earth' ? 0.75 : style === 'wind' ? 1.18 : -0.7,
            backElbow: 0.25,
            weaponAngleOffset: 0.38,
            backWeaponAngleOffset: -0.25,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        // Armed Aerial Dive Slam
        const airIdle: JointAngles = {
          ...idle,
          pelvisY: -82,
          torsoAngle: 0.28,
          frontThigh: 0.95,
          frontShin: 1.15,
          backThigh: -0.15,
          backShin: 1.25,
        };
        const windPose: JointAngles = {
          ...airIdle,
          pelvisY: -88,
          torsoAngle: -0.24,
          frontShoulder: 2.75,
          frontElbow: 0.32,
          backShoulder: 2.25,
          backElbow: 0.55,
          weaponAngleOffset: -0.5,
        };
        const divePose: JointAngles = {
          ...airIdle,
          pelvisY: -62,
          pelvisX: 20,
          torsoAngle: 0.88,
          frontThigh: 1.16,
          frontShin: 1.44,
          backThigh: -0.62,
          backShin: 0.7,
          frontShoulder: 0.55,
          frontElbow: 0.08,
          backShoulder: style === 'earth' ? 0.42 : style === 'wind' ? 0.75 : -0.7,
          backElbow: 0.25,
          weaponAngleOffset: 0.44,
          backWeaponAngleOffset: -0.35,
        };
        if (actionTime < windup) return lerpAngles(airIdle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, divePose, easeOutCubic(Math.min(1, (actionTime - windup) / 0.12)));
        return lerpAngles(divePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (isDisarmed) {
        const {windup, active, recovery} = UNARMED_SPECS.heavy;
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -58,
          pelvisX: -12,
          torsoAngle: 0.44,
          frontThigh: 0.88,
          frontShin: 1.18,
          backThigh: -0.52,
          backShin: 0.62,
          frontShoulder: -0.52,
          frontElbow: 1.15,
          backShoulder: 0.65,
          backElbow: 1.45,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -84,
          pelvisX: 24,
          torsoAngle: -0.14,
          frontThigh: 0.72,
          frontShin: 0.46,
          backThigh: -0.84,
          backShin: 0.22,
          frontShoulder: 2.32,
          frontElbow: 0.14,
          backShoulder: -0.62,
          backElbow: 0.65,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      const {windup, active, recovery} = spec.heavy;
      if (style === 'fire' || style === 'void') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -69,
          pelvisX: -14,
          torsoAngle: -0.25,
          frontThigh: 0.5,
          frontShin: 0.7,
          backThigh: -0.65,
          backShin: 0.5,
          frontShoulder: 2.55,
          frontElbow: 0.65,
          backShoulder: 2.1,
          backElbow: 0.9,
          weaponAngleOffset: -0.85,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -66,
          pelvisX: 26,
          torsoAngle: 0.56,
          frontThigh: 0.92,
          frontShin: 0.95,
          backThigh: -0.88,
          backShin: 0.18,
          frontShoulder: 1.25,
          frontElbow: 0.08,
          backShoulder: -0.65,
          backElbow: 0.4,
          weaponAngleOffset: 0.34,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'earth') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -84,
          pelvisX: -18,
          torsoAngle: -0.34,
          frontThigh: 0.35,
          frontShin: 0.35,
          backThigh: -0.65,
          backShin: 0.48,
          frontShoulder: 2.85,
          frontElbow: 0.45,
          backShoulder: 2.55,
          backElbow: 0.65,
          weaponAngleOffset: -0.65,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -60,
          pelvisX: 28,
          torsoAngle: 0.65,
          frontThigh: 0.96,
          frontShin: 1.15,
          backThigh: -0.88,
          backShin: 0.25,
          frontShoulder: 0.92,
          frontElbow: 0.14,
          backShoulder: 0.72,
          backElbow: 0.25,
          weaponAngleOffset: 0.48,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'water') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -72,
          pelvisX: -16,
          torsoAngle: -0.22,
          frontShoulder: -0.45,
          frontElbow: 0.45,
          backShoulder: -0.85,
          backElbow: 0.65,
          weaponAngleOffset: -0.6,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -64,
          pelvisX: 24,
          torsoAngle: 0.52,
          frontThigh: 0.88,
          frontShin: 0.92,
          backThigh: -0.86,
          backShin: 0.25,
          frontShoulder: 1.56,
          frontElbow: 0.06,
          backShoulder: 0.92,
          backElbow: 0.2,
          weaponAngleOffset: 0.25,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      const windPose: JointAngles = {
        ...idle,
        pelvisY: -62,
        pelvisX: -10,
        torsoAngle: 0.55,
        frontThigh: 0.92,
        frontShin: 1.25,
        backThigh: -0.48,
        backShin: 0.75,
        frontShoulder: 2.15,
        frontElbow: 1.05,
        backShoulder: 1.95,
        backElbow: 1.1,
        weaponAngleOffset: -0.8,
        backWeaponAngleOffset: 0.7,
      };
      const activePose: JointAngles = {
        ...idle,
        pelvisY: -76,
        pelvisX: 28,
        torsoAngle: 0.62,
        frontThigh: 0.85,
        frontShin: 0.75,
        backThigh: -0.95,
        backShin: 0.28,
        frontShoulder: 1.35,
        frontElbow: 0.12,
        backShoulder: 1.85,
        backElbow: 0.15,
        weaponAngleOffset: 0.35,
        backWeaponAngleOffset: -0.35,
      };
      if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
      if (actionTime < windup + active)
        return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
      return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
    }

    case 'kick_stand': {
      const {windup, active, recovery} = KICK_SPECS.kick_stand;
      const chamberPose: JointAngles = {
        ...idle,
        pelvisY: -76,
        pelvisX: -4,
        torsoAngle: -0.16,
        headTilt: 0.08,
        frontThigh: 2.02,
        frontShin: 1.78,
        backThigh: -0.24,
        backShin: 0.22,
        frontShoulder: 0.85,
        frontElbow: 1.35,
        backShoulder: 0.35,
        backElbow: 1.25,
        weaponAngleOffset: -0.75,
      };
      const snapPose: JointAngles = {
        ...idle,
        pelvisY: -78,
        pelvisX: 12,
        torsoAngle: -0.28,
        headTilt: 0.14,
        frontThigh: 1.88,
        frontShin: 0.04,
        backThigh: -0.22,
        backShin: 0.16,
        frontShoulder: 0.55,
        frontElbow: 1.45,
        backShoulder: -0.55,
        backElbow: 1.1,
        weaponAngleOffset: -0.8,
      };
      if (actionTime < windup) {
        return lerpAngles(idle, chamberPose, easeOutCubic(actionTime / windup));
      }
      if (actionTime < windup + active) {
        return lerpAngles(
          chamberPose,
          snapPose,
          easeOutCubic((actionTime - windup) / active),
        );
      }
      return lerpAngles(
        snapPose,
        idle,
        easeInOutQuad((actionTime - windup - active) / recovery),
      );
    }

    case 'kick_sweep': {
      const {windup, active, recovery} = KICK_SPECS.kick_sweep;
      const coilPose: JointAngles = {
        ...idle,
        pelvisY: -44,
        pelvisX: -8,
        torsoAngle: 0.38,
        headTilt: -0.18,
        frontThigh: 1.25,
        frontShin: 1.65,
        backThigh: -0.35,
        backShin: 1.28,
        frontShoulder: 0.65,
        frontElbow: 1.15,
        backShoulder: -0.45,
        backElbow: 0.9,
        weaponAngleOffset: -0.7,
      };
      const sweepPose: JointAngles = {
        ...idle,
        pelvisY: -36,
        pelvisX: 18,
        torsoAngle: -0.56,
        headTilt: 0.28,
        frontThigh: 1.38,
        frontShin: 0.04,
        backThigh: -0.16,
        backShin: 1.72,
        frontShoulder: 0.95,
        frontElbow: 1.25,
        backShoulder: -1.12,
        backElbow: 0.25,
        weaponAngleOffset: -0.85,
      };
      if (actionTime < windup) {
        return lerpAngles(idle, coilPose, easeOutCubic(actionTime / windup));
      }
      if (actionTime < windup + active) {
        return lerpAngles(
          coilPose,
          sweepPose,
          easeOutCubic((actionTime - windup) / active),
        );
      }
      return lerpAngles(
        sweepPose,
        idle,
        easeInOutQuad((actionTime - windup - active) / recovery),
      );
    }

    case 'kick_jump': {
      const {windup, active, recovery} = KICK_SPECS.kick_jump;
      const tuckPose: JointAngles = {
        ...idle,
        pelvisY: -84,
        pelvisX: 2,
        torsoAngle: -0.14,
        frontThigh: 1.82,
        frontShin: 1.58,
        backThigh: 0.85,
        backShin: 1.48,
        frontShoulder: 0.9,
        frontElbow: 1.2,
        backShoulder: -0.5,
        backElbow: 1.0,
        weaponAngleOffset: -0.75,
      };
      const flyPose: JointAngles = {
        ...idle,
        pelvisY: -78,
        pelvisX: 16,
        torsoAngle: -0.46,
        headTilt: 0.22,
        frontThigh: 1.1,
        frontShin: 0.04,
        backThigh: 0.92,
        backShin: 1.56,
        frontShoulder: 0.72,
        frontElbow: 1.28,
        backShoulder: -0.88,
        backElbow: 0.72,
        weaponAngleOffset: -0.8,
      };
      const airNeutral: JointAngles = {
        ...idle,
        pelvisY: -82,
        torsoAngle: 0.28,
        frontThigh: 0.95,
        frontShin: 1.15,
        backThigh: -0.15,
        backShin: 1.25,
      };
      if (actionTime < windup) {
        return lerpAngles(airNeutral, tuckPose, easeOutCubic(actionTime / windup));
      }
      if (actionTime < windup + active) {
        return lerpAngles(
          tuckPose,
          flyPose,
          easeOutCubic(Math.min(1, (actionTime - windup) / 0.08)),
        );
      }
      return lerpAngles(
        flyPose,
        airNeutral,
        easeInOutQuad((actionTime - windup - active) / recovery),
      );
    }

    case 'surge_freeze': {
      const p = clamp01(actionTime / Math.max(0.01, actionDuration));
      const snap = easeOutCubic(Math.min(1, p / 0.24));

      if (style === 'fire') {
        // Kazan: low iaido katana-sheathing stance
        const iaidoPose: JointAngles = {
          ...idle,
          pelvisY: -50,
          pelvisX: -12,
          torsoAngle: 0.62,
          headTilt: -0.24,
          frontThigh: 1.12,
          frontShin: 1.56,
          backThigh: -0.62,
          backShin: 1.04,
          frontShoulder: -0.68,
          frontElbow: 0.68,
          backShoulder: -0.34,
          backElbow: 1.08,
          weaponAngleOffset: -0.58,
        };
        return lerpAngles(idle, iaidoPose, snap);
      }

      if (style === 'earth') {
        // Tetsu: hoists warhammer high overhead with both hands
        const hoistPose: JointAngles = {
          ...idle,
          pelvisY: -86 - p * 4,
          pelvisX: -6,
          torsoAngle: -0.24,
          headTilt: 0.14,
          frontThigh: 0.56,
          frontShin: 0.46,
          backThigh: -0.56,
          backShin: 0.38,
          frontShoulder: 3.12,
          frontElbow: 0.26,
          backShoulder: 2.94,
          backElbow: 0.44,
          weaponAngleOffset: -0.46,
        };
        return lerpAngles(idle, hoistPose, snap);
      }

      if (style === 'water') {
        // Kaito: spins chained spear in a glowing cyan ring around body
        const spinPose: JointAngles = {
          ...idle,
          pelvisY: -72,
          pelvisX: -3,
          torsoAngle: 0.12,
          headTilt: -0.06,
          frontThigh: 0.52,
          frontShin: 0.56,
          backThigh: -0.52,
          backShin: 0.4,
          frontShoulder: 1.38,
          frontElbow: 0.28,
          backShoulder: -0.42,
          backElbow: 0.96,
          weaponAngleOffset: elapsed * 22,
        };
        return lerpAngles(idle, spinPose, snap);
      }

      if (style === 'wind') {
        // Hayate: crosses dual daggers over chest
        const crossPose: JointAngles = {
          ...idle,
          pelvisY: -64,
          pelvisX: 4,
          torsoAngle: 0.24,
          headTilt: -0.14,
          frontThigh: 0.72,
          frontShin: 0.92,
          backThigh: -0.58,
          backShin: 0.6,
          frontShoulder: 0.28,
          frontElbow: 1.72,
          backShoulder: -0.18,
          backElbow: 1.78,
          weaponAngleOffset: -0.64,
          backWeaponAngleOffset: 0.64,
        };
        return lerpAngles(idle, crossPose, snap);
      }

      // Kage (void): floats off the ground with arms outstretched
      const floatWave = Math.sin(elapsed * 5.2) * 4;
      const eclipsePose: JointAngles = {
        ...idle,
        pelvisY: -108 + floatWave,
        pelvisX: 0,
        torsoAngle: -0.06,
        headTilt: -0.1,
        frontThigh: 0.22,
        frontShin: 0.42,
        backThigh: -0.18,
        backShin: 0.48,
        frontShoulder: 1.82,
        frontElbow: 0.14,
        backShoulder: -1.68,
        backElbow: -0.12,
        weaponAngleOffset: -0.25,
      };
      return lerpAngles(idle, eclipsePose, snap);
    }

    case 'surge': {
      const {windup, active, recovery} = spec.surge;
      if (style === 'fire') {
        const coilPose: JointAngles = {
          ...idle,
          pelvisY: -54,
          pelvisX: -12,
          torsoAngle: 0.62,
          frontThigh: 1.05,
          frontShin: 1.5,
          backThigh: -0.45,
          backShin: 1.1,
          frontShoulder: -0.55,
          frontElbow: 0.45,
          backShoulder: -0.2,
          backElbow: 0.95,
          weaponAngleOffset: -0.25,
        };
        const dashPose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: 22,
          torsoAngle: 0.78,
          frontThigh: 0.95,
          frontShin: 0.75,
          backThigh: -1.05,
          backShin: 0.35,
          frontShoulder: 1.65,
          frontElbow: 0.1,
          backShoulder: -0.85,
          backElbow: 0.3,
          weaponAngleOffset: 0.15,
        };
        if (actionTime < windup) return lerpAngles(idle, coilPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(coilPose, dashPose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(dashPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'earth') {
        const raisePose: JointAngles = {
          ...idle,
          pelvisY: -94,
          pelvisX: -10,
          torsoAngle: -0.28,
          frontThigh: 0.5,
          frontShin: 0.45,
          backThigh: -0.45,
          backShin: 0.4,
          frontShoulder: 3.05,
          frontElbow: 0.3,
          backShoulder: 2.85,
          backElbow: 0.45,
          weaponAngleOffset: -0.45,
        };
        const slamPose: JointAngles = {
          ...idle,
          pelvisY: -52,
          pelvisX: 22,
          torsoAngle: 0.75,
          frontThigh: 1.05,
          frontShin: 1.45,
          backThigh: -0.8,
          backShin: 0.55,
          frontShoulder: 0.55,
          frontElbow: 0.1,
          backShoulder: 0.42,
          backElbow: 0.22,
          weaponAngleOffset: 0.65,
        };
        if (actionTime < windup) return lerpAngles(idle, raisePose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(raisePose, slamPose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(slamPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'water') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -70,
          pelvisX: -14,
          torsoAngle: -0.2,
          frontShoulder: -0.6,
          frontElbow: 0.6,
          backShoulder: -0.4,
          backElbow: 0.9,
          weaponAngleOffset: -0.5,
        };
        const castPose: JointAngles = {
          ...idle,
          pelvisY: -66,
          pelvisX: 22,
          torsoAngle: 0.5,
          frontThigh: 0.88,
          frontShin: 0.92,
          backThigh: -0.84,
          backShin: 0.25,
          frontShoulder: 1.65,
          frontElbow: 0.05,
          backShoulder: -0.5,
          backElbow: 0.5,
          weaponAngleOffset: 0.02,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, castPose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(castPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'void') {
        // Eclipse Rift: vanish crouch -> mid-air hover -> plunging slam -> recovery
        const gatherPose: JointAngles = {
          ...idle,
          pelvisY: -54,
          pelvisX: -8,
          torsoAngle: 0.55,
          frontThigh: 1.02,
          frontShin: 1.45,
          backThigh: -0.45,
          backShin: 1.15,
          frontShoulder: 0.25,
          frontElbow: 1.1,
          weaponAngleOffset: -0.8,
        };
        const hoverPose: JointAngles = {
          ...idle,
          pelvisY: -86,
          torsoAngle: -0.22,
          frontThigh: 0.72,
          frontShin: 0.95,
          backThigh: -0.35,
          backShin: 1.05,
          frontShoulder: 2.95,
          frontElbow: 0.2,
          backShoulder: 2.35,
          backElbow: 0.45,
          weaponAngleOffset: -0.4,
        };
        const plungePose: JointAngles = {
          ...idle,
          pelvisY: -52,
          pelvisX: 16,
          torsoAngle: 0.72,
          frontThigh: 1.05,
          frontShin: 1.4,
          backThigh: -0.78,
          backShin: 0.55,
          frontShoulder: 0.65,
          frontElbow: 0.12,
          backShoulder: -0.55,
          backElbow: 0.5,
          weaponAngleOffset: 0.55,
        };
        if (actionTime < windup) {
          return lerpAngles(idle, gatherPose, easeOutCubic(actionTime / windup));
        }
        const activeElapsed = actionTime - windup;
        if (activeElapsed < active) {
          if (activeElapsed < 0.18) {
            return hoverPose;
          }
          return lerpAngles(
            hoverPose,
            plungePose,
            easeOutCubic(Math.min(1, (activeElapsed - 0.18) / 0.18)),
          );
        }
        return lerpAngles(
          plungePose,
          idle,
          easeInOutQuad((actionTime - windup - active) / recovery),
        );
      }

      const gatherPose: JointAngles = {
        ...idle,
        pelvisY: -56,
        pelvisX: -6,
        torsoAngle: 0.45,
        frontShoulder: 0.4,
        frontElbow: 1.4,
        backShoulder: 0.4,
        backElbow: 1.4,
        weaponAngleOffset: -0.6,
        backWeaponAngleOffset: 0.6,
      };
      const unleashPose: JointAngles = {
        ...idle,
        pelvisY: -86,
        pelvisX: 16,
        torsoAngle: -0.15,
        frontShoulder: 2.35,
        frontElbow: 0.15,
        backShoulder: 2.15,
        backElbow: 0.2,
        weaponAngleOffset: 0.15,
        backWeaponAngleOffset: -0.15,
      };
      if (actionTime < windup) return lerpAngles(idle, gatherPose, easeOutCubic(actionTime / windup));
      if (actionTime < windup + active)
        return lerpAngles(gatherPose, unleashPose, easeOutCubic((actionTime - windup) / active));
      return lerpAngles(unleashPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
    }

    case 'attack_throw': {
      const atk = THROW_SPECS[style];
      const {windup, active, recovery} = atk;
      const windPose: JointAngles = {
        ...idle,
        pelvisY: -76,
        pelvisX: -8,
        torsoAngle: -0.14,
        frontShoulder: 0.45,
        frontElbow: 1.55,
        backShoulder: -1.15,
        backElbow: 1.45,
        weaponAngleOffset: -0.45,
      };
      const throwPose: JointAngles = {
        ...idle,
        pelvisY: -74,
        pelvisX: 16,
        torsoAngle: 0.34,
        frontThigh: 0.72,
        frontShin: 0.68,
        backThigh: -0.74,
        backShin: 0.25,
        frontShoulder: 0.15,
        frontElbow: 1.4,
        backShoulder: 1.65,
        backElbow: 0.08,
        weaponAngleOffset: -0.55,
      };
      if (actionTime < windup) {
        return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
      }
      if (actionTime < windup + active) {
        return lerpAngles(
          windPose,
          throwPose,
          easeOutCubic((actionTime - windup) / active),
        );
      }
      return lerpAngles(
        throwPose,
        idle,
        easeInOutQuad((actionTime - windup - active) / recovery),
      );
    }

    case 'attack_grapple': {
      if (grapplePhase === 'whiff') {
        const reachPose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: 18,
          torsoAngle: 0.38,
          frontThigh: 0.82,
          frontShin: 0.84,
          backThigh: -0.76,
          backShin: 0.26,
          frontShoulder: 1.62,
          frontElbow: 0.08,
          backShoulder: 1.48,
          backElbow: 0.16,
          weaponAngleOffset: -0.95,
        };
        const t = clamp01(actionTime / Math.max(0.01, actionDuration));
        if (t < 0.35) {
          return lerpAngles(idle, reachPose, easeOutCubic(t / 0.35));
        }
        return lerpAngles(reachPose, idle, easeInOutQuad((t - 0.35) / 0.65));
      }

      const clinchPose: JointAngles = {
        ...idle,
        pelvisY: -66,
        pelvisX: 10,
        torsoAngle: 0.26,
        frontThigh: 0.76,
        frontShin: 0.88,
        backThigh: -0.72,
        backShin: 0.36,
        frontShoulder: 1.56,
        frontElbow: 0.48,
        backShoulder: 1.38,
        backElbow: 0.58,
        weaponAngleOffset: -0.95,
        backWeaponAngleOffset: -0.95,
      };
      if (grapplePhase === 'hold' || actionTime < GRAPPLE_SPECS.techWindow) {
        return lerpAngles(
          idle,
          clinchPose,
          easeOutCubic(Math.min(1, actionTime / 0.09)),
        );
      }

      const tossP = clamp01(
        (actionTime - GRAPPLE_SPECS.techWindow) / GRAPPLE_SPECS.tossDuration,
      );
      if (grappleDir === 'back') {
        // Over-the-shoulder suplex bridge
        const archPose: JointAngles = {
          ...idle,
          pelvisY: -58,
          pelvisX: -8,
          torsoAngle: -1.08,
          headTilt: -0.28,
          frontThigh: 0.45,
          frontShin: 1.15,
          backThigh: -0.95,
          backShin: 0.75,
          frontShoulder: 2.95,
          frontElbow: 0.22,
          backShoulder: 2.8,
          backElbow: 0.3,
          weaponAngleOffset: -1.1,
        };
        if (actionTime < GRAPPLE_SPECS.techWindow + GRAPPLE_SPECS.tossDuration) {
          if (tossP < 0.72) {
            return lerpAngles(clinchPose, archPose, easeOutCubic(tossP / 0.72));
          }
          return archPose;
        }
        const recP = clamp01(
          (actionTime - (GRAPPLE_SPECS.techWindow + GRAPPLE_SPECS.tossDuration)) /
            Math.max(0.01, actionDuration - (GRAPPLE_SPECS.techWindow + GRAPPLE_SPECS.tossDuration)),
        );
        return lerpAngles(archPose, idle, easeInOutQuad(recP));
      }

      // Forward Hip / Shoulder Toss
      const tossPose: JointAngles = {
        ...idle,
        pelvisY: -50,
        pelvisX: 14,
        torsoAngle: 0.74,
        headTilt: -0.22,
        frontThigh: 1.05,
        frontShin: 1.42,
        backThigh: -0.82,
        backShin: 0.48,
        frontShoulder: 0.56,
        frontElbow: 0.22,
        backShoulder: 0.72,
        backElbow: 0.34,
        weaponAngleOffset: -0.95,
      };
      if (actionTime < GRAPPLE_SPECS.techWindow + GRAPPLE_SPECS.tossDuration) {
        return lerpAngles(clinchPose, tossPose, easeOutCubic(tossP));
      }
      const recP = clamp01(
        (actionTime - (GRAPPLE_SPECS.techWindow + GRAPPLE_SPECS.tossDuration)) /
          Math.max(0.01, actionDuration - (GRAPPLE_SPECS.techWindow + GRAPPLE_SPECS.tossDuration)),
      );
      return lerpAngles(tossPose, idle, easeInOutQuad(recP));
    }

    case 'thrown': {
      const heldPose: JointAngles = {
        ...idle,
        pelvisY: -70,
        pelvisX: -4,
        torsoAngle: -0.12,
        headTilt: 0.14,
        frontThigh: 0.52,
        frontShin: 0.78,
        backThigh: -0.45,
        backShin: 0.55,
        frontShoulder: 1.12,
        frontElbow: 1.05,
        backShoulder: 0.88,
        backElbow: 1.15,
        weaponAngleOffset: -0.5,
      };
      if (grapplePhase === 'hold' || actionTime < GRAPPLE_SPECS.techWindow) {
        return heldPose;
      }
      const tossP = clamp01(
        (actionTime - GRAPPLE_SPECS.techWindow) / GRAPPLE_SPECS.tossDuration,
      );
      if (grappleDir === 'back') {
        // Inverted flip over thrower's shoulder
        const apexPose: JointAngles = {
          ...idle,
          pelvisY: -48,
          pelvisX: 0,
          torsoAngle: 2.65,
          headTilt: -0.15,
          frontThigh: -0.45,
          frontShin: 0.45,
          backThigh: -0.75,
          backShin: 0.55,
          frontShoulder: 2.2,
          frontElbow: 0.45,
          backShoulder: 1.9,
          backElbow: 0.55,
          weaponAngleOffset: -0.4,
        };
        const slamPose: JointAngles = {
          ...idle,
          pelvisY: -18,
          pelvisX: -8,
          torsoAngle: 1.46,
          headTilt: -0.14,
          frontThigh: 1.18,
          frontShin: 0.35,
          backThigh: 0.92,
          backShin: 0.48,
          frontShoulder: 1.25,
          frontElbow: 0.4,
          backShoulder: 1.65,
          backElbow: 0.3,
          weaponAngleOffset: 0.2,
        };
        if (tossP < 0.55) {
          return lerpAngles(heldPose, apexPose, easeOutCubic(tossP / 0.55));
        }
        return lerpAngles(apexPose, slamPose, easeInOutQuad((tossP - 0.55) / 0.45));
      }

      // Forward toss onto back
      const apexPose: JointAngles = {
        ...idle,
        pelvisY: -54,
        pelvisX: 0,
        torsoAngle: -2.25,
        headTilt: -0.12,
        frontThigh: 0.72,
        frontShin: 0.62,
        backThigh: 0.35,
        backShin: 0.85,
        frontShoulder: 2.15,
        frontElbow: 0.5,
        backShoulder: -1.45,
        backElbow: 0.55,
        weaponAngleOffset: -0.5,
      };
      const slamPose: JointAngles = {
        ...idle,
        pelvisY: -18,
        pelvisX: -18,
        torsoAngle: -1.46,
        headTilt: -0.16,
        frontThigh: -1.12,
        frontShin: 0.35,
        backThigh: -1.34,
        backShin: 0.42,
        frontShoulder: -1.05,
        frontElbow: 0.4,
        backShoulder: -1.55,
        backElbow: 0.3,
        weaponAngleOffset: 0.2,
      };
      if (tossP < 0.55) {
        return lerpAngles(heldPose, apexPose, easeOutCubic(tossP / 0.55));
      }
      return lerpAngles(apexPose, slamPose, easeInOutQuad((tossP - 0.55) / 0.45));
    }

    case 'hitstun': {
      const t = clamp01(actionTime / Math.max(0.1, actionDuration));
      const recoil: JointAngles = {
        ...idle,
        pelvisY: -76,
        pelvisX: -14,
        torsoAngle: -0.38,
        headTilt: -0.28,
        frontThigh: 0.32,
        frontShin: 0.42,
        backThigh: -0.65,
        backShin: 0.65,
        frontShoulder: 0.25,
        frontElbow: 0.55,
        backShoulder: -0.55,
        backElbow: 0.45,
        weaponAngleOffset: -0.7,
      };
      return t < 0.3
        ? lerpAngles(idle, recoil, t / 0.3)
        : lerpAngles(recoil, idle, (t - 0.3) / 0.7);
    }

    case 'stunned': {
      const sway = Math.sin(elapsed * 9) * 0.12;
      return {
        ...idle,
        pelvisY: -66,
        pelvisX: -6,
        torsoAngle: 0.32 + sway,
        headTilt: 0.32,
        frontThigh: 0.62,
        frontShin: 0.88,
        backThigh: -0.52,
        backShin: 0.68,
        frontShoulder: 0.15,
        frontElbow: 0.45,
        backShoulder: -0.22,
        backElbow: 0.55,
        weaponAngleOffset: 0.2,
      };
    }

    case 'ko': {
      const t = easeOutCubic(actionTime / 0.55);
      const fallen: JointAngles = {
        ...idle,
        pelvisY: -15,
        pelvisX: -28,
        torsoAngle: -1.42,
        headTilt: -0.18,
        frontThigh: -1.15,
        frontShin: 0.25,
        backThigh: -1.38,
        backShin: 0.35,
        frontShoulder: -1.1,
        frontElbow: 0.35,
        backShoulder: -1.6,
        backElbow: 0.25,
        weaponAngleOffset: 0.2,
      };
      return lerpAngles(idle, fallen, t);
    }

    case 'victory': {
      const t = easeOutCubic(actionTime / 0.45);
      const pose: JointAngles =
        style === 'fire' || style === 'void'
          ? {
              ...idle,
              pelvisY: -82,
              torsoAngle: -0.05,
              frontThigh: 0.35,
              frontShin: 0.25,
              backThigh: -0.35,
              backShin: 0.2,
              frontShoulder: 2.35,
              frontElbow: 0.25,
              backShoulder: -0.25,
              backElbow: 0.75,
              weaponAngleOffset: -0.15,
            }
          : style === 'earth'
            ? {
                ...idle,
                pelvisY: -82,
                torsoAngle: -0.06,
                frontThigh: 0.4,
                frontShin: 0.3,
                backThigh: -0.4,
                backShin: 0.25,
                frontShoulder: 2.55,
                frontElbow: 0.25,
                backShoulder: 2.1,
                backElbow: 0.55,
                weaponAngleOffset: -0.3,
              }
            : style === 'water'
              ? {
                  ...idle,
                  pelvisY: -82,
                  torsoAngle: -0.04,
                  frontThigh: 0.4,
                  frontShin: 0.3,
                  backThigh: -0.4,
                  backShin: 0.25,
                  frontShoulder: 1.95,
                  frontElbow: 0.2,
                  backShoulder: -0.3,
                  backElbow: 0.8,
                  weaponAngleOffset: -0.25,
                }
              : {
                  ...idle,
                  pelvisY: -80,
                  torsoAngle: 0.05,
                  frontThigh: 0.42,
                  frontShin: 0.35,
                  backThigh: -0.42,
                  backShin: 0.3,
                  frontShoulder: 2.25,
                  frontElbow: 0.35,
                  backShoulder: 2.1,
                  backElbow: 0.45,
                  weaponAngleOffset: -0.2,
                  backWeaponAngleOffset: 0.2,
                };
      return lerpAngles(idle, pose, t);
    }
  }
}

function limbEnd(
  origin: Vec2,
  angleFromDown: number,
  length: number,
  facing: 1 | -1,
): Vec2 {
  return {
    x: origin.x + Math.sin(angleFromDown) * length * facing,
    y: origin.y + Math.cos(angleFromDown) * length,
  };
}

export function solveWorldPose(
  x: number,
  y: number,
  facing: 1 | -1,
  style: ElementStyle,
  action: FighterAction,
  actionTime: number,
  actionDuration: number,
  elapsed: number,
  comboStep: 1 | 2 | 3 = 1,
  isDisarmed = false,
  attackVariant: AttackVariant = 'neutral',
  grappleDir: GrappleDir = 'forward',
  grapplePhase: GrapplePhase = 'none',
): WorldPose {
  const a = getJointAngles(
    style,
    action,
    actionTime,
    actionDuration,
    elapsed,
    comboStep,
    isDisarmed,
    attackVariant,
    grappleDir,
    grapplePhase,
  );

  const scale = style === 'void' ? 1.09 : 1;

  const pelvis: Vec2 = {
    x: x + a.pelvisX * facing,
    y: y + a.pelvisY * scale,
  };

  const torsoLen = 46 * scale;
  const chest: Vec2 = {
    x: pelvis.x + Math.sin(a.torsoAngle) * torsoLen * facing,
    y: pelvis.y - Math.cos(a.torsoAngle) * torsoLen,
  };

  const neckLen = 17 * scale;
  const head: Vec2 = {
    x: chest.x + Math.sin(a.torsoAngle + a.headTilt) * neckLen * facing,
    y: chest.y - Math.cos(a.torsoAngle + a.headTilt) * neckLen,
  };

  const thighLen = 41 * scale;
  const shinLen = 42 * scale;

  const frontHip: Vec2 = {x: pelvis.x + 5 * facing, y: pelvis.y + 4};
  const frontKnee = limbEnd(frontHip, a.frontThigh, thighLen, facing);
  const frontFoot = limbEnd(frontKnee, a.frontThigh - a.frontShin, shinLen, facing);

  const backHip: Vec2 = {x: pelvis.x - 5 * facing, y: pelvis.y + 4};
  const backKnee = limbEnd(backHip, a.backThigh, thighLen, facing);
  const backFoot = limbEnd(backKnee, a.backThigh - a.backShin, shinLen, facing);

  const upperArmLen = 29 * scale;
  const forearmLen = 27 * scale;

  const frontShoulder: Vec2 = {x: chest.x + 6 * facing, y: chest.y + 5};
  const frontElbow = limbEnd(
    frontShoulder,
    a.frontShoulder - a.torsoAngle * 0.4,
    upperArmLen,
    facing,
  );
  const frontForearmAngle = a.frontShoulder - a.torsoAngle * 0.4 + a.frontElbow;
  const frontHand = limbEnd(frontElbow, frontForearmAngle, forearmLen, facing);

  const backShoulder: Vec2 = {x: chest.x - 6 * facing, y: chest.y + 5};
  const backElbow = limbEnd(
    backShoulder,
    a.backShoulder - a.torsoAngle * 0.4,
    upperArmLen,
    facing,
  );
  const backForearmAngle = a.backShoulder - a.torsoAngle * 0.4 + a.backElbow;
  const backHand = limbEnd(backElbow, backForearmAngle, forearmLen, facing);

  const weaponAngle = frontForearmAngle + a.weaponAngleOffset;
  const weaponLength =
    style === 'void'
      ? 104
      : style === 'fire'
        ? 86
        : style === 'earth'
          ? 96
          : style === 'water'
            ? 124
            : 44;
  const backPull = style === 'water' ? 42 : style === 'wind' ? 10 : 14;
  const weaponBase: Vec2 = {
    x: frontHand.x - Math.sin(weaponAngle) * backPull * facing,
    y: frontHand.y - Math.cos(weaponAngle) * backPull,
  };
  const weaponTip = limbEnd(frontHand, weaponAngle, weaponLength, facing);

  const backWeaponAngle = backForearmAngle + a.backWeaponAngleOffset;
  const backWeaponBase: Vec2 = {
    x: backHand.x - Math.sin(backWeaponAngle) * 10 * facing,
    y: backHand.y - Math.cos(backWeaponAngle) * 10,
  };
  const backWeaponTip = limbEnd(backHand, backWeaponAngle, 44, facing);

  return {
    pelvis,
    chest,
    head,
    frontShoulder,
    frontElbow,
    frontHand,
    backShoulder,
    backElbow,
    backHand,
    frontHip,
    frontKnee,
    frontFoot,
    backHip,
    backKnee,
    backFoot,
    weaponBase,
    weaponTip,
    backWeaponBase,
    backWeaponTip,
    torsoAngle: a.torsoAngle,
    headTilt: a.headTilt,
  };
}
