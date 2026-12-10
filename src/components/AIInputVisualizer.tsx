import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Shield,
} from 'lucide-react';
import {FIGHTER_SPECS} from '../game/constants';
import {
  AIDifficultyLevel,
  AIInputCommandKind,
  AIInputSnapshot,
  ElementStyle,
} from '../game/types';

interface AIInputVisualizerProps {
  side: 'left' | 'right';
  slotLabel: string;
  fighterName: string;
  style: ElementStyle;
  difficultyLabel?: AIDifficultyLevel;
  input: AIInputSnapshot;
  compact?: boolean;
}

const DIFF_TAG: Record<AIDifficultyLevel, {text: string; cls: string}> = {
  novice: {
    text: 'NOV',
    cls: 'text-emerald-300 border-emerald-400/35 bg-emerald-950/55',
  },
  master: {
    text: 'MST',
    cls: 'text-amber-300 border-amber-400/35 bg-amber-950/55',
  },
  grandmaster: {
    text: 'GM',
    cls: 'text-fuchsia-300 border-fuchsia-400/40 bg-fuchsia-950/60',
  },
};

function getHistoryKindAccent(kind: AIInputCommandKind, fallback: string): string {
  switch (kind) {
    case 'surge':
      return '#fde047';
    case 'skill1':
      return '#38bdf8';
    case 'skill2':
      return fallback;
    case 'skill3':
      return '#f472b6';
    case 'heavy':
      return '#fb923c';
    case 'grapple':
      return '#e879f9';
    case 'dodge':
      return '#34d399';
    case 'dash':
      return '#cbd5e1';
    case 'kick':
      return '#e2e8f0';
    default:
      return '#fef3c7';
  }
}

export function AIInputVisualizer({
  side,
  slotLabel,
  fighterName,
  style,
  difficultyLabel,
  input,
  compact = false,
}: AIInputVisualizerProps) {
  const spec = FIGHTER_SPECS[style];
  const accent = spec.accentPrimary;
  const accentLight = spec.accentSecondary;

  const isDodgeLeft = input.dodgeTimer > 0 && input.dodgeDir === -1;
  const isDodgeRight = input.dodgeTimer > 0 && input.dodgeDir === 1;
  const isDashLeft = input.dashTimer > 0 && input.dashDir === -1;
  const isDashRight = input.dashTimer > 0 && input.dashDir === 1;
  const upActive = input.up;
  const downActive = input.down;
  const leftActive = input.left || isDodgeLeft || isDashLeft;
  const rightActive = input.right || isDodgeRight || isDashRight;
  const upLeft = upActive && leftActive;
  const upRight = upActive && rightActive;
  const downLeft = downActive && leftActive;
  const downRight = downActive && rightActive;

  const dirCellStyle = (active: boolean, isDodge = false) =>
    active
      ? {
          backgroundColor: isDodge ? `${accentLight}55` : `${accent}42`,
          borderColor: isDodge ? '#ffffff' : accentLight,
          boxShadow: `0 0 ${isDodge ? 14 : 10}px ${accent}`,
          color: '#ffffff',
        }
      : undefined;

  const buttons: Array<{
    key: string;
    label: string;
    shortLabel: string;
    active: boolean;
    tone: string;
    span?: string;
  }> = [
    {
      key: 'light',
      label: 'LIGHT',
      shortLabel: 'LGT',
      active: input.lightTimer > 0,
      tone: accentLight,
    },
    {
      key: 'heavy',
      label: 'HEAVY',
      shortLabel: 'HVY',
      active: input.heavyTimer > 0,
      tone: '#fb923c',
    },
    {
      key: 'kick',
      label: 'KICK',
      shortLabel: 'KCK',
      active: input.kickTimer > 0,
      tone: accent,
    },
    {
      key: 'grapple',
      label: 'THROW',
      shortLabel: 'THR',
      active: input.grappleTimer > 0,
      tone: '#e879f9',
    },
    {
      key: 'skill1',
      label: 'SKL 1',
      shortLabel: 'S1',
      active: input.skill1Timer > 0,
      tone: '#38bdf8',
    },
    {
      key: 'skill2',
      label: 'SKL 2',
      shortLabel: 'S2',
      active: input.skill2Timer > 0,
      tone: '#fbbf24',
    },
    {
      key: 'skill3',
      label: 'SKL 3',
      shortLabel: 'S3',
      active: input.skill3Timer > 0,
      tone: '#f472b6',
    },
    {
      key: 'surge',
      label: 'SURGE',
      shortLabel: 'SRG',
      active: input.surgeTimer > 0,
      tone: '#facc15',
    },
  ];

  const diffMeta = difficultyLabel ? DIFF_TAG[difficultyLabel] : null;
  const isRight = side === 'right';

  const dpadAndButtons = (
    <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
      {/* Live 8-Way Directional Pad */}
      <div
        className="grid grid-cols-3 grid-rows-3 gap-[3px] shrink-0" aria-label={`${slotLabel} directional pad`}
      >
        {/* Up-Left diag pip */}
        <div className="w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] flex items-center justify-center">
          <span
            className={`w-1.5 h-1.5 rounded-full transition-all duration-75 ${
              upLeft ? 'scale-125' : 'bg-white/10'
            }`}
            style={
              upLeft
                ? {backgroundColor: accentLight, boxShadow: `0 0 8px ${accent}`}
                : undefined
            }
          />
        </div>

        {/* UP */}
        <div
          className={`w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] rounded-[4px] border flex items-center justify-center transition-all duration-75 ${
            upActive
              ? 'scale-[0.94]'
              : 'bg-black/55 border-amber-100/16 text-amber-100/35'
          }`}
          style={dirCellStyle(upActive)}
        >
          <ChevronUp className="w-3 h-3 sm:w-3.5 sm:h-3.5" strokeWidth={2.8} />
        </div>

        {/* Up-Right diag pip */}
        <div className="w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] flex items-center justify-center">
          <span
            className={`w-1.5 h-1.5 rounded-full transition-all duration-75 ${
              upRight ? 'scale-125' : 'bg-white/10'
            }`}
            style={
              upRight
                ? {backgroundColor: accentLight, boxShadow: `0 0 8px ${accent}`}
                : undefined
            }
          />
        </div>

        {/* LEFT */}
        <div
          className={`w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] rounded-[4px] border flex items-center justify-center transition-all duration-75 ${
            leftActive
              ? 'scale-[0.94]'
              : 'bg-black/55 border-amber-100/16 text-amber-100/35'
          }`}
          style={dirCellStyle(leftActive, isDodgeLeft || isDashLeft)}
        >
          <ChevronLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5" strokeWidth={2.8} />
        </div>

        {/* Center dot */}
        <div className="w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] rounded-[4px] bg-black/45 border border-amber-100/10 flex items-center justify-center">
          <span
            className="w-1.5 h-1.5 rounded-full" style={{
              backgroundColor:
                upActive || downActive || leftActive || rightActive
                  ? accent
                  : 'rgba(255,255,255,0.16)',
            }}
          />
        </div>

        {/* RIGHT */}
        <div
          className={`w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] rounded-[4px] border flex items-center justify-center transition-all duration-75 ${
            rightActive
              ? 'scale-[0.94]'
              : 'bg-black/55 border-amber-100/16 text-amber-100/35'
          }`}
          style={dirCellStyle(rightActive, isDodgeRight || isDashRight)}
        >
          <ChevronRight
            className="w-3 h-3 sm:w-3.5 sm:h-3.5" strokeWidth={2.8}
          />
        </div>

        {/* Down-Left diag pip */}
        <div className="w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] flex items-center justify-center">
          <span
            className={`w-1.5 h-1.5 rounded-full transition-all duration-75 ${
              downLeft ? 'scale-125' : 'bg-white/10'
            }`}
            style={
              downLeft
                ? {backgroundColor: accentLight, boxShadow: `0 0 8px ${accent}`}
                : undefined
            }
          />
        </div>

        {/* DOWN */}
        <div
          className={`w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] rounded-[4px] border flex items-center justify-center transition-all duration-75 ${
            downActive
              ? 'scale-[0.94]'
              : 'bg-black/55 border-amber-100/16 text-amber-100/35'
          }`}
          style={dirCellStyle(downActive)}
        >
          <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5" strokeWidth={2.8} />
        </div>

        {/* Down-Right diag pip */}
        <div className="w-[18px] h-[18px] sm:w-[21px] sm:h-[21px] flex items-center justify-center">
          <span
            className={`w-1.5 h-1.5 rounded-full transition-all duration-75 ${
              downRight ? 'scale-125' : 'bg-white/10'
            }`}
            style={
              downRight
                ? {backgroundColor: accentLight, boxShadow: `0 0 8px ${accent}`}
                : undefined
            }
          />
        </div>
      </div>

      {/* Live Action Button Cluster (8 buttons in 4x2) */}
      <div className="grid grid-cols-4 gap-[3px] w-[124px] sm:w-[164px] lg:w-[184px]">
        {buttons.map((btn) => (
          <div
            key={btn.key}
            className={`${btn.span ?? ''} h-[21px] sm:h-[24px] lg:h-[26px] px-0.5 rounded-[4px] border flex items-center justify-center font-mono text-[7.5px] sm:text-[8.5px] lg:text-[9.5px] font-bold tracking-wider whitespace-nowrap transition-all duration-75 ${
              btn.active
                ? 'scale-[0.93] text-[#09070a]'
                : 'bg-black/55 border-amber-100/14 text-amber-100/42'
            }`}
            style={
              btn.active
                ? {
                    backgroundColor: btn.tone,
                    borderColor: '#ffffff',
                    boxShadow: `0 0 12px ${btn.tone}`,
                  }
                : undefined
            }
          >
            <span className=" sm:hidden">{btn.shortLabel}</span>
            <span className="hidden sm:inline">{btn.label}</span>
          </div>
        ))}
      </div>
    </div>
  );

  const historyColumn = (
    <div
      className={`hidden md:flex flex-col justify-start gap-[2px] w-[108px] pl-2 border-amber-100/12 ${
        isRight ? 'border-r pr-2 pl-0 items-end' : 'border-l items-start'
      }`}
    >
      {Array.from({length: 5}).map((_, idx) => {
        const entry = input.history[idx];
        if (!entry) {
          return (
            <div
              key={`empty-${idx}`}
              className="h-[12px] text-[9px] font-mono text-amber-100/15 leading-none flex items-center"
            >
              —
            </div>
          );
        }
        const isFresh = idx === 0 && entry.age < 0.25;
        const opacity = Math.max(0.28, 1 - idx * 0.17);
        const color = getHistoryKindAccent(entry.kind, accentLight);
        return (
          <div
            key={entry.id}
            style={{opacity, color: isFresh ? '#ffffff' : color}}
            className={`h-[12px] max-w-full truncate font-mono text-[9px] font-bold tracking-wide leading-none flex items-center gap-1 ${
              isRight ? 'flex-row-reverse' : ''
            }`}
          >
            <span
              className="w-1 h-2.5 rounded-full shrink-0" style={{
                backgroundColor: color,
                boxShadow: isFresh ? `0 0 6px ${color}` : undefined,
              }}
            />
            <span className="truncate">{entry.label}</span>
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      className={`pointer-events-none rounded-xl bg-[#0e1118]/92 border shadow-[0_8px_24px_rgba(0,0,0,0.55)] ${
        compact ? 'px-2 py-1.5' : 'px-2.5 py-2 sm:px-3 sm:py-2'
      }`}
      style={{borderColor: `${accent}44`}}
    >
      {/* Header Row: Slot, Name, Difficulty & Live GUARD indicator */}
      <div
        className={`flex items-center justify-between gap-2 mb-1.5 ${
          isRight ? 'flex-row-reverse' : ''
        }`}
      >
        <div
          className={`flex items-center gap-1.5 min-w-0 ${
            isRight ? 'flex-row-reverse' : ''
          }`}
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0" style={{backgroundColor: accent, boxShadow: `0 0 6px ${accent}`}}
          />
          <span className="font-display text-hud-badge font-bold tracking-wider uppercase text-amber-50 whitespace-nowrap truncate">
            {slotLabel} · {fighterName}
          </span>
          {diffMeta && (
            <span
              className={`px-1 py-[1px] rounded border font-mono text-[8px] sm:text-[9px] font-bold leading-none whitespace-nowrap shrink-0 ${diffMeta.cls}`}
            >
              {diffMeta.text}
            </span>
          )}
        </div>

        {/* Live DODGE & GUARD Indicators */}
        <div className="inline-flex items-center gap-1 shrink-0">
          <div
            className={`inline-flex items-center px-1.5 py-[2px] rounded border font-mono text-[8px] sm:text-[9px] font-bold tracking-wider uppercase leading-none whitespace-nowrap transition-all duration-75 ${
              input.dodgeTimer > 0
                ? 'bg-emerald-400/30 border-emerald-200 text-emerald-50 shadow-[0_0_10px_rgba(52,211,153,0.7)]'
                : 'bg-black/45 border-amber-100/12 text-amber-100/28'
            }`}
          >
            <span>DODGE</span>
          </div>
          <div
            className={`inline-flex items-center gap-1 px-1.5 py-[2px] rounded border font-mono text-[8px] sm:text-[9px] font-bold tracking-wider uppercase leading-none whitespace-nowrap transition-all duration-75 ${
              input.guard
                ? 'bg-sky-400/25 border-sky-200 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.65)]'
                : 'bg-black/45 border-amber-100/12 text-amber-100/30'
            }`}
          >
            <Shield className="w-2.5 h-2.5 shrink-0" />
            <span>GUARD</span>
          </div>
        </div>
      </div>

      {/* Main Content: Live D-Pad + Buttons + 5-Command History Ticker */}
      <div
        className={`flex items-stretch gap-2 ${
          isRight ? 'flex-row-reverse' : ''
        }`}
      >
        {dpadAndButtons}
        {historyColumn}
      </div>

      {/* Compact single-line history ticker on small screens */}
      <div className=" md:hidden mt-1 pt-1 border-t border-amber-100/10 flex items-center gap-1.5 overflow-hidden h-[14px]">
        {input.history.length === 0 ? (
          <span className="font-mono text-[8px] text-amber-100/25 tracking-wider">
            WAITING FOR INPUT
          </span>
        ) : (
          input.history.slice(0, 3).map((entry, idx) => (
            <span
              key={entry.id}
              style={{
                opacity: Math.max(0.38, 1 - idx * 0.28),
                color: getHistoryKindAccent(entry.kind, accentLight),
              }}
              className="font-mono text-[8px] font-bold tracking-wide whitespace-nowrap truncate"
            >
              {idx > 0 ? '· ' : ''}
              {entry.label}
            </span>
          ))
        )}
      </div>
    </div>
  );
}
