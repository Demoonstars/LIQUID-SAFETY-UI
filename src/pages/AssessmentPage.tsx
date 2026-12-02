import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  evaluateAssessmentAttempt,
  prepareAssessmentQuestions,
} from '@/assessment/assessmentEngine';
import type { AssessmentAttempt, AssessmentMode, AssessmentQuestion } from '@/core/contracts/learning';
import { useAppState } from '@/core/state/AppStateContext';
import { getAssessmentById, getCourseBySlug } from '@/courses/catalog';

function buildInitialAnswers(questions: readonly AssessmentQuestion[]): Record<string, string[]> {
  const initial: Record<string, string[]> = {};
  for (const q of questions) {
    if (q.kind === 'sequence') {
      // Начальный порядок для задания на последовательность (переставленный на 1 сдвиг)
      const ids = q.options.map((o) => o.id);
      if (ids.length > 1) {
        const last = ids.pop();
        if (last) ids.unshift(last);
      }
      initial[q.id] = ids;
    } else {
      initial[q.id] = [];
    }
  }
  return initial;
}

export function AssessmentPage() {
  const { testSlug = '' } = useParams();
  const spec = getAssessmentById(testSlug);
  const course = getCourseBySlug('workplace-risks-and-ppe');
  const { recordAssessmentAttempt } = useAppState();

  const [mode, setMode] = useState<AssessmentMode>('training');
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

  const [answers, setAnswers] = useState<Record<string, string[]>>(() =>
    buildInitialAnswers(questions),
  );
  const [resultAttempt, setResultAttempt] = useState<AssessmentAttempt | null>(null);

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

  const handleSingleChange = (qId: string, optId: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: [optId] }));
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
  };

  const handleMoveSequence = (qId: string, index: number, delta: -1 | 1) => {
    setAnswers((prev) => {
      const list = [...(prev[qId] ?? [])];
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= list.length) return prev;
      const cur = list[index];
      const target = list[nextIndex];
      if (cur === undefined || target === undefined) return prev;
      list[index] = target;
      list[nextIndex] = cur;
      return { ...prev, [qId]: list };
    });
  };

  const handleSubmit = async () => {
    const { attempt } = evaluateAssessmentAttempt({
      spec,
      courseVersion: course?.courseVersion ?? '0.1.0-demo',
      mode,
      answers,
    });
    setResultAttempt(attempt);
    await recordAssessmentAttempt(attempt);
  };

  const handleRestart = (nextMode: AssessmentMode = mode) => {
    setMode(nextMode);
    setResultAttempt(null);
    const nextSeed = seed + 1;
    setSeed(nextSeed);
    setAnswers(buildInitialAnswers(questions));
  };

  return (
    <div className="stack-lg">
      <section className="reading-surface stack-md">
        <div className="btn-row">
          <span className="badge">Тест · v{spec.assessmentVersion}</span>
          <span className="badge">Проходной балл: {spec.passingScorePercent}%</span>
          {spec.failOnCriticalError && (
            <span className="badge badge-warn">Ошибка в критическом вопросе блокирует зачёт</span>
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
      </section>

      {resultAttempt && (
        <section className="reading-surface stack-md" role="status" aria-live="polite">
          <h2 style={{ margin: 0 }}>
            Результат: {resultAttempt.scorePercent}% —{' '}
            <span style={{ color: resultAttempt.passed ? 'var(--status-success)' : 'var(--status-danger)' }}>
              {resultAttempt.passed ? 'Успешно пройдено (ознакомительно)' : 'Не пройдено'}
            </span>
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            Критических ошибок безопасности: {resultAttempt.criticalErrorsCount} · Версия теста:{' '}
            {resultAttempt.assessmentVersion} · Попытка сохранена в личном кабинете.
          </p>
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
          return (
            <fieldset key={q.id} className="reading-surface stack-md" style={{ margin: 0 }}>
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
                  {selected.map((optId, idx) => {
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
                            disabled={Boolean(resultAttempt) || idx === selected.length - 1}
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
                <p className="muted" style={{ margin: 0, fontSize: '0.92rem' }}>
                  <strong>Пояснение:</strong> {q.explanation}
                </p>
              )}
            </fieldset>
          );
        })}
      </div>

      {!resultAttempt && (
        <div>
          <button type="button" className="btn btn-primary" onClick={() => void handleSubmit()}>
            Завершить и проверить ответы
          </button>
        </div>
      )}
    </div>
  );
}
