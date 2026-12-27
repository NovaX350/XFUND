const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, label, [role="button"], [role="tab"]';

interface SafariGestureEvent extends Event {
  scale?: number;
}

function getTouchDistance(touches: TouchList): number {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

/**
 * Allows zooming OUT and resetting to 100%, while blocking zooming IN:
 * - Caps iOS Safari gesture pinch when scale > 1
 * - Blocks spreading two fingers apart (pinch-in) while allowing pinching together (pinch-out)
 * - Blocks double-tap zoom (which zooms in)
 * - Blocks Ctrl/Cmd + wheel up (deltaY < 0, zoom in) while allowing wheel down (zoom out)
 * - Blocks Ctrl/Cmd + '+' / '=' (zoom in) while allowing '-' / '_' (zoom out) and '0' (reset)
 */
export function disableAppZoom(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let gestureBaseScale = 1;
  let initialPinchDistance: number | null = null;

  const handleGestureStart = (e: Event) => {
    gestureBaseScale = window.visualViewport?.scale ?? 1;
    const ge = e as SafariGestureEvent;
    if (typeof ge.scale === 'number' && gestureBaseScale * ge.scale > 1.001) {
      e.preventDefault();
    }
  };

  const handleGestureChange = (e: Event) => {
    const ge = e as SafariGestureEvent;
    if (typeof ge.scale === 'number' && gestureBaseScale * ge.scale > 1.001) {
      e.preventDefault();
    }
  };

  const handleTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 2) {
      initialPinchDistance = getTouchDistance(e.touches);
    } else {
      initialPinchDistance = null;
    }
  };

  const handleTouchMove = (e: TouchEvent) => {
    if (e.touches.length !== 2 || initialPinchDistance === null) return;
    const currentDistance = getTouchDistance(e.touches);
    const currentScale = window.visualViewport?.scale ?? 1;
    const projectedScale = currentScale * (currentDistance / Math.max(1, initialPinchDistance));
    // Block spreading fingers apart when it would zoom IN past 1.0x
    if (projectedScale > 1.001 && currentDistance > initialPinchDistance) {
      e.preventDefault();
    } else if (currentDistance < initialPinchDistance) {
      // Allow zooming out and update baseline so reversing back to 1.0x stays smooth
      initialPinchDistance = currentDistance;
    }
  };

  const handleTouchEndReset = (e: TouchEvent) => {
    if (e.touches.length < 2) {
      initialPinchDistance = null;
    }
  };

  // Block double-tap zoom (zooms IN on non-interactive surfaces)
  let lastTouchEnd = 0;
  const preventDoubleTapZoom = (e: TouchEvent) => {
    const now = Date.now();
    const target = e.target as HTMLElement | null;
    if (target && target.closest(INTERACTIVE_SELECTOR)) {
      lastTouchEnd = now;
      return;
    }
    if (now - lastTouchEnd <= 300) {
      e.preventDefault();
    }
    lastTouchEnd = now;
  };

  // Block trackpad pinch-in / Ctrl+wheel up (deltaY < 0); allow zooming out (deltaY > 0)
  const preventWheelZoomIn = (e: WheelEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.deltaY < 0) {
      e.preventDefault();
    }
  };

  // Block Ctrl/Cmd + '+' / '=' (zoom in); allow '-' / '_' (zoom out) and '0' (reset)
  const preventKeyboardZoomIn = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=')) {
      e.preventDefault();
    }
  };

  document.addEventListener('gesturestart', handleGestureStart, { passive: false });
  document.addEventListener('gesturechange', handleGestureChange, { passive: false });
  document.addEventListener('touchstart', handleTouchStart, { passive: true });
  document.addEventListener('touchmove', handleTouchMove, { passive: false });
  document.addEventListener('touchend', handleTouchEndReset, { passive: true });
  document.addEventListener('touchend', preventDoubleTapZoom, { passive: false });
  window.addEventListener('wheel', preventWheelZoomIn, { passive: false });
  window.addEventListener('keydown', preventKeyboardZoomIn, { passive: false });

  return () => {
    document.removeEventListener('gesturestart', handleGestureStart);
    document.removeEventListener('gesturechange', handleGestureChange);
    document.removeEventListener('touchstart', handleTouchStart);
    document.removeEventListener('touchmove', handleTouchMove);
    document.removeEventListener('touchend', handleTouchEndReset);
    document.removeEventListener('touchend', preventDoubleTapZoom);
    window.removeEventListener('wheel', preventWheelZoomIn);
    window.removeEventListener('keydown', preventKeyboardZoomIn);
  };
}
