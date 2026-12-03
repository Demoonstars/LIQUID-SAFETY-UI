import { useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { audioManager } from '@/audio/audioManager';
import type { SceneId } from '@/core/contracts/engine';
import type { DirectionId } from '@/core/contracts/learning';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import type { ExperienceRuntime } from '@/engine/ExperienceRuntime';

function resolveSceneForPath(pathname: string): SceneId | null {
  if (pathname === '/') return 'hub';
  if (
    pathname.startsWith('/directions/occupational-safety') ||
    pathname.startsWith('/courses/workplace-risks-and-ppe') ||
    pathname.startsWith('/simulators/sim-ot')
  ) {
    return 'industrial';
  }
  return null;
}

function resolveAudioSceneForPath(pathname: string): SceneId | null {
  if (pathname === '/') return 'hub';
  if (
    pathname.includes('occupational-safety') ||
    pathname.includes('workplace-risks-and-ppe') ||
    pathname.includes('sim-ot') ||
    pathname.includes('test-ot')
  ) {
    return 'industrial';
  }
  return null;
}

export function ExperienceStageBridge() {
  const { effective, snapshot, updatePreferences } = useAppState();
  const location = useLocation();
  const runtimeRef = useRef<ExperienceRuntime | null>(null);
  const loadingRuntimeRef = useRef(false);

  const targetScene = resolveSceneForPath(location.pathname);
  const targetAudioScene = resolveAudioSceneForPath(location.pathname);

  // Какие направления уже сданы (тест пройден успешно -> Чёрная дыра превращается в Планету!)
  const completedDirections = useMemo(() => {
    const done = new Set<DirectionId>();
    for (const attempt of snapshot.attempts) {
      if (attempt.passed && attempt.assessmentId.includes('ot')) {
        done.add('occupational-safety');
      }
    }
    return done;
  }, [snapshot.attempts]);

  // 1. Глобальный аудиодвижок (единый синглтон)
  useEffect(() => {
    const onVisibility = () => audioManager.setVisibilityHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    const unsubExam = experienceBus.on('examAudioMute', (muted) => {
      audioManager.setExamMuted(muted);
    });
    const unsubSfx = experienceBus.on('uiSound', (kind) => {
      audioManager.playUiTone(kind);
    });

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      unsubExam();
      unsubSfx();
    };
  }, []);

  useEffect(() => {
    audioManager.setFocusMode(snapshot.preferences.focusMode);
    audioManager.setVolume(snapshot.preferences.soundVolume);
    audioManager.setEnabled(snapshot.preferences.soundEnabled);
  }, [
    snapshot.preferences.focusMode,
    snapshot.preferences.soundVolume,
    snapshot.preferences.soundEnabled,
  ]);

  useEffect(() => {
    void audioManager.setScene(targetAudioScene);
  }, [targetAudioScene]);

  // 2. Изолированный 3D-движок: стартует сразу под прелодером, чтобы фон был готов на 100%
  useEffect(() => {
    let effectCancelled = false;

    if (!effective.webglEnabled) {
      if (runtimeRef.current) {
        runtimeRef.current.destroy();
        runtimeRef.current = null;
      }
      experienceBus.emit('sceneReady', { sceneId: null });
      return undefined;
    }

    const syncRuntime = async () => {
      const container = document.getElementById('experience-stage-root');
      if (!container) return;

      if (!runtimeRef.current) {
        if (targetScene === null || loadingRuntimeRef.current) {
          experienceBus.emit('sceneReady', { sceneId: null });
          return;
        }

        loadingRuntimeRef.current = true;
        try {
          const mod = await import('@/engine/ExperienceRuntime');
          if (effectCancelled || runtimeRef.current) return;

          runtimeRef.current = new mod.ExperienceRuntime(container, effective.qualityTier, {
            onFatalWebglFailure: () => {
              void updatePreferences({ qualityPreference: 'STATIC' });
            },
          });
        } finally {
          loadingRuntimeRef.current = false;
        }
      }

      if (effectCancelled || !runtimeRef.current) return;

      const rt = runtimeRef.current;
      rt.setQualityPreference(snapshot.preferences.qualityPreference, effective.qualityTier);
      rt.setMotionAllowed(effective.decorativeMotionAllowed);
      rt.syncCompletedDirections(completedDirections);
      rt.syncScenarioState(snapshot.scenarios['sim-ot-zone-check'] ?? null);
      await rt.requestScene(targetScene);
    };

    void syncRuntime();

    return () => {
      effectCancelled = true;
    };
  }, [
    effective.webglEnabled,
    effective.qualityTier,
    effective.decorativeMotionAllowed,
    snapshot.preferences.qualityPreference,
    snapshot.scenarios,
    completedDirections,
    targetScene,
    updatePreferences,
  ]);

  useEffect(() => {
    return () => {
      runtimeRef.current?.destroy();
      runtimeRef.current = null;
    };
  }, []);

  return null;
}
