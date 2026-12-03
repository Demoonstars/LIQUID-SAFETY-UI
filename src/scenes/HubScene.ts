import gsap from 'gsap';
import * as THREE from 'three';
import type {
  QualityProfile,
  SceneContract,
  SceneId,
  SceneLifecycleState,
} from '@/core/contracts/engine';
import type { DirectionId } from '@/core/contracts/learning';
import { createSoftParticleTexture } from '@/engine/ProceduralTextures';
import type { ResourceRegistry } from '@/engine/ResourceRegistry';
import {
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
  type AccretionDiskUniforms,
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

interface SolarWindParticle {
  dirX: number;
  dirY: number;
  dirZ: number;
  radius: number;
  speed: number;
  maxRadius: number;
  baseSize: number;
}

interface DebrisParticle {
  angle: number;
  radius: number;
  speed: number;
  yOffset: number;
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
  readonly debrisPoints: THREE.Points;
  readonly debrisList: DebrisParticle[];
  readonly curve: THREE.QuadraticBezierCurve3;
  morph: number;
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
  private accBasePos: Float32Array | null = null;
  private accOffsetPos: Float32Array | null = null;
  private infallPoints: THREE.Points | null = null;
  private infallMat: THREE.ShaderMaterial | null = null;
  private infallList: InfallParticle[] = [];
  private solarWindPoints: THREE.Points | null = null;
  private solarWindMat: THREE.ShaderMaterial | null = null;
  private solarWindList: SolarWindParticle[] = [];
  private starfield: THREE.Points | null = null;
  private starfieldMat: THREE.ShaderMaterial | null = null;
  private cometStream: THREE.Points | null = null;
  private cometStreamMat: THREE.PointsMaterial | null = null;

  private readonly singularities = new Map<DirectionId, SingularityInstance>();
  private completedDirections = new Set<DirectionId>();

  private readonly targetAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private readonly currentAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private readonly hotDebrisColor = new THREE.Color(0xfff7e8);
  private readonly tmpColor = new THREE.Color();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpCamDir = new THREE.Vector3();
  private readonly originVec = new THREE.Vector3(0, 0, 0);
  private readonly cursorWorldPos = new THREE.Vector3();
  private readonly cursorAccLocal = new THREE.Vector3();
  private readonly cursorPlane = new THREE.Plane();
  private readonly pointerVec = new THREE.Vector2();
  private readonly raycaster = new THREE.Raycaster();
  private readonly tmpInvMat = new THREE.Matrix4();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly zAxis = new THREE.Vector3(0, 0, 1);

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
      () => new THREE.SphereGeometry(0.46, 28, 28),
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
      () => new THREE.SphereGeometry(0.56, 28, 28),
      (g) => g.dispose(),
    );
    const diskGeo = this.registry.acquire(
      'genesis:bhDiskGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(3.35, 3.35),
      (g) => g.dispose(),
    );
    const einsteinGeo = this.registry.acquire(
      'genesis:bhEinsteinGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(1.94, 1.94),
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
    const particleTex = this.registry.acquire(
      'shared:softParticleTex',
      owner,
      'texture',
      64 * 64 * 4,
      () => createSoftParticleTexture(64),
      (t) => t.dispose(),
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

      const debrisCount = 52;
      const debrisList: DebrisParticle[] = [];
      const debrisPos = new Float32Array(debrisCount * 3);
      const debrisCol = new Float32Array(debrisCount * 3);
      for (let d = 0; d < debrisCount; d += 1) {
        const radius = 0.56 + Math.random() * 1.72;
        const angle = Math.random() * Math.PI * 2;
        const yOffset = (Math.random() - 0.5) * 0.4;
        debrisList.push({
          angle,
          radius,
          speed: 0.78 + Math.random() * 1.28,
          yOffset,
        });
        debrisPos[d * 3] = Math.cos(angle) * radius;
        debrisPos[d * 3 + 1] = yOffset;
        debrisPos[d * 3 + 2] = Math.sin(angle) * radius;

        debrisCol[d * 3] = baseColor.r;
        debrisCol[d * 3 + 1] = baseColor.g;
        debrisCol[d * 3 + 2] = baseColor.b;
      }

      const debrisGeo = this.registry.acquire(
        `genesis:bhDebrisGeo:${idx}`,
        owner,
        'geometry',
        debrisCount * 24,
        () => {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(debrisPos, 3));
          g.setAttribute('color', new THREE.BufferAttribute(debrisCol, 3));
          return g;
        },
        (g) => g.dispose(),
      );
      const debrisMat = this.registry.acquire(
        `genesis:bhDebrisMat:${idx}`,
        owner,
        'material',
        512,
        () =>
          new THREE.PointsMaterial({
            map: particleTex,
            size: 0.16,
            vertexColors: true,
            transparent: true,
            opacity: 0.92,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        (m) => m.dispose(),
      );
      const debrisPoints = new THREE.Points(debrisGeo, debrisMat);
      debrisPoints.rotation.set(meta.tiltX - Math.PI / 2, 0, meta.tiltZ);

      blackHoleGroup.add(horizon, photonShell, diskMesh, einsteinRing, debrisPoints);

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

      const start = new THREE.Vector3(0, 0, 0);
      const end = new THREE.Vector3(meta.pos[0], meta.pos[1], meta.pos[2]);
      const mid = new THREE.Vector3(
        meta.pos[0] * 0.5,
        meta.pos[1] * 0.5 + 0.85,
        meta.pos[2] * 0.45 + 0.65,
      );
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);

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
        debrisPoints,
        debrisList,
        curve,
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
      this.accBasePos = null;
      this.accOffsetPos = null;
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
    if (this.cometStream) {
      this.rootGroup.remove(this.cometStream);
      this.registry.release('genesis:cometGeo', owner);
      this.registry.release('genesis:cometMat', owner);
      this.cometStream = null;
      this.cometStreamMat = null;
    }

    const density = Math.max(0.25, profile.effects.particleDensity);
    const particleTex = this.registry.acquire(
      'shared:softParticleTex',
      owner,
      'texture',
      64 * 64 * 4,
      () => createSoftParticleTexture(64),
      (t) => t.dispose(),
    );

    const accCount = Math.round(920 * density);
    const accPositions = new Float32Array(accCount * 3);
    const accBase = new Float32Array(accCount * 3);
    const accOffsets = new Float32Array(accCount * 3);
    const accColors = new Float32Array(accCount * 3);

    const hot = new THREE.Color(0xfff1cc);
    const mid = new THREE.Color(0xf0a642);
    const cool = new THREE.Color(0x5b8bd6);
    const tmp = new THREE.Color();

    for (let i = 0; i < accCount; i += 1) {
      const i3 = i * 3;
      const t = Math.pow(Math.random(), 1.3);
      const radius = 1.82 + t * 4.4;
      const arm = i % 3;
      const spinAngle = radius * 1.35 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 1.15;
      const spreadY = (Math.random() - 0.5) * (0.28 + t * 0.72);

      const x = Math.cos(spinAngle) * radius;
      const y = spreadY;
      const z = Math.sin(spinAngle) * radius;

      accPositions[i3] = x;
      accPositions[i3 + 1] = y;
      accPositions[i3 + 2] = z;
      accBase[i3] = x;
      accBase[i3 + 1] = y;
      accBase[i3 + 2] = z;

      if (t < 0.35) {
        tmp.copy(hot).lerp(mid, t / 0.35);
      } else {
        tmp.copy(mid).lerp(cool, (t - 0.35) / 0.65);
      }
      accColors[i3] = tmp.r;
      accColors[i3 + 1] = tmp.g;
      accColors[i3 + 2] = tmp.b;
    }

    this.accBasePos = accBase;
    this.accOffsetPos = accOffsets;

    const accGeo = this.registry.acquire(
      'genesis:accretionGeo',
      owner,
      'geometry',
      accCount * 24,
      () => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(accPositions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(accColors, 3));
        return geo;
      },
      (g) => g.dispose(),
    );
    const accMat = this.registry.acquire(
      'genesis:accretionMat',
      owner,
      'material',
      512,
      () =>
        new THREE.PointsMaterial({
          map: particleTex,
          size: 0.125,
          vertexColors: true,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      (m) => m.dispose(),
    );
    this.accretionCloud = new THREE.Points(accGeo, accMat);
    this.accretionCloud.rotation.set(0.32, 0, -0.18);
    this.starGroup.add(this.accretionCloud);

    const infallCount = Math.max(52, Math.round(185 * density));
    const initialFallers = Math.max(6, Math.round(infallCount * 0.08));
    const infallPos = new Float32Array(infallCount * 3);
    const infallCol = new Float32Array(infallCount * 3);
    const infallSize = new Float32Array(infallCount);
    const infallFlash = new Float32Array(infallCount);
    const infallAlpha = new Float32Array(infallCount);
    this.infallList = [];

    for (let i = 0; i < infallCount; i += 1) {
      const radius = 1.98 + Math.random() * 4.15;
      const angle = Math.random() * Math.PI * 2;
      const baseSize = 0.2 + Math.random() * 0.2;
      const isInitialFaller = i < initialFallers;
      const item: InfallParticle = {
        angle,
        radius,
        orbitSpeed: 0.32 + Math.random() * 0.58,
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
      infallAlpha[i] = 0.92;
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

    const windCount = Math.max(24, Math.round(92 * density));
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

    const bgCount = Math.max(260, Math.round(940 * density));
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

    const cometCount = 52;
    const cometGeo = this.registry.acquire(
      'genesis:cometGeo',
      owner,
      'geometry',
      cometCount * 12,
      () => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cometCount * 3), 3));
        return geo;
      },
      (g) => g.dispose(),
    );
    this.cometStreamMat = this.registry.acquire(
      'genesis:cometMat',
      owner,
      'material',
      512,
      () =>
        new THREE.PointsMaterial({
          map: particleTex,
          color: DIRECTION_COLORS.neutral,
          size: 0.24,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      (m) => m.dispose(),
    );
    this.cometStream = new THREE.Points(cometGeo, this.cometStreamMat);
    this.rootGroup.add(this.cometStream);
  }

  private updateAccretionRepulsion(dt: number, hasCursorHit: boolean): void {
    if (!this.accretionCloud || !this.accBasePos || !this.accOffsetPos) return;

    const posAttr = this.accretionCloud.geometry.getAttribute('position') as THREE.BufferAttribute;
    const count = posAttr.count;
    const damp = 1 - Math.exp(-Math.max(dt, 0.008) * 6.5);

    if (hasCursorHit) {
      this.accretionCloud.updateMatrixWorld();
      this.tmpInvMat.copy(this.accretionCloud.matrixWorld).invert();
      this.cursorAccLocal.copy(this.cursorWorldPos).applyMatrix4(this.tmpInvMat);
    }

    const cx = this.cursorAccLocal.x;
    const cy = this.cursorAccLocal.y;
    const cz = this.cursorAccLocal.z;
    const radius = 1.95;
    const radiusSq = radius * radius;
    let moved = false;

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const bx = this.accBasePos[i3] ?? 0;
      const by = this.accBasePos[i3 + 1] ?? 0;
      const bz = this.accBasePos[i3 + 2] ?? 0;

      let tx = 0;
      let ty = 0;
      let tz = 0;

      if (hasCursorHit) {
        const dx = bx - cx;
        const dy = by - cy;
        const dz = bz - cz;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < radiusSq) {
          const dist = Math.max(0.12, Math.sqrt(distSq));
          const falloff = 1 - dist / radius;
          const push = falloff * falloff * 0.92;
          const inv = 1 / dist;
          tx = (dx * inv - dz * inv * 0.35) * push;
          ty = dy * inv * push * 0.85;
          tz = (dz * inv + dx * inv * 0.35) * push;
        }
      }

      const ox = (this.accOffsetPos[i3] ?? 0) + (tx - (this.accOffsetPos[i3] ?? 0)) * damp;
      const oy = (this.accOffsetPos[i3 + 1] ?? 0) + (ty - (this.accOffsetPos[i3 + 1] ?? 0)) * damp;
      const oz = (this.accOffsetPos[i3 + 2] ?? 0) + (tz - (this.accOffsetPos[i3 + 2] ?? 0)) * damp;

      if (Math.abs(ox) > 0.001 || Math.abs(oy) > 0.001 || Math.abs(oz) > 0.001) {
        moved = true;
      }

      this.accOffsetPos[i3] = ox;
      this.accOffsetPos[i3 + 1] = oy;
      this.accOffsetPos[i3 + 2] = oz;

      posAttr.setXYZ(i, bx + ox, by + oy, bz + oz);
    }

    if (moved || hasCursorHit) {
      posAttr.needsUpdate = true;
    }
  }

  private updateInfallingParticles(dt: number, hasCursorHit: boolean): void {
    if (!this.infallPoints || this.infallList.length === 0) return;

    const posAttr = this.infallPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.infallPoints.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    const sizeAttr = this.infallPoints.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    const flashAttr = this.infallPoints.geometry.getAttribute('aFlash') as THREE.BufferAttribute;
    const alphaAttr = this.infallPoints.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;

    const targetFallers = Math.max(6, Math.round(this.infallList.length * 0.08));
    let fallingCount = 0;
    for (const p of this.infallList) {
      if (p.state === 'falling') fallingCount += 1;
    }

    const cx = this.cursorWorldPos.x;
    const cy = this.cursorWorldPos.y;
    const cz = this.cursorWorldPos.z;
    const repelRadius = 2.3;
    const repelRadiusSq = repelRadius * repelRadius;
    const repelDamp = 1 - Math.exp(-Math.max(dt, 0.008) * 7.2);

    for (let i = 0; i < this.infallList.length; i += 1) {
      const p = this.infallList[i];
      if (!p) continue;

      let bx = 0;
      let by = 0;
      let bz = 0;
      let allowRepel = true;

      if (p.state === 'orbit') {
        p.angle += dt * p.orbitSpeed * (2.5 / Math.max(1.5, p.radius));
        p.spawnAlpha = Math.min(1, p.spawnAlpha + dt * 1.15);

        if (p.spawnAlpha > 0.85 && fallingCount < targetFallers && Math.random() < dt * 0.42) {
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

      let targetRx = 0;
      let targetRy = 0;
      let targetRz = 0;

      if (allowRepel && hasCursorHit) {
        const dx = bx - cx;
        const dy = by - cy;
        const dz = bz - cz;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < repelRadiusSq) {
          const dist = Math.max(0.1, Math.sqrt(distSq));
          const falloff = 1 - dist / repelRadius;
          const strength = falloff * falloff * 1.35;
          const inv = 1 / dist;
          targetRx = (dx * inv - dy * inv * 0.42) * strength;
          targetRy = (dy * inv + dx * inv * 0.42) * strength;
          targetRz = dz * inv * strength * 0.75;
        }
      }

      p.repelX += (targetRx - p.repelX) * repelDamp;
      p.repelY += (targetRy - p.repelY) * repelDamp;
      p.repelZ += (targetRz - p.repelZ) * repelDamp;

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
      alphaAttr.setX(i, fadeIn * fadeOut * 0.48);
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
    if (this.solarWindMat) {
      const u = this.solarWindMat.uniforms as SolarWindUniforms;
      u.uColor.value.copy(this.currentAccentColor);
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

    this.camera.getWorldDirection(this.tmpCamDir);
    this.cursorPlane.setFromNormalAndCoplanarPoint(this.tmpCamDir, this.originVec);
    this.raycaster.setFromCamera(this.pointerVec, this.camera);
    const hasCursorHit =
      this.pointerActive &&
      this.motionMultiplier > 0 &&
      this.raycaster.ray.intersectPlane(this.cursorPlane, this.cursorWorldPos) !== null;

    this.updateAccretionRepulsion(dt, hasCursorHit);
    this.updateInfallingParticles(dt, hasCursorHit);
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

        const spinTime = this.elapsedSec * (isFocused ? 1.9 : 1.0);
        dUniforms.uTime.value = spinTime;
        eUniforms.uTime.value = spinTime * 0.85;

        this.tmpQuat.setFromAxisAngle(this.zAxis, inst.meta.tiltZ);
        inst.einsteinRing.quaternion.copy(this.camera.quaternion).multiply(this.tmpQuat);

        const targetInt = isFocused ? 1.65 : 0.92;
        dUniforms.uIntensity.value += (targetInt - dUniforms.uIntensity.value) * lerpRate;
        eUniforms.uIntensity.value += (targetInt * 0.72 - eUniforms.uIntensity.value) * lerpRate;
        pUniforms.uIntensity.value += (targetInt - pUniforms.uIntensity.value) * lerpRate;

        const dPos = inst.debrisPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        const dCol = inst.debrisPoints.geometry.getAttribute('color') as THREE.BufferAttribute;
        for (let d = 0; d < inst.debrisList.length; d += 1) {
          const item = inst.debrisList[d];
          if (!item) continue;
          const pullRate = isFocused ? 0.78 : 0.4;
          item.radius -= dt * pullRate * (1.22 / Math.max(0.45, item.radius));
          item.angle += dt * item.speed * (1.58 / Math.max(0.45, item.radius));
          if (item.radius <= 0.47) {
            item.radius = 1.72 + Math.random() * 0.62;
            item.angle = Math.random() * Math.PI * 2;
          }
          dPos.setXYZ(
            d,
            Math.cos(item.angle) * item.radius,
            item.yOffset * Math.min(1, item.radius / 1.4),
            Math.sin(item.angle) * item.radius,
          );
          const heat = 1 - Math.max(0, Math.min(1, (item.radius - 0.48) / 1.35));
          this.tmpColor.copy(inst.baseColor).lerp(this.hotDebrisColor, heat * 0.72);
          dCol.setXYZ(d, this.tmpColor.r, this.tmpColor.g, this.tmpColor.b);
        }
        dPos.needsUpdate = true;
        dCol.needsUpdate = true;
      }

      const targetRootScale = isFocused ? 1.24 : 0.96;
      const curScale = inst.root.scale.x;
      inst.root.scale.setScalar(curScale + (targetRootScale - curScale) * lerpRate);
    }

    if (this.cometStream && this.cometStreamMat) {
      const activeSingularity = this.highlightedDirection
        ? this.singularities.get(this.highlightedDirection) ?? null
        : null;

      const targetOpacity = activeSingularity ? 0.92 : 0;
      this.cometStreamMat.opacity += (targetOpacity - this.cometStreamMat.opacity) * lerpRate;

      if (activeSingularity && this.cometStreamMat.opacity > 0.02) {
        this.cometStreamMat.color.setHex(activeSingularity.meta.color);
        const posAttr = this.cometStream.geometry.getAttribute('position') as THREE.BufferAttribute;
        const count = posAttr.count;

        for (let i = 0; i < count; i += 1) {
          const t = (this.elapsedSec * 0.68 + i / count) % 1;
          activeSingularity.curve.getPoint(t, this.tmpVec);
          const swirl = Math.sin(t * 14.0 + i) * 0.06 * (1 - t);
          posAttr.setXYZ(i, this.tmpVec.x + swirl, this.tmpVec.y + swirl * 0.6, this.tmpVec.z);
        }
        posAttr.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    this.threeScene.remove(this.rootGroup);
    this.registry.releaseOwner(`scene:${this.id}`);
    this.nebulaMat = null;
    this.starMat = null;
    this.coronaMat = null;
    this.coronaMesh = null;
    this.flareMaterials = [];
    this.starLight = null;
    this.starMesh = null;
    this.accretionCloud = null;
    this.accBasePos = null;
    this.accOffsetPos = null;
    this.infallPoints = null;
    this.infallMat = null;
    this.infallList = [];
    this.solarWindPoints = null;
    this.solarWindMat = null;
    this.solarWindList = [];
    this.starfield = null;
    this.starfieldMat = null;
    this.cometStream = null;
    this.cometStreamMat = null;
    this.singularities.clear();
    this.state = 'DISPOSED';
  }
}
