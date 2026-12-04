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
  createChromosphereShellMaterial,
  createDeepSpaceNebulaMaterial,
  createGenesisStarMaterial,
  createInfallParticleMaterial,
  createMorphPulseMaterial,
  createNebulaSkyTexture,
  createPhotonRingMaterial,
  createProceduralNoiseTexture,
  createProtostarCocoonMaterial,
  createProtostarCoreMaterial,
  createProtostarHaloMaterial,
  createProtostarJetMaterial,
  createShootingStarMaterial,
  createSolarFlareMaterial,
  createSolarWindMaterial,
  createStarCoronaMaterial,
  createStarfieldMaterial,
  type AccretionCloudUniforms,
  type AccretionDiskUniforms,
  type AsteroidUniforms,
  type ChromosphereShellUniforms,
  type DeepSpaceUniforms,
  type GenesisStarUniforms,
  type InfallParticleUniforms,
  type MorphPulseUniforms,
  type PhotonRingUniforms,
  type ProtostarCocoonUniforms,
  type ProtostarCoreUniforms,
  type ProtostarHaloUniforms,
  type ProtostarJetUniforms,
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
  'industrial-safety': 0xe05a9e,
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
    pos: [-4.45, 1.65, -2.9],
    tiltX: 1.2,
    tiltZ: 0.28,
    color: DIRECTION_COLORS['occupational-safety'],
  },
  {
    directionId: 'fire-safety',
    pos: [-3.55, -1.75, -3.5],
    tiltX: 1.26,
    tiltZ: -0.24,
    color: DIRECTION_COLORS['fire-safety'],
  },
  {
    directionId: 'electrical-safety',
    pos: [0.25, 2.95, -4.1],
    tiltX: 1.15,
    tiltZ: 0.14,
    color: DIRECTION_COLORS['electrical-safety'],
  },
  {
    directionId: 'first-aid',
    pos: [3.65, -1.65, -3.3],
    tiltX: 1.22,
    tiltZ: 0.3,
    color: DIRECTION_COLORS['first-aid'],
  },
  {
    directionId: 'civil-defense',
    pos: [4.75, 1.55, -2.7],
    tiltX: 1.16,
    tiltZ: -0.26,
    color: DIRECTION_COLORS['civil-defense'],
  },
  {
    directionId: 'industrial-safety',
    pos: [0.35, -3.05, -3.9],
    tiltX: 1.19,
    tiltZ: -0.18,
    color: DIRECTION_COLORS['industrial-safety'],
  },
];

const STAR_SPECTRAL_PALETTE: readonly number[] = [
  0x9ec5ff,
  0xc8e0ff,
  0xffffff,
  0xfff5e4,
  0xffe4b8,
  0xffcb8c,
  0xb6e8ff,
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
  normMass: number;
  mass: number;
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
  repelVx: number;
  repelVy: number;
  repelVz: number;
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

interface ShootingStarItem {
  startX: number;
  startY: number;
  startZ: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  speed: number;
  tailLength: number;
  age: number;
  duration: number;
  cooldown: number;
}

interface SingularityInstance {
  readonly meta: SingularityMeta;
  readonly baseColor: THREE.Color;
  readonly root: THREE.Group;
  readonly blackHoleGroup: THREE.Group;
  readonly protostarGroup: THREE.Group;
  readonly protostarCoreMesh: THREE.Mesh;
  readonly protostarHaloMesh: THREE.Mesh;
  readonly protostarCocoonMesh: THREE.Mesh;
  readonly einsteinRing: THREE.Mesh;
  readonly morphPulseMesh: THREE.Mesh;
  readonly diskMat: THREE.ShaderMaterial;
  readonly einsteinMat: THREE.ShaderMaterial;
  readonly photonMat: THREE.ShaderMaterial;
  readonly protostarCoreMat: THREE.ShaderMaterial;
  readonly protostarHaloMat: THREE.ShaderMaterial;
  readonly protostarCocoonMat: THREE.ShaderMaterial;
  readonly protostarJetMat: THREE.ShaderMaterial;
  readonly morphPulseMat: THREE.ShaderMaterial;
  morph: number;
}

function createSculptedRockGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.066, 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  const chipPlanes = [
    { x: 0.72, y: 0.48, z: 0.5, d: 0.78 },
    { x: -0.68, y: -0.35, z: 0.64, d: 0.8 },
    { x: 0.2, y: -0.85, z: -0.48, d: 0.76 },
    { x: -0.52, y: 0.65, z: -0.55, d: 0.82 },
    { x: 0.62, y: -0.54, z: -0.56, d: 0.84 },
  ];

  const basins = [
    { x: 0.58, y: 0.54, z: 0.61, r: 0.56, d: 0.12 },
    { x: -0.74, y: 0.16, z: 0.65, r: 0.5, d: 0.1 },
    { x: 0.14, y: -0.78, z: -0.61, r: 0.52, d: 0.11 },
  ];

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.max(0.0001, Math.hypot(x, y, z));
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;

    let r =
      0.92 +
      0.11 * Math.sin(nx * 2.4 + ny * 1.9) +
      0.09 * Math.cos(ny * 2.8 - nz * 2.2) +
      0.07 * Math.sin(nz * 3.1 + nx * 1.7);

    for (const p of chipPlanes) {
      const proj = nx * p.x + ny * p.y + nz * p.z;
      if (proj > 0.35) {
        const flatten = (proj - 0.35) * (proj - 0.35);
        r -= flatten * (1 - p.d) * 0.9;
      }
    }

    for (const b of basins) {
      const dist = Math.hypot(nx - b.x, ny - b.y, nz - b.z);
      if (dist < b.r) {
        const t = dist / b.r;
        const smooth = (1 - t * t) * (1 - t * t);
        r -= smooth * b.d;
      }
    }

    r = Math.max(0.62, Math.min(1.12, r));
    pos.setXYZ(i, x * r, y * r * 0.84, z * r * 1.04);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBipolarJetGeometry(): THREE.BufferGeometry {
  const hw = 0.72;
  const hh = 1.9;

  const positions = new Float32Array([
    -hw, -hh, 0,
     hw, -hh, 0,
     hw,  hh, 0,
    -hw,  hh, 0,
    0, -hh, -hw,
    0, -hh,  hw,
    0,  hh,  hw,
    0,  hh, -hw,
  ]);

  const normals = new Float32Array([
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
    1, 0, 0,
    1, 0, 0,
    1, 0, 0,
    1, 0, 0,
  ]);

  const uvs = new Float32Array([
    0, 0,
    1, 0,
    1, 1,
    0, 1,
    0, 0,
    1, 0,
    1, 1,
    0, 1,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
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
  private readonly singularitiesGroup = new THREE.Group();

  private noiseTex: THREE.DataTexture | null = null;
  private nebulaMat: THREE.ShaderMaterial | null = null;
  private starMat: THREE.ShaderMaterial | null = null;
  private chromoMat: THREE.ShaderMaterial | null = null;
  private chromoMesh: THREE.Mesh | null = null;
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
  private shootingStars: THREE.LineSegments | null = null;
  private shootingStarMat: THREE.ShaderMaterial | null = null;
  private shootingStarList: ShootingStarItem[] = [];

  private readonly singularities = new Map<DirectionId, SingularityInstance>();
  private completedDirections = new Set<DirectionId>();

  private readonly targetAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private readonly currentAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private readonly neutralRockColor = new THREE.Color(0x4b443e);
  private readonly tmpColor = new THREE.Color();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly zAxis = new THREE.Vector3(0, 0, 1);
  private readonly repelOut = { x: 0, y: 0, z: 0 };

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
  private layoutScaleX = 1;
  private asteroidsHeatedDirty = true;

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
    const targetX = target ? target.root.position.x * 0.28 : 0;
    const targetY = target ? target.root.position.y * 0.25 : 0;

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
        diveX: inst.root.position.x * 0.84,
        diveY: inst.root.position.y * 0.84,
        diveZ: inst.root.position.z - 5.2,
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
    if (this.chromoMat) {
      (this.chromoMat.uniforms as ChromosphereShellUniforms).uMotion.value = allowed ? 1.0 : 0.0;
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
    this.singularitiesGroup.clear();

    const owner = `scene:${this.id}`;

    const noiseTex = this.registry.acquire(
      'genesis:noiseLutTex',
      owner,
      'texture',
      65536,
      () => createProceduralNoiseTexture(),
      (t) => t.dispose(),
    );
    this.noiseTex = noiseTex;

    const skyTex = this.registry.acquire(
      'genesis:nebulaSkyTex',
      owner,
      'texture',
      131072,
      () => createNebulaSkyTexture(),
      (t) => t.dispose(),
    );

    const skyGeo = this.registry.acquire(
      'genesis:skyGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.SphereGeometry(74, 22, 16),
      (g) => g.dispose(),
    );
    this.nebulaMat = this.registry.acquire(
      'genesis:nebulaMat',
      owner,
      'material',
      1024,
      () => createDeepSpaceNebulaMaterial(DIRECTION_COLORS.neutral, skyTex),
      (m) => m.dispose(),
    );
    this.rootGroup.add(new THREE.Mesh(skyGeo, this.nebulaMat));

    this.starLight = new THREE.PointLight(DIRECTION_COLORS.neutral, 4.6, 44, 1.25);
    this.rootGroup.add(this.starLight);

    const starDetail = profile.tier === 'LITE' ? 3 : 4;
    const starGeo = this.registry.acquire(
      'genesis:starGeo',
      owner,
      'geometry',
      36864,
      () => new THREE.IcosahedronGeometry(1.22, starDetail),
      (g) => g.dispose(),
    );
    this.starMat = this.registry.acquire(
      'genesis:starMat',
      owner,
      'material',
      2048,
      () => createGenesisStarMaterial(DIRECTION_COLORS.neutral, noiseTex),
      (m) => m.dispose(),
    );
    this.starMesh = new THREE.Mesh(starGeo, this.starMat);

    const chromoGeo = this.registry.acquire(
      'genesis:chromoShellGeo',
      owner,
      'geometry',
      24576,
      () => new THREE.IcosahedronGeometry(1.29, starDetail),
      (g) => g.dispose(),
    );
    this.chromoMat = this.registry.acquire(
      'genesis:chromoShellMat',
      owner,
      'material',
      1024,
      () => createChromosphereShellMaterial(DIRECTION_COLORS.neutral, noiseTex),
      (m) => m.dispose(),
    );
    this.chromoMesh = new THREE.Mesh(chromoGeo, this.chromoMat);
    this.chromoMesh.renderOrder = 1;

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
      () => createStarCoronaMaterial(DIRECTION_COLORS.neutral, noiseTex),
      (m) => m.dispose(),
    );
    this.coronaMesh = new THREE.Mesh(coronaGeo, this.coronaMat);
    this.coronaMesh.renderOrder = 0;

    this.starGroup.add(this.starMesh, this.chromoMesh, this.coronaMesh);
    this.buildSolarFlares(owner, noiseTex);
    this.rootGroup.add(this.starGroup);

    this.buildSingularities(owner, noiseTex);
    this.rootGroup.add(this.singularitiesGroup);
    this.rebuildParticles(profile);

    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  private buildSolarFlares(owner: string, noiseTex: THREE.DataTexture): void {
    this.flareMaterials = [];
    const flareCount = 10;

    for (let i = 0; i < flareCount; i += 1) {
      const theta = (i / flareCount) * Math.PI * 2 + 0.28;
      const lat = (((i * 3) % 5) - 2) * 0.26;
      const span = 0.26 + (i % 3) * 0.11;
      const rSurf = 1.13;
      const rApex = 1.44 + (i % 4) * 0.15;

      const cosLat = Math.cos(lat);
      const yBase = Math.sin(lat) * rSurf;
      const p0 = new THREE.Vector3(
        Math.cos(theta - span * 0.5) * rSurf * cosLat,
        yBase + 0.06,
        Math.sin(theta - span * 0.5) * rSurf * cosLat,
      );
      const p3 = new THREE.Vector3(
        Math.cos(theta + span * 0.5) * rSurf * cosLat,
        yBase - 0.08,
        Math.sin(theta + span * 0.5) * rSurf * cosLat,
      );
      const p1 = p0
        .clone()
        .normalize()
        .multiplyScalar(rApex)
        .add(new THREE.Vector3(0, 0.2, 0));
      const p2 = p3
        .clone()
        .normalize()
        .multiplyScalar(rApex)
        .add(new THREE.Vector3(0, -0.15, 0));

      const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
      const tubeGeo = this.registry.acquire(
        `genesis:flareGeo:${i}`,
        owner,
        'geometry',
        2560,
        () => new THREE.TubeGeometry(curve, 18, 0.036 + (i % 3) * 0.011, 7, false),
        (g) => g.dispose(),
      );
      const flareSpeed = 0.36 + (i % 5) * 0.085;
      const flareMat = this.registry.acquire(
        `genesis:flareMat:${i}`,
        owner,
        'material',
        512,
        () => createSolarFlareMaterial(DIRECTION_COLORS.neutral, i * 1.37, flareSpeed, noiseTex),
        (m) => m.dispose(),
      );
      this.flareMaterials.push(flareMat);
      const flareMesh = new THREE.Mesh(tubeGeo, flareMat);
      flareMesh.renderOrder = 2;
      this.starGroup.add(flareMesh);
    }
  }

  private buildSingularities(owner: string, noiseTex: THREE.DataTexture): void {
    this.singularities.clear();

    const horizonGeo = this.registry.acquire(
      'genesis:bhHorizonGeo',
      owner,
      'geometry',
      6144,
      () => new THREE.SphereGeometry(0.45, 26, 26),
      (g) => g.dispose(),
    );
    const horizonMat = this.registry.acquire(
      'genesis:bhHorizonMat',
      owner,
      'material',
      256,
      () =>
        new THREE.MeshBasicMaterial({
          color: 0x000000,
          depthWrite: true,
          depthTest: true,
        }),
      (m) => m.dispose(),
    );
    const photonGeo = this.registry.acquire(
      'genesis:bhPhotonGeo',
      owner,
      'geometry',
      6144,
      () => new THREE.SphereGeometry(0.485, 26, 26),
      (g) => g.dispose(),
    );
    const diskGeo = this.registry.acquire(
      'genesis:bhDiskGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(3.65, 3.65),
      (g) => g.dispose(),
    );
    const einsteinGeo = this.registry.acquire(
      'genesis:bhEinsteinGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(2.22, 2.22),
      (g) => g.dispose(),
    );
    const morphPulseGeo = this.registry.acquire(
      'genesis:morphPulseGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(3.6, 3.6),
      (g) => g.dispose(),
    );
    const protostarCoreGeo = this.registry.acquire(
      'genesis:protostarCoreGeo',
      owner,
      'geometry',
      10240,
      () => new THREE.SphereGeometry(0.46, 26, 26),
      (g) => g.dispose(),
    );
    const protostarHaloGeo = this.registry.acquire(
      'genesis:protostarHaloGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(5.4, 5.4),
      (g) => g.dispose(),
    );
    const protostarCocoonGeo = this.registry.acquire(
      'genesis:protostarCocoonGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(3.4, 3.4),
      (g) => g.dispose(),
    );
    const protostarJetGeo = this.registry.acquire(
      'genesis:protostarJetGeo',
      owner,
      'geometry',
      1024,
      () => createBipolarJetGeometry(),
      (g) => g.dispose(),
    );

    SINGULARITIES.forEach((meta, idx) => {
      const root = new THREE.Group();
      root.position.set(meta.pos[0] * this.layoutScaleX, meta.pos[1], meta.pos[2]);

      const baseColor = new THREE.Color(meta.color);
      const blackHoleGroup = new THREE.Group();

      const horizon = new THREE.Mesh(horizonGeo, horizonMat);
      horizon.renderOrder = 1;

      const photonMat = this.registry.acquire(
        `genesis:bhPhotonMat:${idx}`,
        owner,
        'material',
        512,
        () => createPhotonRingMaterial(meta.color),
        (m) => m.dispose(),
      );
      const photonShell = new THREE.Mesh(photonGeo, photonMat);
      photonShell.renderOrder = 2;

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
      diskMesh.renderOrder = 3;

      const einsteinMat = this.registry.acquire(
        `genesis:bhEinsteinMat:${idx}`,
        owner,
        'material',
        1024,
        () => createBlackHoleDiskMaterial(meta.color, true),
        (m) => m.dispose(),
      );
      const einsteinRing = new THREE.Mesh(einsteinGeo, einsteinMat);
      einsteinRing.renderOrder = 2;

      blackHoleGroup.add(horizon, photonShell, diskMesh, einsteinRing);

      const protostarGroup = new THREE.Group();
      protostarGroup.rotation.set(0.24, 0, meta.tiltZ * 0.85);

      const protostarCoreMat = this.registry.acquire(
        `genesis:protostarCoreMat:${idx}`,
        owner,
        'material',
        1024,
        () => createProtostarCoreMaterial(meta.color, noiseTex),
        (m) => m.dispose(),
      );
      const protostarCoreMesh = new THREE.Mesh(protostarCoreGeo, protostarCoreMat);
      protostarCoreMesh.renderOrder = 2;

      const protostarCocoonMat = this.registry.acquire(
        `genesis:protostarCocoonMat:${idx}`,
        owner,
        'material',
        512,
        () => createProtostarCocoonMaterial(meta.color, noiseTex),
        (m) => m.dispose(),
      );
      const protostarCocoonMesh = new THREE.Mesh(protostarCocoonGeo, protostarCocoonMat);
      protostarCocoonMesh.rotation.set(1.22, 0, 0);
      protostarCocoonMesh.renderOrder = 1;

      const protostarJetMat = this.registry.acquire(
        `genesis:protostarJetMat:${idx}`,
        owner,
        'material',
        512,
        () => createProtostarJetMaterial(meta.color, noiseTex),
        (m) => m.dispose(),
      );
      const protostarJetMesh = new THREE.Mesh(protostarJetGeo, protostarJetMat);
      protostarJetMesh.renderOrder = 1;

      protostarGroup.add(protostarCoreMesh, protostarJetMesh, protostarCocoonMesh);

      const protostarHaloMat = this.registry.acquire(
        `genesis:protostarHaloMat:${idx}`,
        owner,
        'material',
        512,
        () => createProtostarHaloMaterial(meta.color, noiseTex),
        (m) => m.dispose(),
      );
      const protostarHaloMesh = new THREE.Mesh(protostarHaloGeo, protostarHaloMat);
      protostarHaloMesh.renderOrder = 3;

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
      morphPulseMesh.renderOrder = 4;

      const initialMorph = this.completedDirections.has(meta.directionId) ? 1 : 0;
      blackHoleGroup.visible = initialMorph < 0.82;
      blackHoleGroup.scale.setScalar(initialMorph < 0.82 ? 1 : 0.001);
      protostarGroup.visible = initialMorph > 0.36;
      protostarGroup.scale.setScalar(initialMorph > 0.36 ? 1 : 0.001);
      protostarHaloMesh.visible = initialMorph > 0.36;
      protostarHaloMesh.scale.setScalar(initialMorph > 0.36 ? 1 : 0.001);

      root.add(blackHoleGroup, protostarGroup, protostarHaloMesh, morphPulseMesh);
      this.singularitiesGroup.add(root);

      this.singularities.set(meta.directionId, {
        meta,
        baseColor,
        root,
        blackHoleGroup,
        protostarGroup,
        protostarCoreMesh,
        protostarHaloMesh,
        protostarCocoonMesh,
        einsteinRing,
        morphPulseMesh,
        diskMat,
        einsteinMat,
        photonMat,
        protostarCoreMat,
        protostarHaloMat,
        protostarCocoonMat,
        protostarJetMat,
        morphPulseMat,
        morph: initialMorph,
      });
    });
  }

  private resetShootingStar(item: ShootingStarItem, initialDelay: boolean): void {
    const side = Math.random() > 0.5 ? 1 : -1;
    item.startX = (Math.random() - 0.5) * 34 + side * 8;
    item.startY = 6 + Math.random() * 14;
    item.startZ = -18 - Math.random() * 22;

    const dx = -side * (0.65 + Math.random() * 0.55);
    const dy = -(0.35 + Math.random() * 0.45);
    const dz = (Math.random() - 0.5) * 0.18;
    const len = Math.max(0.001, Math.hypot(dx, dy, dz));
    item.dirX = dx / len;
    item.dirY = dy / len;
    item.dirZ = dz / len;

    item.speed = 16 + Math.random() * 14;
    item.tailLength = 2.4 + Math.random() * 2.8;
    item.duration = 0.85 + Math.random() * 0.75;
    item.age = 0;
    item.cooldown = initialDelay ? Math.random() * 5.5 : 2.5 + Math.random() * 7.5;
  }

  private rebuildParticles(profile: QualityProfile): void {
    const owner = `scene:${this.id}`;
    const noiseTex = this.noiseTex;
    if (!noiseTex) return;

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
    if (this.shootingStars) {
      this.rootGroup.remove(this.shootingStars);
      this.registry.release('genesis:shootingStarGeo', owner);
      this.registry.release('genesis:shootingStarMat', owner);
      this.shootingStars = null;
      this.shootingStarMat = null;
      this.shootingStarList = [];
    }

    const density = Math.max(0.2, profile.effects.particleDensity);

    const accCount = Math.max(220, Math.round(780 * density));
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

        const hot = new THREE.Color(0xf6b858);
        const mid = new THREE.Color(0xc87424);
        const cool = new THREE.Color(0x4a74ba);
        const tmp = new THREE.Color();

        for (let i = 0; i < accCount; i += 1) {
          const i3 = i * 3;
          const t = Math.pow(Math.random(), 1.25);
          const radius = 1.92 + t * 4.55;
          const arm = i % 3;
          const spinAngle = radius * 1.35 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 1.2;
          const spreadY = (Math.random() - 0.5) * (0.28 + t * 0.74);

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
          sizes[i] = 0.055 + Math.random() * 0.072;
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

    const asteroidCount = Math.max(48, Math.round(152 * density));
    const instColors = new Float32Array(asteroidCount * 3);
    const instHeats = new Float32Array(asteroidCount);
    const instSeeds = new Float32Array(asteroidCount);
    this.asteroidList = [];
    this.asteroidsHeatedDirty = true;

    for (let i = 0; i < asteroidCount; i += 1) {
      const radius = 1.98 + Math.pow(Math.random(), 0.94) * 3.55;
      const angle = Math.random() * Math.PI * 2;
      const inclination = (Math.random() - 0.5) * 0.92;
      const yPhase = Math.random() * Math.PI * 2;
      const normMass = Math.pow(Math.random(), 1.9);
      const baseScale = 0.34 + normMass * 1.16;
      const mass = 0.45 + Math.pow(baseScale, 2.6) * 1.85;
      const spinDamp = 0.42 / (0.38 + baseScale * 1.25);

      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle + yPhase) * inclination;
      const z = Math.sin(angle) * radius;

      this.asteroidList.push({
        angle,
        radius,
        orbitSpeed: 0.58 - normMass * 0.22 + Math.random() * 0.16,
        inclination,
        yPhase,
        baseScale,
        normMass,
        mass,
        scaleX: 0.76 + Math.random() * 0.46,
        scaleY: 0.68 + Math.random() * 0.4,
        scaleZ: 0.78 + Math.random() * 0.46,
        rotX: Math.random() * Math.PI * 2,
        rotY: Math.random() * Math.PI * 2,
        rotZ: Math.random() * Math.PI * 2,
        spinX: (Math.random() - 0.5) * spinDamp,
        spinY: (Math.random() - 0.5) * spinDamp,
        spinZ: (Math.random() - 0.5) * spinDamp * 0.8,
        spawnScale: 1,
        repelX: 0,
        repelY: 0,
        repelZ: 0,
        repelVx: 0,
        repelVy: 0,
        repelVz: 0,
        posX: x,
        posY: y,
        posZ: z,
        state: 'orbit',
        siphonTargetId: null,
        siphonProgress: 0,
        siphonDuration: 2.0,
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
      instSeeds[i] = Math.random() * 100;
    }

    const colorAttr = new THREE.InstancedBufferAttribute(instColors, 3);
    const heatAttr = new THREE.InstancedBufferAttribute(instHeats, 1);
    const seedAttr = new THREE.InstancedBufferAttribute(instSeeds, 1);
    this.asteroidColorAttr = colorAttr;
    this.asteroidHeatAttr = heatAttr;

    const asteroidGeo = this.registry.acquire(
      'genesis:asteroidGeo',
      owner,
      'geometry',
      asteroidCount * 36 + 12288,
      () => {
        const g = createSculptedRockGeometry();
        g.setAttribute('aInstColor', colorAttr);
        g.setAttribute('aInstHeat', heatAttr);
        g.setAttribute('aInstSeed', seedAttr);
        return g;
      },
      (g) => g.dispose(),
    );
    this.asteroidMat = this.registry.acquire(
      'genesis:asteroidMat',
      owner,
      'material',
      1024,
      () => createAsteroidMaterial(DIRECTION_COLORS.neutral, noiseTex),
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

    const infallCount = Math.max(36, Math.round(104 * density));
    const initialFallers = Math.max(5, Math.round(infallCount * 0.12));
    const infallPos = new Float32Array(infallCount * 3);
    const infallCol = new Float32Array(infallCount * 3);
    const infallSize = new Float32Array(infallCount);
    const infallFlash = new Float32Array(infallCount);
    const infallAlpha = new Float32Array(infallCount);
    this.infallList = [];

    for (let i = 0; i < infallCount; i += 1) {
      const radius = 2.02 + Math.random() * 4.05;
      const angle = Math.random() * Math.PI * 2;
      const baseSize = 0.088 + Math.random() * 0.082;
      const isInitialFaller = i < initialFallers;
      const item: InfallParticle = {
        angle,
        radius,
        orbitSpeed: 0.42 + Math.random() * 0.44,
        yAmp: (Math.random() - 0.5) * 0.86,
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

      infallCol[i3] = 0.96;
      infallCol[i3 + 1] = 0.54;
      infallCol[i3 + 2] = 0.14;
      infallSize[i] = baseSize;
      infallFlash[i] = 0;
      infallAlpha[i] = 0.56;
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

    const windCount = Math.max(20, Math.round(70 * density));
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
      const baseSize = 0.078 + Math.random() * 0.092;

      this.solarWindList.push({
        dirX,
        dirY,
        dirZ,
        radius,
        speed: 0.62 + Math.random() * 0.95,
        maxRadius,
        baseSize,
      });

      const i3 = i * 3;
      windPos[i3] = dirX * radius;
      windPos[i3 + 1] = dirY * radius;
      windPos[i3 + 2] = dirZ * radius;
      windAlpha[i] = 0.18;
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

    const bgCount = Math.max(460, Math.round(1600 * density));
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
          const r = 18 + Math.random() * 50;
          const theta = Math.random() * Math.PI * 2;
          const inMilkyWay = i % 5 < 2;

          let sx: number;
          let sy: number;
          let sz: number;

          if (inMilkyWay) {
            const bandSpread = (Math.random() + Math.random() - 1) * 0.34;
            const rawX = Math.cos(theta);
            const rawZ = Math.sin(theta);
            const tiltedY = bandSpread - rawX * 0.32 + rawZ * 0.16;
            const norm = Math.max(0.001, Math.hypot(rawX, tiltedY, rawZ));
            sx = (rawX / norm) * r;
            sy = (tiltedY / norm) * r;
            sz = (rawZ / norm) * r;
          } else {
            const phi = Math.acos(2 * Math.random() - 1);
            sx = r * Math.sin(phi) * Math.cos(theta);
            sy = r * Math.cos(phi);
            sz = r * Math.sin(phi) * Math.sin(theta);
          }

          pos[i3] = sx;
          pos[i3 + 1] = sy;
          pos[i3 + 2] = sz;

          const tier = Math.random();
          if (tier > 0.968) {
            sizes[i] = 4.2 + Math.random() * 2.2;
          } else if (tier > 0.8) {
            sizes[i] = 1.9 + Math.random() * 1.4;
          } else {
            sizes[i] = 0.75 + Math.random() * 1.05;
          }

          phases[i] = Math.random() * Math.PI * 2;
          speeds[i] = 0.65 + Math.random() * 2.5;

          const specIdx = Math.floor(Math.random() * STAR_SPECTRAL_PALETTE.length);
          const hex = STAR_SPECTRAL_PALETTE[specIdx] ?? 0xffffff;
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

    const meteorCount = profile.tier === 'LITE' ? 3 : 5;
    const meteorPos = new Float32Array(meteorCount * 6);
    const meteorAlpha = new Float32Array(meteorCount * 2);
    const meteorCol = new Float32Array(meteorCount * 6);
    this.shootingStarList = [];

    for (let i = 0; i < meteorCount; i += 1) {
      const m: ShootingStarItem = {
        startX: 0,
        startY: 0,
        startZ: -25,
        dirX: -1,
        dirY: -0.5,
        dirZ: 0,
        speed: 20,
        tailLength: 3,
        age: 0,
        duration: 1.2,
        cooldown: 2,
      };
      this.resetShootingStar(m, true);
      this.shootingStarList.push(m);

      const c = i % 2 === 0 ? 0xdbeeff : 0xffe4b8;
      this.tmpColor.setHex(c);
      const i6 = i * 6;
      meteorCol[i6] = this.tmpColor.r;
      meteorCol[i6 + 1] = this.tmpColor.g;
      meteorCol[i6 + 2] = this.tmpColor.b;
      meteorCol[i6 + 3] = this.tmpColor.r;
      meteorCol[i6 + 4] = this.tmpColor.g;
      meteorCol[i6 + 5] = this.tmpColor.b;
    }

    const meteorGeo = this.registry.acquire(
      'genesis:shootingStarGeo',
      owner,
      'geometry',
      meteorCount * 56,
      () => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(meteorPos, 3));
        g.setAttribute('aAlpha', new THREE.BufferAttribute(meteorAlpha, 1));
        g.setAttribute('aColor', new THREE.BufferAttribute(meteorCol, 3));
        return g;
      },
      (g) => g.dispose(),
    );
    this.shootingStarMat = this.registry.acquire(
      'genesis:shootingStarMat',
      owner,
      'material',
      512,
      () => createShootingStarMaterial(),
      (m) => m.dispose(),
    );
    this.shootingStars = new THREE.LineSegments(meteorGeo, this.shootingStarMat);
    this.shootingStars.frustumCulled = false;
    this.rootGroup.add(this.shootingStars);
  }

  private computeRayRepelInto(
    px: number,
    py: number,
    pz: number,
    repelRadius: number,
    pushScale: number,
  ): void {
    this.repelOut.x = 0;
    this.repelOut.y = 0;
    this.repelOut.z = 0;

    if (this.pointerStrength <= 0.002) return;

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
    if (proj <= 0) return;

    const dx = px - (rox + rdx * proj);
    const dy = py - (roy + rdy * proj);
    const dz = pz - (roz + rdz * proj);
    const distSq = dx * dx + dy * dy + dz * dz;
    const maxSq = repelRadius * repelRadius;
    if (distSq >= maxSq) return;

    const dist = Math.max(0.06, Math.sqrt(distSq));
    const f = 1 - dist / repelRadius;
    const smoothF = f * f * (3 - 2 * f) * pushScale * this.pointerStrength;
    const inv = 1 / dist;
    const ox = dx * inv;
    const oy = dy * inv;
    const oz = dz * inv;

    const tx = rdy * oz - rdz * oy;
    const ty = rdz * ox - rdx * oz;
    const tz = rdx * oy - rdy * ox;

    this.repelOut.x = (ox + tx * 0.36) * smoothF;
    this.repelOut.y = (oy + ty * 0.36) * smoothF;
    this.repelOut.z = (oz + tz * 0.36) * smoothF;
  }

  private updateShootingStars(dt: number): void {
    if (!this.shootingStars || this.shootingStarList.length === 0) return;

    const posAttr = this.shootingStars.geometry.getAttribute('position') as THREE.BufferAttribute;
    const alphaAttr = this.shootingStars.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const alphaArr = alphaAttr.array as Float32Array;

    for (let i = 0; i < this.shootingStarList.length; i += 1) {
      const m = this.shootingStarList[i];
      if (!m) continue;

      const vHead = i * 2;
      const vTail = vHead + 1;

      if (m.cooldown > 0) {
        m.cooldown -= dt;
        alphaArr[vHead] = 0;
        alphaArr[vTail] = 0;
        continue;
      }

      m.age += dt;
      if (m.age >= m.duration) {
        this.resetShootingStar(m, false);
        alphaArr[vHead] = 0;
        alphaArr[vTail] = 0;
        continue;
      }

      const life = m.age / m.duration;
      const env = Math.sin(life * Math.PI);
      const travel = m.age * m.speed;

      const hx = m.startX + m.dirX * travel;
      const hy = m.startY + m.dirY * travel;
      const hz = m.startZ + m.dirZ * travel;
      const tailLen = m.tailLength * (0.45 + 0.55 * env);

      const pHead = vHead * 3;
      const pTail = vTail * 3;
      posArr[pHead] = hx;
      posArr[pHead + 1] = hy;
      posArr[pHead + 2] = hz;
      posArr[pTail] = hx - m.dirX * tailLen;
      posArr[pTail + 1] = hy - m.dirY * tailLen;
      posArr[pTail + 2] = hz - m.dirZ * tailLen;
      alphaArr[vHead] = env * 0.85;
      alphaArr[vTail] = 0;
    }

    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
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

    const safeDt = Math.min(dt, 0.05);
    const totalCount = this.asteroidList.length;
    const hoveredDir = this.highlightedDirection;
    const hoveredInst = hoveredDir ? this.singularities.get(hoveredDir) ?? null : null;
    const siphonDir =
      hoveredDir &&
      hoveredInst &&
      !this.completedDirections.has(hoveredDir) &&
      hoveredInst.morph < 0.35
        ? hoveredDir
        : null;
    const activeSingularity = siphonDir ? hoveredInst : null;
    const maxSiphoned = activeSingularity ? Math.round(totalCount * 0.82) : 0;

    let siphoningCount = 0;
    for (let i = 0; i < totalCount; i += 1) {
      const a = this.asteroidList[i];
      if (a && a.state === 'siphoning') siphoningCount += 1;
    }

    const heatDamp = 1 - Math.exp(-Math.max(safeDt, 0.008) * 4.2);
    const colArr = this.asteroidColorAttr.array as Float32Array;
    const heatArr = this.asteroidHeatAttr.array as Float32Array;
    let anyHeated = false;

    for (let i = 0; i < totalCount; i += 1) {
      const a = this.asteroidList[i];
      if (!a) continue;

      a.rotX += safeDt * a.spinX;
      a.rotY += safeDt * a.spinY;
      a.rotZ += safeDt * a.spinZ;

      const keplerRate = a.orbitSpeed / Math.pow(Math.max(1.5, a.radius), 1.5);
      const omega = 3.9 / Math.sqrt(a.mass);
      const stiffness = omega * omega;
      const damping = 2.0 * omega;
      const invMass = 1 / a.mass;

      let curX = a.posX;
      let curY = a.posY;
      let curZ = a.posZ;
      let scaleMult = 1;
      let targetHeat = 0;
      let tintColor = this.neutralRockColor;

      if (a.state === 'orbit') {
        a.angle += safeDt * keplerRate;
        a.spawnScale = Math.min(1, a.spawnScale + safeDt * 1.1);

        const bx = Math.cos(a.angle) * a.radius;
        const by = Math.sin(a.angle + a.yPhase) * a.inclination;
        const bz = Math.sin(a.angle) * a.radius;

        this.computeRayRepelInto(bx, by, bz, 0.84, 0.54 * invMass);
        a.repelVx += (stiffness * (this.repelOut.x - a.repelX) - damping * a.repelVx) * safeDt;
        a.repelVy += (stiffness * (this.repelOut.y - a.repelY) - damping * a.repelVy) * safeDt;
        a.repelVz += (stiffness * (this.repelOut.z - a.repelZ) - damping * a.repelVz) * safeDt;
        a.repelX += a.repelVx * safeDt;
        a.repelY += a.repelVy * safeDt;
        a.repelZ += a.repelVz * safeDt;

        curX = bx + a.repelX;
        curY = by + a.repelY;
        curZ = bz + a.repelZ;
        scaleMult = a.spawnScale;

        const detachRate = 4.2 / (0.45 + a.mass * 1.15);
        if (
          activeSingularity &&
          siphonDir &&
          a.spawnScale > 0.72 &&
          siphoningCount < maxSiphoned &&
          Math.random() < safeDt * detachRate
        ) {
          a.state = 'siphoning';
          a.siphonTargetId = siphonDir;
          a.siphonProgress = 0;
          a.siphonDuration = 0.95 + a.normMass * 2.85 + Math.random() * (0.35 + a.normMass * 0.55);
          a.startX = curX;
          a.startY = curY;
          a.startZ = curZ;
          a.repelX = 0;
          a.repelY = 0;
          a.repelZ = 0;
          a.repelVx = 0;
          a.repelVy = 0;
          a.repelVz = 0;
          const arcSpread = 2.4 + a.normMass * 1.4;
          a.siphonArcX = (Math.random() - 0.5) * arcSpread;
          a.siphonArcY = (Math.random() - 0.5) * (arcSpread * 0.84);
          a.siphonArcZ = 0.55 + (Math.random() - 0.5) * 1.9;
          siphoningCount += 1;
        }
      } else if (a.state === 'siphoning') {
        const targetCompleted =
          a.siphonTargetId !== null && this.completedDirections.has(a.siphonTargetId);

        if (siphonDir && a.siphonTargetId !== siphonDir) {
          a.siphonTargetId = siphonDir;
          a.startX = a.posX;
          a.startY = a.posY;
          a.startZ = a.posZ;
          a.siphonProgress = 0;
          a.siphonDuration = 0.9 + a.normMass * 2.55 + Math.random() * 0.45;
        } else if (targetCompleted || (!siphonDir && a.siphonProgress < 0.72)) {
          a.state = 'returning';
          a.startX = a.posX;
          a.startY = a.posY;
          a.startZ = a.posZ;
          a.returnProgress = 0;
          a.siphonTargetId = null;
          a.repelVx = 0;
          a.repelVy = 0;
          a.repelVz = 0;
        }

        if (a.state === 'siphoning') {
          const targetInst = a.siphonTargetId
            ? this.singularities.get(a.siphonTargetId) ?? null
            : null;
          if (!targetInst) {
            a.state = 'orbit';
          } else {
            a.siphonProgress += safeDt / Math.max(0.55, a.siphonDuration);
            const t = Math.min(1, a.siphonProgress);
            const inertiaPower = 1.45 + a.normMass * 1.55;
            const ease = Math.pow(t, inertiaPower);

            const tx = targetInst.root.position.x;
            const ty = targetInst.root.position.y;
            const tz = targetInst.root.position.z;

            const midX = (a.startX + tx) * 0.5 + a.siphonArcX;
            const midY = (a.startY + ty) * 0.5 + a.siphonArcY;
            const midZ = (a.startZ + tz) * 0.5 + a.siphonArcZ;

            const invT = 1 - ease;
            const bezX = invT * invT * a.startX + 2 * invT * ease * midX + ease * ease * tx;
            const bezY = invT * invT * a.startY + 2 * invT * ease * midY + ease * ease * ty;
            const bezZ = invT * invT * a.startZ + 2 * invT * ease * midZ + ease * ease * tz;

            const swirlFactor = 1.0 - a.normMass * 0.45;
            const vortexAmp = Math.sin(t * Math.PI) * 0.62 * swirlFactor * (1 - t * 0.55);
            const vortexAngle = t * (8.6 - a.normMass * 3.4) * a.siphonSwirlSign + a.yPhase;
            const bx = bezX + Math.cos(vortexAngle) * vortexAmp;
            const by = bezY + Math.sin(vortexAngle) * vortexAmp * 0.72;
            const bz = bezZ + Math.sin(vortexAngle * 0.7) * vortexAmp * 0.52;

            this.computeRayRepelInto(bx, by, bz, 0.74, 0.42 * invMass * (1 - t));
            a.repelVx += (stiffness * (this.repelOut.x - a.repelX) - damping * a.repelVx) * safeDt;
            a.repelVy += (stiffness * (this.repelOut.y - a.repelY) - damping * a.repelVy) * safeDt;
            a.repelVz += (stiffness * (this.repelOut.z - a.repelZ) - damping * a.repelVz) * safeDt;
            a.repelX += a.repelVx * safeDt;
            a.repelY += a.repelVy * safeDt;
            a.repelZ += a.repelVz * safeDt;

            curX = bx + a.repelX;
            curY = by + a.repelY;
            curZ = bz + a.repelZ;

            targetHeat = Math.min(1, ease * 1.45 + t * 0.25);
            tintColor = targetInst.baseColor;
            scaleMult = t > 0.84 ? Math.max(0.01, (1 - t) / 0.16) : 1;

            if (a.siphonProgress >= 1) {
              a.state = 'orbit';
              a.siphonTargetId = null;
              a.siphonProgress = 0;
              a.spawnScale = 0;
              a.heat = 0;
              a.repelX = 0;
              a.repelY = 0;
              a.repelZ = 0;
              a.repelVx = 0;
              a.repelVy = 0;
              a.repelVz = 0;
              a.radius = 2.08 + Math.random() * 3.3;
              a.angle = Math.random() * Math.PI * 2;
              a.inclination = (Math.random() - 0.5) * 0.92;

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
        a.angle += safeDt * keplerRate;
        a.returnProgress = Math.min(
          1,
          a.returnProgress + safeDt * (1.0 / (0.65 + a.normMass * 0.95)),
        );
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

      const prevHeat = a.heat;
      a.heat += (targetHeat - a.heat) * heatDamp;
      if (a.heat < 0.002 && targetHeat === 0) a.heat = 0;
      if (a.heat > 0 || prevHeat > 0) {
        anyHeated = true;
      }

      this.tmpPos.set(curX, curY, curZ);
      this.tmpEuler.set(a.rotX, a.rotY, a.rotZ);
      this.tmpQuat.setFromEuler(this.tmpEuler);
      const finalScale = Math.max(0.001, a.baseScale * scaleMult);
      this.tmpScale.set(finalScale * a.scaleX, finalScale * a.scaleY, finalScale * a.scaleZ);
      this.tmpMat4.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.asteroidMesh.setMatrixAt(i, this.tmpMat4);

      if (anyHeated || this.asteroidsHeatedDirty) {
        this.tmpColor.copy(this.neutralRockColor).lerp(tintColor, a.heat);
        const i3 = i * 3;
        colArr[i3] = this.tmpColor.r;
        colArr[i3 + 1] = this.tmpColor.g;
        colArr[i3 + 2] = this.tmpColor.b;
        heatArr[i] = a.heat;
      }
    }

    this.asteroidMesh.instanceMatrix.needsUpdate = true;
    if (anyHeated || this.asteroidsHeatedDirty) {
      this.asteroidColorAttr.needsUpdate = true;
      this.asteroidHeatAttr.needsUpdate = true;
      this.asteroidsHeatedDirty = anyHeated;
    }
  }

  private updateInfallingParticles(dt: number): void {
    if (!this.infallPoints || this.infallList.length === 0) return;

    const posAttr = this.infallPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.infallPoints.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    const sizeAttr = this.infallPoints.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    const flashAttr = this.infallPoints.geometry.getAttribute('aFlash') as THREE.BufferAttribute;
    const alphaAttr = this.infallPoints.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;

    const posArr = posAttr.array as Float32Array;
    const colArr = colAttr.array as Float32Array;
    const sizeArr = sizeAttr.array as Float32Array;
    const flashArr = flashAttr.array as Float32Array;
    const alphaArr = alphaAttr.array as Float32Array;

    const targetFallers = Math.max(5, Math.round(this.infallList.length * 0.12));
    let fallingCount = 0;
    for (const p of this.infallList) {
      if (p.state === 'falling') fallingCount += 1;
    }

    const repelDamp = 1 - Math.exp(-Math.max(dt, 0.008) * 7.8);

    for (let i = 0; i < this.infallList.length; i += 1) {
      const p = this.infallList[i];
      if (!p) continue;

      const i3 = i * 3;
      let bx = 0;
      let by = 0;
      let bz = 0;
      let allowRepel = true;

      if (p.state === 'orbit') {
        p.angle += dt * (p.orbitSpeed / Math.pow(Math.max(1.5, p.radius), 1.45));
        p.spawnAlpha = Math.min(1, p.spawnAlpha + dt * 1.15);

        if (p.spawnAlpha > 0.85 && fallingCount < targetFallers && Math.random() < dt * 0.48) {
          p.state = 'falling';
          fallingCount += 1;
        }

        bx = Math.cos(p.angle) * p.radius;
        by = Math.sin(p.angle + p.yPhase) * p.yAmp;
        bz = Math.sin(p.angle) * p.radius;

        colArr[i3] = 0.96;
        colArr[i3 + 1] = 0.52;
        colArr[i3 + 2] = 0.12;
        sizeArr[i] = p.baseSize * (0.72 + 0.28 * p.spawnAlpha);
        flashArr[i] = 0;
        alphaArr[i] = p.spawnAlpha * 0.56;
      } else if (p.state === 'falling') {
        const pull = 0.72 + (4.5 - Math.min(4.5, p.radius)) * 0.48;
        p.radius -= dt * pull;
        p.angle += dt * (p.orbitSpeed * 1.4 + 1.45 / Math.max(0.85, p.radius));

        bx = Math.cos(p.angle) * p.radius;
        by = Math.sin(p.angle + p.yPhase) * p.yAmp * Math.min(1, p.radius / 2.8);
        bz = Math.sin(p.angle) * p.radius;

        const heat = 1 - Math.max(0, Math.min(1, (p.radius - 1.24) / 2.3));
        colArr[i3] = 1.0 + heat * 0.62;
        colArr[i3 + 1] = 0.52 + heat * 0.74;
        colArr[i3 + 2] = 0.14 + heat * 0.76;
        sizeArr[i] = p.baseSize * (1 + heat * 0.75);
        flashArr[i] = heat * 0.45;
        alphaArr[i] = 0.64 + heat * 0.34;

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
        const flareRatio = Math.min(1, p.burnTimer / 0.38);
        const flashEnvelope = Math.sin(flareRatio * Math.PI);
        const burst = 1 + flareRatio * 0.14;
        bx = p.burnOrigin.x * burst;
        by = p.burnOrigin.y * burst;
        bz = p.burnOrigin.z * burst;

        const glow = 0.6 + 1.85 * flashEnvelope;
        colArr[i3] = glow;
        colArr[i3 + 1] = glow * 0.86;
        colArr[i3 + 2] = glow * 0.48;
        sizeArr[i] = p.baseSize * (1.25 + flashEnvelope * 3.2);
        flashArr[i] = flashEnvelope * 1.45;
        alphaArr[i] = Math.max(0, 1 - flareRatio * flareRatio);

        if (p.burnTimer >= 0.38) {
          p.state = 'orbit';
          p.burnTimer = 0;
          p.spawnAlpha = 0;
          p.repelX = 0;
          p.repelY = 0;
          p.repelZ = 0;
          p.radius = 4.5 + Math.random() * 1.75;
          p.angle = Math.random() * Math.PI * 2;
          p.yAmp = (Math.random() - 0.5) * 0.86;

          bx = Math.cos(p.angle) * p.radius;
          by = Math.sin(p.angle + p.yPhase) * p.yAmp;
          bz = Math.sin(p.angle) * p.radius;
          colArr[i3] = 0.96;
          colArr[i3 + 1] = 0.52;
          colArr[i3 + 2] = 0.12;
          sizeArr[i] = p.baseSize * 0.72;
          flashArr[i] = 0;
          alphaArr[i] = 0;
        }
      }

      if (allowRepel) {
        this.computeRayRepelInto(bx, by, bz, 0.84, 0.62);
        p.repelX += (this.repelOut.x - p.repelX) * repelDamp;
        p.repelY += (this.repelOut.y - p.repelY) * repelDamp;
        p.repelZ += (this.repelOut.z - p.repelZ) * repelDamp;
      } else {
        p.repelX *= 0.85;
        p.repelY *= 0.85;
        p.repelZ *= 0.85;
      }

      posArr[i3] = bx + p.repelX;
      posArr[i3 + 1] = by + p.repelY;
      posArr[i3 + 2] = bz + p.repelZ;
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

    const posArr = posAttr.array as Float32Array;
    const alphaArr = alphaAttr.array as Float32Array;
    const sizeArr = sizeAttr.array as Float32Array;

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

      const i3 = i * 3;
      posArr[i3] = p.dirX * p.radius;
      posArr[i3 + 1] = p.dirY * p.radius;
      posArr[i3 + 2] = p.dirZ * p.radius;
      alphaArr[i] = fadeIn * fadeOut * 0.34;
      sizeArr[i] = p.baseSize * (1 + life * 0.36);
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
    const aspect = width / safeHeight;
    this.camera.aspect = aspect;

    const isPortrait = aspect < 0.92;
    const isTablet = aspect >= 0.92 && aspect < 1.32;
    const isMobileLandscape = height < 520 && aspect >= 1.32;

    if (isPortrait) {
      this.cameraState.baseZ = aspect < 0.62 ? 13.0 : 11.6;
      this.cameraState.desktopShiftX = 0;
      this.layoutScaleX = aspect < 0.62 ? 0.56 : 0.72;
    } else if (isMobileLandscape) {
      this.cameraState.baseZ = 10.8;
      this.cameraState.desktopShiftX = -1.25;
      this.layoutScaleX = 0.92;
    } else if (isTablet) {
      this.cameraState.baseZ = 10.4;
      this.cameraState.desktopShiftX = -1.15;
      this.layoutScaleX = 0.86;
    } else {
      this.cameraState.baseZ = 9.4;
      this.cameraState.desktopShiftX = -1.85;
      this.layoutScaleX = 1.0;
    }

    for (const inst of this.singularities.values()) {
      inst.root.position.set(
        inst.meta.pos[0] * this.layoutScaleX,
        inst.meta.pos[1],
        inst.meta.pos[2],
      );
    }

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
    if (this.chromoMat) {
      const u = this.chromoMat.uniforms as ChromosphereShellUniforms;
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
      this.starMesh.rotation.y += dt * 0.11;
    }
    if (this.chromoMesh) {
      this.chromoMesh.rotation.y += dt * 0.085;
      this.chromoMesh.rotation.z -= dt * 0.03;
    }
    if (this.accretionCloud) {
      this.accretionCloud.rotation.y += dt * 0.055;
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
    this.pointerStrength +=
      (targetPointerStrength - this.pointerStrength) * Math.min(1, deltaTimeSec * 6.5);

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

    if (dt > 0) {
      this.updateAsteroids(dt);
      this.updateInfallingParticles(dt);
      this.updateSolarWind(dt);
      this.updateShootingStars(dt);
    }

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

      const protoScale = Math.max(0.001, (inst.morph - 0.32) / 0.68);
      const showProto = inst.morph > 0.33;
      inst.protostarGroup.visible = showProto;
      inst.protostarGroup.scale.setScalar(Math.min(1, protoScale));
      inst.protostarHaloMesh.visible = showProto;
      inst.protostarHaloMesh.scale.setScalar(Math.min(1, protoScale));

      const isTransforming = inst.morph > 0.04 && inst.morph < 0.96;
      inst.morphPulseMesh.visible = isTransforming;
      if (isTransforming) {
        inst.morphPulseMesh.quaternion.copy(this.camera.quaternion);
        (inst.morphPulseMat.uniforms as MorphPulseUniforms).uProgress.value = inst.morph;
      }

      if (showProto) {
        inst.protostarCoreMesh.rotation.y += dt * 0.42;
        inst.protostarCocoonMesh.rotation.z -= dt * 0.24;
        inst.protostarHaloMesh.quaternion.copy(this.camera.quaternion);

        const coreU = inst.protostarCoreMat.uniforms as ProtostarCoreUniforms;
        const haloU = inst.protostarHaloMat.uniforms as ProtostarHaloUniforms;
        const cocoonU = inst.protostarCocoonMat.uniforms as ProtostarCocoonUniforms;
        const jetU = inst.protostarJetMat.uniforms as ProtostarJetUniforms;

        coreU.uTime.value = this.elapsedSec;
        haloU.uTime.value = this.elapsedSec;
        cocoonU.uTime.value = this.elapsedSec;
        jetU.uTime.value = this.elapsedSec;

        const targetProtoInt = isFocused ? 1.56 : 1.05;
        coreU.uIntensity.value += (targetProtoInt - coreU.uIntensity.value) * lerpRate;
        haloU.uIntensity.value += (targetProtoInt - haloU.uIntensity.value) * lerpRate;
        cocoonU.uIntensity.value += (targetProtoInt - cocoonU.uIntensity.value) * lerpRate;
        jetU.uIntensity.value += (targetProtoInt - jetU.uIntensity.value) * lerpRate;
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
        eUniforms.uIntensity.value += (targetInt * 0.68 - eUniforms.uIntensity.value) * lerpRate;
        pUniforms.uIntensity.value += (targetInt * 0.96 - pUniforms.uIntensity.value) * lerpRate;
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
    this.singularitiesGroup.clear();
    this.rootGroup.clear();
    this.registry.releaseOwner(`scene:${this.id}`);
    this.noiseTex = null;
    this.nebulaMat = null;
    this.starMat = null;
    this.chromoMat = null;
    this.chromoMesh = null;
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
    this.shootingStars = null;
    this.shootingStarMat = null;
    this.shootingStarList = [];
    this.singularities.clear();
    this.state = 'DISPOSED';
  }
}
