import type {VfxObjectPools} from './vfxPools';

export type ElementalMasterStyle =
  | 'fire'
  | 'earth'
  | 'water'
  | 'wind'
  | 'lightning'
  | 'ice'
  | 'light'
  | 'wood'
  | 'metal'
  | 'magma'
  | 'venom';

export type PlayableElementStyle = ElementalMasterStyle;

export type ElementStyle = PlayableElementStyle | 'void';

export type MatchMutatorId =
  | 'standard'
  | 'sudden_death'
  | 'bare_knuckle'
  | 'hyper_surge'
  | 'low_gravity'
  | 'titans_scale';

export type StageWeatherPreset = 'dawn' | 'sunset' | 'night' | 'eclipse';

export type VoidStance = 'fire' | 'earth' | 'water' | 'wind';

export type WeaponEnchantment =
  | 'lifesteal'
  | 'overcharge'
  | 'iron_will'
  | 'keen_edge'
  | 'elemental_conduit';

export type MartialPerkId =
  | 'shockwave_guard'
  | 'headhunter'
  | 'iron_grip'
  | 'acrobat'
  | 'energy_siphon'
  | 'second_wind'
  | 'shadow_reflex'
  | 'iron_fist';

export type TrailStyleId =
  | 'default'
  | 'solar_gold'
  | 'shadow_ink'
  | 'prismatic';

export type NameplateStyleId =
  | 'default'
  | 'adept'
  | 'master'
  | 'grandmaster';

export type WeaponVariantId =
  | 'default'
  | 'nodachi'
  | 'kanabo'
  | 'trident'
  | 'tanto'
  | 'naginata'
  | 'kama'
  | 'tonfa'
  | 'glaive'
  | 'dual_sabers'
  | 'tetsubo'
  | 'kunai';

export interface FighterCosmetics {
  trailStyle: TrailStyleId;
  nameplateStyle?: NameplateStyleId;
  weaponStyle?: WeaponVariantId;
}

export type ElementalResonanceId =
  | 'blazing_gale'
  | 'tempest_surge'
  | 'glacial_bastion'
  | 'eclipse_harmony'
  | 'tri_unity';

export type RaidBossId =
  | 'magma_colossus'
  | 'storm_leviathan'
  | 'void_archon';

export type RaidDifficulty = 'normal' | 'heroic' | 'mythic';

export interface ActiveAssistActor {
  id: number;
  ownerId: 'p1' | 'p2';
  style: PlayableElementStyle;
  phase: 'enter' | 'attack' | 'exit';
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  startX: number;
  targetX: number;
  facing: 1 | -1;
  phaseTimer: number;
  stepIndex: number;
  stepTime: number;
  stepHit: boolean;
  visualAction: FighterAction;
  visualVariant: AttackVariant;
  visualComboStep: 1 | 2 | 3;
  visualDuration: number;
  alpha: number;
  weaponStyle?: WeaponVariantId;
}

export interface RaidBattleState {
  active: boolean;
  bossId: RaidBossId;
  difficulty: RaidDifficulty;
  phase: 1 | 2 | 3;
  maxPhases: 3;
  shield: number;
  maxShield: number;
  staggerTimer: number;
  hazardTimer: number;
  bossScale: number;
  phaseFlashTimer: number;
  shatteredOnce: boolean;
}

export interface TelegraphedHazard {
  id: number;
  kind:
    | 'magma_fissure'
    | 'lightning_pillar'
    | 'void_rift'
    | 'stage_lightning'
    | 'steam_vent';
  owner: 'boss' | 'stage';
  x: number;
  width: number;
  timer: number;
  telegraphDuration: number;
  eruptDuration: number;
  erupted: boolean;
  hitP1: boolean;
  hitP2: boolean;
  accent: string;
}

export interface KOFinisherCamState {
  timer: number;
  duration: number;
  focusX: number;
  focusY: number;
  winnerId: 'p1' | 'p2';
  accent: string;
  flashTimer: number;
  isSurgeKO?: boolean;
  style?: ElementStyle;
}

export interface BountyMatchTracker {
  p1TookGuardChipThisRound: boolean;
  p1WonRoundNoChip: boolean;
  p1LandedSkill1: boolean;
  p1LandedSkill2: boolean;
  p1LandedSkill3: boolean;
  p1LastHitWasSurge: boolean;
  p1FinishedWithSurge: boolean;
  p1UsedCrewAssist: boolean;
  p1ShatteredRaidShield: boolean;
}

export type CrewSubMode = 'versus' | 'local_pvp' | 'ai_vs_ai';

export interface CrewMemberSlot {
  style: PlayableElementStyle;
  defeated: boolean;
}

export interface CrewBattleState {
  active: boolean;
  subMode: CrewSubMode;
  p1Team: CrewMemberSlot[];
  p2Team: CrewMemberSlot[];
  p1Index: number;
  p2Index: number;
  p1Resonances: ElementalResonanceId[];
  p2Resonances: ElementalResonanceId[];
  tagInPendingSide: 'p1' | 'p2' | null;
  tagInTimer: number;
}

export interface SurgeClashState {
  elapsed: number;
  duration: number;
  /** -1 = P2 wins completely, 0 = dead center, +1 = P1 wins completely */
  balance: number;
  p1Taps: number;
  p2Taps: number;
  p1AiCooldown: number;
  p2AiCooldown: number;
  p1Style: ElementStyle;
  p2Style: ElementStyle;
  pulseTimer: number;
  resolved: boolean;
  winnerId: 'p1' | 'p2' | null;
}

export interface BambooStalkProp {
  id: number;
  x: number;
  width: number;
  height: number;
  lean: number;
  tint: string;
  cutY: number;
  sliced: boolean;
  topX: number;
  topY: number;
  topVx: number;
  topVy: number;
  topAngle: number;
  topVAngle: number;
  topAlpha: number;
  swayPhase: number;
}

export interface LanternProp {
  id: number;
  anchorX: number;
  anchorY: number;
  ropeLength: number;
  angle: number;
  angVel: number;
  glowColor: string;
  bodyColor: string;
  size: number;
}

export interface StagePropsState {
  bamboo: BambooStalkProp[];
  lanterns: LanternProp[];
}

export type SkillSlot = 1 | 2 | 3;

export interface TrialHitEvent {
  seq: number;
  action: FighterAction;
  attackVariant: AttackVariant;
  comboStep: 1 | 2 | 3;
  isSurge: boolean;
  isSkill: boolean;
  skillSlot?: SkillSlot;
  comboHits: number;
  wasAirPursuit: boolean;
}

export type AttackVariant = 'neutral' | 'forward' | 'up' | 'down' | 'air';

export type GrappleDir = 'forward' | 'back';

export type GrapplePhase = 'none' | 'hold' | 'toss' | 'whiff';

export type KnockdownPhase = 'none' | 'trip' | 'down' | 'getup';

export type WakeupOption = 'none' | 'roll_left' | 'roll_right' | 'kick';

export type FighterAction =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'crouch'
  | 'block'
  | 'dash'
  | 'dodge'
  | 'skill'
  | 'attack_light'
  | 'attack_heavy'
  | 'attack_throw'
  | 'attack_grapple'
  | 'thrown'
  | 'kick_stand'
  | 'kick_sweep'
  | 'kick_jump'
  | 'kick_knee'
  | 'kick_back_heel'
  | 'kick_handstand_sweep'
  | 'kick_backflip'
  | 'kick_wall_jump'
  | 'knockdown'
  | 'wakeup_roll'
  | 'wakeup_kick'
  | 'surge_freeze'
  | 'surge'
  | 'hitstun'
  | 'stunned'
  | 'ko'
  | 'victory'
  | 'intro';

export type AttackPhase = 'none' | 'windup' | 'active' | 'recovery';

export type MatchPhase =
  | 'SELECT'
  | 'ROUND_INTRO'
  | 'FIGHTING'
  | 'ROUND_END'
  | 'MATCH_END';

export type BufferedCommand =
  | 'light'
  | 'heavy'
  | 'kick'
  | 'grapple'
  | 'surge'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'dodge'
  | 'jump';

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  lightPressed: boolean;
  heavyPressed: boolean;
  kickPressed: boolean;
  grapplePressed: boolean;
  surgePressed: boolean;
  skill1Pressed: boolean;
  skill2Pressed: boolean;
  skill3Pressed: boolean;
  assistPressed?: boolean;
  dodgePressed?: boolean;
  dashDir: -1 | 0 | 1;
}

export interface BufferedInput {
  command: BufferedCommand;
  ticksLeft: number;
  left?: boolean;
  right?: boolean;
  up?: boolean;
  down?: boolean;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TrailPoint {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

export interface Afterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  style: ElementStyle;
  action: FighterAction;
  actionTime: number;
  comboStep: 1 | 2 | 3;
  attackVariant?: AttackVariant;
  grappleDir?: GrappleDir;
  grapplePhase?: GrapplePhase;
  alpha: number;
}

export interface Fighter {
  id: 'p1' | 'p2';
  name: string;
  style: ElementStyle;
  enchantment: WeaponEnchantment;
  isAI: boolean;
  isBoss: boolean;
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  hp: number;
  displayHp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  roundsWon: number;

  action: FighterAction;
  actionTime: number;
  prevAction?: FighterAction;
  prevActionTime?: number;
  actionDuration: number;
  attackPhase: AttackPhase;
  hasHitCurrentAttack: boolean;
  stunTimer: number;
  blockFlashTimer: number;
  hitFlashTimer: number;
  guardPoise: number;
  maxGuardPoise: number;
  poiseCrackWarned: boolean;
  wakeupReversalFlashTimer: number;

  // Weapon Enchantment timers
  ironWillCooldown: number;
  ironWillFlashTimer: number;

  // Boss Elemental Stance Shift (Kage)
  voidStance: VoidStance;
  voidStanceTimer: number;
  voidStanceFlashTimer: number;

  // Weapon Disarm ("Shock" mechanic)
  disarmTimer: number;
  disarmFlashTimer: number;
  bossDisarmedThisRound: boolean;

  // Smooth pushback after a Weapon Clash
  clashPushTimer: number;
  clashPushVx: number;

  // 3-hit light combo & directional / grapple state
  attackVariant: AttackVariant;
  airHeavyDiving: boolean;
  comboStep: 1 | 2 | 3;
  comboLinkTimer: number;
  comboQueued: boolean;
  kickComboQueued: boolean;
  lastMoveHitConnected: boolean;
  dynamicCancelSmearTimer: number;
  wallJumpCooldown: number;
  grapplePhase: GrapplePhase;
  grappleDir: GrappleDir;
  grappleTechWindow: number;
  grappleSlammed: boolean;
  grappleStartX: number;
  grappleTargetX: number;

  // Sweep knockdown & wakeup recovery state
  knockdownPhase: KnockdownPhase;
  knockdownSlammed: boolean;
  knockdownWakeupChoice: WakeupOption;
  knockdownRollDir: -1 | 1;

  // Shadow-step dodge & tactical throw cooldown
  dodgeCooldown: number;
  throwCooldown: number;
  invulnTimer: number;
  dodgeDir: -1 | 1;
  dodgeAfterimagesLeft: number;
  dodgeAfterimageTimer: number;

  // Surge dash / teleport state
  surgeDashStartX: number;
  surgeDashTargetX: number;
  surgeTriggeredSpawn: boolean;

  // Active 3-Slot Signature Combo Skills & Equipable Martial Perks
  perks: [MartialPerkId, MartialPerkId];
  skillCooldowns: [number, number, number];
  assistCooldown: number;
  scale?: number;
  activeSkillSlot: SkillSlot | null;
  activeSkillStepIndex: number;
  activeSkillStepTime: number;
  activeSkillStepHit: boolean;
  activeSkillCounterTriggered: boolean;
  activeSkillUsingFallback: boolean;
  activeSkillVisualAction: FighterAction;
  activeSkillVisualTime: number;
  prevActiveSkillVisualTime?: number;
  activeSkillVisualComboStep: 1 | 2 | 3;
  activeSkillVisualVariant: AttackVariant;
  counterStanceTimer: number;
  counterFlashTimer: number;
  stoneArmorTimer: number;
  stoneTremorCooldown: number;
  mistSlowTimer: number;
  voidPhaseTimer: number;
  voidPhaseBurstDone: boolean;
  glacialMirrorTimer: number;
  glacialMirrorFlashTimer: number;
  chillTimer: number;
  burnTimer: number;
  burnTickTimer: number;
  crackedGuardTimer: number;
  crackedGuardHits: number;
  soakedTimer: number;
  tailwindTimer: number;
  galeLiftTimer: number;
  shockTimer: number;
  shockHitCount: number;
  dazzleTimer: number;
  voidSiphonTimer: number;
  entangleTimer: number;
  bleedTimer: number;
  bleedTickTimer: number;
  meltdownTimer: number;
  venomTimer: number;
  venomTickTimer: number;
  statusFxTimer: number;
  voltDashDone: boolean;
  solarFlareFlashTimer: number;
  canExtraAirJump: boolean;
  wasUpHeld: boolean;
  secondWindUsed: boolean;
  secondWindFlashTimer: number;
  critEyeFlashTimer: number;
  debuffPotency: number;
  tailwindPotency: number;
  shadowReflexTimer: number;
  shadowReflexTriggeredThisDodge: boolean;
  dashLockTimer: number;
  wallBounceArmed?: boolean;
  reactionCooldown?: number;

  // Input buffer
  buffer: BufferedInput | null;

  // Visual trails
  weaponTrail: TrailPoint[];
  offhandTrail: TrailPoint[];
  kickTrail: TrailPoint[];

  // Unlockable motion trail, aura & weapon silhouette style
  trailStyle: TrailStyleId;
  weaponStyle?: WeaponVariantId;
}

export type ShockwaveKind =
  | 'seismic'
  | 'tidal_whip'
  | 'gale_tornado'
  | 'lightning_pillar'
  | 'ice_wave'
  | 'solar_beam'
  | 'void_rift'
  | 'thorn_leaf'
  | 'thorn_root'
  | 'blade_slash'
  | 'cinder_axe'
  | 'magma_geyser'
  | 'venom_wave'
  | 'astral_crescent'
  | 'throw_projectile';

export interface Shockwave {
  id: number;
  kind: ShockwaveKind;
  ownerId: 'p1' | 'p2';
  style: ElementStyle;
  projectileStyle?: ElementStyle;
  originX: number;
  x: number;
  prevX?: number;
  y: number;
  vx: number;
  width: number;
  height: number;
  damage: number;
  knockback: number;
  stunDuration: number;
  life: number;
  maxLife: number;
  hasHit: boolean;
  hitsRemaining: number;
  hitCooldown: number;
  boomerang?: boolean;
  boomerangReturned?: boolean;
  maxRange?: number;
}

export interface Particle {
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'spark' | 'ember' | 'rock' | 'ring' | 'droplet' | 'wind' | 'dust';
}

export interface FloatingText {
  id: number;
  x: number;
  prevX?: number;
  y: number;
  prevY?: number;
  vx?: number;
  vy: number;
  lane?: 1 | 2 | 3;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export type FloorMarkKind = 'scorch' | 'frost' | 'crater';

export interface FloorMark {
  id: number;
  kind: FloorMarkKind;
  x: number;
  y: number;
  radius: number;
  angle: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  accent: string;
}

export interface DroppedWeapon {
  id: number;
  style: ElementStyle;
  weaponStyle?: WeaponVariantId;
  x: number;
  y: number;
  prevX?: number;
  prevY?: number;
  vx: number;
  vy: number;
  angle: number;
  prevAngle?: number;
  vAngle: number;
  facing: 1 | -1;
  life: number;
  maxLife: number;
  bounces: number;
}

export interface MistZone {
  id: number;
  ownerId: 'p1' | 'p2';
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  kind?: 'water_mist' | 'venom_blossom' | 'molten_patch';
  style?: ElementStyle;
  damagePerTick?: number;
  tickTimer?: number;
}

export type MatchMode =
  | 'versus'
  | 'local_pvp'
  | 'ai_vs_ai'
  | 'training'
  | 'arcade'
  | 'survival'
  | 'eclipse_raid';

export type SpectatorSpeed = 0.5 | 1 | 1.5;

export type RoundFormat = 1 | 3 | 5;

export type AIDifficultyLevel = 'novice' | 'master' | 'grandmaster';

export type ArenaStageId =
  | 'sunset'
  | 'bamboo'
  | 'forge'
  | 'pagoda'
  | 'void_eclipse';

export type ArenaSelection = ArenaStageId | 'random';

export interface ArcadeStage {
  stageNumber: 1 | 2 | 3 | 4 | 5;
  style: ElementStyle;
  enchantment: WeaponEnchantment;
  perks: [MartialPerkId, MartialPerkId];
  difficulty: number;
  isBoss: boolean;
}

export interface ArcadeRunState {
  playerStyle: PlayableElementStyle;
  playerEnchantment: WeaponEnchantment;
  playerPerks: [MartialPerkId, MartialPerkId];
  aiDifficultyLevel: AIDifficultyLevel;
  stages: ArcadeStage[];
  currentStageIndex: number;
  continuesRemaining: number;
  completedStages: number[];
  screen: 'ladder' | 'match' | 'champion';
}

export type DummyBehavior =
  | 'stand'
  | 'crouch'
  | 'block_always'
  | 'block_after_first'
  | 'counter_on_hit'
  | 'jump_loop'
  | 'sparring';

export interface TrainingOptions {
  infiniteHealth: boolean;
  infiniteEnergy: boolean;
  dummyBehavior: DummyBehavior;
  showHitboxes: boolean;
  forceCritDisarm: boolean;
  instantSkillCooldown: boolean;
  damageScalingEnabled: boolean;
  showHitAdvantage?: boolean;
  autoRefill?: boolean;
  showWakeupReversalArc?: boolean;
}

export type ComboHudMode = 'full' | 'compact' | 'off';
export type ComboStarterKind = 'fast' | 'standard' | 'heavy_counter';
export type ComboRankLabel = 'SWIFT' | 'FIERCE' | 'RELENTLESS' | 'MYTHIC';
export type ComboMoveTag = 'CRIT' | 'HEAD' | 'COUNTER' | 'SURGE';
export type ComboMoveCategory =
  | 'light'
  | 'kick'
  | 'heavy'
  | 'throw'
  | 'skill'
  | 'projectile'
  | 'surge';

export interface ComboMoveEntry {
  id: number;
  label: string;
  tags: ComboMoveTag[];
  damage: number;
}

export interface ComboTracker {
  attackerId: 'p1' | 'p2';
  hits: number;
  totalDamage: number;
  lastHitDamage: number;
  scalingPct: number;
  starterKind: ComboStarterKind;
  linkTimer: number;
  linkMaxDuration: number;
  isActive: boolean;
  holdTimer: number;
  fadeTimer: number;
  hitPulseId: number;
  moves: ComboMoveEntry[];
  moveCategories: ComboMoveCategory[];
  dynamicBonusTriggered: boolean;
  isNewRecord: boolean;
  wallBounceUsed?: boolean;
}

export type AnnouncerKind =
  | 'first_strike'
  | 'counter_hit'
  | 'unstoppable'
  | 'reaction'
  | 'throw_break'
  | 'wall_bounce';

export interface AnnouncerCallout {
  id: number;
  kind: AnnouncerKind;
  title: string;
  subtitle: string;
  timer: number;
  duration: number;
}

export interface PlayerStats {
  matchesPlayed: number;
  matchesWon: number;
  perfectRounds: number;
  criticalHits: number;
  weaponDisarms: number;
  highestCombo: number;
  bestSurvivalStreak: number;
  arcadeClears: PlayableElementStyle[];
  grandmasterArcadeClears: PlayableElementStyle[];
  tournamentWins: number;
  tournamentClears: PlayableElementStyle[];
  grandmasterTournamentClears: PlayableElementStyle[];
}

export interface PendingStatDeltas {
  criticalHits: number;
  weaponDisarms: number;
  perfectRounds: number;
  maxCombo: number;
  bestSurvivalStreak: number;
  matchResult: 'win' | 'loss' | null;
}

export interface FighterCombatStats {
  hitsLanded: number;
  criticalHits: number;
  weaponDisarms: number;
  highestCombo: number;
}

export interface FrameAdvantageReadout {
  seq: number;
  frames: number;
  x: number;
  y: number;
  isBlock: boolean;
}

export interface AIState {
  decisionTimer: number;
  desiredRange: number;
  moveDir: -1 | 0 | 1;
  wantsBlock: boolean;
  blockTimer: number;
  wantsJump: boolean;
  wantsCrouch: boolean;
  reactionCooldown: number;
  comboRemaining: number;
  dummyBlockHoldTimer: number;
  dummyWasInHitstun: boolean;
  dummyJumpCooldown: number;
}

export type AIInputCommandKind =
  | 'light'
  | 'heavy'
  | 'kick'
  | 'grapple'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'surge'
  | 'dash'
  | 'dodge';

export interface AIInputHistoryEntry {
  id: number;
  label: string;
  kind: AIInputCommandKind;
  age: number;
}

export interface AIInputSnapshot {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  guard: boolean;
  dashDir: -1 | 0 | 1;
  dodgeDir: -1 | 0 | 1;
  lightTimer: number;
  heavyTimer: number;
  kickTimer: number;
  grappleTimer: number;
  skill1Timer: number;
  skill2Timer: number;
  skill3Timer: number;
  surgeTimer: number;
  dashTimer: number;
  dodgeTimer: number;
  pulseSeq: number;
  history: AIInputHistoryEntry[];
}

export interface HUDStateSnapshot {
  mode: MatchMode;
  arena: ArenaStageId;
  phase: MatchPhase;
  roundNumber: number;
  roundsToWin: number;
  roundTimer: number;
  arcadeStage: number;
  survivalStreak: number;
  aiDifficultyLevel: AIDifficultyLevel;
  ai1DifficultyLevel: AIDifficultyLevel;
  ai2DifficultyLevel: AIDifficultyLevel;
  isBossMatch: boolean;
  mutator: MatchMutatorId;
  weatherPreset: StageWeatherPreset;
  bossPhase2Awakened: boolean;
  bossPhase2Timer: number;
  victoryQuote: string;
  bannerText: string;
  bannerSubtext: string;
  isPerfectRoundBanner: boolean;
  announcer: AnnouncerCallout | null;
  disarmBannerText: string;
  disarmBannerTimer: number;
  isSuperFreeze: boolean;
  isRound1Intro: boolean;
  surgeClash: {
    balance: number;
    timeLeft: number;
    duration: number;
    p1Taps: number;
    p2Taps: number;
    p1Style: ElementStyle;
    p2Style: ElementStyle;
  } | null;
  crew: {
    active: boolean;
    subMode: CrewSubMode;
    p1Team: CrewMemberSlot[];
    p2Team: CrewMemberSlot[];
    p1Index: number;
    p2Index: number;
    p1Resonances: ElementalResonanceId[];
    p2Resonances: ElementalResonanceId[];
    p1NextAssistStyle: PlayableElementStyle | null;
    p2NextAssistStyle: PlayableElementStyle | null;
  } | null;
  raid: {
    active: boolean;
    bossId: RaidBossId;
    difficulty: RaidDifficulty;
    phase: 1 | 2 | 3;
    maxPhases: 3;
    shield: number;
    maxShield: number;
    staggerTimer: number;
  } | null;
  stageHazardsEnabled: boolean;
  windGustDir: -1 | 0 | 1;
  koFinisherActive: boolean;
  winnerId: 'p1' | 'p2' | 'draw' | null;
  winnerX: number | null;
  training: TrainingOptions;
  combo: ComboTracker;
  p1Combo: ComboTracker;
  p2Combo: ComboTracker;
  p1Input: AIInputSnapshot;
  p2Input: AIInputSnapshot;
  combatStats: {
    p1: FighterCombatStats;
    p2: FighterCombatStats;
  };
  p1: {
    name: string;
    style: ElementStyle;
    enchantment: WeaponEnchantment;
    perks: [MartialPerkId, MartialPerkId];
    ironWillCooldown: number;
    isDisarmed: boolean;
    disarmTimer: number;
    hp: number;
    displayHp: number;
    maxHp: number;
    energy: number;
    maxEnergy: number;
    roundsWon: number;
    action: FighterAction;
    dodgeCooldown: number;
    skillCooldowns: [number, number, number];
    assistCooldown: number;
    counterStanceTimer: number;
    stoneArmorTimer: number;
    mistSlowTimer: number;
    glacialMirrorTimer: number;
    chillTimer: number;
    burnTimer: number;
    crackedGuardTimer: number;
    soakedTimer: number;
    tailwindTimer: number;
    galeLiftTimer: number;
    shockTimer: number;
    dazzleTimer: number;
    voidSiphonTimer: number;
    entangleTimer: number;
    bleedTimer: number;
    meltdownTimer: number;
    venomTimer: number;
    secondWindUsed: boolean;
    shadowReflexTimer: number;
  };
  p2: {
    name: string;
    style: ElementStyle;
    enchantment: WeaponEnchantment;
    perks: [MartialPerkId, MartialPerkId];
    ironWillCooldown: number;
    isDisarmed: boolean;
    disarmTimer: number;
    isBoss: boolean;
    voidStance: VoidStance;
    hp: number;
    displayHp: number;
    maxHp: number;
    energy: number;
    maxEnergy: number;
    roundsWon: number;
    action: FighterAction;
    dodgeCooldown: number;
    skillCooldowns: [number, number, number];
    assistCooldown: number;
    counterStanceTimer: number;
    stoneArmorTimer: number;
    mistSlowTimer: number;
    glacialMirrorTimer: number;
    chillTimer: number;
    burnTimer: number;
    crackedGuardTimer: number;
    soakedTimer: number;
    tailwindTimer: number;
    galeLiftTimer: number;
    shockTimer: number;
    dazzleTimer: number;
    voidSiphonTimer: number;
    entangleTimer: number;
    bleedTimer: number;
    meltdownTimer: number;
    venomTimer: number;
    secondWindUsed: boolean;
    shadowReflexTimer: number;
  };
}

export interface SuperFreezeState {
  actorId: 'p1' | 'p2';
  style: ElementStyle;
  elapsed: number;
  prevElapsed?: number;
  duration: number;
  queuedActorIds: Array<'p1' | 'p2'>;
  unleashActorIds: Array<'p1' | 'p2'>;
  particles: Particle[];
}

export interface GameState {
  mode: MatchMode;
  arena: ArenaStageId;
  arcadeStage: number;
  survivalStreak: number;
  aiDifficulty: number;
  aiDifficultyLevel: AIDifficultyLevel;
  ai1DifficultyLevel: AIDifficultyLevel;
  ai2DifficultyLevel: AIDifficultyLevel;
  roundsToWin: number;
  isBossMatch: boolean;
  mutator: MatchMutatorId;
  weatherPreset: StageWeatherPreset;
  bossPhase2Awakened: boolean;
  bossPhase2Timer: number;
  kuraiWaveCooldown: number;
  kuraiAmbushCooldown: number;
  kuraiAmbushTimer: number;
  kuraiAmbushDir: 1 | -1;
  banterP1: string;
  banterP2: string;
  victoryQuote: string;
  phase: MatchPhase;
  roundNumber: number;
  roundTimer: number;
  phaseTimer: number;
  elapsed: number;
  prevElapsed?: number;
  stageElapsed: number;
  prevStageElapsed?: number;
  hitStopTimer: number;
  shakeTimer: number;
  shakeIntensity: number;

  slowMoTimer: number;
  slowMoDuration: number;
  cameraZoom: number;
  prevCameraZoom?: number;
  cameraTargetZoom: number;
  cameraFocusX: number;
  prevCameraFocusX?: number;
  cameraFocusY: number;
  prevCameraFocusY?: number;
  superFreeze: SuperFreezeState | null;
  surgeClash: SurgeClashState | null;
  koFinisherCam: KOFinisherCamState | null;
  stageProps: StagePropsState;
  crew: CrewBattleState | null;
  activeAssists: ActiveAssistActor[];
  raid: RaidBattleState | null;
  hazards: TelegraphedHazard[];
  stageHazardsEnabled: boolean;
  stageShuffleEnabled?: boolean;
  simRng?: {
    next: () => number;
    aiNext: () => number;
    fxNext: () => number;
    getState: () => number;
    setState: (state: number) => void;
    reset: () => void;
    readonly seed: number;
  };
  stageHazardTimer: number;
  weatherIntensity: number;
  windGustVx: number;
  windGustTimer: number;
  windGustCooldown: number;
  bountyTracker: BountyMatchTracker;
  lastP1HitEvent: TrialHitEvent | null;
  p1HitEventSeq: number;
  lastFrameAdvantage: FrameAdvantageReadout | null;
  frameAdvantageSeq: number;
  p1CosmeticsMap?: Partial<Record<PlayableElementStyle, FighterCosmetics>>;
  p2CosmeticsMap?: Partial<Record<PlayableElementStyle, FighterCosmetics>>;

  bannerText: string;
  bannerSubtext: string;
  isPerfectRoundBanner: boolean;
  announcer: AnnouncerCallout | null;
  announcerSeq: number;
  firstStrikeAwarded: boolean;
  p1ComboHits: number;
  p1UnstoppableShownForCombo: boolean;
  p2ComboHits: number;
  p2UnstoppableShownForCombo: boolean;
  pendingStats: PendingStatDeltas;
  combatStats: {
    p1: FighterCombatStats;
    p2: FighterCombatStats;
  };
  matchStatsRecorded: boolean;

  disarmBannerText: string;
  disarmBannerTimer: number;
  winnerId: 'p1' | 'p2' | 'draw' | null;
  victoryPosePlayedSfx: boolean;
  victoryParticleTimer: number;

  introActive: boolean;
  introElapsed: number;
  introDuration: number;
  introSfxTriggered: boolean;
  introParticleTimer: number;
  introThudDoneP1: boolean;
  introThudDoneP2: boolean;
  introSparkDoneP1: boolean;
  introSparkDoneP2: boolean;

  training: TrainingOptions;
  trainingRefillTimer: number;
  comboRecordBaseline: number;
  combo: ComboTracker;
  p1Combo: ComboTracker;
  p2Combo: ComboTracker;

  p1: Fighter;
  p2: Fighter;
  ai: AIState;
  ai1: AIState;
  ai1InputLog: AIInputSnapshot;
  ai2InputLog: AIInputSnapshot;
  aiInputSeq: number;

  shockwaves: Shockwave[];
  droppedWeapons: DroppedWeapon[];
  mistZones: MistZone[];
  floorMarks: FloorMark[];
  particles: Particle[];
  afterimages: Afterimage[];
  floatingTexts: FloatingText[];
  nextEntityId: number;
  vfxPools?: VfxObjectPools;
}
