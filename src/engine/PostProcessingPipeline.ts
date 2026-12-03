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

  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private outputPass: OutputPass | null = null;

  private width: number;
  private height: number;
  private dpr: number;
  private currentSamples = 0;
  private enabled = false;
  private elapsedSec = 0;

  constructor(
    renderer: THREE.WebGLRenderer,
    width: number,
    height: number,
    dpr: number,
    profile: QualityProfile,
  ) {
    this.renderer = renderer;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = Math.max(1, dpr);

    this.applyQuality(profile);
  }

  private resolveSamples(profile: QualityProfile): number {
    if (!this.renderer.capabilities.isWebGL2) return 0;
    const maxSamples = Math.max(0, this.renderer.capabilities.maxSamples ?? 0);
    if (profile.tier === 'CINEMATIC') return Math.min(4, maxSamples);
    if (profile.tier === 'HIGH') return Math.min(2, maxSamples);
    return 0;
  }

  private ensureComposer(samples: number): void {
    if (this.composer && this.currentSamples === samples) return;
    if (this.composer) {
      this.disposeComposer();
    }

    this.currentSamples = samples;
    this.renderTarget = new THREE.WebGLRenderTarget(this.width, this.height, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      samples,
    });

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.setPixelRatio(this.dpr);
    this.composer.setSize(this.width, this.height);

    const dummyScene = new THREE.Scene();
    const dummyCamera = new THREE.PerspectiveCamera();
    this.renderPass = new RenderPass(dummyScene, dummyCamera);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      0.4,
      0.58,
      0.94,
    );

    this.gradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(this.outputPass);
  }

  private disposeComposer(): void {
    this.bloomPass?.dispose();
    this.gradePass?.dispose();
    this.outputPass?.dispose();
    this.renderTarget?.dispose();
    this.composer?.dispose();

    this.bloomPass = null;
    this.gradePass = null;
    this.outputPass = null;
    this.renderPass = null;
    this.renderTarget = null;
    this.composer = null;
    this.currentSamples = 0;
  }

  applyQuality(profile: QualityProfile): void {
    const bloomMode = profile.effects.bloom;

    if (bloomMode === 'none') {
      this.enabled = false;
      this.disposeComposer();
      return;
    }

    this.enabled = true;
    const targetSamples = this.resolveSamples(profile);
    this.ensureComposer(targetSamples);

    if (!this.bloomPass || !this.gradePass) return;

    this.bloomPass.enabled = true;

    if (profile.tier === 'CINEMATIC') {
      this.bloomPass.strength = 0.48;
      this.bloomPass.radius = 0.66;
      this.bloomPass.threshold = 0.92;
      this.gradePass.enabled = true;
    } else if (profile.tier === 'HIGH') {
      this.bloomPass.strength = 0.38;
      this.bloomPass.radius = 0.56;
      this.bloomPass.threshold = 0.95;
      this.gradePass.enabled = true;
    } else {
      this.bloomPass.strength = 0.26;
      this.bloomPass.radius = 0.44;
      this.bloomPass.threshold = 0.98;
      this.gradePass.enabled = false;
    }
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = Math.max(1, dpr);

    if (this.composer && this.bloomPass) {
      this.composer.setPixelRatio(this.dpr);
      this.composer.setSize(this.width, this.height);
      this.bloomPass.setSize(this.width, this.height);
    }
  }

  render(scene: THREE.Scene, camera: THREE.Camera, deltaSec: number): void {
    if (!this.enabled || !this.composer || !this.renderPass || !this.gradePass) {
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
    this.enabled = false;
    this.disposeComposer();
  }
}
