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
  | 'WEAPON'
  | 'SKILL'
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
    summary: 'Fast strike & 3-hit combo (tap ×3)',
  },
  HEAVY: {
    cls: 'border-orange-300/65 bg-orange-500/22 text-orange-100',
    icon: Flame,
    summary: 'Power hit · Crits & Weapon Disarms',
  },
  KICK: {
    cls: 'border-rose-300/65 bg-rose-500/22 text-rose-100',
    icon: Footprints,
    summary: 'Kicks, Low Sweep, Stunt & Wall-Jump',
  },
  THROW: {
    cls: 'border-fuchsia-300/65 bg-fuchsia-500/22 text-fuchsia-100',
    icon: Hand,
    summary: 'Close-range Grab, Throw & Break',
  },
  WEAPON: {
    cls: 'border-cyan-300/65 bg-cyan-500/22 text-cyan-100',
    icon: Wind,
    summary: 'Tactical Throwing Weapon (6s CD)',
  },
  SKILL: {
    cls: 'border-amber-200/70 bg-amber-500/25 text-amber-50',
    icon: Sparkles,
    summary: 'Active Signature Skill (8s CD)',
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

export const MOVE_TOUCH_COMMANDS: Record<MovePreviewId, TouchToken[]> = {
  light: [btn('LIGHT')],
  combo3: [btn('LIGHT'), note('×3')],
  light_forward: [dir('➡'), op('+'), btn('LIGHT')],
  light_up: [dir('⬆'), op('+'), btn('LIGHT')],
  light_down: [dir('⬇'), op('+'), btn('LIGHT')],
  light_air: [dir('⬆'), note('Air'), op('+'), btn('LIGHT')],
  dir_lights: [dir('➡ / ⬆ / ⬇'), op('+'), btn('LIGHT')],
  heavy: [btn('HEAVY')],
  heavy_forward: [dir('➡'), op('+'), btn('HEAVY')],
  heavy_up: [dir('⬆'), op('+'), btn('HEAVY')],
  heavy_down: [dir('⬇'), op('+'), btn('HEAVY')],
  heavy_air: [dir('⬆'), note('Air'), op('+'), btn('HEAVY')],
  dir_heavies: [dir('➡ / ⬆ / ⬇'), op('+'), btn('HEAVY')],
  throw: [btn('WEAPON')],
  skill: [btn('SKILL')],
  surge: [btn('SURGE'), note('100%')],
  kick_stand: [btn('KICK')],
  kick_chain: [btn('KICK'), note('×2')],
  kick_knee: [dir('➡'), op('+'), btn('KICK')],
  kick_back_heel: [dir('⬅'), op('+'), btn('KICK')],
  kick_sweep: [dir('⬇'), op('+'), btn('KICK')],
  kick_handstand_sweep: [dir('➡'), op('+'), dir('⬇'), op('+'), btn('KICK')],
  kick_jump: [dir('⬆'), note('Air'), op('+'), btn('KICK')],
  kick_backflip: [dir('⬅'), note('Air'), op('+'), btn('KICK')],
  kick_wall_jump: [dir('⬆'), note('Near Wall'), op('+'), btn('KICK')],
  dynamic_cancel: [btn('LIGHT'), op('→'), btn('KICK'), op('/'), btn('HEAVY')],
  dynamic_cancel_sweep: [btn('LIGHT'), op('→'), dir('⬇'), op('+'), btn('KICK')],
  dynamic_cancel_launcher: [
    btn('LIGHT'),
    op('→'),
    dir('⬆'),
    op('+'),
    btn('HEAVY'),
  ],
  grapple_forward: [note('Close'), btn('THROW')],
  grapple_back: [note('Close'), dir('⬅'), op('+'), btn('THROW')],
  grapple_tech: [note('Grabbed'), btn('THROW')],
  block: [note('Hold'), dir('⬅')],
  crouch_block: [note('Hold'), dir('↙')],
  parry: [note('Tap'), dir('⬅')],
  wakeup: [note('Down'), dir('⬆'), op('/'), dir('⬅➡'), op('/'), btn('KICK')],
  wakeup_stand: [note('Down'), dir('⬆')],
  wakeup_roll: [note('Down'), dir('⬅'), op('/'), dir('➡')],
  wakeup_kick: [note('Down'), btn('KICK')],
  dodge: [dir('➡➡'), op('/'), dir('⬅⬅')],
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
}: {
  moveId: MovePreviewId;
  compact?: boolean;
}) {
  const tokens = MOVE_TOUCH_COMMANDS[moveId] ?? [];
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
  'LIGHT',
  'HEAVY',
  'KICK',
  'THROW',
  'WEAPON',
  'SKILL',
  'SURGE',
];

export function TouchControlsOverview({compact = false}: {compact?: boolean}) {
  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      {/* Visual Mini Pad + 7-Button Cluster Mirror */}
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
                Walk · Hold Away to Block
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <TouchDirPill label="⬆ / ⬇" compact />
              <span className="phone-sub-label text-[11px] text-amber-100/75">
                Jump · Crouch
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <TouchDirPill label="➡➡ / ⬅⬅" compact />
              <span className="phone-sub-label text-[11px] text-amber-100/75">
                Shadow-Step Dodge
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
              Multi-touch ready — hold any D-Pad direction while tapping an action button for directional &amp; stunt moves.
            </p>
          </div>
          <div className="flex items-end gap-1.5 shrink-0" aria-hidden="true">
            <div className="flex flex-col items-center gap-1">
              <span className="w-8 h-8 rounded-full border border-amber-300/65 bg-amber-500/20 flex items-center justify-center text-[7px] font-display font-extrabold text-amber-100">
                SKILL
              </span>
              <span className="w-8 h-8 rounded-full border border-cyan-300/60 bg-cyan-500/20 flex items-center justify-center text-[6.5px] font-display font-extrabold text-cyan-100">
                WPN
              </span>
              <span className="w-8 h-8 rounded-full border border-fuchsia-300/60 bg-fuchsia-500/20 flex items-center justify-center text-[6.5px] font-display font-extrabold text-fuchsia-100">
                THRW
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              <span className="w-9 h-9 rounded-full border border-rose-300/60 bg-rose-500/20 flex items-center justify-center text-[7px] font-display font-extrabold text-rose-100">
                KICK
              </span>
              <span className="w-9 h-9 rounded-full border border-violet-300/65 bg-violet-500/22 flex items-center justify-center text-[6.5px] font-display font-extrabold text-violet-100">
                SURGE
              </span>
              <span className="w-9 h-9 rounded-full border border-amber-300/65 bg-amber-400/22 flex items-center justify-center text-[7px] font-display font-extrabold text-amber-100">
                LIGHT
              </span>
              <span className="w-9 h-9 rounded-full border border-orange-300/65 bg-orange-500/22 flex items-center justify-center text-[7px] font-display font-extrabold text-orange-100">
                HEAVY
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 7 Action Button Directory */}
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

      {/* Key Directional Stunt Shortcuts */}
      <div className="rounded-xl border border-amber-100/12 bg-black/40 p-2.5 space-y-1.5">
        <div className="text-[10.5px] font-bold uppercase tracking-wider text-amber-200/80">
          Signature Touch Combos
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5 bg-black/35 rounded-lg px-2 py-1.5 border border-amber-100/8">
            <span className="phone-sub-label text-[11px] font-semibold text-amber-50">
              Windmill Sweep
            </span>
            <TouchCommandRow moveId="kick_handstand_sweep" compact />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5 bg-black/35 rounded-lg px-2 py-1.5 border border-amber-100/8">
            <span className="phone-sub-label text-[11px] font-semibold text-amber-50">
              Wall-Jump Kick
            </span>
            <TouchCommandRow moveId="kick_wall_jump" compact />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1.5 bg-black/35 rounded-lg px-2 py-1.5 border border-amber-100/8">
            <span className="phone-sub-label text-[11px] font-semibold text-amber-50">
              Free-Flow Cancel
            </span>
            <TouchCommandRow moveId="dynamic_cancel" compact />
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
