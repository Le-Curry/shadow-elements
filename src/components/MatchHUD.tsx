import {Crown, Shield, Swords} from 'lucide-react';
import {
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
  SIGNATURE_SKILL_SPECS,
  THROW_SPECS,
} from '../game/constants';
import {
  DEFAULT_KEYBINDS,
  formatKeyCode,
  KeybindConfig,
} from '../game/keybinds';
import {
  AIDifficultyLevel,
  ElementStyle,
  HUDStateSnapshot,
  VoidStance,
  WeaponEnchantment,
} from '../game/types';

interface MatchHUDProps {
  hud: HUDStateSnapshot;
  keybinds?: KeybindConfig;
}

const AI_DIFFICULTY_BADGES: Record<
  AIDifficultyLevel,
  {label: string; border: string; text: string}
> = {
  novice: {
    label: 'Novice AI',
    border: 'border-emerald-400/40 bg-emerald-950/55',
    text: 'text-emerald-300',
  },
  master: {
    label: 'Master AI',
    border: 'border-amber-400/40 bg-amber-950/55',
    text: 'text-amber-300',
  },
  grandmaster: {
    label: 'Grandmaster AI',
    border: 'border-fuchsia-400/50 bg-fuchsia-950/60',
    text: 'text-fuchsia-200',
  },
};

const ENCHANTMENT_BADGE_STYLES: Record<
  WeaponEnchantment,
  {border: string; text: string; dot: string}
> = {
  lifesteal: {
    border: 'border-red-500/40 bg-red-950/55',
    text: 'text-red-300',
    dot: 'bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.85)]',
  },
  overcharge: {
    border: 'border-yellow-400/40 bg-yellow-950/50',
    text: 'text-yellow-300',
    dot: 'bg-yellow-400 shadow-[0_0_6px_rgba(250,204,21,0.85)]',
  },
  iron_will: {
    border: 'border-slate-300/40 bg-slate-900/65',
    text: 'text-slate-200',
    dot: 'bg-slate-200 shadow-[0_0_6px_rgba(226,232,240,0.8)]',
  },
};

function EnchantmentBadge({
  enchantment,
  ironWillCooldown,
  align,
}: {
  enchantment: WeaponEnchantment;
  ironWillCooldown: number;
  align: 'left' | 'right';
}) {
  const spec = ENCHANTMENT_SPECS[enchantment];
  const style = ENCHANTMENT_BADGE_STYLES[enchantment];
  const showCooldown = enchantment === 'iron_will' && ironWillCooldown > 0;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border text-[10px] font-semibold tracking-wide whitespace-nowrap ${style.border} ${style.text} ${
        align === 'right' ? 'flex-row-reverse' : ''
      }`}
    >
      <span className={`w-1.5 h-1.5 rotate-45 shrink-0 ${style.dot}`} />
      <span>{spec.name}</span>
      {showCooldown && (
        <span className="font-mono-tabular opacity-75">
          {ironWillCooldown.toFixed(1)}s
        </span>
      )}
    </span>
  );
}

const VOID_STANCE_BADGES: Record<
  VoidStance,
  {label: string; border: string; text: string; dot: string}
> = {
  fire: {
    label: 'Fire Stance · Speed',
    border: 'border-orange-500/45 bg-orange-950/55',
    text: 'text-orange-300',
    dot: 'bg-orange-500 shadow-[0_0_6px_rgba(255,90,31,0.9)]',
  },
  earth: {
    label: 'Earth Stance · Poise',
    border: 'border-amber-400/45 bg-amber-950/55',
    text: 'text-amber-300',
    dot: 'bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.9)]',
  },
  water: {
    label: 'Water Stance · Reach',
    border: 'border-cyan-400/45 bg-cyan-950/55',
    text: 'text-cyan-300',
    dot: 'bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.9)]',
  },
  wind: {
    label: 'Wind Stance · Recovery',
    border: 'border-emerald-400/45 bg-emerald-950/55',
    text: 'text-emerald-300',
    dot: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]',
  },
};

function getHpGradient(style: ElementStyle, dir: 'left' | 'right'): string {
  const d = dir === 'left' ? 'bg-gradient-to-r' : 'bg-gradient-to-l';
  switch (style) {
    case 'fire':
      return `${d} from-red-700 via-orange-600 to-amber-500`;
    case 'earth':
      return `${d} from-amber-700 via-amber-500 to-yellow-400`;
    case 'water':
      return `${d} from-blue-700 via-cyan-500 to-sky-300`;
    case 'wind':
      return `${d} from-emerald-700 via-emerald-400 to-teal-200`;
    case 'void':
      return `${d} from-purple-900 via-fuchsia-600 to-fuchsia-300`;
  }
}

function getEnergyGradient(
  style: ElementStyle,
  dir: 'left' | 'right',
  ready: boolean,
): string {
  const d = dir === 'left' ? 'bg-gradient-to-r' : 'bg-gradient-to-l';
  if (ready) {
    switch (style) {
      case 'fire':
        return `${d} from-amber-300 via-yellow-200 to-orange-400`;
      case 'earth':
        return `${d} from-yellow-300 via-amber-200 to-yellow-400`;
      case 'water':
        return `${d} from-cyan-300 via-sky-100 to-cyan-400`;
      case 'wind':
        return `${d} from-emerald-200 via-white to-teal-300`;
      case 'void':
        return `${d} from-fuchsia-300 via-white to-purple-300`;
    }
  }
  switch (style) {
    case 'fire':
      return `${d} from-orange-700 to-orange-400`;
    case 'earth':
      return `${d} from-amber-700 to-yellow-400`;
    case 'water':
      return `${d} from-cyan-700 to-cyan-400`;
    case 'wind':
      return `${d} from-emerald-700 to-emerald-300`;
    case 'void':
      return `${d} from-purple-800 to-fuchsia-400`;
  }
}

function RoundPips({
  wins,
  roundsToWin,
  align,
}: {
  wins: number;
  roundsToWin: number;
  align: 'left' | 'right';
}) {
  const pips = Array.from({length: roundsToWin}, (_, idx) => idx < wins);
  return (
    <div
      className={`flex items-center gap-1.5 ${align === 'right' ? 'flex-row-reverse' : ''}`}
      aria-label={`${wins} of ${roundsToWin} rounds won`}
    >
      {pips.map((filled, idx) => (
        <span
          key={idx}
          className={`w-3 h-3 rotate-45 border transition-all duration-200 ${
            filled
              ? 'bg-amber-400 border-amber-200 shadow-[0_0_8px_rgba(251,191,36,0.85)]'
              : 'bg-black/55 border-amber-100/30'
          }`}
        />
      ))}
    </div>
  );
}

export function MatchHUD({hud, keybinds}: MatchHUDProps) {
  const isTraining = hud.mode === 'training';
  const isLocalPvP = hud.mode === 'local_pvp';
  const isSurvival = hud.mode === 'survival';
  const kb = keybinds ?? DEFAULT_KEYBINDS;
  const p1SurgeKey = formatKeyCode(isLocalPvP ? kb.p1.surge : kb.single.surge);
  const p1ThrowKey = formatKeyCode(isLocalPvP ? kb.p1.throw : kb.single.throw);
  const p1SkillKey = formatKeyCode(isLocalPvP ? kb.p1.skill : kb.single.skill);
  const p2SurgeKey = formatKeyCode(kb.p2.surge);
  const p2ThrowKey = formatKeyCode(kb.p2.throw);
  const p2SkillKey = formatKeyCode(kb.p2.skill);
  const p1Spec = FIGHTER_SPECS[hud.p1.style];
  const p2Spec = FIGHTER_SPECS[hud.p2.style];
  const p1ThrowSpec = THROW_SPECS[hud.p1.style];
  const p2ThrowSpec = THROW_SPECS[hud.p2.style];
  const p1SkillSpec = SIGNATURE_SKILL_SPECS[hud.p1.style];
  const p2SkillSpec = SIGNATURE_SKILL_SPECS[hud.p2.style];

  const p1HpPct = Math.max(0, Math.min(100, (hud.p1.hp / hud.p1.maxHp) * 100));
  const p1TrailPct = Math.max(
    0,
    Math.min(100, (hud.p1.displayHp / hud.p1.maxHp) * 100),
  );
  const p1EnergyPct = Math.max(
    0,
    Math.min(100, (hud.p1.energy / hud.p1.maxEnergy) * 100),
  );
  const p1SurgeReady = hud.p1.energy >= hud.p1.maxEnergy;

  const p2HpPct = Math.max(0, Math.min(100, (hud.p2.hp / hud.p2.maxHp) * 100));
  const p2TrailPct = Math.max(
    0,
    Math.min(100, (hud.p2.displayHp / hud.p2.maxHp) * 100),
  );
  const p2EnergyPct = Math.max(
    0,
    Math.min(100, (hud.p2.energy / hud.p2.maxEnergy) * 100),
  );
  const p2SurgeReady = hud.p2.energy >= hud.p2.maxEnergy;

  const showCombo =
    isTraining && hud.combo.hits > 0 && hud.combo.fadeTimer > 0;
  const comboOpacity = hud.combo.isActive
    ? 1
    : Math.max(0, Math.min(1, hud.combo.fadeTimer / 0.4));

  return (
    <>
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 pt-12 sm:pt-3.5 ${
          isTraining
            ? 'px-3 sm:pl-4 sm:pr-56 lg:px-60'
            : 'px-3 sm:pl-4 sm:pr-48 md:pr-52 lg:px-56'
        }`}
      >
        <div className="max-w-[1120px] mx-auto grid grid-cols-[1fr_auto_1fr] items-start gap-2 sm:gap-5">
          {/* Player 1 HUD (Left) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display text-xs sm:text-sm font-extrabold tracking-wider uppercase text-amber-50 truncate">
                  {isLocalPvP ? `P1 — ${hud.p1.name}` : hud.p1.name}
                </span>
                <span className="hidden sm:inline text-[11px] text-amber-200/65 whitespace-nowrap">
                  {p1Spec.weaponName}
                </span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="font-mono-tabular text-xs font-semibold text-amber-100/85">
                  {Math.ceil(hud.p1.hp)}/{hud.p1.maxHp}
                </span>
                {!isTraining && (
                  <RoundPips
                    wins={hud.p1.roundsWon}
                    roundsToWin={hud.roundsToWin}
                    align="left"
                  />
                )}
              </div>
            </div>

            <div className="relative h-4 sm:h-5 w-full bg-black/70 border border-amber-100/20 rounded-sm overflow-hidden shadow-md">
              <div
                className="absolute inset-y-0 left-0 bg-amber-100/85 transition-[width] duration-75"
                style={{width: `${p1TrailPct}%`}}
              />
              <div
                className={`absolute inset-y-0 left-0 ${getHpGradient(hud.p1.style, 'left')}`}
                style={{width: `${p1HpPct}%`}}
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="relative h-2.5 flex-1 bg-black/65 border border-amber-100/15 rounded-sm overflow-hidden">
                <div
                  className={`absolute inset-y-0 left-0 transition-[width] duration-75 ${getEnergyGradient(
                    hud.p1.style,
                    'left',
                    p1SurgeReady,
                  )}`}
                  style={{width: `${p1EnergyPct}%`}}
                />
              </div>
              <span
                className={`font-mono-tabular text-[11px] font-semibold whitespace-nowrap ${
                  p1SurgeReady ? 'text-yellow-300' : 'text-amber-100/60'
                }`}
              >
                {p1SurgeReady
                  ? `${p1Spec.surgeName} Ready (${p1SurgeKey})`
                  : `${Math.floor(p1EnergyPct)}%`}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <EnchantmentBadge
                enchantment={hud.p1.enchantment}
                ironWillCooldown={hud.p1.ironWillCooldown}
                align="left"
              />
              {hud.p1.isDisarmed && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border border-rose-400/55 bg-rose-950/75 text-rose-200 text-[10px] font-bold tracking-wider uppercase whitespace-nowrap">
                  <span>DISARMED</span>
                  <span className="font-mono-tabular">
                    {hud.p1.disarmTimer.toFixed(1)}s
                  </span>
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-mono-tabular text-[10px] font-semibold whitespace-nowrap ${
                  hud.p1.throwCooldown <= 0
                    ? 'border-amber-300/45 bg-amber-950/50 text-amber-200'
                    : 'border-amber-100/15 bg-black/50 text-amber-100/50'
                }`}
                title={`${p1ThrowSpec.name} (${p1ThrowKey})`}
              >
                <span>
                  {hud.p1.throwCooldown <= 0
                    ? `${p1ThrowSpec.name} Ready`
                    : `Throw ${hud.p1.throwCooldown.toFixed(1)}s`}
                </span>
              </span>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-mono-tabular text-[10px] font-semibold whitespace-nowrap ${
                  hud.p1.counterStanceTimer > 0
                    ? 'border-orange-400/70 bg-orange-950/70 text-orange-200'
                    : hud.p1.stoneArmorTimer > 0
                      ? 'border-amber-300/75 bg-amber-950/75 text-amber-200'
                      : hud.p1.skillCooldown <= 0
                        ? 'border-amber-200/45 bg-black/60 text-amber-100'
                        : 'border-amber-100/15 bg-black/50 text-amber-100/50'
                }`}
                title={`${p1SkillSpec.name} (${p1SkillKey})`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{backgroundColor: p1SkillSpec.accent}}
                />
                <span>
                  {hud.p1.counterStanceTimer > 0
                    ? `Counter ${hud.p1.counterStanceTimer.toFixed(1)}s`
                    : hud.p1.stoneArmorTimer > 0
                      ? `Stone Skin ${hud.p1.stoneArmorTimer.toFixed(1)}s`
                      : hud.p1.skillCooldown <= 0
                        ? `${p1SkillSpec.name} (${p1SkillKey})`
                        : `Skill ${hud.p1.skillCooldown.toFixed(1)}s`}
                </span>
              </span>
              {hud.p1.mistSlowTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-cyan-400/50 bg-cyan-950/65 text-cyan-200 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Slowed
                </span>
              )}
              <span
                className={`hidden md:inline font-mono-tabular text-[11px] whitespace-nowrap ${
                  hud.p1.dodgeCooldown <= 0
                    ? 'text-amber-200/75'
                    : 'text-amber-100/40'
                }`}
              >
                {hud.p1.dodgeCooldown <= 0
                  ? 'Step Ready'
                  : `Step ${hud.p1.dodgeCooldown.toFixed(1)}s`}
              </span>
            </div>
          </div>

          {/* Center Timer & Round / Stage / Survival Streak / Training Badge */}
          {isTraining ? (
            <div className="flex flex-col items-center justify-center px-2.5 sm:px-4 py-1 sm:py-1.5 bg-black/65 border border-amber-200/20 rounded-lg backdrop-blur-sm shadow-lg min-w-[70px] sm:min-w-[100px]">
              <span className="text-[9px] sm:text-[10px] font-semibold tracking-widest uppercase text-amber-300/85">
                Dojo
              </span>
              <span className="font-display text-[11px] sm:text-sm font-bold tracking-wider uppercase text-amber-50">
                Training
              </span>
            </div>
          ) : (
            <div
              className={`flex flex-col items-center justify-center px-2.5 sm:px-4 py-1 sm:py-1.5 bg-black/65 border rounded-lg backdrop-blur-sm shadow-lg min-w-[76px] sm:min-w-[116px] ${
                hud.isBossMatch
                  ? 'border-fuchsia-400/35'
                  : isSurvival
                    ? 'border-rose-400/35'
                    : 'border-amber-200/20'
              }`}
            >
              <span
                className={`text-[9px] sm:text-[10px] font-semibold tracking-widest uppercase whitespace-nowrap ${
                  hud.isBossMatch
                    ? 'text-fuchsia-300/90'
                    : isSurvival
                      ? 'text-rose-300 font-bold'
                      : 'text-amber-200/75'
                }`}
              >
                {hud.mode === 'arcade'
                  ? `Stage ${hud.arcadeStage}/5 · Rd ${hud.roundNumber}`
                  : isSurvival
                    ? `WIN STREAK: ${hud.survivalStreak}`
                    : `Round ${hud.roundNumber}`}
              </span>
              <span
                className={`font-mono-tabular text-xl sm:text-3xl font-bold leading-tight ${
                  hud.roundTimer <= 10 ? 'text-orange-400' : 'text-amber-50'
                }`}
              >
                {String(hud.roundTimer).padStart(2, '0')}
              </span>
            </div>
          )}

          {/* Opponent / Dummy HUD (Right - Mirrored) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 flex-row-reverse">
              <div className="flex items-center gap-2 flex-row-reverse min-w-0">
                <span
                  className={`font-display text-xs sm:text-sm font-extrabold tracking-wider uppercase truncate ${
                    hud.p2.isBoss ? 'text-fuchsia-200' : 'text-amber-50'
                  }`}
                >
                  {isLocalPvP ? `P2 — ${hud.p2.name}` : hud.p2.name}
                </span>
                <span className="hidden sm:inline text-[11px] text-amber-200/65 whitespace-nowrap">
                  {isTraining
                    ? `Dummy · ${p2Spec.weaponName}`
                    : hud.p2.isBoss
                      ? `Void Master · ${p2Spec.weaponName}`
                      : p2Spec.weaponName}
                </span>
              </div>
              <div className="flex items-center gap-2.5 flex-row-reverse shrink-0">
                <span className="font-mono-tabular text-xs font-semibold text-amber-100/85">
                  {Math.ceil(hud.p2.hp)}/{hud.p2.maxHp}
                </span>
                {!isTraining && (
                  <RoundPips
                    wins={hud.p2.roundsWon}
                    roundsToWin={hud.roundsToWin}
                    align="right"
                  />
                )}
              </div>
            </div>

            <div className="relative h-4 sm:h-5 w-full bg-black/70 border border-amber-100/20 rounded-sm overflow-hidden shadow-md">
              <div
                className="absolute inset-y-0 right-0 bg-amber-100/85 transition-[width] duration-75"
                style={{width: `${p2TrailPct}%`}}
              />
              <div
                className={`absolute inset-y-0 right-0 ${getHpGradient(hud.p2.style, 'right')}`}
                style={{width: `${p2HpPct}%`}}
              />
            </div>

            <div className="flex items-center gap-2 flex-row-reverse">
              <div className="relative h-2.5 flex-1 bg-black/65 border border-amber-100/15 rounded-sm overflow-hidden">
                <div
                  className={`absolute inset-y-0 right-0 transition-[width] duration-75 ${getEnergyGradient(
                    hud.p2.style,
                    'right',
                    p2SurgeReady,
                  )}`}
                  style={{width: `${p2EnergyPct}%`}}
                />
              </div>
              <span
                className={`font-mono-tabular text-[11px] font-semibold whitespace-nowrap ${
                  p2SurgeReady ? 'text-yellow-300' : 'text-amber-100/60'
                }`}
              >
                {p2SurgeReady
                  ? isLocalPvP
                    ? `${p2Spec.surgeName} Ready (${p2SurgeKey})`
                    : 'Surge Ready'
                  : `${Math.floor(p2EnergyPct)}%`}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 flex-wrap">
              {isLocalPvP && (
                <span
                  className={`hidden md:inline font-mono-tabular text-[11px] whitespace-nowrap ${
                    hud.p2.dodgeCooldown <= 0
                      ? 'text-amber-200/75'
                      : 'text-amber-100/40'
                  }`}
                >
                  {hud.p2.dodgeCooldown <= 0
                    ? 'Step Ready'
                    : `Step ${hud.p2.dodgeCooldown.toFixed(1)}s`}
                </span>
              )}
              {hud.p2.mistSlowTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-cyan-400/50 bg-cyan-950/65 text-cyan-200 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Slowed
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-mono-tabular text-[10px] font-semibold whitespace-nowrap ${
                  hud.p2.counterStanceTimer > 0
                    ? 'border-orange-400/70 bg-orange-950/70 text-orange-200'
                    : hud.p2.stoneArmorTimer > 0
                      ? 'border-amber-300/75 bg-amber-950/75 text-amber-200'
                      : hud.p2.skillCooldown <= 0
                        ? 'border-cyan-200/40 bg-black/60 text-cyan-100'
                        : 'border-amber-100/15 bg-black/50 text-amber-100/50'
                }`}
                title={`${p2SkillSpec.name}${isLocalPvP ? ` (${p2SkillKey})` : ''}`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{backgroundColor: p2SkillSpec.accent}}
                />
                <span>
                  {hud.p2.counterStanceTimer > 0
                    ? `Counter ${hud.p2.counterStanceTimer.toFixed(1)}s`
                    : hud.p2.stoneArmorTimer > 0
                      ? `Stone Skin ${hud.p2.stoneArmorTimer.toFixed(1)}s`
                      : hud.p2.skillCooldown <= 0
                        ? isLocalPvP
                          ? `${p2SkillSpec.name} (${p2SkillKey})`
                          : `${p2SkillSpec.name} Ready`
                        : `Skill ${hud.p2.skillCooldown.toFixed(1)}s`}
                </span>
              </span>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-mono-tabular text-[10px] font-semibold whitespace-nowrap ${
                  hud.p2.throwCooldown <= 0
                    ? 'border-cyan-300/40 bg-cyan-950/45 text-cyan-200'
                    : 'border-amber-100/15 bg-black/50 text-amber-100/50'
                }`}
                title={`${p2ThrowSpec.name}${isLocalPvP ? ` (${p2ThrowKey})` : ''}`}
              >
                <span>
                  {hud.p2.throwCooldown <= 0
                    ? `${p2ThrowSpec.name} Ready`
                    : `Throw ${hud.p2.throwCooldown.toFixed(1)}s`}
                </span>
              </span>
              {hud.p2.isDisarmed && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border border-rose-400/55 bg-rose-950/75 text-rose-200 text-[10px] font-bold tracking-wider uppercase whitespace-nowrap">
                  <span>DISARMED</span>
                  <span className="font-mono-tabular">
                    {hud.p2.disarmTimer.toFixed(1)}s
                  </span>
                </span>
              )}
              {hud.p2.isBoss && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border text-[10px] font-semibold tracking-wide whitespace-nowrap ${VOID_STANCE_BADGES[hud.p2.voidStance].border} ${VOID_STANCE_BADGES[hud.p2.voidStance].text}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${VOID_STANCE_BADGES[hud.p2.voidStance].dot}`}
                  />
                  <span>{VOID_STANCE_BADGES[hud.p2.voidStance].label}</span>
                </span>
              )}
              {(hud.mode === 'versus' ||
                hud.mode === 'arcade' ||
                hud.mode === 'survival') &&
                (() => {
                  const badge = AI_DIFFICULTY_BADGES[hud.aiDifficultyLevel];
                  return (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border text-[10px] font-semibold tracking-wide whitespace-nowrap ${badge.border} ${badge.text}`}
                    >
                      {hud.aiDifficultyLevel === 'grandmaster' ? (
                        <Crown className="w-3 h-3 shrink-0" />
                      ) : hud.aiDifficultyLevel === 'master' ? (
                        <Swords className="w-3 h-3 shrink-0" />
                      ) : (
                        <Shield className="w-3 h-3 shrink-0" />
                      )}
                      <span>{badge.label}</span>
                    </span>
                  );
                })()}
              <EnchantmentBadge
                enchantment={hud.p2.enchantment}
                ironWillCooldown={hud.p2.ironWillCooldown}
                align="right"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Live Combo & Damage Counter (Training Mode) */}
      {showCombo && (
        <div
          className="pointer-events-none absolute top-32 sm:top-32 left-3 sm:left-6 z-20 transition-opacity duration-150"
          style={{opacity: comboOpacity}}
        >
          <div className="bg-black/75 border border-amber-300/35 rounded-lg px-3 py-2 sm:px-4 sm:py-3 shadow-2xl backdrop-blur-sm min-w-[138px] sm:min-w-[168px]">
            <div
              key={hud.combo.hitPulseId}
              className="animate-combo-pop font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-amber-300 drop-shadow-[0_2px_10px_rgba(245,158,11,0.45)]"
            >
              {hud.combo.hits} {hud.combo.hits === 1 ? 'HIT' : 'HITS'}!
            </div>

            <div className="mt-2 pt-2 border-t border-amber-100/15 flex flex-col gap-1 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="text-amber-100/65 uppercase tracking-wider text-[10px] font-semibold">
                  Total Damage
                </span>
                <span className="font-mono-tabular font-bold text-amber-50 text-sm">
                  {hud.combo.totalDamage}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-amber-100/65 uppercase tracking-wider text-[10px] font-semibold">
                  Last Hit
                </span>
                <span className="font-mono-tabular font-semibold text-orange-300">
                  {hud.combo.lastHitDamage}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
