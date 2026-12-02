import { Link, useParams } from 'react-router-dom';
import { useAppState } from '@/core/state/AppStateContext';
import { getCourseBySlug, getLessonById, getNormativeRefs } from '@/courses/catalog';

export function CoursePage() {
  const { courseSlug = '' } = useParams();
  const course = getCourseBySlug(courseSlug);
  const { snapshot } = useAppState();

  if (!course) {
    return (
      <section className="reading-surface stack-md">
        <h1>Курс не найден</h1>
        <Link to="/" className="btn btn-primary">
          На главную
        </Link>
      </section>
    );
  }

  const normativeRefs = getNormativeRefs(course.normativeRefIds);

  return (
    <div className="stack-lg">
      <section className="reading-surface stack-md">
        <div className="btn-row">
          <span className="badge badge-warn">
            Статус проверки: требуется экспертное утверждение ({course.reviewStatus})
          </span>
          <span className="badge">Режим: ознакомительный</span>
          <span className="badge">Версия: {course.courseVersion}</span>
        </div>

        <h1 style={{ margin: 0 }}>{course.title}</h1>
        <p className="reading-prose muted" style={{ margin: 0 }}>
          {course.summary}
        </p>

        {course.requiresPracticalTraining && (
          <p className="muted" style={{ margin: 0 }}>
            <strong>Важно:</strong> онлайн-модуль не заменяет обязательный инструктаж и очную
            практическую отработку применения СИЗ.
          </p>
        )}

        <div className="grid-cards">
          <div className="panel">
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Цели обучения</h2>
            <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
              {course.goals.map((goal) => (
                <li key={goal}>{goal}</li>
              ))}
            </ul>
          </div>
          <div className="panel">
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Для кого курс</h2>
            <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
              {course.targetAudience.map((aud) => (
                <li key={aud}>{aud}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="reading-surface stack-md" aria-labelledby="course-program-heading">
        <h2 id="course-program-heading" style={{ margin: 0 }}>
          Программа и практика
        </h2>

        {course.modules.map((mod) => (
          <div key={mod.id} className="panel">
            <h3 style={{ margin: 0 }}>{mod.title}</h3>
            {mod.lessonIds.map((lessonId) => {
              const lesson = getLessonById(lessonId);
              if (!lesson) return null;
              const progress = snapshot.lessons[lesson.id];
              return (
                <div key={lesson.id} className="header-inner" style={{ padding: '0.25rem 0' }}>
                  <div>
                    <strong>{lesson.title}</strong>
                    <div className="muted" style={{ fontSize: '0.9rem' }}>
                      ~{lesson.durationMinutes} мин · Статус:{' '}
                      {progress?.status === 'completed'
                        ? 'завершён'
                        : progress?.status === 'viewed'
                          ? 'просмотрен'
                          : 'не начат'}
                    </div>
                  </div>
                  <Link
                    to={`/courses/${course.slug}/lessons/${lesson.slug}`}
                    className="btn btn-primary"
                  >
                    Открыть урок
                  </Link>
                </div>
              );
            })}
          </div>
        ))}

        <div className="btn-row">
          {course.simulatorIds[0] && (
            <Link to={`/simulators/${course.simulatorIds[0]}`} className="btn">
              Перейти к тренажёру
            </Link>
          )}
          <Link to={`/tests/${course.assessmentId}`} className="btn btn-primary">
            Пройти проверку знаний
          </Link>
        </div>
      </section>

      <section className="reading-surface stack-md" aria-labelledby="norm-heading">
        <h2 id="norm-heading" style={{ margin: 0 }}>
          Нормативные источники (паспорт актуальности)
        </h2>
        {normativeRefs.map((ref) => (
          <article key={ref.documentId} className="panel">
            <strong>
              {ref.title} ({ref.documentNumber} от {ref.documentDate})
            </strong>
            <span className="muted">{ref.referencePoint}</span>
            <span className="muted" style={{ fontSize: '0.88rem' }}>
              Действует с {ref.effectiveFrom}
              {ref.effectiveTo ? ` по ${ref.effectiveTo}` : ''} · Проверено: {ref.reviewedAt} ·{' '}
              {ref.reviewedBy}
            </span>
          </article>
        ))}
      </section>
    </div>
  );
}
