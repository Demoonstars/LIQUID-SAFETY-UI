import type { QualityTier } from './preferences';

export type SceneId = 'hub' | 'industrial' | 'fire' | 'life' | 'resilience';

export type SceneLifecycleState =
  | 'UNLOADED'
  | 'PREPARING'
  | 'READY'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'ERROR'
  | 'DISPOSED';

export type TransitionStrategy = 'BLEND' | 'FADE_SWAP' | 'INSTANT';

/**
 * Приоритет конфликтующих событий (меньше число = выше приоритет).
 */
export enum EngineEventPriority {
  CONTEXT_LOST_OR_FATAL = 1,
  USER_STOP_MOTION = 2,
  PAGE_HIDDEN = 3,
  NAVIGATION = 4,
  ADAPTIVE_QUALITY = 5,
  DECORATIVE = 6,
}

export interface QualityEffectsMatrix {
  readonly pbr: 'full' | 'simplified' | 'none';
  readonly bakedLighting: boolean;
  readonly dynamicShadows: 'full' | 'limited' | 'none';
  readonly dynamicReflections: 'full' | 'limited' | 'none';
  readonly bloom: 'full' | 'simplified' | 'none';
  readonly depthOfField: 'full' | 'selective' | 'none';
  readonly volumetricLighting: 'selective' | 'none';
  readonly ssr: 'selective' | 'none';
  readonly fluidDistortion: 'full' | 'limited' | 'none';
  readonly rayMarching: 'selective' | 'none';
  readonly particleDensity: number; // 0..1
}

export interface QualityProfile {
  readonly tier: QualityTier;
  readonly targetFps: number;
  readonly frameBudgetMs: number;
  readonly maxDpr: number;
  readonly maxDrawCalls: number;
  readonly maxTriangles: number;
  readonly maxTextureSize: number;
  readonly maxShadowLights: number;
  readonly maxPostPasses: number;
  readonly approxGpuBudgetMb: number;
  readonly maxSceneNetworkMb: number;
  readonly transitionStrategy: TransitionStrategy;
  readonly effects: QualityEffectsMatrix;
}

export interface SceneContract {
  readonly id: SceneId;
  readonly state: SceneLifecycleState;

  prepare(signal: AbortSignal, profile: QualityProfile): Promise<void>;
  activate(): void;
  update(deltaTimeSec: number): void;
  resize(width: number, height: number, dpr: number): void;
  applyQuality(profile: QualityProfile): void;
  suspend(): void;
  resume(): void;
  deactivate(): void;
  /** Должен быть идемпотентным: повторный вызов безопасен. */
  dispose(): void;
}

export interface ResourceRecord {
  readonly id: string;
  readonly kind: 'geometry' | 'material' | 'texture' | 'renderTarget' | 'audio' | 'other';
  readonly approxBytes: number;
  readonly owners: ReadonlySet<string>;
  readonly lastUsedAt: number;
}

export interface ResourceRegistryContract {
  acquire<T>(
    id: string,
    ownerId: string,
    kind: ResourceRecord['kind'],
    approxBytes: number,
    factory: () => T,
    onDispose: (resource: T) => void,
  ): T;
  release(id: string, ownerId: string): void;
  releaseOwner(ownerId: string): void;
  getApproxMemoryBytes(): number;
}

export interface NavigationRequest {
  readonly transitionId: number;
  readonly targetSceneId: SceneId | null; // null = сцена приглушена/не требуется (урок, тест)
  readonly priority: EngineEventPriority;
}

export interface ExperienceRuntimeContract {
  readonly activeSceneId: SceneId | null;
  readonly contextLost: boolean;

  requestScene(sceneId: SceneId | null): Promise<void>;
  handleContextLost(): void;
  handleContextRestored(): Promise<void>;
  handleVisibilityChange(hidden: boolean): void;
  destroy(): void;
}
