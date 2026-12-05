import { useEffect, useMemo, useRef, type CSSProperties, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Direction, DirectionId, LessonProgressRecord } from '@/core/contracts/learning';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import { ALL_COURSES, ALL_DIRECTIONS, getLessonById } from '@/courses/catalog';

const OT_DEMO_COURSE_SLUG = 'workplace-risks-and-ppe';

function isLessonDone(rec: LessonProgressRecord | undefined): boolean {
  if (!rec) return false;
  return (
    rec.status === 'completed' ||
    rec.status === 'verified' ||
    rec.status === 'assessment_passed' ||
    rec.selfCheckPassed
  );
}

export function HomePage() {
  const { snapshot, effective } = useAppState();
  const navigate = useNavigate();
  const navTimerRef = useRef<number | null>(null);

  const hasProgress =
    Object.keys(snapshot.lessons).length > 0 ||
    snapshot.attempts.length > 0 ||
    Object.keys(snapshot.scenarios).length > 0;

  const continueTarget = useMemo(() => {
    const records = Object.values(snapshot.lessons).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    );

    const incompleteRecord = records.find((rec) => !isLessonDone(rec));
    if (incompleteRecord) {
      const lesson = getLessonById(incompleteRecord.lessonId);
      const course = lesson
        ? ALL_COURSES.find((c) => c.id === lesson.courseId) ?? null
        : null;
      if (lesson && course) {
        return {
          to: `/courses/${course.slug}/lessons/${lesson.slug}`,
          title: `Вернуться к уроку «${lesson.title}»`,
        };
      }
    }

    const latestRecord = records[0];
    if (latestRecord) {
      const latestLesson = getLessonById(latestRecord.lessonId);
      const course = latestLesson
        ? ALL_COURSES.find((c) => c.id === latestLesson.courseId) ?? null
        : null;
      if (course) {
        const orderedIds = course.modules.flatMap((mod) => mod.lessonIds);
        const nextUnfinishedId = orderedIds.find((id) => !isLessonDone(snapshot.lessons[id]));
        if (nextUnfinishedId) {
          const nextLesson = getLessonById(nextUnfinishedId);
          if (nextLesson) {
            return {
              to: `/courses/${course.slug}/lessons/${nextLesson.slug}`,
              title: `Перейти к следующему уроку «${nextLesson.title}»`,
            };
          }
        }

        const primarySimId = course.simulatorIds[0];
        if (primarySimId) {
          const simRun = snapshot.scenarios[primarySimId];
          if (!simRun || simRun.outcome !== 'success') {
            return {
              to: `/simulators/${primarySimId}`,
              title: 'Перейти к практическому тренажёру курса',
            };
          }
        }

        const passedCourseTest = snapshot.attempts.some(
          (att) => att.assessmentId === course.assessmentId && att.passed,
        );
        if (!passedCourseTest) {
          return {
            to: `/tests/${course.assessmentId}`,
            title: 'Перейти к проверке знаний курса',
          };
        }

        return {
          to: `/courses/${course.slug}`,
          title: `Повторить материалы курса «${course.title}»`,
        };
      }
    }

    const unfinishedScenario = Object.entries(snapshot.scenarios).find(
      ([, run]) => !run.finished || run.outcome !== 'success',
    );
    if (unfinishedScenario) {
      return {
        to: `/simulators/${unfinishedScenario[0]}`,
        title: 'Вернуться в практический тренажёр',
      };
    }

    return {
      to: '/directions/occupational-safety',
      title: 'Открыть программы направления «Охрана труда»',
    };
  }, [snapshot.lessons, snapshot.scenarios, snapshot.attempts]);

  const completedDirections = useMemo(() => {
    const done = new Set<DirectionId>();
    for (const attempt of snapshot.attempts) {
      if (attempt.passed && attempt.assessmentId.includes('ot')) {
        done.add('occupational-safety');
      }
    }
    return done;
  }, [snapshot.attempts]);

  useEffect(() => {
    return () => {
      experienceBus.emit('directionHover', null);
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const scrollToDirections = () => {
    experienceBus.emit('uiSound', 'click');
    document.getElementById('directions-grid')?.scrollIntoView({
      behavior: effective.reducedMotion ? 'auto' : 'smooth',
    });
  };

  const handleEnterDirection = (dir: Direction) => {
    experienceBus.emit('uiSound', 'click');
    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
    }

    if (effective.webglEnabled && effective.decorativeMotionAllowed) {
      experienceBus.emit('worldTransition', {
        directionId: dir.id,
        label: dir.title,
      });
      navTimerRef.current = window.setTimeout(() => {
        navigate(`/directions/${dir.slug}`);
      }, 380);
    } else {
      navigate(`/directions/${dir.slug}`);
    }
  };

  const handleCardPointerMove = (event: MouseEvent<HTMLElement>) => {
    if (!effective.decorativeMotionAllowed) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    event.currentTarget.style.setProperty('--pointer-x', `${x.toFixed(1)}px`);
    event.currentTarget.style.setProperty('--pointer-y', `${y.toFixed(1)}px`);
  };

  const handleCardPointerLeave = (event: MouseEvent<HTMLElement>) => {
    experienceBus.emit('directionHover', null);
    event.currentTarget.style.setProperty('--pointer-x', '50%');
    event.currentTarget.style.setProperty('--pointer-y', '0%');
  };

  return (
    <div className="stack-lg">
      <section className="hero hero-stage" aria-labelledby="hero-heading">
        <div className="hero-content">
          <div className="reveal-line">
            <span className="hero-eyebrow-pill">
              <span className="hero-eyebrow-dot" aria-hidden="true" />
              <span>Код безопасности · Платформа подготовки</span>
            </span>
          </div>

          <h1 id="hero-heading" className="hero-title">
            <span className="hero-line reveal-line reveal-delay-1">
              <span className="hero-word-bright">Безопасность</span>
            </span>{' '}
            <span className="hero-line reveal-line reveal-delay-2">
              <span className="hero-word-bright">начинается со </span>
              <span className="hero-highlight">знаний.</span>
            </span>
          </h1>

          <p className="hero-subtitle reveal-line reveal-delay-3">
            Интерактивная образовательная среда для формирования практических навыков охраны труда,
            пожарной, электро- и промышленной безопасности, оказания первой помощи и действий при
            чрезвычайных ситуациях.
          </p>

          <div className="btn-row reveal-line reveal-delay-3">
            <Link
              to={`/courses/${OT_DEMO_COURSE_SLUG}`}
              className="btn btn-primary"
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
              onClick={() => experienceBus.emit('uiSound', 'click')}
            >
              Начать обучение
            </Link>
            <button
              type="button"
              className="btn"
              onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
              onClick={scrollToDirections}
            >
              Выбрать направление
            </button>
            {hasProgress && (
              <>
                <Link
                  to={continueTarget.to}
                  title={continueTarget.title}
                  className="btn btn-ghost"
                  onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
                  onClick={() => experienceBus.emit('uiSound', 'click')}
                >
                  Продолжить обучение
                </Link>
                <Link
                  to="/profile"
                  className="btn btn-ghost"
                  onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
                  onClick={() => experienceBus.emit('uiSound', 'click')}
                >
                  Мой прогресс
                </Link>
              </>
            )}
          </div>

          <div
            className="hero-meta-strip reveal-line reveal-delay-4"
            aria-label="Особенности платформы"
          >
            <span className="hero-meta-item">
              <span className="hero-meta-dot" aria-hidden="true" />
              Доступно: Охрана труда (5 разделов в разработке)
            </span>
            <span className="hero-meta-item">
              <span className="hero-meta-dot" aria-hidden="true" />
              Курсы, тренажёры и тесты
            </span>
            <span className="hero-meta-item">
              <span className="hero-meta-dot" aria-hidden="true" />
              Доступно без WebGL
            </span>
          </div>
        </div>

        <button
          type="button"
          className="scroll-cue no-print"
          onMouseEnter={() => experienceBus.emit('uiSound', 'hover')}
          onClick={scrollToDirections}
        >
          <span className="scroll-cue-label">К направлениям подготовки</span>
          <span className="scroll-cue-orb" aria-hidden="true">
            <svg
              className="scroll-cue-svg"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
            >
              <path
                className="scroll-chev scroll-chev-top"
                d="M3.75 4.75L8 8.75L12.25 4.75"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                className="scroll-chev scroll-chev-bottom"
                d="M3.75 8.75L8 12.75L12.25 8.75"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </button>
      </section>

      <section
        id="directions-grid"
        aria-labelledby="directions-heading"
        className="stack-md directions-section"
      >
        <div className="section-bar">
          <div className="section-bar-heading">
            <span className="section-kicker">Каталог направлений</span>
            <h2 id="directions-heading" className="section-bar-title">
              Направления подготовки
            </h2>
          </div>
          <span className="section-status-pill">
            <span className="status-beacon" aria-hidden="true" />
            <span>
              {effective.focusMode
                ? 'FOCUS MODE активен'
                : `Шесть направлений · Режим графики: ${effective.qualityTier}`}
            </span>
          </span>
        </div>

        <div className="directions-grid-6">
          {ALL_DIRECTIONS.map((dir) => {
            const cardStyle = { '--world-accent': dir.accentToken } as CSSProperties;
            const isMastered = completedDirections.has(dir.id);

            return (
              <article
                key={dir.id}
                className="panel panel-accent panel-interactive"
                style={cardStyle}
                onMouseEnter={() => {
                  experienceBus.emit('directionHover', dir.id);
                  experienceBus.emit('uiSound', 'hover');
                }}
                onMouseMove={handleCardPointerMove}
                onMouseLeave={handleCardPointerLeave}
                onFocus={() => experienceBus.emit('directionHover', dir.id)}
                onBlur={() => experienceBus.emit('directionHover', null)}
              >
                <div className="direction-card-head">
                  <span className={dir.isEnabled ? 'badge badge-world' : 'badge'}>
                    <span className="badge-beacon" aria-hidden="true" />
                    <span className="badge-label">
                      {dir.isEnabled ? dir.worldTitle : `${dir.worldTitle} · Скоро`}
                    </span>
                  </span>
                  <span
                    className={
                      dir.isEnabled
                        ? 'direction-orbit-glyph is-active'
                        : 'direction-orbit-glyph'
                    }
                    aria-hidden="true"
                  >
                    <span className="direction-orbit-sat" />
                  </span>
                </div>

                <h3 className="direction-card-title">{dir.title}</h3>
                <p className="direction-card-summary">{dir.summary}</p>

                <div className="direction-card-footer">
                  {dir.isEnabled ? (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleEnterDirection(dir)}
                    >
                      Открыть направление
                    </button>
                  ) : (
                    <button type="button" className="btn" disabled>
                      Подготовка модулей
                    </button>
                  )}

                  <span
                    className="direction-state-tag"
                    data-mastered={isMastered ? 'true' : undefined}
                  >
                    <span className="direction-state-dot" aria-hidden="true" />
                    {isMastered ? 'Тест пройден' : dir.isEnabled ? 'Доступно' : 'В разработке'}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
