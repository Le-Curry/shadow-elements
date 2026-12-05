import {
  FIGHTER_SPECS,
  FLOOR_Y,
  GRAPPLE_SPECS,
  STAGE_LEFT,
  STAGE_RIGHT,
  WALL_JUMP_EDGE_MARGIN,
} from './constants';
import {
  AIDifficultyLevel,
  AIState,
  Fighter,
  FighterAction,
  GameState,
  InputState,
} from './types';

function isAnyKickAction(action: FighterAction): boolean {
  return (
    action === 'kick_stand' ||
    action === 'kick_sweep' ||
    action === 'kick_jump' ||
    action === 'kick_knee' ||
    action === 'kick_back_heel' ||
    action === 'kick_handstand_sweep' ||
    action === 'kick_backflip' ||
    action === 'kick_wall_jump'
  );
}

export function createInitialAIState(): AIState {
  return {
    decisionTimer: 0.2,
    desiredRange: 120,
    moveDir: 0,
    wantsBlock: false,
    blockTimer: 0,
    wantsJump: false,
    wantsCrouch: false,
    reactionCooldown: 0,
    comboRemaining: 0,
    dummyBlockHoldTimer: 0,
    dummyWasInHitstun: false,
    dummyJumpCooldown: 0.1,
  };
}

export function computeAIInput(
  state: GameState,
  aiFighter: Fighter,
  player: Fighter,
  dt: number,
  aiStateOverride?: AIState,
  difficultyLevelOverride?: AIDifficultyLevel,
): InputState {
  const ai = aiStateOverride ?? state.ai;
  const input: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    lightPressed: false,
    heavyPressed: false,
    kickPressed: false,
    surgePressed: false,
    throwPressed: false,
    grapplePressed: false,
    skillPressed: false,
    dodgeDir: 0,
  };

  if (state.phase !== 'FIGHTING') {
    return input;
  }

  const dx = player.x - aiFighter.x;
  const absDx = Math.abs(dx);
  const towardPlayer: -1 | 1 = dx >= 0 ? 1 : -1;
  const awayFromPlayer: -1 | 1 = -towardPlayer as -1 | 1;

  const setMoveDir = (dir: -1 | 0 | 1) => {
    if (dir === -1) {
      input.left = true;
      input.right = false;
    } else if (dir === 1) {
      input.right = true;
      input.left = false;
    }
  };

  // Handle Dojo Training Mode dummy behaviors (unless set to Active Sparring AI)
  if (state.mode === 'training' && state.training.dummyBehavior !== 'sparring') {
    const behavior = state.training.dummyBehavior;

    if (behavior === 'stand') {
      ai.dummyWasInHitstun = false;
      ai.dummyBlockHoldTimer = 0;
      return input;
    }

    if (behavior === 'block_always') {
      if (awayFromPlayer === -1) input.left = true;
      else input.right = true;
      return input;
    }

    if (behavior === 'block_after_first') {
      const inHitstun =
        aiFighter.action === 'hitstun' || aiFighter.action === 'stunned';
      const playerAttacking =
        player.action === 'attack_light' ||
        player.action === 'attack_heavy' ||
        isAnyKickAction(player.action) ||
        player.action === 'surge';

      if (inHitstun) {
        ai.dummyWasInHitstun = true;
        ai.dummyBlockHoldTimer = 1.25;
      } else if (ai.dummyWasInHitstun) {
        ai.dummyBlockHoldTimer = Math.max(0, ai.dummyBlockHoldTimer - dt);
        if (playerAttacking && absDx < 240 && ai.dummyBlockHoldTimer > 0) {
          ai.dummyBlockHoldTimer = Math.max(ai.dummyBlockHoldTimer, 0.5);
        }
        if (ai.dummyBlockHoldTimer > 0) {
          if (awayFromPlayer === -1) input.left = true;
          else input.right = true;
        } else {
          ai.dummyWasInHitstun = false;
        }
      }
      return input;
    }

    if (behavior === 'jump_loop') {
      if (aiFighter.grounded) {
        ai.dummyJumpCooldown -= dt;
        if (ai.dummyJumpCooldown <= 0) {
          input.up = true;
          ai.dummyJumpCooldown = 0.14;
        }
      }
      return input;
    }
  }

  ai.decisionTimer -= dt;
  ai.blockTimer -= dt;
  ai.reactionCooldown -= dt;

  const level =
    difficultyLevelOverride ??
    (state.mode === 'training' ? 'master' : state.aiDifficultyLevel);
  const isNovice = level === 'novice';
  const isGrandmaster = level === 'grandmaster';

  const diff =
    difficultyLevelOverride !== undefined
      ? level === 'novice'
        ? 1
        : level === 'grandmaster'
          ? 4
          : 2
      : Math.max(1, Math.min(5, state.aiDifficulty));
  const isBoss = aiFighter.isBoss || diff >= 5;
  const diffScale = (diff - 1) / 4; // 0.0 (Stage 1) -> 1.0 (Stage 5 Boss)

  const reactionBase = isNovice
    ? 0.78 - diffScale * 0.14
    : isGrandmaster
      ? 0.15 - diffScale * 0.05
      : 0.38 - diffScale * 0.15;

  const decisionBase = isNovice
    ? 0.36
    : isGrandmaster
      ? 0.075
      : aiFighter.style === 'wind' ||
          aiFighter.style === 'lightning' ||
          aiFighter.style === 'light' ||
          isBoss
        ? 0.11
        : 0.17;

  const decisionVariance = isNovice
    ? 0.34 - diffScale * 0.06
    : isGrandmaster
      ? 0.09 - diffScale * 0.03
      : 0.22 - diffScale * 0.08;

  const spec = FIGHTER_SPECS[aiFighter.style];
  const isDisarmed = aiFighter.disarmTimer > 0;
  const waterExtend =
    !isDisarmed && aiFighter.isBoss && aiFighter.voidStance === 'water'
      ? 1.25
      : 1;

  const idealRange = isDisarmed
    ? 74
    : aiFighter.style === 'void'
      ? Math.round(118 * waterExtend)
      : aiFighter.style === 'fire'
        ? 105
        : aiFighter.style === 'earth'
          ? 132
          : aiFighter.style === 'water'
            ? 158
            : aiFighter.style === 'lightning'
              ? 126
              : aiFighter.style === 'light'
                ? 94
                : aiFighter.style === 'ice'
                  ? 86
                  : 78;

  const comboReach = isDisarmed ? 84 : spec.light2.reach * waterExtend;
  const heavyReach = isDisarmed ? 96 : spec.heavy.reach;

  const wantsLifestealFinisher =
    isGrandmaster &&
    aiFighter.enchantment === 'lifesteal' &&
    aiFighter.hp < aiFighter.maxHp * 0.88;

  const pickComboCount = (): number => {
    if (isNovice) {
      return Math.random() < 0.15 ? 1 : 0; // Rarely chains past 1 hit
    }
    if (isGrandmaster || wantsLifestealFinisher) {
      return Math.random() < 0.9 ? 2 : 1; // Almost always full 3-hit combos
    }
    return Math.random() < 0.58 + diffScale * 0.16 ? 2 : 1;
  };

  // Throw Tech reaction during the 0.20s clinch hold window
  if (
    aiFighter.action === 'thrown' &&
    aiFighter.grapplePhase === 'hold' &&
    aiFighter.actionTime < GRAPPLE_SPECS.techWindow &&
    ai.reactionCooldown <= 0
  ) {
    ai.reactionCooldown = 0.28;
    const techProb = isNovice ? 0 : isGrandmaster ? 0.34 : 0.12;
    if (Math.random() < techProb) {
      input.grapplePressed = true;
      return input;
    }
  }

  // Sweep Knockdown wakeup options: Neutral Get-Up, Tech Roll (Left/Right), or Wakeup Rising Kick
  if (aiFighter.action === 'knockdown') {
    if (
      aiFighter.knockdownPhase === 'down' &&
      aiFighter.actionTime >= 0.12 &&
      ai.reactionCooldown <= 0
    ) {
      ai.reactionCooldown = 0.32;
      ai.wantsBlock = false;
      ai.wantsCrouch = false;
      const cornered =
        (aiFighter.x < 240 && towardPlayer === 1) ||
        (aiFighter.x > 1040 && towardPlayer === -1);
      const roll = Math.random();

      if (isNovice) {
        if (roll < 0.14) {
          setMoveDir(awayFromPlayer);
        } else if (roll < 0.24 && absDx < 125) {
          input.kickPressed = true;
        }
      } else if (isGrandmaster) {
        if (absDx < 128) {
          if (roll < 0.4) {
            input.kickPressed = true;
          } else if (roll < 0.82) {
            const rollDir =
              cornered || Math.random() < 0.45 ? towardPlayer : awayFromPlayer;
            setMoveDir(rollDir);
          }
        } else if (roll < 0.44) {
          setMoveDir(towardPlayer);
        }
      } else {
        // Master AI balanced wakeup mix
        if (absDx < 128 && roll < 0.3) {
          input.kickPressed = true;
        } else if (roll < 0.68) {
          const rollDir =
            cornered || Math.random() < 0.35 ? towardPlayer : awayFromPlayer;
          setMoveDir(rollDir);
        }
      }
    }
    return input;
  }

  if (
    aiFighter.action === 'wakeup_roll' ||
    aiFighter.action === 'wakeup_kick'
  ) {
    return input;
  }

  // Master & Grandmaster Dynamic Free-Flow Combo Cancels (Light -> Kick -> Heavy / Launcher -> Jump)
  if (!isNovice && aiFighter.lastMoveHitConnected && absDx < comboReach + 55) {
    if (
      aiFighter.action === 'attack_heavy' &&
      aiFighter.attackVariant === 'up' &&
      aiFighter.grounded &&
      aiFighter.actionTime > 0.12 &&
      ai.reactionCooldown <= 0
    ) {
      ai.reactionCooldown = isGrandmaster ? 0.14 : 0.22;
      if (Math.random() < (isGrandmaster ? 0.68 : 0.4)) {
        input.up = true;
        setMoveDir(towardPlayer);
        return input;
      }
    }

    if (
      aiFighter.action === 'attack_light' &&
      aiFighter.actionTime > 0.08 &&
      !aiFighter.comboQueued &&
      ai.reactionCooldown <= 0
    ) {
      const cancelToKickProb = isGrandmaster ? 0.62 : 0.4;
      if (Math.random() < cancelToKickProb) {
        ai.reactionCooldown = isGrandmaster ? 0.1 : 0.16;
        ai.comboRemaining = 0;
        if (absDx < 120 && Math.random() < 0.52) {
          setMoveDir(towardPlayer); // Close-range Knee Strike stagger
        } else if (Math.random() < 0.22) {
          setMoveDir(towardPlayer);
          input.down = true; // Handstand Windmill Sweep finisher
        }
        input.kickPressed = true;
        return input;
      }
    }

    if (
      (aiFighter.action === 'kick_stand' ||
        aiFighter.action === 'kick_knee' ||
        aiFighter.action === 'kick_back_heel') &&
      aiFighter.actionTime > 0.075 &&
      ai.reactionCooldown <= 0
    ) {
      ai.reactionCooldown = isGrandmaster ? 0.11 : 0.18;
      const roll = Math.random();
      const heavyCancelProb = isGrandmaster ? 0.72 : 0.48;
      if (roll < heavyCancelProb) {
        if (absDx < 118 && Math.random() < (isGrandmaster ? 0.36 : 0.24)) {
          input.up = true; // Rising Launcher
        } else if (absDx > 95) {
          setMoveDir(towardPlayer); // Advancing Forward Heavy
        }
        input.heavyPressed = true;
        return input;
      }
      if (
        aiFighter.skillCooldown <= 0 &&
        roll < heavyCancelProb + (isGrandmaster ? 0.18 : 0.12)
      ) {
        input.skillPressed = true;
        return input;
      }
      if (aiFighter.action === 'kick_stand' && aiFighter.comboStep < 3 && roll < 0.92) {
        input.kickPressed = true; // Continue 3-hit Kick Chain
        return input;
      }
    }
  }

  // Continue 3-hit light combo chain if queued
  if (
    ai.comboRemaining > 0 &&
    aiFighter.action === 'attack_light' &&
    !aiFighter.comboQueued &&
    aiFighter.actionTime > 0.075 &&
    absDx < comboReach + 38
  ) {
    ai.comboRemaining -= 1;
    input.lightPressed = true;
    return input;
  }

  // Master & Grandmaster Corner Escape: Arena Wall-Jump Flying Kick when airborne near screen edge
  const nearLeftEdge = aiFighter.x <= STAGE_LEFT + WALL_JUMP_EDGE_MARGIN;
  const nearRightEdge = aiFighter.x >= STAGE_RIGHT - WALL_JUMP_EDGE_MARGIN;
  const corneredByWall =
    (nearLeftEdge && towardPlayer === 1) ||
    (nearRightEdge && towardPlayer === -1);
  if (
    !isNovice &&
    !aiFighter.grounded &&
    aiFighter.action === 'jump' &&
    corneredByWall &&
    aiFighter.wallJumpCooldown <= 0 &&
    absDx < 360
  ) {
    if (Math.random() < (isGrandmaster ? 0.88 : 0.65)) {
      input.kickPressed = true;
      return input;
    }
  }
  if (
    !isNovice &&
    aiFighter.grounded &&
    corneredByWall &&
    aiFighter.wallJumpCooldown <= 0 &&
    absDx < 195 &&
    ai.reactionCooldown <= 0 &&
    ai.blockTimer <= 0
  ) {
    if (Math.random() < (isGrandmaster ? 0.28 : 0.16)) {
      ai.reactionCooldown = 0.24;
      input.up = true;
      return input;
    }
  }

  // Aerial offense when already airborne: mix Jump Kick, Backflip Kick, Air Light, and Air Dive Heavy
  if (
    !aiFighter.grounded &&
    aiFighter.action === 'jump' &&
    aiFighter.vy > -140 &&
    absDx < 138 &&
    ai.reactionCooldown <= 0
  ) {
    ai.reactionCooldown = isNovice ? 0.45 : isGrandmaster ? 0.12 : isBoss ? 0.16 : 0.25;
    const airStrikeProb = isNovice
      ? 0.22
      : isGrandmaster
        ? 0.8
        : 0.42 + diffScale * 0.3;
    if (Math.random() < airStrikeProb) {
      if (!isNovice && absDx < 96 && aiFighter.y < FLOOR_Y - 62 && Math.random() < (isGrandmaster ? 0.42 : 0.28)) {
        input.heavyPressed = true;
      } else if (!isNovice && Math.random() < 0.22 && absDx < 105) {
        setMoveDir(awayFromPlayer);
        input.kickPressed = true; // Backflip Somersault Kick
      } else if (!isNovice && Math.random() < 0.42) {
        input.lightPressed = true;
      } else {
        input.kickPressed = true;
      }
      return input;
    }
  }

  // Anti-air reaction against jumping players (Up + Light / Up + Heavy)
  if (
    !isNovice &&
    !player.grounded &&
    player.y < FLOOR_Y - 28 &&
    aiFighter.grounded &&
    absDx <= 142 &&
    ai.reactionCooldown <= 0
  ) {
    const antiAirProb = isGrandmaster ? 0.72 : 0.42 + diffScale * 0.16;
    if (Math.random() < antiAirProb) {
      ai.reactionCooldown = reactionBase;
      input.up = true;
      if (isGrandmaster && Math.random() < 0.36) {
        input.heavyPressed = true;
      } else {
        input.lightPressed = true;
      }
      return input;
    }
  }

  // React to incoming floor shockwaves or water whip by jumping or Shadow-Step dodging
  const incomingWave = state.shockwaves.find(
    (sw) =>
      sw.ownerId !== aiFighter.id &&
      sw.kind !== 'gale_tornado' &&
      Math.abs(sw.x - aiFighter.x) < (isGrandmaster ? 225 : 195) &&
      Math.sign(sw.vx) === Math.sign(aiFighter.x - sw.x),
  );
  if (incomingWave && aiFighter.grounded && ai.reactionCooldown <= 0) {
    ai.reactionCooldown = reactionBase;
    const dodgeWaveProb = isNovice
      ? 0.04
      : isGrandmaster
        ? 0.68
        : 0.25 + diffScale * 0.35;
    if (aiFighter.dodgeCooldown <= 0 && Math.random() < dodgeWaveProb) {
      input.dodgeDir = towardPlayer;
      return input;
    }
    const jumpWaveProb = isNovice ? 0.28 : isGrandmaster ? 0.85 : 0.55 + diffScale * 0.3;
    if (Math.random() < jumpWaveProb) {
      input.up = true;
      return input;
    }
  }

  // Grandmaster immediate whiff-punish on player recovery frames
  if (
    isGrandmaster &&
    aiFighter.grounded &&
    (player.action === 'attack_heavy' ||
      player.action === 'surge' ||
      player.action === 'kick_sweep' ||
      (player.action === 'attack_grapple' && player.grapplePhase === 'whiff')) &&
    (player.attackPhase === 'recovery' || player.grapplePhase === 'whiff') &&
    ai.reactionCooldown <= 0 &&
    absDx <= heavyReach + (!isDisarmed && aiFighter.style === 'wind' ? 68 : 24)
  ) {
    ai.reactionCooldown = reactionBase;
    if (Math.random() < 0.92) {
      if (wantsLifestealFinisher || Math.random() < 0.65) {
        if (absDx > heavyReach - 18) setMoveDir(towardPlayer);
        input.heavyPressed = true;
      } else {
        input.lightPressed = true;
        ai.comboRemaining = 2;
      }
      return input;
    }
  }

  const playerLowAttack =
    player.action === 'kick_sweep' ||
    player.action === 'kick_handstand_sweep' ||
    ((player.action === 'attack_light' || player.action === 'attack_heavy') &&
      player.attackVariant === 'down');

  // If already blocking when player initiates a low sweep/attack, Master/Grandmaster can shift to crouch-block
  if (
    playerLowAttack &&
    ai.wantsBlock &&
    ai.blockTimer > 0 &&
    !ai.wantsCrouch &&
    absDx < 225 &&
    ai.reactionCooldown <= 0
  ) {
    ai.reactionCooldown = reactionBase;
    const shiftProb = isNovice ? 0.12 : isGrandmaster ? 0.85 : 0.62;
    if (Math.random() < shiftProb) {
      ai.wantsCrouch = true;
    }
  }

  // Respect downed invulnerability instead of mashing into wakeup i-frames
  if (player.action === 'knockdown' && player.invulnTimer > 0.16) {
    if (ai.decisionTimer <= 0) {
      ai.decisionTimer = decisionBase + 0.08;
      ai.wantsCrouch = false;
      ai.wantsBlock = !isNovice && absDx < 135 && Math.random() < 0.35;
      if (ai.wantsBlock) {
        ai.blockTimer = 0.22;
      } else if (absDx < 95) {
        ai.moveDir = awayFromPlayer;
      } else if (absDx > idealRange + 25) {
        ai.moveDir = towardPlayer;
      } else {
        ai.moveDir = 0;
      }
    }
    if (ai.wantsBlock && ai.blockTimer > 0) {
      setMoveDir(awayFromPlayer);
    } else if (ai.moveDir !== 0) {
      setMoveDir(ai.moveDir);
    }
    return input;
  }

  // React to player windups with blocking, crouch-block vs lows/sweeps, Iron Will trades, or dodges
  const playerAttacking =
    player.action === 'attack_light' ||
    player.action === 'attack_heavy' ||
    isAnyKickAction(player.action) ||
    player.action === 'attack_grapple' ||
    player.action === 'surge';
  if (
    playerAttacking &&
    absDx < 225 &&
    ai.reactionCooldown <= 0 &&
    ai.blockTimer <= 0
  ) {
    ai.reactionCooldown = reactionBase;

    // Master / Grandmaster / Boss tactical Signature Skill activation
    if (
      !isNovice &&
      aiFighter.skillCooldown <= 0 &&
      aiFighter.grounded
    ) {
      const skillProb = isGrandmaster ? 0.62 : isBoss ? 0.52 : 0.34;
      if (
        aiFighter.style === 'fire' &&
        (player.attackPhase === 'windup' || player.action === 'attack_heavy') &&
        absDx < 175 &&
        Math.random() < skillProb
      ) {
        input.skillPressed = true;
        return input;
      }
      if (
        aiFighter.style === 'ice' &&
        (player.attackPhase === 'windup' ||
          player.action === 'attack_heavy' ||
          player.action === 'kick_jump') &&
        absDx < 170 &&
        Math.random() < skillProb
      ) {
        input.skillPressed = true;
        return input;
      }
      if (
        aiFighter.style === 'earth' &&
        absDx < 190 &&
        Math.random() < skillProb * 0.85
      ) {
        input.skillPressed = true;
        return input;
      }
      if (
        aiFighter.style === 'void' &&
        (player.action === 'attack_heavy' || player.action === 'surge') &&
        absDx < 195 &&
        Math.random() < skillProb
      ) {
        input.skillPressed = true;
        return input;
      }
    }

    // Grandmaster Iron Will poise trade: armor through Light/Kick windup with Heavy Attack
    if (
      isGrandmaster &&
      aiFighter.enchantment === 'iron_will' &&
      aiFighter.ironWillCooldown <= 0 &&
      aiFighter.grounded &&
      (player.action === 'attack_light' ||
        isAnyKickAction(player.action)) &&
      player.attackPhase === 'windup' &&
      absDx <= heavyReach + 12 &&
      Math.random() < 0.72
    ) {
      input.heavyPressed = true;
      return input;
    }

    const interruptProb = isNovice
      ? 0.05
      : isGrandmaster
        ? 0.62
        : 0.25 + diffScale * 0.32;
    if (
      player.action === 'attack_heavy' &&
      player.attackPhase === 'windup' &&
      aiFighter.grounded &&
      absDx <= 92 &&
      Math.random() < interruptProb
    ) {
      input.kickPressed = true;
      return input;
    }

    const dodgeAttackProb = isNovice
      ? 0.03
      : isGrandmaster
        ? 0.56
        : 0.14 + diffScale * 0.34;
    if (
      (player.action === 'attack_heavy' || player.action === 'surge') &&
      aiFighter.dodgeCooldown <= 0 &&
      Math.random() < dodgeAttackProb
    ) {
      input.dodgeDir =
        isGrandmaster && player.action === 'attack_heavy' && absDx < 150
          ? towardPlayer
          : awayFromPlayer;
      return input;
    }

    const baseBlock =
      aiFighter.style === 'wind'
        ? 0.28
        : player.action === 'attack_heavy'
          ? 0.48
          : 0.34;
    const rawBlock = isNovice
      ? baseBlock * 0.42
      : isGrandmaster
        ? baseBlock * 1.45 + 0.12
        : baseBlock + diffScale * 0.26;
    const blockChance = Math.min(isNovice ? 0.24 : 0.88, rawBlock);

    const duckProb = isNovice
      ? 0.04
      : isGrandmaster
        ? 0.32
        : 0.16 + diffScale * 0.16;
    if (
      player.action === 'attack_light' &&
      player.attackVariant === 'neutral' &&
      player.comboStep <= 2 &&
      aiFighter.grounded &&
      Math.random() < duckProb
    ) {
      // Tactical duck under high horizontal light swing
      ai.wantsBlock = false;
      ai.wantsCrouch = true;
      ai.blockTimer = 0.24;
      ai.moveDir = 0;
    } else if (Math.random() < blockChance) {
      ai.wantsBlock = true;
      const lowBlockChance = isNovice ? 0.18 : isGrandmaster ? 0.86 : 0.66;
      ai.wantsCrouch = playerLowAttack && Math.random() < lowBlockChance;
      ai.blockTimer = (isNovice ? 0.2 : 0.28) + Math.random() * 0.18;
    }
  }

  // Trigger Elemental Surge when meter is 100%
  const surgeMaxRange =
    aiFighter.style === 'void'
      ? 680
      : aiFighter.style === 'light'
        ? 620
        : aiFighter.style === 'water'
          ? 560
          : aiFighter.style === 'ice'
            ? 540
            : aiFighter.style === 'earth'
              ? 480
              : aiFighter.style === 'fire'
                ? 380
                : aiFighter.style === 'lightning'
                  ? 285
                  : 460;
  const surgeMinRange =
    aiFighter.style === 'water' ? 95 : aiFighter.style === 'lightning' ? 65 : 40;
  const surgeProb = isNovice
    ? 0.42
    : isGrandmaster
      ? aiFighter.enchantment === 'overcharge'
        ? 0.98
        : 0.94
      : isBoss
        ? 0.88
        : 0.65 + diffScale * 0.2;

  if (
    aiFighter.energy >= aiFighter.maxEnergy &&
    aiFighter.grounded &&
    absDx <= surgeMaxRange &&
    absDx >= surgeMinRange &&
    ai.decisionTimer <= 0 &&
    Math.random() < surgeProb
  ) {
    input.surgePressed = true;
    ai.decisionTimer = isNovice ? 0.65 : 0.42;
    return input;
  }

  // Periodic spacing, directional strikes & close-range throws
  if (ai.decisionTimer <= 0) {
    ai.decisionTimer = decisionBase + Math.random() * decisionVariance;
    ai.wantsJump = false;
    ai.wantsCrouch = false;

    if (ai.blockTimer <= 0) {
      ai.wantsBlock = false;
    }

    const longWeaponStyle =
      !isDisarmed && (aiFighter.style === 'earth' || aiFighter.style === 'water');
    const crowdedRange = longWeaponStyle ? 98 : 68;

    // Close-range Martial Arts Throw against blocking or grounded close players
    if (
      aiFighter.grounded &&
      player.grounded &&
      absDx <= GRAPPLE_SPECS.range - 6 &&
      player.invulnTimer <= 0 &&
      player.stoneArmorTimer <= 0
    ) {
      const playerBlocking = player.action === 'block';
      const throwChance = playerBlocking
        ? isNovice
          ? 0.08
          : isGrandmaster
            ? 0.62
            : 0.34
        : isNovice
          ? 0.02
          : isGrandmaster
            ? 0.22
            : 0.12;
      if (Math.random() < throwChance) {
        const backNearCorner =
          (aiFighter.facing === 1 && aiFighter.x < 260) ||
          (aiFighter.facing === -1 && aiFighter.x > 1020);
        if (backNearCorner || (!isNovice && Math.random() < 0.38)) {
          setMoveDir(awayFromPlayer);
        } else {
          setMoveDir(towardPlayer);
        }
        input.grapplePressed = true;
        return input;
      }
    }

    if (absDx > idealRange + 42) {
      if (
        aiFighter.throwCooldown <= 0 &&
        absDx > 240 &&
        Math.random() < (isNovice ? 0.16 : isGrandmaster ? 0.42 : 0.28)
      ) {
        input.throwPressed = true;
        ai.moveDir = 0;
      } else if (
        !isDisarmed &&
        absDx <= heavyReach + 48 &&
        Math.random() < (isNovice ? 0.14 : isGrandmaster ? 0.44 : 0.28)
      ) {
        // Advancing Forward + Light or Forward + Heavy gap-closer
        setMoveDir(towardPlayer);
        ai.moveDir = towardPlayer;
        if (Math.random() < 0.55) {
          input.lightPressed = true;
        } else {
          input.heavyPressed = true;
        }
        return input;
      } else {
        ai.moveDir = towardPlayer;
        const jumpProb = isNovice ? 0.06 : aiFighter.style === 'wind' ? 0.22 : 0.12;
        if (absDx > 240 && Math.random() < jumpProb) {
          ai.wantsJump = true;
        }
      }
    } else if (absDx <= crowdedRange) {
      // Player is crowding close range: mix Standing/Low Kicks, Low Lights/Heavies, and Lights
      const kickChance = isNovice ? 0.18 : longWeaponStyle ? 0.56 : 0.34;
      const roll = Math.random();
      if (roll < kickChance) {
        input.kickPressed = true;
        ai.wantsCrouch = Math.random() < (isNovice ? 0.2 : 0.48);
        ai.moveDir = 0;
      } else if (!isNovice && roll < kickChance + 0.2) {
        // Low Light or Low Heavy mix-up
        ai.wantsCrouch = true;
        input.down = true;
        if (Math.random() < 0.65) {
          input.lightPressed = true;
        } else {
          input.heavyPressed = true;
        }
        ai.moveDir = 0;
        return input;
      } else if (roll < kickChance + (isNovice ? 0.18 : 0.34)) {
        input.lightPressed = true;
        ai.comboRemaining = pickComboCount();
      } else {
        ai.moveDir = awayFromPlayer;
      }
    } else if (absDx < idealRange - 44) {
      if (!isDisarmed && aiFighter.style === 'water') {
        if (Math.random() < (isNovice ? 0.24 : 0.45)) {
          input.lightPressed = true;
          ai.comboRemaining = pickComboCount();
        } else {
          ai.moveDir = awayFromPlayer;
        }
      } else {
        if (!isNovice && Math.random() < 0.26) {
          ai.wantsCrouch = true;
          input.down = true;
          input.lightPressed = true;
          return input;
        }
        if (Math.random() < (isNovice ? 0.35 : 0.65)) {
          input.lightPressed = true;
          ai.comboRemaining = pickComboCount();
        } else {
          ai.moveDir = awayFromPlayer;
        }
      }
    } else {
      const roll = Math.random();
      const heavyBias = wantsLifestealFinisher ? 0.2 : 0;
      if (roll < 0.36 - heavyBias * 0.5) {
        if (!isNovice && Math.random() < 0.34) {
          if (Math.random() < 0.55) {
            setMoveDir(towardPlayer);
            input.lightPressed = true;
            return input;
          }
          input.down = true;
          input.lightPressed = true;
          return input;
        }
        input.lightPressed = true;
        ai.comboRemaining = pickComboCount();
        ai.moveDir = aiFighter.style === 'wind' || isDisarmed ? towardPlayer : 0;
      } else if (roll < 0.6 + heavyBias * 0.5) {
        if (absDx <= heavyReach + (!isDisarmed && aiFighter.style === 'wind' ? 60 : 12)) {
          if (!isNovice && Math.random() < 0.36) {
            if (Math.random() < 0.55) {
              setMoveDir(towardPlayer);
            } else {
              input.down = true;
            }
          }
          input.heavyPressed = true;
          return input;
        } else {
          ai.moveDir = towardPlayer;
        }
      } else if (roll < 0.72 && absDx <= 98 && !isNovice) {
        input.kickPressed = true;
        ai.wantsCrouch = Math.random() < 0.5;
      } else if (
        !isNovice &&
        aiFighter.skillCooldown <= 0 &&
        ((aiFighter.style === 'water' && absDx < 220) ||
          (aiFighter.style === 'wind' && absDx < 120) ||
          (aiFighter.style === 'earth' && absDx < 155) ||
          (aiFighter.style === 'lightning' && absDx > 95 && absDx < 210) ||
          (aiFighter.style === 'light' && absDx < 138)) &&
        Math.random() < (isGrandmaster ? 0.36 : 0.22)
      ) {
        input.skillPressed = true;
      } else if (roll < 0.84) {
        ai.moveDir = !isDisarmed && aiFighter.style === 'water' ? awayFromPlayer : towardPlayer;
      } else if (roll < 0.92) {
        ai.moveDir = awayFromPlayer;
      } else {
        ai.wantsBlock = !isNovice;
        ai.blockTimer = 0.28;
      }
    }

    const punishChance = isNovice ? 0.18 : isGrandmaster ? 0.9 : 0.65;
    if (
      (player.action === 'attack_heavy' || player.action === 'surge') &&
      player.attackPhase === 'recovery' &&
      absDx < heavyReach + (!isDisarmed && aiFighter.style === 'wind' ? 65 : 20) &&
      Math.random() < punishChance
    ) {
      input.heavyPressed = Math.random() < (wantsLifestealFinisher ? 0.8 : 0.65);
      if (!input.heavyPressed) {
        input.lightPressed = true;
        ai.comboRemaining = pickComboCount();
      }
    }
  }

  if (ai.wantsBlock && ai.blockTimer > 0) {
    if (awayFromPlayer === -1) input.left = true;
    else input.right = true;
  } else {
    if (ai.moveDir === -1) input.left = true;
    if (ai.moveDir === 1) input.right = true;
  }

  if (ai.wantsJump) {
    input.up = true;
    ai.wantsJump = false;
  }
  if (ai.wantsCrouch) {
    input.down = true;
  }

  return input;
}
