import * as THREE from 'three';
import type {
  ExperienceRuntimeContract,
  QualityProfile,
  SceneContract,
  SceneId,
} from '@/core/contracts/engine';
import type { DirectionId } from '@/core/contracts/learning';
import type { QualityPreference, QualityTier } from '@/core/contracts/preferences';
import type { ScenarioRunState } from '@/core/contracts/scenario';
import { HubScene } from '@/scenes/HubScene';
import { IndustrialScene } from '@/scenes/IndustrialScene';
import { QualityManager } from './QualityManager';
import { ResourceRegistry } from './ResourceRegistry';

export interface RuntimeCallbacks {
  readonly onFatalWebglFailure: (reason: string) => void;
  readonly onQualityAdjusted?: (tier: QualityTier) => void;
}

export class ExperienceRuntime implements ExperienceRuntimeContract {
  activeSceneId: SceneId | null = null;
  contextLost = false;

  private readonly container: HTMLElement;
  private readonly callbacks: RuntimeCallbacks;
  private readonly registry = new ResourceRegistry();
  private readonly qualityManager: QualityManager;
  private readonly scenes = new Map<SceneId, SceneContract>();

  private renderer: THREE.WebGLRenderer | null = null;
  private rafId: number | null = null;
  private lastFrameTimeMs = 0;
  private pageHidden = false;
  private motionAllowed = true;

  private currentTransitionId = 0;
  private activeAbortController: AbortController | null = null;

  constructor(container: HTMLElement, initialTier: QualityTier, callbacks: RuntimeCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.qualityManager = new QualityManager(initialTier);

    this.initRenderer();
    this.registerScenes();
    this.bindEvents();
  }

  private initRenderer(): void {
    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: this.qualityManager.getActiveProfile().maxDpr > 1,
        alpha: false,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled =
        this.qualityManager.getActiveProfile().effects.dynamicShadows !== 'none';
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';

      this.container.replaceChildren(renderer.domElement);
      this.renderer = renderer;
      this.handleResize();
    } catch {
      this.renderer = null;
      this.callbacks.onFatalWebglFailure(
        'WebGL 2 недоступен в текущем браузере. Платформа переведена в стабильный статический режим.',
      );
    }
  }

  private registerScenes(): void {
    this.scenes.set('hub', new HubScene(this.registry));
    this.scenes.set('industrial', new IndustrialScene(this.registry));
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.onVisibilityEvent);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });

    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.addEventListener('webglcontextlost', this.onWebglContextLost);
      canvas.addEventListener('webglcontextrestored', this.onWebglContextRestored);
    }
  }

  private readonly onVisibilityEvent = (): void => {
    this.handleVisibilityChange(document.hidden);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') return;
    const nx = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1);

    const hub = this.scenes.get('hub');
    if (hub instanceof HubScene) hub.setPointerNormalized(nx, ny);

    const industrial = this.scenes.get('industrial');
    if (industrial instanceof IndustrialScene) industrial.setPointerNormalized(nx, ny);
  };

  private readonly onWebglContextLost = (event: Event): void => {
    event.preventDefault();
    this.handleContextLost();
  };

  private readonly onWebglContextRestored = (): void => {
    void this.handleContextRestored();
  };

  private readonly handleResize = (): void => {
    if (!this.renderer) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const profile = this.qualityManager.getActiveProfile();
    const dpr = Math.min(window.devicePixelRatio || 1, profile.maxDpr);

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);

    for (const scene of this.scenes.values()) {
      scene.resize(width, height, dpr);
    }
  };

  setQualityPreference(preference: QualityPreference, fallbackAutoTier: QualityTier): void {
    const profile = this.qualityManager.setPreference(preference, fallbackAutoTier);
    this.applyProfileToRuntime(profile);
  }

  setMotionAllowed(allowed: boolean): void {
    this.motionAllowed = allowed;
    const hub = this.scenes.get('hub');
    if (hub instanceof HubScene) hub.setMotionAllowed(allowed);
    const industrial = this.scenes.get('industrial');
    if (industrial instanceof IndustrialScene) industrial.setMotionAllowed(allowed);
  }

  setHighlightedDirection(directionId: DirectionId | null): void {
    const hub = this.scenes.get('hub');
    if (hub instanceof HubScene) {
      hub.setHighlightedDirection(directionId);
    }
  }

  syncScenarioState(run: ScenarioRunState | null): void {
    const industrial = this.scenes.get('industrial');
    if (industrial instanceof IndustrialScene) {
      industrial.syncScenarioState(run);
    }
  }

  private applyProfileToRuntime(profile: QualityProfile): void {
    if (this.renderer) {
      this.renderer.shadowMap.enabled = profile.effects.dynamicShadows !== 'none';
    }
    this.handleResize();
    for (const scene of this.scenes.values()) {
      scene.applyQuality(profile);
    }
  }

  async requestScene(sceneId: SceneId | null): Promise<void> {
    if (!this.renderer || this.contextLost) return;

    this.currentTransitionId += 1;
    const transitionId = this.currentTransitionId;

    if (this.activeAbortController) {
      this.activeAbortController.abort();
    }
    const abortController = new AbortController();
    this.activeAbortController = abortController;

    // Если целевая сцена не требуется (урок, тест, настройки) — останавливаем активную сцену и цикл кадров
    if (sceneId === null) {
      if (this.activeSceneId) {
        this.scenes.get(this.activeSceneId)?.deactivate();
      }
      this.activeSceneId = null;
      this.stopLoop();
      this.container.style.opacity = '0.18';
      return;
    }

    const targetScene = this.scenes.get(sceneId);
    if (!targetScene) {
      return;
    }

    this.qualityManager.setTransitionInProgress(true);
    this.container.style.opacity = '1';

    try {
      const profile = this.qualityManager.getActiveProfile();

      // В BALANCED / LITE сначала выгружаем старую сцену, чтобы не держать обе в VRAM
      if (
        profile.transitionStrategy === 'FADE_SWAP' &&
        this.activeSceneId &&
        this.activeSceneId !== sceneId
      ) {
        const prev = this.scenes.get(this.activeSceneId);
        prev?.deactivate();
        prev?.dispose();
      }

      if (targetScene.state === 'UNLOADED' || targetScene.state === 'DISPOSED') {
        await targetScene.prepare(abortController.signal, profile);
      }

      // Политика latest intent wins: отбрасываем устаревшую операцию
      if (abortController.signal.aborted || transitionId !== this.currentTransitionId) {
        return;
      }

      if (this.activeSceneId && this.activeSceneId !== sceneId) {
        const prev = this.scenes.get(this.activeSceneId);
        prev?.deactivate();
        prev?.dispose();
      }

      this.activeSceneId = sceneId;
      targetScene.activate();
      this.handleResize();
      this.startLoop();
    } catch {
      if (transitionId === this.currentTransitionId) {
        this.callbacks.onFatalWebglFailure(
          'Не удалось подготовить 3D-сцену. Переключено в статический режим без потери обучения.',
        );
      }
    } finally {
      if (transitionId === this.currentTransitionId) {
        this.qualityManager.setTransitionInProgress(false);
      }
    }
  }

  handleContextLost(): void {
    this.contextLost = true;
    this.stopLoop();
    if (this.activeSceneId) {
      this.scenes.get(this.activeSceneId)?.suspend();
    }
  }

  async handleContextRestored(): Promise<void> {
    this.contextLost = false;
    const resumeTarget = this.activeSceneId;

    for (const scene of this.scenes.values()) {
      scene.dispose();
    }
    this.registry.disposeAll();
    this.activeSceneId = null;

    if (resumeTarget) {
      await this.requestScene(resumeTarget);
    }
  }

  handleVisibilityChange(hidden: boolean): void {
    this.pageHidden = hidden;
    if (hidden) {
      this.stopLoop();
      if (this.activeSceneId) {
        this.scenes.get(this.activeSceneId)?.suspend();
      }
    } else if (!this.contextLost && this.activeSceneId) {
      this.scenes.get(this.activeSceneId)?.resume();
      this.startLoop();
    }
  }

  private startLoop(): void {
    if (this.rafId !== null || this.pageHidden || this.contextLost || !this.activeSceneId) {
      return;
    }
    this.lastFrameTimeMs = performance.now();
    const tick = (nowMs: number) => {
      if (this.pageHidden || this.contextLost || !this.activeSceneId || !this.renderer) {
        this.rafId = null;
        return;
      }

      const deltaMs = nowMs - this.lastFrameTimeMs;
      this.lastFrameTimeMs = nowMs;
      const deltaSec = Math.min(deltaMs / 1000, 0.1);

      const adjusted = this.qualityManager.recordFrame(deltaMs);
      if (adjusted) {
        this.applyProfileToRuntime(adjusted);
        this.callbacks.onQualityAdjusted?.(adjusted.tier);
      }

      const scene = this.scenes.get(this.activeSceneId);
      if (scene && scene.state === 'ACTIVE') {
        scene.update(this.motionAllowed ? deltaSec : deltaSec * 0.05);
        if (scene instanceof HubScene) {
          this.renderer.render(scene.threeScene, scene.camera);
        } else if (scene instanceof IndustrialScene) {
          this.renderer.render(scene.threeScene, scene.camera);
        }
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  destroy(): void {
    this.stopLoop();
    this.activeAbortController?.abort();

    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.onVisibilityEvent);
    window.removeEventListener('pointermove', this.onPointerMove);

    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.removeEventListener('webglcontextlost', this.onWebglContextLost);
      canvas.removeEventListener('webglcontextrestored', this.onWebglContextRestored);
    }

    for (const scene of this.scenes.values()) {
      scene.dispose();
    }
    this.scenes.clear();
    this.registry.disposeAll();

    this.renderer?.dispose();
    this.renderer = null;
    this.container.replaceChildren();
  }
}
