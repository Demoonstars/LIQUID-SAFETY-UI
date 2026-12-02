import gsap from 'gsap';
import * as THREE from 'three';
import type {
  QualityProfile,
  SceneContract,
  SceneId,
  SceneLifecycleState,
} from '@/core/contracts/engine';
import type { DirectionId } from '@/core/contracts/learning';
import type { ResourceRegistry } from '@/engine/ResourceRegistry';
import {
  createArchitecturalFloorMaterial,
  createEnergyCoreMaterial,
  createPortalFieldMaterial,
  type EnergyCoreUniforms,
  type FloorUniforms,
  type PortalUniforms,
} from '@/shaders/safetyShaders';

const DIRECTION_COLORS: Readonly<Record<DirectionId | 'neutral', number>> = {
  neutral: 0xd9a036,
  'occupational-safety': 0xd99b26,
  'fire-safety': 0xe05a2b,
  'first-aid': 0x2eb8a6,
  'civil-defense': 0x6a7cff,
};

const PORTAL_META: ReadonlyArray<{
  readonly directionId: DirectionId;
  readonly angle: number;
  readonly color: number;
}> = [
  { directionId: 'occupational-safety', angle: -0.78, color: DIRECTION_COLORS['occupational-safety'] },
  { directionId: 'fire-safety', angle: -0.26, color: DIRECTION_COLORS['fire-safety'] },
  { directionId: 'first-aid', angle: 0.26, color: DIRECTION_COLORS['first-aid'] },
  { directionId: 'civil-defense', angle: 0.78, color: DIRECTION_COLORS['civil-defense'] },
];

export class HubScene implements SceneContract {
  readonly id: SceneId = 'hub';
  state: SceneLifecycleState = 'UNLOADED';

  readonly threeScene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 1, 0.1, 80);

  private readonly registry: ResourceRegistry;
  private readonly rootGroup = new THREE.Group();
  private readonly coreGroup = new THREE.Group();
  private readonly portalsGroup = new THREE.Group();

  private coreMaterial: THREE.ShaderMaterial | null = null;
  private floorMaterial: THREE.ShaderMaterial | null = null;
  private portalFieldMaterials = new Map<DirectionId, THREE.ShaderMaterial>();

  private coreInnerMesh: THREE.Mesh | null = null;
  private coreOuterRing: THREE.Mesh | null = null;
  private coreSecondaryRing: THREE.Mesh | null = null;
  private corePointLight: THREE.PointLight | null = null;
  private particles: THREE.Points | null = null;

  private targetAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private currentAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private highlightedDirection: DirectionId | null = null;

  private readonly cameraState = {
    baseZ: 9.4,
    menuPullbackZ: 0,
    focusOffsetX: 0,
    entryOffsetZ: 0,
  };

  private pointerX = 0;
  private pointerY = 0;
  private elapsedSec = 0;
  private motionMultiplier = 1;

  constructor(registry: ResourceRegistry) {
    this.registry = registry;
    this.threeScene.background = new THREE.Color(0x0f1318);
    this.threeScene.fog = new THREE.FogExp2(0x0f1318, 0.03);
    this.camera.position.set(0, 2.3, this.cameraState.baseZ);
    this.camera.lookAt(0, 1.35, 0);
  }

  setHighlightedDirection(directionId: DirectionId | null): void {
    this.highlightedDirection = directionId;
    const hex = directionId ? DIRECTION_COLORS[directionId] : DIRECTION_COLORS.neutral;
    this.targetAccentColor.setHex(hex);

    const portal = PORTAL_META.find((p) => p.directionId === directionId);
    const targetOffsetX = portal ? Math.sin(portal.angle) * 1.15 : 0;

    gsap.killTweensOf(this.cameraState, 'focusOffsetX');
    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        focusOffsetX: targetOffsetX,
        duration: 0.75,
        ease: 'power3.out',
      });
    } else {
      this.cameraState.focusOffsetX = targetOffsetX;
    }
  }

  setMenuOpen(open: boolean): void {
    gsap.killTweensOf(this.cameraState, 'menuPullbackZ');
    const targetZ = open ? 2.6 : 0;

    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        menuPullbackZ: targetZ,
        duration: 0.6,
        ease: 'power3.out',
      });
    } else {
      this.cameraState.menuPullbackZ = targetZ;
    }
  }

  setPointerNormalized(nx: number, ny: number): void {
    this.pointerX = Math.max(-1, Math.min(1, nx));
    this.pointerY = Math.max(-1, Math.min(1, ny));
  }

  setMotionAllowed(allowed: boolean): void {
    this.motionMultiplier = allowed ? 1 : 0;
    if (this.coreMaterial) {
      (this.coreMaterial.uniforms as EnergyCoreUniforms).uPulseStrength.value = allowed ? 1.0 : 0.15;
    }
    if (this.floorMaterial) {
      (this.floorMaterial.uniforms as FloorUniforms).uRippleStrength.value = allowed ? 1.0 : 0.0;
    }
  }

  async prepare(signal: AbortSignal, profile: QualityProfile): Promise<void> {
    if (this.state !== 'UNLOADED' && this.state !== 'DISPOSED') return;
    this.state = 'PREPARING';

    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (signal.aborted) {
      this.dispose();
      return;
    }

    const owner = `scene:${this.id}`;

    // Освещение Международного центра знаний
    const hemiLight = new THREE.HemisphereLight(0xdce6f5, 0x161c24, 0.92);
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
    keyLight.position.set(6, 11, 7);
    keyLight.castShadow = profile.effects.dynamicShadows !== 'none';
    keyLight.shadow.mapSize.set(1024, 1024);

    this.corePointLight = new THREE.PointLight(DIRECTION_COLORS.neutral, 3.6, 18, 1.5);
    this.corePointLight.position.set(0, 1.65, 0);

    this.rootGroup.add(hemiLight, keyLight, this.corePointLight);

    // Архитектурный пол с кастомным GLSL-шейдером сетки и мягких световых волн
    const floorGeo = this.registry.acquire(
      'hub:floorGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.CircleGeometry(18, 64),
      (g) => g.dispose(),
    );
    this.floorMaterial = this.registry.acquire(
      'hub:floorShaderMat',
      owner,
      'material',
      2048,
      () => createArchitecturalFloorMaterial(DIRECTION_COLORS.neutral, 0x141a22, 1.15),
      (m) => m.dispose(),
    );
    const floorMesh = new THREE.Mesh(floorGeo, this.floorMaterial);
    floorMesh.rotation.x = -Math.PI / 2;
    this.rootGroup.add(floorMesh);

    // Световое кольцо вокруг постамента ядра
    const floorRingGeo = this.registry.acquire(
      'hub:floorRingGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.RingGeometry(3.35, 3.42, 72),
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
    floorRing.position.y = 0.015;
    this.rootGroup.add(floorRing);

    // Архитектурные колонны (InstancedMesh)
    const columnGeo = this.registry.acquire(
      'hub:columnGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.BoxGeometry(0.42, 7.8, 0.42),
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
          roughness: 0.5,
          metalness: 0.35,
        }),
      (m) => m.dispose(),
    );
    const columnCount = 12;
    const columnsInstanced = new THREE.InstancedMesh(columnGeo, columnMat, columnCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < columnCount; i += 1) {
      const angle = (i / columnCount) * Math.PI * 2;
      const radius = 11.5;
      dummy.position.set(Math.cos(angle) * radius, 3.9, Math.sin(angle) * radius);
      dummy.rotation.y = -angle;
      dummy.updateMatrix();
      columnsInstanced.setMatrixAt(i, dummy.matrix);
    }
    columnsInstanced.instanceMatrix.needsUpdate = true;
    this.rootGroup.add(columnsInstanced);

    // Центральное Энергетическое Ядро с процедурным GLSL-шейдером
    const coreGeo = this.registry.acquire(
      'hub:coreGeo',
      owner,
      'geometry',
      32768,
      () => new THREE.IcosahedronGeometry(0.76, 4),
      (g) => g.dispose(),
    );
    this.coreMaterial = this.registry.acquire(
      'hub:coreShaderMat',
      owner,
      'material',
      2048,
      () => createEnergyCoreMaterial(DIRECTION_COLORS.neutral),
      (m) => m.dispose(),
    );
    this.coreInnerMesh = new THREE.Mesh(coreGeo, this.coreMaterial);

    const outerRingGeo = this.registry.acquire(
      'hub:outerRingGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.TorusGeometry(1.22, 0.026, 16, 72),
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
          opacity: 0.62,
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

    // Четыре пространственных портала направлений + энергетические поля
    const archGeo = this.registry.acquire(
      'hub:portalArchGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.TorusGeometry(0.98, 0.045, 14, 48, Math.PI),
      (g) => g.dispose(),
    );
    const fieldGeo = this.registry.acquire(
      'hub:portalFieldGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(1.9, 1.05),
      (g) => g.dispose(),
    );

    this.portalFieldMaterials.clear();
    PORTAL_META.forEach((cfg, index) => {
      const portalMat = this.registry.acquire(
        `hub:portalMat:${index}`,
        owner,
        'material',
        512,
        () =>
          new THREE.MeshStandardMaterial({
            color: 0x26313d,
            emissive: cfg.color,
            emissiveIntensity: 0.6,
            roughness: 0.35,
            metalness: 0.72,
          }),
        (m) => m.dispose(),
      );
      const fieldMat = this.registry.acquire(
        `hub:portalFieldMat:${index}`,
        owner,
        'material',
        1024,
        () => createPortalFieldMaterial(cfg.color),
        (m) => m.dispose(),
      );
      this.portalFieldMaterials.set(cfg.directionId, fieldMat);

      const portalUnit = new THREE.Group();
      const arch = new THREE.Mesh(archGeo, portalMat);
      const field = new THREE.Mesh(fieldGeo, fieldMat);
      field.position.y = 0.48;
      portalUnit.add(arch, field);

      const dist = 5.5;
      portalUnit.position.set(Math.sin(cfg.angle) * dist, 1.05, -Math.cos(cfg.angle) * dist + 1.4);
      portalUnit.lookAt(0, 1.05, 2.5);
      this.portalsGroup.add(portalUnit);
    });
    this.rootGroup.add(this.portalsGroup);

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

    const count = Math.round(240 * profile.effects.particleDensity);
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
          opacity: 0.44,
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
      // Мягкий кинематографический влёт камеры при входе в зал
      gsap.killTweensOf(this.cameraState, 'entryOffsetZ');
      if (this.motionMultiplier > 0) {
        this.cameraState.entryOffsetZ = 1.6;
        gsap.to(this.cameraState, {
          entryOffsetZ: 0,
          duration: 0.9,
          ease: 'power3.out',
        });
      } else {
        this.cameraState.entryOffsetZ = 0;
      }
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
    gsap.killTweensOf(this.cameraState);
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
    const portraitOffset = this.camera.aspect < 0.85 ? 2.1 : 0;
    this.cameraState.baseZ = 9.4 + portraitOffset;
    this.camera.updateProjectionMatrix();
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;

    // Плавная интерполяция цвета ядра и пола
    this.currentAccentColor.lerp(this.targetAccentColor, Math.min(1, deltaTimeSec * 5));
    if (this.corePointLight) {
      this.corePointLight.color.copy(this.currentAccentColor);
    }

    if (this.coreMaterial) {
      const uniforms = this.coreMaterial.uniforms as EnergyCoreUniforms;
      uniforms.uTime.value = this.elapsedSec;
      uniforms.uColor.value.copy(this.currentAccentColor);
    }

    if (this.floorMaterial) {
      const uniforms = this.floorMaterial.uniforms as FloorUniforms;
      uniforms.uTime.value = this.elapsedSec;
      uniforms.uAccentColor.value.copy(this.currentAccentColor);
    }

    // Подсветка поля активного портала
    for (const [dirId, mat] of this.portalFieldMaterials.entries()) {
      const uniforms = mat.uniforms as PortalUniforms;
      uniforms.uTime.value = this.elapsedSec;
      const targetIntensity = this.highlightedDirection === dirId ? 0.62 : 0.24;
      uniforms.uIntensity.value += (targetIntensity - uniforms.uIntensity.value) * Math.min(1, deltaTimeSec * 6);
    }

    if (this.coreInnerMesh) {
      this.coreInnerMesh.rotation.y += dt * 0.35;
    }
    if (this.coreOuterRing) {
      this.coreOuterRing.rotation.z += dt * 0.32;
      this.coreOuterRing.rotation.y = Math.cos(this.elapsedSec * 0.5) * 0.38;
    }
    if (this.coreSecondaryRing) {
      this.coreSecondaryRing.rotation.x -= dt * 0.4;
      this.coreSecondaryRing.rotation.y += dt * 0.26;
    }
    if (this.particles) {
      this.particles.rotation.y += dt * 0.032;
    }

    const targetX = this.cameraState.focusOffsetX + this.pointerX * 0.6 * this.motionMultiplier;
    const targetY = 2.3 + this.pointerY * 0.32 * this.motionMultiplier;
    const targetZ =
      this.cameraState.baseZ + this.cameraState.menuPullbackZ + this.cameraState.entryOffsetZ;

    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, deltaTimeSec * 4.5);
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, deltaTimeSec * 4.5);
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, deltaTimeSec * 5);
    this.camera.lookAt(this.cameraState.focusOffsetX * 0.55, 1.35, 0);
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    this.threeScene.remove(this.rootGroup);
    this.registry.releaseOwner(`scene:${this.id}`);
    this.coreMaterial = null;
    this.floorMaterial = null;
    this.portalFieldMaterials.clear();
    this.coreInnerMesh = null;
    this.coreOuterRing = null;
    this.coreSecondaryRing = null;
    this.corePointLight = null;
    this.particles = null;
    this.state = 'DISPOSED';
  }
}
