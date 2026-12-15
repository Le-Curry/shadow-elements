import {
  FIGHTER_SPECS,
  FLOOR_Y,
  GRAPPLE_SPECS,
} from './constants';
import {FIGHTER_COMBO_SKILLS} from './skills';
import {
  AIDifficultyLevel,
  AIState,
  Fighter,
  FighterAction,
  GameState,
  InputState,
  SkillSlot,
} from './types';

function simRandom(state: GameState): number {
  return state.simRng ? state.simRng.aiNext() : Math.random();
}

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
    skill1Pressed: false,
    skill2Pressed: false,
    skill3Pressed: false,
    grapplePressed: false,
    dodgePressed: false,
    dashDir: 0,
  };

  const triggerSkillSlot = (slot: SkillSlot): boolean => {
    if (aiFighter.skillCooldowns[slot - 1] > 0) return false;
    if (slot === 1) input.skill1Pressed = true;
    else if (slot === 2) input.skill2Pressed = true;
    else input.skill3Pressed = true;
    return true;
  };

  const pickReadySkillForRange = (
    dist: number,
    preferNonCounter = true,
  ): SkillSlot | null => {
    const skills = FIGHTER_COMBO_SKILLS[aiFighter.style];
    let c0: SkillSlot | null = null;
    let c1: SkillSlot | null = null;
    let c2: SkillSlot | null = null;
    let count = 0;
    for (let slot = 3 as SkillSlot; slot >= 1; slot = (slot - 1) as SkillSlot) {
      if (aiFighter.skillCooldowns[slot - 1] > 0) continue;
      const s = skills[slot];
      if (preferNonCounter && s.isCounterSkill) continue;
      if (dist >= s.aiMinRange - 25 && dist <= s.aiMaxRange + 20) {
        if (count === 0) c0 = slot;
        else if (count === 1) c1 = slot;
        else c2 = slot;
        count += 1;
      }
    }
    if (count === 0) return null;
    const pick = Math.floor(simRandom(state) * count);
    return pick === 0 ? c0 : pick === 1 ? c1 : c2;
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

    if (behavior === 'crouch') {
      ai.dummyWasInHitstun = false;
      ai.dummyBlockHoldTimer = 0;
      input.down = true;
      return input;
    }

    if (behavior === 'counter_on_hit') {
      const stunned =
        aiFighter.action === 'hitstun' ||
        aiFighter.action === 'stunned' ||
        aiFighter.action === 'block';
      if (stunned) {
        ai.dummyWasInHitstun = true;
      } else if (ai.dummyWasInHitstun) {
        ai.dummyWasInHitstun = false;
        input.lightPressed = true;
      }
      return input;
    }

    if (behavior === 'block_always') {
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
    ? 0.9 - diffScale * 0.14
    : isGrandmaster
      ? 0.21 - diffScale * 0.05
      : 0.48 - diffScale * 0.16;

  const decisionBase = isNovice
    ? 0.46
    : isGrandmaster
      ? 0.115
      : aiFighter.style === 'wind' ||
          aiFighter.style === 'lightning' ||
          aiFighter.style === 'light' ||
          aiFighter.style === 'venom' ||
          aiFighter.style === 'metal' ||
          isBoss
        ? 0.16
        : 0.23;

  const decisionVariance = isNovice
    ? 0.38 - diffScale * 0.06
    : isGrandmaster
      ? 0.12 - diffScale * 0.03
      : 0.26 - diffScale * 0.08;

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
        : aiFighter.style === 'earth' || aiFighter.style === 'magma'
          ? 132
          : aiFighter.style === 'water'
            ? 158
            : aiFighter.style === 'lightning'
              ? 126
              : aiFighter.style === 'wood'
                ? 114
                : aiFighter.style === 'metal'
                  ? 96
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
  const hasShadowReflex = aiFighter.perks.includes('shadow_reflex');
  const hasIronFist = aiFighter.perks.includes('iron_fist');
  const hasElementalConduit =
    !isDisarmed && aiFighter.enchantment === 'elemental_conduit';
  const hasKeenEdge = !isDisarmed && aiFighter.enchantment === 'keen_edge';

  const pickComboCount = (): number => {
    if (isNovice) {
      return simRandom(state) < 0.15 ? 1 : 0; // Rarely chains past 1 hit
    }
    if (isGrandmaster || wantsLifestealFinisher) {
      return simRandom(state) < 0.9 ? 2 : 1; // Almost always full 3-hit combos
    }
    return simRandom(state) < 0.58 + diffScale * 0.16 ? 2 : 1;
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
    if (simRandom(state) < techProb) {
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
      const roll = simRandom(state);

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
              cornered || simRandom(state) < 0.45 ? towardPlayer : awayFromPlayer;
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
            cornered || simRandom(state) < 0.35 ? towardPlayer : awayFromPlayer;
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

  // Effortless On-Hit Cancels: Light -> One-Tap Signature Combo Skill (Master / Grandmaster)
  if (
    !isNovice &&
    aiFighter.lastMoveHitConnected &&
    aiFighter.action === 'attack_light' &&
    aiFighter.actionTime > 0.08 &&
    ai.reactionCooldown <= 0
  ) {
    const cancelProb = isGrandmaster ? 0.58 : 0.36;
    if (simRandom(state) < cancelProb) {
      const slot = pickReadySkillForRange(absDx, true);
      if (slot && triggerSkillSlot(slot)) {
        ai.comboRemaining = 0;
        ai.reactionCooldown = isGrandmaster ? 0.16 : 0.26;
        return input;
      }
    }
  }

  // Continue 3-hit light auto-combo chain if queued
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

  // Simple aerial offense when already airborne: Jump Kick or Air Light
  if (
    !aiFighter.grounded &&
    aiFighter.action === 'jump' &&
    aiFighter.vy > -140 &&
    absDx < 138 &&
    ai.reactionCooldown <= 0
  ) {
    ai.reactionCooldown = isNovice ? 0.45 : isGrandmaster ? 0.14 : isBoss ? 0.18 : 0.26;
    const airStrikeProb = isNovice
      ? 0.22
      : isGrandmaster
        ? 0.72
        : 0.42 + diffScale * 0.25;
    if (simRandom(state) < airStrikeProb) {
      if (simRandom(state) < 0.45) {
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
    if (simRandom(state) < antiAirProb) {
      ai.reactionCooldown = reactionBase;
      input.up = true;
      if (isGrandmaster && simRandom(state) < 0.36) {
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
    const dodgeWaveProb = Math.min(
      0.86,
      (isNovice
        ? 0.04
        : isGrandmaster
          ? 0.68
          : 0.25 + diffScale * 0.35) + (hasShadowReflex && !isNovice ? 0.14 : 0),
    );
    if (aiFighter.dodgeCooldown <= 0 && simRandom(state) < dodgeWaveProb) {
      setMoveDir(towardPlayer);
      input.dodgePressed = true;
      return input;
    }
    const jumpWaveProb = isNovice ? 0.28 : isGrandmaster ? 0.85 : 0.55 + diffScale * 0.3;
    if (simRandom(state) < jumpWaveProb) {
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
    if (simRandom(state) < 0.92) {
      if (wantsLifestealFinisher || simRandom(state) < 0.65) {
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
    if (simRandom(state) < shiftProb) {
      ai.wantsCrouch = true;
    }
  }

  // Respect downed invulnerability instead of mashing into wakeup i-frames
  if (player.action === 'knockdown' && player.invulnTimer > 0.16) {
    if (ai.decisionTimer <= 0) {
      ai.decisionTimer = decisionBase + 0.08;
      ai.wantsCrouch = false;
      ai.wantsBlock = !isNovice && absDx < 135 && simRandom(state) < 0.35;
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
    player.action === 'skill' ||
    player.action === 'surge';
  if (
    playerAttacking &&
    absDx < 225 &&
    ai.reactionCooldown <= 0 &&
    ai.blockTimer <= 0
  ) {
    ai.reactionCooldown = reactionBase;

    // Master / Grandmaster / Boss tactical Counter & Armored Signature Combo Skills
    if (!isNovice && aiFighter.grounded) {
      const skillProb = isGrandmaster ? 0.58 : isBoss ? 0.48 : 0.32;
      if (
        aiFighter.style === 'fire' &&
        (player.attackPhase === 'windup' || player.action === 'attack_heavy') &&
        absDx < 185 &&
        simRandom(state) < skillProb &&
        triggerSkillSlot(3)
      ) {
        return input;
      }
      if (
        aiFighter.style === 'ice' &&
        (player.attackPhase === 'windup' ||
          player.action === 'attack_heavy' ||
          player.action === 'kick_jump') &&
        absDx < 180 &&
        simRandom(state) < skillProb &&
        triggerSkillSlot(2)
      ) {
        return input;
      }
      if (
        aiFighter.style === 'earth' &&
        absDx < 200 &&
        simRandom(state) < skillProb * 0.78 &&
        triggerSkillSlot(1)
      ) {
        return input;
      }
      if (
        aiFighter.style === 'void' &&
        (player.action === 'attack_heavy' || player.action === 'skill') &&
        absDx < 220 &&
        simRandom(state) < skillProb * 0.75 &&
        triggerSkillSlot(1)
      ) {
        return input;
      }
      if (
        aiFighter.style === 'magma' &&
        (player.attackPhase === 'windup' || player.action === 'attack_heavy') &&
        absDx < 195 &&
        simRandom(state) < skillProb &&
        triggerSkillSlot(3)
      ) {
        return input;
      }
      if (
        (aiFighter.style === 'wood' || aiFighter.style === 'metal') &&
        absDx >= 130 &&
        absDx < 245 &&
        simRandom(state) < skillProb * 0.75 &&
        triggerSkillSlot(1)
      ) {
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
      simRandom(state) < 0.72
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
      simRandom(state) < interruptProb
    ) {
      input.kickPressed = true;
      return input;
    }

    const dodgeAttackProb = Math.min(
      0.78,
      (isNovice
        ? 0.03
        : isGrandmaster
          ? 0.56
          : 0.14 + diffScale * 0.34) + (hasShadowReflex && !isNovice ? 0.16 : 0),
    );
    if (
      (player.action === 'attack_heavy' ||
        player.action === 'surge' ||
        player.action === 'skill') &&
      aiFighter.dodgeCooldown <= 0 &&
      simRandom(state) < dodgeAttackProb
    ) {
      setMoveDir(
        isGrandmaster && player.action === 'attack_heavy' && absDx < 150
          ? towardPlayer
          : awayFromPlayer,
      );
      input.dodgePressed = true;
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
      simRandom(state) < duckProb
    ) {
      // Tactical duck under high horizontal light swing
      ai.wantsBlock = false;
      ai.wantsCrouch = true;
      ai.blockTimer = 0.24;
      ai.moveDir = 0;
    } else if (simRandom(state) < blockChance) {
      ai.wantsBlock = true;
      const lowBlockChance = isNovice ? 0.18 : isGrandmaster ? 0.86 : 0.66;
      ai.wantsCrouch = playerLowAttack && simRandom(state) < lowBlockChance;
      ai.blockTimer = (isNovice ? 0.22 : 0.3) + simRandom(state) * 0.18;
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
            : aiFighter.style === 'earth' || aiFighter.style === 'wood'
              ? 480
              : aiFighter.style === 'magma'
                ? 420
                : aiFighter.style === 'fire' || aiFighter.style === 'metal' || aiFighter.style === 'venom'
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
    simRandom(state) < surgeProb
  ) {
    input.surgePressed = true;
    ai.decisionTimer = isNovice ? 0.65 : 0.42;
    return input;
  }

  // Periodic spacing, directional strikes & close-range throws
  if (ai.decisionTimer <= 0) {
    ai.decisionTimer = decisionBase + simRandom(state) * decisionVariance;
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
      const playerBlocking =
        player.action === 'block' ||
        player.action === 'idle' ||
        player.action === 'crouch';
      const baseThrowChance = playerBlocking
        ? isNovice
          ? 0.08
          : isGrandmaster
            ? 0.56
            : 0.32
        : isNovice
          ? 0.02
          : isGrandmaster
            ? 0.2
            : 0.11;
      const throwChance = Math.min(
        0.72,
        baseThrowChance + (hasIronFist && !isNovice ? 0.12 : 0),
      );
      if (simRandom(state) < throwChance) {
        const backNearCorner =
          (aiFighter.facing === 1 && aiFighter.x < 260) ||
          (aiFighter.facing === -1 && aiFighter.x > 1020);
        if (backNearCorner || (!isNovice && simRandom(state) < 0.38)) {
          setMoveDir(awayFromPlayer);
        } else {
          setMoveDir(towardPlayer);
        }
        input.grapplePressed = true;
        return input;
      }
    }

    // Tactical Auto-Guard mixup: Overhead Heavy vs crouching player, Low Sweep vs standing Auto-Guard
    if (
      !isNovice &&
      aiFighter.grounded &&
      player.grounded &&
      absDx <= heavyReach + 10
    ) {
      if (
        player.action === 'crouch' &&
        simRandom(state) < (isGrandmaster ? 0.65 : 0.42)
      ) {
        input.heavyPressed = true;
        ai.moveDir = 0;
        return input;
      }
      if (
        (player.action === 'block' || player.action === 'idle') &&
        absDx <= 116 &&
        simRandom(state) < (isGrandmaster ? 0.42 : 0.25)
      ) {
        ai.wantsCrouch = true;
        input.down = true;
        if (simRandom(state) < 0.6) {
          input.kickPressed = true;
        } else {
          input.heavyPressed = true;
        }
        ai.moveDir = 0;
        return input;
      }
    }

    if (
      aiFighter.isBoss &&
      aiFighter.style === 'void' &&
      state.bossPhase2Awakened &&
      !state.raid?.active &&
      aiFighter.grounded &&
      absDx >= 155 &&
      absDx <= 540 &&
      state.kuraiWaveCooldown <= 0 &&
      simRandom(state) < 0.42
    ) {
      input.heavyPressed = true;
      ai.moveDir = 0;
      return input;
    }

    if (absDx > idealRange + 42) {
      const gapSkill = pickReadySkillForRange(absDx, true);
      const gapSkillProb = isNovice ? 0.14 : isGrandmaster ? 0.46 : 0.3;
      if (gapSkill && simRandom(state) < gapSkillProb && triggerSkillSlot(gapSkill)) {
        ai.moveDir = 0;
        return input;
      }
      if (!isNovice && aiFighter.grounded && absDx > idealRange + 88 && simRandom(state) < (isGrandmaster ? 0.38 : 0.2)) {
        input.dashDir = towardPlayer;
        return input;
      }
      ai.moveDir = towardPlayer;
      const jumpProb = isNovice ? 0.06 : aiFighter.style === 'wind' ? 0.2 : 0.11;
      if (absDx > 240 && simRandom(state) < jumpProb) {
        ai.wantsJump = true;
      }
    } else if (absDx <= crowdedRange) {
      // Player is crowding close range: mix Standing/Low Kicks, Low Lights/Heavies, and Lights
      const kickChance = Math.min(
        0.68,
        (isNovice ? 0.18 : longWeaponStyle ? 0.56 : 0.34) +
          (hasIronFist && !isNovice ? 0.12 : 0),
      );
      const roll = simRandom(state);
      if (roll < kickChance) {
        input.kickPressed = true;
        ai.wantsCrouch = simRandom(state) < (isNovice ? 0.2 : 0.48);
        ai.moveDir = 0;
      } else if (!isNovice && roll < kickChance + 0.2) {
        // Low Light or Low Heavy mix-up
        ai.wantsCrouch = true;
        input.down = true;
        if (simRandom(state) < 0.65) {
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
        if (!isNovice && aiFighter.grounded && simRandom(state) < (isGrandmaster ? 0.28 : 0.14)) {
          input.dashDir = awayFromPlayer;
          return input;
        }
        ai.moveDir = awayFromPlayer;
      }
    } else if (absDx < idealRange - 44) {
      if (!isDisarmed && aiFighter.style === 'water') {
        if (simRandom(state) < (isNovice ? 0.24 : 0.45)) {
          input.lightPressed = true;
          ai.comboRemaining = pickComboCount();
        } else {
          ai.moveDir = awayFromPlayer;
        }
      } else {
        if (!isNovice && simRandom(state) < 0.26) {
          ai.wantsCrouch = true;
          input.down = true;
          input.lightPressed = true;
          return input;
        }
        if (simRandom(state) < (isNovice ? 0.35 : 0.65)) {
          input.lightPressed = true;
          ai.comboRemaining = pickComboCount();
        } else {
          ai.moveDir = awayFromPlayer;
        }
      }
    } else {
      const roll = simRandom(state);
      const heavyBias =
        (wantsLifestealFinisher ? 0.2 : 0) + (hasKeenEdge && !isNovice ? 0.08 : 0);
      if (roll < 0.36 - heavyBias * 0.5) {
        if (!isNovice && simRandom(state) < 0.34) {
          if (simRandom(state) < 0.55) {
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
          if (!isNovice && simRandom(state) < 0.36) {
            if (simRandom(state) < 0.55) {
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
        ai.wantsCrouch = simRandom(state) < 0.5;
      } else if (
        simRandom(state) <
        Math.min(
          0.68,
          (isNovice ? 0.12 : isGrandmaster ? 0.52 : 0.34) +
            (hasElementalConduit && !isNovice ? 0.12 : 0),
        )
      ) {
        const readySkill = pickReadySkillForRange(absDx, false);
        if (readySkill && triggerSkillSlot(readySkill)) {
          return input;
        }
        ai.moveDir = towardPlayer;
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
      simRandom(state) < punishChance
    ) {
      input.heavyPressed = simRandom(state) < (wantsLifestealFinisher ? 0.8 : 0.65);
      if (!input.heavyPressed) {
        input.lightPressed = true;
        ai.comboRemaining = pickComboCount();
      }
    }
  }

  if (ai.wantsBlock && ai.blockTimer > 0) {
    // Auto-Guard triggers naturally when idle or crouching; optionally step back slightly on standing guard
    if (!ai.wantsCrouch && simRandom(state) < 0.25) {
      if (awayFromPlayer === -1) input.left = true;
      else input.right = true;
    }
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
