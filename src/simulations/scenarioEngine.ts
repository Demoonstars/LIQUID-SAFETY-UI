import type {
  ScenarioGuard,
  ScenarioLogEntry,
  ScenarioRunState,
  ScenarioSpec,
  ScenarioStateNode,
  ScenarioTransition,
} from '@/core/contracts/scenario';

function matchesGuard(flags: readonly string[], guard?: ScenarioGuard): boolean {
  if (!guard) return true;
  if (guard.requiredFlags?.some((flag) => !flags.includes(flag))) {
    return false;
  }
  if (guard.forbiddenFlags?.some((flag) => flags.includes(flag))) {
    return false;
  }
  return true;
}

export function createScenarioRun(spec: ScenarioSpec): ScenarioRunState {
  const initialNode = spec.states.find((s) => s.id === spec.initialStateId);
  if (!initialNode) {
    throw new Error(`Начальное состояние "${spec.initialStateId}" не найдено в сценарии "${spec.id}".`);
  }

  return {
    scenarioId: spec.id,
    scenarioVersion: spec.scenarioVersion,
    currentStateId: initialNode.id,
    flags: [],
    score: 0,
    criticalErrors: [],
    log: [],
    finished: initialNode.isTerminal,
    outcome: initialNode.outcome,
  };
}

export function getCurrentScenarioNode(
  spec: ScenarioSpec,
  run: ScenarioRunState,
): ScenarioStateNode {
  const node = spec.states.find((s) => s.id === run.currentStateId);
  if (!node) {
    throw new Error(`Состояние "${run.currentStateId}" не найдено в сценарии "${spec.id}".`);
  }
  return node;
}

export function getAvailableScenarioActions(spec: ScenarioSpec, run: ScenarioRunState) {
  if (run.finished) return [];
  const node = getCurrentScenarioNode(spec, run);
  return node.availableActionIds
    .map((actionId) => {
      const action = spec.actions.find((a) => a.id === actionId);
      if (!action) return null;
      const transition = spec.transitions.find(
        (t) =>
          t.fromStateId === node.id &&
          t.actionId === actionId &&
          matchesGuard(run.flags, t.guard),
      );
      if (!transition) return null;
      return { action, transition };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

export interface ScenarioStepResult {
  readonly nextState: ScenarioRunState;
  readonly transition: ScenarioTransition | null;
  readonly rejectedReason?: string;
}

export function applyScenarioAction(
  spec: ScenarioSpec,
  run: ScenarioRunState,
  actionId: string,
  nowIso: string = new Date().toISOString(),
): ScenarioStepResult {
  if (run.finished) {
    return {
      nextState: run,
      transition: null,
      rejectedReason: 'Сценарий уже завершён.',
    };
  }

  const currentNode = getCurrentScenarioNode(spec, run);
  if (!currentNode.availableActionIds.includes(actionId)) {
    return {
      nextState: run,
      transition: null,
      rejectedReason: 'Действие недоступно на текущем этапе.',
    };
  }

  const transition = spec.transitions.find(
    (t) =>
      t.fromStateId === currentNode.id &&
      t.actionId === actionId &&
      matchesGuard(run.flags, t.guard),
  );

  if (!transition) {
    return {
      nextState: run,
      transition: null,
      rejectedReason: 'Условия перехода для данного действия не выполнены.',
    };
  }

  const targetNode = spec.states.find((s) => s.id === transition.toStateId);
  if (!targetNode) {
    throw new Error(`Целевое состояние "${transition.toStateId}" отсутствует в сценарии "${spec.id}".`);
  }

  const actionLabel =
    spec.actions.find((a) => a.id === actionId)?.label ?? actionId;

  const mergedFlags = Array.from(
    new Set([...run.flags, ...(transition.setFlags ?? [])]),
  );

  const nextScore = Math.max(0, Math.min(spec.maxScore, run.score + transition.scoreDelta));

  const nextCriticalErrors =
    transition.isCriticalError && transition.criticalErrorReason
      ? [...run.criticalErrors, transition.criticalErrorReason]
      : transition.isCriticalError
        ? [...run.criticalErrors, transition.feedback]
        : run.criticalErrors;

  const entry: ScenarioLogEntry = {
    timestamp: nowIso,
    fromStateId: currentNode.id,
    actionId,
    actionLabel,
    toStateId: targetNode.id,
    feedback: transition.feedback,
    scoreDelta: transition.scoreDelta,
    isCriticalError: Boolean(transition.isCriticalError),
  };

  let outcome = targetNode.outcome;
  if (targetNode.isTerminal && !outcome) {
    if (nextCriticalErrors.length > 0) {
      outcome = 'critical_failure';
    } else if (nextScore >= spec.passingScore) {
      outcome = 'success';
    } else {
      outcome = 'partial';
    }
  }

  const nextState: ScenarioRunState = {
    ...run,
    currentStateId: targetNode.id,
    flags: mergedFlags,
    score: nextScore,
    criticalErrors: nextCriticalErrors,
    log: [...run.log, entry],
    finished: targetNode.isTerminal,
    outcome,
  };

  return { nextState, transition };
}
