import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AssessmentAttempt, LessonProgressRecord } from '@/core/contracts/learning';
import type {
  EffectiveExperienceState,
  QualityTier,
  UserPreferences,
} from '@/core/contracts/preferences';
import type { ScenarioRunState } from '@/core/contracts/scenario';
import {
  createEmptySnapshot,
  progressStore,
  type StorageWriteResult,
  type StoredProgressSnapshot,
} from '@/storage/progressStore';

interface AppStateContextValue {
  readonly snapshot: StoredProgressSnapshot;
  readonly effective: EffectiveExperienceState;
  readonly storageNotice: string | null;
  readonly ready: boolean;
  updatePreferences(patch: Partial<UserPreferences>): Promise<StorageWriteResult>;
  upsertLessonProgress(record: LessonProgressRecord): Promise<StorageWriteResult>;
  recordAssessmentAttempt(attempt: AssessmentAttempt): Promise<StorageWriteResult>;
  saveScenarioRun(run: ScenarioRunState): Promise<StorageWriteResult>;
  exportProgressJson(): string;
  importProgressJson(rawJson: string): Promise<StorageWriteResult>;
  clearStorageNotice(): void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

function detectSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function resolveInitialAutoTier(): QualityTier {
  if (typeof window === 'undefined') return 'STATIC';
  const cores = navigator.hardwareConcurrency ?? 4;
  const isNarrow = window.innerWidth < 768;
  if (cores <= 2) return 'LITE';
  if (isNarrow || cores <= 4) return 'BALANCED';
  return 'HIGH';
}

export function AppStateProvider({ children }: { readonly children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<StoredProgressSnapshot>(() => createEmptySnapshot());
  const snapshotRef = useRef<StoredProgressSnapshot>(snapshot);
  const writeQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const pendingWritesRef = useRef(0);

  const [ready, setReady] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(detectSystemReducedMotion);

  useEffect(() => {
    let active = true;
    void progressStore.load().then(({ snapshot: loaded, warning }) => {
      if (!active) return;
      if (pendingWritesRef.current === 0) {
        snapshotRef.current = loaded;
        setSnapshot(loaded);
      }
      if (warning) setStorageNotice(warning);
      setReady(true);
    });

    const unsubscribe = progressStore.subscribe((synced) => {
      // Игнорируем отложенные события, пока идут локальные записи в этой вкладке
      if (pendingWritesRef.current === 0) {
        snapshotRef.current = synced;
        setSnapshot(synced);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setSystemReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const persist = useCallback(
    (updater: (prev: StoredProgressSnapshot) => StoredProgressSnapshot): Promise<StorageWriteResult> => {
      const nextSnapshot: StoredProgressSnapshot = {
        ...updater(snapshotRef.current),
        updatedAt: new Date().toISOString(),
      };

      snapshotRef.current = nextSnapshot;
      setSnapshot(nextSnapshot);
      pendingWritesRef.current += 1;

      const executeWrite = async (): Promise<StorageWriteResult> => {
        try {
          const result = await progressStore.save(nextSnapshot);
          if (!result.ok) {
            setStorageNotice(result.message);
          }
          return result;
        } finally {
          pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
        }
      };

      const chained = writeQueueRef.current.then(executeWrite, executeWrite);
      writeQueueRef.current = chained;
      return chained;
    },
    [],
  );

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) =>
      persist((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ...patch },
      })),
    [persist],
  );

  const upsertLessonProgress = useCallback(
    (record: LessonProgressRecord) =>
      persist((prev) => ({
        ...prev,
        lessons: { ...prev.lessons, [record.lessonId]: record },
      })),
    [persist],
  );

  const recordAssessmentAttempt = useCallback(
    (attempt: AssessmentAttempt) =>
      persist((prev) => ({
        ...prev,
        attempts: [attempt, ...prev.attempts],
      })),
    [persist],
  );

  const saveScenarioRun = useCallback(
    (run: ScenarioRunState) =>
      persist((prev) => ({
        ...prev,
        scenarios: { ...prev.scenarios, [run.scenarioId]: run },
      })),
    [persist],
  );

  const exportProgressJson = useCallback(
    () => progressStore.exportJson(snapshotRef.current),
    [],
  );

  const importProgressJson = useCallback(async (rawJson: string): Promise<StorageWriteResult> => {
    const { result, snapshot: imported } = await progressStore.importJson(rawJson);
    if (result.ok && imported) {
      snapshotRef.current = imported;
      setSnapshot(imported);
      setStorageNotice(null);
    } else if (!result.ok) {
      setStorageNotice(result.message);
    }
    return result;
  }, []);

  const effective = useMemo<EffectiveExperienceState>(() => {
    const prefs = snapshot.preferences;
    const qualityTier: QualityTier =
      prefs.qualityPreference === 'AUTO' ? resolveInitialAutoTier() : prefs.qualityPreference;

    const reducedMotion =
      prefs.motionPreference === 'NONE' ||
      prefs.motionPreference === 'REDUCED' ||
      (prefs.motionPreference === 'SYSTEM' && systemReducedMotion);

    const decorativeMotionAllowed =
      prefs.motionPreference !== 'NONE' && !reducedMotion && !prefs.focusMode;

    return {
      qualityTier,
      webglEnabled: qualityTier !== 'STATIC' && !prefs.focusMode,
      reducedMotion,
      decorativeMotionAllowed,
      focusMode: prefs.focusMode,
      highContrast: prefs.highContrast,
      soundActive: prefs.soundEnabled && !prefs.focusMode && prefs.soundVolume > 0,
    };
  }, [snapshot.preferences, systemReducedMotion]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.focusMode = String(effective.focusMode);
    root.dataset.highContrast = String(effective.highContrast);
    root.dataset.motion =
      snapshot.preferences.motionPreference === 'NONE'
        ? 'none'
        : effective.reducedMotion
          ? 'reduced'
          : 'full';
  }, [
    effective.focusMode,
    effective.highContrast,
    effective.reducedMotion,
    snapshot.preferences.motionPreference,
  ]);

  const value = useMemo<AppStateContextValue>(
    () => ({
      snapshot,
      effective,
      storageNotice,
      ready,
      updatePreferences,
      upsertLessonProgress,
      recordAssessmentAttempt,
      saveScenarioRun,
      exportProgressJson,
      importProgressJson,
      clearStorageNotice: () => setStorageNotice(null),
    }),
    [
      snapshot,
      effective,
      storageNotice,
      ready,
      updatePreferences,
      upsertLessonProgress,
      recordAssessmentAttempt,
      saveScenarioRun,
      exportProgressJson,
      importProgressJson,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState должен использоваться внутри AppStateProvider.');
  }
  return ctx;
}
