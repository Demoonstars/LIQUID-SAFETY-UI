import { describe, expect, it } from 'vitest';
import { OT_DEMO_ASSESSMENT, OT_DEMO_SCENARIO } from '../../content/occupational-safety/demoData';
import {
  evaluateAssessmentAttempt,
  prepareAssessmentQuestions,
} from '../../src/assessment/assessmentEngine';
import {
  applyScenarioAction,
  createScenarioRun,
  getAvailableScenarioActions,
} from '../../src/simulations/scenarioEngine';

describe('Scenario Engine (FSM)', () => {
  it('проходит оптимальный безопасный маршрут и завершает сценарий с успехом', () => {
    let run = createScenarioRun(OT_DEMO_SCENARIO);
    expect(run.finished).toBe(false);

    const step1 = applyScenarioAction(OT_DEMO_SCENARIO, run, 'act-inspect-zone');
    expect(step1.transition?.toStateId).toBe('st-zone-checked');
    run = step1.nextState;

    const step2 = applyScenarioAction(OT_DEMO_SCENARIO, run, 'act-inspect-ppe');
    expect(step2.transition?.toStateId).toBe('st-both-checked');
    run = step2.nextState;

    const step3 = applyScenarioAction(OT_DEMO_SCENARIO, run, 'act-report-and-replace');
    expect(step3.transition?.toStateId).toBe('st-cleared');
    run = step3.nextState;

    const step4 = applyScenarioAction(OT_DEMO_SCENARIO, run, 'act-confirm-safe-start');
    run = step4.nextState;

    expect(run.finished).toBe(true);
    expect(run.outcome).toBe('success');
    expect(run.score).toBe(100);
    expect(run.criticalErrors).toHaveLength(0);
    expect(getAvailableScenarioActions(OT_DEMO_SCENARIO, run)).toHaveLength(0);
  });

  it('останавливает тренажёр при критической ошибке безопасности', () => {
    const run = createScenarioRun(OT_DEMO_SCENARIO);
    const step = applyScenarioAction(OT_DEMO_SCENARIO, run, 'act-enter-now');

    expect(step.nextState.finished).toBe(true);
    expect(step.nextState.outcome).toBe('critical_failure');
    expect(step.nextState.criticalErrors.length).toBeGreaterThan(0);
  });

  it('отклоняет недопустимое на текущем шаге действие без поломки состояния', () => {
    const run = createScenarioRun(OT_DEMO_SCENARIO);
    const step = applyScenarioAction(OT_DEMO_SCENARIO, run, 'act-confirm-safe-start');

    expect(step.transition).toBeNull();
    expect(step.nextState).toBe(run);
  });
});

describe('Assessment Engine', () => {
  it('не засчитывает тест при ошибке в критическом вопросе, даже если процент >= 75%', () => {
    const { attempt } = evaluateAssessmentAttempt({
      spec: OT_DEMO_ASSESSMENT,
      courseVersion: '0.1.0-demo',
      mode: 'exam',
      answers: {
        'q-ot-1': ['b'], // критическая ошибка!
        'q-ot-2': ['a', 'b', 'c'],
        'q-ot-3': ['step-1', 'step-2', 'step-3', 'step-4'],
        'q-ot-4': ['a'],
      },
    });

    expect(attempt.scorePercent).toBe(75);
    expect(attempt.criticalErrorsCount).toBe(1);
    expect(attempt.passed).toBe(false);
    expect(attempt.verificationKind).toBe('local_informational');
  });

  it('сохраняет порядок вариантов для вопросов с allowOptionShuffle = false', () => {
    const prepared = prepareAssessmentQuestions(OT_DEMO_ASSESSMENT, () => 0.1);
    const seqQuestion = prepared.find((q) => q.id === 'q-ot-3');

    expect(seqQuestion?.options.map((o) => o.id)).toEqual([
      'step-1',
      'step-2',
      'step-3',
      'step-4',
    ]);
  });
});
