import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandLogo } from '@/components/BrandLogo';
import { CustomCursor } from '@/components/CustomCursor';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';

const MENU_LINKS = [
  { num: '01', to: '/', label: 'Главная — Центр подготовки' },
  { num: '02', to: '/directions/occupational-safety', label: 'Охрана труда' },
  { num: '03', to: '/courses/workplace-risks-and-ppe', label: 'Учебная программа' },
  { num: '04', to: '/simulators/sim-ot-zone-check', label: 'Практический тренажёр' },
  { num: '05', to: '/tests/test-ot-risks-ppe', label: 'Проверка знаний' },
  { num: '06', to: '/profile', label: 'Личный кабинет и прогресс' },
  { num: '07', to: '/settings', label: 'Настройки платформы' },
] as const;

export function AppShell({ children }: { readonly children: ReactNode }) {
  const { effective, snapshot, storageNotice, updatePreferences, clearStorageNotice } = useAppState();
  const [menuOpen, setMenuOpen] = useState(false);
  const [transitionLabel, setTransitionLabel] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const location = useLocation();

  useEffect(() => {
    const isIndustrial =
      location.pathname.includes('occupational-safety') ||
      location.pathname.includes('workplace-risks-and-ppe') ||
      location.pathname.includes('sim-ot') ||
      location.pathname.includes('test-ot');

    if (isIndustrial) {
      document.documentElement.dataset.world = 'industrial';
    } else {
      delete document.documentElement.dataset.world;
    }
  }, [location.pathname]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!effective.decorativeMotionAllowed) return undefined;

    let timerId: number | null = null;
    const unsub = experienceBus.on('worldTransition', ({ label }) => {
      setTransitionLabel(label);
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setTransitionLabel(null);
      }, 680);
    });

    return () => {
      unsub();
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [effective.decorativeMotionAllowed]);

  useEffect(() => {
    experienceBus.emit('menuToggle', menuOpen);

    const dialog = dialogRef.current;
    if (!dialog) return;

    if (menuOpen && !dialog.open) {
      dialog.showModal();
    } else if (!menuOpen && dialog.open) {
      dialog.close();
    }
  }, [menuOpen]);

  const handleCloseMenu = () => {
    setMenuOpen(false);
    triggerRef.current?.focus();
  };

  const isHome = location.pathname === '/';

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Перейти к основному содержанию
      </a>

      <CustomCursor />

      <div id="experience-stage-root" className="stage-backdrop" aria-hidden="true" />
      {isHome && <div className="hero-readability-scrim" aria-hidden="true" />}

      {transitionLabel && (
        <div className="world-transition-veil no-print" aria-hidden="true">
          <div className="world-transition-card">
            <BrandLogo size={54} />
            <span className="hero-eyebrow" style={{ justifyContent: 'center' }}>
              Переход к направлению
            </span>
            <strong className="world-transition-title">{transitionLabel}</strong>
          </div>
        </div>
      )}

      <header className="app-header no-print">
        <div className="container header-inner">
          <Link to="/" className="brand-link">
            <BrandLogo size={38} />
            <span className="brand-stack">
              <span className="brand-main">SAFETY UNIVERSE</span>
              <span className="brand-sub">КОД БЕЗОПАСНОСТИ</span>
            </span>
          </Link>

          <div className="header-actions">
            <button
              type="button"
              className="btn btn-ghost btn-nav-pill"
              aria-pressed={snapshot.preferences.soundEnabled}
              title="Атмосферное звуковое сопровождение"
              onClick={() => {
                const next = !snapshot.preferences.soundEnabled;
                void updatePreferences({ soundEnabled: next });
                if (next) experienceBus.emit('uiSound', 'click');
              }}
            >
              {effective.soundActive ? 'Звук: ВКЛ' : 'Звук: ВЫКЛ'}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-nav-pill"
              aria-pressed={snapshot.preferences.focusMode}
              title="Режим концентрации без 3D-декора и фоновой музыки"
              onClick={() => void updatePreferences({ focusMode: !snapshot.preferences.focusMode })}
            >
              {snapshot.preferences.focusMode ? 'FOCUS: ВКЛ' : 'FOCUS MODE'}
            </button>

            <Link
              to="/settings"
              className="btn btn-ghost btn-nav-pill"
              title="Настройки графики и доступности"
            >
              Настройки
            </Link>

            <button
              ref={triggerRef}
              type="button"
              className="btn btn-menu-trigger"
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onClick={() => {
                experienceBus.emit('uiSound', 'click');
                setMenuOpen(true);
              }}
            >
              Меню
            </button>
          </div>
        </div>
      </header>

      <dialog
        ref={dialogRef}
        className="fullscreen-menu no-print"
        aria-labelledby="fullscreen-menu-title"
        onCancel={(event) => {
          event.preventDefault();
          handleCloseMenu();
        }}
      >
        <div className="menu-inner">
          <div className="header-inner">
            <span id="fullscreen-menu-title" className="brand-link">
              <BrandLogo size={36} />
              <span className="brand-stack">
                <span className="brand-main">НАВИГАЦИЯ</span>
                <span className="brand-sub">КОД БЕЗОПАСНОСТИ</span>
              </span>
            </span>
            <button type="button" className="btn" onClick={handleCloseMenu}>
              Закрыть (Esc)
            </button>
          </div>

          <nav aria-label="Основная навигация">
            <ul className="menu-nav">
              {MENU_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
                    onClick={() => {
                      experienceBus.emit('uiSound', 'click');
                      setMenuOpen(false);
                    }}
                  >
                    <span className="menu-index">{item.num}</span>
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <p className="muted">
            Знания, которые защищают жизнь и здоровье. Графика: {effective.qualityTier} · Все
            материалы доступны с клавиатуры и без WebGL.
          </p>
        </div>
      </dialog>

      <main id="main-content" className="app-main" tabIndex={-1}>
        <div className="container">
          {storageNotice && (
            <div className="notice-banner no-print" role="status" aria-live="polite">
              <span>{storageNotice}</span>
              <button type="button" className="btn btn-ghost" onClick={clearStorageNotice}>
                Скрыть
              </button>
            </div>
          )}
          {children}
        </div>
      </main>

      <footer className="app-footer no-print">
        <div className="container">
          SAFETY UNIVERSE — КОД БЕЗОПАСНОСТИ · v0.7 SOLARIS GENESIS (локальный ознакомительный
          режим, персональные данные не собираются).
        </div>
      </footer>
    </div>
  );
}
