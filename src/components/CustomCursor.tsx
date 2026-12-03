import { useEffect, useRef, useState } from 'react';
import { useAppState } from '@/core/state/AppStateContext';

const INTERACTIVE_SELECTOR =
  'a, button, [role="button"], .panel-interactive, .stage-viewport-window';

function detectFinePointer(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(pointer: fine)').matches;
}

export function CustomCursor() {
  const { effective } = useAppState();
  const ringRef = useRef<HTMLDivElement | null>(null);
  const [finePointer, setFinePointer] = useState<boolean>(detectFinePointer);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(pointer: fine)');
    const onChange = () => setFinePointer(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!effective.decorativeMotionAllowed || !finePointer) return undefined;

    const ring = ringRef.current;
    if (!ring) return undefined;

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let visible = false;
    let rafId = 0;

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = () => {
      rafId = 0;
      if (!visible) return;

      const dx = targetX - currentX;
      const dy = targetY - currentY;
      currentX += dx * 0.22;
      currentY += dy * 0.22;
      ring.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0) translate(-50%, -50%)`;

      if (Math.abs(dx) > 0.15 || Math.abs(dy) > 0.15) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentX = targetX;
        currentY = targetY;
        ring.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%)`;
      }
    };

    const ensureLoop = () => {
      if (rafId === 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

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
      const nextState = overInteractive ? 'true' : 'false';
      if (ring.dataset.active !== nextState) {
        ring.dataset.active = nextState;
      }

      ensureLoop();
    };

    const onLeave = () => {
      visible = false;
      ring.style.opacity = '0';
      stopLoop();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);

    return () => {
      stopLoop();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [effective.decorativeMotionAllowed, finePointer]);

  if (!effective.decorativeMotionAllowed || !finePointer) {
    return null;
  }

  return <div ref={ringRef} className="custom-cursor no-print" aria-hidden="true" />;
}
