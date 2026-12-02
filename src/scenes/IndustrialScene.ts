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
  createHazardStripeTexture,
  createSoftParticleTexture,
} from '@/engine/ProceduralTextures';
import type { ResourceRegistry } from '@/engine/ResourceRegistry';
import { createLightShaftMaterial } from '@/shaders/safetyShaders';

export class IndustrialScene implements SceneContract {
  readonly id: SceneId = 'industrial';
  state: SceneLifecycleState = 'UNLOADED';

  readonly threeScene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(44, 1, 0.1, 85);

  private readonly registry: ResourceRegistry;
  private readonly rootGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec = new THREE.Vector2();

  private barrierGroup: THREE.Group | null = null;
  private barrierMat: THREE.MeshStandardMaterial | null = null;
  private barrierBeaconMat: THREE.MeshStandardMaterial | null = null;
  private helmetGroup: THREE.Group | null = null;
  private helmetMat: THREE.MeshStandardMaterial | null = null;
  private terminalGroup: THREE.Group | null = null;
  private terminalMat: THREE.MeshStandardMaterial | null = null;
  private terminalScreenMat: THREE.MeshStandardMaterial | null = null;
  private scanBeam: THREE.Mesh | null = null;
  private particles: THREE.Points | null = null;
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
    this.threeScene.background = new THREE.Color(0x131922);
    this.threeScene.fog = new THREE.FogExp2(0x131922, 0.03);
    this.camera.position.set(0, 2.5, this.cameraState.baseZ);
    this.camera.lookAt(0, 1.15, 0);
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

    const concreteTex = this.registry.acquire(
      'shared:concreteTex',
      owner,
      'texture',
      3 * 512 * 512 * 4,
      () => createArchitecturalConcreteTextures(512, 4, 4),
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
    const hazardTex = this.registry.acquire(
      'ind:hazardTex',
      owner,
      'texture',
      512 * 512 * 4,
      () => createHazardStripeTexture(512),
      (t) => t.dispose(),
    );

    const ambient = new THREE.HemisphereLight(0xd5e4f7, 0x1a2028, 1.05);
    const overheadLight = new THREE.DirectionalLight(0xffe6bf, 1.85);
    overheadLight.position.set(5, 11, 6);
    const amberAccent = new THREE.PointLight(0xe5a42b, 3.8, 18, 1.4);
    amberAccent.position.set(0, 3.5, -0.6);
    this.rootGroup.add(ambient, overheadLight, amberAccent);

    // Промышленный наливной бетон
    const floorGeo = this.registry.acquire(
      'ind:floorGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.PlaneGeometry(28, 28),
      (g) => g.dispose(),
    );
    const floorMat = this.registry.acquire(
      'ind:floorPbrMat',
      owner,
      'material',
      2048,
      () =>
        new THREE.MeshStandardMaterial({
          map: concreteTex.map,
          bumpMap: concreteTex.bumpMap,
          bumpScale: 0.035,
          roughnessMap: concreteTex.roughnessMap,
          roughness: 0.58,
          metalness: 0.22,
          color: 0x9aa6b5,
          envMapIntensity: 1.15,
        }),
      (m) => m.dispose(),
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.rootGroup.add(floor);

    // Стальные фермы цеха и мостовая балка с верхними HDR-светильниками
    const beamGeo = this.registry.acquire(
      'ind:beamGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.BoxGeometry(0.42, 6.8, 0.42),
      (g) => g.dispose(),
    );
    const steelMat = this.registry.acquire(
      'ind:steelMat',
      owner,
      'material',
      2048,
      () =>
        new THREE.MeshStandardMaterial({
          map: metalTex.map,
          bumpMap: metalTex.bumpMap,
          bumpScale: 0.02,
          roughnessMap: metalTex.roughnessMap,
          roughness: 0.32,
          metalness: 0.86,
          color: 0xc2cedc,
          envMapIntensity: 1.35,
        }),
      (m) => m.dispose(),
    );

    const frameCount = 8;
    const frames = new THREE.InstancedMesh(beamGeo, steelMat, frameCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < frameCount; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      dummy.position.set(side * 5.2, 3.4, -4 + row * 3);
      dummy.updateMatrix();
      frames.setMatrixAt(i, dummy.matrix);
    }
    frames.instanceMatrix.needsUpdate = true;
    this.rootGroup.add(frames);

    const gantryGeo = this.registry.acquire(
      'ind:gantryGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(11.2, 0.45, 0.65),
      (g) => g.dispose(),
    );
    const gantry = new THREE.Mesh(gantryGeo, steelMat);
    gantry.position.set(0, 6.2, -1.2);
    this.rootGroup.add(gantry);

    // Верхняя линейка промышленного света (HDR для мягкого Bloom)
    const ceilingLampGeo = this.registry.acquire(
      'ind:lampGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(6.8, 0.08, 0.16),
      (g) => g.dispose(),
    );
    const ceilingLampMat = this.registry.acquire(
      'ind:lampMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xfff3de,
          emissive: 0xffd79b,
          emissiveIntensity: 2.2,
        }),
      (m) => m.dispose(),
    );
    const lamp = new THREE.Mesh(ceilingLampGeo, ceilingLampMat);
    lamp.position.set(0, 5.9, -1.2);
    this.rootGroup.add(lamp);

    // Объёмный световой поток
    const shaftGeo = this.registry.acquire(
      'ind:shaftGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.PlaneGeometry(4.8, 9.5),
      (g) => g.dispose(),
    );
    const shaftMat = this.registry.acquire(
      'ind:shaftMat',
      owner,
      'material',
      512,
      () => createLightShaftMaterial(0xffd796, 0.12),
      (m) => m.dispose(),
    );
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(1.2, 4.2, -3.4);
    shaft.rotation.set(0.15, -0.2, 0.22);
    this.rootGroup.add(shaft);

    // Объект 1: Ограждение участка с сигнальной разметкой и HDR-маячком
    const barrierGeo = this.registry.acquire(
      'ind:barrierGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(2.55, 0.92, 0.14),
      (g) => g.dispose(),
    );
    const postGeo = this.registry.acquire(
      'ind:postGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.065, 0.085, 1.18, 16),
      (g) => g.dispose(),
    );
    const beaconGeo = this.registry.acquire(
      'ind:beaconGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.07, 0.07, 0.14, 16),
      (g) => g.dispose(),
    );
    this.barrierMat = this.registry.acquire(
      'ind:barrierMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          map: hazardTex,
          emissive: 0xd99b26,
          emissiveIntensity: 0.15,
          roughness: 0.4,
          metalness: 0.25,
        }),
      (m) => m.dispose(),
    );
    this.barrierBeaconMat = this.registry.acquire(
      'ind:beaconMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xffb732,
          emissive: 0xffa61a,
          emissiveIntensity: 2.3,
        }),
      (m) => m.dispose(),
    );

    this.barrierGroup = new THREE.Group();
    this.barrierGroup.userData['scenarioObjectId'] = 'obj-barrier';
    const barrierPanel = new THREE.Mesh(barrierGeo, this.barrierMat);
    barrierPanel.position.y = 0.64;
    const leftPost = new THREE.Mesh(postGeo, steelMat);
    leftPost.position.set(-1.18, 0.59, 0);
    const rightPost = new THREE.Mesh(postGeo, steelMat);
    rightPost.position.set(1.18, 0.59, 0);
    const beacon = new THREE.Mesh(beaconGeo, this.barrierBeaconMat);
    beacon.position.set(1.18, 1.25, 0);
    this.barrierGroup.add(barrierPanel, leftPost, rightPost, beacon);
    this.barrierGroup.position.set(-2.35, 0, -0.35);
    this.barrierGroup.rotation.y = 0.52;
    this.rootGroup.add(this.barrierGroup);

    // Объект 2: Стенд СИЗ со светящимся кольцом-витриной и глянцевой каской
    const pedestalGeo = this.registry.acquire(
      'ind:pedestalGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.CylinderGeometry(0.56, 0.68, 1.0, 32),
      (g) => g.dispose(),
    );
    const pedGlowRingGeo = this.registry.acquire(
      'ind:pedGlowRingGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.TorusGeometry(0.57, 0.016, 10, 48),
      (g) => g.dispose(),
    );
    const helmetGeo = this.registry.acquire(
      'ind:helmetGeo',
      owner,
      'geometry',
      8192,
      () => new THREE.SphereGeometry(0.37, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58),
      (g) => g.dispose(),
    );
    const brimGeo = this.registry.acquire(
      'ind:brimGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.CylinderGeometry(0.42, 0.44, 0.048, 28),
      (g) => g.dispose(),
    );
    this.helmetMat = this.registry.acquire(
      'ind:helmetMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0xf4b63d,
          emissive: 0xd99b26,
          emissiveIntensity: 0.25,
          roughness: 0.16,
          metalness: 0.12,
          clearcoat: 0.9,
          clearcoatRoughness: 0.12,
        }),
      (m) => m.dispose(),
    );

    const pedestal = new THREE.Mesh(pedestalGeo, steelMat);
    pedestal.position.set(0, 0.5, 0.45);
    pedestal.userData['scenarioObjectId'] = 'obj-helmet';
    const pedRing = new THREE.Mesh(pedGlowRingGeo, this.barrierBeaconMat);
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.set(0, 1.005, 0.45);
    this.rootGroup.add(pedestal, pedRing);

    this.helmetGroup = new THREE.Group();
    this.helmetGroup.userData['scenarioObjectId'] = 'obj-helmet';
    const helmetDome = new THREE.Mesh(helmetGeo, this.helmetMat);
    const helmetBrim = new THREE.Mesh(brimGeo, this.helmetMat);
    helmetBrim.position.y = -0.06;
    this.helmetGroup.add(helmetDome, helmetBrim);
    this.helmetGroup.position.set(0, 1.18, 0.45);
    this.rootGroup.add(this.helmetGroup);

    // Объект 3: Терминал связи с руководителем (HDR-экран)
    const terminalGeo = this.registry.acquire(
      'ind:terminalGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.BoxGeometry(0.82, 1.68, 0.36),
      (g) => g.dispose(),
    );
    const screenGeo = this.registry.acquire(
      'ind:screenGeo',
      owner,
      'geometry',
      512,
      () => new THREE.PlaneGeometry(0.62, 0.45),
      (g) => g.dispose(),
    );
    this.terminalMat = this.registry.acquire(
      'ind:terminalMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          map: metalTex.map,
          color: 0x3b4756,
          emissive: 0x45c486,
          emissiveIntensity: 0.15,
          roughness: 0.28,
          metalness: 0.78,
        }),
      (m) => m.dispose(),
    );
    this.terminalScreenMat = this.registry.acquire(
      'ind:screenMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x45c486,
          emissive: 0x45c486,
          emissiveIntensity: 1.85,
          roughness: 0.2,
        }),
      (m) => m.dispose(),
    );

    this.terminalGroup = new THREE.Group();
    this.terminalGroup.userData['scenarioObjectId'] = 'obj-supervisor';
    const terminalBody = new THREE.Mesh(terminalGeo, this.terminalMat);
    terminalBody.position.y = 0.84;
    const screen = new THREE.Mesh(screenGeo, this.terminalScreenMat);
    screen.position.set(0, 1.2, 0.19);
    this.terminalGroup.add(terminalBody, screen);
    this.terminalGroup.position.set(2.35, 0, -0.3);
    this.terminalGroup.rotation.y = -0.38;
    this.rootGroup.add(this.terminalGroup);

    this.interactiveRoots = [this.barrierGroup, pedestal, this.helmetGroup, this.terminalGroup];

    // Сканирующий лазер контроля рисков (HDR)
    const scanGeo = this.registry.acquire(
      'ind:scanGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.PlaneGeometry(8.6, 0.045),
      (g) => g.dispose(),
    );
    const scanMat = this.registry.acquire(
      'ind:scanMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xffc654,
          emissive: 0xe8a82b,
          emissiveIntensity: 2.2,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        }),
      (m) => m.dispose(),
    );
    this.scanBeam = new THREE.Mesh(scanGeo, scanMat);
    this.scanBeam.rotation.x = -Math.PI / 2;
    this.scanBeam.position.set(0, 0.03, 0);
    this.rootGroup.add(this.scanBeam);

    this.rebuildParticles(profile);
    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  private rebuildParticles(profile: QualityProfile): void {
    const owner = `scene:${this.id}`;
    if (this.particles) {
      this.rootGroup.remove(this.particles);
      this.registry.release('ind:particlesGeo', owner);
      this.registry.release('ind:particlesMat', owner);
      this.particles = null;
    }

    const count = Math.round(110 * profile.effects.particleDensity);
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
      'ind:particlesGeo',
      owner,
      'geometry',
      count * 12,
      () => {
        const buffer = new THREE.BufferGeometry();
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          const i3 = i * 3;
          positions[i3] = (Math.random() - 0.5) * 11;
          positions[i3 + 1] = 0.4 + Math.random() * 5.0;
          positions[i3 + 2] = (Math.random() - 0.5) * 9;
        }
        buffer.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        return buffer;
      },
      (g) => g.dispose(),
    );

    const mat = this.registry.acquire(
      'ind:particlesMat',
      owner,
      'material',
      512,
      () =>
        new THREE.PointsMaterial({
          map: particleTex,
          color: 0xffe0a8,
          size: 0.14,
          transparent: true,
          opacity: 0.48,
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

  applyQuality(profile: QualityProfile): void {
    if (this.state === 'UNLOADED' || this.state === 'DISPOSED') return;
    this.rebuildParticles(profile);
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

    if (this.scanBeam) {
      this.scanBeam.position.z = Math.sin(this.elapsedSec * 0.85) * 2.5;
    }

    if (this.particles) {
      this.particles.rotation.y += dt * 0.015;
    }

    const lerpRate = Math.min(1, deltaTimeSec * 6);

    if (this.helmetGroup && this.helmetMat) {
      this.helmetGroup.rotation.y += dt * 0.45;
      this.helmetGroup.position.y = 1.18 + Math.sin(this.elapsedSec * 1.4) * 0.035;
      const isHovered = this.hoveredObjectId === 'obj-helmet';
      const targetScale = isHovered ? 1.12 : 1.0;
      this.helmetGroup.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        lerpRate,
      );
      this.helmetMat.emissive.setHex(
        this.resolved ? 0x45c486 : this.ppeChecked ? 0xf06565 : 0xd99b26,
      );
      this.helmetMat.emissiveIntensity = isHovered ? 0.65 : 0.25;
    }

    if (this.barrierGroup && this.barrierMat && this.barrierBeaconMat) {
      const targetRot = this.resolved ? 0 : 0.52;
      this.barrierGroup.rotation.y += (targetRot - this.barrierGroup.rotation.y) * lerpRate;
      const isHovered = this.hoveredObjectId === 'obj-barrier';
      const targetScale = isHovered ? 1.05 : 1.0;
      this.barrierGroup.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        lerpRate,
      );
      const statusHex = this.resolved ? 0x45c486 : this.zoneChecked ? 0xf06565 : 0xffa61a;
      this.barrierMat.emissive.setHex(statusHex);
      this.barrierMat.emissiveIntensity = isHovered ? 0.45 : 0.14;
      this.barrierBeaconMat.emissive.setHex(statusHex);
      this.barrierBeaconMat.emissiveIntensity =
        1.8 + 0.6 * Math.sin(this.elapsedSec * 2.2);
    }

    if (this.terminalGroup && this.terminalMat && this.terminalScreenMat) {
      const isHovered = this.hoveredObjectId === 'obj-supervisor';
      const targetScale = isHovered ? 1.06 : 1.0;
      this.terminalGroup.scale.lerp(
        new THREE.Vector3(targetScale, targetScale, targetScale),
        lerpRate,
      );
      this.terminalMat.emissiveIntensity = isHovered ? 0.55 : this.resolved ? 0.42 : 0.15;
      this.terminalScreenMat.emissiveIntensity = isHovered ? 2.6 : 1.85;
    }

    const targetX = this.pointerX * 0.55 * this.motionMultiplier;
    const targetY = 2.5 + this.pointerY * 0.3 * this.motionMultiplier;
    const targetZ =
      this.cameraState.baseZ + this.cameraState.menuPullbackZ + this.cameraState.entryOffsetZ;

    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, deltaTimeSec * 5);
    this.camera.lookAt(0, 1.15, 0);
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    this.threeScene.remove(this.rootGroup);
    this.registry.releaseOwner(`scene:${this.id}`);
    this.barrierGroup = null;
    this.barrierMat = null;
    this.barrierBeaconMat = null;
    this.helmetGroup = null;
    this.helmetMat = null;
    this.terminalGroup = null;
    this.terminalMat = null;
    this.terminalScreenMat = null;
    this.scanBeam = null;
    this.particles = null;
    this.interactiveRoots = [];
    this.hoveredObjectId = null;
    this.state = 'DISPOSED';
  }
}
