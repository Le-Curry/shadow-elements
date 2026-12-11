import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Move,
  RotateCcw,
  X,
} from 'lucide-react';
import {sound} from '../game/sound';
import {
  cloneTouchLayout,
  computeTouchMetrics,
  countCustomTouchOverrides,
  createDefaultTouchLayout,
  CUSTOMIZABLE_TOUCH_CONTROL_IDS,
  type CustomizableTouchControlId,
  DEFAULT_TOUCH_CONTROL_ICONS,
  resolveAllControlPositions,
  resolveSafeBoundsForControl,
  TOUCH_CONTROL_META,
  TOUCH_ICON_CHOICES,
  TOUCH_OPACITY_MAX,
  TOUCH_OPACITY_MIN,
  TOUCH_SCALE_MAX,
  TOUCH_SCALE_MIN,
  type TouchActionButtonId,
  type TouchButtonIconId,
  type TouchLayoutConfig,
  type TouchViewportMetrics,
  useIsMobileOrTabletViewport,
} from '../game/touchLayout';
import {TouchButtonIcon} from './TouchControlIcons';

interface TouchControlCustomizerProps {
  initialLayout: TouchLayoutConfig;
  onSave: (next: TouchLayoutConfig) => void;
  onCancel: () => void;
}

const INSPECTOR_TOP_CLEARANCE = 56;

function getButtonTintColor(id: TouchActionButtonId): string {
  switch (id) {
    case 'skill1':
      return '#38bdf8';
    case 'skill2':
      return '#fb923c';
    case 'skill3':
      return '#e879f9';
    case 'dodge':
      return '#2dd4bf';
    case 'surge':
      return '#fbbf24';
    case 'light':
      return '#fcd34d';
    case 'heavy':
      return '#fb923c';
    case 'kick':
      return '#fb7185';
    case 'grapple':
      return '#e879f9';
  }
}

export function TouchControlCustomizer({
  initialLayout,
  onSave,
  onCancel,
}: TouchControlCustomizerProps) {
  const isMobileOrTablet = useIsMobileOrTabletViewport();
  const [draft, setDraft] = useState<TouchLayoutConfig>(() =>
    cloneTouchLayout(initialLayout),
  );
  const [selectedId, setSelectedId] =
    useState<CustomizableTouchControlId>('light');
  const [applyScaleToAll, setApplyScaleToAll] = useState(false);
  const [applyOpacityToAll, setApplyOpacityToAll] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [draggingId, setDraggingId] =
    useState<CustomizableTouchControlId | null>(null);
  const [metrics, setMetrics] = useState<TouchViewportMetrics>(() =>
    computeTouchMetrics(),
  );

  const dragStateRef = useRef<{
    id: CustomizableTouchControlId;
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  useEffect(() => {
    const update = () => setMetrics(computeTouchMetrics());
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onCancel]);

  const resolvedPositions = useMemo(
    () =>
      resolveAllControlPositions(
        draft,
        metrics,
        undefined,
        INSPECTOR_TOP_CLEARANCE,
      ),
    [draft, metrics],
  );

  // Strictly hidden on Desktop (min-width: 1025px)
  if (!isMobileOrTablet) {
    return null;
  }

  const selectedMeta = TOUCH_CONTROL_META[selectedId];
  const selectedItem = draft.controls[selectedId];
  const selectedScalePct = Math.round(selectedItem.scale * 100);
  const selectedOpacityPct = Math.round(selectedItem.opacity * 100);
  const customCount = countCustomTouchOverrides(draft);

  const handleScaleChange = (pct: number) => {
    const nextScale = Math.round(
      Math.max(TOUCH_SCALE_MIN, Math.min(TOUCH_SCALE_MAX, pct / 100)) * 100,
    ) / 100;
    setDraft((prev) => {
      const next = cloneTouchLayout(prev);
      if (applyScaleToAll) {
        next.scale = nextScale;
        for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
          next.controls[CUSTOMIZABLE_TOUCH_CONTROL_IDS[i]].scale = nextScale;
        }
      } else {
        next.controls[selectedId].scale = nextScale;
      }
      return next;
    });
  };

  const handleToggleApplyScaleToAll = () => {
    sound.unlock();
    const nextFlag = !applyScaleToAll;
    setApplyScaleToAll(nextFlag);
    if (nextFlag) {
      const targetScale = selectedItem.scale;
      setDraft((prev) => {
        const next = cloneTouchLayout(prev);
        next.scale = targetScale;
        for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
          next.controls[CUSTOMIZABLE_TOUCH_CONTROL_IDS[i]].scale = targetScale;
        }
        return next;
      });
    }
  };

  const handleOpacityChange = (pct: number) => {
    const nextOpacity = Math.round(
      Math.max(TOUCH_OPACITY_MIN, Math.min(TOUCH_OPACITY_MAX, pct / 100)) * 100,
    ) / 100;
    setDraft((prev) => {
      const next = cloneTouchLayout(prev);
      if (applyOpacityToAll) {
        next.opacity = nextOpacity;
        for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
          next.controls[CUSTOMIZABLE_TOUCH_CONTROL_IDS[i]].opacity = nextOpacity;
        }
      } else {
        next.controls[selectedId].opacity = nextOpacity;
      }
      return next;
    });
  };

  const handleToggleApplyOpacityToAll = () => {
    sound.unlock();
    const nextFlag = !applyOpacityToAll;
    setApplyOpacityToAll(nextFlag);
    if (nextFlag) {
      const targetOpacity = selectedItem.opacity;
      setDraft((prev) => {
        const next = cloneTouchLayout(prev);
        next.opacity = targetOpacity;
        for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
          next.controls[CUSTOMIZABLE_TOUCH_CONTROL_IDS[i]].opacity = targetOpacity;
        }
        return next;
      });
    }
  };

  const handleSelectIcon = (icon: TouchButtonIconId) => {
    if (selectedId === 'joystick') return;
    sound.unlock();
    setDraft((prev) => {
      const next = cloneTouchLayout(prev);
      next.controls[selectedId].icon = icon;
      return next;
    });
  };

  const handleResetSinglePosition = () => {
    sound.unlock();
    setDraft((prev) => {
      const next = cloneTouchLayout(prev);
      next.controls[selectedId].xPct = null;
      next.controls[selectedId].yPct = null;
      return next;
    });
  };

  const handleResetAllDefaults = () => {
    sound.unlock();
    setApplyScaleToAll(false);
    setApplyOpacityToAll(false);
    setDraft(createDefaultTouchLayout());
  };

  const handleControlPointerDown =
    (id: CustomizableTouchControlId) =>
    (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      sound.unlock();
      setSelectedId(id);
      const pos = resolvedPositions[id];
      dragStateRef.current = {
        id,
        pointerId: e.pointerId,
        offsetX: e.clientX - pos.cx,
        offsetY: e.clientY - pos.cy,
      };
      setDraggingId(id);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on older webviews
      }
    };

  const handleControlPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    const curPos = resolvedPositions[drag.id];
    const bounds = resolveSafeBoundsForControl(
      curPos.scaledSize,
      metrics.vw,
      metrics.vh,
      undefined,
      INSPECTOR_TOP_CLEARANCE,
    );
    const nextCx = Math.max(
      bounds.minX,
      Math.min(bounds.maxX, e.clientX - drag.offsetX),
    );
    const nextCy = Math.max(
      bounds.minY,
      Math.min(bounds.maxY, e.clientY - drag.offsetY),
    );
    const nextXPct = Math.round((nextCx / Math.max(1, metrics.vw)) * 10000) / 10000;
    const nextYPct = Math.round((nextCy / Math.max(1, metrics.vh)) * 10000) / 10000;

    setDraft((prev) => {
      const next = cloneTouchLayout(prev);
      next.controls[drag.id].xPct = nextXPct;
      next.controls[drag.id].yPct = nextYPct;
      return next;
    });
  };

  const handleControlPointerEnd = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    setDraggingId(null);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Customize Touch Controls"
      className="mobile-tablet-only fixed inset-0 z-[80] overflow-hidden select-none touch-none bg-[#08090e]/90"
    >
      {/* Subtle Dimmed Arena Preview Backdrop (Zero blur/backdrop-filter for locked 120+ FPS) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(20,28,38,0.65) 0%, rgba(48,34,20,0.42) 58%, rgba(28,18,10,0.58) 78%, rgba(7,5,6,0.92) 79%, rgba(5,4,5,0.96) 100%)',
          }}
        />
        {/* Arena horizon & grid safe-margin guide lines */}
        <div className="absolute inset-x-0 top-[78%] h-px bg-amber-300/20" />
        <div className="absolute inset-3 border border-dashed border-amber-200/12 rounded-xl" />
      </div>

      {/* Top Toolbar: Title, Reset Default, Cancel, Save Layout */}
      <header className="relative z-30 h-12 sm:h-14 px-2.5 sm:px-4 bg-[#100a0e]/96 border-b border-amber-200/22 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          <Move className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-amber-50 truncate">
              Customize Controls
            </h2>
            <p className="hidden sm:block text-[10px] text-amber-100/60 truncate">
              Tap to select · Drag anywhere to position · {customCount > 0 ? `${customCount} modified` : 'Default layout'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetAllDefaults}
            className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-amber-200/22 bg-white/5 text-[11px] font-bold uppercase tracking-wider text-amber-100/85 hover:bg-white/10 hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Reset Default</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.unlock();
              onCancel();
            }}
            className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-white/15 bg-black/55 text-[11px] font-bold uppercase tracking-wider text-amber-100/80 hover:text-white hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>Cancel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.unlock();
              onSave(cloneTouchLayout(draft));
            }}
            className="min-h-[38px] px-3 sm:px-4 py-1.5 rounded-lg bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-[#0b0709] text-[11px] font-extrabold uppercase tracking-wider hover:brightness-110 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm"
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>Save Layout</span>
          </button>
        </div>
      </header>

      {/* Upper-Center Inspector Panel (leaves bottom-left & bottom-right thumb zones open) */}
      <aside
        aria-label="Selected control properties"
        className={`relative z-20 mx-auto mt-2 w-[min(95vw,520px)] rounded-xl border border-amber-200/24 bg-[#120b10]/96 px-3 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.72)] transition-opacity duration-100 ${
          draggingId !== null ? 'pointer-events-none opacity-20' : 'opacity-100'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
              style={{backgroundColor: selectedMeta.ringColor}}
            />
            <span className="font-display text-xs font-extrabold uppercase tracking-wider text-amber-100 truncate">
              {selectedMeta.label}
            </span>
            <span className="text-[10px] font-mono-tabular text-amber-200/65 whitespace-nowrap">
              {selectedScalePct}% · {selectedOpacityPct}%
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {selectedItem.xPct !== null && (
              <button
                type="button"
                onClick={handleResetSinglePosition}
                className="min-h-[28px] px-2 py-0.5 rounded border border-amber-200/25 bg-white/5 text-[10px] font-bold uppercase tracking-wider text-amber-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                Center Default
              </button>
            )}
            <button
              type="button"
              onClick={() => setInspectorCollapsed((v) => !v)}
              aria-label={
                inspectorCollapsed
                  ? 'Expand control inspector'
                  : 'Collapse control inspector'
              }
              className="min-w-[30px] min-h-[28px] rounded border border-amber-100/15 bg-white/5 text-amber-100/80 hover:text-white flex items-center justify-center cursor-pointer"
            >
              {inspectorCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {!inspectorCollapsed && (
          <div className="mt-2 space-y-2">
            {/* Size & Opacity Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* 1. Button & Joystick Size Slider (65% - 150%) */}
              <div className="rounded-lg bg-black/45 border border-amber-100/12 px-2.5 py-1.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-100/85 whitespace-nowrap">
                    Size{' '}
                    <span className="font-mono-tabular text-amber-300">
                      {selectedScalePct}%
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-pressed={applyScaleToAll}
                    onClick={handleToggleApplyScaleToAll}
                    className={`min-h-[24px] px-2 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                      applyScaleToAll
                        ? 'border-amber-300 bg-amber-400 text-[#0b0709]'
                        : 'border-amber-200/25 bg-white/5 text-amber-100/75 hover:text-white'
                    }`}
                  >
                    Apply to All
                  </button>
                </div>
                <input
                  type="range"
                  aria-label="Control size percentage"
                  min={Math.round(TOUCH_SCALE_MIN * 100)}
                  max={Math.round(TOUCH_SCALE_MAX * 100)}
                  step={1}
                  value={selectedScalePct}
                  onChange={(e) => handleScaleChange(Number(e.target.value))}
                  className="w-full h-5 accent-amber-400 cursor-pointer touch-pan-x"
                />
              </div>

              {/* 2. Opacity Slider (20% - 100%) */}
              <div className="rounded-lg bg-black/45 border border-amber-100/12 px-2.5 py-1.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-100/85 whitespace-nowrap">
                    Opacity{' '}
                    <span className="font-mono-tabular text-amber-300">
                      {selectedOpacityPct}%
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-pressed={applyOpacityToAll}
                    onClick={handleToggleApplyOpacityToAll}
                    className={`min-h-[24px] px-2 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                      applyOpacityToAll
                        ? 'border-amber-300 bg-amber-400 text-[#0b0709]'
                        : 'border-amber-200/25 bg-white/5 text-amber-100/75 hover:text-white'
                    }`}
                  >
                    Apply to All
                  </button>
                </div>
                <input
                  type="range"
                  aria-label="Control opacity percentage"
                  min={Math.round(TOUCH_OPACITY_MIN * 100)}
                  max={Math.round(TOUCH_OPACITY_MAX * 100)}
                  step={1}
                  value={selectedOpacityPct}
                  onChange={(e) => handleOpacityChange(Number(e.target.value))}
                  className="w-full h-5 accent-amber-400 cursor-pointer touch-pan-x"
                />
              </div>
            </div>

            {/* 3. Custom Button Icon Picker (10 SVG choices) */}
            {selectedId !== 'joystick' ? (
              <div className="rounded-lg bg-black/45 border border-amber-100/12 px-2.5 py-1.5 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-amber-100/85">Button Icon</span>
                  <span className="text-amber-200/75">
                    {TOUCH_ICON_CHOICES.find((c) => c.id === selectedItem.icon)
                      ?.label ?? 'Custom'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 touch-pan-x">
                  {TOUCH_ICON_CHOICES.map((choice) => {
                    const active = selectedItem.icon === choice.id;
                    const tintColor = getButtonTintColor(selectedId);
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        onClick={() => handleSelectIcon(choice.id)}
                        aria-label={`${choice.label} icon`}
                        title={choice.label}
                        className={`min-w-[40px] h-[38px] px-1.5 rounded-lg border flex flex-col items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'border-amber-300 bg-amber-400/20 ring-1 ring-amber-300/60'
                            : 'border-amber-100/15 bg-[#0e151a]/85 hover:border-amber-200/45'
                        }`}
                        style={{color: tintColor}}
                      >
                        {choice.id === 'label' ? (
                          <span className="font-display text-[9px] font-extrabold tracking-wider uppercase leading-none">
                            TEXT
                          </span>
                        ) : (
                          <TouchButtonIcon
                            icon={choice.id}
                            className="w-5 h-5"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-lg bg-black/40 border border-amber-100/10 px-2.5 py-1.5 text-[10.5px] text-amber-100/70">
                Drag the Left Virtual Joystick anywhere on the left thumb zone. Select any action button to customize its icon.
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Interactive Draggable HUD Layer (Exact 10 Touch Controls from Screenshot) */}
      <div className="pointer-events-none absolute inset-0 z-10">
        {CUSTOMIZABLE_TOUCH_CONTROL_IDS.map((id) => {
          const pos = resolvedPositions[id];
          const isSelected = selectedId === id;
          const isDragging = draggingId === id;

          if (id === 'joystick') {
            return (
              <div
                key={id}
                role="button"
                tabIndex={0}
                aria-label="Select and drag Left Virtual Joystick"
                onClick={() => setSelectedId(id)}
                onPointerDown={handleControlPointerDown(id)}
                onPointerMove={handleControlPointerMove}
                onPointerUp={handleControlPointerEnd}
                onPointerCancel={handleControlPointerEnd}
                style={{
                  left: pos.cx,
                  top: pos.cy,
                  width: pos.baseSize,
                  height: pos.baseSize,
                  opacity: pos.opacity,
                  transform: `translate3d(-50%, -50%, 0) scale(${pos.scale})`,
                }}
                className={`pointer-events-auto absolute rounded-full bg-[#0e1d24]/60 border-2 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                  isSelected
                    ? 'border-amber-300 ring-2 ring-amber-300/75 shadow-[0_0_0_4px_rgba(251,191,36,0.28)]'
                    : 'border-[#05080a]/85 shadow-[0_6px_22px_rgba(0,0,0,0.48)]'
                } ${isDragging ? 'z-30' : 'z-10'}`}
              >
                <span className="pointer-events-none absolute inset-1.5 rounded-full border border-white/12" />
                <span
                  className="pointer-events-none absolute rounded-full bg-[#060c10]/55"
                  style={{width: metrics.nub * 0.88, height: metrics.nub * 0.88}}
                />
                <ChevronUp className="pointer-events-none absolute top-1.5 w-4 h-4 text-[#05090c]/85" strokeWidth={3} />
                <ChevronDown className="pointer-events-none absolute bottom-1.5 w-4 h-4 text-[#05090c]/85" strokeWidth={3} />
                <ChevronLeft className="pointer-events-none absolute left-1.5 w-4 h-4 text-[#05090c]/85" strokeWidth={3} />
                <ChevronRight className="pointer-events-none absolute right-1.5 w-4 h-4 text-[#05090c]/85" strokeWidth={3} />
                <div
                  className="pointer-events-none rounded-full border-2 border-[#271005]/90 flex items-center justify-center"
                  style={{
                    width: metrics.nub,
                    height: metrics.nub,
                    background:
                      'radial-gradient(circle at 38% 32%, #f59e0b 0%, #c26a1d 38%, #7c3a12 74%, #2d1205 100%)',
                  }}
                >
                  <span className="w-[62%] h-[62%] rounded-full border border-amber-100/25" />
                </div>
                <span className="pointer-events-none absolute -bottom-4 left-1/2 -translate-x-1/2 text-[9px] font-medium tracking-wide text-amber-100/75 whitespace-nowrap">
                  Auto-Guard · 2× Dash
                </span>
              </div>
            );
          }

          const actionId = id as TouchActionButtonId;
          const meta = TOUCH_CONTROL_META[actionId];
          const ringStroke =
            actionId === 'skill1'
              ? '#38bdf8'
              : actionId === 'skill2'
                ? '#fb923c'
                : actionId === 'skill3'
                  ? '#f472b6'
                  : actionId === 'dodge'
                    ? '#34d399'
                    : actionId === 'surge'
                      ? '#fbbf24'
                      : null;
          const hasCustomIcon =
            pos.icon !== DEFAULT_TOUCH_CONTROL_ICONS[actionId];
          const inheritColor = meta.inheritRingColor || hasCustomIcon;
          const iconColorClass = inheritColor ? '' : 'text-[#060b0e]/90';
          const isSkillBtn =
            actionId === 'skill1' ||
            actionId === 'skill2' ||
            actionId === 'skill3';

          return (
            <button
              key={id}
              type="button"
              aria-label={`Select and drag ${meta.label}`}
              onClick={() => setSelectedId(id)}
              onPointerDown={handleControlPointerDown(id)}
              onPointerMove={handleControlPointerMove}
              onPointerUp={handleControlPointerEnd}
              onPointerCancel={handleControlPointerEnd}
              style={{
                left: pos.cx,
                top: pos.cy,
                width: pos.baseSize,
                height: pos.baseSize,
                opacity: pos.opacity,
                transform: `translate3d(-50%, -50%, 0) scale(${pos.scale})`,
              }}
              className={`pointer-events-auto absolute overflow-hidden rounded-full border-2 flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                isSelected
                  ? 'border-amber-300 bg-[#142a32]/82 ring-2 ring-amber-300/80 shadow-[0_0_0_4px_rgba(251,191,36,0.28)]'
                  : 'border-[#05080a]/85 bg-[#12262e]/62 shadow-[0_4px_14px_rgba(0,0,0,0.48)]'
              } ${isDragging ? 'z-30' : 'z-10'}`}
            >
              {ringStroke ? (
                <svg
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
                >
                  <circle
                    cx="24"
                    cy="24"
                    r="21"
                    fill="none"
                    stroke={ringStroke}
                    strokeWidth="2.8"
                    strokeOpacity={0.94}
                  />
                </svg>
              ) : (
                <span className="pointer-events-none absolute inset-1 rounded-full border border-white/14" />
              )}

              {pos.icon !== 'label' && (
                <span
                  className={`relative flex items-center justify-center pointer-events-none ${
                    isSkillBtn ? 'w-[42%] h-[42%]' : 'w-[48%] h-[48%]'
                  } ${iconColorClass}`}
                  style={
                    inheritColor
                      ? {color: getButtonTintColor(actionId)}
                      : undefined
                  }
                >
                  <TouchButtonIcon icon={pos.icon} className="w-full h-full" />
                </span>
              )}

              <span
                className={`relative pointer-events-none font-display font-extrabold tracking-wider uppercase leading-none whitespace-nowrap ${
                  pos.icon === 'label'
                    ? isSkillBtn
                      ? 'text-[10.5px]'
                      : 'text-[9.5px]'
                    : 'text-[7.5px] mt-0.5'
                } ${
                  isSkillBtn
                    ? actionId === 'skill1'
                      ? 'text-sky-100'
                      : actionId === 'skill2'
                        ? 'text-amber-100'
                        : 'text-pink-100'
                    : actionId === 'dodge'
                      ? 'text-emerald-100'
                      : 'text-amber-50/92'
                }`}
              >
                {meta.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
