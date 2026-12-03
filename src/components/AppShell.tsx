import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandLogo } from '@/components/BrandLogo';
import { CustomCursor } from '@/components/CustomCursor';
import type { DirectionId } from '@/core/contracts/learning';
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

const DIRECTION_ACCENTS: Readonly<Record<DirectionId, string>> = {
  'occupational-safety': 'var(--world-industrial)',
  'fire-safety': 'var(--world-fire)',
  'electrical-safety': 'var(--world-electrical)',
  'first-aid': 'var(--world-life)',
  'civil-defense': 'var(--world-resilience)',
};

interface TransitionState {
  readonly directionId: DirectionId;
  readonly label: string;
}

export function AppShell({ children }: { readonly children: ReactNode }) {
  const { effective, snapshot, storageNotice, updatePreferences, clearStorageNotice } = useAppState();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [transitionState, setTransitionState] = useState<TransitionState | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 18;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const path = location.pathname;
    if (
      path.includes('occupational-safety') ||
      path.includes('workplace-risks-and-ppe') ||
      path.includes('sim-ot') ||
      path.includes('test-ot')
    ) {
      document.documentElement.dataset.world = 'industrial';
    } else if (path.includes('fire-safety')) {
      document.documentElement.dataset.world = 'fire';
    } else if (path.includes('electrical-safety')) {
      document.documentElement.dataset.world = 'electrical';
    } else if (path.includes('first-aid')) {
      document.documentElement.dataset.world = 'life';
    } else if (path.includes('civil-defense')) {
      document.documentElement.dataset.world = 'resilience';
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
    const unsub = experienceBus.on('worldTransition', (payload) => {
      setTransitionState(payload);
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setTransitionState(null);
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

  const handleScrollTop = () => {
    experienceBus.emit('uiSound', 'click');
    window.scrollTo({
      top: 0,
      behavior: effective.reducedMotion ? 'auto' : 'smooth',
    });
  };

  const isHome = location.pathname === '/';
  const transitionStyle: CSSProperties | undefined = transitionState
    ? ({ '--transition-accent': DIRECTION_ACCENTS[transitionState.directionId] } as CSSProperties)
    : undefined;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Перейти к основному содержанию
      </a>

      <CustomCursor />

      <div id="experience-stage-root" className="stage-backdrop" aria-hidden="true" />
      {isHome && <div className="hero-readability-scrim" aria-hidden="true" />}

      {transitionState && (
        <div
          className="world-transition-veil no-print"
          style={transitionStyle}
          aria-hidden="true"
        >
          <div className="world-transition-card">
            <BrandLogo size={54} />
            <span className="hero-eyebrow" style={{ justifyContent: 'center' }}>
              Переход к направлению
            </span>
            <strong className="world-transition-title">{transitionState.label}</strong>
          </div>
        </div>
      )}

      <header
        className="app-header no-print"
        data-scrolled={scrolled ? 'true' : undefined}
      >
        <div className="container header-inner">
          <Link
            to="/"
            className="brand-link"
            onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
          >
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
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
              onClick={() => {
                const next = !snapshot.preferences.soundEnabled;
                void updatePreferences({ soundEnabled: next });
                if (next) experienceBus.emit('uiSound', 'click');
              }}
            >
              <span className="nav-pill-dot" aria-hidden="true" />
              {effective.soundActive ? 'Звук: ВКЛ' : 'Звук: ВЫКЛ'}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-nav-pill"
              aria-pressed={snapshot.preferences.focusMode}
              title="Режим концентрации без 3D-декора и фоновой музыки"
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
              onClick={() => void updatePreferences({ focusMode: !snapshot.preferences.focusMode })}
            >
              <span className="nav-pill-dot" aria-hidden="true" />
              {snapshot.preferences.focusMode ? 'FOCUS: ВКЛ' : 'FOCUS MODE'}
            </button>

            <Link
              to="/settings"
              className="btn btn-ghost btn-nav-pill"
              title="Настройки графики и доступности"
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
            >
              Настройки
            </Link>

            <button
              ref={triggerRef}
              type="button"
              className="btn btn-menu-trigger"
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
              onClick={() => {
                experienceBus.emit('uiSound', 'click');
                setMenuOpen(true);
              }}
            >
              <span className="menu-trigger-lines" aria-hidden="true">
                <span />
                <span />
              </span>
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
        <div className="container footer-console">
          <div className="footer-brand-block">
            <BrandLogo size={30} />
            <div className="footer-brand-copy">
              <span className="footer-brand-title">SAFETY UNIVERSE — КОД БЕЗОПАСНОСТИ</span>
              <span className="footer-brand-note">
                Локальный ознакомительный режим · Персональные данные не собираются
              </span>
            </div>
          </div>

          <div className="footer-telemetry" aria-label="Статус сборки платформы">
            <span className="telemetry-chip telemetry-chip-live">
              <span className="telemetry-beacon" aria-hidden="true" />
              <span>v0.7 SOLARIS GENESIS · ТЕСТОВЫЙ КОНТУР</span>
            </span>
            <span className="telemetry-chip">
              <span>ГРАФИКА: {effective.focusMode ? 'FOCUS' : effective.qualityTier}</span>
            </span>
          </div>

          <div className="footer-actions">
            <Link
              to="/profile"
              className="footer-link"
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
            >
              Прогресс
            </Link>
            <Link
              to="/settings"
              className="footer-link"
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
            >
              Настройки
            </Link>
            <button
              type="button"
              className="footer-top-btn"
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
              onClick={handleScrollTop}
            >
              <span>Наверх</span>
              <span aria-hidden="true">↑</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
