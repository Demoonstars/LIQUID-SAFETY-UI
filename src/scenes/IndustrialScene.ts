import * as THREE from 'three';
import type {
  QualityProfile,
  SceneContract,
  SceneId,
  SceneLifecycleState,
} from '@/core/contracts/engine';
import type { ScenarioRunState } from '@/core/contracts/scenario';
import type { ResourceRegistry } from '@/engine/ResourceRegistry';

export class IndustrialScene implements SceneContract {
  readonly id: SceneId = 'industrial';
  state: SceneLifecycleState = 'UNLOADED';

  readonly threeScene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 80);

  private readonly registry: ResourceRegistry;
  private readonly rootGroup = new THREE.Group();

  private barrierMesh: THREE.Mesh | null = null;
  private helmetMesh: THREE.Mesh | null = null;
  private terminalMesh: THREE.Mesh | null = null;
  private scanBeam: THREE.Mesh | null = null;

  private pointerX = 0;
  private pointerY = 0;
  private elapsedSec = 0;
  private motionMultiplier = 1;

  private zoneChecked = false;
  private ppeChecked = false;
  private resolved = false;

  constructor(registry: ResourceRegistry) {
    this.registry = registry;
    this.threeScene.background = new THREE.Color(0x11151b);
    this.threeScene.fog = new THREE.FogExp2(0x11151b, 0.036);
    this.camera.position.set(0, 2.5, 8.6);
    this.camera.lookAt(0, 1.1, 0);
  }

  setPointerNormalized(nx: number, ny: number): void {
    this.pointerX = Math.max(-1, Math.min(1, nx));
    this.pointerY = Math.max(-1, Math.min(1, ny));
  }

  setMotionAllowed(allowed: boolean): void {
    this.motionMultiplier = allowed ? 1 : 0;
  }

  /**
   * Синхронизация визуальных акцентов с состоянием конечного автомата тренажёра.
   */
  syncScenarioState(run: ScenarioRunState | null): void {
    this.zoneChecked = Boolean(run?.flags.includes('zone_checked'));
    this.ppeChecked = Boolean(run?.flags.includes('ppe_checked'));
    this.resolved = Boolean(run?.flags.includes('reported') || run?.outcome === 'success');
  }

  async prepare(signal: AbortSignal, _profile: QualityProfile): Promise<void> {
    if (this.state !== 'UNLOADED' && this.state !== 'DISPOSED') return;
    this.state = 'PREPARING';

    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (signal.aborted) {
      this.dispose();
      return;
    }

    const owner = `scene:${this.id}`;

    // Освещение цеха
    const ambient = new THREE.HemisphereLight(0xc9d6e8, 0x181c22, 0.85);
    const overheadLight = new THREE.DirectionalLight(0xffe7c2, 1.5);
    overheadLight.position.set(4, 10, 5);
    const amberAccent = new THREE.PointLight(0xd99b26, 2.8, 14, 1.5);
    amberAccent.position.set(0, 3.2, -1);
    this.rootGroup.add(ambient, overheadLight, amberAccent);

    // Индустриальный пол
    const floorGeo = this.registry.acquire(
      'ind:floorGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(24, 24),
      (g) => g.dispose(),
    );
    const floorMat = this.registry.acquire(
      'ind:floorMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x1a2028,
          roughness: 0.62,
          metalness: 0.35,
        }),
      (m) => m.dispose(),
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.rootGroup.add(floor);

    // Несущие стальные фермы (InstancedMesh)
    const beamGeo = this.registry.acquire(
      'ind:beamGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.BoxGeometry(0.35, 6.5, 0.35),
      (g) => g.dispose(),
    );
    const steelMat = this.registry.acquire(
      'ind:steelMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x2d3744,
          roughness: 0.42,
          metalness: 0.72,
        }),
      (m) => m.dispose(),
    );
    const frameCount = 8;
    const frames = new THREE.InstancedMesh(beamGeo, steelMat, frameCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < frameCount; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      dummy.position.set(side * 5.2, 3.25, -4 + row * 3);
      dummy.updateMatrix();
      frames.setMatrixAt(i, dummy.matrix);
    }
    frames.instanceMatrix.needsUpdate = true;
    this.rootGroup.add(frames);

    // Объект 1: Защитное ограждение участка (сдвинуто до устранения нарушения)
    const barrierGeo = this.registry.acquire(
      'ind:barrierGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(2.6, 1.05, 0.14),
      (g) => g.dispose(),
    );
    const barrierMat = this.registry.acquire(
      'ind:barrierMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xd99b26,
          emissive: 0xd99b26,
          emissiveIntensity: 0.25,
          roughness: 0.4,
          metalness: 0.3,
        }),
      (m) => m.dispose(),
    );
    this.barrierMesh = new THREE.Mesh(barrierGeo, barrierMat);
    this.barrierMesh.position.set(-2.2, 0.55, -0.5);
    this.barrierMesh.rotation.y = 0.48; // Изначально сдвинуто
    this.rootGroup.add(this.barrierMesh);

    // Объект 2: Стенд СИЗ и стилизованная защитная каска
    const pedestalGeo = this.registry.acquire(
      'ind:pedestalGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.CylinderGeometry(0.55, 0.65, 1.0, 24),
      (g) => g.dispose(),
    );
    const pedestal = new THREE.Mesh(pedestalGeo, steelMat);
    pedestal.position.set(0, 0.5, 0.4);
    this.rootGroup.add(pedestal);

    const helmetGeo = this.registry.acquire(
      'ind:helmetGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.SphereGeometry(0.36, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
      (g) => g.dispose(),
    );
    const helmetMat = this.registry.acquire(
      'ind:helmetMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xf0b342,
          emissive: 0xd99b26,
          emissiveIntensity: 0.35,
          roughness: 0.28,
          metalness: 0.2,
        }),
      (m) => m.dispose(),
    );
    this.helmetMesh = new THREE.Mesh(helmetGeo, helmetMat);
    this.helmetMesh.position.set(0, 1.12, 0.4);
    this.rootGroup.add(this.helmetMesh);

    // Объект 3: Терминал связи с руководителем работ
    const terminalGeo = this.registry.acquire(
      'ind:terminalGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(0.75, 1.55, 0.35),
      (g) => g.dispose(),
    );
    const terminalMat = this.registry.acquire(
      'ind:terminalMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x222c38,
          emissive: 0x45c486,
          emissiveIntensity: 0.2,
          roughness: 0.35,
          metalness: 0.6,
        }),
      (m) => m.dispose(),
    );
    this.terminalMesh = new THREE.Mesh(terminalGeo, terminalMat);
    this.terminalMesh.position.set(2.35, 0.78, -0.3);
    this.terminalMesh.rotation.y = -0.35;
    this.rootGroup.add(this.terminalMesh);

    // Сканирующий луч контроля рисков
    const scanGeo = this.registry.acquire(
      'ind:scanGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.PlaneGeometry(8.5, 0.06),
      (g) => g.dispose(),
    );
    const scanMat = this.registry.acquire(
      'ind:scanMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshBasicMaterial({
          color: 0xd99b26,
          transparent: true,
          opacity: 0.35,
          side: THREE.DoubleSide,
        }),
      (m) => m.dispose(),
    );
    this.scanBeam = new THREE.Mesh(scanGeo, scanMat);
    this.scanBeam.rotation.x = -Math.PI / 2;
    this.scanBeam.position.set(0, 0.03, 0);
    this.rootGroup.add(this.scanBeam);

    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  activate(): void {
    if (this.state === 'READY' || this.state === 'SUSPENDED') {
      this.state = 'ACTIVE';
    }
  }

  suspend(): void {
    if (this.state === 'ACTIVE') {
      this.state = 'SUSPENDED';
    }
  }

  resume(): void {
    if (this.state === 'SUSPENDED') {
      this.state = 'ACTIVE';
    }
  }

  deactivate(): void {
    if (this.state === 'ACTIVE' || this.state === 'SUSPENDED') {
      this.state = 'READY';
    }
  }

  applyQuality(_profile: QualityProfile): void {
    // Базовая геометрия уже укладывается в бюджет LITE (< 40 draw calls)
  }

  resize(width: number, height: number, _dpr: number): void {
    const safeHeight = Math.max(1, height);
    this.camera.aspect = width / safeHeight;
    const portraitOffset = this.camera.aspect < 0.85 ? 2.4 : 0;
    this.camera.position.z = 8.6 + portraitOffset;
    this.camera.updateProjectionMatrix();
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;

    if (this.scanBeam) {
      this.scanBeam.position.z = Math.sin(this.elapsedSec * 0.9) * 2.4;
    }

    if (this.helmetMesh) {
      this.helmetMesh.rotation.y += dt * 0.5;
      const mat = this.helmetMesh.material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(this.resolved ? 0x45c486 : this.ppeChecked ? 0xf06565 : 0xd99b26);
    }

    if (this.barrierMesh) {
      const targetRot = this.resolved ? 0 : 0.48;
      this.barrierMesh.rotation.y += (targetRot - this.barrierMesh.rotation.y) * Math.min(1, deltaTimeSec * 4);
      const mat = this.barrierMesh.material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(this.resolved ? 0x45c486 : this.zoneChecked ? 0xf06565 : 0xd99b26);
    }

    if (this.terminalMesh) {
      const mat = this.terminalMesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = this.resolved ? 0.65 : 0.22;
    }

    const targetX = this.pointerX * 0.55 * this.motionMultiplier;
    const targetY = 2.5 + this.pointerY * 0.3 * this.motionMultiplier;
    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, deltaTimeSec * 4);
    this.camera.lookAt(0, 1.1, 0);
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    this.threeScene.remove(this.rootGroup);
    this.registry.releaseOwner(`scene:${this.id}`);
    this.barrierMesh = null;
    this.helmetMesh = null;
    this.terminalMesh = null;
    this.scanBeam = null;
    this.state = 'DISPOSED';
  }
}
