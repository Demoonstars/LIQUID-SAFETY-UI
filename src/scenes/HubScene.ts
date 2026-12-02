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
  createPhotonRingMaterial,
  createPlanetSurfaceMaterial,
  createSolarFlareMaterial,
  createStarCoronaMaterial,
  type AccretionDiskUniforms,
  type DeepSpaceUniforms,
  type GenesisStarUniforms,
  type PhotonRingUniforms,
  type PlanetUniforms,
  type SolarFlareUniforms,
  type StarCoronaUniforms,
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

interface InfallParticle {
  angle: number;
  radius: number;
  orbitSpeed: number;
  yAmp: number;
  yPhase: number;
  state: 'orbit' | 'falling' | 'burning';
  burnTimer: number;
  burnOrigin: THREE.Vector3;
}

interface DebrisParticle {
  angle: number;
  radius: number;
  speed: number;
  yOffset: number;
}

interface SingularityInstance {
  readonly meta: SingularityMeta;
  readonly root: THREE.Group;
  readonly blackHoleGroup: THREE.Group;
  readonly planetGroup: THREE.Group;
  readonly diskMat: THREE.ShaderMaterial;
  readonly einsteinMat: THREE.ShaderMaterial;
  readonly photonMat: THREE.ShaderMaterial;
  readonly planetMat: THREE.ShaderMaterial;
  readonly debrisPoints: THREE.Points;
  readonly debrisList: DebrisParticle[];
  readonly curve: THREE.QuadraticBezierCurve3;
  morph: number; // 0 = Чёрная дыра (тьма/неизучено), 1 = Живая планета (курс сдан!)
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
  private flareMaterials: THREE.ShaderMaterial[] = [];
  private starLight: THREE.PointLight | null = null;

  private starMesh: THREE.Mesh | null = null;
  private accretionCloud: THREE.Points | null = null;
  private infallPoints: THREE.Points | null = null;
  private infallList: InfallParticle[] = [];
  private starfield: THREE.Points | null = null;
  private cometStream: THREE.Points | null = null;
  private cometStreamMat: THREE.PointsMaterial | null = null;

  private readonly singularities = new Map<DirectionId, SingularityInstance>();
  private completedDirections = new Set<DirectionId>();

  private targetAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private currentAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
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
    scrollProgress: 0,
  };

  private pointerX = 0;
  private pointerY = 0;
  private elapsedSec = 0;
  private motionMultiplier = 1;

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

  /**
   * Синхронизация освоенных направлений: сданные направления превращают Чёрную дыру в Живую Планету!
   */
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

  /**
   * Кинематографический подлёт камеры прямо к выбранной Чёрной дыре (или Планете).
   */
  triggerPortalDive(directionId: DirectionId): void {
    this.setHighlightedDirection(directionId);
    const inst = this.singularities.get(directionId);
    if (!inst) return;

    gsap.killTweensOf(this.cameraState, 'diveX,diveY,diveZ');
    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        diveX: inst.meta.pos[0] * 0.72,
        diveY: inst.meta.pos[1] * 0.72,
        diveZ: inst.meta.pos[2] - 4.4,
        duration: 0.55,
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

    // 1. Космический купол с туманностью
    const skyGeo = this.registry.acquire(
      'genesis:skyGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.SphereGeometry(74, 32, 24),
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

    this.starLight = new THREE.PointLight(DIRECTION_COLORS.neutral, 4.6, 40, 1.25);
    this.rootGroup.add(this.starLight);

    // 2. Живое Солнце + Тепловая корона + 6 протуберанцев (вспышки плазмы)
    const starGeo = this.registry.acquire(
      'genesis:starGeo',
      owner,
      'geometry',
      65536,
      () => new THREE.IcosahedronGeometry(1.22, 5),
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
      'genesis:coronaGeo',
      owner,
      'geometry',
      16384,
      () => new THREE.SphereGeometry(2.15, 36, 36),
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
    const coronaMesh = new THREE.Mesh(coronaGeo, this.coronaMat);

    this.starGroup.add(this.starMesh, coronaMesh);
    this.buildSolarFlares(owner);
    this.rootGroup.add(this.starGroup);

    // 3. Пять крупных Чёрных дыр с засасываемыми цветными астероидами и формой Планеты
    this.buildSingularities(owner);

    // 4. Частицы: аккреционное облако, сгорающие 1-в-1 частицы, звёзды и кометный поток
    this.rebuildParticles(profile);

    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  private buildSolarFlares(owner: string): void {
    this.flareMaterials = [];
    const flareCount = 6;

    for (let i = 0; i < flareCount; i += 1) {
      const theta = (i / flareCount) * Math.PI * 2 + 0.35;
      const tilt = (i % 2 === 0 ? 1 : -1) * (0.35 + (i % 3) * 0.25);
      const span = 0.55;
      const rSurf = 1.15;
      const rApex = 1.65 + (i % 3) * 0.22;

      const p0 = new THREE.Vector3(
        Math.cos(theta - span * 0.5) * rSurf,
        Math.sin(tilt) * 0.45,
        Math.sin(theta - span * 0.5) * rSurf,
      );
      const p3 = new THREE.Vector3(
        Math.cos(theta + span * 0.5) * rSurf,
        -Math.sin(tilt) * 0.35,
        Math.sin(theta + span * 0.5) * rSurf,
      );
      const p1 = p0.clone().normalize().multiplyScalar(rApex).add(new THREE.Vector3(0, 0.28, 0));
      const p2 = p3.clone().normalize().multiplyScalar(rApex).add(new THREE.Vector3(0, -0.18, 0));

      const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
      const tubeGeo = this.registry.acquire(
        `genesis:flareGeo:${i}`,
        owner,
        'geometry',
        4096,
        () => new THREE.TubeGeometry(curve, 24, 0.036, 8, false),
        (g) => g.dispose(),
      );
      const flareMat = this.registry.acquire(
        `genesis:flareMat:${i}`,
        owner,
        'material',
        512,
        () => createSolarFlareMaterial(DIRECTION_COLORS.neutral, i * 1.37),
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
      8192,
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
      8192,
      () => new THREE.SphereGeometry(0.57, 28, 28),
      (g) => g.dispose(),
    );
    const diskGeo = this.registry.acquire(
      'genesis:bhDiskGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(3.15, 3.15),
      (g) => g.dispose(),
    );
    const einsteinGeo = this.registry.acquire(
      'genesis:bhEinsteinGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(1.75, 1.75),
      (g) => g.dispose(),
    );
    const planetGeo = this.registry.acquire(
      'genesis:planetGeo',
      owner,
      'geometry',
      16384,
      () => new THREE.SphereGeometry(0.68, 32, 32),
      (g) => g.dispose(),
    );
    const planetRingGeo = this.registry.acquire(
      'genesis:planetRingGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.RingGeometry(0.92, 1.34, 48),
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

      // --- Состояние 0: Гравитационная Чёрная дыра (тьма / неизученные риски) ---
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
        () => createBlackHoleDiskMaterial(meta.color),
        (m) => m.dispose(),
      );
      const diskMesh = new THREE.Mesh(diskGeo, diskMat);
      diskMesh.rotation.set(meta.tiltX, 0, meta.tiltZ);

      // Второе вертикально искривлённое кольцо (эффект гравитационного линзирования Гаргантюа)
      const einsteinMat = this.registry.acquire(
        `genesis:bhEinsteinMat:${idx}`,
        owner,
        'material',
        1024,
        () => createBlackHoleDiskMaterial(meta.color),
        (m) => m.dispose(),
      );
      const einsteinRing = new THREE.Mesh(einsteinGeo, einsteinMat);
      einsteinRing.rotation.set(0.12, 0, meta.tiltZ);

      // 56 светящихся астероидов и обломков, засасываемых внутрь Чёрной дыры в цвете направления
      const debrisCount = 56;
      const debrisList: DebrisParticle[] = [];
      const debrisPos = new Float32Array(debrisCount * 3);
      for (let d = 0; d < debrisCount; d += 1) {
        const radius = 0.56 + Math.random() * 1.65;
        const angle = Math.random() * Math.PI * 2;
        const yOffset = (Math.random() - 0.5) * 0.42;
        debrisList.push({
          angle,
          radius,
          speed: 0.75 + Math.random() * 1.25,
          yOffset,
        });
        debrisPos[d * 3] = Math.cos(angle) * radius;
        debrisPos[d * 3 + 1] = yOffset;
        debrisPos[d * 3 + 2] = Math.sin(angle) * radius;
      }

      const debrisGeo = this.registry.acquire(
        `genesis:bhDebrisGeo:${idx}`,
        owner,
        'geometry',
        debrisCount * 12,
        () => {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(debrisPos, 3));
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
            color: meta.color,
            size: 0.16,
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

      // --- Состояние 1: Освоенная Живая Планета (открывается после сдачи теста!) ---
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
      const planetRingMat = this.registry.acquire(
        `genesis:planetRingMat:${idx}`,
        owner,
        'material',
        512,
        () =>
          new THREE.MeshBasicMaterial({
            color: meta.color,
            transparent: true,
            opacity: 0.42,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        (m) => m.dispose(),
      );
      const planetRing = new THREE.Mesh(planetRingGeo, planetRingMat);
      planetRing.rotation.set(1.22, 0, meta.tiltZ);

      planetGroup.add(planetMesh, planetRing);
      planetGroup.scale.setScalar(0.001);
      planetGroup.visible = false;

      root.add(blackHoleGroup, planetGroup);
      this.rootGroup.add(root);

      const start = new THREE.Vector3(0, 0, 0);
      const end = new THREE.Vector3(meta.pos[0], meta.pos[1], meta.pos[2]);
      const mid = new THREE.Vector3(
        meta.pos[0] * 0.5,
        meta.pos[1] * 0.5 + 0.8,
        meta.pos[2] * 0.45 + 0.6,
      );
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);

      const initialMorph = this.completedDirections.has(meta.directionId) ? 1 : 0;
      this.singularities.set(meta.directionId, {
        meta,
        root,
        blackHoleGroup,
        planetGroup,
        diskMat,
        einsteinMat,
        photonMat,
        planetMat,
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
    }
    if (this.infallPoints) {
      this.starGroup.remove(this.infallPoints);
      this.registry.release('genesis:infallGeo', owner);
      this.registry.release('genesis:infallMat', owner);
      this.infallPoints = null;
      this.infallList = [];
    }
    if (this.starfield) {
      this.rootGroup.remove(this.starfield);
      this.registry.release('genesis:starfieldGeo', owner);
      this.registry.release('genesis:starfieldMat', owner);
      this.starfield = null;
    }
    if (this.cometStream) {
      this.rootGroup.remove(this.cometStream);
      this.registry.release('genesis:cometGeo', owner);
      this.registry.release('genesis:cometMat', owner);
      this.cometStream = null;
      this.cometStreamMat = null;
    }

    const density = Math.max(0.2, profile.effects.particleDensity);
    const particleTex = this.registry.acquire(
      'shared:softParticleTex',
      owner,
      'texture',
      64 * 64 * 4,
      () => createSoftParticleTexture(64),
      (t) => t.dispose(),
    );

    // 1. Внешнее спиральное облако звёздной пыли
    const accCount = Math.round(1400 * density);
    const accGeo = this.registry.acquire(
      'genesis:accretionGeo',
      owner,
      'geometry',
      accCount * 24,
      () => {
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(accCount * 3);
        const colors = new Float32Array(accCount * 3);

        const hot = new THREE.Color(0xfff1cc);
        const mid = new THREE.Color(0xf0a642);
        const cool = new THREE.Color(0x5b8bd6);
        const tmp = new THREE.Color();

        for (let i = 0; i < accCount; i += 1) {
          const i3 = i * 3;
          const t = Math.pow(Math.random(), 1.3);
          const radius = 1.75 + t * 4.4;
          const arm = i % 3;
          const spinAngle = radius * 1.35 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 1.1;
          const spreadY = (Math.random() - 0.5) * (0.28 + t * 0.72);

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
        }

        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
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
          size: 0.13,
          vertexColors: true,
          transparent: true,
          opacity: 0.68,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      (m) => m.dispose(),
    );
    this.accretionCloud = new THREE.Points(accGeo, accMat);
    this.accretionCloud.rotation.set(0.32, 0, -0.18);
    this.starGroup.add(this.accretionCloud);

    // 2. Постоянный пул орбитальных частиц (строго N частиц: часть падает в Солнце, сгорает вспышкой и тут же рождается заново!)
    const infallCount = Math.max(40, Math.round(180 * density));
    const infallPos = new Float32Array(infallCount * 3);
    const infallCol = new Float32Array(infallCount * 3);
    this.infallList = [];

    for (let i = 0; i < infallCount; i += 1) {
      const radius = 1.9 + Math.random() * 3.8;
      const angle = Math.random() * Math.PI * 2;
      const isInitialFaller = i < 14;
      const item: InfallParticle = {
        angle,
        radius,
        orbitSpeed: 0.35 + Math.random() * 0.65,
        yAmp: (Math.random() - 0.5) * 0.85,
        yPhase: Math.random() * Math.PI * 2,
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
      infallCol[i3 + 1] = 0.78;
      infallCol[i3 + 2] = 0.42;
    }

    const infallGeo = this.registry.acquire(
      'genesis:infallGeo',
      owner,
      'geometry',
      infallCount * 24,
      () => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(infallPos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(infallCol, 3));
        return g;
      },
      (g) => g.dispose(),
    );
    const infallMat = this.registry.acquire(
      'genesis:infallMat',
      owner,
      'material',
      512,
      () =>
        new THREE.PointsMaterial({
          map: particleTex,
          size: 0.24,
          vertexColors: true,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      (m) => m.dispose(),
    );
    this.infallPoints = new THREE.Points(infallGeo, infallMat);
    this.starGroup.add(this.infallPoints);

    // 3. Глубокое звёздное поле
    const bgCount = Math.round(700 * density);
    const bgGeo = this.registry.acquire(
      'genesis:starfieldGeo',
      owner,
      'geometry',
      bgCount * 12,
      () => {
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(bgCount * 3);
        for (let i = 0; i < bgCount; i += 1) {
          const i3 = i * 3;
          const r = 18 + Math.random() * 42;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          pos[i3] = r * Math.sin(phi) * Math.cos(theta);
          pos[i3 + 1] = r * Math.cos(phi);
          pos[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        }
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        return geo;
      },
      (g) => g.dispose(),
    );
    const bgMat = this.registry.acquire(
      'genesis:starfieldMat',
      owner,
      'material',
      512,
      () =>
        new THREE.PointsMaterial({
          map: particleTex,
          color: 0xdbe7ff,
          size: 0.12,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      (m) => m.dispose(),
    );
    this.starfield = new THREE.Points(bgGeo, bgMat);
    this.rootGroup.add(this.starfield);

    // 4. Кометный поток (активируется ТОЛЬКО при наведении на карточку направления)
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
          size: 0.25,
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

  private updateInfallingParticles(dt: number): void {
    if (!this.infallPoints || this.infallList.length === 0) return;

    const posAttr = this.infallPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.infallPoints.geometry.getAttribute('color') as THREE.BufferAttribute;

    let fallingCount = 0;
    for (const p of this.infallList) {
      if (p.state === 'falling') fallingCount += 1;
    }

    for (let i = 0; i < this.infallList.length; i += 1) {
      const p = this.infallList[i];
      if (!p) continue;

      if (p.state === 'orbit') {
        p.angle += dt * p.orbitSpeed * (2.6 / Math.max(1.5, p.radius));
        // Держим стабильно ~14 частиц, спирально падающих в Солнце
        if (fallingCount < 14 && Math.random() < dt * 0.45) {
          p.state = 'falling';
          fallingCount += 1;
        }
        const x = Math.cos(p.angle) * p.radius;
        const y = Math.sin(p.angle + p.yPhase) * p.yAmp;
        const z = Math.sin(p.angle) * p.radius;
        posAttr.setXYZ(i, x, y, z);
        colAttr.setXYZ(i, 1.0, 0.78, 0.45);
      } else if (p.state === 'falling') {
        // Ускоряющееся гравитационное падение в фотосферу
        const pull = 0.85 + (4.5 - Math.min(4.5, p.radius)) * 0.55;
        p.radius -= dt * pull;
        p.angle += dt * (p.orbitSpeed * 2.2 + 1.8 / Math.max(0.8, p.radius));

        const x = Math.cos(p.angle) * p.radius;
        const y = Math.sin(p.angle + p.yPhase) * p.yAmp * Math.min(1, p.radius / 2.8);
        const z = Math.sin(p.angle) * p.radius;
        posAttr.setXYZ(i, x, y, z);

        // Разогрев частицы по мере приближения к Солнцу
        const heat = 1 - Math.max(0, Math.min(1, (p.radius - 1.22) / 2.2));
        colAttr.setXYZ(i, 1.0 + heat * 0.6, 0.72 + heat * 0.65, 0.35 + heat * 0.85);

        if (p.radius <= 1.24) {
          p.state = 'burning';
          p.burnTimer = 0;
          p.burnOrigin.set(x, y, z);
          this.impactFlash = Math.min(1.0, this.impactFlash + 0.35);
        }
      } else {
        // Сгорание на поверхности звезды: яркая белая вспышка и мгновенное перерождение на внешней орбите (1-в-1!)
        p.burnTimer += dt;
        const flareRatio = p.burnTimer / 0.28;
        const burst = 1 + flareRatio * 0.16;
        posAttr.setXYZ(
          i,
          p.burnOrigin.x * burst,
          p.burnOrigin.y * burst,
          p.burnOrigin.z * burst,
        );
        const glow = Math.max(0.2, 2.2 * (1 - flareRatio));
        colAttr.setXYZ(i, glow, glow * 0.94, glow * 0.76);

        if (p.burnTimer >= 0.28) {
          // 1 сгорела -> ровно 1 родилась на внешней орбите (общее количество строго неизменно!)
          p.state = 'orbit';
          p.burnTimer = 0;
          p.radius = 4.4 + Math.random() * 1.6;
          p.angle = Math.random() * Math.PI * 2;
          p.yAmp = (Math.random() - 0.5) * 0.9;
        }
      }
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  activate(): void {
    if (this.state === 'READY' || this.state === 'SUSPENDED') {
      this.state = 'ACTIVE';
      this.cameraState.diveX = 0;
      this.cameraState.diveY = 0;
      this.cameraState.diveZ = 0;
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
    this.cameraState.baseZ = isPortrait ? 11.4 : 9.2;
    this.cameraState.desktopShiftX = isPortrait ? 0 : -1.85;
    this.camera.updateProjectionMatrix();
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;
    this.impactFlash = Math.max(0, this.impactFlash - deltaTimeSec * 2.2);

    const lerpRate = Math.min(1, deltaTimeSec * 4.5);
    this.currentAccentColor.lerp(this.targetAccentColor, lerpRate);

    if (this.starLight) {
      this.starLight.color.copy(this.currentAccentColor);
      this.starLight.intensity = 4.6 + this.impactFlash * 1.4;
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
    }

    for (const fMat of this.flareMaterials) {
      const u = fMat.uniforms as SolarFlareUniforms;
      u.uTime.value = this.elapsedSec;
      u.uColor.value.copy(this.currentAccentColor);
    }

    if (this.starMesh) {
      this.starMesh.rotation.y += dt * 0.14;
    }
    if (this.accretionCloud) {
      this.accretionCloud.rotation.y += dt * 0.08;
    }
    if (this.starfield) {
      this.starfield.rotation.y += dt * 0.005;
    }

    this.updateInfallingParticles(dt);

    // Обновление 5 Чёрных дыр (втягивание астероидов) и метаморфоза в Планеты после сдачи тестов
    for (const [dirId, inst] of this.singularities.entries()) {
      const isFocused = this.highlightedDirection === dirId;
      const isMastered = this.completedDirections.has(dirId);
      const targetMorph = isMastered ? 1 : 0;

      inst.morph += (targetMorph - inst.morph) * Math.min(1, deltaTimeSec * 2.2);

      // Преобразование Чёрной дыры -> Планеты
      const bhScale = Math.max(0.001, 1 - inst.morph * 1.35);
      inst.blackHoleGroup.visible = inst.morph < 0.82;
      inst.blackHoleGroup.scale.setScalar(bhScale);

      const planetScale = Math.max(0.001, (inst.morph - 0.35) / 0.65);
      inst.planetGroup.visible = inst.morph > 0.36;
      inst.planetGroup.scale.setScalar(Math.min(1, planetScale));
      inst.planetGroup.rotation.y += dt * 0.25;

      const pSurf = inst.planetMat.uniforms as PlanetUniforms;
      pSurf.uTime.value = this.elapsedSec;

      if (inst.blackHoleGroup.visible) {
        const dUniforms = inst.diskMat.uniforms as AccretionDiskUniforms;
        const eUniforms = inst.einsteinMat.uniforms as AccretionDiskUniforms;
        const pUniforms = inst.photonMat.uniforms as PhotonRingUniforms;

        const spinTime = this.elapsedSec * (isFocused ? 1.85 : 1.0);
        dUniforms.uTime.value = spinTime;
        eUniforms.uTime.value = spinTime * 0.85;

        const targetInt = isFocused ? 1.65 : 0.92;
        dUniforms.uIntensity.value += (targetInt - dUniforms.uIntensity.value) * lerpRate;
        eUniforms.uIntensity.value += (targetInt * 0.65 - eUniforms.uIntensity.value) * lerpRate;
        pUniforms.uIntensity.value += (targetInt - pUniforms.uIntensity.value) * lerpRate;

        // Втягивание светящихся астероидов в горизонт событий (с мгновенным перерождением снаружи)
        const dPos = inst.debrisPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let d = 0; d < inst.debrisList.length; d += 1) {
          const item = inst.debrisList[d];
          if (!item) continue;
          const pullRate = isFocused ? 0.72 : 0.38;
          item.radius -= dt * pullRate * (1.2 / Math.max(0.45, item.radius));
          item.angle += dt * item.speed * (1.5 / Math.max(0.45, item.radius));
          if (item.radius <= 0.46) {
            item.radius = 1.65 + Math.random() * 0.6;
            item.angle = Math.random() * Math.PI * 2;
          }
          dPos.setXYZ(
            d,
            Math.cos(item.angle) * item.radius,
            item.yOffset * Math.min(1, item.radius / 1.4),
            Math.sin(item.angle) * item.radius,
          );
        }
        dPos.needsUpdate = true;
      }

      const targetRootScale = isFocused ? 1.24 : 0.96;
      const curScale = inst.root.scale.x;
      inst.root.scale.setScalar(curScale + (targetRootScale - curScale) * lerpRate);
    }

    // Кометный поток к выбранной Чёрной дыре / Планете (невидим в покое)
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
        const pt = new THREE.Vector3();

        for (let i = 0; i < count; i += 1) {
          const t = (this.elapsedSec * 0.68 + i / count) % 1;
          activeSingularity.curve.getPoint(t, pt);
          const swirl = Math.sin(t * 14.0 + i) * 0.06 * (1 - t);
          posAttr.setXYZ(i, pt.x + swirl, pt.y + swirl * 0.6, pt.z);
        }
        posAttr.needsUpdate = true;
      }
    }

    // Камера: баланс левого заголовка, скролл-облёт и подлёт к выбранной Чёрной дыре
    const sp = this.cameraState.scrollProgress;
    const scrollCenterX = (1 - sp) * this.cameraState.desktopShiftX;
    const scrollLiftY = sp * 1.1;
    const scrollPushZ = -sp * 1.25;

    const targetX =
      scrollCenterX +
      this.cameraState.focusOffsetX +
      this.cameraState.diveX +
      this.pointerX * 0.52 * this.motionMultiplier;
    const targetY =
      0.45 +
      scrollLiftY +
      this.cameraState.focusOffsetY +
      this.cameraState.diveY +
      this.pointerY * 0.3 * this.motionMultiplier;
    const targetZ =
      this.cameraState.baseZ +
      scrollPushZ +
      this.cameraState.menuPullbackZ +
      this.cameraState.entryOffsetZ +
      this.cameraState.diveZ;

    this.camera.position.x += (targetX - this.camera.position.x) * lerpRate;
    this.camera.position.y += (targetY - this.camera.position.y) * lerpRate;
    this.camera.position.z += (targetZ - this.camera.position.z) * lerpRate;
    this.camera.lookAt(
      scrollCenterX * 0.42 + this.cameraState.focusOffsetX * 0.55 + this.cameraState.diveX,
      0.1 + this.cameraState.focusOffsetY * 0.4 + this.cameraState.diveY,
      -sp * 0.8 + this.cameraState.diveZ * 0.35,
    );
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    this.threeScene.remove(this.rootGroup);
    this.registry.releaseOwner(`scene:${this.id}`);
    this.nebulaMat = null;
    this.starMat = null;
    this.coronaMat = null;
    this.flareMaterials = [];
    this.starLight = null;
    this.starMesh = null;
    this.accretionCloud = null;
    this.infallPoints = null;
    this.infallList = [];
    this.starfield = null;
    this.cometStream = null;
    this.cometStreamMat = null;
    this.singularities.clear();
    this.state = 'DISPOSED';
  }
}
