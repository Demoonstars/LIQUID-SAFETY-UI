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
  createStarCoronaMaterial,
  type AccretionDiskUniforms,
  type DeepSpaceUniforms,
  type GenesisStarUniforms,
  type PhotonRingUniforms,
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

/**
 * 5 гравитационных порталов, расположенных объёмно в 3D-пространстве (разная глубина и высота).
 */
const SINGULARITIES: readonly SingularityMeta[] = [
  {
    directionId: 'occupational-safety',
    pos: [-4.4, 1.35, -3.4],
    tiltX: 1.18,
    tiltZ: 0.28,
    color: DIRECTION_COLORS['occupational-safety'],
  },
  {
    directionId: 'fire-safety',
    pos: [-2.15, -1.25, -4.8],
    tiltX: 1.24,
    tiltZ: -0.22,
    color: DIRECTION_COLORS['fire-safety'],
  },
  {
    directionId: 'electrical-safety',
    pos: [0.35, 2.35, -5.6],
    tiltX: 1.15,
    tiltZ: 0.12,
    color: DIRECTION_COLORS['electrical-safety'],
  },
  {
    directionId: 'first-aid',
    pos: [3.4, -1.15, -4.1],
    tiltX: 1.22,
    tiltZ: 0.3,
    color: DIRECTION_COLORS['first-aid'],
  },
  {
    directionId: 'civil-defense',
    pos: [4.85, 1.2, -3.1],
    tiltX: 1.14,
    tiltZ: -0.26,
    color: DIRECTION_COLORS['civil-defense'],
  },
];

interface SingularityInstance {
  readonly meta: SingularityMeta;
  readonly group: THREE.Group;
  readonly diskMat: THREE.ShaderMaterial;
  readonly photonMat: THREE.ShaderMaterial;
  readonly diskMesh: THREE.Mesh;
  readonly curve: THREE.QuadraticBezierCurve3;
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
  private starLight: THREE.PointLight | null = null;

  private starMesh: THREE.Mesh | null = null;
  private accretionCloud: THREE.Points | null = null;
  private starfield: THREE.Points | null = null;
  private cometStream: THREE.Points | null = null;
  private cometStreamMat: THREE.PointsMaterial | null = null;

  private readonly singularities = new Map<DirectionId, SingularityInstance>();

  private targetAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private currentAccentColor = new THREE.Color(DIRECTION_COLORS.neutral);
  private highlightedDirection: DirectionId | null = null;

  private readonly cameraState = {
    baseZ: 9.2,
    desktopShiftX: -1.85,
    menuPullbackZ: 0,
    focusOffsetX: 0,
    focusOffsetY: 0,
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
    this.camera.position.set(this.cameraState.desktopShiftX, 0.45, this.cameraState.baseZ);
    this.camera.lookAt(0, 0.1, 0);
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

    const target = directionId ? this.singularities.get(directionId) : null;
    const targetX = target ? target.meta.pos[0] * 0.24 : 0;
    const targetY = target ? target.meta.pos[1] * 0.22 : 0;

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
    gsap.killTweensOf(this.cameraState, 'diveOffsetZ');
    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        diveOffsetZ: -2.4,
        duration: 0.5,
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

    // 1. Глубокий космический купол с туманностью
    const skyGeo = this.registry.acquire(
      'genesis:skyGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.SphereGeometry(72, 32, 24),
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

    // Освещение от самой звезды
    this.starLight = new THREE.PointLight(DIRECTION_COLORS.neutral, 4.2, 35, 1.3);
    this.rootGroup.add(this.starLight);

    // 2. Рождающаяся живая звезда (поверхность плазмы + звёздная корона)
    const starGeo = this.registry.acquire(
      'genesis:starGeo',
      owner,
      'geometry',
      65536,
      () => new THREE.IcosahedronGeometry(1.18, 5),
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
      () => new THREE.SphereGeometry(1.92, 36, 36),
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
    this.rootGroup.add(this.starGroup);

    // 3. Пять гравитационных порталов (Чёрные дыры с аккреционным диском и фотонным кольцом)
    this.buildSingularities(owner);

    // 4. Аккреционный диск рождения звезды (спиральные GPU-частицы), звёздное поле и кометный поток
    this.rebuildParticles(profile);

    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  private buildSingularities(owner: string): void {
    this.singularities.clear();

    const horizonGeo = this.registry.acquire(
      'genesis:bhHorizonGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.SphereGeometry(0.36, 28, 28),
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
      () => new THREE.SphereGeometry(0.45, 28, 28),
      (g) => g.dispose(),
    );
    const diskGeo = this.registry.acquire(
      'genesis:bhDiskGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(2.25, 2.25),
      (g) => g.dispose(),
    );

    SINGULARITIES.forEach((meta, idx) => {
      const group = new THREE.Group();
      group.position.set(meta.pos[0], meta.pos[1], meta.pos[2]);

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

      group.add(horizon, photonShell, diskMesh);
      this.rootGroup.add(group);

      const start = new THREE.Vector3(0, 0, 0);
      const end = new THREE.Vector3(meta.pos[0], meta.pos[1], meta.pos[2]);
      const mid = new THREE.Vector3(
        meta.pos[0] * 0.5,
        meta.pos[1] * 0.5 + 0.75,
        meta.pos[2] * 0.45 + 0.6,
      );
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);

      this.singularities.set(meta.directionId, {
        meta,
        group,
        diskMat,
        photonMat,
        diskMesh,
        curve,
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

    const density = Math.max(0.15, profile.effects.particleDensity);
    const particleTex = this.registry.acquire(
      'shared:softParticleTex',
      owner,
      'texture',
      64 * 64 * 4,
      () => createSoftParticleTexture(64),
      (t) => t.dispose(),
    );

    // 1. Спиральное облако рождения звезды (аккреционный диск космической пыли)
    const accCount = Math.round(1800 * density);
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
          const t = Math.pow(Math.random(), 1.35);
          const radius = 1.55 + t * 4.4;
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
          size: 0.14,
          vertexColors: true,
          transparent: true,
          opacity: 0.75,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      (m) => m.dispose(),
    );
    this.accretionCloud = new THREE.Points(accGeo, accMat);
    this.accretionCloud.rotation.set(0.32, 0, -0.18);
    this.starGroup.add(this.accretionCloud);

    // 2. Далёкое звёздное поле глубины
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
          const r = 18 + Math.random() * 40;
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
          opacity: 0.6,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      (m) => m.dispose(),
    );
    this.starfield = new THREE.Points(bgGeo, bgMat);
    this.rootGroup.add(this.starfield);

    // 3. Кометный поток энергии (включается ТОЛЬКО при наведении на карточку направления)
    const cometCount = 48;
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

  activate(): void {
    if (this.state === 'READY' || this.state === 'SUSPENDED') {
      this.state = 'ACTIVE';
      this.cameraState.diveOffsetZ = 0;
      gsap.killTweensOf(this.cameraState, 'entryOffsetZ');
      if (this.motionMultiplier > 0) {
        this.cameraState.entryOffsetZ = 2.4;
        gsap.to(this.cameraState, {
          entryOffsetZ: 0,
          duration: 1.15,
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
    this.cameraState.baseZ = isPortrait ? 11.4 : 9.2;
    this.cameraState.desktopShiftX = isPortrait ? 0 : -1.85;
    this.camera.updateProjectionMatrix();
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;

    const lerpRate = Math.min(1, deltaTimeSec * 4.5);
    this.currentAccentColor.lerp(this.targetAccentColor, lerpRate);

    if (this.starLight) {
      this.starLight.color.copy(this.currentAccentColor);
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
    }
    if (this.coronaMat) {
      const u = this.coronaMat.uniforms as StarCoronaUniforms;
      u.uTime.value = this.elapsedSec;
      u.uAccentColor.value.copy(this.currentAccentColor);
    }

    if (this.starMesh) {
      this.starMesh.rotation.y += dt * 0.14;
    }
    if (this.accretionCloud) {
      this.accretionCloud.rotation.y += dt * 0.085;
    }
    if (this.starfield) {
      this.starfield.rotation.y += dt * 0.006;
    }

    // Обновление 5 гравитационных порталов (Чёрных дыр)
    for (const [dirId, inst] of this.singularities.entries()) {
      const isFocused = this.highlightedDirection === dirId;
      const dUniforms = inst.diskMat.uniforms as AccretionDiskUniforms;
      const pUniforms = inst.photonMat.uniforms as PhotonRingUniforms;

      dUniforms.uTime.value = this.elapsedSec * (isFocused ? 1.85 : 1.0);
      const targetInt = isFocused ? 1.65 : 0.78;
      dUniforms.uIntensity.value += (targetInt - dUniforms.uIntensity.value) * lerpRate;
      pUniforms.uIntensity.value += (targetInt - pUniforms.uIntensity.value) * lerpRate;

      const targetScale = isFocused ? 1.28 : 0.94;
      const curScale = inst.group.scale.x;
      const nextScale = curScale + (targetScale - curScale) * lerpRate;
      inst.group.scale.setScalar(nextScale);
    }

    // Кометный поток к выбранной Чёрной дыре (полностью невидим в покое!)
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
          const t = (this.elapsedSec * 0.65 + i / count) % 1;
          activeSingularity.curve.getPoint(t, pt);
          const swirl = Math.sin(t * 14.0 + i) * 0.06 * (1 - t);
          posAttr.setXYZ(i, pt.x + swirl, pt.y + swirl * 0.6, pt.z);
        }
        posAttr.needsUpdate = true;
      }
    }

    // Плавный кинематографический облёт камеры при скролле и движении курсора
    const sp = this.cameraState.scrollProgress;
    const scrollCenterX = (1 - sp) * this.cameraState.desktopShiftX;
    const scrollLiftY = sp * 1.1;
    const scrollPushZ = -sp * 1.25;

    const targetX =
      scrollCenterX +
      this.cameraState.focusOffsetX +
      this.pointerX * 0.55 * this.motionMultiplier;
    const targetY =
      0.45 +
      scrollLiftY +
      this.cameraState.focusOffsetY +
      this.pointerY * 0.32 * this.motionMultiplier;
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
      scrollCenterX * 0.42 + this.cameraState.focusOffsetX * 0.55,
      0.1 + this.cameraState.focusOffsetY * 0.4,
      -sp * 0.8,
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
    this.starLight = null;
    this.starMesh = null;
    this.accretionCloud = null;
    this.starfield = null;
    this.cometStream = null;
    this.cometStreamMat = null;
    this.singularities.clear();
    this.state = 'DISPOSED';
  }
}
