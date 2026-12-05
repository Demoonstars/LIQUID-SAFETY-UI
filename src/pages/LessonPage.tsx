import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { voiceNarrator } from '@/audio/voiceNarrator';
import { VoiceReadButton } from '@/components/VoiceReadButton';
import type { Lesson, LessonDeepDiveBlock } from '@/core/contracts/learning';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import { getLessonById, getLessonBySlugs, getNormativeRefs } from '@/courses/catalog';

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

function buildInitialDeepDiveState(
  deepDives: ReadonlyArray<{ readonly id: string; readonly defaultOpen?: boolean }> | undefined,
): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  if (!deepDives) return map;
  for (const item of deepDives) {
    map[item.id] = Boolean(item.defaultOpen);
  }
  return map;
}

function buildDeepDiveSpeechText(block: LessonDeepDiveBlock): string {
  const parts: string[] = [block.title];
  if (block.paragraphs) {
    parts.push(...block.paragraphs);
  }
  if (block.bullets) {
    parts.push(...block.bullets);
  }
  if (block.comparisonTable) {
    const tbl = block.comparisonTable;
    parts.push(tbl.title);
    for (const row of tbl.rows) {
      const cells = row
        .map((cell, idx) => {
          const col = tbl.columns[idx] ?? '';
          return col ? `${col}: ${cell}` : cell;
        })
        .join('. ');
      parts.push(cells);
    }
    if (tbl.footnote) {
      parts.push(tbl.footnote);
    }
  }
  if (block.legalNote) {
    parts.push(`Правовая основа: ${block.legalNote}`);
  }
  return parts.join('. ');
}

function buildLessonSpeechMap(lesson: Lesson) {
  const goal = `Учебная цель. ${lesson.learningObjective}`;
  const explain = lesson.explanation
    .map((b) => `${b.heading}. ${b.paragraphs.join(' ')}`)
    .join(' ');
  const demo = `${lesson.demonstration.title}. ${lesson.demonstration.steps
    .map((s, idx) => `Шаг ${idx + 1}. ${s}`)
    .join(' ')} ${lesson.demonstration.visualCaption}`;
  const mistake = `Типичная ошибка. Заблуждение: ${lesson.commonMistake.myth} Риск: ${lesson.commonMistake.risk} Правильное действие: ${lesson.commonMistake.correctAction}`;
  const practicalCase = `Разбор производственной ситуации. Ситуация: ${lesson.practicalCase.situation} Анализ: ${lesson.practicalCase.analysis} Вывод: ${lesson.practicalCase.takeaway}`;
  const org = lesson.organizationScopeNote
    ? `Особенности вашей организации и рабочего места. ${lesson.organizationScopeNote}`
    : '';
  const summary = `Краткая памятка. ${lesson.keyTakeaways.join(' ')}`;
  const full = [lesson.title, goal, explain, demo, mistake, practicalCase, org, summary]
    .filter(Boolean)
    .join(' ');

  return { goal, explain, demo, mistake, practicalCase, org, summary, full };
}

export function LessonPage() {
  const { courseSlug = '', lessonSlug = '' } = useParams();
  const found = getLessonBySlugs(courseSlug, lessonSlug);
  const { snapshot, effective, upsertLessonProgress, updatePreferences } = useAppState();
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [checked, setChecked] = useState(false);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [openDeepDives, setOpenDeepDives] = useState<Record<string, boolean>>(() =>
    buildInitialDeepDiveState(found?.lesson.deepDives),
  );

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

  const normativeRefs = useMemo(
    () => (lesson ? getNormativeRefs(lesson.normativeRefIds) : []),
    [lesson],
  );

  const speechMap = useMemo(() => (lesson ? buildLessonSpeechMap(lesson) : null), [lesson]);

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
    setOpenDeepDives(buildInitialDeepDiveState(lesson?.deepDives));
    voiceNarrator.stop();
    return () => {
      voiceNarrator.stop();
    };
  }, [lesson?.id, lesson?.deepDives]);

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

  if (!lesson || !course || !speechMap) {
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
  const deepDives = lesson.deepDives ?? [];
  const allDeepDivesOpen =
    deepDives.length > 0 && deepDives.every((block) => Boolean(openDeepDives[block.id]));

  const toggleDeepDive = (id: string) => {
    experienceBus.emit('uiSound', 'click');
    setOpenDeepDives((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAllDeepDives = () => {
    experienceBus.emit('uiSound', 'click');
    const nextValue = !allDeepDivesOpen;
    const nextMap: Record<string, boolean> = {};
    for (const item of deepDives) {
      nextMap[item.id] = nextValue;
    }
    setOpenDeepDives(nextMap);
  };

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
    experienceBus.emit('uiSound', isCorrect ? 'success' : 'warn');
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
    experienceBus.emit('uiSound', 'click');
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
            <span className="badge">~{lesson.durationMinutes} мин</span>
            <span className={existingProgress?.status === 'completed' ? 'badge badge-ok' : 'badge'}>
              {existingProgress?.status === 'completed' ? 'Освоен' : 'В процессе'}
            </span>
            <VoiceReadButton
              clipId={`${lesson.id}__full`}
              text={speechMap.full}
              label="Слушать весь урок"
              ariaLabel={`Озвучить весь урок: ${lesson.title}`}
              compact
            />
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
          <div className="section-voice-head">
            <h2 style={{ margin: 0 }}>1. Учебная цель</h2>
            <VoiceReadButton
              clipId={`${lesson.id}__goal`}
              text={speechMap.goal}
              ariaLabel="Озвучить раздел: Учебная цель"
              compact
            />
          </div>
          <p>{lesson.learningObjective}</p>
        </section>

        <section
          id="sec-explain"
          tabIndex={-1}
          className="reading-prose stack-md lesson-anchor-target"
        >
          <div className="section-voice-head">
            <h2 style={{ margin: 0 }}>2. Теоретическая основа</h2>
            <VoiceReadButton
              clipId={`${lesson.id}__explain`}
              text={speechMap.explain}
              ariaLabel="Озвучить раздел: Теоретическая основа"
              compact
            />
          </div>
          {lesson.explanation.map((block) => (
            <div key={block.heading}>
              <h3>{block.heading}</h3>
              {block.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          ))}

          {deepDives.length > 0 && (
            <div className="deep-dive-stack">
              <div className="deep-dive-toolbar">
                <div className="deep-dive-toolbar-copy">
                  <strong>Подробные разборы, сравнения и правовые нюансы</strong>
                  <span className="muted" style={{ fontSize: '0.86rem' }}>
                    Раскройте нужную тему, чтобы изучить детали, таблицы и прослушать озвучку блока.
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost deep-dive-all-btn no-print"
                  onClick={toggleAllDeepDives}
                >
                  {allDeepDivesOpen ? 'Свернуть все' : `Раскрыть все (${deepDives.length})`}
                </button>
              </div>

              {deepDives.map((block) => {
                const isOpen = Boolean(openDeepDives[block.id]);
                const bodyId = `deep-dive-body-${block.id}`;
                const blockSpeech = buildDeepDiveSpeechText(block);

                return (
                  <div
                    key={block.id}
                    className={isOpen ? 'deep-dive-card is-open' : 'deep-dive-card'}
                  >
                    <button
                      type="button"
                      className="deep-dive-trigger"
                      aria-expanded={isOpen}
                      aria-controls={bodyId}
                      onClick={() => toggleDeepDive(block.id)}
                    >
                      <span className="deep-dive-trigger-main">
                        <span className="deep-dive-tag">{block.tag}</span>
                        <span className="deep-dive-title">{block.title}</span>
                        <span className="deep-dive-summary">{block.summary}</span>
                      </span>
                      <span className="deep-dive-chevron" aria-hidden="true">
                        {isOpen ? '−' : '+'}
                      </span>
                    </button>

                    {isOpen && (
                      <div id={bodyId} className="deep-dive-body stack-md">
                        <div className="deep-dive-voice-bar">
                          <VoiceReadButton
                            clipId={`${lesson.id}__dd__${block.id}`}
                            text={blockSpeech}
                            label="Озвучить разбор"
                            ariaLabel={`Озвучить подробный разбор: ${block.title}`}
                            compact
                          />
                        </div>

                        {block.paragraphs?.map((p) => (
                          <p key={p} style={{ margin: 0 }}>
                            {p}
                          </p>
                        ))}

                        {block.bullets && block.bullets.length > 0 && (
                          <ul className="deep-dive-bullets">
                            {block.bullets.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                        )}

                        {block.comparisonTable && (
                          <div className="comparison-table-block">
                            <div className="comparison-table-header">
                              <strong>{block.comparisonTable.title}</strong>
                              {block.comparisonTable.subtitle && (
                                <span className="muted" style={{ fontSize: '0.84rem' }}>
                                  {block.comparisonTable.subtitle}
                                </span>
                              )}
                            </div>
                            <div
                              className="table-scroll-wrap"
                              role="region"
                              aria-label={block.comparisonTable.title}
                              tabIndex={0}
                            >
                              <table className="comparison-table">
                                <thead>
                                  <tr>
                                    {block.comparisonTable.columns.map((col) => (
                                      <th key={col} scope="col">
                                        {col}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {block.comparisonTable.rows.map((row, rowIdx) => (
                                    <tr key={`${block.comparisonTable?.id}-${rowIdx}`}>
                                      {row.map((cell, cellIdx) =>
                                        cellIdx === 0 ? (
                                          <th key={cellIdx} scope="row">
                                            {cell}
                                          </th>
                                        ) : (
                                          <td key={cellIdx}>{cell}</td>
                                        ),
                                      )}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            {block.comparisonTable.footnote && (
                              <p className="comparison-table-footnote">
                                {block.comparisonTable.footnote}
                              </p>
                            )}
                          </div>
                        )}

                        {block.legalNote && (
                          <div className="deep-dive-legal-note">
                            <strong>Правовая основа:</strong> {block.legalNote}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section id="sec-demo" tabIndex={-1} className="panel reading-prose lesson-anchor-target">
          <div className="section-voice-head">
            <h2 style={{ margin: 0 }}>3. {lesson.demonstration.title}</h2>
            <VoiceReadButton
              clipId={`${lesson.id}__demo`}
              text={speechMap.demo}
              ariaLabel="Озвучить раздел: Алгоритм действий"
              compact
            />
          </div>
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
          <div className="section-voice-head">
            <h2 style={{ margin: 0 }}>4. Типичная ошибка</h2>
            <VoiceReadButton
              clipId={`${lesson.id}__mistake`}
              text={speechMap.mistake}
              ariaLabel="Озвучить раздел: Типичная ошибка"
              compact
            />
          </div>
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
          <div className="section-voice-head">
            <h2 style={{ margin: 0 }}>5. Разбор производственной ситуации</h2>
            <VoiceReadButton
              clipId={`${lesson.id}__case`}
              text={speechMap.practicalCase}
              ariaLabel="Озвучить раздел: Разбор производственной ситуации"
              compact
            />
          </div>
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
            <div className="section-voice-head">
              <strong style={{ color: 'var(--accent-primary)' }}>
                6. Особенности вашей организации и рабочего места
              </strong>
              <VoiceReadButton
                clipId={`${lesson.id}__org`}
                text={speechMap.org}
                ariaLabel="Озвучить раздел: Особенности вашей организации"
                compact
              />
            </div>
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
          <div className="section-voice-head">
            <h2 style={{ margin: 0 }}>8. Краткая памятка</h2>
            <VoiceReadButton
              clipId={`${lesson.id}__summary`}
              text={speechMap.summary}
              ariaLabel="Озвучить раздел: Краткая памятка"
              compact
            />
          </div>
          <ul>
            {lesson.keyTakeaways.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        {normativeRefs.length > 0 && (
          <section className="panel stack-md" aria-label="Нормативные источники урока">
            <strong style={{ fontSize: '0.94rem' }}>
              Нормативные документы, на которых построен урок ({normativeRefs.length})
            </strong>
            <ul className="normative-ref-list">
              {normativeRefs.map((ref) => (
                <li key={ref.documentId} className="normative-ref-item">
                  <div className="normative-ref-head">
                    <strong>
                      {ref.title} ({ref.documentNumber} от {ref.documentDate})
                    </strong>
                    {ref.officialSourceUrl && (
                      <a
                        href={ref.officialSourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="footer-link"
                        style={{ padding: 0, minHeight: 'auto' }}
                      >
                        Источник ↗
                      </a>
                    )}
                  </div>
                  <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
                    {ref.referencePoint}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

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
