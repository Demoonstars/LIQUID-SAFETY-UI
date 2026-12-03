import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandLogo } from '@/components/BrandLogo';
import { CustomCursor } from '@/components/CustomCursor';
import type { SceneId } from '@/core/contracts/engine';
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

const DIRECTION_TO_SCENE: Readonly<Record<DirectionId, SceneId>> = {
  'occupational-safety': 'industrial',
  'fire-safety': 'fire',
  'electrical-safety': 'electrical',
  'first-aid': 'life',
  'civil-defense': 'resilience',
};

const SCENE_META: Readonly<Record<SceneId, { readonly label: string; readonly subtitle: string; readonly accent: string }>> = {
  hub: {
    label: 'Центр подготовки',
    subtitle: 'Синхронизация орбитального пространства и навигации',
    accent: 'var(--accent-primary)',
  },
  industrial: {
    label: 'Охрана труда',
    subtitle: 'Подготовка 3D-кабинета, схем участка и учебных материалов',
    accent: 'var(--world-industrial)',
  },
  fire: {
    label: 'Пожарная безопасность',
    subtitle: 'Загрузка модулей противопожарной подготовки',
    accent: 'var(--world-fire)',
  },
  electrical: {
    label: 'Электробезопасность',
    subtitle: 'Загрузка модулей электробезопасности',
    accent: 'var(--world-electrical)',
  },
  life: {
    label: 'Первая помощь',
    subtitle: 'Загрузка протоколов первой помощи',
    accent: 'var(--world-life)',
  },
  resilience: {
    label: 'ГО и ЧС',
    subtitle: 'Загрузка сценариев действий при чрезвычайных ситуациях',
    accent: 'var(--world-resilience)',
  },
};

function resolveSceneForPath(pathname: string): SceneId | null {
  if (pathname === '/') return 'hub';
  if (
    pathname.startsWith('/directions/occupational-safety') ||
    pathname.startsWith('/courses/workplace-risks-and-ppe') ||
    pathname.startsWith('/simulators/sim-ot')
  ) {
    return 'industrial';
  }
  return null;
}

interface TransitionState {
  readonly label: string;
  readonly subtitle: string;
  readonly accent: string;
  readonly expectedScene: SceneId | null;
  readonly startedAt: number;
  readonly closing: boolean;
}

const MIN_TRANSITION_MS = 460;
const MAX_TRANSITION_MS = 2200;
const CLOSE_FADE_MS = 320;

export function AppShell({ children }: { readonly children: ReactNode }) {
  const { effective, snapshot, storageNotice, updatePreferences, clearStorageNotice } = useAppState();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [transitionState, setTransitionState] = useState<TransitionState | null>(null);

  const headerRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const transitionRef = useRef<TransitionState | null>(null);
  const closeDelayTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const location = useLocation();
  const prevSceneRef = useRef<SceneId | null>(resolveSceneForPath(location.pathname));

  transitionRef.current = transitionState;

  const clearTransitionTimers = useCallback(() => {
    if (closeDelayTimerRef.current !== null) {
      window.clearTimeout(closeDelayTimerRef.current);
      closeDelayTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const beginClosingTransition = useCallback(() => {
    const active = transitionRef.current;
    if (!active || active.closing) return;

    const elapsed = performance.now() - active.startedAt;
    const waitMs = Math.max(0, MIN_TRANSITION_MS - elapsed);

    if (closeDelayTimerRef.current !== null) {
      window.clearTimeout(closeDelayTimerRef.current);
    }

    closeDelayTimerRef.current = window.setTimeout(() => {
      closeDelayTimerRef.current = null;
      setTransitionState((prev) => (prev ? { ...prev, closing: true } : null));
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = window.setTimeout(() => {
        hideTimerRef.current = null;
        setTransitionState(null);
      }, CLOSE_FADE_MS);
    }, waitMs);
  }, []);

  const startTransition = useCallback(
    (meta: { readonly label: string; readonly subtitle: string; readonly accent: string; readonly expectedScene: SceneId | null }) => {
      clearTransitionTimers();
      const next: TransitionState = {
        label: meta.label,
        subtitle: meta.subtitle,
        accent: meta.accent,
        expectedScene: meta.expectedScene,
        startedAt: performance.now(),
        closing: false,
      };
      transitionRef.current = next;
      setTransitionState(next);

      fallbackTimerRef.current = window.setTimeout(() => {
        fallbackTimerRef.current = null;
        beginClosingTransition();
      }, MAX_TRANSITION_MS);
    },
    [beginClosingTransition, clearTransitionTimers],
  );

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const nextScrolled = y > 18;
      setScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));

      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.max(0, Math.min(1, y / maxScroll));
      headerRef.current?.style.setProperty('--scroll-progress', ratio.toFixed(4));
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [location.pathname]);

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
    const nextScene = resolveSceneForPath(location.pathname);
    const prevScene = prevSceneRef.current;
    prevSceneRef.current = nextScene;

    if (!effective.webglEnabled || !effective.decorativeMotionAllowed) {
      clearTransitionTimers();
      setTransitionState(null);
      return;
    }

    if (nextScene && prevScene !== nextScene) {
      const current = transitionRef.current;
      if (!current || current.closing || current.expectedScene !== nextScene) {
        const meta = SCENE_META[nextScene];
        startTransition({
          label: meta.label,
          subtitle: meta.subtitle,
          accent: meta.accent,
          expectedScene: nextScene,
        });
      }
    } else if (!nextScene && transitionRef.current && !transitionRef.current.closing) {
      beginClosingTransition();
    }
  }, [
    location.pathname,
    effective.webglEnabled,
    effective.decorativeMotionAllowed,
    startTransition,
    beginClosingTransition,
    clearTransitionTimers,
  ]);

  useEffect(() => {
    if (!effective.webglEnabled || !effective.decorativeMotionAllowed) {
      clearTransitionTimers();
      setTransitionState(null);
      return undefined;
    }

    const unsubTransition = experienceBus.on('worldTransition', (payload) => {
      const expectedScene = DIRECTION_TO_SCENE[payload.directionId];
      const meta = SCENE_META[expectedScene];
      startTransition({
        label: payload.label,
        subtitle: meta.subtitle,
        accent: DIRECTION_ACCENTS[payload.directionId],
        expectedScene,
      });
    });

    const unsubSceneReady = experienceBus.on('sceneReady', ({ sceneId }) => {
      const active = transitionRef.current;
      if (!active || active.closing) return;
      if (active.expectedScene === null || sceneId === active.expectedScene || sceneId === null) {
        beginClosingTransition();
      }
    });

    return () => {
      unsubTransition();
      unsubSceneReady();
    };
  }, [
    effective.webglEnabled,
    effective.decorativeMotionAllowed,
    startTransition,
    beginClosingTransition,
    clearTransitionTimers,
  ]);

  useEffect(() => {
    return () => {
      clearTransitionTimers();
    };
  }, [clearTransitionTimers]);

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
    ? ({ '--transition-accent': transitionState.accent } as CSSProperties)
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
          className={
            transitionState.closing
              ? 'world-transition-veil is-closing no-print'
              : 'world-transition-veil no-print'
          }
          style={transitionStyle}
          aria-hidden="true"
        >
          <div className="world-transition-card">
            <div className="world-transition-orbit">
              <span className="world-transition-ring" />
              <BrandLogo size={54} />
            </div>
            <span className="hero-eyebrow" style={{ justifyContent: 'center' }}>
              Загрузка модуля
            </span>
            <strong className="world-transition-title">{transitionState.label}</strong>
            <span className="world-transition-sub">{transitionState.subtitle}</span>
            <span className="world-transition-bar">
              <span className="world-transition-bar-fill" />
            </span>
          </div>
        </div>
      )}

      <header
        ref={headerRef}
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

          <div className="header-dock">
            <button
              type="button"
              className="btn btn-ghost btn-nav-pill"
              aria-pressed={snapshot.preferences.soundEnabled}
              data-sound-live={effective.soundActive ? 'true' : 'false'}
              title="Атмосферное звуковое сопровождение"
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
              onClick={() => {
                const next = !snapshot.preferences.soundEnabled;
                void updatePreferences({ soundEnabled: next });
                if (next) experienceBus.emit('uiSound', 'click');
              }}
            >
              <span className="sound-eq" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </span>
              <span>{effective.soundActive ? 'Звук: ВКЛ' : 'Звук: ВЫКЛ'}</span>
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
              <span>{snapshot.preferences.focusMode ? 'FOCUS: ВКЛ' : 'FOCUS MODE'}</span>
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
              <span>Меню</span>
            </button>
          </div>
        </div>
        <div className="header-scroll-rail" aria-hidden="true" />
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
