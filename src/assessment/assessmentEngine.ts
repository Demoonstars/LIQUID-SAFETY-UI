import type {
  AssessmentAttempt,
  AssessmentMode,
  AssessmentQuestion,
  AssessmentSpec,
} from '@/core/contracts/learning';

function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const current = copy[i];
    const swap = copy[j];
    if (current !== undefined && swap !== undefined) {
      copy[i] = swap;
      copy[j] = current;
    }
  }
  return copy;
}

export function prepareAssessmentQuestions(
  spec: AssessmentSpec,
  rng: () => number = Math.random,
): readonly AssessmentQuestion[] {
  const ordered = spec.shuffleQuestions ? shuffleArray(spec.questions, rng) : [...spec.questions];

  return ordered.map((question) => {
    if (!question.allowOptionShuffle) {
      return question;
    }
    return {
      ...question,
      options: shuffleArray(question.options, rng),
    };
  });
}

export function isQuestionAnswerCorrect(
  question: AssessmentQuestion,
  givenIds: readonly string[],
): boolean {
  const expected = question.correctOptionIds;

  if (question.kind === 'single') {
    return givenIds.length === 1 && expected.length === 1 && givenIds[0] === expected[0];
  }

  if (question.kind === 'sequence') {
    if (givenIds.length !== expected.length) return false;
    return expected.every((id, index) => givenIds[index] === id);
  }

  // multiple: важен точный набор без учёта порядка
  if (givenIds.length !== expected.length) return false;
  const givenSet = new Set(givenIds);
  if (givenSet.size !== expected.length) return false;
  return expected.every((id) => givenSet.has(id));
}

export interface QuestionEvaluation {
  readonly questionId: string;
  readonly isCorrect: boolean;
  readonly isCriticalFailure: boolean;
}

export interface EvaluateAttemptInput {
  readonly spec: AssessmentSpec;
  readonly courseVersion: string;
  readonly mode: AssessmentMode;
  readonly answers: Readonly<Record<string, readonly string[]>>;
  readonly attemptId?: string;
  readonly completedAt?: string;
}

export function evaluateAssessmentAttempt(input: EvaluateAttemptInput): {
  readonly attempt: AssessmentAttempt;
  readonly details: readonly QuestionEvaluation[];
} {
  const { spec, courseVersion, mode, answers } = input;
  const details: QuestionEvaluation[] = [];
  const questionVersions: Record<string, string> = {};

  let correctCount = 0;
  let criticalErrorsCount = 0;

  for (const question of spec.questions) {
    questionVersions[question.id] = question.questionVersion;
    const given = answers[question.id] ?? [];
    const isCorrect = isQuestionAnswerCorrect(question, given);
    const isCriticalFailure = question.isCriticalSafety && !isCorrect;

    if (isCorrect) correctCount += 1;
    if (isCriticalFailure) criticalErrorsCount += 1;

    details.push({
      questionId: question.id,
      isCorrect,
      isCriticalFailure,
    });
  }

  const total = spec.questions.length;
  const scorePercent = total === 0 ? 0 : Math.round((correctCount / total) * 100);
  const blockedByCritical = spec.failOnCriticalError && criticalErrorsCount > 0;
  const passed = scorePercent >= spec.passingScorePercent && !blockedByCritical;

  const attempt: AssessmentAttempt = {
    attemptId: input.attemptId ?? `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    assessmentId: spec.id,
    assessmentVersion: spec.assessmentVersion,
    courseVersion,
    mode,
    questionVersions,
    answers,
    scorePercent,
    passed,
    criticalErrorsCount,
    completedAt: input.completedAt ?? new Date().toISOString(),
    verificationKind: 'local_informational',
  };

  return { attempt, details };
}
