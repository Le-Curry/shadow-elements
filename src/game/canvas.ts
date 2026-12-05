/**
 * High-DPI & viewport-aware HTML5 Canvas sizing utilities.
 * Keeps all game rendering and hitbox coordinates in fixed logical space
 * while backing the canvas with crisp Retina/devicePixelRatio pixels.
 */

export function syncCanvasDpr(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  logicalWidth: number,
  logicalHeight: number,
  maxDpr = 2.25,
): number {
  const dpr = Math.max(
    1,
    Math.min(
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      maxDpr,
    ),
  );

  const cssWidth = canvas.clientWidth;
  const cssHeight = canvas.clientHeight;

  let targetWidth: number;
  let targetHeight: number;

  if (cssWidth > 0 && cssHeight > 0) {
    // Match physical display pixels while capping above 2.25x logical size for smooth 60fps
    const maxW = Math.round(logicalWidth * maxDpr);
    const maxH = Math.round(logicalHeight * maxDpr);
    targetWidth = Math.max(
      Math.min(Math.round(cssWidth * dpr), maxW),
      Math.round(Math.min(logicalWidth, cssWidth * dpr)),
    );
    targetHeight = Math.max(
      Math.min(Math.round(cssHeight * dpr), maxH),
      Math.round(Math.min(logicalHeight, cssHeight * dpr)),
    );
  } else {
    targetWidth = Math.round(logicalWidth * dpr);
    targetHeight = Math.round(logicalHeight * dpr);
  }

  // Only reallocate backing buffer when pixel dimensions actually change
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  ctx.setTransform(
    canvas.width / logicalWidth,
    0,
    0,
    canvas.height / logicalHeight,
    0,
    0,
  );

  return dpr;
}

/**
 * Returns a gentle text-scale factor for Canvas-drawn combat callouts so text
 * remains readable when a 1280px logical arena is displayed on narrow phones
 * without looking oversized on desktop monitors.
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
