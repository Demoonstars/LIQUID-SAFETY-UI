import * as THREE from 'three';
import { audioManager } from '@/audio/audioManager';
import type {
  ExperienceRuntimeContract,
  QualityProfile,
  SceneContract,
  SceneId,
} from '@/core/contracts/engine';
import type { DirectionId } from '@/core/contracts/learning';
import type { QualityPreference, QualityTier } from '@/core/contracts/preferences';
import type { ScenarioRunState } from '@/core/contracts/scenario';
import { experienceBus } from '@/core/state/experienceBus';
import { HubScene } from '@/scenes/HubScene';
import { IndustrialScene } from '@/scenes/IndustrialScene';
import { PostProcessingPipeline } from './PostProcessingPipeline';
import { createStudioEnvironment } from './ProceduralTextures';
import { QualityManager } from './QualityManager';
import { ResourceRegistry } from './ResourceRegistry';

export interface RuntimeCallbacks {
  readonly onFatalWebglFailure: (reason: string) => void;
  readonly onQualityAdjusted?: (tier: QualityTier) => void;
}

const UI_BLOCKING_SELECTOR =
  'button, a, input, select, textarea, label, dialog, header, footer, .reading-surface, .panel, .notice-banner';

function detectSoftwareWebGL(gl: WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '')
      : String(gl.getParameter(gl.RENDERER) ?? '');
    return /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

export class ExperienceRuntime implements ExperienceRuntimeContract {
  activeSceneId: SceneId | null = null;
  contextLost = false;

  private readonly container: HTMLElement;
  private readonly callbacks: RuntimeCallbacks;
  private readonly registry = new ResourceRegistry();
  private readonly qualityManager: QualityManager;
  private readonly scenes = new Map<SceneId, SceneContract>();
  private readonly unsubscribers: Array<() => void> = [];

  private renderer: THREE.WebGLRenderer | null = null;
  private postPipeline: PostProcessingPipeline | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private isSoftwareRenderer = false;
  private rafId: number | null = null;
  private softTimerId: number | null = null;
  private lastFrameTimeMs = 0;
  private pageHidden = false;
  private motionAllowed = true;
  private lastHoveredObjectId: string | null = null;
  private readySignaledForScene: SceneId | null = null;

  private currentTransitionId = 0;
  private activeAbortController: AbortController | null = null;

  constructor(container: HTMLElement, initialTier: QualityTier, callbacks: RuntimeCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.qualityManager = new QualityManager(initialTier);

    this.initRenderer();
    this.registerScenes();
    this.applyEnvironmentToScenes();
    this.bindEvents();
    this.bindBus();
  }

  private initRenderer(): void {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) {
        throw new Error('WEBGL2_UNSUPPORTED');
      }

      this.isSoftwareRenderer = detectSoftwareWebGL(gl);
      if (this.isSoftwareRenderer && this.qualityManager.getActiveTier() !== 'STATIC') {
        this.qualityManager.forceTier('LITE');
      }

      const profile = this.qualityManager.getActiveProfile();
      const renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareRenderer && profile.maxDpr > 1,
        alpha: false,
        powerPreference: this.isSoftwareRenderer ? 'low-power' : 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.shadowMap.enabled =
        !this.isSoftwareRenderer && profile.effects.dynamicShadows !== 'none';
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';

      this.container.replaceChildren(renderer.domElement);
      this.renderer = renderer;

      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(1, this.container.clientHeight || window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, profile.maxDpr);

      if (!this.isSoftwareRenderer) {
        this.envRenderTarget = createStudioEnvironment(renderer);
      }
      this.postPipeline = new PostProcessingPipeline(renderer, width, height, dpr, profile);
      this.handleResize();
    } catch {
      this.renderer = null;
      experienceBus.emit('sceneReady', { sceneId: null });
      this.callbacks.onFatalWebglFailure(
        'WebGL 2 недоступен в текущем браузере. Платформа переведена в стабильный статический режим.',
      );
    }
  }

  private registerScenes(): void {
    this.scenes.set('hub', new HubScene(this.registry));
    this.scenes.set('industrial', new IndustrialScene(this.registry));
  }

  private applyEnvironmentToScenes(): void {
    const tex = this.envRenderTarget?.texture ?? null;
    for (const scene of this.scenes.values()) {
      if (scene instanceof HubScene || scene instanceof IndustrialScene) {
        scene.setEnvironmentMap(tex);
      }
    }
  }

  private bindBus(): void {
    this.unsubscribers.push(
      experienceBus.on('directionHover', (directionId) => {
        this.setHighlightedDirection(directionId);
      }),
      experienceBus.on('worldTransition', ({ directionId }) => {
        const hub = this.scenes.get('hub');
        if (hub instanceof HubScene && this.activeSceneId === 'hub') {
          hub.triggerPortalDive(directionId);
        }
      }),
      experienceBus.on('menuToggle', (open) => {
        const hub = this.scenes.get('hub');
        if (hub instanceof HubScene) hub.setMenuOpen(open);
        const industrial = this.scenes.get('industrial');
        if (industrial instanceof IndustrialScene) industrial.setMenuOpen(open);
      }),
    );
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('scroll', this.onScroll, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibilityEvent);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('click', this.onStageClick);

    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.addEventListener('webglcontextlost', this.onWebglContextLost);
      canvas.addEventListener('webglcontextrestored', this.onWebglContextRestored);
    }
  }

  private readonly onScroll = (): void => {
    const hub = this.scenes.get('hub');
    if (hub instanceof HubScene) {
      const maxScroll = Math.max(1, window.innerHeight * 0.85);
      hub.setScrollProgress(window.scrollY / maxScroll);
    }
  };

  private readonly onVisibilityEvent = (): void => {
    this.handleVisibilityChange(document.hidden);
  };

  private isOverBlockingUi(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return target.closest(UI_BLOCKING_SELECTOR) !== null;
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') return;
    const nx = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1);

    const hub = this.scenes.get('hub');
    if (hub instanceof HubScene) hub.setPointerNormalized(nx, ny);

    const industrial = this.scenes.get('industrial');
    if (industrial instanceof IndustrialScene) {
      industrial.setPointerNormalized(nx, ny);

      if (this.activeSceneId === 'industrial' && !this.isOverBlockingUi(event.target)) {
        const hovered = industrial.updateHoverAt(nx, ny);
        if (hovered !== this.lastHoveredObjectId) {
          this.lastHoveredObjectId = hovered;
          experienceBus.emit('scenarioObjectHovered', { objectId: hovered });
          if (hovered) {
            audioManager.playUiTone('hover');
          }
        }
      } else if (this.lastHoveredObjectId !== null) {
        this.lastHoveredObjectId = null;
        industrial.updateHoverAt(99, 99);
        experienceBus.emit('scenarioObjectHovered', { objectId: null });
      }
    }
  };

  private readonly onStageClick = (event: MouseEvent): void => {
    if (this.activeSceneId !== 'industrial') return;
    if (this.isOverBlockingUi(event.target)) return;

    const industrial = this.scenes.get('industrial');
    if (!(industrial instanceof IndustrialScene)) return;

    const nx = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    const picked = industrial.pickObject(nx, ny);

    if (picked) {
      audioManager.playUiTone('click');
      experienceBus.emit('scenarioObjectClicked', { objectId: picked });
    }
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
    this.postPipeline?.resize(width, height, dpr);

    for (const scene of this.scenes.values()) {
      scene.resize(width, height, dpr);
    }
  };

  setQualityPreference(preference: QualityPreference, fallbackAutoTier: QualityTier): void {
    const safeAutoTier: QualityTier = this.isSoftwareRenderer ? 'LITE' : fallbackAutoTier;
    const profile = this.qualityManager.setPreference(preference, safeAutoTier);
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

  syncCompletedDirections(completed: ReadonlySet<DirectionId>): void {
    const hub = this.scenes.get('hub');
    if (hub instanceof HubScene) {
      hub.syncCompletedDirections(completed);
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
      this.renderer.shadowMap.enabled =
        !this.isSoftwareRenderer && profile.effects.dynamicShadows !== 'none';
    }
    this.postPipeline?.applyQuality(profile);
    this.handleResize();
    for (const scene of this.scenes.values()) {
      scene.applyQuality(profile);
    }
  }

  async requestScene(sceneId: SceneId | null): Promise<void> {
    if (!this.renderer || this.contextLost) {
      experienceBus.emit('sceneReady', { sceneId: null });
      return;
    }

    this.currentTransitionId += 1;
    const transitionId = this.currentTransitionId;

    if (this.activeAbortController) {
      this.activeAbortController.abort();
    }
    const abortController = new AbortController();
    this.activeAbortController = abortController;

    if (sceneId === null) {
      if (this.activeSceneId) {
        this.scenes.get(this.activeSceneId)?.deactivate();
      }
      this.activeSceneId = null;
      this.stopLoop();
      this.container.style.opacity = '0.2';
      experienceBus.emit('sceneReady', { sceneId: null });
      return;
    }

    const targetScene = this.scenes.get(sceneId);
    if (!targetScene) {
      experienceBus.emit('sceneReady', { sceneId: null });
      return;
    }

    this.qualityManager.setTransitionInProgress(true);
    this.container.style.opacity = '1';

    try {
      const profile = this.qualityManager.getActiveProfile();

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

      if (abortController.signal.aborted || transitionId !== this.currentTransitionId) {
        return;
      }

      if (this.activeSceneId && this.activeSceneId !== sceneId) {
        const prev = this.scenes.get(this.activeSceneId);
        prev?.deactivate();
        prev?.dispose();
      }

      this.activeSceneId = sceneId;
      this.readySignaledForScene = null;
      targetScene.activate();
      this.onScroll();
      this.handleResize();
      this.startLoop();
    } catch {
      if (transitionId === this.currentTransitionId) {
        experienceBus.emit('sceneReady', { sceneId: null });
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
    this.envRenderTarget?.dispose();
    this.postPipeline?.dispose();

    if (this.renderer) {
      const profile = this.qualityManager.getActiveProfile();
      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(1, this.container.clientHeight || window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, profile.maxDpr);

      this.envRenderTarget = this.isSoftwareRenderer
        ? null
        : createStudioEnvironment(this.renderer);
      this.postPipeline = new PostProcessingPipeline(this.renderer, width, height, dpr, profile);
    } else {
      this.envRenderTarget = null;
      this.postPipeline = null;
    }

    this.applyEnvironmentToScenes();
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

  private renderScene(scene: SceneContract, deltaSec: number): void {
    if (!this.renderer) return;

    let threeScene: THREE.Scene | null = null;
    let camera: THREE.Camera | null = null;

    if (scene instanceof HubScene || scene instanceof IndustrialScene) {
      threeScene = scene.threeScene;
      camera = scene.camera;
    }

    if (!threeScene || !camera) return;

    if (this.postPipeline) {
      this.postPipeline.render(threeScene, camera, deltaSec);
    } else {
      this.renderer.render(threeScene, camera);
    }

    // Сообщаем прелодеру, что первый реальный 3D-кадр уже скомпилирован и отрисован!
    if (this.activeSceneId && this.readySignaledForScene !== this.activeSceneId) {
      this.readySignaledForScene = this.activeSceneId;
      experienceBus.emit('sceneReady', { sceneId: this.activeSceneId });
    }
  }

  private startLoop(): void {
    if (
      this.rafId !== null ||
      this.softTimerId !== null ||
      this.pageHidden ||
      this.contextLost ||
      !this.activeSceneId
    ) {
      return;
    }

    this.lastFrameTimeMs = performance.now();

    const stepFrame = (nowMs: number) => {
      if (this.pageHidden || this.contextLost || !this.activeSceneId || !this.renderer) {
        this.stopLoop();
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
        const effDt = this.motionAllowed ? deltaSec : deltaSec * 0.05;
        scene.update(effDt);
        this.renderScene(scene, effDt);
      }

      this.scheduleNextFrame(stepFrame);
    };

    this.scheduleNextFrame(stepFrame);
  }

  private scheduleNextFrame(stepFrame: (nowMs: number) => void): void {
    if (this.isSoftwareRenderer) {
      this.softTimerId = window.setTimeout(() => {
        this.softTimerId = null;
        stepFrame(performance.now());
      }, 90);
      return;
    }

    this.rafId = requestAnimationFrame((ts) => {
      this.rafId = null;
      stepFrame(ts);
    });
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.softTimerId !== null) {
      window.clearTimeout(this.softTimerId);
      this.softTimerId = null;
    }
  }

  destroy(): void {
    this.stopLoop();
    this.activeAbortController?.abort();

    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('scroll', this.onScroll);
    document.removeEventListener('visibilitychange', this.onVisibilityEvent);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('click', this.onStageClick);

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

    this.postPipeline?.dispose();
    this.postPipeline = null;
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;

    this.renderer?.dispose();
    this.renderer = null;
    this.container.replaceChildren();
  }
}
