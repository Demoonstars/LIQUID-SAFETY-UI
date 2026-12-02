import { Link, useParams } from 'react-router-dom';
import { getCoursesByDirection, getDirectionBySlug } from '@/courses/catalog';

export function DirectionPage() {
  const { directionSlug = '' } = useParams();
  const direction = getDirectionBySlug(directionSlug);

  if (!direction || !direction.isEnabled) {
    return (
      <section className="reading-surface stack-md">
        <h1>Направление не найдено или находится в разработке</h1>
        <p className="muted">
          В первом вертикальном срезе активно направление «Охрана труда» (INDUSTRIAL WORLD).
        </p>
        <div>
          <Link to="/directions/occupational-safety" className="btn btn-primary">
            Перейти в «Охрану труда»
          </Link>
        </div>
      </section>
    );
  }

  const courses = getCoursesByDirection(direction.id);

  return (
    <div className="stack-lg">
      <section className="reading-surface stack-md">
        <span className="badge badge-ok">{direction.worldTitle}</span>
        <h1 style={{ margin: 0 }}>{direction.title}</h1>
        <p className="muted reading-prose" style={{ margin: 0 }}>
          {direction.summary}
        </p>
        <div className="btn-row">
          <Link to="/simulators/sim-ot-zone-check" className="btn btn-primary">
            Открыть практический тренажёр
          </Link>
          <Link to="/tests/test-ot-risks-ppe" className="btn">
            Пройти тестирование
          </Link>
        </div>
      </section>

      <section aria-labelledby="dir-courses-heading" className="stack-md">
        <h2 id="dir-courses-heading" style={{ margin: 0 }}>
          Учебные курсы направления
        </h2>
        <div className="grid-cards">
          {courses.map((course) => (
            <article key={course.id} className="panel panel-accent">
              <span className="badge badge-warn">
                Ознакомительный демо-курс · v{course.courseVersion}
              </span>
              <h3 style={{ margin: 0 }}>{course.title}</h3>
              <p className="muted" style={{ margin: 0 }}>
                {course.summary}
              </p>
              <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                Длительность: ~{course.durationMinutes} мин · Обновлено: {course.updatedAt}
              </p>
              <div style={{ marginTop: 'auto' }}>
                <Link to={`/courses/${course.slug}`} className="btn btn-primary">
                  Открыть программу курса
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
