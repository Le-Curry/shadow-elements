/**
 * High-DPI HTML5 Canvas sizing utilities optimized for locked 60 FPS on mobile GPUs.
 * Clamps devicePixelRatio at 1.5 to prevent Android fill-rate bottlenecks (e.g., 3x DPR)
 * while keeping all physics, hitboxes, and draw calls in fixed logical coordinates.
 */

export function isMobileTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) ||
      window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(any-pointer: coarse)').matches
    );
  } catch {
    return false;
  }
}

export const MAX_CANVAS_DPR = isMobileTouchDevice() ? 1 : 1.5;

export function syncCanvasDpr(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  maxDpr = MAX_CANVAS_DPR,
): number {
  const effectiveCap = Math.min(maxDpr, MAX_CANVAS_DPR);
  const dpr = Math.max(
    1,
    Math.min(
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      effectiveCap,
    ),
  );

  const targetWidth = Math.round(logicalWidth * dpr);
  const targetHeight = Math.round(logicalHeight * dpr);

  // Only reallocate backing store when pixel dimensions actually change
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return dpr;
}

/**
 * Returns a gentle text-scale factor for Canvas-drawn combat callouts so text
 * remains readable when a 1280px logical arena is displayed on narrow phones
 * without looking oversized on desktop monitors.
 * Call from resize listeners rather than every animation frame to avoid layout reads.
 */
export function getCanvasTextScale(
  canvas: HTMLCanvasElement,
  logicalWidth: number,
): number {
  const cssWidth = canvas.clientWidth;
  if (!cssWidth || cssWidth <= 0) return 1;
  const ratio = cssWidth / logicalWidth;
  if (ratio >= 0.85) return 1;
  // Smoothly boost up to 1.24x on very narrow viewports
  return Math.min(1.24, Math.max(1, 1 + (0.85 - ratio) * 0.48));
}
