import {ReactNode, useEffect, useMemo, useRef, useState} from 'react';
import {
  Biohazard,
  BookOpen,
  Columns2,
  Flame,
  Footprints,
  Hammer,
  Leaf,
  Moon,
  Mountain,
  Play,
  Shield,
  Snowflake,
  Sparkles,
  Sun,
  Swords,
  Waves,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {MAX_CANVAS_DPR, syncCanvasDpr} from '../game/canvas';
import {FIGHTER_SPECS, PLAYABLE_STYLES} from '../game/constants';
import {
  DEFAULT_KEYBINDS,
  formatKeyCode,
  KeybindConfig,
  KeybindMap,
} from '../game/keybinds';
import {
  FIGHTER_MOVELIST,
  getFighterMovesForKeybinds,
  getUniversalCombatMechanicsForKeybinds,
  getUniversalKickMovesForKeybinds,
  MoveEntrySpec,
  MovePreviewId,
  MovelistTabId,
  UNIVERSAL_ENCHANTMENTS,
  UNIVERSAL_PERKS,
} from '../game/movelist';
import {MovePreviewKeyLabels, renderMovePreview} from '../game/renderer';
import {getEffectiveCanvasDprCap} from '../game/graphicsSettings';
import {ElementStyle, MatchMode, PlayableElementStyle} from '../game/types';
import type {TouchUiPreference} from './TouchControls';
import {
  TouchActionPill,
  TouchCommandRow,
  useTouchControlUi,
} from './TouchInputBadges';

interface MovelistModalProps {
  mode?: MatchMode;
  p1Style?: ElementStyle;
  p2Style?: ElementStyle;
  initialTab?: MovelistTabId;
  keybinds?: KeybindConfig;
  touchUiMode?: TouchUiPreference;
  onClose: () => void;
}

const PREVIEW_WIDTH = 420;
const PREVIEW_HEIGHT = 250;

const FIGHTER_MOVE_IDS = new Set<MovePreviewId>([
  'light',
  'combo3',
  'light_forward',
  'light_up',
  'light_down',
  'light_air',
  'dir_lights',
  'heavy',
  'heavy_forward',
  'heavy_up',
  'heavy_down',
  'heavy_air',
  'dir_heavies',
  'throw',
  'skill',
  'skill_1',
  'skill_2',
  'skill_3',
  'surge',
  'dynamic_cancel',
  'dynamic_cancel_sweep',
  'dynamic_cancel_launcher',
]);

function toPlayableStyle(
  style?: ElementStyle | MovelistTabId,
  fallback: PlayableElementStyle = 'fire',
): PlayableElementStyle {
  if (!style || style === 'universal') return fallback;
  return style;
}

const TAB_ACCENTS: Record<
  PlayableElementStyle,
  {
    text: string;
    activeTab: string;
    barFill: string;
    signatureCard: string;
  }
> = {
  fire: {
    text: 'text-orange-300',
    activeTab:
      'bg-orange-500/20 border-orange-400/60 text-orange-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-orange-500 to-amber-400',
    signatureCard:
      'bg-gradient-to-br from-orange-950/60 via-[#170b0d]/95 to-amber-950/40 border-orange-400/50',
  },
  earth: {
    text: 'text-amber-300',
    activeTab: 'bg-amber-500/20 border-amber-400/60 text-amber-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-amber-500 to-yellow-300',
    signatureCard:
      'bg-gradient-to-br from-amber-950/60 via-[#170f0b]/95 to-yellow-950/35 border-amber-400/50',
  },
  water: {
    text: 'text-cyan-300',
    activeTab: 'bg-cyan-500/20 border-cyan-400/60 text-cyan-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-cyan-500 to-sky-300',
    signatureCard:
      'bg-gradient-to-br from-cyan-950/60 via-[#0b1318]/95 to-sky-950/40 border-cyan-400/50',
  },
  wind: {
    text: 'text-emerald-300',
    activeTab:
      'bg-emerald-500/20 border-emerald-400/60 text-emerald-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-emerald-500 to-teal-300',
    signatureCard:
      'bg-gradient-to-br from-emerald-950/60 via-[#0a1612]/95 to-teal-950/40 border-emerald-400/50',
  },
  lightning: {
    text: 'text-indigo-300',
    activeTab:
      'bg-indigo-500/22 border-indigo-400/65 text-indigo-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-indigo-500 to-violet-300',
    signatureCard:
      'bg-gradient-to-br from-indigo-950/60 via-[#0c0d1b]/95 to-violet-950/40 border-indigo-400/50',
  },
  ice: {
    text: 'text-sky-300',
    activeTab: 'bg-sky-500/22 border-sky-300/65 text-sky-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-sky-400 to-cyan-200',
    signatureCard:
      'bg-gradient-to-br from-sky-950/60 via-[#09121a]/95 to-cyan-950/40 border-sky-300/50',
  },
  light: {
    text: 'text-yellow-300',
    activeTab:
      'bg-yellow-500/22 border-yellow-300/65 text-yellow-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-yellow-400 to-amber-200',
    signatureCard:
      'bg-gradient-to-br from-yellow-950/55 via-[#181409]/95 to-amber-950/40 border-yellow-300/50',
  },
  void: {
    text: 'text-fuchsia-300',
    activeTab:
      'bg-fuchsia-500/22 border-fuchsia-400/65 text-fuchsia-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-fuchsia-500 to-purple-300',
    signatureCard:
      'bg-gradient-to-br from-fuchsia-950/60 via-[#150819]/95 to-purple-950/45 border-fuchsia-400/55',
  },
  wood: {
    text: 'text-green-300',
    activeTab:
      'bg-green-500/22 border-green-400/65 text-green-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-green-500 to-lime-300',
    signatureCard:
      'bg-gradient-to-br from-green-950/60 via-[#09160d]/95 to-lime-950/40 border-green-400/50',
  },
  metal: {
    text: 'text-slate-200',
    activeTab:
      'bg-slate-400/22 border-slate-300/65 text-slate-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-slate-300 to-rose-400',
    signatureCard:
      'bg-gradient-to-br from-slate-900/75 via-[#11151d]/95 to-rose-950/40 border-slate-300/50',
  },
  magma: {
    text: 'text-red-300',
    activeTab:
      'bg-red-500/22 border-red-400/65 text-red-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-red-500 via-orange-400 to-yellow-200',
    signatureCard:
      'bg-gradient-to-br from-red-950/65 via-[#1b0a09]/95 to-orange-950/45 border-red-400/55',
  },
  venom: {
    text: 'text-purple-300',
    activeTab:
      'bg-purple-500/22 border-purple-400/65 text-purple-100 shadow-sm',
    barFill: 'bg-gradient-to-r from-purple-500 to-lime-300',
    signatureCard:
      'bg-gradient-to-br from-purple-950/65 via-[#15091b]/95 to-lime-950/35 border-purple-400/55',
  },
};

function StyleIcon({
  style,
  className = 'w-4 h-4',
}: {
  style: PlayableElementStyle;
  className?: string;
}) {
  if (style === 'fire') return <Flame className={className} />;
  if (style === 'earth') return <Mountain className={className} />;
  if (style === 'water') return <Waves className={className} />;
  if (style === 'wind') return <Wind className={className} />;
  if (style === 'lightning') return <Zap className={className} />;
  if (style === 'ice') return <Snowflake className={className} />;
  if (style === 'light') return <Sun className={className} />;
  if (style === 'wood') return <Leaf className={className} />;
  if (style === 'metal') return <Hammer className={className} />;
  if (style === 'magma') return <Flame className={className} />;
  if (style === 'venom') return <Biohazard className={className} />;
  return <Moon className={className} />;
}

function StatBar({
  label,
  value,
  fillClass,
}: {
  label: string;
  value: number;
  fillClass: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="movelist-stat-label w-12 text-[11px] font-semibold uppercase tracking-wider text-amber-100/70">
        {label}
      </span>
      <div className="flex-1 grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((segment) => (
          <div
            key={segment}
            className={`h-2 rounded-[2px] transition-colors ${
              segment <= value ? fillClass : 'bg-white/10'
            }`}
          />
        ))}
      </div>
      <span className="movelist-stat-label font-mono-tabular text-[11px] font-bold text-amber-100/85 w-7 text-right">
        {value}/5
      </span>
    </div>
  );
}

function MoveCard({
  move,
  selected,
  onSelect,
  accent,
  auraColor,
  keycapTone = 'amber',
  isTouchUi = false,
  fighterStyle,
}: {
  move: MoveEntrySpec;
  selected: boolean;
  onSelect: () => void;
  accent?: (typeof TAB_ACCENTS)[PlayableElementStyle];
  auraColor?: string;
  keycapTone?: 'amber' | 'cyan';
  isTouchUi?: boolean;
  fighterStyle?: PlayableElementStyle;
}) {
  const isSignature = Boolean(move.isSignature);
  const kbdClass =
    keycapTone === 'cyan'
      ? 'text-cyan-200 border-cyan-300/30'
      : 'text-amber-200 border-amber-200/25';

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={isTouchUi ? undefined : onSelect}
      className={`movelist-move-card w-full min-h-[44px] text-left rounded-xl border px-3.5 py-3 transition-all cursor-pointer ${
        selected
          ? isSignature && accent
            ? `${accent.signatureCard} ring-1 ring-amber-300/60 shadow-lg`
            : 'bg-white/[0.08] border-amber-300/65 ring-1 ring-amber-300/35 shadow-md'
          : isSignature && accent
            ? `${accent.signatureCard} opacity-90 hover:opacity-100`
            : 'bg-black/45 border-amber-100/14 hover:bg-black/65 hover:border-amber-200/35'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {auraColor && (
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0" style={{backgroundColor: auraColor}}
                aria-hidden="true"
              />
            )}
            <span className="phone-card-title font-display text-sm sm:text-[15px] font-bold tracking-wide text-amber-50">
              {move.name}
            </span>
            {isSignature && (
              <span className="phone-badge text-[10px] font-bold uppercase tracking-wider text-amber-300">
                · Signature
              </span>
            )}
          </div>
          <div className="phone-sub-label phone-wrap-text mt-0.5 text-[11px] text-amber-200/70">
            {move.category} · {move.timingLabel}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {isTouchUi ? (
            <TouchCommandRow moveId={move.id} compact fighterStyle={fighterStyle} />
          ) : (
            move.keys.map((keycap, kIdx) => (
              <kbd
                key={`${move.id}-${keycap}-${kIdx}`}
                className={`px-2 py-0.5 text-[11px] font-mono-tabular font-semibold bg-black/75 border rounded whitespace-nowrap ${kbdClass}`}
              >
                {keycap}
              </kbd>
            ))
          )}
        </div>
      </div>

      <p className="mt-2 text-xs text-amber-100/80 leading-relaxed">
        {move.description}
      </p>

      {move.comboSteps && (
        <ol className="mt-2.5 space-y-1 border-t border-amber-100/10 pt-2">
          {move.comboSteps.map((step, idx) => (
            <li
              key={step}
              className={`text-[11px] leading-snug ${
                idx === move.comboSteps!.length - 1
                  ? 'font-semibold text-amber-200'
                  : 'text-amber-100/75'
              }`}
            >
              {step}
            </li>
          ))}
        </ol>
      )}

      <div className="phone-sub-label mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="phone-wrap-text font-mono-tabular font-semibold text-amber-300/90">
          {move.damageLabel}
        </span>
        <span className="inline-flex flex-wrap items-center gap-1.5 text-amber-100/60 min-w-0">
          {!isTouchUi && (
            <span className="phone-wrap-text">{move.touchHint}</span>
          )}
          <span
            className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
              selected ? 'text-amber-300' : 'text-amber-100/55'
            }`}
          >
            <Play className="w-3 h-3" />
            <span>{selected ? 'Previewing' : 'Preview'}</span>
          </span>
        </span>
      </div>
    </button>
  );
}

interface PlayerMovelistPaneProps {
  playerLabel: string;
  keybindLabel: string;
  keycapTone: 'amber' | 'cyan';
  activeTab: MovelistTabId;
  onSelectTab: (tab: MovelistTabId) => void;
  previewStyle: PlayableElementStyle;
  onSelectPreviewStyle: (style: PlayableElementStyle) => void;
  selectedMoveId: MovePreviewId;
  onSelectMoveId: (id: MovePreviewId) => void;
  keybinds: KeybindMap;
  compactSplit?: boolean;
  inlinePlayerToggle?: ReactNode;
  isTouchUi?: boolean;
}

function PlayerMovelistPane({
  playerLabel,
  keybindLabel,
  keycapTone,
  activeTab,
  onSelectTab,
  previewStyle,
  onSelectPreviewStyle,
  selectedMoveId,
  onSelectMoveId,
  keybinds,
  compactSplit = false,
  inlinePlayerToggle,
  isTouchUi = false,
}: PlayerMovelistPaneProps) {
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [unarmedPreview, setUnarmedPreview] = useState(false);
  const [slowMo, setSlowMo] = useState(false);
  const [showHitboxes, setShowHitboxes] = useState(false);

  const keyLabels = useMemo<MovePreviewKeyLabels>(
    () => ({
      fwd: formatKeyCode(keybinds.right),
      back: formatKeyCode(keybinds.left),
      up: formatKeyCode(keybinds.up),
      down: formatKeyCode(keybinds.down),
      light: formatKeyCode(keybinds.light),
      heavy: formatKeyCode(keybinds.heavy),
      kick: formatKeyCode(keybinds.kick),
      grapple: formatKeyCode(keybinds.grapple),
      dodge: formatKeyCode(keybinds.dodge),
      skill1: formatKeyCode(keybinds.skill1),
      skill2: formatKeyCode(keybinds.skill2),
      skill3: formatKeyCode(keybinds.skill3),
      surge: formatKeyCode(keybinds.surge),
    }),
    [keybinds],
  );

  const previewStyleRef = useRef(previewStyle);
  const selectedMoveIdRef = useRef(selectedMoveId);
  const elapsedRef = useRef(0);
  const unarmedRef = useRef(unarmedPreview);
  const slowMoRef = useRef(slowMo);
  const showHitboxesRef = useRef(showHitboxes);
  const keyLabelsRef = useRef(keyLabels);
  const keycapToneRef = useRef(keycapTone);
  const isTouchUiRef = useRef(isTouchUi);

  if (
    previewStyleRef.current !== previewStyle ||
    selectedMoveIdRef.current !== selectedMoveId
  ) {
    previewStyleRef.current = previewStyle;
    selectedMoveIdRef.current = selectedMoveId;
    elapsedRef.current = 0;
  }
  unarmedRef.current = unarmedPreview;
  slowMoRef.current = slowMo;
  showHitboxesRef.current = showHitboxes;
  keyLabelsRef.current = keyLabels;
  keycapToneRef.current = keycapTone;
  isTouchUiRef.current = isTouchUi;

  // Single mount-lifetime rAF loop + ResizeObserver for immediate 0px-safe 2D canvas sync
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const wrap = canvasWrapRef.current;

    let cssW = 0;
    let cssH = 0;
    let currentDpr = 1;
    let lastCap = getEffectiveCanvasDprCap();
    let needsSync = true;

    const syncBackingStore = () => {
      const cap = getEffectiveCanvasDprCap();
      lastCap = cap;
      const nextW = wrap
        ? wrap.clientWidth
        : Math.floor(canvas.getBoundingClientRect().width);
      const nextH = wrap
        ? wrap.clientHeight
        : Math.floor(canvas.getBoundingClientRect().height);

      if (nextW < 16 || nextH < 16) {
        syncCanvasDpr(canvas, ctx, PREVIEW_WIDTH, PREVIEW_HEIGHT, cap);
        cssW = PREVIEW_WIDTH;
        cssH = PREVIEW_HEIGHT;
        currentDpr = Math.max(
          1,
          Math.min(
            typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
            cap,
          ),
        );
        return false;
      }

      const dpr = Math.max(
        1,
        Math.min(
          typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
          cap,
        ),
      );
      const targetW = Math.round(nextW * dpr);
      const targetH = Math.round(nextH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      cssW = nextW;
      cssH = nextH;
      currentDpr = dpr;
      needsSync = false;
      return true;
    };

    syncBackingStore();

    const markDirty = () => {
      needsSync = true;
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && wrap) {
      ro = new ResizeObserver(() => {
        needsSync = true;
      });
      ro.observe(wrap);
    }

    window.addEventListener('resize', markDirty);
    window.addEventListener('orientationchange', markDirty);

    let rafId = 0;
    let lastNow = performance.now();
    let frameCount = 0;

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      elapsedRef.current += rawDt * (slowMoRef.current ? 0.5 : 1);

      if (needsSync || frameCount < 4 || getEffectiveCanvasDprCap() !== lastCap) {
        syncBackingStore();
      }
      frameCount += 1;

      const drawW = cssW > 0 ? cssW : PREVIEW_WIDTH;
      const drawH = cssH > 0 ? cssH : PREVIEW_HEIGHT;

      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      ctx.fillStyle = '#050307';
      ctx.fillRect(0, 0, drawW, drawH);

      const scale = Math.min(drawW / PREVIEW_WIDTH, drawH / PREVIEW_HEIGHT);
      const offsetX = (drawW - PREVIEW_WIDTH * scale) * 0.5;
      const offsetY = (drawH - PREVIEW_HEIGHT * scale) * 0.5;
      ctx.setTransform(
        scale * currentDpr,
        0,
        0,
        scale * currentDpr,
        offsetX * currentDpr,
        offsetY * currentDpr,
      );

      renderMovePreview(
        ctx,
        previewStyleRef.current,
        selectedMoveIdRef.current,
        elapsedRef.current,
        PREVIEW_WIDTH,
        PREVIEW_HEIGHT,
        {
          unarmed: unarmedRef.current,
          showHitboxes: showHitboxesRef.current,
          keyLabels: keyLabelsRef.current,
          keycapTone: keycapToneRef.current,
          inputDisplayMode: isTouchUiRef.current ? 'touch' : 'keyboard',
        },
      );
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', markDirty);
      window.removeEventListener('orientationchange', markDirty);
    };
  }, []);

  const fighterMoves = useMemo(
    () => getFighterMovesForKeybinds(previewStyle, keybinds),
    [previewStyle, keybinds],
  );
  const kickMoves = useMemo(
    () => getUniversalKickMovesForKeybinds(keybinds),
    [keybinds],
  );
  const mechanicMoves = useMemo(
    () => getUniversalCombatMechanicsForKeybinds(keybinds),
    [keybinds],
  );

  const activeMoveSpec = useMemo<MoveEntrySpec>(() => {
    const allMoves: MoveEntrySpec[] = [
      ...fighterMoves,
      ...kickMoves,
      ...mechanicMoves,
      ...UNIVERSAL_ENCHANTMENTS,
    ];
    return allMoves.find((m) => m.id === selectedMoveId) ?? fighterMoves[0];
  }, [fighterMoves, kickMoves, mechanicMoves, selectedMoveId]);

  const activeFighterSpec =
    activeTab === 'universal' ? null : FIGHTER_SPECS[activeTab];
  const activeFighterProfile =
    activeTab === 'universal' ? null : FIGHTER_MOVELIST[activeTab];

  const handleTabClick = (tab: MovelistTabId) => {
    onSelectTab(tab);
    if (tab === 'universal') {
      if (FIGHTER_MOVE_IDS.has(selectedMoveId)) {
        onSelectMoveId('kick_stand');
      }
    } else {
      onSelectPreviewStyle(tab);
      if (!FIGHTER_MOVE_IDS.has(selectedMoveId)) {
        onSelectMoveId('light');
      }
    }
  };

  const kickKeyLabel = formatKeyCode(keybinds.kick);

  const shortPlayerBadge = keycapTone === 'cyan' ? 'P2' : 'P1';

  return (
    <div
      className={
        compactSplit
          ? 'movelist-pane-root flex flex-col flex-1 min-h-0 overflow-hidden gap-2.5 rounded-xl border border-amber-100/12 bg-black/30 p-3'
          : 'movelist-pane-root flex flex-col flex-1 min-h-0 overflow-hidden gap-2.5 sm:gap-3'
      }
    >
      {/* Split Header + Keybind Context */}
      {compactSplit && (
        <div className="shrink-0 flex items-center justify-between gap-2 pb-1.5 border-b border-amber-100/10">
          <span
            className={`font-display text-sm font-extrabold tracking-wider uppercase ${
              keycapTone === 'cyan' ? 'text-cyan-300' : 'text-amber-300'
            }`}
          >
            {playerLabel}
          </span>
          <span className="text-[11px] font-medium text-amber-100/60">
            {keybindLabel}
          </span>
        </div>
      )}

      {/* Pinned Fighter & Universal Tabs (Horizontally scrollable on narrow screens) */}
      <div
        className="movelist-fighter-tabs shrink-0 flex items-center gap-1.5 dojo-scroll-x pb-1 whitespace-nowrap" role="tablist" aria-label={`${playerLabel} Fighter Movelist Tabs`}
      >
        {inlinePlayerToggle}
        {PLAYABLE_STYLES.map((style) => {
          const spec = FIGHTER_SPECS[style];
          const selected = activeTab === style;
          const accent = TAB_ACCENTS[style];
          return (
            <button
              key={style}
              type="button" role="tab" aria-selected={selected}
              onClick={() => handleTabClick(style)}
              className={`min-h-[36px] sm:min-h-[40px] px-3 py-1.5 rounded-lg border text-left transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2 ${
                selected
                  ? accent.activeTab
                  : 'bg-black/45 border-amber-100/12 text-amber-100/75 hover:text-amber-50 hover:border-amber-200/30'
              }`}
            >
              <StyleIcon
                style={style}
                className={`w-4 h-4 shrink-0 ${
                  selected ? accent.text : 'text-amber-100/60'
                }`}
              />
              <div className="leading-tight">
                <div className="text-xs font-bold">{spec.name}</div>
                {!compactSplit && (
                  <div className="fighter-tab-sub text-[10px] opacity-75">
                    {spec.title.replace(' Style', '')} · {spec.weaponName}
                  </div>
                )}
              </div>
            </button>
          );
        })}

        <button
          type="button" role="tab" aria-selected={activeTab === 'universal'}
          onClick={() => handleTabClick('universal')}
          className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-left transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2 ${
            activeTab === 'universal'
              ? 'bg-amber-400/20 border-amber-300/65 text-amber-100 shadow-sm'
              : 'bg-black/45 border-amber-100/12 text-amber-100/75 hover:text-amber-50 hover:border-amber-200/30'
          }`}
        >
          <Footprints
            className={`w-4 h-4 shrink-0 ${
              activeTab === 'universal' ? 'text-amber-300' : 'text-amber-100/60'
            }`}
          />
          <div className="leading-tight">
            <div className="text-xs font-bold">Kicks &amp; Universal</div>
            {!compactSplit && (
              <div className="fighter-tab-sub text-[10px] opacity-75">
                Defense · Disarms · Enchantments
              </div>
            )}
          </div>
        </button>
      </div>

      {/* Strict Two-Pane Cutout Architecture: Zero Scroll Coupling */}
      <div
        className={`movelist-split-panes ${
          compactSplit ? 'movelist-split-stacked' : ''
        }`}
      >
        {/* PANE A: Dedicated Framed Preview Cutout (flex-shrink: 0, completely outside scroll container) */}
        <section
          aria-label={`${playerLabel} Live Move Preview Cutout`}
          className={`movelist-cutout-pane rounded-xl border-2 bg-[#07050a] shadow-[inset_0_0_24px_rgba(0,0,0,0.92)] ring-1 ring-inset ring-white/5 p-2 sm:p-2.5 gap-1.5 sm:gap-2 ${
            keycapTone === 'cyan'
              ? 'border-cyan-400/40'
              : 'border-amber-300/38'
          }`}
        >
          {/* Compact Cutout Header: Active Move Title + P1/P2 Badge */}
          <div className="movelist-cutout-header shrink-0 flex items-center justify-between gap-2 px-0.5">
            <div className="min-w-0 flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  keycapTone === 'cyan' ? 'bg-cyan-400' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
              <span className="font-display text-[clamp(11px,1.5vw,14px)] font-extrabold tracking-wide text-amber-50 truncate">
                {activeMoveSpec.name}
              </span>
            </div>
            <span
              className={`movelist-cutout-badge shrink-0 px-2 py-0.5 rounded border text-[10px] font-mono-tabular font-extrabold uppercase tracking-wider ${
                keycapTone === 'cyan'
                  ? 'bg-cyan-500/20 border-cyan-400/55 text-cyan-200'
                  : 'bg-amber-500/20 border-amber-400/55 text-amber-200'
              }`}
            >
              {shortPlayerBadge} · {FIGHTER_SPECS[previewStyle].name}
            </span>
          </div>

          {/* Recessed Dark-Dojo Two-Fighter Canvas Stage (aspect-preserved, zero stretching) */}
          <div
            ref={canvasWrapRef}
            className="movelist-canvas-stage flex-1 min-h-0 flex items-center justify-center rounded-lg bg-[#050307] border border-amber-100/14 shadow-[inset_0_2px_14px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            <canvas
              ref={canvasRef}
              width={PREVIEW_WIDTH}
              height={PREVIEW_HEIGHT}
              className="movelist-preview-canvas max-w-full max-h-full w-auto h-auto aspect-[42/25] block"
            />
          </div>

          {/* Compact Preview Inspection Toolbar */}
          <div className="movelist-cutout-toolbar shrink-0 flex flex-wrap items-center justify-between gap-1">
            <div className="flex items-center gap-1 flex-wrap sm:flex-wrap">
              <button
                type="button"
                onClick={() => setUnarmedPreview((v) => !v)}
                className={`min-h-[26px] sm:min-h-[30px] px-2 sm:px-2.5 py-0.5 rounded-md border text-[clamp(9px,1.15vw,11px)] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                  unarmedPreview
                    ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                    : 'bg-black/70 border-amber-100/18 text-amber-100/75 hover:border-amber-200/40 hover:text-amber-50'
                }`}
              >
                {unarmedPreview ? 'Unarmed' : 'Armed'}
              </button>
              <button
                type="button"
                onClick={() => setSlowMo((v) => !v)}
                className={`min-h-[26px] sm:min-h-[30px] px-2 sm:px-2.5 py-0.5 rounded-md border text-[clamp(9px,1.15vw,11px)] font-mono-tabular font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                  slowMo
                    ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                    : 'bg-black/70 border-amber-100/18 text-amber-100/75 hover:border-amber-200/40 hover:text-amber-50'
                }`}
              >
                {slowMo ? '0.5× Slow' : '1.0×'}
              </button>
              <button
                type="button"
                onClick={() => setShowHitboxes((v) => !v)}
                className={`min-h-[26px] sm:min-h-[30px] px-2 sm:px-2.5 py-0.5 rounded-md border text-[clamp(9px,1.15vw,11px)] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                  showHitboxes
                    ? 'bg-amber-500/20 border-amber-400/65 text-amber-200'
                    : 'bg-black/70 border-amber-100/18 text-amber-100/75 hover:border-amber-200/40 hover:text-amber-50'
                }`}
              >
                Hitboxes: {showHitboxes ? 'ON' : 'OFF'}
              </button>
            </div>
            {showHitboxes && (
              <div className="flex items-center gap-1.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-0.5">
                <span className="text-red-400">■ ATK</span>
                <span className="text-blue-400">■ BODY</span>
                <span className="text-yellow-300">■ HEAD</span>
              </div>
            )}
          </div>

          {/* Active Move Damage & Bound Keys (visible on desktop/landscape side-by-side cutout) */}
          {!compactSplit && (
            <div className="hidden md:flex shrink-0 items-center justify-between gap-2 pt-1.5 border-t border-amber-100/10 px-0.5">
              <span className="text-[11px] font-medium text-amber-200/75 truncate">
                {activeMoveSpec.damageLabel}
              </span>
              <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                {isTouchUi ? (
                  <TouchCommandRow
                    moveId={activeMoveSpec.id}
                    compact
                    fighterStyle={previewStyle}
                  />
                ) : (
                  activeMoveSpec.keys.map((k, kIdx) => (
                    <kbd
                      key={`cutout-${activeMoveSpec.id}-${k}-${kIdx}`}
                      className={`px-1.5 py-0.5 text-[10px] font-mono-tabular font-semibold bg-black/80 border rounded whitespace-nowrap ${
                        keycapTone === 'cyan'
                          ? 'text-cyan-200 border-cyan-300/30'
                          : 'text-amber-200 border-amber-200/25'
                      }`}
                    >
                      {k}
                    </kbd>
                  ))
                )}
              </div>
            </div>
          )}
        </section>

        {/* PANE B: Independent Scrollable Move List & Fighter Bio */}
        <div className="movelist-list-pane dojo-scroll-y flex flex-col gap-3 pr-1 pb-4">
          {activeFighterSpec && activeFighterProfile ? (
            <div className="bg-black/45 border border-amber-100/14 rounded-xl p-3 sm:p-3.5 shrink-0">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      TAB_ACCENTS[activeFighterProfile.style].text
                    }`}
                  >
                    {activeFighterSpec.title} · {activeFighterSpec.weaponName}
                  </div>
                  <h3 className="mt-0.5 font-display text-mode-title font-extrabold tracking-wide text-amber-50">
                    {activeFighterSpec.name}
                    <span className="ml-2 text-xs font-sans font-semibold text-amber-200/75">
                      {activeFighterSpec.characterTitle}
                    </span>
                  </h3>
                </div>
              </div>
              {!compactSplit && (
                <p className="mt-1.5 text-modal-body text-amber-100/72 leading-relaxed">
                  {activeFighterSpec.bio}
                </p>
              )}
              <div className="mt-2 pt-2 border-t border-amber-100/10 space-y-1.5">
                <StatBar
                  label="Speed" value={activeFighterProfile.stats.speed}
                  fillClass={TAB_ACCENTS[activeFighterProfile.style].barFill}
                />
                <StatBar
                  label="Reach" value={activeFighterProfile.stats.reach}
                  fillClass={TAB_ACCENTS[activeFighterProfile.style].barFill}
                />
                <StatBar
                  label="Power" value={activeFighterProfile.stats.power}
                  fillClass={TAB_ACCENTS[activeFighterProfile.style].barFill}
                />
              </div>
            </div>
          ) : (
            <div className="bg-black/45 border border-amber-100/14 rounded-xl p-3 sm:p-3.5 shrink-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Universal Martial Arts System
              </div>
              <h3 className="mt-0.5 font-display text-lg font-extrabold tracking-wide text-amber-50">
                Kicks, Defense &amp; Weapon Auras
              </h3>
              <p className="mt-1 text-xs text-amber-100/70 leading-relaxed">
                Every elemental master shares directional kicks, Shadow-Step evasion, weapon clashes, and bare-handed survival when disarmed.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider text-amber-100/55 shrink-0 mr-1">
                  Preview Fighter:
                </span>
                {PLAYABLE_STYLES.map((style) => (
                  <button
                    key={style}
                    type="button" onClick={() => onSelectPreviewStyle(style)}
                    className={`min-h-[32px] px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      previewStyle === style
                        ? TAB_ACCENTS[style].activeTab
                        : 'bg-black/50 border-amber-100/12 text-amber-100/70 hover:text-amber-50'
                    }`}
                  >
                    {FIGHTER_SPECS[style].name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeFighterProfile ? (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-200/80 inline-flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5 text-amber-300" />
                  <span>Weapon Techniques &amp; Surge</span>
                </span>
                <span className="text-[11px] text-amber-100/55">
                  {keybindLabel}
                </span>
              </div>
              {fighterMoves.map((move) => (
                <MoveCard
                  key={move.id}
                  move={move}
                  selected={selectedMoveId === move.id}
                  onSelect={() => onSelectMoveId(move.id)}
                  accent={TAB_ACCENTS[activeFighterProfile.style]}
                  keycapTone={keycapTone}
                  isTouchUi={isTouchUi}
                  fighterStyle={activeFighterProfile.style}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* Directional Kicks */}
              <section className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-200/85">
                  <Footprints className="w-3.5 h-3.5 text-amber-300" />
                  {isTouchUi ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span>Directional Kicks</span>
                      <TouchActionPill button="KICK" compact />
                    </span>
                  ) : (
                    <span>Directional Kicks ({kickKeyLabel})</span>
                  )}
                </div>
                {kickMoves.map((move) => (
                  <MoveCard
                    key={move.id}
                    move={move}
                    selected={selectedMoveId === move.id}
                    onSelect={() => onSelectMoveId(move.id)}
                    keycapTone={keycapTone}
                    isTouchUi={isTouchUi}
                  />
                ))}
              </section>

              {/* Core Combat Mechanics */}
              <section className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-200/85">
                  <Shield className="w-3.5 h-3.5 text-amber-300" />
                  <span>Core Combat &amp; Unarmed Mechanics</span>
                </div>
                {mechanicMoves.map((move) => (
                  <MoveCard
                    key={move.id}
                    move={move}
                    selected={selectedMoveId === move.id}
                    onSelect={() => onSelectMoveId(move.id)}
                    keycapTone={keycapTone}
                    isTouchUi={isTouchUi}
                  />
                ))}
              </section>

              {/* Weapon Enchantments */}
              <section className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-200/85">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Weapon Enchantments</span>
                </div>
                {UNIVERSAL_ENCHANTMENTS.map((ench) => (
                  <MoveCard
                    key={ench.id}
                    move={ench}
                    selected={selectedMoveId === ench.id}
                    onSelect={() => onSelectMoveId(ench.id)}
                    auraColor={ench.auraColor}
                    keycapTone={keycapTone}
                    isTouchUi={isTouchUi}
                  />
                ))}
              </section>

              {/* Martial Arts Skill Perks */}
              <section className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-200/85">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Martial Arts Skill Perks (Select 2 Per Match)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {UNIVERSAL_PERKS.map((perk) => (
                    <div
                      key={perk.id}
                      className="rounded-xl border border-amber-100/14 bg-black/45 px-3.5 py-2.5 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0" style={{backgroundColor: perk.accent}}
                            aria-hidden="true"
                          />
                          <span className="phone-card-title phone-wrap-text font-display text-sm font-bold text-amber-50 truncate">
                            {perk.name}
                          </span>
                        </div>
                        <span className="phone-badge text-[10px] font-mono-tabular uppercase font-semibold px-1.5 py-0.5 rounded bg-black/60 border border-amber-100/15 text-amber-200/80 shrink-0">
                          {perk.tag}
                        </span>
                      </div>
                      <p className="text-xs text-amber-100/75 leading-relaxed">
                        {perk.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface MovelistContentProps {
  mode?: MatchMode;
  p1Style?: ElementStyle;
  p2Style?: ElementStyle;
  initialTab?: MovelistTabId;
  keybinds?: KeybindConfig;
  touchUiMode?: TouchUiPreference;
  showInlineSwitcher?: boolean;
  onSplitViewChange?: (split: boolean) => void;
}

export function MovelistContent({
  mode = 'versus',
  p1Style,
  p2Style,
  initialTab = 'fire',
  keybinds = DEFAULT_KEYBINDS,
  touchUiMode = 'auto',
  showInlineSwitcher = true,
  onSplitViewChange,
}: MovelistContentProps) {
  const isTouchUi = useTouchControlUi(touchUiMode);
  const isLocalPvP = mode === 'local_pvp';
  const initialP1Style = toPlayableStyle(p1Style ?? initialTab, 'fire');
  const initialP2Style = toPlayableStyle(p2Style, 'water');

  const [activePlayer, setActivePlayer] = useState<'p1' | 'p2'>('p1');
  const [splitView, setSplitView] = useState<boolean>(false);

  const [p1Tab, setP1Tab] = useState<MovelistTabId>(
    initialTab === 'universal' ? 'universal' : initialP1Style,
  );
  const [p1PreviewStyle, setP1PreviewStyle] =
    useState<PlayableElementStyle>(initialP1Style);
  const [p1MoveId, setP1MoveId] = useState<MovePreviewId>(
    initialTab === 'universal' ? 'kick_stand' : 'light',
  );

  const [p2Tab, setP2Tab] = useState<MovelistTabId>(initialP2Style);
  const [p2PreviewStyle, setP2PreviewStyle] =
    useState<PlayableElementStyle>(initialP2Style);
  const [p2MoveId, setP2MoveId] = useState<MovePreviewId>('light');

  const toggleSplitView = () => {
    const next = !splitView;
    setSplitView(next);
    onSplitViewChange?.(next);
  };

  const p1Keybinds = isLocalPvP ? keybinds.p1 : keybinds.single;
  const p2Keybinds = keybinds.p2;

  const p1KeybindLabel = isTouchUi
    ? 'Touch Controls'
    : isLocalPvP
      ? 'Player 1 Custom Keys'
      : '1P Active Keybinds';
  const p2KeybindLabel = isTouchUi
    ? 'Touch Controls'
    : isLocalPvP
      ? 'Player 2 Custom Keys'
      : '2P Profile Keybinds';

  const isSplitActive = isLocalPvP && splitView && !isTouchUi;

  const phoneInlinePlayerToggle =
    showInlineSwitcher && !isSplitActive && !isTouchUi ? (
      <div
        className="movelist-inline-player-toggle items-center gap-1 pr-1.5 mr-0.5 border-r border-amber-100/18 shrink-0"
        role="tablist"
        aria-label="Player Movelist Switcher"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activePlayer === 'p1'}
          onClick={() => setActivePlayer('p1')}
          className={`rounded-md font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            activePlayer === 'p1'
              ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#0b0709] shadow-sm'
              : 'bg-black/55 border border-amber-100/16 text-amber-100/75 hover:text-amber-50'
          }`}
        >
          Player 1
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activePlayer === 'p2'}
          onClick={() => setActivePlayer('p2')}
          className={`rounded-md font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            activePlayer === 'p2'
              ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-[#0b0709] shadow-sm'
              : 'bg-black/55 border border-amber-100/16 text-amber-100/75 hover:text-amber-50'
          }`}
        >
          Player 2
        </button>
      </div>
    ) : null;

  return (
    <div className="movelist-content-root flex flex-col flex-1 min-h-0 overflow-hidden gap-2.5 sm:gap-3">
      {showInlineSwitcher && !isTouchUi && (
        <div className="movelist-desktop-switcher-bar movelist-player-bar shrink-0 flex flex-wrap items-center justify-between gap-2">
          <p className="movelist-helper-text text-xs text-amber-100/65 hidden sm:block">
            Synced live to active custom keybinds. Click any technique to preview its animation.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {!isSplitActive && (
              <div
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-black/60 border border-amber-100/15" role="tablist" aria-label="Player Movelist View"
              >
                <button
                  type="button" role="tab" aria-selected={activePlayer === 'p1'}
                  onClick={() => setActivePlayer('p1')}
                  className={`min-h-[34px] px-3.5 py-1 text-xs font-bold tracking-wider uppercase rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activePlayer === 'p1'
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#0b0709] shadow-sm'
                      : 'text-amber-100/70 hover:text-amber-50'
                  }`}
                >
                  Player 1
                </button>
                <button
                  type="button" role="tab" aria-selected={activePlayer === 'p2'}
                  onClick={() => setActivePlayer('p2')}
                  className={`min-h-[34px] px-3.5 py-1 text-xs font-bold tracking-wider uppercase rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activePlayer === 'p2'
                      ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-[#0b0709] shadow-sm'
                      : 'text-amber-100/70 hover:text-amber-50'
                  }`}
                >
                  Player 2
                </button>
              </div>
            )}

            {isLocalPvP && (
              <button
                type="button" onClick={toggleSplitView}
                className={`hidden lg:inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  splitView
                    ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-100'
                    : 'bg-black/50 border-amber-100/20 text-amber-100/80 hover:text-amber-50 hover:border-amber-200/40'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Side-by-Side P1 &amp; P2</span>
              </button>
            )}
          </div>
        </div>
      )}

      {isSplitActive ? (
        <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <PlayerMovelistPane
            playerLabel={`Player 1 · ${FIGHTER_SPECS[p1PreviewStyle].name}`}
            keybindLabel={p1KeybindLabel}
            keycapTone="amber" activeTab={p1Tab}
            onSelectTab={setP1Tab}
            previewStyle={p1PreviewStyle}
            onSelectPreviewStyle={setP1PreviewStyle}
            selectedMoveId={p1MoveId}
            onSelectMoveId={setP1MoveId}
            keybinds={p1Keybinds}
            compactSplit
          />
          <PlayerMovelistPane
            playerLabel={`Player 2 · ${FIGHTER_SPECS[p2PreviewStyle].name}`}
            keybindLabel={p2KeybindLabel}
            keycapTone="cyan" activeTab={p2Tab}
            onSelectTab={setP2Tab}
            previewStyle={p2PreviewStyle}
            onSelectPreviewStyle={setP2PreviewStyle}
            selectedMoveId={p2MoveId}
            onSelectMoveId={setP2MoveId}
            keybinds={p2Keybinds}
            compactSplit
          />
        </div>
      ) : activePlayer === 'p1' || isTouchUi ? (
        <PlayerMovelistPane
          playerLabel="Player 1" keybindLabel={p1KeybindLabel}
          keycapTone="amber" activeTab={p1Tab}
          onSelectTab={setP1Tab}
          previewStyle={p1PreviewStyle}
          onSelectPreviewStyle={setP1PreviewStyle}
          selectedMoveId={p1MoveId}
          onSelectMoveId={setP1MoveId}
          keybinds={p1Keybinds}
          inlinePlayerToggle={phoneInlinePlayerToggle}
          isTouchUi={isTouchUi}
        />
      ) : (
        <PlayerMovelistPane
          playerLabel="Player 2" keybindLabel={p2KeybindLabel}
          keycapTone="cyan" activeTab={p2Tab}
          onSelectTab={setP2Tab}
          previewStyle={p2PreviewStyle}
          onSelectPreviewStyle={setP2PreviewStyle}
          selectedMoveId={p2MoveId}
          onSelectMoveId={setP2MoveId}
          keybinds={p2Keybinds}
          inlinePlayerToggle={phoneInlinePlayerToggle}
          isTouchUi={isTouchUi}
        />
      )}
    </div>
  );
}

export function MovelistModal({
  mode = 'versus',
  p1Style,
  p2Style,
  initialTab = 'fire',
  keybinds = DEFAULT_KEYBINDS,
  touchUiMode = 'auto',
  onClose,
}: MovelistModalProps) {
  const [splitView, setSplitView] = useState<boolean>(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const isSplitActive = mode === 'local_pvp' && splitView;

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 bg-[#07080d]/90 flex items-center justify-center p-2.5 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="movelist-modal-title" onClick={onClose}
    >
      <div
        className={`mobile-modal-shell desktop-settings-shell ${
          isSplitActive ? 'desktop-split-shell' : ''
        } relative w-full ${
          isSplitActive ? 'max-w-[1320px]' : 'max-w-5xl'
        } modal-dvh h-[92dvh] flex flex-col bg-[#120b0f]/97 border border-amber-200/25 rounded-2xl shadow-2xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-amber-400 via-orange-500 to-fuchsia-500" />

        {/* Header */}
        <div className="modal-header-compact px-4 sm:px-6 pt-3.5 sm:pt-4 pb-2.5 border-b border-amber-100/12 flex items-start justify-between gap-3 shrink-0">
          <div>
            <div className="modal-eyebrow flex items-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-amber-300/85">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Shadow Elements Dojo Scroll</span>
            </div>
            <h2
              id="movelist-modal-title" className="mt-0.5 font-display text-modal-heading font-extrabold tracking-wider uppercase text-amber-50"
            >
              Movelist &amp; Combos Guide
            </h2>
          </div>

          <button
            type="button" onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-amber-100/80 bg-black/50 border border-amber-100/20 rounded-lg hover:text-amber-50 hover:bg-white/10 transition-colors cursor-pointer shrink-0" aria-label="Close movelist"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Locked Two-Pane Body (no outer scroll; Pane B scrolls independently) */}
        <div className="settings-tab-body-movelist flex-1 min-h-0 flex flex-col overflow-hidden p-3 sm:p-5">
          <MovelistContent
            mode={mode}
            p1Style={p1Style}
            p2Style={p2Style}
            initialTab={initialTab}
            keybinds={keybinds}
            touchUiMode={touchUiMode}
            onSplitViewChange={setSplitView}
          />
        </div>
      </div>
    </div>
  );
}
