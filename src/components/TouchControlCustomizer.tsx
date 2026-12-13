import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Crosshair,
  FlipHorizontal2,
  Grid3x3,
  Move,
  RotateCcw,
  Wind,
  X,
} from 'lucide-react';
import {useTouchInputStyle} from '../game/qolSettings';
import {sound} from '../game/sound';
import {
  clampTouchLayout,
  cloneTouchLayout,
  computeTouchMetrics,
  createDefaultLayoutForSlot,
  CUSTOMIZABLE_TOUCH_CONTROL_IDS,
  type CustomizableTouchControlId,
  DEFAULT_TOUCH_CONTROL_ICONS,
  exportTouchLayoutCode,
  importTouchLayoutCode,
  loadTouchLayoutSlotsStore,
  mirrorTouchLayout,
  readSafeViewportInsets,
  resolveAllControlPositions,
  resolveSafeBoundsForControl,
  type SafeViewportInsets,
  saveTouchLayoutSlotsStore,
  TOUCH_CONTROL_META,
  TOUCH_ICON_CHOICES,
  TOUCH_JOYSTICK_DEADZONE_DEFAULT,
  TOUCH_JOYSTICK_DEADZONE_MAX,
  TOUCH_JOYSTICK_DEADZONE_MIN,
  TOUCH_LAYOUT_SLOT_META,
  TOUCH_OPACITY_MAX,
  TOUCH_OPACITY_MIN,
  TOUCH_SCALE_MAX,
  TOUCH_SCALE_MIN,
  type TouchActionButtonId,
  type TouchButtonIconId,
  type TouchJoystickMode,
  type TouchLayoutConfig,
  type TouchLayoutSlotId,
  type TouchViewportMetrics,
  useIsMobileOrTabletViewport,
} from '../game/touchLayout';
import {TouchButtonIcon} from './TouchControlIcons';

interface TouchControlCustomizerProps {
  initialLayout: TouchLayoutConfig;
  onSave: (next: TouchLayoutConfig) => void;
  onCancel: () => void;
}

const INSPECTOR_TOP_CLEARANCE = 88;

function countDiffsFromLayout(
  current: TouchLayoutConfig,
  baseline: TouchLayoutConfig,
): number {
  let diffs = current.spacing !== baseline.spacing ? 1 : 0;
  if (
    Math.abs((current.joystickDeadzone ?? TOUCH_JOYSTICK_DEADZONE_DEFAULT) - (baseline.joystickDeadzone ?? TOUCH_JOYSTICK_DEADZONE_DEFAULT)) >
    0.005
  ) {
    diffs++;
  }
  if ((current.joystickMode ?? 'fixed') !== (baseline.joystickMode ?? 'fixed')) {
    diffs++;
  }
  if (Boolean(current.showDashButton) !== Boolean(baseline.showDashButton)) {
    diffs++;
  }
  for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
    const id = CUSTOMIZABLE_TOUCH_CONTROL_IDS[i];
    if (
      id === 'dash' &&
      !current.showDashButton &&
      !baseline.showDashButton
    ) {
      continue;
    }
    const a = current.controls[id];
    const b = baseline.controls[id];
    const xDiff =
      (a.xPct === null) !== (b.xPct === null) ||
      (a.xPct !== null && b.xPct !== null && Math.abs(a.xPct - b.xPct) > 0.002);
    const yDiff =
      (a.yPct === null) !== (b.yPct === null) ||
      (a.yPct !== null && b.yPct !== null && Math.abs(a.yPct - b.yPct) > 0.002);
    if (
      Math.abs(a.scale - b.scale) > 0.005 ||
      Math.abs(a.opacity - b.opacity) > 0.005 ||
      xDiff ||
      yDiff ||
      (id !== 'joystick' && a.icon !== b.icon)
    ) {
      diffs++;
    }
  }
  return diffs;
}

function getButtonTintColor(id: TouchActionButtonId): string {
  switch (id) {
    case 'dash':
      return '#38bdf8';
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
  const [touchInputStyle, setTouchInputStyle] = useTouchInputStyle();
  const initialStore = useMemo(() => {
    const store = loadTouchLayoutSlotsStore();
    const clampedInitial = clampTouchLayout(initialLayout);
    if (
      JSON.stringify(clampedInitial) !==
      JSON.stringify(store.slots[store.activeSlot])
    ) {
      store.slots[store.activeSlot] = cloneTouchLayout(clampedInitial);
    }
    return store;
  }, [initialLayout]);

  const [activeSlot, setActiveSlot] = useState<TouchLayoutSlotId>(
    () => initialStore.activeSlot,
  );
  const [slotLayouts, setSlotLayouts] = useState<
    Record<TouchLayoutSlotId, TouchLayoutConfig>
  >(() => ({
    slot1: cloneTouchLayout(initialStore.slots.slot1),
    slot2: cloneTouchLayout(initialStore.slots.slot2),
    slot3: cloneTouchLayout(initialStore.slots.slot3),
  }));
  const [draft, setDraft] = useState<TouchLayoutConfig>(() =>
    cloneTouchLayout(initialStore.slots[initialStore.activeSlot]),
  );
  const [selectedId, setSelectedId] =
    useState<CustomizableTouchControlId>('light');
  const [applyScaleToAll, setApplyScaleToAll] = useState(false);
  const [applyOpacityToAll, setApplyOpacityToAll] = useState(false);
  const [snapGridEnabled, setSnapGridEnabled] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [draggingId, setDraggingId] =
    useState<CustomizableTouchControlId | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [codeModal, setCodeModal] = useState<{
    mode: 'copy' | 'paste';
    value: string;
    error: string | null;
  } | null>(null);
  const [metrics, setMetrics] = useState<TouchViewportMetrics>(() =>
    computeTouchMetrics(),
  );
  const [safeInsets, setSafeInsets] = useState<SafeViewportInsets>(() =>
    readSafeViewportInsets(),
  );

  const feedbackTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    id: CustomizableTouchControlId;
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const showFeedback = (message: string) => {
    setFeedbackToast(message);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      feedbackTimerRef.current = null;
      setFeedbackToast(null);
    }, 1800);
  };

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let rafId: number | null = null;
    let timerId: number | null = null;
    const update = () => {
      setMetrics(computeTouchMetrics());
      setSafeInsets(readSafeViewportInsets());
    };
    const onOrientation = () => {
      update();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(update);
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(update, 120);
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', onOrientation);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', onOrientation);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (codeModal !== null) {
          setCodeModal(null);
          return;
        }
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [codeModal, onCancel]);

  const resolvedPositions = useMemo(
    () =>
      resolveAllControlPositions(
        draft,
        metrics,
        safeInsets,
        INSPECTOR_TOP_CLEARANCE,
      ),
    [draft, metrics, safeInsets],
  );

  // Strictly hidden on Desktop (fine pointer & short edge > 1024px)
  if (!isMobileOrTablet) {
    return null;
  }

  const selectedMeta = TOUCH_CONTROL_META[selectedId];
  const selectedItem = draft.controls[selectedId];
  const selectedScalePct = Math.round(selectedItem.scale * 100);
  const selectedOpacityPct = Math.round(selectedItem.opacity * 100);
  const slotBaseline = createDefaultLayoutForSlot(activeSlot);
  const customCount = countDiffsFromLayout(draft, slotBaseline);
  const activeSlotMeta =
    TOUCH_LAYOUT_SLOT_META.find((s) => s.id === activeSlot) ??
    TOUCH_LAYOUT_SLOT_META[0];
  const hasCustomPosition =
    selectedItem.xPct !== null || selectedItem.yPct !== null;
  const joystickDeadzonePct = Math.round(
    (draft.joystickDeadzone ?? TOUCH_JOYSTICK_DEADZONE_DEFAULT) * 100,
  );
  const joystickMode: TouchJoystickMode =
    draft.joystickMode === 'floating' ? 'floating' : 'fixed';

  const stopEvent = (e: {stopPropagation: () => void}) => {
    e.stopPropagation();
  };

  const handleJoystickDeadzoneChange = (pct: number) => {
    const nextDeadzone =
      Math.round(
        Math.max(
          TOUCH_JOYSTICK_DEADZONE_MIN,
          Math.min(TOUCH_JOYSTICK_DEADZONE_MAX, pct / 100),
        ) * 100,
      ) / 100;
    setDraft((prev) => {
      const next = cloneTouchLayout(prev);
      next.joystickDeadzone = nextDeadzone;
      return next;
    });
  };

  const handleSelectJoystickMode =
    (nextMode: TouchJoystickMode) => (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      sound.unlock();
      setDraft((prev) => {
        const next = cloneTouchLayout(prev);
        next.joystickMode = nextMode;
        return next;
      });
    };

  const handleMirrorLayout = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    sound.unlock();
    setDraft((prev) =>
      mirrorTouchLayout(prev, metrics, safeInsets, INSPECTOR_TOP_CLEARANCE),
    );
    showFeedback('Mirrored layout horizontally');
  };

  const handleToggleSnapGrid = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    sound.unlock();
    setSnapGridEnabled((prev) => {
      const next = !prev;
      showFeedback(next ? 'Snap Grid ON' : 'Snap Grid OFF');
      return next;
    });
  };

  const handleScaleChange = (pct: number) => {
    const nextScale =
      Math.round(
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

  const handleToggleApplyScaleToAll = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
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
      showFeedback(`Applied ${selectedScalePct}% size to all controls`);
    }
  };

  const handleOpacityChange = (pct: number) => {
    const nextOpacity =
      Math.round(
        Math.max(TOUCH_OPACITY_MIN, Math.min(TOUCH_OPACITY_MAX, pct / 100)) *
          100,
      ) / 100;
    setDraft((prev) => {
      const next = cloneTouchLayout(prev);
      if (applyOpacityToAll) {
        next.opacity = nextOpacity;
        for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
          next.controls[CUSTOMIZABLE_TOUCH_CONTROL_IDS[i]].opacity =
            nextOpacity;
        }
      } else {
        next.controls[selectedId].opacity = nextOpacity;
      }
      return next;
    });
  };

  const handleToggleApplyOpacityToAll = (
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    e.stopPropagation();
    sound.unlock();
    const nextFlag = !applyOpacityToAll;
    setApplyOpacityToAll(nextFlag);
    if (nextFlag) {
      const targetOpacity = selectedItem.opacity;
      setDraft((prev) => {
        const next = cloneTouchLayout(prev);
        next.opacity = targetOpacity;
        for (let i = 0; i < CUSTOMIZABLE_TOUCH_CONTROL_IDS.length; i++) {
          next.controls[CUSTOMIZABLE_TOUCH_CONTROL_IDS[i]].opacity =
            targetOpacity;
        }
        return next;
      });
      showFeedback(`Applied ${selectedOpacityPct}% opacity to all controls`);
    }
  };

  const handleSelectIcon =
    (icon: TouchButtonIconId) => (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (selectedId === 'joystick') return;
      sound.unlock();
      setDraft((prev) => {
        const next = cloneTouchLayout(prev);
        next.controls[selectedId].icon = icon;
        return next;
      });
    };

  const handleResetSinglePosition = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!hasCustomPosition) return;
    sound.unlock();
    setDraft((prev) => {
      const next = cloneTouchLayout(prev);
      next.controls[selectedId].xPct = null;
      next.controls[selectedId].yPct = null;
      return next;
    });
    showFeedback(`Centered ${selectedMeta.shortLabel} to default`);
  };

  const handleSelectSlot =
    (nextSlot: TouchLayoutSlotId) => (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      sound.unlock();
      if (nextSlot === activeSlot) return;
      const updatedMap: Record<TouchLayoutSlotId, TouchLayoutConfig> = {
        ...slotLayouts,
        [activeSlot]: cloneTouchLayout(draft),
      };
      setSlotLayouts(updatedMap);
      setActiveSlot(nextSlot);
      setDraft(cloneTouchLayout(updatedMap[nextSlot]));
      setApplyScaleToAll(false);
      setApplyOpacityToAll(false);
      const slotInfo = TOUCH_LAYOUT_SLOT_META.find((s) => s.id === nextSlot);
      showFeedback(`Switched to ${slotInfo?.label ?? nextSlot}`);
    };

  const handleCopyCode = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    sound.unlock();
    const code = exportTouchLayoutCode(draft);
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      showFeedback('Layout code copied!');
    } else {
      setCodeModal({mode: 'copy', value: code, error: null});
    }
  };

  const handleOpenPasteModal = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    sound.unlock();
    setCodeModal({mode: 'paste', value: '', error: null});
  };

  const handlePasteFromClipboard = async (
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    e.stopPropagation();
    sound.unlock();
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        setCodeModal((prev) =>
          prev ? {...prev, value: text, error: null} : prev,
        );
        return;
      }
      setCodeModal((prev) =>
        prev
          ? {
              ...prev,
              error: 'Clipboard access unavailable. Paste the code into the box above.',
            }
          : prev,
      );
    } catch {
      setCodeModal((prev) =>
        prev
          ? {
              ...prev,
              error: 'Could not read clipboard. Paste the code manually into the box.',
            }
          : prev,
      );
    }
  };

  const handleApplyPastedCode = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    sound.unlock();
    if (!codeModal) return;
    const result = importTouchLayoutCode(codeModal.value);
    if (!result.ok) {
      setCodeModal({...codeModal, error: result.error});
      return;
    }
    const imported = cloneTouchLayout(result.layout);
    setDraft(imported);
    setSlotLayouts((prev) => ({
      ...prev,
      [activeSlot]: cloneTouchLayout(imported),
    }));
    setApplyScaleToAll(false);
    setApplyOpacityToAll(false);
    setCodeModal(null);
    showFeedback(`Imported layout into ${activeSlotMeta.shortLabel}!`);
  };

  const handleResetAllDefaults = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    sound.unlock();
    setApplyScaleToAll(false);
    setApplyOpacityToAll(false);
    const resetLayout = createDefaultLayoutForSlot(activeSlot);
    setDraft(resetLayout);
    setSlotLayouts((prev) => ({
      ...prev,
      [activeSlot]: cloneTouchLayout(resetLayout),
    }));
    showFeedback(
      activeSlot === 'slot2'
        ? 'Restored 3-Finger Claw preset'
        : 'Restored default layout',
    );
  };

  const handleCancel = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    sound.unlock();
    onCancel();
  };

  const handleSave = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    sound.unlock();
    const finalSlots: Record<TouchLayoutSlotId, TouchLayoutConfig> = {
      ...slotLayouts,
      [activeSlot]: cloneTouchLayout(draft),
    };
    saveTouchLayoutSlotsStore({
      version: 1,
      activeSlot,
      slots: finalSlots,
    });
    onSave(cloneTouchLayout(draft));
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
    e.stopPropagation();
    const curPos = resolvedPositions[drag.id];
    const bounds = resolveSafeBoundsForControl(
      curPos.scaledSize,
      metrics.vw,
      metrics.vh,
      safeInsets,
      INSPECTOR_TOP_CLEARANCE,
    );
    let rawCx = e.clientX - drag.offsetX;
    let rawCy = e.clientY - drag.offsetY;
    if (snapGridEnabled) {
      const stepX = Math.max(8, metrics.vw * 0.025);
      const stepY = Math.max(8, metrics.vh * 0.05);
      rawCx = Math.round(rawCx / stepX) * stepX;
      rawCy = Math.round(rawCy / stepY) * stepY;
    }
    const nextCx = Math.max(bounds.minX, Math.min(bounds.maxX, rawCx));
    const nextCy = Math.max(bounds.minY, Math.min(bounds.maxY, rawCy));
    const nextXPct =
      Math.round((nextCx / Math.max(1, metrics.vw)) * 10000) / 10000;
    const nextYPct =
      Math.round((nextCy / Math.max(1, metrics.vh)) * 10000) / 10000;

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
    e.stopPropagation();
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
      onClick={stopEvent}
      onPointerDown={stopEvent}
      onTouchStart={stopEvent}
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
        {snapGridEnabled && (
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(251, 191, 36, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(251, 191, 36, 0.14) 1px, transparent 1px)',
              backgroundSize: '2.5% 5%',
            }}
          >
            <div className="absolute inset-y-0 left-1/2 w-px bg-amber-300/35" />
          </div>
        )}
      </div>

      {/* Top Toolbar: Row 1 Actions (COPY/PASTE CODE, Reset, Cancel, Save) + Row 2 Preset Slots */}
      <header
        onClick={stopEvent}
        onPointerDown={stopEvent}
        onTouchStart={stopEvent}
        className="relative z-30 bg-[#100a0e]/96 border-b border-amber-200/22"
      >
        {/* Row 1: Title & Primary Toolbar Actions */}
        <div className="px-2.5 sm:px-4 pt-1.5 pb-1 flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <Move className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-amber-50 truncate">
                Customize Controls
              </h2>
              <p className="text-[10px] text-amber-100/68 truncate">
                {activeSlotMeta.shortLabel} ·{' '}
                {customCount > 0 ? `${customCount} modified` : 'Preset intact'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto touch-pan-x shrink-0 max-w-[68vw] sm:max-w-none">
            <button
              type="button"
              onClick={handleCopyCode}
              onPointerDown={stopEvent}
              onTouchStart={stopEvent}
              className="min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg border border-sky-300/35 bg-sky-500/12 text-[10.5px] font-bold uppercase tracking-wider text-sky-100 hover:bg-sky-500/22 hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Copy className="w-3 h-3 text-sky-300 shrink-0" />
              <span>COPY CODE</span>
            </button>

            <button
              type="button"
              onClick={handleOpenPasteModal}
              onPointerDown={stopEvent}
              onTouchStart={stopEvent}
              className="min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg border border-emerald-300/35 bg-emerald-500/12 text-[10.5px] font-bold uppercase tracking-wider text-emerald-100 hover:bg-emerald-500/22 hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ClipboardPaste className="w-3 h-3 text-emerald-300 shrink-0" />
              <span>PASTE CODE</span>
            </button>

            <button
              type="button"
              onClick={handleResetAllDefaults}
              onPointerDown={stopEvent}
              onTouchStart={stopEvent}
              className="min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg border border-amber-200/22 bg-white/5 text-[10.5px] font-bold uppercase tracking-wider text-amber-100/85 hover:bg-white/10 hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3 text-amber-300 shrink-0" />
              <span>Reset Default</span>
            </button>

            <button
              type="button"
              onClick={handleCancel}
              onPointerDown={stopEvent}
              onTouchStart={stopEvent}
              className="min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg border border-white/15 bg-black/55 text-[10.5px] font-bold uppercase tracking-wider text-amber-100/80 hover:text-white hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="w-3 h-3 shrink-0" />
              <span>Cancel</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              onPointerDown={stopEvent}
              onTouchStart={stopEvent}
              className="min-h-[34px] px-2.5 sm:px-3.5 py-1 rounded-lg bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 text-[#0b0709] text-[10.5px] font-extrabold uppercase tracking-wider hover:brightness-110 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>Save Layout</span>
            </button>
          </div>
        </div>

        {/* Row 2: 3 Switchable Layout Preset Slots */}
        <div
          role="group"
          aria-label="Touch Layout Preset Slots"
          className="px-2.5 sm:px-4 pb-1.5 flex items-center gap-1.5 overflow-x-auto touch-pan-x"
        >
          <span className="hidden sm:inline text-[10px] font-bold uppercase tracking-wider text-amber-200/60 whitespace-nowrap shrink-0 mr-1">
            Preset Slots:
          </span>
          {TOUCH_LAYOUT_SLOT_META.map((slot) => {
            const active = activeSlot === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                aria-pressed={active}
                onClick={handleSelectSlot(slot.id)}
                onPointerDown={stopEvent}
                onTouchStart={stopEvent}
                className={`min-h-[28px] px-2.5 py-1 rounded-md border text-[10.5px] font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-amber-300 bg-amber-400/22 text-amber-100 shadow-sm'
                    : 'border-amber-200/18 bg-white/5 text-amber-100/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                {slot.label}
              </button>
            );
          })}

          <span className="h-4 w-px bg-amber-200/20 shrink-0 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={handleMirrorLayout}
            onPointerDown={stopEvent}
            onTouchStart={stopEvent}
            className="min-h-[28px] px-2.5 py-1 rounded-md border border-cyan-300/35 bg-cyan-500/12 text-[10.5px] font-bold uppercase tracking-wider text-cyan-100 hover:bg-cyan-500/22 hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FlipHorizontal2 className="w-3 h-3 text-cyan-300 shrink-0" />
            <span>Mirror Layout</span>
          </button>

          <button
            type="button"
            aria-pressed={snapGridEnabled}
            onClick={handleToggleSnapGrid}
            onPointerDown={stopEvent}
            onTouchStart={stopEvent}
            className={`min-h-[28px] px-2.5 py-1 rounded-md border text-[10.5px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              snapGridEnabled
                ? 'border-amber-300 bg-amber-400/22 text-amber-100 shadow-sm'
                : 'border-amber-200/18 bg-white/5 text-amber-100/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Grid3x3 className="w-3 h-3 text-amber-300 shrink-0" />
            <span>Snap Grid: {snapGridEnabled ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            aria-pressed={Boolean(draft.showDashButton)}
            onClick={(e) => {
              e.stopPropagation();
              const nextShow = !draft.showDashButton;
              setDraft((prev) => {
                const next = cloneTouchLayout(prev);
                next.showDashButton = nextShow;
                return next;
              });
              if (nextShow) {
                setSelectedId('dash');
                showFeedback('1-Tap DASH button enabled');
              } else {
                if (selectedId === 'dash') {
                  setSelectedId('light');
                }
                showFeedback('1-Tap DASH button hidden');
              }
            }}
            onPointerDown={stopEvent}
            onTouchStart={stopEvent}
            className={`min-h-[28px] px-2.5 py-1 rounded-md border text-[10.5px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              draft.showDashButton
                ? 'border-sky-300 bg-sky-500/22 text-sky-100 shadow-sm'
                : 'border-amber-200/18 bg-white/5 text-amber-100/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Wind className="w-3 h-3 text-sky-300 shrink-0" />
            <span>1-Tap DASH: {draft.showDashButton ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            aria-pressed={touchInputStyle === 'thumb_slide'}
            onClick={(e) => {
              e.stopPropagation();
              const nextStyle =
                touchInputStyle === 'thumb_slide' ? 'press_only' : 'thumb_slide';
              setTouchInputStyle(nextStyle);
              showFeedback(
                nextStyle === 'thumb_slide'
                  ? 'Touch Input: Thumb Slide'
                  : 'Touch Input: Press Only',
              );
            }}
            onPointerDown={stopEvent}
            onTouchStart={stopEvent}
            className={`min-h-[28px] px-2.5 py-1 rounded-md border text-[10.5px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              touchInputStyle === 'thumb_slide'
                ? 'border-emerald-300 bg-emerald-500/20 text-emerald-100 shadow-sm'
                : 'border-amber-200/18 bg-white/5 text-amber-100/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span>
              Input: {touchInputStyle === 'thumb_slide' ? 'Thumb Slide' : 'Press Only'}
            </span>
          </button>
        </div>
      </header>

      {/* Brief Feedback Toast (Apply to All / Center Default / Slot Switch / Share Code) */}
      {feedbackToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-[92px] left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-lg border border-amber-300/60 bg-[#140d11]/96 text-[11px] font-bold uppercase tracking-wider text-amber-200 shadow-lg whitespace-nowrap"
        >
          {feedbackToast}
        </div>
      )}

      {/* Upper-Center Inspector Panel (leaves bottom-left & bottom-right thumb zones open) */}
      <aside
        aria-label="Selected control properties"
        onClick={stopEvent}
        onPointerDown={stopEvent}
        onTouchStart={stopEvent}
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
            <button
              type="button"
              disabled={!hasCustomPosition}
              onClick={handleResetSinglePosition}
              onPointerDown={stopEvent}
              onTouchStart={stopEvent}
              className={`min-h-[28px] px-2.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                hasCustomPosition
                  ? 'border-amber-300/75 bg-amber-400/22 text-amber-100 hover:bg-amber-400/32 hover:text-white cursor-pointer shadow-sm'
                  : 'border-amber-100/12 bg-white/5 text-amber-100/35 opacity-55 cursor-not-allowed'
              }`}
            >
              <Crosshair className="w-3 h-3 shrink-0" />
              <span>Center Default</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setInspectorCollapsed((v) => !v);
              }}
              onPointerDown={stopEvent}
              onTouchStart={stopEvent}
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
                    onPointerDown={stopEvent}
                    onTouchStart={stopEvent}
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
                  onPointerDown={stopEvent}
                  onTouchStart={stopEvent}
                  onClick={stopEvent}
                  onChange={(e) => {
                    e.stopPropagation();
                    handleScaleChange(Number(e.target.value));
                  }}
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
                    onPointerDown={stopEvent}
                    onTouchStart={stopEvent}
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
                  onPointerDown={stopEvent}
                  onTouchStart={stopEvent}
                  onClick={stopEvent}
                  onChange={(e) => {
                    e.stopPropagation();
                    handleOpacityChange(Number(e.target.value));
                  }}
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
                        onClick={handleSelectIcon(choice.id)}
                        onPointerDown={stopEvent}
                        onTouchStart={stopEvent}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-lg bg-black/45 border border-amber-100/12 px-2.5 py-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-100/85 whitespace-nowrap">
                      Deadzone{' '}
                      <span className="font-mono-tabular text-amber-300">
                        {joystickDeadzonePct}%
                      </span>
                    </span>
                    <span className="text-[9.5px] text-amber-200/60 whitespace-nowrap">
                      10%–35%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Joystick deadzone percentage"
                    min={Math.round(TOUCH_JOYSTICK_DEADZONE_MIN * 100)}
                    max={Math.round(TOUCH_JOYSTICK_DEADZONE_MAX * 100)}
                    step={1}
                    value={joystickDeadzonePct}
                    onPointerDown={stopEvent}
                    onTouchStart={stopEvent}
                    onClick={stopEvent}
                    onChange={(e) => {
                      e.stopPropagation();
                      handleJoystickDeadzoneChange(Number(e.target.value));
                    }}
                    className="w-full h-5 accent-amber-400 cursor-pointer touch-pan-x"
                  />
                </div>

                <div className="rounded-lg bg-black/45 border border-amber-100/12 px-2.5 py-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-100/85 whitespace-nowrap">
                      Stick Mode
                    </span>
                    <span className="text-[9.5px] text-amber-200/60 truncate">
                      {joystickMode === 'floating' ? 'Follows Thumb Touch' : 'Fixed Anchor'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      aria-pressed={joystickMode === 'fixed'}
                      onClick={handleSelectJoystickMode('fixed')}
                      onPointerDown={stopEvent}
                      onTouchStart={stopEvent}
                      className={`min-h-[28px] px-2 py-1 rounded border text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                        joystickMode === 'fixed'
                          ? 'border-amber-300 bg-amber-400 text-[#0b0709]'
                          : 'border-amber-200/20 bg-white/5 text-amber-100/75 hover:text-white'
                      }`}
                    >
                      Fixed
                    </button>
                    <button
                      type="button"
                      aria-pressed={joystickMode === 'floating'}
                      onClick={handleSelectJoystickMode('floating')}
                      onPointerDown={stopEvent}
                      onTouchStart={stopEvent}
                      className={`min-h-[28px] px-2 py-1 rounded border text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                        joystickMode === 'floating'
                          ? 'border-cyan-300 bg-cyan-400 text-[#061014]'
                          : 'border-amber-200/20 bg-white/5 text-amber-100/75 hover:text-white'
                      }`}
                    >
                      Floating
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Interactive Draggable HUD Layer (Touch Controls from Screenshot + optional 1-Tap DASH) */}
      <div className="pointer-events-none absolute inset-0 z-10">
        {CUSTOMIZABLE_TOUCH_CONTROL_IDS.filter(
          (id) => id !== 'dash' || Boolean(draft.showDashButton),
        ).map((id) => {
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
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId(id);
                }}
                onTouchStart={stopEvent}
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
                  aria-hidden="true"
                  className="pointer-events-none absolute rounded-full border border-dashed border-amber-300/55"
                  style={{
                    width: `${joystickDeadzonePct}%`,
                    height: `${joystickDeadzonePct}%`,
                  }}
                />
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
              </div>
            );
          }

          const actionId = id as TouchActionButtonId;
          const meta = TOUCH_CONTROL_META[actionId];
          const ringStroke =
            actionId === 'dash'
              ? '#38bdf8'
              : actionId === 'skill1'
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
              onClick={(e) => {
                e.stopPropagation();
                setSelectedId(id);
              }}
              onTouchStart={stopEvent}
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

      {/* Inline Share Code Modal (Copy / Paste Layout Code without window.prompt/alert) */}
      {codeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            codeModal.mode === 'copy'
              ? 'Copy Layout Share Code'
              : 'Paste Layout Share Code'
          }
          onClick={(e) => {
            e.stopPropagation();
            setCodeModal(null);
          }}
          onPointerDown={stopEvent}
          onTouchStart={stopEvent}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/82 p-4"
        >
          <div
            onClick={stopEvent}
            onPointerDown={stopEvent}
            onTouchStart={stopEvent}
            className="w-full max-w-md rounded-xl border border-amber-300/35 bg-[#120b10] p-4 shadow-[0_18px_42px_rgba(0,0,0,0.85)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-amber-100">
                  {codeModal.mode === 'copy'
                    ? 'Layout Share Code'
                    : 'Paste Layout Share Code'}
                </h3>
                <p className="text-[11px] text-amber-100/70">
                  {codeModal.mode === 'copy'
                    ? 'Select and copy this SELC1 code to share your touch layout.'
                    : `Import a SELC1 share code into ${activeSlotMeta.label}.`}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close code dialog"
                onClick={(e) => {
                  e.stopPropagation();
                  setCodeModal(null);
                }}
                onPointerDown={stopEvent}
                onTouchStart={stopEvent}
                className="w-8 h-8 rounded-lg border border-white/15 bg-white/5 text-amber-100/80 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {codeModal.mode === 'copy' ? (
              <textarea
                readOnly
                value={codeModal.value}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => {
                  e.stopPropagation();
                  e.currentTarget.select();
                }}
                onPointerDown={stopEvent}
                onTouchStart={stopEvent}
                rows={4}
                className="w-full rounded-lg border border-amber-200/25 bg-black/65 px-3 py-2 text-[11px] font-mono text-amber-100 focus:outline-none focus:border-amber-300 select-all"
              />
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  autoFocus
                  value={codeModal.value}
                  placeholder="SELC1:..."
                  onClick={stopEvent}
                  onPointerDown={stopEvent}
                  onTouchStart={stopEvent}
                  onChange={(e) => {
                    e.stopPropagation();
                    const nextVal = e.target.value;
                    setCodeModal((prev) =>
                      prev ? {...prev, value: nextVal, error: null} : prev,
                    );
                  }}
                  className="w-full min-h-[42px] rounded-lg border border-amber-200/25 bg-black/65 px-3 py-2 text-xs font-mono text-amber-50 placeholder:text-amber-100/35 focus:outline-none focus:border-amber-300 select-text"
                />
                {codeModal.error && (
                  <p className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200">
                    {codeModal.error}
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              {codeModal.mode === 'paste' && (
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  onPointerDown={stopEvent}
                  onTouchStart={stopEvent}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border border-sky-300/35 bg-sky-500/12 text-[11px] font-bold uppercase tracking-wider text-sky-100 hover:bg-sky-500/22 cursor-pointer mr-auto"
                >
                  Paste Clipboard
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCodeModal(null);
                }}
                onPointerDown={stopEvent}
                onTouchStart={stopEvent}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 text-[11px] font-bold uppercase tracking-wider text-amber-100/80 hover:text-white cursor-pointer"
              >
                {codeModal.mode === 'copy' ? 'Close' : 'Cancel'}
              </button>
              {codeModal.mode === 'paste' && (
                <button
                  type="button"
                  onClick={handleApplyPastedCode}
                  onPointerDown={stopEvent}
                  onTouchStart={stopEvent}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-400 to-teal-500 text-[#06120e] text-[11px] font-extrabold uppercase tracking-wider hover:brightness-110 cursor-pointer"
                >
                  Apply Code
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
