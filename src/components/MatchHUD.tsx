import {memo, MutableRefObject} from 'react';
import {Crown, Shield, Sparkles, Swords} from 'lucide-react';
import {
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
  getComboRankLabel,
} from '../game/constants';
import {
  DEFAULT_KEYBINDS,
  formatKeyCode,
  KeybindConfig,
} from '../game/keybinds';
import {getMasteryRankInfo} from '../game/mastery';
import {RAID_BOSS_SPECS, RAID_DIFFICULTY_META} from '../game/raid';
import {ELEMENTAL_RESONANCES} from '../game/resonance';
import {getFighterComboSkillList} from '../game/skills';
import {
  AIDifficultyLevel,
  ComboHudMode,
  ComboMoveTag,
  ComboRankLabel,
  ComboTracker,
  ElementStyle,
  HUDStateSnapshot,
  VoidStance,
  WeaponEnchantment,
} from '../game/types';

export interface MatchHUDLiveRefs {
  p1HpBar: HTMLDivElement | null;
  p1TrailBar: HTMLDivElement | null;
  p1EnergyBar: HTMLDivElement | null;
  p2HpBar: HTMLDivElement | null;
  p2TrailBar: HTMLDivElement | null;
  p2EnergyBar: HTMLDivElement | null;
  p1ComboRoot: HTMLDivElement | null;
  p1ComboBar: HTMLDivElement | null;
  p2ComboRoot: HTMLDivElement | null;
  p2ComboBar: HTMLDivElement | null;
  fpsCounterBadge: HTMLDivElement | null;
  fpsCounterText: HTMLSpanElement | null;
}

interface MatchHUDProps {
  hud: HUDStateSnapshot;
  keybinds?: KeybindConfig;
  comboHudMode?: ComboHudMode;
  touchControlsVisible?: boolean;
  showFpsCounter?: boolean;
  p1MasteryXp?: number;
  liveRefs?: MutableRefObject<MatchHUDLiveRefs>;
}

const ELEMENT_COMBO_THEMES: Record<
  ElementStyle,
  {
    border: string;
    glow: string;
    barClass: string;
    chipClass: string;
    fighterTint: string;
  }
> = {
  fire: {
    border: 'border-orange-400/55',
    glow: '0 8px 28px rgba(255, 90, 31, 0.28)',
    barClass: 'bg-gradient-to-r from-red-500 via-orange-400 to-amber-300',
    chipClass: 'border-orange-400/35 bg-orange-950/50 text-orange-100',
    fighterTint: 'text-orange-200/80',
  },
  earth: {
    border: 'border-amber-400/55',
    glow: '0 8px 28px rgba(245, 158, 11, 0.28)',
    barClass: 'bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-300',
    chipClass: 'border-amber-400/35 bg-amber-950/50 text-amber-100',
    fighterTint: 'text-amber-200/80',
  },
  water: {
    border: 'border-cyan-400/55',
    glow: '0 8px 28px rgba(6, 182, 212, 0.28)',
    barClass: 'bg-gradient-to-r from-blue-500 via-cyan-400 to-sky-200',
    chipClass: 'border-cyan-400/35 bg-cyan-950/50 text-cyan-100',
    fighterTint: 'text-cyan-200/80',
  },
  wind: {
    border: 'border-emerald-400/55',
    glow: '0 8px 28px rgba(52, 211, 153, 0.26)',
    barClass: 'bg-gradient-to-r from-emerald-600 via-emerald-400 to-teal-200',
    chipClass: 'border-emerald-400/35 bg-emerald-950/50 text-emerald-100',
    fighterTint: 'text-emerald-200/80',
  },
  lightning: {
    border: 'border-violet-400/60',
    glow: '0 8px 28px rgba(139, 92, 246, 0.32)',
    barClass: 'bg-gradient-to-r from-indigo-500 via-violet-400 to-fuchsia-200',
    chipClass: 'border-violet-400/40 bg-indigo-950/55 text-violet-100',
    fighterTint: 'text-violet-200/80',
  },
  ice: {
    border: 'border-sky-300/60',
    glow: '0 8px 28px rgba(56, 189, 248, 0.3)',
    barClass: 'bg-gradient-to-r from-sky-600 via-sky-300 to-white',
    chipClass: 'border-sky-300/40 bg-sky-950/55 text-sky-100',
    fighterTint: 'text-sky-200/80',
  },
  light: {
    border: 'border-yellow-300/65',
    glow: '0 8px 28px rgba(250, 204, 21, 0.32)',
    barClass: 'bg-gradient-to-r from-amber-500 via-yellow-300 to-white',
    chipClass: 'border-yellow-300/40 bg-amber-950/50 text-yellow-100',
    fighterTint: 'text-yellow-200/80',
  },
  void: {
    border: 'border-fuchsia-400/60',
    glow: '0 8px 28px rgba(192, 38, 211, 0.34)',
    barClass: 'bg-gradient-to-r from-purple-700 via-fuchsia-500 to-pink-200',
    chipClass: 'border-fuchsia-400/40 bg-purple-950/55 text-fuchsia-100',
    fighterTint: 'text-fuchsia-200/80',
  },
};

const COMBO_RANK_STYLES: Record<
  ComboRankLabel,
  {labelColor: string; hitColor: string; rankBadge: string}
> = {
  SWIFT: {
    labelColor: 'text-cyan-300',
    hitColor: 'text-amber-100',
    rankBadge: 'border-cyan-400/45 bg-cyan-950/65 text-cyan-200',
  },
  FIERCE: {
    labelColor: 'text-amber-300',
    hitColor: 'text-amber-300',
    rankBadge: 'border-amber-400/50 bg-amber-950/65 text-amber-200',
  },
  RELENTLESS: {
    labelColor: 'text-orange-300',
    hitColor: 'text-orange-300',
    rankBadge: 'border-orange-400/60 bg-orange-950/70 text-orange-200',
  },
  MYTHIC: {
    labelColor: 'text-fuchsia-200',
    hitColor: 'text-yellow-300',
    rankBadge: 'border-fuchsia-400/65 bg-fuchsia-950/70 text-fuchsia-100',
  },
};

const COMBO_TAG_STYLES: Record<ComboMoveTag, string> = {
  CRIT: 'border-yellow-300/60 bg-yellow-400/20 text-yellow-200',
  HEAD: 'border-orange-400/60 bg-orange-500/20 text-orange-200',
  COUNTER: 'border-rose-400/60 bg-rose-500/25 text-rose-200',
  SURGE: 'border-fuchsia-400/65 bg-fuchsia-500/25 text-fuchsia-200',
};

function LiveComboMeter({
  tracker,
  style,
  align,
  isTraining,
  fighterLabel,
  comboHudMode,
  touchControlsVisible,
  onRootRef,
  onBarRef,
}: {
  tracker: ComboTracker;
  style: ElementStyle;
  align: 'left' | 'right';
  isTraining: boolean;
  fighterLabel: string;
  comboHudMode: ComboHudMode;
  touchControlsVisible: boolean;
  onRootRef?: (el: HTMLDivElement | null) => void;
  onBarRef?: (el: HTMLDivElement | null) => void;
}) {
  if (comboHudMode === 'off') return null;
  if (tracker.hits < 2) return null;
  if (!tracker.isActive && tracker.holdTimer <= 0 && tracker.fadeTimer <= 0) {
    return null;
  }

  const opacity =
    tracker.isActive || tracker.holdTimer > 0
      ? 1
      : Math.max(0, Math.min(1, tracker.fadeTimer / 0.35));

  const elementTheme = ELEMENT_COMBO_THEMES[style];
  const rank = getComboRankLabel(tracker.hits);
  const rankStyle = COMBO_RANK_STYLES[rank];
  const linkRatio = tracker.isActive
    ? Math.max(
        0,
        Math.min(
          1,
          tracker.linkTimer / Math.max(0.01, tracker.linkMaxDuration),
        ),
      )
    : 0;

  const posClass =
    align === 'left'
      ? 'left-2.5 sm:left-6'
      : isTraining
        ? 'right-2.5 sm:right-[264px]'
        : 'right-2.5 sm:right-6';

  const isCompact = comboHudMode === 'compact';

  return (
    <div
      ref={onRootRef}
      className={`pointer-events-none absolute ${
        touchControlsVisible
          ? 'top-[116px] sm:top-[132px]'
          : 'top-[120px] sm:top-[132px]'
      } ${posClass} z-20 will-change-[opacity]`}
      style={{opacity}}
    >
      <div
        className={`bg-[#0b070a]/90 border ${
          tracker.isNewRecord ? 'border-yellow-300/80' : elementTheme.border
        } rounded-md ${
          isCompact
            ? 'px-2.5 py-1.5 sm:px-3.5 sm:py-2 min-w-[134px] sm:min-w-[172px] max-w-[170px] sm:max-w-[230px]'
            : 'px-2.5 py-2 sm:px-3.5 sm:py-2.5 min-w-[154px] sm:min-w-[224px] max-w-[184px] sm:max-w-[320px]'
        } ${align === 'right' ? 'text-right' : 'text-left'}`}
        style={{
          boxShadow: tracker.isNewRecord
            ? '0 8px 30px rgba(250, 204, 21, 0.35)'
            : elementTheme.glow,
        }}
      >
        {(tracker.isNewRecord || tracker.dynamicBonusTriggered) && (
          <div
            className={`mb-1 flex flex-wrap gap-1 ${
              align === 'right' ? 'justify-end' : 'justify-start'
            }`}
          >
            {tracker.isNewRecord && (
              <span className="animate-combo-pop inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs border border-yellow-300/80 bg-gradient-to-r from-amber-500/35 to-yellow-400/30 text-yellow-200 font-display text-[9px] sm:text-[10px] font-black tracking-[0.18em] uppercase shadow-[0_0_12px_rgba(250,204,21,0.45)]">
                <Sparkles className="w-2.5 h-2.5 text-yellow-200 shrink-0" />
                <span>NEW RECORD!</span>
              </span>
            )}
            {tracker.dynamicBonusTriggered && (
              <span className="animate-combo-pop inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs border border-sky-300/80 bg-sky-500/25 text-sky-200 font-display text-[9px] sm:text-[10px] font-black tracking-[0.14em] uppercase whitespace-nowrap">
                <Sparkles className="w-2.5 h-2.5 text-sky-200 shrink-0" />
                <span>DYNAMIC COMBO! +10%</span>
              </span>
            )}
          </div>
        )}

        {/* Style Rank Stamp & Fighter Name */}
        <div
          className={`flex items-center justify-between gap-2 ${
            align === 'right' ? 'flex-row-reverse' : ''
          }`}
        >
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded-xs border font-display text-combo-meta font-extrabold tracking-[0.18em] uppercase whitespace-nowrap ${rankStyle.rankBadge}`}
          >
            {rank}
          </span>
          <span
            className={`text-combo-meta font-semibold uppercase tracking-wider truncate max-w-[90px] sm:max-w-[130px] ${elementTheme.fighterTint}`}
          >
            {fighterLabel}
          </span>
        </div>

        {/* Animated Hit Counter */}
        <div
          key={tracker.hitPulseId}
          className={`animate-combo-pop mt-1 font-display text-combo-hits font-black tracking-wide whitespace-nowrap ${rankStyle.hitColor}`}
        >
          {tracker.hits} HITS!
        </div>

        {/* Combo Link Timer Bar (GPU-composited scaleX updated directly via ref) */}
        <div className="mt-1.5 sm:mt-2 h-1.5 w-full bg-black/80 border border-amber-100/15 rounded-xs overflow-hidden">
          <div
            ref={onBarRef}
            className={`h-full w-full will-change-transform ${elementTheme.barClass} ${
              align === 'right' ? 'origin-right' : 'origin-left'
            }`}
            style={{transform: `scaleX(${linkRatio})`}}
          />
        </div>

        {/* Total Damage, Latest Hit & Live Scaling Readout */}
        <div
          className={`mt-1.5 flex items-center justify-between gap-2 text-combo-meta font-mono-tabular ${
            align === 'right' ? 'flex-row-reverse' : ''
          }`}
        >
          <div
            className={`flex items-baseline gap-1.5 whitespace-nowrap ${
              align === 'right' ? 'flex-row-reverse' : ''
            }`}
          >
            <span className="font-bold text-amber-50">
              {tracker.totalDamage} DMG
            </span>
            {!isCompact && tracker.lastHitDamage > 0 && (
              <span className="text-[9px] sm:text-[10px] font-semibold text-amber-200/75">
                (+{tracker.lastHitDamage})
              </span>
            )}
          </div>
          {!isCompact && (
            <span
              className={`font-semibold whitespace-nowrap ${
                tracker.scalingPct >= 85
                  ? 'text-emerald-300/95'
                  : tracker.scalingPct >= 55
                    ? 'text-amber-300/95'
                    : 'text-orange-300/95'
              }`}
            >
              {tracker.scalingPct}% SCALE
            </span>
          )}
        </div>

        {/* Live Move-by-Move Chain Feed (Last 4 Moves, Full Mode Only) */}
        {!isCompact && tracker.moves.length > 0 && (
          <div
            className={`mt-1.5 pt-1.5 border-t border-amber-100/12 flex flex-wrap items-center gap-1 ${
              align === 'right' ? 'justify-end' : 'justify-start'
            }`}
          >
            {tracker.moves.map((move, idx) => (
              <span
                key={move.id}
                className="inline-flex items-center gap-1 max-w-full"
              >
                {idx > 0 && (
                  <span
                    className="text-[9px] font-bold text-amber-300/65 select-none" aria-hidden="true"
                  >
                    →
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs border text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap ${elementTheme.chipClass}`}
                >
                  <span>{move.label}</span>
                  {move.tags.map((tag) => (
                    <span
                      key={tag}
                      className={`px-1 py-[1px] rounded-[2px] border text-[8px] font-extrabold tracking-wider uppercase ${COMBO_TAG_STYLES[tag]}`}
                    >
                      {tag}
                    </span>
                  ))}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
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
    case 'lightning':
      return `${d} from-indigo-800 via-indigo-500 to-violet-300`;
    case 'ice':
      return `${d} from-sky-800 via-sky-400 to-cyan-200`;
    case 'light':
      return `${d} from-amber-600 via-yellow-400 to-yellow-100`;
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
      case 'lightning':
        return `${d} from-indigo-300 via-white to-violet-300`;
      case 'ice':
        return `${d} from-sky-200 via-white to-cyan-300`;
      case 'light':
        return `${d} from-yellow-200 via-white to-amber-300`;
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
    case 'lightning':
      return `${d} from-indigo-700 to-violet-400`;
    case 'ice':
      return `${d} from-sky-700 to-sky-300`;
    case 'light':
      return `${d} from-amber-600 to-yellow-300`;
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

export const MatchHUD = memo(function MatchHUD({
  hud,
  keybinds,
  comboHudMode = 'full',
  touchControlsVisible = false,
  showFpsCounter = false,
  p1MasteryXp = 0,
  liveRefs,
}: MatchHUDProps) {
  const isTraining = hud.mode === 'training';
  const isLocalPvP = hud.mode === 'local_pvp';
  const isAiVsAi = hud.mode === 'ai_vs_ai';
  const isSurvival = hud.mode === 'survival';
  const p1Mastery = getMasteryRankInfo(p1MasteryXp);
  const showPrestigeFrame =
    !isAiVsAi && (p1Mastery.id === 'master' || p1Mastery.id === 'grandmaster');
  const kb = keybinds ?? DEFAULT_KEYBINDS;
  const p1Map = isLocalPvP ? kb.p1 : kb.single;
  const p1SurgeKey = formatKeyCode(p1Map.surge);
  const p1SkillKeys: [string, string, string] = [
    formatKeyCode(p1Map.skill1),
    formatKeyCode(p1Map.skill2),
    formatKeyCode(p1Map.skill3),
  ];
  const p2SurgeKey = formatKeyCode(kb.p2.surge);
  const p2SkillKeys: [string, string, string] = [
    formatKeyCode(kb.p2.skill1),
    formatKeyCode(kb.p2.skill2),
    formatKeyCode(kb.p2.skill3),
  ];
  const p1Spec = FIGHTER_SPECS[hud.p1.style];
  const p2Spec = FIGHTER_SPECS[hud.p2.style];
  const p1Skills = getFighterComboSkillList(hud.p1.style);
  const p2Skills = getFighterComboSkillList(hud.p2.style);

  const p1HpRatio = Math.max(0, Math.min(1, hud.p1.hp / hud.p1.maxHp));
  const p1TrailRatio = Math.max(
    0,
    Math.min(1, hud.p1.displayHp / hud.p1.maxHp),
  );
  const p1EnergyRatio = Math.max(
    0,
    Math.min(1, hud.p1.energy / hud.p1.maxEnergy),
  );
  const p1EnergyPct = p1EnergyRatio * 100;
  const p1SurgeReady = hud.p1.energy >= hud.p1.maxEnergy;

  const p2HpRatio = Math.max(0, Math.min(1, hud.p2.hp / hud.p2.maxHp));
  const p2TrailRatio = Math.max(
    0,
    Math.min(1, hud.p2.displayHp / hud.p2.maxHp),
  );
  const p2EnergyRatio = Math.max(
    0,
    Math.min(1, hud.p2.energy / hud.p2.maxEnergy),
  );
  const p2EnergyPct = p2EnergyRatio * 100;
  const p2SurgeReady = hud.p2.energy >= hud.p2.maxEnergy;

  return (
    <>
      <div
        className={`hud-top-safe pointer-events-none absolute inset-x-0 top-0 z-20 pt-12 sm:pt-3.5 ${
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
                <span
                  className={`font-display text-hud-name font-extrabold tracking-wider uppercase text-amber-50 whitespace-nowrap truncate ${
                    showPrestigeFrame
                      ? `px-1.5 py-0.5 rounded-sm border bg-black/55 ${p1Mastery.nameplateBorderClass}`
                      : ''
                  }`}
                >
                  {isLocalPvP
                    ? `P1 — ${hud.p1.name}`
                    : isAiVsAi
                      ? `AI 1 — ${hud.p1.name}`
                      : hud.p1.name}
                </span>
                {showPrestigeFrame && (
                  <span
                    className={`hidden md:inline-flex items-center px-1.5 py-0.5 rounded-sm border text-[9px] font-bold uppercase tracking-wider whitespace-nowrap ${p1Mastery.badgeClass}`}
                  >
                    {p1Mastery.label}
                  </span>
                )}
                <span className="hidden sm:inline text-hud-badge text-amber-200/65 whitespace-nowrap">
                  {p1Spec.weaponName}
                </span>
              </div>
              <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                <span className="font-mono-tabular text-hud-hp font-semibold text-amber-100/85 whitespace-nowrap">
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

            <div className="relative h-4 sm:h-5 w-full bg-black/80 border border-amber-100/20 rounded-sm overflow-hidden shadow-md">
              <div
                ref={(el) => {
                  if (liveRefs) liveRefs.current.p1TrailBar = el;
                }}
                className="absolute inset-0 origin-left will-change-transform bg-gradient-to-r from-rose-500/90 via-red-300/92 to-white/95"
                style={{transform: `scaleX(${p1TrailRatio})`}}
              />
              <div
                ref={(el) => {
                  if (liveRefs) liveRefs.current.p1HpBar = el;
                }}
                className={`absolute inset-0 origin-left will-change-transform ${getHpGradient(hud.p1.style, 'left')}`}
                style={{transform: `scaleX(${p1HpRatio})`}}
              />
            </div>

            <div className="flex items-center gap-2">
              <div
                className={`relative h-2.5 flex-1 bg-black/75 border rounded-sm overflow-hidden ${
                  p1SurgeReady ? 'border-yellow-300/75 animate-surge-ready' : 'border-amber-100/15'
                }`}
              >
                <div
                  ref={(el) => {
                    if (liveRefs) liveRefs.current.p1EnergyBar = el;
                  }}
                  className={`absolute inset-0 origin-left will-change-transform ${getEnergyGradient(
                    hud.p1.style,
                    'left',
                    p1SurgeReady,
                  )}`}
                  style={{transform: `scaleX(${p1EnergyRatio})`}}
                />
              </div>
              <span
                className={`font-mono-tabular text-[11px] font-semibold whitespace-nowrap ${
                  p1SurgeReady ? 'text-yellow-300 animate-surge-ready' : 'text-amber-100/60'
                }`}
              >
                {p1SurgeReady
                  ? isAiVsAi
                    ? 'Surge Ready'
                    : `${p1Spec.surgeName} Ready (${p1SurgeKey})`
                  : `${Math.floor(p1EnergyPct)}%`}
              </span>
            </div>

            {hud.crew?.active && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5 flex-wrap" aria-label="P1 Crew Roster">
                  {hud.crew.p1Team.map((member, idx) => {
                    const isActive = idx === hud.crew!.p1Index && !member.defeated;
                    const spec = FIGHTER_SPECS[member.style];
                    return (
                      <span
                        key={`p1-crew-${idx}`}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border text-[9.5px] font-display font-bold uppercase tracking-wider whitespace-nowrap ${
                          member.defeated
                            ? 'bg-black/60 border-white/10 text-amber-100/30 line-through'
                            : isActive
                              ? 'bg-amber-500/28 border-amber-300 text-amber-100'
                              : 'bg-black/55 border-amber-100/22 text-amber-100/72'
                        }`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: member.defeated
                              ? '#52525b'
                              : spec.accentPrimary,
                          }}
                        />
                        <span>{spec.name}</span>
                      </span>
                    );
                  })}
                  {hud.crew.p1NextAssistStyle && (
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-mono-tabular text-[9.5px] font-bold uppercase whitespace-nowrap ${
                        hud.p1.assistCooldown <= 0
                          ? 'border-teal-300/65 bg-teal-950/65 text-teal-200'
                          : 'border-white/15 bg-black/55 text-amber-100/50'
                      }`}
                    >
                      {hud.p1.assistCooldown <= 0
                        ? `ASSIST READY${isAiVsAi ? '' : ' (Q)'}`
                        : `ASSIST ${hud.p1.assistCooldown.toFixed(1)}s`}
                    </span>
                  )}
                </div>
                {hud.crew.p1Resonances.length > 0 && (
                  <div className="flex items-center gap-1 flex-wrap">
                    {hud.crew.p1Resonances.map((resId) => {
                      const r = ELEMENTAL_RESONANCES[resId];
                      return (
                        <span
                          key={`p1-res-${resId}`}
                          title={`${r.name}: ${r.effectLabel}`}
                          className={`inline-flex items-center px-1.5 py-0.5 rounded-sm border text-[9px] font-bold tracking-wide whitespace-nowrap ${r.badgeClass}`}
                        >
                          {r.shortLabel}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <EnchantmentBadge
                enchantment={hud.p1.enchantment}
                ironWillCooldown={hud.p1.ironWillCooldown}
                align="left"
              />
              {isAiVsAi &&
                (() => {
                  const badge = AI_DIFFICULTY_BADGES[hud.ai1DifficultyLevel];
                  return (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border text-[10px] font-semibold tracking-wide whitespace-nowrap ${badge.border} ${badge.text}`}
                    >
                      {hud.ai1DifficultyLevel === 'grandmaster' ? (
                        <Crown className="w-3 h-3 shrink-0" />
                      ) : hud.ai1DifficultyLevel === 'master' ? (
                        <Swords className="w-3 h-3 shrink-0" />
                      ) : (
                        <Shield className="w-3 h-3 shrink-0" />
                      )}
                      <span>{badge.label}</span>
                    </span>
                  );
                })()}
              {hud.p1.isDisarmed && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border border-rose-400/55 bg-rose-950/75 text-rose-200 text-[10px] font-bold tracking-wider uppercase whitespace-nowrap">
                  <span>DISARMED</span>
                  <span className="font-mono-tabular">
                    {hud.p1.disarmTimer.toFixed(1)}s
                  </span>
                </span>
              )}
              {p1Skills.map((sk, idx) => {
                const cd = hud.p1.skillCooldowns[idx] ?? 0;
                const ready = cd <= 0;
                const dotColor =
                  idx === 0 ? '#38bdf8' : idx === 1 ? sk.accent : '#f472b6';
                return (
                  <span
                    key={sk.id}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-mono-tabular text-[10px] font-semibold whitespace-nowrap ${
                      ready
                        ? 'border-amber-200/45 bg-black/62 text-amber-100'
                        : 'border-amber-100/14 bg-black/50 text-amber-100/45'
                    }`}
                    title={`Skill ${sk.slot}: ${sk.name} (${p1SkillKeys[idx]})`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{backgroundColor: dotColor, opacity: ready ? 1 : 0.45}}
                    />
                    <span>
                      {ready
                        ? `S${sk.slot} ${p1SkillKeys[idx]}`
                        : `S${sk.slot} ${cd.toFixed(1)}s`}
                    </span>
                  </span>
                );
              })}
              {hud.p1.counterStanceTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-orange-400/70 bg-orange-950/75 text-orange-200 text-[10px] font-semibold whitespace-nowrap">
                  Counter {hud.p1.counterStanceTimer.toFixed(1)}s
                </span>
              )}
              {hud.p1.stoneArmorTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-amber-300/75 bg-amber-950/75 text-amber-200 text-[10px] font-semibold whitespace-nowrap">
                  Armor {hud.p1.stoneArmorTimer.toFixed(1)}s
                </span>
              )}
              {hud.p1.glacialMirrorTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-sky-300/75 bg-sky-950/75 text-sky-100 text-[10px] font-semibold whitespace-nowrap">
                  Mirror {hud.p1.glacialMirrorTimer.toFixed(1)}s
                </span>
              )}
              {hud.p1.chillTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-sky-300/55 bg-sky-950/70 text-sky-200 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Chilled {hud.p1.chillTimer.toFixed(1)}s
                </span>
              )}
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

          {/* Center Timer & Round / Stage / Survival Streak / Training Badge + Optional FPS Pill */}
          <div className="flex flex-col items-center gap-1">
            {isTraining ? (
              <div className="flex flex-col items-center justify-center px-2.5 sm:px-4 py-1 sm:py-1.5 bg-[#0e1118]/90 border border-amber-200/24 rounded-lg shadow-lg min-w-[70px] sm:min-w-[100px]">
                <span className="text-hud-badge font-semibold tracking-widest uppercase text-amber-300/85 whitespace-nowrap">
                  Dojo
                </span>
                <span className="font-display text-hud-name font-bold tracking-wider uppercase text-amber-50 whitespace-nowrap">
                  Training
                </span>
              </div>
            ) : (
              <div
                className={`flex flex-col items-center justify-center px-2.5 sm:px-4 py-1 sm:py-1.5 bg-[#0e1118]/90 border rounded-lg shadow-lg min-w-[76px] sm:min-w-[116px] ${
                  hud.isBossMatch
                    ? 'border-fuchsia-400/35'
                    : isSurvival
                      ? 'border-rose-400/35'
                      : 'border-amber-200/20'
                }`}
              >
                <span
                  className={`text-hud-badge font-semibold tracking-widest uppercase whitespace-nowrap ${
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
                  className={`font-mono-tabular text-hud-timer font-bold whitespace-nowrap ${
                    hud.roundTimer <= 10 ? 'text-orange-400' : 'text-amber-50'
                  }`}
                >
                  {String(hud.roundTimer).padStart(2, '0')}
                </span>
              </div>
            )}

            {showFpsCounter && (
              <div
                ref={(el) => {
                  if (liveRefs) liveRefs.current.fpsCounterBadge = el;
                }}
                aria-label="Live frame rate"
                className="pointer-events-none select-none inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-[#0e1118]/85 border border-emerald-400/45 text-emerald-300 font-mono-tabular font-semibold tracking-tight leading-none whitespace-nowrap text-[clamp(10px,1.4vw,12px)]"
              >
                <span
                  ref={(el) => {
                    if (liveRefs) liveRefs.current.fpsCounterText = el;
                  }}
                >
                  60 FPS (16.7 ms)
                </span>
              </div>
            )}
          </div>

          {/* Opponent / Dummy HUD (Right - Mirrored) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 flex-row-reverse">
              <div className="flex items-center gap-2 flex-row-reverse min-w-0">
                <span
                  className={`font-display text-hud-name font-extrabold tracking-wider uppercase whitespace-nowrap truncate ${
                    hud.p2.isBoss ? 'text-fuchsia-200' : 'text-amber-50'
                  }`}
                >
                  {isLocalPvP
                    ? `P2 — ${hud.p2.name}`
                    : isAiVsAi
                      ? `AI 2 — ${hud.p2.name}`
                      : hud.p2.name}
                </span>
                <span className="hidden sm:inline text-hud-badge text-amber-200/65 whitespace-nowrap">
                  {isTraining
                    ? `Dummy · ${p2Spec.weaponName}`
                    : hud.raid?.active
                      ? `${RAID_DIFFICULTY_META[hud.raid.difficulty].label} Titan · Phase ${hud.raid.phase}/3`
                      : hud.p2.isBoss
                        ? `Void Master · ${p2Spec.weaponName}`
                        : p2Spec.weaponName}
                </span>
              </div>
              <div className="flex items-center gap-2 sm:gap-2.5 flex-row-reverse shrink-0">
                <span className="font-mono-tabular text-hud-hp font-semibold text-amber-100/85 whitespace-nowrap">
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

            <div className="relative h-4 sm:h-5 w-full bg-black/80 border border-amber-100/20 rounded-sm overflow-hidden shadow-md">
              <div
                ref={(el) => {
                  if (liveRefs) liveRefs.current.p2TrailBar = el;
                }}
                className="absolute inset-0 origin-right will-change-transform bg-gradient-to-l from-rose-500/90 via-red-300/92 to-white/95"
                style={{transform: `scaleX(${p2TrailRatio})`}}
              />
              <div
                ref={(el) => {
                  if (liveRefs) liveRefs.current.p2HpBar = el;
                }}
                className={`absolute inset-0 origin-right will-change-transform ${getHpGradient(hud.p2.style, 'right')}`}
                style={{transform: `scaleX(${p2HpRatio})`}}
              />
            </div>

            <div className="flex items-center gap-2 flex-row-reverse">
              <div
                className={`relative h-2.5 flex-1 bg-black/75 border rounded-sm overflow-hidden ${
                  p2SurgeReady ? 'border-yellow-300/75 animate-surge-ready' : 'border-amber-100/15'
                }`}
              >
                <div
                  ref={(el) => {
                    if (liveRefs) liveRefs.current.p2EnergyBar = el;
                  }}
                  className={`absolute inset-0 origin-right will-change-transform ${getEnergyGradient(
                    hud.p2.style,
                    'right',
                    p2SurgeReady,
                  )}`}
                  style={{transform: `scaleX(${p2EnergyRatio})`}}
                />
              </div>
              <span
                className={`font-mono-tabular text-[11px] font-semibold whitespace-nowrap ${
                  p2SurgeReady ? 'text-yellow-300 animate-surge-ready' : 'text-amber-100/60'
                }`}
              >
                {p2SurgeReady
                  ? isLocalPvP
                    ? `${p2Spec.surgeName} Ready (${p2SurgeKey})`
                    : 'Surge Ready'
                  : `${Math.floor(p2EnergyPct)}%`}
              </span>
            </div>

            {hud.raid?.active && (
              <div className="flex flex-col gap-1 items-end">
                <div className="w-full flex items-center gap-2 flex-row-reverse">
                  <div className="relative h-2 flex-1 bg-black/80 border border-amber-300/35 rounded-sm overflow-hidden">
                    <div
                      className="absolute inset-0 origin-right transition-transform duration-100"
                      style={{
                        transform: `scaleX(${Math.max(
                          0,
                          Math.min(1, hud.raid.shield / Math.max(1, hud.raid.maxShield)),
                        )})`,
                        backgroundColor:
                          hud.raid.staggerTimer > 0
                            ? '#fde047'
                            : RAID_BOSS_SPECS[hud.raid.bossId].accentPrimary,
                      }}
                    />
                  </div>
                  <span
                    className={`font-mono-tabular text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap ${
                      hud.raid.staggerTimer > 0
                        ? 'text-yellow-300 animate-pulse'
                        : 'text-orange-200'
                    }`}
                  >
                    {hud.raid.staggerTimer > 0
                      ? `STAGGERED ${hud.raid.staggerTimer.toFixed(1)}s`
                      : `ARMOR ${Math.ceil(hud.raid.shield)}/${hud.raid.maxShield}`}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {([1, 2, 3] as const).map((p) => (
                    <span
                      key={`raid-p-${p}`}
                      className={`px-1.5 py-0.5 rounded-xs border text-[9px] font-bold uppercase ${
                        p === hud.raid!.phase
                          ? 'border-orange-300 bg-orange-500/35 text-orange-100'
                          : p < hud.raid!.phase
                            ? 'border-white/15 bg-black/50 text-amber-100/35 line-through'
                            : 'border-amber-200/20 bg-black/55 text-amber-100/60'
                      }`}
                    >
                      P{p}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {hud.crew?.active && (
              <div
                className="flex items-center justify-end gap-1.5"
                aria-label="P2 Crew Roster"
              >
                {hud.crew.p2Team.map((member, idx) => {
                  const isActive = idx === hud.crew!.p2Index && !member.defeated;
                  const spec = FIGHTER_SPECS[member.style];
                  return (
                    <span
                      key={`p2-crew-${idx}`}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border text-[9.5px] font-display font-bold uppercase tracking-wider whitespace-nowrap ${
                        member.defeated
                          ? 'bg-black/60 border-white/10 text-amber-100/30 line-through'
                          : isActive
                            ? 'bg-cyan-500/28 border-cyan-300 text-cyan-100'
                            : 'bg-black/55 border-amber-100/22 text-amber-100/72'
                      }`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: member.defeated
                            ? '#52525b'
                            : spec.accentPrimary,
                        }}
                      />
                      <span>{spec.name}</span>
                    </span>
                  );
                })}
              </div>
            )}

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
              {hud.p2.chillTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-sky-300/55 bg-sky-950/70 text-sky-200 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Chilled {hud.p2.chillTimer.toFixed(1)}s
                </span>
              )}
              {hud.p2.mistSlowTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-cyan-400/50 bg-cyan-950/65 text-cyan-200 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Slowed
                </span>
              )}
              {hud.p2.counterStanceTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-orange-400/70 bg-orange-950/75 text-orange-200 text-[10px] font-semibold whitespace-nowrap">
                  Counter {hud.p2.counterStanceTimer.toFixed(1)}s
                </span>
              )}
              {hud.p2.stoneArmorTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-amber-300/75 bg-amber-950/75 text-amber-200 text-[10px] font-semibold whitespace-nowrap">
                  Armor {hud.p2.stoneArmorTimer.toFixed(1)}s
                </span>
              )}
              {hud.p2.glacialMirrorTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-sky-300/75 bg-sky-950/75 text-sky-100 text-[10px] font-semibold whitespace-nowrap">
                  Mirror {hud.p2.glacialMirrorTimer.toFixed(1)}s
                </span>
              )}
              {p2Skills.map((sk, idx) => {
                const cd = hud.p2.skillCooldowns[idx] ?? 0;
                const ready = cd <= 0;
                const dotColor =
                  idx === 0 ? '#38bdf8' : idx === 1 ? sk.accent : '#f472b6';
                return (
                  <span
                    key={sk.id}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border font-mono-tabular text-[10px] font-semibold whitespace-nowrap ${
                      ready
                        ? 'border-cyan-200/40 bg-black/62 text-cyan-100'
                        : 'border-amber-100/14 bg-black/50 text-amber-100/45'
                    }`}
                    title={`Skill ${sk.slot}: ${sk.name}${isLocalPvP ? ` (${p2SkillKeys[idx]})` : ''}`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{backgroundColor: dotColor, opacity: ready ? 1 : 0.45}}
                    />
                    <span>
                      {ready
                        ? isLocalPvP
                          ? `S${sk.slot} ${p2SkillKeys[idx]}`
                          : `S${sk.slot}`
                        : `S${sk.slot} ${cd.toFixed(1)}s`}
                    </span>
                  </span>
                );
              })}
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
                hud.mode === 'survival' ||
                hud.mode === 'ai_vs_ai') &&
                (() => {
                  const diff =
                    hud.mode === 'ai_vs_ai'
                      ? hud.ai2DifficultyLevel
                      : hud.aiDifficultyLevel;
                  const badge = AI_DIFFICULTY_BADGES[diff];
                  return (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm border text-[10px] font-semibold tracking-wide whitespace-nowrap ${badge.border} ${badge.text}`}
                    >
                      {diff === 'grandmaster' ? (
                        <Crown className="w-3 h-3 shrink-0" />
                      ) : diff === 'master' ? (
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

      {/* Dual-Side Arcade Combo HUD (Active Attacker Flanks across All Modes) */}
      <LiveComboMeter
        tracker={hud.p1Combo}
        style={hud.p1.style}
        align="left"
        isTraining={isTraining}
        fighterLabel={isLocalPvP ? `P1 · ${hud.p1.name}` : hud.p1.name}
        comboHudMode={comboHudMode}
        touchControlsVisible={touchControlsVisible}
        onRootRef={(el) => {
          if (liveRefs) liveRefs.current.p1ComboRoot = el;
        }}
        onBarRef={(el) => {
          if (liveRefs) liveRefs.current.p1ComboBar = el;
        }}
      />
      <LiveComboMeter
        tracker={hud.p2Combo}
        style={hud.p2.style}
        align="right"
        isTraining={isTraining}
        fighterLabel={isLocalPvP ? `P2 · ${hud.p2.name}` : hud.p2.name}
        comboHudMode={comboHudMode}
        touchControlsVisible={touchControlsVisible}
        onRootRef={(el) => {
          if (liveRefs) liveRefs.current.p2ComboRoot = el;
        }}
        onBarRef={(el) => {
          if (liveRefs) liveRefs.current.p2ComboBar = el;
        }}
      />
    </>
  );
});
