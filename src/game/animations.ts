import {
  DIR_HEAVY_SPECS,
  DIR_LIGHT_SPECS,
  DIR_UNARMED_HEAVY_SPECS,
  DIR_UNARMED_LIGHT_SPECS,
  FIGHTER_SPECS,
  GRAPPLE_SPECS,
  KICK_CHAIN_SPECS,
  KICK_SPECS,
  SWEEP_KNOCKDOWN_SPECS,
  THROW_SPECS,
  UNARMED_SPECS,
} from './constants';
import {
  AttackVariant,
  ElementStyle,
  FighterAction,
  GrappleDir,
  GrapplePhase,
  KnockdownPhase,
} from './types';
import {smoothJointAngles} from './clothPhysics';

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

function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeInOutQuad(t: number): number {
  return easeInOutCubic(t);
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
  // Smooth organic breathing envelope with subtle secondary harmonic
  const breathe = easeInOutCubic(Math.sin(time * 2.9) * 0.5 + 0.5);
  const sub = Math.sin(time * 1.45);

  if (style === 'fire') {
    // Kazan: Tall, disciplined two-handed diagonal katana guard (chudan-no-kamae)
    // matching the reference silhouette with calm breathing & subtle guard settle
    const hiltSettle = Math.sin(time * 2.9 - 0.5) * 0.024;
    const clickCycle = ((time % 4.8) + 4.8) % 4.8;
    const clickPulse =
      clickCycle < 0.36
        ? Math.sin((clickCycle / 0.36) * Math.PI) * (clickCycle < 0.14 ? 0.65 : -0.3)
        : 0;
    return {
      pelvisY: -98.5 + breathe * 1.5,
      pelvisX: 0.5,
      torsoAngle: 0.06 + breathe * 0.014 + clickPulse * 0.015,
      headTilt: -0.03 - breathe * 0.008,
      frontThigh: 0.22 + breathe * 0.012,
      frontShin: 0.16 + breathe * 0.01,
      backThigh: -0.21 - breathe * 0.01,
      backShin: 0.14,
      frontShoulder: 0.54 + hiltSettle + clickPulse * 0.06,
      frontElbow: 1.06 - breathe * 0.025 + clickPulse * 0.08,
      backShoulder: 0.14 + hiltSettle * 0.5,
      backElbow: 0.96 + breathe * 0.02,
      weaponAngleOffset: 0.78 - hiltSettle * 0.7 - clickPulse * 0.08,
      backWeaponAngleOffset: 0.2,
    };
  }

  if (style === 'void') {
    // Kage: Tall levitating void-step hover with regal float oscillation & elongated trailing legs
    const hover = Math.sin(time * 2.6) * 6.5 + Math.sin(time * 5.2) * 1.2;
    const sway = Math.sin(time * 1.8) * 0.04;
    return {
      pelvisY: -112 + hover,
      pelvisX: Math.sin(time * 1.8) * 3.0,
      torsoAngle: 0.04 + sway,
      headTilt: -0.03 - sway * 0.5,
      frontThigh: 0.18 + Math.sin(time * 2.6 - 0.8) * 0.05,
      frontShin: 0.28 + Math.sin(time * 2.6 - 1.2) * 0.05,
      backThigh: -0.14 + Math.cos(time * 2.6 - 0.6) * 0.05,
      backShin: 0.24 + Math.cos(time * 2.6 - 1.0) * 0.05,
      frontShoulder: 0.72 + Math.sin(time * 2.6 - 0.4) * 0.07,
      frontElbow: 0.68 + breathe * 0.04,
      backShoulder: -0.28 - sway,
      backElbow: 0.96,
      weaponAngleOffset: -0.82 + Math.sin(time * 2.1) * 0.09,
      backWeaponAngleOffset: 0.24,
    };
  }

  if (style === 'earth') {
    // Tetsu: Towering, broad-shouldered earth stance shifting warhammer between two-hand guard & shoulder rest
    const shift = Math.sin(time * 1.9);
    const heave = easeInOutCubic(Math.sin(time * 2.2) * 0.5 + 0.5);
    const shoulderRest = easeInOutCubic(Math.max(0, Math.sin(time * 0.72)));
    const roll = Math.sin(time * 1.44) * 0.04;
    return {
      pelvisY: -95.5 + heave * 2.0,
      pelvisX: -2 + shift * 3.2 - shoulderRest * 2.0,
      torsoAngle: 0.12 + heave * 0.022 + shift * 0.022 - shoulderRest * 0.05,
      headTilt: -0.06 - shift * 0.015 + shoulderRest * 0.02,
      frontThigh: 0.28 + shift * 0.026,
      frontShin: 0.22 + heave * 0.018,
      backThigh: -0.28 + shift * 0.022,
      backShin: 0.18 - shift * 0.015,
      frontShoulder: 0.62 + heave * 0.055 + shoulderRest * 0.34 + roll,
      frontElbow: 0.96 - heave * 0.04 + shoulderRest * 0.42,
      backShoulder: -0.22 - shift * 0.05 + shoulderRest * 0.28 - roll,
      backElbow: 0.68 + shoulderRest * 0.35,
      weaponAngleOffset:
        -1.18 + Math.sin(time * 1.9 - 0.5) * 0.07 - shoulderRest * 0.56,
      backWeaponAngleOffset: 0.2,
    };
  }

  if (style === 'water') {
    // Kaito: Tall, fluid figure-eight spear-twirling stance with flowing water-like posture shifts
    const flow = Math.sin(time * 2.4);
    const fig8A = Math.sin(time * 3.8);
    const fig8B = Math.sin(time * 7.6);
    const twirl = fig8A * 0.34 + Math.cos(time * 3.8) * 0.14 + fig8B * 0.08;
    return {
      pelvisY: -100 + Math.sin(time * 2.4 - 0.4) * 2.0,
      pelvisX: -1 + flow * 3.0,
      torsoAngle: 0.09 + flow * 0.03,
      headTilt: -0.04 - flow * 0.015,
      frontThigh: 0.24 + flow * 0.025,
      frontShin: 0.18 + breathe * 0.015,
      backThigh: -0.24 + flow * 0.02,
      backShin: 0.16 - flow * 0.015,
      frontShoulder: 0.86 + fig8A * 0.12,
      frontElbow: 0.64 + Math.cos(time * 3.8) * 0.14 + fig8B * 0.06,
      backShoulder: -0.24 - flow * 0.09 - fig8A * 0.06,
      backElbow: 1.12 + fig8A * 0.11,
      weaponAngleOffset: 0.04 + twirl,
      backWeaponAngleOffset: 0.2,
    };
  }

  if (style === 'lightning') {
    // Raiden: Tall, high-mobility staff guard with crisp crackling posture micro-shifts
    const bounce = Math.abs(Math.sin(time * 4.6));
    const crackle = Math.sin(time * 19) * (Math.sin(time * 3.1) > 0.72 ? 0.045 : 0.006);
    return {
      pelvisY: -99 + bounce * 2.1,
      pelvisX: 1.5 + Math.sin(time * 4.6) * 1.8,
      torsoAngle: 0.12 + bounce * 0.018 + crackle,
      headTilt: -0.06,
      frontThigh: 0.26 + bounce * 0.02,
      frontShin: 0.21 + bounce * 0.018,
      backThigh: -0.24 - bounce * 0.018,
      backShin: 0.17,
      frontShoulder: 0.96 + Math.sin(time * 4.6 - 0.4) * 0.06 + crackle,
      frontElbow: 0.74 - crackle,
      backShoulder: -0.2 + Math.cos(time * 4.6) * 0.06,
      backElbow: 1.12,
      weaponAngleOffset: -0.28 + Math.sin(time * 4.6) * 0.08 + crackle * 1.4,
      backWeaponAngleOffset: 0.2,
    };
  }

  if (style === 'ice') {
    // Yuki: Tall, graceful twin-sai martial stance with alternating rhythmic sai flips
    const poise = Math.sin(time * 2.2);
    const wrist = Math.sin(time * 3.3) * 0.1;
    const flipCycle = ((time % 3.8) + 3.8) % 3.8;
    const frontFlip =
      flipCycle < 0.44 ? easeInOutCubic(flipCycle / 0.44) * Math.PI * 2 : 0;
    const backFlip =
      flipCycle > 1.9 && flipCycle < 2.34
        ? easeInOutCubic((flipCycle - 1.9) / 0.44) * Math.PI * 2
        : 0;
    return {
      pelvisY: -98.5 + breathe * 1.6,
      pelvisX: poise * 1.8,
      torsoAngle: 0.07 + breathe * 0.014 + poise * 0.015,
      headTilt: -0.03 - poise * 0.012,
      frontThigh: 0.22 + poise * 0.015,
      frontShin: 0.17 + breathe * 0.012,
      backThigh: -0.22 + poise * 0.015,
      backShin: 0.15,
      frontShoulder: 0.94 + Math.sin(time * 2.2 - 0.5) * 0.05 + (frontFlip > 0 ? 0.09 : 0),
      frontElbow: 0.96 - wrist * 0.4,
      backShoulder: -0.26 - Math.sin(time * 2.2 - 0.5) * 0.06 - (backFlip > 0 ? 0.08 : 0),
      backElbow: 1.16 + wrist * 0.4,
      weaponAngleOffset: -0.42 + wrist + frontFlip,
      backWeaponAngleOffset: 0.48 - wrist - backFlip,
    };
  }

  if (style === 'light') {
    // Sora: Upright temple martial stance with rhythmic nunchaku under-arm & shoulder pass
    const hop = Math.abs(Math.sin(time * 4.8));
    const sway = Math.sin(time * 2.4);
    const passPhase = ((time % 3.2) + 3.2) % 3.2;
    const shoulderPass =
      passPhase > 1.6 && passPhase < 2.45
        ? Math.sin(((passPhase - 1.6) / 0.85) * Math.PI)
        : 0;
    const underArmPass =
      passPhase > 0.3 && passPhase < 1.15
        ? Math.sin(((passPhase - 0.3) / 0.85) * Math.PI)
        : 0;
    const spinCycle = time * 7.2;
    const twirlBurst = shoulderPass > 0.1 || underArmPass > 0.1 ? 1.15 : 0.42;
    return {
      pelvisY: -97.5 + hop * 2.2,
      pelvisX: 1.5 + sway * 2.6,
      torsoAngle: 0.08 + hop * 0.016 + sway * 0.018 + (underArmPass - shoulderPass) * 0.04,
      headTilt: -0.04,
      frontThigh: 0.23 + hop * 0.022,
      frontShin: 0.18 + hop * 0.02,
      backThigh: -0.22 - hop * 0.018,
      backShin: 0.16,
      frontShoulder:
        0.9 +
        shoulderPass * 0.48 -
        underArmPass * 0.26 +
        Math.sin(spinCycle) * 0.09 * twirlBurst,
      frontElbow:
        0.84 +
        shoulderPass * 0.36 +
        underArmPass * 0.22 +
        Math.cos(spinCycle) * 0.14 * twirlBurst,
      backShoulder: 0.24 - sway * 0.07 + underArmPass * 0.2,
      backElbow: 1.28 + hop * 0.06,
      weaponAngleOffset:
        0.25 - shoulderPass * 1.15 + Math.sin(spinCycle) * 0.78 * twirlBurst,
      backWeaponAngleOffset: 0.2,
    };
  }

  if (style === 'wood') {
    // Ren: Grounded, balanced martial-monk stance twirling his three-section staff gently
    const flow = Math.sin(time * 2.5);
    const whip = Math.sin(time * 3.4) * 0.14;
    return {
      pelvisY: -98.5 + breathe * 1.6,
      pelvisX: flow * 2.0,
      torsoAngle: 0.08 + breathe * 0.015 + flow * 0.016,
      headTilt: -0.04 - flow * 0.01,
      frontThigh: 0.24 + flow * 0.018,
      frontShin: 0.18 + breathe * 0.012,
      backThigh: -0.23 + flow * 0.014,
      backShin: 0.15,
      frontShoulder: 0.88 + flow * 0.07,
      frontElbow: 0.78 + Math.cos(time * 3.4) * 0.09,
      backShoulder: -0.18 - flow * 0.06,
      backElbow: 1.08 + breathe * 0.04,
      weaponAngleOffset: -0.16 + whip,
      backWeaponAngleOffset: 0.2,
    };
  }

  if (style === 'metal') {
    // Jin: Sharp, poised samurai dual-hook-sword guard with rhythmic wrist twirl
    const poise = Math.sin(time * 2.7);
    const snapCycle = ((time % 3.6) + 3.6) % 3.6;
    const hookSpin = snapCycle < 0.42 ? easeInOutCubic(snapCycle / 0.42) * Math.PI * 2 : 0;
    return {
      pelvisY: -98.5 + breathe * 1.5,
      pelvisX: 1.2 + poise * 1.6,
      torsoAngle: 0.09 + breathe * 0.014,
      headTilt: -0.04 - poise * 0.01,
      frontThigh: 0.23 + poise * 0.014,
      frontShin: 0.17 + breathe * 0.01,
      backThigh: -0.23 + poise * 0.014,
      backShin: 0.15,
      frontShoulder: 0.96 + Math.sin(time * 2.7 - 0.4) * 0.05,
      frontElbow: 0.86 - breathe * 0.03,
      backShoulder: -0.32 - Math.sin(time * 2.7 - 0.5) * 0.05,
      backElbow: 1.06 + breathe * 0.04,
      weaponAngleOffset: -0.36 + Math.sin(time * 3.0) * 0.06 + hookSpin,
      backWeaponAngleOffset: 0.54 - Math.sin(time * 3.0) * 0.06,
    };
  }

  if (style === 'magma') {
    // Goro: Heavy-shouldered volcanic brawler poise gripping twin battle axes
    const heave = easeInOutCubic(Math.sin(time * 2.3) * 0.5 + 0.5);
    const shift = Math.sin(time * 2.0);
    return {
      pelvisY: -96 + heave * 2.0,
      pelvisX: -1.5 + shift * 2.8,
      torsoAngle: 0.14 + heave * 0.02 + shift * 0.018,
      headTilt: -0.06 - shift * 0.012,
      frontThigh: 0.27 + shift * 0.022,
      frontShin: 0.21 + heave * 0.016,
      backThigh: -0.27 + shift * 0.02,
      backShin: 0.18,
      frontShoulder: 0.82 + heave * 0.06,
      frontElbow: 0.92 - heave * 0.04,
      backShoulder: -0.34 - shift * 0.05,
      backElbow: 0.98 + heave * 0.04,
      weaponAngleOffset: -0.68 + Math.sin(time * 2.0 - 0.4) * 0.08,
      backWeaponAngleOffset: 0.62 + Math.cos(time * 2.0 - 0.4) * 0.07,
    };
  }

  if (style === 'venom') {
    // Mei: Sleek, spring-loaded kunoichi fan-dancer stance with rhythmic wrist flicks
    const coil = easeInOutCubic(Math.sin(time * 3.8) * 0.5 + 0.5);
    const fanWave = Math.sin(time * 4.4) * 0.12;
    return {
      pelvisY: -97 + coil * 2.0,
      pelvisX: 2.2 + sub * 1.8,
      torsoAngle: 0.13 + coil * 0.02,
      headTilt: -0.07 - coil * 0.012,
      frontThigh: 0.25 + coil * 0.02,
      frontShin: 0.2 + coil * 0.018,
      backThigh: -0.24 - coil * 0.016,
      backShin: 0.17,
      frontShoulder: 1.02 + coil * 0.06,
      frontElbow: 0.96 - coil * 0.05,
      backShoulder: -0.36 - Math.sin(time * 3.8 - 0.5) * 0.06,
      backElbow: 1.12 + coil * 0.05,
      weaponAngleOffset: -0.44 + fanWave,
      backWeaponAngleOffset: 0.58 - fanWave,
    };
  }

  // Hayate (wind): Sleek, upright assassin poise with agile bounce & periodic reverse-grip dagger palm spins
  const coil = easeInOutCubic(Math.sin(time * 4.2) * 0.5 + 0.5);
  const spinCycle = ((time % 3.1) + 3.1) % 3.1;
  const palmSpin =
    spinCycle < 0.38 ? easeInOutCubic(spinCycle / 0.38) * Math.PI * 2 : 0;
  return {
    pelvisY: -96 + coil * 2.2,
    pelvisX: 3 + sub * 1.9,
    torsoAngle: 0.17 + coil * 0.022,
    headTilt: -0.09 - coil * 0.015,
    frontThigh: 0.28 + coil * 0.022,
    frontShin: 0.23 + coil * 0.02,
    backThigh: -0.26 - coil * 0.018,
    backShin: 0.19,
    frontShoulder: 1.06 + coil * 0.05,
    frontElbow: 0.9 - coil * 0.04,
    backShoulder: -0.4 - Math.sin(time * 4.2 - 0.6) * 0.06,
    backElbow: 0.96,
    weaponAngleOffset: -0.48 + Math.sin(time * 4.2) * 0.06 + palmSpin,
    backWeaponAngleOffset: 2.38 - Math.sin(time * 4.2) * 0.06 - palmSpin * 0.5,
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
  knockdownPhase: KnockdownPhase = 'none',
  knockdownRollDir: -1 | 1 = 1,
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
      // Kage: smooth levitating void-glide when moving
      if (style === 'void') {
        const hover = Math.sin(elapsed * 4.2) * 5.5;
        return {
          ...idle,
          pelvisY: -96 + hover,
          pelvisX: 6,
          torsoAngle: 0.26 + Math.sin(elapsed * 4.2) * 0.03,
          headTilt: -0.12,
          frontThigh: 0.22 + Math.sin(elapsed * 3.8) * 0.08,
          frontShin: 0.86,
          backThigh: -0.48 - Math.sin(elapsed * 3.8) * 0.08,
          backShin: 0.78,
          frontShoulder: idle.frontShoulder - 0.12,
          backShoulder: -0.52,
          weaponAngleOffset: -0.95,
        };
      }
      const freq =
        style === 'wind'
          ? 13.6
          : style === 'venom'
            ? 13.2
            : style === 'lightning'
              ? 12.6
              : style === 'light'
                ? 12.0
                : style === 'ice'
                  ? 11.4
                  : style === 'wood'
                    ? 10.8
                    : style === 'fire'
                      ? 10.6
                      : style === 'metal'
                        ? 10.4
                        : style === 'water'
                          ? 10.0
                          : style === 'magma'
                            ? 8.8
                            : 8.2;
      const cycle = elapsed * freq;
      const s = Math.sin(cycle);
      const c = Math.cos(cycle);
      const isHeavy = style === 'earth' || style === 'magma';
      const isNinja = style === 'wind' || style === 'venom';
      const stride = isNinja ? 0.46 : isHeavy ? 0.34 : 0.4;
      const leanAdd = isNinja ? 0.12 : isHeavy ? 0.06 : 0.06;
      const bob = isHeavy ? Math.abs(c) * 3.8 : isNinja ? Math.abs(c) * 2.2 : Math.abs(c) * 3.0;
      return {
        ...idle,
        pelvisY: idle.pelvisY + bob,
        pelvisX: idle.pelvisX + (isNinja ? 4 : 1.5),
        torsoAngle: idle.torsoAngle + leanAdd + s * (isHeavy ? 0.035 : 0.02),
        headTilt: idle.headTilt - (isNinja ? 0.05 : 0.015),
        frontThigh: 0.08 + s * stride,
        frontShin: 0.14 + Math.max(0, -c) * (isNinja ? 0.46 : 0.38),
        backThigh: 0.06 - s * stride,
        backShin: 0.14 + Math.max(0, c) * (isNinja ? 0.46 : 0.38),
        frontShoulder: idle.frontShoulder - s * (isNinja ? 0.16 : 0.12),
        frontElbow: idle.frontElbow + Math.max(0, c) * 0.07,
        backShoulder: isNinja ? -0.56 + s * 0.12 : idle.backShoulder + s * 0.15,
        weaponAngleOffset:
          idle.weaponAngleOffset + (isHeavy ? c * 0.07 : s * 0.05),
      };
    }

    case 'dash': {
      const p = actionDuration > 0 ? clamp01(actionTime / actionDuration) : 0;
      const thrust = Math.sin(Math.min(1, p * 1.25) * Math.PI);
      return {
        ...idle,
        pelvisY: -86 + thrust * 4,
        pelvisX: 12,
        torsoAngle: idle.torsoAngle + 0.24,
        headTilt: -0.1,
        frontThigh: 0.56 + thrust * 0.14,
        frontShin: 0.44 + thrust * 0.12,
        backThigh: -0.58 - thrust * 0.12,
        backShin: 0.24,
        frontShoulder: idle.frontShoulder - 0.18,
        frontElbow: idle.frontElbow + 0.12,
        backShoulder: idle.backShoulder - 0.26,
        backElbow: idle.backElbow + 0.15,
        weaponAngleOffset: idle.weaponAngleOffset - 0.14,
      };
    }

    case 'dodge': {
      const p = actionDuration > 0 ? clamp01(actionTime / actionDuration) : 0;
      if (style === 'void') {
        // Kage: levitating void-phase glide dash
        return {
          ...idle,
          pelvisY: -102 + Math.sin(p * Math.PI) * -10,
          pelvisX: 16,
          torsoAngle: 0.42,
          headTilt: -0.18,
          frontThigh: 0.28,
          frontShin: 0.92,
          backThigh: -0.62,
          backShin: 0.76,
          frontShoulder: -0.58,
          frontElbow: 0.42,
          backShoulder: -0.82,
          backElbow: 0.52,
          weaponAngleOffset: -1.05,
          backWeaponAngleOffset: 0.35,
        };
      }
      if (style === 'lightning') {
        // Raiden: crisp shadow-step with fast overhead bo-staff spin
        return {
          ...idle,
          pelvisY: -62,
          pelvisX: 14,
          torsoAngle: 0.58,
          headTilt: -0.22,
          frontThigh: 0.92,
          frontShin: 1.12,
          backThigh: -0.92,
          backShin: 0.46,
          frontShoulder: 0.45 + Math.sin(p * Math.PI * 2) * 0.22,
          frontElbow: 0.85,
          backShoulder: -0.55,
          backElbow: 0.65,
          weaponAngleOffset: -0.35 + p * Math.PI * 4,
          backWeaponAngleOffset: 0.4,
        };
      }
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
        weaponAngleOffset:
          style === 'light'
            ? 0.2 + p * Math.PI * 3
            : style === 'water'
              ? 0.05 + p * Math.PI * 2
              : -0.35,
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
        frontShoulder:
          style === 'fire' ||
          style === 'wind' ||
          style === 'lightning' ||
          style === 'metal' ||
          style === 'venom'
            ? 1.25
            : 0.85,
        frontElbow: 0.95,
        backShoulder: -0.45,
        backElbow: 0.85,
        weaponAngleOffset:
          style === 'fire'
            ? -0.8
            : style === 'earth' || style === 'magma'
              ? -1.1
              : style === 'water' || style === 'wood'
                ? 0.2
                : style === 'lightning'
                  ? -0.3
                  : style === 'light'
                    ? 0.3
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
            : style === 'earth' || style === 'magma'
              ? -0.85
              : style === 'water' || style === 'wood'
                ? 0.1
                : style === 'lightning'
                  ? -0.2
                  : style === 'light'
                    ? 0.25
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
        weaponAngleOffset:
          style === 'fire' ||
          style === 'wind' ||
          style === 'ice' ||
          style === 'metal' ||
          style === 'venom'
            ? 0.65
            : 0.4,
        backWeaponAngleOffset: 0.7,
      };
    }

    case 'skill': {
      if (style === 'fire') {
        // Ember Counter blazing guard stance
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
      if (style === 'lightning') {
        // Volt Step electric dash-lunge
        return {
          ...idle,
          pelvisY: -56,
          pelvisX: 20,
          torsoAngle: 0.72,
          headTilt: -0.26,
          frontThigh: 0.96,
          frontShin: 1.02,
          backThigh: -0.96,
          backShin: 0.36,
          frontShoulder: 1.52,
          frontElbow: 0.14,
          backShoulder: -0.82,
          backElbow: 0.42,
          weaponAngleOffset: -0.08,
        };
      }
      if (style === 'ice') {
        // Glacial Mirror double-sai ice ward brace
        return {
          ...idle,
          pelvisY: -66,
          pelvisX: -4,
          torsoAngle: 0.08,
          headTilt: -0.05,
          frontThigh: 0.66,
          frontShin: 0.82,
          backThigh: -0.66,
          backShin: 0.48,
          frontShoulder: 1.45,
          frontElbow: 1.38,
          backShoulder: 1.18,
          backElbow: 1.44,
          weaponAngleOffset: 0.62,
          backWeaponAngleOffset: -0.58,
        };
      }
      if (style === 'light') {
        // Solar Flare radiant golden burst stance
        const spin = elapsed * 24;
        return {
          ...idle,
          pelvisY: -68,
          pelvisX: 8,
          torsoAngle: 0.22,
          headTilt: -0.12,
          frontThigh: 0.74,
          frontShin: 0.88,
          backThigh: -0.72,
          backShin: 0.44,
          frontShoulder: 1.62,
          frontElbow: 0.24,
          backShoulder: 1.18,
          backElbow: 0.42,
          weaponAngleOffset: spin,
        };
      }
      if (style === 'wood') {
        // Ren: Bramble Lash wide-whirling three-section staff flourish
        return {
          ...idle,
          pelvisY: -70,
          pelvisX: 10,
          torsoAngle: 0.28,
          headTilt: -0.1,
          frontThigh: 0.8,
          frontShin: 0.88,
          backThigh: -0.78,
          backShin: 0.36,
          frontShoulder: 1.72,
          frontElbow: 0.16,
          backShoulder: -0.68,
          backElbow: 0.62,
          weaponAngleOffset: elapsed * 18,
        };
      }
      if (style === 'metal') {
        // Jin: Twin Hook Swords crossed crescent lock & counter-slash lunge
        return {
          ...idle,
          pelvisY: -66,
          pelvisX: 14,
          torsoAngle: 0.36,
          headTilt: -0.14,
          frontThigh: 0.84,
          frontShin: 0.86,
          backThigh: -0.82,
          backShin: 0.32,
          frontShoulder: 1.56,
          frontElbow: 0.18,
          backShoulder: 1.32,
          backElbow: 0.34,
          weaponAngleOffset: 0.28,
          backWeaponAngleOffset: -0.34,
        };
      }
      if (style === 'magma') {
        // Goro: Volcanic twin-axe overhead slam / ground fissure stance
        return {
          ...idle,
          pelvisY: -60,
          pelvisX: 12,
          torsoAngle: 0.52,
          headTilt: -0.16,
          frontThigh: 0.94,
          frontShin: 1.08,
          backThigh: -0.86,
          backShin: 0.38,
          frontShoulder: 1.48,
          frontElbow: 0.22,
          backShoulder: 1.24,
          backElbow: 0.32,
          weaponAngleOffset: 0.44,
          backWeaponAngleOffset: -0.36,
        };
      }
      if (style === 'venom') {
        // Mei: Serpent Waltz sweeping twin razor-fan arc
        return {
          ...idle,
          pelvisY: -78,
          pelvisX: 14,
          torsoAngle: 0.34,
          headTilt: -0.12,
          frontThigh: 0.96,
          frontShin: 1.08,
          backThigh: -0.58,
          backShin: 0.72,
          frontShoulder: 1.88,
          frontElbow: 0.14,
          backShoulder: -0.82,
          backElbow: 0.28,
          weaponAngleOffset: 0.26,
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
            backShoulder:
              style === 'wind' ||
              style === 'metal' ||
              style === 'magma' ||
              style === 'venom'
                ? 1.56
                : -0.65,
            backElbow:
              style === 'wind' ||
              style === 'metal' ||
              style === 'magma' ||
              style === 'venom'
                ? 0.12
                : 0.48,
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
            backShoulder:
              style === 'earth' ||
              style === 'metal' ||
              style === 'magma' ||
              style === 'venom'
                ? 2.15
                : -0.65,
            backElbow:
              style === 'earth' ||
              style === 'metal' ||
              style === 'magma' ||
              style === 'venom'
                ? 0.25
                : 0.55,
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
            backShoulder:
              style === 'wind' ||
              style === 'metal' ||
              style === 'magma' ||
              style === 'venom'
                ? 1.05
                : -0.58,
            backElbow:
              style === 'wind' ||
              style === 'metal' ||
              style === 'magma' ||
              style === 'venom'
                ? 0.14
                : 0.6,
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
          backShoulder:
            style === 'wind' ||
            style === 'metal' ||
            style === 'magma' ||
            style === 'venom'
              ? 1.54
              : -0.58,
          backElbow:
            style === 'wind' ||
            style === 'metal' ||
            style === 'magma' ||
            style === 'venom'
              ? 0.12
              : 0.6,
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

      if (style === 'lightning') {
        // Raiden: Bo Staff 3-hit spinning sweep -> uppercut -> leaping overhead slam
        if (comboStep === 2) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -66,
            pelvisX: -8,
            torsoAngle: 0.36,
            frontShoulder: 0.35,
            frontElbow: 1.12,
            backShoulder: -0.45,
            backElbow: 0.95,
            weaponAngleOffset: 0.62,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -78,
            pelvisX: 22,
            torsoAngle: -0.08,
            frontThigh: 0.72,
            frontShin: 0.65,
            backThigh: -0.78,
            backShin: 0.25,
            frontShoulder: 2.28,
            frontElbow: 0.14,
            backShoulder: 1.45,
            backElbow: 0.35,
            weaponAngleOffset: -0.22,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (comboStep === 3) {
          // Hit 3 Finisher: Leaping overhead electric staff slam
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -98,
            pelvisX: 6,
            torsoAngle: -0.22,
            frontThigh: 0.95,
            frontShin: 1.15,
            backThigh: -0.25,
            backShin: 1.1,
            frontShoulder: 2.88,
            frontElbow: 0.34,
            backShoulder: 2.48,
            backElbow: 0.45,
            weaponAngleOffset: -0.48,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -62,
            pelvisX: 28,
            torsoAngle: 0.66,
            frontThigh: 0.96,
            frontShin: 1.12,
            backThigh: -0.88,
            backShin: 0.32,
            frontShoulder: 0.96,
            frontElbow: 0.12,
            backShoulder: 0.78,
            backElbow: 0.28,
            weaponAngleOffset: 0.36,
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
          torsoAngle: 0.04,
          frontShoulder: 0.38,
          frontElbow: 1.18,
          backShoulder: -0.35,
          backElbow: 1.02,
          weaponAngleOffset: -0.75,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -70,
          pelvisX: 20,
          torsoAngle: 0.42,
          frontThigh: 0.82,
          frontShin: 0.8,
          backThigh: -0.78,
          backShin: 0.24,
          frontShoulder: 1.62,
          frontElbow: 0.12,
          backShoulder: 1.18,
          backElbow: 0.44,
          weaponAngleOffset: 0.08,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'ice') {
        // Yuki: Twin Sai crisp thrusts -> offhand counter -> double piercing frost thrust
        if (comboStep === 2) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -72,
            pelvisX: 4,
            torsoAngle: 0.28,
            frontShoulder: 0.32,
            frontElbow: 1.18,
            backShoulder: 0.12,
            backElbow: 1.42,
            weaponAngleOffset: -0.45,
            backWeaponAngleOffset: -0.35,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -70,
            pelvisX: 20,
            torsoAngle: 0.42,
            frontShoulder: 0.55,
            frontElbow: 0.98,
            backShoulder: 1.68,
            backElbow: 0.08,
            weaponAngleOffset: -0.35,
            backWeaponAngleOffset: 0.05,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (comboStep === 3) {
          // Hit 3 Finisher: Double piercing frost thrust
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -64,
            pelvisX: -12,
            torsoAngle: 0.22,
            frontThigh: 0.72,
            frontShin: 0.94,
            frontShoulder: 0.18,
            frontElbow: 1.45,
            backShoulder: 0.12,
            backElbow: 1.48,
            weaponAngleOffset: -0.05,
            backWeaponAngleOffset: 0.05,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -68,
            pelvisX: 28,
            torsoAngle: 0.54,
            frontThigh: 0.9,
            frontShin: 0.86,
            backThigh: -0.92,
            backShin: 0.24,
            frontShoulder: 1.56,
            frontElbow: 0.04,
            backShoulder: 1.52,
            backElbow: 0.06,
            weaponAngleOffset: 0.02,
            backWeaponAngleOffset: -0.02,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        const windPose: JointAngles = {
          ...idle,
          pelvisY: -73,
          pelvisX: -8,
          torsoAngle: 0.1,
          frontShoulder: 0.35,
          frontElbow: 1.38,
          backShoulder: -0.25,
          backElbow: 1.18,
          weaponAngleOffset: -0.15,
          backWeaponAngleOffset: 0.45,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -70,
          pelvisX: 22,
          torsoAngle: 0.42,
          frontThigh: 0.82,
          frontShin: 0.82,
          backThigh: -0.78,
          backShin: 0.25,
          frontShoulder: 1.62,
          frontElbow: 0.06,
          backShoulder: -0.45,
          backElbow: 0.95,
          weaponAngleOffset: 0.02,
          backWeaponAngleOffset: 0.42,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'light') {
        // Sora: Ultra-fast nunchaku whips -> figure-8 flurry -> golden palm strike
        if (comboStep === 2) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -72,
            pelvisX: -4,
            torsoAngle: 0.14,
            frontShoulder: 2.15,
            frontElbow: 0.65,
            backShoulder: 0.35,
            backElbow: 1.25,
            weaponAngleOffset: -0.75,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -69,
            pelvisX: 20,
            torsoAngle: 0.44,
            frontShoulder: 1.18,
            frontElbow: 0.16,
            backShoulder: -0.35,
            backElbow: 0.85,
            weaponAngleOffset: 0.55,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        if (comboStep === 3) {
          // Hit 3 Finisher: Rapid figure-eight nunchaku flurry into golden palm strike
          const flurryPose: JointAngles = {
            ...idle,
            pelvisY: -68,
            pelvisX: 12,
            torsoAngle: 0.36,
            frontShoulder: 1.48,
            frontElbow: 0.42,
            backShoulder: 0.25,
            backElbow: 1.45,
            weaponAngleOffset: Math.sin(actionTime * 38) * 1.1,
          };
          const palmPose: JointAngles = {
            ...idle,
            pelvisY: -68,
            pelvisX: 28,
            torsoAngle: 0.52,
            frontThigh: 0.92,
            frontShin: 0.86,
            backThigh: -0.9,
            backShin: 0.24,
            frontShoulder: -0.45,
            frontElbow: 0.85,
            backShoulder: 1.66,
            backElbow: 0.06,
            weaponAngleOffset: 0.65,
          };
          if (actionTime < windup) return lerpAngles(idle, flurryPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(flurryPose, palmPose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(palmPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }

        const windPose: JointAngles = {
          ...idle,
          pelvisY: -72,
          pelvisX: -6,
          torsoAngle: 0.06,
          frontShoulder: 0.3,
          frontElbow: 1.35,
          backShoulder: 0.45,
          backElbow: 1.25,
          weaponAngleOffset: -0.95,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -70,
          pelvisX: 18,
          torsoAngle: 0.38,
          frontThigh: 0.78,
          frontShin: 0.8,
          backThigh: -0.74,
          backShin: 0.28,
          frontShoulder: 1.64,
          frontElbow: 0.14,
          backShoulder: 0.95,
          backElbow: 0.55,
          weaponAngleOffset: 0.42,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'wood') {
        // Ren: 3-hit Three-Section Staff chain (Whip Jab -> Mid Whirl -> Overhead Whip Crack)
        if (comboStep === 2) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -66,
            pelvisX: 4,
            torsoAngle: 0.34,
            frontShoulder: 0.28,
            frontElbow: 1.08,
            backShoulder: 0.45,
            backElbow: 1.24,
            weaponAngleOffset: -0.68,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -68,
            pelvisX: 20,
            torsoAngle: 0.46,
            frontThigh: 0.84,
            frontShin: 0.82,
            backThigh: -0.8,
            backShin: 0.28,
            frontShoulder: 1.82,
            frontElbow: 0.12,
            backShoulder: -0.65,
            backElbow: 0.48,
            weaponAngleOffset: 0.36,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }
        if (comboStep === 3) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -76,
            pelvisX: -8,
            torsoAngle: -0.22,
            frontShoulder: 2.65,
            frontElbow: 0.42,
            backShoulder: 1.75,
            backElbow: 0.88,
            weaponAngleOffset: -0.78,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -64,
            pelvisX: 26,
            torsoAngle: 0.56,
            frontThigh: 0.9,
            frontShin: 0.86,
            backThigh: -0.88,
            backShin: 0.24,
            frontShoulder: 1.18,
            frontElbow: 0.08,
            backShoulder: -0.58,
            backElbow: 0.42,
            weaponAngleOffset: 0.44,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: -4,
          torsoAngle: 0.16,
          frontShoulder: 0.44,
          frontElbow: 1.38,
          backShoulder: 0.65,
          backElbow: 1.2,
          weaponAngleOffset: -0.52,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: 18,
          torsoAngle: 0.42,
          frontThigh: 0.78,
          frontShin: 0.82,
          backThigh: -0.72,
          backShin: 0.3,
          frontShoulder: 1.56,
          frontElbow: 0.1,
          backShoulder: -0.42,
          backElbow: 0.85,
          weaponAngleOffset: 0.14,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'metal') {
        // Jin: 3-hit Twin Hook Swords chain (Front Crescent Slash -> Offhand Hook Slice -> Linked Double Cross Rip)
        if (comboStep === 2) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -68,
            pelvisX: 4,
            torsoAngle: 0.3,
            frontShoulder: 0.36,
            frontElbow: 1.04,
            backShoulder: 0.18,
            backElbow: 1.36,
            weaponAngleOffset: -0.32,
            backWeaponAngleOffset: -0.78,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -70,
            pelvisX: 20,
            torsoAngle: 0.46,
            frontShoulder: 0.56,
            frontElbow: 0.92,
            backShoulder: 1.82,
            backElbow: 0.1,
            weaponAngleOffset: -0.24,
            backWeaponAngleOffset: 0.24,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }
        if (comboStep === 3) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -64,
            pelvisX: -8,
            torsoAngle: 0.44,
            frontShoulder: 2.18,
            frontElbow: 0.88,
            backShoulder: 2.02,
            backElbow: 0.95,
            weaponAngleOffset: -0.74,
            backWeaponAngleOffset: 0.74,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -72,
            pelvisX: 26,
            torsoAngle: 0.54,
            frontThigh: 0.88,
            frontShin: 0.8,
            backThigh: -0.9,
            backShin: 0.24,
            frontShoulder: 1.32,
            frontElbow: 0.08,
            backShoulder: 1.88,
            backElbow: 0.1,
            weaponAngleOffset: 0.34,
            backWeaponAngleOffset: -0.34,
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
          frontShoulder: 0.42,
          frontElbow: 1.46,
          backShoulder: 0.72,
          backElbow: 1.18,
          weaponAngleOffset: -0.82,
          backWeaponAngleOffset: 0.46,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: 16,
          torsoAngle: 0.44,
          frontThigh: 0.78,
          frontShin: 0.84,
          backThigh: -0.7,
          backShin: 0.32,
          frontShoulder: 1.68,
          frontElbow: 0.12,
          backShoulder: 1.24,
          backElbow: 0.38,
          weaponAngleOffset: 0.2,
          backWeaponAngleOffset: 0.14,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'magma') {
        // Goro: 3-hit Twin Battle Axes chain (Right Overhead Chop -> Left Rising Cleave -> Double Crushing X-Slam)
        if (comboStep === 2) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -64,
            pelvisX: 2,
            torsoAngle: 0.38,
            frontShoulder: 0.42,
            frontElbow: 1.0,
            backShoulder: -0.45,
            backElbow: 1.18,
            weaponAngleOffset: -0.28,
            backWeaponAngleOffset: -0.72,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -68,
            pelvisX: 20,
            torsoAngle: 0.48,
            frontShoulder: 0.62,
            frontElbow: 0.88,
            backShoulder: 1.92,
            backElbow: 0.14,
            weaponAngleOffset: -0.22,
            backWeaponAngleOffset: 0.34,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }
        if (comboStep === 3) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -78,
            pelvisX: -10,
            torsoAngle: -0.24,
            frontShoulder: 2.68,
            frontElbow: 0.48,
            backShoulder: 2.48,
            backElbow: 0.56,
            weaponAngleOffset: -0.78,
            backWeaponAngleOffset: 0.72,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -58,
            pelvisX: 28,
            torsoAngle: 0.64,
            frontThigh: 0.94,
            frontShin: 1.08,
            backThigh: -0.88,
            backShin: 0.26,
            frontShoulder: 1.02,
            frontElbow: 0.12,
            backShoulder: 0.88,
            backElbow: 0.22,
            weaponAngleOffset: 0.48,
            backWeaponAngleOffset: -0.42,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -66,
          pelvisX: -6,
          torsoAngle: 0.22,
          frontShoulder: 2.38,
          frontElbow: 0.78,
          backShoulder: 0.32,
          backElbow: 1.18,
          weaponAngleOffset: -0.82,
          backWeaponAngleOffset: 0.35,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -62,
          pelvisX: 20,
          torsoAngle: 0.54,
          frontThigh: 0.86,
          frontShin: 0.92,
          backThigh: -0.78,
          backShin: 0.3,
          frontShoulder: 1.38,
          frontElbow: 0.12,
          backShoulder: 0.82,
          backElbow: 0.56,
          weaponAngleOffset: 0.38,
          backWeaponAngleOffset: 0.15,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'venom') {
        // Mei: 3-hit Twin War Fans chain (Swift Fan Snap -> Offhand Spin Sweep -> Leaping Double-Fan X-Cut)
        if (comboStep === 2) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -68,
            pelvisX: 6,
            torsoAngle: 0.32,
            frontShoulder: 0.28,
            frontElbow: 1.06,
            backShoulder: 0.12,
            backElbow: 1.34,
            weaponAngleOffset: -0.35,
            backWeaponAngleOffset: -0.82,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -72,
            pelvisX: 20,
            torsoAngle: 0.46,
            frontShoulder: 0.52,
            frontElbow: 0.88,
            backShoulder: 1.88,
            backElbow: 0.1,
            weaponAngleOffset: -0.28,
            backWeaponAngleOffset: 0.22,
          };
          if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
          if (actionTime < windup + active)
            return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
          return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
        }
        if (comboStep === 3) {
          const windPose: JointAngles = {
            ...idle,
            pelvisY: -64,
            pelvisX: -8,
            torsoAngle: 0.48,
            frontShoulder: 2.12,
            frontElbow: 0.96,
            backShoulder: 1.94,
            backElbow: 1.0,
            weaponAngleOffset: -0.68,
            backWeaponAngleOffset: 0.68,
          };
          const activePose: JointAngles = {
            ...idle,
            pelvisY: -80,
            pelvisX: 26,
            torsoAngle: 0.56,
            frontThigh: 0.92,
            frontShin: 0.82,
            backThigh: -0.92,
            backShin: 0.26,
            frontShoulder: 1.3,
            frontElbow: 0.08,
            backShoulder: 1.92,
            backElbow: 0.1,
            weaponAngleOffset: 0.36,
            backWeaponAngleOffset: -0.36,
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
          frontShoulder: 0.42,
          frontElbow: 1.48,
          backShoulder: 0.78,
          backElbow: 1.18,
          weaponAngleOffset: -0.84,
          backWeaponAngleOffset: 0.48,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: 18,
          torsoAngle: 0.44,
          frontThigh: 0.8,
          frontShin: 0.82,
          backThigh: -0.7,
          backShin: 0.32,
          frontShoulder: 1.72,
          frontElbow: 0.1,
          backShoulder: 1.36,
          backElbow: 0.34,
          weaponAngleOffset: 0.22,
          backWeaponAngleOffset: 0.16,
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
            backShoulder:
              style === 'earth'
                ? 0.95
                : style === 'wind' ||
                    style === 'metal' ||
                    style === 'magma' ||
                    style === 'venom'
                  ? 1.72
                  : -0.68,
            backElbow:
              style === 'wind' ||
              style === 'metal' ||
              style === 'magma' ||
              style === 'venom'
                ? 0.14
                : 0.35,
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
            backShoulder:
              style === 'earth' ||
              style === 'metal' ||
              style === 'magma' ||
              style === 'venom'
                ? 2.35
                : -0.75,
            backElbow:
              style === 'earth' ||
              style === 'metal' ||
              style === 'magma' ||
              style === 'venom'
                ? 0.22
                : 0.42,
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
            backShoulder:
              style === 'earth'
                ? 0.75
                : style === 'wind' ||
                    style === 'metal' ||
                    style === 'magma' ||
                    style === 'venom'
                  ? 1.18
                  : -0.7,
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
          backShoulder:
            style === 'earth'
              ? 0.42
              : style === 'wind' ||
                  style === 'metal' ||
                  style === 'magma' ||
                  style === 'venom'
                ? 0.75
                : -0.7,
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

      if (style === 'lightning') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -78,
          pelvisX: -14,
          torsoAngle: -0.24,
          frontShoulder: 2.75,
          frontElbow: 0.48,
          backShoulder: 2.35,
          backElbow: 0.72,
          weaponAngleOffset: -0.68,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -64,
          pelvisX: 26,
          torsoAngle: 0.58,
          frontThigh: 0.92,
          frontShin: 0.94,
          backThigh: -0.88,
          backShin: 0.24,
          frontShoulder: 1.18,
          frontElbow: 0.1,
          backShoulder: 0.95,
          backElbow: 0.24,
          weaponAngleOffset: 0.34,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'ice') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -64,
          pelvisX: -14,
          torsoAngle: 0.18,
          frontShoulder: 0.12,
          frontElbow: 1.54,
          backShoulder: -0.2,
          backElbow: 1.48,
          weaponAngleOffset: -0.1,
          backWeaponAngleOffset: 0.1,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: 28,
          torsoAngle: 0.54,
          frontThigh: 0.92,
          frontShin: 0.88,
          backThigh: -0.94,
          backShin: 0.22,
          frontShoulder: 1.58,
          frontElbow: 0.04,
          backShoulder: 1.54,
          backElbow: 0.06,
          weaponAngleOffset: 0.14,
          backWeaponAngleOffset: -0.14,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'light') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -78,
          pelvisX: -14,
          torsoAngle: -0.26,
          frontShoulder: 2.68,
          frontElbow: 0.42,
          backShoulder: 1.95,
          backElbow: 0.85,
          weaponAngleOffset: -0.82,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -64,
          pelvisX: 26,
          torsoAngle: 0.56,
          frontThigh: 0.92,
          frontShin: 0.9,
          backThigh: -0.88,
          backShin: 0.22,
          frontShoulder: 1.32,
          frontElbow: 0.08,
          backShoulder: -0.55,
          backElbow: 0.45,
          weaponAngleOffset: 0.48,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'wood') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -78,
          pelvisX: -14,
          torsoAngle: -0.24,
          frontShoulder: 2.72,
          frontElbow: 0.45,
          backShoulder: 1.95,
          backElbow: 0.85,
          weaponAngleOffset: -0.78,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -64,
          pelvisX: 28,
          torsoAngle: 0.58,
          frontThigh: 0.94,
          frontShin: 0.92,
          backThigh: -0.88,
          backShin: 0.22,
          frontShoulder: 1.3,
          frontElbow: 0.08,
          backShoulder: -0.56,
          backElbow: 0.44,
          weaponAngleOffset: 0.46,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'metal') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -64,
          pelvisX: -12,
          torsoAngle: 0.24,
          frontShoulder: 0.22,
          frontElbow: 1.54,
          backShoulder: -0.12,
          backElbow: 1.52,
          weaponAngleOffset: -0.62,
          backWeaponAngleOffset: 0.62,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: 28,
          torsoAngle: 0.54,
          frontThigh: 0.92,
          frontShin: 0.86,
          backThigh: -0.92,
          backShin: 0.22,
          frontShoulder: 1.54,
          frontElbow: 0.06,
          backShoulder: 1.62,
          backElbow: 0.08,
          weaponAngleOffset: 0.24,
          backWeaponAngleOffset: -0.24,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'magma') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -84,
          pelvisX: -16,
          torsoAngle: -0.32,
          frontThigh: 0.4,
          frontShin: 0.42,
          backThigh: -0.66,
          backShin: 0.46,
          frontShoulder: 2.82,
          frontElbow: 0.44,
          backShoulder: 2.6,
          backElbow: 0.56,
          weaponAngleOffset: -0.72,
          backWeaponAngleOffset: 0.68,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -58,
          pelvisX: 28,
          torsoAngle: 0.64,
          frontThigh: 0.96,
          frontShin: 1.12,
          backThigh: -0.9,
          backShin: 0.24,
          frontShoulder: 0.96,
          frontElbow: 0.12,
          backShoulder: 0.84,
          backElbow: 0.18,
          weaponAngleOffset: 0.52,
          backWeaponAngleOffset: -0.48,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, activePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(activePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'venom') {
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -64,
          pelvisX: -10,
          torsoAngle: 0.48,
          frontThigh: 0.9,
          frontShin: 1.2,
          backThigh: -0.5,
          backShin: 0.7,
          frontShoulder: 2.18,
          frontElbow: 0.96,
          backShoulder: 2.0,
          backElbow: 1.04,
          weaponAngleOffset: -0.78,
          backWeaponAngleOffset: 0.72,
        };
        const activePose: JointAngles = {
          ...idle,
          pelvisY: -78,
          pelvisX: 28,
          torsoAngle: 0.58,
          frontThigh: 0.86,
          frontShin: 0.76,
          backThigh: -0.94,
          backShin: 0.26,
          frontShoulder: 1.38,
          frontElbow: 0.1,
          backShoulder: 1.88,
          backElbow: 0.12,
          weaponAngleOffset: 0.34,
          backWeaponAngleOffset: -0.34,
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
      if (comboStep === 2) {
        // Step 2: Spinning Roundhouse Kick
        const {windup, active, recovery} = KICK_CHAIN_SPECS[2];
        const pivotPose: JointAngles = {
          ...idle,
          pelvisY: -78,
          pelvisX: -8,
          torsoAngle: -0.34,
          headTilt: 0.16,
          frontThigh: 1.45,
          frontShin: 1.92,
          backThigh: -0.32,
          backShin: 0.28,
          frontShoulder: -0.4,
          frontElbow: 1.5,
          backShoulder: 0.95,
          backElbow: 1.3,
          weaponAngleOffset: -0.9,
        };
        const roundhousePose: JointAngles = {
          ...idle,
          pelvisY: -82,
          pelvisX: 18,
          torsoAngle: -0.58,
          headTilt: 0.3,
          frontThigh: 2.18,
          frontShin: 0.02,
          backThigh: -0.18,
          backShin: 0.14,
          frontShoulder: -0.78,
          frontElbow: 1.18,
          backShoulder: 0.85,
          backElbow: 1.25,
          weaponAngleOffset: -1.1,
        };
        if (actionTime < windup) {
          return lerpAngles(idle, pivotPose, easeOutCubic(actionTime / windup));
        }
        if (actionTime < windup + active) {
          return lerpAngles(
            pivotPose,
            roundhousePose,
            easeOutCubic((actionTime - windup) / active),
          );
        }
        return lerpAngles(
          roundhousePose,
          idle,
          easeInOutQuad((actionTime - windup - active) / recovery),
        );
      }

      if (comboStep === 3) {
        // Step 3: Overhead Crescent Axe Kick (sky-high rise -> crushing downward slam)
        const {windup, active, recovery} = KICK_CHAIN_SPECS[3];
        const apexPose: JointAngles = {
          ...idle,
          pelvisY: -92,
          pelvisX: 4,
          torsoAngle: -0.44,
          headTilt: 0.24,
          frontThigh: 2.92,
          frontShin: 0.12,
          backThigh: -0.24,
          backShin: 0.18,
          frontShoulder: 0.4,
          frontElbow: 1.35,
          backShoulder: -0.85,
          backElbow: 0.9,
          weaponAngleOffset: -1.0,
        };
        const slamPose: JointAngles = {
          ...idle,
          pelvisY: -66,
          pelvisX: 22,
          torsoAngle: 0.42,
          headTilt: -0.18,
          frontThigh: 1.12,
          frontShin: 0.05,
          backThigh: -0.52,
          backShin: 0.48,
          frontShoulder: -0.65,
          frontElbow: 1.1,
          backShoulder: 0.92,
          backElbow: 1.25,
          weaponAngleOffset: -0.75,
        };
        if (actionTime < windup) {
          return lerpAngles(idle, apexPose, easeOutCubic(actionTime / windup));
        }
        if (actionTime < windup + active) {
          return lerpAngles(
            apexPose,
            slamPose,
            easeOutCubic((actionTime - windup) / active),
          );
        }
        return lerpAngles(
          slamPose,
          idle,
          easeInOutQuad((actionTime - windup - active) / recovery),
        );
      }

      // Step 1: Standing Snap Kick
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

    case 'kick_knee': {
      // Close-Range Lunging Gut-Knee Strike ("Sucker Kick")
      const {windup, active, recovery} = KICK_SPECS.kick_knee;
      const coilPose: JointAngles = {
        ...idle,
        pelvisY: -70,
        pelvisX: -6,
        torsoAngle: 0.24,
        headTilt: -0.1,
        frontThigh: 0.55,
        frontShin: 0.85,
        backThigh: -0.5,
        backShin: 0.45,
        frontShoulder: 1.25,
        frontElbow: 1.1,
        backShoulder: 0.9,
        backElbow: 1.2,
        weaponAngleOffset: -0.8,
      };
      const thrustPose: JointAngles = {
        ...idle,
        pelvisY: -84,
        pelvisX: 20,
        torsoAngle: -0.24,
        headTilt: 0.12,
        frontThigh: 2.08,
        frontShin: 2.15,
        backThigh: -0.45,
        backShin: 0.18,
        frontShoulder: -0.42,
        frontElbow: 1.55,
        backShoulder: -0.72,
        backElbow: 1.35,
        weaponAngleOffset: -0.95,
      };
      if (actionTime < windup) {
        return lerpAngles(idle, coilPose, easeOutCubic(actionTime / windup));
      }
      if (actionTime < windup + active) {
        return lerpAngles(
          coilPose,
          thrustPose,
          easeOutCubic((actionTime - windup) / active),
        );
      }
      return lerpAngles(
        thrustPose,
        idle,
        easeInOutQuad((actionTime - windup - active) / recovery),
      );
    }

    case 'kick_back_heel': {
      // Rapid 180-degree Spinning Back Heel Kick (ducks slightly under high slashes)
      const {windup, active, recovery} = KICK_SPECS.kick_back_heel;
      const duckSpinPose: JointAngles = {
        ...idle,
        pelvisY: -56,
        pelvisX: -6,
        torsoAngle: -0.42,
        headTilt: 0.18,
        frontThigh: 0.92,
        frontShin: 1.65,
        backThigh: -0.35,
        backShin: 0.95,
        frontShoulder: -0.6,
        frontElbow: 1.4,
        backShoulder: 0.72,
        backElbow: 1.35,
        weaponAngleOffset: -1.0,
      };
      const heelPose: JointAngles = {
        ...idle,
        pelvisY: -62,
        pelvisX: 16,
        torsoAngle: -0.82,
        headTilt: 0.36,
        frontThigh: 1.78,
        frontShin: 0.02,
        backThigh: -0.18,
        backShin: 0.58,
        frontShoulder: -0.95,
        frontElbow: 0.72,
        backShoulder: 0.55,
        backElbow: 1.25,
        weaponAngleOffset: -1.2,
      };
      if (actionTime < windup) {
        return lerpAngles(idle, duckSpinPose, easeOutCubic(actionTime / windup));
      }
      if (actionTime < windup + active) {
        return lerpAngles(
          duckSpinPose,
          heelPose,
          easeOutCubic((actionTime - windup) / active),
        );
      }
      return lerpAngles(
        heelPose,
        idle,
        easeInOutQuad((actionTime - windup - active) / recovery),
      );
    }

    case 'kick_handstand_sweep': {
      // Low-profile Acrobatic Handstand Windmill Sweep (ducks high projectiles)
      const {windup, active, recovery} = KICK_SPECS.kick_handstand_sweep;
      const plantPose: JointAngles = {
        ...idle,
        pelvisY: -34,
        pelvisX: -8,
        torsoAngle: 1.08,
        headTilt: -0.45,
        frontThigh: 1.32,
        frontShin: 1.75,
        backThigh: -0.65,
        backShin: 1.22,
        frontShoulder: 1.62,
        frontElbow: 0.15,
        backShoulder: 1.35,
        backElbow: 0.22,
        weaponAngleOffset: -1.1,
      };
      const flarePose: JointAngles = {
        ...idle,
        pelvisY: -28,
        pelvisX: 22,
        torsoAngle: -1.18,
        headTilt: 0.38,
        frontThigh: 1.52,
        frontShin: 0.02,
        backThigh: -0.95,
        backShin: 0.35,
        frontShoulder: -1.38,
        frontElbow: 0.12,
        backShoulder: -1.62,
        backElbow: 0.18,
        weaponAngleOffset: -1.25,
      };
      if (actionTime < windup) {
        return lerpAngles(idle, plantPose, easeOutCubic(actionTime / windup));
      }
      if (actionTime < windup + active) {
        return lerpAngles(
          plantPose,
          flarePose,
          easeOutCubic((actionTime - windup) / active),
        );
      }
      return lerpAngles(
        flarePose,
        idle,
        easeInOutQuad((actionTime - windup - active) / recovery),
      );
    }

    case 'kick_backflip': {
      // Backflip Somersault Kick (evades forward lunges, clips chin upward)
      const {windup, active, recovery} = KICK_SPECS.kick_backflip;
      const launchPose: JointAngles = {
        ...idle,
        pelvisY: -86,
        pelvisX: -4,
        torsoAngle: -0.78,
        headTilt: 0.35,
        frontThigh: 2.15,
        frontShin: 1.35,
        backThigh: 0.45,
        backShin: 1.55,
        frontShoulder: -0.9,
        frontElbow: 0.85,
        backShoulder: -1.25,
        backElbow: 0.6,
        weaponAngleOffset: -1.0,
      };
      const apexWhipPose: JointAngles = {
        ...idle,
        pelvisY: -98,
        pelvisX: 8,
        torsoAngle: -1.92,
        headTilt: 0.42,
        frontThigh: 2.95,
        frontShin: 0.04,
        backThigh: 1.18,
        backShin: 1.48,
        frontShoulder: -1.55,
        frontElbow: 0.55,
        backShoulder: -0.75,
        backElbow: 0.95,
        weaponAngleOffset: -1.3,
      };
      const airNeutral: JointAngles = {
        ...idle,
        pelvisY: -82,
        torsoAngle: 0.24,
        frontThigh: 0.95,
        frontShin: 1.15,
        backThigh: -0.15,
        backShin: 1.25,
      };
      if (actionTime < windup) {
        return lerpAngles(airNeutral, launchPose, easeOutCubic(actionTime / windup));
      }
      if (actionTime < windup + active) {
        return lerpAngles(
          launchPose,
          apexWhipPose,
          easeOutCubic((actionTime - windup) / active),
        );
      }
      return lerpAngles(
        apexWhipPose,
        airNeutral,
        easeInOutQuad((actionTime - windup - active) / recovery),
      );
    }

    case 'kick_wall_jump': {
      // Arena Wall-Jump Flying Dive Kick (explosive wall push-off -> high-speed diagonal torpedo)
      const {windup, active, recovery} = KICK_SPECS.kick_wall_jump;
      const pushOffPose: JointAngles = {
        ...idle,
        pelvisY: -88,
        pelvisX: -14,
        torsoAngle: 0.52,
        headTilt: -0.22,
        frontThigh: 1.55,
        frontShin: 1.85,
        backThigh: -0.82,
        backShin: 0.35,
        frontShoulder: 1.15,
        frontElbow: 0.9,
        backShoulder: -1.1,
        backElbow: 0.4,
        weaponAngleOffset: -0.85,
      };
      const torpedoPose: JointAngles = {
        ...idle,
        pelvisY: -76,
        pelvisX: 26,
        torsoAngle: -0.86,
        headTilt: 0.38,
        frontThigh: 1.42,
        frontShin: 0.02,
        backThigh: 1.08,
        backShin: 1.78,
        frontShoulder: -1.12,
        frontElbow: 0.55,
        backShoulder: -1.42,
        backElbow: 0.32,
        weaponAngleOffset: -1.15,
      };
      const airNeutral: JointAngles = {
        ...idle,
        pelvisY: -82,
        torsoAngle: 0.26,
        frontThigh: 0.92,
        frontShin: 1.12,
        backThigh: -0.18,
        backShin: 1.2,
      };
      if (actionTime < windup) {
        return lerpAngles(pushOffPose, torpedoPose, easeOutCubic(actionTime / windup) * 0.25);
      }
      if (actionTime < windup + active) {
        return lerpAngles(
          pushOffPose,
          torpedoPose,
          easeOutCubic(Math.min(1, (actionTime - windup) / 0.07)),
        );
      }
      return lerpAngles(
        torpedoPose,
        airNeutral,
        easeInOutQuad((actionTime - windup - active) / recovery),
      );
    }

    case 'knockdown': {
      const tripPose: JointAngles = {
        ...idle,
        pelvisY: -48,
        pelvisX: -10,
        torsoAngle: -1.16,
        headTilt: 0.14,
        frontThigh: 2.38,
        frontShin: 0.28,
        backThigh: 1.98,
        backShin: 0.38,
        frontShoulder: -0.92,
        frontElbow: 0.45,
        backShoulder: -1.42,
        backElbow: 0.35,
        weaponAngleOffset: -0.2,
      };
      const flatPose: JointAngles = {
        ...idle,
        pelvisY: -17,
        pelvisX: -22,
        torsoAngle: -1.48,
        headTilt: -0.05,
        frontThigh: 1.48,
        frontShin: 0.2,
        backThigh: 1.38,
        backShin: 0.32,
        frontShoulder: -1.24,
        frontElbow: 0.32,
        backShoulder: -1.56,
        backElbow: 0.24,
        weaponAngleOffset: 0.16,
      };
      if (knockdownPhase === 'trip') {
        if (actionTime < 0.15) {
          return lerpAngles(idle, tripPose, easeOutCubic(actionTime / 0.15));
        }
        return lerpAngles(
          tripPose,
          flatPose,
          easeInOutQuad(Math.min(1, (actionTime - 0.15) / 0.25)),
        );
      }
      if (knockdownPhase === 'down') {
        const bounce =
          actionTime < 0.1
            ? Math.sin((actionTime / 0.1) * Math.PI) * 5
            : 0;
        return {
          ...flatPose,
          pelvisY: flatPose.pelvisY - bounce,
          frontThigh: flatPose.frontThigh + bounce * 0.04,
          backThigh: flatPose.backThigh + bounce * 0.03,
        };
      }
      // 'getup': push up to crouch tuck then stand cleanly to idle
      const tuckPose: JointAngles = {
        ...idle,
        pelvisY: -46,
        pelvisX: 4,
        torsoAngle: 0.48,
        headTilt: -0.14,
        frontThigh: 1.15,
        frontShin: 1.62,
        backThigh: -0.24,
        backShin: 1.32,
        frontShoulder: 0.85,
        frontElbow: 1.1,
        backShoulder: 0.35,
        backElbow: 1.1,
      };
      const p = clamp01(actionTime / Math.max(0.01, actionDuration));
      if (p < 0.48) {
        return lerpAngles(flatPose, tuckPose, easeOutCubic(p / 0.48));
      }
      return lerpAngles(tuckPose, idle, easeInOutQuad((p - 0.48) / 0.52));
    }

    case 'wakeup_roll': {
      const p = clamp01(actionTime / Math.max(0.01, actionDuration));
      // Use knockdownRollDir sign directly (1 = right, -1 = left; positive torsoAngle tilts toward facing)
      const spinAngle = knockdownRollDir * p * Math.PI * 2;
      const tucked: JointAngles = {
        ...idle,
        pelvisY: -50 + Math.abs(Math.cos(spinAngle)) * 8,
        pelvisX: 0,
        torsoAngle: spinAngle,
        headTilt: 0.25 * knockdownRollDir,
        frontThigh: 1.82,
        frontShin: 1.85,
        backThigh: 1.62,
        backShin: 1.82,
        frontShoulder: 0.95,
        frontElbow: 1.65,
        backShoulder: 0.72,
        backElbow: 1.72,
        weaponAngleOffset: -0.45,
      };
      if (p > 0.8) {
        return lerpAngles(tucked, idle, easeInOutQuad((p - 0.8) / 0.2));
      }
      return tucked;
    }

    case 'wakeup_kick': {
      const {windup, active, recovery} = SWEEP_KNOCKDOWN_SPECS.wakeupKick;
      const coilPose: JointAngles = {
        ...idle,
        pelvisY: -40,
        pelvisX: -8,
        torsoAngle: -0.35,
        headTilt: 0.14,
        frontThigh: 1.46,
        frontShin: 1.72,
        backThigh: -0.28,
        backShin: 1.35,
        frontShoulder: 0.72,
        frontElbow: 1.25,
        backShoulder: -0.65,
        backElbow: 0.95,
        weaponAngleOffset: -0.65,
      };
      const snapPose: JointAngles = {
        ...idle,
        pelvisY: -72,
        pelvisX: 16,
        torsoAngle: -0.3,
        headTilt: 0.16,
        frontThigh: 1.72,
        frontShin: 0.04,
        backThigh: -0.24,
        backShin: 0.36,
        frontShoulder: 0.55,
        frontElbow: 1.35,
        backShoulder: -0.85,
        backElbow: 0.7,
        weaponAngleOffset: -0.75,
      };
      if (actionTime < windup) {
        return lerpAngles(coilPose, coilPose, actionTime / windup);
      }
      if (actionTime < windup + active) {
        return lerpAngles(
          coilPose,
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

      if (style === 'lightning') {
        // Raiden: spins Bo Staff overhead with electric arcs
        const spinPose: JointAngles = {
          ...idle,
          pelvisY: -80,
          pelvisX: -2,
          torsoAngle: -0.1,
          headTilt: 0.08,
          frontThigh: 0.6,
          frontShin: 0.72,
          backThigh: -0.58,
          backShin: 0.44,
          frontShoulder: 2.86,
          frontElbow: 0.28,
          backShoulder: -0.42,
          backElbow: 0.88,
          weaponAngleOffset: elapsed * 24,
        };
        return lerpAngles(idle, spinPose, snap);
      }

      if (style === 'ice') {
        // Yuki: crosses Twin Sai over chest with swirling frost crystals
        const crossPose: JointAngles = {
          ...idle,
          pelvisY: -66,
          pelvisX: 0,
          torsoAngle: 0.12,
          headTilt: -0.08,
          frontThigh: 0.68,
          frontShin: 0.84,
          backThigh: -0.62,
          backShin: 0.52,
          frontShoulder: 0.42,
          frontElbow: 1.72,
          backShoulder: -0.1,
          backElbow: 1.78,
          weaponAngleOffset: -0.68,
          backWeaponAngleOffset: 0.68,
        };
        return lerpAngles(idle, crossPose, snap);
      }

      if (style === 'light') {
        // Sora: whirls Nunchaku into a blazing golden sun-ring behind silhouette
        const sunRingPose: JointAngles = {
          ...idle,
          pelvisY: -78,
          pelvisX: 2,
          torsoAngle: -0.06,
          headTilt: -0.06,
          frontThigh: 0.54,
          frontShin: 0.62,
          backThigh: -0.54,
          backShin: 0.42,
          frontShoulder: 2.48,
          frontElbow: 0.24,
          backShoulder: 0.75,
          backElbow: 1.2,
          weaponAngleOffset: elapsed * 28,
        };
        return lerpAngles(idle, sunRingPose, snap);
      }

      if (style === 'wood') {
        // Ren: spins Three-Section Staff into a living emerald canopy halo
        const woodPose: JointAngles = {
          ...idle,
          pelvisY: -74,
          pelvisX: -2,
          torsoAngle: 0.08,
          headTilt: -0.06,
          frontThigh: 0.56,
          frontShin: 0.62,
          backThigh: -0.54,
          backShin: 0.42,
          frontShoulder: 1.82,
          frontElbow: 0.26,
          backShoulder: -0.38,
          backElbow: 0.94,
          weaponAngleOffset: elapsed * 20,
        };
        return lerpAngles(idle, woodPose, snap);
      }

      if (style === 'metal') {
        // Jin: crosses Twin Hook Swords into an iron-forged ring above his guard
        const bladePose: JointAngles = {
          ...idle,
          pelvisY: -68,
          pelvisX: 2,
          torsoAngle: 0.18,
          headTilt: -0.1,
          frontThigh: 0.68,
          frontShin: 0.82,
          backThigh: -0.62,
          backShin: 0.48,
          frontShoulder: 0.36,
          frontElbow: 1.66,
          backShoulder: -0.14,
          backElbow: 1.72,
          weaponAngleOffset: -0.62,
          backWeaponAngleOffset: 0.62,
        };
        return lerpAngles(idle, bladePose, snap);
      }

      if (style === 'magma') {
        // Goro: raises Twin Magma Axes skyward as molten heat surges underfoot
        const calderaPose: JointAngles = {
          ...idle,
          pelvisY: -88,
          pelvisX: -4,
          torsoAngle: -0.22,
          headTilt: 0.1,
          frontThigh: 0.46,
          frontShin: 0.44,
          backThigh: -0.48,
          backShin: 0.4,
          frontShoulder: 2.86,
          frontElbow: 0.28,
          backShoulder: 2.68,
          backElbow: 0.34,
          weaponAngleOffset: -0.38,
          backWeaponAngleOffset: 0.38,
        };
        return lerpAngles(idle, calderaPose, snap);
      }

      if (style === 'venom') {
        // Mei: spreads Twin Razor War Fans open in a lethal dancer arch
        const dancerPose: JointAngles = {
          ...idle,
          pelvisY: -72,
          pelvisX: 4,
          torsoAngle: 0.16,
          headTilt: -0.1,
          frontThigh: 0.64,
          frontShin: 0.78,
          backThigh: -0.6,
          backShin: 0.48,
          frontShoulder: 1.98,
          frontElbow: 0.22,
          backShoulder: -0.92,
          backElbow: 0.32,
          weaponAngleOffset: 0.24,
          backWeaponAngleOffset: -0.24,
        };
        return lerpAngles(idle, dancerPose, snap);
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

      if (style === 'lightning') {
        // Thunderclap: overhead staff windup -> forceful floor slam calling lightning pillar
        const raisePose: JointAngles = {
          ...idle,
          pelvisY: -94,
          pelvisX: -8,
          torsoAngle: -0.24,
          frontThigh: 0.56,
          frontShin: 0.48,
          backThigh: -0.45,
          backShin: 0.4,
          frontShoulder: 2.95,
          frontElbow: 0.26,
          backShoulder: 2.68,
          backElbow: 0.42,
          weaponAngleOffset: -0.45,
        };
        const slamPose: JointAngles = {
          ...idle,
          pelvisY: -54,
          pelvisX: 24,
          torsoAngle: 0.68,
          frontThigh: 1.02,
          frontShin: 1.38,
          backThigh: -0.82,
          backShin: 0.46,
          frontShoulder: 0.72,
          frontElbow: 0.1,
          backShoulder: 0.56,
          backElbow: 0.22,
          weaponAngleOffset: 0.48,
        };
        if (actionTime < windup) return lerpAngles(idle, raisePose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(raisePose, slamPose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(slamPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'ice') {
        // Absolute Zero: crossed Twin Sai coil -> wide sweeping floor ice wave
        const crossPose: JointAngles = {
          ...idle,
          pelvisY: -60,
          pelvisX: -10,
          torsoAngle: 0.34,
          frontShoulder: 0.38,
          frontElbow: 1.66,
          backShoulder: -0.08,
          backElbow: 1.72,
          weaponAngleOffset: -0.65,
          backWeaponAngleOffset: 0.65,
        };
        const sweepPose: JointAngles = {
          ...idle,
          pelvisY: -64,
          pelvisX: 24,
          torsoAngle: 0.5,
          frontThigh: 0.9,
          frontShin: 0.94,
          backThigh: -0.88,
          backShin: 0.26,
          frontShoulder: 1.54,
          frontElbow: 0.08,
          backShoulder: -0.92,
          backElbow: 0.22,
          weaponAngleOffset: 0.16,
          backWeaponAngleOffset: -0.18,
        };
        if (actionTime < windup) return lerpAngles(idle, crossPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(crossPose, sweepPose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(sweepPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'light') {
        // Radiant Nova: whirling nunchaku sun-ring -> double-palm solar beam blast
        const gatherPose: JointAngles = {
          ...idle,
          pelvisY: -66,
          pelvisX: -12,
          torsoAngle: -0.12,
          frontShoulder: 2.38,
          frontElbow: 0.34,
          backShoulder: 0.45,
          backElbow: 1.38,
          weaponAngleOffset: elapsed * 24,
        };
        const blastPose: JointAngles = {
          ...idle,
          pelvisY: -66,
          pelvisX: 24,
          torsoAngle: 0.46,
          frontThigh: 0.88,
          frontShin: 0.9,
          backThigh: -0.84,
          backShin: 0.24,
          frontShoulder: 1.62,
          frontElbow: 0.06,
          backShoulder: 1.54,
          backElbow: 0.08,
          weaponAngleOffset: 0.22,
        };
        if (actionTime < windup) return lerpAngles(idle, gatherPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(gatherPose, blastPose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(blastPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'wood') {
        // Wrath of the Ancient Grove: overhead staff coil -> explosive root-eruption slam
        const coilPose: JointAngles = {
          ...idle,
          pelvisY: -88,
          pelvisX: -12,
          torsoAngle: -0.22,
          frontShoulder: 2.75,
          frontElbow: 0.38,
          backShoulder: 2.25,
          backElbow: 0.62,
          weaponAngleOffset: elapsed * 18,
        };
        const slamPose: JointAngles = {
          ...idle,
          pelvisY: -56,
          pelvisX: 24,
          torsoAngle: 0.66,
          frontThigh: 1.0,
          frontShin: 1.24,
          backThigh: -0.84,
          backShin: 0.38,
          frontShoulder: 0.86,
          frontElbow: 0.1,
          backShoulder: -0.45,
          backElbow: 0.56,
          weaponAngleOffset: 0.48,
        };
        if (actionTime < windup) return lerpAngles(idle, coilPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(coilPose, slamPose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(slamPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'metal') {
        // Thousand-Fold Blade Storm: crossed hook-sword draw -> lightning-fast multi-slash lunge
        const windPose: JointAngles = {
          ...idle,
          pelvisY: -58,
          pelvisX: -12,
          torsoAngle: 0.46,
          frontShoulder: 0.36,
          frontElbow: 1.56,
          backShoulder: -0.14,
          backElbow: 1.62,
          weaponAngleOffset: -0.68,
          backWeaponAngleOffset: 0.68,
        };
        const dashSlashPose: JointAngles = {
          ...idle,
          pelvisY: -66,
          pelvisX: 28,
          torsoAngle: 0.64,
          frontThigh: 0.94,
          frontShin: 0.86,
          backThigh: -0.94,
          backShin: 0.24,
          frontShoulder: 1.64,
          frontElbow: 0.06,
          backShoulder: 1.72,
          backElbow: 0.08,
          weaponAngleOffset: 0.22,
          backWeaponAngleOffset: -0.22,
        };
        if (actionTime < windup) return lerpAngles(idle, windPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(windPose, dashSlashPose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(dashSlashPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'magma') {
        // Cataclysmic Magma Fissure: towering double-axe raise -> seismic molten ground rupture
        const raisePose: JointAngles = {
          ...idle,
          pelvisY: -94,
          pelvisX: -10,
          torsoAngle: -0.28,
          frontThigh: 0.5,
          frontShin: 0.45,
          backThigh: -0.45,
          backShin: 0.4,
          frontShoulder: 2.98,
          frontElbow: 0.28,
          backShoulder: 2.8,
          backElbow: 0.36,
          weaponAngleOffset: -0.48,
          backWeaponAngleOffset: 0.48,
        };
        const slamPose: JointAngles = {
          ...idle,
          pelvisY: -52,
          pelvisX: 24,
          torsoAngle: 0.74,
          frontThigh: 1.06,
          frontShin: 1.44,
          backThigh: -0.82,
          backShin: 0.52,
          frontShoulder: 0.62,
          frontElbow: 0.1,
          backShoulder: 0.54,
          backElbow: 0.14,
          weaponAngleOffset: 0.62,
          backWeaponAngleOffset: -0.58,
        };
        if (actionTime < windup) return lerpAngles(idle, raisePose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(raisePose, slamPose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(slamPose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
      }

      if (style === 'venom') {
        // Eclipse Viper Dance: coiled low sprint -> airborne twin-fan whirlwind slice
        const gatherPose: JointAngles = {
          ...idle,
          pelvisY: -54,
          pelvisX: -8,
          torsoAngle: 0.52,
          frontShoulder: 0.34,
          frontElbow: 1.44,
          backShoulder: 0.34,
          backElbow: 1.44,
          weaponAngleOffset: -0.62,
          backWeaponAngleOffset: 0.62,
        };
        const dancePose: JointAngles = {
          ...idle,
          pelvisY: -86,
          pelvisX: 22,
          torsoAngle: 0.24,
          frontShoulder: 2.28,
          frontElbow: 0.12,
          backShoulder: -1.12,
          backElbow: 0.18,
          weaponAngleOffset: 0.28,
          backWeaponAngleOffset: -0.28,
        };
        if (actionTime < windup) return lerpAngles(idle, gatherPose, easeOutCubic(actionTime / windup));
        if (actionTime < windup + active)
          return lerpAngles(gatherPose, dancePose, easeOutCubic((actionTime - windup) / active));
        return lerpAngles(dancePose, idle, easeInOutQuad((actionTime - windup - active) / recovery));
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
        pelvisY: -16,
        pelvisX: -24,
        torsoAngle: -1.46,
        headTilt: -0.08,
        frontThigh: 1.48,
        frontShin: 0.22,
        backThigh: 1.38,
        backShin: 0.3,
        frontShoulder: -2.02,
        frontElbow: 0.28,
        backShoulder: -2.18,
        backElbow: 0.22,
        weaponAngleOffset: -0.18,
      };
      return lerpAngles(idle, fallen, t);
    }

    case 'victory': {
      const breathe = Math.sin(elapsed * 2.4) * 0.018;

      if (style === 'fire') {
        // Kazan: Cleanly flicks & sheathes katana into hip scabbard
        const drawn: JointAngles = {
          ...idle,
          pelvisY: -83,
          torsoAngle: -0.05,
          frontThigh: 0.36,
          frontShin: 0.28,
          backThigh: -0.36,
          backShin: 0.22,
          frontShoulder: 2.02,
          frontElbow: 0.25,
          backShoulder: -0.42,
          backElbow: 0.92,
          weaponAngleOffset: -0.24,
        };
        const sheathed: JointAngles = {
          ...idle,
          pelvisY: -83,
          torsoAngle: -0.03 + breathe,
          headTilt: 0.08,
          frontThigh: 0.34,
          frontShin: 0.26,
          backThigh: -0.34,
          backShin: 0.2,
          frontShoulder: 0.56,
          frontElbow: 1.24,
          backShoulder: -0.44,
          backElbow: 0.98,
          weaponAngleOffset: -2.92,
        };
        if (actionTime < 0.28) {
          return lerpAngles(idle, drawn, easeOutCubic(actionTime / 0.28));
        }
        const tSheathe = easeOutCubic((actionTime - 0.28) / 0.34);
        return lerpAngles(drawn, sheathed, tSheathe);
      }

      if (style === 'earth') {
        // Tetsu: Raises warhammer slightly and plants head firmly into floor with both hands atop handle
        const lift: JointAngles = {
          ...idle,
          pelvisY: -84,
          torsoAngle: -0.08,
          frontThigh: 0.42,
          frontShin: 0.32,
          backThigh: -0.42,
          backShin: 0.28,
          frontShoulder: 1.92,
          frontElbow: -0.15,
          backShoulder: 1.98,
          backElbow: 0.08,
          weaponAngleOffset: -0.65,
        };
        const planted: JointAngles = {
          ...idle,
          pelvisY: -80,
          torsoAngle: 0.12 + breathe * 0.6,
          headTilt: 0.04,
          frontThigh: 0.44,
          frontShin: 0.36,
          backThigh: -0.44,
          backShin: 0.32,
          frontShoulder: 1.32,
          frontElbow: -0.24,
          backShoulder: 1.54,
          backElbow: 0.02,
          weaponAngleOffset: -1.002,
        };
        if (actionTime < 0.18) {
          return lerpAngles(idle, lift, easeOutCubic(actionTime / 0.18));
        }
        const tPlant = easeOutCubic((actionTime - 0.18) / 0.2);
        return lerpAngles(lift, planted, tPlant);
      }

      if (style === 'water') {
        // Kaito: Smooth behind-back spear twirl before planting shaft upright
        const spinT = Math.min(1, actionTime / 0.58);
        const settled: JointAngles = {
          ...idle,
          pelvisY: -83,
          torsoAngle: -0.04 + breathe,
          headTilt: -0.03,
          frontThigh: 0.38,
          frontShin: 0.28,
          backThigh: -0.38,
          backShin: 0.24,
          frontShoulder: 0.88,
          frontElbow: 0.56,
          backShoulder: -0.32,
          backElbow: 0.85,
          weaponAngleOffset: 1.72,
        };
        if (spinT < 1) {
          const midSpin: JointAngles = {
            ...settled,
            frontShoulder: -0.55 + Math.sin(spinT * Math.PI) * 1.4,
            frontElbow: 0.35,
            weaponAngleOffset: 1.72 - (1 - spinT) * Math.PI * 2,
          };
          return lerpAngles(idle, midSpin, Math.min(1, spinT * 1.6));
        }
        return settled;
      }

      if (style === 'wind') {
        // Hayate: Crosses dual daggers in reverse grip in a low assassin stance
        const t = easeOutCubic(actionTime / 0.36);
        const lowCross: JointAngles = {
          ...idle,
          pelvisY: -60,
          torsoAngle: 0.24 + breathe,
          headTilt: -0.1,
          frontThigh: 0.74,
          frontShin: 0.94,
          backThigh: -0.62,
          backShin: 0.72,
          frontShoulder: 0.78,
          frontElbow: 1.18,
          backShoulder: -0.45,
          backElbow: 1.45,
          weaponAngleOffset: Math.PI - 0.28,
          backWeaponAngleOffset: Math.PI + 0.28,
        };
        return lerpAngles(idle, lowCross, t);
      }

      if (style === 'lightning') {
        // Raiden: Twirls Bo Staff overhead and rests it across shoulders
        const spinDur = 0.56;
        const rested: JointAngles = {
          ...idle,
          pelvisY: -83,
          torsoAngle: -0.04 + breathe,
          headTilt: 0.05,
          frontThigh: 0.38,
          frontShin: 0.28,
          backThigh: -0.38,
          backShin: 0.22,
          frontShoulder: 2.16,
          frontElbow: 1.08,
          backShoulder: -0.36,
          backElbow: 0.98,
          weaponAngleOffset: -4.64,
        };
        if (actionTime < spinDur) {
          const p = actionTime / spinDur;
          const overhead: JointAngles = {
            ...rested,
            frontShoulder: 2.65 - p * 0.49,
            frontElbow: 0.32 + p * 0.76,
            weaponAngleOffset: -4.64 - (1 - p) * Math.PI * 4,
          };
          return lerpAngles(idle, overhead, Math.min(1, p * 2.2));
        }
        return rested;
      }

      if (style === 'ice') {
        // Yuki: Spins both sai inward into a composed shinobi guard pose
        const spinDur = 0.48;
        const guard: JointAngles = {
          ...idle,
          pelvisY: -82,
          torsoAngle: 0.04 + breathe,
          headTilt: -0.03,
          frontThigh: 0.4,
          frontShin: 0.32,
          backThigh: -0.4,
          backShin: 0.28,
          frontShoulder: 1.18,
          frontElbow: 0.88,
          backShoulder: 0.36,
          backElbow: 1.44,
          weaponAngleOffset: -0.32,
          backWeaponAngleOffset: 0.34,
        };
        if (actionTime < spinDur) {
          const p = actionTime / spinDur;
          const spinPose: JointAngles = {
            ...guard,
            weaponAngleOffset: -0.32 + (1 - p) * Math.PI * 2,
            backWeaponAngleOffset: 0.34 - (1 - p) * Math.PI * 2,
          };
          return lerpAngles(idle, spinPose, Math.min(1, p * 2));
        }
        return guard;
      }

      if (style === 'light') {
        // Sora: Tucks nunchaku cleanly under one arm and performs a respectful temple bow
        const tucked: JointAngles = {
          ...idle,
          pelvisY: -83,
          torsoAngle: 0.02,
          headTilt: 0.02,
          frontThigh: 0.34,
          frontShin: 0.26,
          backThigh: -0.34,
          backShin: 0.22,
          frontShoulder: 0.18,
          frontElbow: 1.56,
          backShoulder: 0.65,
          backElbow: 1.65,
          weaponAngleOffset: 1.35,
        };
        const bowed: JointAngles = {
          ...tucked,
          pelvisY: -81,
          torsoAngle: 0.42 + breathe * 0.5,
          headTilt: 0.18,
          frontShoulder: 0.24,
          frontElbow: 1.58,
          backShoulder: 0.72,
          backElbow: 1.72,
          weaponAngleOffset: 1.38,
        };
        if (actionTime < 0.3) {
          return lerpAngles(idle, tucked, easeOutCubic(actionTime / 0.3));
        }
        return lerpAngles(tucked, bowed, easeOutCubic((actionTime - 0.3) / 0.44));
      }

      if (style === 'wood') {
        // Ren: Plants three-section staff upright beside him with serene verdant monk poise
        const plant: JointAngles = {
          ...idle,
          pelvisY: -84,
          torsoAngle: -0.02 + breathe,
          headTilt: -0.04,
          frontThigh: 0.32,
          frontShin: 0.24,
          backThigh: -0.32,
          backShin: 0.2,
          frontShoulder: 1.18,
          frontElbow: 0.24,
          backShoulder: -0.28,
          backElbow: 0.98,
          weaponAngleOffset: -1.32,
        };
        return lerpAngles(idle, plant, easeOutCubic(actionTime / 0.44));
      }

      if (style === 'metal') {
        // Jin: Sheathes twin hook swords crossed across shoulders in disciplined samurai stance
        const salute: JointAngles = {
          ...idle,
          pelvisY: -83,
          torsoAngle: 0.04 + breathe,
          headTilt: -0.05,
          frontThigh: 0.36,
          frontShin: 0.28,
          backThigh: -0.36,
          backShin: 0.24,
          frontShoulder: 0.88,
          frontElbow: 1.38,
          backShoulder: -0.36,
          backElbow: 1.46,
          weaponAngleOffset: -0.45,
          backWeaponAngleOffset: 0.55,
        };
        return lerpAngles(idle, salute, easeOutCubic(actionTime / 0.42));
      }

      if (style === 'magma') {
        // Goro: Crosses twin magma axes aloft in a volcanic triumph roar
        const roar: JointAngles = {
          ...idle,
          pelvisY: -85,
          torsoAngle: -0.14 + breathe,
          headTilt: 0.14,
          frontThigh: 0.46,
          frontShin: 0.38,
          backThigh: -0.46,
          backShin: 0.34,
          frontShoulder: 2.38,
          frontElbow: 0.48,
          backShoulder: 1.98,
          backElbow: 0.62,
          weaponAngleOffset: -0.42,
          backWeaponAngleOffset: 0.42,
        };
        return lerpAngles(idle, roar, easeOutCubic(actionTime / 0.46));
      }

      if (style === 'venom') {
        // Mei: Folds one fan gracefully at chin height while extending the off-hand fan outward
        const fanPose: JointAngles = {
          ...idle,
          pelvisY: -83,
          torsoAngle: 0.06 + breathe,
          headTilt: -0.06,
          frontThigh: 0.34,
          frontShin: 0.28,
          backThigh: -0.34,
          backShin: 0.22,
          frontShoulder: 0.72,
          frontElbow: 1.72,
          backShoulder: -0.96,
          backElbow: 0.28,
          weaponAngleOffset: -0.46,
          backWeaponAngleOffset: -0.18,
        };
        return lerpAngles(idle, fanPose, easeOutCubic(actionTime / 0.4));
      }

      // Kage (Void): Floats slightly above arena floor with Shadow Blade lowered
      const hoverY = -102 + Math.sin(elapsed * 2.5) * 5;
      const tVoid = easeOutCubic(actionTime / 0.52);
      const voidPose: JointAngles = {
        ...idle,
        pelvisY: hoverY,
        torsoAngle: -0.06 + breathe * 0.6,
        headTilt: 0.08,
        frontThigh: 0.22,
        frontShin: 0.34,
        backThigh: -0.22,
        backShin: 0.28,
        frontShoulder: 0.26,
        frontElbow: 0.24,
        backShoulder: -0.32,
        backElbow: 0.44,
        weaponAngleOffset: 0.18,
      };
      return lerpAngles(idle, voidPose, tVoid);
    }

    case 'intro': {
      const dur = Math.max(0.4, actionDuration || 1.8);
      const p = clamp01(actionTime / dur);

      if (style === 'fire') {
        // Kazan: Steps calmly forward out of rising embers, draws katana from scabbard, drops into low guard
        const sheathedStart: JointAngles = {
          ...idle,
          pelvisX: -72,
          pelvisY: -83,
          torsoAngle: 0.04,
          headTilt: 0.08,
          frontThigh: -0.22,
          frontShin: 0.18,
          backThigh: 0.24,
          backShin: 0.16,
          frontShoulder: 0.52,
          frontElbow: 1.24,
          backShoulder: -0.44,
          backElbow: 1.0,
          weaponAngleOffset: -2.92,
        };
        const sheathedStep: JointAngles = {
          ...sheathedStart,
          pelvisX: 0,
          pelvisY: -81,
          torsoAngle: 0.08,
          headTilt: 0.02,
          frontThigh: 0.36,
          frontShin: 0.34,
          backThigh: -0.38,
          backShin: 0.26,
        };
        const drawnSlash: JointAngles = {
          ...idle,
          pelvisX: 6,
          pelvisY: -74,
          torsoAngle: 0.2,
          headTilt: -0.06,
          frontThigh: 0.52,
          frontShin: 0.56,
          backThigh: -0.54,
          backShin: 0.36,
          frontShoulder: 2.12,
          frontElbow: 0.18,
          backShoulder: -0.36,
          backElbow: 0.88,
          weaponAngleOffset: -0.22,
        };
        if (p < 0.36) {
          const stepT = easeInOutQuad(p / 0.36);
          const stride = Math.sin(stepT * Math.PI * 2);
          const walking = lerpAngles(sheathedStart, sheathedStep, stepT);
          return {
            ...walking,
            frontThigh: walking.frontThigh + stride * 0.24,
            backThigh: walking.backThigh - stride * 0.24,
            frontShin: Math.max(0.1, walking.frontShin + Math.abs(stride) * 0.18),
          };
        }
        if (p < 0.68) {
          return lerpAngles(
            sheathedStep,
            drawnSlash,
            easeOutCubic((p - 0.36) / 0.32),
          );
        }
        return lerpAngles(drawnSlash, idle, easeOutCubic((p - 0.68) / 0.32));
      }

      if (style === 'earth') {
        // Tetsu: Drops heavily from above with warhammer on shoulder, absorbs landing thud, lifts into two-handed ready stance
        const airborne: JointAngles = {
          ...idle,
          pelvisX: -8,
          pelvisY: -330,
          torsoAngle: 0.16,
          headTilt: 0.12,
          frontThigh: 0.68,
          frontShin: 0.84,
          backThigh: -0.35,
          backShin: 0.62,
          frontShoulder: 2.28,
          frontElbow: 1.15,
          backShoulder: -0.42,
          backElbow: 0.55,
          weaponAngleOffset: -2.18,
        };
        const impactCrouch: JointAngles = {
          ...idle,
          pelvisX: 0,
          pelvisY: -50,
          torsoAngle: 0.42,
          headTilt: -0.14,
          frontThigh: 0.92,
          frontShin: 1.08,
          backThigh: -0.82,
          backShin: 0.92,
          frontShoulder: 2.12,
          frontElbow: 1.18,
          backShoulder: 0.32,
          backElbow: 0.85,
          weaponAngleOffset: -2.05,
        };
        const shoulderLift: JointAngles = {
          ...idle,
          pelvisX: -2,
          pelvisY: -80,
          torsoAngle: 0.1,
          headTilt: -0.04,
          frontThigh: 0.46,
          frontShin: 0.48,
          backThigh: -0.48,
          backShin: 0.34,
          frontShoulder: 1.72,
          frontElbow: 0.46,
          backShoulder: 1.32,
          backElbow: 0.58,
          weaponAngleOffset: -1.52,
        };
        if (p < 0.27) {
          const dropT = p / 0.27;
          const accel = dropT * dropT * dropT;
          return lerpAngles(airborne, impactCrouch, accel);
        }
        if (p < 0.43) {
          const rebound = Math.sin(((p - 0.27) / 0.16) * Math.PI) * 5;
          return {
            ...impactCrouch,
            pelvisY: impactCrouch.pelvisY + rebound,
          };
        }
        if (p < 0.74) {
          return lerpAngles(
            impactCrouch,
            shoulderLift,
            easeInOutQuad((p - 0.43) / 0.31),
          );
        }
        return lerpAngles(shoulderLift, idle, easeOutCubic((p - 0.74) / 0.26));
      }

      if (style === 'water') {
        // Kaito: Emerges from rising swirl of water droplets, spins chained spear in figure-8 arc, snaps spearpoint forward
        const emergeLow: JointAngles = {
          ...idle,
          pelvisX: -14,
          pelvisY: -46,
          torsoAngle: 0.28,
          headTilt: 0.1,
          frontThigh: 0.84,
          frontShin: 0.98,
          backThigh: -0.78,
          backShin: 0.84,
          frontShoulder: 0.28,
          frontElbow: 1.12,
          backShoulder: -0.42,
          backElbow: 0.92,
          weaponAngleOffset: -0.9,
        };
        const snapThrust: JointAngles = {
          ...idle,
          pelvisX: 8,
          pelvisY: -76,
          torsoAngle: 0.22,
          headTilt: -0.08,
          frontThigh: 0.56,
          frontShin: 0.58,
          backThigh: -0.58,
          backShin: 0.38,
          frontShoulder: 1.48,
          frontElbow: 0.16,
          backShoulder: -0.35,
          backElbow: 0.84,
          weaponAngleOffset: -0.14,
        };
        if (p < 0.26) {
          return lerpAngles(emergeLow, idle, easeOutCubic(p / 0.26));
        }
        if (p < 0.72) {
          const sp = (p - 0.26) / 0.46;
          const fig8X = Math.sin(sp * Math.PI * 2);
          const fig8Y = Math.sin(sp * Math.PI * 4) * 0.5;
          return {
            ...idle,
            pelvisY: -79 + fig8Y * 5,
            torsoAngle: 0.14 + fig8X * 0.08,
            frontShoulder: 1.05 + fig8X * 0.82,
            frontElbow: 0.48 + Math.abs(fig8Y) * 0.5,
            backShoulder: -0.28 - fig8X * 0.25,
            backElbow: 0.76,
            weaponAngleOffset: idle.weaponAngleOffset - sp * Math.PI * 4,
          };
        }
        if (p < 0.86) {
          return lerpAngles(
            idle,
            snapThrust,
            easeOutCubic((p - 0.72) / 0.14),
          );
        }
        return lerpAngles(snapThrust, idle, easeOutCubic((p - 0.86) / 0.14));
      }

      if (style === 'wind') {
        // Hayate: Materializes out of horizontal gust of wind leaves in low crouch, flicks both daggers outward into reverse grip
        const gustSlide: JointAngles = {
          ...idle,
          pelvisX: -96,
          pelvisY: -52,
          torsoAngle: 0.38,
          headTilt: -0.16,
          frontThigh: 0.88,
          frontShin: 1.06,
          backThigh: -0.78,
          backShin: 0.86,
          frontShoulder: 0.56,
          frontElbow: 1.28,
          backShoulder: -0.36,
          backElbow: 1.38,
          weaponAngleOffset: 0.22,
          backWeaponAngleOffset: -0.22,
        };
        const lowCrouch: JointAngles = {
          ...gustSlide,
          pelvisX: 0,
          pelvisY: -55,
          torsoAngle: 0.3,
        };
        const flickOut: JointAngles = {
          ...lowCrouch,
          pelvisY: -64,
          torsoAngle: 0.22,
          frontShoulder: 1.46,
          frontElbow: 0.34,
          backShoulder: -0.92,
          backElbow: 0.42,
          weaponAngleOffset: Math.PI - 0.22,
          backWeaponAngleOffset: -(Math.PI - 0.22),
        };
        if (p < 0.34) {
          return lerpAngles(gustSlide, lowCrouch, easeOutCubic(p / 0.34));
        }
        if (p < 0.66) {
          const ft = easeOutCubic((p - 0.34) / 0.32);
          return lerpAngles(lowCrouch, flickOut, ft);
        }
        return lerpAngles(flickOut, idle, easeOutCubic((p - 0.66) / 0.34));
      }

      if (style === 'lightning') {
        // Raiden: Appears in vertical lightning flash, rapidly twirls Bo Staff overhead, plants one end onto floor with static sparks
        const flashDrop: JointAngles = {
          ...idle,
          pelvisY: -120,
          torsoAngle: -0.06,
          headTilt: 0.08,
          frontThigh: 0.28,
          frontShin: 0.42,
          backThigh: -0.26,
          backShin: 0.38,
          frontShoulder: 2.52,
          frontElbow: 0.26,
          backShoulder: -0.45,
          backElbow: 0.68,
          weaponAngleOffset: -1.4,
        };
        const planted: JointAngles = {
          ...idle,
          pelvisY: -80,
          torsoAngle: 0.06,
          headTilt: -0.04,
          frontThigh: 0.42,
          frontShin: 0.38,
          backThigh: -0.42,
          backShin: 0.3,
          frontShoulder: 1.24,
          frontElbow: 0.22,
          backShoulder: -0.34,
          backElbow: 0.88,
          weaponAngleOffset: -1.36,
        };
        if (p < 0.2) {
          return lerpAngles(
            flashDrop,
            {...flashDrop, pelvisY: -82, frontThigh: 0.42, backThigh: -0.42},
            easeOutCubic(p / 0.2),
          );
        }
        if (p < 0.65) {
          const sp = (p - 0.2) / 0.45;
          return {
            ...idle,
            pelvisY: -82,
            torsoAngle: -0.04 + Math.sin(sp * Math.PI * 3) * 0.04,
            frontShoulder: 2.58 - sp * 0.32,
            frontElbow: 0.28 + Math.sin(sp * Math.PI) * 0.24,
            backShoulder: -0.38,
            backElbow: 0.92,
            weaponAngleOffset: -1.36 - sp * Math.PI * 6,
          };
        }
        if (p < 0.82) {
          return lerpAngles(
            {
              ...idle,
              frontShoulder: 2.26,
              frontElbow: 0.3,
              weaponAngleOffset: -1.36,
            },
            planted,
            easeOutCubic((p - 0.65) / 0.17),
          );
        }
        return lerpAngles(planted, idle, easeOutCubic((p - 0.82) / 0.18));
      }

      if (style === 'ice') {
        // Yuki: Glides smoothly inward across frost crystals, spins both sai inward into composed low-center shinobi guard
        const glideStart: JointAngles = {
          ...idle,
          pelvisX: -108,
          pelvisY: -80,
          torsoAngle: 0.14,
          headTilt: -0.04,
          frontThigh: 0.56,
          frontShin: 0.58,
          backThigh: -0.64,
          backShin: 0.44,
          frontShoulder: 0.62,
          frontElbow: 0.78,
          backShoulder: -0.58,
          backElbow: 0.52,
          weaponAngleOffset: -0.25,
          backWeaponAngleOffset: 0.25,
        };
        const glideEnd: JointAngles = {
          ...glideStart,
          pelvisX: 0,
          pelvisY: -81,
          torsoAngle: 0.06,
          frontThigh: 0.42,
          frontShin: 0.36,
          backThigh: -0.42,
          backShin: 0.3,
          frontShoulder: 1.18,
          frontElbow: 0.88,
          backShoulder: 0.34,
          backElbow: 1.38,
        };
        if (p < 0.44) {
          return lerpAngles(glideStart, glideEnd, easeOutCubic(p / 0.44));
        }
        if (p < 0.76) {
          const sp = (p - 0.44) / 0.32;
          return {
            ...glideEnd,
            pelvisY: -81 + sp * 4,
            weaponAngleOffset: -0.25 + sp * Math.PI * 2,
            backWeaponAngleOffset: 0.25 - sp * Math.PI * 2,
          };
        }
        return lerpAngles(glideEnd, idle, easeOutCubic((p - 0.76) / 0.24));
      }

      if (style === 'light') {
        // Sora: Steps forward inside warm golden light shaft, performs crisp temple martial-arts bow, snaps nunchaku into rhythmic guard
        const stepStart: JointAngles = {
          ...idle,
          pelvisX: -58,
          pelvisY: -84,
          torsoAngle: 0.0,
          headTilt: 0.02,
          frontThigh: -0.18,
          frontShin: 0.16,
          backThigh: 0.2,
          backShin: 0.14,
          frontShoulder: 0.18,
          frontElbow: 1.56,
          backShoulder: 0.65,
          backElbow: 1.65,
          weaponAngleOffset: 1.35,
        };
        const upright: JointAngles = {
          ...stepStart,
          pelvisX: 0,
          pelvisY: -83,
          frontThigh: 0.3,
          frontShin: 0.24,
          backThigh: -0.3,
          backShin: 0.2,
        };
        const bowPose: JointAngles = {
          ...upright,
          pelvisY: -80,
          torsoAngle: 0.44,
          headTilt: 0.2,
          frontShoulder: 0.26,
          frontElbow: 1.58,
          backShoulder: 0.72,
          backElbow: 1.72,
          weaponAngleOffset: 1.38,
        };
        const snapOut: JointAngles = {
          ...idle,
          pelvisY: -78,
          torsoAngle: 0.12,
          frontShoulder: 1.78,
          frontElbow: 0.24,
          backShoulder: -0.28,
          backElbow: 0.94,
          weaponAngleOffset: -0.45,
        };
        if (p < 0.28) {
          const st = easeInOutQuad(p / 0.28);
          const stride = Math.sin(st * Math.PI * 2) * 0.2;
          const walking = lerpAngles(stepStart, upright, st);
          return {
            ...walking,
            frontThigh: walking.frontThigh + stride,
            backThigh: walking.backThigh - stride,
          };
        }
        if (p < 0.46) {
          return lerpAngles(upright, bowPose, easeOutCubic((p - 0.28) / 0.18));
        }
        if (p < 0.58) {
          return bowPose;
        }
        if (p < 0.8) {
          const sn = easeOutCubic((p - 0.58) / 0.22);
          return lerpAngles(bowPose, snapOut, sn);
        }
        return lerpAngles(snapOut, idle, easeOutCubic((p - 0.8) / 0.2));
      }

      if (style === 'wood') {
        // Ren: Steps calmly forward, twirls three-section staff across shoulders, drops into verdant guard
        const startPose: JointAngles = {
          ...idle,
          pelvisX: -54,
          pelvisY: -84,
          torsoAngle: 0.04,
          frontThigh: -0.2,
          backThigh: 0.2,
          frontShoulder: 0.62,
          frontElbow: 1.12,
          weaponAngleOffset: -0.8,
        };
        const whipSpin: JointAngles = {
          ...idle,
          pelvisX: 0,
          pelvisY: -80,
          frontShoulder: 1.62,
          frontElbow: 0.28,
          weaponAngleOffset: p * Math.PI * 4,
        };
        if (p < 0.32) return lerpAngles(startPose, idle, easeOutCubic(p / 0.32));
        if (p < 0.72) return lerpAngles(idle, whipSpin, Math.sin(((p - 0.32) / 0.4) * Math.PI));
        return lerpAngles(whipSpin, idle, easeOutCubic((p - 0.72) / 0.28));
      }

      if (style === 'metal') {
        // Jin: Steps forward out of sparks, locks twin hook swords outward, snaps into samurai guard
        const stepPose: JointAngles = {
          ...idle,
          pelvisX: -62,
          pelvisY: -84,
          frontShoulder: 0.4,
          frontElbow: 1.24,
          backShoulder: -0.35,
          backElbow: 1.18,
          weaponAngleOffset: -0.7,
          backWeaponAngleOffset: 0.7,
        };
        const flarePose: JointAngles = {
          ...idle,
          pelvisX: 4,
          pelvisY: -78,
          frontShoulder: 1.56,
          frontElbow: 0.22,
          backShoulder: -0.92,
          backElbow: 0.28,
          weaponAngleOffset: 0.16,
          backWeaponAngleOffset: -0.16,
        };
        if (p < 0.38) return lerpAngles(stepPose, idle, easeOutCubic(p / 0.38));
        if (p < 0.72) return lerpAngles(idle, flarePose, easeOutCubic((p - 0.38) / 0.34));
        return lerpAngles(flarePose, idle, easeOutCubic((p - 0.72) / 0.28));
      }

      if (style === 'magma') {
        // Goro: Drops heavily with twin magma axes, slams earth, rises into volcanic stance
        const airPose: JointAngles = {
          ...idle,
          pelvisY: -260,
          frontShoulder: 2.35,
          frontElbow: 0.55,
          backShoulder: 2.15,
          backElbow: 0.6,
        };
        const impactPose: JointAngles = {
          ...idle,
          pelvisY: -54,
          torsoAngle: 0.48,
          frontThigh: 0.96,
          frontShin: 1.15,
          frontShoulder: 0.84,
          frontElbow: 0.24,
          backShoulder: 0.76,
          backElbow: 0.26,
          weaponAngleOffset: 0.52,
          backWeaponAngleOffset: -0.48,
        };
        if (p < 0.3) return lerpAngles(airPose, impactPose, easeInOutQuad(p / 0.3));
        if (p < 0.58) return impactPose;
        return lerpAngles(impactPose, idle, easeOutCubic((p - 0.58) / 0.42));
      }

      if (style === 'venom') {
        // Mei: Emerges smoothly from toxic violet mist, unfolds twin razor fans in dancer flourish
        const crouchSlide: JointAngles = {
          ...idle,
          pelvisX: -84,
          pelvisY: -58,
          torsoAngle: 0.32,
          frontShoulder: 0.52,
          frontElbow: 1.28,
          backShoulder: -0.32,
          backElbow: 1.32,
        };
        const flourish: JointAngles = {
          ...idle,
          pelvisY: -78,
          frontShoulder: 1.88,
          frontElbow: 0.22,
          backShoulder: -0.96,
          backElbow: 0.24,
          weaponAngleOffset: 0.22,
          backWeaponAngleOffset: -0.22,
        };
        if (p < 0.38) return lerpAngles(crouchSlide, idle, easeOutCubic(p / 0.38));
        if (p < 0.74) return lerpAngles(idle, flourish, easeOutCubic((p - 0.38) / 0.36));
        return lerpAngles(flourish, idle, easeOutCubic((p - 0.74) / 0.26));
      }

      // Kage (Void): Descends silently from dark-violet eclipse rift above floor, lands smoothly as tattered scarf settles & eyes flare
      const riftTop: JointAngles = {
        ...idle,
        pelvisX: 0,
        pelvisY: -225,
        torsoAngle: -0.08,
        headTilt: 0.18,
        frontThigh: 0.18,
        frontShin: 0.36,
        backThigh: -0.18,
        backShin: 0.32,
        frontShoulder: 0.22,
        frontElbow: 0.22,
        backShoulder: -0.28,
        backElbow: 0.36,
        weaponAngleOffset: 0.2,
      };
      const landedLow: JointAngles = {
        ...idle,
        pelvisX: 0,
        pelvisY: -69,
        torsoAngle: 0.18,
        headTilt: 0.16,
        frontThigh: 0.58,
        frontShin: 0.68,
        backThigh: -0.58,
        backShin: 0.54,
        frontShoulder: 0.34,
        frontElbow: 0.42,
        backShoulder: -0.34,
        backElbow: 0.52,
        weaponAngleOffset: 0.12,
      };
      const flareStance: JointAngles = {
        ...idle,
        pelvisY: -81,
        torsoAngle: 0.04,
        headTilt: -0.06,
        frontShoulder: 0.72,
        frontElbow: 0.64,
        backShoulder: -0.22,
        backElbow: 0.92,
        weaponAngleOffset: -0.62,
      };
      if (p < 0.52) {
        return lerpAngles(riftTop, landedLow, easeInOutQuad(p / 0.52));
      }
      if (p < 0.78) {
        return lerpAngles(
          landedLow,
          flareStance,
          easeOutCubic((p - 0.52) / 0.26),
        );
      }
      return lerpAngles(flareStance, idle, easeOutCubic((p - 0.78) / 0.22));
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

/**
 * Lightweight 2-bone analytical inverse kinematics for a grounded leg.
 * Keeps the foot firmly pinned to targetFoot while bending the knee naturally
 * forward along `facing` as the pelvis breathes, crouches, or shifts weight.
 */
function solveTwoBoneLegIK(
  hip: Vec2,
  targetFoot: Vec2,
  l1: number,
  l2: number,
  facing: 1 | -1,
  minKneeDeg?: number,
): {knee: Vec2; foot: Vec2} {
  const dx = Number.isFinite(targetFoot.x - hip.x) ? targetFoot.x - hip.x : 0;
  const dy = Number.isFinite(targetFoot.y - hip.y) ? targetFoot.y - hip.y : Math.max(4, l1 + l2);
  const maxReach = Math.max(8, (l1 + l2) * 0.9992);
  const minReach = Math.abs(l1 - l2) + 4;
  const rawDist = Math.hypot(dx, dy);
  const safeRawDist = Number.isFinite(rawDist) && rawDist > 0.001 ? rawDist : 0.001;
  const d = Math.max(minReach, Math.min(maxReach, safeRawDist));

  const foot: Vec2 =
    safeRawDist > maxReach
      ? {
          x: hip.x + (dx / safeRawDist) * maxReach,
          y: hip.y + (dy / safeRawDist) * maxReach,
        }
      : {x: Number.isFinite(targetFoot.x) ? targetFoot.x : hip.x, y: Number.isFinite(targetFoot.y) ? targetFoot.y : hip.y + maxReach};

  const denom = Math.max(0.001, 2 * l1 * d);
  const rawCos = (l1 * l1 + d * d - l2 * l2) / denom;
  const cosA = Number.isFinite(rawCos) ? Math.max(-1, Math.min(1, rawCos)) : 1;
  let sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  let clampedCosA = cosA;

  // Clamp neutral standing knee interior angle (e.g. 171°-176°) so legs stand straight & athletic
  if (minKneeDeg !== undefined) {
    const maxHalfBendRad = ((180 - minKneeDeg) * 0.5 * Math.PI) / 180;
    const maxSin = Math.sin(Math.max(0.01, maxHalfBendRad));
    const minSin = Math.sin((2.0 * Math.PI) / 180); // keep subtle 176° natural knee curve
    if (sinA > maxSin) {
      sinA = maxSin;
      clampedCosA = Math.sqrt(Math.max(0, 1 - sinA * sinA));
    } else if (sinA < minSin) {
      sinA = minSin;
      clampedCosA = Math.sqrt(Math.max(0, 1 - sinA * sinA));
    }
  }

  const ux = dx / safeRawDist;
  const uy = dy / safeRawDist;

  // Knee bends forward in the fighter's facing direction (perpendicular to hip->foot)
  const px = uy * facing;
  const py = -ux * facing;

  const kneeLen = minKneeDeg !== undefined ? d * (l1 / Math.max(0.001, l1 + l2)) : l1;
  const rawKneeX = hip.x + (ux * clampedCosA + px * sinA) * kneeLen;
  const rawKneeY = hip.y + (uy * clampedCosA + py * sinA) * kneeLen;
  const floorCapY = Math.max(targetFoot.y, foot.y);
  const knee: Vec2 = {
    x: Number.isFinite(rawKneeX) ? rawKneeX : hip.x,
    y: Number.isFinite(rawKneeY) ? Math.min(floorCapY, rawKneeY) : hip.y + l1 * 0.5,
  };

  return {knee, foot};
}

const STYLE_STANCE_FEET: Record<ElementStyle, {frontX: number; backX: number}> = {
  fire: {frontX: 28, backX: -26},
  earth: {frontX: 33, backX: -31},
  water: {frontX: 30, backX: -28},
  wind: {frontX: 29, backX: -27},
  lightning: {frontX: 30, backX: -28},
  ice: {frontX: 26, backX: -24},
  light: {frontX: 27, backX: -25},
  void: {frontX: 26, backX: -25},
  wood: {frontX: 29, backX: -27},
  metal: {frontX: 28, backX: -26},
  magma: {frontX: 32, backX: -30},
  venom: {frontX: 28, backX: -26},
};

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
  knockdownPhase: KnockdownPhase = 'none',
  knockdownRollDir: -1 | 1 = 1,
  blendKey?: string,
): WorldPose {
  const rawAngles = getJointAngles(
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
    knockdownPhase,
    knockdownRollDir,
  );

  // Proportionally elevate legacy standing keyframes (~20% taller stature) BEFORE pose cross-blending,
  // while preserving exact pelvis height for crouch, low sweeps, and knockdown/KO.
  const isBaseUprightAction = action === 'idle' || action === 'walk';
  const isLowPosture =
    action === 'crouch' ||
    action === 'dodge' ||
    action === 'knockdown' ||
    action === 'ko' ||
    action === 'wakeup_roll' ||
    action === 'kick_sweep' ||
    action === 'kick_handstand_sweep' ||
    ((action === 'attack_light' || action === 'attack_heavy') &&
      attackVariant === 'down');
  const elevatedAngles: JointAngles =
    isBaseUprightAction
      ? rawAngles
      : {
          ...rawAngles,
          pelvisY:
            action === 'knockdown' || action === 'ko' || action === 'wakeup_roll'
              ? rawAngles.pelvisY
              : isLowPosture
                ? rawAngles.pelvisY * 1.18
                : Math.min(rawAngles.pelvisY, rawAngles.pelvisY * 1.29),
        };

  const a = blendKey
    ? smoothJointAngles(blendKey, elevatedAngles, action, elapsed)
    : elevatedAngles;

  // Distinct visual height/proportion scaling per fighter
  const scale =
    style === 'void'
      ? 1.09
      : style === 'earth'
        ? 1.06
        : style === 'magma'
          ? 1.05
          : style === 'water' || style === 'lightning'
            ? 1.03
            : style === 'wood'
              ? 1.02
              : style === 'wind' || style === 'venom'
                ? 0.97
                : 1.0;

  // Forward center-of-gravity lean on dashes/lunges + coiled martial-arts guard lean in idle
  const dashLean =
    action === 'dodge' ? 0.14 : action === 'dash' ? 0.12 : action === 'idle' ? 0.045 : 0;
  const torsoAngle = a.torsoAngle + dashLean;

  // Hip-and-shoulder counter-rotation during strikes & weapon swings
  const isStrikeAction =
    action.startsWith('attack_') ||
    action.startsWith('kick_') ||
    action === 'skill' ||
    action === 'surge';
  const armDelta = a.frontShoulder - a.backShoulder;
  const shoulderTwist = isStrikeAction
    ? Math.max(-4.5, Math.min(4.5, armDelta * 2.2))
    : Math.sin(elapsed * 2.4) * 0.6;
  const hipTwist = isStrikeAction ? -shoulderTwist * 0.45 : 0;

  const legRatio =
    style === 'water' || style === 'lightning' || style === 'wood' ? 1.03 : 1.0;
  const thighLen = 47 * scale * legRatio;
  const shinLen = 48 * scale * legRatio;
  const totalLegLen = thighLen + shinLen;
  const footFloorY = y - 4;

  // Enforce upright 96%-97% leg-length hip height for all neutral grounded states
  // across all 12 fighters (Idle, Walk, Block, Victory, Fighter Select Cards, and Movelist Preview)
  const isNeutralUprightState =
    action === 'idle' ||
    action === 'walk' ||
    action === 'victory' ||
    action === 'block';
  const subtleBob =
    action === 'idle'
      ? Math.sin(elapsed * 2.8) * 1.1
      : action === 'walk'
        ? Math.abs(Math.sin(elapsed * 7.5)) * 1.4
        : 0;
  const uprightPelvisY = footFloorY - totalLegLen * 0.968 - 4 * scale + subtleBob;

  const pelvis: Vec2 = {
    x: x + a.pelvisX * facing,
    y: isNeutralUprightState
      ? Math.min(y + a.pelvisY * scale, uprightPelvisY)
      : y + a.pelvisY * scale,
  };

  // Harmonious ~20% taller athletic martial-arts proportions
  const torsoLen =
    (style === 'earth' || style === 'magma'
      ? 53
      : style === 'wind' || style === 'venom'
        ? 49
        : 51) * scale;
  const chest: Vec2 = {
    x: pelvis.x + Math.sin(torsoAngle) * torsoLen * facing,
    y: pelvis.y - Math.cos(torsoAngle) * torsoLen,
  };

  const neckLen = (style === 'earth' || style === 'magma' ? 18 : 19) * scale;
  const head: Vec2 = {
    x: chest.x + Math.sin(torsoAngle + a.headTilt) * neckLen * facing,
    y: chest.y - Math.cos(torsoAngle + a.headTilt) * neckLen,
  };

  const hipSpread = (style === 'earth' || style === 'magma' ? 6.5 : 5.2) * scale;
  const frontHip: Vec2 = {
    x: pelvis.x + (hipSpread + hipTwist) * facing,
    y: pelvis.y + 4 * scale,
  };
  const backHip: Vec2 = {
    x: pelvis.x - (hipSpread - hipTwist) * facing,
    y: pelvis.y + 4 * scale,
  };

  let frontKnee = limbEnd(frontHip, a.frontThigh, thighLen, facing);
  let frontFoot = limbEnd(frontKnee, a.frontThigh - a.frontShin, shinLen, facing);
  let backKnee = limbEnd(backHip, a.backThigh, thighLen, facing);
  let backFoot = limbEnd(backKnee, a.backThigh - a.backShin, shinLen, facing);

  // 2-bone analytical leg IK for grounded stances (clamped 171°-176° knees for upright neutral states)
  const useGroundedIK =
    action === 'idle' ||
    action === 'block' ||
    action === 'crouch' ||
    action === 'victory';
  if (useGroundedIK) {
    const stance = STYLE_STANCE_FEET[style];
    const spreadMult =
      action === 'crouch' ? 1.38 : action === 'block' ? 1.08 : 1.0;
    const frontKneeMinDeg =
      action === 'crouch' ? undefined : action === 'block' ? 168 : 171;
    const backKneeMinDeg =
      action === 'crouch' ? undefined : action === 'block' ? 171 : 174;
    // Apply planted IK feet whenever FK feet are near the ground plane (works in arena AND previews)
    if (frontFoot.y > y - 42 && backFoot.y > y - 42) {
      const fTarget: Vec2 = {
        x: x + stance.frontX * spreadMult * scale * facing,
        y: footFloorY,
      };
      const bTarget: Vec2 = {
        x: x + stance.backX * spreadMult * scale * facing,
        y: footFloorY,
      };
      const fIK = solveTwoBoneLegIK(frontHip, fTarget, thighLen, shinLen, facing, frontKneeMinDeg);
      const bIK = solveTwoBoneLegIK(backHip, bTarget, thighLen, shinLen, facing, backKneeMinDeg);
      frontKnee = fIK.knee;
      frontFoot = fIK.foot;
      backKnee = bIK.knee;
      backFoot = bIK.foot;
    }
  } else if (action === 'walk') {
    // Keep stride feet grounded without sinking and knees tall & athletic (170°-176°)
    if (frontFoot.y > footFloorY) {
      const fIK = solveTwoBoneLegIK(
        frontHip,
        {x: frontFoot.x, y: footFloorY},
        thighLen,
        shinLen,
        facing,
        170,
      );
      frontKnee = fIK.knee;
      frontFoot = fIK.foot;
    }
    if (backFoot.y > footFloorY) {
      const bIK = solveTwoBoneLegIK(
        backHip,
        {x: backFoot.x, y: footFloorY},
        thighLen,
        shinLen,
        facing,
        170,
      );
      backKnee = bIK.knee;
      backFoot = bIK.foot;
    }
  }

  const armRatio =
    style === 'earth' || style === 'magma'
      ? 1.04
      : style === 'water' || style === 'lightning' || style === 'wood'
        ? 1.03
        : 1.0;
  const upperArmLen = 33 * scale * armRatio;
  const forearmLen = 30.5 * scale * armRatio;
  const shoulderSpread =
    (style === 'earth' || style === 'magma'
      ? 8.5
      : style === 'void'
        ? 7.5
        : style === 'wind' || style === 'venom'
          ? 5.8
          : 6.8) * scale;

  const frontShoulder: Vec2 = {
    x: chest.x + (shoulderSpread + shoulderTwist) * facing,
    y: chest.y + 5 * scale,
  };
  const frontElbow = limbEnd(
    frontShoulder,
    a.frontShoulder - torsoAngle * 0.4,
    upperArmLen,
    facing,
  );
  const frontForearmAngle = a.frontShoulder - torsoAngle * 0.4 + a.frontElbow;
  const frontHand = limbEnd(frontElbow, frontForearmAngle, forearmLen, facing);

  const backShoulder: Vec2 = {
    x: chest.x - (shoulderSpread - shoulderTwist) * facing,
    y: chest.y + 5 * scale,
  };
  let backElbow = limbEnd(
    backShoulder,
    a.backShoulder - torsoAngle * 0.4,
    upperArmLen,
    facing,
  );
  const backForearmAngle = a.backShoulder - torsoAngle * 0.4 + a.backElbow;
  let backHand = limbEnd(backElbow, backForearmAngle, forearmLen, facing);

  const weaponAngle = frontForearmAngle + a.weaponAngleOffset;
  const isKazanTwoHandGuard =
    style === 'fire' && !isDisarmed && (action === 'idle' || action === 'block');
  const weaponLength =
    style === 'void'
      ? 104
      : style === 'fire'
        ? isKazanTwoHandGuard
          ? 96
          : 90
        : style === 'earth'
          ? 96
          : style === 'water'
            ? 124
            : style === 'lightning'
              ? 104
              : style === 'wood'
                ? 68
                : style === 'light'
                  ? 54
                  : style === 'ice'
                    ? 48
                    : style === 'metal'
                      ? 46
                      : style === 'magma'
                        ? 44
                        : style === 'venom'
                          ? 34
                          : 44;
  const backPull =
    style === 'water'
      ? 42
      : style === 'lightning'
        ? 78
        : style === 'wood'
          ? 28
          : style === 'fire'
            ? isKazanTwoHandGuard
              ? 28
              : 18
            : style === 'wind' || style === 'ice' || style === 'metal'
              ? 12
              : style === 'venom'
                ? 10
                : style === 'light'
                  ? 8
                  : 14;
  const weaponBase: Vec2 = {
    x: frontHand.x - Math.sin(weaponAngle) * backPull * facing,
    y: frontHand.y - Math.cos(weaponAngle) * backPull,
  };
  const weaponTip = limbEnd(frontHand, weaponAngle, weaponLength, facing);

  // Snap Kazan's rear hand cleanly onto the lower katana tsuka hilt near the pommel
  // so both hands form a crisp two-handed diagonal guard like the reference silhouette
  if (isKazanTwoHandGuard) {
    const pommelGrip: Vec2 = {
      x: frontHand.x - Math.sin(weaponAngle) * 21 * facing,
      y: frontHand.y - Math.cos(weaponAngle) * 21,
    };
    const armDx = pommelGrip.x - backShoulder.x;
    const armDy = pommelGrip.y - backShoulder.y;
    const armDist = Math.max(8, Math.min(upperArmLen + forearmLen - 0.5, Math.hypot(armDx, armDy)));
    const cosAng = Math.max(
      -1,
      Math.min(
        1,
        (upperArmLen * upperArmLen + armDist * armDist - forearmLen * forearmLen) /
          (2 * upperArmLen * armDist),
      ),
    );
    const baseAng = Math.atan2(armDy, armDx);
    // Bend rear elbow downward/behind torso for natural two-handed sword grip
    const elbowAng = baseAng + Math.acos(cosAng) * facing;
    backElbow = {
      x: backShoulder.x + Math.cos(elbowAng) * upperArmLen,
      y: backShoulder.y + Math.sin(elbowAng) * upperArmLen,
    };
    backHand = pommelGrip;
  }

  const backWeaponAngle = backForearmAngle + a.backWeaponAngleOffset;
  const backWeaponBase: Vec2 = {
    x: backHand.x - Math.sin(backWeaponAngle) * 12 * facing,
    y: backHand.y - Math.cos(backWeaponAngle) * 12,
  };
  const backWeaponTip = limbEnd(
    backHand,
    backWeaponAngle,
    style === 'ice' || style === 'metal'
      ? 46
      : style === 'magma'
        ? 44
        : style === 'venom'
          ? 34
          : 44,
    facing,
  );

  const clampFloorPoint = (pt: Vec2, capY: number): Vec2 => ({
    x: Number.isFinite(pt.x) ? pt.x : x,
    y: Number.isFinite(pt.y) ? Math.min(capY, pt.y) : capY,
  });
  const sanitizePoint = (pt: Vec2): Vec2 => ({
    x: Number.isFinite(pt.x) ? pt.x : x,
    y: Number.isFinite(pt.y) ? pt.y : y,
  });
  const shouldClampToFloor = action === 'ko' || action === 'knockdown';
  const poseFloorCap = y - 2;
  const finalizePt = (pt: Vec2): Vec2 =>
    shouldClampToFloor ? clampFloorPoint(pt, poseFloorCap) : sanitizePoint(pt);

  return {
    pelvis: finalizePt(pelvis),
    chest: finalizePt(chest),
    head: finalizePt(head),
    frontShoulder: finalizePt(frontShoulder),
    frontElbow: finalizePt(frontElbow),
    frontHand: finalizePt(frontHand),
    backShoulder: finalizePt(backShoulder),
    backElbow: finalizePt(backElbow),
    backHand: finalizePt(backHand),
    frontHip: finalizePt(frontHip),
    frontKnee: finalizePt(frontKnee),
    frontFoot: finalizePt(frontFoot),
    backHip: finalizePt(backHip),
    backKnee: finalizePt(backKnee),
    backFoot: finalizePt(backFoot),
    weaponBase: finalizePt(weaponBase),
    weaponTip: finalizePt(weaponTip),
    backWeaponBase: finalizePt(backWeaponBase),
    backWeaponTip: finalizePt(backWeaponTip),
    torsoAngle: Number.isFinite(a.torsoAngle) ? a.torsoAngle : 0,
    headTilt: Number.isFinite(a.headTilt) ? a.headTilt : 0,
  };
}
