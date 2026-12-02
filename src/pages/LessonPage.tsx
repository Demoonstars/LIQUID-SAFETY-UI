import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppState } from '@/core/state/AppStateContext';
import { getLessonBySlugs } from '@/courses/catalog';

export function LessonPage() {
  const { courseSlug = '', lessonSlug = '' } = useParams();
  const found = getLessonBySlugs(courseSlug, lessonSlug);
  const { snapshot, upsertLessonProgress, updatePreferences } = useAppState();
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [checked, setChecked] = useState(false);

  const lesson = found?.lesson;
  const course = found?.course;
  const existingProgress = lesson ? snapshot.lessons[lesson.id] : undefined;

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

  return (
    <div className="lesson-layout">
      <aside className="reading-surface lesson-toc no-print" aria-label="Оглавление урока">
        <strong style={{ display: 'block', marginBottom: '0.75rem' }}>Оглавление урока</strong>
        <ul className="toc-list">
          <li><a href="#sec-goal">1. Учебная цель</a></li>
          <li><a href="#sec-explain">2. Объяснение</a></li>
          <li><a href="#sec-demo">3. Демонстрация алгоритма</a></li>
          <li><a href="#sec-mistake">4. Типичная ошибка</a></li>
          <li><a href="#sec-case">5. Практическая ситуация</a></li>
          <li><a href="#sec-check">6. Самопроверка</a></li>
          <li><a href="#sec-summary">7. Краткая памятка</a></li>
        </ul>

        <div className="stack-md" style={{ marginTop: '1rem' }}>
          <button
            type="button"
            className="btn btn-ghost"
            aria-pressed={snapshot.preferences.focusMode}
            onClick={() => void updatePreferences({ focusMode: !snapshot.preferences.focusMode })}
          >
            {snapshot.preferences.focusMode ? 'Выйти из спокойного чтения' : 'Режим спокойного чтения'}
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
          <div className="btn-row">
            <span className="badge">Урок · v{lesson.lessonVersion}</span>
            <span className={existingProgress?.status === 'completed' ? 'badge badge-ok' : 'badge'}>
              {existingProgress?.status === 'completed' ? 'Освоен' : 'В процессе'}
            </span>
          </div>
          <h1 style={{ margin: 0 }}>{lesson.title}</h1>
        </header>

        <section id="sec-goal" className="reading-prose">
          <h2>1. Учебная цель</h2>
          <p>{lesson.learningObjective}</p>
        </section>

        <section id="sec-explain" className="reading-prose stack-md">
          <h2>2. Объяснение</h2>
          {lesson.explanation.map((block) => (
            <div key={block.heading}>
              <h3>{block.heading}</h3>
              {block.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          ))}
        </section>

        <section id="sec-demo" className="panel reading-prose">
          <h2 style={{ margin: 0 }}>3. {lesson.demonstration.title}</h2>
          <ol style={{ margin: 0, paddingLeft: '1.3rem' }}>
            {lesson.demonstration.steps.map((step) => (
              <li key={step} style={{ marginBottom: '0.4rem' }}>{step}</li>
            ))}
          </ol>
          <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
            {lesson.demonstration.visualCaption}
          </p>
        </section>

        <section id="sec-mistake" className="panel reading-prose">
          <h2 style={{ margin: 0 }}>4. Типичная ошибка</h2>
          <p style={{ margin: 0 }}><strong>Заблуждение:</strong> {lesson.commonMistake.myth}</p>
          <p style={{ margin: 0 }}><strong>Риск:</strong> {lesson.commonMistake.risk}</p>
          <p style={{ margin: 0 }}><strong>Правильное действие:</strong> {lesson.commonMistake.correctAction}</p>
        </section>

        <section id="sec-case" className="panel reading-prose">
          <h2 style={{ margin: 0 }}>5. Практическая ситуация</h2>
          <p style={{ margin: 0 }}><strong>Ситуация:</strong> {lesson.practicalCase.situation}</p>
          <p style={{ margin: 0 }}><strong>Разбор:</strong> {lesson.practicalCase.analysis}</p>
          <p style={{ margin: 0 }}><strong>Вывод:</strong> {lesson.practicalCase.takeaway}</p>
        </section>

        <section id="sec-check" className="panel reading-prose no-print">
          <h2 style={{ margin: 0 }}>6. Самопроверка</h2>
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
              <strong style={{ color: isCorrect ? 'var(--status-success)' : 'var(--status-danger)' }}>
                {isCorrect ? 'Верно! Урок отмечен как завершённый.' : 'Неверно — изучите пояснение и попробуйте снова.'}
              </strong>
              <p style={{ margin: 0 }}>{lesson.selfCheck.explanation}</p>
            </div>
          )}
        </section>

        <section id="sec-summary" className="reading-prose">
          <h2>7. Краткая памятка</h2>
          <ul>
            {lesson.keyTakeaways.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <div className="btn-row no-print">
          <Link to={`/simulators/${course.simulatorIds[0] ?? 'sim-ot-zone-check'}`} className="btn btn-primary">
            Закрепить в тренажёре →
          </Link>
          <Link to={`/tests/${course.assessmentId}`} className="btn">
            Перейти к тесту
          </Link>
        </div>
      </article>
    </div>
  );
}
