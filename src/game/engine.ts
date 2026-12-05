import {computeAIInput, createInitialAIState} from './ai';
import {solveWorldPose} from './animations';
import {
  ARENA_WIDTH,
  AttackSpec,
  CHILL_DURATION,
  CLASH_ENERGY_BONUS,
  COMBO_LINK_WINDOW,
  CRIT_CHANCE_HEAVY,
  CRIT_CHANCE_LIGHT,
  CRIT_DAMAGE_MULTIPLIER,
  CRIT_WINDUP_BONUS,
  DEFAULT_P1_PERKS,
  DEFAULT_P2_PERKS,
  DIR_HEAVY_SPECS,
  DIR_LIGHT_SPECS,
  DIR_UNARMED_HEAVY_SPECS,
  DIR_UNARMED_LIGHT_SPECS,
  DISARM_CHANCE,
  DISARM_DURATION,
  DODGE_COOLDOWN,
  DODGE_DURATION,
  DODGE_INVULN_DURATION,
  DODGE_SPEED,
  DYNAMIC_COMBO_ENERGY_BONUS_PCT,
  ELEMENTAL_MASTER_STYLES,
  EMBER_COUNTER_DURATION,
  FIGHTER_SPECS,
  FLOOR_Y,
  GLACIAL_MIRROR_DURATION,
  GRAVITY,
  GRAPPLE_SPECS,
  HEAD_HIT_MULTIPLIER,
  INPUT_BUFFER_WINDOW,
  IRON_WILL_COOLDOWN,
  KICK_SPECS,
  KNEE_STRIKE_MAX_RANGE,
  KickVariant,
  MARTIAL_PERK_LIST,
  MIST_ZONE_DURATION,
  PERFECT_PARRY_WINDOW,
  ROUND_TIME_SECONDS,
  ROUNDS_TO_WIN,
  SKILL_COOLDOWN,
  SLOW_MO_DURATION,
  SLOW_MO_SCALE,
  STAGE_LEFT,
  STAGE_RIGHT,
  STONE_SKIN_DURATION,
  SUPER_FREEZE_DURATION,
  SWEEP_KNOCKDOWN_SPECS,
  TRAINING_RESET_DELAY,
  THROW_COOLDOWN,
  THROW_SPECS,
  UNARMED_SPECS,
  VOID_PHASE_DURATION,
  VOID_STANCE_CYCLE,
  VOID_STANCE_DURATION,
  WALL_JUMP_EDGE_MARGIN,
  getComboDamageScale,
  getKickAttackSpec,
} from './constants';
import {sound} from './sound';
import {
  AIDifficultyLevel,
  AIInputCommandKind,
  AIInputSnapshot,
  AnnouncerKind,
  ArenaStageId,
  AttackPhase,
  AttackVariant,
  BufferedCommand,
  ComboMoveCategory,
  ComboMoveTag,
  ComboStarterKind,
  ComboTracker,
  ElementStyle,
  Fighter,
  FighterAction,
  FighterCombatStats,
  GameState,
  GrappleDir,
  HUDStateSnapshot,
  InputState,
  MartialPerkId,
  MatchMode,
  Particle,
  PendingStatDeltas,
  PlayableElementStyle,
  Rect,
  Shockwave,
  SuperFreezeState,
  VoidStance,
  WeaponEnchantment,
} from './types';

const COMBO_HOLD_DURATION = 0.85;
const COMBO_FADE_DURATION = 0.35;

function createEmptyComboTracker(attackerId: 'p1' | 'p2'): ComboTracker {
  return {
    attackerId,
    hits: 0,
    totalDamage: 0,
    lastHitDamage: 0,
    scalingPct: 100,
    starterKind: 'standard',
    linkTimer: 0,
    linkMaxDuration: 0.4,
    isActive: false,
    holdTimer: 0,
    fadeTimer: 0,
    hitPulseId: 0,
    moves: [],
    moveCategories: [],
    dynamicBonusTriggered: false,
    isNewRecord: false,
  };
}

function resetComboTracker(tracker: ComboTracker) {
  tracker.hits = 0;
  tracker.totalDamage = 0;
  tracker.lastHitDamage = 0;
  tracker.scalingPct = 100;
  tracker.linkTimer = 0;
  tracker.holdTimer = 0;
  tracker.fadeTimer = 0;
  tracker.moves = [];
  tracker.moveCategories = [];
  tracker.dynamicBonusTriggered = false;
  tracker.isNewRecord = false;
}

function finalizeComboTracker(state: GameState, tracker: ComboTracker) {
  if (!tracker.isActive) return;
  tracker.isActive = false;
  tracker.linkTimer = 0;
  if (tracker.hits >= 2) {
    tracker.holdTimer = COMBO_HOLD_DURATION;
    tracker.fadeTimer = COMBO_FADE_DURATION;
    if (
      state.mode !== 'training' &&
      state.mode !== 'ai_vs_ai' &&
      tracker.attackerId === 'p1' &&
      tracker.hits > state.comboRecordBaseline
    ) {
      tracker.isNewRecord = true;
      state.comboRecordBaseline = tracker.hits;
    }
  } else {
    resetComboTracker(tracker);
  }
}

function cloneComboTracker(tracker: ComboTracker): ComboTracker {
  return {
    ...tracker,
    moves: tracker.moves.map((m) => ({...m, tags: [...m.tags]})),
    moveCategories: [...tracker.moveCategories],
  };
}

function deriveComboMoveCategory(
  attacker: Fighter,
  isSurge: boolean,
  isProjectile: boolean,
  isCounterSlash: boolean,
): ComboMoveCategory {
  if (isSurge) return 'surge';
  if (isProjectile) return 'projectile';
  if (isCounterSlash || attacker.action === 'skill') return 'skill';
  if (attacker.action === 'attack_grapple') return 'throw';
  if (attacker.action === 'attack_heavy') return 'heavy';
  if (isKickAction(attacker.action) || attacker.action === 'wakeup_kick') {
    return 'kick';
  }
  return 'light';
}

function deriveComboMoveLabel(
  attacker: Fighter,
  isSurge: boolean,
  isProjectile: boolean,
  isCounterSlash: boolean,
  moveLabelOverride?: string,
): string {
  if (moveLabelOverride) return moveLabelOverride;
  if (isSurge) return FIGHTER_SPECS[attacker.style].surgeName;
  if (isProjectile) return THROW_SPECS[attacker.style].name;
  if (isCounterSlash) return 'Counter Strike';

  const isDisarmed = attacker.disarmTimer > 0;
  if (attacker.action === 'attack_light') {
    switch (attacker.attackVariant) {
      case 'forward':
        return isDisarmed ? 'Fwd Lunge' : 'Fwd Light';
      case 'up':
        return isDisarmed ? 'Rising Upper' : 'Up Anti-Air';
      case 'down':
        return isDisarmed ? 'Low Poke' : 'Low Light';
      case 'air':
        return isDisarmed ? 'Air Jab' : 'Air Light';
      default:
        if (attacker.comboStep === 3) {
          return isDisarmed ? 'Palm Finisher' : 'Combo Finisher';
        }
        if (attacker.comboStep === 2) {
          return isDisarmed ? 'Cross Hook' : 'Light II';
        }
        return isDisarmed ? 'Quick Jab' : 'Light Strike';
    }
  }

  if (attacker.action === 'attack_heavy') {
    switch (attacker.attackVariant) {
      case 'forward':
        return isDisarmed ? 'Fwd Charge' : 'Fwd Heavy';
      case 'up':
        return isDisarmed ? 'Sky Uppercut' : 'Up Heavy';
      case 'down':
        return 'Low Sweep';
      case 'air':
        return isDisarmed ? 'Air Smash' : 'Air Heavy';
      default:
        return isDisarmed ? 'Heavy Blow' : 'Heavy Strike';
    }
  }

  if (attacker.action === 'kick_stand') {
    if (attacker.comboStep === 3) return 'Crescent Axe';
    if (attacker.comboStep === 2) return 'Roundhouse';
    return 'Snap Kick';
  }
  if (attacker.action === 'kick_knee') return 'Knee Strike';
  if (attacker.action === 'kick_back_heel') return 'Back Heel';
  if (attacker.action === 'kick_sweep') return 'Low Sweep';
  if (attacker.action === 'kick_handstand_sweep') return 'Windmill Sweep';
  if (attacker.action === 'kick_jump') return 'Flying Kick';
  if (attacker.action === 'kick_backflip') return 'Backflip Kick';
  if (attacker.action === 'kick_wall_jump') return 'Wall-Jump Kick';
  if (attacker.action === 'wakeup_kick') return 'Wakeup Kick';
  return 'Strike';
}

function getDefenderRemainingStun(defender: Fighter): number {
  if (defender.action === 'hitstun') {
    return Math.max(0, defender.actionDuration - defender.actionTime);
  }
  if (defender.action === 'stunned') {
    return Math.max(0, defender.stunTimer);
  }
  if (defender.action === 'knockdown' && defender.knockdownPhase === 'trip') {
    return Math.max(0.08, 0.25 - defender.actionTime);
  }
  return 0;
}

function enterWinnerVictoryPose(
  state: GameState,
  winner: Fighter,
  loser: Fighter,
) {
  winner.action = 'victory';
  winner.actionTime = 0;
  winner.attackPhase = 'none';
  winner.disarmTimer = 0;
  winner.vx = 0;
  winner.vy = 0;
  winner.y = FLOOR_Y;
  winner.grounded = true;
  if (Math.abs(loser.x - winner.x) > 24) {
    winner.facing = loser.x >= winner.x ? 1 : -1;
  } else {
    winner.facing = winner.x < ARENA_WIDTH * 0.5 ? 1 : -1;
  }
  if (winner.style === 'fire' && !state.victoryPosePlayedSfx) {
    state.victoryPosePlayedSfx = true;
    sound.playKatanaSheathe(0.28);
  }
}

const AI_INPUT_FLASH_DURATION = 0.2;
const AI_INPUT_HISTORY_LIMIT = 5;

function createEmptyAIInputSnapshot(): AIInputSnapshot {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    guard: false,
    dodgeDir: 0,
    lightTimer: 0,
    heavyTimer: 0,
    kickTimer: 0,
    grappleTimer: 0,
    throwTimer: 0,
    skillTimer: 0,
    surgeTimer: 0,
    dodgeTimer: 0,
    pulseSeq: 0,
    history: [],
  };
}

function cloneAIInputSnapshot(snap: AIInputSnapshot): AIInputSnapshot {
  return {
    ...snap,
    history: snap.history.map((entry) => ({...entry})),
  };
}

function getDirectionArrow(input: InputState): string {
  if (input.up && input.right) return '↗';
  if (input.up && input.left) return '↖';
  if (input.down && input.right) return '↘';
  if (input.down && input.left) return '↙';
  if (input.up) return '↑';
  if (input.down) return '↓';
  if (input.left) return '←';
  if (input.right) return '→';
  return '';
}

function recordAIInputFrame(
  state: GameState,
  log: AIInputSnapshot,
  input: InputState,
  fighter: Fighter,
  dt: number,
  active: boolean,
) {
  log.lightTimer = Math.max(0, log.lightTimer - dt);
  log.heavyTimer = Math.max(0, log.heavyTimer - dt);
  log.kickTimer = Math.max(0, log.kickTimer - dt);
  log.grappleTimer = Math.max(0, log.grappleTimer - dt);
  log.throwTimer = Math.max(0, log.throwTimer - dt);
  log.skillTimer = Math.max(0, log.skillTimer - dt);
  log.surgeTimer = Math.max(0, log.surgeTimer - dt);
  log.dodgeTimer = Math.max(0, log.dodgeTimer - dt);
  if (log.dodgeTimer === 0) {
    log.dodgeDir = 0;
  }

  for (let i = 0; i < log.history.length; i++) {
    log.history[i].age += dt;
  }

  if (!active) {
    log.left = false;
    log.right = false;
    log.up = false;
    log.down = false;
    log.guard = false;
    return;
  }

  const holdingBack =
    (fighter.facing === 1 && input.left && !input.right) ||
    (fighter.facing === -1 && input.right && !input.left);
  log.left = input.left;
  log.right = input.right;
  log.up = input.up;
  log.down = input.down;
  log.guard =
    fighter.action === 'block' ||
    fighter.blockFlashTimer > 0 ||
    (holdingBack && input.down && fighter.grounded);

  const pushCmd = (label: string, kind: AIInputCommandKind) => {
    state.aiInputSeq += 1;
    log.pulseSeq = state.aiInputSeq;
    log.history.unshift({
      id: state.aiInputSeq,
      label,
      kind,
      age: 0,
    });
    if (log.history.length > AI_INPUT_HISTORY_LIMIT) {
      log.history.length = AI_INPUT_HISTORY_LIMIT;
    }
  };

  const dirArrow = getDirectionArrow(input);
  const withDir = (name: string) => (dirArrow ? `${dirArrow} + ${name}` : name);

  if (input.surgePressed) {
    log.surgeTimer = AI_INPUT_FLASH_DURATION + 0.12;
    pushCmd('SURGE', 'surge');
  }
  if (input.skillPressed) {
    log.skillTimer = AI_INPUT_FLASH_DURATION + 0.06;
    pushCmd('SKILL', 'skill');
  }
  if (input.throwPressed) {
    log.throwTimer = AI_INPUT_FLASH_DURATION;
    pushCmd('WEAPON', 'throw');
  }
  if (input.grapplePressed) {
    log.grappleTimer = AI_INPUT_FLASH_DURATION;
    const isTech =
      fighter.action === 'thrown' && fighter.grapplePhase === 'hold';
    pushCmd(isTech ? 'THROW TECH' : withDir('THROW'), 'grapple');
  }
  if (input.heavyPressed) {
    log.heavyTimer = AI_INPUT_FLASH_DURATION;
    pushCmd(withDir('HEAVY'), 'heavy');
  }
  if (input.kickPressed) {
    log.kickTimer = AI_INPUT_FLASH_DURATION;
    pushCmd(withDir('KICK'), 'kick');
  }
  if (input.lightPressed) {
    log.lightTimer = AI_INPUT_FLASH_DURATION;
    pushCmd(withDir('LIGHT'), 'light');
  }
  if (input.dodgeDir !== 0) {
    log.dodgeDir = input.dodgeDir;
    log.dodgeTimer = AI_INPUT_FLASH_DURATION;
    pushCmd(input.dodgeDir === 1 ? 'DODGE →' : 'DODGE ←', 'dodge');
  }
}

export function isCinematicMoment(state: GameState): boolean {
  return (
    (state.phase === 'ROUND_INTRO' && state.introActive) ||
    state.superFreeze !== null ||
    state.slowMoTimer > 0
  );
}

const INTRO_ENTRANCE_DURATION = 1.8;
const ROUND1_POST_INTRO_DURATION = 0.92;

function resetFighterToIntroAnchor(f: Fighter) {
  f.x = f.id === 'p1' ? 360 : 920;
  f.y = FLOOR_Y;
  f.vx = 0;
  f.vy = 0;
  f.facing = f.id === 'p1' ? 1 : -1;
  f.grounded = true;
  f.action = 'idle';
  f.actionTime = 0;
  f.actionDuration = 0;
  f.attackPhase = 'none';
  f.buffer = null;
  f.weaponTrail = [];
  f.offhandTrail = [];
  f.kickTrail = [];
}

function finishRound1IntroPose(state: GameState) {
  state.introActive = false;
  state.cameraZoom = 1;
  state.cameraTargetZoom = 1;
  state.cameraFocusX = ARENA_WIDTH * 0.5;
  state.cameraFocusY = FLOOR_Y - 120;
  resetFighterToIntroAnchor(state.p1);
  resetFighterToIntroAnchor(state.p2);
}

export function skipRound1Intro(state: GameState): boolean {
  if (state.phase !== 'ROUND_INTRO' || !state.introActive) {
    return false;
  }
  finishRound1IntroPose(state);
  state.introElapsed = state.introDuration;
  state.introSfxTriggered = true;
  state.introThudDoneP1 = true;
  state.introThudDoneP2 = true;
  state.introSparkDoneP1 = true;
  state.introSparkDoneP2 = true;
  state.shakeTimer = 0;
  state.shakeIntensity = 0;
  state.phase = 'FIGHTING';
  state.phaseTimer = 0;
  state.bannerText = '';
  state.bannerSubtext = '';
  sound.playGong(false, state.isBossMatch);
  return true;
}

function spawnIntroParticlesForFighter(state: GameState, f: Fighter, p: number) {
  const bx = f.x;
  const dir = f.facing;
  if (f.style === 'fire' && p < 0.78) {
    state.particles.push({
      x: bx + (Math.random() - 0.5) * 72,
      y: FLOOR_Y - 8 - Math.random() * 90,
      vx: (Math.random() - 0.5) * 34,
      vy: -85 - Math.random() * 80,
      size: 2.2 + Math.random() * 2.4,
      color: Math.random() < 0.45 ? '#fde047' : '#ff6a1f',
      alpha: 0.92,
      life: 0.5 + Math.random() * 0.35,
      maxLife: 0.85,
      gravity: -40,
      kind: 'ember',
    });
  } else if (f.style === 'earth' && p >= 0.27 && p < 0.62) {
    const side = Math.random() < 0.5 ? -1 : 1;
    state.particles.push({
      x: bx + side * (16 + Math.random() * 44),
      y: FLOOR_Y - 4,
      vx: side * (45 + Math.random() * 75),
      vy: -32 - Math.random() * 45,
      size: 2.5 + Math.random() * 2.6,
      color: Math.random() < 0.5 ? '#d97706' : '#d6c09c',
      alpha: 0.8,
      life: 0.42 + Math.random() * 0.26,
      maxLife: 0.68,
      gravity: 170,
      kind: 'rock',
    });
  } else if (f.style === 'water' && p < 0.74) {
    const ang = p * Math.PI * 6 + Math.random() * 1.2;
    state.particles.push({
      x: bx + Math.cos(ang) * 44,
      y: FLOOR_Y - 14 - Math.random() * 130,
      vx: -Math.sin(ang) * 58,
      vy: -55 - Math.random() * 45,
      size: 2.4 + Math.random() * 2.2,
      color: Math.random() < 0.5 ? '#22d3ee' : '#cffafe',
      alpha: 0.88,
      life: 0.52 + Math.random() * 0.28,
      maxLife: 0.8,
      gravity: 55,
      kind: 'droplet',
    });
  } else if (f.style === 'wind' && p < 0.68) {
    state.particles.push({
      x: bx - dir * (65 + Math.random() * 35),
      y: FLOOR_Y - 22 - Math.random() * 135,
      vx: dir * (190 + Math.random() * 130),
      vy: (Math.random() - 0.5) * 42,
      size: 3.4 + Math.random() * 2.4,
      color: Math.random() < 0.5 ? '#34d399' : '#a7f3d0',
      alpha: 0.88,
      life: 0.42 + Math.random() * 0.24,
      maxLife: 0.66,
      gravity: -18,
      kind: 'wind',
    });
  } else if (f.style === 'lightning' && (p < 0.36 || (p >= 0.64 && p < 0.86))) {
    state.particles.push({
      x: bx + (Math.random() - 0.5) * 66,
      y: p < 0.36 ? FLOOR_Y - Math.random() * 240 : FLOOR_Y - 10 - Math.random() * 42,
      vx: (Math.random() - 0.5) * 140,
      vy: -40 - Math.random() * 90,
      size: 2 + Math.random() * 2.1,
      color: Math.random() < 0.5 ? '#e9d5ff' : '#a855f7',
      alpha: 0.95,
      life: 0.24 + Math.random() * 0.2,
      maxLife: 0.44,
      gravity: 110,
      kind: 'spark',
    });
  } else if (f.style === 'ice' && p < 0.72) {
    state.particles.push({
      x: bx - dir * (12 + Math.random() * 95),
      y: FLOOR_Y - 4 - Math.random() * 28,
      vx: -dir * (20 + Math.random() * 35),
      vy: -18 - Math.random() * 30,
      size: 2.3 + Math.random() * 2.1,
      color: Math.random() < 0.5 ? '#e0f2fe' : '#38bdf8',
      alpha: 0.9,
      life: 0.5 + Math.random() * 0.28,
      maxLife: 0.78,
      gravity: -8,
      kind: 'droplet',
    });
  } else if (f.style === 'light' && p < 0.84) {
    state.particles.push({
      x: bx + (Math.random() - 0.5) * 92,
      y: FLOOR_Y - 24 - Math.random() * 220,
      vx: (Math.random() - 0.5) * 18,
      vy: 28 + Math.random() * 35,
      size: 2.1 + Math.random() * 2.2,
      color: Math.random() < 0.5 ? '#fef9c3' : '#facc15',
      alpha: 0.82,
      life: 0.6 + Math.random() * 0.32,
      maxLife: 0.92,
      gravity: -12,
      kind: 'ember',
    });
  } else if (f.style === 'void' && p < 0.72) {
    state.particles.push({
      x: bx + (Math.random() - 0.5) * 86,
      y: FLOOR_Y - 230 + (Math.random() - 0.5) * 38 + p * 120,
      vx: (Math.random() - 0.5) * 42,
      vy: -24 + Math.random() * 58,
      size: 2.4 + Math.random() * 2.4,
      color: Math.random() < 0.5 ? '#e879f9' : '#9333ea',
      alpha: 0.88,
      life: 0.48 + Math.random() * 0.28,
      maxLife: 0.76,
      gravity: -10,
      kind: 'ember',
    });
  }
}

function spawnVictoryParticles(
  state: GameState,
  winner: Fighter,
  realDt: number,
) {
  state.victoryParticleTimer -= realDt;
  if (state.victoryParticleTimer > 0) return;

  if (winner.style === 'fire') {
    state.victoryParticleTimer = 0.09;
    state.particles.push({
      x: winner.x + (Math.random() - 0.5) * 68,
      y: FLOOR_Y - 12 - Math.random() * 110,
      vx: (Math.random() - 0.5) * 28,
      vy: -75 - Math.random() * 65,
      size: 2.4 + Math.random() * 2.2,
      color: Math.random() < 0.5 ? '#ff6a1f' : '#fde047',
      alpha: 0.9,
      life: 0.75 + Math.random() * 0.4,
      maxLife: 1.15,
      gravity: -35,
      kind: 'ember',
    });
  } else if (winner.style === 'earth') {
    state.victoryParticleTimer = 0.14;
    const plantX = winner.x + winner.facing * 52;
    if (winner.actionTime >= 0.34 && winner.actionTime < 0.52) {
      state.particles.push({
        x: plantX,
        y: FLOOR_Y - 4,
        vx: 0,
        vy: 0,
        size: 16,
        color: '#fbbf24',
        alpha: 0.85,
        life: 0.32,
        maxLife: 0.32,
        gravity: 0,
        kind: 'ring',
      });
    }
    const dir = Math.random() < 0.5 ? -1 : 1;
    state.particles.push({
      x: plantX + dir * (6 + Math.random() * 14),
      y: FLOOR_Y - 4,
      vx: dir * (38 + Math.random() * 55),
      vy: -22 - Math.random() * 28,
      size: 2.5 + Math.random() * 2.2,
      color: Math.random() < 0.5 ? '#f59e0b' : '#fde68a',
      alpha: 0.82,
      life: 0.55 + Math.random() * 0.25,
      maxLife: 0.8,
      gravity: 90,
      kind: 'rock',
    });
  } else if (winner.style === 'water') {
    state.victoryParticleTimer = 0.085;
    state.particles.push({
      x: winner.x + (Math.random() - 0.5) * 74,
      y: FLOOR_Y - 18 - Math.random() * 135,
      vx: (Math.random() - 0.5) * 24,
      vy: -26 - Math.random() * 34,
      size: 2.6 + Math.random() * 2.2,
      color: Math.random() < 0.5 ? '#06b6d4' : '#a5f3fc',
      alpha: 0.88,
      life: 0.75 + Math.random() * 0.35,
      maxLife: 1.1,
      gravity: 32,
      kind: 'droplet',
    });
  } else if (winner.style === 'wind') {
    state.victoryParticleTimer = 0.08;
    const ang = state.elapsed * 4.2 + Math.random() * 1.4;
    state.particles.push({
      x: winner.x + Math.cos(ang) * 42,
      y: FLOOR_Y - 30 - Math.random() * 88,
      vx: -Math.sin(ang) * 95,
      vy: -28 - Math.random() * 30,
      size: 3.6 + Math.random() * 2.2,
      color: Math.random() < 0.5 ? '#34d399' : '#a7f3d0',
      alpha: 0.85,
      life: 0.65 + Math.random() * 0.3,
      maxLife: 0.95,
      gravity: -15,
      kind: 'wind',
    });
  } else if (winner.style === 'lightning') {
    state.victoryParticleTimer = 0.08;
    state.particles.push({
      x: winner.x + (Math.random() - 0.5) * 86,
      y: FLOOR_Y - 115 + (Math.random() - 0.5) * 52,
      vx: (Math.random() - 0.5) * 90,
      vy: (Math.random() - 0.5) * 90,
      size: 2.2 + Math.random() * 1.8,
      color: Math.random() < 0.5 ? '#a855f7' : '#e9d5ff',
      alpha: 0.95,
      life: 0.24 + Math.random() * 0.16,
      maxLife: 0.4,
      gravity: 0,
      kind: 'spark',
    });
  } else if (winner.style === 'ice') {
    state.victoryParticleTimer = 0.085;
    state.particles.push({
      x: winner.x + (Math.random() - 0.5) * 88,
      y: FLOOR_Y - 175 - Math.random() * 35,
      vx: (Math.random() - 0.5) * 26,
      vy: 38 + Math.random() * 38,
      size: 2.4 + Math.random() * 2.2,
      color: Math.random() < 0.5 ? '#7dd3fc' : '#e0f2fe',
      alpha: 0.9,
      life: 0.95 + Math.random() * 0.4,
      maxLife: 1.35,
      gravity: 14,
      kind: 'droplet',
    });
  } else if (winner.style === 'light') {
    state.victoryParticleTimer = 0.095;
    state.particles.push({
      x: winner.x + (Math.random() - 0.5) * 66,
      y: FLOOR_Y - 24 - Math.random() * 125,
      vx: (Math.random() - 0.5) * 18,
      vy: -42 - Math.random() * 38,
      size: 2.4 + Math.random() * 2,
      color: Math.random() < 0.5 ? '#facc15' : '#fef08a',
      alpha: 0.9,
      life: 0.8 + Math.random() * 0.35,
      maxLife: 1.15,
      gravity: -20,
      kind: 'ember',
    });
  } else {
    state.victoryParticleTimer = 0.085;
    state.particles.push({
      x: winner.x + (Math.random() - 0.5) * 84,
      y: FLOOR_Y - 16 - Math.random() * 140,
      vx: (Math.random() - 0.5) * 32,
      vy: -56 - Math.random() * 52,
      size: 2.8 + Math.random() * 2.4,
      color: Math.random() < 0.5 ? '#c026d3' : '#e879f9',
      alpha: 0.88,
      life: 0.72 + Math.random() * 0.36,
      maxLife: 1.08,
      gravity: -24,
      kind: 'ember',
    });
  }
}

function isKickAction(action: FighterAction): action is KickVariant {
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

function isAerialKickAction(action: FighterAction): boolean {
  return (
    action === 'kick_jump' ||
    action === 'kick_backflip' ||
    action === 'kick_wall_jump'
  );
}

function createFighter(
  id: 'p1' | 'p2',
  style: ElementStyle,
  enchantment: WeaponEnchantment,
  isAI: boolean,
  x: number,
  facing: 1 | -1,
  roundsWon = 0,
  initialStance: VoidStance = 'fire',
  perks: [MartialPerkId, MartialPerkId] = DEFAULT_P1_PERKS,
  secondWindUsed = false,
  isBoss = false,
): Fighter {
  const spec = FIGHTER_SPECS[style];
  const maxHp = isBoss ? 125 : spec.maxHp;
  return {
    id,
    name: spec.name.toUpperCase(),
    style,
    enchantment,
    isAI,
    isBoss,
    x,
    y: FLOOR_Y,
    vx: 0,
    vy: 0,
    facing,
    grounded: true,
    hp: maxHp,
    displayHp: maxHp,
    maxHp,
    energy: 0,
    maxEnergy: 100,
    roundsWon,
    action: 'idle',
    actionTime: 0,
    actionDuration: 0,
    attackPhase: 'none',
    hasHitCurrentAttack: false,
    stunTimer: 0,
    blockFlashTimer: 0,
    hitFlashTimer: 0,
    ironWillCooldown: 0,
    ironWillFlashTimer: 0,
    voidStance: initialStance,
    voidStanceTimer: VOID_STANCE_DURATION,
    voidStanceFlashTimer: isBoss ? 0.5 : 0,
    disarmTimer: 0,
    disarmFlashTimer: 0,
    bossDisarmedThisRound: false,
    clashPushTimer: 0,
    clashPushVx: 0,
    attackVariant: 'neutral',
    airHeavyDiving: false,
    comboStep: 1,
    comboLinkTimer: 0,
    comboQueued: false,
    kickComboQueued: false,
    lastMoveHitConnected: false,
    dynamicCancelSmearTimer: 0,
    wallJumpCooldown: 0,
    grapplePhase: 'none',
    grappleDir: 'forward',
    grappleTechWindow: 0,
    grappleSlammed: false,
    grappleStartX: x,
    grappleTargetX: x,
    knockdownPhase: 'none',
    knockdownSlammed: false,
    knockdownWakeupChoice: 'none',
    knockdownRollDir: 1,
    dodgeCooldown: 0,
    throwCooldown: 0,
    invulnTimer: 0,
    dodgeDir: facing,
    dodgeAfterimagesLeft: 0,
    dodgeAfterimageTimer: 0,
    surgeDashStartX: x,
    surgeDashTargetX: x,
    surgeTriggeredSpawn: false,
    perks: [...perks] as [MartialPerkId, MartialPerkId],
    skillCooldown: 0,
    counterStanceTimer: 0,
    counterFlashTimer: 0,
    stoneArmorTimer: 0,
    stoneTremorCooldown: 0,
    mistSlowTimer: 0,
    voidPhaseTimer: 0,
    voidPhaseBurstDone: false,
    glacialMirrorTimer: 0,
    glacialMirrorFlashTimer: 0,
    chillTimer: 0,
    voltDashDone: false,
    solarFlareFlashTimer: 0,
    canExtraAirJump: false,
    wasUpHeld: false,
    wasHoldingAway: false,
    awayHoldDuration: 99,
    secondWindUsed,
    secondWindFlashTimer: 0,
    parryFlashTimer: 0,
    buffer: null,
    weaponTrail: [],
    offhandTrail: [],
    kickTrail: [],
  };
}

function pickRandomPerks(): [MartialPerkId, MartialPerkId] {
  const pool = [...MARTIAL_PERK_LIST];
  const firstIdx = Math.floor(Math.random() * pool.length);
  const first = pool.splice(firstIdx, 1)[0];
  const second = pool[Math.floor(Math.random() * pool.length)];
  return [first, second];
}

function createEmptyCombatStats(): {
  p1: FighterCombatStats;
  p2: FighterCombatStats;
} {
  return {
    p1: {hitsLanded: 0, criticalHits: 0, weaponDisarms: 0, highestCombo: 0},
    p2: {hitsLanded: 0, criticalHits: 0, weaponDisarms: 0, highestCombo: 0},
  };
}

export function createMatchState(
  p1Style: ElementStyle,
  p2Style: ElementStyle,
  p1Enchantment: WeaponEnchantment = 'lifesteal',
  p2Enchantment: WeaponEnchantment = 'overcharge',
  mode: MatchMode = 'versus',
  options?: {
    arcadeStage?: number;
    aiDifficulty?: number;
    aiDifficultyLevel?: AIDifficultyLevel;
    ai1DifficultyLevel?: AIDifficultyLevel;
    ai2DifficultyLevel?: AIDifficultyLevel;
    roundsToWin?: number;
    arena?: ArenaStageId;
    p1Perks?: [MartialPerkId, MartialPerkId];
    p2Perks?: [MartialPerkId, MartialPerkId];
    isBoss?: boolean;
    initialHighestCombo?: number;
  },
): GameState {
  const isTraining = mode === 'training';
  const isLocalPvP = mode === 'local_pvp';
  const isAiVsAi = mode === 'ai_vs_ai';
  const isSurvival = mode === 'survival';
  const arcadeStage = options?.arcadeStage ?? 0;
  const isBossMatch = Boolean(
    options?.isBoss ?? (mode === 'arcade' && arcadeStage === 5 && p2Style === 'void'),
  );
  const aiDifficultyLevel: AIDifficultyLevel = isSurvival
    ? 'novice'
    : mode === 'versus' || mode === 'arcade'
      ? (options?.aiDifficultyLevel ?? 'master')
      : isAiVsAi
        ? (options?.ai2DifficultyLevel ?? options?.aiDifficultyLevel ?? 'master')
        : 'master';
  const ai1DifficultyLevel: AIDifficultyLevel = isAiVsAi
    ? (options?.ai1DifficultyLevel ?? 'master')
    : aiDifficultyLevel;
  const ai2DifficultyLevel: AIDifficultyLevel = isAiVsAi
    ? (options?.ai2DifficultyLevel ?? 'master')
    : aiDifficultyLevel;
  const aiDifficulty = isSurvival
    ? 1
    : (options?.aiDifficulty ?? (isBossMatch ? 5 : 2));
  const roundsToWin =
    mode === 'arcade'
      ? ROUNDS_TO_WIN
      : isSurvival
        ? 1
        : (options?.roundsToWin ?? ROUNDS_TO_WIN);
  const arena: ArenaStageId =
    options?.arena ?? (isBossMatch ? 'void_eclipse' : 'sunset');
  const p1Perks = options?.p1Perks ?? DEFAULT_P1_PERKS;
  const p2Perks = options?.p2Perks ?? DEFAULT_P2_PERKS;

  const p2 = createFighter(
    'p2',
    p2Style,
    p2Enchantment,
    !isLocalPvP,
    920,
    -1,
    0,
    'fire',
    p2Perks,
    false,
    isBossMatch,
  );
  const p1 = createFighter(
    'p1',
    p1Style,
    p1Enchantment,
    isAiVsAi,
    360,
    1,
    0,
    'fire',
    p1Perks,
    false,
  );
  if (isTraining) {
    p1.energy = p1.maxEnergy;
    p2.energy = p2.maxEnergy;
  }

  const round1Subtext = isTraining
    ? ''
    : isBossMatch
      ? 'FINAL STAGE · THE VOID MASTER'
      : isSurvival
        ? 'ENDLESS SURVIVAL · BOUT 1'
        : mode === 'arcade'
          ? `STAGE ${arcadeStage} · ROUND 1`
          : isLocalPvP
            ? 'LOCAL 2-PLAYER · ROUND 1'
            : isAiVsAi
              ? 'AI SPECTATOR · ROUND 1'
              : 'ROUND 1';

  const hasRound1Intro = !isTraining;
  if (hasRound1Intro) {
    p1.action = 'intro';
    p1.actionTime = 0;
    p1.actionDuration = INTRO_ENTRANCE_DURATION;
    p2.action = 'intro';
    p2.actionTime = 0;
    p2.actionDuration = INTRO_ENTRANCE_DURATION;
  }

  return {
    mode,
    arena,
    arcadeStage,
    survivalStreak: 0,
    aiDifficulty,
    aiDifficultyLevel,
    ai1DifficultyLevel,
    ai2DifficultyLevel,
    roundsToWin,
    isBossMatch,
    phase: isTraining ? 'FIGHTING' : 'ROUND_INTRO',
    roundNumber: 1,
    roundTimer: ROUND_TIME_SECONDS,
    phaseTimer: isTraining ? 0 : INTRO_ENTRANCE_DURATION + ROUND1_POST_INTRO_DURATION,
    elapsed: 0,
    stageElapsed: 0,
    hitStopTimer: 0,
    shakeTimer: 0,
    shakeIntensity: 0,
    slowMoTimer: 0,
    slowMoDuration: SLOW_MO_DURATION,
    cameraZoom: hasRound1Intro ? 1.06 : 1,
    cameraTargetZoom: 1,
    cameraFocusX: ARENA_WIDTH * 0.5,
    cameraFocusY: FLOOR_Y - 120,
    superFreeze: null,
    introActive: hasRound1Intro,
    introElapsed: 0,
    introDuration: INTRO_ENTRANCE_DURATION,
    introSfxTriggered: false,
    introParticleTimer: 0,
    introThudDoneP1: false,
    introThudDoneP2: false,
    introSparkDoneP1: false,
    introSparkDoneP2: false,
    bannerText: isTraining
      ? ''
      : isLocalPvP
        ? `P1 — ${p1.name} VS P2 — ${p2.name}`
        : isAiVsAi
          ? `AI 1 — ${p1.name} VS AI 2 — ${p2.name}`
          : `${p1.name} VS ${p2.name}`,
    bannerSubtext: round1Subtext,
    isPerfectRoundBanner: false,
    announcer: null,
    announcerSeq: 0,
    firstStrikeAwarded: false,
    p1ComboHits: 0,
    p1UnstoppableShownForCombo: false,
    p2ComboHits: 0,
    p2UnstoppableShownForCombo: false,
    pendingStats: {
      criticalHits: 0,
      weaponDisarms: 0,
      perfectRounds: 0,
      maxCombo: 0,
      bestSurvivalStreak: 0,
      matchResult: null,
    },
    combatStats: createEmptyCombatStats(),
    matchStatsRecorded: false,
    disarmBannerText: '',
    disarmBannerTimer: 0,
    winnerId: null,
    victoryPosePlayedSfx: false,
    victoryParticleTimer: 0,
    training: {
      infiniteHealth: true,
      infiniteEnergy: true,
      dummyBehavior: 'stand',
      showHitboxes: false,
      forceCritDisarm: false,
      instantSkillCooldown: false,
      damageScalingEnabled: true,
    },
    trainingRefillTimer: 0,
    comboRecordBaseline: Math.max(
      0,
      Math.floor(options?.initialHighestCombo ?? 0),
    ),
    combo: createEmptyComboTracker('p1'),
    p1Combo: createEmptyComboTracker('p1'),
    p2Combo: createEmptyComboTracker('p2'),
    p1,
    p2,
    ai: createInitialAIState(),
    ai1: createInitialAIState(),
    ai1InputLog: createEmptyAIInputSnapshot(),
    ai2InputLog: createEmptyAIInputSnapshot(),
    aiInputSeq: 0,
    shockwaves: [],
    droppedWeapons: [],
    mistZones: [],
    particles: [],
    afterimages: [],
    floatingTexts: [],
    nextEntityId: 1,
  };
}

export function drainPendingStats(state: GameState): PendingStatDeltas | null {
  if (
    state.mode !== 'versus' &&
    state.mode !== 'arcade' &&
    state.mode !== 'survival'
  ) {
    state.pendingStats = {
      criticalHits: 0,
      weaponDisarms: 0,
      perfectRounds: 0,
      maxCombo: 0,
      bestSurvivalStreak: 0,
      matchResult: null,
    };
    return null;
  }
  const p = state.pendingStats;
  if (
    p.criticalHits === 0 &&
    p.weaponDisarms === 0 &&
    p.perfectRounds === 0 &&
    p.maxCombo === 0 &&
    p.bestSurvivalStreak === 0 &&
    p.matchResult === null
  ) {
    return null;
  }
  const snapshot: PendingStatDeltas = {...p};
  state.pendingStats = {
    criticalHits: 0,
    weaponDisarms: 0,
    perfectRounds: 0,
    maxCombo: 0,
    bestSurvivalStreak: 0,
    matchResult: null,
  };
  return snapshot;
}

function resetForNextRound(state: GameState) {
  const p1Style = state.p1.style;
  const p2Style = state.p2.style;
  const p1Enchantment = state.p1.enchantment;
  const p2Enchantment = state.p2.enchantment;
  const p1Perks = state.p1.perks;
  const p2Perks = state.p2.perks;
  const p1SecondWindUsed = state.p1.secondWindUsed;
  const p2SecondWindUsed = state.p2.secondWindUsed;
  const p1Wins = state.p1.roundsWon;
  const p2Wins = state.p2.roundsWon;
  const isSurvival = state.mode === 'survival';
  const p1Energy = isSurvival ? state.p1.energy : Math.min(40, state.p1.energy * 0.5);
  const p2Energy = isSurvival ? state.p2.energy : Math.min(40, state.p2.energy * 0.5);
  const savedSurvivalHp = state.p1.hp;
  const nextBossStance =
    VOID_STANCE_CYCLE[
      (VOID_STANCE_CYCLE.indexOf(state.p2.voidStance) + 1) %
        VOID_STANCE_CYCLE.length
    ];

  const isLocalPvP = state.mode === 'local_pvp';
  const isAiVsAi = state.mode === 'ai_vs_ai';
  state.p1 = createFighter(
    'p1',
    p1Style,
    p1Enchantment,
    isAiVsAi,
    360,
    1,
    p1Wins,
    'fire',
    p1Perks,
    p1SecondWindUsed,
  );
  state.p2 = createFighter(
    'p2',
    p2Style,
    p2Enchantment,
    !isLocalPvP,
    920,
    -1,
    p2Wins,
    nextBossStance,
    p2Perks,
    p2SecondWindUsed,
    state.isBossMatch,
  );
  if (isSurvival) {
    state.p1.hp = Math.max(1, savedSurvivalHp);
    state.p1.displayHp = state.p1.hp;
  }
  state.p1.energy = p1Energy;
  state.p2.energy = p2Energy;
  state.ai = createInitialAIState();
  state.ai1 = createInitialAIState();
  state.ai1InputLog = createEmptyAIInputSnapshot();
  state.ai2InputLog = createEmptyAIInputSnapshot();
  state.shockwaves = [];
  state.droppedWeapons = [];
  state.mistZones = [];
  state.particles = [];
  state.afterimages = [];
  state.floatingTexts = [];
  state.isPerfectRoundBanner = false;
  state.announcer = null;
  state.firstStrikeAwarded = false;
  state.p1ComboHits = 0;
  state.p1UnstoppableShownForCombo = false;
  state.p2ComboHits = 0;
  state.p2UnstoppableShownForCombo = false;
  state.disarmBannerText = '';
  state.disarmBannerTimer = 0;
  state.victoryPosePlayedSfx = false;
  state.victoryParticleTimer = 0;
  state.p1Combo = createEmptyComboTracker('p1');
  state.p2Combo = createEmptyComboTracker('p2');
  state.combo = createEmptyComboTracker('p1');
  state.slowMoTimer = 0;
  state.cameraZoom = 1;
  state.cameraTargetZoom = 1;
  state.superFreeze = null;
  state.introActive = false;
  state.introElapsed = 0;
  state.introSfxTriggered = false;
  state.introParticleTimer = 0;
  state.introThudDoneP1 = false;
  state.introThudDoneP2 = false;
  state.introSparkDoneP1 = false;
  state.introSparkDoneP2 = false;
  state.roundTimer = ROUND_TIME_SECONDS;
  state.phase = 'ROUND_INTRO';
  state.phaseTimer = 1.5;
  state.bannerText = isSurvival ? `BOUT ${state.survivalStreak + 1}` : `ROUND ${state.roundNumber}`;
  state.bannerSubtext = state.isBossMatch ? `${nextBossStance.toUpperCase()} STANCE` : 'READY';
}

const SURVIVAL_ENCHANTMENTS: WeaponEnchantment[] = [
  'lifesteal',
  'overcharge',
  'iron_will',
];

function advanceSurvivalBout(state: GameState) {
  state.survivalStreak += 1;
  state.pendingStats.bestSurvivalStreak = Math.max(
    state.pendingStats.bestSurvivalStreak,
    state.survivalStreak,
  );

  const p1 = state.p1;
  const restoredHp = Math.min(
    p1.maxHp,
    Math.max(1, Math.round(p1.hp + p1.maxHp * 0.25)),
  );
  const carriedEnergy = p1.energy;

  const candidates = ELEMENTAL_MASTER_STYLES.filter((s) => s !== state.p2.style);
  const nextStyle: PlayableElementStyle =
    candidates[Math.floor(Math.random() * candidates.length)] ??
    ELEMENTAL_MASTER_STYLES[0];
  const nextEnchantment =
    SURVIVAL_ENCHANTMENTS[
      Math.floor(Math.random() * SURVIVAL_ENCHANTMENTS.length)
    ];

  const tier = Math.floor(state.survivalStreak / 3);
  state.aiDifficulty = Math.min(5, 1 + tier);
  state.aiDifficultyLevel =
    tier === 0 ? 'novice' : tier <= 2 ? 'master' : 'grandmaster';

  state.p1 = createFighter(
    'p1',
    p1.style,
    p1.enchantment,
    false,
    360,
    1,
    0,
    'fire',
    p1.perks,
    false,
  );
  state.p1.hp = restoredHp;
  state.p1.displayHp = restoredHp;
  state.p1.energy = carriedEnergy;

  state.p2 = createFighter(
    'p2',
    nextStyle,
    nextEnchantment,
    true,
    920,
    -1,
    0,
    'fire',
    pickRandomPerks(),
    false,
  );
  state.ai = createInitialAIState();
  state.ai1 = createInitialAIState();
  state.ai1InputLog = createEmptyAIInputSnapshot();
  state.ai2InputLog = createEmptyAIInputSnapshot();
  state.shockwaves = [];
  state.droppedWeapons = [];
  state.mistZones = [];
  state.particles = [];
  state.afterimages = [];
  state.floatingTexts = [];
  state.isPerfectRoundBanner = false;
  state.announcer = null;
  state.firstStrikeAwarded = false;
  state.p1ComboHits = 0;
  state.p1UnstoppableShownForCombo = false;
  state.p2ComboHits = 0;
  state.p2UnstoppableShownForCombo = false;
  state.disarmBannerText = '';
  state.disarmBannerTimer = 0;
  state.victoryPosePlayedSfx = false;
  state.victoryParticleTimer = 0;
  state.p1Combo = createEmptyComboTracker('p1');
  state.p2Combo = createEmptyComboTracker('p2');
  state.combo = createEmptyComboTracker('p1');
  state.slowMoTimer = 0;
  state.cameraZoom = 1;
  state.cameraTargetZoom = 1;
  state.superFreeze = null;
  state.introActive = false;
  state.introElapsed = 0;
  state.introSfxTriggered = false;
  state.introParticleTimer = 0;
  state.introThudDoneP1 = false;
  state.introThudDoneP2 = false;
  state.introSparkDoneP1 = false;
  state.introSparkDoneP2 = false;
  state.roundNumber = state.survivalStreak + 1;
  state.roundTimer = ROUND_TIME_SECONDS;
  state.phase = 'ROUND_INTRO';
  state.phaseTimer = 1.75;
  state.bannerText = `BOUT ${state.survivalStreak + 1}`;
  state.bannerSubtext = `+25% HP RESTORED · VS ${FIGHTER_SPECS[nextStyle].name.toUpperCase()}`;
}

function getLightAttackSpec(
  style: ElementStyle,
  step: 1 | 2 | 3,
  isDisarmed = false,
  variant: AttackVariant = 'neutral',
): AttackSpec {
  if (variant !== 'neutral') {
    return isDisarmed
      ? DIR_UNARMED_LIGHT_SPECS[variant]
      : DIR_LIGHT_SPECS[style][variant];
  }
  if (isDisarmed) {
    if (step === 3) return UNARMED_SPECS.light3;
    if (step === 2) return UNARMED_SPECS.light2;
    return UNARMED_SPECS.light;
  }
  const spec = FIGHTER_SPECS[style];
  if (step === 3) return spec.light3;
  if (step === 2) return spec.light2;
  return spec.light;
}

function getHeavyAttackSpec(
  style: ElementStyle,
  isDisarmed = false,
  variant: AttackVariant = 'neutral',
): AttackSpec {
  if (variant !== 'neutral') {
    return isDisarmed
      ? DIR_UNARMED_HEAVY_SPECS[variant]
      : DIR_HEAVY_SPECS[style][variant];
  }
  return isDisarmed ? UNARMED_SPECS.heavy : FIGHTER_SPECS[style].heavy;
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

// Body Hurtbox (torso & legs)
export function getHurtbox(f: Fighter): Rect {
  if (f.action === 'knockdown') {
    if (f.knockdownPhase === 'down') {
      return {x: f.x - 48, y: f.y - 30, w: 96, h: 30};
    }
    return {x: f.x - 38, y: f.y - 68, w: 76, h: 68};
  }
  if (f.action === 'wakeup_roll') {
    return {x: f.x - 32, y: f.y - 54, w: 64, h: 54};
  }
  if (f.action === 'wakeup_kick') {
    return {x: f.x - 28, y: f.y - 96, w: 56, h: 96};
  }
  if (f.action === 'kick_handstand_sweep') {
    return {x: f.x - 34, y: f.y - 58, w: 68, h: 58};
  }
  if (f.action === 'kick_back_heel') {
    return {x: f.x - 28, y: f.y - 96, w: 56, h: 96};
  }
  if (
    f.action === 'crouch' ||
    f.action === 'dodge' ||
    f.action === 'kick_sweep' ||
    ((f.action === 'attack_light' || f.action === 'attack_heavy') &&
      f.attackVariant === 'down')
  ) {
    return {x: f.x - 30, y: f.y - 80, w: 60, h: 80};
  }
  if (!f.grounded) {
    return {x: f.x - 27, y: f.y - 112, w: 54, h: 104};
  }
  return {x: f.x - 28, y: f.y - 124, w: 56, h: 124};
}

// Head Hurtbox (tracks silhouette's head accurately during standing, crouch, jump, and dashes)
export function getHeadHurtbox(f: Fighter, elapsed = 0): Rect {
  const pose = solveWorldPose(
    f.x,
    f.y,
    f.facing,
    f.style,
    f.action,
    f.actionTime,
    f.actionDuration,
    elapsed,
    f.comboStep,
    f.disarmTimer > 0,
    f.attackVariant,
    f.grappleDir,
    f.grapplePhase,
    f.knockdownPhase,
    (f.knockdownRollDir * f.facing) as -1 | 1,
  );
  const size = f.style === 'void' ? 34 : 32;
  const half = size * 0.5;
  return {
    x: pose.head.x - half,
    y: pose.head.y - half,
    w: size,
    h: size,
  };
}

export function getActiveHitbox(f: Fighter): Rect | null {
  if (f.attackPhase !== 'active') return null;
  const isDisarmed = f.disarmTimer > 0;
  const waterReachMult =
    !isDisarmed && f.isBoss && f.voidStance === 'water' ? 1.28 : 1;

  if (f.action === 'attack_light') {
    const atk = getLightAttackSpec(f.style, f.comboStep, isDisarmed, f.attackVariant);
    const reach = Math.round(atk.reach * waterReachMult);
    const x = f.facing === 1 ? f.x + 12 : f.x - 12 - reach;
    return {
      x,
      y: f.y + atk.hitboxOffsetY,
      w: reach,
      h: atk.hitboxHeight,
    };
  }

  if (f.action === 'attack_heavy') {
    const atk = getHeavyAttackSpec(f.style, isDisarmed, f.attackVariant);
    const reach = Math.round(atk.reach * waterReachMult);
    const x = f.facing === 1 ? f.x + 10 : f.x - 10 - reach;
    return {
      x,
      y: f.y + atk.hitboxOffsetY,
      w: reach,
      h: atk.hitboxHeight,
    };
  }

  if (isKickAction(f.action)) {
    const atk = getKickAttackSpec(f.action, f.comboStep);
    const x = f.facing === 1 ? f.x + 10 : f.x - 10 - atk.reach;
    return {
      x,
      y: f.y + atk.hitboxOffsetY,
      w: atk.reach,
      h: atk.hitboxHeight,
    };
  }

  if (f.action === 'wakeup_kick') {
    const atk = SWEEP_KNOCKDOWN_SPECS.wakeupKick;
    const x = f.facing === 1 ? f.x + 8 : f.x - 8 - atk.reach;
    return {
      x,
      y: f.y + atk.hitboxOffsetY,
      w: atk.reach,
      h: atk.hitboxHeight,
    };
  }

  if (f.action === 'surge' && f.style === 'fire') {
    return {
      x: f.x - 54,
      y: f.y - 138,
      w: 108,
      h: 126,
    };
  }

  if (f.action === 'surge' && f.style === 'void' && f.surgeTriggeredSpawn) {
    return {
      x: f.x - 62,
      y: FLOOR_Y - 110,
      w: 124,
      h: 110,
    };
  }

  return null;
}

export function getShockwaveRect(sw: Shockwave): Rect {
  if (sw.kind === 'solar_beam') {
    const dir = sw.vx >= 0 ? 1 : -1;
    const minX = dir === 1 ? sw.originX : Math.min(sw.originX - sw.width, sw.x);
    const maxX = dir === 1 ? Math.max(sw.originX + sw.width, sw.x) : sw.originX;
    return {
      x: minX,
      y: sw.y - sw.height * 0.5,
      w: Math.max(sw.width, maxX - minX),
      h: sw.height,
    };
  }
  return sw.kind === 'tidal_whip' || sw.kind === 'throw_projectile'
    ? {
        x: sw.x - sw.width * 0.5,
        y: sw.y - sw.height * 0.5,
        w: sw.width,
        h: sw.height,
      }
    : {
        x: sw.x - sw.width * 0.5,
        y: FLOOR_Y - sw.height,
        w: sw.width,
        h: sw.height,
      };
}

function spawnSparks(
  state: GameState,
  x: number,
  y: number,
  color: string,
  count: number,
  speed = 360,
  kind: Particle['kind'] = 'spark',
) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = speed * (0.35 + Math.random() * 0.75);
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 60,
      size:
        kind === 'rock'
          ? 5 + Math.random() * 6
          : kind === 'droplet'
            ? 3 + Math.random() * 3.5
            : 2 + Math.random() * 2.5,
      color,
      alpha: 1,
      life: 0.25 + Math.random() * 0.25,
      maxLife: 0.5,
      gravity: kind === 'rock' ? 1400 : kind === 'droplet' ? 920 : 520,
      kind,
    });
  }
}

function spawnFloatingText(
  state: GameState,
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 1,
) {
  state.floatingTexts.push({
    id: state.nextEntityId++,
    x,
    y,
    vy: -72,
    text,
    color,
    scale,
    life: 0.78,
    maxLife: 0.78,
  });
}

function triggerAnnouncerCallout(
  state: GameState,
  kind: AnnouncerKind,
  title: string,
  subtitle: string,
  duration = 1.45,
) {
  state.announcerSeq += 1;
  state.announcer = {
    id: state.announcerSeq,
    kind,
    title,
    subtitle,
    timer: duration,
    duration,
  };
  sound.playAnnouncerCallout(kind);
}

function isActionable(f: Fighter): boolean {
  return (
    f.action === 'idle' ||
    f.action === 'walk' ||
    f.action === 'crouch' ||
    f.action === 'block' ||
    (!f.grounded && f.action === 'jump')
  );
}

function startDodge(f: Fighter, dir: -1 | 1) {
  f.action = 'dodge';
  f.actionTime = 0;
  f.actionDuration = DODGE_DURATION;
  f.attackPhase = 'none';
  f.dodgeDir = dir;
  f.vx = dir * DODGE_SPEED;
  f.invulnTimer = DODGE_INVULN_DURATION;
  f.dodgeCooldown = f.perks.includes('acrobat')
    ? DODGE_COOLDOWN * 0.65
    : DODGE_COOLDOWN;
  f.dodgeAfterimagesLeft = 4;
  f.dodgeAfterimageTimer = 0;
  f.comboStep = 1;
  f.comboLinkTimer = 0;
  f.comboQueued = false;
  f.buffer = null;
  sound.playDodge();
}

function startSignatureSkill(
  state: GameState,
  f: Fighter,
  opponent: Fighter,
  input: InputState,
) {
  const spec = FIGHTER_SPECS[f.style];
  f.facing = opponent.x >= f.x ? 1 : -1;
  f.comboStep = 1;
  f.comboLinkTimer = 0;
  f.comboQueued = false;
  f.buffer = null;
  f.attackPhase = 'none';
  f.skillCooldown =
    state.mode === 'training' && state.training.instantSkillCooldown
      ? 0
      : SKILL_COOLDOWN;
  sound.playSignatureSkill(f.style);

  if (f.style === 'fire') {
    // Ember Counter: 0.6s blazing parry stance
    f.action = 'skill';
    f.actionTime = 0;
    f.actionDuration = EMBER_COUNTER_DURATION;
    f.counterStanceTimer = EMBER_COUNTER_DURATION;
    f.vx = 0;
    state.particles.push({
      x: f.x,
      y: f.y - 95,
      vx: 0,
      vy: 0,
      size: 32,
      color: '#ff6a1f',
      alpha: 0.95,
      life: 0.28,
      maxLife: 0.28,
      gravity: 0,
      kind: 'ring',
    });
    spawnSparks(state, f.x, f.y - 95, '#ffb830', 14, 300, 'ember');
    spawnFloatingText(state, f.x, f.y - 186, 'EMBER STANCE', '#ffb830', 0.9);
  } else if (f.style === 'earth') {
    // Stone Skin: 2.5s glowing amber rock armor
    f.action = 'skill';
    f.actionTime = 0;
    f.actionDuration = 0.24;
    f.stoneArmorTimer = STONE_SKIN_DURATION;
    f.stoneTremorCooldown = 0;
    f.vx = 0;
    state.shakeTimer = 0.14;
    state.shakeIntensity = 5;
    state.particles.push({
      x: f.x,
      y: f.y - 86,
      vx: 0,
      vy: 0,
      size: 38,
      color: '#f59e0b',
      alpha: 0.95,
      life: 0.3,
      maxLife: 0.3,
      gravity: 0,
      kind: 'ring',
    });
    spawnSparks(state, f.x, f.y - 82, '#f59e0b', 16, 360, 'rock');
    spawnFloatingText(state, f.x, f.y - 186, 'STONE SKIN!', '#fde047', 0.96);
  } else if (f.style === 'water') {
    // Tidal Blink: leave slowing mist cloud & teleport behind opponent (or dash back if holding Away)
    const oldX = f.x;
    state.mistZones.push({
      id: state.nextEntityId++,
      ownerId: f.id,
      x: oldX,
      y: FLOOR_Y - 58,
      radius: 120,
      life: MIST_ZONE_DURATION,
      maxLife: MIST_ZONE_DURATION,
    });
    state.afterimages.push({
      x: oldX,
      y: f.y,
      facing: f.facing,
      style: 'water',
      action: f.action,
      actionTime: f.actionTime,
      comboStep: 1,
      alpha: 0.85,
    });
    spawnSparks(state, oldX, f.y - 88, '#67e8f9', 20, 380, 'droplet');

    const away = isHoldingAway(f, input);
    let targetX = oldX;
    if (away) {
      targetX = oldX - f.facing * 235;
    } else {
      const behind = opponent.x + f.facing * 106;
      if (behind > STAGE_RIGHT - 28 || behind < STAGE_LEFT + 28) {
        targetX = opponent.x + (opponent.x > ARENA_WIDTH * 0.5 ? -102 : 102);
      } else {
        targetX = behind;
      }
    }
    f.x = Math.max(STAGE_LEFT + 28, Math.min(STAGE_RIGHT - 28, targetX));
    f.facing = opponent.x >= f.x ? 1 : -1;
    f.invulnTimer = 0.14;
    f.action = 'skill';
    f.actionTime = 0;
    f.actionDuration = 0.15;
    f.vx = 0;
    if (!f.grounded && f.vy > 0) {
      f.vy = 0;
    }
    spawnSparks(state, f.x, f.y - 88, '#22d3ee', 18, 360, 'droplet');
    spawnFloatingText(state, f.x, f.y - 186, 'TIDAL BLINK', '#67e8f9', 0.92);
  } else if (f.style === 'wind') {
    // Gale Vault: launch upward in a cutting wind vortex & refresh mid-air jump + Flying Jump Kick
    const jumpMult = f.perks.includes('acrobat') ? 1.07 : 1;
    f.action = 'skill';
    f.actionTime = 0;
    f.actionDuration = 0.24;
    f.grounded = false;
    f.vy = -790 * jumpMult;
    const dirIntent =
      input.left && !input.right ? -1 : input.right && !input.left ? 1 : f.facing;
    f.vx = dirIntent * 225;
    f.canExtraAirJump = true;
    state.particles.push({
      x: f.x,
      y: f.y - 54,
      vx: 0,
      vy: 0,
      size: 40,
      color: '#34d399',
      alpha: 0.95,
      life: 0.28,
      maxLife: 0.28,
      gravity: 0,
      kind: 'ring',
    });
    spawnSparks(state, f.x, f.y - 68, '#a7f3d0', 22, 420, 'wind');
    spawnFloatingText(state, f.x, f.y - 184, 'GALE VAULT', '#6ee7b7', 0.92);

    // Immediate tight wind vortex damage on nearby opponent
    if (
      opponent.action !== 'ko' &&
      opponent.invulnTimer <= 0 &&
      Math.abs(opponent.x - f.x) <= 118 &&
      Math.abs(opponent.y - f.y) <= 155
    ) {
      const oppInput: InputState = {
        left: false,
        right: false,
        up: false,
        down: false,
        lightPressed: false,
        heavyPressed: false,
        kickPressed: false,
        grapplePressed: false,
        surgePressed: false,
        throwPressed: false,
        skillPressed: false,
        dodgeDir: 0,
      };
      opponent.vy = Math.min(opponent.vy, -360);
      opponent.grounded = false;
      applyDamageHit(
        state,
        f,
        opponent,
        oppInput,
        10,
        175,
        0.28,
        8,
        3,
        false,
        0,
        (f.x + opponent.x) * 0.5,
        f.y - 84,
        false,
        false,
        false,
        false,
        false,
        'Gale Vault',
      );
    }
  } else if (f.style === 'lightning') {
    // Volt Step: electric forward dash with static burst that damages & interrupts close attackers
    f.action = 'skill';
    f.actionTime = 0;
    f.actionDuration = 0.22;
    f.invulnTimer = 0.16;
    f.voltDashDone = false;
    f.vx = f.facing * 720;
    state.particles.push({
      x: f.x,
      y: f.y - 84,
      vx: 0,
      vy: 0,
      size: 32,
      color: '#a855f7',
      alpha: 0.95,
      life: 0.24,
      maxLife: 0.24,
      gravity: 0,
      kind: 'ring',
    });
    spawnSparks(state, f.x, f.y - 84, '#c4b5fd', 16, 400, 'spark');
    spawnFloatingText(state, f.x, f.y - 184, 'VOLT STEP', '#c4b5fd', 0.92);
  } else if (f.style === 'ice') {
    // Glacial Mirror: 0.8s translucent cyan shield that negates non-Surge hits, shatters & chills
    f.action = 'skill';
    f.actionTime = 0;
    f.actionDuration = 0.22;
    f.glacialMirrorTimer = GLACIAL_MIRROR_DURATION;
    f.vx = 0;
    state.particles.push({
      x: f.x,
      y: f.y - 90,
      vx: 0,
      vy: 0,
      size: 34,
      color: '#38bdf8',
      alpha: 0.95,
      life: 0.28,
      maxLife: 0.28,
      gravity: 0,
      kind: 'ring',
    });
    spawnSparks(state, f.x, f.y - 90, '#bae6fd', 14, 280, 'droplet');
    spawnFloatingText(state, f.x, f.y - 186, 'GLACIAL MIRROR', '#7dd3fc', 0.9);
  } else if (f.style === 'light') {
    // Solar Flare: tight burst of golden light that damages nearby foes and grants +10% Surge energy
    f.action = 'skill';
    f.actionTime = 0;
    f.actionDuration = 0.24;
    f.solarFlareFlashTimer = 0.34;
    f.vx = 0;
    state.particles.push({
      x: f.x,
      y: f.y - 90,
      vx: 0,
      vy: 0,
      size: 46,
      color: '#fde047',
      alpha: 0.96,
      life: 0.3,
      maxLife: 0.3,
      gravity: 0,
      kind: 'ring',
    });
    spawnSparks(state, f.x, f.y - 90, '#fef08a', 20, 420, 'ember');
    spawnFloatingText(state, f.x, f.y - 186, 'SOLAR FLARE', '#fef08a', 0.92);

    if (
      opponent.action !== 'ko' &&
      opponent.invulnTimer <= 0 &&
      Math.abs(opponent.x - f.x) <= 148 &&
      Math.abs(opponent.y - f.y) <= 138
    ) {
      const oppInput: InputState = {
        left: false,
        right: false,
        up: false,
        down: false,
        lightPressed: false,
        heavyPressed: false,
        kickPressed: false,
        grapplePressed: false,
        surgePressed: false,
        throwPressed: false,
        skillPressed: false,
        dodgeDir: 0,
      };
      applyDamageHit(
        state,
        f,
        opponent,
        oppInput,
        12,
        195,
        0.3,
        10,
        4,
        false,
        0,
        (f.x + opponent.x) * 0.5,
        f.y - 88,
        false,
        false,
        false,
        false,
        false,
        'Solar Flare',
      );
    }
  } else {
    // Kage Void Phase: turn intangible and phase before erupting in a violet burst
    f.action = 'skill';
    f.actionTime = 0;
    f.actionDuration = VOID_PHASE_DURATION;
    f.invulnTimer = VOID_PHASE_DURATION;
    f.voidPhaseTimer = VOID_PHASE_DURATION;
    f.voidPhaseBurstDone = false;
    f.vx = f.facing * 430;
    spawnSparks(state, f.x, f.y - 90, '#c026d3', 18, 360, 'ember');
    spawnFloatingText(state, f.x, f.y - 188, 'VOID PHASE', '#e879f9', 0.95);
  }
}

function getEffectiveTimings(
  f: Fighter,
  base: {windup: number; active: number; recovery: number},
) {
  if (!f.isBoss) return base;
  return {
    windup: f.voidStance === 'fire' ? base.windup * 0.86 : base.windup,
    active: base.active,
    recovery: f.voidStance === 'wind' ? base.recovery * 0.62 : base.recovery,
  };
}

function isHoldingForward(f: Fighter, input: InputState): boolean {
  if (f.facing === 1) return input.right && !input.left;
  return input.left && !input.right;
}

function resolveAttackVariant(f: Fighter, input: InputState): AttackVariant {
  if (!f.grounded) return 'air';
  if (input.up) return 'up';
  if (input.down) return 'down';
  if (isHoldingForward(f, input)) return 'forward';
  return 'neutral';
}

function startGrapple(
  state: GameState,
  f: Fighter,
  opponent: Fighter,
  input: InputState,
) {
  f.facing = opponent.x >= f.x ? 1 : -1;
  f.attackVariant = 'neutral';
  f.airHeavyDiving = false;
  f.comboStep = 1;
  f.comboLinkTimer = 0;
  f.comboQueued = false;
  f.buffer = null;
  f.attackPhase = 'none';
  f.hasHitCurrentAttack = false;
  f.grappleSlammed = false;

  const dist = Math.abs(opponent.x - f.x);
  const validTarget =
    dist <= GRAPPLE_SPECS.range &&
    opponent.grounded &&
    opponent.action !== 'ko' &&
    opponent.action !== 'dodge' &&
    opponent.invulnTimer <= 0 &&
    opponent.action !== 'hitstun' &&
    opponent.action !== 'stunned' &&
    opponent.action !== 'knockdown' &&
    opponent.action !== 'wakeup_roll' &&
    opponent.action !== 'wakeup_kick' &&
    opponent.action !== 'thrown' &&
    opponent.action !== 'attack_grapple' &&
    opponent.stoneArmorTimer <= 0;

  if (!validTarget) {
    f.action = 'attack_grapple';
    f.grapplePhase = 'whiff';
    f.grappleDir = 'forward';
    f.grappleTechWindow = 0;
    f.actionTime = 0;
    f.actionDuration = GRAPPLE_SPECS.whiffDuration;
    f.vx = f.facing * 72;
    sound.playPunchWhoosh(false, 1);
    return;
  }

  const dir: GrappleDir = isHoldingAway(f, input) ? 'back' : 'forward';
  f.action = 'attack_grapple';
  f.grapplePhase = 'hold';
  f.grappleDir = dir;
  f.grappleTechWindow = GRAPPLE_SPECS.techWindow;
  f.actionTime = 0;
  f.actionDuration = GRAPPLE_SPECS.totalDuration;
  f.vx = 0;

  // Snap clinch spacing and lock defender
  const clinchX = Math.max(
    STAGE_LEFT + 30,
    Math.min(STAGE_RIGHT - 30, f.x + f.facing * 52),
  );
  opponent.x = clinchX;
  opponent.y = FLOOR_Y;
  opponent.grounded = true;
  opponent.vx = 0;
  opponent.vy = 0;
  opponent.facing = f.x >= opponent.x ? 1 : -1;
  opponent.action = 'thrown';
  opponent.grapplePhase = 'hold';
  opponent.grappleDir = dir;
  opponent.actionTime = 0;
  opponent.actionDuration = GRAPPLE_SPECS.totalDuration;
  opponent.attackPhase = 'none';
  opponent.airHeavyDiving = false;
  opponent.comboStep = 1;
  opponent.comboLinkTimer = 0;
  opponent.comboQueued = false;
  opponent.buffer = null;

  f.grappleStartX = clinchX;
  const rawTargetX =
    dir === 'forward'
      ? f.x + f.facing * GRAPPLE_SPECS.forwardTossOffset
      : f.x - f.facing * GRAPPLE_SPECS.backTossOffset;
  f.grappleTargetX = Math.max(
    STAGE_LEFT + 34,
    Math.min(STAGE_RIGHT - 34, rawTargetX),
  );

  sound.playGrappleGrab();
  spawnSparks(
    state,
    (f.x + opponent.x) * 0.5,
    f.y - 96,
    '#fde68a',
    8,
    240,
    'spark',
  );
}

function startAttack(
  f: Fighter,
  opponent: Fighter,
  kind: 'light' | 'heavy' | 'kick' | 'throw' | 'surge',
  comboStep: 1 | 2 | 3 = 1,
  input?: InputState,
  state?: GameState,
  isDynamicCancel = false,
) {
  const spec = FIGHTER_SPECS[f.style];
  f.facing = opponent.x >= f.x ? 1 : -1;
  f.hasHitCurrentAttack = false;
  f.lastMoveHitConnected = false;
  f.surgeTriggeredSpawn = false;
  f.actionTime = 0;
  f.attackPhase = 'windup';
  f.comboQueued = false;
  f.kickComboQueued = false;
  f.comboLinkTimer = 0;
  f.airHeavyDiving = false;
  f.grapplePhase = 'none';
  if (isDynamicCancel) {
    f.dynamicCancelSmearTimer = Math.max(f.dynamicCancelSmearTimer, 0.24);
  }

  const isDisarmed = f.disarmTimer > 0;
  const downHeld = input?.down ?? false;
  const variant: AttackVariant =
    kind === 'light' || kind === 'heavy'
      ? input
        ? resolveAttackVariant(f, input)
        : 'neutral'
      : 'neutral';

  if (kind === 'light') {
    f.attackVariant = variant;
    f.comboStep = variant === 'neutral' ? comboStep : 1;
    const atk = getEffectiveTimings(
      f,
      getLightAttackSpec(f.style, f.comboStep, isDisarmed, variant),
    );
    f.action = 'attack_light';
    f.actionDuration = atk.windup + atk.active + atk.recovery;
    if (f.grounded) {
      if (variant === 'forward') {
        f.vx = f.facing * (f.style === 'wind' || isDisarmed ? 285 : 235);
      } else if (variant === 'up' || variant === 'down') {
        f.vx = f.facing * 35;
      } else {
        const stepBoost = f.comboStep === 3 ? 130 : f.comboStep === 2 ? 85 : 55;
        f.vx = f.facing * (f.style === 'wind' || isDisarmed ? stepBoost + 35 : stepBoost);
      }
    }
    if (isDisarmed) {
      sound.playPunchWhoosh(false, f.comboStep);
    } else {
      sound.playSwing(f.style, false, f.comboStep);
    }
  } else if (kind === 'heavy') {
    f.attackVariant = variant;
    f.comboStep = 1;
    const atk = getEffectiveTimings(
      f,
      getHeavyAttackSpec(f.style, isDisarmed, variant),
    );
    f.action = 'attack_heavy';
    f.actionDuration = atk.windup + atk.active + atk.recovery;
    if (variant === 'air') {
      f.airHeavyDiving = true;
      f.vx = f.facing * (f.style === 'wind' ? 250 : 190);
      f.vy = Math.max(f.vy, 760);
    } else if (f.grounded) {
      if (variant === 'forward') {
        f.vx = f.facing * (isDisarmed ? 255 : f.style === 'wind' ? 465 : 295);
      } else if (variant === 'up' || variant === 'down') {
        f.vx = f.facing * 50;
      } else {
        f.vx = f.facing * (isDisarmed ? 160 : f.style === 'wind' ? 430 : 80);
      }
    }
    if (isDisarmed) {
      sound.playPunchWhoosh(true, 1);
    } else {
      sound.playSwing(f.style, true, 1);
    }
  } else if (kind === 'kick') {
    f.attackVariant = 'neutral';
    const forwardHeld = input
      ? (f.facing === 1 && input.right && !input.left) ||
        (f.facing === -1 && input.left && !input.right)
      : false;
    const backHeld = input
      ? (f.facing === 1 && input.left && !input.right) ||
        (f.facing === -1 && input.right && !input.left)
      : false;
    const nearLeftWall = f.x <= STAGE_LEFT + WALL_JUMP_EDGE_MARGIN;
    const nearRightWall = f.x >= STAGE_RIGHT - WALL_JUMP_EDGE_MARGIN;
    const distToOpp = Math.abs(opponent.x - f.x);

    let kickVariant: KickVariant;
    if (!f.grounded) {
      if ((nearLeftWall || nearRightWall) && f.wallJumpCooldown <= 0) {
        kickVariant = 'kick_wall_jump';
      } else if (backHeld) {
        kickVariant = 'kick_backflip';
      } else {
        kickVariant = 'kick_jump';
      }
    } else if (downHeld && forwardHeld) {
      kickVariant = 'kick_handstand_sweep';
    } else if (downHeld) {
      kickVariant = 'kick_sweep';
    } else if (backHeld) {
      kickVariant = 'kick_back_heel';
    } else if (forwardHeld && distToOpp <= KNEE_STRIKE_MAX_RANGE) {
      kickVariant = 'kick_knee';
    } else {
      kickVariant = 'kick_stand';
    }

    f.comboStep = kickVariant === 'kick_stand' ? comboStep : 1;
    const atk = getEffectiveTimings(
      f,
      getKickAttackSpec(kickVariant, f.comboStep),
    );
    f.action = kickVariant;
    f.actionDuration = atk.windup + atk.active + atk.recovery;

    if (kickVariant === 'kick_wall_jump') {
      const pushIn: 1 | -1 = nearLeftWall ? 1 : -1;
      f.facing = pushIn;
      f.vx = pushIn * 640;
      f.vy = -340;
      f.wallJumpCooldown = 0.72;
      f.dynamicCancelSmearTimer = Math.max(f.dynamicCancelSmearTimer, 0.34);
      if (state) {
        const wallX = nearLeftWall ? STAGE_LEFT + 6 : STAGE_RIGHT - 6;
        for (let i = 0; i < 10; i++) {
          state.particles.push({
            x: wallX,
            y: f.y - 72 + (Math.random() - 0.5) * 44,
            vx: pushIn * (140 + Math.random() * 240),
            vy: (Math.random() - 0.5) * 180,
            size: 4 + Math.random() * 4.5,
            color: i % 2 === 0 ? '#e7e5e4' : spec.accentSecondary,
            alpha: 0.9,
            life: 0.24 + Math.random() * 0.16,
            maxLife: 0.4,
            gravity: 160,
            kind: 'dust',
          });
        }
        state.particles.push({
          x: wallX,
          y: f.y - 74,
          vx: 0,
          vy: 0,
          size: 26,
          color: spec.accentSecondary,
          alpha: 0.85,
          life: 0.22,
          maxLife: 0.22,
          gravity: 0,
          kind: 'ring',
        });
      }
      sound.playKickWhoosh('jump');
    } else if (kickVariant === 'kick_backflip') {
      f.vx = -f.facing * 245;
      f.vy = Math.min(f.vy, -390);
      f.dynamicCancelSmearTimer = Math.max(f.dynamicCancelSmearTimer, 0.28);
      sound.playKickWhoosh('jump');
    } else if (kickVariant === 'kick_jump') {
      f.vx = f.facing * Math.max(Math.abs(f.vx), spec.walkSpeed * 1.18);
      if (f.vy > 180) f.vy = 140;
      sound.playKickWhoosh('jump');
    } else if (kickVariant === 'kick_handstand_sweep') {
      f.vx = f.facing * 275;
      f.dynamicCancelSmearTimer = Math.max(f.dynamicCancelSmearTimer, 0.28);
      sound.playKickWhoosh('sweep');
    } else if (kickVariant === 'kick_sweep') {
      f.vx = f.facing * 145;
      sound.playKickWhoosh('sweep');
    } else if (kickVariant === 'kick_back_heel') {
      f.vx = f.facing * 65;
      f.dynamicCancelSmearTimer = Math.max(f.dynamicCancelSmearTimer, 0.24);
      sound.playKickWhoosh('stand');
    } else if (kickVariant === 'kick_knee') {
      f.vx = f.facing * 215;
      f.dynamicCancelSmearTimer = Math.max(f.dynamicCancelSmearTimer, 0.2);
      sound.playKickWhoosh('stand');
    } else {
      f.vx = f.facing * (f.comboStep === 3 ? 165 : f.comboStep === 2 ? 125 : 95);
      if (f.comboStep >= 2) {
        f.dynamicCancelSmearTimer = Math.max(f.dynamicCancelSmearTimer, 0.24);
      }
      sound.playKickWhoosh(f.comboStep === 3 ? 'jump' : 'stand');
    }
  } else if (kind === 'throw') {
    f.attackVariant = 'neutral';
    f.comboStep = 1;
    const atk = THROW_SPECS[f.style];
    f.action = 'attack_throw';
    f.actionDuration = atk.windup + atk.active + atk.recovery;
    f.throwCooldown = THROW_COOLDOWN;
    if (f.grounded) {
      f.vx = f.facing * 45;
    }
    sound.playThrow(f.style);
  } else {
    f.attackVariant = 'neutral';
    f.comboStep = 1;
    f.energy = 0;
    f.action = 'surge';
    f.actionDuration = spec.surge.windup + spec.surge.active + spec.surge.recovery;
    f.vx = 0;
    if (f.style === 'fire') {
      f.invulnTimer = Math.max(f.invulnTimer, spec.surge.windup + spec.surge.active);
      f.surgeDashStartX = f.x;
      const behindX = opponent.x + f.facing * 135;
      f.surgeDashTargetX = Math.max(
        STAGE_LEFT + 30,
        Math.min(STAGE_RIGHT - 30, behindX),
      );
    } else if (f.style === 'void') {
      f.invulnTimer = 0.68;
      f.surgeDashStartX = f.x;
    } else {
      f.invulnTimer = Math.max(f.invulnTimer, spec.surge.windup);
    }
    sound.playSurge(f.style);
  }
}

function createInitialFreezeParticles(style: ElementStyle, x: number, y: number): Particle[] {
  const particles: Particle[] = [];
  const spec = FIGHTER_SPECS[style];
  const kind: Particle['kind'] =
    style === 'earth'
      ? 'rock'
      : style === 'water'
        ? 'droplet'
        : style === 'wind'
          ? 'wind'
          : 'ember';
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const radius = 140 + Math.random() * 90;
    const px = x + Math.cos(angle) * radius;
    const py = y - 92 + Math.sin(angle) * radius * 0.65;
    particles.push({
      x: px,
      y: py,
      vx: -Math.cos(angle) * (180 + Math.random() * 140),
      vy: -Math.sin(angle) * (120 + Math.random() * 100),
      size: kind === 'rock' ? 5 + Math.random() * 5 : 2.5 + Math.random() * 2.5,
      color: i % 2 === 0 ? spec.accentSecondary : spec.accentPrimary,
      alpha: 0.95,
      life: 0.4 + Math.random() * 0.35,
      maxLife: 0.75,
      gravity: 0,
      kind,
    });
  }
  return particles;
}

function spawnFreezeAuraParticle(sf: SuperFreezeState, actor: Fighter) {
  const spec = FIGHTER_SPECS[actor.style];
  if (actor.style === 'earth') {
    sf.particles.push({
      x: actor.x + (Math.random() - 0.5) * 140,
      y: FLOOR_Y - 2,
      vx: (Math.random() - 0.5) * 28,
      vy: -95 - Math.random() * 110,
      size: 5 + Math.random() * 6,
      color: Math.random() < 0.45 ? spec.accentSecondary : spec.accentPrimary,
      alpha: 0.95,
      life: 0.55 + Math.random() * 0.3,
      maxLife: 0.85,
      gravity: -35,
      kind: 'rock',
    });
  } else if (actor.style === 'water' || actor.style === 'ice') {
    const angle = sf.elapsed * 9 + Math.random() * Math.PI * 2;
    const dist = 48 + Math.random() * 34;
    sf.particles.push({
      x: actor.x + Math.cos(angle) * dist,
      y: actor.y - 88 + Math.sin(angle) * dist * 0.42,
      vx: -Math.sin(angle) * 180,
      vy: Math.cos(angle) * 70 - 30,
      size: 3 + Math.random() * 2.8,
      color:
        actor.style === 'ice'
          ? Math.random() < 0.5
            ? '#e0f2fe'
            : '#38bdf8'
          : Math.random() < 0.5
            ? '#cffafe'
            : '#06b6d4',
      alpha: 0.95,
      life: 0.3 + Math.random() * 0.25,
      maxLife: 0.55,
      gravity: 0,
      kind: 'droplet',
    });
  } else if (actor.style === 'wind') {
    const angle = sf.elapsed * 12 + Math.random() * Math.PI * 2;
    const dist = 54 + Math.random() * 36;
    sf.particles.push({
      x: actor.x + Math.cos(angle) * dist,
      y: actor.y - 86 + Math.sin(angle) * 32,
      vx: -Math.sin(angle) * 240,
      vy: -45 + Math.cos(angle) * 60,
      size: 2.2,
      color: Math.random() < 0.5 ? '#ecfdf5' : '#34d399',
      alpha: 0.92,
      life: 0.25 + Math.random() * 0.2,
      maxLife: 0.45,
      gravity: 0,
      kind: 'wind',
    });
  } else if (actor.style === 'lightning') {
    sf.particles.push({
      x: actor.x + (Math.random() - 0.5) * 110,
      y: actor.y - 20 - Math.random() * 140,
      vx: (Math.random() - 0.5) * 140,
      vy: -140 - Math.random() * 140,
      size: 2.4 + Math.random() * 2.2,
      color: Math.random() < 0.5 ? '#e9d5ff' : '#818cf8',
      alpha: 0.96,
      life: 0.25 + Math.random() * 0.22,
      maxLife: 0.47,
      gravity: 0,
      kind: 'spark',
    });
  } else {
    // Fire, Light & Void rising embers / golden rays / void sparks
    sf.particles.push({
      x: actor.x + (Math.random() - 0.5) * 90,
      y: actor.y - 16 - Math.random() * 110,
      vx: (Math.random() - 0.5) * 65,
      vy: -130 - Math.random() * 120,
      size: 2.4 + Math.random() * 2.6,
      color: Math.random() < 0.45 ? spec.accentSecondary : spec.accentPrimary,
      alpha: 0.96,
      life: 0.35 + Math.random() * 0.3,
      maxLife: 0.65,
      gravity: -60,
      kind: 'ember',
    });
  }
}

function startSuperFreezeForActor(
  state: GameState,
  actorId: 'p1' | 'p2',
  queuedActorIds: Array<'p1' | 'p2'>,
  unleashActorIds: Array<'p1' | 'p2'>,
) {
  const actor = actorId === 'p1' ? state.p1 : state.p2;
  state.superFreeze = {
    actorId,
    style: actor.style,
    elapsed: 0,
    duration: SUPER_FREEZE_DURATION,
    queuedActorIds,
    unleashActorIds,
    particles: createInitialFreezeParticles(actor.style, actor.x, actor.y),
  };
  state.cameraTargetZoom = 1.18;
  state.cameraFocusX = actor.x;
  state.cameraFocusY = actor.y - 96;
  sound.playSuperFreeze(actor.style);
}

function bufferInputs(f: Fighter, input: InputState, elapsed: number) {
  let cmd: BufferedCommand | null = null;
  const grappleIntent =
    input.grapplePressed || (input.lightPressed && input.kickPressed);
  if (input.surgePressed && f.energy >= f.maxEnergy) cmd = 'surge';
  else if (input.skillPressed && f.skillCooldown <= 0) cmd = 'skill';
  else if (grappleIntent && f.grounded) cmd = 'grapple';
  else if (input.heavyPressed) cmd = 'heavy';
  else if (input.kickPressed) cmd = 'kick';
  else if (input.lightPressed) cmd = 'light';
  else if (input.throwPressed && f.throwCooldown <= 0) cmd = 'throw';
  else if (input.up && f.grounded) cmd = 'jump';

  if (cmd) {
    f.buffer = {
      command: cmd,
      expiresAt: elapsed + INPUT_BUFFER_WINDOW,
      left: input.left,
      right: input.right,
      up: input.up,
      down: input.down,
    };
  } else if (f.buffer && elapsed > f.buffer.expiresAt) {
    f.buffer = null;
  }
}

function getEffectiveBufferedInput(f: Fighter, live: InputState): InputState {
  const buf = f.buffer;
  if (!buf) return live;
  const hasLiveDir = live.left || live.right || live.up || live.down;
  if (hasLiveDir) return live;
  return {
    ...live,
    left: Boolean(buf.left),
    right: Boolean(buf.right),
    up: Boolean(buf.up),
    down: Boolean(buf.down),
  };
}

function isHoldingAway(f: Fighter, input: InputState): boolean {
  if (f.facing === 1) return input.left && !input.right;
  return input.right && !input.left;
}

function updateFighter(
  state: GameState,
  f: Fighter,
  opponent: Fighter,
  input: InputState,
  dt: number,
  opponentInput: InputState,
  queuedSurges?: Array<'p1' | 'p2'>,
) {
  const spec = FIGHTER_SPECS[f.style];
  const stanceSpeedMult =
    f.isBoss && f.voidStance === 'fire' ? 1.22 : 1;
  const mistSlowMult = f.mistSlowTimer > 0 ? 0.6 : 1;
  const chillSlowMult = f.chillTimer > 0 ? 0.65 : 1;
  const effectiveWalkSpeed =
    spec.walkSpeed * stanceSpeedMult * mistSlowMult * chillSlowMult;
  const jumpVel = spec.jumpVelocity * (f.perks.includes('acrobat') ? 1.07 : 1);

  if (f.displayHp > f.hp) {
    f.displayHp = Math.max(f.hp, f.displayHp - 55 * dt);
  } else {
    f.displayHp = f.hp;
  }

  f.blockFlashTimer = Math.max(0, f.blockFlashTimer - dt);
  f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
  const dodgeCooldownRate =
    f.isBoss && f.voidStance === 'wind' ? 1.5 : 1;
  f.dodgeCooldown = Math.max(0, f.dodgeCooldown - dt * dodgeCooldownRate);
  f.throwCooldown = Math.max(0, f.throwCooldown - dt);
  f.skillCooldown =
    state.mode === 'training' && state.training.instantSkillCooldown
      ? 0
      : Math.max(0, f.skillCooldown - dt);
  f.invulnTimer = Math.max(0, f.invulnTimer - dt);
  f.ironWillCooldown = Math.max(0, f.ironWillCooldown - dt);
  f.ironWillFlashTimer = Math.max(0, f.ironWillFlashTimer - dt);
  f.voidStanceFlashTimer = Math.max(0, f.voidStanceFlashTimer - dt);
  f.disarmFlashTimer = Math.max(0, f.disarmFlashTimer - dt);
  f.clashPushTimer = Math.max(0, f.clashPushTimer - dt);
  f.counterStanceTimer = Math.max(0, f.counterStanceTimer - dt);
  f.counterFlashTimer = Math.max(0, f.counterFlashTimer - dt);
  f.stoneArmorTimer = Math.max(0, f.stoneArmorTimer - dt);
  f.stoneTremorCooldown = Math.max(0, f.stoneTremorCooldown - dt);
  f.mistSlowTimer = Math.max(0, f.mistSlowTimer - dt);
  f.voidPhaseTimer = Math.max(0, f.voidPhaseTimer - dt);
  f.glacialMirrorTimer = Math.max(0, f.glacialMirrorTimer - dt);
  f.glacialMirrorFlashTimer = Math.max(0, f.glacialMirrorFlashTimer - dt);
  f.chillTimer = Math.max(0, f.chillTimer - dt);
  f.solarFlareFlashTimer = Math.max(0, f.solarFlareFlashTimer - dt);
  f.secondWindFlashTimer = Math.max(0, f.secondWindFlashTimer - dt);
  f.parryFlashTimer = Math.max(0, f.parryFlashTimer - dt);
  f.dynamicCancelSmearTimer = Math.max(0, f.dynamicCancelSmearTimer - dt);
  f.wallJumpCooldown = Math.max(0, f.wallJumpCooldown - dt);

  if (state.phase === 'FIGHTING') {
    const awayNow = isHoldingAway(f, input);
    if (awayNow) {
      if (!f.wasHoldingAway) {
        f.awayHoldDuration = 0;
      } else {
        f.awayHoldDuration += dt;
      }
      f.wasHoldingAway = true;
    } else {
      f.wasHoldingAway = false;
      f.awayHoldDuration = 99;
    }
  } else {
    f.wasHoldingAway = false;
    f.awayHoldDuration = 99;
  }

  const upFreshPress = input.up && !f.wasUpHeld;
  f.wasUpHeld = input.up;

  if (f.disarmTimer > 0 && state.phase === 'FIGHTING' && f.action !== 'ko') {
    f.disarmTimer = Math.max(0, f.disarmTimer - dt);
    if (f.disarmTimer === 0) {
      f.disarmFlashTimer = 0.42;
      sound.playWeaponReturn(f.style);
      state.particles.push({
        x: f.x,
        y: f.y - 95,
        vx: 0,
        vy: 0,
        size: 30,
        color: spec.accentSecondary,
        alpha: 0.95,
        life: 0.3,
        maxLife: 0.3,
        gravity: 0,
        kind: 'ring',
      });
      spawnSparks(state, f.x, f.y - 95, spec.accentPrimary, 16, 360, 'spark');
      spawnFloatingText(
        state,
        f.x,
        f.y - 188,
        'ARMED!',
        spec.accentSecondary,
        0.92,
      );
    }
  }

  // Boss Kage: Elemental Stance Shift every 10 seconds
  if (f.isBoss && state.phase === 'FIGHTING' && f.action !== 'ko') {
    f.voidStanceTimer -= dt;
    if (f.voidStanceTimer <= 0) {
      f.voidStanceTimer = VOID_STANCE_DURATION;
      const nextIdx =
        (VOID_STANCE_CYCLE.indexOf(f.voidStance) + 1) %
        VOID_STANCE_CYCLE.length;
      f.voidStance = VOID_STANCE_CYCLE[nextIdx];
      f.voidStanceFlashTimer = 0.5;
      const stanceSpec = FIGHTER_SPECS[f.voidStance];
      spawnSparks(state, f.x, f.y - 95, stanceSpec.accentPrimary, 16, 360, 'ember');
      spawnFloatingText(
        state,
        f.x,
        f.y - 196,
        `${f.voidStance.toUpperCase()} STANCE`,
        stanceSpec.accentSecondary,
        0.95,
      );
    }
  }

  if (f.comboLinkTimer > 0) {
    f.comboLinkTimer = Math.max(0, f.comboLinkTimer - dt);
    if (f.comboLinkTimer === 0 && f.action !== 'attack_light') {
      f.comboStep = 1;
    }
  }

  f.weaponTrail.forEach((pt) => {
    pt.alpha -= dt * (f.style === 'wind' ? 8.5 : 6.5);
  });
  f.weaponTrail = f.weaponTrail.filter((pt) => pt.alpha > 0.02);

  f.offhandTrail.forEach((pt) => {
    pt.alpha -= dt * 8.5;
  });
  f.offhandTrail = f.offhandTrail.filter((pt) => pt.alpha > 0.02);

  f.kickTrail.forEach((pt) => {
    pt.alpha -= dt * 9.5;
  });
  f.kickTrail = f.kickTrail.filter((pt) => pt.alpha > 0.02);

  if (state.phase === 'FIGHTING') {
    bufferInputs(f, input, state.elapsed);
  } else {
    f.buffer = null;
  }

  if (f.action === 'intro') {
    f.actionTime = Math.min(f.actionDuration, f.actionTime + dt);
    f.x = f.id === 'p1' ? 360 : 920;
    f.y = FLOOR_Y;
    f.vx = 0;
    f.vy = 0;
    f.facing = f.id === 'p1' ? 1 : -1;
    f.grounded = true;

    const p = f.actionTime / Math.max(0.01, f.actionDuration);
    const shouldTrail =
      (f.style === 'fire' && p >= 0.38 && p <= 0.68) ||
      (f.style === 'water' && p >= 0.28 && p <= 0.76) ||
      (f.style === 'lightning' && p >= 0.22 && p <= 0.65);
    if (shouldTrail) {
      const pose = solveWorldPose(
        f.x,
        f.y,
        f.facing,
        f.style,
        'intro',
        f.actionTime,
        f.actionDuration,
        state.elapsed,
        1,
        false,
      );
      f.weaponTrail.push({
        x1: pose.weaponBase.x,
        y1: pose.weaponBase.y,
        x2: pose.weaponTip.x,
        y2: pose.weaponTip.y,
        alpha: f.style === 'fire' ? 0.72 : 0.56,
      });
    }
    return;
  }

  if (f.action === 'ko' || f.action === 'victory') {
    f.actionTime += dt;
    f.vx *= Math.pow(0.05, dt);
    applyPhysics(state, f, dt);
    return;
  }

  if (f.action === 'stunned') {
    f.actionTime += dt;
    f.stunTimer -= dt;
    f.vx *= Math.pow(0.02, dt);
    applyPhysics(state, f, dt);
    if (f.stunTimer <= 0) {
      f.action = f.grounded ? 'idle' : 'jump';
      f.actionTime = 0;
    }
    return;
  }

  if (f.action === 'hitstun') {
    f.actionTime += dt;
    f.vx *= Math.pow(0.06, dt);
    applyPhysics(state, f, dt);
    if (f.actionTime >= f.actionDuration) {
      f.action = f.grounded ? 'idle' : 'jump';
      f.actionTime = 0;
    }
    return;
  }

  // Sweep Knockdown ("Swept Off Their Feet"): Trip arc -> Floor impact (0.65s ground invuln) -> Wakeup choices
  if (f.action === 'knockdown') {
    f.actionTime += dt;

    const enterTechRoll = (rollDir: -1 | 1) => {
      f.action = 'wakeup_roll';
      f.knockdownPhase = 'none';
      f.knockdownWakeupChoice = 'none';
      f.knockdownRollDir = rollDir;
      f.actionTime = 0;
      f.actionDuration = SWEEP_KNOCKDOWN_SPECS.rollDuration;
      f.attackPhase = 'none';
      f.vx = rollDir * SWEEP_KNOCKDOWN_SPECS.rollSpeed;
      f.vy = 0;
      f.y = FLOOR_Y;
      f.grounded = true;
      f.invulnTimer = Math.max(f.invulnTimer, SWEEP_KNOCKDOWN_SPECS.rollInvuln);
      f.dodgeAfterimagesLeft = 3;
      f.dodgeAfterimageTimer = 0;
      f.buffer = null;
      sound.playWakeupRoll();
    };

    const enterWakeupKick = () => {
      const wk = SWEEP_KNOCKDOWN_SPECS.wakeupKick;
      f.facing = opponent.x >= f.x ? 1 : -1;
      f.action = 'wakeup_kick';
      f.knockdownPhase = 'none';
      f.knockdownWakeupChoice = 'none';
      f.actionTime = 0;
      f.actionDuration = wk.windup + wk.active + wk.recovery;
      f.attackPhase = 'windup';
      f.hasHitCurrentAttack = false;
      f.attackVariant = 'neutral';
      f.comboStep = 1;
      f.comboLinkTimer = 0;
      f.comboQueued = false;
      f.vx = f.facing * 125;
      f.vy = 0;
      f.y = FLOOR_Y;
      f.grounded = true;
      f.invulnTimer = wk.invuln;
      f.buffer = null;
      sound.playKickWhoosh('sweep');
    };

    if (state.phase === 'FIGHTING' && f.knockdownPhase !== 'trip') {
      if (input.kickPressed) {
        f.knockdownWakeupChoice = 'kick';
      } else if (input.left && !input.right) {
        f.knockdownWakeupChoice = 'roll_left';
      } else if (input.right && !input.left) {
        f.knockdownWakeupChoice = 'roll_right';
      }
    }

    if (f.knockdownPhase === 'trip') {
      applyPhysics(state, f, dt);
    } else if (f.knockdownPhase === 'down') {
      f.vx *= Math.pow(0.015, dt);
      applyPhysics(state, f, dt);

      if (f.actionTime >= SWEEP_KNOCKDOWN_SPECS.downDuration) {
        if (state.phase === 'FIGHTING') {
          if (f.knockdownWakeupChoice === 'kick' || input.kickPressed) {
            enterWakeupKick();
            return;
          }
          if (
            f.knockdownWakeupChoice === 'roll_left' ||
            (input.left && !input.right)
          ) {
            enterTechRoll(-1);
            return;
          }
          if (
            f.knockdownWakeupChoice === 'roll_right' ||
            (input.right && !input.left)
          ) {
            enterTechRoll(1);
            return;
          }
        }
        f.knockdownPhase = 'getup';
        f.actionTime = 0;
        f.actionDuration = SWEEP_KNOCKDOWN_SPECS.getupDuration;
      }
    } else {
      // 'getup' neutral stand-up (still allows late Kick cancel in early frames)
      f.vx *= Math.pow(0.015, dt);
      applyPhysics(state, f, dt);
      if (state.phase === 'FIGHTING' && f.actionTime < 0.14) {
        if (input.kickPressed) {
          enterWakeupKick();
          return;
        }
        if (input.left && !input.right && f.actionTime < 0.08) {
          enterTechRoll(-1);
          return;
        }
        if (input.right && !input.left && f.actionTime < 0.08) {
          enterTechRoll(1);
          return;
        }
      }
      if (f.actionTime >= f.actionDuration) {
        f.action = 'idle';
        f.knockdownPhase = 'none';
        f.knockdownWakeupChoice = 'none';
        f.actionTime = 0;
        f.vx = 0;
        f.facing = opponent.x >= f.x ? 1 : -1;
      }
    }
    return;
  }

  // Wakeup Tech Roll along dojo floor
  if (f.action === 'wakeup_roll') {
    f.actionTime += dt;
    f.dodgeAfterimageTimer -= dt;
    if (f.dodgeAfterimagesLeft > 0 && f.dodgeAfterimageTimer <= 0) {
      f.dodgeAfterimagesLeft -= 1;
      f.dodgeAfterimageTimer = 0.055;
      state.afterimages.push({
        x: f.x,
        y: f.y,
        facing: f.knockdownRollDir,
        style: f.style,
        action: 'wakeup_roll',
        actionTime: f.actionTime,
        comboStep: 1,
        alpha: 0.78,
      });
    }
    if (f.actionTime > SWEEP_KNOCKDOWN_SPECS.rollDuration * 0.76) {
      f.vx *= Math.pow(0.03, dt);
    }
    applyPhysics(state, f, dt);
    if (f.actionTime >= f.actionDuration) {
      f.action = f.grounded ? 'idle' : 'jump';
      f.actionTime = 0;
      f.vx = 0;
      f.facing = opponent.x >= f.x ? 1 : -1;
    }
    return;
  }

  // Wakeup Rising Kick
  if (f.action === 'wakeup_kick') {
    f.actionTime += dt;
    const wk = SWEEP_KNOCKDOWN_SPECS.wakeupKick;
    if (f.actionTime < wk.windup) f.attackPhase = 'windup';
    else if (f.actionTime < wk.windup + wk.active) f.attackPhase = 'active';
    else f.attackPhase = 'recovery';

    if (
      f.attackPhase === 'active' ||
      (f.attackPhase === 'recovery' &&
        f.actionTime < wk.windup + wk.active + 0.05)
    ) {
      const pose = solveWorldPose(
        f.x,
        f.y,
        f.facing,
        f.style,
        'wakeup_kick',
        f.actionTime,
        f.actionDuration,
        state.elapsed,
        1,
        f.disarmTimer > 0,
      );
      f.kickTrail.push({
        x1: pose.frontKnee.x,
        y1: pose.frontKnee.y,
        x2: pose.frontFoot.x,
        y2: pose.frontFoot.y,
        alpha: 0.88,
      });
    }

    f.vx *= Math.pow(0.02, dt);
    applyPhysics(state, f, dt);
    if (f.actionTime >= f.actionDuration) {
      f.action = f.grounded ? 'idle' : 'jump';
      f.attackPhase = 'none';
      f.actionTime = 0;
      f.vx = 0;
      f.facing = opponent.x >= f.x ? 1 : -1;
    }
    return;
  }

  // Victim locked inside a Martial Arts Throw
  if (f.action === 'thrown') {
    f.actionTime += dt;
    // Safety release if thrower got interrupted externally (e.g. stray projectile)
    if (opponent.action !== 'attack_grapple') {
      f.action = f.grounded ? 'idle' : 'jump';
      f.grapplePhase = 'none';
      f.actionTime = 0;
      if (f.y > FLOOR_Y) {
        f.y = FLOOR_Y;
        f.grounded = true;
      }
    }
    return;
  }

  // Attacker executing Martial Arts Throw / Grapple or Grab Whiff
  if (f.action === 'attack_grapple') {
    f.actionTime += dt;
    if (f.grapplePhase === 'whiff') {
      f.vx *= Math.pow(0.03, dt);
      applyPhysics(state, f, dt);
      if (f.actionTime >= f.actionDuration) {
        f.action = f.grounded ? 'idle' : 'jump';
        f.grapplePhase = 'none';
        f.actionTime = 0;
      }
      return;
    }

    if (f.grapplePhase === 'hold') {
      f.grappleTechWindow = Math.max(0, f.grappleTechWindow - dt);
      const defenderTechInput =
        opponentInput.grapplePressed ||
        (opponentInput.lightPressed && opponentInput.kickPressed);
      if (
        f.grappleTechWindow > 0 &&
        opponent.action === 'thrown' &&
        defenderTechInput
      ) {
        // Throw Tech! Cancel throw safely and push both back to neutral
        const pushDir: 1 | -1 = opponent.x >= f.x ? 1 : -1;
        f.action = 'idle';
        f.grapplePhase = 'none';
        f.actionTime = 0;
        f.vx = 0;
        f.y = FLOOR_Y;
        f.grounded = true;
        opponent.action = 'idle';
        opponent.grapplePhase = 'none';
        opponent.actionTime = 0;
        opponent.vx = 0;
        opponent.y = FLOOR_Y;
        opponent.grounded = true;

        const sep = Math.abs(opponent.x - f.x);
        if (sep < 110) {
          const pushOut = (110 - sep) * 0.5;
          f.x = Math.max(STAGE_LEFT, f.x - pushDir * pushOut);
          opponent.x = Math.min(STAGE_RIGHT, opponent.x + pushDir * pushOut);
        }
        f.clashPushTimer = 0.18;
        f.clashPushVx = -pushDir * 355;
        opponent.clashPushTimer = 0.18;
        opponent.clashPushVx = pushDir * 355;

        state.hitStopTimer = 0.085;
        state.shakeTimer = 0.16;
        state.shakeIntensity = 7;
        sound.playThrowTech();
        const midX = (f.x + opponent.x) * 0.5;
        const midY = FLOOR_Y - 102;
        state.particles.push({
          x: midX,
          y: midY,
          vx: 0,
          vy: 0,
          size: 34,
          color: '#fef08a',
          alpha: 0.96,
          life: 0.28,
          maxLife: 0.28,
          gravity: 0,
          kind: 'ring',
        });
        spawnSparks(state, midX, midY, '#fef08a', 18, 480, 'spark');
        spawnSparks(state, midX, midY, '#ffffff', 10, 420, 'spark');
        spawnFloatingText(state, midX, midY - 44, 'THROW TECH!', '#fef08a', 1.18);
        return;
      }

      if (f.actionTime >= GRAPPLE_SPECS.techWindow) {
        f.grapplePhase = 'toss';
        if (opponent.action === 'thrown') {
          opponent.grapplePhase = 'toss';
        }
      }
    }

    if (f.grapplePhase === 'toss' && opponent.action === 'thrown') {
      const tossP = Math.min(
        1,
        Math.max(
          0,
          (f.actionTime - GRAPPLE_SPECS.techWindow) / GRAPPLE_SPECS.tossDuration,
        ),
      );
      const easeP = 1 - Math.pow(1 - tossP, 1.45);
      opponent.x =
        f.grappleStartX + (f.grappleTargetX - f.grappleStartX) * easeP;
      const arcLift = Math.sin(tossP * Math.PI) * 128;
      opponent.y = FLOOR_Y - arcLift;
      opponent.grounded = tossP >= 1;

      if (tossP >= 1 && !f.grappleSlammed) {
        f.grappleSlammed = true;
        opponent.x = f.grappleTargetX;
        opponent.y = FLOOR_Y;
        opponent.grounded = true;
        if (f.grappleDir === 'back') {
          f.facing = opponent.x >= f.x ? 1 : -1;
        }
        const slamDmg = GRAPPLE_SPECS.damage;
        opponent.hp = Math.max(0, opponent.hp - slamDmg);
        opponent.hitFlashTimer = 0.16;
        addEnergyWithEnchantment(f, GRAPPLE_SPECS.energyGain);
        addEnergyWithEnchantment(opponent, 7);

        if (state.mode === 'training') {
          state.trainingRefillTimer = TRAINING_RESET_DELAY;
        }
        const slamTracker = f.id === 'p1' ? state.p1Combo : state.p2Combo;
        slamTracker.hits = 1;
        slamTracker.totalDamage = slamDmg;
        slamTracker.lastHitDamage = slamDmg;
        slamTracker.scalingPct = 100;
        slamTracker.starterKind = 'standard';
        slamTracker.linkMaxDuration = 0.28;
        slamTracker.linkTimer = 0.28;
        slamTracker.isActive = true;
        slamTracker.holdTimer = 0;
        slamTracker.fadeTimer = COMBO_FADE_DURATION;
        slamTracker.hitPulseId += 1;
        slamTracker.isNewRecord = false;
        slamTracker.moves = [
          {
            id: state.nextEntityId++,
            label: f.grappleDir === 'back' ? 'Back Throw' : 'Fwd Throw',
            tags: [],
            damage: slamDmg,
          },
        ];
        if (f.id === 'p1') {
          state.combo = cloneComboTracker(slamTracker);
        }

        const isFirstStrike =
          state.mode !== 'training' && !state.firstStrikeAwarded;
        if (isFirstStrike) {
          state.firstStrikeAwarded = true;
          f.energy = Math.min(f.maxEnergy, f.energy + 5);
          const strikeLabel =
            state.mode === 'local_pvp'
              ? `${f.id === 'p1' ? 'P1' : 'P2'} — ${f.name}`
              : f.name;
          triggerAnnouncerCallout(
            state,
            'first_strike',
            'FIRST STRIKE!',
            `${strikeLabel} · +5% Surge Energy`,
          );
        }

        state.combatStats[f.id].hitsLanded += 1;
        state.combatStats[f.id].highestCombo = Math.max(
          state.combatStats[f.id].highestCombo,
          1,
        );
        if (f.id === 'p1') {
          state.p1ComboHits = 1;
          state.p1UnstoppableShownForCombo = false;
          if (
            state.mode === 'versus' ||
            state.mode === 'arcade' ||
            state.mode === 'survival'
          ) {
            state.pendingStats.maxCombo = Math.max(
              state.pendingStats.maxCombo,
              1,
            );
          }
        } else {
          state.p2ComboHits = 1;
          state.p2UnstoppableShownForCombo = false;
        }

        // Second Wind check on thrown defender
        if (
          opponent.hp > 0 &&
          opponent.hp < opponent.maxHp * 0.25 &&
          !opponent.secondWindUsed &&
          opponent.perks.includes('second_wind')
        ) {
          opponent.secondWindUsed = true;
          opponent.secondWindFlashTimer = 0.6;
          const healAmount = Math.round(opponent.maxHp * 0.15);
          opponent.hp = Math.min(opponent.maxHp, opponent.hp + healAmount);
          opponent.energy = Math.min(opponent.maxEnergy, opponent.energy + 25);
          sound.playSecondWind();
          spawnSparks(state, opponent.x, opponent.y - 95, '#c4b5fd', 20, 380, 'ember');
          spawnFloatingText(
            state,
            opponent.x,
            opponent.y - 224,
            `SECOND WIND +${healAmount}`,
            '#c4b5fd',
            1.08,
          );
        }

        opponent.action = 'hitstun';
        opponent.grapplePhase = 'none';
        opponent.actionTime = 0;
        opponent.actionDuration = 0.28;
        opponent.vx =
          (opponent.x >= f.x ? 1 : -1) * 145;

        state.hitStopTimer = 0.065;
        state.shakeTimer = 0.22;
        state.shakeIntensity = 9;
        sound.playThrowSlam(f.style);
        state.particles.push({
          x: opponent.x,
          y: FLOOR_Y - 6,
          vx: 0,
          vy: 0,
          size: 36,
          color: spec.accentSecondary,
          alpha: 0.96,
          life: 0.3,
          maxLife: 0.3,
          gravity: 0,
          kind: 'ring',
        });
        spawnSparks(
          state,
          opponent.x,
          FLOOR_Y - 12,
          spec.accentPrimary,
          20,
          440,
          f.style === 'earth' ? 'rock' : f.style === 'water' ? 'droplet' : f.style === 'wind' ? 'wind' : 'ember',
        );
        spawnFloatingText(
          state,
          opponent.x,
          FLOOR_Y - 135,
          f.grappleDir === 'back' ? `-${slamDmg} SUPLEX!` : `-${slamDmg} THROW!`,
          spec.accentSecondary,
          1.14,
        );

        if (
          state.mode !== 'training' &&
          opponent.hp <= 0 &&
          f.roundsWon + 1 >= state.roundsToWin &&
          !(state.mode === 'survival' && f.id === 'p1')
        ) {
          triggerSlowMotionFinisher(state, opponent.x, FLOOR_Y - 36, f.style);
        }
      }
    }

    if (f.actionTime >= f.actionDuration) {
      f.action = 'idle';
      f.grapplePhase = 'none';
      f.actionTime = 0;
      f.facing = opponent.x >= f.x ? 1 : -1;
    }
    return;
  }

  // Shadow-step dodge
  if (f.action === 'dodge') {
    f.actionTime += dt;
    f.dodgeAfterimageTimer -= dt;
    if (f.dodgeAfterimagesLeft > 0 && f.dodgeAfterimageTimer <= 0) {
      f.dodgeAfterimagesLeft -= 1;
      f.dodgeAfterimageTimer = 0.044;
      state.afterimages.push({
        x: f.x,
        y: f.y,
        facing: f.facing,
        style: f.style,
        action: 'dodge',
        actionTime: f.actionTime,
        comboStep: 1,
        alpha: 0.85,
      });
    }
    // Slight ease-out at end of dash
    if (f.actionTime > DODGE_DURATION * 0.72) {
      f.vx *= Math.pow(0.04, dt);
    }
    applyPhysics(state, f, dt);
    if (f.actionTime >= f.actionDuration) {
      f.action = f.grounded ? 'idle' : 'jump';
      f.actionTime = 0;
      f.vx = 0;
    }
    return;
  }

  // Active Signature Skill execution
  if (f.action === 'skill') {
    f.actionTime += dt;
    if (f.style === 'fire') {
      f.vx *= Math.pow(0.03, dt);
      if (f.counterStanceTimer > 0 && Math.random() < 0.45) {
        spawnSparks(state, f.x, f.y - 90, '#ff6a1f', 1, 140, 'ember');
      }
    } else if (f.style === 'wind') {
      if (input.left && !input.right) f.vx = -effectiveWalkSpeed * 0.85;
      else if (input.right && !input.left) f.vx = effectiveWalkSpeed * 0.85;
      if (Math.random() < 0.65) {
        spawnSparks(state, f.x, f.y - 60, '#34d399', 1, 190, 'wind');
      }
    } else if (f.style === 'void') {
      if (Math.random() < 0.7) {
        state.afterimages.push({
          x: f.x,
          y: f.y,
          facing: f.facing,
          style: 'void',
          action: 'skill',
          actionTime: f.actionTime,
          comboStep: 1,
          alpha: 0.65,
        });
      }
      if (f.actionTime >= f.actionDuration && !f.voidPhaseBurstDone) {
        f.voidPhaseBurstDone = true;
        f.vx = 0;
        f.facing = opponent.x >= f.x ? 1 : -1;
        state.particles.push({
          x: f.x,
          y: f.y - 84,
          vx: 0,
          vy: 0,
          size: 42,
          color: '#e879f9',
          alpha: 0.96,
          life: 0.3,
          maxLife: 0.3,
          gravity: 0,
          kind: 'ring',
        });
        spawnSparks(state, f.x, f.y - 84, '#c026d3', 24, 460, 'ember');
        if (
          opponent.action !== 'ko' &&
          opponent.invulnTimer <= 0 &&
          Math.abs(opponent.x - f.x) <= 148 &&
          Math.abs(opponent.y - f.y) <= 140
        ) {
          applyDamageHit(
            state,
            f,
            opponent,
            opponentInput,
            14,
            265,
            0.34,
            10,
            4,
            false,
            0,
            (f.x + opponent.x) * 0.5,
            f.y - 90,
            false,
            false,
            false,
            false,
            false,
            'Void Phase',
          );
        }
      }
    } else if (f.style === 'lightning') {
      if (Math.random() < 0.75) {
        state.afterimages.push({
          x: f.x,
          y: f.y,
          facing: f.facing,
          style: 'lightning',
          action: 'skill',
          actionTime: f.actionTime,
          comboStep: 1,
          alpha: 0.75,
        });
        spawnSparks(state, f.x, f.y - 78, '#a855f7', 2, 220, 'spark');
      }
      if (
        !f.voltDashDone &&
        ((Math.abs(opponent.x - f.x) <= 135 && Math.abs(opponent.y - f.y) <= 135) ||
          f.actionTime >= f.actionDuration * 0.72)
      ) {
        f.voltDashDone = true;
        f.facing = opponent.x >= f.x ? 1 : -1;
        state.particles.push({
          x: f.x,
          y: f.y - 84,
          vx: 0,
          vy: 0,
          size: 38,
          color: '#c4b5fd',
          alpha: 0.95,
          life: 0.25,
          maxLife: 0.25,
          gravity: 0,
          kind: 'ring',
        });
        spawnSparks(state, f.x, f.y - 84, '#e9d5ff', 18, 420, 'spark');
        if (
          opponent.action !== 'ko' &&
          opponent.invulnTimer <= 0 &&
          Math.abs(opponent.x - f.x) <= 145 &&
          Math.abs(opponent.y - f.y) <= 135
        ) {
          applyDamageHit(
            state,
            f,
            opponent,
            opponentInput,
            12,
            185,
            0.28,
            8,
            3,
            false,
            0,
            (f.x + opponent.x) * 0.5,
            f.y - 86,
            false,
            false,
            false,
            false,
            false,
            'Volt Step',
          );
        }
      }
    } else {
      f.vx *= Math.pow(0.04, dt);
    }

    applyPhysics(state, f, dt);
    if (f.actionTime >= f.actionDuration) {
      f.action = f.grounded ? 'idle' : 'jump';
      f.actionTime = 0;
    }
    return;
  }

  // Active attacks, kicks, throws & surges
  if (
    f.action === 'attack_light' ||
    f.action === 'attack_heavy' ||
    f.action === 'attack_throw' ||
    f.action === 'surge' ||
    isKickAction(f.action)
  ) {
    // Allow 55ms Light+Kick startup chord cancel into Close-Range Grapple
    if (
      state.phase === 'FIGHTING' &&
      f.grounded &&
      f.actionTime < 0.055 &&
      !f.hasHitCurrentAttack &&
      ((f.action === 'attack_light' &&
        f.attackVariant === 'neutral' &&
        f.comboStep === 1 &&
        input.kickPressed) ||
        (f.action === 'kick_stand' && input.lightPressed))
    ) {
      startGrapple(state, f, opponent, input);
      return;
    }

    const windupChillMult =
      f.chillTimer > 0 && f.attackPhase === 'windup' ? 0.65 : 1;
    f.actionTime += dt * windupChillMult;

    // Queue next hit in 3-hit neutral light combo
    if (
      state.phase === 'FIGHTING' &&
      f.action === 'attack_light' &&
      f.attackVariant === 'neutral' &&
      f.comboStep < 3 &&
      input.lightPressed
    ) {
      f.comboQueued = true;
    }

    // Queue next hit in 3-hit standing kick chain (Snap -> Roundhouse -> Crescent Axe)
    if (
      state.phase === 'FIGHTING' &&
      f.action === 'kick_stand' &&
      f.comboStep < 3 &&
      input.kickPressed
    ) {
      f.kickComboQueued = true;
    }

    let windup = 0;
    let active = 0;
    let recovery = 0;
    const isDisarmed = f.disarmTimer > 0;
    if (f.action === 'attack_light') {
      const atk = getEffectiveTimings(
        f,
        getLightAttackSpec(f.style, f.comboStep, isDisarmed, f.attackVariant),
      );
      windup = atk.windup;
      active = atk.active;
      recovery = atk.recovery;
    } else if (f.action === 'attack_heavy') {
      const atk = getEffectiveTimings(
        f,
        getHeavyAttackSpec(f.style, isDisarmed, f.attackVariant),
      );
      windup = atk.windup;
      active = atk.active;
      recovery = atk.recovery;
    } else if (f.action === 'attack_throw') {
      const atk = THROW_SPECS[f.style];
      windup = atk.windup;
      active = atk.active;
      recovery = atk.recovery;
    } else if (isKickAction(f.action)) {
      const atk = getEffectiveTimings(
        f,
        getKickAttackSpec(f.action, f.comboStep),
      );
      windup = atk.windup;
      active = atk.active;
      recovery = atk.recovery;
    } else {
      windup = spec.surge.windup;
      active = spec.surge.active;
      recovery = spec.surge.recovery;
    }

    // Air + Heavy Diving Slam keeps active phase until floor impact
    if (
      f.action === 'attack_heavy' &&
      f.attackVariant === 'air' &&
      f.airHeavyDiving &&
      !f.grounded
    ) {
      if (f.actionTime >= windup) {
        f.vy = Math.max(f.vy, 1080);
        if (f.actionTime >= windup + active - 0.01) {
          f.actionTime = windup + active - 0.01;
        }
      }
    }

    const prevPhase: AttackPhase = f.attackPhase;
    if (f.actionTime < windup) f.attackPhase = 'windup';
    else if (f.actionTime < windup + active) f.attackPhase = 'active';
    else f.attackPhase = 'recovery';

    // Spawn throwing projectile during throw active window
    if (
      f.action === 'attack_throw' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn
    ) {
      f.surgeTriggeredSpawn = true;
      const throwSpec = THROW_SPECS[f.style];
      const spawnX = f.x + f.facing * 36;
      const spawnY = f.y - 96;
      state.shockwaves.push({
        id: state.nextEntityId++,
        kind: 'throw_projectile',
        ownerId: f.id,
        style: f.style,
        projectileStyle: f.style,
        originX: spawnX,
        x: spawnX,
        y: spawnY,
        vx: f.facing * throwSpec.speed,
        width: throwSpec.width,
        height: throwSpec.height,
        damage: throwSpec.damage,
        knockback: throwSpec.knockback,
        stunDuration: 0,
        life: 1.45,
        maxLife: 1.45,
        hasHit: false,
        hitsRemaining: 1,
        hitCooldown: 0,
      });
      spawnSparks(state, spawnX, spawnY, throwSpec.secondary, 6, 220, 'spark');
    }

    // Record weapon, fist, or kick trails during active swing
    if (
      f.action !== 'attack_throw' &&
      (f.attackPhase === 'active' ||
        (f.attackPhase === 'recovery' && f.actionTime < windup + active + 0.05))
    ) {
      const pose = solveWorldPose(
        f.x,
        f.y,
        f.facing,
        f.style,
        f.action,
        f.actionTime,
        f.actionDuration,
        state.elapsed,
        f.comboStep,
        isDisarmed,
        f.attackVariant,
        f.grappleDir,
        f.grapplePhase,
      );
      if (isKickAction(f.action)) {
        f.kickTrail.push({
          x1: pose.frontKnee.x,
          y1: pose.frontKnee.y,
          x2: pose.frontFoot.x + 6 * f.facing,
          y2: pose.frontFoot.y,
          alpha: 0.9,
        });
      } else if (isDisarmed && f.action !== 'surge') {
        const useBackFist =
          f.action === 'attack_light' &&
          f.attackVariant === 'neutral' &&
          f.comboStep === 2;
        const elbow = useBackFist ? pose.backElbow : pose.frontElbow;
        const hand = useBackFist ? pose.backHand : pose.frontHand;
        f.weaponTrail.push({
          x1: elbow.x,
          y1: elbow.y,
          x2: hand.x + 8 * f.facing,
          y2: hand.y,
          alpha: 0.78,
        });
      } else {
        f.weaponTrail.push({
          x1: pose.weaponBase.x,
          y1: pose.weaponBase.y,
          x2: pose.weaponTip.x,
          y2: pose.weaponTip.y,
          alpha: 1,
        });
        if (f.style === 'wind' || f.style === 'ice') {
          f.offhandTrail.push({
            x1: pose.backWeaponBase.x,
            y1: pose.backWeaponBase.y,
            x2: pose.backWeaponTip.x,
            y2: pose.backWeaponTip.y,
            alpha: 1,
          });
        }
      }
    }

    // Cancel late neutral light recovery directly into next combo hit if queued
    if (
      f.action === 'attack_light' &&
      f.attackVariant === 'neutral' &&
      f.comboQueued &&
      f.comboStep < 3 &&
      f.actionTime >= windup + active + recovery * 0.3
    ) {
      const nextStep = (f.comboStep + 1) as 2 | 3;
      f.buffer = null;
      startAttack(f, opponent, 'light', nextStep, input, state, false);
      return;
    }

    // Cancel standing kick directly into next hit of 3-hit Kick Chain (Snap -> Roundhouse -> Axe)
    if (
      state.phase === 'FIGHTING' &&
      f.action === 'kick_stand' &&
      f.kickComboQueued &&
      f.comboStep < 3 &&
      f.actionTime >=
        (f.lastMoveHitConnected
          ? windup + active * 0.55
          : windup + active + recovery * 0.25)
    ) {
      const nextStep = (f.comboStep + 1) as 2 | 3;
      const cancelInput = getEffectiveBufferedInput(f, input);
      f.buffer = null;
      startAttack(f, opponent, 'kick', nextStep, cancelInput, state, true);
      return;
    }

    // Dynamic Free-Flow Combo Cancel Windows (active hit-frames & early recovery on hit, Armed & Unarmed)
    if (
      state.phase === 'FIGHTING' &&
      f.lastMoveHitConnected &&
      f.actionTime >= windup + active * 0.48
    ) {
      const bufferedCmd = f.buffer?.command ?? null;
      const cancelInput = getEffectiveBufferedInput(f, input);

      // Launcher -> Jump Cancel (Up + Heavy on hit -> Jump -> Air Light / Air Kick)
      if (
        f.action === 'attack_heavy' &&
        f.attackVariant === 'up' &&
        f.grounded &&
        (bufferedCmd === 'jump' || (input.up && !f.wasUpHeld))
      ) {
        f.buffer = null;
        f.action = 'jump';
        f.actionTime = 0;
        f.attackPhase = 'none';
        f.attackVariant = 'neutral';
        f.comboStep = 1;
        f.grounded = false;
        f.vy = jumpVel * 0.94;
        f.vx = f.facing * Math.max(195, effectiveWalkSpeed * 0.72);
        f.dynamicCancelSmearTimer = 0.24;
        for (let i = 0; i < 6; i++) {
          state.particles.push({
            x: f.x + (Math.random() - 0.5) * 34,
            y: FLOOR_Y - 4,
            vx: (Math.random() - 0.5) * 140,
            vy: -40 - Math.random() * 90,
            size: 3.5 + Math.random() * 3,
            color: i % 2 === 0 ? '#e7e5e4' : spec.accentSecondary,
            alpha: 0.85,
            life: 0.2,
            maxLife: 0.2,
            gravity: 220,
            kind: 'dust',
          });
        }
        return;
      }

      // Light -> Kick / Directional Kick  OR  Light -> Directional Heavy
      if (f.action === 'attack_light') {
        if (bufferedCmd === 'kick' || input.kickPressed) {
          f.buffer = null;
          startAttack(f, opponent, 'kick', 1, cancelInput, state, true);
          return;
        }
        if (bufferedCmd === 'heavy' || input.heavyPressed) {
          f.buffer = null;
          startAttack(f, opponent, 'heavy', 1, cancelInput, state, true);
          return;
        }
      }

      // Kick -> Heavy  OR  Kick -> Signature Skill
      if (
        isKickAction(f.action) &&
        f.action !== 'kick_sweep' &&
        f.action !== 'kick_handstand_sweep'
      ) {
        if (
          (bufferedCmd === 'skill' || input.skillPressed) &&
          f.skillCooldown <= 0
        ) {
          f.buffer = null;
          f.dynamicCancelSmearTimer = 0.26;
          startSignatureSkill(state, f, opponent, cancelInput);
          return;
        }
        if (bufferedCmd === 'heavy' || input.heavyPressed) {
          f.buffer = null;
          startAttack(f, opponent, 'heavy', 1, cancelInput, state, true);
          return;
        }
      }
    }

    // Allow shadow-step dodge cancel out of light attack recovery
    if (
      state.phase === 'FIGHTING' &&
      input.dodgeDir !== 0 &&
      f.dodgeCooldown <= 0 &&
      f.grounded &&
      f.action === 'attack_light' &&
      f.attackPhase === 'recovery'
    ) {
      startDodge(f, input.dodgeDir);
      return;
    }

    // Wind Heavy forward lunge sustain during active frames
    if (
      f.style === 'wind' &&
      f.action === 'attack_heavy' &&
      (f.attackVariant === 'neutral' || f.attackVariant === 'forward') &&
      f.attackPhase === 'active'
    ) {
      f.vx = f.facing * (f.attackVariant === 'forward' ? 450 : 410);
    }

    // Fire Surge: Flame Dash movement & afterimages
    if (f.action === 'surge' && f.style === 'fire') {
      if (f.attackPhase === 'active') {
        const t = (f.actionTime - windup) / active;
        const clampedT = Math.max(0, Math.min(1, t));
        f.x =
          f.surgeDashStartX +
          (f.surgeDashTargetX - f.surgeDashStartX) * clampedT;
        f.vx = 0;
        if (Math.random() < 0.75) {
          state.afterimages.push({
            x: f.x,
            y: f.y,
            facing: f.facing,
            style: f.style,
            action: f.action,
            actionTime: f.actionTime,
            comboStep: 1,
            alpha: 0.9,
          });
          spawnSparks(state, f.x, f.y - 75, '#ff6b2b', 2, 180, 'ember');
        }
      } else if (prevPhase === 'active' && f.attackPhase === 'recovery') {
        f.facing = opponent.x >= f.x ? 1 : -1;
      }
    }

    // Earth Surge: Seismic Slam shockwave
    if (
      f.action === 'surge' &&
      f.style === 'earth' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn
    ) {
      f.surgeTriggeredSpawn = true;
      state.shakeTimer = 0.25;
      state.shakeIntensity = 9;
      const spawnX = f.x + f.facing * 38;
      state.shockwaves.push({
        id: state.nextEntityId++,
        kind: 'seismic',
        ownerId: f.id,
        style: 'earth',
        originX: spawnX,
        x: spawnX,
        y: FLOOR_Y,
        vx: f.facing * 690,
        width: 72,
        height: 60,
        damage: spec.surge.damage,
        knockback: spec.surge.knockback,
        stunDuration: 1.15,
        life: 1.45,
        maxLife: 1.45,
        hasHit: false,
        hitsRemaining: 1,
        hitCooldown: 0,
      });
      state.particles.push({
        x: spawnX,
        y: FLOOR_Y - 6,
        vx: 0,
        vy: 0,
        size: 26,
        color: '#fbbf24',
        alpha: 0.95,
        life: 0.26,
        maxLife: 0.26,
        gravity: 0,
        kind: 'ring',
      });
      spawnSparks(state, spawnX, FLOOR_Y - 12, '#f59e0b', 16, 420, 'rock');
    }

    // Water Surge: Tidal Pull water whip launch
    if (
      f.action === 'surge' &&
      f.style === 'water' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn
    ) {
      f.surgeTriggeredSpawn = true;
      const originX = f.x + f.facing * 32;
      state.shockwaves.push({
        id: state.nextEntityId++,
        kind: 'tidal_whip',
        ownerId: f.id,
        style: 'water',
        originX,
        x: originX + f.facing * 28,
        y: FLOOR_Y - 94,
        vx: f.facing * 980,
        width: 96,
        height: 76,
        damage: spec.surge.damage,
        knockback: 0,
        stunDuration: 0,
        life: 0.72,
        maxLife: 0.72,
        hasHit: false,
        hitsRemaining: 1,
        hitCooldown: 0,
      });
      spawnSparks(state, originX, FLOOR_Y - 94, '#67e8f9', 12, 320, 'droplet');
    }

    // Wind Surge: Gale Tempest whirlwind tornado summon
    if (
      f.action === 'surge' &&
      f.style === 'wind' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn
    ) {
      f.surgeTriggeredSpawn = true;
      state.shakeTimer = 0.2;
      state.shakeIntensity = 6;
      const spawnX = f.x + f.facing * 54;
      state.shockwaves.push({
        id: state.nextEntityId++,
        kind: 'gale_tornado',
        ownerId: f.id,
        style: 'wind',
        originX: spawnX,
        x: spawnX,
        y: FLOOR_Y,
        vx: f.facing * 455,
        width: 92,
        height: 225,
        damage: spec.surge.damage,
        knockback: spec.surge.knockback,
        stunDuration: 0,
        life: 1.55,
        maxLife: 1.55,
        hasHit: false,
        hitsRemaining: 4,
        hitCooldown: 0,
      });
      spawnSparks(state, spawnX, FLOOR_Y - 60, '#a7f3d0', 16, 380, 'wind');
    }

    // Lightning Surge: Thunderclap sky-to-ground lightning pillar
    if (
      f.action === 'surge' &&
      f.style === 'lightning' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn
    ) {
      f.surgeTriggeredSpawn = true;
      state.shakeTimer = 0.28;
      state.shakeIntensity = 11;
      const pillarX = Math.max(
        STAGE_LEFT + 55,
        Math.min(STAGE_RIGHT - 55, f.x + f.facing * 175),
      );
      state.shockwaves.push({
        id: state.nextEntityId++,
        kind: 'lightning_pillar',
        ownerId: f.id,
        style: 'lightning',
        originX: pillarX,
        x: pillarX,
        y: FLOOR_Y,
        vx: 0,
        width: 118,
        height: 460,
        damage: spec.surge.damage,
        knockback: spec.surge.knockback,
        stunDuration: 0.55,
        life: 0.44,
        maxLife: 0.44,
        hasHit: false,
        hitsRemaining: 1,
        hitCooldown: 0,
      });
      state.particles.push({
        x: pillarX,
        y: FLOOR_Y - 12,
        vx: 0,
        vy: 0,
        size: 46,
        color: '#c4b5fd',
        alpha: 0.96,
        life: 0.32,
        maxLife: 0.32,
        gravity: 0,
        kind: 'ring',
      });
      spawnSparks(state, pillarX, FLOOR_Y - 48, '#a855f7', 26, 520, 'spark');
      spawnSparks(state, pillarX, FLOOR_Y - 140, '#ffffff', 14, 420, 'spark');
    }

    // Ice Surge: Absolute Zero traveling wave of jagged floor ice spikes
    if (
      f.action === 'surge' &&
      f.style === 'ice' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn
    ) {
      f.surgeTriggeredSpawn = true;
      state.shakeTimer = 0.22;
      state.shakeIntensity = 8;
      const spawnX = f.x + f.facing * 44;
      state.shockwaves.push({
        id: state.nextEntityId++,
        kind: 'ice_wave',
        ownerId: f.id,
        style: 'ice',
        originX: spawnX,
        x: spawnX,
        y: FLOOR_Y,
        vx: f.facing * 720,
        width: 86,
        height: 92,
        damage: spec.surge.damage,
        knockback: spec.surge.knockback,
        stunDuration: 0,
        life: 1.45,
        maxLife: 1.45,
        hasHit: false,
        hitsRemaining: 1,
        hitCooldown: 0,
      });
      state.particles.push({
        x: spawnX,
        y: FLOOR_Y - 10,
        vx: 0,
        vy: 0,
        size: 32,
        color: '#38bdf8',
        alpha: 0.95,
        life: 0.26,
        maxLife: 0.26,
        gravity: 0,
        kind: 'ring',
      });
      spawnSparks(state, spawnX, FLOOR_Y - 26, '#bae6fd', 20, 400, 'droplet');
    }

    // Light Surge: Radiant Nova wide horizontal beam of solar energy
    if (
      f.action === 'surge' &&
      f.style === 'light' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn
    ) {
      f.surgeTriggeredSpawn = true;
      state.shakeTimer = 0.24;
      state.shakeIntensity = 9;
      const originX = f.x + f.facing * 36;
      state.shockwaves.push({
        id: state.nextEntityId++,
        kind: 'solar_beam',
        ownerId: f.id,
        style: 'light',
        originX,
        x: originX + f.facing * 72,
        y: FLOOR_Y - 102,
        vx: f.facing * 1550,
        width: 140,
        height: 96,
        damage: spec.surge.damage,
        knockback: spec.surge.knockback,
        stunDuration: 0,
        life: 0.52,
        maxLife: 0.52,
        hasHit: false,
        hitsRemaining: 1,
        hitCooldown: 0,
      });
      state.particles.push({
        x: originX,
        y: FLOOR_Y - 102,
        vx: 0,
        vy: 0,
        size: 40,
        color: '#fef08a',
        alpha: 0.96,
        life: 0.28,
        maxLife: 0.28,
        gravity: 0,
        kind: 'ring',
      });
      spawnSparks(state, originX, FLOOR_Y - 102, '#fde047', 22, 460, 'ember');
    }

    // Void Surge: Eclipse Rift — vanish, reappear mid-air at center, slam down with dual void shockwaves
    if (f.action === 'surge' && f.style === 'void') {
      if (prevPhase === 'windup' && f.attackPhase === 'active') {
        spawnSparks(state, f.x, f.y - 80, '#c026d3', 24, 420, 'ember');
        state.afterimages.push({
          x: f.x,
          y: f.y,
          facing: f.facing,
          style: 'void',
          action: 'surge',
          actionTime: f.actionTime,
          comboStep: 1,
          alpha: 0.95,
        });
        f.x = ARENA_WIDTH * 0.5;
        f.y = FLOOR_Y - 245;
        f.grounded = false;
        f.vx = 0;
        f.vy = 0;
        f.facing = opponent.x >= f.x ? 1 : -1;
        spawnSparks(state, f.x, f.y - 80, '#e879f9', 20, 380, 'ember');
      } else if (f.attackPhase === 'active') {
        const activeElapsed = f.actionTime - windup;
        if (activeElapsed < 0.16) {
          f.x = ARENA_WIDTH * 0.5;
          f.y = FLOOR_Y - 245;
          f.grounded = false;
          f.vx = 0;
          f.vy = 0;
        } else {
          const slamT = Math.min(1, (activeElapsed - 0.16) / 0.18);
          f.y = FLOOR_Y - 245 * (1 - slamT * slamT);
          f.vx = 0;
          f.vy = 0;
          if (slamT < 1 && Math.random() < 0.85) {
            state.afterimages.push({
              x: f.x,
              y: f.y,
              facing: f.facing,
              style: 'void',
              action: 'surge',
              actionTime: f.actionTime,
              comboStep: 1,
              alpha: 0.85,
            });
          }
          if (slamT >= 1 && !f.surgeTriggeredSpawn) {
            f.surgeTriggeredSpawn = true;
            f.y = FLOOR_Y;
            f.grounded = true;
            state.shakeTimer = 0.3;
            state.shakeIntensity = 12;
            state.particles.push({
              x: f.x,
              y: FLOOR_Y - 8,
              vx: 0,
              vy: 0,
              size: 40,
              color: '#e879f9',
              alpha: 0.95,
              life: 0.34,
              maxLife: 0.34,
              gravity: 0,
              kind: 'ring',
            });
            spawnSparks(state, f.x, FLOOR_Y - 14, '#c026d3', 24, 480, 'ember');
            ([-1, 1] as const).forEach((dir) => {
              const spawnX = f.x + dir * 32;
              state.shockwaves.push({
                id: state.nextEntityId++,
                kind: 'void_rift',
                ownerId: f.id,
                style: 'void',
                originX: spawnX,
                x: spawnX,
                y: FLOOR_Y,
                vx: dir * 640,
                width: 78,
                height: 82,
                damage: spec.surge.damage,
                knockback: spec.surge.knockback,
                stunDuration: 0,
                life: 1.4,
                maxLife: 1.4,
                hasHit: false,
                hitsRemaining: 1,
                hitCooldown: 0,
              });
            });
          }
        }
      }
    }

    if (
      f.grounded &&
      f.action !== 'surge' &&
      !isAerialKickAction(f.action) &&
      f.action !== 'kick_handstand_sweep' &&
      !(
        f.style === 'wind' &&
        f.action === 'attack_heavy' &&
        (f.attackVariant === 'neutral' || f.attackVariant === 'forward') &&
        f.attackPhase === 'active'
      )
    ) {
      f.vx *= Math.pow(0.02, dt);
    } else if (f.grounded && f.action === 'kick_handstand_sweep') {
      f.vx *= Math.pow(0.22, dt);
    }
    if (!(f.action === 'surge' && f.style === 'void' && f.attackPhase === 'active')) {
      applyPhysics(state, f, dt);
    }

    if (f.actionTime >= f.actionDuration) {
      const wasChainable =
        (f.action === 'attack_light' && f.attackVariant === 'neutral') ||
        f.action === 'kick_stand';
      const finishedStep = f.comboStep;
      f.attackPhase = 'none';
      f.attackVariant = 'neutral';
      f.airHeavyDiving = false;
      f.action = f.grounded ? 'idle' : 'jump';
      f.actionTime = 0;

      if (wasChainable && finishedStep < 3) {
        f.comboLinkTimer = COMBO_LINK_WINDOW;
      } else {
        f.comboStep = 1;
        f.comboLinkTimer = 0;
      }
    }
    return;
  }

  // Actionable state: auto-face when grounded
  if (f.grounded) {
    f.facing = opponent.x >= f.x ? 1 : -1;
  }

  // Check Shadow-Step Dodge trigger
  if (
    state.phase === 'FIGHTING' &&
    input.dodgeDir !== 0 &&
    f.dodgeCooldown <= 0 &&
    f.grounded &&
    isActionable(f)
  ) {
    startDodge(f, input.dodgeDir);
    return;
  }

  // Check buffered commands during FIGHTING
  if (state.phase === 'FIGHTING' && f.buffer && isActionable(f)) {
    const cmd = f.buffer.command;
    if (cmd === 'surge' && f.energy >= f.maxEnergy && f.grounded) {
      f.buffer = null;
      if (queuedSurges) {
        f.energy = 0;
        f.vx = 0;
        f.facing = opponent.x >= f.x ? 1 : -1;
        f.comboStep = 1;
        f.comboLinkTimer = 0;
        f.comboQueued = false;
        queuedSurges.push(f.id);
      } else {
        startAttack(f, opponent, 'surge');
      }
      return;
    }
    if (cmd === 'skill' && f.skillCooldown <= 0) {
      f.buffer = null;
      startSignatureSkill(state, f, opponent, input);
      return;
    }
    if (cmd === 'grapple') {
      const canSnapFromJumpStartup =
        !f.grounded && f.action === 'jump' && f.actionTime < 0.075 && f.vy < 0;
      if (f.grounded || canSnapFromJumpStartup) {
        f.buffer = null;
        f.y = FLOOR_Y;
        f.vy = 0;
        f.grounded = true;
        startGrapple(state, f, opponent, input);
        return;
      }
    }
    if (cmd === 'heavy') {
      const bufInput = getEffectiveBufferedInput(f, input);
      f.buffer = null;
      // Allow responsive Up + Heavy anti-air even if Jump started within 75ms
      if (
        !f.grounded &&
        f.action === 'jump' &&
        f.actionTime < 0.075 &&
        f.vy < 0 &&
        bufInput.up
      ) {
        f.y = FLOOR_Y;
        f.vy = 0;
        f.grounded = true;
      }
      startAttack(f, opponent, 'heavy', 1, bufInput, state);
      return;
    }
    if (cmd === 'kick') {
      const bufInput = getEffectiveBufferedInput(f, input);
      f.buffer = null;
      const nextKickStep: 1 | 2 | 3 =
        f.comboLinkTimer > 0 && f.comboStep < 3
          ? ((f.comboStep + 1) as 2 | 3)
          : 1;
      startAttack(f, opponent, 'kick', nextKickStep, bufInput, state);
      return;
    }
    if (cmd === 'light') {
      const bufInput = getEffectiveBufferedInput(f, input);
      f.buffer = null;
      // Allow responsive Up + Light anti-air even if Jump started within 75ms
      if (
        !f.grounded &&
        f.action === 'jump' &&
        f.actionTime < 0.075 &&
        f.vy < 0 &&
        bufInput.up
      ) {
        f.y = FLOOR_Y;
        f.vy = 0;
        f.grounded = true;
      }
      const nextStep: 1 | 2 | 3 =
        f.comboLinkTimer > 0 && f.comboStep < 3
          ? ((f.comboStep + 1) as 2 | 3)
          : 1;
      startAttack(f, opponent, 'light', nextStep, bufInput, state);
      return;
    }
    if (cmd === 'throw' && f.throwCooldown <= 0) {
      f.buffer = null;
      startAttack(f, opponent, 'throw');
      return;
    }
    if (cmd === 'jump' && f.grounded) {
      f.buffer = null;
      f.comboStep = 1;
      f.comboLinkTimer = 0;
      f.vy = jumpVel;
      f.grounded = false;
      f.action = 'jump';
      f.actionTime = 0;
    }
  }

  // Standard locomotion & stance during FIGHTING
  if (state.phase === 'FIGHTING') {
    const away = isHoldingAway(f, input);
    const opponentThreatening =
      (opponent.action === 'attack_light' ||
        opponent.action === 'attack_heavy' ||
        opponent.action === 'surge') &&
      Math.abs(opponent.x - f.x) < 260;

    const dummyHoldingGuard =
      state.mode === 'training' &&
      f.isAI &&
      (state.training.dummyBehavior === 'block_always' ||
        (state.training.dummyBehavior === 'block_after_first' &&
          state.ai.dummyBlockHoldTimer > 0));

    if (f.grounded) {
      if (input.up) {
        f.comboStep = 1;
        f.comboLinkTimer = 0;
        f.vy = jumpVel;
        f.grounded = false;
        f.action = 'jump';
        f.actionTime = 0;
      } else if (input.down) {
        f.vx = 0;
        f.action = 'crouch';
      } else if (away && (opponentThreatening || dummyHoldingGuard)) {
        f.vx = 0;
        f.action = 'block';
      } else if (input.left && !input.right) {
        f.vx = -(away ? effectiveWalkSpeed * 0.78 : effectiveWalkSpeed);
        f.action = 'walk';
      } else if (input.right && !input.left) {
        f.vx = away ? effectiveWalkSpeed * 0.78 : effectiveWalkSpeed;
        f.action = 'walk';
      } else {
        f.vx = 0;
        f.action = 'idle';
      }
    } else {
      // Hayate Gale Vault: allow refreshed mid-air double jump on fresh Up press
      if (f.canExtraAirJump && upFreshPress) {
        f.canExtraAirJump = false;
        f.vy = jumpVel * 0.92;
        f.action = 'jump';
        f.actionTime = 0;
        spawnSparks(state, f.x, f.y - 30, '#a7f3d0', 10, 280, 'wind');
      }
      const airSpeedRatio = f.perks.includes('acrobat') ? 0.96 : 0.85;
      if (input.left && !input.right) f.vx = -effectiveWalkSpeed * airSpeedRatio;
      else if (input.right && !input.left) f.vx = effectiveWalkSpeed * airSpeedRatio;
      f.action = 'jump';
    }
  } else {
    f.vx = 0;
    if (f.grounded) {
      f.action = 'idle';
    }
  }

  if (f.clashPushTimer > 0) {
    f.vx = f.clashPushVx * (f.clashPushTimer / 0.16);
  }

  applyPhysics(state, f, dt);
}

function applyPhysics(state: GameState, f: Fighter, dt: number) {
  f.x += f.vx * dt;
  if (!f.grounded) {
    f.vy += GRAVITY * dt;
    f.y += f.vy * dt;
    if (f.y >= FLOOR_Y) {
      f.y = FLOOR_Y;
      f.vy = 0;
      f.grounded = true;
      f.canExtraAirJump = false;

      if (
        f.action === 'attack_heavy' &&
        f.attackVariant === 'air' &&
        f.airHeavyDiving
      ) {
        f.airHeavyDiving = false;
        f.vx = 0;
        const atk = getEffectiveTimings(
          f,
          getHeavyAttackSpec(f.style, f.disarmTimer > 0, 'air'),
        );
        f.actionTime = Math.max(f.actionTime, atk.windup + atk.active);
        f.attackPhase = 'recovery';
        const spec = FIGHTER_SPECS[f.style];
        state.shakeTimer = 0.18;
        state.shakeIntensity = 7;
        sound.playThrowSlam(f.style);
        state.particles.push({
          x: f.x,
          y: FLOOR_Y - 5,
          vx: 0,
          vy: 0,
          size: 30,
          color: spec.accentSecondary,
          alpha: 0.95,
          life: 0.25,
          maxLife: 0.25,
          gravity: 0,
          kind: 'ring',
        });
        spawnSparks(
          state,
          f.x,
          FLOOR_Y - 10,
          spec.accentPrimary,
          16,
          380,
          f.style === 'earth'
            ? 'rock'
            : f.style === 'water'
              ? 'droplet'
              : f.style === 'wind'
                ? 'wind'
                : 'ember',
        );
      } else if (f.action === 'knockdown' && !f.knockdownSlammed) {
        f.knockdownSlammed = true;
        f.knockdownPhase = 'down';
        f.actionTime = 0;
        f.actionDuration = SWEEP_KNOCKDOWN_SPECS.downDuration;
        f.vx *= 0.35;
        f.invulnTimer = Math.max(f.invulnTimer, SWEEP_KNOCKDOWN_SPECS.groundInvuln);
        state.shakeTimer = Math.max(state.shakeTimer, 0.16);
        state.shakeIntensity = Math.max(state.shakeIntensity, 6);
        sound.playSweepThud(f.style);

        const spec = FIGHTER_SPECS[f.style];
        state.particles.push({
          x: f.x,
          y: FLOOR_Y - 4,
          vx: 0,
          vy: 0,
          size: 28,
          color: 'rgba(226, 218, 204, 0.72)',
          alpha: 0.75,
          life: 0.28,
          maxLife: 0.28,
          gravity: 0,
          kind: 'ring',
        });
        for (let i = 0; i < 14; i++) {
          const dir = i % 2 === 0 ? 1 : -1;
          state.particles.push({
            x: f.x + (Math.random() - 0.5) * 46,
            y: FLOOR_Y - 4 - Math.random() * 6,
            vx: dir * (70 + Math.random() * 170),
            vy: -35 - Math.random() * 95,
            size: 8 + Math.random() * 9,
            color: i % 3 === 0 ? '#e7dfd3' : '#b8afa4',
            alpha: 0.68,
            life: 0.32 + Math.random() * 0.24,
            maxLife: 0.56,
            gravity: 120,
            kind: 'dust',
          });
        }
        spawnSparks(
          state,
          f.x,
          FLOOR_Y - 8,
          spec.accentPrimary,
          7,
          240,
          f.style === 'earth'
            ? 'rock'
            : f.style === 'water'
              ? 'droplet'
              : f.style === 'wind'
                ? 'wind'
                : 'ember',
        );
      } else if (f.action === 'jump' || isAerialKickAction(f.action)) {
        f.action = 'idle';
        f.attackPhase = 'none';
        f.actionTime = 0;
      }
    }
  }
  f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
}

function resolvePushboxes(p1: Fighter, p2: Fighter) {
  // Allow phasing through during Flame Dash, Shadow-Step Dodge invuln, Knockdown/Tech Roll, Grapples, or KO
  if (
    p1.invulnTimer > 0 ||
    p2.invulnTimer > 0 ||
    p1.action === 'knockdown' ||
    p2.action === 'knockdown' ||
    p1.action === 'wakeup_roll' ||
    p2.action === 'wakeup_roll' ||
    (p1.action === 'surge' && p1.style === 'fire' && p1.attackPhase === 'active') ||
    (p2.action === 'surge' && p2.style === 'fire' && p2.attackPhase === 'active') ||
    p1.action === 'attack_grapple' ||
    p2.action === 'attack_grapple' ||
    p1.action === 'thrown' ||
    p2.action === 'thrown' ||
    p1.action === 'ko' ||
    p2.action === 'ko'
  ) {
    return;
  }

  if (Math.abs(p1.y - p2.y) > 95) return;

  const minDist = 56;
  const dx = p2.x - p1.x;
  const absDx = Math.abs(dx);
  if (absDx < minDist) {
    const overlap = (minDist - absDx) * 0.5;
    const dir = dx >= 0 ? 1 : -1;
    p1.x = Math.max(STAGE_LEFT, p1.x - dir * overlap);
    p2.x = Math.min(STAGE_RIGHT, p2.x + dir * overlap);
  }
}

function triggerSlowMotionFinisher(
  state: GameState,
  impactX: number,
  impactY: number,
  style: ElementStyle,
) {
  const spec = FIGHTER_SPECS[style];
  state.slowMoTimer = SLOW_MO_DURATION;
  state.slowMoDuration = SLOW_MO_DURATION;
  state.cameraTargetZoom = 1.24;
  state.cameraFocusX = impactX;
  state.cameraFocusY = impactY;

  // Bright expanding elemental shockwave rings
  state.particles.push({
    x: impactX,
    y: impactY,
    vx: 0,
    vy: 0,
    size: 46,
    color: spec.accentSecondary,
    alpha: 1,
    life: 0.45,
    maxLife: 0.45,
    gravity: 0,
    kind: 'ring',
  });
  state.particles.push({
    x: impactX,
    y: impactY,
    vx: 0,
    vy: 0,
    size: 28,
    color: spec.accentPrimary,
    alpha: 0.95,
    life: 0.35,
    maxLife: 0.35,
    gravity: 0,
    kind: 'ring',
  });
  spawnSparks(state, impactX, impactY, spec.accentSecondary, 24, 520, 'spark');
}

function addEnergyWithEnchantment(f: Fighter, baseAmount: number) {
  const mult = f.enchantment === 'overcharge' ? 1.3 : 1;
  const gain = Math.round(baseAmount * mult);
  f.energy = Math.min(f.maxEnergy, f.energy + gain);
}

function spawnLifestealParticles(state: GameState, attacker: Fighter) {
  for (let i = 0; i < 10; i++) {
    state.particles.push({
      x: attacker.x + (Math.random() - 0.5) * 40,
      y: attacker.y - 30 - Math.random() * 80,
      vx: (Math.random() - 0.5) * 36,
      vy: -115 - Math.random() * 90,
      size: 2.5 + Math.random() * 2.5,
      color: i % 2 === 0 ? '#ef4444' : '#fca5a5',
      alpha: 0.95,
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.7,
      gravity: -160,
      kind: 'ember',
    });
  }
}

function triggerWeaponClash(
  state: GameState,
  p1: Fighter,
  p2: Fighter,
  b1: Rect,
  b2: Rect,
) {
  // Prevent same swing from triggering multiple clashes
  p1.hasHitCurrentAttack = true;
  p2.hasHitCurrentAttack = true;

  // Cancel both swings smoothly back into neutral stance
  [p1, p2].forEach((f) => {
    f.action = f.grounded ? 'idle' : 'jump';
    f.attackPhase = 'none';
    f.actionTime = 0;
    f.comboStep = 1;
    f.comboLinkTimer = 0;
    f.comboQueued = false;
  });

  const interLeft = Math.max(b1.x, b2.x);
  const interRight = Math.min(b1.x + b1.w, b2.x + b2.w);
  const interTop = Math.max(b1.y, b2.y);
  const interBottom = Math.min(b1.y + b1.h, b2.y + b2.h);
  const clashX = (interLeft + interRight) * 0.5;
  const clashY = (interTop + interBottom) * 0.5;

  // Smooth push-apart back to neutral spacing
  const dir = p2.x >= p1.x ? 1 : -1;
  const sep = Math.abs(p2.x - p1.x);
  if (sep < 96) {
    const pushOut = (96 - sep) * 0.5;
    p1.x = Math.max(STAGE_LEFT, p1.x - dir * pushOut);
    p2.x = Math.min(STAGE_RIGHT, p2.x + dir * pushOut);
  }
  p1.clashPushTimer = 0.16;
  p1.clashPushVx = -dir * 340;
  p2.clashPushTimer = 0.16;
  p2.clashPushVx = dir * 340;

  // Grant +10% Elemental Surge energy to both fighters
  p1.energy = Math.min(p1.maxEnergy, p1.energy + CLASH_ENERGY_BONUS);
  p2.energy = Math.min(p2.maxEnergy, p2.energy + CLASH_ENERGY_BONUS);

  // Hit-stop, screen shake, double-metallic ring, white + elemental sparks
  state.hitStopTimer = 0.085;
  state.shakeTimer = 0.16;
  state.shakeIntensity = 7;
  sound.playClash();

  state.particles.push({
    x: clashX,
    y: clashY,
    vx: 0,
    vy: 0,
    size: 32,
    color: '#ffffff',
    alpha: 0.95,
    life: 0.28,
    maxLife: 0.28,
    gravity: 0,
    kind: 'ring',
  });
  spawnSparks(state, clashX, clashY, '#ffffff', 16, 520, 'spark');
  spawnSparks(
    state,
    clashX,
    clashY,
    FIGHTER_SPECS[p1.style].accentPrimary,
    10,
    430,
    'spark',
  );
  spawnSparks(
    state,
    clashX,
    clashY,
    FIGHTER_SPECS[p2.style].accentPrimary,
    10,
    430,
    'spark',
  );
  spawnFloatingText(state, clashX, clashY - 38, 'CLASH!', '#ffffff', 1.15);
}

function spawnDroppedWeapon(
  state: GameState,
  defender: Fighter,
  knockDir: 1 | -1,
) {
  const pose = solveWorldPose(
    defender.x,
    defender.y,
    defender.facing,
    defender.style,
    defender.action,
    defender.actionTime,
    defender.actionDuration,
    state.elapsed,
    defender.comboStep,
    false,
    defender.attackVariant,
    defender.grappleDir,
    defender.grapplePhase,
  );
  state.droppedWeapons.push({
    id: state.nextEntityId++,
    style: defender.style,
    x: pose.frontHand.x,
    y: pose.frontHand.y,
    vx: knockDir * (165 + Math.random() * 65),
    vy: -560,
    angle: 0,
    vAngle: knockDir * 13.5,
    facing: defender.facing,
    life: 6.0,
    maxLife: 6.0,
    bounces: 0,
  });
  spawnSparks(
    state,
    pose.frontHand.x,
    pose.frontHand.y,
    '#fef08a',
    22,
    460,
    'spark',
  );
}

function applyDamageHit(
  state: GameState,
  attacker: Fighter,
  defender: Fighter,
  defenderInput: InputState,
  damage: number,
  knockback: number,
  hitstun: number,
  energyOnHit: number,
  energyOnBlock: number,
  isSurge: boolean,
  stunDuration = 0,
  hitX?: number,
  hitY?: number,
  isMultiHitTick = false,
  isComboFinisher = false,
  isHeadHit = false,
  isProjectile = false,
  isCounterSlash = false,
  moveLabel?: string,
) {
  const spec = FIGHTER_SPECS[attacker.style];
  const defenderWasGrounded = defender.grounded;
  const isKick =
    !isProjectile &&
    !isCounterSlash &&
    (isKickAction(attacker.action) || attacker.action === 'wakeup_kick');
  const isLowSweep =
    !isProjectile &&
    !isCounterSlash &&
    (attacker.action === 'kick_sweep' ||
      attacker.action === 'kick_handstand_sweep' ||
      ((attacker.action === 'attack_light' ||
        attacker.action === 'attack_heavy') &&
        attacker.attackVariant === 'down'));

  const impactX = hitX ?? (attacker.x + defender.x) * 0.5;
  const impactY = hitY ?? (isLowSweep ? defender.y - 36 : defender.y - 105);
  const knockDir = isProjectile
    ? impactX <= defender.x
      ? 1
      : -1
    : attacker.x <= defender.x
      ? 1
      : -1;

  // Yuki Signature Skill: Glacial Mirror reflects non-Surge hits, shatters for frost damage, and chills attacker
  if (!isSurge && !isCounterSlash && defender.glacialMirrorTimer > 0) {
    defender.glacialMirrorTimer = 0;
    defender.glacialMirrorFlashTimer = 0.45;
    defender.invulnTimer = Math.max(defender.invulnTimer, 0.24);
    attacker.chillTimer = Math.max(attacker.chillTimer, CHILL_DURATION);
    sound.playGlacialShatter();
    state.particles.push({
      x: defender.x,
      y: defender.y - 90,
      vx: 0,
      vy: 0,
      size: 38,
      color: '#38bdf8',
      alpha: 0.96,
      life: 0.3,
      maxLife: 0.3,
      gravity: 0,
      kind: 'ring',
    });
    spawnSparks(state, defender.x, defender.y - 90, '#bae6fd', 24, 460, 'droplet');
    spawnFloatingText(
      state,
      defender.x,
      defender.y - 208,
      'GLACIAL MIRROR!',
      '#7dd3fc',
      1.12,
    );
    spawnFloatingText(
      state,
      attacker.x,
      attacker.y - 196,
      'CHILLED!',
      '#bae6fd',
      0.95,
    );

    if (Math.abs(attacker.x - defender.x) <= 235) {
      const emptyDefInput: InputState = {
        left: false,
        right: false,
        up: false,
        down: false,
        lightPressed: false,
        heavyPressed: false,
        kickPressed: false,
        grapplePressed: false,
        surgePressed: false,
        throwPressed: false,
        skillPressed: false,
        dodgeDir: 0,
      };
      applyDamageHit(
        state,
        defender,
        attacker,
        emptyDefInput,
        14,
        220,
        0.3,
        8,
        3,
        false,
        0,
        (defender.x + attacker.x) * 0.5,
        attacker.y - 92,
        false,
        false,
        false,
        false,
        true,
        'Glacial Shatter',
      );
    }
    return;
  }

  // Kazan Signature Skill: Ember Counter stance triggers on incoming non-Surge melee/kick/projectile
  if (!isSurge && !isCounterSlash && defender.counterStanceTimer > 0) {
    defender.counterStanceTimer = 0;
    defender.counterFlashTimer = 0.42;
    defender.invulnTimer = 0.28;
    defender.action = defender.grounded ? 'idle' : 'jump';
    defender.actionTime = 0;
    defender.vx = 0;

    state.afterimages.push({
      x: defender.x,
      y: defender.y,
      facing: defender.facing,
      style: defender.style,
      action: 'skill',
      actionTime: 0.15,
      comboStep: 1,
      alpha: 0.9,
    });
    const approachDir: 1 | -1 = attacker.x >= defender.x ? 1 : -1;
    const flashX = Math.max(
      STAGE_LEFT + 32,
      Math.min(STAGE_RIGHT - 32, attacker.x - approachDir * 68),
    );
    defender.x = flashX;
    defender.facing = attacker.x >= defender.x ? 1 : -1;
    state.afterimages.push({
      x: (flashX + attacker.x) * 0.5,
      y: defender.y,
      facing: defender.facing,
      style: 'fire',
      action: 'attack_heavy',
      actionTime: 0.25,
      comboStep: 1,
      alpha: 0.85,
    });

    sound.playEmberCounterTrigger();
    spawnSparks(state, defender.x, defender.y - 96, '#ff6a1f', 22, 480, 'ember');
    spawnFloatingText(
      state,
      defender.x,
      defender.y - 208,
      'EMBER COUNTER!',
      '#ffb830',
      1.16,
    );

    const emptyDefInput: InputState = {
      left: false,
      right: false,
      up: false,
      down: false,
      lightPressed: false,
      heavyPressed: false,
      kickPressed: false,
      grapplePressed: false,
      surgePressed: false,
      throwPressed: false,
      skillPressed: false,
      dodgeDir: 0,
    };
    applyDamageHit(
      state,
      defender,
      attacker,
      emptyDefInput,
      18,
      340,
      0.38,
      14,
      0,
      false,
      0,
      attacker.x,
      attacker.y - 98,
      false,
      false,
      false,
      false,
      true,
      'Ember Counter',
    );
    return;
  }

  const holdingAway = isHoldingAway(defender, defenderInput);
  const guardingHighOrLow = isLowSweep
    ? holdingAway && defenderInput.down
    : defender.action === 'block' || holdingAway;

  const canBlock =
    !isSurge &&
    !isCounterSlash &&
    defender.grounded &&
    defender.action !== 'hitstun' &&
    defender.action !== 'stunned' &&
    defender.action !== 'knockdown' &&
    defender.action !== 'wakeup_roll' &&
    defender.action !== 'wakeup_kick' &&
    defender.action !== 'attack_light' &&
    defender.action !== 'attack_heavy' &&
    defender.action !== 'attack_throw' &&
    defender.action !== 'attack_grapple' &&
    defender.action !== 'thrown' &&
    !isKickAction(defender.action) &&
    defender.action !== 'surge' &&
    defender.action !== 'dodge' &&
    defender.action !== 'skill' &&
    guardingHighOrLow;

  // Flying Jump / Wall-Jump Kick bounces back slightly upon striking or being guarded
  if (
    !isProjectile &&
    !isCounterSlash &&
    (attacker.action === 'kick_jump' || attacker.action === 'kick_wall_jump')
  ) {
    attacker.vx = -attacker.facing * (attacker.action === 'kick_wall_jump' ? 210 : 175);
    attacker.vy = Math.min(attacker.vy, -320);
    attacker.grounded = false;
  }

  const wasStunnedBeforeHit =
    defender.action === 'hitstun' || defender.action === 'stunned';

  if (state.mode === 'training') {
    state.trainingRefillTimer = TRAINING_RESET_DELAY;
  }

  if (canBlock) {
    const blockedComboTracker =
      attacker.id === 'p1' ? state.p1Combo : state.p2Combo;
    if (blockedComboTracker.isActive) {
      finalizeComboTracker(state, blockedComboTracker);
      if (attacker.id === 'p1') {
        state.combo = cloneComboTracker(blockedComboTracker);
      }
    }

    const isPerfectParry =
      defender.perks.includes('shockwave_guard') &&
      defender.awayHoldDuration <= PERFECT_PARRY_WINDOW;

    if (isPerfectParry) {
      defender.action = 'block';
      defender.blockFlashTimer = 0.24;
      defender.parryFlashTimer = 0.28;
      defender.vx = 0;
      defender.comboStep = 1;
      defender.comboLinkTimer = 0;
      addEnergyWithEnchantment(defender, 6);

      if (!isProjectile) {
        attacker.clashPushTimer = 0.16;
        attacker.clashPushVx = -knockDir * 330;
        attacker.vx = -knockDir * 330;
      }

      state.hitStopTimer = 0.065;
      sound.playPerfectParry();
      state.particles.push({
        x: impactX,
        y: impactY,
        vx: 0,
        vy: 0,
        size: 38,
        color: '#ffffff',
        alpha: 1,
        life: 0.26,
        maxLife: 0.26,
        gravity: 0,
        kind: 'ring',
      });
      spawnSparks(state, impactX, impactY, '#ffffff', 18, 480, 'spark');
      spawnFloatingText(
        state,
        defender.x,
        defender.y - 182,
        'PARRY!',
        '#ffffff',
        1.15,
      );
      return;
    }

    const chip = isProjectile ? 0 : Math.max(1, Math.round(damage * 0.2));
    defender.hp = Math.max(0, defender.hp - chip);
    defender.action = 'block';
    defender.blockFlashTimer = 0.16;
    defender.vx = knockDir * knockback * (isProjectile ? 0.26 : 0.38);
    defender.comboStep = 1;
    defender.comboLinkTimer = 0;
    addEnergyWithEnchantment(attacker, energyOnBlock);
    addEnergyWithEnchantment(defender, isProjectile ? 2 : 4);

    state.hitStopTimer = 0.032;
    sound.playBlock();
    spawnSparks(state, impactX, impactY, '#fde68a', 10, 290, 'spark');
    spawnFloatingText(
      state,
      defender.x,
      defender.y - 168,
      isProjectile ? 'BLOCKED' : `-${chip} GUARD`,
      '#fde68a',
      0.78,
    );
  } else {
    const hasStoneArmor = defender.stoneArmorTimer > 0;

    // Check Iron Will poise (or Kage's Amber Earth Stance poise): absorb Light Attack or Kick during Heavy wind-up
    const earthStancePoise =
      !isSurge &&
      !isProjectile &&
      !isCounterSlash &&
      (attacker.action === 'attack_light' || isKick) &&
      defender.isBoss &&
      defender.voidStance === 'earth' &&
      defender.action === 'attack_heavy' &&
      defender.attackPhase === 'windup';

    const ironWillPoise =
      !earthStancePoise &&
      !isSurge &&
      !isProjectile &&
      !isCounterSlash &&
      (attacker.action === 'attack_light' || isKick) &&
      defender.enchantment === 'iron_will' &&
      defender.action === 'attack_heavy' &&
      defender.attackPhase === 'windup' &&
      defender.ironWillCooldown <= 0;

    const hasPoise = earthStancePoise || ironWillPoise || hasStoneArmor;
    const wasInWindup = defender.attackPhase === 'windup';
    const isCounterHit = !hasPoise && !isProjectile && !isCounterSlash && wasInWindup;
    const isFirstStrike =
      !hasPoise && state.mode !== 'training' && !state.firstStrikeAwarded;

    if (isFirstStrike) {
      state.firstStrikeAwarded = true;
      attacker.energy = Math.min(attacker.maxEnergy, attacker.energy + 5);
    }

    // Critical Hit calculation on unblocked melee/kick strikes
    let isCrit = false;
    if (!isSurge && !isProjectile && !isCounterSlash && !hasPoise) {
      const baseCrit =
        attacker.action === 'attack_heavy' || isComboFinisher
          ? CRIT_CHANCE_HEAVY
          : CRIT_CHANCE_LIGHT;
      const windupBonus = wasInWindup ? CRIT_WINDUP_BONUS : 0;
      const critChance =
        state.mode === 'training' && state.training.forceCritDisarm
          ? 1
          : Math.min(1, baseCrit + windupBonus);
      isCrit = Math.random() < critChance;
    }

    const headMult =
      isHeadHit && !isSurge && !isProjectile ? HEAD_HIT_MULTIPLIER : 1;
    const critMult = isCrit ? CRIT_DAMAGE_MULTIPLIER : 1;
    const counterMult = isCounterHit ? 1.1 : 1;
    const headhunterMult =
      attacker.perks.includes('headhunter') && (isHeadHit || isCrit) ? 1.2 : 1;
    const ironGripMult =
      !isSurge &&
      !isProjectile &&
      !isCounterSlash &&
      attacker.perks.includes('iron_grip') &&
      (isKick || attacker.disarmTimer > 0)
        ? 1.3
        : 1;
    const stoneArmorMult = hasStoneArmor ? 0.4 : 1;

    const comboTracker =
      attacker.id === 'p1' ? state.p1Combo : state.p2Combo;
    const isComboContinuation =
      !hasPoise &&
      wasStunnedBeforeHit &&
      comboTracker.isActive &&
      comboTracker.hits > 0;
    const nextComboHit = isComboContinuation ? comboTracker.hits + 1 : 1;
    const starterKind: ComboStarterKind =
      nextComboHit === 1
        ? (attacker.action === 'attack_light' &&
            attacker.attackVariant === 'down') ||
          attacker.action === 'kick_stand' ||
          attacker.action === 'kick_knee'
          ? 'fast'
          : attacker.action === 'attack_heavy' || isCounterHit
            ? 'heavy_counter'
            : 'standard'
        : comboTracker.starterKind;
    const rawComboScale = getComboDamageScale(nextComboHit, starterKind);
    const comboScale =
      state.mode === 'training' && !state.training.damageScalingEnabled
        ? 1
        : rawComboScale;

    const finalDamage = Math.max(
      1,
      Math.round(
        damage *
          headMult *
          critMult *
          counterMult *
          headhunterMult *
          ironGripMult *
          stoneArmorMult *
          comboScale,
      ),
    );

    // Weapon Disarm check: unblocked Critical Head Hit or Critical Heavy Attack on an armed opponent
    let triggeredDisarm = false;
    if (
      !isSurge &&
      !isProjectile &&
      !isCounterSlash &&
      !hasPoise &&
      isCrit &&
      defender.disarmTimer <= 0 &&
      (isHeadHit || attacker.action === 'attack_heavy') &&
      !(defender.isBoss && defender.bossDisarmedThisRound)
    ) {
      const disarmProb =
        state.mode === 'training' && state.training.forceCritDisarm
          ? 1
          : DISARM_CHANCE;
      if (Math.random() < disarmProb) {
        triggeredDisarm = true;
        defender.disarmTimer = defender.perks.includes('iron_grip')
          ? DISARM_DURATION * 0.5
          : DISARM_DURATION;
        defender.disarmFlashTimer = 0.4;
        if (defender.isBoss) {
          defender.bossDisarmedThisRound = true;
        }
        state.disarmBannerText = `${defender.name} DISARMED!`;
        state.disarmBannerTimer = 1.25;
        spawnDroppedWeapon(state, defender, knockDir);
      }
    }

    defender.hp = Math.max(0, defender.hp - finalDamage);
    defender.hitFlashTimer = isCrit ? 0.16 : 0.11;
    addEnergyWithEnchantment(attacker, energyOnHit);
    addEnergyWithEnchantment(defender, isMultiHitTick ? 3 : isProjectile ? 5 : 9);

    // Energy Siphon perk: landing directional Kicks or Throwing Weapons drains 8% Surge energy
    if (
      (isKick || isProjectile) &&
      attacker.perks.includes('energy_siphon') &&
      defender.energy > 0
    ) {
      const stolen = Math.min(defender.energy, 8);
      defender.energy = Math.max(0, defender.energy - stolen);
      attacker.energy = Math.min(attacker.maxEnergy, attacker.energy + stolen);
      sound.playEnergySiphon();
      spawnFloatingText(
        state,
        attacker.x,
        attacker.y - 164,
        `+${Math.round(stolen)}% SIPHON`,
        '#22d3ee',
        0.84,
      );
    }

    // Second Wind perk: once per match, dropping below 25% HP restores 15% HP and grants +25% Surge
    if (
      defender.hp > 0 &&
      defender.hp < defender.maxHp * 0.25 &&
      !defender.secondWindUsed &&
      defender.perks.includes('second_wind')
    ) {
      defender.secondWindUsed = true;
      defender.secondWindFlashTimer = 0.6;
      const healAmount = Math.round(defender.maxHp * 0.15);
      defender.hp = Math.min(defender.maxHp, defender.hp + healAmount);
      defender.energy = Math.min(defender.maxEnergy, defender.energy + 25);
      sound.playSecondWind();
      state.particles.push({
        x: defender.x,
        y: defender.y - 95,
        vx: 0,
        vy: 0,
        size: 42,
        color: '#a78bfa',
        alpha: 0.96,
        life: 0.36,
        maxLife: 0.36,
        gravity: 0,
        kind: 'ring',
      });
      spawnSparks(state, defender.x, defender.y - 95, '#c4b5fd', 20, 380, 'ember');
      spawnFloatingText(
        state,
        defender.x,
        defender.y - 224,
        `SECOND WIND +${healAmount}`,
        '#c4b5fd',
        1.08,
      );
    }

    if (!isProjectile && !isCounterSlash) {
      attacker.lastMoveHitConnected = true;
    }

    const triggersSweepKnockdown =
      !hasPoise &&
      !isSurge &&
      !isProjectile &&
      !isCounterSlash &&
      defenderWasGrounded &&
      defender.hp > 0 &&
      (attacker.action === 'kick_sweep' ||
        attacker.action === 'kick_handstand_sweep' ||
        (attacker.action === 'attack_heavy' &&
          attacker.attackVariant === 'down'));

    if (hasPoise) {
      if (ironWillPoise) {
        defender.ironWillCooldown = IRON_WILL_COOLDOWN;
      }
      if (!hasStoneArmor) {
        defender.ironWillFlashTimer = 0.28;
      }
      sound.playPoise();
      spawnSparks(
        state,
        impactX,
        impactY,
        hasStoneArmor || earthStancePoise ? '#fbbf24' : '#e2e8f0',
        14,
        340,
        hasStoneArmor ? 'rock' : 'spark',
      );
      spawnFloatingText(
        state,
        defender.x,
        defender.y - 176,
        `-${finalDamage} ${
          hasStoneArmor
            ? 'STONE ARMOR'
            : earthStancePoise
              ? 'EARTH POISE'
              : 'IRON WILL'
        }`,
        hasStoneArmor || earthStancePoise ? '#fde047' : '#e2e8f0',
        0.95,
      );
    } else {
      defender.attackPhase = 'none';
      defender.comboStep = 1;
      defender.comboLinkTimer = 0;
      defender.comboQueued = false;

      if (triggersSweepKnockdown) {
        defender.action = 'knockdown';
        defender.knockdownPhase = 'trip';
        defender.knockdownSlammed = false;
        defender.knockdownWakeupChoice = 'none';
        defender.actionTime = 0;
        defender.actionDuration = 1.4;
        defender.buffer = null;
        defender.vx = knockDir * SWEEP_KNOCKDOWN_SPECS.tripVx;
        defender.vy = SWEEP_KNOCKDOWN_SPECS.tripLaunchVy;
        defender.grounded = false;
        defender.invulnTimer = Math.max(defender.invulnTimer, 0.45);
      } else {
        defender.vx = knockDir * (triggeredDisarm ? Math.max(knockback, 310) : knockback);
        // Up + Heavy Rising Launcher pops foe upward for Jump Cancel aerial follow-ups
        if (
          !isProjectile &&
          !isCounterSlash &&
          attacker.action === 'attack_heavy' &&
          attacker.attackVariant === 'up' &&
          defender.hp > 0
        ) {
          defender.vy = -560;
          defender.vx = knockDir * 110;
          defender.grounded = false;
        } else if (
          !isProjectile &&
          !isCounterSlash &&
          attacker.action === 'kick_stand' &&
          attacker.comboStep === 3 &&
          !defender.grounded
        ) {
          // Overhead Crescent Axe Kick slams airborne foes downward
          defender.vy = Math.max(defender.vy, 680);
          defender.vx = knockDir * 190;
        } else if (
          !isProjectile &&
          !isCounterSlash &&
          attacker.action === 'kick_backflip' &&
          defender.hp > 0
        ) {
          // Backflip Somersault Kick clips chin with upward pop
          defender.vy = Math.min(defender.vy, -390);
          defender.grounded = false;
        }
        if (stunDuration > 0) {
          defender.action = 'stunned';
          defender.stunTimer = stunDuration;
          defender.actionTime = 0;
        } else {
          defender.action = 'hitstun';
          defender.actionTime = 0;
          defender.actionDuration = triggeredDisarm
            ? Math.max(hitstun, 0.36)
            : attacker.action === 'attack_heavy' && attacker.attackVariant === 'up'
              ? Math.max(hitstun, 0.56)
              : hitstun;
        }
      }

      if (attacker.id === 'p1') {
        if (wasStunnedBeforeHit && state.p1ComboHits > 0) {
          state.p1ComboHits += 1;
        } else {
          state.p1ComboHits = 1;
          state.p1UnstoppableShownForCombo = false;
        }
      } else {
        if (wasStunnedBeforeHit && state.p2ComboHits > 0) {
          state.p2ComboHits += 1;
        } else {
          state.p2ComboHits = 1;
          state.p2UnstoppableShownForCombo = false;
        }
      }

      // Track per-fighter post-match combat breakdown stats
      const activeCombo =
        attacker.id === 'p1' ? state.p1ComboHits : state.p2ComboHits;
      const fighterStats = state.combatStats[attacker.id];
      fighterStats.hitsLanded += 1;
      if (isCrit) fighterStats.criticalHits += 1;
      if (triggeredDisarm) fighterStats.weaponDisarms += 1;
      fighterStats.highestCombo = Math.max(fighterStats.highestCombo, activeCombo);

      if (
        (state.mode === 'versus' ||
          state.mode === 'arcade' ||
          state.mode === 'survival') &&
        attacker.id === 'p1'
      ) {
        if (isCrit) state.pendingStats.criticalHits += 1;
        if (triggeredDisarm) state.pendingStats.weaponDisarms += 1;
        state.pendingStats.maxCombo = Math.max(
          state.pendingStats.maxCombo,
          state.p1ComboHits,
        );
      }

      const remStun = getDefenderRemainingStun(defender);
      const moveTags: ComboMoveTag[] = [];
      if (isCrit) moveTags.push('CRIT');
      if (isHeadHit && !isSurge) moveTags.push('HEAD');
      if (isCounterHit) moveTags.push('COUNTER');
      if (isSurge) moveTags.push('SURGE');
      const resolvedMoveLabel = deriveComboMoveLabel(
        attacker,
        isSurge,
        isProjectile,
        isCounterSlash,
        moveLabel,
      );

      comboTracker.hits = nextComboHit;
      comboTracker.totalDamage =
        nextComboHit === 1
          ? finalDamage
          : comboTracker.totalDamage + finalDamage;
      comboTracker.lastHitDamage = finalDamage;
      comboTracker.scalingPct = Math.round(comboScale * 100);
      comboTracker.starterKind = starterKind;
      comboTracker.linkMaxDuration = Math.max(0.22, remStun);
      comboTracker.linkTimer = comboTracker.linkMaxDuration;
      comboTracker.isActive = true;
      comboTracker.holdTimer = 0;
      comboTracker.fadeTimer = COMBO_FADE_DURATION;
      comboTracker.hitPulseId += 1;

      const moveCategory = deriveComboMoveCategory(
        attacker,
        isSurge,
        isProjectile,
        isCounterSlash,
      );

      if (nextComboHit === 1) {
        comboTracker.isNewRecord = false;
        comboTracker.dynamicBonusTriggered = false;
        comboTracker.moveCategories = [moveCategory];
        comboTracker.moves = [
          {
            id: state.nextEntityId++,
            label: resolvedMoveLabel,
            tags: moveTags,
            damage: finalDamage,
          },
        ];
      } else {
        if (!comboTracker.moveCategories.includes(moveCategory)) {
          comboTracker.moveCategories.push(moveCategory);
        }
        const lastMove = comboTracker.moves[comboTracker.moves.length - 1];
        if (isMultiHitTick && lastMove && lastMove.label === resolvedMoveLabel) {
          lastMove.damage += finalDamage;
          for (const tag of moveTags) {
            if (!lastMove.tags.includes(tag)) {
              lastMove.tags.push(tag);
            }
          }
        } else {
          comboTracker.moves = [
            ...comboTracker.moves,
            {
              id: state.nextEntityId++,
              label: resolvedMoveLabel,
              tags: moveTags,
              damage: finalDamage,
            },
          ].slice(-4);
        }

        // Dynamic Combo Variety Bonus: 4+ hits mixing 3+ distinct move types -> +10% Surge energy
        if (
          nextComboHit >= 4 &&
          comboTracker.moveCategories.length >= 3 &&
          !comboTracker.dynamicBonusTriggered
        ) {
          comboTracker.dynamicBonusTriggered = true;
          const bonusEnergy = Math.round(
            attacker.maxEnergy * DYNAMIC_COMBO_ENERGY_BONUS_PCT,
          );
          attacker.energy = Math.min(
            attacker.maxEnergy,
            attacker.energy + bonusEnergy,
          );
          spawnFloatingText(
            state,
            attacker.x,
            attacker.y - 210,
            'DYNAMIC COMBO! +10% SURGE',
            '#38bdf8',
            1.02,
          );
          state.particles.push({
            x: attacker.x,
            y: attacker.y - 95,
            vx: 0,
            vy: 0,
            size: 38,
            color: '#38bdf8',
            alpha: 0.9,
            life: 0.3,
            maxLife: 0.3,
            gravity: 0,
            kind: 'ring',
          });
        }
      }

      if (attacker.id === 'p1') {
        state.combo = cloneComboTracker(comboTracker);
      }

      const triggerP1Unstoppable =
        attacker.id === 'p1' &&
        state.p1ComboHits >= 5 &&
        !state.p1UnstoppableShownForCombo;
      const triggerP2Unstoppable =
        state.mode === 'local_pvp' &&
        attacker.id === 'p2' &&
        state.p2ComboHits >= 5 &&
        !state.p2UnstoppableShownForCombo;

      if (triggerP1Unstoppable) {
        state.p1UnstoppableShownForCombo = true;
        triggerAnnouncerCallout(
          state,
          'unstoppable',
          'UNSTOPPABLE!',
          state.mode === 'local_pvp'
            ? `P1 — ${attacker.name} · ${state.p1ComboHits}-Hit Streak`
            : `${state.p1ComboHits}-Hit Combo Streak`,
        );
      } else if (triggerP2Unstoppable) {
        state.p2UnstoppableShownForCombo = true;
        triggerAnnouncerCallout(
          state,
          'unstoppable',
          'UNSTOPPABLE!',
          `P2 — ${attacker.name} · ${state.p2ComboHits}-Hit Streak`,
        );
      } else if (isCounterHit) {
        triggerAnnouncerCallout(
          state,
          'counter_hit',
          'COUNTER HIT!',
          isFirstStrike
            ? '+10% Damage · First Strike +5% Surge'
            : '+10% Damage · Wind-up Punished',
        );
      } else if (isFirstStrike) {
        const strikeLabel =
          state.mode === 'local_pvp'
            ? `${attacker.id === 'p1' ? 'P1' : 'P2'} — ${attacker.name}`
            : attacker.name;
        triggerAnnouncerCallout(
          state,
          'first_strike',
          'FIRST STRIKE!',
          `${strikeLabel} · +5% Surge Energy`,
        );
      }
    }

    // Lifesteal enchantment: heal 25% of damage dealt on Heavy Attack or 3-hit finisher
    const triggersLifesteal =
      !isSurge &&
      !isCounterSlash &&
      attacker.enchantment === 'lifesteal' &&
      (attacker.action === 'attack_heavy' || isComboFinisher);
    if (triggersLifesteal) {
      const heal = Math.max(1, Math.round(finalDamage * 0.25));
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      spawnLifestealParticles(state, attacker);
      spawnFloatingText(
        state,
        attacker.x,
        attacker.y - 182,
        `+${heal}`,
        '#f87171',
        0.9,
      );
    }

    const isHeavy =
      finalDamage >= 18 ||
      isComboFinisher ||
      (isSurge && !isMultiHitTick);
    const baseHitStop = triggeredDisarm
      ? 0.125
      : isCrit
        ? isHeavy || isComboFinisher
          ? 0.11
          : 0.085
        : isMultiHitTick
          ? 0.02
          : isSurge
            ? 0.085
            : isHeavy || triggersSweepKnockdown
              ? 0.065
              : 0.032;
    state.hitStopTimer = isCounterHit
      ? Math.min(0.15, baseHitStop + 0.026)
      : baseHitStop;
    if (isHeavy || isCrit || triggeredDisarm || isCounterHit || triggersSweepKnockdown) {
      state.shakeTimer = Math.max(
        state.shakeTimer,
        triggeredDisarm ? 0.24 : isSurge ? 0.24 : isCrit ? 0.19 : 0.15,
      );
      state.shakeIntensity = Math.max(
        state.shakeIntensity,
        triggeredDisarm ? 10 : isSurge ? 10 : isCrit ? 8 : 6,
      );
    }
    if (!hasPoise) {
      if (triggeredDisarm) {
        sound.playCriticalHit(attacker.style, true);
        sound.playDisarm();
      } else if (isCrit) {
        sound.playCriticalHit(attacker.style, isHeavy);
      } else if (isKick) {
        sound.playKickHit(
          isAerialKickAction(attacker.action) ||
            (attacker.action === 'kick_stand' && attacker.comboStep === 3),
        );
      } else {
        sound.playHit(attacker.style, isHeavy);
      }
    }

    if (isCrit) {
      state.particles.push({
        x: impactX,
        y: impactY,
        vx: 0,
        vy: 0,
        size: 32,
        color: '#fef08a',
        alpha: 0.96,
        life: 0.26,
        maxLife: 0.26,
        gravity: 0,
        kind: 'ring',
      });
      spawnSparks(state, impactX, impactY, '#fef08a', 18, 520, 'spark');
      spawnSparks(state, impactX, impactY, '#ffffff', 12, 460, 'spark');
    }

    if (attacker.style === 'water') {
      spawnSparks(
        state,
        impactX,
        impactY,
        '#67e8f9',
        isHeavy ? 20 : 10,
        isHeavy ? 440 : 300,
        'droplet',
      );
    } else if (attacker.style === 'wind') {
      spawnSparks(
        state,
        impactX,
        impactY,
        '#a7f3d0',
        isHeavy ? 18 : 10,
        isHeavy ? 460 : 320,
        'wind',
      );
    } else {
      spawnSparks(
        state,
        impactX,
        impactY,
        spec.accentPrimary,
        isHeavy ? 20 : 11,
        isHeavy ? 460 : 320,
        'spark',
      );
      if (attacker.style === 'fire') {
        spawnSparks(
          state,
          impactX,
          impactY,
          '#ffb830',
          isHeavy ? 10 : 5,
          240,
          'ember',
        );
      }
    }

    if (!hasPoise) {
      const label =
        stunDuration > 0
          ? `-${finalDamage} STUN!`
          : isComboFinisher
            ? `-${finalDamage} FINISHER`
            : `-${finalDamage}`;

      spawnFloatingText(
        state,
        defender.x,
        defender.y - 172,
        label,
        isCrit
          ? '#fef08a'
          : isSurge || isComboFinisher
            ? spec.accentSecondary
            : isHeavy
              ? spec.accentPrimary
              : '#ffffff',
        isCrit
          ? 1.18
          : isSurge && !isMultiHitTick
            ? 1.2
            : isComboFinisher || isHeavy
              ? 1.08
              : 0.92,
      );

      if (isHeadHit && !isSurge) {
        spawnFloatingText(
          state,
          impactX,
          Math.min(impactY - 24, defender.y - 196),
          'HEAD HIT!',
          '#fb923c',
          0.98,
        );
      }

      if (isCrit) {
        spawnFloatingText(
          state,
          defender.x,
          defender.y - 220,
          'CRITICAL!',
          '#fef08a',
          1.26,
        );
      }

      if (triggersSweepKnockdown) {
        spawnFloatingText(
          state,
          defender.x,
          Math.min(defender.y - 122, FLOOR_Y - 122),
          'SWEPT!',
          '#fde047',
          1.12,
        );
      }

      if (triggeredDisarm) {
        spawnFloatingText(
          state,
          defender.x,
          defender.y - 248,
          'DISARMED!',
          '#ffffff',
          1.34,
        );
      }
    }
  }

  // Check if this hit just delivered the match-winning blow in the deciding round
  if (
    state.mode !== 'training' &&
    defender.hp <= 0 &&
    attacker.roundsWon + 1 >= state.roundsToWin &&
    !(state.mode === 'survival' && attacker.id === 'p1')
  ) {
    triggerSlowMotionFinisher(state, impactX, impactY, attacker.style);
  }
}

function checkCombatHits(
  state: GameState,
  p1Input: InputState,
  p2Input: InputState,
) {
  // 1. Mid-Fight Weapon Clash detection (armed melee active vs armed melee active, excluding unarmed & Surges)
  const p1IsArmedMelee =
    state.p1.disarmTimer <= 0 &&
    (state.p1.action === 'attack_light' || state.p1.action === 'attack_heavy') &&
    state.p1.attackPhase === 'active' &&
    !state.p1.hasHitCurrentAttack;
  const p2IsArmedMelee =
    state.p2.disarmTimer <= 0 &&
    (state.p2.action === 'attack_light' || state.p2.action === 'attack_heavy') &&
    state.p2.attackPhase === 'active' &&
    !state.p2.hasHitCurrentAttack;

  if (p1IsArmedMelee && p2IsArmedMelee) {
    const b1 = getActiveHitbox(state.p1);
    const b2 = getActiveHitbox(state.p2);
    if (b1 && b2 && rectsOverlap(b1, b2)) {
      triggerWeaponClash(state, state.p1, state.p2, b1, b2);
      return;
    }
  }

  const pairs: Array<[Fighter, Fighter, InputState]> = [
    [state.p1, state.p2, p2Input],
    [state.p2, state.p1, p1Input],
  ];

  for (const [attacker, defender, defInput] of pairs) {
    if (
      attacker.hasHitCurrentAttack ||
      defender.action === 'ko' ||
      defender.invulnTimer > 0
    ) {
      continue;
    }
    const hitbox = getActiveHitbox(attacker);
    if (!hitbox) continue;

    const bodyHurtbox = getHurtbox(defender);
    const headHurtbox = getHeadHurtbox(defender, state.elapsed);
    const hitHead = rectsOverlap(hitbox, headHurtbox);
    const hitBody = rectsOverlap(hitbox, bodyHurtbox);
    if (!hitHead && !hitBody) continue;

    const isHeadHit = hitHead && attacker.action !== 'surge';
    const hitPointX = isHeadHit
      ? headHurtbox.x + headHurtbox.w * 0.5
      : undefined;
    const hitPointY = isHeadHit
      ? headHurtbox.y + headHurtbox.h * 0.5
      : undefined;

    attacker.hasHitCurrentAttack = true;
    const spec = FIGHTER_SPECS[attacker.style];
    const isDisarmed = attacker.disarmTimer > 0;

    const earthKnockMult =
      attacker.isBoss && attacker.voidStance === 'earth' ? 1.15 : 1;

    if (attacker.action === 'attack_light') {
      const atk = getLightAttackSpec(
        attacker.style,
        attacker.comboStep,
        isDisarmed,
        attacker.attackVariant,
      );
      applyDamageHit(
        state,
        attacker,
        defender,
        defInput,
        atk.damage,
        Math.round(atk.knockback * earthKnockMult),
        atk.hitstun,
        atk.energyOnHit,
        atk.energyOnBlock,
        false,
        0,
        hitPointX,
        hitPointY,
        false,
        attacker.attackVariant === 'neutral' && attacker.comboStep === 3,
        isHeadHit,
      );
    } else if (attacker.action === 'attack_heavy') {
      const atk = getHeavyAttackSpec(
        attacker.style,
        isDisarmed,
        attacker.attackVariant,
      );
      applyDamageHit(
        state,
        attacker,
        defender,
        defInput,
        atk.damage,
        Math.round(atk.knockback * earthKnockMult),
        atk.hitstun,
        atk.energyOnHit,
        atk.energyOnBlock,
        false,
        0,
        hitPointX,
        hitPointY,
        false,
        false,
        isHeadHit,
      );
    } else if (isKickAction(attacker.action)) {
      const atk = getKickAttackSpec(attacker.action, attacker.comboStep);
      applyDamageHit(
        state,
        attacker,
        defender,
        defInput,
        atk.damage,
        atk.knockback,
        atk.hitstun,
        atk.energyOnHit,
        atk.energyOnBlock,
        false,
        0,
        hitPointX,
        hitPointY,
        false,
        false,
        isHeadHit,
      );
    } else if (attacker.action === 'wakeup_kick') {
      const atk = SWEEP_KNOCKDOWN_SPECS.wakeupKick;
      applyDamageHit(
        state,
        attacker,
        defender,
        defInput,
        atk.damage,
        atk.knockback,
        atk.hitstun,
        atk.energyOnHit,
        atk.energyOnBlock,
        false,
        0,
        hitPointX,
        hitPointY,
        false,
        false,
        isHeadHit,
      );
    } else if (attacker.action === 'surge' && attacker.style === 'fire') {
      applyDamageHit(
        state,
        attacker,
        defender,
        defInput,
        spec.surge.damage,
        spec.surge.knockback,
        spec.surge.hitstun,
        0,
        0,
        true,
      );
    } else if (attacker.action === 'surge' && attacker.style === 'void') {
      applyDamageHit(
        state,
        attacker,
        defender,
        defInput,
        spec.surge.damage,
        spec.surge.knockback,
        spec.surge.hitstun,
        0,
        0,
        true,
      );
    }
  }

  // Projectiles / Elemental Surges
  for (const sw of state.shockwaves) {
    if (sw.hasHit || sw.hitsRemaining <= 0 || sw.hitCooldown > 0) continue;
    const owner = sw.ownerId === 'p1' ? state.p1 : state.p2;
    const target = sw.ownerId === 'p1' ? state.p2 : state.p1;
    const defInput = sw.ownerId === 'p1' ? p2Input : p1Input;
    if (target.action === 'ko' || target.invulnTimer > 0) continue;

    const swRect = getShockwaveRect(sw);

    // Tactical throwing weapons can be deflected out of mid-air by a timed armed weapon swing
    if (sw.kind === 'throw_projectile') {
      const targetArmedSwing =
        target.disarmTimer <= 0 &&
        (target.action === 'attack_light' || target.action === 'attack_heavy') &&
        target.attackPhase === 'active';
      if (targetArmedSwing) {
        const deflectBox = getActiveHitbox(target);
        if (deflectBox && rectsOverlap(swRect, deflectBox)) {
          sw.hasHit = true;
          sw.life = 0;
          state.hitStopTimer = 0.045;
          sound.playDeflect();
          addEnergyWithEnchantment(target, 6);
          state.particles.push({
            x: sw.x,
            y: sw.y,
            vx: 0,
            vy: 0,
            size: 24,
            color: '#fef08a',
            alpha: 0.95,
            life: 0.22,
            maxLife: 0.22,
            gravity: 0,
            kind: 'ring',
          });
          spawnSparks(state, sw.x, sw.y, '#fef08a', 14, 420, 'spark');
          spawnFloatingText(
            state,
            sw.x,
            sw.y - 26,
            'DEFLECT!',
            '#fef08a',
            1.02,
          );
          continue;
        }
      }

      // Handstand Windmill Sweep ducks beneath high throwing projectiles
      if (
        target.action === 'kick_handstand_sweep' &&
        target.attackPhase !== 'recovery' &&
        sw.y < FLOOR_Y - 58
      ) {
        continue;
      }

      const hurtbox = getHurtbox(target);
      const headbox = getHeadHurtbox(target, state.elapsed);
      if (!rectsOverlap(swRect, hurtbox) && !rectsOverlap(swRect, headbox)) {
        continue;
      }

      const throwSpec = THROW_SPECS[sw.projectileStyle ?? sw.style];
      sw.hasHit = true;
      sw.life = 0;
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        throwSpec.hitstun,
        throwSpec.energyOnHit,
        2,
        false,
        0,
        sw.x,
        sw.y,
        false,
        false,
        false,
        true,
        false,
        throwSpec.name,
      );
      continue;
    }

    const hurtbox = getHurtbox(target);
    if (!rectsOverlap(swRect, hurtbox)) continue;

    if (sw.kind === 'seismic') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.14);
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        0.5,
        0,
        0,
        true,
        sw.stunDuration,
        sw.x,
        FLOOR_Y - 34,
      );
    } else if (sw.kind === 'tidal_whip') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.14);
      const dir = sw.vx >= 0 ? 1 : -1;

      spawnSparks(state, target.x, target.y - 90, '#22d3ee', 28, 480, 'droplet');
      target.x = Math.max(
        STAGE_LEFT + 32,
        Math.min(STAGE_RIGHT - 32, owner.x + dir * 78),
      );
      target.y = Math.min(target.y, FLOOR_Y);
      target.vy = 0;
      target.grounded = target.y >= FLOOR_Y;

      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        0,
        0.56,
        0,
        0,
        true,
        0,
        target.x,
        FLOOR_Y - 96,
      );
      target.vx = 0;
      spawnFloatingText(
        state,
        target.x,
        target.y - 202,
        'PULLED!',
        '#67e8f9',
        0.95,
      );
    } else if (sw.kind === 'void_rift') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.14);
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        0.46,
        0,
        0,
        true,
        0,
        sw.x,
        FLOOR_Y - 46,
      );
    } else if (sw.kind === 'lightning_pillar') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.24);
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        0.52,
        0,
        0,
        true,
        sw.stunDuration,
        sw.x,
        FLOOR_Y - 120,
      );
    } else if (sw.kind === 'ice_wave') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.16);
      target.chillTimer = Math.max(target.chillTimer, CHILL_DURATION);
      spawnFloatingText(
        state,
        target.x,
        target.y - 196,
        'CHILLED!',
        '#bae6fd',
        0.95,
      );
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        0.48,
        0,
        0,
        true,
        0,
        sw.x,
        FLOOR_Y - 46,
      );
    } else if (sw.kind === 'solar_beam') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.22);
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        0.5,
        0,
        0,
        true,
        0,
        target.x,
        FLOOR_Y - 102,
      );
    } else if (sw.kind === 'gale_tornado') {
      sw.hitsRemaining -= 1;
      sw.hitCooldown = 0.11;
      const isFinalHit = sw.hitsRemaining <= 0;
      if (isFinalHit) {
        sw.hasHit = true;
      }
      if (!isFinalHit && target.grounded) {
        target.vy = -210;
        target.grounded = false;
      }
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        isFinalHit ? sw.knockback : 95,
        isFinalHit ? 0.42 : 0.25,
        0,
        0,
        true,
        0,
        sw.x,
        target.y - 90,
        !isFinalHit,
      );
    }
  }
}

function awardRound(
  state: GameState,
  winner: 'p1' | 'p2' | 'draw',
  reason: string,
) {
  state.phase = 'ROUND_END';
  state.announcer = null;
  const isMatchDecider =
    (winner === 'p1' && state.p1.roundsWon + 1 >= state.roundsToWin) ||
    (winner === 'p2' && state.p2.roundsWon + 1 >= state.roundsToWin);
  state.phaseTimer =
    state.mode === 'survival' && winner === 'p1'
      ? 1.45
      : isMatchDecider
        ? 2.1
        : 1.9;

  const p1Label =
    state.mode === 'local_pvp'
      ? `P1 — ${state.p1.name}`
      : state.mode === 'ai_vs_ai'
        ? `AI 1 — ${state.p1.name}`
        : state.p1.name;
  const p2Label =
    state.mode === 'local_pvp'
      ? `P2 — ${state.p2.name}`
      : state.mode === 'ai_vs_ai'
        ? `AI 2 — ${state.p2.name}`
        : state.p2.name;

  if (winner === 'p1') {
    const isPerfect = state.p1.hp >= state.p1.maxHp;
    state.p1.roundsWon += 1;
    state.p2.action = 'ko';
    state.p2.actionTime = 0;
    if (state.slowMoTimer <= 0) {
      enterWinnerVictoryPose(state, state.p1, state.p2);
    }
    state.isPerfectRoundBanner = isPerfect;
    state.bannerText = isPerfect ? 'PERFECT ROUND!' : reason;
    state.bannerSubtext =
      state.mode === 'survival'
        ? `Bout ${state.survivalStreak + 1} Cleared · +25% HP Next`
        : isPerfect
          ? `${p1Label} wins Round ${state.roundNumber} · Unscathed`
          : `${p1Label} wins Round ${state.roundNumber}`;
    if (isPerfect) {
      sound.playAnnouncerCallout('perfect_round');
      if (
        state.mode === 'versus' ||
        state.mode === 'arcade' ||
        state.mode === 'survival'
      ) {
        state.pendingStats.perfectRounds += 1;
      }
    }
  } else if (winner === 'p2') {
    const isPerfect = state.p2.hp >= state.p2.maxHp;
    state.p2.roundsWon += 1;
    state.p1.action = 'ko';
    state.p1.actionTime = 0;
    if (state.slowMoTimer <= 0) {
      enterWinnerVictoryPose(state, state.p2, state.p1);
    }
    state.isPerfectRoundBanner = isPerfect;
    state.bannerText = isPerfect ? 'PERFECT ROUND!' : reason;
    state.bannerSubtext = isPerfect
      ? `${p2Label} wins Round ${state.roundNumber} · Unscathed`
      : `${p2Label} wins Round ${state.roundNumber}`;
    if (isPerfect) {
      sound.playAnnouncerCallout('perfect_round');
    }
  } else {
    state.isPerfectRoundBanner = false;
    state.bannerText = 'DRAW';
    state.bannerSubtext = `Round ${state.roundNumber} tied`;
  }
  sound.playGong(true, state.isBossMatch);
}

export interface StepReplayOptions {
  isReplay?: boolean;
  onResolvedInputs?: (p1: InputState, p2: InputState) => void;
}

export function stepGame(
  state: GameState,
  playerInput: InputState,
  rawDt: number,
  p2InputOverride?: InputState,
  replayOptions?: StepReplayOptions,
) {
  const realDt = Math.min(0.033, Math.max(0, rawDt));

  // Full Battlefield Pause ("Super Freeze") for Elemental Surge activation
  if (state.superFreeze) {
    const sf = state.superFreeze;
    const actor = sf.actorId === 'p1' ? state.p1 : state.p2;
    sf.elapsed += realDt;

    state.cameraFocusX = actor.x;
    state.cameraFocusY = actor.y - 96;
    state.cameraTargetZoom = 1.18;
    state.cameraZoom += (1.18 - state.cameraZoom) * Math.min(1, realDt * 14);

    if (sf.particles.length < 64 && Math.random() < 0.72) {
      spawnFreezeAuraParticle(sf, actor);
    }
    let sfWrite = 0;
    const sfArr = sf.particles;
    for (let i = 0; i < sfArr.length; i++) {
      const p = sfArr[i];
      p.life -= realDt;
      if (p.life > 0) {
        p.x += p.vx * realDt;
        p.y += p.vy * realDt;
        p.vy += p.gravity * realDt;
        sfArr[sfWrite++] = p;
      }
    }
    sfArr.length = sfWrite > 64 ? 64 : sfWrite;

    if (sf.elapsed >= sf.duration) {
      if (sf.queuedActorIds.length > 0) {
        const [nextId, ...restQueue] = sf.queuedActorIds;
        startSuperFreezeForActor(state, nextId, restQueue, sf.unleashActorIds);
      } else {
        const unleashIds = [...sf.unleashActorIds];
        state.superFreeze = null;
        state.cameraZoom = 1;
        state.cameraTargetZoom = 1;
        for (const id of unleashIds) {
          const attacker = id === 'p1' ? state.p1 : state.p2;
          const defender = id === 'p1' ? state.p2 : state.p1;
          startAttack(attacker, defender, 'surge');
        }
      }
    }
    return;
  }

  if (state.announcer) {
    state.announcer.timer = Math.max(0, state.announcer.timer - realDt);
    if (state.announcer.timer <= 0) {
      state.announcer = null;
    }
  }

  // Slow-motion final blow & Victory Pose camera focus
  let dt = realDt;
  if (state.slowMoTimer > 0) {
    state.slowMoTimer = Math.max(0, state.slowMoTimer - realDt);
    dt = realDt * SLOW_MO_SCALE;
    state.cameraZoom += (state.cameraTargetZoom - state.cameraZoom) * Math.min(1, realDt * 8);
  } else if (state.phase === 'ROUND_END' || state.phase === 'MATCH_END') {
    const victoryWinner =
      state.p2.action === 'ko' && state.p1.action !== 'ko'
        ? state.p1
        : state.p1.action === 'ko' && state.p2.action !== 'ko'
          ? state.p2
          : null;
    if (victoryWinner) {
      if (victoryWinner.action !== 'victory') {
        enterWinnerVictoryPose(
          state,
          victoryWinner,
          victoryWinner.id === 'p1' ? state.p2 : state.p1,
        );
      }
      state.cameraTargetZoom = 1.13;
      state.cameraFocusX = victoryWinner.x;
      state.cameraFocusY = victoryWinner.y - 104;
      state.cameraZoom += (1.13 - state.cameraZoom) * Math.min(1, realDt * 4.2);
      spawnVictoryParticles(state, victoryWinner, realDt);
    } else {
      state.cameraTargetZoom = 1;
      state.cameraZoom += (1 - state.cameraZoom) * Math.min(1, realDt * 4.5);
    }
  } else if (state.phase === 'ROUND_INTRO' && state.introActive) {
    const p = Math.max(
      0,
      Math.min(1, state.introElapsed / Math.max(0.01, state.introDuration)),
    );
    const eased = 1 - Math.pow(1 - p, 3);
    state.cameraFocusX = ARENA_WIDTH * 0.5;
    state.cameraFocusY = FLOOR_Y - 120;
    state.cameraTargetZoom = 1;
    state.cameraZoom = 1.06 - 0.06 * eased;
  } else {
    state.cameraTargetZoom = 1;
    state.cameraZoom += (1 - state.cameraZoom) * Math.min(1, realDt * 4.5);
  }

  state.elapsed += dt;
  state.stageElapsed += dt;

  if (state.shakeTimer > 0) {
    state.shakeTimer = Math.max(0, state.shakeTimer - realDt);
  }

  if (state.hitStopTimer > 0 && state.slowMoTimer <= 0) {
    state.hitStopTimer = Math.max(0, state.hitStopTimer - realDt);
    return;
  }

  // Zero-allocation in-place compaction + bounded pools for locked 60 FPS on mobile
  const MAX_COMBAT_PARTICLES = 110;
  const pArr = state.particles;
  const pStart = pArr.length > MAX_COMBAT_PARTICLES ? pArr.length - MAX_COMBAT_PARTICLES : 0;
  let pWrite = 0;
  for (let i = pStart; i < pArr.length; i++) {
    const p = pArr[i];
    p.life -= dt;
    if (p.life > 0) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      if (p.y > FLOOR_Y && p.gravity > 0) {
        p.y = FLOOR_Y;
        p.vy *= -0.35;
        p.vx *= 0.7;
      }
      pArr[pWrite++] = p;
    }
  }
  pArr.length = pWrite;

  const MAX_AFTERIMAGES = 16;
  const imgArr = state.afterimages;
  const imgStart = imgArr.length > MAX_AFTERIMAGES ? imgArr.length - MAX_AFTERIMAGES : 0;
  let imgWrite = 0;
  for (let i = imgStart; i < imgArr.length; i++) {
    const img = imgArr[i];
    img.alpha -= dt * 3.8;
    if (img.alpha > 0.02) {
      imgArr[imgWrite++] = img;
    }
  }
  imgArr.length = imgWrite;

  const MAX_FLOATING_TEXTS = 18;
  const ftArr = state.floatingTexts;
  const ftStart = ftArr.length > MAX_FLOATING_TEXTS ? ftArr.length - MAX_FLOATING_TEXTS : 0;
  const ftDrag = Math.pow(0.25, dt);
  let ftWrite = 0;
  for (let i = ftStart; i < ftArr.length; i++) {
    const ft = ftArr[i];
    ft.life -= dt;
    if (ft.life > 0) {
      ft.y += ft.vy * dt;
      ft.vy *= ftDrag;
      ftArr[ftWrite++] = ft;
    }
  }
  ftArr.length = ftWrite;

  if (state.disarmBannerTimer > 0) {
    state.disarmBannerTimer = Math.max(0, state.disarmBannerTimer - realDt);
  }

  state.droppedWeapons.forEach((dw) => {
    dw.life -= dt;
    const floorStopY = FLOOR_Y - 5;
    if (dw.y < floorStopY || dw.vy < 0) {
      dw.x += dw.vx * dt;
      dw.vy += GRAVITY * dt;
      dw.y += dw.vy * dt;
      dw.angle += dw.vAngle * dt;
      dw.x = Math.max(STAGE_LEFT - 20, Math.min(STAGE_RIGHT + 20, dw.x));
      if (dw.y >= floorStopY) {
        dw.y = floorStopY;
        if (dw.bounces < 2 && Math.abs(dw.vy) > 130) {
          dw.bounces += 1;
          dw.vy *= -0.42;
          dw.vx *= 0.62;
          dw.vAngle *= 0.45;
          spawnSparks(state, dw.x, FLOOR_Y - 2, '#fde68a', 6, 220, 'spark');
        } else {
          dw.vy = 0;
          dw.vx *= 0.72;
          dw.vAngle = 0;
        }
      }
    } else {
      dw.x += dw.vx * dt;
      dw.vx *= Math.pow(0.02, dt);
    }
  });
  state.droppedWeapons = state.droppedWeapons.filter((dw) => dw.life > 0);

  state.shockwaves.forEach((sw) => {
    sw.life -= dt;
    sw.hitCooldown = Math.max(0, sw.hitCooldown - dt);
    sw.x += sw.vx * dt;
    if (sw.kind === 'seismic' && Math.random() < 0.65) {
      spawnSparks(state, sw.x, FLOOR_Y - 6, '#f59e0b', 1, 200, 'rock');
    } else if (sw.kind === 'tidal_whip' && Math.random() < 0.75) {
      spawnSparks(state, sw.x, sw.y, '#67e8f9', 1, 160, 'droplet');
    } else if (sw.kind === 'gale_tornado' && Math.random() < 0.8) {
      spawnSparks(
        state,
        sw.x + (Math.random() - 0.5) * 44,
        FLOOR_Y - Math.random() * 190,
        '#a7f3d0',
        1,
        240,
        'wind',
      );
    } else if (sw.kind === 'void_rift' && Math.random() < 0.8) {
      spawnSparks(
        state,
        sw.x + (Math.random() - 0.5) * 32,
        FLOOR_Y - 12 - Math.random() * 44,
        '#c026d3',
        1,
        220,
        'ember',
      );
    } else if (sw.kind === 'ice_wave' && Math.random() < 0.75) {
      spawnSparks(state, sw.x, FLOOR_Y - 22, '#7dd3fc', 1, 190, 'droplet');
    } else if (sw.kind === 'lightning_pillar' && Math.random() < 0.85) {
      spawnSparks(
        state,
        sw.x + (Math.random() - 0.5) * 64,
        FLOOR_Y - Math.random() * 340,
        '#e9d5ff',
        2,
        280,
        'spark',
      );
    } else if (sw.kind === 'solar_beam' && Math.random() < 0.85) {
      spawnSparks(
        state,
        sw.x,
        FLOOR_Y - 102 + (Math.random() - 0.5) * 68,
        '#fef08a',
        2,
        260,
        'ember',
      );
    } else if (sw.kind === 'throw_projectile' && Math.random() < 0.55) {
      const pStyle = sw.projectileStyle ?? sw.style;
      const tSpec = THROW_SPECS[pStyle];
      spawnSparks(
        state,
        sw.x,
        sw.y,
        tSpec.color,
        1,
        110,
        pStyle === 'water' || pStyle === 'ice'
          ? 'droplet'
          : pStyle === 'wind'
            ? 'wind'
            : pStyle === 'lightning'
              ? 'spark'
              : 'ember',
      );
    }
  });
  state.shockwaves = state.shockwaves.filter(
    (sw) =>
      sw.life > 0 &&
      (sw.kind === 'solar_beam' ||
        (sw.x > STAGE_LEFT - 100 && sw.x < STAGE_RIGHT + 100)),
  );

  // Update Kaito Tidal Blink lingering mist clouds
  state.mistZones.forEach((mz) => {
    mz.life -= dt;
    if (state.phase === 'FIGHTING') {
      const target = mz.ownerId === 'p1' ? state.p2 : state.p1;
      if (
        target.action !== 'ko' &&
        Math.abs(target.x - mz.x) <= mz.radius &&
        target.y >= FLOOR_Y - 120
      ) {
        target.mistSlowTimer = Math.max(target.mistSlowTimer, 0.35);
      }
    }
  });
  state.mistZones = state.mistZones.filter((mz) => mz.life > 0);

  // Match phase state machine
  if (state.phase === 'ROUND_INTRO') {
    state.phaseTimer -= realDt;
    if (state.introActive) {
      if (!state.introSfxTriggered) {
        state.introSfxTriggered = true;
        sound.playFighterIntro(state.p1.style, 0.04, 0.78);
        sound.playFighterIntro(state.p2.style, 0.2, 0.72);
      }
      state.introElapsed += realDt;
      const p = Math.min(
        1,
        state.introElapsed / Math.max(0.01, state.introDuration),
      );

      state.introParticleTimer -= realDt;
      if (state.introParticleTimer <= 0) {
        state.introParticleTimer = 0.06;
        spawnIntroParticlesForFighter(state, state.p1, p);
        spawnIntroParticlesForFighter(state, state.p2, p);
      }

      // Tetsu heavy drop landing shockwave + subtle camera thud
      if (p >= 0.27) {
        if (state.p1.style === 'earth' && !state.introThudDoneP1) {
          state.introThudDoneP1 = true;
          spawnSparks(state, state.p1.x, FLOOR_Y - 4, '#f59e0b', 10, 220, 'rock');
          state.shakeTimer = Math.max(state.shakeTimer, 0.22);
          state.shakeIntensity = Math.max(state.shakeIntensity, 5.5);
        }
        if (state.p2.style === 'earth' && !state.introThudDoneP2) {
          state.introThudDoneP2 = true;
          spawnSparks(state, state.p2.x, FLOOR_Y - 4, '#f59e0b', 10, 220, 'rock');
          state.shakeTimer = Math.max(state.shakeTimer, 0.22);
          state.shakeIntensity = Math.max(state.shakeIntensity, 5.5);
        }
      }

      // Raiden Bo Staff floor plant static spark burst
      if (p >= 0.67) {
        if (state.p1.style === 'lightning' && !state.introSparkDoneP1) {
          state.introSparkDoneP1 = true;
          spawnSparks(
            state,
            state.p1.x + state.p1.facing * 28,
            FLOOR_Y - 6,
            '#e9d5ff',
            10,
            240,
            'spark',
          );
        }
        if (state.p2.style === 'lightning' && !state.introSparkDoneP2) {
          state.introSparkDoneP2 = true;
          spawnSparks(
            state,
            state.p2.x + state.p2.facing * 28,
            FLOOR_Y - 6,
            '#e9d5ff',
            10,
            240,
            'spark',
          );
        }
      }

      if (state.introElapsed >= state.introDuration) {
        finishRound1IntroPose(state);
        state.phaseTimer = Math.max(state.phaseTimer, ROUND1_POST_INTRO_DURATION);
        state.bannerText = 'ROUND 1';
        state.bannerSubtext = state.isBossMatch ? 'FIRE STANCE' : 'READY';
      }
    } else if (state.roundNumber === 1) {
      if (state.phaseTimer < 0.46) {
        state.bannerText = 'FIGHT!';
        state.bannerSubtext = '';
      } else {
        state.bannerText = 'ROUND 1';
        state.bannerSubtext = state.isBossMatch ? 'FIRE STANCE' : 'READY';
      }
    } else if (state.phaseTimer < 0.55) {
      state.bannerText = 'FIGHT!';
      state.bannerSubtext = '';
    }
    if (state.phaseTimer <= 0 && !state.introActive) {
      state.phase = 'FIGHTING';
      state.bannerText = '';
      state.bannerSubtext = '';
      sound.playGong(false, state.isBossMatch);
    }
  } else if (state.phase === 'ROUND_END') {
    // Wait until slow-motion completes before counting down the end-of-round transition
    if (state.slowMoTimer <= 0) {
      state.phaseTimer -= realDt;
      if (state.phaseTimer <= 0) {
        if (state.mode === 'survival') {
          if (state.p1.roundsWon >= state.roundsToWin) {
            advanceSurvivalBout(state);
          } else if (state.p2.roundsWon >= state.roundsToWin) {
            state.phase = 'MATCH_END';
            state.winnerId = 'p2';
            state.isPerfectRoundBanner = false;
            state.bannerText = 'SURVIVAL ENDED';
            state.bannerSubtext = `Final Win Streak: ${state.survivalStreak} ${
              state.survivalStreak === 1 ? 'Bout' : 'Bouts'
            }`;
            if (!state.matchStatsRecorded) {
              state.matchStatsRecorded = true;
              state.pendingStats.bestSurvivalStreak = Math.max(
                state.pendingStats.bestSurvivalStreak,
                state.survivalStreak,
              );
            }
          } else {
            resetForNextRound(state);
          }
        } else if (state.p1.roundsWon >= state.roundsToWin) {
          const winSpec = FIGHTER_SPECS[state.p1.style];
          state.phase = 'MATCH_END';
          state.winnerId = 'p1';
          state.isPerfectRoundBanner = false;
          state.bannerText =
            state.mode === 'local_pvp'
              ? `P1 — ${winSpec.name.toUpperCase()} WINS`
              : state.mode === 'ai_vs_ai'
                ? `AI 1 — ${winSpec.name.toUpperCase()} WINS`
                : `${winSpec.name.toUpperCase()} — ${winSpec.characterTitle.toUpperCase()} WINS`;
          state.bannerSubtext =
            state.mode === 'local_pvp' || state.mode === 'ai_vs_ai'
              ? `${winSpec.characterTitle} claims the Dojo`
              : 'You mastered the Dojo';
          if (
            (state.mode === 'versus' || state.mode === 'arcade') &&
            !state.matchStatsRecorded
          ) {
            state.matchStatsRecorded = true;
            state.pendingStats.matchResult = 'win';
          }
        } else if (state.p2.roundsWon >= state.roundsToWin) {
          const winSpec = FIGHTER_SPECS[state.p2.style];
          state.phase = 'MATCH_END';
          state.winnerId = 'p2';
          state.isPerfectRoundBanner = false;
          state.bannerText =
            state.mode === 'local_pvp'
              ? `P2 — ${winSpec.name.toUpperCase()} WINS`
              : state.mode === 'ai_vs_ai'
                ? `AI 2 — ${winSpec.name.toUpperCase()} WINS`
                : `${winSpec.name.toUpperCase()} — ${winSpec.characterTitle.toUpperCase()} WINS`;
          state.bannerSubtext =
            state.mode === 'local_pvp' || state.mode === 'ai_vs_ai'
              ? `${winSpec.characterTitle} claims the Dojo`
              : 'Your rival claimed the Dojo';
          if (
            (state.mode === 'versus' || state.mode === 'arcade') &&
            !state.matchStatsRecorded
          ) {
            state.matchStatsRecorded = true;
            state.pendingStats.matchResult = 'loss';
          }
        } else {
          state.roundNumber += 1;
          resetForNextRound(state);
        }
      }
    }
  }

  const emptyInput: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    lightPressed: false,
    heavyPressed: false,
    kickPressed: false,
    grapplePressed: false,
    surgePressed: false,
    throwPressed: false,
    skillPressed: false,
    dodgeDir: 0,
  };

  const isReplay = replayOptions?.isReplay === true;
  const p1Input = isReplay
    ? playerInput
    : state.mode === 'ai_vs_ai'
      ? computeAIInput(
          state,
          state.p1,
          state.p2,
          dt,
          state.ai1,
          state.ai1DifficultyLevel,
        )
      : playerInput;
  const p2Input = isReplay
    ? (p2InputOverride ?? emptyInput)
    : state.mode === 'local_pvp' && p2InputOverride
      ? p2InputOverride
      : state.mode === 'ai_vs_ai'
        ? computeAIInput(
            state,
            state.p2,
            state.p1,
            dt,
            state.ai,
            state.ai2DifficultyLevel,
          )
        : computeAIInput(state, state.p2, state.p1, dt);

  if (!isReplay) {
    replayOptions?.onResolvedInputs?.(p1Input, p2Input);
  }

  const isFighting = state.phase === 'FIGHTING';
  if (isReplay || state.mode === 'ai_vs_ai') {
    recordAIInputFrame(state, state.ai1InputLog, p1Input, state.p1, realDt, isFighting);
  }
  if (isReplay || state.mode !== 'local_pvp') {
    recordAIInputFrame(state, state.ai2InputLog, p2Input, state.p2, realDt, isFighting);
  }

  const queuedSurges: Array<'p1' | 'p2'> = [];
  updateFighter(
    state,
    state.p1,
    state.p2,
    isFighting ? p1Input : emptyInput,
    dt,
    isFighting ? p2Input : emptyInput,
    queuedSurges,
  );
  updateFighter(
    state,
    state.p2,
    state.p1,
    isFighting ? p2Input : emptyInput,
    dt,
    isFighting ? p1Input : emptyInput,
    queuedSurges,
  );

  if (queuedSurges.length > 0 && isFighting) {
    const [firstId, ...restQueue] = queuedSurges;
    startSuperFreezeForActor(state, firstId, restQueue, [...queuedSurges]);
    return;
  }

  resolvePushboxes(state.p1, state.p2);

  if (isFighting) {
    checkCombatHits(state, p1Input, p2Input);

    // Tetsu Stone Skin body contact tremor damage
    const tremorPairs: Array<[Fighter, Fighter, InputState]> = [
      [state.p1, state.p2, p2Input],
      [state.p2, state.p1, p1Input],
    ];
    for (const [armored, foe, foeInput] of tremorPairs) {
      if (
        armored.stoneArmorTimer > 0 &&
        armored.stoneTremorCooldown <= 0 &&
        armored.action !== 'ko' &&
        foe.action !== 'ko' &&
        foe.invulnTimer <= 0 &&
        Math.abs(armored.x - foe.x) <= 66 &&
        Math.abs(armored.y - foe.y) <= 95
      ) {
        armored.stoneTremorCooldown = 0.48;
        sound.playStoneTremor();
        applyDamageHit(
          state,
          armored,
          foe,
          foeInput,
          4,
          175,
          0.16,
          2,
          1,
          false,
          0,
          (armored.x + foe.x) * 0.5,
          foe.y - 84,
          false,
          false,
          false,
          false,
          false,
          'Stone Tremor',
        );
      }
    }

    if (state.p2.action !== 'hitstun' && state.p2.action !== 'stunned') {
      state.p1ComboHits = 0;
      state.p1UnstoppableShownForCombo = false;
    }
    if (state.p1.action !== 'hitstun' && state.p1.action !== 'stunned') {
      state.p2ComboHits = 0;
      state.p2UnstoppableShownForCombo = false;
    }

    // Live combo trackers, 0.85s hold freeze, & link timer decay across ALL modes
    const comboPairs: Array<[ComboTracker, Fighter]> = [
      [state.p1Combo, state.p2],
      [state.p2Combo, state.p1],
    ];
    for (const [tracker, defender] of comboPairs) {
      if (tracker.isActive) {
        const rem = getDefenderRemainingStun(defender);
        if (rem <= 0) {
          finalizeComboTracker(state, tracker);
        } else {
          tracker.linkTimer = rem;
          tracker.holdTimer = 0;
          tracker.fadeTimer = COMBO_FADE_DURATION;
          if (state.mode === 'training' && tracker.attackerId === 'p1') {
            state.trainingRefillTimer = TRAINING_RESET_DELAY;
          }
        }
      } else if (tracker.holdTimer > 0) {
        tracker.holdTimer = Math.max(0, tracker.holdTimer - dt);
      } else if (tracker.fadeTimer > 0) {
        tracker.fadeTimer = Math.max(0, tracker.fadeTimer - dt);
        if (tracker.fadeTimer === 0) {
          resetComboTracker(tracker);
        }
      }
    }
    state.combo = cloneComboTracker(state.p1Combo);

    if (state.mode === 'training') {
      // Keep meters locked at 100% when Infinite Elemental Energy is enabled
      if (state.training.infiniteEnergy) {
        state.p1.energy = state.p1.maxEnergy;
        state.p2.energy = state.p2.maxEnergy;
      }

      if (state.p1.hp < state.p1.maxHp || state.p2.hp < state.p2.maxHp) {
        if (!state.p1Combo.isActive && !state.p2Combo.isActive) {
          state.trainingRefillTimer = Math.max(
            0,
            state.trainingRefillTimer - dt,
          );
          if (state.trainingRefillTimer === 0) {
            if (state.training.infiniteHealth) {
              state.p1.hp = state.p1.maxHp;
              state.p1.displayHp = state.p1.maxHp;
              state.p2.hp = state.p2.maxHp;
              state.p2.displayHp = state.p2.maxHp;
            } else {
              if (state.p1.hp <= 0) {
                state.p1.hp = state.p1.maxHp;
                state.p1.displayHp = state.p1.maxHp;
              }
              if (state.p2.hp <= 0) {
                state.p2.hp = state.p2.maxHp;
                state.p2.displayHp = state.p2.maxHp;
              }
            }
          }
        }
      }
    } else {
      if (state.p1.hp <= 0 && state.p2.hp <= 0) {
        awardRound(state, 'draw', 'DOUBLE KO');
      } else if (state.p2.hp <= 0) {
        awardRound(state, 'p1', 'K.O.');
      } else if (state.p1.hp <= 0) {
        awardRound(state, 'p2', 'K.O.');
      } else {
        state.roundTimer = Math.max(0, state.roundTimer - dt);
        if (state.roundTimer <= 0) {
          const p1Pct = state.p1.hp / state.p1.maxHp;
          const p2Pct = state.p2.hp / state.p2.maxHp;
          if (Math.abs(p1Pct - p2Pct) < 0.001) {
            awardRound(state, 'draw', 'TIME UP');
          } else {
            awardRound(state, p1Pct > p2Pct ? 'p1' : 'p2', 'TIME UP');
          }
        }
      }
    }
  } else {
    // Hold 0.85s then smoothly fade any finished combo during round transitions
    [state.p1Combo, state.p2Combo].forEach((tracker) => {
      if (tracker.isActive) {
        finalizeComboTracker(state, tracker);
      } else if (tracker.holdTimer > 0) {
        tracker.holdTimer = Math.max(0, tracker.holdTimer - realDt);
      } else if (tracker.fadeTimer > 0) {
        tracker.fadeTimer = Math.max(0, tracker.fadeTimer - realDt);
        if (tracker.fadeTimer === 0) {
          resetComboTracker(tracker);
        }
      }
    });
    state.combo = cloneComboTracker(state.p1Combo);
  }
}

export function extractHUDSnapshot(state: GameState): HUDStateSnapshot {
  return {
    mode: state.mode,
    arena: state.arena,
    phase: state.phase,
    roundNumber: state.roundNumber,
    roundsToWin: state.roundsToWin,
    roundTimer: Math.ceil(state.roundTimer),
    arcadeStage: state.arcadeStage,
    survivalStreak: state.survivalStreak,
    aiDifficultyLevel: state.aiDifficultyLevel,
    ai1DifficultyLevel: state.ai1DifficultyLevel,
    ai2DifficultyLevel: state.ai2DifficultyLevel,
    isBossMatch: state.isBossMatch,
    bannerText: state.bannerText,
    bannerSubtext: state.bannerSubtext,
    isPerfectRoundBanner: state.isPerfectRoundBanner,
    announcer: state.announcer ? {...state.announcer} : null,
    disarmBannerText: state.disarmBannerText,
    disarmBannerTimer: state.disarmBannerTimer,
    isSuperFreeze: state.superFreeze !== null,
    isRound1Intro: state.phase === 'ROUND_INTRO' && state.introActive,
    winnerId: state.winnerId,
    winnerX:
      state.winnerId === 'p1'
        ? state.p1.x
        : state.winnerId === 'p2'
          ? state.p2.x
          : null,
    training: {...state.training},
    combo: cloneComboTracker(state.p1Combo),
    p1Combo: cloneComboTracker(state.p1Combo),
    p2Combo: cloneComboTracker(state.p2Combo),
    p1Input: cloneAIInputSnapshot(state.ai1InputLog),
    p2Input: cloneAIInputSnapshot(state.ai2InputLog),
    combatStats: {
      p1: {...state.combatStats.p1},
      p2: {...state.combatStats.p2},
    },
    p1: {
      name: state.p1.name,
      style: state.p1.style,
      enchantment: state.p1.enchantment,
      perks: [...state.p1.perks] as [MartialPerkId, MartialPerkId],
      ironWillCooldown: state.p1.ironWillCooldown,
      isDisarmed: state.p1.disarmTimer > 0,
      disarmTimer: state.p1.disarmTimer,
      hp: state.p1.hp,
      displayHp: state.p1.displayHp,
      maxHp: state.p1.maxHp,
      energy: state.p1.energy,
      maxEnergy: state.p1.maxEnergy,
      roundsWon: state.p1.roundsWon,
      action: state.p1.action,
      dodgeCooldown: state.p1.dodgeCooldown,
      throwCooldown: state.p1.throwCooldown,
      skillCooldown: state.p1.skillCooldown,
      counterStanceTimer: state.p1.counterStanceTimer,
      stoneArmorTimer: state.p1.stoneArmorTimer,
      mistSlowTimer: state.p1.mistSlowTimer,
      glacialMirrorTimer: state.p1.glacialMirrorTimer,
      chillTimer: state.p1.chillTimer,
      secondWindUsed: state.p1.secondWindUsed,
    },
    p2: {
      name: state.p2.name,
      style: state.p2.style,
      enchantment: state.p2.enchantment,
      perks: [...state.p2.perks] as [MartialPerkId, MartialPerkId],
      ironWillCooldown: state.p2.ironWillCooldown,
      isDisarmed: state.p2.disarmTimer > 0,
      disarmTimer: state.p2.disarmTimer,
      isBoss: state.p2.isBoss,
      voidStance: state.p2.voidStance,
      hp: state.p2.hp,
      displayHp: state.p2.displayHp,
      maxHp: state.p2.maxHp,
      energy: state.p2.energy,
      maxEnergy: state.p2.maxEnergy,
      roundsWon: state.p2.roundsWon,
      action: state.p2.action,
      dodgeCooldown: state.p2.dodgeCooldown,
      throwCooldown: state.p2.throwCooldown,
      skillCooldown: state.p2.skillCooldown,
      counterStanceTimer: state.p2.counterStanceTimer,
      stoneArmorTimer: state.p2.stoneArmorTimer,
      mistSlowTimer: state.p2.mistSlowTimer,
      glacialMirrorTimer: state.p2.glacialMirrorTimer,
      chillTimer: state.p2.chillTimer,
      secondWindUsed: state.p2.secondWindUsed,
    },
  };
}
