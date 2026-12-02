import { useEffect, useRef, useState } from 'react';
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

export function PreloaderOverlay() {
  const { ready, snapshot, effective, updatePreferences } = useAppState();
  const location = useLocation();
  const skipBtnRef = useRef<HTMLButtonElement | null>(null);

  const shouldRunIntro =
    ready &&
    location.pathname === '/' &&
    !snapshot.preferences.introSeen &&
    effective.decorativeMotionAllowed;

  const [dismissed, setDismissed] = useState(false);
  const [actIndex, setActIndex] = useState(0);

  const completeIntro = () => {
    setDismissed(true);
    if (!snapshot.preferences.introSeen) {
      void updatePreferences({ introSeen: true });
    }
  };

  useEffect(() => {
    if (!shouldRunIntro || dismissed) return undefined;

    skipBtnRef.current?.focus();

    const stepTimer = window.setInterval(() => {
      setActIndex((prev) => Math.min(ACT_LABELS.length - 1, prev + 1));
    }, 620);

    // Автоматическое завершение через 3.2 с после готовности интерфейса
    const finishTimer = window.setTimeout(() => {
      completeIntro();
    }, 3200);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        completeIntro();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(stepTimer);
      window.clearTimeout(finishTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [shouldRunIntro, dismissed]);

  if (!shouldRunIntro || dismissed) {
    return null;
  }

  return (
    <div
      className="preloader-overlay no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preloader-title"
    >
      <div className="preloader-card">
        <div className="core-emblem" aria-hidden="true">
          <div className="core-ring" />
          <div className="core-ring-inner" />
          <div className="core-elements">
            <span className="core-node n-ot" style={{ opacity: actIndex >= 2 ? 1 : 0.25 }} />
            <span className="core-node n-fire" style={{ opacity: actIndex >= 2 ? 1 : 0.25 }} />
            <span className="core-node n-life" style={{ opacity: actIndex >= 2 ? 1 : 0.25 }} />
            <span className="core-node n-go" style={{ opacity: actIndex >= 2 ? 1 : 0.25 }} />
          </div>
          <div className="core-center-dot" />
        </div>

        <span className="badge">{ACT_LABELS[actIndex]}</span>

        <h2 id="preloader-title" style={{ margin: 0, fontFamily: 'var(--font-display)' }}>
          SAFETY UNIVERSE — КОД БЕЗОПАСНОСТИ
        </h2>

        <p className="muted" style={{ margin: 0 }}>
          Знания, которые защищают жизнь.
        </p>

        <button
          ref={skipBtnRef}
          type="button"
          className="btn btn-primary"
          onClick={completeIntro}
        >
          Войти в центр знаний (Пропустить)
        </button>
      </div>
    </div>
  );
}
