import { useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import type { MotionPreference, QualityPreference } from '@/core/contracts/preferences';
import { useAppState } from '@/core/state/AppStateContext';

export function SettingsPage() {
  const { snapshot, effective, updatePreferences } = useAppState();
  const prefs = snapshot.preferences;

  return (
    <div className="stack-lg">
      <section className="reading-surface stack-md">
        <h1 style={{ margin: 0 }}>Настройки графики, движения и доступности</h1>
        <p className="muted" style={{ margin: 0 }}>
          Качество графики, ограничения движения, FOCUS MODE, контрастность и звук управляются
          независимо.
        </p>

        <div className="panel">
          <label htmlFor="quality-select">
            <strong>Качество графики (эффективный режим: {effective.qualityTier})</strong>
          </label>
          <select
            id="quality-select"
            value={prefs.qualityPreference}
            onChange={(e) =>
              void updatePreferences({ qualityPreference: e.target.value as QualityPreference })
            }
          >
            <option value="AUTO">Автоматическое (по возможностям и замерам)</option>
            <option value="CINEMATIC">CINEMATIC (максимум деталей)</option>
            <option value="HIGH">HIGH (высокое качество)</option>
            <option value="BALANCED">BALANCED (сбалансированное)</option>
            <option value="LITE">LITE (облегчённое 3D)</option>
            <option value="STATIC">STATIC (без WebGL, максимальная стабильность)</option>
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
            <option value="SYSTEM">Как в системе (prefers-reduced-motion)</option>
            <option value="REDUCED">Минимальное движение</option>
            <option value="NONE">Без декоративного движения</option>
          </select>
        </div>

        <label className="option-card">
          <input
            type="checkbox"
            checked={prefs.focusMode}
            onChange={(e) => void updatePreferences({ focusMode: e.target.checked })}
          />
          <span>
            <strong>FOCUS MODE (спокойное обучение)</strong> — отключает 3D-декор, частицы,
            движение камеры и звук, оставляя чистый учебный материал.
          </span>
        </label>

        <label className="option-card">
          <input
            type="checkbox"
            checked={prefs.highContrast}
            onChange={(e) => void updatePreferences({ highContrast: e.target.checked })}
          />
          <span>
            <strong>Повышенный контраст</strong> — максимально чёткие границы и контраст текста.
          </span>
        </label>

        <div className="panel">
          <label className="option-card">
            <input
              type="checkbox"
              checked={prefs.soundEnabled}
              onChange={(e) => void updatePreferences({ soundEnabled: e.target.checked })}
            />
            <span>
              <strong>Атмосферный звук</strong> (отключён по умолчанию; всегда дублируется визуально)
            </span>
          </label>
          <label htmlFor="sound-volume">
            Громкость: {Math.round(prefs.soundVolume * 100)}%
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

  const lessonList = Object.values(snapshot.lessons);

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
        <h2 style={{ margin: 0 }}>Уроки ({lessonList.length})</h2>
        {lessonList.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            Вы ещё не открывали уроки.{' '}
            <Link to="/courses/workplace-risks-and-ppe">Перейти к курсу</Link>
          </p>
        ) : (
          lessonList.map((rec) => (
            <div key={rec.lessonId} className="panel">
              <strong>{rec.lessonId}</strong>
              <span className="muted">
                Статус: {rec.status} · Версия: {rec.lessonVersion} · Закладка:{' '}
                {rec.bookmarked ? 'да' : 'нет'}
              </span>
            </div>
          ))
        )}
      </section>

      <section className="reading-surface stack-md">
        <h2 style={{ margin: 0 }}>История тестирования ({snapshot.attempts.length})</h2>
        {snapshot.attempts.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>Попыток пока нет.</p>
        ) : (
          snapshot.attempts.map((att) => (
            <div key={att.attemptId} className="panel">
              <strong>
                {att.scorePercent}% — {att.passed ? 'Пройдено (ознакомительно)' : 'Не пройдено'}
              </strong>
              <span className="muted">
                Режим: {att.mode} · Критических ошибок: {att.criticalErrorsCount} · Версия курса:{' '}
                {att.courseVersion} · Версия теста: {att.assessmentVersion} ·{' '}
                {new Date(att.completedAt).toLocaleString('ru-RU')}
              </span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
