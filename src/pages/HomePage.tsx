import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import { ALL_DIRECTIONS } from '@/courses/catalog';

const OT_DEMO_COURSE_SLUG = 'workplace-risks-and-ppe';

export function HomePage() {
  const { snapshot, effective } = useAppState();
  const hasProgress =
    Object.keys(snapshot.lessons).length > 0 ||
    snapshot.attempts.length > 0 ||
    Object.keys(snapshot.scenarios).length > 0;

  useEffect(() => {
    return () => {
      experienceBus.emit('directionHover', null);
    };
  }, []);

  const scrollToDirections = () => {
    experienceBus.emit('uiSound', 'click');
    document.getElementById('directions-grid')?.scrollIntoView({
      behavior: effective.reducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <div className="stack-lg">
      <section className="hero hero-stage" aria-labelledby="hero-heading">
        <div className="hero-content">
          <div className="reveal-mask">
            <span className="hero-eyebrow reveal-line">
              Международный центр знаний по безопасности
            </span>
          </div>

          <h1 id="hero-heading" className="hero-title">
            <span className="reveal-mask" style={{ display: 'block' }}>
              <span className="reveal-line reveal-delay-1">Безопасность</span>
            </span>{' '}
            <span className="reveal-mask" style={{ display: 'block' }}>
              <span className="reveal-line reveal-delay-2">
                начинается со <em>знаний.</em>
              </span>
            </span>
          </h1>

          <p className="hero-subtitle reveal-line reveal-delay-3">
            Современная образовательная среда для развития знаний и практических навыков в области
            безопасности человека.
          </p>

          <div className="btn-row reveal-line reveal-delay-3">
            <Link
              to={`/courses/${OT_DEMO_COURSE_SLUG}`}
              className="btn btn-primary"
              onClick={() => experienceBus.emit('uiSound', 'click')}
            >
              Начать обучение
            </Link>
            <button type="button" className="btn" onClick={scrollToDirections}>
              Выбрать направление
            </button>
            {hasProgress && (
              <Link to="/profile" className="btn btn-ghost">
                Продолжить обучение
              </Link>
            )}
          </div>
        </div>

        <button type="button" className="scroll-cue no-print" onClick={scrollToDirections}>
          <span>Исследовать миры</span>
          <span aria-hidden="true">↓</span>
        </button>
      </section>

      <section
        id="directions-grid"
        aria-labelledby="directions-heading"
        className="stack-md directions-section"
      >
        <div className="section-bar">
          <h2 id="directions-heading" style={{ margin: 0 }}>
            Направления обучения
          </h2>
          <span className="section-status-pill">
            Графика: {effective.qualityTier} ·{' '}
            {effective.focusMode ? 'FOCUS MODE активен' : 'Стандартный режим'}
          </span>
        </div>

        <div className="grid-cards">
          {ALL_DIRECTIONS.map((dir) => (
            <article
              key={dir.id}
              className="panel panel-accent panel-interactive"
              style={{ ['--world-accent' as string]: dir.accentToken }}
              onMouseEnter={() => {
                experienceBus.emit('directionHover', dir.id);
                experienceBus.emit('uiSound', 'hover');
              }}
              onMouseLeave={() => experienceBus.emit('directionHover', null)}
              onFocus={() => experienceBus.emit('directionHover', dir.id)}
              onBlur={() => experienceBus.emit('directionHover', null)}
            >
              <span className={dir.isEnabled ? 'badge badge-ok' : 'badge'}>
                {dir.isEnabled ? dir.worldTitle : `${dir.worldTitle} · Скоро`}
              </span>
              <h3 style={{ margin: 0 }}>{dir.title}</h3>
              <p className="muted" style={{ margin: 0 }}>
                {dir.summary}
              </p>
              <div style={{ marginTop: 'auto', paddingTop: '0.5rem' }}>
                {dir.isEnabled ? (
                  <Link
                    to={`/directions/${dir.slug}`}
                    className="btn btn-primary"
                    onClick={() => experienceBus.emit('uiSound', 'click')}
                  >
                    Открыть направление
                  </Link>
                ) : (
                  <button type="button" className="btn" disabled>
                    В разработке (после среза ОТ)
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
