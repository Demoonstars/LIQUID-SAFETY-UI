import { useEffect, useRef } from 'react';
import { useAppState } from '@/core/state/AppStateContext';

const INTERACTIVE_SELECTOR =
  'a, button, [role="button"], .panel-interactive, .stage-viewport-window';

export function CustomCursor() {
  const { effective } = useAppState();
  const ringRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!effective.decorativeMotionAllowed) return undefined;
    if (typeof window === 'undefined' || !window.matchMedia('(pointer: fine)').matches) {
      return undefined;
    }

    const ring = ringRef.current;
    if (!ring) return undefined;

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let visible = false;
    let rafId = 0;

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      targetX = event.clientX;
      targetY = event.clientY;
      if (!visible) {
        visible = true;
        currentX = targetX;
        currentY = targetY;
        ring.style.opacity = '1';
      }

      const overInteractive =
        event.target instanceof Element && event.target.closest(INTERACTIVE_SELECTOR) !== null;
      ring.dataset.active = overInteractive ? 'true' : 'false';
    };

    const onLeave = () => {
      visible = false;
      ring.style.opacity = '0';
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.18;
      currentY += (targetY - currentY) * 0.18;
      ring.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%)`;
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [effective.decorativeMotionAllowed]);

  if (!effective.decorativeMotionAllowed) {
    return null;
  }

  return <div ref={ringRef} className="custom-cursor no-print" aria-hidden="true" />;
}
