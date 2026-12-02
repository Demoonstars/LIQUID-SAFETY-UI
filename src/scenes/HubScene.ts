import * as THREE from 'three';
import type {
  QualityProfile,
  SceneContract,
  SceneId,
  SceneLifecycleState,
} from '@/core/contracts/engine';
import type { DirectionId } from '@/core/contracts/learning';
import type { ResourceRegistry } from '@/engine/ResourceRegistry';

const DIRECTION_COLORS: Readonly<Record<DirectionId | 'neutral', number>> = {
  neutral: 0xd9a036,
  'occupational-safety': 0xd99b26,
  'fire-safety': 0xe05a2b,
  'first-aid': 0x2eb8a6,
  'civil-defense': 0x6a7cff,
};

export class HubScene implements SceneContract {
  readonly id: SceneId = 'hub';
  state: SceneLifecycleState = 'UNLOADED';

  readonly threeScene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 1, 0.1, 80);

  private readonly registry: ResourceRegistry;
  private readonly rootGroup = new THREE.Group();
  private readonly coreGroup = new THREE.Group();
  private readonly portalsGroup = new THREE.Group();

  private coreInnerMesh: THREE.Mesh | null = null;
  private coreOuterRing: THREE.Mesh | null = null;
  private coreSecondaryRing: THREE.Mesh | null = null;
  private corePointLight: THREE.PointLight | null = null;
  private particles: THREE.Points | null = null;

  private targetAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private currentAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);

  private pointerX = 0;
  private pointerY = 0;
  private elapsedSec = 0;
  private motionMultiplier = 1;

  constructor(registry: ResourceRegistry) {
    this.registry = registry;
    this.threeScene.background = new THREE.Color(0x0f1318);
    this.threeScene.fog = new THREE.FogExp2(0x0f1318, 0.032);
    this.camera.position.set(0, 2.3, 9.4);
    this.camera.lookAt(0, 1.35, 0);
  }

  setHighlightedDirection(directionId: DirectionId | null): void {
    const hex = directionId ? DIRECTION_COLORS[directionId] : DIRECTION_COLORS.neutral;
    this.targetAccentColor.setHex(hex);
  }

  setPointerNormalized(nx: number, ny: number): void {
    this.pointerX = Math.max(-1, Math.min(1, nx));
    this.pointerY = Math.max(-1, Math.min(1, ny));
  }

  setMotionAllowed(allowed: boolean): void {
    this.motionMultiplier = allowed ? 1 : 0;
  }

  async prepare(signal: AbortSignal, profile: QualityProfile): Promise<void> {
    if (this.state !== 'UNLOADED' && this.state !== 'DISPOSED') return;
    this.state = 'PREPARING';

    // Даём браузеру отдать кадр UI до сборки геометрии
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (signal.aborted) {
      this.dispose();
      return;
    }

    const owner = `scene:${this.id}`;

    // Освещение зала
    const hemiLight = new THREE.HemisphereLight(0xdce6f5, 0x161c24, 0.9);
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
    keyLight.position.set(6, 11, 7);
    keyLight.castShadow = profile.effects.dynamicShadows !== 'none';
    keyLight.shadow.mapSize.set(1024, 1024);

    this.corePointLight = new THREE.PointLight(DIRECTION_COLORS.neutral, 3.2, 16, 1.6);
    this.corePointLight.position.set(0, 1.6, 0);

    this.rootGroup.add(hemiLight, keyLight, this.corePointLight);

    // Архитектурный пол с мягким световым контуром
    const floorGeo = this.registry.acquire(
      'hub:floorGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.CircleGeometry(18, 64),
      (g) => g.dispose(),
    );
    const floorMat = this.registry.acquire(
      'hub:floorMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x151b22,
          roughness: 0.28,
          metalness: 0.45,
        }),
      (m) => m.dispose(),
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    this.rootGroup.add(floorMesh);

    // Световые направляющие кольца на полу
    const floorRingGeo = this.registry.acquire(
      'hub:floorRingGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.RingGeometry(3.4, 3.46, 72),
      (g) => g.dispose(),
    );
    const floorRingMat = this.registry.acquire(
      'hub:floorRingMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshBasicMaterial({
          color: 0xd9a036,
          transparent: true,
          opacity: 0.35,
          side: THREE.DoubleSide,
        }),
      (m) => m.dispose(),
    );
    const floorRing = new THREE.Mesh(floorRingGeo, floorRingMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.01;
    this.rootGroup.add(floorRing);

    // Архитектурные колонны зала (InstancedMesh для минимальных draw calls)
    const columnGeo = this.registry.acquire(
      'hub:columnGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.BoxGeometry(0.45, 7.5, 0.45),
      (g) => g.dispose(),
    );
    const columnMat = this.registry.acquire(
      'hub:columnMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x202934,
          roughness: 0.55,
          metalness: 0.3,
        }),
      (m) => m.dispose(),
    );
    const columnCount = 12;
    const columnsInstanced = new THREE.InstancedMesh(columnGeo, columnMat, columnCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < columnCount; i += 1) {
      const angle = (i / columnCount) * Math.PI * 2;
      const radius = 11.5;
      dummy.position.set(Math.cos(angle) * radius, 3.75, Math.sin(angle) * radius);
      dummy.rotation.y = -angle;
      dummy.updateMatrix();
      columnsInstanced.setMatrixAt(i, dummy.matrix);
    }
    columnsInstanced.instanceMatrix.needsUpdate = true;
    this.rootGroup.add(columnsInstanced);

    // Центральное Энергетическое Ядро Безопасности
    const coreGeo = this.registry.acquire(
      'hub:coreGeo',
      owner,
      'geometry',
      16384,
      () => new THREE.IcosahedronGeometry(0.72, 2),
      (g) => g.dispose(),
    );
    const coreMat = this.registry.acquire(
      'hub:coreMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x1b222c,
          emissive: DIRECTION_COLORS.neutral,
          emissiveIntensity: 0.85,
          roughness: 0.2,
          metalness: 0.8,
        }),
      (m) => m.dispose(),
    );
    this.coreInnerMesh = new THREE.Mesh(coreGeo, coreMat);

    const outerRingGeo = this.registry.acquire(
      'hub:outerRingGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.TorusGeometry(1.18, 0.028, 16, 72),
      (g) => g.dispose(),
    );
    const outerRingMat = this.registry.acquire(
      'hub:outerRingMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshBasicMaterial({
          color: 0xf3f6fa,
          transparent: true,
          opacity: 0.65,
        }),
      (m) => m.dispose(),
    );
    this.coreOuterRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    this.coreSecondaryRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    this.coreSecondaryRing.scale.setScalar(0.84);
    this.coreSecondaryRing.rotation.x = Math.PI / 3;

    this.coreGroup.position.set(0, 1.65, 0);
    this.coreGroup.add(this.coreInnerMesh, this.coreOuterRing, this.coreSecondaryRing);
    this.rootGroup.add(this.coreGroup);

    // Четыре пространственных портала направлений
    const portalConfigs: ReadonlyArray<{ angle: number; color: number }> = [
      { angle: -0.75, color: DIRECTION_COLORS['occupational-safety'] },
      { angle: -0.25, color: DIRECTION_COLORS['fire-safety'] },
      { angle: 0.25, color: DIRECTION_COLORS['first-aid'] },
      { angle: 0.75, color: DIRECTION_COLORS['civil-defense'] },
    ];

    const archGeo = this.registry.acquire(
      'hub:portalArchGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.TorusGeometry(0.95, 0.04, 12, 48, Math.PI),
      (g) => g.dispose(),
    );

    portalConfigs.forEach((cfg, index) => {
      const portalMat = this.registry.acquire(
        `hub:portalMat:${index}`,
        owner,
        'material',
        512,
        () =>
          new THREE.MeshStandardMaterial({
            color: 0x26313d,
            emissive: cfg.color,
            emissiveIntensity: 0.55,
            roughness: 0.35,
            metalness: 0.7,
          }),
        (m) => m.dispose(),
      );
      const arch = new THREE.Mesh(archGeo, portalMat);
      const dist = 5.4;
      arch.position.set(Math.sin(cfg.angle) * dist, 1.15, -Math.cos(cfg.angle) * dist + 1.4);
      arch.lookAt(0, 1.15, 2.5);
      this.portalsGroup.add(arch);
    });
    this.rootGroup.add(this.portalsGroup);

    // Деликатные частицы в воздухе (масштабируются по QualityProfile)
    this.rebuildParticles(profile);

    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  private rebuildParticles(profile: QualityProfile): void {
    const owner = `scene:${this.id}`;
    if (this.particles) {
      this.rootGroup.remove(this.particles);
      this.registry.release('hub:particlesGeo', owner);
      this.registry.release('hub:particlesMat', owner);
      this.particles = null;
    }

    const count = Math.round(220 * profile.effects.particleDensity);
    if (count <= 0) return;

    const geo = this.registry.acquire(
      'hub:particlesGeo',
      owner,
      'geometry',
      count * 12,
      () => {
        const buffer = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          const i3 = i * 3;
          positions[i3] = (Math.random() - 0.5) * 14;
          positions[i3 + 1] = 0.3 + Math.random() * 4.5;
          positions[i3 + 2] = (Math.random() - 0.5) * 14;
        }
        buffer.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        return buffer;
      },
      (g) => g.dispose(),
    );

    const mat = this.registry.acquire(
      'hub:particlesMat',
      owner,
      'material',
      512,
      () =>
        new THREE.PointsMaterial({
          color: 0xe6edf7,
          size: 0.045,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        }),
      (m) => m.dispose(),
    );

    this.particles = new THREE.Points(geo, mat);
    this.rootGroup.add(this.particles);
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

  applyQuality(profile: QualityProfile): void {
    if (this.state === 'UNLOADED' || this.state === 'DISPOSED') return;
    this.rebuildParticles(profile);
  }

  resize(width: number, height: number, _dpr: number): void {
    const safeHeight = Math.max(1, height);
    this.camera.aspect = width / safeHeight;
    // На узких портретных экранах немного отодвигаем камеру, чтобы порталы не обрезались
    const portraitOffset = this.camera.aspect < 0.85 ? 2.1 : 0;
    this.camera.position.z = 9.4 + portraitOffset;
    this.camera.updateProjectionMatrix();
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;

    // Плавная смена цветового акцента ядра
    this.currentAccentColor.lerp(this.targetAccentColor, Math.min(1, deltaTimeSec * 5));
    if (this.corePointLight) {
      this.corePointLight.color.copy(this.currentAccentColor);
    }
    if (this.coreInnerMesh) {
      const mat = this.coreInnerMesh.material as THREE.MeshStandardMaterial;
      mat.emissive.copy(this.currentAccentColor);
      this.coreInnerMesh.rotation.y += dt * 0.45;
      this.coreInnerMesh.rotation.x = Math.sin(this.elapsedSec * 0.6) * 0.22;
    }

    if (this.coreOuterRing) {
      this.coreOuterRing.rotation.z += dt * 0.35;
      this.coreOuterRing.rotation.y = Math.cos(this.elapsedSec * 0.5) * 0.4;
    }
    if (this.coreSecondaryRing) {
      this.coreSecondaryRing.rotation.x -= dt * 0.42;
      this.coreSecondaryRing.rotation.y += dt * 0.28;
    }

    if (this.particles) {
      this.particles.rotation.y += dt * 0.035;
    }

    // Ограниченный параллакс камеры с сохранением композиции
    const targetX = this.pointerX * 0.65 * this.motionMultiplier;
    const targetY = 2.3 + this.pointerY * 0.35 * this.motionMultiplier;
    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, deltaTimeSec * 4);
    this.camera.lookAt(0, 1.35, 0);
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    this.threeScene.remove(this.rootGroup);
    this.registry.releaseOwner(`scene:${this.id}`);
    this.coreInnerMesh = null;
    this.coreOuterRing = null;
    this.coreSecondaryRing = null;
    this.corePointLight = null;
    this.particles = null;
    this.state = 'DISPOSED';
  }
}
