import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppState } from '@/core/state/AppStateContext';
import { getScenarioById } from '@/courses/catalog';
import {
  applyScenarioAction,
  createScenarioRun,
  getAvailableScenarioActions,
  getCurrentScenarioNode,
} from '@/simulations/scenarioEngine';

export function SimulatorPage() {
  const { scenarioSlug = '' } = useParams();
  const spec = getScenarioById(scenarioSlug);
  const { snapshot, saveScenarioRun } = useAppState();

  const [run, setRun] = useState(() => {
    if (!spec) return null;
    const saved = snapshot.scenarios[spec.id];
    if (saved && saved.scenarioVersion === spec.scenarioVersion) {
      return saved;
    }
    return createScenarioRun(spec);
  });

  const currentNode = useMemo(
    () => (spec && run ? getCurrentScenarioNode(spec, run) : null),
    [spec, run],
  );

  const availableActions = useMemo(
    () => (spec && run ? getAvailableScenarioActions(spec, run) : []),
    [spec, run],
  );

  if (!spec || !run || !currentNode) {
    return (
      <section className="reading-surface stack-md">
        <h1>Тренажёр не найден</h1>
        <Link to="/" className="btn btn-primary">
          На главную
        </Link>
      </section>
    );
  }

  const handleAction = (actionId: string) => {
    const result = applyScenarioAction(spec, run, actionId);
    setRun(result.nextState);
    void saveScenarioRun(result.nextState);
  };

  const handleRestart = () => {
    const fresh = createScenarioRun(spec);
    setRun(fresh);
    void saveScenarioRun(fresh);
  };

  return (
    <div className="stack-lg">
      <section className="reading-surface stack-md">
        <div className="btn-row">
          <span className="badge">Scenario Engine (FSM) · v{spec.scenarioVersion}</span>
          <span className="badge">Баллы: {run.score} / {spec.maxScore}</span>
          {run.outcome === 'success' && <span className="badge badge-ok">Пройдено безопасно</span>}
          {run.outcome === 'critical_failure' && (
            <span className="badge badge-danger">Критическая ошибка</span>
          )}
        </div>

        <h1 style={{ margin: 0 }}>{spec.title}</h1>
        <p className="muted reading-prose" style={{ margin: 0 }}>{spec.summary}</p>
      </section>

      <div className="grid-cards">
        <section className="reading-surface stack-md" aria-labelledby="sim-state-heading">
          <h2 id="sim-state-heading" style={{ margin: 0 }}>{currentNode.title}</h2>
          <p className="reading-prose" style={{ margin: 0 }}>{currentNode.situationText}</p>

          {!run.finished ? (
            <div className="stack-md">
              <strong>Выберите действие:</strong>
              {availableActions.map(({ action }) => (
                <button
                  key={action.id}
                  type="button"
                  className="btn"
                  style={{ justifyContent: 'flex-start', textAlign: 'left', borderRadius: 'var(--radius-md)' }}
                  onClick={() => handleAction(action.id)}
                >
                  {action.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="stack-md">
              <div className="panel">
                <strong>Методическое пояснение:</strong>
                <p style={{ margin: 0 }}>{spec.explanation}</p>
              </div>
              {spec.requiresOfflinePracticeNote && (
                <p className="muted" style={{ margin: 0, fontSize: '0.9rem' }}>
                  Цифровой тренажёр закрепляет алгоритм принятия решений, но не заменяет обязательную
                  практическую подготовку на рабочем месте.
                </p>
              )}
              <div className="btn-row">
                <button type="button" className="btn btn-primary" onClick={handleRestart}>
                  Пройти сценарий заново
                </button>
                <Link to="/tests/test-ot-risks-ppe" className="btn">
                  Перейти к тестированию
                </Link>
              </div>
            </div>
          )}
        </section>

        <aside className="reading-surface stack-md" aria-label="Объекты участка и журнал действий">
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Объекты учебной сцены (HTML-альтернатива 3D)</h2>
          <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
            {spec.objects.map((obj) => (
              <li key={obj.id} style={{ marginBottom: '0.5rem' }}>
                <strong>{obj.label}:</strong> <span className="muted">{obj.description}</span>
              </li>
            ))}
          </ul>

          <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Журнал ваших решений</h3>
          {run.log.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Вы ещё не совершали действий.</p>
          ) : (
            <ol style={{ margin: 0, paddingLeft: '1.2rem' }} aria-live="polite">
              {run.log.map((entry, idx) => (
                <li key={`${entry.timestamp}-${idx}`} style={{ marginBottom: '0.5rem' }}>
                  <div><strong>{entry.actionLabel}</strong> ({entry.scoreDelta >= 0 ? `+${entry.scoreDelta}` : entry.scoreDelta})</div>
                  <div className="muted" style={{ fontSize: '0.9rem' }}>{entry.feedback}</div>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </div>
  );
}
