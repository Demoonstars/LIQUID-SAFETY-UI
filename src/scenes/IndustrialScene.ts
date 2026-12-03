import gsap from 'gsap';
import * as THREE from 'three';
import type {
  QualityProfile,
  SceneContract,
  SceneId,
  SceneLifecycleState,
} from '@/core/contracts/engine';
import type { ScenarioRunState } from '@/core/contracts/scenario';
import {
  createArchitecturalConcreteTextures,
  createBrushedMetalTextures,
  createDarkWoodTextures,
  createJournalCoverTexture,
  createOpenJournalTexture,
  createSoftParticleTexture,
  createWorksitePlanTexture,
} from '@/engine/ProceduralTextures';
import type { ResourceRegistry } from '@/engine/ResourceRegistry';

function createLampBeamConeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffd28a) },
      uOpacity: { value: 0.22 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        // Плавное затухание сверху вниз и мягкие края конуса (без жёстких треугольных граней)
        float vertical = smoothstep(0.0, 0.55, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
        float softEdge = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.35);
        float alpha = vertical * softEdge * uOpacity;
        gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.35));
      }
    `,
  });
}

export class IndustrialScene implements SceneContract {
  readonly id: SceneId = 'industrial';
  state: SceneLifecycleState = 'UNLOADED';

  readonly threeScene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);

  private readonly registry: ResourceRegistry;
  private readonly rootGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec = new THREE.Vector2();

  private lampSpotLight: THREE.SpotLight | null = null;
  private lampBulbMat: THREE.MeshStandardMaterial | null = null;
  private planGroup: THREE.Group | null = null;
  private planMat: THREE.MeshStandardMaterial | null = null;
  private helmetGroup: THREE.Group | null = null;
  private helmetMat: THREE.MeshPhysicalMaterial | null = null;
  private tabletGroup: THREE.Group | null = null;
  private tabletScreenMat: THREE.MeshStandardMaterial | null = null;
  private dustPoints: THREE.Points | null = null;
  private interactiveRoots: THREE.Object3D[] = [];

  private hoveredObjectId: string | null = null;

  private readonly cameraState = {
    baseZ: 4.15,
    menuPullbackZ: 0,
    entryOffsetZ: 0,
  };

  private pointerX = 0;
  private pointerY = 0;
  private elapsedSec = 0;
  private motionMultiplier = 1;

  private zoneChecked = false;
  private ppeChecked = false;
  private resolved = false;

  constructor(registry: ResourceRegistry) {
    this.registry = registry;
    this.threeScene.background = new THREE.Color(0x070a0f);
    this.threeScene.fog = new THREE.FogExp2(0x070a0f, 0.085);
    this.camera.position.set(0.15, 2.38, this.cameraState.baseZ);
    this.camera.lookAt(0, 1.02, -0.1);
  }

  setEnvironmentMap(texture: THREE.Texture | null): void {
    this.threeScene.environment = texture;
  }

  setPointerNormalized(nx: number, ny: number): void {
    this.pointerX = Math.max(-1, Math.min(1, nx));
    this.pointerY = Math.max(-1, Math.min(1, ny));
  }

  setMotionAllowed(allowed: boolean): void {
    this.motionMultiplier = allowed ? 1 : 0;
  }

  setMenuOpen(open: boolean): void {
    gsap.killTweensOf(this.cameraState, 'menuPullbackZ');
    const targetZ = open ? 1.4 : 0;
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

  syncScenarioState(run: ScenarioRunState | null): void {
    this.zoneChecked = Boolean(run?.flags.includes('zone_checked'));
    this.ppeChecked = Boolean(run?.flags.includes('ppe_checked'));
    this.resolved = Boolean(run?.flags.includes('reported') || run?.outcome === 'success');
  }

  pickObject(ndcX: number, ndcY: number): string | null {
    if (this.state !== 'ACTIVE' || this.interactiveRoots.length === 0) return null;

    this.pointerVec.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.pointerVec, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactiveRoots, true);

    for (const hit of hits) {
      let current: THREE.Object3D | null = hit.object;
      while (current) {
        const objId = current.userData['scenarioObjectId'];
        if (typeof objId === 'string') {
          return objId;
        }
        current = current.parent;
      }
    }
    return null;
  }

  updateHoverAt(ndcX: number, ndcY: number): string | null {
    this.hoveredObjectId = this.pickObject(ndcX, ndcY);
    return this.hoveredObjectId;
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

    // 1. Текстуры кабинета: тёмное дерево, стена, металл, журналы и схема участка
    const woodTex = this.registry.acquire(
      'office:woodTex',
      owner,
      'texture',
      3 * 512 * 512 * 4,
      () => createDarkWoodTextures(512),
      (t) => t.dispose(),
    );
    const wallTex = this.registry.acquire(
      'office:wallTex',
      owner,
      'texture',
      3 * 512 * 512 * 4,
      () => createArchitecturalConcreteTextures(512, 3, 2),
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
    const openJournalTex = this.registry.acquire(
      'office:openJournalTex',
      owner,
      'texture',
      1024 * 512 * 4,
      () => createOpenJournalTexture(),
      (t) => t.dispose(),
    );
    const coverIntroTex = this.registry.acquire(
      'office:coverIntroTex',
      owner,
      'texture',
      512 * 640 * 4,
      () => createJournalCoverTexture('ВВОДНЫЙ ИНСТРУКТАЖ', 'Журнал регистрации'),
      (t) => t.dispose(),
    );
    const coverSppTex = this.registry.acquire(
      'office:coverSppTex',
      owner,
      'texture',
      512 * 640 * 4,
      () => createJournalCoverTexture('НОРМЫ ВЫДАЧИ СИЗ', 'Инструкции и учёт'),
      (t) => t.dispose(),
    );
    const planTex = this.registry.acquire(
      'office:planTex',
      owner,
      'texture',
      512 * 384 * 4,
      () => createWorksitePlanTexture(),
      (t) => t.dispose(),
    );

    // 2. Приглушённый свет тёмной комнаты + главный тёплый прожектор настольной лампы
    const roomAmbient = new THREE.HemisphereLight(0x3a5478, 0x090b10, 0.36);
    const windowRim = new THREE.DirectionalLight(0x5280b8, 0.42);
    windowRim.position.set(4.5, 4.2, -3.5);

    this.lampSpotLight = new THREE.SpotLight(0xffcf82, 22, 11, Math.PI * 0.34, 0.62, 1.65);
    this.lampSpotLight.position.set(-1.35, 2.24, -0.36);
    this.lampSpotLight.target.position.set(-0.08, 0.96, 0.02);
    this.lampSpotLight.castShadow = profile.effects.dynamicShadows !== 'none';
    this.lampSpotLight.shadow.mapSize.set(1024, 1024);
    this.lampSpotLight.shadow.bias = -0.0004;

    // Мягкий отражённый свет от столешницы вверх на страницы и каску
    const bounceLight = new THREE.PointLight(0xffb85c, 2.4, 4.5, 1.8);
    bounceLight.position.set(-0.15, 1.32, 0.15);

    this.rootGroup.add(
      roomAmbient,
      windowRim,
      this.lampSpotLight,
      this.lampSpotLight.target,
      bounceLight,
    );

    // 3. Общие PBR-материалы кабинета
    const woodMat = this.registry.acquire(
      'office:woodMat',
      owner,
      'material',
      2048,
      () =>
        new THREE.MeshStandardMaterial({
          map: woodTex.map,
          bumpMap: woodTex.bumpMap,
          bumpScale: 0.014,
          roughnessMap: woodTex.roughnessMap,
          roughness: 0.44,
          metalness: 0.08,
          envMapIntensity: 0.75,
        }),
      (m) => m.dispose(),
    );
    const darkMetalMat = this.registry.acquire(
      'office:darkMetalMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          map: metalTex.map,
          color: 0x262f3b,
          roughness: 0.36,
          metalness: 0.84,
        }),
      (m) => m.dispose(),
    );
    const brassMat = this.registry.acquire(
      'office:brassMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xdca958,
          roughness: 0.26,
          metalness: 0.9,
          envMapIntensity: 1.35,
        }),
      (m) => m.dispose(),
    );
    const leatherMat = this.registry.acquire(
      'office:leatherMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x161b24,
          roughness: 0.62,
          metalness: 0.12,
        }),
      (m) => m.dispose(),
    );
    const roomWallMat = this.registry.acquire(
      'office:roomWallMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          map: wallTex.map,
          bumpMap: wallTex.bumpMap,
          bumpScale: 0.02,
          roughness: 0.9,
          metalness: 0.05,
          color: 0x1e2530,
        }),
      (m) => m.dispose(),
    );

    // 4. Комната: тёмный пол и задняя стена кабинета
    const roomFloorGeo = this.registry.acquire(
      'office:floorGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.PlaneGeometry(18, 18),
      (g) => g.dispose(),
    );
    const roomFloor = new THREE.Mesh(roomFloorGeo, roomWallMat);
    roomFloor.rotation.x = -Math.PI / 2;
    roomFloor.receiveShadow = true;

    const backWallGeo = this.registry.acquire(
      'office:backWallGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.PlaneGeometry(18, 9),
      (g) => g.dispose(),
    );
    const backWall = new THREE.Mesh(backWallGeo, roomWallMat);
    backWall.position.set(0, 4.5, -2.6);
    backWall.receiveShadow = true;
    this.rootGroup.add(roomFloor, backWall);

    // 5. Рабочий стол специалиста (широкая столешница, мягкий настольный бювар, металлические опоры)
    const deskTopGeo = this.registry.acquire(
      'office:deskTopGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(4.2, 0.11, 2.05),
      (g) => g.dispose(),
    );
    const deskTop = new THREE.Mesh(deskTopGeo, woodMat);
    deskTop.position.set(0, 0.92, 0);
    deskTop.receiveShadow = true;
    deskTop.castShadow = true;

    const blotterGeo = this.registry.acquire(
      'office:blotterGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(1.75, 0.012, 1.05),
      (g) => g.dispose(),
    );
    const blotter = new THREE.Mesh(blotterGeo, leatherMat);
    blotter.position.set(0.05, 0.98, 0.08);
    blotter.receiveShadow = true;

    const legGeo = this.registry.acquire(
      'office:legGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(0.09, 0.88, 1.72),
      (g) => g.dispose(),
    );
    const leftLeg = new THREE.Mesh(legGeo, darkMetalMat);
    leftLeg.position.set(-1.85, 0.44, 0);
    const rightLeg = new THREE.Mesh(legGeo, darkMetalMat);
    rightLeg.position.set(1.85, 0.44, 0);

    this.rootGroup.add(deskTop, blotter, leftLeg, rightLeg);

    // 6. Эргономичное офисное кресло за столом (визуальный силуэт кабинета)
    this.buildOfficeChair(owner, leatherMat, darkMetalMat);

    // 7. Шарнирная настольная лампа с тёплым плафоном, HDR-лампой и объёмным конусом света
    this.buildDeskLamp(owner, darkMetalMat, brassMat);

    // 8. Центр внимания под лампой — Раскрытый «Журнал регистрации инструктажей» + стопка журналов + ручка
    this.buildSafetyJournals(owner, openJournalTex, coverIntroTex, coverSppTex, brassMat, leatherMat);

    // 9. Три интерактивных объекта тренажёра на столе (схема, каска, планшет допуска)
    this.buildInteractiveDeskObjects(owner, planTex, darkMetalMat, brassMat);

    // 10. Медленные золотые пылинки в луче настольной лампы
    this.rebuildDustMotes(profile);

    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  private buildOfficeChair(
    owner: string,
    leatherMat: THREE.MeshStandardMaterial,
    metalMat: THREE.MeshStandardMaterial,
  ): void {
    const chair = new THREE.Group();
    chair.position.set(0.28, 0, -1.18);
    chair.rotation.y = -0.24;

    const seatGeo = this.registry.acquire(
      'office:chairSeatGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(0.92, 0.12, 0.86),
      (g) => g.dispose(),
    );
    const backGeo = this.registry.acquire(
      'office:chairBackGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(0.86, 1.18, 0.11),
      (g) => g.dispose(),
    );
    const stemGeo = this.registry.acquire(
      'office:chairStemGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.055, 0.065, 0.56, 16),
      (g) => g.dispose(),
    );
    const starLegGeo = this.registry.acquire(
      'office:chairStarGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(0.75, 0.05, 0.06),
      (g) => g.dispose(),
    );

    const seat = new THREE.Mesh(seatGeo, leatherMat);
    seat.position.y = 0.62;
    const backrest = new THREE.Mesh(backGeo, leatherMat);
    backrest.position.set(0, 1.24, -0.38);
    backrest.rotation.x = -0.09;
    const stem = new THREE.Mesh(stemGeo, metalMat);
    stem.position.y = 0.32;

    chair.add(seat, backrest, stem);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(starLegGeo, metalMat);
      spoke.position.set(Math.cos(a) * 0.25, 0.06, Math.sin(a) * 0.25);
      spoke.rotation.y = -a;
      chair.add(spoke);
    }

    this.rootGroup.add(chair);
  }

  private buildDeskLamp(
    owner: string,
    metalMat: THREE.MeshStandardMaterial,
    brassMat: THREE.MeshStandardMaterial,
  ): void {
    const lamp = new THREE.Group();
    lamp.position.set(-1.58, 0.975, -0.52);

    const baseGeo = this.registry.acquire(
      'office:lampBaseGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.CylinderGeometry(0.24, 0.27, 0.06, 28),
      (g) => g.dispose(),
    );
    const arm1Geo = this.registry.acquire(
      'office:lampArm1Geo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.024, 0.026, 0.92, 12),
      (g) => g.dispose(),
    );
    const arm2Geo = this.registry.acquire(
      'office:lampArm2Geo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.02, 0.022, 0.78, 12),
      (g) => g.dispose(),
    );
    const jointGeo = this.registry.acquire(
      'office:lampJointGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.SphereGeometry(0.048, 16, 16),
      (g) => g.dispose(),
    );
    const shadeGeo = this.registry.acquire(
      'office:lampShadeGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.ConeGeometry(0.32, 0.34, 32, 1, true),
      (g) => g.dispose(),
    );
    const bulbGeo = this.registry.acquire(
      'office:lampBulbGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.SphereGeometry(0.085, 20, 16),
      (g) => g.dispose(),
    );
    const beamConeGeo = this.registry.acquire(
      'office:lampBeamGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.CylinderGeometry(0.22, 1.32, 1.52, 32, 1, true),
      (g) => g.dispose(),
    );

    this.lampBulbMat = this.registry.acquire(
      'office:lampBulbMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xfff5db,
          emissive: 0xffc970,
          emissiveIntensity: 3.1,
          roughness: 0.15,
        }),
      (m) => m.dispose(),
    );
    const beamMat = this.registry.acquire(
      'office:lampBeamMat',
      owner,
      'material',
      1024,
      () => createLampBeamConeMaterial(),
      (m) => m.dispose(),
    );

    const base = new THREE.Mesh(baseGeo, metalMat);
    base.position.y = 0.03;

    const arm1 = new THREE.Mesh(arm1Geo, metalMat);
    arm1.position.set(-0.08, 0.47, -0.05);
    arm1.rotation.z = 0.2;

    const elbow = new THREE.Mesh(jointGeo, brassMat);
    elbow.position.set(-0.17, 0.92, -0.05);

    const arm2 = new THREE.Mesh(arm2Geo, metalMat);
    arm2.position.set(0.14, 1.18, 0.06);
    arm2.rotation.z = -0.92;
    arm2.rotation.y = -0.3;

    const headGroup = new THREE.Group();
    headGroup.position.set(0.42, 1.32, 0.18);
    headGroup.rotation.set(0.22, 0.18, 0.42);

    const shade = new THREE.Mesh(shadeGeo, metalMat);
    const shadeRim = new THREE.Mesh(
      this.registry.acquire(
        'office:shadeRimGeo',
        owner,
        'geometry',
        1024,
        () => new THREE.TorusGeometry(0.32, 0.012, 10, 36),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    shadeRim.rotation.x = Math.PI / 2;
    shadeRim.position.y = -0.17;

    const bulb = new THREE.Mesh(bulbGeo, this.lampBulbMat);
    bulb.position.y = -0.07;

    const beamCone = new THREE.Mesh(beamConeGeo, beamMat);
    beamCone.position.y = -0.88;

    headGroup.add(shade, shadeRim, bulb, beamCone);
    lamp.add(base, arm1, elbow, arm2, headGroup);
    this.rootGroup.add(lamp);
  }

  private buildSafetyJournals(
    owner: string,
    openJournalTex: THREE.CanvasTexture,
    coverIntroTex: THREE.CanvasTexture,
    coverSppTex: THREE.CanvasTexture,
    brassMat: THREE.MeshStandardMaterial,
    leatherMat: THREE.MeshStandardMaterial,
  ): void {
    // 1. Раскрытый «Журнал регистрации инструктажей» прямо под светом лампы
    const journalGroup = new THREE.Group();
    journalGroup.position.set(-0.04, 0.992, 0.06);
    journalGroup.rotation.y = 0.08;

    const coverBackGeo = this.registry.acquire(
      'office:openCoverGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(1.18, 0.022, 0.66),
      (g) => g.dispose(),
    );
    const pagesGeo = this.registry.acquire(
      'office:openPagesGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(1.12, 0.028, 0.62),
      (g) => g.dispose(),
    );
    const pagesMat = this.registry.acquire(
      'office:openPagesMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          map: openJournalTex,
          roughness: 0.78,
          metalness: 0.02,
        }),
      (m) => m.dispose(),
    );
    const coverBack = new THREE.Mesh(coverBackGeo, leatherMat);
    coverBack.castShadow = true;
    coverBack.receiveShadow = true;

    const pages = new THREE.Mesh(pagesGeo, pagesMat);
    pages.position.y = 0.02;
    pages.receiveShadow = true;

    // Красная ленточка-закладка
    const ribbonGeo = this.registry.acquire(
      'office:ribbonGeo',
      owner,
      'geometry',
      512,
      () => new THREE.BoxGeometry(0.022, 0.005, 0.72),
      (g) => g.dispose(),
    );
    const ribbonMat = this.registry.acquire(
      'office:ribbonMat',
      owner,
      'material',
      256,
      () => new THREE.MeshStandardMaterial({ color: 0xb8332a, roughness: 0.6 }),
      (m) => m.dispose(),
    );
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbon.position.set(0.01, 0.036, 0.04);

    // Авторучка с латунным клипом, лежащая поверх журнала
    const penGeo = this.registry.acquire(
      'office:penGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.012, 0.009, 0.34, 12),
      (g) => g.dispose(),
    );
    const pen = new THREE.Mesh(penGeo, brassMat);
    pen.rotation.set(Math.PI / 2, 0, -0.58);
    pen.position.set(0.32, 0.048, 0.14);

    journalGroup.add(coverBack, pages, ribbon, pen);
    this.rootGroup.add(journalGroup);

    // 2. Стопка закрытых журналов инструктажей слева-сзади на столе
    const bookGeo = this.registry.acquire(
      'office:closedBookGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(0.56, 0.06, 0.72),
      (g) => g.dispose(),
    );
    const introMat = this.registry.acquire(
      'office:introCoverMat',
      owner,
      'material',
      512,
      () => new THREE.MeshStandardMaterial({ map: coverIntroTex, roughness: 0.64 }),
      (m) => m.dispose(),
    );
    const sppMat = this.registry.acquire(
      'office:sppCoverMat',
      owner,
      'material',
      512,
      () => new THREE.MeshStandardMaterial({ map: coverSppTex, roughness: 0.64 }),
      (m) => m.dispose(),
    );

    const bookBottom = new THREE.Mesh(bookGeo, sppMat);
    bookBottom.position.set(-0.96, 1.005, -0.45);
    bookBottom.rotation.y = 0.24;
    bookBottom.castShadow = true;
    bookBottom.receiveShadow = true;

    const bookTop = new THREE.Mesh(bookGeo, introMat);
    bookTop.position.set(-0.93, 1.066, -0.43);
    bookTop.rotation.y = 0.12;
    bookTop.castShadow = true;
    bookTop.receiveShadow = true;

    this.rootGroup.add(bookBottom, bookTop);
  }

  private buildInteractiveDeskObjects(
    owner: string,
    planTex: THREE.CanvasTexture,
    metalMat: THREE.MeshStandardMaterial,
    brassMat: THREE.MeshStandardMaterial,
  ): void {
    // 1. Инженерная схема опасных зон участка (obj-barrier)
    const planGeo = this.registry.acquire(
      'office:planGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(0.76, 0.012, 0.56),
      (g) => g.dispose(),
    );
    this.planMat = this.registry.acquire(
      'office:planMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          map: planTex,
          emissive: 0xd99b26,
          emissiveIntensity: 0.12,
          roughness: 0.58,
        }),
      (m) => m.dispose(),
    );
    this.planGroup = new THREE.Group();
    this.planGroup.userData['scenarioObjectId'] = 'obj-barrier';
    const planSheet = new THREE.Mesh(planGeo, this.planMat);
    planSheet.receiveShadow = true;
    this.planGroup.add(planSheet);
    this.planGroup.position.set(-1.12, 0.985, 0.34);
    this.planGroup.rotation.y = 0.22;
    this.rootGroup.add(this.planGroup);

    // 2. Глянцевая защитная каска на краю стола (obj-helmet)
    const helmetDomeGeo = this.registry.acquire(
      'office:helmetDomeGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.SphereGeometry(0.28, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56),
      (g) => g.dispose(),
    );
    const helmetBrimGeo = this.registry.acquire(
      'office:helmetBrimGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.CylinderGeometry(0.31, 0.33, 0.032, 32),
      (g) => g.dispose(),
    );
    const helmetRibGeo = this.registry.acquire(
      'office:helmetRibGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(0.06, 0.04, 0.44),
      (g) => g.dispose(),
    );
    this.helmetMat = this.registry.acquire(
      'office:helmetMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0xf0b234,
          emissive: 0xd99b26,
          emissiveIntensity: 0.12,
          roughness: 0.16,
          metalness: 0.1,
          clearcoat: 1.0,
          clearcoatRoughness: 0.1,
        }),
      (m) => m.dispose(),
    );

    this.helmetGroup = new THREE.Group();
    this.helmetGroup.userData['scenarioObjectId'] = 'obj-helmet';
    const dome = new THREE.Mesh(helmetDomeGeo, this.helmetMat);
    dome.castShadow = true;
    const brim = new THREE.Mesh(helmetBrimGeo, this.helmetMat);
    brim.position.y = -0.03;
    const rib = new THREE.Mesh(helmetRibGeo, this.helmetMat);
    rib.position.y = 0.26;
    this.helmetGroup.add(dome, brim, rib);
    this.helmetGroup.position.set(1.24, 1.02, 0.18);
    this.helmetGroup.rotation.y = -0.62;
    this.rootGroup.add(this.helmetGroup);

    // 3. Планшет связи с руководителем и наряда-допуска (obj-supervisor)
    const bodyGeo = this.registry.acquire(
      'office:tabletBodyGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(0.68, 0.028, 0.46),
      (g) => g.dispose(),
    );
    const screenGeo = this.registry.acquire(
      'office:tabletScreenGeo',
      owner,
      'geometry',
      512,
      () => new THREE.PlaneGeometry(0.6, 0.38),
      (g) => g.dispose(),
    );
    this.tabletScreenMat = this.registry.acquire(
      'office:tabletScreenMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x35c989,
          emissive: 0x35c989,
          emissiveIntensity: 1.2,
          roughness: 0.18,
        }),
      (m) => m.dispose(),
    );

    this.tabletGroup = new THREE.Group();
    this.tabletGroup.userData['scenarioObjectId'] = 'obj-supervisor';
    const tabletBody = new THREE.Mesh(bodyGeo, metalMat);
    tabletBody.castShadow = true;
    const tabletScreen = new THREE.Mesh(screenGeo, this.tabletScreenMat);
    tabletScreen.rotation.x = -Math.PI / 2;
    tabletScreen.position.y = 0.016;
    const stand = new THREE.Mesh(
      this.registry.acquire(
        'office:tabletStandGeo',
        owner,
        'geometry',
        512,
        () => new THREE.BoxGeometry(0.28, 0.06, 0.12),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    stand.position.set(0, -0.025, -0.14);

    this.tabletGroup.add(tabletBody, tabletScreen, stand);
    this.tabletGroup.position.set(0.95, 1.07, -0.45);
    this.tabletGroup.rotation.set(0.28, -0.42, 0);
    this.rootGroup.add(this.tabletGroup);

    this.interactiveRoots = [this.planGroup, this.helmetGroup, this.tabletGroup];
  }

  private rebuildDustMotes(profile: QualityProfile): void {
    const owner = `scene:${this.id}`;
    if (this.dustPoints) {
      this.rootGroup.remove(this.dustPoints);
      this.registry.release('office:dustGeo', owner);
      this.registry.release('office:dustMat', owner);
      this.dustPoints = null;
    }

    const count = Math.round(90 * Math.max(0.2, profile.effects.particleDensity));
    if (count <= 0) return;

    const tex = this.registry.acquire(
      'shared:softParticleTex',
      owner,
      'texture',
      64 * 64 * 4,
      () => createSoftParticleTexture(64),
      (t) => t.dispose(),
    );

    const geo = this.registry.acquire(
      'office:dustGeo',
      owner,
      'geometry',
      count * 12,
      () => {
        const g = new THREE.BufferGeometry();
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          const i3 = i * 3;
          // Пылинки сконцентрированы внутри конуса света над столом
          pos[i3] = -1.1 + Math.random() * 2.1;
          pos[i3 + 1] = 1.05 + Math.random() * 1.45;
          pos[i3 + 2] = -0.65 + Math.random() * 1.3;
        }
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        return g;
      },
      (g) => g.dispose(),
    );
    const mat = this.registry.acquire(
      'office:dustMat',
      owner,
      'material',
      512,
      () =>
        new THREE.PointsMaterial({
          map: tex,
          color: 0xffe4ad,
          size: 0.055,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      (m) => m.dispose(),
    );

    this.dustPoints = new THREE.Points(geo, mat);
    this.rootGroup.add(this.dustPoints);
  }

  activate(): void {
    if (this.state === 'READY' || this.state === 'SUSPENDED') {
      this.state = 'ACTIVE';
      gsap.killTweensOf(this.cameraState, 'entryOffsetZ');
      if (this.motionMultiplier > 0) {
        this.cameraState.entryOffsetZ = 1.25;
        gsap.to(this.cameraState, {
          entryOffsetZ: 0,
          duration: 0.95,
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
    this.hoveredObjectId = null;
    if (this.state === 'ACTIVE' || this.state === 'SUSPENDED') {
      this.state = 'READY';
    }
  }

  applyQuality(profile: QualityProfile): void {
    if (this.state === 'UNLOADED' || this.state === 'DISPOSED') return;
    if (this.lampSpotLight) {
      this.lampSpotLight.castShadow = profile.effects.dynamicShadows !== 'none';
    }
    this.rebuildDustMotes(profile);
  }

  resize(width: number, height: number, _dpr: number): void {
    const safeHeight = Math.max(1, height);
    this.camera.aspect = width / safeHeight;
    const isPortrait = this.camera.aspect < 0.85;
    this.cameraState.baseZ = isPortrait ? 5.65 : 4.15;
    this.camera.updateProjectionMatrix();
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;

    // Живое едва заметное теплое «дыхание» лампы накаливания
    if (this.lampSpotLight) {
      this.lampSpotLight.intensity = 22 + Math.sin(this.elapsedSec * 2.1) * 0.65;
    }

    // Медленное парение пылинок в световом луче
    if (this.dustPoints && dt > 0) {
      const attr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i += 1) {
        let y = attr.getY(i) + dt * (0.04 + (i % 5) * 0.008);
        const x = attr.getX(i) + Math.sin(this.elapsedSec * 0.7 + i) * dt * 0.025;
        if (y > 2.55) y = 1.04;
        attr.setXY(i, x, y);
      }
      attr.needsUpdate = true;
    }

    const lerpRate = Math.min(1, deltaTimeSec * 6);

    if (this.planGroup && this.planMat) {
      const hovered = this.hoveredObjectId === 'obj-barrier';
      const targetY = hovered ? 1.03 : 0.985;
      this.planGroup.position.y += (targetY - this.planGroup.position.y) * lerpRate;
      this.planMat.emissive.setHex(
        this.resolved ? 0x45c486 : this.zoneChecked ? 0xf06565 : 0xd99b26,
      );
      this.planMat.emissiveIntensity = hovered ? 0.52 : 0.14;
    }

    if (this.helmetGroup && this.helmetMat) {
      const hovered = this.hoveredObjectId === 'obj-helmet';
      const targetY = hovered ? 1.09 : 1.02;
      this.helmetGroup.position.y += (targetY - this.helmetGroup.position.y) * lerpRate;
      this.helmetMat.emissive.setHex(
        this.resolved ? 0x45c486 : this.ppeChecked ? 0xf06565 : 0xd99b26,
      );
      this.helmetMat.emissiveIntensity = hovered ? 0.55 : 0.12;
    }

    if (this.tabletGroup && this.tabletScreenMat) {
      const hovered = this.hoveredObjectId === 'obj-supervisor';
      const targetY = hovered ? 1.12 : 1.07;
      this.tabletGroup.position.y += (targetY - this.tabletGroup.position.y) * lerpRate;
      this.tabletScreenMat.emissiveIntensity = hovered ? 2.1 : this.resolved ? 1.65 : 1.15;
    }

    const targetX = 0.15 + this.pointerX * 0.42 * this.motionMultiplier;
    const targetY = 2.38 + this.pointerY * 0.22 * this.motionMultiplier;
    const targetZ =
      this.cameraState.baseZ + this.cameraState.menuPullbackZ + this.cameraState.entryOffsetZ;

    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, deltaTimeSec * 4.5);
    this.camera.lookAt(0, 1.04, -0.05);
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    this.threeScene.remove(this.rootGroup);
    this.registry.releaseOwner(`scene:${this.id}`);
    this.lampSpotLight = null;
    this.lampBulbMat = null;
    this.planGroup = null;
    this.planMat = null;
    this.helmetGroup = null;
    this.helmetMat = null;
    this.tabletGroup = null;
    this.tabletScreenMat = null;
    this.dustPoints = null;
    this.interactiveRoots = [];
    this.hoveredObjectId = null;
    this.state = 'DISPOSED';
  }
}
