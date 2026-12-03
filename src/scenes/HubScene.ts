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
  createAccretionCloudMaterial,
  createAsteroidMaterial,
  createBlackHoleDiskMaterial,
  createDeepSpaceNebulaMaterial,
  createGenesisStarMaterial,
  createInfallParticleMaterial,
  createMorphPulseMaterial,
  createPhotonRingMaterial,
  createPlanetAtmosphereMaterial,
  createPlanetRingMaterial,
  createPlanetSurfaceMaterial,
  createSolarFlareMaterial,
  createSolarWindMaterial,
  createStarCoronaMaterial,
  createStarfieldMaterial,
  type AccretionCloudUniforms,
  type AccretionDiskUniforms,
  type AsteroidUniforms,
  type DeepSpaceUniforms,
  type GenesisStarUniforms,
  type InfallParticleUniforms,
  type MorphPulseUniforms,
  type PhotonRingUniforms,
  type PlanetAtmosphereUniforms,
  type PlanetRingUniforms,
  type PlanetUniforms,
  type SolarFlareUniforms,
  type SolarWindUniforms,
  type StarCoronaUniforms,
  type StarfieldUniforms,
} from '@/shaders/genesisShaders';

const DIRECTION_COLORS: Readonly<Record<DirectionId | 'neutral', number>> = {
  neutral: 0xf0b85c,
  'occupational-safety': 0xf0b23a,
  'fire-safety': 0xf46838,
  'electrical-safety': 0x48b8ff,
  'first-aid': 0x32d4be,
  'civil-defense': 0x7c8eff,
};

interface SingularityMeta {
  readonly directionId: DirectionId;
  readonly pos: readonly [number, number, number];
  readonly tiltX: number;
  readonly tiltZ: number;
  readonly color: number;
}

const SINGULARITIES: readonly SingularityMeta[] = [
  {
    directionId: 'occupational-safety',
    pos: [-4.25, 1.45, -2.9],
    tiltX: 1.18,
    tiltZ: 0.28,
    color: DIRECTION_COLORS['occupational-safety'],
  },
  {
    directionId: 'fire-safety',
    pos: [-2.35, -1.55, -3.9],
    tiltX: 1.24,
    tiltZ: -0.24,
    color: DIRECTION_COLORS['fire-safety'],
  },
  {
    directionId: 'electrical-safety',
    pos: [0.55, 2.45, -4.4],
    tiltX: 1.14,
    tiltZ: 0.14,
    color: DIRECTION_COLORS['electrical-safety'],
  },
  {
    directionId: 'first-aid',
    pos: [3.55, -1.35, -3.4],
    tiltX: 1.22,
    tiltZ: 0.3,
    color: DIRECTION_COLORS['first-aid'],
  },
  {
    directionId: 'civil-defense',
    pos: [4.65, 1.35, -2.7],
    tiltX: 1.15,
    tiltZ: -0.26,
    color: DIRECTION_COLORS['civil-defense'],
  },
];

const STAR_PALETTE: readonly number[] = [
  0xdbe9ff,
  0xffffff,
  0xfff1d6,
  0xbcd4ff,
  0xffdfb0,
  0xc9f2ff,
];

interface InfallParticle {
  angle: number;
  radius: number;
  orbitSpeed: number;
  yAmp: number;
  yPhase: number;
  baseSize: number;
  spawnAlpha: number;
  repelX: number;
  repelY: number;
  repelZ: number;
  state: 'orbit' | 'falling' | 'burning';
  burnTimer: number;
  burnOrigin: THREE.Vector3;
}

interface AsteroidItem {
  angle: number;
  radius: number;
  orbitSpeed: number;
  inclination: number;
  yPhase: number;
  baseScale: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  spawnScale: number;
  repelX: number;
  repelY: number;
  repelZ: number;
  posX: number;
  posY: number;
  posZ: number;
  state: 'orbit' | 'siphoning' | 'returning';
  siphonTargetId: DirectionId | null;
  siphonProgress: number;
  siphonDuration: number;
  siphonSwirlSign: number;
  siphonArcX: number;
  siphonArcY: number;
  siphonArcZ: number;
  startX: number;
  startY: number;
  startZ: number;
  returnProgress: number;
  heat: number;
}

interface SolarWindParticle {
  dirX: number;
  dirY: number;
  dirZ: number;
  radius: number;
  speed: number;
  maxRadius: number;
  baseSize: number;
}

interface SingularityInstance {
  readonly meta: SingularityMeta;
  readonly baseColor: THREE.Color;
  readonly root: THREE.Group;
  readonly blackHoleGroup: THREE.Group;
  readonly planetGroup: THREE.Group;
  readonly einsteinRing: THREE.Mesh;
  readonly morphPulseMesh: THREE.Mesh;
  readonly diskMat: THREE.ShaderMaterial;
  readonly einsteinMat: THREE.ShaderMaterial;
  readonly photonMat: THREE.ShaderMaterial;
  readonly planetMat: THREE.ShaderMaterial;
  readonly planetAtmoMat: THREE.ShaderMaterial;
  readonly planetRingMat: THREE.ShaderMaterial;
  readonly morphPulseMat: THREE.ShaderMaterial;
  morph: number;
}

function createSculptedRockGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.068, 1);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const warp =
      0.86 +
      0.16 * Math.sin(x * 34.0 + y * 19.0) +
      0.14 * Math.cos(y * 29.0 - z * 23.0) +
      0.1 * Math.sin(z * 41.0 + x * 17.0);
    pos.setXYZ(i, x * warp, y * warp * 0.88, z * warp);
  }
  geo.computeVertexNormals();
  return geo;
}

export class HubScene implements SceneContract {
  readonly id: SceneId = 'hub';
  state: SceneLifecycleState = 'UNLOADED';

  readonly threeScene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 160);

  private readonly registry: ResourceRegistry;
  private readonly rootGroup = new THREE.Group();
  private readonly starGroup = new THREE.Group();

  private nebulaMat: THREE.ShaderMaterial | null = null;
  private starMat: THREE.ShaderMaterial | null = null;
  private coronaMat: THREE.ShaderMaterial | null = null;
  private coronaMesh: THREE.Mesh | null = null;
  private flareMaterials: THREE.ShaderMaterial[] = [];
  private starLight: THREE.PointLight | null = null;

  private starMesh: THREE.Mesh | null = null;
  private accretionCloud: THREE.Points | null = null;
  private accretionMat: THREE.ShaderMaterial | null = null;
  private asteroidMesh: THREE.InstancedMesh | null = null;
  private asteroidMat: THREE.ShaderMaterial | null = null;
  private asteroidColorAttr: THREE.InstancedBufferAttribute | null = null;
  private asteroidHeatAttr: THREE.InstancedBufferAttribute | null = null;
  private asteroidList: AsteroidItem[] = [];
  private infallPoints: THREE.Points | null = null;
  private infallMat: THREE.ShaderMaterial | null = null;
  private infallList: InfallParticle[] = [];
  private solarWindPoints: THREE.Points | null = null;
  private solarWindMat: THREE.ShaderMaterial | null = null;
  private solarWindList: SolarWindParticle[] = [];
  private starfield: THREE.Points | null = null;
  private starfieldMat: THREE.ShaderMaterial | null = null;

  private readonly singularities = new Map<DirectionId, SingularityInstance>();
  private completedDirections = new Set<DirectionId>();

  private readonly targetAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private readonly currentAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private readonly neutralRockColor = new THREE.Color(0xd8b88a);
  private readonly tmpColor = new THREE.Color();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly zAxis = new THREE.Vector3(0, 0, 1);

  private readonly pointerVec = new THREE.Vector2();
  private readonly raycaster = new THREE.Raycaster();
  private readonly smoothRayOrigin = new THREE.Vector3(0, 0, 10);
  private readonly smoothRayDir = new THREE.Vector3(0, 0, -1);

  private highlightedDirection: DirectionId | null = null;
  private impactFlash = 0;

  private readonly cameraState = {
    baseZ: 9.2,
    desktopShiftX: -1.85,
    menuPullbackZ: 0,
    focusOffsetX: 0,
    focusOffsetY: 0,
    entryOffsetZ: 0,
    diveX: 0,
    diveY: 0,
    diveZ: 0,
    fovOffset: 0,
    scrollProgress: 0,
  };

  private pointerX = 0;
  private pointerY = 0;
  private pointerActive = false;
  private pointerStrength = 0;
  private elapsedSec = 0;
  private motionMultiplier = 1;
  private currentDpr = 1;

  constructor(registry: ResourceRegistry) {
    this.registry = registry;
    this.camera.position.set(this.cameraState.desktopShiftX, 0.45, this.cameraState.baseZ);
    this.camera.lookAt(0, 0.1, 0);
  }

  setEnvironmentMap(texture: THREE.Texture | null): void {
    this.threeScene.environment = texture;
  }

  setScrollProgress(progress: number): void {
    this.cameraState.scrollProgress = Math.max(0, Math.min(1, progress));
  }

  syncCompletedDirections(completed: ReadonlySet<DirectionId>): void {
    this.completedDirections = new Set(completed);
  }

  setHighlightedDirection(directionId: DirectionId | null): void {
    this.highlightedDirection = directionId;
    const hex = directionId ? DIRECTION_COLORS[directionId] : DIRECTION_COLORS.neutral;
    this.targetAccentColor.setHex(hex);

    const target = directionId ? this.singularities.get(directionId) : null;
    const targetX = target ? target.meta.pos[0] * 0.28 : 0;
    const targetY = target ? target.meta.pos[1] * 0.25 : 0;

    gsap.killTweensOf(this.cameraState, 'focusOffsetX,focusOffsetY');
    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        focusOffsetX: targetX,
        focusOffsetY: targetY,
        duration: 0.85,
        ease: 'power3.out',
      });
    } else {
      this.cameraState.focusOffsetX = targetX;
      this.cameraState.focusOffsetY = targetY;
    }
  }

  triggerPortalDive(directionId: DirectionId): void {
    this.setHighlightedDirection(directionId);
    const inst = this.singularities.get(directionId);
    if (!inst) return;

    gsap.killTweensOf(this.cameraState, 'diveX,diveY,diveZ,fovOffset');
    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        diveX: inst.meta.pos[0] * 0.84,
        diveY: inst.meta.pos[1] * 0.84,
        diveZ: inst.meta.pos[2] - 5.2,
        fovOffset: 14,
        duration: 0.56,
        ease: 'power3.in',
      });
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
    this.pointerVec.set(this.pointerX, this.pointerY);
    this.pointerActive = true;
  }

  setMotionAllowed(allowed: boolean): void {
    this.motionMultiplier = allowed ? 1 : 0;
    if (this.starMat) {
      (this.starMat.uniforms as GenesisStarUniforms).uMotion.value = allowed ? 1.0 : 0.0;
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

    this.rootGroup.clear();
    this.starGroup.clear();

    const owner = `scene:${this.id}`;

    const skyGeo = this.registry.acquire(
      'genesis:skyGeo',
      owner,
      'geometry',
      6144,
      () => new THREE.SphereGeometry(74, 28, 20),
      (g) => g.dispose(),
    );
    this.nebulaMat = this.registry.acquire(
      'genesis:nebulaMat',
      owner,
      'material',
      1024,
      () => createDeepSpaceNebulaMaterial(DIRECTION_COLORS.neutral),
      (m) => m.dispose(),
    );
    this.rootGroup.add(new THREE.Mesh(skyGeo, this.nebulaMat));

    this.starLight = new THREE.PointLight(DIRECTION_COLORS.neutral, 4.6, 42, 1.25);
    this.rootGroup.add(this.starLight);

    const starGeo = this.registry.acquire(
      'genesis:starGeo',
      owner,
      'geometry',
      49152,
      () => new THREE.IcosahedronGeometry(1.22, 4),
      (g) => g.dispose(),
    );
    this.starMat = this.registry.acquire(
      'genesis:starMat',
      owner,
      'material',
      2048,
      () => createGenesisStarMaterial(DIRECTION_COLORS.neutral),
      (m) => m.dispose(),
    );
    this.starMesh = new THREE.Mesh(starGeo, this.starMat);

    const coronaGeo = this.registry.acquire(
      'genesis:coronaBillboardGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(8.8, 8.8),
      (g) => g.dispose(),
    );
    this.coronaMat = this.registry.acquire(
      'genesis:coronaMat',
      owner,
      'material',
      1024,
      () => createStarCoronaMaterial(DIRECTION_COLORS.neutral),
      (m) => m.dispose(),
    );
    this.coronaMesh = new THREE.Mesh(coronaGeo, this.coronaMat);
    this.coronaMesh.renderOrder = -1;

    this.starGroup.add(this.starMesh, this.coronaMesh);
    this.buildSolarFlares(owner);
    this.rootGroup.add(this.starGroup);

    this.buildSingularities(owner);
    this.rebuildParticles(profile);

    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  private buildSolarFlares(owner: string): void {
    this.flareMaterials = [];
    const flareCount = 7;

    for (let i = 0; i < flareCount; i += 1) {
      const theta = (i / flareCount) * Math.PI * 2 + 0.28;
      const lat = ((i % 4) - 1.5) * 0.34;
      const span = 0.46 + (i % 3) * 0.1;
      const rSurf = 1.14;
      const rApex = 1.62 + (i % 3) * 0.24;

      const cosLat = Math.cos(lat);
      const yBase = Math.sin(lat) * rSurf;
      const p0 = new THREE.Vector3(
        Math.cos(theta - span * 0.5) * rSurf * cosLat,
        yBase + 0.12,
        Math.sin(theta - span * 0.5) * rSurf * cosLat,
      );
      const p3 = new THREE.Vector3(
        Math.cos(theta + span * 0.5) * rSurf * cosLat,
        yBase - 0.14,
        Math.sin(theta + span * 0.5) * rSurf * cosLat,
      );
      const p1 = p0
        .clone()
        .normalize()
        .multiplyScalar(rApex)
        .add(new THREE.Vector3(0, 0.24, 0));
      const p2 = p3
        .clone()
        .normalize()
        .multiplyScalar(rApex)
        .add(new THREE.Vector3(0, -0.18, 0));

      const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
      const tubeGeo = this.registry.acquire(
        `genesis:flareGeo:${i}`,
        owner,
        'geometry',
        3072,
        () => new THREE.TubeGeometry(curve, 22, 0.03 + (i % 2) * 0.008, 7, false),
        (g) => g.dispose(),
      );
      const flareMat = this.registry.acquire(
        `genesis:flareMat:${i}`,
        owner,
        'material',
        512,
        () => createSolarFlareMaterial(DIRECTION_COLORS.neutral, i * 1.17),
        (m) => m.dispose(),
      );
      this.flareMaterials.push(flareMat);
      this.starGroup.add(new THREE.Mesh(tubeGeo, flareMat));
    }
  }

  private buildSingularities(owner: string): void {
    this.singularities.clear();

    const horizonGeo = this.registry.acquire(
      'genesis:bhHorizonGeo',
      owner,
      'geometry',
      6144,
      () => new THREE.SphereGeometry(0.46, 30, 30),
      (g) => g.dispose(),
    );
    const horizonMat = this.registry.acquire(
      'genesis:bhHorizonMat',
      owner,
      'material',
      256,
      () => new THREE.MeshBasicMaterial({ color: 0x000000 }),
      (m) => m.dispose(),
    );
    const photonGeo = this.registry.acquire(
      'genesis:bhPhotonGeo',
      owner,
      'geometry',
      6144,
      () => new THREE.SphereGeometry(0.515, 30, 30),
      (g) => g.dispose(),
    );
    const diskGeo = this.registry.acquire(
      'genesis:bhDiskGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(3.45, 3.45),
      (g) => g.dispose(),
    );
    const einsteinGeo = this.registry.acquire(
      'genesis:bhEinsteinGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(1.66, 1.66),
      (g) => g.dispose(),
    );
    const morphPulseGeo = this.registry.acquire(
      'genesis:morphPulseGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(3.5, 3.5),
      (g) => g.dispose(),
    );
    const planetGeo = this.registry.acquire(
      'genesis:planetGeo',
      owner,
      'geometry',
      12288,
      () => new THREE.SphereGeometry(0.68, 32, 32),
      (g) => g.dispose(),
    );
    const planetAtmoGeo = this.registry.acquire(
      'genesis:planetAtmoGeo',
      owner,
      'geometry',
      10240,
      () => new THREE.SphereGeometry(0.81, 28, 28),
      (g) => g.dispose(),
    );
    const planetRingGeo = this.registry.acquire(
      'genesis:planetRingGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(2.68, 2.68),
      (g) => g.dispose(),
    );

    SINGULARITIES.forEach((meta, idx) => {
      const root = new THREE.Group();
      root.position.set(meta.pos[0], meta.pos[1], meta.pos[2]);

      const baseColor = new THREE.Color(meta.color);
      const blackHoleGroup = new THREE.Group();
      const horizon = new THREE.Mesh(horizonGeo, horizonMat);

      const photonMat = this.registry.acquire(
        `genesis:bhPhotonMat:${idx}`,
        owner,
        'material',
        512,
        () => createPhotonRingMaterial(meta.color),
        (m) => m.dispose(),
      );
      const photonShell = new THREE.Mesh(photonGeo, photonMat);

      const diskMat = this.registry.acquire(
        `genesis:bhDiskMat:${idx}`,
        owner,
        'material',
        1024,
        () => createBlackHoleDiskMaterial(meta.color, false),
        (m) => m.dispose(),
      );
      const diskMesh = new THREE.Mesh(diskGeo, diskMat);
      diskMesh.rotation.set(meta.tiltX, 0, meta.tiltZ);

      const einsteinMat = this.registry.acquire(
        `genesis:bhEinsteinMat:${idx}`,
        owner,
        'material',
        1024,
        () => createBlackHoleDiskMaterial(meta.color, true),
        (m) => m.dispose(),
      );
      const einsteinRing = new THREE.Mesh(einsteinGeo, einsteinMat);

      blackHoleGroup.add(horizon, photonShell, diskMesh, einsteinRing);

      const planetGroup = new THREE.Group();
      const planetMat = this.registry.acquire(
        `genesis:planetMat:${idx}`,
        owner,
        'material',
        1024,
        () => createPlanetSurfaceMaterial(meta.color),
        (m) => m.dispose(),
      );
      const planetMesh = new THREE.Mesh(planetGeo, planetMat);

      const planetAtmoMat = this.registry.acquire(
        `genesis:planetAtmoMat:${idx}`,
        owner,
        'material',
        512,
        () => createPlanetAtmosphereMaterial(meta.color),
        (m) => m.dispose(),
      );
      const planetAtmo = new THREE.Mesh(planetAtmoGeo, planetAtmoMat);

      const planetRingMat = this.registry.acquire(
        `genesis:planetRingMat:${idx}`,
        owner,
        'material',
        512,
        () => createPlanetRingMaterial(meta.color),
        (m) => m.dispose(),
      );
      const planetRing = new THREE.Mesh(planetRingGeo, planetRingMat);
      planetRing.rotation.set(1.22, 0, meta.tiltZ);

      planetGroup.add(planetMesh, planetAtmo, planetRing);

      const morphPulseMat = this.registry.acquire(
        `genesis:morphPulseMat:${idx}`,
        owner,
        'material',
        512,
        () => createMorphPulseMaterial(meta.color),
        (m) => m.dispose(),
      );
      const morphPulseMesh = new THREE.Mesh(morphPulseGeo, morphPulseMat);
      morphPulseMesh.visible = false;

      const initialMorph = this.completedDirections.has(meta.directionId) ? 1 : 0;
      blackHoleGroup.visible = initialMorph < 0.82;
      blackHoleGroup.scale.setScalar(initialMorph < 0.82 ? 1 : 0.001);
      planetGroup.visible = initialMorph > 0.36;
      planetGroup.scale.setScalar(initialMorph > 0.36 ? 1 : 0.001);

      root.add(blackHoleGroup, planetGroup, morphPulseMesh);
      this.rootGroup.add(root);

      this.singularities.set(meta.directionId, {
        meta,
        baseColor,
        root,
        blackHoleGroup,
        planetGroup,
        einsteinRing,
        morphPulseMesh,
        diskMat,
        einsteinMat,
        photonMat,
        planetMat,
        planetAtmoMat,
        planetRingMat,
        morphPulseMat,
        morph: initialMorph,
      });
    });
  }

  private rebuildParticles(profile: QualityProfile): void {
    const owner = `scene:${this.id}`;

    if (this.accretionCloud) {
      this.starGroup.remove(this.accretionCloud);
      this.registry.release('genesis:accretionGeo', owner);
      this.registry.release('genesis:accretionMat', owner);
      this.accretionCloud = null;
      this.accretionMat = null;
    }
    if (this.asteroidMesh) {
      this.starGroup.remove(this.asteroidMesh);
      this.asteroidMesh.dispose();
      this.registry.release('genesis:asteroidGeo', owner);
      this.registry.release('genesis:asteroidMat', owner);
      this.asteroidMesh = null;
      this.asteroidMat = null;
      this.asteroidColorAttr = null;
      this.asteroidHeatAttr = null;
      this.asteroidList = [];
    }
    if (this.infallPoints) {
      this.starGroup.remove(this.infallPoints);
      this.registry.release('genesis:infallGeo', owner);
      this.registry.release('genesis:infallMat', owner);
      this.infallPoints = null;
      this.infallMat = null;
      this.infallList = [];
    }
    if (this.solarWindPoints) {
      this.starGroup.remove(this.solarWindPoints);
      this.registry.release('genesis:solarWindGeo', owner);
      this.registry.release('genesis:solarWindMat', owner);
      this.solarWindPoints = null;
      this.solarWindMat = null;
      this.solarWindList = [];
    }
    if (this.starfield) {
      this.rootGroup.remove(this.starfield);
      this.registry.release('genesis:starfieldGeo', owner);
      this.registry.release('genesis:starfieldMat', owner);
      this.starfield = null;
      this.starfieldMat = null;
    }

    const density = Math.max(0.25, profile.effects.particleDensity);

    const accCount = Math.round(960 * density);
    const accGeo = this.registry.acquire(
      'genesis:accretionGeo',
      owner,
      'geometry',
      accCount * 32,
      () => {
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(accCount * 3);
        const colors = new Float32Array(accCount * 3);
        const sizes = new Float32Array(accCount);
        const phases = new Float32Array(accCount);

        const hot = new THREE.Color(0xfff1cc);
        const mid = new THREE.Color(0xf0a642);
        const cool = new THREE.Color(0x5b8bd6);
        const tmp = new THREE.Color();

        for (let i = 0; i < accCount; i += 1) {
          const i3 = i * 3;
          const t = Math.pow(Math.random(), 1.25);
          const radius = 1.85 + t * 4.55;
          const arm = i % 3;
          const spinAngle = radius * 1.35 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 1.2;
          const spreadY = (Math.random() - 0.5) * (0.3 + t * 0.78);

          positions[i3] = Math.cos(spinAngle) * radius;
          positions[i3 + 1] = spreadY;
          positions[i3 + 2] = Math.sin(spinAngle) * radius;

          if (t < 0.35) {
            tmp.copy(hot).lerp(mid, t / 0.35);
          } else {
            tmp.copy(mid).lerp(cool, (t - 0.35) / 0.65);
          }
          colors[i3] = tmp.r;
          colors[i3 + 1] = tmp.g;
          colors[i3 + 2] = tmp.b;
          sizes[i] = 0.085 + Math.random() * 0.11;
          phases[i] = Math.random() * Math.PI * 2;
        }

        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
        geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
        return geo;
      },
      (g) => g.dispose(),
    );
    this.accretionMat = this.registry.acquire(
      'genesis:accretionMat',
      owner,
      'material',
      512,
      () => createAccretionCloudMaterial(),
      (m) => m.dispose(),
    );
    (this.accretionMat.uniforms as AccretionCloudUniforms).uPixelRatio.value = this.currentDpr;
    this.accretionCloud = new THREE.Points(accGeo, this.accretionMat);
    this.accretionCloud.rotation.set(0.32, 0, -0.18);
    this.starGroup.add(this.accretionCloud);

    const asteroidCount = Math.max(64, Math.round(175 * density));
    const instColors = new Float32Array(asteroidCount * 3);
    const instHeats = new Float32Array(asteroidCount);
    this.asteroidList = [];

    for (let i = 0; i < asteroidCount; i += 1) {
      const radius = 1.92 + Math.pow(Math.random(), 0.92) * 3.35;
      const angle = Math.random() * Math.PI * 2;
      const inclination = (Math.random() - 0.5) * 0.95;
      const yPhase = Math.random() * Math.PI * 2;
      const baseScale = 0.48 + Math.random() * 0.95;

      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle + yPhase) * inclination;
      const z = Math.sin(angle) * radius;

      this.asteroidList.push({
        angle,
        radius,
        orbitSpeed: 0.24 + Math.random() * 0.42,
        inclination,
        yPhase,
        baseScale,
        scaleX: 0.78 + Math.random() * 0.46,
        scaleY: 0.72 + Math.random() * 0.42,
        scaleZ: 0.78 + Math.random() * 0.46,
        rotX: Math.random() * Math.PI * 2,
        rotY: Math.random() * Math.PI * 2,
        rotZ: Math.random() * Math.PI * 2,
        spinX: (Math.random() - 0.5) * 1.4,
        spinY: (Math.random() - 0.5) * 1.4,
        spinZ: (Math.random() - 0.5) * 1.1,
        spawnScale: 1,
        repelX: 0,
        repelY: 0,
        repelZ: 0,
        posX: x,
        posY: y,
        posZ: z,
        state: 'orbit',
        siphonTargetId: null,
        siphonProgress: 0,
        siphonDuration: 1.4,
        siphonSwirlSign: i % 2 === 0 ? 1 : -1,
        siphonArcX: 0,
        siphonArcY: 0,
        siphonArcZ: 0,
        startX: x,
        startY: y,
        startZ: z,
        returnProgress: 1,
        heat: 0,
      });

      const i3 = i * 3;
      instColors[i3] = this.neutralRockColor.r;
      instColors[i3 + 1] = this.neutralRockColor.g;
      instColors[i3 + 2] = this.neutralRockColor.b;
      instHeats[i] = 0;
    }

    const colorAttr = new THREE.InstancedBufferAttribute(instColors, 3);
    const heatAttr = new THREE.InstancedBufferAttribute(instHeats, 1);
    this.asteroidColorAttr = colorAttr;
    this.asteroidHeatAttr = heatAttr;

    const asteroidGeo = this.registry.acquire(
      'genesis:asteroidGeo',
      owner,
      'geometry',
      asteroidCount * 32 + 4096,
      () => {
        const g = createSculptedRockGeometry();
        g.setAttribute('aInstColor', colorAttr);
        g.setAttribute('aInstHeat', heatAttr);
        return g;
      },
      (g) => g.dispose(),
    );
    this.asteroidMat = this.registry.acquire(
      'genesis:asteroidMat',
      owner,
      'material',
      1024,
      () => createAsteroidMaterial(DIRECTION_COLORS.neutral),
      (m) => m.dispose(),
    );
    this.asteroidMesh = new THREE.InstancedMesh(asteroidGeo, this.asteroidMat, asteroidCount);
    this.asteroidMesh.frustumCulled = false;

    for (let i = 0; i < asteroidCount; i += 1) {
      const a = this.asteroidList[i];
      if (!a) continue;
      this.tmpPos.set(a.posX, a.posY, a.posZ);
      this.tmpEuler.set(a.rotX, a.rotY, a.rotZ);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.tmpScale.set(a.baseScale * a.scaleX, a.baseScale * a.scaleY, a.baseScale * a.scaleZ);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.asteroidMesh.setMatrixAt(i, this.tmpMat4);
    }
    this.asteroidMesh.instanceMatrix.needsUpdate = true;
    this.starGroup.add(this.asteroidMesh);

    const infallCount = Math.max(46, Math.round(140 * density));
    const initialFallers = Math.max(6, Math.round(infallCount * 0.1));
    const infallPos = new Float32Array(infallCount * 3);
    const infallCol = new Float32Array(infallCount * 3);
    const infallSize = new Float32Array(infallCount);
    const infallFlash = new Float32Array(infallCount);
    const infallAlpha = new Float32Array(infallCount);
    this.infallList = [];

    for (let i = 0; i < infallCount; i += 1) {
      const radius = 1.98 + Math.random() * 4.05;
      const angle = Math.random() * Math.PI * 2;
      const baseSize = 0.19 + Math.random() * 0.19;
      const isInitialFaller = i < initialFallers;
      const item: InfallParticle = {
        angle,
        radius,
        orbitSpeed: 0.34 + Math.random() * 0.56,
        yAmp: (Math.random() - 0.5) * 0.88,
        yPhase: Math.random() * Math.PI * 2,
        baseSize,
        spawnAlpha: 1,
        repelX: 0,
        repelY: 0,
        repelZ: 0,
        state: isInitialFaller ? 'falling' : 'orbit',
        burnTimer: 0,
        burnOrigin: new THREE.Vector3(),
      };
      this.infallList.push(item);

      const i3 = i * 3;
      infallPos[i3] = Math.cos(angle) * radius;
      infallPos[i3 + 1] = Math.sin(item.yPhase) * item.yAmp;
      infallPos[i3 + 2] = Math.sin(angle) * radius;

      infallCol[i3] = 1.0;
      infallCol[i3 + 1] = 0.8;
      infallCol[i3 + 2] = 0.46;
      infallSize[i] = baseSize;
      infallFlash[i] = 0;
      infallAlpha[i] = 0.9;
    }

    const infallGeo = this.registry.acquire(
      'genesis:infallGeo',
      owner,
      'geometry',
      infallCount * 36,
      () => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(infallPos, 3));
        g.setAttribute('aColor', new THREE.BufferAttribute(infallCol, 3));
        g.setAttribute('aSize', new THREE.BufferAttribute(infallSize, 1));
        g.setAttribute('aFlash', new THREE.BufferAttribute(infallFlash, 1));
        g.setAttribute('aAlpha', new THREE.BufferAttribute(infallAlpha, 1));
        return g;
      },
      (g) => g.dispose(),
    );
    this.infallMat = this.registry.acquire(
      'genesis:infallMat',
      owner,
      'material',
      512,
      () => createInfallParticleMaterial(),
      (m) => m.dispose(),
    );
    (this.infallMat.uniforms as InfallParticleUniforms).uPixelRatio.value = this.currentDpr;
    this.infallPoints = new THREE.Points(infallGeo, this.infallMat);
    this.starGroup.add(this.infallPoints);

    const windCount = Math.max(24, Math.round(86 * density));
    const windPos = new Float32Array(windCount * 3);
    const windAlpha = new Float32Array(windCount);
    const windSize = new Float32Array(windCount);
    this.solarWindList = [];

    for (let i = 0; i < windCount; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const dirX = Math.sin(phi) * Math.cos(theta);
      const dirY = Math.cos(phi);
      const dirZ = Math.sin(phi) * Math.sin(theta);
      const maxRadius = 4.2 + Math.random() * 2.5;
      const radius = 1.4 + Math.random() * (maxRadius - 1.4);
      const baseSize = 0.11 + Math.random() * 0.13;

      this.solarWindList.push({
        dirX,
        dirY,
        dirZ,
        radius,
        speed: 0.68 + Math.random() * 1.05,
        maxRadius,
        baseSize,
      });

      const i3 = i * 3;
      windPos[i3] = dirX * radius;
      windPos[i3 + 1] = dirY * radius;
      windPos[i3 + 2] = dirZ * radius;
      windAlpha[i] = 0.22;
      windSize[i] = baseSize;
    }

    const windGeo = this.registry.acquire(
      'genesis:solarWindGeo',
      owner,
      'geometry',
      windCount * 20,
      () => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(windPos, 3));
        g.setAttribute('aAlpha', new THREE.BufferAttribute(windAlpha, 1));
        g.setAttribute('aSize', new THREE.BufferAttribute(windSize, 1));
        return g;
      },
      (g) => g.dispose(),
    );
    this.solarWindMat = this.registry.acquire(
      'genesis:solarWindMat',
      owner,
      'material',
      512,
      () => createSolarWindMaterial(DIRECTION_COLORS.neutral),
      (m) => m.dispose(),
    );
    (this.solarWindMat.uniforms as SolarWindUniforms).uPixelRatio.value = this.currentDpr;
    this.solarWindPoints = new THREE.Points(windGeo, this.solarWindMat);
    this.starGroup.add(this.solarWindPoints);

    const bgCount = Math.max(260, Math.round(920 * density));
    const bgGeo = this.registry.acquire(
      'genesis:starfieldGeo',
      owner,
      'geometry',
      bgCount * 36,
      () => {
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(bgCount * 3);
        const sizes = new Float32Array(bgCount);
        const phases = new Float32Array(bgCount);
        const speeds = new Float32Array(bgCount);
        const colors = new Float32Array(bgCount * 3);
        const starCol = new THREE.Color();

        for (let i = 0; i < bgCount; i += 1) {
          const i3 = i * 3;
          const r = 18 + Math.random() * 44;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          pos[i3] = r * Math.sin(phi) * Math.cos(theta);
          pos[i3 + 1] = r * Math.cos(phi);
          pos[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);

          const tier = Math.random();
          sizes[i] = tier > 0.92 ? 3.2 + Math.random() * 2.2 : 1.0 + Math.random() * 1.9;
          phases[i] = Math.random() * Math.PI * 2;
          speeds[i] = 0.8 + Math.random() * 2.4;

          const hex = STAR_PALETTE[i % STAR_PALETTE.length] ?? 0xffffff;
          starCol.setHex(hex);
          colors[i3] = starCol.r;
          colors[i3 + 1] = starCol.g;
          colors[i3 + 2] = starCol.b;
        }

        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
        geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
        geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
        geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
        return geo;
      },
      (g) => g.dispose(),
    );
    this.starfieldMat = this.registry.acquire(
      'genesis:starfieldMat',
      owner,
      'material',
      512,
      () => createStarfieldMaterial(),
      (m) => m.dispose(),
    );
    (this.starfieldMat.uniforms as StarfieldUniforms).uPixelRatio.value = this.currentDpr;
    this.starfield = new THREE.Points(bgGeo, this.starfieldMat);
    this.rootGroup.add(this.starfield);
  }

  private computeRayRepel(
    px: number,
    py: number,
    pz: number,
    repelRadius: number,
    pushScale: number,
  ): [number, number, number] {
    if (this.pointerStrength <= 0.002) return [0, 0, 0];

    const rox = this.smoothRayOrigin.x;
    const roy = this.smoothRayOrigin.y;
    const roz = this.smoothRayOrigin.z;
    const rdx = this.smoothRayDir.x;
    const rdy = this.smoothRayDir.y;
    const rdz = this.smoothRayDir.z;

    const vx = px - rox;
    const vy = py - roy;
    const vz = pz - roz;
    const proj = vx * rdx + vy * rdy + vz * rdz;
    if (proj <= 0) return [0, 0, 0];

    const dx = px - (rox + rdx * proj);
    const dy = py - (roy + rdy * proj);
    const dz = pz - (roz + rdz * proj);
    const distSq = dx * dx + dy * dy + dz * dz;
    const maxSq = repelRadius * repelRadius;
    if (distSq >= maxSq) return [0, 0, 0];

    const dist = Math.max(0.08, Math.sqrt(distSq));
    const f = 1 - dist / repelRadius;
    const smoothF = f * f * (3 - 2 * f) * pushScale * this.pointerStrength;
    const inv = 1 / dist;
    const ox = dx * inv;
    const oy = dy * inv;
    const oz = dz * inv;

    const tx = rdy * oz - rdz * oy;
    const ty = rdz * ox - rdx * oz;
    const tz = rdx * oy - rdy * ox;

    return [
      (ox + tx * 0.42) * smoothF,
      (oy + ty * 0.42) * smoothF,
      (oz + tz * 0.42) * smoothF,
    ];
  }

  private updateAsteroids(dt: number): void {
    if (
      !this.asteroidMesh ||
      !this.asteroidColorAttr ||
      !this.asteroidHeatAttr ||
      this.asteroidList.length === 0
    ) {
      return;
    }

    const totalCount = this.asteroidList.length;
    const activeDir = this.highlightedDirection;
    const activeSingularity = activeDir ? this.singularities.get(activeDir) ?? null : null;
    const maxSiphoned = activeSingularity ? Math.round(totalCount * 0.8) : 0;

    let siphoningCount = 0;
    for (let i = 0; i < totalCount; i += 1) {
      const a = this.asteroidList[i];
      if (a && a.state === 'siphoning') siphoningCount += 1;
    }

    const repelDamp = 1 - Math.exp(-Math.max(dt, 0.008) * 7.5);
    const heatDamp = 1 - Math.exp(-Math.max(dt, 0.008) * 5.0);

    for (let i = 0; i < totalCount; i += 1) {
      const a = this.asteroidList[i];
      if (!a) continue;

      a.rotX += dt * a.spinX;
      a.rotY += dt * a.spinY;
      a.rotZ += dt * a.spinZ;

      let curX = a.posX;
      let curY = a.posY;
      let curZ = a.posZ;
      let scaleMult = 1;
      let targetHeat = 0;
      let tintColor = this.neutralRockColor;

      if (a.state === 'orbit') {
        a.angle += dt * a.orbitSpeed * (2.5 / Math.max(1.5, a.radius));
        a.spawnScale = Math.min(1, a.spawnScale + dt * 1.65);

        const bx = Math.cos(a.angle) * a.radius;
        const by = Math.sin(a.angle + a.yPhase) * a.inclination;
        const bz = Math.sin(a.angle) * a.radius;

        const [rx, ry, rz] = this.computeRayRepel(bx, by, bz, 2.35, 1.38);
        a.repelX += (rx - a.repelX) * repelDamp;
        a.repelY += (ry - a.repelY) * repelDamp;
        a.repelZ += (rz - a.repelZ) * repelDamp;

        curX = bx + a.repelX;
        curY = by + a.repelY;
        curZ = bz + a.repelZ;
        scaleMult = a.spawnScale;

        if (
          activeSingularity &&
          activeDir &&
          a.spawnScale > 0.72 &&
          siphoningCount < maxSiphoned &&
          Math.random() < dt * 2.85
        ) {
          a.state = 'siphoning';
          a.siphonTargetId = activeDir;
          a.siphonProgress = 0;
          a.siphonDuration = 1.05 + Math.random() * 0.95;
          a.startX = curX;
          a.startY = curY;
          a.startZ = curZ;
          a.siphonArcX = (Math.random() - 0.5) * 3.2;
          a.siphonArcY = (Math.random() - 0.5) * 2.8;
          a.siphonArcZ = 0.65 + (Math.random() - 0.5) * 2.2;
          siphoningCount += 1;
        }
      } else if (a.state === 'siphoning') {
        if (activeDir && a.siphonTargetId !== activeDir) {
          a.siphonTargetId = activeDir;
          a.startX = a.posX;
          a.startY = a.posY;
          a.startZ = a.posZ;
          a.siphonProgress = 0;
          a.siphonDuration = 0.95 + Math.random() * 0.65;
        } else if (!activeDir && a.siphonProgress < 0.66) {
          a.state = 'returning';
          a.startX = a.posX;
          a.startY = a.posY;
          a.startZ = a.posZ;
          a.returnProgress = 0;
          a.siphonTargetId = null;
        }

        if (a.state === 'siphoning') {
          const targetInst = a.siphonTargetId
            ? this.singularities.get(a.siphonTargetId) ?? null
            : null;
          if (!targetInst) {
            a.state = 'orbit';
          } else {
            a.siphonProgress += dt / Math.max(0.4, a.siphonDuration);
            const t = Math.min(1, a.siphonProgress);
            const ease = Math.pow(t, 1.38);

            const tx = targetInst.meta.pos[0];
            const ty = targetInst.meta.pos[1];
            const tz = targetInst.meta.pos[2];

            const midX = (a.startX + tx) * 0.5 + a.siphonArcX;
            const midY = (a.startY + ty) * 0.5 + a.siphonArcY;
            const midZ = (a.startZ + tz) * 0.5 + a.siphonArcZ;

            const invT = 1 - ease;
            const bezX = invT * invT * a.startX + 2 * invT * ease * midX + ease * ease * tx;
            const bezY = invT * invT * a.startY + 2 * invT * ease * midY + ease * ease * ty;
            const bezZ = invT * invT * a.startZ + 2 * invT * ease * midZ + ease * ease * tz;

            const vortexAmp = Math.sin(t * Math.PI) * 0.72 * (1 - t * 0.55);
            const vortexAngle = t * 9.2 * a.siphonSwirlSign + a.yPhase;
            const bx = bezX + Math.cos(vortexAngle) * vortexAmp;
            const by = bezY + Math.sin(vortexAngle) * vortexAmp * 0.75;
            const bz = bezZ + Math.sin(vortexAngle * 0.7) * vortexAmp * 0.55;

            const [rx, ry, rz] = this.computeRayRepel(bx, by, bz, 2.0, 0.85 * (1 - t));
            a.repelX += (rx - a.repelX) * repelDamp;
            a.repelY += (ry - a.repelY) * repelDamp;
            a.repelZ += (rz - a.repelZ) * repelDamp;

            curX = bx + a.repelX;
            curY = by + a.repelY;
            curZ = bz + a.repelZ;

            targetHeat = Math.min(1, t * 1.35);
            tintColor = targetInst.baseColor;
            scaleMult = t > 0.8 ? Math.max(0.01, (1 - t) / 0.2) : 1;

            if (a.siphonProgress >= 1) {
              a.state = 'orbit';
              a.siphonTargetId = null;
              a.siphonProgress = 0;
              a.spawnScale = 0;
              a.heat = 0;
              a.repelX = 0;
              a.repelY = 0;
              a.repelZ = 0;
              a.radius = 2.05 + Math.random() * 3.15;
              a.angle = Math.random() * Math.PI * 2;
              a.inclination = (Math.random() - 0.5) * 0.95;

              curX = Math.cos(a.angle) * a.radius;
              curY = Math.sin(a.angle + a.yPhase) * a.inclination;
              curZ = Math.sin(a.angle) * a.radius;
              scaleMult = 0.001;
              targetHeat = 0;
              tintColor = this.neutralRockColor;
            }
          }
        }
      }

      if (a.state === 'returning') {
        a.angle += dt * a.orbitSpeed * (2.5 / Math.max(1.5, a.radius));
        a.returnProgress = Math.min(1, a.returnProgress + dt * 1.18);
        const s = a.returnProgress * a.returnProgress * (3 - 2 * a.returnProgress);

        const ox = Math.cos(a.angle) * a.radius;
        const oy = Math.sin(a.angle + a.yPhase) * a.inclination;
        const oz = Math.sin(a.angle) * a.radius;

        curX = a.startX + (ox - a.startX) * s;
        curY = a.startY + (oy - a.startY) * s;
        curZ = a.startZ + (oz - a.startZ) * s;
        targetHeat = 0;
        tintColor = this.neutralRockColor;

        if (a.returnProgress >= 1) {
          a.state = 'orbit';
          a.spawnScale = 1;
        }
      }

      a.posX = curX;
      a.posY = curY;
      a.posZ = curZ;
      a.heat += (targetHeat - a.heat) * heatDamp;

      this.tmpPos.set(curX, curY, curZ);
      this.tmpEuler.set(a.rotX, a.rotY, a.rotZ);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      const finalScale = Math.max(0.001, a.baseScale * scaleMult);
      this.tmpScale.set(finalScale * a.scaleX, finalScale * a.scaleY, finalScale * a.scaleZ);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.asteroidMesh.setMatrixAt(i, this.tmpMat4);

      this.tmpColor.copy(this.neutralRockColor).lerp(tintColor, a.heat);
      this.asteroidColorAttr.setXYZ(i, this.tmpColor.r, this.tmpColor.g, this.tmpColor.b);
      this.asteroidHeatAttr.setX(i, a.heat);
    }

    this.asteroidMesh.instanceMatrix.needsUpdate = true;
    this.asteroidColorAttr.needsUpdate = true;
    this.asteroidHeatAttr.needsUpdate = true;
  }

  private updateInfallingParticles(dt: number): void {
    if (!this.infallPoints || this.infallList.length === 0) return;

    const posAttr = this.infallPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.infallPoints.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    const sizeAttr = this.infallPoints.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    const flashAttr = this.infallPoints.geometry.getAttribute('aFlash') as THREE.BufferAttribute;
    const alphaAttr = this.infallPoints.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;

    const targetFallers = Math.max(6, Math.round(this.infallList.length * 0.1));
    let fallingCount = 0;
    for (const p of this.infallList) {
      if (p.state === 'falling') fallingCount += 1;
    }

    const repelDamp = 1 - Math.exp(-Math.max(dt, 0.008) * 7.8);

    for (let i = 0; i < this.infallList.length; i += 1) {
      const p = this.infallList[i];
      if (!p) continue;

      let bx = 0;
      let by = 0;
      let bz = 0;
      let allowRepel = true;

      if (p.state === 'orbit') {
        p.angle += dt * p.orbitSpeed * (2.5 / Math.max(1.5, p.radius));
        p.spawnAlpha = Math.min(1, p.spawnAlpha + dt * 1.2);

        if (p.spawnAlpha > 0.85 && fallingCount < targetFallers && Math.random() < dt * 0.45) {
          p.state = 'falling';
          fallingCount += 1;
        }

        bx = Math.cos(p.angle) * p.radius;
        by = Math.sin(p.angle + p.yPhase) * p.yAmp;
        bz = Math.sin(p.angle) * p.radius;

        colAttr.setXYZ(i, 1.0, 0.8, 0.46);
        sizeAttr.setX(i, p.baseSize * (0.7 + 0.3 * p.spawnAlpha));
        flashAttr.setX(i, 0);
        alphaAttr.setX(i, p.spawnAlpha * 0.9);
      } else if (p.state === 'falling') {
        const pull = 0.82 + (4.5 - Math.min(4.5, p.radius)) * 0.52;
        p.radius -= dt * pull;
        p.angle += dt * (p.orbitSpeed * 2.1 + 1.75 / Math.max(0.85, p.radius));

        bx = Math.cos(p.angle) * p.radius;
        by = Math.sin(p.angle + p.yPhase) * p.yAmp * Math.min(1, p.radius / 2.8);
        bz = Math.sin(p.angle) * p.radius;

        const heat = 1 - Math.max(0, Math.min(1, (p.radius - 1.24) / 2.3));
        colAttr.setXYZ(i, 1.0 + heat * 0.55, 0.74 + heat * 0.64, 0.38 + heat * 0.84);
        sizeAttr.setX(i, p.baseSize * (1 + heat * 0.48));
        flashAttr.setX(i, heat * 0.32);
        alphaAttr.setX(i, 0.95);

        if (p.radius <= 1.24) {
          p.state = 'burning';
          p.burnTimer = 0;
          p.burnOrigin.set(bx + p.repelX * 0.2, by + p.repelY * 0.2, bz + p.repelZ * 0.2);
          p.repelX = 0;
          p.repelY = 0;
          p.repelZ = 0;
          this.impactFlash = Math.min(1.0, this.impactFlash + 0.34);
        }
      } else {
        allowRepel = false;
        p.burnTimer += dt;
        const flareRatio = Math.min(1, p.burnTimer / 0.36);
        const flashEnvelope = Math.sin(flareRatio * Math.PI);
        const burst = 1 + flareRatio * 0.14;
        bx = p.burnOrigin.x * burst;
        by = p.burnOrigin.y * burst;
        bz = p.burnOrigin.z * burst;

        const glow = 0.55 + 1.8 * flashEnvelope;
        colAttr.setXYZ(i, glow, glow * 0.94, glow * 0.76);
        sizeAttr.setX(i, p.baseSize * (1.1 + flashEnvelope * 2.45));
        flashAttr.setX(i, flashEnvelope * 1.3);
        alphaAttr.setX(i, Math.max(0, 1 - flareRatio * flareRatio));

        if (p.burnTimer >= 0.36) {
          p.state = 'orbit';
          p.burnTimer = 0;
          p.spawnAlpha = 0;
          p.repelX = 0;
          p.repelY = 0;
          p.repelZ = 0;
          p.radius = 4.6 + Math.random() * 1.75;
          p.angle = Math.random() * Math.PI * 2;
          p.yAmp = (Math.random() - 0.5) * 0.9;

          bx = Math.cos(p.angle) * p.radius;
          by = Math.sin(p.angle + p.yPhase) * p.yAmp;
          bz = Math.sin(p.angle) * p.radius;
          colAttr.setXYZ(i, 1.0, 0.8, 0.46);
          sizeAttr.setX(i, p.baseSize * 0.7);
          flashAttr.setX(i, 0);
          alphaAttr.setX(i, 0);
        }
      }

      if (allowRepel) {
        const [rx, ry, rz] = this.computeRayRepel(bx, by, bz, 2.35, 1.45);
        p.repelX += (rx - p.repelX) * repelDamp;
        p.repelY += (ry - p.repelY) * repelDamp;
        p.repelZ += (rz - p.repelZ) * repelDamp;
      } else {
        p.repelX *= 0.85;
        p.repelY *= 0.85;
        p.repelZ *= 0.85;
      }

      posAttr.setXYZ(i, bx + p.repelX, by + p.repelY, bz + p.repelZ);
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
    flashAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  }

  private updateSolarWind(dt: number): void {
    if (!this.solarWindPoints || this.solarWindList.length === 0) return;

    const posAttr = this.solarWindPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const alphaAttr = this.solarWindPoints.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    const sizeAttr = this.solarWindPoints.geometry.getAttribute('aSize') as THREE.BufferAttribute;

    for (let i = 0; i < this.solarWindList.length; i += 1) {
      const p = this.solarWindList[i];
      if (!p) continue;

      p.radius += dt * p.speed;
      if (p.radius >= p.maxRadius) {
        p.radius = 1.4 + Math.random() * 0.25;
      }

      const life = (p.radius - 1.4) / Math.max(0.5, p.maxRadius - 1.4);
      const fadeIn = Math.min(1, life * 4.2);
      const fadeOut = Math.pow(1 - Math.min(1, life), 1.45);

      posAttr.setXYZ(i, p.dirX * p.radius, p.dirY * p.radius, p.dirZ * p.radius);
      alphaAttr.setX(i, fadeIn * fadeOut * 0.46);
      sizeAttr.setX(i, p.baseSize * (1 + life * 0.42));
    }

    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
  }

  activate(): void {
    if (this.state === 'READY' || this.state === 'SUSPENDED') {
      this.state = 'ACTIVE';
      this.cameraState.diveX = 0;
      this.cameraState.diveY = 0;
      this.cameraState.diveZ = 0;
      this.cameraState.fovOffset = 0;
      if (this.camera.fov !== 42) {
        this.camera.fov = 42;
        this.camera.updateProjectionMatrix();
      }
      gsap.killTweensOf(this.cameraState, 'entryOffsetZ');
      if (this.motionMultiplier > 0) {
        this.cameraState.entryOffsetZ = 2.2;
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
    this.cameraState.diveX = 0;
    this.cameraState.diveY = 0;
    this.cameraState.diveZ = 0;
    this.cameraState.fovOffset = 0;
    if (this.camera.fov !== 42) {
      this.camera.fov = 42;
      this.camera.updateProjectionMatrix();
    }
    if (this.state === 'ACTIVE' || this.state === 'SUSPENDED') {
      this.state = 'READY';
    }
  }

  applyQuality(profile: QualityProfile): void {
    if (this.state === 'UNLOADED' || this.state === 'DISPOSED') return;
    this.rebuildParticles(profile);
  }

  resize(width: number, height: number, dpr: number): void {
    const safeHeight = Math.max(1, height);
    this.currentDpr = Math.max(1, dpr);
    this.camera.aspect = width / safeHeight;
    const isPortrait = this.camera.aspect < 0.92;
    this.cameraState.baseZ = isPortrait ? 11.4 : 9.2;
    this.cameraState.desktopShiftX = isPortrait ? 0 : -1.85;
    this.camera.updateProjectionMatrix();

    if (this.accretionMat) {
      (this.accretionMat.uniforms as AccretionCloudUniforms).uPixelRatio.value = this.currentDpr;
    }
    if (this.infallMat) {
      (this.infallMat.uniforms as InfallParticleUniforms).uPixelRatio.value = this.currentDpr;
    }
    if (this.solarWindMat) {
      (this.solarWindMat.uniforms as SolarWindUniforms).uPixelRatio.value = this.currentDpr;
    }
    if (this.starfieldMat) {
      (this.starfieldMat.uniforms as StarfieldUniforms).uPixelRatio.value = this.currentDpr;
    }
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;
    this.impactFlash = Math.max(0, this.impactFlash - deltaTimeSec * 2.1);

    const lerpRate = Math.min(1, deltaTimeSec * 4.5);
    this.currentAccentColor.lerp(this.targetAccentColor, lerpRate);

    if (this.starLight) {
      this.starLight.color.copy(this.currentAccentColor);
      this.starLight.intensity = 4.6 + this.impactFlash * 1.5;
    }
    if (this.nebulaMat) {
      const u = this.nebulaMat.uniforms as DeepSpaceUniforms;
      u.uTime.value = this.elapsedSec;
      u.uAccentColor.value.copy(this.currentAccentColor);
    }
    if (this.starMat) {
      const u = this.starMat.uniforms as GenesisStarUniforms;
      u.uTime.value = this.elapsedSec;
      u.uAccentColor.value.copy(this.currentAccentColor);
      u.uImpactFlash.value = this.impactFlash;
    }
    if (this.coronaMat) {
      const u = this.coronaMat.uniforms as StarCoronaUniforms;
      u.uTime.value = this.elapsedSec;
      u.uAccentColor.value.copy(this.currentAccentColor);
      u.uImpactFlash.value = this.impactFlash;
    }
    if (this.asteroidMat) {
      (this.asteroidMat.uniforms as AsteroidUniforms).uSunColor.value.copy(this.currentAccentColor);
    }
    if (this.solarWindMat) {
      (this.solarWindMat.uniforms as SolarWindUniforms).uColor.value.copy(this.currentAccentColor);
    }
    if (this.starfieldMat) {
      (this.starfieldMat.uniforms as StarfieldUniforms).uTime.value = this.elapsedSec;
    }

    for (const fMat of this.flareMaterials) {
      const u = fMat.uniforms as SolarFlareUniforms;
      u.uTime.value = this.elapsedSec;
      u.uColor.value.copy(this.currentAccentColor);
      u.uIntensity.value = 1.0 + this.impactFlash * 0.42;
    }

    if (this.starMesh) {
      this.starMesh.rotation.y += dt * 0.13;
    }
    if (this.accretionCloud) {
      this.accretionCloud.rotation.y += dt * 0.075;
    }
    if (this.starfield) {
      this.starfield.rotation.y += dt * 0.004;
    }

    const sp = this.cameraState.scrollProgress;
    const scrollCenterX = (1 - sp) * this.cameraState.desktopShiftX;
    const scrollLiftY = sp * 1.1;
    const scrollPushZ = -sp * 1.25;

    const targetX =
      scrollCenterX +
      this.cameraState.focusOffsetX +
      this.cameraState.diveX +
      this.pointerX * 0.48 * this.motionMultiplier;
    const targetY =
      0.45 +
      scrollLiftY +
      this.cameraState.focusOffsetY +
      this.cameraState.diveY +
      this.pointerY * 0.28 * this.motionMultiplier;
    const targetZ =
      this.cameraState.baseZ +
      scrollPushZ +
      this.cameraState.menuPullbackZ +
      this.cameraState.entryOffsetZ +
      this.cameraState.diveZ;

    this.camera.position.x += (targetX - this.camera.position.x) * lerpRate;
    this.camera.position.y += (targetY - this.camera.position.y) * lerpRate;
    this.camera.position.z += (targetZ - this.camera.position.z) * lerpRate;

    const targetFov = 42 + this.cameraState.fovOffset;
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, deltaTimeSec * 8);
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(
      scrollCenterX * 0.42 + this.cameraState.focusOffsetX * 0.55 + this.cameraState.diveX,
      0.1 + this.cameraState.focusOffsetY * 0.4 + this.cameraState.diveY,
      -sp * 0.8 + this.cameraState.diveZ * 0.35,
    );
    this.camera.updateMatrixWorld();

    if (this.coronaMesh) {
      this.coronaMesh.quaternion.copy(this.camera.quaternion);
    }

    const targetPointerStrength = this.pointerActive && this.motionMultiplier > 0 ? 1 : 0;
    this.pointerStrength += (targetPointerStrength - this.pointerStrength) * Math.min(1, deltaTimeSec * 6.5);

    if (this.pointerActive) {
      this.raycaster.setFromCamera(this.pointerVec, this.camera);
      const rayLerp = Math.min(1, deltaTimeSec * 14);
      this.smoothRayOrigin.lerp(this.raycaster.ray.origin, rayLerp);
      this.smoothRayDir.lerp(this.raycaster.ray.direction, rayLerp).normalize();
    }

    if (this.accretionMat) {
      const u = this.accretionMat.uniforms as AccretionCloudUniforms;
      u.uTime.value = this.elapsedSec;
      u.uRayOrigin.value.copy(this.smoothRayOrigin);
      u.uRayDir.value.copy(this.smoothRayDir);
      u.uPointerStrength.value = this.pointerStrength;
    }

    this.updateAsteroids(dt);
    this.updateInfallingParticles(dt);
    this.updateSolarWind(dt);

    for (const [dirId, inst] of this.singularities.entries()) {
      const isFocused = this.highlightedDirection === dirId;
      const isMastered = this.completedDirections.has(dirId);
      const targetMorph = isMastered ? 1 : 0;

      if (this.motionMultiplier > 0) {
        inst.morph += (targetMorph - inst.morph) * Math.min(1, deltaTimeSec * 1.85);
      } else {
        inst.morph = targetMorph;
      }

      const bhScale = Math.max(0.001, 1 - inst.morph * 1.35);
      inst.blackHoleGroup.visible = inst.morph < 0.82;
      inst.blackHoleGroup.scale.setScalar(bhScale);

      const planetScale = Math.max(0.001, (inst.morph - 0.32) / 0.68);
      inst.planetGroup.visible = inst.morph > 0.33;
      inst.planetGroup.scale.setScalar(Math.min(1, planetScale));
      inst.planetGroup.rotation.y += dt * 0.24;

      const isTransforming = inst.morph > 0.04 && inst.morph < 0.96;
      inst.morphPulseMesh.visible = isTransforming;
      if (isTransforming) {
        inst.morphPulseMesh.quaternion.copy(this.camera.quaternion);
        (inst.morphPulseMat.uniforms as MorphPulseUniforms).uProgress.value = inst.morph;
      }

      if (inst.planetGroup.visible) {
        (inst.planetMat.uniforms as PlanetUniforms).uTime.value = this.elapsedSec;
        const atmoU = inst.planetAtmoMat.uniforms as PlanetAtmosphereUniforms;
        const ringU = inst.planetRingMat.uniforms as PlanetRingUniforms;
        ringU.uTime.value = this.elapsedSec;
        const targetPlanetGlow = isFocused ? 1.35 : 0.95;
        atmoU.uIntensity.value += (targetPlanetGlow - atmoU.uIntensity.value) * lerpRate;
        ringU.uIntensity.value += (targetPlanetGlow - ringU.uIntensity.value) * lerpRate;
      }

      if (inst.blackHoleGroup.visible) {
        const dUniforms = inst.diskMat.uniforms as AccretionDiskUniforms;
        const eUniforms = inst.einsteinMat.uniforms as AccretionDiskUniforms;
        const pUniforms = inst.photonMat.uniforms as PhotonRingUniforms;

        const spinTime = this.elapsedSec * (isFocused ? 2.15 : 1.0);
        dUniforms.uTime.value = spinTime;
        eUniforms.uTime.value = spinTime * 0.85;

        this.tmpQuat.setFromAxisAngle(this.zAxis, inst.meta.tiltZ);
        inst.einsteinRing.quaternion.copy(this.camera.quaternion).multiply(this.tmpQuat);

        const targetInt = isFocused ? 1.52 : 0.92;
        dUniforms.uIntensity.value += (targetInt - dUniforms.uIntensity.value) * lerpRate;
        eUniforms.uIntensity.value += (targetInt * 0.62 - eUniforms.uIntensity.value) * lerpRate;
        pUniforms.uIntensity.value += (targetInt * 0.95 - pUniforms.uIntensity.value) * lerpRate;
      }

      const targetRootScale = isFocused ? 1.24 : 0.96;
      const curScale = inst.root.scale.x;
      inst.root.scale.setScalar(curScale + (targetRootScale - curScale) * lerpRate);
    }
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    if (this.asteroidMesh) {
      this.asteroidMesh.dispose();
    }
    this.threeScene.remove(this.rootGroup);
    this.starGroup.clear();
    this.rootGroup.clear();
    this.registry.releaseOwner(`scene:${this.id}`);
    this.nebulaMat = null;
    this.starMat = null;
    this.coronaMat = null;
    this.coronaMesh = null;
    this.flareMaterials = [];
    this.starLight = null;
    this.starMesh = null;
    this.accretionCloud = null;
    this.accretionMat = null;
    this.asteroidMesh = null;
    this.asteroidMat = null;
    this.asteroidColorAttr = null;
    this.asteroidHeatAttr = null;
    this.asteroidList = [];
    this.infallPoints = null;
    this.infallMat = null;
    this.infallList = [];
    this.solarWindPoints = null;
    this.solarWindMat = null;
    this.solarWindList = [];
    this.starfield = null;
    this.starfieldMat = null;
    this.singularities.clear();
    this.state = 'DISPOSED';
  }
}
