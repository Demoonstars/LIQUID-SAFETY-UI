import gsap from 'gsap';
import * as THREE from 'three';
import type {
  QualityProfile,
  SceneContract,
  SceneId,
  SceneLifecycleState,
} from '@/core/contracts/engine';
import type { DirectionId } from '@/core/contracts/learning';
import {
  createArchitecturalConcreteTextures,
  createBrushedMetalTextures,
  createSoftParticleTexture,
} from '@/engine/ProceduralTextures';
import type { ResourceRegistry } from '@/engine/ResourceRegistry';
import {
  createEnergyCoreMaterial,
  createLightShaftMaterial,
  createPortalFieldMaterial,
  createWaterMirrorMaterial,
  type EnergyCoreUniforms,
  type PortalUniforms,
  type WaterMirrorUniforms,
} from '@/shaders/safetyShaders';

const DIRECTION_COLORS: Readonly<Record<DirectionId | 'neutral', number>> = {
  neutral: 0xe8ab3c,
  'occupational-safety': 0xe5a028,
  'fire-safety': 0xee6432,
  'first-aid': 0x2ecbb8,
  'civil-defense': 0x7288ff,
};

const PORTAL_META: ReadonlyArray<{
  readonly directionId: DirectionId;
  readonly angle: number;
  readonly color: number;
}> = [
  { directionId: 'occupational-safety', angle: -0.82, color: DIRECTION_COLORS['occupational-safety'] },
  { directionId: 'fire-safety', angle: -0.28, color: DIRECTION_COLORS['fire-safety'] },
  { directionId: 'first-aid', angle: 0.28, color: DIRECTION_COLORS['first-aid'] },
  { directionId: 'civil-defense', angle: 0.82, color: DIRECTION_COLORS['civil-defense'] },
];

export class HubScene implements SceneContract {
  readonly id: SceneId = 'hub';
  state: SceneLifecycleState = 'UNLOADED';

  readonly threeScene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 95);

  private readonly registry: ResourceRegistry;
  private readonly rootGroup = new THREE.Group();
  private readonly coreGroup = new THREE.Group();
  private readonly orbitalsGroup = new THREE.Group();
  private readonly portalsGroup = new THREE.Group();

  private coreMaterial: THREE.ShaderMaterial | null = null;
  private waterMaterial: THREE.ShaderMaterial | null = null;
  private podiumGlowMat: THREE.MeshStandardMaterial | null = null;
  private portalFieldMaterials = new Map<DirectionId, THREE.ShaderMaterial>();

  private coreInnerMesh: THREE.Mesh | null = null;
  private coreGlassShell: THREE.Mesh | null = null;
  private coreOuterRing: THREE.Mesh | null = null;
  private coreSecondaryRing: THREE.Mesh | null = null;
  private corePointLight: THREE.PointLight | null = null;
  private particles: THREE.Points | null = null;

  private targetAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private currentAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private highlightedDirection: DirectionId | null = null;

  private readonly cameraState = {
    baseZ: 9.8,
    desktopShiftX: -1.15,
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
    this.threeScene.background = new THREE.Color(0x141d29);
    this.threeScene.fog = new THREE.FogExp2(0x141d29, 0.026);
    this.camera.position.set(this.cameraState.desktopShiftX, 2.45, this.cameraState.baseZ);
    this.camera.lookAt(0, 1.55, 0);
  }

  setEnvironmentMap(texture: THREE.Texture | null): void {
    this.threeScene.environment = texture;
  }

  setHighlightedDirection(directionId: DirectionId | null): void {
    this.highlightedDirection = directionId;
    const hex = directionId ? DIRECTION_COLORS[directionId] : DIRECTION_COLORS.neutral;
    this.targetAccentColor.setHex(hex);

    const portal = PORTAL_META.find((p) => p.directionId === directionId);
    const targetOffsetX = portal ? Math.sin(portal.angle) * 1.25 : 0;

    gsap.killTweensOf(this.cameraState, 'focusOffsetX');
    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        focusOffsetX: targetOffsetX,
        duration: 0.85,
        ease: 'power3.out',
      });
    } else {
      this.cameraState.focusOffsetX = targetOffsetX;
    }
  }

  setMenuOpen(open: boolean): void {
    gsap.killTweensOf(this.cameraState, 'menuPullbackZ');
    const targetZ = open ? 2.8 : 0;

    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        menuPullbackZ: targetZ,
        duration: 0.65,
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
    if (this.waterMaterial) {
      (this.waterMaterial.uniforms as WaterMirrorUniforms).uRippleStrength.value = allowed ? 1.0 : 0.0;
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

    const concreteTex = this.registry.acquire(
      'shared:concreteTex',
      owner,
      'texture',
      3 * 512 * 512 * 4,
      () => createArchitecturalConcreteTextures(512, 2, 2),
      (t) => t.dispose(),
    );
    const metalTex = this.registry.acquire(
      'shared:metalTex',
      owner,
      'texture',
      3 * 256 * 256 * 4,
      () => createBrushedMetalTextures(256),
      (t) => t.dispose(),
    );

    // Освещение павильона
    const hemiLight = new THREE.HemisphereLight(0xdae9ff, 0x1b2432, 1.15);
    const keyLight = new THREE.DirectionalLight(0xffe5c0, 1.9);
    keyLight.position.set(8, 13, 6);
    keyLight.castShadow = profile.effects.dynamicShadows !== 'none';
    keyLight.shadow.mapSize.set(1024, 1024);

    const rimLight = new THREE.DirectionalLight(0x78b9f8, 0.9);
    rimLight.position.set(-9, 6, -7);

    this.corePointLight = new THREE.PointLight(DIRECTION_COLORS.neutral, 4.8, 22, 1.4);
    this.corePointLight.position.set(0, 1.95, 0);

    this.rootGroup.add(hemiLight, keyLight, rimLight, this.corePointLight);

    // PBR-материалы
    const concreteMat = this.registry.acquire(
      'hub:concreteMat',
      owner,
      'material',
      2048,
      () =>
        new THREE.MeshStandardMaterial({
          map: concreteTex.map,
          bumpMap: concreteTex.bumpMap,
          bumpScale: 0.035,
          roughnessMap: concreteTex.roughnessMap,
          roughness: 0.76,
          metalness: 0.12,
          color: 0xcad4e0,
        }),
      (m) => m.dispose(),
    );

    const brushedMetalMat = this.registry.acquire(
      'hub:brushedMetalMat',
      owner,
      'material',
      2048,
      () =>
        new THREE.MeshStandardMaterial({
          map: metalTex.map,
          bumpMap: metalTex.bumpMap,
          bumpScale: 0.015,
          roughnessMap: metalTex.roughnessMap,
          roughness: 0.22,
          metalness: 0.9,
          color: 0xe3eaf3,
          envMapIntensity: 1.45,
        }),
      (m) => m.dispose(),
    );

    this.podiumGlowMat = this.registry.acquire(
      'hub:podiumGlowMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: DIRECTION_COLORS.neutral,
          emissiveIntensity: 2.0,
          roughness: 0.2,
          metalness: 0.2,
        }),
      (m) => m.dispose(),
    );

    // 1. Зеркальная водная гладь павильона
    const waterGeo = this.registry.acquire(
      'hub:waterGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.CircleGeometry(25, 72),
      (g) => g.dispose(),
    );
    this.waterMaterial = this.registry.acquire(
      'hub:waterMat',
      owner,
      'material',
      2048,
      () => createWaterMirrorMaterial(DIRECTION_COLORS.neutral, 0x4f6b8a, 0x0d1520),
      (m) => m.dispose(),
    );
    const waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
    waterMesh.rotation.x = -Math.PI / 2;
    this.rootGroup.add(waterMesh);

    // 2. Ступенчатый подиум со скрытой архитектурной HDR-подсветкой
    const step1Geo = this.registry.acquire(
      'hub:step1Geo',
      owner,
      'geometry',
      4096,
      () => new THREE.CylinderGeometry(2.65, 2.9, 0.22, 56),
      (g) => g.dispose(),
    );
    const step2Geo = this.registry.acquire(
      'hub:step2Geo',
      owner,
      'geometry',
      4096,
      () => new THREE.CylinderGeometry(1.78, 1.98, 0.22, 56),
      (g) => g.dispose(),
    );
    const step1 = new THREE.Mesh(step1Geo, concreteMat);
    step1.position.y = 0.08;
    step1.receiveShadow = true;
    const step2 = new THREE.Mesh(step2Geo, concreteMat);
    step2.position.y = 0.29;
    step2.receiveShadow = true;

    const rimRingGeo = this.registry.acquire(
      'hub:rimRingGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.TorusGeometry(2.68, 0.022, 12, 80),
      (g) => g.dispose(),
    );
    const rimRing = new THREE.Mesh(rimRingGeo, this.podiumGlowMat);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.195;

    const innerRimGeo = this.registry.acquire(
      'hub:innerRimGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.TorusGeometry(1.8, 0.018, 12, 72),
      (g) => g.dispose(),
    );
    const innerRim = new THREE.Mesh(innerRimGeo, brushedMetalMat);
    innerRim.rotation.x = Math.PI / 2;
    innerRim.position.y = 0.405;

    this.rootGroup.add(step1, step2, rimRing, innerRim);

    // 3. Колоннада и верхний кольцевой свод со скрытым светом
    const columnGeo = this.registry.acquire(
      'hub:columnGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.BoxGeometry(0.64, 8.4, 0.64),
      (g) => g.dispose(),
    );
    const columnCount = 10;
    const columnsInstanced = new THREE.InstancedMesh(columnGeo, concreteMat, columnCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < columnCount; i += 1) {
      const angle = (i / columnCount) * Math.PI * 2 + 0.18;
      const radius = 10.6;
      dummy.position.set(Math.cos(angle) * radius, 4.1, Math.sin(angle) * radius);
      dummy.rotation.y = -angle;
      dummy.updateMatrix();
      columnsInstanced.setMatrixAt(i, dummy.matrix);
    }
    columnsInstanced.instanceMatrix.needsUpdate = true;
    this.rootGroup.add(columnsInstanced);

    const galleryCrownGeo = this.registry.acquire(
      'hub:crownGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.TorusGeometry(10.6, 0.38, 14, 72),
      (g) => g.dispose(),
    );
    const galleryCrown = new THREE.Mesh(galleryCrownGeo, concreteMat);
    galleryCrown.rotation.x = Math.PI / 2;
    galleryCrown.position.y = 8.1;

    const crownCoveGeo = this.registry.acquire(
      'hub:crownCoveGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.TorusGeometry(10.18, 0.03, 10, 72),
      (g) => g.dispose(),
    );
    const crownCoveMat = this.registry.acquire(
      'hub:crownCoveMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xfff0d4,
          emissive: 0xffd796,
          emissiveIntensity: 1.65,
        }),
      (m) => m.dispose(),
    );
    const crownCove = new THREE.Mesh(crownCoveGeo, crownCoveMat);
    crownCove.rotation.x = Math.PI / 2;
    crownCove.position.y = 7.75;
    this.rootGroup.add(galleryCrown, crownCove);

    // 4. Объёмные диагональные световые лучи
    const shaftGeo = this.registry.acquire(
      'hub:shaftGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.PlaneGeometry(4.4, 12.0),
      (g) => g.dispose(),
    );
    const shaftMat = this.registry.acquire(
      'hub:shaftMat',
      owner,
      'material',
      512,
      () => createLightShaftMaterial(0xffe1b0, 0.14),
      (m) => m.dispose(),
    );
    const shaft1 = new THREE.Mesh(shaftGeo, shaftMat);
    shaft1.position.set(2.9, 4.7, -4.5);
    shaft1.rotation.set(0.18, -0.35, 0.28);
    const shaft2 = new THREE.Mesh(shaftGeo, shaftMat);
    shaft2.position.set(-3.5, 4.9, -5.3);
    shaft2.rotation.set(0.14, 0.32, 0.24);
    this.rootGroup.add(shaft1, shaft2);

    // 5. Многослойное Энергетическое Ядро Безопасности (HDR-плазма + хрусталь + гироскоп)
    const coreGeo = this.registry.acquire(
      'hub:coreGeo',
      owner,
      'geometry',
      65536,
      () => new THREE.IcosahedronGeometry(0.74, 5),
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

    // Хрустально-стеклянная защитная сфера с чёткими студийными бликами
    const shellGeo = this.registry.acquire(
      'hub:coreShellGeo',
      owner,
      'geometry',
      16384,
      () => new THREE.IcosahedronGeometry(1.02, 2),
      (g) => g.dispose(),
    );
    const shellMat = this.registry.acquire(
      'hub:coreShellMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0xdbe9ff,
          roughness: 0.08,
          metalness: 0.15,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          reflectivity: 0.95,
          transparent: true,
          opacity: 0.24,
          envMapIntensity: 2.2,
          depthWrite: false,
        }),
      (m) => m.dispose(),
    );
    this.coreGlassShell = new THREE.Mesh(shellGeo, shellMat);

    const outerRingGeo = this.registry.acquire(
      'hub:outerRingGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.TorusGeometry(1.38, 0.036, 18, 84),
      (g) => g.dispose(),
    );
    this.coreOuterRing = new THREE.Mesh(outerRingGeo, brushedMetalMat);
    this.coreSecondaryRing = new THREE.Mesh(outerRingGeo, brushedMetalMat);
    this.coreSecondaryRing.scale.setScalar(0.84);
    this.coreSecondaryRing.rotation.x = Math.PI / 3;

    // 4 светящихся орбитальных маркера стихий безопасности вокруг ядра
    const orbGeo = this.registry.acquire(
      'hub:orbGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.OctahedronGeometry(0.085, 0),
      (g) => g.dispose(),
    );
    PORTAL_META.forEach((meta, idx) => {
      const orbMat = this.registry.acquire(
        `hub:orbMat:${idx}`,
        owner,
        'material',
        512,
        () =>
          new THREE.MeshStandardMaterial({
            color: meta.color,
            emissive: meta.color,
            emissiveIntensity: 2.4,
            roughness: 0.2,
          }),
        (m) => m.dispose(),
      );
      const orb = new THREE.Mesh(orbGeo, orbMat);
      const a = (idx / 4) * Math.PI * 2;
      orb.position.set(Math.cos(a) * 1.72, Math.sin(a * 2) * 0.34, Math.sin(a) * 1.72);
      this.orbitalsGroup.add(orb);
    });

    this.coreGroup.position.set(0, 1.95, 0);
    this.coreGroup.add(
      this.coreInnerMesh,
      this.coreGlassShell,
      this.coreOuterRing,
      this.coreSecondaryRing,
      this.orbitalsGroup,
    );
    this.rootGroup.add(this.coreGroup);

    // 6. Четыре монументальных портала направлений с HDR-свечением
    const archGeo = this.registry.acquire(
      'hub:portalArchGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.TorusGeometry(1.1, 0.085, 16, 48, Math.PI),
      (g) => g.dispose(),
    );
    const innerArchGlowGeo = this.registry.acquire(
      'hub:portalInnerGlowGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.TorusGeometry(0.99, 0.02, 10, 48, Math.PI),
      (g) => g.dispose(),
    );
    const pillarGeo = this.registry.acquire(
      'hub:portalPillarGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(0.2, 1.38, 0.2),
      (g) => g.dispose(),
    );
    const fieldGeo = this.registry.acquire(
      'hub:portalFieldGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(2.1, 1.18),
      (g) => g.dispose(),
    );

    this.portalFieldMaterials.clear();
    PORTAL_META.forEach((cfg, index) => {
      const portalRimMat = this.registry.acquire(
        `hub:portalMat:${index}`,
        owner,
        'material',
        512,
        () =>
          new THREE.MeshStandardMaterial({
            map: metalTex.map,
            roughness: 0.28,
            metalness: 0.85,
            color: 0x3b4859,
            emissive: cfg.color,
            emissiveIntensity: 0.35,
          }),
        (m) => m.dispose(),
      );
      const innerStripMat = this.registry.acquire(
        `hub:portalStripMat:${index}`,
        owner,
        'material',
        512,
        () =>
          new THREE.MeshStandardMaterial({
            color: cfg.color,
            emissive: cfg.color,
            emissiveIntensity: 2.3,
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
      const arch = new THREE.Mesh(archGeo, portalRimMat);
      arch.position.y = 1.28;
      const innerStrip = new THREE.Mesh(innerArchGlowGeo, innerStripMat);
      innerStrip.position.y = 1.28;
      const leftLeg = new THREE.Mesh(pillarGeo, concreteMat);
      leftLeg.position.set(-1.1, 0.64, 0);
      const rightLeg = new THREE.Mesh(pillarGeo, concreteMat);
      rightLeg.position.set(1.1, 0.64, 0);
      const field = new THREE.Mesh(fieldGeo, fieldMat);
      field.position.y = 1.75;

      portalUnit.add(arch, innerStrip, leftLeg, rightLeg, field);

      const dist = 6.2;
      portalUnit.position.set(Math.sin(cfg.angle) * dist, 0, -Math.cos(cfg.angle) * dist + 1.1);
      portalUnit.lookAt(0, 0, 2.5);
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

    const count = Math.round(160 * profile.effects.particleDensity);
    if (count <= 0) return;

    const particleTex = this.registry.acquire(
      'shared:softParticleTex',
      owner,
      'texture',
      64 * 64 * 4,
      () => createSoftParticleTexture(64),
      (t) => t.dispose(),
    );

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
          positions[i3 + 1] = 0.5 + Math.random() * 5.6;
          positions[i3 + 2] = (Math.random() - 0.5) * 12;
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
          map: particleTex,
          color: 0xffecd0,
          size: 0.16,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      (m) => m.dispose(),
    );

    this.particles = new THREE.Points(geo, mat);
    this.rootGroup.add(this.particles);
  }

  activate(): void {
    if (this.state === 'READY' || this.state === 'SUSPENDED') {
      this.state = 'ACTIVE';
      gsap.killTweensOf(this.cameraState, 'entryOffsetZ');
      if (this.motionMultiplier > 0) {
        this.cameraState.entryOffsetZ = 2.0;
        gsap.to(this.cameraState, {
          entryOffsetZ: 0,
          duration: 1.05,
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
    const isPortrait = this.camera.aspect < 0.9;
    this.cameraState.baseZ = isPortrait ? 12.2 : 9.8;
    this.cameraState.desktopShiftX = isPortrait ? 0 : -1.15;
    this.camera.updateProjectionMatrix();
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;

    this.currentAccentColor.lerp(this.targetAccentColor, Math.min(1, deltaTimeSec * 4.5));
    if (this.corePointLight) {
      this.corePointLight.color.copy(this.currentAccentColor);
    }
    if (this.podiumGlowMat) {
      this.podiumGlowMat.emissive.copy(this.currentAccentColor);
    }

    if (this.coreMaterial) {
      const uniforms = this.coreMaterial.uniforms as EnergyCoreUniforms;
      uniforms.uTime.value = this.elapsedSec;
      uniforms.uColor.value.copy(this.currentAccentColor);
    }

    if (this.waterMaterial) {
      const uniforms = this.waterMaterial.uniforms as WaterMirrorUniforms;
      uniforms.uTime.value = this.elapsedSec;
      uniforms.uAccentColor.value.copy(this.currentAccentColor);
    }

    for (const [dirId, mat] of this.portalFieldMaterials.entries()) {
      const uniforms = mat.uniforms as PortalUniforms;
      uniforms.uTime.value = this.elapsedSec;
      const targetIntensity = this.highlightedDirection === dirId ? 0.72 : 0.28;
      uniforms.uIntensity.value +=
        (targetIntensity - uniforms.uIntensity.value) * Math.min(1, deltaTimeSec * 6);
    }

    this.coreGroup.position.y = 1.95 + Math.sin(this.elapsedSec * 1.1) * 0.08;

    if (this.coreInnerMesh) {
      this.coreInnerMesh.rotation.y += dt * 0.3;
    }
    if (this.coreGlassShell) {
      this.coreGlassShell.rotation.y -= dt * 0.16;
      this.coreGlassShell.rotation.z += dt * 0.1;
    }
    if (this.coreOuterRing) {
      this.coreOuterRing.rotation.z += dt * 0.28;
      this.coreOuterRing.rotation.y = Math.cos(this.elapsedSec * 0.45) * 0.38;
    }
    if (this.coreSecondaryRing) {
      this.coreSecondaryRing.rotation.x -= dt * 0.36;
      this.coreSecondaryRing.rotation.y += dt * 0.24;
    }
    this.orbitalsGroup.rotation.y += dt * 0.42;
    this.orbitalsGroup.rotation.x = Math.sin(this.elapsedSec * 0.35) * 0.2;

    if (this.particles) {
      this.particles.rotation.y += dt * 0.022;
    }

    const targetX =
      this.cameraState.desktopShiftX +
      this.cameraState.focusOffsetX +
      this.pointerX * 0.55 * this.motionMultiplier;
    const targetY = 2.45 + this.pointerY * 0.3 * this.motionMultiplier;
    const targetZ =
      this.cameraState.baseZ + this.cameraState.menuPullbackZ + this.cameraState.entryOffsetZ;

    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, deltaTimeSec * 4.5);
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, deltaTimeSec * 4.5);
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, deltaTimeSec * 5);
    this.camera.lookAt(
      this.cameraState.desktopShiftX * 0.5 + this.cameraState.focusOffsetX * 0.5,
      1.52,
      0,
    );
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    this.threeScene.remove(this.rootGroup);
    this.registry.releaseOwner(`scene:${this.id}`);
    this.coreMaterial = null;
    this.waterMaterial = null;
    this.podiumGlowMat = null;
    this.portalFieldMaterials.clear();
    this.coreInnerMesh = null;
    this.coreGlassShell = null;
    this.coreOuterRing = null;
    this.coreSecondaryRing = null;
    this.corePointLight = null;
    this.particles = null;
    this.state = 'DISPOSED';
  }
}
