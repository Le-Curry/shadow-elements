import {computeAIInput, createInitialAIState} from './ai';
import {solveWorldPose} from './animations';
import {triggerHaptic} from './qolSettings';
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
  DASH_DURATION,
  DASH_SPEED,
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
  FIGHTER_SPECS,
  FLOOR_Y,
  GRAVITY,
  GRAPPLE_SPECS,
  HEAD_HIT_MULTIPLIER,
  INPUT_BUFFER_TICKS,
  IRON_WILL_COOLDOWN,
  KickVariant,
  MARTIAL_PERK_LIST,
  PLAYABLE_STYLES,
  ROUND_TIME_SECONDS,
  ROUNDS_TO_WIN,
  SLOW_MO_DURATION,
  SLOW_MO_SCALE,
  STAGE_LEFT,
  STAGE_RIGHT,
  SUPER_FREEZE_DURATION,
  SWEEP_KNOCKDOWN_SPECS,
  TRAINING_RESET_DELAY,
  THROW_COOLDOWN,
  THROW_SPECS,
  UNARMED_SPECS,
  VOID_STANCE_CYCLE,
  VOID_STANCE_DURATION,
  WEAPON_ENCHANTMENT_LIST,
  getComboDamageScale,
  getKickAttackSpec,
} from './constants';
import {sound} from './sound';
import {
  ActiveAssistActor,
  AIDifficultyLevel,
  AIInputCommandKind,
  AIInputSnapshot,
  AnnouncerKind,
  ArenaStageId,
  AttackPhase,
  AttackVariant,
  BambooStalkProp,
  BountyMatchTracker,
  BufferedCommand,
  ComboMoveCategory,
  ComboMoveTag,
  ComboStarterKind,
  ComboTracker,
  CrewBattleState,
  CrewSubMode,
  ElementStyle,
  Fighter,
  FighterAction,
  FighterCombatStats,
  FighterCosmetics,
  FloorMarkKind,
  GameState,
  GrappleDir,
  HUDStateSnapshot,
  InputState,
  LanternProp,
  MartialPerkId,
  MatchMode,
  MatchMutatorId,
  Particle,
  PendingStatDeltas,
  PlayableElementStyle,
  RaidBattleState,
  RaidBossId,
  RaidDifficulty,
  Rect,
  Shockwave,
  ShockwaveKind,
  SkillSlot,
  StagePropsState,
  StageWeatherPreset,
  SuperFreezeState,
  TelegraphedHazard,
  TrailStyleId,
  VoidStance,
  WeaponEnchantment,
  WeaponVariantId,
} from './types';
import {sanitizeWeaponVariant} from './cosmetics';
import {
  getDefaultWeatherForArena,
  sanitizeMatchMutator,
  sanitizeStageWeather,
} from './mutators';
import {getPreFightBanter, getVictoryQuote} from './rivalries';
import {
  FIGHTER_COMBO_SKILLS,
  SKILL_SLOT_COOLDOWNS,
  SignatureComboStep,
} from './skills';
import {getStageShuffleEnabled} from './qolSettings';
import {createSeededRng, generateMatchSeed, SeededRng} from './replay';
import {
  ASSIST_COOLDOWN,
  computeTeamResonanceIds,
  getResonanceModifiers,
} from './resonance';
import {RAID_BOSS_SPECS, RAID_DIFFICULTY_META} from './raid';
import {
  ELEMENTAL_STATUS_DURATIONS,
  ELEMENTAL_STYLE_EFFECTS,
} from './elementalEffects';
import {
  MAX_FLOOR_MARKS,
  VfxObjectPools,
  acquireAfterimage,
  acquireDroppedWeapon,
  acquireFloatingText,
  acquireFloorMark,
  acquireHazard,
  acquireMistZone,
  acquireParticle,
  acquireShockwave,
  acquireTrailPoint,
  clearPooledList,
  createVfxObjectPools,
  getFallbackVfxPools,
  releaseAfterimage,
  releaseDroppedWeapon,
  releaseFloatingText,
  releaseFloorMark,
  releaseHazard,
  releaseMistZone,
  releaseParticle,
  releaseShockwave,
  releaseTrailPoint,
} from './vfxPools';

function getStatePools(state: GameState): VfxObjectPools {
  if (!state.vfxPools) {
    state.vfxPools = getFallbackVfxPools();
  }
  return state.vfxPools;
}

function pushParticle(
  state: GameState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  size: number,
  color: string,
  alpha: number,
  life: number,
  maxLife: number,
  gravity: number,
  kind: Particle['kind'],
) {
  const pools = getStatePools(state);
  if (state.particles.length >= 110) {
    const recycled = state.particles.shift();
    if (recycled) releaseParticle(pools, recycled);
  }
  state.particles.push(
    acquireParticle(pools, x, y, vx, vy, size, color, alpha, life, maxLife, gravity, kind),
  );
}

function pushFreezeParticle(
  state: GameState,
  sf: SuperFreezeState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  size: number,
  color: string,
  alpha: number,
  life: number,
  maxLife: number,
  gravity: number,
  kind: Particle['kind'],
) {
  const pools = getStatePools(state);
  if (sf.particles.length >= 64) {
    const recycled = sf.particles.shift();
    if (recycled) releaseParticle(pools, recycled);
  }
  sf.particles.push(
    acquireParticle(pools, x, y, vx, vy, size, color, alpha, life, maxLife, gravity, kind),
  );
}

function pushAfterimage(
  state: GameState,
  x: number,
  y: number,
  facing: 1 | -1,
  style: ElementStyle,
  action: FighterAction,
  actionTime: number,
  comboStep: 1 | 2 | 3,
  alpha: number,
  attackVariant?: AttackVariant,
  grappleDir?: GrappleDir,
) {
  if (state.hitStopTimer > 0 && state.slowMoTimer <= 0) return;
  if (action === 'ko' || state.phase === 'ROUND_END' || state.phase === 'MATCH_END') return;
  const arr = state.afterimages;
  if (arr.length > 0) {
    const prev = arr[arr.length - 1];
    if (
      prev.style === style &&
      prev.action === action &&
      Math.abs(prev.x - x) < 2 &&
      Math.abs(prev.y - y) < 2 &&
      Math.abs(prev.actionTime - actionTime) < 0.012
    ) {
      return;
    }
  }
  const pools = getStatePools(state);
  if (arr.length >= 12) {
    const recycled = arr.shift();
    if (recycled) releaseAfterimage(pools, recycled);
  }
  arr.push(
    acquireAfterimage(
      pools,
      x,
      y,
      facing,
      style,
      action,
      actionTime,
      comboStep,
      Math.min(0.85, Math.max(0, alpha)),
      attackVariant,
      grappleDir,
    ),
  );
}

function pushShockwave(
  state: GameState,
  kind: ShockwaveKind,
  ownerId: 'p1' | 'p2',
  style: ElementStyle,
  originX: number,
  x: number,
  y: number,
  vx: number,
  width: number,
  height: number,
  damage: number,
  knockback: number,
  stunDuration: number,
  life: number,
  maxLife: number,
  hitsRemaining = 1,
  projectileStyle?: ElementStyle,
  boomerang?: boolean,
  boomerangReturned?: boolean,
  maxRange?: number,
) {
  const pools = getStatePools(state);
  state.shockwaves.push(
    acquireShockwave(
      pools,
      state.nextEntityId++,
      kind,
      ownerId,
      style,
      originX,
      x,
      y,
      vx,
      width,
      height,
      damage,
      knockback,
      stunDuration,
      life,
      maxLife,
      false,
      hitsRemaining,
      0,
      projectileStyle,
      boomerang,
      boomerangReturned,
      maxRange,
    ),
  );
}

function pushMistZone(
  state: GameState,
  ownerId: 'p1' | 'p2',
  x: number,
  y: number,
  radius: number,
  life: number,
  maxLife: number,
  kind?: 'water_mist' | 'venom_blossom' | 'molten_patch',
  style?: ElementStyle,
  damagePerTick?: number,
  tickTimer?: number,
) {
  const pools = getStatePools(state);
  state.mistZones.push(
    acquireMistZone(
      pools,
      state.nextEntityId++,
      ownerId,
      x,
      y,
      radius,
      life,
      maxLife,
      kind,
      style,
      damagePerTick,
      tickTimer,
    ),
  );
}

function pushHazard(
  state: GameState,
  kind: TelegraphedHazard['kind'],
  owner: TelegraphedHazard['owner'],
  x: number,
  width: number,
  telegraphDuration: number,
  eruptDuration: number,
  accent: string,
) {
  const pools = getStatePools(state);
  state.hazards.push(
    acquireHazard(
      pools,
      state.nextEntityId++,
      kind,
      owner,
      x,
      width,
      0,
      telegraphDuration,
      eruptDuration,
      false,
      false,
      false,
      accent,
    ),
  );
}

function pushTrailPoint(
  state: GameState,
  trail: Fighter['weaponTrail'],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  alpha: number,
) {
  if (state.hitStopTimer > 0 && state.slowMoTimer <= 0) return;
  if (state.phase === 'ROUND_END' || state.phase === 'MATCH_END') return;
  if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
    return;
  }
  if (trail.length > 0) {
    const prev = trail[trail.length - 1];
    if (
      Math.abs(prev.x1 - x1) < 1.5 &&
      Math.abs(prev.y1 - y1) < 1.5 &&
      Math.abs(prev.x2 - x2) < 1.5 &&
      Math.abs(prev.y2 - y2) < 1.5
    ) {
      return;
    }
  }
  const pools = getStatePools(state);
  if (trail.length >= 14) {
    const recycled = trail.shift();
    if (recycled) releaseTrailPoint(pools, recycled);
  }
  trail.push(acquireTrailPoint(pools, x1, y1, x2, y2, Math.min(1, Math.max(0, alpha))));
}

function compactFighterTrail(
  pools: VfxObjectPools,
  trail: Fighter['weaponTrail'],
  fadeAmount: number,
) {
  if (trail.length === 0) return;
  let write = 0;
  for (let i = 0; i < trail.length; i++) {
    const pt = trail[i];
    pt.alpha -= fadeAmount;
    if (pt.alpha > 0.02) {
      trail[write++] = pt;
    } else {
      releaseTrailPoint(pools, pt);
    }
  }
  trail.length = write;
}

function getFloorMarkStyleSpec(style: ElementStyle): {
  kind: FloorMarkKind;
  color: string;
  accent: string;
} {
  if (style === 'ice') {
    return {kind: 'frost', color: '#0f172a', accent: '#7dd3fc'};
  }
  if (style === 'earth' || style === 'magma' || style === 'void' || style === 'wood') {
    return {
      kind: 'crater',
      color: '#1c1917',
      accent: FIGHTER_SPECS[style].accentPrimary,
    };
  }
  return {
    kind: 'scorch',
    color: '#070505',
    accent: FIGHTER_SPECS[style].accentPrimary,
  };
}

function pushFloorMark(
  state: GameState,
  kind: FloorMarkKind,
  x: number,
  y: number,
  radius: number,
  angle = 0,
  life = 5.5,
  color = '#070505',
  accent = '#fb923c',
) {
  const pools = getStatePools(state);
  if (state.floorMarks.length >= MAX_FLOOR_MARKS) {
    const recycled = state.floorMarks.shift();
    if (recycled) releaseFloorMark(pools, recycled);
  }
  const clampedX = Math.max(STAGE_LEFT + 16, Math.min(STAGE_RIGHT - 16, x));
  state.floorMarks.push(
    acquireFloorMark(
      pools,
      state.nextEntityId++,
      kind,
      clampedX,
      y,
      radius,
      angle,
      life,
      color,
      accent,
    ),
  );
}

function pushStyleFloorMark(
  state: GameState,
  style: ElementStyle,
  x: number,
  radius = 38,
  life = 5.5,
) {
  const fm = getFloorMarkStyleSpec(style);
  const angle = (fxRandom(state) - 0.5) * 0.5;
  pushFloorMark(state, fm.kind, x, FLOOR_Y, radius, angle, life, fm.color, fm.accent);
}

function clearElementalStatuses(f: Fighter) {
  f.chillTimer = 0;
  f.burnTimer = 0;
  f.burnTickTimer = 0;
  f.crackedGuardTimer = 0;
  f.crackedGuardHits = 0;
  f.soakedTimer = 0;
  f.tailwindTimer = 0;
  f.galeLiftTimer = 0;
  f.shockTimer = 0;
  f.shockHitCount = 0;
  f.dazzleTimer = 0;
  f.voidSiphonTimer = 0;
  f.entangleTimer = 0;
  f.bleedTimer = 0;
  f.bleedTickTimer = 0;
  f.meltdownTimer = 0;
  f.venomTimer = 0;
  f.venomTickTimer = 0;
  f.statusFxTimer = 0;
  f.debuffPotency = 1;
  f.tailwindPotency = 1;
}

function hasActiveElementalDebuff(f: Fighter): boolean {
  return (
    f.chillTimer > 0 ||
    f.burnTimer > 0 ||
    f.crackedGuardTimer > 0 ||
    f.soakedTimer > 0 ||
    f.galeLiftTimer > 0 ||
    f.shockTimer > 0 ||
    f.dazzleTimer > 0 ||
    f.voidSiphonTimer > 0 ||
    f.entangleTimer > 0 ||
    f.bleedTimer > 0 ||
    f.meltdownTimer > 0 ||
    f.venomTimer > 0 ||
    f.mistSlowTimer > 0
  );
}

function hasActiveWeaponEnchantment(
  state: GameState | undefined,
  f: Fighter,
  ench: WeaponEnchantment,
): boolean {
  return (
    f.enchantment === ench &&
    f.disarmTimer <= 0 &&
    state?.mutator !== 'bare_knuckle'
  );
}

function hasAnyActiveElementalStatus(f: Fighter): boolean {
  return (
    hasActiveElementalDebuff(f) ||
    f.tailwindTimer > 0 ||
    f.counterStanceTimer > 0 ||
    f.glacialMirrorTimer > 0 ||
    f.stoneArmorTimer > 0 ||
    f.voidPhaseTimer > 0
  );
}

function resetTransientFighterState(f: Fighter, pools?: VfxObjectPools) {
  f.vx = 0;
  f.vy = 0;
  f.grounded = f.y >= FLOOR_Y - 0.5;
  if (f.grounded) f.y = FLOOR_Y;
  f.action = 'idle';
  f.actionTime = 0;
  f.prevX = f.x;
  f.prevY = f.y;
  f.prevAction = f.action;
  f.prevActionTime = 0;
  f.actionDuration = 0;
  f.attackPhase = 'none';
  f.hasHitCurrentAttack = false;
  f.stunTimer = 0;
  f.blockFlashTimer = 0;
  f.hitFlashTimer = 0;
  f.guardPoise = f.maxGuardPoise || 100;
  f.poiseCrackWarned = false;
  f.wakeupReversalFlashTimer = 0;
  f.ironWillCooldown = 0;
  f.ironWillFlashTimer = 0;
  f.disarmTimer = 0;
  f.disarmFlashTimer = 0;
  f.clashPushTimer = 0;
  f.clashPushVx = 0;
  f.attackVariant = 'neutral';
  f.airHeavyDiving = false;
  f.comboStep = 1;
  f.comboLinkTimer = 0;
  f.comboQueued = false;
  f.kickComboQueued = false;
  f.lastMoveHitConnected = false;
  f.dynamicCancelSmearTimer = 0;
  f.wallJumpCooldown = 0;
  f.grapplePhase = 'none';
  f.grappleTechWindow = 0;
  f.grappleSlammed = false;
  f.knockdownPhase = 'none';
  f.knockdownSlammed = false;
  f.knockdownWakeupChoice = 'none';
  f.dodgeCooldown = 0;
  f.throwCooldown = 0;
  f.invulnTimer = 0;
  f.dodgeAfterimagesLeft = 0;
  f.dodgeAfterimageTimer = 0;
  f.surgeTriggeredSpawn = false;
  f.skillCooldowns = [0, 0, 0];
  f.assistCooldown = 0;
  f.activeSkillSlot = null;
  f.activeSkillStepIndex = 0;
  f.activeSkillStepTime = 0;
  f.activeSkillStepHit = false;
  f.activeSkillCounterTriggered = false;
  f.activeSkillUsingFallback = false;
  f.activeSkillVisualAction = 'idle';
  f.activeSkillVisualTime = 0;
  f.prevActiveSkillVisualTime = 0;
  f.counterStanceTimer = 0;
  f.counterFlashTimer = 0;
  f.stoneArmorTimer = 0;
  f.stoneTremorCooldown = 0;
  f.mistSlowTimer = 0;
  f.voidPhaseTimer = 0;
  f.voidPhaseBurstDone = false;
  f.glacialMirrorTimer = 0;
  f.glacialMirrorFlashTimer = 0;
  f.voltDashDone = false;
  f.solarFlareFlashTimer = 0;
  f.secondWindFlashTimer = 0;
  f.critEyeFlashTimer = 0;
  f.shadowReflexTimer = 0;
  f.shadowReflexTriggeredThisDodge = false;
  f.dashLockTimer = 0;
  f.wallBounceArmed = false;
  f.reactionCooldown = 0;
  clearElementalStatuses(f);
  f.buffer = null;
  if (pools) {
    clearPooledList(f.weaponTrail, pools.trails, 128);
    clearPooledList(f.offhandTrail, pools.trails, 128);
    clearPooledList(f.kickTrail, pools.trails, 128);
  } else {
    f.weaponTrail.length = 0;
    f.offhandTrail.length = 0;
    f.kickTrail.length = 0;
  }
}

function resetGlobalTransientMatchState(state: GameState) {
  const pools = getStatePools(state);
  state.hitStopTimer = 0;
  state.shakeTimer = 0;
  state.shakeIntensity = 0;
  state.slowMoTimer = 0;
  state.slowMoDuration = SLOW_MO_DURATION;
  state.cameraZoom = 1;
  state.prevCameraZoom = 1;
  state.cameraTargetZoom = 1;
  state.cameraFocusX = ARENA_WIDTH * 0.5;
  state.prevCameraFocusX = ARENA_WIDTH * 0.5;
  state.cameraFocusY = FLOOR_Y - 120;
  state.prevCameraFocusY = FLOOR_Y - 120;
  state.windGustVx = 0;
  state.windGustTimer = 0;
  state.windGustCooldown = 6.5;
  state.disarmBannerText = '';
  state.disarmBannerTimer = 0;
  if (state.superFreeze) {
    clearPooledList(state.superFreeze.particles, pools.particles, 180);
  }
  state.superFreeze = null;
  state.surgeClash = null;
  state.koFinisherCam = null;
  state.activeAssists.length = 0;
  clearPooledList(state.hazards, pools.hazards, 24);
  clearPooledList(state.shockwaves, pools.shockwaves, 32);
  clearPooledList(state.droppedWeapons, pools.droppedWeapons, 16);
  clearPooledList(state.mistZones, pools.mistZones, 20);
  clearPooledList(state.floorMarks, pools.floorMarks, MAX_FLOOR_MARKS + 4);
  clearPooledList(state.particles, pools.particles, 180);
  clearPooledList(state.afterimages, pools.afterimages, 32);
  clearPooledList(state.floatingTexts, pools.floatingTexts, 40);
  state.p1ComboHits = 0;
  state.p1UnstoppableShownForCombo = false;
  state.p2ComboHits = 0;
  state.p2UnstoppableShownForCombo = false;
  state.p1Combo = createEmptyComboTracker('p1');
  state.p2Combo = createEmptyComboTracker('p2');
  state.combo = createEmptyComboTracker('p1');
  state.lastFrameAdvantage = null;
}

function tryTriggerCrossElementalReaction(
  state: GameState,
  attacker: Fighter,
  defender: Fighter,
  impactX: number,
  impactY: number,
  isHeavyOrSkillOrSurge: boolean,
  styleOverride?: ElementStyle,
): 'shatterstrike' | 'reaction' | null {
  if (defender.hp <= 0 || (defender.reactionCooldown ?? 0) > 0) return null;
  const style = styleOverride ?? attacker.style;
  const knockDir: 1 | -1 = attacker.x <= defender.x ? 1 : -1;

  // 1. Electro-Surge (Water + Lightning): bonus shock damage + 1.5s dash lock
  if (
    (style === 'lightning' && defender.soakedTimer > 0) ||
    (style === 'water' && defender.shockTimer > 0)
  ) {
    defender.reactionCooldown = 0.35;
    const bonusDmg = 7;
    if (defender.hp > 1) {
      defender.hp = Math.max(1, defender.hp - bonusDmg);
    }
    defender.dashLockTimer = 1.5;
    defender.shockTimer = Math.max(defender.shockTimer, 2.2);
    sound.playElementalReaction('electro_surge');
    pushParticle(state, impactX, impactY, 0, 0, 48, '#38bdf8', 0.96, 0.3, 0.3, 0, 'ring');
    pushParticle(state, impactX, impactY, 0, 0, 34, '#fde047', 0.96, 0.24, 0.24, 0, 'ring');
    spawnSparks(state, impactX, impactY, '#fde047', 16, 420, 'spark');
    spawnSparks(state, impactX, impactY, '#38bdf8', 10, 340, 'droplet');
    spawnFloatingText(state, defender.x, defender.y - 226, `ELECTRO-SURGE -${bonusDmg}!`, '#fde047', 1.12);
    triggerAnnouncerCallout(state, 'reaction', 'ELECTRO-SURGE!', `${attacker.name} · Dash Locked 1.5s`, 1.3);
    return 'reaction';
  }

  // 2. Firestorm (Fire + Wind): expanding ember vortex + bonus damage + heavy knockback
  if (
    (style === 'wind' && defender.burnTimer > 0) ||
    (style === 'fire' && defender.galeLiftTimer > 0)
  ) {
    defender.reactionCooldown = 0.35;
    const bonusDmg = 7;
    if (defender.hp > 1) {
      defender.hp = Math.max(1, defender.hp - bonusDmg);
    }
    defender.vx = knockDir * Math.max(Math.abs(defender.vx), 390);
    if (!defender.grounded || isHeavyOrSkillOrSurge) {
      defender.grounded = false;
      defender.y = Math.min(defender.y, FLOOR_Y - 8);
      defender.vy = Math.min(defender.vy, -240);
    }
    sound.playElementalReaction('firestorm');
    pushParticle(state, impactX, impactY, 0, 0, 56, '#fb923c', 0.98, 0.34, 0.34, 0, 'ring');
    pushParticle(state, impactX, impactY, 0, 0, 38, '#34d399', 0.88, 0.28, 0.28, 0, 'ring');
    spawnSparks(state, impactX, impactY, '#fb923c', 18, 460, 'ember');
    spawnSparks(state, impactX, impactY, '#a7f3d0', 10, 380, 'wind');
    spawnFloatingText(state, defender.x, defender.y - 226, `FIRESTORM -${bonusDmg}!`, '#fb923c', 1.14);
    triggerAnnouncerCallout(state, 'reaction', 'FIRESTORM!', `${attacker.name} · Ember Vortex Blast`, 1.3);
    return 'reaction';
  }

  // 3. Shatterstrike (Ice + heavy/skill/surge Earth/Metal): poise-shattering break + extra HP shatter damage
  if (
    defender.chillTimer > 0 &&
    isHeavyOrSkillOrSurge &&
    (style === 'earth' || style === 'metal')
  ) {
    defender.reactionCooldown = 0.35;
    defender.chillTimer = 0;
    const bonusDmg = 8;
    if (defender.hp > 1) {
      defender.hp = Math.max(1, defender.hp - bonusDmg);
    }
    defender.guardPoise = 0;
    defender.stoneArmorTimer = 0;
    defender.ironWillFlashTimer = 0;
    if (state.raid?.active && defender.id === 'p2' && state.raid.shield > 0) {
      state.raid.shield = Math.max(0, state.raid.shield - 18);
    }
    defender.action = 'stunned';
    defender.stunTimer = Math.max(defender.stunTimer, 0.58);
    defender.attackPhase = 'none';
    defender.vx = knockDir * Math.max(Math.abs(defender.vx), 260);
    sound.playElementalReaction('shatterstrike');
    pushParticle(state, impactX, impactY, 0, 0, 52, '#bae6fd', 0.98, 0.3, 0.3, 0, 'ring');
    spawnSparks(state, impactX, impactY, '#bae6fd', 18, 480, 'spark');
    spawnSparks(state, impactX, impactY, '#f59e0b', 10, 380, 'rock');
    spawnFloatingText(state, defender.x, defender.y - 226, `SHATTERSTRIKE -${bonusDmg}!`, '#7dd3fc', 1.16);
    triggerAnnouncerCallout(state, 'reaction', 'SHATTERSTRIKE!', `${attacker.name} · Poise Shattered!`, 1.3);
    return 'shatterstrike';
  }

  // 4. Wildfire (Wood + Fire): refreshes/amplifies burn DoT + ember-grove burst
  if (
    (style === 'wood' && defender.burnTimer > 0) ||
    (style === 'fire' && defender.entangleTimer > 0)
  ) {
    defender.reactionCooldown = 0.35;
    const bonusDmg = 5;
    if (defender.hp > 1) {
      defender.hp = Math.max(1, defender.hp - bonusDmg);
    }
    defender.burnTimer = Math.max(defender.burnTimer, ELEMENTAL_STATUS_DURATIONS.burn * 1.4);
    defender.debuffPotency = Math.max(defender.debuffPotency || 1, 1.3);
    sound.playElementalReaction('wildfire');
    pushParticle(state, impactX, impactY, 0, 0, 44, '#fb923c', 0.94, 0.3, 0.3, 0, 'ring');
    spawnSparks(state, impactX, impactY, '#fb923c', 14, 360, 'ember');
    spawnSparks(state, impactX, impactY, '#4ade80', 10, 320, 'ember');
    spawnFloatingText(state, defender.x, defender.y - 226, `WILDFIRE -${bonusDmg}!`, '#fb923c', 1.1);
    triggerAnnouncerCallout(state, 'reaction', 'WILDFIRE!', `${attacker.name} · Ablaze Amplified`, 1.2);
    return 'reaction';
  }

  // 5. Toxic Gale (Venom + Wind): refreshes/amplifies venom DoT + spore burst
  if (
    (style === 'venom' && defender.galeLiftTimer > 0) ||
    (style === 'wind' && defender.venomTimer > 0)
  ) {
    defender.reactionCooldown = 0.35;
    const bonusDmg = 5;
    if (defender.hp > 1) {
      defender.hp = Math.max(1, defender.hp - bonusDmg);
    }
    defender.venomTimer = Math.max(defender.venomTimer, ELEMENTAL_STATUS_DURATIONS.venom * 1.4);
    defender.debuffPotency = Math.max(defender.debuffPotency || 1, 1.3);
    sound.playElementalReaction('toxic_gale');
    pushParticle(state, impactX, impactY, 0, 0, 44, '#c084fc', 0.94, 0.3, 0.3, 0, 'ring');
    spawnSparks(state, impactX, impactY, '#c084fc', 14, 340, 'ember');
    spawnSparks(state, impactX, impactY, '#34d399', 10, 360, 'wind');
    spawnFloatingText(state, defender.x, defender.y - 226, `TOXIC GALE -${bonusDmg}!`, '#c084fc', 1.1);
    triggerAnnouncerCallout(state, 'reaction', 'TOXIC GALE!', `${attacker.name} · Venom Cloud Amplified`, 1.2);
    return 'reaction';
  }

  return null;
}

function applyElementalStyleEffect(
  state: GameState,
  attacker: Fighter,
  defender: Fighter,
  impactX: number,
  impactY: number,
  styleOverride?: ElementStyle,
) {
  const style = styleOverride ?? attacker.style;
  const spec = ELEMENTAL_STYLE_EFFECTS[style];
  const hasConduit = hasActiveWeaponEnchantment(
    state,
    attacker,
    'elemental_conduit',
  );
  const mult = hasConduit ? 1.25 : 1;

  if (style !== 'wind') {
    defender.debuffPotency = hasActiveElementalDebuff(defender)
      ? Math.max(defender.debuffPotency || 1, mult)
      : mult;
  }

  if (style === 'fire') {
    const isFresh = defender.burnTimer <= 0;
    defender.burnTimer = ELEMENTAL_STATUS_DURATIONS.burn * mult;
    if (isFresh) {
      defender.burnTickTimer = ELEMENTAL_STATUS_DURATIONS.burnTickInterval;
      spawnFloatingText(state, defender.x, defender.y - 208, 'IGNITE!', spec.color, 0.86);
    }
    spawnSparks(state, impactX, impactY, '#fb923c', 6, 210, 'ember');
  } else if (style === 'earth') {
    const isFresh = defender.crackedGuardTimer <= 0;
    defender.crackedGuardTimer = ELEMENTAL_STATUS_DURATIONS.cracked * mult;
    if (isFresh) {
      defender.crackedGuardHits = 0;
      spawnFloatingText(state, defender.x, defender.y - 208, 'CRACKED!', spec.color, 0.86);
    }
    spawnSparks(state, impactX, impactY, '#fbbf24', 6, 240, 'spark');
  } else if (style === 'water') {
    const isFresh = defender.soakedTimer <= 0;
    defender.soakedTimer = ELEMENTAL_STATUS_DURATIONS.soaked * mult;
    if (isFresh) {
      spawnFloatingText(state, defender.x, defender.y - 208, 'SOAKED!', spec.color, 0.86);
    }
    pushParticle(state, defender.x, defender.y - 4, 0, 0, 28, '#38bdf8', 0.78, 0.34, 0.34, 0, 'ring');
    spawnSparks(state, impactX, impactY, '#7dd3fc', 5, 190, 'ember');
  } else if (style === 'wind') {
    const isFresh = attacker.tailwindTimer <= 0;
    attacker.tailwindPotency =
      attacker.tailwindTimer > 0
        ? Math.max(attacker.tailwindPotency || 1, mult)
        : mult;
    attacker.tailwindTimer = ELEMENTAL_STATUS_DURATIONS.tailwind * mult;
    defender.debuffPotency = hasActiveElementalDebuff(defender)
      ? Math.max(defender.debuffPotency || 1, mult)
      : mult;
    defender.galeLiftTimer = ELEMENTAL_STATUS_DURATIONS.galeLift * mult;
    if (isFresh) {
      spawnFloatingText(state, attacker.x, attacker.y - 196, 'TAILWIND!', spec.color, 0.84);
    }
    pushParticle(state, attacker.x, attacker.y - 10, 0, 0, 26, '#34d399', 0.72, 0.28, 0.28, 0, 'ring');
  } else if (style === 'lightning') {
    const isFresh = defender.shockTimer <= 0;
    defender.shockTimer = ELEMENTAL_STATUS_DURATIONS.shocked * mult;
    if (isFresh) {
      defender.shockHitCount = 0;
      spawnFloatingText(state, defender.x, defender.y - 208, 'SHOCKED!', spec.color, 0.86);
    }
    spawnSparks(state, impactX, impactY, '#fde047', 6, 300, 'spark');
  } else if (style === 'ice') {
    const isFresh = defender.chillTimer <= 0;
    defender.chillTimer = Math.max(
      defender.chillTimer,
      ELEMENTAL_STATUS_DURATIONS.chilled * mult,
    );
    if (isFresh) {
      spawnFloatingText(state, defender.x, defender.y - 208, 'CHILLED!', spec.color, 0.86);
    }
    spawnSparks(state, impactX, impactY, '#bae6fd', 6, 175, 'ember');
  } else if (style === 'light') {
    const isFresh = defender.dazzleTimer <= 0;
    defender.dazzleTimer = ELEMENTAL_STATUS_DURATIONS.dazzled * mult;
    if (isFresh) {
      const heal = Math.round(ELEMENTAL_STATUS_DURATIONS.dazzleHealAmount * mult);
      if (attacker.hp > 0 && attacker.hp < attacker.maxHp) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      }
      attacker.solarFlareFlashTimer = Math.max(attacker.solarFlareFlashTimer, 0.28);
      spawnFloatingText(state, defender.x, defender.y - 208, 'DAZZLED!', spec.color, 0.86);
      spawnFloatingText(state, attacker.x, attacker.y - 188, `+${heal} HP`, '#fde047', 0.82);
      pushParticle(state, impactX, impactY, 0, 0, 36, '#fef08a', 0.9, 0.28, 0.28, 0, 'ring');
    }
    spawnSparks(state, impactX, impactY, '#fef08a', 5, 180, 'ember');
  } else if (style === 'void') {
    const isFresh = defender.voidSiphonTimer <= 0;
    defender.voidSiphonTimer = ELEMENTAL_STATUS_DURATIONS.siphon * mult;
    if (isFresh) {
      spawnFloatingText(state, defender.x, defender.y - 208, 'SIPHON!', spec.color, 0.86);
    }
    spawnSparks(state, impactX, impactY, '#c084fc', 6, 200, 'ember');
  } else if (style === 'wood') {
    const isFresh = defender.entangleTimer <= 0;
    defender.entangleTimer = ELEMENTAL_STATUS_DURATIONS.entangle * mult;
    if (isFresh) {
      spawnFloatingText(state, defender.x, defender.y - 208, 'ENTANGLED!', spec.color, 0.86);
    }
    spawnSparks(state, impactX, impactY, '#4ade80', 6, 185, 'ember');
  } else if (style === 'metal') {
    const isFresh = defender.bleedTimer <= 0;
    defender.bleedTimer = ELEMENTAL_STATUS_DURATIONS.bleed * mult;
    if (isFresh) {
      defender.bleedTickTimer = ELEMENTAL_STATUS_DURATIONS.bleedTickInterval;
      spawnFloatingText(state, defender.x, defender.y - 208, 'BLEED!', spec.color, 0.86);
    }
    spawnSparks(state, impactX, impactY, '#f43f5e', 6, 250, 'spark');
  } else if (style === 'magma') {
    const isFresh = defender.meltdownTimer <= 0;
    defender.meltdownTimer = ELEMENTAL_STATUS_DURATIONS.meltdown * mult;
    if (isFresh) {
      spawnFloatingText(state, defender.x, defender.y - 208, 'MELTDOWN!', spec.color, 0.86);
    }
    const patchDur = 2.2 * mult;
    const patchDmg = Math.round(2 * mult);
    const existingPatch = state.mistZones.find(
      (mz) =>
        mz.ownerId === attacker.id &&
        mz.kind === 'molten_patch' &&
        Math.abs(mz.x - defender.x) < 42,
    );
    if (existingPatch) {
      existingPatch.x = defender.x;
      existingPatch.life = patchDur;
      existingPatch.maxLife = patchDur;
      existingPatch.damagePerTick = Math.max(existingPatch.damagePerTick ?? 2, patchDmg);
    } else {
      pushMistZone(state, attacker.id, defender.x, FLOOR_Y, 56, patchDur, patchDur, 'molten_patch', 'magma', patchDmg, 0.45);
    }
    spawnSparks(state, impactX, impactY, '#fb923c', 6, 220, 'ember');
  } else if (style === 'venom') {
    const isFresh = defender.venomTimer <= 0;
    defender.venomTimer = ELEMENTAL_STATUS_DURATIONS.venom * mult;
    if (isFresh) {
      defender.venomTickTimer = ELEMENTAL_STATUS_DURATIONS.venomTickInterval;
      spawnFloatingText(state, defender.x, defender.y - 208, 'ENVENOMED!', spec.color, 0.86);
    }
    spawnSparks(state, impactX, impactY, '#a855f7', 6, 200, 'ember');
  }
}

const SURGE_CLASH_WINDOW = 0.25;
const SURGE_CLASH_DURATION = 2.5;
const KO_FINISHER_CAM_DURATION = 1.1;
const KO_FINISHER_TIME_SCALE = 0.35;

function createEmptyBountyTracker(): BountyMatchTracker {
  return {
    p1TookGuardChipThisRound: false,
    p1WonRoundNoChip: false,
    p1LandedSkill1: false,
    p1LandedSkill2: false,
    p1LandedSkill3: false,
    p1LastHitWasSurge: false,
    p1FinishedWithSurge: false,
    p1UsedCrewAssist: false,
    p1ShatteredRaidShield: false,
  };
}

function getFighterResonanceMods(state: GameState, side: 'p1' | 'p2') {
  if (!state.crew?.active) return getResonanceModifiers(undefined);
  return getResonanceModifiers(
    side === 'p1' ? state.crew.p1Resonances : state.crew.p2Resonances,
  );
}

function getNextLivingCrewStyle(
  crew: CrewBattleState | null,
  side: 'p1' | 'p2',
): PlayableElementStyle | null {
  if (!crew?.active) return null;
  const team = side === 'p1' ? crew.p1Team : crew.p2Team;
  const activeIdx = side === 'p1' ? crew.p1Index : crew.p2Index;
  for (let offset = 1; offset < team.length; offset++) {
    const idx = (activeIdx + offset) % team.length;
    if (!team[idx].defeated) return team[idx].style;
  }
  return null;
}

function spawnCrewAssist(state: GameState, side: 'p1' | 'p2') {
  const nextStyle = getNextLivingCrewStyle(state.crew, side);
  if (!nextStyle) return;
  const owner = side === 'p1' ? state.p1 : state.p2;
  const target = side === 'p1' ? state.p2 : state.p1;
  owner.assistCooldown = ASSIST_COOLDOWN;
  if (side === 'p1') {
    state.bountyTracker.p1UsedCrewAssist = true;
  }
  const facing: 1 | -1 = target.x >= owner.x ? 1 : -1;
  const startX = Math.max(
    STAGE_LEFT - 90,
    Math.min(STAGE_RIGHT + 90, owner.x - facing * 210),
  );
  const targetX = Math.max(
    STAGE_LEFT + 28,
    Math.min(STAGE_RIGHT - 28, target.x - facing * 88),
  );
  const skill1 = FIGHTER_COMBO_SKILLS[nextStyle][1];
  const firstStep = skill1.steps[0];
  const actor: ActiveAssistActor = {
    id: state.nextEntityId++,
    ownerId: side,
    style: nextStyle,
    phase: 'enter',
    x: startX,
    y: FLOOR_Y - 70,
    prevX: startX,
    prevY: FLOOR_Y - 70,
    startX,
    targetX,
    facing,
    phaseTimer: 0,
    stepIndex: 0,
    stepTime: 0,
    stepHit: false,
    visualAction: firstStep?.visualAction ?? 'attack_light',
    visualVariant: firstStep?.attackVariant ?? 'neutral',
    visualComboStep: firstStep?.comboStep ?? 1,
    visualDuration: firstStep?.duration ?? 0.24,
    alpha: 0.2,
  };
  state.activeAssists.push(actor);
  const spec = FIGHTER_SPECS[nextStyle];
  sound.playSignatureSkill(nextStyle);
  spawnFloatingText(
    state,
    owner.x,
    owner.y - 205,
    `ASSIST · ${spec.name.toUpperCase()}!`,
    spec.accentPrimary,
    0.96,
  );
}

function createStageProps(arena: ArenaStageId): StagePropsState {
  const bamboo: BambooStalkProp[] = [];
  if (arena === 'bamboo') {
    const xs = [215, 345, 510, 770, 935, 1065];
    const tints = ['#14532d', '#166534', '#15803d'];
    xs.forEach((x, idx) => {
      bamboo.push({
        id: idx + 1,
        x,
        width: 11 + (idx % 3) * 2.5,
        height: 290 + (idx % 2) * 55,
        lean: (idx % 2 === 0 ? 1 : -1) * (0.025 + (idx % 3) * 0.012),
        tint: tints[idx % tints.length],
        cutY: FLOOR_Y - 115,
        sliced: false,
        topX: x,
        topY: FLOOR_Y - 115,
        topVx: 0,
        topVy: 0,
        topAngle: 0,
        topVAngle: 0,
        topAlpha: 1,
        swayPhase: idx * 1.15,
      });
    });
  }

  const lanternPalette: Record<ArenaStageId, {glow: string; body: string}> = {
    sunset: {glow: '#fb923c', body: '#dc2626'},
    bamboo: {glow: '#4ade80', body: '#fef3c7'},
    forge: {glow: '#f97316', body: '#b91c1c'},
    pagoda: {glow: '#fbbf24', body: '#dc2626'},
    void_eclipse: {glow: '#c084fc', body: '#581c87'},
  };
  const pal = lanternPalette[arena] ?? lanternPalette.sunset;
  const lanterns: LanternProp[] = [
    {
      id: 1,
      anchorX: STAGE_LEFT + 34,
      anchorY: 130,
      ropeLength: 74,
      angle: 0.04,
      angVel: 0,
      glowColor: pal.glow,
      bodyColor: pal.body,
      size: arena === 'sunset' || arena === 'pagoda' ? 20 : 17,
    },
    {
      id: 2,
      anchorX: STAGE_RIGHT - 34,
      anchorY: 130,
      ropeLength: 74,
      angle: -0.04,
      angVel: 0,
      glowColor: pal.glow,
      bodyColor: pal.body,
      size: arena === 'sunset' || arena === 'pagoda' ? 20 : 17,
    },
  ];
  return {bamboo, lanterns};
}

export function simRandom(state?: GameState): number {
  return state?.simRng ? state.simRng.next() : Math.random();
}

export function aiRandom(state?: GameState): number {
  return state?.simRng ? state.simRng.aiNext() : Math.random();
}

export function fxRandom(state?: GameState): number {
  return state?.simRng ? state.simRng.fxNext() : Math.random();
}

const EMPTY_STEP_INPUT: InputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  lightPressed: false,
  heavyPressed: false,
  kickPressed: false,
  grapplePressed: false,
  surgePressed: false,
  skill1Pressed: false,
  skill2Pressed: false,
  skill3Pressed: false,
  dashDir: 0,
  dodgePressed: false,
};

function sliceNearbyBamboo(
  state: GameState,
  x: number,
  cutY: number,
  dir: 1 | -1,
  radius = 125,
) {
  if (state.arena !== 'bamboo' || !state.stageProps.bamboo.length) return;
  for (const stalk of state.stageProps.bamboo) {
    if (stalk.sliced) continue;
    if (Math.abs(stalk.x - x) <= radius) {
      stalk.sliced = true;
      stalk.cutY = Math.max(FLOOR_Y - 175, Math.min(FLOOR_Y - 58, cutY));
      stalk.topX = stalk.x;
      stalk.topY = stalk.cutY;
      stalk.topVx = dir * (95 + fxRandom(state) * 65);
      stalk.topVy = -140 - fxRandom(state) * 70;
      stalk.topAngle = stalk.lean;
      stalk.topVAngle = dir * (2.6 + fxRandom(state) * 1.4);
      stalk.topAlpha = 1;
      // Capped leaf bursts for 60 FPS mobile safety
      if (state.particles.length < 95) {
        for (let i = 0; i < 4; i++) {
          const life = 0.45 + fxRandom(state) * 0.25;
          pushParticle(
            state,
            stalk.x + (fxRandom(state) - 0.5) * 16,
            stalk.cutY + (fxRandom(state) - 0.5) * 20,
            dir * (70 + fxRandom(state) * 160),
            -90 - fxRandom(state) * 120,
            3.5 + fxRandom(state) * 2.5,
            i % 2 === 0 ? '#4ade80' : '#bbf7d0',
            0.9,
            life,
            0.7,
            260,
            'wind',
          );
        }
      }
    }
  }
}

function impulseNearbyLanterns(
  state: GameState,
  x: number,
  strength: number,
  radius = 300,
) {
  for (const l of state.stageProps.lanterns) {
    const dx = l.anchorX - x;
    if (Math.abs(dx) <= radius) {
      const falloff = 1 - Math.abs(dx) / (radius + 40);
      const pushDir = dx >= 0 ? 1 : -1;
      l.angVel = Math.max(
        -5.5,
        Math.min(5.5, l.angVel + pushDir * strength * falloff),
      );
    }
  }
}

function updateStageProps(state: GameState, dt: number) {
  for (const stalk of state.stageProps.bamboo) {
    if (!stalk.sliced || stalk.topAlpha <= 0) continue;
    stalk.topX += stalk.topVx * dt;
    stalk.topY += stalk.topVy * dt;
    stalk.topVy += 720 * dt;
    stalk.topAngle += stalk.topVAngle * dt;
    if (stalk.topY > FLOOR_Y - 10) {
      stalk.topY = FLOOR_Y - 10;
      stalk.topVy *= -0.18;
      stalk.topVx *= 0.65;
      stalk.topVAngle *= 0.5;
    }
    stalk.topAlpha = Math.max(0, stalk.topAlpha - dt * 0.52);
  }
  for (const l of state.stageProps.lanterns) {
    const breeze = Math.sin(state.stageElapsed * 1.45 + l.id * 1.9) * 0.14;
    const restoring = -9.8 * Math.sin(l.angle - breeze * 0.35);
    l.angVel += restoring * dt;
    l.angVel *= Math.pow(0.28, dt);
    l.angle += l.angVel * dt;
    if (l.angle > 0.85) {
      l.angle = 0.85;
      l.angVel *= -0.4;
    } else if (l.angle < -0.85) {
      l.angle = -0.85;
      l.angVel *= -0.4;
    }
  }
}

function startSurgeClash(state: GameState) {
  if (state.superFreeze) {
    clearPooledList(state.superFreeze.particles, getStatePools(state).particles, 180);
  }
  state.superFreeze = null;
  state.p1.energy = 0;
  state.p2.energy = 0;
  state.p1.x = ARENA_WIDTH * 0.5 - 175;
  state.p2.x = ARENA_WIDTH * 0.5 + 175;
  state.p1.y = FLOOR_Y;
  state.p2.y = FLOOR_Y;
  state.p1.vx = 0;
  state.p2.vx = 0;
  state.p1.vy = 0;
  state.p2.vy = 0;
  state.p1.grounded = true;
  state.p2.grounded = true;
  state.p1.facing = 1;
  state.p2.facing = -1;
  state.p1.action = 'surge_freeze';
  state.p2.action = 'surge_freeze';
  state.p1.actionTime = 0;
  state.p2.actionTime = 0;
  state.surgeClash = {
    elapsed: 0,
    duration: SURGE_CLASH_DURATION,
    balance: 0,
    p1Taps: 0,
    p2Taps: 0,
    p1AiCooldown: 0.18,
    p2AiCooldown: 0.18,
    p1Style: state.p1.style,
    p2Style: state.p2.style,
    pulseTimer: 0,
    resolved: false,
    winnerId: null,
  };
  state.cameraFocusX = ARENA_WIDTH * 0.5;
  state.cameraFocusY = FLOOR_Y - 108;
  state.cameraTargetZoom = 1.14;
  state.shakeTimer = 0.25;
  state.shakeIntensity = 9;
  sound.playGong(false, state.isBossMatch);
  impulseNearbyLanterns(state, ARENA_WIDTH * 0.5, 2.8, 700);
}

function hasAnyClashTap(inp: InputState): boolean {
  return (
    inp.lightPressed ||
    inp.heavyPressed ||
    inp.kickPressed ||
    inp.grapplePressed ||
    inp.surgePressed ||
    inp.skill1Pressed ||
    inp.skill2Pressed ||
    inp.skill3Pressed
  );
}

function getAiClashInterval(level: AIDifficultyLevel, state?: GameState): number {
  if (level === 'novice') return 0.24 + aiRandom(state) * 0.11;
  if (level === 'grandmaster') return 0.11 + aiRandom(state) * 0.055;
  return 0.155 + aiRandom(state) * 0.075;
}

export function resetTrainingPositions(state: GameState, fillSurge = false) {
  if (state.mode !== 'training') return;
  const pools = getStatePools(state);
  const resetFighter = (f: Fighter, x: number, facing: 1 | -1) => {
    f.x = x;
    f.y = FLOOR_Y;
    f.facing = facing;
    f.hp = f.maxHp;
    f.displayHp = f.maxHp;
    resetTransientFighterState(f, pools);
    if (fillSurge || state.training.infiniteEnergy) {
      f.energy = f.maxEnergy;
    }
  };
  resetFighter(state.p1, 500, 1);
  resetFighter(state.p2, 655, -1);
  resetGlobalTransientMatchState(state);
  state.lastP1HitEvent = null;
  state.stageProps = createStageProps(state.arena);
}

export function loadTrainingSpotState(
  state: GameState,
  snap: {
    p1X: number;
    p1Y: number;
    p1Facing: 1 | -1;
    p1Hp: number;
    p1Energy: number;
    p1Cooldowns: [number, number, number];
    p1DisarmTimer?: number;
    p2X: number;
    p2Y: number;
    p2Facing: 1 | -1;
    p2Hp: number;
    p2Energy: number;
    p2Cooldowns: [number, number, number];
    p2DisarmTimer?: number;
  },
) {
  const pools = getStatePools(state);
  state.p1.x = snap.p1X;
  state.p1.y = snap.p1Y;
  state.p1.facing = snap.p1Facing;
  resetTransientFighterState(state.p1, pools);
  state.p1.hp = snap.p1Hp;
  state.p1.displayHp = snap.p1Hp;
  state.p1.energy = snap.p1Energy;
  state.p1.skillCooldowns = [...snap.p1Cooldowns] as [number, number, number];
  state.p1.disarmTimer = snap.p1DisarmTimer ?? 0;

  state.p2.x = snap.p2X;
  state.p2.y = snap.p2Y;
  state.p2.facing = snap.p2Facing;
  resetTransientFighterState(state.p2, pools);
  state.p2.hp = snap.p2Hp;
  state.p2.displayHp = snap.p2Hp;
  state.p2.energy = snap.p2Energy;
  state.p2.skillCooldowns = [...snap.p2Cooldowns] as [number, number, number];
  state.p2.disarmTimer = snap.p2DisarmTimer ?? 0;

  resetGlobalTransientMatchState(state);
  state.lastP1HitEvent = null;
}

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
    wallBounceUsed: false,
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
  tracker.wallBounceUsed = false;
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
    dashDir: 0,
    dodgeDir: 0,
    lightTimer: 0,
    heavyTimer: 0,
    kickTimer: 0,
    grappleTimer: 0,
    skill1Timer: 0,
    skill2Timer: 0,
    skill3Timer: 0,
    surgeTimer: 0,
    dashTimer: 0,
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
  log.skill1Timer = Math.max(0, log.skill1Timer - dt);
  log.skill2Timer = Math.max(0, log.skill2Timer - dt);
  log.skill3Timer = Math.max(0, log.skill3Timer - dt);
  log.surgeTimer = Math.max(0, log.surgeTimer - dt);
  log.dashTimer = Math.max(0, log.dashTimer - dt);
  if (log.dashTimer === 0) {
    log.dashDir = 0;
  }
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
  if (input.skill1Pressed) {
    log.skill1Timer = AI_INPUT_FLASH_DURATION + 0.06;
    pushCmd('SKILL 1', 'skill1');
  }
  if (input.skill2Pressed) {
    log.skill2Timer = AI_INPUT_FLASH_DURATION + 0.06;
    pushCmd('SKILL 2', 'skill2');
  }
  if (input.skill3Pressed) {
    log.skill3Timer = AI_INPUT_FLASH_DURATION + 0.06;
    pushCmd('SKILL 3', 'skill3');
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
  if (input.dodgePressed) {
    const dir: -1 | 1 =
      input.left && !input.right
        ? -1
        : input.right && !input.left
          ? 1
          : (-fighter.facing as -1 | 1);
    log.dodgeDir = dir;
    log.dodgeTimer = AI_INPUT_FLASH_DURATION;
    pushCmd(dir === 1 ? 'DODGE →' : 'DODGE ←', 'dodge');
  }
  if (input.dashDir !== 0) {
    log.dashDir = input.dashDir;
    log.dashTimer = AI_INPUT_FLASH_DURATION;
    pushCmd(input.dashDir === 1 ? 'DASH →' : 'DASH ←', 'dash');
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
const ROUND1_POST_INTRO_DURATION = 1.15;

function resetFighterToIntroAnchor(f: Fighter) {
  f.x = f.id === 'p1' ? 360 : 920;
  f.y = FLOOR_Y;
  f.prevX = f.x;
  f.prevY = f.y;
  f.vx = 0;
  f.vy = 0;
  f.facing = f.id === 'p1' ? 1 : -1;
  f.grounded = true;
  f.action = 'idle';
  f.actionTime = 0;
  f.prevAction = 'idle';
  f.prevActionTime = 0;
  f.activeSkillVisualTime = 0;
  f.prevActiveSkillVisualTime = 0;
  f.actionDuration = 0;
  f.attackPhase = 'none';
  f.buffer = null;
  f.weaponTrail = [];
  f.offhandTrail = [];
  f.kickTrail = [];
}

function completeRoundEndTransition(state: GameState) {
  if (state.mode === 'survival') {
    if (state.p1.hp > 0 && state.p2.roundsWon < state.roundsToWin) {
      advanceSurvivalBout(state);
    } else {
      state.phase = 'MATCH_END';
      state.winnerId = 'p2';
      state.bannerText = 'SURVIVAL ENDED';
      state.bannerSubtext = `Final Win Streak: ${state.survivalStreak}`;
      state.victoryQuote = getVictoryQuote(
        state.p2.style,
        state.p1.style,
        false,
        state.survivalStreak,
      );
      state.pendingStats.matchResult = 'loss';
      state.pendingStats.bestSurvivalStreak = Math.max(
        state.pendingStats.bestSurvivalStreak,
        state.survivalStreak,
      );
    }
    return;
  }

  if (state.crew?.active) {
    const p1Ko = state.p1.hp <= 0 || state.p1.action === 'ko';
    const p2Ko = state.p2.hp <= 0 || state.p2.action === 'ko';
    if (p1Ko) {
      state.crew.p1Team[state.crew.p1Index].defeated = true;
    }
    if (p2Ko) {
      state.crew.p2Team[state.crew.p2Index].defeated = true;
    }
    const nextP1Idx = state.crew.p1Team.findIndex((m) => !m.defeated);
    const nextP2Idx = state.crew.p2Team.findIndex((m) => !m.defeated);

    if (nextP1Idx === -1 || nextP2Idx === -1) {
      const winnerId: 'p1' | 'p2' =
        nextP2Idx === -1 && nextP1Idx !== -1 ? 'p1' : 'p2';
      const winnerFighter = winnerId === 'p1' ? state.p1 : state.p2;
      const loserFighter = winnerId === 'p1' ? state.p2 : state.p1;
      state.phase = 'MATCH_END';
      state.winnerId = winnerId;
      state.bannerText =
        winnerId === 'p1' ? 'TEAM P1 VICTORY!' : 'TEAM P2 VICTORY!';
      state.bannerSubtext = `3V3 CREW ELIMINATION · ${state.p1.roundsWon} - ${state.p2.roundsWon}`;
      state.victoryQuote = getVictoryQuote(
        winnerFighter.style,
        loserFighter.style,
        winnerFighter.isBoss,
        state.roundNumber + state.p1.roundsWon + state.p2.roundsWon,
      );
      if (state.crew.subMode === 'versus') {
        state.pendingStats.matchResult = winnerId === 'p1' ? 'win' : 'loss';
      }
      return;
    }

    const savedP1Hp = p1Ko ? undefined : Math.max(1, state.p1.hp);
    const savedP2Hp = p2Ko ? undefined : Math.max(1, state.p2.hp);
    const p1Energy = state.p1.energy;
    const p2Energy = state.p2.energy;
    const isLocalPvP = state.mode === 'local_pvp';
    const isAiVsAi = state.mode === 'ai_vs_ai';
    state.crew.p1Index = nextP1Idx;
    state.crew.p2Index = nextP2Idx;
    const nextP1Style = state.crew.p1Team[nextP1Idx].style;
    const nextP2Style = state.crew.p2Team[nextP2Idx].style;
    state.p1 = createFighter(
      'p1',
      nextP1Style,
      state.p1.enchantment,
      isAiVsAi,
      360,
      1,
      state.p1.roundsWon,
      'fire',
      state.p1.perks,
      state.p1.secondWindUsed && !p1Ko,
      false,
      state.p1CosmeticsMap?.[nextP1Style],
    );
    state.p2 = createFighter(
      'p2',
      nextP2Style,
      state.p2.enchantment,
      !isLocalPvP,
      920,
      -1,
      state.p2.roundsWon,
      'fire',
      state.p2.perks,
      state.p2.secondWindUsed && !p2Ko,
      false,
      state.p2CosmeticsMap?.[nextP2Style],
    );
    if (savedP1Hp !== undefined) {
      state.p1.hp = Math.min(state.p1.maxHp, savedP1Hp);
      state.p1.displayHp = state.p1.hp;
    }
    if (savedP2Hp !== undefined) {
      state.p2.hp = Math.min(state.p2.maxHp, savedP2Hp);
      state.p2.displayHp = state.p2.hp;
    }
    state.p1.energy = p1Energy;
    state.p2.energy = p2Energy;
    if (state.mutator === 'titans_scale') {
      state.p1.scale = 1.2;
      state.p2.scale = 1.2;
    }
    state.ai = createInitialAIState();
    state.ai1 = createInitialAIState();
    state.ai1InputLog = createEmptyAIInputSnapshot();
    state.ai2InputLog = createEmptyAIInputSnapshot();
    resetGlobalTransientMatchState(state);
    state.roundNumber += 1;
    state.roundTimer = ROUND_TIME_SECONDS;
    state.phase = 'ROUND_INTRO';
    state.phaseTimer = 1.6;
    state.winnerId = null;
    state.introActive = false;
    state.bannerText = `CREW BOUT ${state.roundNumber}`;
    state.bannerSubtext = `${state.p1.name} VS ${state.p2.name}`;
    return;
  }

  if (
    state.p1.roundsWon >= state.roundsToWin ||
    state.p2.roundsWon >= state.roundsToWin
  ) {
    const winnerId: 'p1' | 'p2' =
      state.p1.roundsWon >= state.roundsToWin ? 'p1' : 'p2';
    const winnerFighter = winnerId === 'p1' ? state.p1 : state.p2;
    const loserFighter = winnerId === 'p1' ? state.p2 : state.p1;
    const winnerLabel =
      state.mode === 'local_pvp'
        ? winnerId === 'p1'
          ? `P1 — ${winnerFighter.name}`
          : `P2 — ${winnerFighter.name}`
        : state.mode === 'ai_vs_ai'
          ? winnerId === 'p1'
            ? `AI 1 — ${winnerFighter.name}`
            : `AI 2 — ${winnerFighter.name}`
          : winnerFighter.name;
    state.phase = 'MATCH_END';
    state.winnerId = winnerId;
    state.bannerText =
      state.mode === 'eclipse_raid'
        ? winnerId === 'p1'
          ? 'ECLIPSE RAID CLEARED!'
          : 'RAID FAILED'
        : `${winnerLabel.toUpperCase()} WINS!`;
    state.bannerSubtext =
      state.mode === 'arcade' && state.isBossMatch && winnerId === 'p1'
        ? 'SOVEREIGN KURAI DEFEATED'
        : state.mode === 'eclipse_raid'
          ? winnerId === 'p1'
            ? `${state.p2.name} SHATTERED`
            : `${state.p2.name} PREVAILS`
          : `FINAL SCORE ${state.p1.roundsWon} - ${state.p2.roundsWon}`;
    state.victoryQuote = getVictoryQuote(
      winnerFighter.style,
      loserFighter.style,
      winnerFighter.isBoss,
      state.roundNumber + state.p1.roundsWon + state.p2.roundsWon,
    );
    if (
      state.mode === 'versus' ||
      state.mode === 'arcade' ||
      state.mode === 'eclipse_raid'
    ) {
      state.pendingStats.matchResult = winnerId === 'p1' ? 'win' : 'loss';
    }
    return;
  }

  state.roundNumber += 1;
  resetForNextRound(state);
}

function finishRound1IntroPose(state: GameState) {
  state.introActive = false;
  state.cameraZoom = 1;
  state.prevCameraZoom = 1;
  state.cameraTargetZoom = 1;
  state.cameraFocusX = ARENA_WIDTH * 0.5;
  state.prevCameraFocusX = ARENA_WIDTH * 0.5;
  state.cameraFocusY = FLOOR_Y - 120;
  state.prevCameraFocusY = FLOOR_Y - 120;
  resetFighterToIntroAnchor(state.p1);
  resetFighterToIntroAnchor(state.p2);
}

export function skipRound1Intro(state: GameState): boolean {
  if (state.phase !== 'ROUND_INTRO' || !state.introActive) {
    return false;
  }
  finishRound1IntroPose(state);
  state.introActive = false;
  state.introElapsed = state.introDuration;
  state.introSfxTriggered = true;
  state.introThudDoneP1 = true;
  state.introThudDoneP2 = true;
  state.introSparkDoneP1 = true;
  state.introSparkDoneP2 = true;
  state.shakeTimer = 0;
  state.shakeIntensity = 0;
  state.phase = 'ROUND_INTRO';
  state.phaseTimer = 0.44;
  state.bannerText = 'FIGHT!';
  state.bannerSubtext = '';
  return true;
}

export function skipVictoryPose(state: GameState): boolean {
  if (state.phase !== 'ROUND_END' || state.mode === 'training') {
    return false;
  }
  let isMatchEnding = false;
  if (state.mode === 'survival') {
    isMatchEnding = state.p2.roundsWon >= state.roundsToWin;
  } else if (state.crew?.active) {
    const p1Ko = state.p1.hp <= 0 || state.p1.action === 'ko';
    const p2Ko = state.p2.hp <= 0 || state.p2.action === 'ko';
    const p1Alive = state.crew.p1Team.some(
      (m, idx) => !m.defeated && !(idx === state.crew!.p1Index && p1Ko),
    );
    const p2Alive = state.crew.p2Team.some(
      (m, idx) => !m.defeated && !(idx === state.crew!.p2Index && p2Ko),
    );
    isMatchEnding = !p1Alive || !p2Alive;
  } else {
    isMatchEnding =
      state.p1.roundsWon >= state.roundsToWin ||
      state.p2.roundsWon >= state.roundsToWin;
  }
  if (!isMatchEnding) {
    return false;
  }

  state.slowMoTimer = 0;
  state.phaseTimer = 0;
  state.koFinisherCam = null;
  state.cameraZoom = 1;
  state.cameraTargetZoom = 1;
  state.cameraFocusX = ARENA_WIDTH * 0.5;
  state.cameraFocusY = FLOOR_Y - 120;

  const victoryWinner =
    state.p2.action === 'ko' && state.p1.action !== 'ko'
      ? state.p1
      : state.p1.action === 'ko' && state.p2.action !== 'ko'
        ? state.p2
        : null;
  if (victoryWinner && victoryWinner.action !== 'victory') {
    enterWinnerVictoryPose(
      state,
      victoryWinner,
      victoryWinner.id === 'p1' ? state.p2 : state.p1,
    );
  }
  completeRoundEndTransition(state);
  return true;
}

function spawnIntroParticlesForFighter(state: GameState, f: Fighter, p: number) {
  const bx = f.x;
  const dir = f.facing;
  if (f.style === 'fire' && p < 0.78) {
    pushParticle(
      state,
      bx + (fxRandom(state) - 0.5) * 72,
      FLOOR_Y - 8 - fxRandom(state) * 90,
      (fxRandom(state) - 0.5) * 34,
      -85 - fxRandom(state) * 80,
      2.2 + fxRandom(state) * 2.4,
      fxRandom(state) < 0.45 ? '#fde047' : '#ff6a1f',
      0.92,
      0.5 + fxRandom(state) * 0.35,
      0.85,
      -40,
      'ember',
    );
  } else if (f.style === 'earth' && p >= 0.27 && p < 0.62) {
    const side = fxRandom(state) < 0.5 ? -1 : 1;
    pushParticle(
      state,
      bx + side * (16 + fxRandom(state) * 44),
      FLOOR_Y - 4,
      side * (45 + fxRandom(state) * 75),
      -32 - fxRandom(state) * 45,
      2.5 + fxRandom(state) * 2.6,
      fxRandom(state) < 0.5 ? '#d97706' : '#d6c09c',
      0.8,
      0.42 + fxRandom(state) * 0.26,
      0.68,
      170,
      'rock',
    );
  } else if (f.style === 'water' && p < 0.74) {
    const ang = p * Math.PI * 6 + fxRandom(state) * 1.2;
    pushParticle(
      state,
      bx + Math.cos(ang) * 44,
      FLOOR_Y - 14 - fxRandom(state) * 130,
      -Math.sin(ang) * 58,
      -55 - fxRandom(state) * 45,
      2.4 + fxRandom(state) * 2.2,
      fxRandom(state) < 0.5 ? '#22d3ee' : '#cffafe',
      0.88,
      0.52 + fxRandom(state) * 0.28,
      0.8,
      55,
      'droplet',
    );
  } else if (f.style === 'wind' && p < 0.68) {
    pushParticle(
      state,
      bx - dir * (65 + fxRandom(state) * 35),
      FLOOR_Y - 22 - fxRandom(state) * 135,
      dir * (190 + fxRandom(state) * 130),
      (fxRandom(state) - 0.5) * 42,
      3.4 + fxRandom(state) * 2.4,
      fxRandom(state) < 0.5 ? '#34d399' : '#a7f3d0',
      0.88,
      0.42 + fxRandom(state) * 0.24,
      0.66,
      -18,
      'wind',
    );
  } else if (f.style === 'lightning' && (p < 0.36 || (p >= 0.64 && p < 0.86))) {
    pushParticle(
      state,
      bx + (fxRandom(state) - 0.5) * 66,
      p < 0.36 ? FLOOR_Y - fxRandom(state) * 240 : FLOOR_Y - 10 - fxRandom(state) * 42,
      (fxRandom(state) - 0.5) * 140,
      -40 - fxRandom(state) * 90,
      2 + fxRandom(state) * 2.1,
      fxRandom(state) < 0.5 ? '#e9d5ff' : '#a855f7',
      0.95,
      0.24 + fxRandom(state) * 0.2,
      0.44,
      110,
      'spark',
    );
  } else if (f.style === 'ice' && p < 0.72) {
    pushParticle(
      state,
      bx - dir * (12 + fxRandom(state) * 95),
      FLOOR_Y - 4 - fxRandom(state) * 28,
      -dir * (20 + fxRandom(state) * 35),
      -18 - fxRandom(state) * 30,
      2.3 + fxRandom(state) * 2.1,
      fxRandom(state) < 0.5 ? '#e0f2fe' : '#38bdf8',
      0.9,
      0.5 + fxRandom(state) * 0.28,
      0.78,
      -8,
      'droplet',
    );
  } else if (f.style === 'light' && p < 0.84) {
    pushParticle(
      state,
      bx + (fxRandom(state) - 0.5) * 92,
      FLOOR_Y - 24 - fxRandom(state) * 220,
      (fxRandom(state) - 0.5) * 18,
      28 + fxRandom(state) * 35,
      2.1 + fxRandom(state) * 2.2,
      fxRandom(state) < 0.5 ? '#fef9c3' : '#facc15',
      0.82,
      0.6 + fxRandom(state) * 0.32,
      0.92,
      -12,
      'ember',
    );
  } else if (f.style === 'void' && p < 0.72) {
    pushParticle(
      state,
      bx + (fxRandom(state) - 0.5) * 86,
      FLOOR_Y - 230 + (fxRandom(state) - 0.5) * 38 + p * 120,
      (fxRandom(state) - 0.5) * 42,
      -24 + fxRandom(state) * 58,
      2.4 + fxRandom(state) * 2.4,
      fxRandom(state) < 0.5 ? '#e879f9' : '#9333ea',
      0.88,
      0.48 + fxRandom(state) * 0.28,
      0.76,
      -10,
      'ember',
    );
  } else if (f.style === 'wood' && p < 0.76) {
    pushParticle(
      state,
      bx + (fxRandom(state) - 0.5) * 88,
      FLOOR_Y - 12 - fxRandom(state) * 140,
      (fxRandom(state) - 0.5) * 44,
      -42 - fxRandom(state) * 38,
      2.6 + fxRandom(state) * 2.2,
      fxRandom(state) < 0.5 ? '#22c55e' : '#bef264',
      0.9,
      0.54 + fxRandom(state) * 0.28,
      0.82,
      16,
      'ember',
    );
  } else if (f.style === 'metal' && p < 0.74) {
    pushParticle(
      state,
      bx + (fxRandom(state) - 0.5) * 76,
      FLOOR_Y - 30 - fxRandom(state) * 120,
      (fxRandom(state) - 0.5) * 110,
      -60 - fxRandom(state) * 75,
      2 + fxRandom(state) * 2,
      fxRandom(state) < 0.5 ? '#e2e8f0' : '#f43f5e',
      0.94,
      0.28 + fxRandom(state) * 0.2,
      0.48,
      180,
      'spark',
    );
  } else if (f.style === 'magma' && p < 0.78) {
    pushParticle(
      state,
      bx + (fxRandom(state) - 0.5) * 86,
      FLOOR_Y - 6 - fxRandom(state) * 90,
      (fxRandom(state) - 0.5) * 52,
      -78 - fxRandom(state) * 70,
      2.6 + fxRandom(state) * 2.6,
      fxRandom(state) < 0.5 ? '#ef4444' : '#fb923c',
      0.92,
      0.48 + fxRandom(state) * 0.3,
      0.78,
      -22,
      'ember',
    );
  } else if (f.style === 'venom' && p < 0.76) {
    pushParticle(
      state,
      bx + (fxRandom(state) - 0.5) * 82,
      FLOOR_Y - 18 - fxRandom(state) * 135,
      (fxRandom(state) - 0.5) * 38,
      -34 - fxRandom(state) * 44,
      2.4 + fxRandom(state) * 2.1,
      fxRandom(state) < 0.5 ? '#a855f7' : '#bef264',
      0.9,
      0.52 + fxRandom(state) * 0.28,
      0.8,
      -14,
      'ember',
    );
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
    pushParticle(
      state,
      winner.x + (fxRandom(state) - 0.5) * 68,
      FLOOR_Y - 12 - fxRandom(state) * 110,
      (fxRandom(state) - 0.5) * 28,
      -75 - fxRandom(state) * 65,
      2.4 + fxRandom(state) * 2.2,
      fxRandom(state) < 0.5 ? '#ff6a1f' : '#fde047',
      0.9,
      0.75 + fxRandom(state) * 0.4,
      1.15,
      -35,
      'ember',
    );
  } else if (winner.style === 'earth') {
    state.victoryParticleTimer = 0.14;
    const plantX = winner.x + winner.facing * 52;
    if (winner.actionTime >= 0.34 && winner.actionTime < 0.52) {
      pushParticle(
        state,
        plantX,
        FLOOR_Y - 4,
        0,
        0,
        16,
        '#fbbf24',
        0.85,
        0.32,
        0.32,
        0,
        'ring',
      );
    }
    const dir = fxRandom(state) < 0.5 ? -1 : 1;
    pushParticle(
      state,
      plantX + dir * (6 + fxRandom(state) * 14),
      FLOOR_Y - 4,
      dir * (38 + fxRandom(state) * 55),
      -22 - fxRandom(state) * 28,
      2.5 + fxRandom(state) * 2.2,
      fxRandom(state) < 0.5 ? '#f59e0b' : '#fde68a',
      0.82,
      0.55 + fxRandom(state) * 0.25,
      0.8,
      90,
      'rock',
    );
  } else if (winner.style === 'water') {
    state.victoryParticleTimer = 0.085;
    pushParticle(
      state,
      winner.x + (fxRandom(state) - 0.5) * 74,
      FLOOR_Y - 18 - fxRandom(state) * 135,
      (fxRandom(state) - 0.5) * 24,
      -26 - fxRandom(state) * 34,
      2.6 + fxRandom(state) * 2.2,
      fxRandom(state) < 0.5 ? '#06b6d4' : '#a5f3fc',
      0.88,
      0.75 + fxRandom(state) * 0.35,
      1.1,
      32,
      'droplet',
    );
  } else if (winner.style === 'wind') {
    state.victoryParticleTimer = 0.08;
    const ang = state.elapsed * 4.2 + fxRandom(state) * 1.4;
    pushParticle(
      state,
      winner.x + Math.cos(ang) * 42,
      FLOOR_Y - 30 - fxRandom(state) * 88,
      -Math.sin(ang) * 95,
      -28 - fxRandom(state) * 30,
      3.6 + fxRandom(state) * 2.2,
      fxRandom(state) < 0.5 ? '#34d399' : '#a7f3d0',
      0.85,
      0.65 + fxRandom(state) * 0.3,
      0.95,
      -15,
      'wind',
    );
  } else if (winner.style === 'lightning') {
    state.victoryParticleTimer = 0.08;
    pushParticle(
      state,
      winner.x + (fxRandom(state) - 0.5) * 86,
      FLOOR_Y - 115 + (fxRandom(state) - 0.5) * 52,
      (fxRandom(state) - 0.5) * 90,
      (fxRandom(state) - 0.5) * 90,
      2.2 + fxRandom(state) * 1.8,
      fxRandom(state) < 0.5 ? '#a855f7' : '#e9d5ff',
      0.95,
      0.24 + fxRandom(state) * 0.16,
      0.4,
      0,
      'spark',
    );
  } else if (winner.style === 'ice') {
    state.victoryParticleTimer = 0.085;
    pushParticle(
      state,
      winner.x + (fxRandom(state) - 0.5) * 88,
      FLOOR_Y - 175 - fxRandom(state) * 35,
      (fxRandom(state) - 0.5) * 26,
      38 + fxRandom(state) * 38,
      2.4 + fxRandom(state) * 2.2,
      fxRandom(state) < 0.5 ? '#7dd3fc' : '#e0f2fe',
      0.9,
      0.95 + fxRandom(state) * 0.4,
      1.35,
      14,
      'droplet',
    );
  } else if (winner.style === 'light') {
    state.victoryParticleTimer = 0.095;
    pushParticle(
      state,
      winner.x + (fxRandom(state) - 0.5) * 66,
      FLOOR_Y - 24 - fxRandom(state) * 125,
      (fxRandom(state) - 0.5) * 18,
      -42 - fxRandom(state) * 38,
      2.4 + fxRandom(state) * 2,
      fxRandom(state) < 0.5 ? '#facc15' : '#fef08a',
      0.9,
      0.8 + fxRandom(state) * 0.35,
      1.15,
      -20,
      'ember',
    );
  } else if (winner.style === 'wood') {
    state.victoryParticleTimer = 0.085;
    pushParticle(
      state,
      winner.x + (fxRandom(state) - 0.5) * 80,
      FLOOR_Y - 18 - fxRandom(state) * 135,
      (fxRandom(state) - 0.5) * 32,
      -36 - fxRandom(state) * 36,
      2.6 + fxRandom(state) * 2.2,
      fxRandom(state) < 0.5 ? '#22c55e' : '#bef264',
      0.9,
      0.75 + fxRandom(state) * 0.35,
      1.1,
      14,
      'ember',
    );
  } else if (winner.style === 'metal') {
    state.victoryParticleTimer = 0.085;
    pushParticle(
      state,
      winner.x + (fxRandom(state) - 0.5) * 76,
      FLOOR_Y - 40 - fxRandom(state) * 110,
      (fxRandom(state) - 0.5) * 78,
      -55 - fxRandom(state) * 55,
      2.1 + fxRandom(state) * 1.8,
      fxRandom(state) < 0.5 ? '#e2e8f0' : '#f43f5e',
      0.94,
      0.34 + fxRandom(state) * 0.2,
      0.54,
      120,
      'spark',
    );
  } else if (winner.style === 'magma') {
    state.victoryParticleTimer = 0.09;
    pushParticle(
      state,
      winner.x + (fxRandom(state) - 0.5) * 76,
      FLOOR_Y - 12 - fxRandom(state) * 110,
      (fxRandom(state) - 0.5) * 36,
      -72 - fxRandom(state) * 60,
      2.6 + fxRandom(state) * 2.4,
      fxRandom(state) < 0.5 ? '#ef4444' : '#fb923c',
      0.92,
      0.7 + fxRandom(state) * 0.35,
      1.05,
      -26,
      'ember',
    );
  } else if (winner.style === 'venom') {
    state.victoryParticleTimer = 0.085;
    pushParticle(
      state,
      winner.x + (fxRandom(state) - 0.5) * 76,
      FLOOR_Y - 18 - fxRandom(state) * 130,
      (fxRandom(state) - 0.5) * 30,
      -40 - fxRandom(state) * 38,
      2.5 + fxRandom(state) * 2.1,
      fxRandom(state) < 0.5 ? '#a855f7' : '#bef264',
      0.9,
      0.72 + fxRandom(state) * 0.32,
      1.04,
      -16,
      'ember',
    );
  } else {
    state.victoryParticleTimer = 0.085;
    pushParticle(
      state,
      winner.x + (fxRandom(state) - 0.5) * 84,
      FLOOR_Y - 16 - fxRandom(state) * 140,
      (fxRandom(state) - 0.5) * 32,
      -56 - fxRandom(state) * 52,
      2.8 + fxRandom(state) * 2.4,
      fxRandom(state) < 0.5 ? '#c026d3' : '#e879f9',
      0.88,
      0.72 + fxRandom(state) * 0.36,
      1.08,
      -24,
      'ember',
    );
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
  cosmetics?: FighterCosmetics,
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
    prevX: x,
    prevY: FLOOR_Y,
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
    prevAction: 'idle',
    prevActionTime: 0,
    actionDuration: 0,
    attackPhase: 'none',
    hasHitCurrentAttack: false,
    stunTimer: 0,
    blockFlashTimer: 0,
    hitFlashTimer: 0,
    guardPoise: 100,
    maxGuardPoise: 100,
    poiseCrackWarned: false,
    wakeupReversalFlashTimer: 0,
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
    skillCooldowns: [0, 0, 0],
    assistCooldown: 0,
    activeSkillSlot: null,
    activeSkillStepIndex: 0,
    activeSkillStepTime: 0,
    activeSkillStepHit: false,
    activeSkillCounterTriggered: false,
    activeSkillUsingFallback: false,
    activeSkillVisualAction: 'idle',
    activeSkillVisualTime: 0,
    prevActiveSkillVisualTime: 0,
    activeSkillVisualComboStep: 1,
    activeSkillVisualVariant: 'neutral',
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
    burnTimer: 0,
    burnTickTimer: 0,
    crackedGuardTimer: 0,
    crackedGuardHits: 0,
    soakedTimer: 0,
    tailwindTimer: 0,
    galeLiftTimer: 0,
    shockTimer: 0,
    shockHitCount: 0,
    dazzleTimer: 0,
    voidSiphonTimer: 0,
    entangleTimer: 0,
    bleedTimer: 0,
    bleedTickTimer: 0,
    meltdownTimer: 0,
    venomTimer: 0,
    venomTickTimer: 0,
    statusFxTimer: 0,
    voltDashDone: false,
    solarFlareFlashTimer: 0,
    canExtraAirJump: false,
    wasUpHeld: false,
    secondWindUsed,
    secondWindFlashTimer: 0,
    critEyeFlashTimer: 0,
    debuffPotency: 1,
    tailwindPotency: 1,
    shadowReflexTimer: 0,
    shadowReflexTriggeredThisDodge: false,
    dashLockTimer: 0,
    wallBounceArmed: false,
    reactionCooldown: 0,
    buffer: null,
    weaponTrail: [],
    offhandTrail: [],
    kickTrail: [],
    trailStyle: (cosmetics?.trailStyle ?? 'default') as TrailStyleId,
    weaponStyle: sanitizeWeaponVariant(style, cosmetics?.weaponStyle),
    scale: 1,
  };
}

function pickRandomPerks(state?: GameState): [MartialPerkId, MartialPerkId] {
  const pool = [...MARTIAL_PERK_LIST];
  const firstIdx = Math.floor(simRandom(state) * pool.length);
  const first = pool.splice(firstIdx, 1)[0];
  const second = pool[Math.floor(simRandom(state) * pool.length)];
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
    mutator?: MatchMutatorId;
    weatherPreset?: StageWeatherPreset;
    p1Perks?: [MartialPerkId, MartialPerkId];
    p2Perks?: [MartialPerkId, MartialPerkId];
    isBoss?: boolean;
    initialHighestCombo?: number;
    p1Crew?: PlayableElementStyle[];
    p2Crew?: PlayableElementStyle[];
    crewSubMode?: CrewSubMode;
    p1CosmeticsMap?: Partial<Record<PlayableElementStyle, FighterCosmetics>>;
    p2CosmeticsMap?: Partial<Record<PlayableElementStyle, FighterCosmetics>>;
    stageHazardsEnabled?: boolean;
    stageShuffleEnabled?: boolean;
    raidBossId?: RaidBossId;
    raidDifficulty?: RaidDifficulty;
    simRng?: SeededRng;
    vfxPools?: VfxObjectPools;
  },
): GameState {
  const isTraining = mode === 'training';
  const isLocalPvP = mode === 'local_pvp';
  const isAiVsAi = mode === 'ai_vs_ai';
  const isSurvival = mode === 'survival';
  const isRaid = mode === 'eclipse_raid';
  const raidBossId: RaidBossId = options?.raidBossId ?? 'magma_colossus';
  const raidDifficulty: RaidDifficulty = options?.raidDifficulty ?? 'normal';
  const raidSpec = isRaid ? RAID_BOSS_SPECS[raidBossId] : null;
  const raidDiffMeta = isRaid ? RAID_DIFFICULTY_META[raidDifficulty] : null;

  const hasCrew =
    !isRaid &&
    Array.isArray(options?.p1Crew) &&
    options.p1Crew.length === 3 &&
    Array.isArray(options?.p2Crew) &&
    options.p2Crew.length === 3;
  const activeP1Style: ElementStyle = hasCrew ? options!.p1Crew![0] : p1Style;
  const activeP2Style: ElementStyle = isRaid
    ? raidSpec!.baseStyle
    : hasCrew
      ? options!.p2Crew![0]
      : p2Style;
  const crewState: CrewBattleState | null = hasCrew
    ? {
        active: true,
        subMode:
          options?.crewSubMode ??
          (isLocalPvP ? 'local_pvp' : isAiVsAi ? 'ai_vs_ai' : 'versus'),
        p1Team: options!.p1Crew!.map((style) => ({style, defeated: false})),
        p2Team: options!.p2Crew!.map((style) => ({style, defeated: false})),
        p1Index: 0,
        p2Index: 0,
        p1Resonances: computeTeamResonanceIds(options!.p1Crew),
        p2Resonances: computeTeamResonanceIds(options!.p2Crew),
        tagInPendingSide: null,
        tagInTimer: 0,
      }
    : null;
  const arcadeStage = options?.arcadeStage ?? 0;
  const isBossMatch = Boolean(
    isRaid ||
      (options?.isBoss ?? (mode === 'arcade' && arcadeStage === 5 && activeP2Style === 'void')),
  );
  const aiDifficultyLevel: AIDifficultyLevel = isRaid
    ? raidDiffMeta!.aiLevel
    : isSurvival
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
  const aiDifficulty = isRaid
    ? raidDifficulty === 'mythic'
      ? 5
      : raidDifficulty === 'heroic'
        ? 4
        : 2
    : isSurvival
      ? 1
      : (options?.aiDifficulty ?? (isBossMatch ? 5 : 2));
  const roundsToWin = isRaid
    ? 1
    : hasCrew
      ? 3
      : mode === 'arcade'
        ? ROUNDS_TO_WIN
        : isSurvival
          ? 1
          : (options?.roundsToWin ?? ROUNDS_TO_WIN);
  const arena: ArenaStageId = isRaid
    ? (options?.arena ?? raidSpec!.arena)
    : (options?.arena ?? (isBossMatch ? 'void_eclipse' : 'sunset'));
  const mutator: MatchMutatorId =
    mode === 'versus' || mode === 'local_pvp' || mode === 'ai_vs_ai'
      ? sanitizeMatchMutator(options?.mutator)
      : 'standard';
  const weatherPreset: StageWeatherPreset = isBossMatch
    ? sanitizeStageWeather(options?.weatherPreset, 'eclipse')
    : sanitizeStageWeather(options?.weatherPreset, getDefaultWeatherForArena(arena));
  const stageHazardsEnabled = isTraining
    ? Boolean(options?.stageHazardsEnabled ?? false)
    : Boolean(options?.stageHazardsEnabled ?? true);
  const p1Perks = options?.p1Perks ?? DEFAULT_P1_PERKS;
  const p2Perks = options?.p2Perks ?? DEFAULT_P2_PERKS;

  const p2 = createFighter(
    'p2',
    activeP2Style,
    p2Enchantment,
    !isLocalPvP,
    920,
    -1,
    0,
    'fire',
    p2Perks,
    false,
    isBossMatch,
    (
      options?.p2CosmeticsMap as
        | Partial<Record<ElementStyle, FighterCosmetics>>
        | undefined
    )?.[activeP2Style],
  );
  if (mutator === 'titans_scale' && !isRaid) {
    p2.scale = 1.2;
  }
  let raidState: RaidBattleState | null = null;
  if (isRaid && raidSpec && raidDiffMeta) {
    const scaledHp = Math.round(raidSpec.baseHp * raidDiffMeta.hpMult);
    const scaledShield = Math.round(raidSpec.baseShield * raidDiffMeta.shieldMult);
    p2.name = raidSpec.name.toUpperCase();
    p2.maxHp = scaledHp;
    p2.hp = scaledHp;
    p2.displayHp = scaledHp;
    p2.scale = raidSpec.scale;
    raidState = {
      active: true,
      bossId: raidSpec.id,
      difficulty: raidDifficulty,
      phase: 1,
      maxPhases: 3,
      shield: scaledShield,
      maxShield: scaledShield,
      staggerTimer: 0,
      hazardTimer: Math.max(3.2, raidSpec.hazardInterval * 0.75),
      bossScale: raidSpec.scale,
      phaseFlashTimer: 0,
      shatteredOnce: false,
    };
  }
  const p1 = createFighter(
    'p1',
    activeP1Style,
    p1Enchantment,
    isAiVsAi,
    360,
    1,
    0,
    'fire',
    p1Perks,
    false,
    false,
    (
      options?.p1CosmeticsMap as
        | Partial<Record<ElementStyle, FighterCosmetics>>
        | undefined
    )?.[activeP1Style],
  );
  if (mutator === 'titans_scale' && !isRaid) {
    p1.scale = 1.2;
  }
  if (isTraining) {
    p1.energy = p1.maxEnergy;
    p2.energy = p2.maxEnergy;
  }

  const banter =
    !isTraining && !isRaid
      ? getPreFightBanter(activeP1Style, activeP2Style, isBossMatch)
      : {p1Line: '', p2Line: '', isRivalry: false};

  const round1Subtext = isTraining
    ? ''
    : isRaid && raidSpec && raidDiffMeta
      ? `ECLIPSE RAID · ${raidDiffMeta.label.toUpperCase()} · ${raidSpec.title.toUpperCase()}`
      : hasCrew
        ? '3V3 CREW BATTLE · ELIMINATION'
        : isBossMatch
          ? 'FINAL STAGE · THE ECLIPSE SHOGUN'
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
    p1.prevAction = 'intro';
    p1.actionTime = 0;
    p1.prevActionTime = 0;
    p1.actionDuration = INTRO_ENTRANCE_DURATION;
    p2.action = 'intro';
    p2.prevAction = 'intro';
    p2.actionTime = 0;
    p2.prevActionTime = 0;
    p2.actionDuration = INTRO_ENTRANCE_DURATION;
  }

  const simRng = options?.simRng ?? createSeededRng(generateMatchSeed());
  const stageShuffleEnabled =
    options?.stageShuffleEnabled ?? getStageShuffleEnabled();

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
    mutator,
    weatherPreset,
    bossPhase2Awakened: false,
    bossPhase2Timer: 0,
    kuraiWaveCooldown: 0,
    kuraiAmbushCooldown: 2.5,
    kuraiAmbushTimer: 0,
    kuraiAmbushDir: 1,
    banterP1: banter.p1Line,
    banterP2: banter.p2Line,
    victoryQuote: '',
    phase: isTraining ? 'FIGHTING' : 'ROUND_INTRO',
    roundNumber: 1,
    roundTimer: isRaid ? 120 : ROUND_TIME_SECONDS,
    phaseTimer: isTraining ? 0 : INTRO_ENTRANCE_DURATION + ROUND1_POST_INTRO_DURATION,
    elapsed: 0,
    prevElapsed: 0,
    stageElapsed: 0,
    prevStageElapsed: 0,
    hitStopTimer: 0,
    shakeTimer: 0,
    shakeIntensity: 0,
    slowMoTimer: 0,
    slowMoDuration: SLOW_MO_DURATION,
    cameraZoom: hasRound1Intro ? 1.06 : 1,
    prevCameraZoom: hasRound1Intro ? 1.06 : 1,
    cameraTargetZoom: 1,
    cameraFocusX: ARENA_WIDTH * 0.5,
    prevCameraFocusX: ARENA_WIDTH * 0.5,
    cameraFocusY: FLOOR_Y - 120,
    prevCameraFocusY: FLOOR_Y - 120,
    superFreeze: null,
    surgeClash: null,
    koFinisherCam: null,
    stageProps: createStageProps(arena),
    crew: crewState,
    activeAssists: [],
    raid: raidState,
    hazards: [],
    stageHazardsEnabled,
    stageShuffleEnabled,
    simRng,
    stageHazardTimer: 5.5,
    weatherIntensity: 0,
    windGustVx: 0,
    windGustTimer: 0,
    windGustCooldown: 6.5,
    bountyTracker: createEmptyBountyTracker(),
    lastP1HitEvent: null,
    p1HitEventSeq: 0,
    lastFrameAdvantage: null,
    frameAdvantageSeq: 0,
    p1CosmeticsMap: options?.p1CosmeticsMap,
    p2CosmeticsMap: options?.p2CosmeticsMap,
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
      showHitAdvantage: false,
      autoRefill: true,
      showWakeupReversalArc: false,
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
    floorMarks: [],
    particles: [],
    afterimages: [],
    floatingTexts: [],
    nextEntityId: 1,
    vfxPools: options?.vfxPools ?? createVfxObjectPools(),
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
  const p1Cos: FighterCosmetics = {
    trailStyle: state.p1.trailStyle,
    weaponStyle: state.p1.weaponStyle,
  };
  const p2Cos: FighterCosmetics = {
    trailStyle: state.p2.trailStyle,
    weaponStyle: state.p2.weaponStyle,
  };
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
    false,
    p1Cos,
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
    p2Cos,
  );
  if (state.mutator === 'titans_scale' && !state.raid?.active) {
    state.p1.scale = 1.2;
    state.p2.scale = 1.2;
  }
  state.bossPhase2Timer = 0;
  state.kuraiAmbushTimer = 0;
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
  resetGlobalTransientMatchState(state);
  state.stageHazardTimer = 5.5;
  state.bountyTracker.p1TookGuardChipThisRound = false;
  state.stageProps = createStageProps(state.arena);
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
  state.hitStopTimer = 0;
  state.shakeTimer = 0;
  state.shakeIntensity = 0;
  state.slowMoTimer = 0;
  state.slowMoDuration = SLOW_MO_DURATION;
  state.cameraZoom = 1;
  state.prevCameraZoom = 1;
  state.cameraTargetZoom = 1;
  state.cameraFocusX = ARENA_WIDTH * 0.5;
  state.prevCameraFocusX = ARENA_WIDTH * 0.5;
  state.cameraFocusY = FLOOR_Y - 120;
  state.prevCameraFocusY = FLOOR_Y - 120;
  state.winnerId = null;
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

const SURVIVAL_ENCHANTMENTS: WeaponEnchantment[] = [...WEAPON_ENCHANTMENT_LIST];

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

  const candidates = PLAYABLE_STYLES.filter((s) => s !== state.p2.style);
  const nextStyle: PlayableElementStyle =
    candidates[Math.floor(simRandom(state) * candidates.length)] ??
    PLAYABLE_STYLES[0];
  const nextEnchantment =
    SURVIVAL_ENCHANTMENTS[
      Math.floor(simRandom(state) * SURVIVAL_ENCHANTMENTS.length)
    ];

  const tier = Math.floor(state.survivalStreak / 3);
  state.aiDifficulty = Math.min(5, 1 + tier);
  state.aiDifficultyLevel =
    tier === 0 ? 'novice' : tier <= 2 ? 'master' : 'grandmaster';

  const p1SurvCos: FighterCosmetics = {
    trailStyle: p1.trailStyle,
    weaponStyle: p1.weaponStyle,
  };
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
    false,
    p1SurvCos,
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
    pickRandomPerks(state),
    false,
    false,
    state.p2CosmeticsMap?.[nextStyle],
  );
  state.ai = createInitialAIState();
  state.ai1 = createInitialAIState();
  state.ai1InputLog = createEmptyAIInputSnapshot();
  state.ai2InputLog = createEmptyAIInputSnapshot();
  resetGlobalTransientMatchState(state);
  if (state.stageShuffleEnabled) {
    const weatherCycle: StageWeatherPreset[] = ['dawn', 'sunset', 'night', 'eclipse'];
    const curWIdx = weatherCycle.indexOf(state.weatherPreset);
    state.weatherPreset = weatherCycle[(curWIdx + 1) % weatherCycle.length];
    const arenaOrder: ArenaStageId[] = ['sunset', 'bamboo', 'forge', 'pagoda', 'void_eclipse'];
    const curAIdx = arenaOrder.indexOf(state.arena);
    state.arena = arenaOrder[(curAIdx + 1) % arenaOrder.length];
  }
  state.stageHazardTimer = 5.5;
  state.bountyTracker.p1TookGuardChipThisRound = false;
  state.stageProps = createStageProps(state.arena);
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
  state.hitStopTimer = 0;
  state.shakeTimer = 0;
  state.shakeIntensity = 0;
  state.slowMoTimer = 0;
  state.slowMoDuration = SLOW_MO_DURATION;
  state.cameraZoom = 1;
  state.prevCameraZoom = 1;
  state.cameraTargetZoom = 1;
  state.cameraFocusX = ARENA_WIDTH * 0.5;
  state.prevCameraFocusX = ARENA_WIDTH * 0.5;
  state.cameraFocusY = FLOOR_Y - 120;
  state.prevCameraFocusY = FLOOR_Y - 120;
  state.winnerId = null;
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
    return {x: f.x - 28, y: f.y - 112, w: 56, h: 112};
  }
  if (f.action === 'kick_handstand_sweep') {
    return {x: f.x - 34, y: f.y - 64, w: 68, h: 64};
  }
  if (f.action === 'kick_back_heel') {
    return {x: f.x - 28, y: f.y - 112, w: 56, h: 112};
  }
  if (
    f.action === 'crouch' ||
    f.action === 'dodge' ||
    f.action === 'kick_sweep' ||
    ((f.action === 'attack_light' || f.action === 'attack_heavy') &&
      f.attackVariant === 'down')
  ) {
    return {x: f.x - 30, y: f.y - 92, w: 60, h: 92};
  }
  if (!f.grounded) {
    return {x: f.x - 27, y: f.y - 134, w: 54, h: 124};
  }
  return {x: f.x - 28, y: f.y - 148, w: 56, h: 148};
}

// Head Hurtbox (tracks silhouette's head accurately during standing, crouch, jump, and dashes)
export function getHeadHurtbox(
  f: Fighter,
  elapsed = 0,
  isBareKnuckle = false,
): Rect {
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
    f.disarmTimer > 0 || isBareKnuckle,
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

export function getActiveHitbox(f: Fighter, isBareKnuckle = false): Rect | null {
  if (f.attackPhase !== 'active') return null;
  const isDisarmed = f.disarmTimer > 0 || isBareKnuckle;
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

  if (f.action === 'surge' && (f.style === 'metal' || f.style === 'venom')) {
    return {
      x: f.x - 68,
      y: f.y - 140,
      w: 136,
      h: 128,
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
  return sw.kind === 'tidal_whip' ||
    sw.kind === 'throw_projectile' ||
    sw.kind === 'thorn_leaf' ||
    sw.kind === 'blade_slash' ||
    sw.kind === 'cinder_axe' ||
    sw.kind === 'venom_wave' ||
    sw.kind === 'astral_crescent'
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
    const angle = fxRandom(state) * Math.PI * 2;
    const spd = speed * (0.35 + fxRandom(state) * 0.75);
    pushParticle(
      state,
      x,
      y,
      Math.cos(angle) * spd,
      Math.sin(angle) * spd - 60,
      kind === 'rock'
        ? 5 + fxRandom(state) * 6
        : kind === 'droplet'
          ? 3 + fxRandom(state) * 3.5
          : 2 + fxRandom(state) * 2.5,
      color,
      1,
      0.25 + fxRandom(state) * 0.25,
      0.5,
      kind === 'rock' ? 1400 : kind === 'droplet' ? 920 : 520,
      kind,
    );
  }
}

function spawnFloatingText(
  state: GameState,
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 1,
  lane: 2 | 3 = 3,
) {
  const pools = getStatePools(state);
  if (state.floatingTexts.length >= 18) {
    const recycled = state.floatingTexts.shift();
    if (recycled) releaseFloatingText(pools, recycled);
  }
  let outX = x;
  let outY = y;
  let vx = 0;
  const vy = lane === 2 ? -28 : -74;

  if (lane === 3) {
    // Keep combat popups cleanly above nearby fighter overhead tags (Lane 1)
    const p1TagFloor = state.p1.y - 252 * (state.p1.scale ?? 1);
    const p2TagFloor = state.p2.y - 252 * (state.p2.scale ?? 1);
    if (Math.abs(outX - state.p1.x) < 76 && outY > p1TagFloor) {
      outY = p1TagFloor;
    }
    if (Math.abs(outX - state.p2.x) < 76 && outY > p2TagFloor) {
      outY = p2TagFloor;
    }

    // Stagger vertically & subtly fan horizontally if colliding with active popups
    let collisionCount = 0;
    for (let pass = 0; pass < 6; pass++) {
      let overlaps = false;
      for (let i = 0; i < state.floatingTexts.length; i++) {
        const other = state.floatingTexts[i];
        if (
          Math.abs(other.x - outX) < 92 &&
          Math.abs(other.y - outY) < 26
        ) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) break;
      collisionCount += 1;
      outY -= 26;
    }
    if (collisionCount > 0) {
      const side = collisionCount % 2 === 1 ? -1 : 1;
      outX += side * 14;
      vx = side * (46 + Math.min(3, collisionCount) * 12);
    }
  } else {
    // Lane 2 (active skill names): keep clear of any existing Lane 2 label near x
    for (let i = 0; i < state.floatingTexts.length; i++) {
      const other = state.floatingTexts[i];
      if (
        other.lane === 2 &&
        Math.abs(other.x - outX) < 110 &&
        Math.abs(other.y - outY) < 24
      ) {
        outY -= 24;
      }
    }
  }

  outY = Math.max(84, outY);

  state.floatingTexts.push(
    acquireFloatingText(
      pools,
      state.nextEntityId++,
      outX,
      outY,
      vy,
      text,
      color,
      scale,
      0.78,
      0.78,
      vx,
      lane,
    ),
  );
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

function resolveDodgeDirection(f: Fighter, input: InputState): -1 | 1 {
  if (input.left && !input.right) return -1;
  if (input.right && !input.left) return 1;
  return (-f.facing as -1 | 1);
}

function triggerEntangleThornRecoil(state: GameState, f: Fighter) {
  if (f.entangleTimer <= 0 || state.phase !== 'FIGHTING' || f.action === 'ko') {
    return;
  }
  const thornDmg = Math.round(
    ELEMENTAL_STATUS_DURATIONS.entangleRecoilDamage * (f.debuffPotency || 1),
  );
  if (f.hp > 1) {
    f.hp = Math.max(1, f.hp - thornDmg);
  }
  spawnSparks(state, f.x, FLOOR_Y - 22, '#4ade80', 7, 210, 'ember');
  spawnFloatingText(
    state,
    f.x,
    f.y - 160,
    `THORN -${thornDmg}`,
    '#4ade80',
    0.78,
  );
}

function startDash(
  state: GameState,
  f: Fighter,
  dir: -1 | 1,
  speedMult = 1,
) {
  if (f.dashLockTimer > 0) return;
  f.action = 'dash';
  f.actionTime = 0;
  f.actionDuration = DASH_DURATION;
  f.attackPhase = 'none';
  f.dodgeDir = dir;
  const tailwindDashMult =
    f.tailwindTimer > 0
      ? 1 + ELEMENTAL_STATUS_DURATIONS.tailwindSpeedBonus * (f.tailwindPotency || 1)
      : 1;
  const chillDashMult =
    f.chillTimer > 0
      ? Math.max(0.35, 1 - ELEMENTAL_STATUS_DURATIONS.chillSlowPenalty * (f.debuffPotency || 1))
      : 1;
  const entangleDashMult =
    f.entangleTimer > 0
      ? Math.max(0.25, 1 - ELEMENTAL_STATUS_DURATIONS.entangleDashSlow * (f.debuffPotency || 1))
      : 1;
  const reflexDashMult = f.shadowReflexTimer > 0 ? 1.15 : 1;
  f.vx =
    dir *
    DASH_SPEED *
    speedMult *
    tailwindDashMult *
    chillDashMult *
    entangleDashMult *
    reflexDashMult;
  f.invulnTimer = 0;
  f.dodgeAfterimagesLeft = 0;
  f.dodgeAfterimageTimer = 0;
  f.comboStep = 1;
  f.comboLinkTimer = 0;
  f.comboQueued = false;
  f.buffer = null;
  triggerEntangleThornRecoil(state, f);
  sound.playDash();
  spawnSparks(state, f.x, FLOOR_Y - 6, '#d6cfc4', 5, 165, 'dust');
}

function startDodge(f: Fighter, dir: -1 | 1, speedMult = 1) {
  f.action = 'dodge';
  f.actionTime = 0;
  f.actionDuration = DODGE_DURATION;
  f.attackPhase = 'none';
  f.dodgeDir = dir;
  f.shadowReflexTriggeredThisDodge = false;
  const tailwindDashMult =
    f.tailwindTimer > 0
      ? 1 + ELEMENTAL_STATUS_DURATIONS.tailwindSpeedBonus * (f.tailwindPotency || 1)
      : 1;
  const chillDashMult =
    f.chillTimer > 0
      ? Math.max(0.35, 1 - ELEMENTAL_STATUS_DURATIONS.chillSlowPenalty * (f.debuffPotency || 1))
      : 1;
  const reflexDodgeMult = f.shadowReflexTimer > 0 ? 1.15 : 1;
  f.vx = dir * DODGE_SPEED * speedMult * tailwindDashMult * chillDashMult * reflexDodgeMult;
  f.invulnTimer = DODGE_INVULN_DURATION;
  f.dodgeCooldown = f.perks.includes('acrobat')
    ? DODGE_COOLDOWN * 0.65
    : DODGE_COOLDOWN;
  f.dodgeAfterimagesLeft = 5;
  f.dodgeAfterimageTimer = 0;
  f.comboStep = 1;
  f.comboLinkTimer = 0;
  f.comboQueued = false;
  f.buffer = null;
  sound.playDodge();
}

function tryTriggerShadowReflex(state: GameState, defender: Fighter) {
  if (
    defender.action !== 'dodge' ||
    defender.invulnTimer <= 0 ||
    defender.shadowReflexTriggeredThisDodge ||
    !defender.perks.includes('shadow_reflex')
  ) {
    return;
  }
  defender.shadowReflexTriggeredThisDodge = true;
  const prevCds: [number, number, number] = [
    defender.skillCooldowns[0],
    defender.skillCooldowns[1],
    defender.skillCooldowns[2],
  ];
  defender.skillCooldowns[0] = Math.max(0, defender.skillCooldowns[0] - 1.5);
  defender.skillCooldowns[1] = Math.max(0, defender.skillCooldowns[1] - 1.5);
  defender.skillCooldowns[2] = Math.max(0, defender.skillCooldowns[2] - 1.5);
  defender.shadowReflexTimer = 1.5;

  if (
    state.phase === 'FIGHTING' &&
    state.mode !== 'ai_vs_ai' &&
    (state.mode === 'local_pvp' || defender.id === 'p1')
  ) {
    sound.playShadowReflex();
    if (prevCds[0] > 0 && defender.skillCooldowns[0] === 0) {
      sound.playSkillReady(1, defender.style);
    } else if (prevCds[1] > 0 && defender.skillCooldowns[1] === 0) {
      sound.playSkillReady(2, defender.style);
    } else if (prevCds[2] > 0 && defender.skillCooldowns[2] === 0) {
      sound.playSkillReady(3, defender.style);
    }
  }
  pushParticle(state, defender.x, defender.y - 92, 0, 0, 38, '#c084fc', 0.92, 0.28, 0.28, 0, 'ring');
  spawnSparks(state, defender.x, defender.y - 92, '#e9d5ff', 10, 320, 'spark');
  spawnFloatingText(state, defender.x, defender.y - 208, 'REFLEX -1.5S', '#c084fc', 0.96, 3);
}

function getActiveSkillSteps(f: Fighter): SignatureComboStep[] {
  if (!f.activeSkillSlot) return [];
  const spec = FIGHTER_COMBO_SKILLS[f.style][f.activeSkillSlot];
  if (f.activeSkillUsingFallback && spec.fallbackSteps) {
    return spec.fallbackSteps;
  }
  return spec.steps;
}

function enterSignatureSkillStep(
  state: GameState,
  f: Fighter,
  opponent: Fighter,
  step: SignatureComboStep,
) {
  const fSpec = FIGHTER_SPECS[f.style];
  f.activeSkillStepTime = 0;
  f.activeSkillStepHit = false;
  f.activeSkillVisualAction = step.visualAction;
  f.activeSkillVisualTime = 0;
  f.activeSkillVisualComboStep = step.comboStep;
  f.activeSkillVisualVariant = step.attackVariant;
  f.attackPhase = 'windup';
  f.dynamicCancelSmearTimer = Math.max(f.dynamicCancelSmearTimer, 0.24);

  // Built-in smooth auto-facing & teleport tracking
  if (step.teleportBehind) {
    pushAfterimage(
      state,
      f.x,
      f.y,
      f.facing,
      f.style,
      f.activeSkillVisualAction,
      0.08,
      step.comboStep,
      0.78,
      step.attackVariant,
    );
    spawnSparks(
      state,
      f.x,
      f.y - 88,
      fSpec.accentSecondary,
      14,
      340,
      f.style === 'wind' ? 'wind' : 'ember',
    );
    const side: 1 | -1 = opponent.x >= f.x ? 1 : -1;
    let targetX = opponent.x + side * 86;
    if (targetX > STAGE_RIGHT - 32 || targetX < STAGE_LEFT + 32) {
      targetX = opponent.x - side * 86;
    }
    f.x = Math.max(STAGE_LEFT + 28, Math.min(STAGE_RIGHT - 28, targetX));
    f.invulnTimer = Math.max(f.invulnTimer, 0.14);
    spawnSparks(
      state,
      f.x,
      f.y - 88,
      fSpec.accentPrimary,
      14,
      360,
      f.style === 'wind' ? 'wind' : 'ember',
    );
  }

  f.facing = opponent.x >= f.x ? 1 : -1;

  // Smart forward tracking: boost lunge slightly if foe is within generous mid-range
  const dist = Math.abs(opponent.x - f.x);
  const trackBoost =
    dist > 95 && dist < 340 ? Math.min(1.42, 1 + (dist - 95) / 520) : 1;
  f.vx = f.facing * step.lungeVx * trackBoost;

  if (step.jumpVy !== undefined) {
    if (step.jumpVy < 0) {
      f.grounded = false;
      f.y = Math.min(f.y, FLOOR_Y - 10);
      f.vy = step.jumpVy;
    } else if (!f.grounded) {
      f.vy = Math.max(f.vy, step.jumpVy);
    }
  }

  if (step.isArmor) {
    f.stoneArmorTimer = Math.max(f.stoneArmorTimer, step.duration + 0.06);
  }

  if (step.spawnAfterimage) {
    pushAfterimage(
      state,
      f.x,
      f.y,
      f.facing,
      f.style,
      step.visualAction,
      0.06,
      step.comboStep,
      0.68,
      step.attackVariant,
    );
  }

  // Step whoosh / elemental sound
  if (step.sfx === 'kick') {
    sound.playKickWhoosh(step.isLow ? 'sweep' : step.jumpVy && step.jumpVy < 0 ? 'jump' : 'stand');
  } else if (step.sfx === 'dash') {
    sound.playDodge();
    sound.playSwing(f.style, false, step.comboStep, f.weaponStyle);
  } else if (step.sfx === 'heavy' || step.sfx === 'burst') {
    sound.playSwing(f.style, true, step.comboStep, f.weaponStyle);
  } else {
    sound.playSwing(f.style, false, step.comboStep, f.weaponStyle);
  }
}

function spawnSkillShockwave(
  state: GameState,
  f: Fighter,
  kind: ShockwaveKind,
) {
  const dir = f.facing;
  if (kind === 'seismic') {
    pushShockwave(state, 'seismic', f.id, f.style, f.x + dir * 64, f.x + dir * 64, FLOOR_Y - 46, dir * 560, 90, 82, 7, 260, 0.25, 0.62, 0.62);
  } else if (kind === 'tidal_whip') {
    pushShockwave(state, 'tidal_whip', f.id, f.style, f.x + dir * 70, f.x + dir * 70, FLOOR_Y - 96, dir * 690, 112, 92, 7, 240, 0.22, 0.48, 0.48);
  } else if (kind === 'lightning_pillar') {
    pushShockwave(state, 'lightning_pillar', f.id, f.style, f.x + dir * 135, f.x + dir * 135, FLOOR_Y - 140, 0, 92, 280, 6, 220, 0.35, 0.34, 0.34);
  } else if (kind === 'ice_wave') {
    pushShockwave(state, 'ice_wave', f.id, f.style, f.x + dir * 64, f.x + dir * 64, FLOOR_Y - 64, dir * 600, 96, 98, 6, 230, 0.24, 0.52, 0.52);
  } else if (kind === 'void_rift') {
    pushShockwave(state, 'void_rift', f.id, f.style, f.x + dir * 72, f.x + dir * 72, FLOOR_Y - 94, dir * 640, 102, 120, 7, 290, 0.26, 0.52, 0.52);
  } else if (kind === 'thorn_leaf') {
    pushShockwave(state, 'thorn_leaf', f.id, f.style, f.x + dir * 56, f.x + dir * 56, FLOOR_Y - 96, dir * 680, 72, 60, 5, 185, 0.18, 0.48, 0.48);
  } else if (kind === 'blade_slash') {
    pushShockwave(state, 'blade_slash', f.id, f.style, f.x + dir * 62, f.x + dir * 62, FLOOR_Y - 90, dir * 740, 98, 82, 6, 220, 0.22, 0.44, 0.44);
  } else if (kind === 'cinder_axe') {
    pushShockwave(state, 'cinder_axe', f.id, f.style, f.x + dir * 56, f.x + dir * 56, FLOOR_Y - 94, dir * 680, 68, 68, 7, 210, 0.24, 1.25, 1.25, 1, undefined, true, false, 390);
  } else if (kind === 'venom_wave') {
    pushShockwave(state, 'venom_wave', f.id, f.style, f.x + dir * 58, f.x + dir * 58, FLOOR_Y - 94, dir * 660, 84, 76, 5, 195, 0.2, 0.5, 0.5);
  }
}

function startSignatureComboSkill(
  state: GameState,
  f: Fighter,
  opponent: Fighter,
  slot: SkillSlot,
) {
  const skill = FIGHTER_COMBO_SKILLS[f.style][slot];
  const cdIndex = slot - 1;
  f.facing = opponent.x >= f.x ? 1 : -1;
  f.comboStep = 1;
  f.comboLinkTimer = 0;
  f.comboQueued = false;
  f.kickComboQueued = false;
  f.lastMoveHitConnected = false;
  f.buffer = null;
  f.hasHitCurrentAttack = false;
  f.airHeavyDiving = false;
  const resMods = getFighterResonanceMods(state, f.id);
  f.skillCooldowns[cdIndex] =
    state.mode === 'training' && state.training.instantSkillCooldown
      ? 0
      : Number((SKILL_SLOT_COOLDOWNS[slot] * resMods.skillCdMult).toFixed(2));

  f.action = 'skill';
  f.actionTime = 0;
  f.activeSkillSlot = slot;
  f.activeSkillCounterTriggered = false;
  f.activeSkillUsingFallback = false;
  f.activeSkillStepTime = 0;
  f.activeSkillStepHit = false;

  sound.playSignatureSkill(f.style);
  sound.playKiai(f.style, 'skill');

  // Subtle elemental launch ring & skill callout
  state.particles.push({
    x: f.x,
    y: f.y - 88,
    vx: 0,
    vy: 0,
    size: 32,
    color: skill.accent,
    alpha: 0.9,
    life: 0.24,
    maxLife: 0.24,
    gravity: 0,
    kind: 'ring',
  });
  spawnFloatingText(
    state,
    f.x,
    f.y - 252 * (f.scale ?? 1),
    skill.shortLabel.toUpperCase(),
    skill.accent,
    0.88,
    2,
  );
  impulseNearbyLanterns(state, f.x, 1.5, 240);

  if (skill.isCounterSkill && skill.counterDuration) {
    f.activeSkillStepIndex = -1;
    f.activeSkillVisualAction = 'skill';
    f.activeSkillVisualTime = 0;
    f.activeSkillVisualComboStep = 1;
    f.activeSkillVisualVariant = 'neutral';
    f.actionDuration = skill.counterDuration;
    f.attackPhase = 'windup';
    f.vx = 0;
    if (skill.counterKind === 'fire') {
      f.counterStanceTimer = skill.counterDuration;
      spawnSparks(state, f.x, f.y - 92, '#ffb830', 12, 260, 'ember');
    } else {
      f.glacialMirrorTimer = skill.counterDuration;
      spawnSparks(state, f.x, f.y - 92, '#bae6fd', 12, 240, 'droplet');
    }
    return;
  }

  f.activeSkillStepIndex = 0;
  f.actionDuration = skill.steps.reduce((acc, s) => acc + s.duration, 0);
  if (skill.steps.length > 0) {
    enterSignatureSkillStep(state, f, opponent, skill.steps[0]);
  }
}

function getEffectiveTimings(
  f: Fighter,
  base: {windup: number; active: number; recovery: number},
  state?: GameState,
  actionKind?: 'light' | 'kick' | 'other',
) {
  let windup = base.windup;
  let active = base.active;
  let recovery = base.recovery;

  if (f.isBoss) {
    if (f.voidStance === 'fire') windup *= 0.86;
    if (f.voidStance === 'wind') recovery *= 0.62;
  }
  if (state?.raid?.active && f.id === 'p2' && state.bossPhase2Awakened) {
    windup *= 0.82;
    active *= 0.9;
    recovery *= 0.78;
  }
  if (
    state?.mutator === 'bare_knuckle' &&
    (actionKind === 'light' || actionKind === 'kick')
  ) {
    const scale = 1 / 1.2;
    windup *= scale;
    active *= scale;
    recovery *= scale;
  }

  return {windup, active, recovery};
}

function resolveAttackVariant(
  f: Fighter,
  input: InputState,
  kind: 'light' | 'heavy',
): AttackVariant {
  if (!f.grounded) return kind === 'light' ? 'air' : 'neutral';
  // Simplified effortless normals: only Down + Heavy triggers a clean low sweep
  if (kind === 'heavy' && input.down) return 'down';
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
    if (
      dist <= GRAPPLE_SPECS.range &&
      opponent.grounded &&
      opponent.action === 'dodge' &&
      opponent.invulnTimer > 0
    ) {
      tryTriggerShadowReflex(state, opponent);
    }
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
  sound.playKiai(f.style, 'throw');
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

  const isDisarmed = f.disarmTimer > 0 || state?.mutator === 'bare_knuckle';
  const downHeld = input?.down ?? false;

  const variant: AttackVariant =
    kind === 'light' || kind === 'heavy'
      ? input
        ? resolveAttackVariant(f, input, kind)
        : 'neutral'
      : 'neutral';

  if (kind === 'light') {
    f.attackVariant = variant;
    f.comboStep = variant === 'neutral' ? comboStep : 1;
    const atk = getEffectiveTimings(
      f,
      getLightAttackSpec(f.style, f.comboStep, isDisarmed, variant),
      state,
      'light',
    );
    f.action = 'attack_light';
    f.actionDuration = atk.windup + atk.active + atk.recovery;
    if (f.grounded) {
      const stepBoost = f.comboStep === 3 ? 130 : f.comboStep === 2 ? 85 : 55;
      f.vx = f.facing * (f.style === 'wind' || isDisarmed ? stepBoost + 35 : stepBoost);
    }
    if (isDisarmed) {
      sound.playPunchWhoosh(false, f.comboStep);
    } else {
      sound.playSwing(f.style, false, f.comboStep, f.weaponStyle);
    }
  } else if (kind === 'heavy') {
    f.attackVariant = variant;
    f.comboStep = 1;
    const atk = getEffectiveTimings(
      f,
      getHeavyAttackSpec(f.style, isDisarmed, variant),
      state,
      'other',
    );
    f.action = 'attack_heavy';
    f.actionDuration = atk.windup + atk.active + atk.recovery;
    if (variant === 'air') {
      f.airHeavyDiving = true;
      f.vx = f.facing * (f.style === 'wind' ? 250 : 190);
      f.vy = Math.max(f.vy, 760);
    } else if (f.grounded) {
      if (variant === 'down') {
        f.vx = f.facing * 50;
      } else {
        f.vx = f.facing * (isDisarmed ? 160 : f.style === 'wind' ? 430 : 80);
      }
    }
    if (isDisarmed) {
      sound.playPunchWhoosh(true, 1);
    } else {
      sound.playSwing(f.style, true, 1, f.weaponStyle);
    }
    sound.playKiai(f.style, 'heavy');
  } else if (kind === 'kick') {
    // Streamlined core kicks: single fast kick, Down + KICK low sweep, Air KICK
    f.attackVariant = 'neutral';
    const kickVariant: KickVariant = !f.grounded
      ? 'kick_jump'
      : downHeld
        ? 'kick_sweep'
        : 'kick_stand';
    f.comboStep = 1;
    const atk = getEffectiveTimings(
      f,
      getKickAttackSpec(kickVariant, 1),
      state,
      'kick',
    );
    f.action = kickVariant;
    f.actionDuration = atk.windup + atk.active + atk.recovery;

    if (kickVariant === 'kick_jump') {
      f.vx = f.facing * Math.max(Math.abs(f.vx), spec.walkSpeed * 1.15);
      if (f.vy > 180) f.vy = 140;
      sound.playKickWhoosh('jump');
    } else if (kickVariant === 'kick_sweep') {
      f.vx = f.facing * 200;
      sound.playKickWhoosh('sweep');
    } else {
      f.vx = f.facing * 95;
      sound.playKickWhoosh('stand');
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
    sound.playKiai(f.style, 'throw');
  } else {
    f.attackVariant = 'neutral';
    f.comboStep = 1;
    f.activeSkillStepIndex = 0;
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
    } else if (f.style === 'metal' || f.style === 'venom') {
      f.invulnTimer = Math.max(f.invulnTimer, spec.surge.windup + spec.surge.active);
      f.surgeDashStartX = f.x;
    } else {
      f.invulnTimer = Math.max(f.invulnTimer, spec.surge.windup);
    }
    sound.playSurge(f.style);
  }
}

function createInitialFreezeParticles(
  state: GameState,
  style: ElementStyle,
  x: number,
  y: number,
): Particle[] {
  const particles: Particle[] = [];
  const pools = getStatePools(state);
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
    const radius = 140 + fxRandom(state) * 90;
    const px = x + Math.cos(angle) * radius;
    const py = y - 92 + Math.sin(angle) * radius * 0.65;
    particles.push(
      acquireParticle(
        pools,
        px,
        py,
        -Math.cos(angle) * (180 + fxRandom(state) * 140),
        -Math.sin(angle) * (120 + fxRandom(state) * 100),
        kind === 'rock' ? 5 + fxRandom(state) * 5 : 2.5 + fxRandom(state) * 2.5,
        i % 2 === 0 ? spec.accentSecondary : spec.accentPrimary,
        0.95,
        0.4 + fxRandom(state) * 0.35,
        0.75,
        0,
        kind,
      ),
    );
  }
  return particles;
}

function spawnFreezeAuraParticle(state: GameState, sf: SuperFreezeState, actor: Fighter) {
  const spec = FIGHTER_SPECS[actor.style];
  if (actor.style === 'earth') {
    pushFreezeParticle(
      state,
      sf,
      actor.x + (fxRandom(state) - 0.5) * 140,
      FLOOR_Y - 2,
      (fxRandom(state) - 0.5) * 28,
      -95 - fxRandom(state) * 110,
      5 + fxRandom(state) * 6,
      fxRandom(state) < 0.45 ? spec.accentSecondary : spec.accentPrimary,
      0.95,
      0.55 + fxRandom(state) * 0.3,
      0.85,
      -35,
      'rock',
    );
  } else if (actor.style === 'water' || actor.style === 'ice') {
    const angle = sf.elapsed * 9 + fxRandom(state) * Math.PI * 2;
    const dist = 48 + fxRandom(state) * 34;
    pushFreezeParticle(
      state,
      sf,
      actor.x + Math.cos(angle) * dist,
      actor.y - 88 + Math.sin(angle) * dist * 0.42,
      -Math.sin(angle) * 180,
      Math.cos(angle) * 70 - 30,
      3 + fxRandom(state) * 2.8,
      actor.style === 'ice'
        ? fxRandom(state) < 0.5
          ? '#e0f2fe'
          : '#38bdf8'
        : fxRandom(state) < 0.5
          ? '#cffafe'
          : '#06b6d4',
      0.95,
      0.3 + fxRandom(state) * 0.25,
      0.55,
      0,
      'droplet',
    );
  } else if (actor.style === 'wind') {
    const angle = sf.elapsed * 12 + fxRandom(state) * Math.PI * 2;
    const dist = 54 + fxRandom(state) * 36;
    pushFreezeParticle(
      state,
      sf,
      actor.x + Math.cos(angle) * dist,
      actor.y - 86 + Math.sin(angle) * 32,
      -Math.sin(angle) * 240,
      -45 + Math.cos(angle) * 60,
      2.2,
      fxRandom(state) < 0.5 ? '#ecfdf5' : '#34d399',
      0.92,
      0.25 + fxRandom(state) * 0.2,
      0.45,
      0,
      'wind',
    );
  } else if (actor.style === 'lightning') {
    pushFreezeParticle(
      state,
      sf,
      actor.x + (fxRandom(state) - 0.5) * 110,
      actor.y - 20 - fxRandom(state) * 140,
      (fxRandom(state) - 0.5) * 140,
      -140 - fxRandom(state) * 140,
      2.4 + fxRandom(state) * 2.2,
      fxRandom(state) < 0.5 ? '#e9d5ff' : '#818cf8',
      0.96,
      0.25 + fxRandom(state) * 0.22,
      0.47,
      0,
      'spark',
    );
  } else {
    pushFreezeParticle(
      state,
      sf,
      actor.x + (fxRandom(state) - 0.5) * 90,
      actor.y - 16 - fxRandom(state) * 110,
      (fxRandom(state) - 0.5) * 65,
      -130 - fxRandom(state) * 120,
      2.4 + fxRandom(state) * 2.6,
      fxRandom(state) < 0.45 ? spec.accentSecondary : spec.accentPrimary,
      0.96,
      0.35 + fxRandom(state) * 0.3,
      0.65,
      -60,
      'ember',
    );
  }
}

function startSuperFreezeForActor(
  state: GameState,
  actorId: 'p1' | 'p2',
  queuedActorIds: Array<'p1' | 'p2'>,
  unleashActorIds: Array<'p1' | 'p2'>,
) {
  const actor = actorId === 'p1' ? state.p1 : state.p2;
  if (state.superFreeze) {
    clearPooledList(state.superFreeze.particles, getStatePools(state).particles, 180);
  }
  state.superFreeze = {
    actorId,
    style: actor.style,
    elapsed: 0,
    prevElapsed: 0,
    duration: SUPER_FREEZE_DURATION,
    queuedActorIds,
    unleashActorIds,
    particles: createInitialFreezeParticles(state, actor.style, actor.x, actor.y),
  };
  state.cameraTargetZoom = 1.18;
  state.cameraFocusX = actor.x;
  state.cameraFocusY = actor.y - 96;
  sound.playSuperFreeze(actor.style);
  triggerHaptic(30);
}

function bufferInputs(f: Fighter, input: InputState) {
  let cmd: BufferedCommand | null = null;
  const grappleIntent = input.grapplePressed;
  if (input.surgePressed && f.energy >= f.maxEnergy) cmd = 'surge';
  else if (input.dodgePressed && f.dodgeCooldown <= 0) cmd = 'dodge';
  else if (input.skill1Pressed && f.skillCooldowns[0] <= 0) cmd = 'skill1';
  else if (input.skill2Pressed && f.skillCooldowns[1] <= 0) cmd = 'skill2';
  else if (input.skill3Pressed && f.skillCooldowns[2] <= 0) cmd = 'skill3';
  else if (grappleIntent && f.grounded) cmd = 'grapple';
  else if (input.heavyPressed) cmd = 'heavy';
  else if (input.kickPressed) cmd = 'kick';
  else if (input.lightPressed) cmd = 'light';
  else if (input.up && f.grounded) cmd = 'jump';

  if (cmd) {
    f.buffer = {
      command: cmd,
      ticksLeft: INPUT_BUFFER_TICKS,
      left: input.left,
      right: input.right,
      up: input.up,
      down: input.down,
    };
  } else if (f.buffer) {
    f.buffer.ticksLeft -= 1;
    if (f.buffer.ticksLeft <= 0) {
      f.buffer = null;
    }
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

function tryConsumeBufferedAndActionableInputs(
  state: GameState,
  f: Fighter,
  opponent: Fighter,
  input: InputState,
  moveSpeedMult: number,
  jumpVel: number,
  queuedSurges?: Array<'p1' | 'p2'>,
): boolean {
  if (state.phase !== 'FIGHTING') return false;
  if (f.grounded) {
    f.facing = opponent.x >= f.x ? 1 : -1;
  }

  // Standalone Shadow-Step Dodge trigger (2.5s cooldown & i-frames)
  if (
    (input.dodgePressed || f.buffer?.command === 'dodge') &&
    f.dodgeCooldown <= 0 &&
    f.grounded
  ) {
    const bufInput = getEffectiveBufferedInput(f, input);
    f.buffer = null;
    startDodge(f, resolveDodgeDirection(f, bufInput), moveSpeedMult);
    return true;
  }

  // Infinite Horizontal Dash trigger (double-tap Left/Right)
  if (input.dashDir !== 0 && f.grounded && f.dashLockTimer <= 0) {
    startDash(state, f, input.dashDir, moveSpeedMult);
    return true;
  }

  if (!f.buffer) return false;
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
    return true;
  }
  if (cmd === 'skill1' && f.skillCooldowns[0] <= 0) {
    f.buffer = null;
    startSignatureComboSkill(state, f, opponent, 1);
    return true;
  }
  if (cmd === 'skill2' && f.skillCooldowns[1] <= 0) {
    f.buffer = null;
    startSignatureComboSkill(state, f, opponent, 2);
    return true;
  }
  if (cmd === 'skill3' && f.skillCooldowns[2] <= 0) {
    f.buffer = null;
    startSignatureComboSkill(state, f, opponent, 3);
    return true;
  }
  if (cmd === 'grapple' && f.grounded) {
    const bufInput = getEffectiveBufferedInput(f, input);
    f.buffer = null;
    startGrapple(state, f, opponent, bufInput);
    return true;
  }
  if (cmd === 'heavy') {
    const bufInput = getEffectiveBufferedInput(f, input);
    f.buffer = null;
    startAttack(f, opponent, 'heavy', 1, bufInput, state);
    return true;
  }
  if (cmd === 'kick') {
    const bufInput = getEffectiveBufferedInput(f, input);
    f.buffer = null;
    startAttack(f, opponent, 'kick', 1, bufInput, state);
    return true;
  }
  if (cmd === 'light') {
    const bufInput = getEffectiveBufferedInput(f, input);
    f.buffer = null;
    const nextStep: 1 | 2 | 3 =
      f.comboLinkTimer > 0 && f.comboStep < 3
        ? ((f.comboStep + 1) as 2 | 3)
        : 1;
    startAttack(f, opponent, 'light', nextStep, bufInput, state);
    return true;
  }
  if (cmd === 'jump' && f.grounded) {
    f.buffer = null;
    f.comboStep = 1;
    f.comboLinkTimer = 0;
    f.vy = jumpVel;
    f.grounded = false;
    f.action = 'jump';
    f.actionTime = 0;
    triggerEntangleThornRecoil(state, f);
    return true;
  }
  return false;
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
  const resMods = getFighterResonanceMods(state, f.id);
  const stanceSpeedMult =
    f.isBoss && f.voidStance === 'fire' ? 1.22 : 1;
  const mistSlowMult = f.mistSlowTimer > 0 ? 0.6 : 1;
  const chillSlowMult =
    f.chillTimer > 0
      ? Math.max(0.35, 1 - ELEMENTAL_STATUS_DURATIONS.chillSlowPenalty * (f.debuffPotency || 1))
      : 1;
  const tailwindSpeedMult =
    f.tailwindTimer > 0
      ? 1 + ELEMENTAL_STATUS_DURATIONS.tailwindSpeedBonus * (f.tailwindPotency || 1)
      : 1;
  const shadowReflexSpeedMult = f.shadowReflexTimer > 0 ? 1.15 : 1;
  const effectiveWalkSpeed =
    spec.walkSpeed *
    stanceSpeedMult *
    mistSlowMult *
    chillSlowMult *
    tailwindSpeedMult *
    shadowReflexSpeedMult *
    resMods.moveSpeedMult;
  const jumpVel = spec.jumpVelocity * (f.perks.includes('acrobat') ? 1.07 : 1);

  if (f.displayHp > f.hp) {
    f.displayHp = Math.max(f.hp, f.displayHp - 55 * dt);
  } else {
    f.displayHp = f.hp;
  }

  f.blockFlashTimer = Math.max(0, f.blockFlashTimer - dt);
  // hitFlashTimer decays in step() using realDt so flashes fade smoothly during hitstop and slow-motion.
  f.wakeupReversalFlashTimer = Math.max(0, f.wakeupReversalFlashTimer - dt);
  if (
    state.phase === 'FIGHTING' &&
    f.action !== 'block' &&
    f.blockFlashTimer <= 0 &&
    f.action !== 'stunned' &&
    f.action !== 'ko'
  ) {
    f.guardPoise = Math.min(f.maxGuardPoise, f.guardPoise + 16 * dt);
    if (f.guardPoise >= f.maxGuardPoise * 0.32) {
      f.poiseCrackWarned = false;
    }
  }
  const prevDodgeCd = f.dodgeCooldown;
  const prevSkillCd0 = f.skillCooldowns[0];
  const prevSkillCd1 = f.skillCooldowns[1];
  const prevSkillCd2 = f.skillCooldowns[2];
  const dodgeCooldownRate =
    f.isBoss && f.voidStance === 'wind' ? 1.5 : 1;
  const venomCdMult =
    f.venomTimer > 0
      ? Math.max(0.4, 1 - ELEMENTAL_STATUS_DURATIONS.venomCooldownSlow * (f.debuffPotency || 1))
      : 1;
  f.dodgeCooldown = Math.max(0, f.dodgeCooldown - dt * dodgeCooldownRate * venomCdMult);
  f.throwCooldown = 0;
  const instantCd =
    state.mode === 'training' && state.training.instantSkillCooldown;
  const soakedCdMult =
    f.soakedTimer > 0
      ? Math.max(0.4, 1 - ELEMENTAL_STATUS_DURATIONS.soakedCooldownSlow * (f.debuffPotency || 1))
      : 1;
  const skillCdRate = soakedCdMult * venomCdMult;
  f.skillCooldowns[0] = instantCd ? 0 : Math.max(0, f.skillCooldowns[0] - dt * skillCdRate);
  f.skillCooldowns[1] = instantCd ? 0 : Math.max(0, f.skillCooldowns[1] - dt * skillCdRate);
  f.skillCooldowns[2] = instantCd ? 0 : Math.max(0, f.skillCooldowns[2] - dt * skillCdRate);

  const canPlayReadyChime =
    state.phase === 'FIGHTING' &&
    state.mode !== 'ai_vs_ai' &&
    (state.mode === 'local_pvp' || f.id === 'p1') &&
    !(
      state.mode === 'training' &&
      (state.training.autoRefill !== false || state.training.instantSkillCooldown)
    );
  if (canPlayReadyChime) {
    if (prevDodgeCd > 0 && f.dodgeCooldown === 0) {
      sound.playDodgeReady();
    }
    if (prevSkillCd0 > 0 && f.skillCooldowns[0] === 0) {
      sound.playSkillReady(1, f.style);
    }
    if (prevSkillCd1 > 0 && f.skillCooldowns[1] === 0) {
      sound.playSkillReady(2, f.style);
    }
    if (prevSkillCd2 > 0 && f.skillCooldowns[2] === 0) {
      sound.playSkillReady(3, f.style);
    }
  }
  f.assistCooldown = Math.max(0, f.assistCooldown - dt);
  if (
    state.phase === 'FIGHTING' &&
    input.assistPressed &&
    state.crew?.active &&
    f.assistCooldown <= 0 &&
    f.action !== 'ko' &&
    f.action !== 'thrown'
  ) {
    spawnCrewAssist(state, f.id);
  }
  if (!f.grounded && state.windGustTimer > 0 && f.action !== 'ko') {
    f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x + state.windGustVx * dt));
  }
  f.invulnTimer = Math.max(0, f.invulnTimer - dt);
  f.shadowReflexTimer = Math.max(0, f.shadowReflexTimer - dt);
  f.dashLockTimer = Math.max(0, (f.dashLockTimer ?? 0) - dt);
  f.reactionCooldown = Math.max(0, (f.reactionCooldown ?? 0) - dt);
  if (f.action !== 'hitstun' && f.action !== 'stunned') {
    f.wallBounceArmed = false;
  }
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
  if (f.burnTimer > 0) {
    f.burnTimer = Math.max(0, f.burnTimer - dt);
    if (state.phase === 'FIGHTING' && f.action !== 'ko') {
      f.burnTickTimer -= dt;
      if (f.burnTickTimer <= 0) {
        f.burnTickTimer += ELEMENTAL_STATUS_DURATIONS.burnTickInterval;
        const burnDmg = Math.round(
          ELEMENTAL_STATUS_DURATIONS.burnTickDamage * (f.debuffPotency || 1),
        );
        if (f.hp > 1) {
          f.hp = Math.max(1, f.hp - burnDmg);
          spawnFloatingText(
            state,
            f.x + (fxRandom(state) - 0.5) * 20,
            f.y - 166,
            `-${burnDmg}`,
            '#fb923c',
            0.72,
          );
        }
      }
    }
    if (f.burnTimer === 0) f.burnTickTimer = 0;
  }
  if (f.crackedGuardTimer > 0) {
    f.crackedGuardTimer = Math.max(0, f.crackedGuardTimer - dt);
    if (f.crackedGuardTimer === 0) f.crackedGuardHits = 0;
  }
  f.soakedTimer = Math.max(0, f.soakedTimer - dt);
  f.tailwindTimer = Math.max(0, f.tailwindTimer - dt);
  if (f.tailwindTimer === 0) f.tailwindPotency = 1;
  f.galeLiftTimer = Math.max(0, f.galeLiftTimer - dt);
  if (f.shockTimer > 0) {
    f.shockTimer = Math.max(0, f.shockTimer - dt);
    if (f.shockTimer === 0) f.shockHitCount = 0;
  }
  f.dazzleTimer = Math.max(0, f.dazzleTimer - dt);
  if (f.voidSiphonTimer > 0) {
    f.voidSiphonTimer = Math.max(0, f.voidSiphonTimer - dt);
    if (
      state.phase === 'FIGHTING' &&
      f.action !== 'ko' &&
      opponent.action !== 'ko' &&
      f.energy > 0
    ) {
      const drained = Math.min(
        f.energy,
        ELEMENTAL_STATUS_DURATIONS.siphonRatePerSec * (f.debuffPotency || 1) * dt,
      );
      f.energy = Math.max(0, f.energy - drained);
      opponent.energy = Math.min(opponent.maxEnergy, opponent.energy + drained);
    }
  }
  f.entangleTimer = Math.max(0, f.entangleTimer - dt);
  f.meltdownTimer = Math.max(0, f.meltdownTimer - dt);
  if (f.bleedTimer > 0) {
    f.bleedTimer = Math.max(0, f.bleedTimer - dt);
    if (state.phase === 'FIGHTING' && f.action !== 'ko') {
      f.bleedTickTimer -= dt;
      if (f.bleedTickTimer <= 0) {
        f.bleedTickTimer += ELEMENTAL_STATUS_DURATIONS.bleedTickInterval;
        const bleedDmg = Math.round(
          ELEMENTAL_STATUS_DURATIONS.bleedTickDamage * (f.debuffPotency || 1),
        );
        if (f.hp > 1) {
          f.hp = Math.max(1, f.hp - bleedDmg);
          spawnFloatingText(
            state,
            f.x + (fxRandom(state) - 0.5) * 18,
            f.y - 166,
            `-${bleedDmg}`,
            '#f43f5e',
            0.72,
          );
        }
      }
    }
    if (f.bleedTimer === 0) f.bleedTickTimer = 0;
  }
  if (f.venomTimer > 0) {
    f.venomTimer = Math.max(0, f.venomTimer - dt);
    if (state.phase === 'FIGHTING' && f.action !== 'ko') {
      f.venomTickTimer -= dt;
      if (f.venomTickTimer <= 0) {
        f.venomTickTimer += ELEMENTAL_STATUS_DURATIONS.venomTickInterval;
        const venomDmg = Math.round(
          ELEMENTAL_STATUS_DURATIONS.venomTickDamage * (f.debuffPotency || 1),
        );
        if (f.hp > 1) {
          f.hp = Math.max(1, f.hp - venomDmg);
          spawnFloatingText(
            state,
            f.x + (fxRandom(state) - 0.5) * 18,
            f.y - 166,
            `-${venomDmg}`,
            '#c084fc',
            0.72,
          );
        }
      }
    }
    if (f.venomTimer === 0) f.venomTickTimer = 0;
  }
  if (!hasActiveElementalDebuff(f)) {
    f.debuffPotency = 1;
  }
  f.solarFlareFlashTimer = Math.max(0, f.solarFlareFlashTimer - dt);
  f.secondWindFlashTimer = Math.max(0, f.secondWindFlashTimer - dt);
  f.critEyeFlashTimer = Math.max(0, f.critEyeFlashTimer - dt);
  f.dynamicCancelSmearTimer = Math.max(0, f.dynamicCancelSmearTimer - dt);
  f.wallJumpCooldown = Math.max(0, f.wallJumpCooldown - dt);

  const upFreshPress = input.up && !f.wasUpHeld;
  f.wasUpHeld = input.up;

  if (f.disarmTimer > 0 && state.phase === 'FIGHTING' && f.action !== 'ko') {
    f.disarmTimer = Math.max(0, f.disarmTimer - dt);
    if (f.disarmTimer === 0) {
      f.disarmFlashTimer = 0.42;
      sound.playWeaponReturn(f.style);
      pushParticle(state, f.x, f.y - 95, 0, 0, 30, spec.accentSecondary, 0.95, 0.3, 0.3, 0, 'ring');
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

  // Weapon/afterimage trails are decayed in step() using realDt so they never freeze during hitstop or slow-motion.

  if (state.phase === 'FIGHTING') {
    bufferInputs(f, input);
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
      pushTrailPoint(
        state,
        f.weaponTrail,
        pose.weaponBase.x,
        pose.weaponBase.y,
        pose.weaponTip.x,
        pose.weaponTip.y,
        f.style === 'fire' ? 0.72 : 0.56,
      );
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
    if (f.clashPushTimer > 0) {
      f.vx = f.clashPushVx * Math.min(1, f.clashPushTimer / 0.16);
    } else {
      f.vx *= Math.pow(0.02, dt);
    }
    applyPhysics(state, f, dt);
    if (f.stunTimer <= 0) {
      f.action = f.grounded ? 'idle' : 'jump';
      f.actionTime = 0;
      tryConsumeBufferedAndActionableInputs(
        state,
        f,
        opponent,
        input,
        resMods.moveSpeedMult,
        jumpVel,
        queuedSurges,
      );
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
      tryConsumeBufferedAndActionableInputs(
        state,
        f,
        opponent,
        input,
        resMods.moveSpeedMult,
        jumpVel,
        queuedSurges,
      );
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
        const hadReversalIntent = Boolean(
          input.dodgePressed ||
            input.grapplePressed ||
            input.lightPressed ||
            input.heavyPressed ||
            input.kickPressed ||
            input.skill1Pressed ||
            input.skill2Pressed ||
            input.skill3Pressed ||
            input.surgePressed ||
            (f.buffer &&
              f.buffer.command !== 'jump' &&
              f.buffer.ticksLeft > 0),
        );
        f.action = 'idle';
        f.knockdownPhase = 'none';
        f.knockdownWakeupChoice = 'none';
        f.actionTime = 0;
        f.vx = 0;
        f.facing = opponent.x >= f.x ? 1 : -1;
        const consumed = tryConsumeBufferedAndActionableInputs(
          state,
          f,
          opponent,
          input,
          resMods.moveSpeedMult,
          jumpVel,
          queuedSurges,
        );
        if (
          consumed &&
          hadReversalIntent &&
          f.action !== 'idle' &&
          f.action !== 'dash' &&
          f.action !== 'jump' &&
          state.mode === 'training' &&
          state.training.showWakeupReversalArc
        ) {
          f.wakeupReversalFlashTimer = 0.72;
          spawnFloatingText(
            state,
            f.x,
            f.y - 208,
            'REVERSAL!',
            '#10b981',
            1.14,
          );
        }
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
      pushAfterimage(state, f.x, f.y, f.knockdownRollDir, f.style, 'wakeup_roll', f.actionTime, 1, 0.78);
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
      tryConsumeBufferedAndActionableInputs(
        state,
        f,
        opponent,
        input,
        resMods.moveSpeedMult,
        jumpVel,
        queuedSurges,
      );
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
      pushTrailPoint(state, f.kickTrail, pose.frontKnee.x, pose.frontKnee.y, pose.frontFoot.x, pose.frontFoot.y, 0.88);
    }

    f.vx *= Math.pow(0.02, dt);
    applyPhysics(state, f, dt);
    if (f.actionTime >= f.actionDuration) {
      f.action = f.grounded ? 'idle' : 'jump';
      f.attackPhase = 'none';
      f.actionTime = 0;
      f.vx = 0;
      f.facing = opponent.x >= f.x ? 1 : -1;
      tryConsumeBufferedAndActionableInputs(
        state,
        f,
        opponent,
        input,
        resMods.moveSpeedMult,
        jumpVel,
        queuedSurges,
      );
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
        tryConsumeBufferedAndActionableInputs(
          state,
          f,
          opponent,
          input,
          resMods.moveSpeedMult,
          jumpVel,
          queuedSurges,
        );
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
        pushParticle(state, midX, midY, 0, 0, 34, '#fef08a', 0.96, 0.28, 0.28, 0, 'ring');
        spawnSparks(state, midX, midY, '#fef08a', 18, 480, 'spark');
        spawnSparks(state, midX, midY, '#ffffff', 10, 420, 'spark');
        spawnFloatingText(state, midX, midY - 44, 'THROW BREAK!', '#fef08a', 1.18);
        triggerAnnouncerCallout(
          state,
          'throw_break',
          'THROW BREAK!',
          'Clean Escape · Back to Neutral',
          1.25,
        );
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
        const baseSlamDmg = Math.round(
          GRAPPLE_SPECS.damage * (f.perks.includes('iron_fist') ? 1.25 : 1),
        );
        const slamDmg =
          state.mutator === 'sudden_death' && state.mode !== 'training'
            ? Math.max(baseSlamDmg, opponent.hp)
            : baseSlamDmg;
        opponent.hp = Math.max(0, opponent.hp - slamDmg);
        opponent.hitFlashTimer = 0.034;
        addEnergyWithEnchantment(f, GRAPPLE_SPECS.energyGain, 1, state);
        addEnergyWithEnchantment(opponent, 7, 1, state);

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
        pushStyleFloorMark(state, f.style, opponent.x, 40, 5.5);
        pushParticle(state, opponent.x, FLOOR_Y - 6, 0, 0, 36, spec.accentSecondary, 0.96, 0.3, 0.3, 0, 'ring');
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

        if (shouldTriggerSlowMoFinisher(state, f, opponent)) {
          triggerSlowMotionFinisher(state, opponent.x, FLOOR_Y - 36, f.style, f.id);
        }
      }
    }

    if (f.actionTime >= f.actionDuration) {
      f.action = 'idle';
      f.grapplePhase = 'none';
      f.actionTime = 0;
      f.facing = opponent.x >= f.x ? 1 : -1;
      tryConsumeBufferedAndActionableInputs(
        state,
        f,
        opponent,
        input,
        resMods.moveSpeedMult,
        jumpVel,
        queuedSurges,
      );
    }
    return;
  }

  // Infinite Horizontal Dash (pure footwork, zero invulnerability, zero cooldown)
  if (f.action === 'dash') {
    f.actionTime += dt;
    if (
      state.phase === 'FIGHTING' &&
      (input.dodgePressed || f.buffer?.command === 'dodge') &&
      f.dodgeCooldown <= 0 &&
      f.grounded
    ) {
      f.buffer = null;
      startDodge(f, resolveDodgeDirection(f, input), resMods.moveSpeedMult);
      return;
    }
    if (state.phase === 'FIGHTING' && f.actionTime >= 0.06) {
      const cmd = f.buffer?.command;
      if ((cmd === 'surge' || input.surgePressed) && f.energy >= f.maxEnergy && f.grounded) {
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
      if ((cmd === 'skill1' || input.skill1Pressed) && f.skillCooldowns[0] <= 0) {
        f.buffer = null;
        startSignatureComboSkill(state, f, opponent, 1);
        return;
      }
      if ((cmd === 'skill2' || input.skill2Pressed) && f.skillCooldowns[1] <= 0) {
        f.buffer = null;
        startSignatureComboSkill(state, f, opponent, 2);
        return;
      }
      if ((cmd === 'skill3' || input.skill3Pressed) && f.skillCooldowns[2] <= 0) {
        f.buffer = null;
        startSignatureComboSkill(state, f, opponent, 3);
        return;
      }
      if ((cmd === 'grapple' || input.grapplePressed) && f.grounded) {
        f.buffer = null;
        startGrapple(state, f, opponent, input);
        return;
      }
      if (cmd === 'heavy' || input.heavyPressed) {
        const bufInput = getEffectiveBufferedInput(f, input);
        f.buffer = null;
        f.facing = opponent.x >= f.x ? 1 : -1;
        startAttack(f, opponent, 'heavy', 1, bufInput, state);
        return;
      }
      if (cmd === 'kick' || input.kickPressed) {
        const bufInput = getEffectiveBufferedInput(f, input);
        f.buffer = null;
        f.facing = opponent.x >= f.x ? 1 : -1;
        startAttack(f, opponent, 'kick', 1, bufInput, state);
        return;
      }
      if (cmd === 'light' || input.lightPressed) {
        const bufInput = getEffectiveBufferedInput(f, input);
        f.buffer = null;
        f.facing = opponent.x >= f.x ? 1 : -1;
        startAttack(f, opponent, 'light', 1, bufInput, state);
        return;
      }
      if ((cmd === 'jump' || input.up) && f.grounded) {
        f.buffer = null;
        f.vy = jumpVel;
        f.grounded = false;
        f.action = 'jump';
        f.actionTime = 0;
        return;
      }
    }
    if (f.actionTime > DASH_DURATION * 0.72) {
      f.vx *= Math.pow(0.03, dt);
    }
    applyPhysics(state, f, dt);
    if (f.actionTime >= f.actionDuration) {
      f.action = f.grounded ? 'idle' : 'jump';
      f.actionTime = 0;
      f.vx = 0;
      if (f.grounded) {
        f.facing = opponent.x >= f.x ? 1 : -1;
      }
      tryConsumeBufferedAndActionableInputs(
        state,
        f,
        opponent,
        input,
        resMods.moveSpeedMult,
        jumpVel,
        queuedSurges,
      );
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
      pushAfterimage(state, f.x, f.y, f.facing, f.style, 'dodge', f.actionTime, 1, 0.85);
    }
    // Turn smoothly toward opponent once Shadow-Step passes midpoint and on finish
    if (f.actionTime > DODGE_DURATION * 0.52) {
      f.facing = opponent.x >= f.x ? 1 : -1;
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
      f.facing = opponent.x >= f.x ? 1 : -1;
      tryConsumeBufferedAndActionableInputs(
        state,
        f,
        opponent,
        input,
        resMods.moveSpeedMult,
        jumpVel,
        queuedSurges,
      );
    }
    return;
  }

  // Active Choreographed 3-Slot Signature Combo Skill execution
  if (f.action === 'skill') {
    f.actionTime += dt;
    f.activeSkillStepTime += dt;
    f.activeSkillVisualTime += dt;
    const slot = f.activeSkillSlot;
    if (!slot) {
      f.action = f.grounded ? 'idle' : 'jump';
      f.actionTime = 0;
      f.attackPhase = 'none';
      return;
    }
    const skillSpec = FIGHTER_COMBO_SKILLS[f.style][slot];

    // Counter stance phase (stepIndex === -1): Kazan Skill 3 & Yuki Skill 2
    if (f.activeSkillStepIndex === -1) {
      f.vx *= Math.pow(0.02, dt);
      if (fxRandom(state) < 0.45) {
        spawnSparks(
          state,
          f.x,
          f.y - 90,
          skillSpec.accent,
          1,
          140,
          f.style === 'ice' ? 'droplet' : 'ember',
        );
      }
      applyPhysics(state, f, dt);
      const stanceDur = skillSpec.counterDuration ?? 0.5;
      if (f.activeSkillStepTime >= stanceDur) {
        f.counterStanceTimer = 0;
        f.glacialMirrorTimer = 0;
        f.activeSkillUsingFallback = true;
        const fallback = skillSpec.fallbackSteps ?? skillSpec.steps;
        if (fallback.length > 0) {
          f.activeSkillStepIndex = 0;
          enterSignatureSkillStep(state, f, opponent, fallback[0]);
        } else {
          f.activeSkillSlot = null;
          f.action = f.grounded ? 'idle' : 'jump';
          f.actionTime = 0;
          f.attackPhase = 'none';
          tryConsumeBufferedAndActionableInputs(
            state,
            f,
            opponent,
            input,
            resMods.moveSpeedMult,
            jumpVel,
            queuedSurges,
          );
        }
      }
      return;
    }

    const steps = getActiveSkillSteps(f);
    const step = steps[f.activeSkillStepIndex];
    if (!step) {
      f.activeSkillSlot = null;
      f.action = f.grounded ? 'idle' : 'jump';
      f.actionTime = 0;
      f.attackPhase = 'none';
      tryConsumeBufferedAndActionableInputs(
        state,
        f,
        opponent,
        input,
        resMods.moveSpeedMult,
        jumpVel,
        queuedSurges,
      );
      return;
    }

    // Damp horizontal velocity smoothly after initial lunge impulse
    if (f.activeSkillStepTime > step.duration * 0.42) {
      f.vx *= Math.pow(0.03, dt);
    }

    // Emit crisp elemental trail sparks during multi-hit skills
    if (fxRandom(state) < 0.42) {
      const pKind: Particle['kind'] =
        f.style === 'earth'
          ? 'rock'
          : f.style === 'water' || f.style === 'ice'
            ? 'droplet'
            : f.style === 'wind'
              ? 'wind'
              : f.style === 'lightning'
                ? 'spark'
                : 'ember';
      spawnSparks(
        state,
        f.x + f.facing * 42,
        f.y - 102,
        skillSpec.accent,
        1,
        190,
        pKind,
      );
    }

    // Emit subtle low-cost elemental motes from weapon tip during Signature Skills for Elemental Conduit
    if (
      hasActiveWeaponEnchantment(state, f, 'elemental_conduit') &&
      fxRandom(state) < 0.55
    ) {
      const conduitPose = solveWorldPose(
        f.x,
        f.y,
        f.facing,
        f.style,
        f.activeSkillVisualAction,
        f.activeSkillVisualTime,
        Math.max(0.18, step.duration),
        state.elapsed,
        f.activeSkillVisualComboStep,
        false,
        f.activeSkillVisualVariant,
      );
      const moteKind: Particle['kind'] =
        f.style === 'earth'
          ? 'rock'
          : f.style === 'water' || f.style === 'ice'
            ? 'droplet'
            : f.style === 'wind'
              ? 'wind'
              : 'ember';
      pushParticle(
        state,
        conduitPose.weaponTip.x,
        conduitPose.weaponTip.y,
        (fxRandom(state) - 0.5) * 70,
        -40 - fxRandom(state) * 70,
        2.2 + fxRandom(state) * 1.8,
        fxRandom(state) < 0.5 ? skillSpec.accent : spec.accentSecondary,
        0.92,
        0.28 + fxRandom(state) * 0.14,
        0.42,
        -60,
        moteKind,
      );
    }

    // Determine attackPhase for animations & counter-hit checks
    if (f.activeSkillStepTime < step.hitAt) {
      f.attackPhase = 'windup';
    } else if (f.activeSkillStepTime < step.hitAt + 0.08) {
      f.attackPhase = 'active';
    } else {
      f.attackPhase = 'recovery';
    }

    // Record tapered weapon/limb ribbon trails during active Signature Skill swings
    if (
      f.attackPhase === 'active' ||
      (f.attackPhase === 'recovery' && f.actionTime < step.hitAt + 0.1)
    ) {
      const skillPose = solveWorldPose(
        f.x,
        f.y,
        f.facing,
        f.style,
        f.activeSkillVisualAction,
        f.activeSkillVisualTime,
        Math.max(0.18, step.duration),
        state.elapsed,
        f.activeSkillVisualComboStep,
        f.disarmTimer > 0 || state.mutator === 'bare_knuckle',
        f.activeSkillVisualVariant,
      );
      if (isKickAction(f.activeSkillVisualAction)) {
        pushTrailPoint(
          state,
          f.kickTrail,
          skillPose.frontKnee.x,
          skillPose.frontKnee.y,
          skillPose.frontFoot.x + 6 * f.facing,
          skillPose.frontFoot.y,
          0.92,
        );
      } else {
        pushTrailPoint(
          state,
          f.weaponTrail,
          skillPose.weaponBase.x,
          skillPose.weaponBase.y,
          skillPose.weaponTip.x,
          skillPose.weaponTip.y,
          1,
        );
        if (
          f.style === 'wind' ||
          f.style === 'ice' ||
          f.style === 'metal' ||
          f.style === 'magma' ||
          f.style === 'venom' ||
          f.weaponStyle === 'dual_sabers' ||
          f.weaponStyle === 'kama' ||
          f.weaponStyle === 'tonfa' ||
          f.weaponStyle === 'kunai'
        ) {
          pushTrailPoint(
            state,
            f.offhandTrail,
            skillPose.backWeaponBase.x,
            skillPose.backWeaponBase.y,
            skillPose.backWeaponTip.x,
            skillPose.backWeaponTip.y,
            1,
          );
        }
      }
    }

    // Fire step hitbox & optional elemental shockwave / zone
    if (!f.activeSkillStepHit && step.hitAt >= 0 && f.activeSkillStepTime >= step.hitAt) {
      f.activeSkillStepHit = true;

      if (step.spawnShockwave) {
        spawnSkillShockwave(state, f, step.spawnShockwave);
      }

      if (step.spawnMistKind === 'venom_blossom') {
        pushMistZone(
          state,
          f.id,
          Math.max(STAGE_LEFT + 60, Math.min(STAGE_RIGHT - 60, f.x + f.facing * 24)),
          FLOOR_Y,
          92,
          2.8,
          2.8,
          'venom_blossom',
          'venom',
          1.5,
          0.45,
        );
        spawnSparks(state, f.x, FLOOR_Y - 14, '#c084fc', 14, 240, 'ember');
      }

      // Camera micro-punch & interactive stage props on final / burst step
      const isFinalStep = f.activeSkillStepIndex === steps.length - 1;
      if (isFinalStep || step.sfx === 'burst') {
        sliceNearbyBamboo(state, f.x + f.facing * 80, f.y - 90, f.facing, 150);
        impulseNearbyLanterns(state, f.x + f.facing * 60, 2.3, 340);
      }

      // Check forgiving choreographed hitbox overlap with opponent
      if (opponent.action !== 'ko') {
        const boxX = f.facing === 1 ? f.x - 16 : f.x - step.reach + 16;
        const boxY = f.y + step.hitboxOffsetY;
        const boxW = step.reach;
        const boxH = step.hitboxHeight + 22;
        const oppHurt = getHurtbox(opponent);
        const overlaps =
          boxX < oppHurt.x + oppHurt.w &&
          boxX + boxW > oppHurt.x &&
          boxY < oppHurt.y + oppHurt.h &&
          boxY + boxH > oppHurt.y;

        if (overlaps && opponent.invulnTimer > 0) {
          tryTriggerShadowReflex(state, opponent);
        } else if (overlaps) {
          const prevHp = opponent.hp;
          const impactX = (f.x + opponent.x) * 0.5 + f.facing * 18;
          const impactY = opponent.y + Math.max(-145, Math.min(-38, step.hitboxOffsetY * 0.65));

          // Temporarily hint low attack if step.isLow
          const prevVariant = f.attackVariant;
          if (step.isLow) f.attackVariant = 'down';
          applyDamageHit(
            state,
            f,
            opponent,
            opponentInput,
            step.damage,
            Math.max(0, step.knockback),
            step.hitstun,
            step.energyGain,
            Math.max(3, Math.round(step.energyGain * (step.chipBonus ? 0.65 : 0.4))),
            false,
            0,
            impactX,
            impactY,
            false,
            false,
            false,
            false,
            false,
            skillSpec.shortLabel,
          );
          f.attackVariant = prevVariant;

          const landedClean =
            opponent.hp < prevHp && opponent.action !== 'block' && prevHp > 0;
          if (landedClean) {
            if (step.isPull) {
              // Hook & pull opponent right into combo follow-up range
              const targetPullX = f.x + f.facing * 78;
              opponent.x += (targetPullX - opponent.x) * 0.72;
              opponent.vx = -f.facing * 190;
              spawnSparks(state, opponent.x, opponent.y - 96, skillSpec.accent, 12, 280, 'droplet');
            }
            if (step.launchVy && opponent.hp > 0) {
              opponent.grounded = false;
              opponent.y = Math.min(opponent.y, FLOOR_Y - 12);
              opponent.vy = step.launchVy;
            }
            if (step.chill) {
              const chillMult = hasActiveWeaponEnchantment(state, f, 'elemental_conduit')
                ? 1.25
                : 1;
              opponent.debuffPotency = hasActiveElementalDebuff(opponent)
                ? Math.max(opponent.debuffPotency || 1, chillMult)
                : chillMult;
              opponent.chillTimer = Math.max(opponent.chillTimer, CHILL_DURATION * chillMult);
            }
            if (step.extraStun && opponent.hp > 0) {
              opponent.action = 'stunned';
              opponent.stunTimer = Math.max(opponent.stunTimer, step.extraStun);
              spawnSparks(state, opponent.x, opponent.y - 110, skillSpec.accent, 14, 340, 'spark');
            }
            if (step.blindFlash) {
              f.solarFlareFlashTimer = 0.34;
              pushParticle(state, impactX, impactY, 0, 0, 56, '#fef08a', 0.96, 0.28, 0.28, 0, 'ring');
            }
            if (step.isKnockdown && opponent.hp > 0) {
              opponent.action = 'knockdown';
              opponent.knockdownPhase = 'trip';
              opponent.knockdownSlammed = false;
              opponent.knockdownWakeupChoice = 'none';
              opponent.actionTime = 0;
              opponent.grounded = false;
              opponent.vy = Math.min(opponent.vy, -360);
              opponent.vx = f.facing * 200;
            }
            if (isFinalStep) {
              state.shakeTimer = Math.max(state.shakeTimer, 0.14);
              state.shakeIntensity = Math.max(state.shakeIntensity, 6.5);
            }
          }
        }
      }
    }

    applyPhysics(state, f, dt);

    // Advance to next choreographed combo step (plus slight whiff recovery on final missed step)
    const isFinalSkillStep = f.activeSkillStepIndex === steps.length - 1;
    const skillWhiffPause =
      isFinalSkillStep && !f.lastMoveHitConnected ? 0.06 : 0;
    if (f.activeSkillStepTime >= step.duration + skillWhiffPause) {
      const nextIdx = f.activeSkillStepIndex + 1;
      if (nextIdx < steps.length) {
        f.activeSkillStepIndex = nextIdx;
        enterSignatureSkillStep(state, f, opponent, steps[nextIdx]);
      } else {
        f.activeSkillSlot = null;
        f.activeSkillStepIndex = 0;
        f.activeSkillStepTime = 0;
        f.activeSkillStepHit = false;
        f.activeSkillUsingFallback = false;
        f.attackPhase = 'none';
        f.action = f.grounded ? 'idle' : 'jump';
        f.actionTime = 0;
        tryConsumeBufferedAndActionableInputs(
          state,
          f,
          opponent,
          input,
          resMods.moveSpeedMult,
          jumpVel,
          queuedSurges,
        );
      }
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
      f.chillTimer > 0 && f.attackPhase === 'windup'
        ? Math.max(0.35, 1 - ELEMENTAL_STATUS_DURATIONS.chillSlowPenalty * (f.debuffPotency || 1))
        : 1;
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

    let windup = 0;
    let active = 0;
    let recovery = 0;
    const isDisarmed = f.disarmTimer > 0 || state.mutator === 'bare_knuckle';
    if (f.action === 'attack_light') {
      const atk = getEffectiveTimings(
        f,
        getLightAttackSpec(f.style, f.comboStep, isDisarmed, f.attackVariant),
        state,
        'light',
      );
      windup = atk.windup;
      active = atk.active;
      recovery = atk.recovery;
    } else if (f.action === 'attack_heavy') {
      const atk = getEffectiveTimings(
        f,
        getHeavyAttackSpec(f.style, isDisarmed, f.attackVariant),
        state,
        'other',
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
        state,
        'kick',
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
      pushShockwave(
        state,
        'throw_projectile',
        f.id,
        f.style,
        spawnX,
        spawnX,
        spawnY,
        f.facing * throwSpec.speed,
        throwSpec.width,
        throwSpec.height,
        throwSpec.damage,
        throwSpec.knockback,
        0,
        1.45,
        1.45,
        1,
        f.style,
      );
      spawnSparks(state, spawnX, spawnY, throwSpec.secondary, 6, 220, 'spark');
    }

    // Sovereign Kurai Phase-2 Astral Crescent Wave on heavy swing
    if (
      f.action === 'attack_heavy' &&
      f.attackVariant !== 'down' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn &&
      f.isBoss &&
      f.style === 'void' &&
      !state.raid?.active &&
      state.bossPhase2Awakened &&
      state.kuraiWaveCooldown <= 0
    ) {
      f.surgeTriggeredSpawn = true;
      state.kuraiWaveCooldown = 2.6;
      const spawnX = f.x + f.facing * 46;
      pushShockwave(
        state,
        'astral_crescent',
        f.id,
        'void',
        spawnX,
        spawnX,
        FLOOR_Y - 94,
        f.facing * 780,
        74,
        128,
        12,
        290,
        0.28,
        1.35,
        1.35,
        1,
      );
      spawnSparks(state, spawnX, FLOOR_Y - 94, '#e11d48', 12, 340, 'ember');
    }

    // Raid Titan Phase-2 Elemental Ground-Eruption finisher on heavy swings
    if (
      f.action === 'attack_heavy' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn &&
      state.raid?.active &&
      f.id === 'p2' &&
      state.bossPhase2Awakened &&
      state.kuraiWaveCooldown <= 0
    ) {
      f.surgeTriggeredSpawn = true;
      state.kuraiWaveCooldown = 3.1;
      const rSpec = RAID_BOSS_SPECS[state.raid.bossId];
      const targetX = Math.max(STAGE_LEFT + 60, Math.min(STAGE_RIGHT - 60, opponent.x));
      pushHazard(state, rSpec.hazardKind, 'boss', targetX, 110, 0.88, 0.42, rSpec.accentPrimary);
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
        pushTrailPoint(state, f.kickTrail, pose.frontKnee.x, pose.frontKnee.y, pose.frontFoot.x + 6 * f.facing, pose.frontFoot.y, 0.9);
      } else if (isDisarmed && f.action !== 'surge') {
        const useBackFist =
          f.action === 'attack_light' &&
          f.attackVariant === 'neutral' &&
          f.comboStep === 2;
        const elbow = useBackFist ? pose.backElbow : pose.frontElbow;
        const hand = useBackFist ? pose.backHand : pose.frontHand;
        pushTrailPoint(state, f.weaponTrail, elbow.x, elbow.y, hand.x + 8 * f.facing, hand.y, 0.78);
      } else {
        pushTrailPoint(state, f.weaponTrail, pose.weaponBase.x, pose.weaponBase.y, pose.weaponTip.x, pose.weaponTip.y, 1);
        if (
          f.style === 'wind' ||
          f.style === 'ice' ||
          f.style === 'metal' ||
          f.style === 'magma' ||
          f.style === 'venom'
        ) {
          pushTrailPoint(state, f.offhandTrail, pose.backWeaponBase.x, pose.backWeaponBase.y, pose.backWeaponTip.x, pose.backWeaponTip.y, 1);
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

    // Simple, forgiving cancels on hit: Light/Kick/Heavy -> One-Tap Signature Combo Skill (1, 2, or 3) or Surge
    if (
      state.phase === 'FIGHTING' &&
      f.lastMoveHitConnected &&
      f.actionTime >= windup + active * 0.35 &&
      (f.action === 'attack_light' ||
        f.action === 'attack_heavy' ||
        isKickAction(f.action))
    ) {
      const bufferedCmd = f.buffer?.command ?? null;
      if (
        (bufferedCmd === 'surge' || input.surgePressed) &&
        f.energy >= f.maxEnergy &&
        f.grounded
      ) {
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
      if ((bufferedCmd === 'skill1' || input.skill1Pressed) && f.skillCooldowns[0] <= 0) {
        f.buffer = null;
        startSignatureComboSkill(state, f, opponent, 1);
        return;
      }
      if ((bufferedCmd === 'skill2' || input.skill2Pressed) && f.skillCooldowns[1] <= 0) {
        f.buffer = null;
        startSignatureComboSkill(state, f, opponent, 2);
        return;
      }
      if ((bufferedCmd === 'skill3' || input.skill3Pressed) && f.skillCooldowns[2] <= 0) {
        f.buffer = null;
        startSignatureComboSkill(state, f, opponent, 3);
        return;
      }
    }

    // Allow shadow-step dodge or dash cancel out of light attack recovery
    if (
      state.phase === 'FIGHTING' &&
      f.grounded &&
      f.action === 'attack_light' &&
      f.attackPhase === 'recovery'
    ) {
      if ((input.dodgePressed || f.buffer?.command === 'dodge') && f.dodgeCooldown <= 0) {
        const bufInput = getEffectiveBufferedInput(f, input);
        f.buffer = null;
        startDodge(f, resolveDodgeDirection(f, bufInput), resMods.moveSpeedMult);
        return;
      }
      if (input.dashDir !== 0 && f.dashLockTimer <= 0) {
        startDash(state, f, input.dashDir, resMods.moveSpeedMult);
        return;
      }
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
        if (fxRandom(state) < 0.75) {
          pushAfterimage(state, f.x, f.y, f.facing, f.style, f.action, f.actionTime, 1, 0.9);
          spawnSparks(state, f.x, f.y - 75, '#ff6b2b', 2, 180, 'ember');
        }
      } else if (prevPhase === 'active' && f.attackPhase === 'recovery') {
        f.facing = opponent.x >= f.x ? 1 : -1;
        pushStyleFloorMark(state, 'fire', f.x, 42, 6);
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
      pushShockwave(
        state,
        'seismic',
        f.id,
        'earth',
        spawnX,
        spawnX,
        FLOOR_Y,
        f.facing * 690,
        72,
        60,
        spec.surge.damage,
        spec.surge.knockback,
        1.15,
        1.45,
        1.45,
        1,
      );
      pushStyleFloorMark(state, 'earth', spawnX, 46, 6.2);
      pushParticle(state, spawnX, FLOOR_Y - 6, 0, 0, 26, '#fbbf24', 0.95, 0.26, 0.26, 0, 'ring');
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
      pushShockwave(
        state,
        'tidal_whip',
        f.id,
        'water',
        originX,
        originX + f.facing * 28,
        FLOOR_Y - 94,
        f.facing * 980,
        96,
        76,
        spec.surge.damage,
        0,
        0,
        0.72,
        0.72,
        1,
      );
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
      pushShockwave(
        state,
        'gale_tornado',
        f.id,
        'wind',
        spawnX,
        spawnX,
        FLOOR_Y,
        f.facing * 455,
        92,
        225,
        spec.surge.damage,
        spec.surge.knockback,
        0,
        1.55,
        1.55,
        4,
      );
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
      pushShockwave(
        state,
        'lightning_pillar',
        f.id,
        'lightning',
        pillarX,
        pillarX,
        FLOOR_Y,
        0,
        118,
        460,
        spec.surge.damage,
        spec.surge.knockback,
        0.55,
        0.44,
        0.44,
        1,
      );
      pushStyleFloorMark(state, 'lightning', pillarX, 44, 6);
      pushParticle(state, pillarX, FLOOR_Y - 12, 0, 0, 46, '#c4b5fd', 0.96, 0.32, 0.32, 0, 'ring');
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
      pushShockwave(
        state,
        'ice_wave',
        f.id,
        'ice',
        spawnX,
        spawnX,
        FLOOR_Y,
        f.facing * 720,
        86,
        92,
        spec.surge.damage,
        spec.surge.knockback,
        0,
        1.45,
        1.45,
        1,
      );
      pushStyleFloorMark(state, 'ice', spawnX, 46, 6);
      pushParticle(state, spawnX, FLOOR_Y - 10, 0, 0, 32, '#38bdf8', 0.95, 0.26, 0.26, 0, 'ring');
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
      pushShockwave(
        state,
        'solar_beam',
        f.id,
        'light',
        originX,
        originX + f.facing * 72,
        FLOOR_Y - 102,
        f.facing * 1550,
        140,
        96,
        spec.surge.damage,
        spec.surge.knockback,
        0,
        0.52,
        0.52,
        1,
      );
      pushParticle(state, originX, FLOOR_Y - 102, 0, 0, 40, '#fef08a', 0.96, 0.28, 0.28, 0, 'ring');
      spawnSparks(state, originX, FLOOR_Y - 102, '#fde047', 22, 460, 'ember');
    }

    // Void Surge: Eclipse Rift — vanish, reappear mid-air at center, slam down with dual void shockwaves
    if (f.action === 'surge' && f.style === 'void') {
      if (prevPhase === 'windup' && f.attackPhase === 'active') {
        spawnSparks(state, f.x, f.y - 80, '#c026d3', 24, 420, 'ember');
        pushAfterimage(state, f.x, f.y, f.facing, 'void', 'surge', f.actionTime, 1, 0.95);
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
          if (slamT < 1 && fxRandom(state) < 0.85) {
            pushAfterimage(state, f.x, f.y, f.facing, 'void', 'surge', f.actionTime, 1, 0.85);
          }
          if (slamT >= 1 && !f.surgeTriggeredSpawn) {
            f.surgeTriggeredSpawn = true;
            f.y = FLOOR_Y;
            f.grounded = true;
            state.shakeTimer = 0.3;
            state.shakeIntensity = 12;
            pushStyleFloorMark(state, 'void', f.x, 48, 6.4);
            pushParticle(state, f.x, FLOOR_Y - 8, 0, 0, 40, '#e879f9', 0.95, 0.34, 0.34, 0, 'ring');
            spawnSparks(state, f.x, FLOOR_Y - 14, '#c026d3', 24, 480, 'ember');
            ([-1, 1] as const).forEach((dir) => {
              const spawnX = f.x + dir * 32;
              pushShockwave(
                state,
                'void_rift',
                f.id,
                'void',
                spawnX,
                spawnX,
                FLOOR_Y,
                dir * 640,
                78,
                82,
                spec.surge.damage,
                spec.surge.knockback,
                0,
                1.4,
                1.4,
                1,
              );
            });
          }
        }
      }
    }

    // Wood Surge: Wrath of the Ancient Grove — traveling erupting thorn root wave
    if (
      f.action === 'surge' &&
      f.style === 'wood' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn
    ) {
      f.surgeTriggeredSpawn = true;
      state.shakeTimer = 0.26;
      state.shakeIntensity = 10;
      const spawnX = f.x + f.facing * 48;
      pushShockwave(
        state,
        'thorn_root',
        f.id,
        'wood',
        spawnX,
        spawnX,
        FLOOR_Y,
        f.facing * 560,
        120,
        185,
        spec.surge.damage,
        spec.surge.knockback,
        0.45,
        0.85,
        0.85,
        1,
      );
      pushStyleFloorMark(state, 'wood', spawnX, 44, 6);
      pushParticle(state, spawnX, FLOOR_Y - 8, 0, 0, 36, '#4ade80', 0.94, 0.3, 0.3, 0, 'ring');
      spawnSparks(state, spawnX, FLOOR_Y - 26, '#22c55e', 22, 420, 'ember');
    }

    // Metal Surge: Thousand-Fold Blade Storm — 3 rapid cross-slashes + traveling blade wave
    if (f.action === 'surge' && f.style === 'metal' && f.attackPhase === 'active') {
      const activeT = Math.max(0, Math.min(1, (f.actionTime - windup) / active));
      const beat = activeT >= 0.68 ? 2 : activeT >= 0.34 ? 1 : 0;
      if (beat > f.activeSkillStepIndex) {
        f.activeSkillStepIndex = beat;
        f.hasHitCurrentAttack = false;
        pushAfterimage(state, f.x, f.y, f.facing, 'metal', 'surge', f.actionTime, 1, 0.88);
        const side: 1 | -1 =
          beat === 1 ? (f.facing === 1 ? -1 : 1) : f.facing;
        f.x = Math.max(
          STAGE_LEFT + 38,
          Math.min(STAGE_RIGHT - 38, opponent.x - side * 56),
        );
        f.facing = opponent.x >= f.x ? 1 : -1;
        sound.playSwing('metal', true, 3, f.weaponStyle);
        spawnSparks(state, f.x, f.y - 84, '#e2e8f0', 10, 320, 'spark');
      } else if (beat === 0 && !f.surgeTriggeredSpawn) {
        f.x += f.facing * Math.min(260, Math.abs(opponent.x - f.x) * 0.45) * dt * 6;
      }
      if (beat === 2 && !f.surgeTriggeredSpawn) {
        f.surgeTriggeredSpawn = true;
        state.shakeTimer = 0.24;
        state.shakeIntensity = 9;
        const originX = f.x + f.facing * 52;
        pushStyleFloorMark(state, 'metal', f.x, 38, 5.5);
        pushShockwave(
          state,
          'blade_slash',
          f.id,
          'metal',
          originX,
          originX,
          FLOOR_Y - 90,
          f.facing * 780,
          112,
          98,
          7,
          spec.surge.knockback,
          0.26,
          0.5,
          0.5,
          1,
        );
      }
    }

    // Magma Surge: Cataclysmic Magma Fissure — towering magma geyser + molten patch
    if (
      f.action === 'surge' &&
      f.style === 'magma' &&
      f.attackPhase === 'active' &&
      !f.surgeTriggeredSpawn
    ) {
      f.surgeTriggeredSpawn = true;
      state.shakeTimer = 0.32;
      state.shakeIntensity = 13;
      const geyserX = Math.max(
        STAGE_LEFT + 68,
        Math.min(
          STAGE_RIGHT - 68,
          Math.abs(opponent.x - f.x) < 420 ? opponent.x : f.x + f.facing * 185,
        ),
      );
      pushShockwave(
        state,
        'magma_geyser',
        f.id,
        'magma',
        geyserX,
        geyserX,
        FLOOR_Y,
        0,
        132,
        340,
        spec.surge.damage,
        spec.surge.knockback,
        0.45,
        0.65,
        0.65,
        1,
      );
      pushMistZone(
        state,
        f.id,
        geyserX,
        FLOOR_Y,
        82,
        3.0,
        3.0,
        'molten_patch',
        'magma',
        2,
        0.45,
      );
      pushStyleFloorMark(state, 'magma', geyserX, 50, 6.4);
      pushParticle(state, geyserX, FLOOR_Y - 12, 0, 0, 46, '#fb923c', 0.96, 0.34, 0.34, 0, 'ring');
      spawnSparks(state, geyserX, FLOOR_Y - 40, '#ef4444', 24, 520, 'ember');
      spawnSparks(state, geyserX, FLOOR_Y - 24, '#f97316', 14, 420, 'rock');
    }

    // Venom Surge: Eclipse Viper Dance — 4 rapid alternating cross-up slashes + venom wave
    if (f.action === 'surge' && f.style === 'venom' && f.attackPhase === 'active') {
      const activeT = Math.max(0, Math.min(1, (f.actionTime - windup) / active));
      const beat =
        activeT >= 0.75 ? 3 : activeT >= 0.5 ? 2 : activeT >= 0.25 ? 1 : 0;
      if (beat > f.activeSkillStepIndex) {
        f.activeSkillStepIndex = beat;
        f.hasHitCurrentAttack = false;
        pushAfterimage(state, f.x, f.y, f.facing, 'venom', 'surge', f.actionTime, 1, 0.88);
        const side: 1 | -1 = beat % 2 === 1 ? 1 : -1;
        f.x = Math.max(
          STAGE_LEFT + 36,
          Math.min(STAGE_RIGHT - 36, opponent.x + side * 64),
        );
        f.facing = opponent.x >= f.x ? 1 : -1;
        sound.playSwing('venom', beat === 3, 3, f.weaponStyle);
        spawnSparks(state, f.x, f.y - 88, '#a855f7', 9, 290, 'ember');
      } else if (beat === 0 && !f.surgeTriggeredSpawn) {
        f.x += f.facing * Math.min(280, Math.abs(opponent.x - f.x) * 0.5) * dt * 6;
      }
      if (beat === 3 && !f.surgeTriggeredSpawn) {
        f.surgeTriggeredSpawn = true;
        state.shakeTimer = 0.22;
        state.shakeIntensity = 8;
        const originX = f.x + f.facing * 48;
        pushStyleFloorMark(state, 'venom', f.x, 38, 5.5);
        pushShockwave(
          state,
          'venom_wave',
          f.id,
          'venom',
          originX,
          originX,
          FLOOR_Y - 94,
          f.facing * 700,
          96,
          82,
          6,
          spec.surge.knockback,
          0.24,
          0.52,
          0.52,
          1,
        );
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

    const whiffExtra =
      !f.lastMoveHitConnected &&
      (f.action === 'attack_heavy' || isKickAction(f.action))
        ? 0.06
        : 0;
    if (f.actionTime >= f.actionDuration + whiffExtra) {
      const wasChainable =
        f.action === 'attack_light' && f.attackVariant === 'neutral';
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
      tryConsumeBufferedAndActionableInputs(
        state,
        f,
        opponent,
        input,
        resMods.moveSpeedMult,
        jumpVel,
        queuedSurges,
      );
    }
    return;
  }

  // Actionable state: auto-face when grounded
  if (f.grounded) {
    f.facing = opponent.x >= f.x ? 1 : -1;
  }

  // Execute Shadow-Step Dodge, Dash, or buffered commands on frame 1 when actionable
  if (
    state.phase === 'FIGHTING' &&
    isActionable(f) &&
    tryConsumeBufferedAndActionableInputs(
      state,
      f,
      opponent,
      input,
      resMods.moveSpeedMult,
      jumpVel,
      queuedSurges,
    )
  ) {
    return;
  }

  // Standard locomotion & Auto-Guard stance during FIGHTING
  if (state.phase === 'FIGHTING') {
    const away = isHoldingAway(f, input);
    const holdingForward =
      (f.facing === 1 && input.right && !input.left) ||
      (f.facing === -1 && input.left && !input.right);
    const opponentThreatening =
      (opponent.action === 'attack_light' ||
        opponent.action === 'attack_heavy' ||
        opponent.action === 'attack_throw' ||
        opponent.action === 'surge' ||
        opponent.action === 'skill' ||
        isKickAction(opponent.action)) &&
      Math.abs(opponent.x - f.x) < 275;
    const incomingProjThreat = state.shockwaves.some(
      (sw) =>
        sw.ownerId !== f.id &&
        Math.abs(sw.x - f.x) < 240 &&
        (sw.vx === 0 || Math.sign(sw.vx) === Math.sign(f.x - sw.x)),
    );

    const isNonSparringDummy =
      state.mode === 'training' &&
      f.isAI &&
      state.training.dummyBehavior !== 'sparring';

    const dummyHoldingGuard =
      state.mode === 'training' &&
      f.isAI &&
      (state.training.dummyBehavior === 'block_always' ||
        (state.training.dummyBehavior === 'block_after_first' &&
          state.ai.dummyBlockHoldTimer > 0));

    const autoGuardReady = !isNonSparringDummy && !holdingForward;

    if (f.grounded) {
      if (input.up) {
        f.comboStep = 1;
        f.comboLinkTimer = 0;
        f.vy = jumpVel;
        f.grounded = false;
        f.action = 'jump';
        f.actionTime = 0;
        triggerEntangleThornRecoil(state, f);
      } else if (input.down) {
        f.vx = 0;
        f.action = 'crouch';
      } else if (
        dummyHoldingGuard ||
        (autoGuardReady && (opponentThreatening || incomingProjThreat))
      ) {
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
      if (f.canExtraAirJump && upFreshPress && f.actionTime > 0.08) {
        f.canExtraAirJump = false;
        f.vy = jumpVel * 0.88;
        f.action = 'jump';
        f.actionTime = 0;
        triggerEntangleThornRecoil(state, f);
        spawnSparks(state, f.x, f.y - 30, '#e2e8f0', 6, 220, 'dust');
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
    const galeFloatMult =
      f.galeLiftTimer > 0 &&
      f.vy > 0 &&
      (f.action === 'hitstun' || f.action === 'stunned' || f.action === 'knockdown')
        ? Math.max(
            0.2,
            1 - (1 - ELEMENTAL_STATUS_DURATIONS.galeLiftGravityMult) * (f.debuffPotency || 1),
          )
        : 1;
    const mutatorGravMult = state.mutator === 'low_gravity' ? 0.62 : 1;
    f.vy += GRAVITY * galeFloatMult * mutatorGravMult * dt;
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
          getHeavyAttackSpec(f.style, f.disarmTimer > 0 || state.mutator === 'bare_knuckle', 'air'),
          state,
          'other',
        );
        f.actionTime = Math.max(f.actionTime, atk.windup + atk.active);
        f.attackPhase = 'recovery';
        const spec = FIGHTER_SPECS[f.style];
        state.shakeTimer = 0.18;
        state.shakeIntensity = 7;
        sound.playThrowSlam(f.style);
        pushStyleFloorMark(state, f.style, f.x, 38, 5.4);
        pushParticle(state, f.x, FLOOR_Y - 5, 0, 0, 30, spec.accentSecondary, 0.95, 0.25, 0.25, 0, 'ring');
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
        pushFloorMark(state, 'crater', f.x, FLOOR_Y, 32, 0, 4.6, '#1c1917', '#78716c');

        const spec = FIGHTER_SPECS[f.style];
        pushParticle(state, f.x, FLOOR_Y - 4, 0, 0, 28, 'rgba(226, 218, 204, 0.78)', 0.78, 0.28, 0.28, 0, 'ring');
        pushParticle(state, f.x, FLOOR_Y - 2, 0, 0, 46, spec.accentPrimary, 0.42, 0.34, 0.34, 0, 'ring');
        for (let i = 0; i < 14; i++) {
          const dir = i % 2 === 0 ? 1 : -1;
          pushParticle(
            state,
            f.x + (fxRandom(state) - 0.5) * 46,
            FLOOR_Y - 4 - fxRandom(state) * 6,
            dir * (70 + fxRandom(state) * 170),
            -35 - fxRandom(state) * 95,
            8 + fxRandom(state) * 9,
            i % 3 === 0 ? '#e7dfd3' : '#b8afa4',
            0.68,
            0.32 + fxRandom(state) * 0.24,
            0.56,
            120,
            'dust',
          );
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
      f.wallBounceArmed = false;
    }
  }
  const rawX = f.x;
  if (
    f.wallBounceArmed &&
    (f.action === 'hitstun' || f.action === 'stunned') &&
    (rawX <= STAGE_LEFT + 6 || rawX >= STAGE_RIGHT - 6)
  ) {
    f.wallBounceArmed = false;
    const opp = f.id === 'p1' ? state.p2 : state.p1;
    const atkTracker = f.id === 'p1' ? state.p2Combo : state.p1Combo;
    if (!atkTracker.wallBounceUsed) {
      atkTracker.wallBounceUsed = true;
      const inward: 1 | -1 = rawX <= STAGE_LEFT + 6 ? 1 : -1;
      const wallX = inward === 1 ? STAGE_LEFT + 4 : STAGE_RIGHT - 4;
      f.x = wallX + inward * 8;
      f.vx = inward * 245;
      f.vy = -445;
      f.grounded = false;
      f.y = Math.min(f.y, FLOOR_Y - 14);
      if (f.action === 'hitstun') {
        f.actionDuration = Math.max(f.actionDuration, f.actionTime + 0.56);
      } else {
        f.stunTimer = Math.max(f.stunTimer, 0.56);
      }
      if (atkTracker.isActive) {
        atkTracker.linkTimer = Math.max(atkTracker.linkTimer, 0.56);
        atkTracker.linkMaxDuration = Math.max(atkTracker.linkMaxDuration, 0.56);
      }
      state.shakeTimer = Math.max(state.shakeTimer, 0.16);
      state.shakeIntensity = Math.max(state.shakeIntensity, 7);
      sound.playWallBounce();
      pushParticle(state, wallX, f.y - 95, 0, 0, 38, '#fde047', 0.95, 0.3, 0.3, 0, 'ring');
      spawnSparks(state, wallX, f.y - 95, '#fde047', 16, 380, 'spark');
      spawnFloatingText(state, wallX + inward * 24, f.y - 172, 'WALL BOUNCE!', '#fde047', 1.12);
      triggerAnnouncerCallout(
        state,
        'wall_bounce',
        'WALL BOUNCE!',
        `${opp.name} · Corner Follow-Up Open!`,
        1.15,
      );
      return;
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
    (p1.action === 'surge' && (p1.style === 'fire' || p1.style === 'metal' || p1.style === 'venom') && p1.attackPhase === 'active') ||
    (p2.action === 'surge' && (p2.style === 'fire' || p2.style === 'metal' || p2.style === 'venom') && p2.attackPhase === 'active') ||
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

  const minDist = (p1.scale ?? 1) >= 1.2 || (p2.scale ?? 1) >= 1.2 ? 68 : 56;
  const dx = p2.x - p1.x;
  const absDx = Math.abs(dx);
  if (absDx < minDist) {
    const overlap = (minDist - absDx) * 0.5;
    const dir = dx >= 0 ? 1 : -1;
    p1.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, p1.x - dir * overlap));
    p2.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, p2.x + dir * overlap));
    // If one fighter is pinned at a corner wall, push the other away by remaining overlap
    const remaining = minDist - Math.abs(p2.x - p1.x);
    if (remaining > 0.01) {
      if (p1.x <= STAGE_LEFT + 0.01 || p1.x >= STAGE_RIGHT - 0.01) {
        p2.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, p2.x + dir * remaining));
      } else if (p2.x <= STAGE_LEFT + 0.01 || p2.x >= STAGE_RIGHT - 0.01) {
        p1.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, p1.x - dir * remaining));
      }
    }
  }
}

function shouldTriggerSlowMoFinisher(
  state: GameState,
  attacker: Fighter,
  defender: Fighter,
): boolean {
  if (state.mode === 'training') return false;
  if (defender.hp > 0) return false;
  if (state.koFinisherCam !== null) return false;
  if (state.crew?.active) {
    const defTeam = defender.id === 'p1' ? state.crew.p1Team : state.crew.p2Team;
    const defIdx = defender.id === 'p1' ? state.crew.p1Index : state.crew.p2Index;
    const hasSurvivor = defTeam.some((m, idx) => idx !== defIdx && !m.defeated);
    return !hasSurvivor;
  }
  if (state.mode === 'survival' && attacker.id === 'p1') return false;
  return attacker.roundsWon + 1 >= state.roundsToWin;
}

function triggerSlowMotionFinisher(
  state: GameState,
  impactX: number,
  impactY: number,
  style: ElementStyle,
  winnerId: 'p1' | 'p2' = 'p1',
  isSurgeKO = false,
) {
  const spec = FIGHTER_SPECS[style];
  const duration = isSurgeKO ? 0.85 : KO_FINISHER_CAM_DURATION;
  state.slowMoTimer = duration;
  state.slowMoDuration = duration;
  state.cameraTargetZoom = isSurgeKO ? 1.48 : 1.42;
  state.cameraFocusX = impactX;
  state.cameraFocusY = impactY;
  state.koFinisherCam = {
    timer: duration,
    duration,
    focusX: impactX,
    focusY: impactY,
    winnerId,
    accent: spec.accentPrimary,
    flashTimer: isSurgeKO ? 0.28 : 0.18,
    isSurgeKO,
    style,
  };

  if (isSurgeKO) {
    sound.playSurgeFinisher(style);
    pushParticle(state, impactX, impactY, 0, 0, 74, spec.accentSecondary, 1, 0.5, 0.5, 0, 'ring');
    pushParticle(state, impactX, impactY, 0, 0, 46, '#ffffff', 0.96, 0.36, 0.36, 0, 'ring');
    spawnSparks(state, impactX, impactY, spec.accentPrimary, 32, 620, style === 'water' || style === 'ice' ? 'droplet' : style === 'wind' ? 'wind' : 'spark');
  } else {
    // Bright expanding elemental shockwave rings
    pushParticle(state, impactX, impactY, 0, 0, 52, spec.accentSecondary, 1, 0.45, 0.45, 0, 'ring');
    pushParticle(state, impactX, impactY, 0, 0, 30, spec.accentPrimary, 0.95, 0.35, 0.35, 0, 'ring');
    spawnSparks(state, impactX, impactY, spec.accentSecondary, 26, 540, 'spark');
  }
}

function addEnergyWithEnchantment(
  f: Fighter,
  baseAmount: number,
  extraMult = 1,
  state?: GameState,
) {
  const mutatorMult = state?.mutator === 'hyper_surge' ? 3 : 1;
  const mult =
    (hasActiveWeaponEnchantment(state, f, 'overcharge') ? 1.3 : 1) *
    extraMult *
    mutatorMult;
  const scaled = baseAmount * 0.6 * mult;
  const gain =
    baseAmount > 0 ? Math.max(1, Math.round(scaled)) : Math.round(scaled);
  f.energy = Math.min(f.maxEnergy, f.energy + gain);
}

function spawnLifestealParticles(state: GameState, attacker: Fighter) {
  for (let i = 0; i < 10; i++) {
    pushParticle(
      state,
      attacker.x + (fxRandom(state) - 0.5) * 40,
      attacker.y - 30 - fxRandom(state) * 80,
      (fxRandom(state) - 0.5) * 36,
      -115 - fxRandom(state) * 90,
      2.5 + fxRandom(state) * 2.5,
      i % 2 === 0 ? '#ef4444' : '#fca5a5',
      0.95,
      0.45 + fxRandom(state) * 0.25,
      0.7,
      -160,
      'ember',
    );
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

  const p1Keen = hasActiveWeaponEnchantment(state, p1, 'keen_edge');
  const p2Keen = hasActiveWeaponEnchantment(state, p2, 'keen_edge');

  if (p1Keen !== p2Keen) {
    const winner = p1Keen ? p1 : p2;
    const loser = p1Keen ? p2 : p1;
    const winDir: 1 | -1 = loser.x >= winner.x ? 1 : -1;

    const sep = Math.abs(p2.x - p1.x);
    if (sep < 104) {
      const pushOut = 104 - sep;
      loser.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, loser.x + winDir * pushOut));
    }
    winner.clashPushTimer = 0.08;
    winner.clashPushVx = -winDir * 110;
    winner.energy = Math.min(winner.maxEnergy, winner.energy + CLASH_ENERGY_BONUS);
    winner.critEyeFlashTimer = Math.max(winner.critEyeFlashTimer, 0.28);

    loser.clashPushTimer = 0.24;
    loser.clashPushVx = winDir * 440;
    loser.action = 'stunned';
    loser.stunTimer = Math.max(loser.stunTimer, 0.34);
    loser.actionTime = 0;
    loser.guardPoise = Math.max(0, loser.guardPoise - 34);
    if (
      loser.guardPoise <= 0 &&
      !(state.mode === 'training' && state.training.dummyBehavior === 'block_always')
    ) {
      loser.guardPoise = loser.maxGuardPoise * 0.65;
      loser.poiseCrackWarned = false;
      loser.stunTimer = Math.max(loser.stunTimer, 0.72);
      spawnFloatingText(state, loser.x, loser.y - 208, 'GUARD BREAK!', '#fbbf24', 1.08);
    }

    state.hitStopTimer = 0.095;
    state.shakeTimer = 0.2;
    state.shakeIntensity = 8.5;
    sound.playClash();
    pushParticle(state, clashX, clashY, 0, 0, 36, '#fde68a', 0.98, 0.3, 0.3, 0, 'ring');
    spawnSparks(state, clashX, clashY, '#fde68a', 18, 560, 'spark');
    spawnSparks(state, clashX, clashY, '#ffffff', 12, 480, 'spark');
    spawnFloatingText(state, clashX, clashY - 38, 'KEEN CLASH!', '#fde68a', 1.18);
    triggerHaptic(24);
    return;
  }

  // Smooth symmetrical push-apart back to neutral spacing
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

  pushParticle(state, clashX, clashY, 0, 0, 32, '#ffffff', 0.95, 0.28, 0.28, 0, 'ring');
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
  triggerHaptic(20);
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
  const pools = getStatePools(state);
  state.droppedWeapons.push(
    acquireDroppedWeapon(
      pools,
      state.nextEntityId++,
      defender.style,
      pose.frontHand.x,
      pose.frontHand.y,
      knockDir * (165 + fxRandom(state) * 65),
      -560,
      0,
      knockDir * 13.5,
      defender.facing,
      6.0,
      6.0,
      0,
      defender.weaponStyle,
    ),
  );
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
  isThrowMove = false,
  assistStyleOverride?: ElementStyle,
) {
  const spec = FIGHTER_SPECS[assistStyleOverride ?? attacker.style];
  const defenderWasGrounded = defender.grounded;
  const isKick =
    !isProjectile &&
    !isCounterSlash &&
    (isKickAction(attacker.action) || attacker.action === 'wakeup_kick');
  const isUnarmedHandStrike =
    !isSurge &&
    !isProjectile &&
    !isCounterSlash &&
    !isKick &&
    (attacker.disarmTimer > 0 || state.mutator === 'bare_knuckle');
  const isIronFistStrike =
    !isSurge &&
    !isCounterSlash &&
    attacker.perks.includes('iron_fist') &&
    (isKick || isUnarmedHandStrike || isThrowMove);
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

  // Yuki Skill 2: Glacial Mirror Flurry reflects non-Surge hits, chills & launches 3-hit freezing counter-combo
  if (!isSurge && !isCounterSlash && defender.glacialMirrorTimer > 0) {
    defender.glacialMirrorTimer = 0;
    defender.glacialMirrorFlashTimer = 0.45;
    defender.invulnTimer = Math.max(defender.invulnTimer, 0.34);
    attacker.chillTimer = Math.max(attacker.chillTimer, CHILL_DURATION);
    sound.playGlacialShatter();
    pushParticle(state, defender.x, defender.y - 90, 0, 0, 40, '#38bdf8', 0.96, 0.3, 0.3, 0, 'ring');
    spawnSparks(state, defender.x, defender.y - 90, '#bae6fd', 22, 440, 'droplet');
    spawnFloatingText(
      state,
      defender.x,
      defender.y - 208,
      'GLACIAL COUNTER!',
      '#7dd3fc',
      1.12,
    );
    if (defender.action === 'skill' && defender.activeSkillSlot === 2) {
      const steps = FIGHTER_COMBO_SKILLS[defender.style][2].steps;
      defender.activeSkillCounterTriggered = true;
      defender.activeSkillUsingFallback = false;
      defender.activeSkillStepIndex = 0;
      defender.facing = attacker.x >= defender.x ? 1 : -1;
      if (steps.length > 0) {
        enterSignatureSkillStep(state, defender, attacker, steps[0]);
      }
    }
    return;
  }

  // Kazan Skill 3: Cinder Counter-Flurry deflects incoming non-Surge strike and unleashes 4-hit counter combo
  if (!isSurge && !isCounterSlash && defender.counterStanceTimer > 0) {
    defender.counterStanceTimer = 0;
    defender.counterFlashTimer = 0.45;
    defender.invulnTimer = Math.max(defender.invulnTimer, 0.36);
    sound.playEmberCounterTrigger();
    spawnSparks(state, defender.x, defender.y - 96, '#ff6a1f', 24, 480, 'ember');
    spawnFloatingText(
      state,
      defender.x,
      defender.y - 208,
      'CINDER COUNTER!',
      '#ffb830',
      1.16,
    );
    if (defender.action === 'skill' && defender.activeSkillSlot === 3) {
      const steps = FIGHTER_COMBO_SKILLS[defender.style][3].steps;
      defender.activeSkillCounterTriggered = true;
      defender.activeSkillUsingFallback = false;
      defender.activeSkillStepIndex = 0;
      defender.facing = attacker.x >= defender.x ? 1 : -1;
      if (steps.length > 0) {
        enterSignatureSkillStep(state, defender, attacker, steps[0]);
      }
    }
    return;
  }

  const holdingAway = isHoldingAway(defender, defenderInput);
  const holdingForward =
    (defender.facing === 1 && defenderInput.right && !defenderInput.left) ||
    (defender.facing === -1 && defenderInput.left && !defenderInput.right);
  const activeSkillSteps = attacker.action === 'skill' ? getActiveSkillSteps(attacker) : null;
  const currentSkillStep = activeSkillSteps?.[attacker.activeSkillStepIndex];
  const isOverheadOrHeavy =
    !isProjectile &&
    !isCounterSlash &&
    !isLowSweep &&
    ((attacker.action === 'attack_heavy' && attacker.attackVariant !== 'down') ||
      attacker.action === 'kick_jump' ||
      attacker.action === 'kick_wall_jump' ||
      (attacker.action === 'attack_light' && attacker.attackVariant === 'air') ||
      Boolean(currentSkillStep?.isOverhead));

  const isNonSparringDummy =
    state.mode === 'training' &&
    defender.isAI &&
    state.training.dummyBehavior !== 'sparring';
  const defenderIsCrouching =
    defender.action === 'crouch' ||
    ((defender.action === 'idle' || defender.action === 'block') &&
      defenderInput.down);
  const defenderStandingAutoGuard =
    defender.action === 'block' ||
    defender.action === 'idle' ||
    (defender.action === 'walk' && holdingAway && !holdingForward);

  let guardingHighOrLow = false;
  if (isNonSparringDummy) {
    const behavior = state.training.dummyBehavior;
    if (behavior === 'block_always') {
      guardingHighOrLow = true;
    } else if (behavior === 'block_after_first') {
      guardingHighOrLow = state.ai.dummyBlockHoldTimer > 0;
    } else if (behavior === 'crouch') {
      guardingHighOrLow = isLowSweep;
    } else {
      guardingHighOrLow = false;
    }
  } else if (defenderIsCrouching) {
    guardingHighOrLow = !isOverheadOrHeavy;
  } else if (defenderStandingAutoGuard) {
    guardingHighOrLow = !isLowSweep;
  }

  const canBlock =
    !isSurge &&
    !isCounterSlash &&
    defender.grounded &&
    defender.action !== 'intro' &&
    defender.action !== 'ko' &&
    defender.action !== 'victory' &&
    defender.action !== 'dash' &&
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

    const attackerRes = getFighterResonanceMods(state, attacker.id);
    const defenderRes = getFighterResonanceMods(state, defender.id);
    const crackedPoiseMult =
      defender.crackedGuardTimer > 0
        ? 1 + ELEMENTAL_STATUS_DURATIONS.crackedPoiseReduction * (defender.debuffPotency || 1)
        : 1;
    const rawChip = isProjectile
      ? 0
      : Math.max(
          1,
          Math.round(damage * 0.2 * defenderRes.chipDamageMult * crackedPoiseMult),
        );
    const hasShockwaveGuard = defender.perks.includes('shockwave_guard');
    const chip = hasShockwaveGuard
      ? Math.max(0, Math.round(rawChip * 0.5))
      : rawChip;
    defender.hp = Math.max(0, defender.hp - chip);
    if (defender.id === 'p1' && chip > 0) {
      state.bountyTracker.p1TookGuardChipThisRound = true;
    }
    const poiseDamageBase = isProjectile
      ? Math.max(4, Math.round(damage * 0.55 * crackedPoiseMult))
      : attacker.action === 'attack_heavy' || attacker.action === 'skill'
        ? Math.max(12, Math.round(damage * 1.45 * crackedPoiseMult))
        : Math.max(7, Math.round(damage * 0.9 * crackedPoiseMult));
    const poiseAfterIronFist = isIronFistStrike
      ? Math.max(2, Math.round(poiseDamageBase * 1.2))
      : poiseDamageBase;
    const poiseDamage = hasShockwaveGuard
      ? Math.max(2, Math.round(poiseAfterIronFist * 0.75))
      : poiseAfterIronFist;
    defender.guardPoise = Math.max(0, defender.guardPoise - poiseDamage);
    const poisedToBreak =
      defender.guardPoise <= 0 &&
      !(state.mode === 'training' && state.training.dummyBehavior === 'block_always');

    const triggersCrackedBreak =
      poisedToBreak ||
      (!isProjectile &&
        defender.crackedGuardTimer > 0 &&
        (++defender.crackedGuardHits >= 2 ||
          attacker.action === 'attack_heavy' ||
          attacker.action === 'skill'));
    if (
      !triggersCrackedBreak &&
      defender.guardPoise < defender.maxGuardPoise * 0.25 &&
      !defender.poiseCrackWarned
    ) {
      defender.poiseCrackWarned = true;
      sound.playGuardPoiseCrack();
    }
    if (triggersCrackedBreak) {
      defender.crackedGuardHits = 0;
      defender.guardPoise = defender.maxGuardPoise * 0.65;
      defender.poiseCrackWarned = false;
      defender.action = 'stunned';
      defender.stunTimer = Math.max(defender.stunTimer, poisedToBreak ? 0.72 : 0.55);
      defender.attackPhase = 'none';
      defender.vx = knockDir * knockback * 0.62;
      state.hitStopTimer = 0.068;
      sound.playGlacialShatter();
      pushParticle(state, impactX, impactY, 0, 0, 36, '#fbbf24', 0.95, 0.28, 0.28, 0, 'ring');
      spawnSparks(state, impactX, impactY, '#fbbf24', 12, 340, 'spark');
      spawnFloatingText(
        state,
        defender.x,
        defender.y - 186,
        'GUARD BREAK!',
        '#fbbf24',
        1.08,
      );
    } else {
      defender.action = defenderIsCrouching ? 'crouch' : 'block';
      defender.blockFlashTimer = 0.16;
      defender.vx =
        knockDir * knockback * (isProjectile ? 0.26 : 0.38 * crackedPoiseMult);
      if (hasShockwaveGuard && !isProjectile) {
        attacker.clashPushTimer = 0.12;
        attacker.clashPushVx = -knockDir * 170;
      }
      state.hitStopTimer = 0.044;
      sound.playBlock();
      spawnSparks(state, impactX, impactY, '#fde68a', 10, 290, 'spark');
      spawnFloatingText(
        state,
        defender.x,
        defender.y - 168,
        isProjectile ? 'BLOCKED' : chip > 0 ? `-${chip} GUARD` : 'GUARDED',
        '#fde68a',
        0.78,
      );
    }
    if (
      attacker.style === 'void' &&
      !isProjectile &&
      !isCounterSlash &&
      (attacker.action === 'attack_heavy' || attacker.action === 'skill') &&
      defender.energy > 0
    ) {
      const drained = Math.min(defender.energy, 2);
      defender.energy = Math.max(0, defender.energy - drained);
      spawnSparks(state, defender.x, defender.y - 96, '#e11d48', 8, 260, 'ember');
      spawnFloatingText(
        state,
        defender.x,
        defender.y - 190,
        '-2% ECLIPSE',
        '#e11d48',
        0.84,
      );
    }

    defender.comboStep = 1;
    defender.comboLinkTimer = 0;
    const soakedBlockBonus =
      defender.soakedTimer > 0
        ? 1 + ELEMENTAL_STATUS_DURATIONS.soakedSurgeGainBonus * (defender.debuffPotency || 1)
        : 1;
    addEnergyWithEnchantment(
      attacker,
      energyOnBlock * soakedBlockBonus,
      attackerRes.energyGainMult,
      state,
    );
    addEnergyWithEnchantment(
      defender,
      isProjectile ? 2 : 4,
      defenderRes.energyGainMult,
      state,
    );
    if (
      state.mode === 'training' &&
      state.training.showHitAdvantage &&
      attacker.id === 'p1' &&
      !isMultiHitTick
    ) {
      const blockStun = triggersCrackedBreak
        ? Math.max(0, defender.stunTimer)
        : Math.max(0, defender.blockFlashTimer);
      const remAtk = Math.max(0, attacker.actionDuration - attacker.actionTime);
      const blockAdv = Math.round((blockStun - remAtk) * 60);
      state.frameAdvantageSeq += 1;
      state.lastFrameAdvantage = {
        seq: state.frameAdvantageSeq,
        frames: blockAdv,
        x: impactX,
        y: Math.max(120, Math.min(FLOOR_Y - 120, impactY - 68)),
        isBlock: true,
      };
    }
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
      hasActiveWeaponEnchantment(state, defender, 'iron_will') &&
      defender.action === 'attack_heavy' &&
      defender.attackPhase === 'windup' &&
      defender.ironWillCooldown <= 0;

    const raidShieldPoise = Boolean(
      state.raid?.active &&
        defender.id === 'p2' &&
        state.raid.shield > 0 &&
        !isSurge,
    );
    const raidPhase2Poise = Boolean(
      state.raid?.active &&
        state.bossPhase2Awakened &&
        defender.id === 'p2' &&
        !isSurge &&
        defender.action === 'attack_heavy' &&
        defender.attackPhase === 'windup',
    );
    const hasPoise =
      earthStancePoise ||
      ironWillPoise ||
      hasStoneArmor ||
      raidShieldPoise ||
      raidPhase2Poise;
    const wasInWindup = defender.attackPhase === 'windup';
    const isCounterHit = !hasPoise && !isProjectile && !isCounterSlash && wasInWindup;
    const isFirstStrike =
      !hasPoise && state.mode !== 'training' && !state.firstStrikeAwarded;

    if (isFirstStrike) {
      state.firstStrikeAwarded = true;
      attacker.energy = Math.min(attacker.maxEnergy, attacker.energy + 5);
    }

    // Critical Hit calculation on unblocked melee/kick strikes (disabled while Dazzled)
    let isCrit = false;
    if (
      !isSurge &&
      !isProjectile &&
      !isCounterSlash &&
      !hasPoise &&
      attacker.dazzleTimer <= 0
    ) {
      const baseCrit =
        attacker.action === 'attack_heavy' || isComboFinisher
          ? CRIT_CHANCE_HEAVY
          : CRIT_CHANCE_LIGHT;
      const windupBonus = wasInWindup ? CRIT_WINDUP_BONUS : 0;
      const bleedCritBonus =
        defender.bleedTimer > 0
          ? ELEMENTAL_STATUS_DURATIONS.bleedCritBonus * (defender.debuffPotency || 1)
          : 0;
      const critChance =
        state.mode === 'training' && state.training.forceCritDisarm
          ? 1
          : Math.min(1, baseCrit + windupBonus + bleedCritBonus);
      isCrit = simRandom(state) < critChance;
    }

    const hasKeenEdge =
      !isSurge &&
      !isProjectile &&
      !isCounterSlash &&
      !isKick &&
      hasActiveWeaponEnchantment(state, attacker, 'keen_edge');
    const headMult =
      isHeadHit && !isSurge && !isProjectile
        ? HEAD_HIT_MULTIPLIER * (hasKeenEdge ? 1.2 : 1)
        : 1;
    const critMult = isCrit
      ? CRIT_DAMAGE_MULTIPLIER * (hasKeenEdge ? 1.2 : 1)
      : 1;
    const counterMult = isCounterHit ? 1.1 : 1;
    const headhunterMult =
      attacker.perks.includes('headhunter') && (isHeadHit || isCrit) ? 1.2 : 1;
    const ironGripMult =
      !isSurge &&
      !isProjectile &&
      !isCounterSlash &&
      attacker.perks.includes('iron_grip') &&
      (isKick || attacker.disarmTimer > 0 || state.mutator === 'bare_knuckle')
        ? 1.3
        : 1;
    const ironFistDmgMult = isIronFistStrike ? 1.25 : 1;
    const conduitDebuffBonusMult =
      hasActiveWeaponEnchantment(state, attacker, 'elemental_conduit') &&
      hasActiveElementalDebuff(defender)
        ? 1.15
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

    const attackerRes = getFighterResonanceMods(state, attacker.id);
    const defenderRes = getFighterResonanceMods(state, defender.id);
    const raidOutMult =
      state.raid?.active && attacker.id === 'p2'
        ? RAID_DIFFICULTY_META[state.raid.difficulty].damageMult
        : 1;
    const raidInMult =
      state.raid?.active && defender.id === 'p2'
        ? state.raid.shield > 0
          ? 0.65
          : state.raid.staggerTimer > 0
            ? 1.35
            : 1
        : 1;

    const crackedDmgMult =
      defender.crackedGuardTimer > 0 &&
      (attacker.action === 'attack_heavy' || attacker.action === 'skill')
        ? 1 + ELEMENTAL_STATUS_DURATIONS.crackedHeavySkillBonus * (defender.debuffPotency || 1)
        : 1;
    const dazzleOutMult =
      attacker.dazzleTimer > 0
        ? Math.max(0.45, 1 - ELEMENTAL_STATUS_DURATIONS.dazzleDamagePenalty * (attacker.debuffPotency || 1))
        : 1;
    const meltdownVulnMult =
      defender.meltdownTimer > 0
        ? 1 + ELEMENTAL_STATUS_DURATIONS.meltdownDamageVuln * (defender.debuffPotency || 1)
        : 1;

    let finalDamage = Math.max(
      1,
      Math.round(
        damage *
          headMult *
          critMult *
          counterMult *
          headhunterMult *
          ironGripMult *
          ironFistDmgMult *
          conduitDebuffBonusMult *
          stoneArmorMult *
          crackedDmgMult *
          dazzleOutMult *
          meltdownVulnMult *
          comboScale *
          attackerRes.damageMult *
          raidOutMult *
          raidInMult,
      ),
    );
    if (
      !hasPoise &&
      !isMultiHitTick &&
      state.mutator === 'sudden_death' &&
      state.mode !== 'training'
    ) {
      finalDamage = Math.max(finalDamage, defender.hp);
    }

    // Weapon Disarm check: unblocked Critical Head Hit or Critical Heavy Attack on an armed opponent
    let triggeredDisarm = false;
    if (
      state.mutator !== 'bare_knuckle' &&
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
      if (simRandom(state) < disarmProb) {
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

    // Eclipse Raid Boss armor shield break & phase transitions
    if (state.raid?.active && defender.id === 'p2' && state.raid.shield > 0) {
      const shieldBonus =
        isSurge
          ? 1.9
          : attacker.action === 'attack_heavy'
            ? 1.6
            : attacker.action === 'skill'
              ? 1.45
              : 0.7;
      const crackedShieldMult =
        defender.crackedGuardTimer > 0
          ? 1 + ELEMENTAL_STATUS_DURATIONS.crackedPoiseReduction
          : 1;
      const shieldDmg = Math.max(
        1,
        Math.round(damage * shieldBonus * crackedShieldMult),
      );
      state.raid.shield = Math.max(0, state.raid.shield - shieldDmg);
      if (state.raid.shield === 0) {
        state.raid.staggerTimer = 3.0;
        state.raid.shatteredOnce = true;
        state.bountyTracker.p1ShatteredRaidShield = true;
        defender.action = 'stunned';
        defender.stunTimer = 3.0;
        defender.attackPhase = 'none';
        defender.activeSkillSlot = null;
        defender.vx = knockDir * 190;
        state.hitStopTimer = 0.09;
        state.shakeTimer = 0.28;
        state.shakeIntensity = 9;
        sound.playGlacialShatter();
        const rSpec = RAID_BOSS_SPECS[state.raid.bossId];
        pushParticle(state, defender.x, defender.y - 120, 0, 0, 72, rSpec.accentSecondary, 1, 0.4, 0.4, 0, 'ring');
        pushParticle(state, defender.x, defender.y - 120, 0, 0, 112, rSpec.accentPrimary, 0.72, 0.48, 0.48, 0, 'ring');
        // Shattering armor-shield crystalline fragments
        for (let sIdx = 0; sIdx < 12; sIdx++) {
          const ang = (sIdx / 12) * Math.PI * 2 + (fxRandom(state) - 0.5) * 0.28;
          const spd = 240 + fxRandom(state) * 280;
          pushParticle(
            state,
            defender.x + Math.cos(ang) * 34,
            defender.y - 120 + Math.sin(ang) * 52,
            Math.cos(ang) * spd + knockDir * 70,
            Math.sin(ang) * spd - 140,
            5 + fxRandom(state) * 4.5,
            sIdx % 2 === 0 ? rSpec.accentSecondary : '#ffffff',
            0.96,
            0.48 + fxRandom(state) * 0.22,
            0.7,
            780,
            'spark',
          );
        }
        spawnSparks(state, defender.x, defender.y - 120, rSpec.accentSecondary, 18, 480, 'spark');
        spawnFloatingText(
          state,
          defender.x,
          defender.y - 255,
          'SHIELD SHATTERED!',
          '#fde047',
          1.32,
        );
      }
    }

    defender.hp = Math.max(0, defender.hp - finalDamage);
    if (state.raid?.active && defender.id === 'p2' && defender.hp > 0) {
      const hpRatio = defender.hp / defender.maxHp;
      const targetPhase: 1 | 2 | 3 =
        hpRatio <= 0.33 ? 3 : hpRatio <= 0.66 ? 2 : 1;
      if (targetPhase > state.raid.phase) {
        state.raid.phase = targetPhase;
        state.raid.shield = state.raid.maxShield;
        state.raid.staggerTimer = 0;
        state.raid.phaseFlashTimer = 0.7;
        const rSpec = RAID_BOSS_SPECS[state.raid.bossId];
        sound.playGong(false, true);
        state.shakeTimer = 0.3;
        state.shakeIntensity = 10;
        pushParticle(state, defender.x, defender.y - 115, 0, 0, 86, rSpec.accentPrimary, 0.98, 0.45, 0.45, 0, 'ring');
        spawnFloatingText(
          state,
          defender.x,
          defender.y - 265,
          `PHASE ${targetPhase}! ARMOR RESTORED`,
          rSpec.accentSecondary,
          1.26,
        );
      }
    }

    // Boss Phase-2 Awakening (<= 50% HP once per match for Sovereign Kurai & Eclipse Raid Titans)
    if (
      defender.id === 'p2' &&
      defender.hp > 0 &&
      defender.hp <= defender.maxHp * 0.5 &&
      !state.bossPhase2Awakened &&
      ((state.isBossMatch && !state.raid?.active && defender.style === 'void') ||
        Boolean(state.raid?.active))
    ) {
      state.bossPhase2Awakened = true;
      state.bossPhase2Timer = 0.85;
      state.weatherPreset = 'eclipse';
      state.slowMoTimer = 0.85;
      state.slowMoDuration = 0.85;
      state.cameraTargetZoom = 1.24;
      state.cameraFocusX = defender.x;
      state.cameraFocusY = defender.y - 110;
      state.hitStopTimer = 0.1;
      state.shakeTimer = 0.36;
      state.shakeIntensity = 11;
      sound.playGong(true, true);
      const ringCol = state.raid?.active
        ? RAID_BOSS_SPECS[state.raid.bossId].accentPrimary
        : '#e11d48';
      pushParticle(state, defender.x, defender.y - 110, 0, 0, 68, ringCol, 1, 0.45, 0.45, 0, 'ring');
      pushParticle(state, defender.x, defender.y - 110, 0, 0, 118, '#a855f7', 0.85, 0.52, 0.52, 0, 'ring');
      spawnSparks(state, defender.x, defender.y - 110, ringCol, 22, 500, 'ember');
      spawnFloatingText(
        state,
        defender.x,
        defender.y - 240,
        'PHASE II • AWAKENED',
        '#fda4af',
        1.28,
      );
    }

    // Dojo Bounty hit tracking for P1
    if (attacker.id === 'p1') {
      state.bountyTracker.p1LastHitWasSurge = isSurge;
      if (attacker.action === 'skill') {
        if (attacker.activeSkillSlot === 1) state.bountyTracker.p1LandedSkill1 = true;
        else if (attacker.activeSkillSlot === 2) state.bountyTracker.p1LandedSkill2 = true;
        else if (attacker.activeSkillSlot === 3) state.bountyTracker.p1LandedSkill3 = true;
      }
    }

    // Cracked Guard earth-fracture impact ticks when struck
    if (defender.crackedGuardTimer > 0) {
      spawnSparks(state, impactX, impactY, '#f59e0b', 4, 180, 'spark');
    }

    // Volt • Static Shock: every 2nd hit triggers a micro-paralyze jolt + arc damage
    if (defender.shockTimer > 0 && defender.hp > 0) {
      defender.shockHitCount += 1;
      if (defender.shockHitCount % 2 === 0) {
        const shockDmg = Math.round(
          ELEMENTAL_STATUS_DURATIONS.shockArcDamage * (defender.debuffPotency || 1),
        );
        defender.hp = Math.max(0, defender.hp - shockDmg);
        if (!hasPoise) {
          stunDuration = Math.max(
            stunDuration,
            ELEMENTAL_STATUS_DURATIONS.shockJoltDuration * (defender.debuffPotency || 1),
          );
        }
        spawnSparks(state, impactX, impactY, '#fde047', 8, 340, 'spark');
        spawnFloatingText(
          state,
          defender.x,
          defender.y - 194,
          `JOLT +${shockDmg}`,
          '#fde047',
          0.84,
        );
      }
    }

    // Cross-Elemental Reactions (Normal Strikes, Signature Skills, Surges & Crew Tag Assists)
    let reactionKind: 'shatterstrike' | 'reaction' | null = null;
    if (!isCounterSlash && defender.hp > 0) {
      const isReactionHeavyOrSkill =
        attacker.action === 'attack_heavy' ||
        attacker.action === 'skill' ||
        isSurge ||
        Boolean(assistStyleOverride);
      reactionKind = tryTriggerCrossElementalReaction(
        state,
        attacker,
        defender,
        impactX,
        impactY,
        isReactionHeavyOrSkill,
        assistStyleOverride,
      );
      if (reactionKind === 'shatterstrike') {
        stunDuration = Math.max(stunDuration, 0.58);
      }
    }

    // Trigger Elemental Style Combat Effect on Signature Combo Skills, Heavy Finishers, Surges & Crew Tag Assists
    if (
      !isCounterSlash &&
      defender.hp > 0 &&
      (Boolean(assistStyleOverride) ||
        (!isProjectile &&
          (attacker.action === 'skill' ||
            attacker.action === 'attack_heavy' ||
            isSurge)))
    ) {
      applyElementalStyleEffect(
        state,
        attacker,
        defender,
        impactX,
        impactY,
        assistStyleOverride,
      );
    }

    defender.hitFlashTimer = 0.034;
    const soakedEnergyMult =
      defender.soakedTimer > 0
        ? 1 + ELEMENTAL_STATUS_DURATIONS.soakedSurgeGainBonus * (defender.debuffPotency || 1)
        : 1;
    addEnergyWithEnchantment(
      attacker,
      energyOnHit * soakedEnergyMult,
      attackerRes.energyGainMult,
      state,
    );
    addEnergyWithEnchantment(
      defender,
      isMultiHitTick ? 3 : isProjectile ? 5 : 9,
      defenderRes.energyGainMult,
      state,
    );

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
      pushParticle(state, defender.x, defender.y - 95, 0, 0, 42, '#a78bfa', 0.96, 0.36, 0.36, 0, 'ring');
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

    // Interactive stage props: heavy weapon strikes & Surges slice bamboo and sway edge lanterns
    if (isSurge || attacker.action === 'attack_heavy') {
      sliceNearbyBamboo(state, impactX, impactY, knockDir, isSurge ? 210 : 120);
      impulseNearbyLanterns(state, impactX, isSurge ? 3.5 : 2.1, isSurge ? 520 : 280);
    }

    // Combo Trials hit telemetry (training mode, P1 attacker only)
    if (state.mode === 'training' && attacker.id === 'p1' && !isMultiHitTick) {
      state.p1HitEventSeq += 1;
      state.lastP1HitEvent = {
        seq: state.p1HitEventSeq,
        action: attacker.action,
        attackVariant: attacker.attackVariant,
        comboStep: attacker.comboStep,
        isSurge,
        isSkill: attacker.action === 'skill',
        skillSlot: attacker.action === 'skill' ? (attacker.activeSkillSlot ?? undefined) : undefined,
        comboHits: state.p1Combo.hits,
        wasAirPursuit: !attacker.grounded && !defenderWasGrounded,
      };
    }
    }

    const effectiveHasPoise = hasPoise && reactionKind !== 'shatterstrike';
    const triggersSweepKnockdown =
      !effectiveHasPoise &&
      !isSurge &&
      !isProjectile &&
      !isCounterSlash &&
      defenderWasGrounded &&
      defender.hp > 0 &&
      (attacker.action === 'kick_sweep' ||
        attacker.action === 'kick_handstand_sweep' ||
        (attacker.action === 'attack_heavy' &&
          attacker.attackVariant === 'down'));

    if (effectiveHasPoise) {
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
      defender.activeSkillSlot = null;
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
        const applyDisarmStagger =
          triggeredDisarm && !defender.perks.includes('iron_fist');
        defender.vx = knockDir * (applyDisarmStagger ? Math.max(knockback, 310) : knockback);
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
          defender.actionDuration = applyDisarmStagger
            ? Math.max(hitstun, 0.36)
            : attacker.action === 'attack_heavy' && attacker.attackVariant === 'up'
              ? Math.max(hitstun, 0.56)
              : hitstun;
        }
        if (
          !isProjectile &&
          !isCounterSlash &&
          !isSurge &&
          !assistStyleOverride &&
          attacker.action === 'attack_heavy' &&
          attacker.attackVariant !== 'down' &&
          defender.hp > 0
        ) {
          defender.wallBounceArmed = true;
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
      if (isCrit) {
        fighterStats.criticalHits += 1;
        attacker.critEyeFlashTimer = 0.42;
      }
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
      if (defender.hp <= 0 || isSurge) {
        triggerHaptic(30);
      } else if (
        isComboFinisher ||
        (attacker.action === 'skill' && !isMultiHitTick)
      ) {
        triggerHaptic(20);
      } else if (attacker.action === 'attack_heavy' || isCrit) {
        triggerHaptic(12);
      }
      if (
        state.mode === 'training' &&
        state.training.showHitAdvantage &&
        attacker.id === 'p1' &&
        !isMultiHitTick
      ) {
        const remAtk = Math.max(
          0,
          attacker.actionDuration - attacker.actionTime,
        );
        const hitAdv = Math.round((remStun - remAtk) * 60);
        state.frameAdvantageSeq += 1;
        state.lastFrameAdvantage = {
          seq: state.frameAdvantageSeq,
          frames: hitAdv,
          x: impactX,
          y: Math.max(120, Math.min(FLOOR_Y - 120, impactY - 76)),
          isBlock: false,
        };
      }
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
          pushParticle(state, attacker.x, attacker.y - 95, 0, 0, 38, '#38bdf8', 0.9, 0.3, 0.3, 0, 'ring');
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
      hasActiveWeaponEnchantment(state, attacker, 'lifesteal') &&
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
      ? 0.135
      : isCrit
        ? isHeavy || isComboFinisher
          ? 0.12
          : 0.095
        : isMultiHitTick
          ? 0.022
          : isSurge
            ? 0.095
            : isHeavy || triggersSweepKnockdown || (isComboFinisher && attacker.action === 'skill')
              ? 0.08
              : 0.045;
    const hitstopScale = state.mutator === 'titans_scale' ? 1.35 : 1;
    state.hitStopTimer = (isCounterHit
      ? Math.min(0.16, baseHitStop + 0.026)
      : baseHitStop) * hitstopScale;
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
      pushParticle(state, impactX, impactY, 0, 0, 32, '#fef08a', 0.96, 0.26, 0.26, 0, 'ring');
      spawnSparks(state, impactX, impactY, '#fef08a', 18, 520, 'spark');
      spawnSparks(state, impactX, impactY, '#ffffff', 12, 460, 'spark');
      if (hasKeenEdge) {
        spawnSparks(state, impactX, impactY, '#fde68a', 8, 560, 'spark');
      }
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
  if (shouldTriggerSlowMoFinisher(state, attacker, defender)) {
    triggerSlowMotionFinisher(
      state,
      impactX,
      impactY,
      assistStyleOverride ?? attacker.style,
      attacker.id,
      isSurge,
    );
  }
}

function checkCombatHits(
  state: GameState,
  p1Input: InputState,
  p2Input: InputState,
) {
  // 1. Mid-Fight Weapon Clash detection (armed melee active vs armed melee active, excluding unarmed & Surges)
  const isBareKnuckle = state.mutator === 'bare_knuckle';
  const p1IsArmedMelee =
    !isBareKnuckle &&
    state.p1.disarmTimer <= 0 &&
    (state.p1.action === 'attack_light' || state.p1.action === 'attack_heavy') &&
    state.p1.attackPhase === 'active' &&
    !state.p1.hasHitCurrentAttack;
  const p2IsArmedMelee =
    !isBareKnuckle &&
    state.p2.disarmTimer <= 0 &&
    (state.p2.action === 'attack_light' || state.p2.action === 'attack_heavy') &&
    state.p2.attackPhase === 'active' &&
    !state.p2.hasHitCurrentAttack;

  if (p1IsArmedMelee && p2IsArmedMelee) {
    const b1 = getActiveHitbox(state.p1, isBareKnuckle);
    const b2 = getActiveHitbox(state.p2, isBareKnuckle);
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
    if (attacker.hasHitCurrentAttack || defender.action === 'ko') {
      continue;
    }
    const hitbox = getActiveHitbox(attacker, isBareKnuckle);
    if (!hitbox) continue;

    const bodyHurtbox = getHurtbox(defender);
    const headHurtbox = getHeadHurtbox(defender, state.elapsed, isBareKnuckle);
    const hitHead = rectsOverlap(hitbox, headHurtbox);
    const hitBody = rectsOverlap(hitbox, bodyHurtbox);
    if (!hitHead && !hitBody) continue;

    if (defender.invulnTimer > 0) {
      tryTriggerShadowReflex(state, defender);
      continue;
    }

    const isHeadHit = hitHead && attacker.action !== 'surge';
    const hitPointX = isHeadHit
      ? headHurtbox.x + headHurtbox.w * 0.5
      : undefined;
    const hitPointY = isHeadHit
      ? headHurtbox.y + headHurtbox.h * 0.5
      : undefined;

    attacker.hasHitCurrentAttack = true;
    const spec = FIGHTER_SPECS[attacker.style];
    const isDisarmed = attacker.disarmTimer > 0 || isBareKnuckle;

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
    } else if (attacker.action === 'surge' && attacker.style === 'metal') {
      const isFinalSlash = attacker.activeSkillStepIndex >= 2;
      applyDamageHit(
        state,
        attacker,
        defender,
        defInput,
        9,
        isFinalSlash ? spec.surge.knockback : 45,
        isFinalSlash ? spec.surge.hitstun : 0.24,
        0,
        0,
        true,
        0,
        undefined,
        undefined,
        !isFinalSlash,
      );
    } else if (attacker.action === 'surge' && attacker.style === 'venom') {
      const isFinalSlash = attacker.activeSkillStepIndex >= 3;
      applyDamageHit(
        state,
        attacker,
        defender,
        defInput,
        7,
        isFinalSlash ? spec.surge.knockback : 35,
        isFinalSlash ? spec.surge.hitstun : 0.22,
        0,
        0,
        true,
        0,
        undefined,
        undefined,
        !isFinalSlash,
      );
    }
  }

  // Projectiles / Elemental Surges
  for (const sw of state.shockwaves) {
    if (sw.hasHit || sw.hitsRemaining <= 0 || sw.hitCooldown > 0) continue;
    const owner = sw.ownerId === 'p1' ? state.p1 : state.p2;
    const target = sw.ownerId === 'p1' ? state.p2 : state.p1;
    const defInput = sw.ownerId === 'p1' ? p2Input : p1Input;
    if (target.action === 'ko') continue;

    const swRect = getShockwaveRect(sw);

    // Tactical throwing weapons can be deflected out of mid-air by a timed armed weapon swing
    if (sw.kind === 'throw_projectile') {
      if (target.invulnTimer <= 0) {
        const targetArmedSwing =
          !isBareKnuckle &&
          target.disarmTimer <= 0 &&
          (target.action === 'attack_light' || target.action === 'attack_heavy') &&
          target.attackPhase === 'active';
        if (targetArmedSwing) {
          const deflectBox = getActiveHitbox(target, isBareKnuckle);
          if (deflectBox && rectsOverlap(swRect, deflectBox)) {
            sw.hasHit = true;
            sw.life = 0;
            state.hitStopTimer = 0.045;
            sound.playDeflect();
            addEnergyWithEnchantment(target, 6, 1, state);
            pushParticle(state, sw.x, sw.y, 0, 0, 24, '#fef08a', 0.95, 0.22, 0.22, 0, 'ring');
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
      if (target.invulnTimer > 0) {
        tryTriggerShadowReflex(state, target);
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
        true,
      );
      continue;
    }

    const hurtbox = getHurtbox(target);
    if (!rectsOverlap(swRect, hurtbox)) continue;
    if (target.invulnTimer > 0) {
      tryTriggerShadowReflex(state, target);
      continue;
    }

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
      const iceMult = hasActiveWeaponEnchantment(state, owner, 'elemental_conduit')
        ? 1.25
        : 1;
      target.debuffPotency = hasActiveElementalDebuff(target)
        ? Math.max(target.debuffPotency || 1, iceMult)
        : iceMult;
      target.chillTimer = Math.max(target.chillTimer, CHILL_DURATION * iceMult);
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
    } else if (sw.kind === 'thorn_leaf') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.1);
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        sw.stunDuration,
        3,
        1,
        false,
        0,
        sw.x,
        sw.y,
        false,
        false,
        false,
        true,
      );
    } else if (sw.kind === 'thorn_root') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.16);
      target.grounded = false;
      target.y = Math.min(target.y, FLOOR_Y - 12);
      target.vy = -520;
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        0.54,
        0,
        0,
        true,
        0,
        sw.x,
        FLOOR_Y - 76,
      );
    } else if (sw.kind === 'blade_slash') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.12);
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        sw.stunDuration,
        2,
        1,
        sw.damage >= 7,
        0,
        sw.x,
        sw.y,
        false,
        false,
        false,
        true,
      );
    } else if (sw.kind === 'cinder_axe') {
      sw.hasHit = true;
      if (!sw.boomerangReturned) {
        sw.boomerangReturned = true;
        sw.vx = -sw.vx;
        sw.hasHit = false;
        sw.hitsRemaining = 1;
        sw.hitCooldown = 0.22;
      } else {
        sw.life = Math.min(sw.life, 0.08);
      }
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        sw.stunDuration,
        3,
        1,
        false,
        0,
        sw.x,
        sw.y,
        false,
        false,
        false,
        true,
      );
    } else if (sw.kind === 'magma_geyser') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.22);
      target.grounded = false;
      target.y = Math.min(target.y, FLOOR_Y - 14);
      target.vy = -440;
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        0.56,
        0,
        0,
        true,
        0,
        sw.x,
        FLOOR_Y - 120,
      );
    } else if (sw.kind === 'venom_wave') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.12);
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        sw.stunDuration,
        2,
        1,
        sw.damage >= 6,
        0,
        sw.x,
        sw.y,
        false,
        false,
        false,
        true,
      );
    } else if (sw.kind === 'astral_crescent') {
      sw.hasHit = true;
      sw.life = Math.min(sw.life, 0.12);
      applyDamageHit(
        state,
        owner,
        target,
        defInput,
        sw.damage,
        sw.knockback,
        sw.stunDuration,
        3,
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
        'Astral Crescent Wave',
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
  // Cleanly clear lingering combat orbs, shockwaves, hazards, mist zones, afterimages & trails on K.O.
  const endPools = getStatePools(state);
  clearPooledList(state.shockwaves, endPools.shockwaves, 32);
  clearPooledList(state.hazards, endPools.hazards, 24);
  clearPooledList(state.mistZones, endPools.mistZones, 20);
  clearPooledList(state.afterimages, endPools.afterimages, 32);
  clearPooledList(state.p1.weaponTrail, endPools.trails, 128);
  clearPooledList(state.p1.offhandTrail, endPools.trails, 128);
  clearPooledList(state.p1.kickTrail, endPools.trails, 128);
  clearPooledList(state.p2.weaponTrail, endPools.trails, 128);
  clearPooledList(state.p2.offhandTrail, endPools.trails, 128);
  clearPooledList(state.p2.kickTrail, endPools.trails, 128);
  state.p1.dynamicCancelSmearTimer = 0;
  state.p2.dynamicCancelSmearTimer = 0;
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
    if (!state.bountyTracker.p1TookGuardChipThisRound) {
      state.bountyTracker.p1WonRoundNoChip = true;
    }
    if (isMatchDecider && state.bountyTracker.p1LastHitWasSurge) {
      state.bountyTracker.p1FinishedWithSurge = true;
    }
    state.p1.roundsWon += 1;
    state.p2.action = 'ko';
    state.p2.actionTime = 0;
    if (state.slowMoTimer <= 0) {
      enterWinnerVictoryPose(state, state.p1, state.p2);
    }
    state.isPerfectRoundBanner = isPerfect;
    state.bannerText =
      state.mode === 'eclipse_raid'
        ? 'TITAN VANQUISHED!'
        : isPerfect
          ? 'PERFECT ROUND!'
          : reason;
    state.bannerSubtext =
      state.mode === 'eclipse_raid'
        ? `${p1Label} shattered ${state.p2.name}`
        : state.mode === 'survival'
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
    if (state.p1.hp <= 0) {
      state.p1.action = 'ko';
      state.p1.actionTime = 0;
    }
    if (state.p2.hp <= 0) {
      state.p2.action = 'ko';
      state.p2.actionTime = 0;
    }
    state.isPerfectRoundBanner = false;
    state.bannerText = reason === 'DOUBLE KO' ? 'DOUBLE KO' : 'DRAW';
    state.bannerSubtext = `Round ${state.roundNumber} tied`;
  }
  sound.playGong(true, state.isBossMatch);
}

export interface StepReplayOptions {
  isReplay?: boolean;
  onResolvedInputs?: (p1: InputState, p2: InputState) => void;
}

function snapshotFighterPrevVisualState(f: Fighter) {
  f.prevX = f.x;
  f.prevY = f.y;
  f.prevAction = f.action;
  f.prevActionTime = f.actionTime;
  f.prevActiveSkillVisualTime = f.activeSkillVisualTime;
}

function snapshotPrevVisualState(state: GameState) {
  state.prevElapsed = state.elapsed;
  state.prevStageElapsed = state.stageElapsed;
  state.prevCameraZoom = state.cameraZoom;
  state.prevCameraFocusX = state.cameraFocusX;
  state.prevCameraFocusY = state.cameraFocusY;

  snapshotFighterPrevVisualState(state.p1);
  snapshotFighterPrevVisualState(state.p2);

  const pArr = state.particles;
  for (let i = 0; i < pArr.length; i++) {
    const p = pArr[i];
    p.prevX = p.x;
    p.prevY = p.y;
  }

  const swArr = state.shockwaves;
  for (let i = 0; i < swArr.length; i++) {
    const sw = swArr[i];
    sw.prevX = sw.x;
  }

  const dwArr = state.droppedWeapons;
  for (let i = 0; i < dwArr.length; i++) {
    const dw = dwArr[i];
    dw.prevX = dw.x;
    dw.prevY = dw.y;
    dw.prevAngle = dw.angle;
  }

  const ftArr = state.floatingTexts;
  for (let i = 0; i < ftArr.length; i++) {
    const ft = ftArr[i];
    ft.prevX = ft.x;
    ft.prevY = ft.y;
  }

  const assistArr = state.activeAssists;
  for (let i = 0; i < assistArr.length; i++) {
    const a = assistArr[i];
    a.prevX = a.x;
    a.prevY = a.y;
  }

  if (state.superFreeze) {
    state.superFreeze.prevElapsed = state.superFreeze.elapsed;
    const sfParticles = state.superFreeze.particles;
    for (let i = 0; i < sfParticles.length; i++) {
      const p = sfParticles[i];
      p.prevX = p.x;
      p.prevY = p.y;
    }
  }
}

export function stepGame(
  state: GameState,
  playerInput: InputState,
  rawDt: number,
  p2InputOverride?: InputState,
  replayOptions?: StepReplayOptions,
) {
  snapshotPrevVisualState(state);
  const realDt = Math.min(0.05, Math.max(0, rawDt));

  // Interactive Surge Clash (Ult-vs-Ult tug-of-war)
  if (state.surgeClash) {
    const clash = state.surgeClash;
    clash.elapsed += realDt;
    clash.pulseTimer += realDt;
    state.stageElapsed += realDt;
    updateStageProps(state, realDt);

    state.cameraFocusX = ARENA_WIDTH * 0.5 + clash.balance * 42;
    state.cameraFocusY = FLOOR_Y - 108;
    state.cameraZoom += (1.14 - state.cameraZoom) * Math.min(1, realDt * 12);

    const emptyClashInput: InputState = {
      left: false,
      right: false,
      up: false,
      down: false,
      lightPressed: false,
      heavyPressed: false,
      kickPressed: false,
      grapplePressed: false,
      surgePressed: false,
      skill1Pressed: false,
      skill2Pressed: false,
      skill3Pressed: false,
      dashDir: 0,
      dodgePressed: false,
    };
    const isReplayClash = replayOptions?.isReplay === true;
    const p1ClashIn = isReplayClash
      ? playerInput
      : state.mode === 'ai_vs_ai'
        ? emptyClashInput
        : playerInput;
    const p2ClashIn = isReplayClash
      ? (p2InputOverride ?? emptyClashInput)
      : (state.mode === 'local_pvp' || state.mode === 'training') && p2InputOverride
        ? p2InputOverride
        : emptyClashInput;

    let p1Tapped = false;
    let p2Tapped = false;

    if (isReplayClash) {
      p1Tapped = hasAnyClashTap(p1ClashIn);
      p2Tapped = hasAnyClashTap(p2ClashIn);
    } else {
      if (state.p1.isAI) {
        clash.p1AiCooldown -= realDt;
        if (clash.p1AiCooldown <= 0) {
          p1Tapped = true;
          clash.p1AiCooldown = getAiClashInterval(state.ai1DifficultyLevel, state);
        }
      } else {
        p1Tapped = hasAnyClashTap(p1ClashIn);
      }
      if (state.p2.isAI) {
        clash.p2AiCooldown -= realDt;
        if (clash.p2AiCooldown <= 0) {
          p2Tapped = true;
          clash.p2AiCooldown = getAiClashInterval(state.ai2DifficultyLevel, state);
        }
      } else {
        p2Tapped = hasAnyClashTap(p2ClashIn);
      }
      replayOptions?.onResolvedInputs?.(
        {...emptyClashInput, lightPressed: p1Tapped},
        {...emptyClashInput, lightPressed: p2Tapped},
      );
    }

    if (p1Tapped) {
      clash.p1Taps += 1;
      clash.balance = Math.min(1, clash.balance + 0.085);
      state.shakeTimer = 0.08;
      state.shakeIntensity = 5;
      sound.playClash();
    }
    if (p2Tapped) {
      clash.p2Taps += 1;
      clash.balance = Math.max(-1, clash.balance - 0.085);
      state.shakeTimer = 0.08;
      state.shakeIntensity = 5;
      sound.playClash();
    }

    if (
      Math.abs(clash.balance) >= 1 ||
      clash.elapsed >= clash.duration
    ) {
      const winnerId: 'p1' | 'p2' =
        clash.balance > 0
          ? 'p1'
          : clash.balance < 0
            ? 'p2'
            : clash.p1Taps >= clash.p2Taps
              ? 'p1'
              : 'p2';
      const winner = winnerId === 'p1' ? state.p1 : state.p2;
      const loser = winnerId === 'p1' ? state.p2 : state.p1;
      const winSpec = FIGHTER_SPECS[winner.style];
      const pushDir: 1 | -1 = winnerId === 'p1' ? 1 : -1;

      state.surgeClash = null;
      state.cameraZoom = 1;
      state.cameraTargetZoom = 1;
      state.shakeTimer = 0.42;
      state.shakeIntensity = 16;

      winner.action = 'idle';
      winner.actionTime = 0;
      winner.invulnTimer = 0.45;
      loser.hp = Math.max(0, loser.hp - 28);
      loser.hitFlashTimer = 0.034;
      loser.action = 'knockdown';
      loser.knockdownPhase = 'trip';
      loser.knockdownSlammed = false;
      loser.knockdownWakeupChoice = 'none';
      loser.actionTime = 0;
      loser.actionDuration = 1.45;
      loser.vx = pushDir * 440;
      loser.vy = -340;
      loser.grounded = false;

      sliceNearbyBamboo(state, loser.x, FLOOR_Y - 110, pushDir, 360);
      impulseNearbyLanterns(state, loser.x, 4.8, 700);
      spawnSparks(state, loser.x, loser.y - 96, winSpec.accentSecondary, 30, 560, 'spark');
      pushParticle(state, loser.x, loser.y - 96, 0, 0, 72, winSpec.accentSecondary, 0.96, 0.42, 0.42, 0, 'ring');
      spawnFloatingText(
        state,
        ARENA_WIDTH * 0.5,
        FLOOR_Y - 220,
        `${winner.name} WINS CLASH! -28`,
        winSpec.accentSecondary,
        1.28,
      );
      sound.playGong(true, state.isBossMatch);
    }
    return;
  }

  // Full Battlefield Pause ("Super Freeze") for Elemental Surge activation
  if (state.superFreeze) {
    const sf = state.superFreeze;
    const actor = sf.actorId === 'p1' ? state.p1 : state.p2;
    const rival = sf.actorId === 'p1' ? state.p2 : state.p1;
    sf.elapsed += realDt;

    const isReplayMode = replayOptions?.isReplay === true;
    // Ult-vs-Ult Surge Clash window (250ms): rival pressing Surge triggers Clash!
    if (
      sf.elapsed <= SURGE_CLASH_WINDOW &&
      rival.energy >= rival.maxEnergy &&
      rival.action !== 'ko'
    ) {
      const rivalIn = sf.actorId === 'p1' ? p2InputOverride : playerInput;
      const rivalDiffLevel =
        rival.id === 'p1' ? state.ai1DifficultyLevel : state.ai2DifficultyLevel;
      const rivalAiCounter =
        !isReplayMode &&
        rival.isAI &&
        aiRandom(state) <
          (rivalDiffLevel === 'grandmaster'
            ? 0.08
            : rivalDiffLevel === 'master'
              ? 0.04
              : 0.015);
      if ((rivalIn && rivalIn.surgePressed) || rivalAiCounter) {
        if (!isReplayMode) {
          const p1CounterIn =
            sf.actorId === 'p2'
              ? {...EMPTY_STEP_INPUT, surgePressed: true}
              : EMPTY_STEP_INPUT;
          const p2CounterIn =
            sf.actorId === 'p1'
              ? {...EMPTY_STEP_INPUT, surgePressed: true}
              : EMPTY_STEP_INPUT;
          replayOptions?.onResolvedInputs?.(p1CounterIn, p2CounterIn);
        }
        startSurgeClash(state);
        return;
      }
    }

    state.cameraFocusX = actor.x;
    state.cameraFocusY = actor.y - 96;
    state.cameraTargetZoom = 1.18;
    state.cameraZoom += (1.18 - state.cameraZoom) * Math.min(1, realDt * 14);

    if (sf.particles.length < 64 && fxRandom(state) < 0.72) {
      spawnFreezeAuraParticle(state, sf, actor);
    }
    const pools = getStatePools(state);
    let sfWrite = 0;
    const sfArr = sf.particles;
    for (let i = 0; i < sfArr.length; i++) {
      const p = sfArr[i];
      p.life -= realDt;
      if (p.life > 0 && sfWrite < 64) {
        p.x += p.vx * realDt;
        p.y += p.vy * realDt;
        p.vy += p.gravity * realDt;
        sfArr[sfWrite++] = p;
      } else {
        releaseParticle(pools, p);
      }
    }
    sfArr.length = sfWrite;

    if (sf.elapsed >= sf.duration) {
      if (sf.queuedActorIds.length > 0) {
        clearPooledList(sf.particles, pools.particles, 180);
        startSurgeClash(state);
      } else {
        const unleashIds = [...sf.unleashActorIds];
        clearPooledList(sf.particles, pools.particles, 180);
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
    if (!isReplayMode) {
      replayOptions?.onResolvedInputs?.(EMPTY_STEP_INPUT, EMPTY_STEP_INPUT);
    }
    return;
  }

  if (state.announcer) {
    state.announcer.timer = Math.max(0, state.announcer.timer - realDt);
    if (state.announcer.timer <= 0) {
      state.announcer = null;
    }
  }

  // Slow-motion final blow, Boss Phase-2 Awakening focus & Victory Pose camera focus
  let dt = realDt;
  if (state.bossPhase2Timer > 0) {
    state.bossPhase2Timer = Math.max(0, state.bossPhase2Timer - realDt);
  }
  if (state.koFinisherCam) {
    state.koFinisherCam.timer = Math.max(0, state.koFinisherCam.timer - realDt);
    state.koFinisherCam.flashTimer = Math.max(
      0,
      state.koFinisherCam.flashTimer - realDt,
    );
    if (state.koFinisherCam.isSurgeKO && state.koFinisherCam.timer > 0) {
      const kfc = state.koFinisherCam;
      const defeated = kfc.winnerId === 'p1' ? state.p2 : state.p1;
      const kStyle = kfc.style ?? 'fire';
      const kSpec = FIGHTER_SPECS[kStyle];
      if (fxRandom(state) < 0.85) {
        pushParticle(
          state,
          defeated.x + (fxRandom(state) - 0.5) * 60,
          defeated.y - 30 - fxRandom(state) * 110,
          (fxRandom(state) - 0.5) * 260,
          -60 - fxRandom(state) * 180,
          3.2 + fxRandom(state) * 3.4,
          fxRandom(state) < 0.5 ? kSpec.accentPrimary : kSpec.accentSecondary,
          0.95,
          0.35 + fxRandom(state) * 0.2,
          0.55,
          kStyle === 'wind' ? -80 : 120,
          kStyle === 'water' || kStyle === 'ice'
            ? 'droplet'
            : kStyle === 'wind'
              ? 'wind'
              : 'spark',
        );
      }
    }
    if (state.koFinisherCam.timer <= 0) {
      state.koFinisherCam = null;
    }
  }
  if (state.slowMoTimer > 0) {
    state.slowMoTimer = Math.max(0, state.slowMoTimer - realDt);
    dt = realDt * (state.koFinisherCam ? KO_FINISHER_TIME_SCALE : SLOW_MO_SCALE);
    if (state.bossPhase2Timer > 0 && !state.koFinisherCam) {
      state.cameraFocusX = state.p2.x;
      state.cameraFocusY = state.p2.y - 110;
      state.cameraTargetZoom = 1.24;
    }
    state.cameraZoom +=
      (state.cameraTargetZoom - state.cameraZoom) * Math.min(1, realDt * 9);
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
    // Dynamic fighting-game framing camera: smooth spring pan & subtle zoom (1.0x to 1.12x) based on fighter spacing
    const dist = Math.abs(state.p1.x - state.p2.x);
    const closeness = Math.max(0, Math.min(1, (540 - dist) / 390));
    const targetZoom = 1 + closeness * 0.12;
    const midX = (state.p1.x + state.p2.x) * 0.5;
    const minY = Math.min(state.p1.y, state.p2.y);
    const airLift = Math.max(0, Math.min(68, (FLOOR_Y - minY) * 0.35));
    const targetFocusY = FLOOR_Y - 124 - airLift;
    const camLerp = 1 - Math.exp(-5.4 * realDt);
    const zoomLerp = 1 - Math.exp(-4.2 * realDt);
    state.cameraTargetZoom = targetZoom;
    state.cameraZoom += (targetZoom - state.cameraZoom) * zoomLerp;
    state.cameraFocusX += (midX - state.cameraFocusX) * camLerp;
    state.cameraFocusY += (targetFocusY - state.cameraFocusY) * camLerp;
  }

  state.elapsed += dt;
  state.stageElapsed += dt;
  updateStageProps(state, dt);

  // Heavy footstep dust puffs for Tetsu (Earth) & oversized Eclipse Raid Titans during strides
  if (state.phase === 'FIGHTING' && dt > 0) {
    const fighters = [state.p1, state.p2];
    for (let fi = 0; fi < fighters.length; fi++) {
      const f = fighters[fi];
      const isHeavyWalker = f.style === 'earth' || (f.scale !== undefined && f.scale >= 1.2);
      if (isHeavyWalker && f.action === 'walk' && f.grounded && Math.abs(f.vx) > 25) {
        const prevStep = Math.floor((state.elapsed - dt) * 2.62);
        const curStep = Math.floor(state.elapsed * 2.62);
        if (curStep !== prevStep && state.particles.length < 100) {
          const isTitan = (f.scale ?? 1) >= 1.2;
          for (let d = 0; d < (isTitan ? 4 : 3); d++) {
            pushParticle(
              state,
              f.x + (fxRandom(state) - 0.5) * (isTitan ? 38 : 22),
              FLOOR_Y - 3,
              -Math.sign(f.vx || f.facing) * (35 + fxRandom(state) * 55) + (fxRandom(state) - 0.5) * 30,
              -(24 + fxRandom(state) * 44),
              (isTitan ? 5.5 : 3.8) + fxRandom(state) * 3,
              'rgba(214, 198, 178, 0.52)',
              0.55,
              0.34,
              0.34,
              110,
              'dust',
            );
          }
        }
      }
    }
  }

  if (state.shakeTimer > 0) {
    state.shakeTimer = Math.max(0, state.shakeTimer - realDt);
  }

  // Always decay afterimages, weapon trails & hit flashes in real time so they never freeze during hitstop/slow-mo/K.O.
  const realVfxPools = getStatePools(state);
  const trailRateMult = state.phase === 'ROUND_END' || state.phase === 'MATCH_END' ? 2.4 : 1;
  const p1TrailRate = (state.p1.style === 'wind' ? 8.5 : 6.5) * trailRateMult;
  const p2TrailRate = (state.p2.style === 'wind' ? 8.5 : 6.5) * trailRateMult;
  compactFighterTrail(realVfxPools, state.p1.weaponTrail, realDt * p1TrailRate);
  compactFighterTrail(realVfxPools, state.p1.offhandTrail, realDt * 8.5 * trailRateMult);
  compactFighterTrail(realVfxPools, state.p1.kickTrail, realDt * 9.5 * trailRateMult);
  compactFighterTrail(realVfxPools, state.p2.weaponTrail, realDt * p2TrailRate);
  compactFighterTrail(realVfxPools, state.p2.offhandTrail, realDt * 8.5 * trailRateMult);
  compactFighterTrail(realVfxPools, state.p2.kickTrail, realDt * 9.5 * trailRateMult);
  state.p1.hitFlashTimer = Math.max(0, state.p1.hitFlashTimer - realDt);
  state.p2.hitFlashTimer = Math.max(0, state.p2.hitFlashTimer - realDt);

  const MAX_AFTERIMAGES = 12;
  const imgArr = state.afterimages;
  const imgStart = imgArr.length > MAX_AFTERIMAGES ? imgArr.length - MAX_AFTERIMAGES : 0;
  for (let i = 0; i < imgStart; i++) {
    releaseAfterimage(realVfxPools, imgArr[i]);
  }
  const imgFadeRate = state.phase === 'ROUND_END' || state.phase === 'MATCH_END' ? 7.5 : 4.2;
  let imgWrite = 0;
  for (let i = imgStart; i < imgArr.length; i++) {
    const img = imgArr[i];
    img.alpha -= realDt * imgFadeRate;
    if (img.alpha > 0.02) {
      imgArr[imgWrite++] = img;
    } else {
      releaseAfterimage(realVfxPools, img);
    }
  }
  imgArr.length = imgWrite;

  if (state.hitStopTimer > 0 && state.slowMoTimer <= 0) {
    state.hitStopTimer = Math.max(0, state.hitStopTimer - realDt);
    if (replayOptions?.isReplay !== true) {
      replayOptions?.onResolvedInputs?.(EMPTY_STEP_INPUT, EMPTY_STEP_INPUT);
    }
    return;
  }

  // Zero-allocation in-place compaction + bounded pools for smooth uncapped-Hz mobile rendering
  const pools = getStatePools(state);
  const MAX_COMBAT_PARTICLES = 110;
  const pArr = state.particles;
  const pStart = pArr.length > MAX_COMBAT_PARTICLES ? pArr.length - MAX_COMBAT_PARTICLES : 0;
  for (let i = 0; i < pStart; i++) {
    releaseParticle(pools, pArr[i]);
  }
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
    } else {
      releaseParticle(pools, p);
    }
  }
  pArr.length = pWrite;

  // (afterimages are already compacted & faded using realDt above so they never linger in slow-mo/hitstop)

  const MAX_FLOATING_TEXTS = 18;
  const ftArr = state.floatingTexts;
  const ftStart = ftArr.length > MAX_FLOATING_TEXTS ? ftArr.length - MAX_FLOATING_TEXTS : 0;
  for (let i = 0; i < ftStart; i++) {
    releaseFloatingText(pools, ftArr[i]);
  }
  const ftDrag = Math.pow(0.25, dt);
  let ftWrite = 0;
  for (let i = ftStart; i < ftArr.length; i++) {
    const ft = ftArr[i];
    ft.life -= dt;
    if (ft.life > 0) {
      ft.x += (ft.vx ?? 0) * dt;
      ft.vx = (ft.vx ?? 0) * ftDrag;
      ft.y += ft.vy * dt;
      ft.vy *= ftDrag;
      ftArr[ftWrite++] = ft;
    } else {
      releaseFloatingText(pools, ft);
    }
  }
  ftArr.length = ftWrite;

  if (state.disarmBannerTimer > 0) {
    state.disarmBannerTimer = Math.max(0, state.disarmBannerTimer - realDt);
  }

  let dwWrite = 0;
  const dwArr = state.droppedWeapons;
  for (let i = 0; i < dwArr.length; i++) {
    const dw = dwArr[i];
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
    if (dw.life > 0) {
      dwArr[dwWrite++] = dw;
    } else {
      releaseDroppedWeapon(pools, dw);
    }
  }
  dwArr.length = dwWrite;

  let swWrite = 0;
  const swArr = state.shockwaves;
  for (let i = 0; i < swArr.length; i++) {
    const sw = swArr[i];
    sw.life -= dt;
    sw.hitCooldown = Math.max(0, sw.hitCooldown - dt);
    sw.x += sw.vx * dt;
    if (
      sw.boomerang &&
      !sw.boomerangReturned &&
      Math.abs(sw.x - sw.originX) >= (sw.maxRange ?? 380)
    ) {
      sw.boomerangReturned = true;
      sw.vx = -sw.vx;
      sw.hasHit = false;
      sw.hitsRemaining = 1;
      sw.hitCooldown = 0;
      spawnSparks(state, sw.x, sw.y, '#fb923c', 6, 200, 'ember');
    }
    if (sw.kind === 'seismic' && fxRandom(state) < 0.65) {
      spawnSparks(state, sw.x, FLOOR_Y - 6, '#f59e0b', 1, 200, 'rock');
    } else if (sw.kind === 'tidal_whip' && fxRandom(state) < 0.75) {
      spawnSparks(state, sw.x, sw.y, '#67e8f9', 1, 160, 'droplet');
    } else if (sw.kind === 'gale_tornado' && fxRandom(state) < 0.8) {
      spawnSparks(
        state,
        sw.x + (fxRandom(state) - 0.5) * 44,
        FLOOR_Y - fxRandom(state) * 190,
        '#a7f3d0',
        1,
        240,
        'wind',
      );
    } else if (sw.kind === 'void_rift' && fxRandom(state) < 0.8) {
      spawnSparks(
        state,
        sw.x + (fxRandom(state) - 0.5) * 32,
        FLOOR_Y - 12 - fxRandom(state) * 44,
        '#c026d3',
        1,
        220,
        'ember',
      );
    } else if (sw.kind === 'ice_wave' && fxRandom(state) < 0.75) {
      spawnSparks(state, sw.x, FLOOR_Y - 22, '#7dd3fc', 1, 190, 'droplet');
    } else if (sw.kind === 'lightning_pillar' && fxRandom(state) < 0.85) {
      spawnSparks(
        state,
        sw.x + (fxRandom(state) - 0.5) * 64,
        FLOOR_Y - fxRandom(state) * 340,
        '#e9d5ff',
        2,
        280,
        'spark',
      );
    } else if (sw.kind === 'solar_beam' && fxRandom(state) < 0.85) {
      spawnSparks(
        state,
        sw.x,
        FLOOR_Y - 102 + (fxRandom(state) - 0.5) * 68,
        '#fef08a',
        2,
        260,
        'ember',
      );
    } else if (sw.kind === 'thorn_leaf' && fxRandom(state) < 0.7) {
      spawnSparks(state, sw.x, sw.y, '#4ade80', 1, 140, 'ember');
    } else if (sw.kind === 'thorn_root' && fxRandom(state) < 0.82) {
      spawnSparks(state, sw.x + (fxRandom(state) - 0.5) * 48, FLOOR_Y - 16 - fxRandom(state) * 110, '#22c55e', 1, 210, 'ember');
    } else if (sw.kind === 'blade_slash' && fxRandom(state) < 0.75) {
      spawnSparks(state, sw.x, sw.y, '#e2e8f0', 1, 180, 'spark');
    } else if (sw.kind === 'cinder_axe' && fxRandom(state) < 0.75) {
      spawnSparks(state, sw.x, sw.y, '#fb923c', 1, 160, 'ember');
    } else if (sw.kind === 'magma_geyser' && fxRandom(state) < 0.9) {
      spawnSparks(state, sw.x + (fxRandom(state) - 0.5) * 58, FLOOR_Y - fxRandom(state) * 240, '#ef4444', 2, 300, 'ember');
    } else if (sw.kind === 'venom_wave' && fxRandom(state) < 0.75) {
      spawnSparks(state, sw.x, sw.y, '#a855f7', 1, 150, 'ember');
    } else if (sw.kind === 'astral_crescent' && fxRandom(state) < 0.88) {
      spawnSparks(
        state,
        sw.x,
        sw.y + (fxRandom(state) - 0.5) * 86,
        fxRandom(state) < 0.55 ? '#e11d48' : '#a855f7',
        2,
        240,
        'ember',
      );
    } else if (sw.kind === 'throw_projectile' && fxRandom(state) < 0.55) {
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
    const keepSw =
      sw.life > 0 &&
      (sw.kind === 'solar_beam' ||
        (sw.x > STAGE_LEFT - 140 && sw.x < STAGE_RIGHT + 140));
    if (keepSw) {
      swArr[swWrite++] = sw;
    } else {
      releaseShockwave(pools, sw);
    }
  }
  swArr.length = swWrite;

  // Update Tidal Blink mist, Venom Blossom spores, and Magma Meltdown patches
  let mzWrite = 0;
  const mzArr = state.mistZones;
  for (let i = 0; i < mzArr.length; i++) {
    const mz = mzArr[i];
    mz.life -= dt;
    if (state.phase === 'FIGHTING') {
      const target = mz.ownerId === 'p1' ? state.p2 : state.p1;
      if (
        target.action !== 'ko' &&
        Math.abs(target.x - mz.x) <= mz.radius &&
        target.y >= FLOOR_Y - 120
      ) {
        if (mz.kind !== 'molten_patch') {
          target.mistSlowTimer = Math.max(target.mistSlowTimer, 0.35);
        }
        if (mz.damagePerTick && mz.tickTimer !== undefined) {
          mz.tickTimer -= dt;
          if (mz.tickTimer <= 0) {
            mz.tickTimer += 0.45;
            if (target.hp > 1) {
              target.hp = Math.max(1, target.hp - mz.damagePerTick);
              spawnFloatingText(
                state,
                target.x + (fxRandom(state) - 0.5) * 18,
                target.y - 164,
                `-${mz.damagePerTick}`,
                mz.kind === 'molten_patch' ? '#fb923c' : '#c084fc',
                0.72,
              );
            }
          }
        }
      }
    }
    if (mz.life > 0) {
      mzArr[mzWrite++] = mz;
    } else {
      releaseMistZone(pools, mz);
    }
  }
  mzArr.length = mzWrite;

  // Decay temporary arena floor marks (pooled <= 12)
  let fmWrite = 0;
  const fmArr = state.floorMarks;
  for (let i = 0; i < fmArr.length; i++) {
    const fm = fmArr[i];
    fm.life -= dt;
    if (fm.life > 0) {
      fm.alpha = Math.max(0, Math.min(1, fm.life / Math.max(0.01, fm.maxLife)));
      fmArr[fmWrite++] = fm;
    } else {
      releaseFloorMark(pools, fm);
    }
  }
  fmArr.length = fmWrite;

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
        completeRoundEndTransition(state);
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
    skill1Pressed: false,
    skill2Pressed: false,
    skill3Pressed: false,
    dashDir: 0,
    dodgePressed: false,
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
    : (state.mode === 'local_pvp' || state.mode === 'training') && p2InputOverride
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

  if (!isReplay && state.crew?.active && state.phase === 'FIGHTING') {
    if (
      state.p1.isAI &&
      state.p1.assistCooldown <= 0 &&
      Math.abs(state.p1.x - state.p2.x) < 280 &&
      aiRandom(state) < dt * 0.28
    ) {
      p1Input.assistPressed = true;
    }
    if (
      state.p2.isAI &&
      state.p2.assistCooldown <= 0 &&
      Math.abs(state.p1.x - state.p2.x) < 280 &&
      aiRandom(state) < dt * 0.28
    ) {
      p2Input.assistPressed = true;
    }
  }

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

  if (queuedSurges.length >= 2 && isFighting) {
    startSurgeClash(state);
    return;
  }
  if (queuedSurges.length > 0 && isFighting) {
    const [firstId, ...restQueue] = queuedSurges;
    startSuperFreezeForActor(state, firstId, restQueue, [...queuedSurges]);
    return;
  }

  resolvePushboxes(state.p1, state.p2);

  if (isFighting) {
    // Sovereign Kurai Phase-2 Shadow-Clone Ambush & cooldowns
    if (state.kuraiWaveCooldown > 0) {
      state.kuraiWaveCooldown = Math.max(0, state.kuraiWaveCooldown - dt);
    }
    if (
      state.p2.isBoss &&
      state.p2.style === 'void' &&
      state.bossPhase2Awakened &&
      !state.raid?.active
    ) {
      state.kuraiAmbushCooldown = Math.max(0, state.kuraiAmbushCooldown - dt);
      if (state.kuraiAmbushTimer > 0) {
        state.kuraiAmbushTimer = Math.max(0, state.kuraiAmbushTimer - dt);
        state.p2.vx = 0;
        state.p2.invulnTimer = Math.max(state.p2.invulnTimer, 0.08);
        if (state.kuraiAmbushTimer === 0 && state.p1.action !== 'ko') {
          const behindX = Math.max(
            STAGE_LEFT + 34,
            Math.min(STAGE_RIGHT - 34, state.p1.x - state.p1.facing * 82),
          );
          state.p2.x = behindX;
          state.p2.y = FLOOR_Y;
          state.p2.grounded = true;
          state.p2.facing = state.p1.x >= state.p2.x ? 1 : -1;
          pushAfterimage(state, state.p2.x, state.p2.y, state.p2.facing, 'void', 'attack_heavy', 0.04, 1, 0.88);
          spawnSparks(state, state.p2.x, state.p2.y - 96, '#e11d48', 14, 380, 'ember');
          startAttack(state.p2, state.p1, 'heavy', 1, emptyInput, state);
        }
      } else if (
        state.kuraiAmbushCooldown <= 0 &&
        isActionable(state.p2) &&
        state.p2.grounded &&
        state.p1.action !== 'ko' &&
        Math.abs(state.p1.x - state.p2.x) >= 135
      ) {
        state.kuraiAmbushTimer = 0.28;
        state.kuraiAmbushCooldown = 7.2;
        state.kuraiAmbushDir = state.p2.facing;
        pushAfterimage(state, state.p2.x, state.p2.y, state.p2.facing, 'void', state.p2.action, state.p2.actionTime, 1, 0.9);
        spawnSparks(state, state.p2.x, state.p2.y - 94, '#a855f7', 14, 340, 'ember');
        spawnFloatingText(state, state.p2.x, state.p2.y - 196, 'SHADOW AMBUSH', '#e11d48', 1.04);
        sound.playDodge();
      }
    }

    checkCombatHits(state, p1Input, p2Input);
    stepActiveAssists(state, dt, p1Input, p2Input);
    stepRaidAndStageHazards(state, dt, p1Input, p2Input);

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

      const autoRefillOn = state.training.autoRefill !== false;
      const needsSkillReset =
        autoRefillOn &&
        (state.p1.skillCooldowns[0] > 0 ||
          state.p1.skillCooldowns[1] > 0 ||
          state.p1.skillCooldowns[2] > 0 ||
          state.p2.skillCooldowns[0] > 0 ||
          state.p2.skillCooldowns[1] > 0 ||
          state.p2.skillCooldowns[2] > 0 ||
          state.p1.dodgeCooldown > 0 ||
          state.p2.dodgeCooldown > 0 ||
          state.p1.disarmTimer > 0 ||
          state.p2.disarmTimer > 0 ||
          state.p1.energy < state.p1.maxEnergy ||
          state.mistZones.length > 0 ||
          state.droppedWeapons.length > 0 ||
          hasAnyActiveElementalStatus(state.p1) ||
          hasAnyActiveElementalStatus(state.p2));
      if (
        state.p1.hp < state.p1.maxHp ||
        state.p2.hp < state.p2.maxHp ||
        needsSkillReset
      ) {
        if (!state.p1Combo.isActive && !state.p2Combo.isActive) {
          state.trainingRefillTimer = Math.max(
            0,
            state.trainingRefillTimer - dt,
          );
          if (state.trainingRefillTimer === 0) {
            if (state.training.infiniteHealth || autoRefillOn) {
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
            if (autoRefillOn) {
              state.p1.energy = state.p1.maxEnergy;
              state.p2.energy = state.p2.maxEnergy;
              state.p1.skillCooldowns = [0, 0, 0];
              state.p2.skillCooldowns = [0, 0, 0];
              state.p1.dodgeCooldown = 0;
              state.p2.dodgeCooldown = 0;
              state.p1.throwCooldown = 0;
              state.p2.throwCooldown = 0;
              state.p1.assistCooldown = 0;
              state.p2.assistCooldown = 0;
              state.p1.disarmTimer = 0;
              state.p2.disarmTimer = 0;
              state.p1.guardPoise = state.p1.maxGuardPoise;
              state.p2.guardPoise = state.p2.maxGuardPoise;
              state.p1.poiseCrackWarned = false;
              state.p2.poiseCrackWarned = false;
              clearElementalStatuses(state.p1);
              clearElementalStatuses(state.p2);
              clearPooledList(state.mistZones, pools.mistZones, 20);
              clearPooledList(state.droppedWeapons, pools.droppedWeapons, 16);
              clearPooledList(state.shockwaves, pools.shockwaves, 32);
            }
          }
        } else if (autoRefillOn) {
          state.trainingRefillTimer = 1.0;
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
    mutator: state.mutator,
    weatherPreset: state.weatherPreset,
    bossPhase2Awakened: state.bossPhase2Awakened,
    bossPhase2Timer: state.bossPhase2Timer,
    victoryQuote: state.victoryQuote,
    bannerText: state.bannerText,
    bannerSubtext: state.bannerSubtext,
    isPerfectRoundBanner: state.isPerfectRoundBanner,
    announcer: state.announcer ? {...state.announcer} : null,
    disarmBannerText: state.disarmBannerText,
    disarmBannerTimer: state.disarmBannerTimer,
    isSuperFreeze: state.superFreeze !== null,
    isRound1Intro: state.phase === 'ROUND_INTRO' && state.introActive,
    surgeClash: state.surgeClash
      ? {
          balance: state.surgeClash.balance,
          timeLeft: Math.max(0, state.surgeClash.duration - state.surgeClash.elapsed),
          duration: state.surgeClash.duration,
          p1Taps: state.surgeClash.p1Taps,
          p2Taps: state.surgeClash.p2Taps,
          p1Style: state.surgeClash.p1Style,
          p2Style: state.surgeClash.p2Style,
        }
      : null,
    crew: state.crew
      ? {
          active: state.crew.active,
          subMode: state.crew.subMode,
          p1Team: state.crew.p1Team.map((m) => ({...m})),
          p2Team: state.crew.p2Team.map((m) => ({...m})),
          p1Index: state.crew.p1Index,
          p2Index: state.crew.p2Index,
          p1Resonances: [...state.crew.p1Resonances],
          p2Resonances: [...state.crew.p2Resonances],
          p1NextAssistStyle: getNextLivingCrewStyle(state.crew, 'p1'),
          p2NextAssistStyle: getNextLivingCrewStyle(state.crew, 'p2'),
        }
      : null,
    raid: state.raid
      ? {
          active: state.raid.active,
          bossId: state.raid.bossId,
          difficulty: state.raid.difficulty,
          phase: state.raid.phase,
          maxPhases: state.raid.maxPhases,
          shield: state.raid.shield,
          maxShield: state.raid.maxShield,
          staggerTimer: state.raid.staggerTimer,
        }
      : null,
    stageHazardsEnabled: state.stageHazardsEnabled,
    windGustDir:
      state.windGustTimer > 0
        ? state.windGustVx > 0
          ? 1
          : -1
        : 0,
    koFinisherActive: state.koFinisherCam !== null,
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
      skillCooldowns: [
        state.p1.skillCooldowns[0],
        state.p1.skillCooldowns[1],
        state.p1.skillCooldowns[2],
      ],
      assistCooldown: state.p1.assistCooldown,
      counterStanceTimer: state.p1.counterStanceTimer,
      stoneArmorTimer: state.p1.stoneArmorTimer,
      mistSlowTimer: state.p1.mistSlowTimer,
      glacialMirrorTimer: state.p1.glacialMirrorTimer,
      chillTimer: state.p1.chillTimer,
      burnTimer: state.p1.burnTimer,
      crackedGuardTimer: state.p1.crackedGuardTimer,
      soakedTimer: state.p1.soakedTimer,
      tailwindTimer: state.p1.tailwindTimer,
      galeLiftTimer: state.p1.galeLiftTimer,
      shockTimer: state.p1.shockTimer,
      dazzleTimer: state.p1.dazzleTimer,
      voidSiphonTimer: state.p1.voidSiphonTimer,
      entangleTimer: state.p1.entangleTimer,
      bleedTimer: state.p1.bleedTimer,
      meltdownTimer: state.p1.meltdownTimer,
      venomTimer: state.p1.venomTimer,
      secondWindUsed: state.p1.secondWindUsed,
      shadowReflexTimer: state.p1.shadowReflexTimer,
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
      skillCooldowns: [
        state.p2.skillCooldowns[0],
        state.p2.skillCooldowns[1],
        state.p2.skillCooldowns[2],
      ],
      assistCooldown: state.p2.assistCooldown,
      counterStanceTimer: state.p2.counterStanceTimer,
      stoneArmorTimer: state.p2.stoneArmorTimer,
      mistSlowTimer: state.p2.mistSlowTimer,
      glacialMirrorTimer: state.p2.glacialMirrorTimer,
      chillTimer: state.p2.chillTimer,
      burnTimer: state.p2.burnTimer,
      crackedGuardTimer: state.p2.crackedGuardTimer,
      soakedTimer: state.p2.soakedTimer,
      tailwindTimer: state.p2.tailwindTimer,
      galeLiftTimer: state.p2.galeLiftTimer,
      shockTimer: state.p2.shockTimer,
      dazzleTimer: state.p2.dazzleTimer,
      voidSiphonTimer: state.p2.voidSiphonTimer,
      entangleTimer: state.p2.entangleTimer,
      bleedTimer: state.p2.bleedTimer,
      meltdownTimer: state.p2.meltdownTimer,
      venomTimer: state.p2.venomTimer,
      secondWindUsed: state.p2.secondWindUsed,
      shadowReflexTimer: state.p2.shadowReflexTimer,
    },
  };
}

function stepActiveAssists(
  state: GameState,
  dt: number,
  p1Input: InputState,
  p2Input: InputState,
) {
  if (state.activeAssists.length === 0) return;
  let write = 0;
  for (let i = 0; i < state.activeAssists.length; i++) {
    const a = state.activeAssists[i];
    const owner = a.ownerId === 'p1' ? state.p1 : state.p2;
    const defender = a.ownerId === 'p1' ? state.p2 : state.p1;
    const defenderInput = a.ownerId === 'p1' ? p2Input : p1Input;
    const spec = FIGHTER_SPECS[a.style];
    const steps = FIGHTER_COMBO_SKILLS[a.style][1].steps;

    if (a.phase === 'enter') {
      a.phaseTimer += dt;
      const t = Math.min(1, a.phaseTimer / 0.2);
      const eased = 1 - Math.pow(1 - t, 3);
      a.x = a.startX + (a.targetX - a.startX) * eased;
      a.y = FLOOR_Y - Math.sin(t * Math.PI) * 76;
      a.alpha = 0.25 + 0.72 * eased;
      a.facing = defender.x >= a.x ? 1 : -1;
      if (t >= 1) {
        a.phase = 'attack';
        a.phaseTimer = 0;
        a.y = FLOOR_Y;
        a.stepIndex = 0;
        a.stepTime = 0;
        a.stepHit = false;
        // Crisp landing dust ring on assist touch-down
        pushParticle(state, a.x, FLOOR_Y - 3, 0, 0, 24, spec.accentPrimary, 0.65, 0.24, 0.24, 0, 'ring');
        const s0 = steps[0];
        if (s0) {
          a.visualAction = s0.visualAction;
          a.visualVariant = s0.attackVariant;
          a.visualComboStep = s0.comboStep;
          a.visualDuration = s0.duration;
        }
      }
      state.activeAssists[write++] = a;
    } else if (a.phase === 'attack') {
      const step = steps[a.stepIndex];
      if (!step) {
        a.phase = 'exit';
        a.phaseTimer = 0;
        a.startX = a.x;
        a.targetX = a.x - a.facing * 240;
        state.activeAssists[write++] = a;
        continue;
      }
      a.stepTime += dt;
      a.facing = defender.x >= a.x ? 1 : -1;
      a.x = Math.max(
        STAGE_LEFT,
        Math.min(STAGE_RIGHT, a.x + a.facing * step.lungeVx * 0.55 * dt),
      );
      if (
        !a.stepHit &&
        step.hitAt >= 0 &&
        a.stepTime >= step.hitAt &&
        defender.action !== 'ko' &&
        defender.invulnTimer <= 0 &&
        Math.abs(defender.x - a.x) <= step.reach + 36 &&
        Math.abs(defender.y - a.y) <= 130
      ) {
        a.stepHit = true;
        spawnSparks(
          state,
          (a.x + defender.x) * 0.5,
          defender.y - 98,
          spec.accentPrimary,
          10,
          360,
          'spark',
        );
        applyDamageHit(
          state,
          owner,
          defender,
          defenderInput,
          Math.max(3, Math.round(step.damage * 0.72)),
          Math.round(step.knockback * 0.7),
          step.hitstun,
          3,
          1,
          false,
          0,
          (a.x + defender.x) * 0.5,
          defender.y - 98,
          a.stepIndex > 0,
          a.stepIndex === steps.length - 1,
          false,
          true,
          false,
          `${spec.name} Assist`,
          false,
          a.style,
        );
      }
      if (a.stepTime >= step.duration) {
        a.stepIndex += 1;
        a.stepTime = 0;
        a.stepHit = false;
        const nextStep = steps[a.stepIndex];
        if (nextStep) {
          a.visualAction = nextStep.visualAction;
          a.visualVariant = nextStep.attackVariant;
          a.visualComboStep = nextStep.comboStep;
          a.visualDuration = nextStep.duration;
        } else {
          a.phase = 'exit';
          a.phaseTimer = 0;
          a.startX = a.x;
          a.targetX = a.x - a.facing * 240;
        }
      }
      state.activeAssists[write++] = a;
    } else {
      a.phaseTimer += dt;
      const t = Math.min(1, a.phaseTimer / 0.24);
      const easeIn = t * t * (2 - t);
      a.x = a.startX + (a.targetX - a.startX) * easeIn;
      a.y = FLOOR_Y - Math.sin(t * Math.PI) * 92;
      a.alpha = Math.max(0, 0.96 * (1 - t * t));
      if (t < 1) {
        state.activeAssists[write++] = a;
      }
    }
  }
  state.activeAssists.length = write;
}

function stepRaidAndStageHazards(
  state: GameState,
  dt: number,
  p1Input: InputState,
  p2Input: InputState,
) {
  // Ramp weather intensity mid-match
  if (state.stageHazardsEnabled) {
    state.weatherIntensity = Math.min(1, state.weatherIntensity + dt * 0.025);
  }

  // Eclipse Raid boss timers & telegraphed ground hazards
  if (state.raid?.active) {
    state.raid.phaseFlashTimer = Math.max(0, state.raid.phaseFlashTimer - dt);
    if (state.raid.staggerTimer > 0) {
      state.raid.staggerTimer = Math.max(0, state.raid.staggerTimer - dt);
      if (state.raid.staggerTimer === 0 && state.p2.hp > 0) {
        state.raid.shield = Math.round(state.raid.maxShield * 0.85);
      }
    } else if (state.p2.action !== 'ko') {
      const rSpec = RAID_BOSS_SPECS[state.raid.bossId];
      const phaseRate =
        state.raid.phase === 3 ? 1.38 : state.raid.phase === 2 ? 1.18 : 1;
      state.raid.hazardTimer -= dt * phaseRate;
      if (state.raid.hazardTimer <= 0) {
        state.raid.hazardTimer = rSpec.hazardInterval;
        const primaryX = Math.max(
          STAGE_LEFT + 60,
          Math.min(STAGE_RIGHT - 60, state.p1.x + (simRandom(state) - 0.5) * 60),
        );
        pushHazard(state, rSpec.hazardKind, 'boss', primaryX, 112, 1.2, 0.45, rSpec.accentPrimary);
        if (state.raid.phase === 3 && state.raid.bossId === 'void_archon') {
          const offsetX = primaryX > ARENA_WIDTH * 0.5 ? primaryX - 210 : primaryX + 210;
          pushHazard(
            state,
            'void_rift',
            'boss',
            Math.max(STAGE_LEFT + 60, Math.min(STAGE_RIGHT - 60, offsetX)),
            96,
            1.2,
            0.45,
            rSpec.accentSecondary,
          );
        }
      }
    }
  }

  // Toggleable Stage Hazards & Mid-Match Weather Shifts
  if (state.stageHazardsEnabled && state.mode !== 'training') {
    if (state.arena === 'pagoda') {
      state.stageHazardTimer -= dt;
      if (state.stageHazardTimer <= 0) {
        state.stageHazardTimer = 6.5 + simRandom(state) * 2.0;
        const targetX = Math.max(
          STAGE_LEFT + 70,
          Math.min(
            STAGE_RIGHT - 70,
            (state.p1.x + state.p2.x) * 0.5 + (simRandom(state) - 0.5) * 260,
          ),
        );
        pushHazard(state, 'stage_lightning', 'stage', targetX, 92, 1.2, 0.36, '#38bdf8');
      }
    } else if (state.arena === 'forge') {
      state.stageHazardTimer -= dt;
      if (state.stageHazardTimer <= 0) {
        state.stageHazardTimer = 7.0 + simRandom(state) * 2.0;
        const ventX = ARENA_WIDTH * 0.5 + (simRandom(state) - 0.5) * 240;
        pushHazard(state, 'steam_vent', 'stage', ventX, 118, 1.2, 0.48, '#fb923c');
      }
    } else if (state.arena === 'bamboo' || state.arena === 'sunset') {
      if (state.windGustTimer > 0) {
        state.windGustTimer = Math.max(0, state.windGustTimer - dt);
        const lanterns = state.stageProps.lanterns;
        for (let i = 0; i < lanterns.length; i++) {
          lanterns[i].angVel += (state.windGustVx > 0 ? 1 : -1) * 1.4 * dt;
        }
        if (state.windGustTimer === 0) {
          state.windGustVx = 0;
        }
      } else {
        state.windGustCooldown -= dt;
        if (state.windGustCooldown <= 0) {
          state.windGustCooldown = 7.5 + simRandom(state) * 2.5;
          state.windGustTimer = 3.2;
          state.windGustVx = simRandom(state) < 0.5 ? 115 : -115;
        }
      }
    }
  }

  // Advance active telegraphed hazards
  if (state.hazards.length === 0) return;
  let write = 0;
  for (let i = 0; i < state.hazards.length; i++) {
    const h = state.hazards[i];
    h.timer += dt;
    if (!h.erupted && h.timer >= h.telegraphDuration) {
      h.erupted = true;
      state.shakeTimer = Math.max(state.shakeTimer, 0.16);
      state.shakeIntensity = Math.max(state.shakeIntensity, 5.5);
      sound.playHit(
        h.kind === 'stage_lightning' || h.kind === 'lightning_pillar'
          ? 'lightning'
          : h.kind === 'void_rift'
            ? 'void'
            : 'fire',
        true,
      );
      spawnSparks(
        state,
        h.x,
        FLOOR_Y - 12,
        h.accent,
        14,
        380,
        h.kind === 'magma_fissure' || h.kind === 'steam_vent' ? 'ember' : 'spark',
      );
    }

    if (h.erupted && h.timer <= h.telegraphDuration + h.eruptDuration) {
      const halfW = h.width * 0.5;
      const checkTargets: Array<[Fighter, InputState, boolean]> =
        h.owner === 'boss'
          ? [[state.p1, p1Input, h.hitP1]]
          : [
              [state.p1, p1Input, h.hitP1],
              [state.p2, p2Input, h.hitP2],
            ];
      for (const [target, tInput, alreadyHit] of checkTargets) {
        if (
          alreadyHit ||
          target.action === 'ko' ||
          target.invulnTimer > 0 ||
          Math.abs(target.x - h.x) > halfW
        ) {
          continue;
        }
        const heightCheck =
          h.kind === 'stage_lightning' || h.kind === 'lightning_pillar'
            ? true
            : target.y >= FLOOR_Y - 115;
        if (!heightCheck) continue;

        if (target.id === 'p1') h.hitP1 = true;
        else h.hitP2 = true;

        if (h.kind === 'steam_vent') {
          target.vy = -760;
          target.grounded = false;
          target.hp = Math.max(1, target.hp - 4);
          spawnFloatingText(
            state,
            target.x,
            target.y - 165,
            'STEAM LAUNCH!',
            '#fdba74',
            0.92,
          );
        } else if (h.kind === 'stage_lightning') {
          target.hp = Math.max(1, target.hp - 7);
          target.action = 'stunned';
          target.stunTimer = Math.max(target.stunTimer, 0.65);
          target.hitFlashTimer = 0.034;
          spawnFloatingText(
            state,
            target.x,
            target.y - 175,
            'LIGHTNING STUN!',
            '#7dd3fc',
            0.96,
          );
        } else {
          // Boss telegraphed hazard
          const attacker = state.p2;
          const bossDmg = h.kind === 'void_rift' ? 14 : 12;
          applyDamageHit(
            state,
            attacker,
            target,
            tInput,
            bossDmg,
            230,
            0.34,
            4,
            2,
            false,
            h.kind === 'lightning_pillar' ? 0.55 : 0,
            h.x,
            FLOOR_Y - 70,
            false,
            false,
            false,
            true,
            false,
            h.kind === 'magma_fissure'
              ? 'Magma Fissure'
              : h.kind === 'lightning_pillar'
                ? 'Lightning Pillar'
                : 'Eclipse Rift',
          );
        }
      }
    }

    if (h.timer < h.telegraphDuration + h.eruptDuration) {
      state.hazards[write++] = h;
    } else {
      releaseHazard(getStatePools(state), h);
    }
  }
  state.hazards.length = write;
}
