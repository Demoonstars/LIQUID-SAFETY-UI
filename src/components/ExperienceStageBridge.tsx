import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import type { SceneId } from '@/core/contracts/engine';
import { useAppState } from '@/core/state/AppStateContext';
import type { ExperienceRuntime } from '@/engine/ExperienceRuntime';

function resolveSceneForPath(pathname: string): SceneId | null {
  if (pathname === '/') return 'hub';
  if (
    pathname.startsWith('/directions/occupational-safety') ||
    pathname.startsWith('/simulators/sim-ot')
  ) {
    return 'industrial';
  }
  return null;
}

export function ExperienceStageBridge() {
  const { effective, snapshot, updatePreferences } = useAppState();
  const location = useLocation();
  const runtimeRef = useRef<ExperienceRuntime | null>(null);
  const cancelledRef = useRef(false);

  const targetScene = resolveSceneForPath(location.pathname);

  useEffect(() => {
    cancelledRef.current = false;

    if (!effective.webglEnabled) {
      if (runtimeRef.current) {
        runtimeRef.current.destroy();
        runtimeRef.current = null;
      }
      return undefined;
    }

    const mountRuntime = async () => {
      const container = document.getElementById('experience-stage-root');
      if (!container) return;

      if (!runtimeRef.current) {
        if (targetScene === null) {
          return;
        }
        const mod = await import('@/engine/ExperienceRuntime');
        if (cancelledRef.current) return;

        runtimeRef.current = new mod.ExperienceRuntime(container, effective.qualityTier, {
          onFatalWebglFailure: () => {
            void updatePreferences({ qualityPreference: 'STATIC' });
          },
        });
      }

      const rt = runtimeRef.current;
      rt.setQualityPreference(snapshot.preferences.qualityPreference, effective.qualityTier);
      rt.setMotionAllowed(effective.decorativeMotionAllowed);
      rt.setAudioState(effective.soundActive, snapshot.preferences.soundVolume);
      rt.syncScenarioState(snapshot.scenarios['sim-ot-zone-check'] ?? null);
      await rt.requestScene(targetScene);
    };

    void mountRuntime();

    return () => {
      cancelledRef.current = true;
    };
  }, [
    effective.webglEnabled,
    effective.qualityTier,
    effective.decorativeMotionAllowed,
    effective.soundActive,
    snapshot.preferences.qualityPreference,
    snapshot.preferences.soundVolume,
    snapshot.scenarios,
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
