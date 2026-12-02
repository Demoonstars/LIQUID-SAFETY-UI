import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAppState } from '@/core/state/AppStateContext';
import '@/styles/preloader.css';

const ACT_LABELS = [
  'Акт I · Первый импульс пространства',
  'Акт II · Формирование энергетического ядра',
  'Акт III · Четыре стихии безопасности',
  'Акт IV · SAFETY UNIVERSE — КОД БЕЗОПАСНОСТИ',
  'Акт V · Открытие Центра знаний',
] as const;

let reloadIntroConsumed = false;

function detectPageReload(): boolean {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return false;
  }
  const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return entries[0]?.type === 'reload';
}

export function PreloaderOverlay() {
  const { ready, snapshot, effective, updatePreferences } = useAppState();
  const location = useLocation();
  const skipBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const [dismissed, setDismissed] = useState(false);
  const [closing, setClosing] = useState(false);
  const [actIndex, setActIndex] = useState(0);

  const isReloadVisit = detectPageReload() && !reloadIntroConsumed;
  const shouldRunIntro =
    ready &&
    location.pathname === '/' &&
    effective.decorativeMotionAllowed &&
    (!snapshot.preferences.introSeen || isReloadVisit);

  const completeIntro = useCallback(
    (immediate: boolean) => {
      reloadIntroConsumed = true;
      if (!snapshot.preferences.introSeen) {
        void updatePreferences({ introSeen: true });
      }

      if (immediate) {
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
        setClosing(false);
        setDismissed(true);
        return;
      }

      setClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        setDismissed(true);
        setClosing(false);
      }, 360);
    },
    [snapshot.preferences.introSeen, updatePreferences],
  );

  useEffect(() => {
    if (!shouldRunIntro || dismissed || closing) return undefined;

    skipBtnRef.current?.focus();

    const stepTimer = window.setInterval(() => {
      setActIndex((prev) => Math.min(ACT_LABELS.length - 1, prev + 1));
    }, 680);

    const finishTimer = window.setTimeout(() => {
      completeIntro(false);
    }, 3800);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        completeIntro(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(stepTimer);
      window.clearTimeout(finishTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [shouldRunIntro, dismissed, closing, completeIntro]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  if ((!shouldRunIntro && !closing) || dismissed) {
    return null;
  }

  return (
    <div
      className={closing ? 'preloader-overlay is-closing no-print' : 'preloader-overlay no-print'}
      data-act={actIndex}
      role="dialog"
      aria-modal="true"
      aria-labelledby="preloader-title"
    >
      <div className="preloader-card">
        <div className="core-emblem" aria-hidden="true">
          <div className="core-wave" />
          <div className="core-ring" />
          <div className="core-ring-inner" />
          <div className="core-elements">
            <span className="core-node n-ot" />
            <span className="core-node n-fire" />
            <span className="core-node n-life" />
            <span className="core-node n-go" />
          </div>
          <div className="core-center-dot" />
        </div>

        <span className="badge">{ACT_LABELS[actIndex]}</span>

        <h2 id="preloader-title" className="preloader-title">
          SAFETY UNIVERSE — КОД БЕЗОПАСНОСТИ
        </h2>

        <p className="preloader-tagline muted">
          Знания, которые защищают жизнь.
        </p>

        <div className="preloader-steps" aria-hidden="true">
          {ACT_LABELS.map((label, idx) => (
            <span
              key={label}
              className={idx <= actIndex ? 'preloader-step is-active' : 'preloader-step'}
            />
          ))}
        </div>

        <button
          ref={skipBtnRef}
          type="button"
          className="btn btn-primary"
          onClick={() => completeIntro(true)}
        >
          Войти в центр знаний (Пропустить)
        </button>
      </div>
    </div>
  );
}
