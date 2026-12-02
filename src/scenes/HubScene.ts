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
  createSkyDomeMaterial,
  createWaterMirrorMaterial,
  type EnergyCoreUniforms,
  type SkyDomeUniforms,
  type WaterMirrorUniforms,
} from '@/shaders/safetyShaders';

const DIRECTION_COLORS: Readonly<Record<DirectionId | 'neutral', number>> = {
  neutral: 0xd9a95b,
  'occupational-safety': 0xd99b38,
  'fire-safety': 0xde633a,
  'first-aid': 0x34baa9,
  'civil-defense': 0x7286f5,
};

const MONOLITH_META: ReadonlyArray<{
  readonly directionId: DirectionId;
  readonly angle: number;
  readonly color: number;
}> = [
  { directionId: 'occupational-safety', angle: -0.74, color: DIRECTION_COLORS['occupational-safety'] },
  { directionId: 'fire-safety', angle: -0.25, color: DIRECTION_COLORS['fire-safety'] },
  { directionId: 'first-aid', angle: 0.25, color: DIRECTION_COLORS['first-aid'] },
  { directionId: 'civil-defense', angle: 0.74, color: DIRECTION_COLORS['civil-defense'] },
];

function createSolidArchWallGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Монолитная архитектурная стена шириной 3.4 м, высотой 5.6 м со сводчатым проёмом внутри
  shape.moveTo(-1.7, 0);
  shape.lineTo(-0.96, 0);
  shape.lineTo(-0.96, 2.9);
  shape.absarc(0, 2.9, 0.96, Math.PI, 0, true);
  shape.lineTo(0.96, 0);
  shape.lineTo(1.7, 0);
  shape.lineTo(1.7, 5.6);
  shape.lineTo(-1.7, 5.6);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.56,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
    curveSegments: 28,
  });
  geo.translate(0, 0, -0.28);
  return geo;
}

export class HubScene implements SceneContract {
  readonly id: SceneId = 'hub';
  state: SceneLifecycleState = 'UNLOADED';

  readonly threeScene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 130);

  private readonly registry: ResourceRegistry;
  private readonly rootGroup = new THREE.Group();
  private readonly astrolabeGroup = new THREE.Group();
  private readonly equatorialGroup = new THREE.Group();

  private skyMaterial: THREE.ShaderMaterial | null = null;
  private coreMaterial: THREE.ShaderMaterial | null = null;
  private waterMaterial: THREE.ShaderMaterial | null = null;
  private podiumStripMat: THREE.MeshStandardMaterial | null = null;
  private monolithSlitMaterials = new Map<DirectionId, THREE.MeshStandardMaterial>();
  private monolithGroups = new Map<DirectionId, THREE.Group>();

  private coreInnerMesh: THREE.Mesh | null = null;
  private coreGlassShell: THREE.Mesh | null = null;
  private gimbalRingA: THREE.Mesh | null = null;
  private gimbalRingB: THREE.Mesh | null = null;
  private corePointLight: THREE.PointLight | null = null;
  private particles: THREE.Points | null = null;

  private targetAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private currentAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private highlightedDirection: DirectionId | null = null;

  private readonly cameraState = {
    baseZ: 10.2,
    desktopShiftX: -1.45,
    menuPullbackZ: 0,
    focusOffsetX: 0,
    entryOffsetZ: 0,
    scrollProgress: 0,
  };

  private pointerX = 0;
  private pointerY = 0;
  private elapsedSec = 0;
  private motionMultiplier = 1;

  constructor(registry: ResourceRegistry) {
    this.registry = registry;
    this.threeScene.fog = new THREE.FogExp2(0x131b26, 0.022);
    this.camera.position.set(this.cameraState.desktopShiftX, 2.35, this.cameraState.baseZ);
    this.camera.lookAt(0, 1.75, 0);
  }

  setEnvironmentMap(texture: THREE.Texture | null): void {
    this.threeScene.environment = texture;
  }

  setScrollProgress(progress: number): void {
    this.cameraState.scrollProgress = Math.max(0, Math.min(1, progress));
  }

  setHighlightedDirection(directionId: DirectionId | null): void {
    this.highlightedDirection = directionId;
    const hex = directionId ? DIRECTION_COLORS[directionId] : DIRECTION_COLORS.neutral;
    this.targetAccentColor.setHex(hex);

    const mono = MONOLITH_META.find((m) => m.directionId === directionId);
    const targetOffsetX = mono ? Math.sin(mono.angle) * 1.35 : 0;

    gsap.killTweensOf(this.cameraState, 'focusOffsetX');
    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        focusOffsetX: targetOffsetX,
        duration: 0.9,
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
      (this.coreMaterial.uniforms as EnergyCoreUniforms).uPulseStrength.value = allowed ? 1.0 : 0.2;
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

    // 1. Атмосферный небесный купол
    const skyGeo = this.registry.acquire(
      'hub:skyGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.SphereGeometry(62, 32, 24),
      (g) => g.dispose(),
    );
    this.skyMaterial = this.registry.acquire(
      'hub:skyMat',
      owner,
      'material',
      1024,
      () => createSkyDomeMaterial(DIRECTION_COLORS.neutral),
      (m) => m.dispose(),
    );
    this.rootGroup.add(new THREE.Mesh(skyGeo, this.skyMaterial));

    // Процедурные PBR-текстуры (холодный архитектурный камень и тёплая шлифованная латунь/сталь)
    const stoneTex = this.registry.acquire(
      'hub:stoneTex',
      owner,
      'texture',
      3 * 512 * 512 * 4,
      () => createArchitecturalConcreteTextures(512, 0.45, 0.45),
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

    // Кинематографический свет галереи (холодный рассеянный + тёплый закатный контровой)
    const hemiLight = new THREE.HemisphereLight(0xcfe0f7, 0x161d28, 1.0);
    const keyLight = new THREE.DirectionalLight(0xffe7c8, 1.55);
    keyLight.position.set(7, 11, 5);
    keyLight.castShadow = profile.effects.dynamicShadows !== 'none';
    keyLight.shadow.mapSize.set(1024, 1024);

    const rimLight = new THREE.DirectionalLight(0x6daef0, 0.9);
    rimLight.position.set(-8, 6, -9);

    this.corePointLight = new THREE.PointLight(DIRECTION_COLORS.neutral, 2.8, 16, 1.5);
    this.corePointLight.position.set(0, 2.1, 0);

    this.rootGroup.add(hemiLight, keyLight, rimLight, this.corePointLight);

    // Материалы архитектурного ансамбля
    const slateStoneMat = this.registry.acquire(
      'hub:slateStoneMat',
      owner,
      'material',
      2048,
      () =>
        new THREE.MeshStandardMaterial({
          map: stoneTex.map,
          bumpMap: stoneTex.bumpMap,
          bumpScale: 0.025,
          roughnessMap: stoneTex.roughnessMap,
          roughness: 0.84,
          metalness: 0.08,
          color: 0x8d99a8, // Холодный благородный камень (не «деревянный»)
        }),
      (m) => m.dispose(),
    );

    const obsidianMat = this.registry.acquire(
      'hub:obsidianMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          roughness: 0.24,
          metalness: 0.45,
          color: 0x151c26,
          envMapIntensity: 1.35,
        }),
      (m) => m.dispose(),
    );

    const brassMetalMat = this.registry.acquire(
      'hub:brassMetalMat',
      owner,
      'material',
      2048,
      () =>
        new THREE.MeshStandardMaterial({
          map: metalTex.map,
          bumpMap: metalTex.bumpMap,
          bumpScale: 0.012,
          roughnessMap: metalTex.roughnessMap,
          roughness: 0.24,
          metalness: 0.92,
          color: 0xe3c896,
          envMapIntensity: 1.5,
        }),
      (m) => m.dispose(),
    );

    this.podiumStripMat = this.registry.acquire(
      'hub:podiumStripMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xf7dca6,
          emissive: DIRECTION_COLORS.neutral,
          emissiveIntensity: 1.35,
          roughness: 0.2,
        }),
      (m) => m.dispose(),
    );

    // 2. Спокойная зеркальная водная гладь
    const waterGeo = this.registry.acquire(
      'hub:waterGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.CircleGeometry(28, 72),
      (g) => g.dispose(),
    );
    this.waterMaterial = this.registry.acquire(
      'hub:waterMat',
      owner,
      'material',
      2048,
      () => createWaterMirrorMaterial(DIRECTION_COLORS.neutral, 0x3f5570, 0x0b121b),
      (m) => m.dispose(),
    );
    const waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
    waterMesh.rotation.x = -Math.PI / 2;
    this.rootGroup.add(waterMesh);

    // 3. Ступенчатый монолитный подиум (сланец + полированный обсидиан + тонкая световая щель)
    const step1Geo = this.registry.acquire(
      'hub:step1Geo',
      owner,
      'geometry',
      4096,
      () => new THREE.CylinderGeometry(2.75, 3.05, 0.24, 64),
      (g) => g.dispose(),
    );
    const step2Geo = this.registry.acquire(
      'hub:step2Geo',
      owner,
      'geometry',
      4096,
      () => new THREE.CylinderGeometry(1.92, 2.08, 0.2, 64),
      (g) => g.dispose(),
    );
    const step1 = new THREE.Mesh(step1Geo, slateStoneMat);
    step1.position.y = 0.08;
    step1.receiveShadow = true;

    const step2 = new THREE.Mesh(step2Geo, obsidianMat);
    step2.position.y = 0.3;
    step2.receiveShadow = true;

    const podiumStripGeo = this.registry.acquire(
      'hub:podiumStripGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.TorusGeometry(1.95, 0.015, 10, 80),
      (g) => g.dispose(),
    );
    const podiumStrip = new THREE.Mesh(podiumStripGeo, this.podiumStripMat);
    podiumStrip.rotation.x = Math.PI / 2;
    podiumStrip.position.y = 0.205;

    this.rootGroup.add(step1, step2, podiumStrip);

    // 4. Монументальная полукруглая аркада галереи (настоящие каменные сводчатые арки!)
    const archWallGeo = this.registry.acquire(
      'hub:archWallGeo',
      owner,
      'geometry',
      32768,
      () => createSolidArchWallGeometry(),
      (g) => g.dispose(),
    );

    const archCount = 5;
    const arcadeRadius = 9.4;
    for (let i = 0; i < archCount; i += 1) {
      const t = (i - (archCount - 1) / 2) / ((archCount - 1) / 2); // -1 .. +1
      const angle = t * 0.98;
      const archMesh = new THREE.Mesh(archWallGeo, slateStoneMat);
      archMesh.position.set(Math.sin(angle) * arcadeRadius, 0, -Math.cos(angle) * arcadeRadius + 1.2);
      archMesh.lookAt(0, 0, 1.2);
      archMesh.receiveShadow = true;
      this.rootGroup.add(archMesh);
    }

    // Верхний полукруглый архитектурный карниз над аркадой
    const corniceGeo = this.registry.acquire(
      'hub:corniceGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.TorusGeometry(arcadeRadius, 0.26, 12, 64, Math.PI * 0.85),
      (g) => g.dispose(),
    );
    const cornice = new THREE.Mesh(corniceGeo, slateStoneMat);
    cornice.rotation.x = Math.PI / 2;
    cornice.rotation.z = Math.PI * 0.075;
    cornice.position.set(0, 5.75, 1.2);
    this.rootGroup.add(cornice);

    // Мягкие лучи света сквозь своды арок
    const shaftGeo = this.registry.acquire(
      'hub:shaftGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.PlaneGeometry(3.8, 10.5),
      (g) => g.dispose(),
    );
    const shaftMat = this.registry.acquire(
      'hub:shaftMat',
      owner,
      'material',
      512,
      () => createLightShaftMaterial(0xffe0b2, 0.085),
      (m) => m.dispose(),
    );
    const shaft1 = new THREE.Mesh(shaftGeo, shaftMat);
    shaft1.position.set(2.4, 4.1, -5.0);
    shaft1.rotation.set(0.16, -0.3, 0.26);
    const shaft2 = new THREE.Mesh(shaftGeo, shaftMat);
    shaft2.position.set(-2.9, 4.3, -5.6);
    shaft2.rotation.set(0.14, 0.28, 0.24);
    this.rootGroup.add(shaft1, shaft2);

    // 5. Прецизионная кинетическая астролябия-ядро в центре
    const coreGeo = this.registry.acquire(
      'hub:coreGeo',
      owner,
      'geometry',
      65536,
      () => new THREE.IcosahedronGeometry(0.68, 5),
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

    // Хрустальная защитная сфера с тонкими отражениями
    const shellGeo = this.registry.acquire(
      'hub:coreShellGeo',
      owner,
      'geometry',
      16384,
      () => new THREE.SphereGeometry(0.94, 40, 32),
      (g) => g.dispose(),
    );
    const shellMat = this.registry.acquire(
      'hub:coreShellMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0xdce8fa,
          roughness: 0.06,
          metalness: 0.1,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          transparent: true,
          opacity: 0.18,
          envMapIntensity: 2.0,
          depthWrite: false,
        }),
      (m) => m.dispose(),
    );
    this.coreGlassShell = new THREE.Mesh(shellGeo, shellMat);

    // Прецизионные латунные кольца гироскопа
    const ringAGeo = this.registry.acquire(
      'hub:ringAGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.TorusGeometry(1.28, 0.032, 16, 96),
      (g) => g.dispose(),
    );
    const ringBGeo = this.registry.acquire(
      'hub:ringBGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.TorusGeometry(1.52, 0.022, 14, 96),
      (g) => g.dispose(),
    );
    this.gimbalRingA = new THREE.Mesh(ringAGeo, brassMetalMat);
    this.gimbalRingB = new THREE.Mesh(ringBGeo, brassMetalMat);
    this.gimbalRingB.rotation.x = Math.PI / 2.6;

    // Экваториальное кольцо с 24 прецизионными калибровочными рисками (InstancedMesh)
    const tickGeo = this.registry.acquire(
      'hub:tickGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(0.025, 0.09, 0.025),
      (g) => g.dispose(),
    );
    const tickCount = 24;
    const ticksInstanced = new THREE.InstancedMesh(tickGeo, brassMetalMat, tickCount);
    const tickDummy = new THREE.Object3D();
    for (let i = 0; i < tickCount; i += 1) {
      const a = (i / tickCount) * Math.PI * 2;
      const r = 1.66;
      tickDummy.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      tickDummy.rotation.set(0, -a, Math.PI / 2);
      tickDummy.updateMatrix();
      ticksInstanced.setMatrixAt(i, tickDummy.matrix);
    }
    ticksInstanced.instanceMatrix.needsUpdate = true;
    this.equatorialGroup.add(ticksInstanced);

    this.astrolabeGroup.position.set(0, 2.05, 0);
    this.astrolabeGroup.add(
      this.coreInnerMesh,
      this.coreGlassShell,
      this.gimbalRingA,
      this.gimbalRingB,
      this.equatorialGroup,
    );
    this.rootGroup.add(this.astrolabeGroup);

    // 6. Четыре строгих архитектурных монолита направлений (вместо примитивных полукружков)
    const steleBodyGeo = this.registry.acquire(
      'hub:steleBodyGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.BoxGeometry(0.68, 2.65, 0.24),
      (g) => g.dispose(),
    );
    const steleBaseGeo = this.registry.acquire(
      'hub:steleBaseGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(0.92, 0.22, 0.46),
      (g) => g.dispose(),
    );
    const steleSlitGeo = this.registry.acquire(
      'hub:steleSlitGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(0.055, 2.15, 0.03),
      (g) => g.dispose(),
    );

    this.monolithSlitMaterials.clear();
    this.monolithGroups.clear();

    MONOLITH_META.forEach((cfg, index) => {
      const slitMat = this.registry.acquire(
        `hub:monolithSlitMat:${index}`,
        owner,
        'material',
        512,
        () =>
          new THREE.MeshStandardMaterial({
            color: cfg.color,
            emissive: cfg.color,
            emissiveIntensity: 1.25,
            roughness: 0.2,
          }),
        (m) => m.dispose(),
      );
      this.monolithSlitMaterials.set(cfg.directionId, slitMat);

      const unit = new THREE.Group();
      const base = new THREE.Mesh(steleBaseGeo, slateStoneMat);
      base.position.y = 0.11;
      const body = new THREE.Mesh(steleBodyGeo, obsidianMat);
      body.position.y = 1.52;
      const slit = new THREE.Mesh(steleSlitGeo, slitMat);
      slit.position.set(0, 1.54, 0.125);
      const cap = new THREE.Mesh(
        this.registry.acquire(
          'hub:steleCapGeo',
          owner,
          'geometry',
          1024,
          () => new THREE.BoxGeometry(0.72, 0.05, 0.28),
          (g) => g.dispose(),
        ),
        brassMetalMat,
      );
      cap.position.y = 2.86;

      unit.add(base, body, slit, cap);

      const dist = 5.45;
      unit.position.set(Math.sin(cfg.angle) * dist, 0, -Math.cos(cfg.angle) * dist + 1.0);
      unit.lookAt(0, 0, 2.6);
      this.monolithGroups.set(cfg.directionId, unit);
      this.rootGroup.add(unit);
    });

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

    const count = Math.round(130 * profile.effects.particleDensity);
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
          positions[i3 + 1] = 0.6 + Math.random() * 5.4;
          positions[i3 + 2] = (Math.random() - 0.5) * 11;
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
          color: 0xffe9c7,
          size: 0.13,
          transparent: true,
          opacity: 0.42,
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
        this.cameraState.entryOffsetZ = 1.9;
        gsap.to(this.cameraState, {
          entryOffsetZ: 0,
          duration: 1.1,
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
    const isPortrait = this.camera.aspect < 0.92;
    this.cameraState.baseZ = isPortrait ? 12.6 : 10.2;
    // На десктопе скульптура композиционно уравновешивает левый заголовок
    this.cameraState.desktopShiftX = isPortrait ? 0 : -1.55;
    this.camera.updateProjectionMatrix();
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;

    const lerpRate = Math.min(1, deltaTimeSec * 4.5);
    this.currentAccentColor.lerp(this.targetAccentColor, lerpRate);

    if (this.corePointLight) {
      this.corePointLight.color.copy(this.currentAccentColor);
    }
    if (this.podiumStripMat) {
      this.podiumStripMat.emissive.copy(this.currentAccentColor);
    }
    if (this.skyMaterial) {
      (this.skyMaterial.uniforms as SkyDomeUniforms).uAccentColor.value.copy(
        this.currentAccentColor,
      );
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

    // Реакция монолитов на наведение на карточку направления
    for (const [dirId, slitMat] of this.monolithSlitMaterials.entries()) {
      const isFocused = this.highlightedDirection === dirId;
      const targetIntensity = isFocused ? 2.15 : 1.05;
      slitMat.emissiveIntensity += (targetIntensity - slitMat.emissiveIntensity) * lerpRate;

      const group = this.monolithGroups.get(dirId);
      if (group) {
        const targetY = isFocused ? 0.16 : 0;
        group.position.y += (targetY - group.position.y) * lerpRate;
      }
    }

    // Плавная кинетика астролябии
    this.astrolabeGroup.position.y = 2.05 + Math.sin(this.elapsedSec * 0.95) * 0.065;
    if (this.coreInnerMesh) {
      this.coreInnerMesh.rotation.y += dt * 0.24;
    }
    if (this.coreGlassShell) {
      this.coreGlassShell.rotation.y -= dt * 0.12;
    }
    if (this.gimbalRingA) {
      this.gimbalRingA.rotation.z += dt * 0.22;
      this.gimbalRingA.rotation.y = Math.cos(this.elapsedSec * 0.38) * 0.45;
    }
    if (this.gimbalRingB) {
      this.gimbalRingB.rotation.x -= dt * 0.28;
      this.gimbalRingB.rotation.y += dt * 0.19;
    }
    this.equatorialGroup.rotation.y -= dt * 0.14;
    this.equatorialGroup.rotation.z = Math.sin(this.elapsedSec * 0.3) * 0.12;

    if (this.particles) {
      this.particles.rotation.y += dt * 0.018;
    }

    // Плавный облёт камеры, синхронизированный с нативным скроллом страницы
    const sp = this.cameraState.scrollProgress;
    const scrollLiftY = sp * 1.45;
    const scrollPushZ = -sp * 1.35;
    const scrollCenterShift = (1 - sp) * this.cameraState.desktopShiftX;

    const targetX =
      scrollCenterShift +
      this.cameraState.focusOffsetX +
      this.pointerX * 0.45 * this.motionMultiplier;
    const targetY = 2.35 + scrollLiftY + this.pointerY * 0.26 * this.motionMultiplier;
    const targetZ =
      this.cameraState.baseZ +
      scrollPushZ +
      this.cameraState.menuPullbackZ +
      this.cameraState.entryOffsetZ;

    this.camera.position.x += (targetX - this.camera.position.x) * lerpRate;
    this.camera.position.y += (targetY - this.camera.position.y) * lerpRate;
    this.camera.position.z += (targetZ - this.camera.position.z) * lerpRate;
    this.camera.lookAt(
      scrollCenterShift * 0.48 + this.cameraState.focusOffsetX * 0.5,
      1.65 - sp * 0.2,
      -sp * 0.8,
    );
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    this.threeScene.remove(this.rootGroup);
    this.registry.releaseOwner(`scene:${this.id}`);
    this.skyMaterial = null;
    this.coreMaterial = null;
    this.waterMaterial = null;
    this.podiumStripMat = null;
    this.monolithSlitMaterials.clear();
    this.monolithGroups.clear();
    this.coreInnerMesh = null;
    this.coreGlassShell = null;
    this.gimbalRingA = null;
    this.gimbalRingB = null;
    this.corePointLight = null;
    this.particles = null;
    this.state = 'DISPOSED';
  }
}
