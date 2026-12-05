import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import {
  audioManager,
  type AudioPlaybackStatus,
  type FrequencyBands,
} from '@/audio/audioManager';
import { BrandLogo } from '@/components/BrandLogo';
import { CustomCursor } from '@/components/CustomCursor';
import type { SceneId } from '@/core/contracts/engine';
import type { DirectionId, LessonProgressRecord } from '@/core/contracts/learning';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import {
  ALL_COURSES,
  ALL_DIRECTIONS,
  getAssessmentById,
  getCourseBySlug,
  getDirectionBySlug,
  getLessonBySlugs,
  getScenarioById,
} from '@/courses/catalog';

interface MenuItemMeta {
  readonly num: string;
  readonly to: string;
  readonly label: string;
  readonly tag: string;
  readonly description: string;
  readonly accent: string;
}

interface BreadcrumbItem {
  readonly label: string;
  readonly to?: string;
}

interface RouteBackContext {
  readonly backTo: string;
  readonly backLabel: string;
  readonly crumbs: readonly BreadcrumbItem[];
}

const MENU_LINKS: readonly MenuItemMeta[] = [
  {
    num: '01',
    to: '/',
    label: 'Главная — Центр подготовки',
    tag: 'Стартовый узел',
    description:
      'Обзор всех шести направлений безопасности, интерактивная карта освоения и быстрый переход к обучению.',
    accent: 'var(--accent-primary)',
  },
  {
    num: '02',
    to: '/directions/occupational-safety',
    label: 'Охрана труда',
    tag: 'Направление 01',
    description:
      'Базовая подготовка по выявлению рисков на рабочем месте, применению СИЗ и действиям до начала смены.',
    accent: 'var(--world-industrial)',
  },
  {
    num: '03',
    to: '/courses/workplace-risks-and-ppe',
    label: 'Учебные курсы и уроки',
    tag: 'Теоретический блок',
    description:
      'Структурированные уроки с разбором требований, примерами и блоками уточнения локальной специфики организации.',
    accent: 'var(--world-electrical)',
  },
  {
    num: '04',
    to: '/simulators/sim-ot-zone-check',
    label: 'Практический тренажёр',
    tag: 'Интерактивная практика',
    description:
      'Пошаговая отработка осмотра рабочей зоны, проверки СИЗ и остановки небезопасных работ в 3D или текстовом режиме.',
    accent: 'var(--world-life)',
  },
  {
    num: '05',
    to: '/tests/test-ot-risks-ppe',
    label: 'Проверка знаний',
    tag: 'Итоговая самопроверка',
    description:
      'Тестирование с контролем критических ошибок безопасности, разбором ответов и фиксацией результата в профиле.',
    accent: 'var(--world-fire)',
  },
  {
    num: '06',
    to: '/profile',
    label: 'Личный кабинет и прогресс',
    tag: 'Локальная статистика',
    description:
      'История прохождения уроков, тренажёров и тестов в браузере с экспортом и импортом прогресса в JSON.',
    accent: 'var(--world-resilience)',
  },
  {
    num: '07',
    to: '/settings',
    label: 'Настройки платформы',
    tag: 'Графика и доступность',
    description:
      'Управление уровнем графики WebGL, режимом FOCUS MODE, звуком, контрастностью и снижением движения.',
    accent: 'var(--world-process)',
  },
];

const DIRECTION_ACCENTS: Readonly<Record<DirectionId, string>> = {
  'occupational-safety': 'var(--world-industrial)',
  'fire-safety': 'var(--world-fire)',
  'electrical-safety': 'var(--world-electrical)',
  'first-aid': 'var(--world-life)',
  'civil-defense': 'var(--world-resilience)',
  'industrial-safety': 'var(--world-process)',
};

const DIRECTION_TO_SCENE: Readonly<Record<DirectionId, SceneId>> = {
  'occupational-safety': 'industrial',
  'fire-safety': 'fire',
  'electrical-safety': 'electrical',
  'first-aid': 'life',
  'civil-defense': 'resilience',
  'industrial-safety': 'process',
};

const SCENE_META: Readonly<
  Record<SceneId, { readonly label: string; readonly subtitle: string; readonly accent: string }>
> = {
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
  process: {
    label: 'Промышленная безопасность',
    subtitle: 'Загрузка модулей эксплуатации опасных производственных объектов',
    accent: 'var(--world-process)',
  },
};

function isLessonCompleted(record: LessonProgressRecord): boolean {
  return (
    record.status === 'completed' ||
    record.status === 'verified' ||
    record.status === 'assessment_passed' ||
    record.selfCheckPassed
  );
}

function resolveSceneForPath(pathname: string): SceneId | null {
  if (pathname === '/') return 'hub';
  if (
    pathname.startsWith('/directions/occupational-safety') ||
    pathname.startsWith('/courses/workplace-risks-and-ppe') ||
    pathname.startsWith('/courses/ot-briefings-and-internship') ||
    pathname.startsWith('/simulators/sim-ot')
  ) {
    return 'industrial';
  }
  return null;
}

function resolveMenuIndexForPath(pathname: string): number {
  const exact = MENU_LINKS.findIndex((item) => item.to === pathname);
  if (exact !== -1) return exact;
  if (pathname.startsWith('/courses/')) return 2;
  if (pathname.startsWith('/simulators/')) return 3;
  if (pathname.startsWith('/tests/')) return 4;
  if (pathname.startsWith('/directions/')) return 1;
  return 0;
}

function resolveBackContext(pathname: string): RouteBackContext | null {
  if (pathname === '/') return null;

  const lessonMatch = pathname.match(/^\/courses\/([^/]+)\/lessons\/([^/]+)$/);
  if (lessonMatch) {
    const courseSlug = lessonMatch[1] ?? '';
    const lessonSlug = lessonMatch[2] ?? '';
    const found = getLessonBySlugs(courseSlug, lessonSlug);
    const direction = found
      ? ALL_DIRECTIONS.find((d) => d.id === found.course.directionId)
      : undefined;

    return {
      backTo: `/courses/${courseSlug}`,
      backLabel: 'Назад к программе курса',
      crumbs: [
        { label: 'Главная', to: '/' },
        ...(direction
          ? [{ label: direction.title, to: `/directions/${direction.slug}` }]
          : []),
        { label: found?.course.title ?? 'Курс', to: `/courses/${courseSlug}` },
        { label: found?.lesson.title ?? 'Урок' },
      ],
    };
  }

  const courseMatch = pathname.match(/^\/courses\/([^/]+)$/);
  if (courseMatch) {
    const courseSlug = courseMatch[1] ?? '';
    const course = getCourseBySlug(courseSlug);
    const direction = course
      ? ALL_DIRECTIONS.find((d) => d.id === course.directionId)
      : ALL_DIRECTIONS.find((d) => d.id === 'occupational-safety');

    return {
      backTo: direction ? `/directions/${direction.slug}` : '/',
      backLabel: direction ? `Назад в «${direction.title}»` : 'На главную',
      crumbs: [
        { label: 'Главная', to: '/' },
        ...(direction
          ? [{ label: direction.title, to: `/directions/${direction.slug}` }]
          : []),
        { label: course?.title ?? 'Учебный курс' },
      ],
    };
  }

  const dirMatch = pathname.match(/^\/directions\/([^/]+)$/);
  if (dirMatch) {
    const dirSlug = dirMatch[1] ?? '';
    const direction = getDirectionBySlug(dirSlug);
    return {
      backTo: '/',
      backLabel: 'Назад на главную',
      crumbs: [
        { label: 'Главная', to: '/' },
        { label: direction?.title ?? 'Направление' },
      ],
    };
  }

  const simMatch = pathname.match(/^\/simulators\/([^/]+)$/);
  if (simMatch) {
    const simId = simMatch[1] ?? '';
    const spec = getScenarioById(simId);
    const course = spec ? ALL_COURSES.find((c) => c.id === spec.courseId) : undefined;
    const direction = course
      ? ALL_DIRECTIONS.find((d) => d.id === course.directionId)
      : ALL_DIRECTIONS.find((d) => d.id === 'occupational-safety');

    return {
      backTo: course ? `/courses/${course.slug}` : direction ? `/directions/${direction.slug}` : '/',
      backLabel: course ? 'Назад к курсу' : 'Назад в «Охрану труда»',
      crumbs: [
        { label: 'Главная', to: '/' },
        ...(direction
          ? [{ label: direction.title, to: `/directions/${direction.slug}` }]
          : []),
        ...(course ? [{ label: course.title, to: `/courses/${course.slug}` }] : []),
        { label: spec?.title ?? 'Практический тренажёр' },
      ],
    };
  }

  const testMatch = pathname.match(/^\/tests\/([^/]+)$/);
  if (testMatch) {
    const testId = testMatch[1] ?? '';
    const spec = getAssessmentById(testId);
    const course = spec ? ALL_COURSES.find((c) => c.id === spec.courseId) : undefined;
    const direction = course
      ? ALL_DIRECTIONS.find((d) => d.id === course.directionId)
      : ALL_DIRECTIONS.find((d) => d.id === 'occupational-safety');

    return {
      backTo: course ? `/courses/${course.slug}` : direction ? `/directions/${direction.slug}` : '/',
      backLabel: course ? 'Назад к курсу' : 'Назад в «Охрану труда»',
      crumbs: [
        { label: 'Главная', to: '/' },
        ...(direction
          ? [{ label: direction.title, to: `/directions/${direction.slug}` }]
          : []),
        ...(course ? [{ label: course.title, to: `/courses/${course.slug}` }] : []),
        { label: 'Проверка знаний' },
      ],
    };
  }

  if (pathname === '/profile') {
    return {
      backTo: '/',
      backLabel: 'Назад на главную',
      crumbs: [{ label: 'Главная', to: '/' }, { label: 'Личный кабинет и прогресс' }],
    };
  }

  if (pathname === '/settings') {
    return {
      backTo: '/',
      backLabel: 'Назад на главную',
      crumbs: [{ label: 'Главная', to: '/' }, { label: 'Настройки платформы' }],
    };
  }

  return {
    backTo: '/',
    backLabel: 'Назад на главную',
    crumbs: [{ label: 'Главная', to: '/' }],
  };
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
const REST_EQ_SCALE = 0.28;

export function AppShell({ children }: { readonly children: ReactNode }) {
  const { effective, snapshot, storageNotice, updatePreferences, clearStorageNotice } = useAppState();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeMenuIdx, setActiveMenuIdx] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [audioStatus, setAudioStatus] = useState<AudioPlaybackStatus>(() =>
    audioManager.getPlaybackStatus(),
  );
  const [transitionState, setTransitionState] = useState<TransitionState | null>(null);

  const headerRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const eqBarsRef = useRef<Array<HTMLSpanElement | null>>([null, null, null, null]);
  const transitionRef = useRef<TransitionState | null>(null);
  const closeDelayTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const location = useLocation();
  const navigationType = useNavigationType();
  const prevSceneRef = useRef<SceneId | null>(resolveSceneForPath(location.pathname));

  transitionRef.current = transitionState;

  const backContext = useMemo(() => resolveBackContext(location.pathname), [location.pathname]);

  const progressSummary = useMemo(() => {
    const completedLessons = Object.values(snapshot.lessons).filter(isLessonCompleted).length;
    const passedTests = snapshot.attempts.filter((a) => a.passed).length;
    const masteredDirections = new Set<DirectionId>();
    for (const attempt of snapshot.attempts) {
      if (attempt.passed && attempt.assessmentId.includes('ot')) {
        masteredDirections.add('occupational-safety');
      }
    }
    return {
      completedLessons,
      passedTests,
      masteredDirections,
    };
  }, [snapshot.lessons, snapshot.attempts]);

  useEffect(() => {
    return audioManager.subscribeStatus(setAudioStatus);
  }, []);

  useEffect(() => {
    if (navigationType !== 'POP') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [location.pathname, navigationType]);

  useEffect(() => {
    const bars = eqBarsRef.current;
    const setBars = (s0: number, s1: number, s2: number, s3: number) => {
      const vals = [s0, s1, s2, s3];
      for (let i = 0; i < 4; i += 1) {
        const el = bars[i];
        if (el) {
          el.style.transform = `scaleY(${vals[i]?.toFixed(3) ?? REST_EQ_SCALE})`;
        }
      }
    };

    if (audioStatus !== 'playing' || effective.reducedMotion || effective.focusMode) {
      setBars(
        audioStatus === 'playing' ? 0.55 : REST_EQ_SCALE,
        audioStatus === 'playing' ? 0.85 : REST_EQ_SCALE,
        audioStatus === 'playing' ? 0.65 : REST_EQ_SCALE,
        audioStatus === 'playing' ? 0.45 : REST_EQ_SCALE,
      );
      return undefined;
    }

    const rawBands: FrequencyBands = [0, 0, 0, 0];
    const smoothBands: FrequencyBands = [
      REST_EQ_SCALE,
      REST_EQ_SCALE,
      REST_EQ_SCALE,
      REST_EQ_SCALE,
    ];
    let rafId = 0;

    const tick = (nowMs: number) => {
      const hasSpectrum = audioManager.sampleFrequencyBands(rawBands);
      for (let i = 0; i < 4; i += 1) {
        let target: number;
        if (hasSpectrum) {
          target = 0.22 + (rawBands[i] ?? 0) * 0.86;
        } else {
          const t = nowMs * 0.004;
          const wave = Math.sin(t * (1.2 + i * 0.45) + i * 1.4) * 0.5 + 0.5;
          target = 0.28 + wave * 0.52;
        }
        const prev = smoothBands[i] ?? REST_EQ_SCALE;
        const rate = target > prev ? 0.42 : 0.18;
        smoothBands[i] = prev + (target - prev) * rate;
      }

      setBars(smoothBands[0], smoothBands[1], smoothBands[2], smoothBands[3]);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [audioStatus, effective.reducedMotion, effective.focusMode]);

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
    (meta: {
      readonly label: string;
      readonly subtitle: string;
      readonly accent: string;
      readonly expectedScene: SceneId | null;
    }) => {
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
      path.includes('ot-briefings') ||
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
    } else if (path.includes('industrial-safety')) {
      document.documentElement.dataset.world = 'process';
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
      setActiveMenuIdx(resolveMenuIndexForPath(location.pathname));
      dialog.showModal();
    } else if (!menuOpen && dialog.open) {
      dialog.close();
    }
  }, [menuOpen, location.pathname]);

  const handleSkipToMain = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const mainEl = mainRef.current ?? document.getElementById('main-content');
    if (!mainEl) return;

    const headerHeight = headerRef.current?.getBoundingClientRect().height ?? 0;
    const targetTop = Math.max(0, mainEl.getBoundingClientRect().top + window.scrollY - headerHeight - 8);
    window.scrollTo({
      top: targetTop,
      behavior: effective.reducedMotion ? 'auto' : 'smooth',
    });
    mainEl.focus({ preventScroll: true });
  };

  const handleCloseMenu = () => {
    setMenuOpen(false);
    triggerRef.current?.focus();
  };

  const handleSoundToggle = () => {
    if (snapshot.preferences.soundEnabled && audioStatus === 'awaiting-gesture') {
      audioManager.unlockFromUserGesture();
      experienceBus.emit('uiSound', 'click');
      return;
    }

    const next = !snapshot.preferences.soundEnabled;
    if (next) {
      audioManager.setEnabled(true);
      audioManager.unlockFromUserGesture();
    }
    void updatePreferences({ soundEnabled: next });
    if (next) experienceBus.emit('uiSound', 'click');
  };

  const handleScrollTop = () => {
    experienceBus.emit('uiSound', 'click');
    window.scrollTo({
      top: 0,
      behavior: effective.reducedMotion ? 'auto' : 'smooth',
    });
  };

  const soundButtonLabel =
    audioStatus === 'playing'
      ? 'Звук: ВКЛ'
      : audioStatus === 'awaiting-gesture'
        ? 'Звук: ждёт клик'
        : 'Звук: ВЫКЛ';

  const soundButtonTitle =
    audioStatus === 'awaiting-gesture'
      ? 'Браузер ждёт нажатие для запуска музыки — кликните, чтобы включить звук'
      : 'Атмосферное звуковое сопровождение';

  const isHome = location.pathname === '/';
  const currentMenuIdx = resolveMenuIndexForPath(location.pathname);
  const previewItem = MENU_LINKS[activeMenuIdx] ?? MENU_LINKS[0];
  const previewCardStyle = previewItem
    ? ({ '--menu-accent': previewItem.accent } as CSSProperties)
    : undefined;
  const transitionStyle: CSSProperties | undefined = transitionState
    ? ({ '--transition-accent': transitionState.accent } as CSSProperties)
    : undefined;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content" onClick={handleSkipToMain}>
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
              data-sound-state={audioStatus}
              title={soundButtonTitle}
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
              onClick={handleSoundToggle}
            >
              <span className="sound-eq" aria-hidden="true">
                <span
                  ref={(el) => {
                    eqBarsRef.current[0] = el;
                  }}
                />
                <span
                  ref={(el) => {
                    eqBarsRef.current[1] = el;
                  }}
                />
                <span
                  ref={(el) => {
                    eqBarsRef.current[2] = el;
                  }}
                />
                <span
                  ref={(el) => {
                    eqBarsRef.current[3] = el;
                  }}
                />
              </span>
              <span>{soundButtonLabel}</span>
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
              className="btn btn-ghost btn-nav-pill header-settings-link"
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
        <div className="menu-backdrop-glow" aria-hidden="true" />
        <div className="menu-inner">
          <div className="header-inner menu-top-bar">
            <span id="fullscreen-menu-title" className="brand-link">
              <BrandLogo size={36} />
              <span className="brand-stack">
                <span className="brand-main">НАВИГАЦИЯ</span>
                <span className="brand-sub">КОД БЕЗОПАСНОСТИ</span>
              </span>
            </span>
            <button
              type="button"
              className="btn btn-menu-close"
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
              onClick={handleCloseMenu}
            >
              <span>Закрыть (Esc)</span>
            </button>
          </div>

          <div className="menu-grid">
            <nav aria-label="Основная навигация">
              <ul className="menu-nav">
                {MENU_LINKS.map((item, idx) => {
                  const isCurrent = idx === currentMenuIdx;
                  const isFocused = idx === activeMenuIdx;
                  const itemStyle = {
                    '--item-index': idx,
                    '--menu-accent': item.accent,
                  } as CSSProperties;

                  return (
                    <li key={item.to} style={itemStyle}>
                      <Link
                        to={item.to}
                        className={isFocused ? 'menu-link is-highlighted' : 'menu-link'}
                        aria-current={isCurrent ? 'page' : undefined}
                        onMouseEnter={() => {
                          setActiveMenuIdx(idx);
                          experienceBus.emit('uiSound', 'hover');
                        }}
                        onFocus={() => setActiveMenuIdx(idx)}
                        onClick={() => {
                          experienceBus.emit('uiSound', 'click');
                          setMenuOpen(false);
                        }}
                      >
                        <span className="menu-index">{item.num}</span>
                        <span className="menu-link-label">{item.label}</span>
                        <span className="menu-link-arrow" aria-hidden="true">
                          →
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <aside className="menu-aside" aria-label="Обзор разделов и направлений">
              {previewItem && (
                <div className="menu-preview-card" style={previewCardStyle}>
                  <div className="menu-preview-head">
                    <span className="menu-preview-tag">
                      <span className="menu-preview-dot" aria-hidden="true" />
                      <span>{previewItem.tag}</span>
                    </span>
                    <span className="menu-preview-num" aria-hidden="true">
                      {previewItem.num}
                    </span>
                  </div>
                  <strong className="menu-preview-title">{previewItem.label}</strong>
                  <p className="menu-preview-desc">{previewItem.description}</p>
                </div>
              )}

              <div className="menu-directions-panel">
                <span className="menu-panel-kicker">Шесть направлений безопасности</span>
                <ul className="menu-directions-list">
                  {ALL_DIRECTIONS.map((dir) => {
                    const isMastered = progressSummary.masteredDirections.has(dir.id);
                    const rowStyle = { '--world-accent': dir.accentToken } as CSSProperties;

                    return (
                      <li key={dir.id} style={rowStyle}>
                        {dir.isEnabled ? (
                          <Link
                            to={`/directions/${dir.slug}`}
                            className="menu-direction-chip is-enabled"
                            onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
                            onClick={() => {
                              experienceBus.emit('uiSound', 'click');
                              setMenuOpen(false);
                            }}
                          >
                            <span className="menu-direction-dot" aria-hidden="true" />
                            <span className="menu-direction-name">{dir.title}</span>
                            <span className="menu-direction-state">
                              {isMastered ? 'Зачёт' : 'Открыто'}
                            </span>
                          </Link>
                        ) : (
                          <span className="menu-direction-chip">
                            <span className="menu-direction-dot" aria-hidden="true" />
                            <span className="menu-direction-name">{dir.title}</span>
                            <span className="menu-direction-state">Скоро</span>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="menu-stats-row">
                <div className="menu-stat-cell">
                  <span className="menu-stat-label">Уроков пройдено</span>
                  <strong className="menu-stat-value">{progressSummary.completedLessons}</strong>
                </div>
                <div className="menu-stat-cell">
                  <span className="menu-stat-label">Зачётов</span>
                  <strong className="menu-stat-value">{progressSummary.passedTests}</strong>
                </div>
                <div className="menu-stat-cell">
                  <span className="menu-stat-label">Графика</span>
                  <strong className="menu-stat-value">
                    {effective.focusMode ? 'FOCUS' : effective.qualityTier}
                  </strong>
                </div>
              </div>
            </aside>
          </div>

          <div className="menu-footer-bar">
            <p className="muted" style={{ margin: 0 }}>
              Знания, которые защищают жизнь и здоровье · Все материалы доступны с клавиатуры и
              без WebGL.
            </p>
            <span className="telemetry-chip">v0.7 SOLARIS GENESIS</span>
          </div>
        </div>
      </dialog>

      <main ref={mainRef} id="main-content" className="app-main" tabIndex={-1}>
        <div className="container">
          {backContext && (
            <nav className="route-back-bar no-print" aria-label="Навигация назад и путь раздела">
              <Link
                to={backContext.backTo}
                className="btn btn-ghost route-back-btn"
                onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
                onClick={() => experienceBus.emit('uiSound', 'click')}
              >
                <span className="route-back-arrow" aria-hidden="true">
                  ←
                </span>
                <span>{backContext.backLabel}</span>
              </Link>

              <ol className="route-breadcrumbs">
                {backContext.crumbs.map((crumb, idx) => {
                  const isLast = idx === backContext.crumbs.length - 1;
                  return (
                    <li key={`${crumb.label}-${idx}`} className="route-breadcrumb-item">
                      {idx > 0 && (
                        <span className="route-breadcrumb-sep" aria-hidden="true">
                          /
                        </span>
                      )}
                      {crumb.to && !isLast ? (
                        <Link
                          to={crumb.to}
                          className="route-breadcrumb-link"
                          onClick={() => experienceBus.emit('uiSound', 'click')}
                        >
                          {crumb.label}
                        </Link>
                      ) : (
                        <span className="route-breadcrumb-current" aria-current="page">
                          {crumb.label}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}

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
                Локальный ознакомительный режим · Без сбора персональных данных
              </span>
            </div>
          </div>

          <div className="footer-telemetry" aria-label="Статус сборки платформы">
            <span className="telemetry-chip telemetry-chip-live">
              <span className="telemetry-beacon" aria-hidden="true" />
              <span>v0.7 SOLARIS GENESIS · ТЕСТ</span>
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
