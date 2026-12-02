import gsap from 'gsap';
import * as THREE from 'three';
import type {
  QualityProfile,
  SceneContract,
  SceneId,
  SceneLifecycleState,
} from '@/core/contracts/engine';
import type { ScenarioRunState } from '@/core/contracts/scenario';
import type { ResourceRegistry } from '@/engine/ResourceRegistry';
import {
  createArchitecturalFloorMaterial,
  type FloorUniforms,
} from '@/shaders/safetyShaders';

export class IndustrialScene implements SceneContract {
  readonly id: SceneId = 'industrial';
  state: SceneLifecycleState = 'UNLOADED';

  readonly threeScene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 80);

  private readonly registry: ResourceRegistry;
  private readonly rootGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec = new THREE.Vector2();

  private floorMaterial: THREE.ShaderMaterial | null = null;
  private barrierGroup: THREE.Group | null = null;
  private barrierMat: THREE.MeshStandardMaterial | null = null;
  private helmetGroup: THREE.Group | null = null;
  private helmetMat: THREE.MeshStandardMaterial | null = null;
  private terminalGroup: THREE.Group | null = null;
  private terminalMat: THREE.MeshStandardMaterial | null = null;
  private scanBeam: THREE.Mesh | null = null;
  private interactiveRoots: THREE.Object3D[] = [];

  private hoveredObjectId: string | null = null;

  private readonly cameraState = {
    baseZ: 8.6,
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
    this.threeScene.background = new THREE.Color(0x11151b);
    this.threeScene.fog = new THREE.FogExp2(0x11151b, 0.034);
    this.camera.position.set(0, 2.5, this.cameraState.baseZ);
    this.camera.lookAt(0, 1.1, 0);
  }

  setPointerNormalized(nx: number, ny: number): void {
    this.pointerX = Math.max(-1, Math.min(1, nx));
    this.pointerY = Math.max(-1, Math.min(1, ny));
  }

  setMotionAllowed(allowed: boolean): void {
    this.motionMultiplier = allowed ? 1 : 0;
    if (this.floorMaterial) {
      (this.floorMaterial.uniforms as FloorUniforms).uRippleStrength.value = allowed ? 0.8 : 0.0;
    }
  }

  setMenuOpen(open: boolean): void {
    gsap.killTweensOf(this.cameraState, 'menuPullbackZ');
    const targetZ = open ? 2.4 : 0;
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

  /**
   * Определяет, на какой интерактивный 3D-объект тренажёра направлен указатель.
   */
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

  async prepare(signal: AbortSignal, _profile: QualityProfile): Promise<void> {
    if (this.state !== 'UNLOADED' && this.state !== 'DISPOSED') return;
    this.state = 'PREPARING';

    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (signal.aborted) {
      this.dispose();
      return;
    }

    const owner = `scene:${this.id}`;

    // Индустриальное освещение
    const ambient = new THREE.HemisphereLight(0xc9d6e8, 0x181c22, 0.9);
    const overheadLight = new THREE.DirectionalLight(0xffe7c2, 1.5);
    overheadLight.position.set(4, 10, 5);
    const amberAccent = new THREE.PointLight(0xd99b26, 3.0, 15, 1.5);
    amberAccent.position.set(0, 3.2, -1);
    this.rootGroup.add(ambient, overheadLight, amberAccent);

    // Индустриальный пол с технической GLSL-сеткой
    const floorGeo = this.registry.acquire(
      'ind:floorGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(24, 24),
      (g) => g.dispose(),
    );
    this.floorMaterial = this.registry.acquire(
      'ind:floorShaderMat',
      owner,
      'material',
      2048,
      () => createArchitecturalFloorMaterial(0xd99b26, 0x161c24, 1.5),
      (m) => m.dispose(),
    );
    const floor = new THREE.Mesh(floorGeo, this.floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    this.rootGroup.add(floor);

    // Стальные фермы цеха (InstancedMesh)
    const beamGeo = this.registry.acquire(
      'ind:beamGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.BoxGeometry(0.35, 6.5, 0.35),
      (g) => g.dispose(),
    );
    const steelMat = this.registry.acquire(
      'ind:steelMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x2d3744,
          roughness: 0.42,
          metalness: 0.72,
        }),
      (m) => m.dispose(),
    );
    const frameCount = 8;
    const frames = new THREE.InstancedMesh(beamGeo, steelMat, frameCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < frameCount; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      dummy.position.set(side * 5.2, 3.25, -4 + row * 3);
      dummy.updateMatrix();
      frames.setMatrixAt(i, dummy.matrix);
    }
    frames.instanceMatrix.needsUpdate = true;
    this.rootGroup.add(frames);

    // Интерактивный объект 1: Временное ограждение участка (obj-barrier)
    const barrierGeo = this.registry.acquire(
      'ind:barrierGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(2.5, 0.95, 0.14),
      (g) => g.dispose(),
    );
    const postGeo = this.registry.acquire(
      'ind:postGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.06, 0.08, 1.15, 12),
      (g) => g.dispose(),
    );
    this.barrierMat = this.registry.acquire(
      'ind:barrierMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xd99b26,
          emissive: 0xd99b26,
          emissiveIntensity: 0.25,
          roughness: 0.38,
          metalness: 0.32,
        }),
      (m) => m.dispose(),
    );

    this.barrierGroup = new THREE.Group();
    this.barrierGroup.userData['scenarioObjectId'] = 'obj-barrier';
    const barrierPanel = new THREE.Mesh(barrierGeo, this.barrierMat);
    barrierPanel.position.y = 0.62;
    const leftPost = new THREE.Mesh(postGeo, steelMat);
    leftPost.position.set(-1.15, 0.58, 0);
    const rightPost = new THREE.Mesh(postGeo, steelMat);
    rightPost.position.set(1.15, 0.58, 0);
    this.barrierGroup.add(barrierPanel, leftPost, rightPost);
    this.barrierGroup.position.set(-2.3, 0, -0.4);
    this.barrierGroup.rotation.y = 0.52;
    this.rootGroup.add(this.barrierGroup);

    // Интерактивный объект 2: Стенд СИЗ и защитная каска с козырьком (obj-helmet)
    const pedestalGeo = this.registry.acquire(
      'ind:pedestalGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.CylinderGeometry(0.55, 0.65, 1.0, 24),
      (g) => g.dispose(),
    );
    const helmetGeo = this.registry.acquire(
      'ind:helmetGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.SphereGeometry(0.36, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
      (g) => g.dispose(),
    );
    const brimGeo = this.registry.acquire(
      'ind:brimGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.CylinderGeometry(0.41, 0.43, 0.045, 24),
      (g) => g.dispose(),
    );
    this.helmetMat = this.registry.acquire(
      'ind:helmetMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xf0b342,
          emissive: 0xd99b26,
          emissiveIntensity: 0.35,
          roughness: 0.25,
          metalness: 0.22,
        }),
      (m) => m.dispose(),
    );

    const pedestal = new THREE.Mesh(pedestalGeo, steelMat);
    pedestal.position.set(0, 0.5, 0.45);
    pedestal.userData['scenarioObjectId'] = 'obj-helmet';
    this.rootGroup.add(pedestal);

    this.helmetGroup = new THREE.Group();
    this.helmetGroup.userData['scenarioObjectId'] = 'obj-helmet';
    const helmetDome = new THREE.Mesh(helmetGeo, this.helmetMat);
    const helmetBrim = new THREE.Mesh(brimGeo, this.helmetMat);
    helmetBrim.position.y = -0.06;
    this.helmetGroup.add(helmetDome, helmetBrim);
    this.helmetGroup.position.set(0, 1.15, 0.45);
    this.rootGroup.add(this.helmetGroup);

    // Интерактивный объект 3: Терминал связи с руководителем (obj-supervisor)
    const terminalGeo = this.registry.acquire(
      'ind:terminalGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(0.78, 1.6, 0.35),
      (g) => g.dispose(),
    );
    const screenGeo = this.registry.acquire(
      'ind:screenGeo',
      owner,
      'geometry',
      512,
      () => new THREE.PlaneGeometry(0.58, 0.42),
      (g) => g.dispose(),
    );
    this.terminalMat = this.registry.acquire(
      'ind:terminalMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x222c38,
          emissive: 0x45c486,
          emissiveIntensity: 0.25,
          roughness: 0.35,
          metalness: 0.6,
        }),
      (m) => m.dispose(),
    );
    const screenMat = this.registry.acquire(
      'ind:screenMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshBasicMaterial({
          color: 0x45c486,
          transparent: true,
          opacity: 0.72,
        }),
      (m) => m.dispose(),
    );

    this.terminalGroup = new THREE.Group();
    this.terminalGroup.userData['scenarioObjectId'] = 'obj-supervisor';
    const terminalBody = new THREE.Mesh(terminalGeo, this.terminalMat);
    terminalBody.position.y = 0.8;
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(0, 1.15, 0.185);
    this.terminalGroup.add(terminalBody, screen);
    this.terminalGroup.position.set(2.35, 0, -0.3);
    this.terminalGroup.rotation.y = -0.38;
    this.rootGroup.add(this.terminalGroup);

    this.interactiveRoots = [this.barrierGroup, pedestal, this.helmetGroup, this.terminalGroup];

    // Сканирующий луч контроля рисков
    const scanGeo = this.registry.acquire(
      'ind:scanGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.PlaneGeometry(8.5, 0.06),
      (g) => g.dispose(),
    );
    const scanMat = this.registry.acquire(
      'ind:scanMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshBasicMaterial({
          color: 0xd99b26,
          transparent: true,
          opacity: 0.35,
          side: THREE.DoubleSide,
        }),
      (m) => m.dispose(),
    );
    this.scanBeam = new THREE.Mesh(scanGeo, scanMat);
    this.scanBeam.rotation.x = -Math.PI / 2;
    this.scanBeam.position.set(0, 0.03, 0);
    this.rootGroup.add(this.scanBeam);

    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  activate(): void {
    if (this.state === 'READY' || this.state === 'SUSPENDED') {
      this.state = 'ACTIVE';
      gsap.killTweensOf(this.cameraState, 'entryOffsetZ');
      if (this.motionMultiplier > 0) {
        this.cameraState.entryOffsetZ = 1.8;
        gsap.to(this.cameraState, {
          entryOffsetZ: 0,
          duration: 0.85,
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

  applyQuality(_profile: QualityProfile): void {
    // Геометрия уже оптимизирована под LITE (< 40 draw calls)
  }

  resize(width: number, height: number, _dpr: number): void {
    const safeHeight = Math.max(1, height);
    this.camera.aspect = width / safeHeight;
    const portraitOffset = this.camera.aspect < 0.85 ? 2.4 : 0;
    this.cameraState.baseZ = 8.6 + portraitOffset;
    this.camera.updateProjectionMatrix();
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;

    if (this.floorMaterial) {
      (this.floorMaterial.uniforms as FloorUniforms).uTime.value = this.elapsedSec;
    }

    if (this.scanBeam) {
      this.scanBeam.position.z = Math.sin(this.elapsedSec * 0.9) * 2.4;
    }

    const lerpRate = Math.min(1, deltaTimeSec * 6);

    if (this.helmetGroup && this.helmetMat) {
      this.helmetGroup.rotation.y += dt * 0.45;
      const isHovered = this.hoveredObjectId === 'obj-helmet';
      const targetScale = isHovered ? 1.12 : 1.0;
      this.helmetGroup.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), lerpRate);
      this.helmetMat.emissive.setHex(
        this.resolved ? 0x45c486 : this.ppeChecked ? 0xf06565 : 0xd99b26,
      );
      this.helmetMat.emissiveIntensity = isHovered ? 0.72 : 0.35;
    }

    if (this.barrierGroup && this.barrierMat) {
      const targetRot = this.resolved ? 0 : 0.52;
      this.barrierGroup.rotation.y += (targetRot - this.barrierGroup.rotation.y) * lerpRate;
      const isHovered = this.hoveredObjectId === 'obj-barrier';
      const targetScale = isHovered ? 1.05 : 1.0;
      this.barrierGroup.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), lerpRate);
      this.barrierMat.emissive.setHex(
        this.resolved ? 0x45c486 : this.zoneChecked ? 0xf06565 : 0xd99b26,
      );
      this.barrierMat.emissiveIntensity = isHovered ? 0.65 : 0.25;
    }

    if (this.terminalGroup && this.terminalMat) {
      const isHovered = this.hoveredObjectId === 'obj-supervisor';
      const targetScale = isHovered ? 1.06 : 1.0;
      this.terminalGroup.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), lerpRate);
      this.terminalMat.emissiveIntensity = isHovered ? 0.75 : this.resolved ? 0.6 : 0.24;
    }

    const targetX = this.pointerX * 0.55 * this.motionMultiplier;
    const targetY = 2.5 + this.pointerY * 0.3 * this.motionMultiplier;
    const targetZ =
      this.cameraState.baseZ + this.cameraState.menuPullbackZ + this.cameraState.entryOffsetZ;

    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, deltaTimeSec * 5);
    this.camera.lookAt(0, 1.1, 0);
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    this.threeScene.remove(this.rootGroup);
    this.registry.releaseOwner(`scene:${this.id}`);
    this.floorMaterial = null;
    this.barrierGroup = null;
    this.barrierMat = null;
    this.helmetGroup = null;
    this.helmetMat = null;
    this.terminalGroup = null;
    this.terminalMat = null;
    this.scanBeam = null;
    this.interactiveRoots = [];
    this.hoveredObjectId = null;
    this.state = 'DISPOSED';
  }
}
