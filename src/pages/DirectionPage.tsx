import { Link, useParams } from 'react-router-dom';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import { getCoursesByDirection, getDirectionBySlug } from '@/courses/catalog';

const LEARNING_ROUTE_STEPS = [
  { num: '01', title: 'Введение в программу', desc: 'Цели обучения, область применения и паспорт нормативных источников.' },
  { num: '02', title: 'Теоретическая подготовка', desc: 'Структурированный урок с разбором алгоритмов и типичных ошибок.' },
  { num: '03', title: 'Практический тренажёр', desc: 'Интерактивный осмотр рабочего участка и принятие безопасных решений.' },
  { num: '04', title: 'Тренировочное тестирование', desc: 'Закрепление требований с мгновенными пояснениями.' },
  { num: '05', title: 'Итоговая самопроверка', desc: 'Самостоятельная проверка знаний с учётом критических вопросов.' },
  { num: '06', title: 'Анализ результатов', desc: 'Рекомендации по повторению тем и сохранение истории прохождения.' },
] as const;

export function DirectionPage() {
  const { directionSlug = '' } = useParams();
  const direction = getDirectionBySlug(directionSlug);
  const { effective } = useAppState();

  if (!direction || !direction.isEnabled) {
    return (
      <section className="reading-surface stack-md">
        <h1>Направление не найдено или находится в разработке</h1>
        <p className="muted">
          Эталонным направлением первого релиза является «Охрана труда».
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
  const primaryCourse = courses[0];

  return (
    <div className="stack-lg">
      {effective.webglEnabled && (
        <div
          className="stage-viewport-window no-print"
          aria-label={`Интерактивная сцена направления ${direction.title}`}
        >
          <span className="stage-viewport-badge">
            {direction.worldTitle} · Производственный участок
          </span>
        </div>
      )}

      <section
        className="reading-surface stack-md"
        style={{ ['--world-accent' as string]: direction.accentToken }}
      >
        <span className="badge badge-world">{direction.worldTitle}</span>
        <h1 style={{ margin: 0 }}>{direction.title}</h1>
        <p className="muted reading-prose" style={{ margin: 0 }}>
          {direction.summary}
        </p>
        <div className="btn-row">
          {primaryCourse && (
            <Link
              to={`/courses/${primaryCourse.slug}`}
              className="btn btn-primary"
              onClick={() => experienceBus.emit('uiSound', 'click')}
            >
              Начать обучение по маршруту
            </Link>
          )}
          <Link to="/simulators/sim-ot-zone-check" className="btn">
            Открыть тренажёр
          </Link>
          <Link to="/tests/test-ot-risks-ppe" className="btn btn-ghost">
            Быстрая диагностика знаний
          </Link>
        </div>
      </section>

      <section className="reading-surface stack-md" aria-labelledby="route-heading">
        <h2 id="route-heading" style={{ margin: 0 }}>
          Маршрут подготовки
        </h2>
        <ol className="route-grid">
          {LEARNING_ROUTE_STEPS.map((step) => (
            <li key={step.num} className="route-step">
              <span className="route-num">{step.num}</span>
              <strong>{step.title}</strong>
              <span className="muted" style={{ fontSize: '0.9rem' }}>
                {step.desc}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="dir-courses-heading" className="stack-md">
        <div className="section-bar">
          <h2 id="dir-courses-heading" style={{ margin: 0 }}>
            Учебные программы направления
          </h2>
          <span className="section-status-pill">Доступно программ: {courses.length}</span>
        </div>
        <div className="grid-cards">
          {courses.map((course) => (
            <article
              key={course.id}
              className="panel panel-accent"
              style={{ ['--world-accent' as string]: direction.accentToken }}
            >
              <span className="badge badge-warn">
                Ознакомительный модуль · v{course.courseVersion}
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
