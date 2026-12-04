import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  evaluateAssessmentAttempt,
  prepareAssessmentQuestions,
  type QuestionEvaluation,
} from '@/assessment/assessmentEngine';
import type {
  AssessmentAttempt,
  AssessmentMode,
  AssessmentQuestion,
} from '@/core/contracts/learning';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import { ALL_COURSES, getAssessmentById, getLessonById } from '@/courses/catalog';

function buildInitialSequenceOrders(
  questions: readonly AssessmentQuestion[],
): Record<string, string[]> {
  const orders: Record<string, string[]> = {};
  for (const q of questions) {
    if (q.kind === 'sequence') {
      const ids = q.options.map((o) => o.id);
      if (ids.length > 1) {
        const last = ids.pop();
        if (last) ids.unshift(last);
      }
      orders[q.id] = ids;
    }
  }
  return orders;
}

function buildEmptyAnswers(questions: readonly AssessmentQuestion[]): Record<string, string[]> {
  const empty: Record<string, string[]> = {};
  for (const q of questions) {
    empty[q.id] = [];
  }
  return empty;
}

export function AssessmentPage() {
  const { testSlug = '' } = useParams();
  const spec = getAssessmentById(testSlug);
  const course = useMemo(
    () => (spec ? ALL_COURSES.find((c) => c.id === spec.courseId) ?? null : null),
    [spec],
  );
  const firstLesson = useMemo(() => {
    const firstId = course?.modules[0]?.lessonIds[0];
    return firstId ? getLessonById(firstId) ?? null : null;
  }, [course]);

  const { recordAssessmentAttempt, effective } = useAppState();

  const [mode, setMode] = useState<AssessmentMode>('training');
  const [allowMusicInExam, setAllowMusicInExam] = useState(false);
  const [seed, setSeed] = useState(1);

  const questions = useMemo(() => {
    if (!spec) return [];
    let s = seed * 9301 + 49297;
    const seededRng = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    return prepareAssessmentQuestions(spec, seededRng);
  }, [spec, seed]);

  const [sequenceOrders, setSequenceOrders] = useState<Record<string, string[]>>(() =>
    buildInitialSequenceOrders(questions),
  );
  const [answers, setAnswers] = useState<Record<string, string[]>>(() =>
    buildEmptyAnswers(questions),
  );
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [resultData, setResultData] = useState<{
    readonly attempt: AssessmentAttempt;
    readonly details: readonly QuestionEvaluation[];
  } | null>(null);

  useEffect(() => {
    setSequenceOrders(buildInitialSequenceOrders(questions));
    setAnswers(buildEmptyAnswers(questions));
    setResultData(null);
    setValidationMessage(null);
  }, [questions]);

  useEffect(() => {
    const shouldMute = mode === 'exam' && !allowMusicInExam && !resultData;
    experienceBus.emit('examAudioMute', shouldMute);
    return () => {
      experienceBus.emit('examAudioMute', false);
    };
  }, [mode, allowMusicInExam, resultData]);

  if (!spec) {
    return (
      <section className="reading-surface stack-md">
        <h1>Тест не найден</h1>
        <Link to="/" className="btn btn-primary">
          На главную
        </Link>
      </section>
    );
  }

  const unansweredIndices = questions
    .map((q, idx) => ((answers[q.id]?.length ?? 0) === 0 ? idx : -1))
    .filter((idx) => idx !== -1);
  const answeredCount = questions.length - unansweredIndices.length;

  const scrollToQuestion = (qId: string) => {
    const el = document.getElementById(`question-${qId}`);
    if (!el) return;
    const headerHeight =
      document.querySelector('header.app-header')?.getBoundingClientRect().height ?? 76;
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - headerHeight - 16);
    window.scrollTo({
      top,
      behavior: effective.reducedMotion ? 'auto' : 'smooth',
    });
    el.focus({ preventScroll: true });
  };

  const handleSingleChange = (qId: string, optId: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: [optId] }));
    setValidationMessage(null);
  };

  const handleMultipleToggle = (qId: string, optId: string) => {
    setAnswers((prev) => {
      const current = prev[qId] ?? [];
      const exists = current.includes(optId);
      return {
        ...prev,
        [qId]: exists ? current.filter((id) => id !== optId) : [...current, optId],
      };
    });
    setValidationMessage(null);
  };

  const handleMoveSequence = (qId: string, index: number, delta: -1 | 1) => {
    const currentOrder = sequenceOrders[qId] ?? [];
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= currentOrder.length) return;
    const list = [...currentOrder];
    const cur = list[index];
    const target = list[nextIndex];
    if (cur === undefined || target === undefined) return;
    list[index] = target;
    list[nextIndex] = cur;

    setSequenceOrders((prev) => ({ ...prev, [qId]: list }));
    setAnswers((prev) => ({ ...prev, [qId]: list }));
    setValidationMessage(null);
  };

  const handleConfirmSequence = (qId: string) => {
    const currentOrder = sequenceOrders[qId] ?? [];
    if (currentOrder.length === 0) return;
    setAnswers((prev) => ({ ...prev, [qId]: [...currentOrder] }));
    setValidationMessage(null);
    experienceBus.emit('uiSound', 'click');
  };

  const handleSubmit = async () => {
    if (unansweredIndices.length > 0) {
      const missingNumbers = unansweredIndices.map((idx) => idx + 1).join(', ');
      setValidationMessage(
        answeredCount === 0
          ? 'Вы ещё не ответили ни на один вопрос. Выберите ответы (и подтвердите порядок в вопросах на последовательность), после чего нажмите проверку.'
          : `Чтобы завершить проверку и сохранить результат, ответьте на оставшиеся вопросы: № ${missingNumbers}.`,
      );
      experienceBus.emit('uiSound', 'warn');
      const firstMissingQ = questions[unansweredIndices[0] ?? 0];
      if (firstMissingQ) {
        scrollToQuestion(firstMissingQ.id);
      }
      return;
    }

    const evaluated = evaluateAssessmentAttempt({
      spec,
      courseVersion: course?.courseVersion ?? spec.assessmentVersion,
      mode,
      answers,
    });
    setResultData(evaluated);
    setValidationMessage(null);
    experienceBus.emit('uiSound', evaluated.attempt.passed ? 'success' : 'warn');
    await recordAssessmentAttempt(evaluated.attempt);
    window.scrollTo({ top: 0, behavior: effective.reducedMotion ? 'auto' : 'smooth' });
  };

  const handleRestart = (nextMode: AssessmentMode = mode) => {
    setMode(nextMode);
    setSeed((prev) => prev + 1);
  };

  const resultAttempt = resultData?.attempt ?? null;
  const correctCount = resultData?.details.filter((d) => d.isCorrect).length ?? 0;
  const wrongCount = resultData ? resultData.details.length - correctCount : 0;
  const failedQuestions = resultData
    ? resultData.details
        .filter((d) => !d.isCorrect)
        .map((d) => questions.find((q) => q.id === d.questionId))
        .filter((q): q is AssessmentQuestion => q !== undefined)
    : [];

  const repeatLink =
    course && firstLesson
      ? `/courses/${course.slug}/lessons/${firstLesson.slug}`
      : course
        ? `/courses/${course.slug}`
        : '/directions/occupational-safety';

  return (
    <div className="stack-lg">
      <section className="reading-surface stack-md">
        <div className="btn-row">
          <span className="badge">Тест · v{spec.assessmentVersion}</span>
          <span className="badge">Проходной балл: {spec.passingScorePercent}%</span>
          <span className="badge">
            Отвечено: {answeredCount} из {questions.length}
          </span>
          {spec.failOnCriticalError && (
            <span className="badge badge-warn">Критическая ошибка блокирует зачёт</span>
          )}
        </div>

        <h1 style={{ margin: 0 }}>{spec.title}</h1>
        <p className="muted" style={{ margin: 0 }}>
          Локальная ознакомительная самопроверка: результат не является официальным протоколом
          проверки знаний.
        </p>

        <div className="btn-row" role="group" aria-label="Режим тестирования">
          <button
            type="button"
            className={mode === 'training' ? 'btn btn-primary' : 'btn'}
            aria-pressed={mode === 'training'}
            onClick={() => handleRestart('training')}
          >
            Тренировочный режим (с подсказками)
          </button>
          <button
            type="button"
            className={mode === 'exam' ? 'btn btn-primary' : 'btn'}
            aria-pressed={mode === 'exam'}
            onClick={() => handleRestart('exam')}
          >
            Итоговая проверка (разбор в конце)
          </button>
        </div>

        {mode === 'exam' && effective.soundActive && !resultAttempt && (
          <div className="btn-row" style={{ alignItems: 'center' }}>
            <span className="muted" style={{ fontSize: '0.88rem' }}>
              {allowMusicInExam
                ? 'Фоновая музыка включена вручную для итоговой проверки.'
                : 'Фоновая музыка автоматически приглушена на время итоговой проверки.'}
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setAllowMusicInExam((prev) => !prev)}
            >
              {allowMusicInExam ? 'Приглушить музыку' : 'Вернуть музыку'}
            </button>
          </div>
        )}
      </section>

      {resultAttempt && (
        <section className="reading-surface stack-md" role="status" aria-live="polite">
          <div className="header-inner" style={{ padding: 0 }}>
            <div>
              <span className={resultAttempt.passed ? 'badge badge-ok' : 'badge badge-danger'}>
                {resultAttempt.passed ? 'Проверка пройдена (ознакомительно)' : 'Проверка не пройдена'}
              </span>
              <h2 style={{ margin: '0.5rem 0 0' }}>
                Итоговый результат: {resultAttempt.scorePercent}%
              </h2>
            </div>
            <span className="muted" style={{ fontSize: '0.9rem' }}>
              Проходной балл: {spec.passingScorePercent}% · Версия теста:{' '}
              {resultAttempt.assessmentVersion}
            </span>
          </div>

          <div className="result-metrics">
            <div className="metric-box">
              <span className="metric-label">Правильно</span>
              <strong className="metric-value" style={{ color: 'var(--status-success)' }}>
                {correctCount} из {questions.length}
              </strong>
            </div>
            <div className="metric-box">
              <span className="metric-label">Ошибки</span>
              <strong
                className="metric-value"
                style={{
                  color: wrongCount > 0 ? 'var(--status-warning)' : 'var(--text-primary)',
                }}
              >
                {wrongCount}
              </strong>
            </div>
            <div className="metric-box">
              <span className="metric-label">Критические</span>
              <strong
                className="metric-value"
                style={{
                  color:
                    resultAttempt.criticalErrorsCount > 0
                      ? 'var(--status-danger)'
                      : 'var(--status-success)',
                }}
              >
                {resultAttempt.criticalErrorsCount}
              </strong>
            </div>
          </div>

          {failedQuestions.length > 0 && (
            <div className="panel stack-md">
              <strong style={{ color: 'var(--status-warning)' }}>Что необходимо повторить:</strong>
              <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                {failedQuestions.map((fq) => (
                  <li key={fq.id} style={{ marginBottom: '0.6rem' }}>
                    <div>
                      <strong>
                        {fq.isCriticalSafety ? '[Критическая безопасность] ' : ''}
                        {fq.prompt}
                      </strong>
                    </div>
                    <div className="muted" style={{ fontSize: '0.9rem' }}>
                      {fq.explanation}
                    </div>
                  </li>
                ))}
              </ul>
              <div>
                <Link to={repeatLink} className="btn">
                  Повторить материал в уроке
                </Link>
              </div>
            </div>
          )}

          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={() => handleRestart(mode)}>
              Пройти повторно
            </button>
            <Link to="/profile" className="btn">
              Открыть историю в кабинете
            </Link>
          </div>
        </section>
      )}

      <div className="stack-md">
        {questions.map((q, qIndex) => {
          const selected = answers[q.id] ?? [];
          const displaySequence = sequenceOrders[q.id] ?? [];
          const sequenceConfirmed = q.kind === 'sequence' && selected.length > 0;
          const evalItem = resultData?.details.find((d) => d.questionId === q.id);

          return (
            <fieldset
              key={q.id}
              id={`question-${q.id}`}
              tabIndex={-1}
              className="reading-surface stack-md lesson-anchor-target"
              style={{ margin: 0 }}
            >
              <legend style={{ fontWeight: 700, padding: '0 0.5rem' }}>
                Вопрос {qIndex + 1} из {questions.length}
                {q.isCriticalSafety ? ' · Критический вопрос безопасности' : ''}
              </legend>

              <p style={{ margin: 0 }}>{q.prompt}</p>

              {q.kind === 'single' && (
                <div className="stack-md">
                  {q.options.map((opt) => (
                    <label key={opt.id} className="option-card">
                      <input
                        type="radio"
                        name={q.id}
                        checked={selected[0] === opt.id}
                        disabled={Boolean(resultAttempt)}
                        onChange={() => handleSingleChange(q.id, opt.id)}
                      />
                      <span>{opt.text}</span>
                    </label>
                  ))}
                </div>
              )}

              {q.kind === 'multiple' && (
                <div className="stack-md">
                  {q.options.map((opt) => (
                    <label key={opt.id} className="option-card">
                      <input
                        type="checkbox"
                        checked={selected.includes(opt.id)}
                        disabled={Boolean(resultAttempt)}
                        onChange={() => handleMultipleToggle(q.id, opt.id)}
                      />
                      <span>{opt.text}</span>
                    </label>
                  ))}
                </div>
              )}

              {q.kind === 'sequence' && (
                <div className="stack-md">
                  <div className="btn-row" style={{ alignItems: 'center' }}>
                    <span className={sequenceConfirmed ? 'badge badge-ok' : 'badge badge-warn'}>
                      {sequenceConfirmed
                        ? 'Порядок подтверждён'
                        : 'Переставьте шаги или подтвердите текущий порядок'}
                    </span>
                    {!resultAttempt && !sequenceConfirmed && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => handleConfirmSequence(q.id)}
                      >
                        Подтвердить этот порядок
                      </button>
                    )}
                  </div>
                  {displaySequence.map((optId, idx) => {
                    const opt = q.options.find((o) => o.id === optId);
                    if (!opt) return null;
                    return (
                      <div key={optId} className="seq-row">
                        <span>
                          <strong>{idx + 1}.</strong> {opt.text}
                        </span>
                        <div className="seq-controls">
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={Boolean(resultAttempt) || idx === 0}
                            aria-label={`Поднять шаг "${opt.text}" выше`}
                            onClick={() => handleMoveSequence(q.id, idx, -1)}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={
                              Boolean(resultAttempt) || idx === displaySequence.length - 1
                            }
                            aria-label={`Опустить шаг "${opt.text}" ниже`}
                            onClick={() => handleMoveSequence(q.id, idx, 1)}
                          >
                            ↓
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {(resultAttempt || (mode === 'training' && selected.length > 0)) && (
                <div className="panel" style={{ padding: '0.85rem 1rem' }}>
                  {evalItem && (
                    <strong
                      style={{
                        color: evalItem.isCorrect
                          ? 'var(--status-success)'
                          : 'var(--status-danger)',
                      }}
                    >
                      {evalItem.isCorrect ? 'Ответ верный' : 'Допущена ошибка'}
                    </strong>
                  )}
                  <p className="muted" style={{ margin: 0, fontSize: '0.92rem' }}>
                    <strong>Пояснение:</strong> {q.explanation}
                  </p>
                </div>
              )}
            </fieldset>
          );
        })}
      </div>

      {!resultAttempt && (
        <div className="stack-md">
          {validationMessage && (
            <div className="notice-banner" role="alert" style={{ marginBottom: 0 }}>
              <div className="stack-md" style={{ gap: '8px' }}>
                <strong>{validationMessage}</strong>
                {unansweredIndices.length > 0 && (
                  <div className="btn-row">
                    {unansweredIndices.map((idx) => {
                      const q = questions[idx];
                      if (!q) return null;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => scrollToQuestion(q.id)}
                        >
                          Перейти к вопросу {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="btn-row" style={{ alignItems: 'center' }}>
            <button type="button" className="btn btn-primary" onClick={() => void handleSubmit()}>
              Завершить и проверить ответы ({answeredCount}/{questions.length})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
