import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { QualityProfile } from '@/core/contracts/engine';
import { CINEMATIC_GRADE_SHADER } from '@/shaders/safetyShaders';

export class PostProcessingPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly renderTarget: THREE.WebGLRenderTarget;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;
  private readonly outputPass: OutputPass;

  private enabled = true;
  private elapsedSec = 0;

  constructor(
    renderer: THREE.WebGLRenderer,
    width: number,
    height: number,
    dpr: number,
    profile: QualityProfile,
  ) {
    this.renderer = renderer;

    // HDR HalfFloat буфер позволяет UnrealBloomPass подсвечивать только истинные источники света (> 1.0)
    this.renderTarget = new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });

    this.composer = new EffectComposer(renderer, this.renderTarget);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(Math.max(1, width), Math.max(1, height));

    const dummyScene = new THREE.Scene();
    const dummyCamera = new THREE.PerspectiveCamera();
    this.renderPass = new RenderPass(dummyScene, dummyCamera);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
      0.52,
      0.62,
      0.84,
    );

    this.gradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(this.outputPass);

    this.applyQuality(profile);
  }

  applyQuality(profile: QualityProfile): void {
    const bloomMode = profile.effects.bloom;

    if (bloomMode === 'none') {
      // На LITE / STATIC постобработка отключается полностью ради максимального FPS
      this.enabled = false;
      this.bloomPass.enabled = false;
      this.gradePass.enabled = false;
      return;
    }

    this.enabled = true;
    this.bloomPass.enabled = true;

    if (profile.tier === 'CINEMATIC') {
      this.bloomPass.strength = 0.56;
      this.bloomPass.radius = 0.68;
      this.bloomPass.threshold = 0.82;
      this.gradePass.enabled = true;
    } else if (profile.tier === 'HIGH') {
      this.bloomPass.strength = 0.44;
      this.bloomPass.radius = 0.58;
      this.bloomPass.threshold = 0.86;
      this.gradePass.enabled = true;
    } else {
      // BALANCED: мягкий Bloom без дополнительного прохода цветокоррекции
      this.bloomPass.strength = 0.34;
      this.bloomPass.radius = 0.48;
      this.bloomPass.threshold = 0.9;
      this.gradePass.enabled = false;
    }
  }

  resize(width: number, height: number, dpr: number): void {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(safeW, safeH);
    this.bloomPass.setSize(safeW, safeH);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, deltaSec: number): void {
    if (!this.enabled) {
      this.renderer.render(scene, camera);
      return;
    }

    this.elapsedSec += deltaSec;
    const uTime = this.gradePass.uniforms['uTime'] as THREE.IUniform<number> | undefined;
    if (uTime) {
      uTime.value = this.elapsedSec;
    }

    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    this.composer.render(deltaSec);
  }

  dispose(): void {
    this.bloomPass.dispose();
    this.gradePass.dispose();
    this.outputPass.dispose();
    this.renderTarget.dispose();
    this.composer.dispose();
  }
}
