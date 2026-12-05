export type ElementalMasterStyle =
  | 'fire'
  | 'earth'
  | 'water'
  | 'wind'
  | 'lightning'
  | 'ice'
  | 'light';

export type PlayableElementStyle = ElementalMasterStyle | 'void';

export type ElementStyle = PlayableElementStyle;

export type VoidStance = 'fire' | 'earth' | 'water' | 'wind';

export type WeaponEnchantment = 'lifesteal' | 'overcharge' | 'iron_will';

export type MartialPerkId =
  | 'shockwave_guard'
  | 'headhunter'
  | 'iron_grip'
  | 'acrobat'
  | 'energy_siphon'
  | 'second_wind';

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
  | 'throw'
  | 'skill'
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
  throwPressed: boolean;
  skillPressed: boolean;
  dodgeDir: -1 | 0 | 1;
}

export interface BufferedInput {
  command: BufferedCommand;
  expiresAt: number;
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
  actionDuration: number;
  attackPhase: AttackPhase;
  hasHitCurrentAttack: boolean;
  stunTimer: number;
  blockFlashTimer: number;
  hitFlashTimer: number;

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

  // Active Signature Skill & Equipable Martial Perks
  perks: [MartialPerkId, MartialPerkId];
  skillCooldown: number;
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
  voltDashDone: boolean;
  solarFlareFlashTimer: number;
  canExtraAirJump: boolean;
  wasUpHeld: boolean;
  wasHoldingAway: boolean;
  awayHoldDuration: number;
  secondWindUsed: boolean;
  secondWindFlashTimer: number;
  parryFlashTimer: number;

  // Input buffer
  buffer: BufferedInput | null;

  // Visual trails
  weaponTrail: TrailPoint[];
  offhandTrail: TrailPoint[];
  kickTrail: TrailPoint[];
}

export type ShockwaveKind =
  | 'seismic'
  | 'tidal_whip'
  | 'gale_tornado'
  | 'lightning_pillar'
  | 'ice_wave'
  | 'solar_beam'
  | 'void_rift'
  | 'throw_projectile';

export interface Shockwave {
  id: number;
  kind: ShockwaveKind;
  ownerId: 'p1' | 'p2';
  style: ElementStyle;
  projectileStyle?: ElementStyle;
  originX: number;
  x: number;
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
}

export interface Particle {
  x: number;
  y: number;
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
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface DroppedWeapon {
  id: number;
  style: ElementStyle;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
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
}

export type MatchMode =
  | 'versus'
  | 'local_pvp'
  | 'ai_vs_ai'
  | 'training'
  | 'arcade'
  | 'survival';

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
  | 'block_always'
  | 'block_after_first'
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
}

export type AnnouncerKind =
  | 'first_strike'
  | 'counter_hit'
  | 'unstoppable';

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
  | 'throw'
  | 'skill'
  | 'surge'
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
  dodgeDir: -1 | 0 | 1;
  lightTimer: number;
  heavyTimer: number;
  kickTimer: number;
  grappleTimer: number;
  throwTimer: number;
  skillTimer: number;
  surgeTimer: number;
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
  bannerText: string;
  bannerSubtext: string;
  isPerfectRoundBanner: boolean;
  announcer: AnnouncerCallout | null;
  disarmBannerText: string;
  disarmBannerTimer: number;
  isSuperFreeze: boolean;
  isRound1Intro: boolean;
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
    throwCooldown: number;
    skillCooldown: number;
    counterStanceTimer: number;
    stoneArmorTimer: number;
    mistSlowTimer: number;
    glacialMirrorTimer: number;
    chillTimer: number;
    secondWindUsed: boolean;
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
    throwCooldown: number;
    skillCooldown: number;
    counterStanceTimer: number;
    stoneArmorTimer: number;
    mistSlowTimer: number;
    glacialMirrorTimer: number;
    chillTimer: number;
    secondWindUsed: boolean;
  };
}

export interface SuperFreezeState {
  actorId: 'p1' | 'p2';
  style: ElementStyle;
  elapsed: number;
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
  phase: MatchPhase;
  roundNumber: number;
  roundTimer: number;
  phaseTimer: number;
  elapsed: number;
  stageElapsed: number;
  hitStopTimer: number;
  shakeTimer: number;
  shakeIntensity: number;

  slowMoTimer: number;
  slowMoDuration: number;
  cameraZoom: number;
  cameraTargetZoom: number;
  cameraFocusX: number;
  cameraFocusY: number;
  superFreeze: SuperFreezeState | null;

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
  particles: Particle[];
  afterimages: Afterimage[];
  floatingTexts: FloatingText[];
  nextEntityId: number;
}
