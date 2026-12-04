import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ScenarioRunState } from '@/core/contracts/scenario';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import { ALL_COURSES, getScenarioById } from '@/courses/catalog';
import {
  applyScenarioAction,
  createScenarioRun,
  getAvailableScenarioActions,
  getCurrentScenarioNode,
} from '@/simulations/scenarioEngine';

interface DynamicObjectStatus {
  readonly statusLabel: string;
  readonly badgeClass: 'badge' | 'badge badge-warn' | 'badge badge-ok' | 'badge badge-danger';
  readonly description: string;
}

function getDynamicObjectStatus(
  objId: string,
  fallbackDescription: string,
  run: ScenarioRunState,
): DynamicObjectStatus {
  const zoneChecked = run.flags.includes('zone_checked');
  const ppeChecked = run.flags.includes('ppe_checked');
  const reported = run.flags.includes('reported');
  const cleared = reported || run.currentStateId === 'st-cleared' || run.outcome === 'success';

  if (objId === 'obj-barrier') {
    if (cleared) {
      return {
        statusLabel: 'Устранено',
        badgeClass: 'badge badge-ok',
        description:
          'Монтажные операции над проходом приостановлены, ограждение опасной зоны и предупреждающий знак восстановлены.',
      };
    }
    if (zoneChecked) {
      return {
        statusLabel: 'Нарушение',
        badgeClass: 'badge badge-danger',
        description: fallbackDescription,
      };
    }
    return {
      statusLabel: 'Не осмотрено',
      badgeClass: 'badge',
      description:
        'Состояние ограждения и подходов к участку ещё не проверялось. Осмотрите рабочую зону до входа.',
    };
  }

  if (objId === 'obj-helmet') {
    if (cleared) {
      return {
        statusLabel: 'Заменено',
        badgeClass: 'badge badge-ok',
        description:
          'Повреждённая каска выведена из эксплуатации; выдана исправная каска с актуальным сроком годности.',
      };
    }
    if (ppeChecked) {
      return {
        statusLabel: 'Дефект',
        badgeClass: 'badge badge-danger',
        description: fallbackDescription,
      };
    }
    return {
      statusLabel: 'Не проверено',
      badgeClass: 'badge',
      description:
        'Целостность корпуса каски, оголовья и подбородочного ремня ещё не осматривались.',
    };
  }

  if (objId === 'obj-goggles') {
    if (run.outcome === 'success') {
      return {
        statusLabel: 'Надеты',
        badgeClass: 'badge badge-ok',
        description:
          'Исправные защитные очки закрытого типа проверены и надеты вместе с исправной каской.',
      };
    }
    if (ppeChecked || cleared) {
      return {
        statusLabel: 'Исправны',
        badgeClass: 'badge badge-ok',
        description: fallbackDescription,
      };
    }
    return {
      statusLabel: 'Не проверено',
      badgeClass: 'badge',
      description: 'Состояние защитных очков и чистота линз ещё не осматривались.',
    };
  }

  if (objId === 'obj-supervisor') {
    if (cleared) {
      return {
        statusLabel: 'Доклад принят',
        badgeClass: 'badge badge-ok',
        description:
          'Руководитель работ уведомлён о нарушениях, организовал замену каски и согласовал безопасный допуск.',
      };
    }
    return {
      statusLabel: 'Доступен',
      badgeClass: 'badge badge-warn',
      description: fallbackDescription,
    };
  }

  return {
    statusLabel: 'Активно',
    badgeClass: 'badge',
    description: fallbackDescription,
  };
}

export function SimulatorPage() {
  const { scenarioSlug = '' } = useParams();
  const spec = getScenarioById(scenarioSlug);
  const { snapshot, effective, saveScenarioRun } = useAppState();

  const [run, setRun] = useState(() => {
    if (!spec) return null;
    const saved = snapshot.scenarios[spec.id];
    if (saved && saved.scenarioVersion === spec.scenarioVersion) {
      return saved;
    }
    return createScenarioRun(spec);
  });

  const [hovered3dId, setHovered3dId] = useState<string | null>(null);
  const [sceneHint, setSceneHint] = useState<string | null>(null);

  useEffect(() => {
    if (!spec) {
      setRun(null);
      return;
    }
    const saved = snapshot.scenarios[spec.id];
    if (saved && saved.scenarioVersion === spec.scenarioVersion) {
      setRun(saved);
    } else {
      setRun(createScenarioRun(spec));
    }
    setSceneHint(null);
    setHovered3dId(null);
  }, [spec, snapshot.scenarios]);

  const currentNode = useMemo(
    () => (spec && run ? getCurrentScenarioNode(spec, run) : null),
    [spec, run],
  );

  const availableActions = useMemo(
    () => (spec && run ? getAvailableScenarioActions(spec, run) : []),
    [spec, run],
  );

  const relatedCourse = useMemo(
    () => (spec ? ALL_COURSES.find((c) => c.id === spec.courseId) ?? null : null),
    [spec],
  );

  const handleAction = useCallback(
    (actionId: string) => {
      if (!spec || !run) return;
      const result = applyScenarioAction(spec, run, actionId);
      setRun(result.nextState);
      setSceneHint(null);
      void saveScenarioRun(result.nextState);

      if (result.transition?.isCriticalError) {
        experienceBus.emit('uiSound', 'warn');
      } else if (result.nextState.outcome === 'success') {
        experienceBus.emit('uiSound', 'success');
      } else {
        experienceBus.emit('uiSound', 'click');
      }
    },
    [spec, run, saveScenarioRun],
  );

  useEffect(() => {
    if (!spec || !run) return undefined;

    const unsubHover = experienceBus.on('scenarioObjectHovered', ({ objectId }) => {
      setHovered3dId(objectId);
    });

    const unsubClick = experienceBus.on('scenarioObjectClicked', ({ objectId }) => {
      const obj = spec.objects.find((o) => o.id === objectId);
      if (run.finished) {
        setSceneHint('Сценарий уже завершён — нажмите «Пройти сценарий заново», чтобы повторить.');
        return;
      }

      const matching = availableActions.find(({ action }) => action.objectId === objectId);
      if (matching) {
        handleAction(matching.action.id);
      } else if (obj) {
        setSceneHint(
          `Объект «${obj.label}» уже осмотрен или недоступен на этом шаге — выберите доступное действие ниже.`,
        );
      }
    });

    return () => {
      unsubHover();
      unsubClick();
    };
  }, [spec, run, availableActions, handleAction]);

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

  const handleRestart = () => {
    const fresh = createScenarioRun(spec);
    setRun(fresh);
    setSceneHint(null);
    void saveScenarioRun(fresh);
    experienceBus.emit('uiSound', 'click');
  };

  const hoveredLabel = hovered3dId
    ? spec.objects.find((o) => o.id === hovered3dId)?.label ?? null
    : null;
  const targetTestId = relatedCourse?.assessmentId ?? 'test-ot-risks-ppe';

  return (
    <div className="stack-lg">
      {effective.webglEnabled && (
        <div
          className="stage-viewport-window no-print"
          aria-label="Интерактивный обзор 3D-участка INDUSTRIAL WORLD"
        >
          <span className="stage-viewport-badge">
            {hoveredLabel ? `Объект: ${hoveredLabel}` : '3D-сцена активна · Кабинет ОТ'}
          </span>
        </div>
      )}

      <section className="reading-surface stack-md">
        <div className="btn-row">
          <span className="badge">Тренажёр · v{spec.scenarioVersion}</span>
          <span className="badge">
            Баллы: {run.score} / {spec.maxScore}
          </span>
          {run.outcome === 'success' && <span className="badge badge-ok">Пройдено безопасно</span>}
          {run.outcome === 'critical_failure' && (
            <span className="badge badge-danger">Критическая ошибка</span>
          )}
        </div>

        <h1 style={{ margin: 0 }}>{spec.title}</h1>
        <p className="muted reading-prose" style={{ margin: 0 }}>
          {spec.summary}
        </p>
        {sceneHint && (
          <p role="status" aria-live="polite" style={{ margin: 0, color: 'var(--status-info)' }}>
            {sceneHint}
          </p>
        )}
      </section>

      <div className="grid-cards">
        <section className="reading-surface stack-md" aria-labelledby="sim-state-heading">
          <h2 id="sim-state-heading" style={{ margin: 0 }}>
            {currentNode.title}
          </h2>
          <p className="reading-prose" style={{ margin: 0 }}>
            {currentNode.situationText}
          </p>

          {!run.finished ? (
            <div className="stack-md">
              <strong>Выберите действие:</strong>
              {availableActions.map(({ action }) => (
                <button
                  key={action.id}
                  type="button"
                  className={
                    hovered3dId && action.objectId === hovered3dId ? 'btn btn-primary' : 'btn'
                  }
                  style={{
                    justifyContent: 'flex-start',
                    textAlign: 'left',
                    borderRadius: 'var(--radius-md)',
                  }}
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
                <Link to={`/tests/${targetTestId}`} className="btn">
                  Перейти к тестированию
                </Link>
              </div>
            </div>
          )}
        </section>

        <aside className="reading-surface stack-md" aria-label="Состояние объектов и журнал действий">
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
            Текущее состояние объектов сцены
          </h2>
          <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'grid', gap: '10px' }}>
            {spec.objects.map((obj) => {
              const dynamicState = getDynamicObjectStatus(obj.id, obj.description, run);
              return (
                <li
                  key={obj.id}
                  className={
                    hovered3dId === obj.id ? 'panel object-highlight' : 'panel'
                  }
                  style={{ padding: '12px 14px', gap: '6px' }}
                >
                  <div className="direction-card-head" style={{ flexWrap: 'wrap' }}>
                    <strong>{obj.label}</strong>
                    <span className={dynamicState.badgeClass}>{dynamicState.statusLabel}</span>
                  </div>
                  <span className="muted" style={{ fontSize: '0.9rem', lineHeight: 1.5 }}>
                    {dynamicState.description}
                  </span>
                </li>
              );
            })}
          </ul>

          <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Журнал ваших решений</h3>
          {run.log.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Вы ещё не совершали действий.
            </p>
          ) : (
            <ol style={{ margin: 0, paddingLeft: '1.2rem' }} aria-live="polite">
              {run.log.map((entry, idx) => (
                <li key={`${entry.timestamp}-${idx}`} style={{ marginBottom: '0.5rem' }}>
                  <div>
                    <strong>{entry.actionLabel}</strong> (
                    {entry.scoreDelta >= 0 ? `+${entry.scoreDelta}` : entry.scoreDelta})
                  </div>
                  <div className="muted" style={{ fontSize: '0.9rem' }}>
                    {entry.feedback}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </div>
  );
}
