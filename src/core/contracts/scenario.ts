import type { DirectionId, ReviewStatus } from './learning';

export interface ScenarioObject {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  /** Опциональная привязка к мешу в 3D-сцене; для HTML не требуется. */
  readonly meshAnchorId?: string;
}

export interface ScenarioAction {
  readonly id: string;
  readonly label: string;
  readonly objectId?: string;
}

export interface ScenarioGuard {
  readonly requiredFlags?: readonly string[];
  readonly forbiddenFlags?: readonly string[];
}

export interface ScenarioTransition {
  readonly id: string;
  readonly fromStateId: string;
  readonly actionId: string;
  readonly guard?: ScenarioGuard;
  readonly toStateId: string;
  readonly setFlags?: readonly string[];
  readonly scoreDelta: number;
  readonly feedback: string;
  readonly isCriticalError?: boolean;
  readonly criticalErrorReason?: string;
}

export interface ScenarioStateNode {
  readonly id: string;
  readonly title: string;
  readonly situationText: string;
  readonly isTerminal: boolean;
  readonly outcome?: 'success' | 'partial' | 'critical_failure';
  readonly availableActionIds: readonly string[];
}

export interface ScenarioSpec {
  readonly id: string;
  readonly scenarioVersion: string;
  readonly directionId: DirectionId;
  readonly courseId: string;
  readonly title: string;
  readonly summary: string;
  readonly learningObjectives: readonly string[];
  readonly initialStateId: string;
  readonly maxScore: number;
  readonly passingScore: number;
  readonly objects: readonly ScenarioObject[];
  readonly actions: readonly ScenarioAction[];
  readonly states: readonly ScenarioStateNode[];
  readonly transitions: readonly ScenarioTransition[];
  readonly explanation: string;
  readonly relatedLessonIds: readonly string[];
  readonly normativeRefIds: readonly string[];
  readonly reviewStatus: ReviewStatus;
  readonly requiresOfflinePracticeNote: boolean;
}

export interface ScenarioLogEntry {
  readonly timestamp: string;
  readonly fromStateId: string;
  readonly actionId: string;
  readonly actionLabel: string;
  readonly toStateId: string;
  readonly feedback: string;
  readonly scoreDelta: number;
  readonly isCriticalError: boolean;
}

export interface ScenarioRunState {
  readonly scenarioId: string;
  readonly scenarioVersion: string;
  readonly currentStateId: string;
  readonly flags: readonly string[];
  readonly score: number;
  readonly criticalErrors: readonly string[];
  readonly log: readonly ScenarioLogEntry[];
  readonly finished: boolean;
  readonly outcome?: 'success' | 'partial' | 'critical_failure';
}
