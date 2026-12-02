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
  neutral: 0xd4af69,
  'occupational-safety': 0xe9b949,
  'fire-safety': 0xf16b42,
  'first-aid': 0x35d0ba,
  'civil-defense': 0x748cff,
};

const PORTAL_META: ReadonlyArray<{
  readonly directionId: DirectionId;
  readonly angle: number;
  readonly dist: number;
  readonly color: number;
}> = [
  { directionId: 'occupational-safety', angle: -0.78, dist: 5.55, color: DIRECTION_COLORS['occupational-safety'] },
  { directionId: 'fire-safety', angle: -0.26, dist: 6.1, color: DIRECTION_COLORS['fire-safety'] },
  { directionId: 'first-aid', angle: 0.26, dist: 6.1, color: DIRECTION_COLORS['first-aid'] },
  { directionId: 'civil-defense', angle: 0.78, dist: 5.55, color: DIRECTION_COLORS['civil-defense'] },
];

function createSolidArchWallGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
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

  private portalEmissiveMaterials = new Map<DirectionId, THREE.MeshStandardMaterial>();
  private portalGroups = new Map<DirectionId, THREE.Group>();
  private energyCurves = new Map<DirectionId, THREE.QuadraticBezierCurve3>();
  private energyPulseOrbs = new Map<DirectionId, THREE.Mesh>();
  private energyBeamMaterials = new Map<DirectionId, THREE.MeshBasicMaterial>();

  private industrialGear: THREE.Mesh | null = null;
  private fireCoreMesh: THREE.Mesh | null = null;
  private lifeRingsGroup: THREE.Group | null = null;
  private resilienceLattice: THREE.Mesh | null = null;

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
    baseZ: 10.3,
    desktopShiftX: -1.45,
    menuPullbackZ: 0,
    focusOffsetX: 0,
    entryOffsetZ: 0,
    diveOffsetZ: 0,
    scrollProgress: 0,
  };

  private pointerX = 0;
  private pointerY = 0;
  private elapsedSec = 0;
  private motionMultiplier = 1;

  constructor(registry: ResourceRegistry) {
    this.registry = registry;
    this.threeScene.fog = new THREE.FogExp2(0x111824, 0.022);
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

    const portal = PORTAL_META.find((m) => m.directionId === directionId);
    const targetOffsetX = portal ? Math.sin(portal.angle) * 1.35 : 0;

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

  triggerPortalDive(directionId: DirectionId): void {
    this.setHighlightedDirection(directionId);
    gsap.killTweensOf(this.cameraState, 'diveOffsetZ');
    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        diveOffsetZ: -2.2,
        duration: 0.52,
        ease: 'power2.in',
      });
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
          color: 0x8d99a8,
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
          metalness: 0.48,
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

    const darkSteelMat = this.registry.acquire(
      'hub:darkSteelMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          map: metalTex.map,
          roughness: 0.34,
          metalness: 0.85,
          color: 0x5c697a,
          envMapIntensity: 1.3,
        }),
      (m) => m.dispose(),
    );

    const glassPortalMat = this.registry.acquire(
      'hub:glassPortalMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0xdff7f4,
          roughness: 0.08,
          metalness: 0.1,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.3,
          envMapIntensity: 1.8,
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
          emissiveIntensity: 1.3,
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

    // 3. Ступенчатый подиум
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

    // 4. Полукруглая монолитная аркада галереи
    const archWallGeo = this.registry.acquire(
      'hub:archWallGeo',
      owner,
      'geometry',
      32768,
      () => createSolidArchWallGeometry(),
      (g) => g.dispose(),
    );

    const archCount = 5;
    const arcadeRadius = 9.8;
    for (let i = 0; i < archCount; i += 1) {
      const t = (i - (archCount - 1) / 2) / ((archCount - 1) / 2);
      const angle = t * 0.98;
      const archMesh = new THREE.Mesh(archWallGeo, slateStoneMat);
      archMesh.position.set(
        Math.sin(angle) * arcadeRadius,
        0,
        -Math.cos(angle) * arcadeRadius + 1.2,
      );
      archMesh.lookAt(0, 0, 1.2);
      archMesh.receiveShadow = true;
      this.rootGroup.add(archMesh);
    }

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

    // Объёмные световые лучи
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
    shaft1.position.set(2.4, 4.1, -5.2);
    shaft1.rotation.set(0.16, -0.3, 0.26);
    const shaft2 = new THREE.Mesh(shaftGeo, shaftMat);
    shaft2.position.set(-2.9, 4.3, -5.8);
    shaft2.rotation.set(0.14, 0.28, 0.24);
    this.rootGroup.add(shaft1, shaft2);

    // 5. Кинетическое «Ядро знаний» (астролябия + обсидиан с золотыми жилами)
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

    // 6. Четыре ИНДИВИДУАЛЬНЫХ скульптурных портала + энергетические потоки от Ядра
    this.buildIndividualPortalsAndStreams(
      owner,
      slateStoneMat,
      obsidianMat,
      brassMetalMat,
      darkSteelMat,
      glassPortalMat,
    );

    this.rebuildParticles(profile);
    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  private buildIndividualPortalsAndStreams(
    owner: string,
    stoneMat: THREE.MeshStandardMaterial,
    obsidianMat: THREE.MeshStandardMaterial,
    brassMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
    glassMat: THREE.MeshPhysicalMaterial,
  ): void {
    this.portalEmissiveMaterials.clear();
    this.portalGroups.clear();
    this.energyCurves.clear();
    this.energyPulseOrbs.clear();
    this.energyBeamMaterials.clear();

    const baseGeo = this.registry.acquire(
      'hub:portalBaseGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.CylinderGeometry(0.68, 0.82, 0.24, 6),
      (g) => g.dispose(),
    );
    const pulseOrbGeo = this.registry.acquire(
      'hub:pulseOrbGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.SphereGeometry(0.06, 12, 12),
      (g) => g.dispose(),
    );

    PORTAL_META.forEach((cfg, index) => {
      const accentMat = this.registry.acquire(
        `hub:portalAccentMat:${index}`,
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
      this.portalEmissiveMaterials.set(cfg.directionId, accentMat);

      const unit = new THREE.Group();
      const base = new THREE.Mesh(baseGeo, stoneMat);
      base.position.y = 0.12;
      unit.add(base);

      if (cfg.directionId === 'occupational-safety') {
        // INDUSTRIAL WORLD: стальная инженерная рама + вращающаяся шестерня + янтарный стержень
        const pillarGeo = this.registry.acquire(
          'hub:indPillarGeo',
          owner,
          'geometry',
          1024,
          () => new THREE.BoxGeometry(0.14, 2.55, 0.18),
          (g) => g.dispose(),
        );
        const topBeamGeo = this.registry.acquire(
          'hub:indTopBeamGeo',
          owner,
          'geometry',
          1024,
          () => new THREE.BoxGeometry(1.18, 0.16, 0.22),
          (g) => g.dispose(),
        );
        const gearGeo = this.registry.acquire(
          'hub:indGearGeo',
          owner,
          'geometry',
          2048,
          () => new THREE.TorusGeometry(0.34, 0.055, 8, 8),
          (g) => g.dispose(),
        );
        const coreRodGeo = this.registry.acquire(
          'hub:indRodGeo',
          owner,
          'geometry',
          1024,
          () => new THREE.CylinderGeometry(0.04, 0.04, 2.25, 12),
          (g) => g.dispose(),
        );
        const left = new THREE.Mesh(pillarGeo, steelMat);
        left.position.set(-0.48, 1.48, 0);
        const right = new THREE.Mesh(pillarGeo, steelMat);
        right.position.set(0.48, 1.48, 0);
        const top = new THREE.Mesh(topBeamGeo, brassMat);
        top.position.set(0, 2.78, 0);
        const rod = new THREE.Mesh(coreRodGeo, accentMat);
        rod.position.set(0, 1.45, 0);
        this.industrialGear = new THREE.Mesh(gearGeo, brassMat);
        this.industrialGear.position.set(0, 1.68, 0.06);
        unit.add(left, right, top, rod, this.industrialGear);
      } else if (cfg.directionId === 'fire-safety') {
        // FIRE WORLD: раздвоенный обсидиановый обелиск очага с парящим ядром жара
        const wingGeo = this.registry.acquire(
          'hub:fireWingGeo',
          owner,
          'geometry',
          2048,
          () => new THREE.CylinderGeometry(0.08, 0.22, 2.7, 4),
          (g) => g.dispose(),
        );
        const emberGeo = this.registry.acquire(
          'hub:fireEmberGeo',
          owner,
          'geometry',
          2048,
          () => new THREE.OctahedronGeometry(0.28, 1),
          (g) => g.dispose(),
        );
        const w1 = new THREE.Mesh(wingGeo, obsidianMat);
        w1.position.set(-0.34, 1.5, 0);
        w1.rotation.z = -0.1;
        const w2 = new THREE.Mesh(wingGeo, obsidianMat);
        w2.position.set(0.34, 1.5, 0);
        w2.rotation.z = 0.1;
        this.fireCoreMesh = new THREE.Mesh(emberGeo, accentMat);
        this.fireCoreMesh.position.set(0, 1.62, 0);
        unit.add(w1, w2, this.fireCoreMesh);
      } else if (cfg.directionId === 'first-aid') {
        // LIFE WORLD: прозрачная хрустальная капсула + двойные био-кольца и светящийся пульс
        const capsuleGeo = this.registry.acquire(
          'hub:lifeCapsuleGeo',
          owner,
          'geometry',
          4096,
          () => new THREE.CylinderGeometry(0.42, 0.42, 2.35, 28),
          (g) => g.dispose(),
        );
        const lifeRingGeo = this.registry.acquire(
          'hub:lifeRingGeo',
          owner,
          'geometry',
          2048,
          () => new THREE.TorusGeometry(0.52, 0.022, 12, 48),
          (g) => g.dispose(),
        );
        const lifeCoreGeo = this.registry.acquire(
          'hub:lifeCoreGeo',
          owner,
          'geometry',
          2048,
          () => new THREE.SphereGeometry(0.22, 20, 20),
          (g) => g.dispose(),
        );
        const cap = new THREE.Mesh(capsuleGeo, glassMat);
        cap.position.y = 1.44;
        const bioCore = new THREE.Mesh(lifeCoreGeo, accentMat);
        bioCore.position.y = 1.52;
        this.lifeRingsGroup = new THREE.Group();
        this.lifeRingsGroup.position.y = 1.52;
        const r1 = new THREE.Mesh(lifeRingGeo, accentMat);
        const r2 = new THREE.Mesh(lifeRingGeo, brassMat);
        r2.rotation.x = Math.PI / 2.2;
        this.lifeRingsGroup.add(r1, r2);
        unit.add(cap, bioCore, this.lifeRingsGroup);
      } else {
        // RESILIENCE WORLD: стратегическая башня-решётка и геодезическая индиго-сфера
        const towerGeo = this.registry.acquire(
          'hub:resTowerGeo',
          owner,
          'geometry',
          2048,
          () => new THREE.CylinderGeometry(0.24, 0.48, 2.2, 6, 1, true),
          (g) => g.dispose(),
        );
        const latticeGeo = this.registry.acquire(
          'hub:resLatticeGeo',
          owner,
          'geometry',
          4096,
          () => new THREE.IcosahedronGeometry(0.44, 1),
          (g) => g.dispose(),
        );
        const towerMat = this.registry.acquire(
          'hub:resTowerMat',
          owner,
          'material',
          512,
          () =>
            new THREE.MeshStandardMaterial({
              color: 0x3b4963,
              metalness: 0.78,
              roughness: 0.3,
              wireframe: true,
            }),
          (m) => m.dispose(),
        );
        const tower = new THREE.Mesh(towerGeo, towerMat);
        tower.position.y = 1.32;
        this.resilienceLattice = new THREE.Mesh(latticeGeo, accentMat);
        this.resilienceLattice.position.y = 2.15;
        unit.add(tower, this.resilienceLattice);
      }

      const posX = Math.sin(cfg.angle) * cfg.dist;
      const posZ = -Math.cos(cfg.angle) * cfg.dist + 1.05;
      unit.position.set(posX, 0, posZ);
      unit.lookAt(0, 0, 2.4);
      this.portalGroups.set(cfg.directionId, unit);
      this.rootGroup.add(unit);

      // Энергетический поток-дуга от центрального Ядра к порталу + бегущий импульс
      const startPoint = new THREE.Vector3(0, 1.85, 0);
      const endPoint = new THREE.Vector3(posX, 1.55, posZ);
      const midPoint = new THREE.Vector3(posX * 0.48, 0.65, posZ * 0.48);
      const curve = new THREE.QuadraticBezierCurve3(startPoint, midPoint, endPoint);
      this.energyCurves.set(cfg.directionId, curve);

      const tubeGeo = this.registry.acquire(
        `hub:energyTube:${index}`,
        owner,
        'geometry',
        4096,
        () => new THREE.TubeGeometry(curve, 24, 0.012, 6, false),
        (g) => g.dispose(),
      );
      const beamMat = this.registry.acquire(
        `hub:energyBeamMat:${index}`,
        owner,
        'material',
        512,
        () =>
          new THREE.MeshBasicMaterial({
            color: cfg.color,
            transparent: true,
            opacity: 0.22,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        (m) => m.dispose(),
      );
      this.energyBeamMaterials.set(cfg.directionId, beamMat);
      this.rootGroup.add(new THREE.Mesh(tubeGeo, beamMat));

      const pulseOrb = new THREE.Mesh(pulseOrbGeo, accentMat);
      this.energyPulseOrbs.set(cfg.directionId, pulseOrb);
      this.rootGroup.add(pulseOrb);
    });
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
      this.cameraState.diveOffsetZ = 0;
      gsap.killTweensOf(this.cameraState, 'entryOffsetZ');
      if (this.motionMultiplier > 0) {
        this.cameraState.entryOffsetZ = 1.9;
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
    this.cameraState.diveOffsetZ = 0;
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
    this.cameraState.baseZ = isPortrait ? 12.6 : 10.3;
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

    // Индивидуальная кинетика каждого портала
    if (this.industrialGear) {
      this.industrialGear.rotation.z -= dt * 0.65;
    }
    if (this.fireCoreMesh) {
      this.fireCoreMesh.rotation.y += dt * 0.5;
      this.fireCoreMesh.position.y = 1.62 + Math.sin(this.elapsedSec * 1.9) * 0.08;
    }
    if (this.lifeRingsGroup) {
      this.lifeRingsGroup.rotation.y += dt * 0.42;
      const pulse = 1 + Math.sin(this.elapsedSec * 2.1) * 0.05;
      this.lifeRingsGroup.scale.setScalar(pulse);
    }
    if (this.resilienceLattice) {
      this.resilienceLattice.rotation.y -= dt * 0.38;
      this.resilienceLattice.rotation.x += dt * 0.22;
    }

    // Бегущие световые импульсы и подсветка активного портала
    PORTAL_META.forEach((cfg, index) => {
      const isFocused = this.highlightedDirection === cfg.directionId;
      const emissiveMat = this.portalEmissiveMaterials.get(cfg.directionId);
      if (emissiveMat) {
        const targetInt = isFocused ? 2.15 : 1.05;
        emissiveMat.emissiveIntensity += (targetInt - emissiveMat.emissiveIntensity) * lerpRate;
      }

      const group = this.portalGroups.get(cfg.directionId);
      if (group) {
        const targetY = isFocused ? 0.14 : 0;
        group.position.y += (targetY - group.position.y) * lerpRate;
      }

      const beamMat = this.energyBeamMaterials.get(cfg.directionId);
      if (beamMat) {
        const targetOp = isFocused ? 0.62 : 0.18;
        beamMat.opacity += (targetOp - beamMat.opacity) * lerpRate;
      }

      const curve = this.energyCurves.get(cfg.directionId);
      const orb = this.energyPulseOrbs.get(cfg.directionId);
      if (curve && orb) {
        const speed = isFocused ? 0.62 : 0.28;
        const t = (this.elapsedSec * speed + index * 0.25) % 1;
        orb.position.copy(curve.getPoint(t));
        const scale = isFocused ? 1.35 : 0.85;
        orb.scale.setScalar(scale);
      }
    });

    // Кинетика центрального Ядра знаний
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
      this.cameraState.entryOffsetZ +
      this.cameraState.diveOffsetZ;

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
    this.portalEmissiveMaterials.clear();
    this.portalGroups.clear();
    this.energyCurves.clear();
    this.energyPulseOrbs.clear();
    this.energyBeamMaterials.clear();
    this.industrialGear = null;
    this.fireCoreMesh = null;
    this.lifeRingsGroup = null;
    this.resilienceLattice = null;
    this.coreInnerMesh = null;
    this.coreGlassShell = null;
    this.gimbalRingA = null;
    this.gimbalRingB = null;
    this.corePointLight = null;
    this.particles = null;
    this.state = 'DISPOSED';
  }
}
