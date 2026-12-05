import { useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import type { AssessmentMode, CompletionStatus } from '@/core/contracts/learning';
import type { MotionPreference, QualityPreference } from '@/core/contracts/preferences';
import { useAppState } from '@/core/state/AppStateContext';
import {
  ALL_COURSES,
  getAssessmentById,
  getLessonById,
  getScenarioById,
} from '@/courses/catalog';

const LESSON_STATUS_LABELS: Readonly<Record<CompletionStatus, string>> = {
  viewed: 'Просмотрен',
  completed: 'Освоен',
  assessment_passed: 'Проверка пройдена',
  practice_pending: 'Ожидает очной практики',
  verified: 'Подтверждён',
  outdated: 'Требует обновления',
};

const ASSESSMENT_MODE_LABELS: Readonly<Record<AssessmentMode, string>> = {
  training: 'Тренировочный режим',
  exam: 'Итоговая проверка',
};

export function SettingsPage() {
  const { snapshot, effective, updatePreferences } = useAppState();
  const prefs = snapshot.preferences;

  return (
    <div className="stack-lg">
      <section className="reading-surface stack-md">
        <span className="badge">Адаптация пространства · Режим: {effective.qualityTier}</span>
        <h1 style={{ margin: 0 }}>Настройки пространства</h1>
        <p className="muted" style={{ margin: 0 }}>
          Качество графики, ограничения движения, режим концентрации FOCUS MODE, контрастность и
          звук управляются независимо и сохраняются локально.
        </p>

        <div className="grid-cards">
          <div className="panel">
            <label htmlFor="quality-select">
              <strong>Качество графики (активно: {effective.qualityTier})</strong>
            </label>
            <select
              id="quality-select"
              value={prefs.qualityPreference}
              onChange={(e) =>
                void updatePreferences({ qualityPreference: e.target.value as QualityPreference })
              }
            >
              <option value="AUTO">Автоматическое — рекомендуется</option>
              <option value="CINEMATIC">CINEMATIC — максимум деталей и Bloom</option>
              <option value="HIGH">HIGH — высокое качество</option>
              <option value="BALANCED">BALANCED — баланс качества и скорости</option>
              <option value="LITE">LITE — экономия ресурсов</option>
              <option value="STATIC">STATIC — 2D без WebGL</option>
            </select>
          </div>

          <div className="panel">
            <label htmlFor="motion-select">
              <strong>Движение и анимации</strong>
            </label>
            <select
              id="motion-select"
              value={prefs.motionPreference}
              onChange={(e) =>
                void updatePreferences({ motionPreference: e.target.value as MotionPreference })
              }
            >
              <option value="SYSTEM">Как в настройках устройства</option>
              <option value="REDUCED">Минимальное движение</option>
              <option value="NONE">Без декоративного движения</option>
            </select>
          </div>
        </div>

        <label className="switch-row">
          <span className="switch-copy">
            <strong>FOCUS MODE (спокойное обучение)</strong>
            <span className="muted" style={{ fontSize: '0.9rem' }}>
              Отключает 3D-декор, движение камеры, частицы и фоновый звук, оставляя чистый учебный
              материал.
            </span>
          </span>
          <input
            type="checkbox"
            className="toggle-switch"
            checked={prefs.focusMode}
            onChange={(e) => void updatePreferences({ focusMode: e.target.checked })}
          />
        </label>

        <label className="switch-row">
          <span className="switch-copy">
            <strong>Повышенная контрастность</strong>
            <span className="muted" style={{ fontSize: '0.9rem' }}>
              Максимально чёткие границы элементов и высокий контраст текста.
            </span>
          </span>
          <input
            type="checkbox"
            className="toggle-switch"
            checked={prefs.highContrast}
            onChange={(e) => void updatePreferences({ highContrast: e.target.checked })}
          />
        </label>

        <div className="panel stack-md">
          <label
            className="switch-row"
            style={{ border: 'none', padding: 0, background: 'transparent' }}
          >
            <span className="switch-copy">
              <strong>Атмосферная музыка и отклики</strong>
              <span className="muted" style={{ fontSize: '0.9rem' }}>
                Отключены по умолчанию. Во время итогового теста музыка приглушается автоматически.
              </span>
            </span>
            <input
              type="checkbox"
              className="toggle-switch"
              checked={prefs.soundEnabled}
              onChange={(e) => void updatePreferences({ soundEnabled: e.target.checked })}
            />
          </label>

          <div className="stack-md" style={{ gap: '0.45rem' }}>
            <label htmlFor="sound-volume" className="muted" style={{ fontSize: '0.9rem' }}>
              Громкость: <strong>{Math.round(prefs.soundVolume * 100)}%</strong>
            </label>
            <input
              id="sound-volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              disabled={!prefs.soundEnabled}
              value={prefs.soundVolume}
              onChange={(e) => void updatePreferences({ soundVolume: Number(e.target.value) })}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

export function ProfilePage() {
  const { snapshot, exportProgressJson, importProgressJson } = useAppState();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleDownloadBackup = () => {
    const json = exportProgressJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `safety-universe-progress-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Резервная копия прогресса сохранена в файл JSON.');
  };

  const handleImportBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await importProgressJson(text);
    setStatusMsg(res.ok ? 'Прогресс успешно восстановлен из файла.' : res.message);
    event.target.value = '';
  };

  const lessonList = Object.values(snapshot.lessons).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const scenarioEntries = Object.entries(snapshot.scenarios);

  return (
    <div className="stack-lg">
      <section className="reading-surface stack-md">
        <span className="badge">Локальный ознакомительный режим (IndexedDB)</span>
        <h1 style={{ margin: 0 }}>Личный кабинет и прогресс</h1>
        <p className="muted" style={{ margin: 0 }}>
          Данные хранятся только в этом браузере без передачи на сервер и без сбора персональных
          данных. Используйте экспорт JSON для переноса или резервного копирования.
        </p>

        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={handleDownloadBackup}>
            Экспортировать прогресс (JSON)
          </button>
          <label className="btn">
            Восстановить из JSON
            <input
              type="file"
              accept="application/json"
              className="sr-only"
              onChange={(e) => void handleImportBackup(e)}
            />
          </label>
        </div>

        {statusMsg && (
          <p role="status" aria-live="polite" style={{ margin: 0, color: 'var(--status-info)' }}>
            {statusMsg}
          </p>
        )}
      </section>

      <section className="reading-surface stack-md">
        <h2 style={{ margin: 0 }}>Изученные уроки ({lessonList.length})</h2>
        {lessonList.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            Вы ещё не открывали уроки.{' '}
            <Link to="/directions/occupational-safety">Перейти в «Охрану труда»</Link>
          </p>
        ) : (
          lessonList.map((rec) => {
            const lesson = getLessonById(rec.lessonId);
            const course = lesson
              ? ALL_COURSES.find((c) => c.id === lesson.courseId) ?? null
              : null;
            const statusText = LESSON_STATUS_LABELS[rec.status] ?? rec.status;
            const isDone =
              rec.status === 'completed' ||
              rec.status === 'verified' ||
              rec.status === 'assessment_passed' ||
              rec.selfCheckPassed;
            const lessonPath =
              course && lesson ? `/courses/${course.slug}/lessons/${lesson.slug}` : null;

            return (
              <div key={rec.lessonId} className="panel profile-item-row">
                <div className="stack-md" style={{ gap: '6px' }}>
                  <div className="btn-row" style={{ alignItems: 'center' }}>
                    <span className={isDone ? 'badge badge-ok' : 'badge'}>{statusText}</span>
                    {rec.bookmarked && <span className="badge badge-warn">В закладках ★</span>}
                  </div>
                  <strong>{lesson?.title ?? rec.lessonId}</strong>
                  {course && (
                    <span className="muted" style={{ fontSize: '0.88rem' }}>
                      Курс: {course.title}
                    </span>
                  )}
                  <span className="muted" style={{ fontSize: '0.86rem' }}>
                    Версия урока: {rec.lessonVersion} · Обновлено:{' '}
                    {new Date(rec.updatedAt).toLocaleString('ru-RU')}
                  </span>
                </div>
                {lessonPath && (
                  <div className="profile-item-action">
                    <Link to={lessonPath} className="btn">
                      {isDone ? 'Повторить урок' : 'Продолжить урок'}
                    </Link>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>

      {scenarioEntries.length > 0 && (
        <section className="reading-surface stack-md">
          <h2 style={{ margin: 0 }}>Практические тренажёры ({scenarioEntries.length})</h2>
          {scenarioEntries.map(([scenarioId, run]) => {
            const spec = getScenarioById(scenarioId);
            const outcomeLabel =
              run.outcome === 'success'
                ? 'Пройдено безопасно'
                : run.outcome === 'critical_failure'
                  ? 'Остановлен (критическая ошибка)'
                  : 'В процессе';
            const badgeClass =
              run.outcome === 'success'
                ? 'badge badge-ok'
                : run.outcome === 'critical_failure'
                  ? 'badge badge-danger'
                  : 'badge';

            return (
              <div key={scenarioId} className="panel profile-item-row">
                <div className="stack-md" style={{ gap: '6px' }}>
                  <span className={badgeClass}>{outcomeLabel}</span>
                  <strong>{spec?.title ?? scenarioId}</strong>
                  <span className="muted" style={{ fontSize: '0.88rem' }}>
                    Баллы: {run.score}
                    {spec ? ` из ${spec.maxScore}` : ''} · Версия: {run.scenarioVersion}
                  </span>
                </div>
                <div className="profile-item-action">
                  <Link to={`/simulators/${scenarioId}`} className="btn">
                    {run.finished ? 'Пройти снова' : 'Продолжить тренажёр'}
                  </Link>
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section className="reading-surface stack-md">
        <h2 style={{ margin: 0 }}>История самопроверок ({snapshot.attempts.length})</h2>
        {snapshot.attempts.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            Попыток пока нет.
          </p>
        ) : (
          snapshot.attempts.map((att) => {
            const spec = getAssessmentById(att.assessmentId);
            const modeLabel = ASSESSMENT_MODE_LABELS[att.mode] ?? att.mode;

            return (
              <div key={att.attemptId} className="panel profile-item-row">
                <div className="stack-md" style={{ gap: '6px' }}>
                  <div className="btn-row" style={{ alignItems: 'center' }}>
                    <span className={att.passed ? 'badge badge-ok' : 'badge badge-danger'}>
                      {att.passed ? 'Пройдено (ознакомительно)' : 'Не пройдено'}
                    </span>
                    <span className="badge">{modeLabel}</span>
                  </div>
                  <strong>
                    {att.scorePercent}% — {spec?.title ?? att.assessmentId}
                  </strong>
                  <span className="muted" style={{ fontSize: '0.86rem' }}>
                    Критических ошибок: {att.criticalErrorsCount} · Версия курса:{' '}
                    {att.courseVersion} · Версия теста: {att.assessmentVersion} ·{' '}
                    {new Date(att.completedAt).toLocaleString('ru-RU')}
                  </span>
                </div>
                {spec && (
                  <div className="profile-item-action">
                    <Link to={`/tests/${spec.id}`} className="btn btn-ghost">
                      Открыть тест
                    </Link>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
