import { useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { audioManager } from '@/audio/audioManager';
import type { SceneId } from '@/core/contracts/engine';
import type { DirectionId } from '@/core/contracts/learning';
import type { QualityPreference, QualityTier } from '@/core/contracts/preferences';
import type { ScenarioRunState } from '@/core/contracts/scenario';
import { useAppState } from '@/core/state/AppStateContext';
import { experienceBus } from '@/core/state/experienceBus';
import type { ExperienceRuntime } from '@/engine/ExperienceRuntime';

type RuntimeModule = typeof import('@/engine/ExperienceRuntime');

let runtimeModulePromise: Promise<RuntimeModule> | null = null;

function loadRuntimeModule(): Promise<RuntimeModule> {
  if (!runtimeModulePromise) {
    runtimeModulePromise = import('@/engine/ExperienceRuntime');
  }
  return runtimeModulePromise;
}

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

interface LatestSyncState {
  qualityPreference: QualityPreference;
  qualityTier: QualityTier;
  decorativeMotionAllowed: boolean;
  completedDirections: ReadonlySet<DirectionId>;
  scenarioRun: ScenarioRunState | null;
  targetScene: SceneId | null;
  webglEnabled: boolean;
}

export function ExperienceStageBridge() {
  const { effective, snapshot, updatePreferences } = useAppState();
  const location = useLocation();
  const runtimeRef = useRef<ExperienceRuntime | null>(null);
  const requestedSceneRef = useRef<SceneId | null>(null);
  const bootIdRef = useRef(0);

  const targetScene = resolveSceneForPath(location.pathname);
  const targetAudioScene = resolveAudioSceneForPath(location.pathname);
  const scenarioRun = snapshot.scenarios['sim-ot-zone-check'] ?? null;

  const completedDirections = useMemo(() => {
    const done = new Set<DirectionId>();
    for (const attempt of snapshot.attempts) {
      if (attempt.passed && attempt.assessmentId.includes('ot')) {
        done.add('occupational-safety');
      }
    }
    return done;
  }, [snapshot.attempts]);

  const latestRef = useRef<LatestSyncState>({
    qualityPreference: snapshot.preferences.qualityPreference,
    qualityTier: effective.qualityTier,
    decorativeMotionAllowed: effective.decorativeMotionAllowed,
    completedDirections,
    scenarioRun,
    targetScene,
    webglEnabled: effective.webglEnabled,
  });

  latestRef.current = {
    qualityPreference: snapshot.preferences.qualityPreference,
    qualityTier: effective.qualityTier,
    decorativeMotionAllowed: effective.decorativeMotionAllowed,
    completedDirections,
    scenarioRun,
    targetScene,
    webglEnabled: effective.webglEnabled,
  };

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

  useEffect(() => {
    bootIdRef.current += 1;
    const currentBootId = bootIdRef.current;

    if (!effective.webglEnabled) {
      if (runtimeRef.current) {
        runtimeRef.current.destroy();
        runtimeRef.current = null;
      }
      requestedSceneRef.current = null;
      experienceBus.emit('sceneReady', { sceneId: null });
      return;
    }

    const ensureRuntime = async () => {
      const container = document.getElementById('experience-stage-root');
      if (!container) return;

      if (!runtimeRef.current) {
        if (latestRef.current.targetScene === null) {
          experienceBus.emit('sceneReady', { sceneId: null });
          return;
        }

        const mod = await loadRuntimeModule();
        if (currentBootId !== bootIdRef.current || !latestRef.current.webglEnabled) {
          return;
        }

        const mountNode = document.getElementById('experience-stage-root');
        if (!mountNode) return;

        if (!runtimeRef.current) {
          runtimeRef.current = new mod.ExperienceRuntime(
            mountNode,
            latestRef.current.qualityTier,
            {
              onFatalWebglFailure: () => {
                void updatePreferences({ qualityPreference: 'STATIC' });
              },
            },
          );
        }
      }

      const rt = runtimeRef.current;
      if (!rt || currentBootId !== bootIdRef.current) return;

      const state = latestRef.current;
      rt.setQualityPreference(state.qualityPreference, state.qualityTier);
      rt.setMotionAllowed(state.decorativeMotionAllowed);
      rt.syncCompletedDirections(state.completedDirections);
      rt.syncScenarioState(state.scenarioRun);

      if (requestedSceneRef.current !== state.targetScene || rt.activeSceneId !== state.targetScene) {
        requestedSceneRef.current = state.targetScene;
        await rt.requestScene(state.targetScene);
      }
    };

    void ensureRuntime();
  }, [effective.webglEnabled, targetScene, updatePreferences]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.setQualityPreference(snapshot.preferences.qualityPreference, effective.qualityTier);
  }, [snapshot.preferences.qualityPreference, effective.qualityTier]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.setMotionAllowed(effective.decorativeMotionAllowed);
  }, [effective.decorativeMotionAllowed]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.syncCompletedDirections(completedDirections);
  }, [completedDirections]);

  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.syncScenarioState(scenarioRun);
  }, [scenarioRun]);

  useEffect(() => {
    return () => {
      bootIdRef.current += 1;
      runtimeRef.current?.destroy();
      runtimeRef.current = null;
      requestedSceneRef.current = null;
    };
  }, []);

  return null;
}
