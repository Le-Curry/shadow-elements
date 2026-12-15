import {memo, MutableRefObject} from 'react';
import {Crown, Pause, Shield, Sparkles, Swords} from 'lucide-react';
import {
  ENCHANTMENT_SPECS,
  FIGHTER_SPECS,
  getComboRankLabel,
  MARTIAL_PERK_SPECS,
} from '../game/constants';
import {resolveControllerBadges} from '../game/controllerTags';
import {
  DEFAULT_KEYBINDS,
  formatKeyCode,
  KeybindConfig,
} from '../game/keybinds';
import {getNameplateStyleSpec} from '../game/cosmetics';
import {getMasteryRankInfo} from '../game/mastery';
import {RAID_BOSS_SPECS, RAID_DIFFICULTY_META} from '../game/raid';
import {ELEMENTAL_RESONANCES} from '../game/resonance';
import {getFighterComboSkillList} from '../game/skills';
import {
  ElementalStatusId,
  getActiveElementalStatusPills,
} from '../game/elementalEffects';
import {useColorblindAssist} from '../game/qolSettings';
import {useIsMobileOrTabletViewport} from '../game/touchLayout';
import {
  AIDifficultyLevel,
  ComboHudMode,
  ComboMoveTag,
  ComboRankLabel,
  ComboTracker,
  ElementStyle,
  HUDStateSnapshot,
  MartialPerkId,
  NameplateStyleId,
  VoidStance,
  WeaponEnchantment,
} from '../game/types';

function ElementalStatusIcon({id}: {id: ElementalStatusId}) {
  return (
    <svg
      viewBox="0 0 12 12"
      className="w-2.5 h-2.5 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      {id === 'burn' && (
        <path
          d="M6 1.2C7.4 3.1 9.5 4.7 9.5 7.2a3.5 3.5 0 1 1-7 0c0-1.6.9-3 2-4 .1 1 .8 1.7 1.5 1.9-.2-1.4-.1-2.6 0-3.9Z"
          fill="currentColor"
        />
      )}
      {id === 'cracked' && (
        <path
          d="M6 1.2 10.5 6 6 10.8 1.5 6 6 1.2Zm0 2.3L4.7 6l2.1.7L5.5 9"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}
      {id === 'soaked' && (
        <path
          d="M6 1.3C7.9 3.9 9.2 5.6 9.2 7.4a3.2 3.2 0 1 1-6.4 0c0-1.8 1.3-3.5 3.2-6.1Z"
          fill="currentColor"
        />
      )}
      {(id === 'tailwind' || id === 'gale_lift') && (
        <path
          d="M2.2 4.5 6 1.8l3.8 2.7M2.2 8.7 6 6l3.8 2.7"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {id === 'shocked' && (
        <path
          d="M7 1.2 2.8 6.4h3L4.8 10.8l4.4-5.4H6.1L7 1.2Z"
          fill="currentColor"
        />
      )}
      {id === 'chilled' && (
        <path
          d="M6 1.2v9.6M1.8 3.6l8.4 4.8M10.2 3.6 1.8 8.4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
      {id === 'dazzled' && (
        <path
          d="M6 1 7.3 4.7 11 6 7.3 7.3 6 11 4.7 7.3 1 6l3.7-1.3L6 1Z"
          fill="currentColor"
        />
      )}
      {id === 'siphon' && (
        <path
          d="M9.5 3.2A4 4 0 1 0 9.5 8.8 3 3 0 1 1 9.5 3.2Z"
          fill="currentColor"
        />
      )}
      {id === 'entangle' && (
        <path
          d="M9.8 2.2C5.2 2.2 2.5 5 2.5 9.5c4.5 0 7.3-2.7 7.3-7.3Zm-6.6 6.6 4.2-4.2"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {id === 'bleed' && (
        <path
          d="M2.2 2.2 9.8 9.8M9.8 2.2 2.2 9.8"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      )}
      {id === 'meltdown' && (
        <path
          d="M6 1.6 10.6 9.8H1.4L6 1.6Zm0 3.3v2.3"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {id === 'venom' && (
        <path
          d="M6 1.5 9.8 4.4 8.5 9.8H3.5L2.2 4.4 6 1.5Z"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

function ElementalStatusBadges({
  fighter,
  alignRight = false,
}: {
  fighter: HUDStateSnapshot['p1'] | HUDStateSnapshot['p2'];
  alignRight?: boolean;
}) {
  const [colorblindAssist] = useColorblindAssist();
  const pills = getActiveElementalStatusPills(fighter, colorblindAssist);
  if (pills.length === 0) return null;
  return (
    <>
      {pills.map((p) => {
        const pct = Math.max(
          0,
          Math.min(100, (p.remaining / Math.max(0.1, p.maxDuration)) * 100),
        );
        return (
          <span
            key={p.id}
            className="relative overflow-hidden inline-flex items-center gap-1 px-1.5 py-[2px] rounded-sm border text-[9px] sm:text-[10px] font-bold uppercase tracking-wider whitespace-nowrap leading-none"
            style={{
              backgroundColor: p.bgColor,
              borderColor: p.borderColor,
              color: p.color,
            }}
          >
            {colorblindAssist && <ElementalStatusIcon id={p.id} />}
            <span>{p.label}</span>
            <span className="font-mono-tabular opacity-85 text-[8.5px] sm:text-[9px]">
              {p.remaining.toFixed(1)}s
            </span>
            <span
              aria-hidden="true"
              className={`absolute bottom-0 h-[2px] ${alignRight ? 'right-0' : 'left-0'}`}
              style={{
                width: `${pct}%`,
                backgroundColor: p.color,
              }}
            />
          </span>
        );
      })}
    </>
  );
}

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
  isReplayMode?: boolean;
  p1MasteryXp?: number;
  p1NameplateStyle?: NameplateStyleId;
  liveRefs?: MutableRefObject<MatchHUDLiveRefs>;
  onPause?: () => void;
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
  wood: {
    border: 'border-green-400/60',
    glow: '0 8px 28px rgba(34, 197, 94, 0.28)',
    barClass: 'bg-gradient-to-r from-emerald-600 via-green-400 to-lime-200',
    chipClass: 'border-green-400/40 bg-green-950/55 text-green-100',
    fighterTint: 'text-green-200/80',
  },
  metal: {
    border: 'border-slate-300/60',
    glow: '0 8px 28px rgba(203, 213, 225, 0.28)',
    barClass: 'bg-gradient-to-r from-slate-500 via-slate-200 to-rose-400',
    chipClass: 'border-slate-300/40 bg-slate-900/65 text-slate-100',
    fighterTint: 'text-slate-200/80',
  },
  magma: {
    border: 'border-red-400/60',
    glow: '0 8px 28px rgba(239, 68, 68, 0.32)',
    barClass: 'bg-gradient-to-r from-red-600 via-orange-400 to-yellow-200',
    chipClass: 'border-red-400/40 bg-red-950/55 text-red-100',
    fighterTint: 'text-orange-200/80',
  },
  venom: {
    border: 'border-purple-400/60',
    glow: '0 8px 28px rgba(168, 85, 247, 0.32)',
    barClass: 'bg-gradient-to-r from-purple-600 via-fuchsia-400 to-lime-300',
    chipClass: 'border-purple-400/40 bg-purple-950/55 text-purple-100',
    fighterTint: 'text-purple-200/80',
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
      } ${align === 'right' && touchControlsVisible ? 'hud-combo-right-touch' : ''} ${posClass} z-20 will-change-[opacity]`}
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
            className={`hud-combo-move-chips mt-1.5 pt-1.5 border-t border-amber-100/12 flex flex-wrap items-center gap-1 ${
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
  keen_edge: {
    border: 'border-amber-200/45 bg-[#1b160a]/82',
    text: 'text-amber-100',
    dot: 'bg-amber-200 shadow-[0_0_6px_rgba(254,240,138,0.85)]',
  },
  elemental_conduit: {
    border: 'border-cyan-300/45 bg-[#091820]/82',
    text: 'text-cyan-200',
    dot: 'bg-cyan-300 shadow-[0_0_6px_rgba(56,189,248,0.85)]',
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

function PerkBadges({
  perks,
  align,
}: {
  perks: [MartialPerkId, MartialPerkId];
  align: 'left' | 'right';
}) {
  return (
    <div
      className={`inline-flex items-center gap-1 flex-wrap ${
        align === 'right' ? 'flex-row-reverse' : ''
      }`}
    >
      {perks.map((perkId) => {
        const spec = MARTIAL_PERK_SPECS[perkId];
        return (
          <span
            key={perkId}
            title={`${spec.name}: ${spec.summary}`}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-amber-100/20 bg-[#09070a]/82 text-[9.5px] font-semibold tracking-wide text-amber-100/90 whitespace-nowrap ${
              align === 'right' ? 'flex-row-reverse' : ''
            }`}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{backgroundColor: spec.accent}}
            />
            <span>{spec.name}</span>
          </span>
        );
      })}
    </div>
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
      case 'wood':
        return `${d} from-green-300 via-lime-100 to-green-400`;
      case 'metal':
        return `${d} from-slate-200 via-white to-rose-300`;
      case 'magma':
        return `${d} from-orange-300 via-yellow-100 to-red-400`;
      case 'venom':
        return `${d} from-purple-300 via-lime-100 to-purple-400`;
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
    case 'wood':
      return `${d} from-green-700 to-lime-300`;
    case 'metal':
      return `${d} from-slate-600 to-rose-300`;
    case 'magma':
      return `${d} from-red-700 to-orange-400`;
    case 'venom':
      return `${d} from-purple-800 to-lime-300`;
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
      className={`flex items-center gap-1 ${align === 'right' ? 'flex-row-reverse' : ''}`}
      aria-label={`${wins} of ${roundsToWin} rounds won`}
    >
      {pips.map((filled, idx) => (
        <span
          key={idx}
          style={{transform: align === 'left' ? 'skewX(-28deg)' : 'skewX(28deg)'}}
          className={`w-3.5 h-2 border transition-all duration-200 ${
            filled
              ? 'bg-gradient-to-b from-amber-300 to-orange-500 border-amber-100 shadow-[0_0_8px_rgba(251,191,36,0.85)]'
              : 'bg-[#120b09]/85 border-amber-100/35'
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
  isReplayMode = false,
  p1MasteryXp = 0,
  p1NameplateStyle = 'default',
  liveRefs,
  onPause,
}: MatchHUDProps) {
  const isTraining = hud.mode === 'training';
  const isLocalPvP = hud.mode === 'local_pvp';
  const isAiVsAi = hud.mode === 'ai_vs_ai';
  const isSurvival = hud.mode === 'survival';
  const isMobileTablet = useIsMobileOrTabletViewport();
  const hideKeyboardKeycaps = Boolean(touchControlsVisible || isMobileTablet);
  const controllerBadges = resolveControllerBadges({
    mode: hud.mode,
    isReplayMode,
    isBoss: hud.p2.isBoss || hud.isBossMatch,
    isRaid: Boolean(hud.raid?.active),
    aiDifficultyLevel: hud.aiDifficultyLevel,
    ai1DifficultyLevel: hud.ai1DifficultyLevel,
    ai2DifficultyLevel: hud.ai2DifficultyLevel,
    dummyBehavior: hud.training?.dummyBehavior,
  });
  const p1Mastery = getMasteryRankInfo(p1MasteryXp);
  const customNameplate = getNameplateStyleSpec(p1NameplateStyle);
  const hasCustomNameplate = customNameplate.id !== 'default';
  const hasMasteryPrestige =
    p1Mastery.id === 'master' || p1Mastery.id === 'grandmaster';
  const showPrestigeFrame =
    !isAiVsAi && (hasCustomNameplate || hasMasteryPrestige);
  const activeNameplateBorderClass = hasCustomNameplate
    ? customNameplate.borderClass
    : p1Mastery.nameplateBorderClass;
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
        className={`hud-top-safe ${
          isTraining ? 'hud-top-safe-training' : ''
        } pointer-events-none absolute inset-x-0 top-0 z-20 pt-12 sm:pt-3.5 pb-5 bg-gradient-to-b from-[#070505]/86 via-[#070505]/45 to-transparent ${
          isTraining
            ? 'px-3 sm:pl-4 sm:pr-56 lg:px-60'
            : 'px-3 sm:pl-4 sm:pr-48 md:pr-52 lg:px-56'
        }`}
      >
        <div className="max-w-[1160px] mx-auto grid grid-cols-[1fr_auto_1fr] items-start gap-2 sm:gap-5">
          {/* Player 1 HUD (Left - Clean Edge-to-Edge) */}
          <div className="min-w-0 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <span
                  className={`inline-flex items-center px-1.5 py-[1px] rounded border text-[9px] sm:text-[9.5px] font-extrabold uppercase tracking-wider leading-tight whitespace-nowrap shrink-0 ${controllerBadges.p1.hudClass}`}
                >
                  <span className="hidden sm:inline">{controllerBadges.p1.hudLabel}</span>
                  <span className="sm:hidden">{controllerBadges.p1.hudShortLabel}</span>
                </span>
                <span
                  className={`font-display text-hud-name font-extrabold tracking-wider uppercase text-amber-50 whitespace-nowrap truncate ${
                    showPrestigeFrame
                      ? `px-1.5 py-0.5 rounded-sm border bg-black/55 ${activeNameplateBorderClass}`
                      : ''
                  }`}
                >
                  {hud.p1.name}
                </span>
                {!isAiVsAi && hasMasteryPrestige && (
                  <span
                    className={`hidden md:inline-flex items-center px-1.5 py-0.5 rounded-sm border text-[9px] font-bold uppercase tracking-wider whitespace-nowrap ${p1Mastery.badgeClass}`}
                  >
                    {p1Mastery.label}
                  </span>
                )}
                <span
                  className="hidden md:inline text-amber-200/50 select-none shrink-0"
                  aria-hidden="true"
                >
                  •
                </span>
                <span className="hidden md:inline text-hud-badge text-amber-200/72 whitespace-nowrap">
                  {p1Spec.weaponName}
                </span>
              </div>
              <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                <span className="font-mono-tabular text-hud-hp font-semibold text-amber-100/90 whitespace-nowrap px-2 py-0.5 rounded-full bg-[#09070a]/78 border border-white/12">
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

            {/* Classic Tapered Angled Health Bar (P1) */}
            <div
              className="relative h-3.5 sm:h-4.5 w-full bg-[#1a0d0a]/88 border border-black/80 overflow-hidden shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
              style={{clipPath: 'polygon(0 0, 100% 0, calc(100% - 10px) 100%, 0 100%)'}}
            >
              <div
                ref={(el) => {
                  if (liveRefs) liveRefs.current.p1TrailBar = el;
                }}
                className="absolute inset-0 origin-left will-change-transform bg-gradient-to-r from-amber-200/95 via-yellow-100 to-white"
                style={{transform: `scaleX(${p1TrailRatio})`}}
              />
              <div
                ref={(el) => {
                  if (liveRefs) liveRefs.current.p1HpBar = el;
                }}
                className="absolute inset-0 origin-left will-change-transform bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#facc15]"
                style={{transform: `scaleX(${p1HpRatio})`}}
              />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[38%] bg-gradient-to-b from-white/30 to-transparent" />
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
                className={`font-mono-tabular text-[11px] font-semibold whitespace-nowrap px-2 py-0.5 rounded-full bg-[#09070a]/78 border border-white/10 ${
                  p1SurgeReady ? 'text-yellow-300 animate-surge-ready' : 'text-amber-100/75'
                }`}
              >
                {p1SurgeReady
                  ? isAiVsAi || hideKeyboardKeycaps
                    ? `${p1Spec.surgeName} Ready`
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
                        ? `ASSIST READY${isAiVsAi || hideKeyboardKeycaps ? '' : ' (Q)'}`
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

            <div className="flex items-center gap-1.5 flex-wrap">
              <EnchantmentBadge
                enchantment={hud.p1.enchantment}
                ironWillCooldown={hud.p1.ironWillCooldown}
                align="left"
              />
              <PerkBadges perks={hud.p1.perks} align="left" />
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
                    title={
                      hideKeyboardKeycaps
                        ? `Skill ${sk.slot}: ${sk.name}`
                        : `Skill ${sk.slot}: ${sk.name} (${p1SkillKeys[idx]})`
                    }
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{backgroundColor: dotColor, opacity: ready ? 1 : 0.45}}
                    />
                    <span>
                      {ready
                        ? hideKeyboardKeycaps
                          ? `S${sk.slot}`
                          : `S${sk.slot} ${p1SkillKeys[idx]}`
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
              <ElementalStatusBadges fighter={hud.p1} />
              {hud.p1.shadowReflexTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-fuchsia-400/65 bg-fuchsia-950/75 text-fuchsia-200 text-[10px] font-semibold whitespace-nowrap">
                  Reflex {hud.p1.shadowReflexTimer.toFixed(1)}s
                </span>
              )}
              {hud.p1.mistSlowTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-cyan-400/50 bg-cyan-950/65 text-cyan-200 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap">
                  Slowed
                </span>
              )}
              <span
                className={`hidden md:inline font-mono-tabular text-[11px] whitespace-nowrap px-2 py-0.5 rounded-full bg-[#09070a]/78 border border-white/10 ${
                  hud.p1.dodgeCooldown <= 0
                    ? 'text-amber-200/85'
                    : 'text-amber-100/45'
                }`}
              >
                {hud.p1.dodgeCooldown <= 0
                  ? 'Step Ready'
                  : `Step ${hud.p1.dodgeCooldown.toFixed(1)}s`}
              </span>
            </div>
          </div>

          {/* Center Amber Timer & Circular Translucent Pause Button */}
          <div className="flex flex-col items-center gap-0.5 sm:gap-1 -mt-0.5">
            {isTraining ? (
              <div className="flex flex-col items-center justify-center px-2.5 sm:px-3.5 py-0.5 sm:py-1 bg-[#0b141a]/82 border border-amber-200/25 rounded-lg shadow-lg min-w-[66px] sm:min-w-[92px]">
                <span className="text-[9px] font-semibold tracking-widest uppercase text-amber-300/90 whitespace-nowrap">
                  Dojo
                </span>
                <span className="font-display text-xs sm:text-sm font-extrabold tracking-wider uppercase text-amber-50 whitespace-nowrap">
                  Training
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center min-w-[60px] sm:min-w-[82px]">
                <span
                  className={`font-mono-tabular text-[26px] sm:text-[34px] font-black leading-[0.95] tracking-tight whitespace-nowrap drop-shadow-[0_2px_4px_rgba(0,0,0,0.92)] ${
                    hud.roundTimer <= 10
                      ? 'text-red-400 animate-pulse'
                      : 'text-[#fbbf24]'
                  }`}
                >
                  {String(hud.roundTimer).padStart(2, '0')}
                </span>
                <span
                  className={`text-[8.5px] sm:text-[9.5px] font-extrabold tracking-widest uppercase whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] ${
                    hud.isBossMatch
                      ? 'text-fuchsia-200'
                      : isSurvival
                        ? 'text-rose-200'
                        : 'text-amber-100/90'
                  }`}
                >
                  {hud.mode === 'arcade'
                    ? `S${hud.arcadeStage}/5 · R${hud.roundNumber}`
                    : isSurvival
                      ? `STREAK ${hud.survivalStreak}`
                      : `RD ${hud.roundNumber}`}
                </span>
              </div>
            )}

            {onPause && !isReplayMode && hud.phase !== 'MATCH_END' && (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                aria-label="Pause match"
                className="pointer-events-auto mt-0.5 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#1a2f36]/68 hover:bg-[#244049]/85 border border-black/80 ring-1 ring-white/25 text-amber-50/90 flex items-center justify-center shadow-[0_3px_10px_rgba(0,0,0,0.55)] transition-transform active:scale-90 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5 fill-current" />
              </button>
            )}

            {!isReplayMode && !isTraining && hud.phase === 'MATCH_END' && showFpsCounter && (
              <div className="h-[46px]" aria-hidden="true" />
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
                  -- FPS (-- ms)
                </span>
              </div>
            )}
          </div>

          {/* Opponent / Dummy / Raid Titan HUD (Right - Mirrored, Clean Edge-to-Edge) */}
          <div className="min-w-0 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 flex-row-reverse">
              <div className="flex items-center gap-2 sm:gap-2.5 flex-row-reverse min-w-0">
                <span
                  className={`inline-flex items-center px-1.5 py-[1px] rounded border text-[9px] sm:text-[9.5px] font-extrabold uppercase tracking-wider leading-tight whitespace-nowrap shrink-0 ${controllerBadges.p2.hudClass}`}
                >
                  <span className="hidden sm:inline">{controllerBadges.p2.hudLabel}</span>
                  <span className="sm:hidden">{controllerBadges.p2.hudShortLabel}</span>
                </span>
                <span
                  className={`font-display text-hud-name font-extrabold tracking-wider uppercase whitespace-nowrap truncate ${
                    hud.p2.isBoss ? 'text-fuchsia-200' : 'text-amber-50'
                  }`}
                >
                  {hud.p2.name}
                </span>
                <span
                  className="hidden md:inline text-amber-200/50 select-none shrink-0"
                  aria-hidden="true"
                >
                  •
                </span>
                <span className="hidden md:inline text-hud-badge text-amber-200/72 whitespace-nowrap">
                  {isTraining
                    ? `Dummy · ${p2Spec.weaponName}`
                    : hud.raid?.active
                      ? `${RAID_DIFFICULTY_META[hud.raid.difficulty].label} Titan · Phase ${hud.raid.phase}/3`
                      : hud.p2.isBoss
                        ? `Eclipse Shogun · ${p2Spec.weaponName}`
                        : p2Spec.weaponName}
                </span>
              </div>
              <div className="flex items-center gap-2 sm:gap-2.5 flex-row-reverse shrink-0">
                <span className="font-mono-tabular text-hud-hp font-semibold text-amber-100/90 whitespace-nowrap px-2 py-0.5 rounded-full bg-[#09070a]/78 border border-white/12">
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

            {/* Classic Tapered Angled Health Bar (P2 / Cyan Multi-Bar Raid Titan) */}
            <div className="relative w-full">
              <div
                className="relative h-3.5 sm:h-4.5 w-full bg-[#1a0d0a]/88 border border-black/80 overflow-hidden shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
                style={{clipPath: 'polygon(0 0, 100% 0, 100% 100%, 10px 100%)'}}
              >
                <div
                  ref={(el) => {
                    if (liveRefs) liveRefs.current.p2TrailBar = el;
                  }}
                  className="absolute inset-0 origin-right will-change-transform bg-gradient-to-l from-amber-200/95 via-yellow-100 to-white"
                  style={{transform: `scaleX(${p2TrailRatio})`}}
                />
                <div
                  ref={(el) => {
                    if (liveRefs) liveRefs.current.p2HpBar = el;
                  }}
                  className={`absolute inset-0 origin-right will-change-transform ${
                    hud.raid?.active
                      ? 'bg-gradient-to-l from-[#0284c7] via-[#0ea5e9] to-[#38bdf8]'
                      : 'bg-gradient-to-l from-[#dc2626] via-[#f97316] to-[#facc15]'
                  }`}
                  style={{transform: `scaleX(${p2HpRatio})`}}
                />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[38%] bg-gradient-to-b from-white/30 to-transparent" />
              </div>
              {hud.raid?.active && (() => {
                const totalBars =
                  hud.raid.difficulty === 'mythic'
                    ? 9
                    : hud.raid.difficulty === 'heroic'
                      ? 5
                      : 3;
                const remainingBars =
                  hud.p2.hp > 0
                    ? Math.max(1, Math.ceil((hud.p2.hp / Math.max(1, hud.p2.maxHp)) * totalBars))
                    : 0;
                return (
                  <span className="mt-0.5 inline-block font-display text-xs sm:text-sm font-black tracking-wider text-amber-200 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                    X{remainingBars}
                  </span>
                );
              })()}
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
                className={`font-mono-tabular text-[11px] font-semibold whitespace-nowrap px-2 py-0.5 rounded-full bg-[#09070a]/78 border border-white/10 ${
                  p2SurgeReady ? 'text-yellow-300 animate-surge-ready' : 'text-amber-100/75'
                }`}
              >
                {p2SurgeReady
                  ? isLocalPvP && !hideKeyboardKeycaps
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
                  className={`hidden md:inline font-mono-tabular text-[11px] whitespace-nowrap px-2 py-0.5 rounded-full bg-[#09070a]/78 border border-white/10 ${
                    hud.p2.dodgeCooldown <= 0
                      ? 'text-amber-200/85'
                      : 'text-amber-100/45'
                  }`}
                >
                  {hud.p2.dodgeCooldown <= 0
                    ? 'Step Ready'
                    : `Step ${hud.p2.dodgeCooldown.toFixed(1)}s`}
                </span>
              )}
              <ElementalStatusBadges fighter={hud.p2} alignRight />
              {hud.p2.shadowReflexTimer > 0 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-sm border border-fuchsia-400/65 bg-fuchsia-950/75 text-fuchsia-200 text-[10px] font-semibold whitespace-nowrap">
                  Reflex {hud.p2.shadowReflexTimer.toFixed(1)}s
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
                    title={`Skill ${sk.slot}: ${sk.name}${
                      isLocalPvP && !hideKeyboardKeycaps ? ` (${p2SkillKeys[idx]})` : ''
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{backgroundColor: dotColor, opacity: ready ? 1 : 0.45}}
                    />
                    <span>
                      {ready
                        ? isLocalPvP && !hideKeyboardKeycaps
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
              <PerkBadges perks={hud.p2.perks} align="right" />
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
