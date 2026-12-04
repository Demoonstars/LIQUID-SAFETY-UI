import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppState } from '@/core/state/AppStateContext';
import { getLessonById, getLessonBySlugs } from '@/courses/catalog';

const BASE_TOC_ITEMS = [
  { id: 'sec-goal', label: '1. Учебная цель' },
  { id: 'sec-explain', label: '2. Теоретическая основа' },
  { id: 'sec-demo', label: '3. Алгоритм действий' },
  { id: 'sec-mistake', label: '4. Типичная ошибка' },
  { id: 'sec-case', label: '5. Разбор ситуации' },
  { id: 'sec-org', label: '6. Особенности организации' },
  { id: 'sec-check', label: '7. Самопроверка' },
  { id: 'sec-summary', label: '8. Краткая памятка' },
] as const;

export function LessonPage() {
  const { courseSlug = '', lessonSlug = '' } = useParams();
  const found = getLessonBySlugs(courseSlug, lessonSlug);
  const { snapshot, effective, upsertLessonProgress, updatePreferences } = useAppState();
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [checked, setChecked] = useState(false);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  const lesson = found?.lesson;
  const course = found?.course;
  const existingProgress = lesson ? snapshot.lessons[lesson.id] : undefined;

  const tocItems = useMemo(
    () =>
      BASE_TOC_ITEMS.filter(
        (item) => item.id !== 'sec-org' || Boolean(lesson?.organizationScopeNote),
      ),
    [lesson?.organizationScopeNote],
  );

  const nextLesson = useMemo(() => {
    if (!course || !lesson) return null;
    const allIds = course.modules.flatMap((mod) => mod.lessonIds);
    const idx = allIds.indexOf(lesson.id);
    if (idx === -1 || idx + 1 >= allIds.length) return null;
    const nextId = allIds[idx + 1];
    return nextId ? getLessonById(nextId) ?? null : null;
  }, [course, lesson]);

  useEffect(() => {
    setSelectedOption('');
    setChecked(false);
    setMobileTocOpen(false);
  }, [lesson?.id]);

  useEffect(() => {
    if (!lesson || existingProgress) return;
    void upsertLessonProgress({
      lessonId: lesson.id,
      lessonVersion: lesson.lessonVersion,
      status: 'viewed',
      selfCheckPassed: false,
      bookmarked: false,
      updatedAt: new Date().toISOString(),
    });
  }, [lesson, existingProgress, upsertLessonProgress]);

  if (!lesson || !course) {
    return (
      <section className="reading-surface stack-md">
        <h1>Урок не найден</h1>
        <Link to="/" className="btn btn-primary">
          На главную
        </Link>
      </section>
    );
  }

  const isCorrect = selectedOption === lesson.selfCheck.correctOptionId;

  const scrollToSection = (sectionId: string) => {
    setMobileTocOpen(false);
    const section = document.getElementById(sectionId);
    if (!section) return;

    const headerHeight =
      document.querySelector('header.app-header')?.getBoundingClientRect().height ?? 76;
    const targetTop = Math.max(
      0,
      section.getBoundingClientRect().top + window.scrollY - headerHeight - 16,
    );

    window.scrollTo({
      top: targetTop,
      behavior: effective.reducedMotion ? 'auto' : 'smooth',
    });

    const heading = section.querySelector<HTMLElement>('h2, strong');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    } else {
      section.focus({ preventScroll: true });
    }
  };

  const handleSelfCheckSubmit = () => {
    if (!selectedOption) return;
    setChecked(true);
    void upsertLessonProgress({
      lessonId: lesson.id,
      lessonVersion: lesson.lessonVersion,
      status: isCorrect ? 'completed' : existingProgress?.status ?? 'viewed',
      selfCheckPassed: isCorrect || Boolean(existingProgress?.selfCheckPassed),
      bookmarked: Boolean(existingProgress?.bookmarked),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleBookmark = () => {
    void upsertLessonProgress({
      lessonId: lesson.id,
      lessonVersion: lesson.lessonVersion,
      status: existingProgress?.status ?? 'viewed',
      selfCheckPassed: Boolean(existingProgress?.selfCheckPassed),
      bookmarked: !existingProgress?.bookmarked,
      updatedAt: new Date().toISOString(),
    });
  };

  const primarySimulatorId = course.simulatorIds[0];

  return (
    <div className="lesson-layout">
      <aside
        className="reading-surface lesson-toc lesson-toc-desktop no-print"
        aria-label="Оглавление урока"
      >
        <strong style={{ display: 'block', marginBottom: '12px' }}>Оглавление урока</strong>
        <ul className="toc-list">
          {tocItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="toc-btn"
                onClick={() => scrollToSection(item.id)}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>

        <div className="stack-md" style={{ marginTop: '16px' }}>
          <button
            type="button"
            className="btn btn-ghost"
            aria-pressed={snapshot.preferences.focusMode}
            onClick={() => void updatePreferences({ focusMode: !snapshot.preferences.focusMode })}
          >
            {snapshot.preferences.focusMode
              ? 'Выйти из спокойного чтения'
              : 'Режим спокойного чтения'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleToggleBookmark}>
            {existingProgress?.bookmarked ? 'В закладках ★' : 'Добавить в закладки ☆'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
            Версия для печати
          </button>
          <Link to={`/courses/${course.slug}`} className="btn">
            К программе курса
          </Link>
        </div>
      </aside>

      <article className="reading-surface stack-lg">
        <header className="stack-md">
          <div className="btn-row" style={{ alignItems: 'center' }}>
            <span className="badge">Урок · v{lesson.lessonVersion}</span>
            <span className={existingProgress?.status === 'completed' ? 'badge badge-ok' : 'badge'}>
              {existingProgress?.status === 'completed' ? 'Освоен' : 'В процессе'}
            </span>
            <button
              type="button"
              className="btn btn-ghost lesson-header-bookmark no-print"
              onClick={handleToggleBookmark}
            >
              {existingProgress?.bookmarked ? 'В закладках ★' : 'В закладки ☆'}
            </button>
          </div>
          <h1 style={{ margin: 0 }}>{lesson.title}</h1>

          <div className="lesson-toc-mobile no-print">
            <button
              type="button"
              className="btn btn-ghost lesson-toc-toggle"
              aria-expanded={mobileTocOpen}
              aria-controls="mobile-lesson-toc-panel"
              onClick={() => setMobileTocOpen((prev) => !prev)}
            >
              <span>Оглавление и действия ({tocItems.length} разделов)</span>
              <span aria-hidden="true">{mobileTocOpen ? '▲' : '▼'}</span>
            </button>

            {mobileTocOpen && (
              <div id="mobile-lesson-toc-panel" className="lesson-toc-mobile-panel stack-md">
                <ul className="toc-list">
                  {tocItems.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="toc-btn"
                        onClick={() => scrollToSection(item.id)}
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    aria-pressed={snapshot.preferences.focusMode}
                    onClick={() =>
                      void updatePreferences({ focusMode: !snapshot.preferences.focusMode })
                    }
                  >
                    {snapshot.preferences.focusMode
                      ? 'Выйти из спокойного чтения'
                      : 'Спокойное чтение'}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
                    Печать
                  </button>
                  <Link to={`/courses/${course.slug}`} className="btn">
                    К программе курса
                  </Link>
                </div>
              </div>
            )}
          </div>
        </header>

        <section id="sec-goal" tabIndex={-1} className="reading-prose lesson-anchor-target">
          <h2>1. Учебная цель</h2>
          <p>{lesson.learningObjective}</p>
        </section>

        <section
          id="sec-explain"
          tabIndex={-1}
          className="reading-prose stack-md lesson-anchor-target"
        >
          <h2>2. Теоретическая основа</h2>
          {lesson.explanation.map((block) => (
            <div key={block.heading}>
              <h3>{block.heading}</h3>
              {block.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          ))}
        </section>

        <section id="sec-demo" tabIndex={-1} className="panel reading-prose lesson-anchor-target">
          <h2 style={{ margin: 0 }}>3. {lesson.demonstration.title}</h2>
          <ol style={{ margin: 0, paddingLeft: '1.3rem' }}>
            {lesson.demonstration.steps.map((step) => (
              <li key={step} style={{ marginBottom: '6px' }}>
                {step}
              </li>
            ))}
          </ol>
          <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
            {lesson.demonstration.visualCaption}
          </p>
        </section>

        <section
          id="sec-mistake"
          tabIndex={-1}
          className="panel reading-prose lesson-anchor-target"
        >
          <h2 style={{ margin: 0 }}>4. Типичная ошибка</h2>
          <p style={{ margin: 0 }}>
            <strong>Заблуждение:</strong> {lesson.commonMistake.myth}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Риск:</strong> {lesson.commonMistake.risk}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Правильное действие:</strong> {lesson.commonMistake.correctAction}
          </p>
        </section>

        <section id="sec-case" tabIndex={-1} className="panel reading-prose lesson-anchor-target">
          <h2 style={{ margin: 0 }}>5. Разбор производственной ситуации</h2>
          <p style={{ margin: 0 }}>
            <strong>Ситуация:</strong> {lesson.practicalCase.situation}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Анализ:</strong> {lesson.practicalCase.analysis}
          </p>
          <p style={{ margin: 0 }}>
            <strong>Вывод:</strong> {lesson.practicalCase.takeaway}
          </p>
        </section>

        {lesson.organizationScopeNote && (
          <section
            id="sec-org"
            tabIndex={-1}
            className="org-scope-callout reading-prose lesson-anchor-target"
          >
            <strong style={{ color: 'var(--accent-primary)' }}>
              6. Особенности вашей организации и рабочего места
            </strong>
            <p style={{ margin: 0 }}>{lesson.organizationScopeNote}</p>
          </section>
        )}

        <section
          id="sec-check"
          tabIndex={-1}
          className="panel reading-prose no-print lesson-anchor-target"
        >
          <h2 style={{ margin: 0 }}>7. Самопроверка</h2>
          <p style={{ margin: 0 }}>{lesson.selfCheck.prompt}</p>
          <div className="stack-md" role="radiogroup" aria-label="Варианты ответа">
            {lesson.selfCheck.options.map((opt) => (
              <label key={opt.id} className="option-card">
                <input
                  type="radio"
                  name="lesson-self-check"
                  value={opt.id}
                  checked={selectedOption === opt.id}
                  onChange={() => {
                    setSelectedOption(opt.id);
                    setChecked(false);
                  }}
                />
                <span>{opt.text}</span>
              </label>
            ))}
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!selectedOption}
              onClick={handleSelfCheckSubmit}
            >
              Проверить ответ
            </button>
          </div>
          {checked && (
            <div role="status" aria-live="polite" className="panel">
              <strong
                style={{ color: isCorrect ? 'var(--status-success)' : 'var(--status-danger)' }}
              >
                {isCorrect
                  ? 'Верно! Урок отмечен как завершённый.'
                  : 'Неверно — изучите пояснение и попробуйте снова.'}
              </strong>
              <p style={{ margin: 0 }}>{lesson.selfCheck.explanation}</p>
            </div>
          )}
        </section>

        <section id="sec-summary" tabIndex={-1} className="reading-prose lesson-anchor-target">
          <h2>8. Краткая памятка</h2>
          <ul>
            {lesson.keyTakeaways.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <div className="btn-row no-print">
          {nextLesson && (
            <Link
              to={`/courses/${course.slug}/lessons/${nextLesson.slug}`}
              className="btn btn-primary"
            >
              Следующий урок: {nextLesson.title} →
            </Link>
          )}
          {primarySimulatorId && (
            <Link
              to={`/simulators/${primarySimulatorId}`}
              className={nextLesson ? 'btn' : 'btn btn-primary'}
            >
              Закрепить в тренажёре →
            </Link>
          )}
          <Link
            to={`/tests/${course.assessmentId}`}
            className={!nextLesson && !primarySimulatorId ? 'btn btn-primary' : 'btn'}
          >
            Перейти к тестированию
          </Link>
        </div>
      </article>
    </div>
  );
}
