import {useEffect, useMemo, useRef, useState} from 'react';
import {
  BookOpen,
  Columns2,
  Flame,
  Footprints,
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
import {syncCanvasDpr} from '../game/canvas';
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
import {renderMovePreview} from '../game/renderer';
import {ElementStyle, MatchMode, PlayableElementStyle} from '../game/types';

interface MovelistModalProps {
  mode?: MatchMode;
  p1Style?: ElementStyle;
  p2Style?: ElementStyle;
  initialTab?: MovelistTabId;
  keybinds?: KeybindConfig;
  onClose: () => void;
}

const PREVIEW_WIDTH = 380;
const PREVIEW_HEIGHT = 250;

const FIGHTER_MOVE_IDS = new Set<MovePreviewId>([
  'light',
  'dir_lights',
  'combo3',
  'heavy',
  'dir_heavies',
  'throw',
  'skill',
  'surge',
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
      <span className="w-12 text-[11px] font-semibold uppercase tracking-wider text-amber-100/70">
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
      <span className="font-mono-tabular text-[11px] font-bold text-amber-100/85 w-7 text-right">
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
}: {
  move: MoveEntrySpec;
  selected: boolean;
  onSelect: () => void;
  accent?: (typeof TAB_ACCENTS)[PlayableElementStyle];
  auraColor?: string;
  keycapTone?: 'amber' | 'cyan';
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
      className={`w-full min-h-[44px] text-left rounded-xl border px-3.5 py-3 transition-all cursor-pointer ${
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
          <div className="flex items-center gap-2">
            {auraColor && (
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{backgroundColor: auraColor}}
                aria-hidden="true"
              />
            )}
            <span className="font-display text-sm sm:text-[15px] font-bold tracking-wide text-amber-50">
              {move.name}
            </span>
            {isSignature && (
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                · Signature
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-amber-200/70">
            {move.category} · {move.timingLabel}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {move.keys.map((keycap) => (
            <kbd
              key={keycap}
              className={`px-2 py-0.5 text-[11px] font-mono-tabular font-semibold bg-black/75 border rounded whitespace-nowrap ${kbdClass}`}
            >
              {keycap}
            </kbd>
          ))}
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

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-mono-tabular font-semibold text-amber-300/90">
          {move.damageLabel}
        </span>
        <span className="inline-flex items-center gap-1.5 text-amber-100/60">
          <span>{move.touchHint}</span>
          <span
            className={`inline-flex items-center gap-1 font-semibold ${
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
}: PlayerMovelistPaneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const frame = (now: number) => {
      syncCanvasDpr(canvas, ctx, PREVIEW_WIDTH, PREVIEW_HEIGHT, 2);
      const elapsed = (now - start) / 1000;
      renderMovePreview(
        ctx,
        previewStyle,
        selectedMoveId,
        elapsed,
        PREVIEW_WIDTH,
        PREVIEW_HEIGHT,
      );
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [previewStyle, selectedMoveId]);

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

  return (
    <div
      className={
        compactSplit
          ? 'flex flex-col gap-3 rounded-xl border border-amber-100/12 bg-black/30 p-3.5'
          : 'flex flex-col gap-4'
      }
    >
      {/* Split Header + Keybind Context */}
      {compactSplit && (
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-amber-100/10">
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

      {/* Fighter & Universal Tabs (Horizontally scrollable on narrow screens) */}
      <div
        className="flex items-center gap-1.5 dojo-scroll-x pb-1.5"
        role="tablist"
        aria-label={`${playerLabel} Fighter Movelist Tabs`}
      >
        {PLAYABLE_STYLES.map((style) => {
          const spec = FIGHTER_SPECS[style];
          const selected = activeTab === style;
          const accent = TAB_ACCENTS[style];
          return (
            <button
              key={style}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => handleTabClick(style)}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-left transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2 ${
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
                  <div className="text-[10px] opacity-75">
                    {spec.title.replace(' Style', '')} · {spec.weaponName}
                  </div>
                )}
              </div>
            </button>
          );
        })}

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'universal'}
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
              <div className="text-[10px] opacity-75">
                Defense · Disarms · Enchantments
              </div>
            )}
          </div>
        </button>
      </div>

      {/* Main Content Layout: 2 columns in focused mode, stacked in Side-by-Side split mode */}
      <div
        className={
          compactSplit
            ? 'flex flex-col gap-3'
            : 'grid grid-cols-1 lg:grid-cols-[0.95fr_1.25fr] gap-4 sm:gap-5 items-start'
        }
      >
        {/* Fighter Header / Stats + Live Canvas Preview */}
        <div
          className={
            compactSplit
              ? 'flex flex-col gap-2.5'
              : 'flex flex-col gap-3 lg:sticky lg:top-0'
          }
        >
          {activeFighterSpec && activeFighterProfile ? (
            <div className="bg-black/45 border border-amber-100/14 rounded-xl p-3.5 sm:p-4">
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
              <div className="mt-2.5 pt-2 border-t border-amber-100/10 space-y-1.5">
                <StatBar
                  label="Speed"
                  value={activeFighterProfile.stats.speed}
                  fillClass={TAB_ACCENTS[activeFighterProfile.style].barFill}
                />
                <StatBar
                  label="Reach"
                  value={activeFighterProfile.stats.reach}
                  fillClass={TAB_ACCENTS[activeFighterProfile.style].barFill}
                />
                <StatBar
                  label="Power"
                  value={activeFighterProfile.stats.power}
                  fillClass={TAB_ACCENTS[activeFighterProfile.style].barFill}
                />
              </div>
            </div>
          ) : (
            <div className="bg-black/45 border border-amber-100/14 rounded-xl p-3.5">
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
                    type="button"
                    onClick={() => onSelectPreviewStyle(style)}
                    className={`min-h-[34px] px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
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

          {/* Live HTML5 Canvas Move Preview */}
          <div className="bg-black/55 border border-amber-200/20 rounded-xl p-2.5">
            <canvas
              ref={canvasRef}
              width={PREVIEW_WIDTH}
              height={PREVIEW_HEIGHT}
              className={`w-full block rounded-lg bg-[#09070a] ${
                compactSplit ? 'aspect-[38/21]' : 'aspect-[38/25]'
              }`}
            />
            <div className="mt-2 px-1 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-modal-row font-bold text-amber-50 truncate">
                  {activeMoveSpec.name}
                </div>
                <div className="text-xs text-amber-200/72">
                  {activeMoveSpec.damageLabel}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {activeMoveSpec.keys.map((k) => (
                  <kbd
                    key={k}
                    className={`px-2 py-0.5 text-modal-keycap font-mono-tabular font-semibold bg-black/75 border rounded whitespace-nowrap ${
                      keycapTone === 'cyan'
                        ? 'text-cyan-200 border-cyan-300/30'
                        : 'text-amber-200 border-amber-200/25'
                    }`}
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Move Cards */}
        <div className="flex flex-col gap-3">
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
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* Directional Kicks */}
              <section className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-200/85">
                  <Footprints className="w-3.5 h-3.5 text-amber-300" />
                  <span>Directional Kicks ({kickKeyLabel})</span>
                </div>
                {kickMoves.map((move) => (
                  <MoveCard
                    key={move.id}
                    move={move}
                    selected={selectedMoveId === move.id}
                    onSelect={() => onSelectMoveId(move.id)}
                    keycapTone={keycapTone}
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
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{backgroundColor: perk.accent}}
                            aria-hidden="true"
                          />
                          <span className="font-display text-sm font-bold text-amber-50 truncate">
                            {perk.name}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono-tabular uppercase font-semibold px-1.5 py-0.5 rounded bg-black/60 border border-amber-100/15 text-amber-200/80 shrink-0">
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
  showInlineSwitcher?: boolean;
  onSplitViewChange?: (split: boolean) => void;
}

export function MovelistContent({
  mode = 'versus',
  p1Style,
  p2Style,
  initialTab = 'fire',
  keybinds = DEFAULT_KEYBINDS,
  showInlineSwitcher = true,
  onSplitViewChange,
}: MovelistContentProps) {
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
    setSplitView((prev) => {
      const next = !prev;
      onSplitViewChange?.(next);
      return next;
    });
  };

  const p1Keybinds = isLocalPvP ? keybinds.p1 : keybinds.single;
  const p2Keybinds = keybinds.p2;

  const p1KeybindLabel = isLocalPvP
    ? 'Player 1 Custom Keys'
    : '1P Active Keybinds';
  const p2KeybindLabel = isLocalPvP
    ? 'Player 2 Custom Keys'
    : '2P Profile Keybinds';

  const isSplitActive = isLocalPvP && splitView;

  return (
    <div className="space-y-4">
      {showInlineSwitcher && (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-xs text-amber-100/65">
            Synced live to active custom keybinds. Click any technique to preview its animation.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {!isSplitActive && (
              <div
                className="inline-flex items-center gap-1 p-1 rounded-lg bg-black/60 border border-amber-100/15"
                role="tablist"
                aria-label="Player Movelist View"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePlayer === 'p1'}
                  onClick={() => setActivePlayer('p1')}
                  className={`min-h-[36px] px-3.5 py-1.5 text-xs font-bold tracking-wider uppercase rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    activePlayer === 'p1'
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-[#0b0709] shadow-sm'
                      : 'text-amber-100/70 hover:text-amber-50'
                  }`}
                >
                  Player 1
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activePlayer === 'p2'}
                  onClick={() => setActivePlayer('p2')}
                  className={`min-h-[36px] px-3.5 py-1.5 text-xs font-bold tracking-wider uppercase rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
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
                type="button"
                onClick={toggleSplitView}
                className={`hidden lg:inline-flex min-h-[40px] items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <PlayerMovelistPane
            playerLabel={`Player 1 · ${FIGHTER_SPECS[p1PreviewStyle].name}`}
            keybindLabel={p1KeybindLabel}
            keycapTone="amber"
            activeTab={p1Tab}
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
            keycapTone="cyan"
            activeTab={p2Tab}
            onSelectTab={setP2Tab}
            previewStyle={p2PreviewStyle}
            onSelectPreviewStyle={setP2PreviewStyle}
            selectedMoveId={p2MoveId}
            onSelectMoveId={setP2MoveId}
            keybinds={p2Keybinds}
            compactSplit
          />
        </div>
      ) : activePlayer === 'p1' ? (
        <PlayerMovelistPane
          playerLabel="Player 1"
          keybindLabel={p1KeybindLabel}
          keycapTone="amber"
          activeTab={p1Tab}
          onSelectTab={setP1Tab}
          previewStyle={p1PreviewStyle}
          onSelectPreviewStyle={setP1PreviewStyle}
          selectedMoveId={p1MoveId}
          onSelectMoveId={setP1MoveId}
          keybinds={p1Keybinds}
        />
      ) : (
        <PlayerMovelistPane
          playerLabel="Player 2"
          keybindLabel={p2KeybindLabel}
          keycapTone="cyan"
          activeTab={p2Tab}
          onSelectTab={setP2Tab}
          previewStyle={p2PreviewStyle}
          onSelectPreviewStyle={setP2PreviewStyle}
          selectedMoveId={p2MoveId}
          onSelectMoveId={setP2MoveId}
          keybinds={p2Keybinds}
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
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="movelist-modal-title"
      onClick={onClose}
    >
      <div
        className={`relative w-full ${
          isSplitActive ? 'max-w-[1320px]' : 'max-w-5xl'
        } modal-dvh flex flex-col bg-[#120b0f]/97 border border-amber-200/25 rounded-2xl shadow-2xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-amber-400 via-orange-500 to-fuchsia-500" />

        {/* Header */}
        <div className="modal-header-compact px-4 sm:px-6 pt-4 sm:pt-5 pb-3 border-b border-amber-100/12 flex items-start justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-amber-300/85">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Shadow Elements Dojo Scroll</span>
            </div>
            <h2
              id="movelist-modal-title"
              className="mt-0.5 font-display text-modal-heading font-extrabold tracking-wider uppercase text-amber-50"
            >
              Movelist &amp; Combos Guide
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-amber-100/80 bg-black/50 border border-amber-100/20 rounded-lg hover:text-amber-50 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Close movelist"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 dojo-scroll-y p-4 sm:p-6 pb-8">
          <MovelistContent
            mode={mode}
            p1Style={p1Style}
            p2Style={p2Style}
            initialTab={initialTab}
            keybinds={keybinds}
            onSplitViewChange={setSplitView}
          />
        </div>
      </div>
    </div>
  );
}
