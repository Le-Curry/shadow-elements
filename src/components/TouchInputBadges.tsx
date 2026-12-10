import {useEffect, useState} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Flame,
  Footprints,
  Hand,
  Sparkles,
  Swords,
  Wind,
  Zap,
} from 'lucide-react';
import {MovePreviewId} from '../game/movelist';
import {PlayableElementStyle} from '../game/types';
import type {TouchUiPreference} from './TouchControls';

export function isTouchControlUiActive(pref: TouchUiPreference): boolean {
  if (pref === 'on') return true;
  if (pref === 'off') return false;
  if (typeof window === 'undefined') return false;

  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w <= 1024 || h <= 559) return true;

  const hasCoarse =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasFine =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: fine)').matches;

  // Large tablets (e.g., iPad Pro 12.9") have coarse pointer without fine mouse
  if (hasCoarse && !hasFine) return true;
  return false;
}

export function useTouchControlUi(pref: TouchUiPreference = 'auto'): boolean {
  const [active, setActive] = useState<boolean>(() =>
    isTouchControlUiActive(pref),
  );

  useEffect(() => {
    const update = () => setActive(isTouchControlUiActive(pref));
    update();

    if (typeof window === 'undefined') return;
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null;
    mq?.addEventListener?.('change', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      mq?.removeEventListener?.('change', update);
    };
  }, [pref]);

  return active;
}

export type TouchActionButton =
  | 'LIGHT'
  | 'HEAVY'
  | 'KICK'
  | 'THROW'
  | 'DODGE'
  | 'SKILL 1'
  | 'SKILL 2'
  | 'SKILL 3'
  | 'SURGE';

type TouchToken =
  | {kind: 'dir'; label: string}
  | {kind: 'btn'; button: TouchActionButton}
  | {kind: 'op'; label: string}
  | {kind: 'note'; label: string};

const BTN_STYLES: Record<
  TouchActionButton,
  {cls: string; icon: typeof Swords; summary: string}
> = {
  LIGHT: {
    cls: 'border-amber-300/65 bg-amber-400/20 text-amber-100',
    icon: Swords,
    summary: 'Fast strike & 3-tap auto-combo',
  },
  HEAVY: {
    cls: 'border-orange-300/65 bg-orange-500/22 text-orange-100',
    icon: Flame,
    summary: 'Power hit · ↓+HEAVY low sweep',
  },
  KICK: {
    cls: 'border-rose-300/65 bg-rose-500/22 text-rose-100',
    icon: Footprints,
    summary: 'Fast kick · ↓+KICK low sweep',
  },
  THROW: {
    cls: 'border-fuchsia-300/65 bg-fuchsia-500/22 text-fuchsia-100',
    icon: Hand,
    summary: 'Close-range Grab, Throw & Break',
  },
  DODGE: {
    cls: 'border-emerald-300/70 bg-emerald-500/24 text-emerald-100',
    icon: Wind,
    summary: 'Shadow-Step phase evade (2.5s CD)',
  },
  'SKILL 1': {
    cls: 'border-sky-300/70 bg-sky-500/24 text-sky-100',
    icon: Sparkles,
    summary: 'One-tap Signature Combo I (10s CD)',
  },
  'SKILL 2': {
    cls: 'border-amber-200/75 bg-amber-500/26 text-amber-50',
    icon: Sparkles,
    summary: 'One-tap Signature Combo II (13s CD)',
  },
  'SKILL 3': {
    cls: 'border-pink-300/70 bg-pink-500/24 text-pink-100',
    icon: Sparkles,
    summary: 'One-tap Signature Combo III (16s CD)',
  },
  SURGE: {
    cls: 'border-violet-300/70 bg-violet-500/25 text-violet-100',
    icon: Zap,
    summary: 'Elemental Surge (100% Energy)',
  },
};

const dir = (label: string): TouchToken => ({kind: 'dir', label});
const btn = (button: TouchActionButton): TouchToken => ({kind: 'btn', button});
const op = (label: string): TouchToken => ({kind: 'op', label});
const note = (label: string): TouchToken => ({kind: 'note', label});

export const SIGNATURE_COMBO_TOUCH_COMMANDS: Record<
  PlayableElementStyle,
  TouchToken[]
> = {
  fire: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  earth: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  water: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  wind: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  lightning: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  ice: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  light: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  void: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  wood: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  metal: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  magma: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  venom: [btn('LIGHT'), op('→'), btn('SKILL 1')],
};

export const MOVE_TOUCH_COMMANDS: Record<MovePreviewId, TouchToken[]> = {
  light: [btn('LIGHT')],
  combo3: [btn('LIGHT'), note('×3')],
  signature_combo: [btn('LIGHT'), op('→'), btn('SKILL 1')],
  light_forward: [btn('LIGHT')],
  light_up: [btn('LIGHT')],
  light_down: [btn('LIGHT')],
  light_air: [dir('⬆'), note('Air'), op('+'), btn('LIGHT')],
  dir_lights: [btn('LIGHT')],
  heavy: [btn('HEAVY')],
  heavy_forward: [btn('HEAVY')],
  heavy_up: [btn('HEAVY')],
  heavy_down: [dir('⬇'), op('+'), btn('HEAVY')],
  heavy_air: [dir('⬆'), note('Air'), op('+'), btn('HEAVY')],
  dir_heavies: [btn('HEAVY')],
  throw: [btn('THROW')],
  skill: [btn('SKILL 1')],
  skill_1: [btn('SKILL 1'), note('10s CD')],
  skill_2: [btn('SKILL 2'), note('13s CD')],
  skill_3: [btn('SKILL 3'), note('16s CD')],
  surge: [btn('SURGE'), note('100%')],
  kick_stand: [btn('KICK')],
  kick_chain: [btn('KICK')],
  kick_knee: [btn('KICK')],
  kick_back_heel: [btn('KICK')],
  kick_sweep: [dir('⬇'), op('+'), btn('KICK')],
  kick_handstand_sweep: [dir('⬇'), op('+'), btn('KICK')],
  kick_jump: [dir('⬆'), note('Air'), op('+'), btn('KICK')],
  kick_backflip: [btn('KICK')],
  kick_wall_jump: [dir('⬆'), note('Air'), op('+'), btn('KICK')],
  dynamic_cancel: [btn('LIGHT'), op('→'), btn('SKILL 1'), op('/'), btn('SKILL 2'), op('/'), btn('SKILL 3')],
  dynamic_cancel_sweep: [dir('⬇'), op('+'), btn('KICK')],
  dynamic_cancel_launcher: [btn('LIGHT'), op('→'), btn('SURGE')],
  grapple_forward: [note('Close'), btn('THROW')],
  grapple_back: [note('Close'), dir('⬅'), op('+'), btn('THROW')],
  grapple_tech: [note('Grabbed'), btn('THROW')],
  block: [note('Auto'), note('Idle /'), dir('⬅')],
  crouch_block: [note('Hold'), dir('⬇')],
  wakeup: [note('Down'), dir('⬆'), op('/'), dir('⬅➡'), op('/'), btn('KICK')],
  wakeup_stand: [note('Down'), dir('⬆')],
  wakeup_roll: [note('Down'), dir('⬅'), op('/'), dir('➡')],
  wakeup_kick: [note('Down'), btn('KICK')],
  dash: [dir('➡➡'), op('/'), dir('⬅⬅')],
  dodge: [btn('DODGE'), note('2.5s CD')],
  crouch: [note('Hold'), dir('⬇')],
  clash: [btn('LIGHT'), op('/'), btn('HEAVY'), note('Sync')],
  disarmed: [btn('LIGHT'), op('/'), btn('HEAVY'), note('Unarmed')],
  enchant_lifesteal: [note('Passive Aura')],
  enchant_overcharge: [note('Passive Aura')],
  enchant_iron_will: [note('Passive Aura')],
};

export function TouchActionPill({
  button,
  compact = false,
}: {
  button: TouchActionButton;
  compact?: boolean;
}) {
  const spec = BTN_STYLES[button];
  const Icon = spec.icon;
  return (
    <span
      className={`phone-badge inline-flex items-center gap-1 rounded-full border font-display font-extrabold tracking-wider uppercase whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-0.5 text-[10px]'
      } ${spec.cls}`}
    >
      <Icon className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
      <span>{button}</span>
    </span>
  );
}

export function TouchDirPill({
  label,
  compact = false,
}: {
  label: string;
  compact?: boolean;
}) {
  return (
    <span
      className={`phone-badge inline-flex items-center justify-center rounded-md border border-amber-200/35 bg-[#0e1118]/95 text-amber-100 font-mono-tabular font-extrabold whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-0.5 text-[10px]'
      }`}
    >
      {label}
    </span>
  );
}

export function TouchCommandRow({
  moveId,
  compact = false,
  fighterStyle,
}: {
  moveId: MovePreviewId;
  compact?: boolean;
  fighterStyle?: PlayableElementStyle;
}) {
  const tokens =
    moveId === 'signature_combo' && fighterStyle
      ? SIGNATURE_COMBO_TOUCH_COMMANDS[fighterStyle]
      : (MOVE_TOUCH_COMMANDS[moveId] ?? []);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {tokens.map((tok, idx) => {
        if (tok.kind === 'btn') {
          return (
            <TouchActionPill
              key={`${moveId}-${idx}`}
              button={tok.button}
              compact={compact}
            />
          );
        }
        if (tok.kind === 'dir') {
          return (
            <TouchDirPill
              key={`${moveId}-${idx}`}
              label={tok.label}
              compact={compact}
            />
          );
        }
        if (tok.kind === 'op') {
          return (
            <span
              key={`${moveId}-${idx}`}
              className="text-[10px] font-bold text-amber-200/60 px-0.5 select-none"
            >
              {tok.label}
            </span>
          );
        }
        return (
          <span
            key={`${moveId}-${idx}`}
            className="phone-badge inline-flex items-center px-1.5 py-0.5 rounded bg-white/6 border border-amber-100/18 text-[9.5px] font-semibold text-amber-100/80 whitespace-nowrap"
          >
            {tok.label}
          </span>
        );
      })}
    </div>
  );
}

const RIGHT_ACTION_ORDER: TouchActionButton[] = [
  'SKILL 1',
  'SKILL 2',
  'SKILL 3',
  'DODGE',
  'SURGE',
  'LIGHT',
  'HEAVY',
  'KICK',
  'THROW',
];

export function TouchControlsOverview({compact = false}: {compact?: boolean}) {
  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      {/* Visual Mini Pad + 8-Button Cluster Mirror */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {/* Left Virtual D-Pad Card */}
        <div className="rounded-xl border border-amber-100/14 bg-black/45 p-3 flex items-center gap-3 min-w-0">
          <div
            aria-hidden="true"
            className="relative w-[74px] h-[74px] rounded-full bg-[#0e1118]/92 border border-amber-200/30 flex items-center justify-center shrink-0"
          >
            <ChevronUp className="absolute top-1.5 w-3.5 h-3.5 text-amber-200/75" />
            <ChevronDown className="absolute bottom-1.5 w-3.5 h-3.5 text-amber-200/75" />
            <ChevronLeft className="absolute left-1.5 w-3.5 h-3.5 text-amber-200/75" />
            <ChevronRight className="absolute right-1.5 w-3.5 h-3.5 text-amber-200/75" />
            <span className="w-6 h-6 rounded-full bg-amber-400/22 border border-amber-300/55" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="phone-card-title text-xs font-bold uppercase tracking-wider text-amber-200">
              Left Virtual D-Pad
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <TouchDirPill label="⬅ / ➡" compact />
              <span className="phone-sub-label text-[11px] text-amber-100/75">
                Walk · Auto-Guard (Idle/Back)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <TouchDirPill label="⬆ / ⬇" compact />
              <span className="phone-sub-label text-[11px] text-amber-100/75">
                Jump · Crouch / Low Sweep
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <TouchDirPill label="➡➡ / ⬅⬅" compact />
              <span className="phone-sub-label text-[11px] text-amber-100/75">
                Infinite Dash (Zero CD)
              </span>
            </div>
          </div>
        </div>

        {/* Right Virtual Action Cluster Preview */}
        <div className="rounded-xl border border-amber-100/14 bg-black/45 p-3 flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0 space-y-1">
            <div className="phone-card-title text-xs font-bold uppercase tracking-wider text-amber-200">
              Right Action Cluster
            </div>
            <p className="phone-sub-label text-[11px] text-amber-100/70 leading-snug">
              Tap DODGE for invulnerable phase evasion (2.5s CD), or SKILL 1–3 for instant Signature Combos.
            </p>
          </div>
          <div className="flex items-end gap-1 shrink-0" aria-hidden="true">
            <div className="flex flex-col items-center gap-1">
              <span className="w-7 h-7 rounded-full border border-pink-300/65 bg-pink-500/20 flex items-center justify-center text-[6.5px] font-display font-extrabold text-pink-100">
                SKL 3
              </span>
              <span className="w-7 h-7 rounded-full border border-amber-200/70 bg-amber-500/22 flex items-center justify-center text-[6.5px] font-display font-extrabold text-amber-50">
                SKL 2
              </span>
              <span className="w-7 h-7 rounded-full border border-sky-300/65 bg-sky-500/22 flex items-center justify-center text-[6.5px] font-display font-extrabold text-sky-100">
                SKL 1
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="w-7 h-7 rounded-full border border-fuchsia-300/60 bg-fuchsia-500/20 flex items-center justify-center text-[6px] font-display font-extrabold text-fuchsia-100">
                THRW
              </span>
              <span className="w-8 h-8 rounded-full border border-rose-300/60 bg-rose-500/20 flex items-center justify-center text-[6.5px] font-display font-extrabold text-rose-100">
                KICK
              </span>
              <span className="w-8 h-8 rounded-full border border-amber-300/65 bg-amber-400/22 flex items-center justify-center text-[6.5px] font-display font-extrabold text-amber-100">
                LIGHT
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="w-7 h-7 rounded-full border border-emerald-300/70 bg-emerald-500/24 flex items-center justify-center text-[5.5px] font-display font-extrabold text-emerald-100">
                DODGE
              </span>
              <span className="w-8 h-8 rounded-full border border-violet-300/65 bg-violet-500/22 flex items-center justify-center text-[6px] font-display font-extrabold text-violet-100">
                SURGE
              </span>
              <span className="w-8 h-8 rounded-full border border-orange-300/65 bg-orange-500/22 flex items-center justify-center text-[6.5px] font-display font-extrabold text-orange-100">
                HEAVY
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 8 Action Button Directory */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {RIGHT_ACTION_ORDER.map((id) => (
          <div
            key={id}
            className="rounded-lg border border-amber-100/12 bg-black/40 px-2.5 py-2 flex items-center justify-between gap-2 min-w-0"
          >
            <TouchActionPill button={id} compact />
            <span className="phone-sub-label phone-wrap-text text-[11px] text-amber-100/78 text-right min-w-0">
              {BTN_STYLES[id].summary}
            </span>
          </div>
        ))}
      </div>

      {/* Effortless Touch Shortcuts */}
      <div className="rounded-xl border border-amber-100/12 bg-black/40 p-2.5 space-y-1.5">
        <div className="text-[10.5px] font-bold uppercase tracking-wider text-amber-200/80">
          Effortless Touch Combos
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 bg-black/35 rounded-lg px-2 py-1.5 border border-amber-100/8">
            <span className="phone-sub-label text-[11px] font-semibold text-amber-50">
              3-Tap Auto-Combo
            </span>
            <TouchCommandRow moveId="combo3" compact />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5 bg-black/35 rounded-lg px-2 py-1.5 border border-amber-100/8">
            <span className="phone-sub-label text-[11px] font-semibold text-amber-50">
              One-Tap Skill Cancel
            </span>
            <TouchCommandRow moveId="signature_combo" compact />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5 bg-black/35 rounded-lg px-2 py-1.5 border border-amber-100/8">
            <span className="phone-sub-label text-[11px] font-semibold text-amber-50">
              Low Kick Sweep
            </span>
            <TouchCommandRow moveId="kick_sweep" compact />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5 bg-black/35 rounded-lg px-2 py-1.5 border border-amber-100/8">
            <span className="phone-sub-label text-[11px] font-semibold text-amber-50">
              Crouch Guard
            </span>
            <TouchCommandRow moveId="crouch_block" compact />
          </div>
        </div>
      </div>
    </div>
  );
}
