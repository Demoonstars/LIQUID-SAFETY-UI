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
  createBookPageEdgesTexture,
  createBrushedMetalTextures,
  createDarkWoodTextures,
  createHelmetTextures,
  createJournalCoverTexture,
  createLeatherTextures,
  createOpenJournalTexture,
  createSoftParticleTexture,
  createTabletScreenTexture,
  createWorksitePlanTexture,
} from '@/engine/ProceduralTextures';
import type { ResourceRegistry } from '@/engine/ResourceRegistry';

function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.9, hh * 0.9);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function applyBoxPlanarUvs(
  geo: THREE.BufferGeometry,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
): void {
  geo.computeVertexNormals();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ay >= ax && ay >= az) {
      u = x / scaleX + 0.5;
      v = z / scaleZ + 0.5;
    } else if (ax >= ay && ax >= az) {
      u = z / scaleZ + 0.5;
      v = y / scaleY + 0.5;
    } else {
      u = x / scaleX + 0.5;
      v = y / scaleY + 0.5;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function createBeveledSlabGeometry(
  width: number,
  height: number,
  depth: number,
  cornerRadius: number,
  bevel: number,
  curveSegments = 10,
): THREE.BufferGeometry {
  const safeBevel = Math.min(bevel, height * 0.42, width * 0.2, depth * 0.2);
  const innerW = Math.max(0.01, width - safeBevel * 2);
  const innerD = Math.max(0.01, depth - safeBevel * 2);
  const innerH = Math.max(0.002, height - safeBevel * 2);
  const shape = createRoundedRectShape(innerW, innerD, Math.max(0.002, cornerRadius - safeBevel));

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerH,
    bevelEnabled: true,
    bevelThickness: safeBevel,
    bevelSize: safeBevel,
    bevelSegments: 3,
    curveSegments,
  });

  geo.rotateX(-Math.PI / 2);
  geo.center();
  applyBoxPlanarUvs(geo, width, Math.max(0.02, height), depth);
  return geo;
}

function smoothstepJS(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createRealisticHelmetGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 52, 28, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  let minY = Infinity;

  for (let i = 0; i < pos.count; i += 1) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const horiz = Math.hypot(ux, uz);
    const dirZ = horiz > 0.0001 ? uz / horiz : 0;

    const crownTaper = 1 - Math.max(0, uy) * 0.06;
    let x = ux * 0.235 * crownTaper;
    let z = uz * 0.278 * crownTaper;
    let y = uy * 0.268;

    const ribHeightMask = smoothstepJS(0.14, 0.56, uy);
    const centerRib = Math.exp(-Math.pow(ux / 0.165, 4)) * ribHeightMask * (1 - 0.14 * Math.abs(uz));
    const sideRib =
      Math.exp(-Math.pow((Math.abs(ux) - 0.48) / 0.085, 2)) *
      smoothstepJS(0.24, 0.56, uy) *
      smoothstepJS(0.94, 0.62, uy);

    const ridgeBoost = centerRib * 0.024 + sideRib * 0.009;
    x += ux * ridgeBoost * 0.55;
    y += Math.max(0.25, uy) * ridgeBoost;
    z += uz * ridgeBoost * 0.45;

    const rimT = smoothstepJS(0.32, -0.14, uy);
    const gutterFlare = Math.pow(rimT, 1.8) * 0.022;
    x += (horiz > 0.0001 ? ux / horiz : 0) * gutterFlare;
    z += dirZ * gutterFlare;
    y += Math.pow(rimT, 3.2) * 0.009;

    if (dirZ > 0) {
      const frontMask = Math.pow(dirZ, 2.35);
      const visorReach = Math.pow(rimT, 1.75) * frontMask * 0.098;
      z += visorReach;
      y -= visorReach * 0.22;
      x *= 1 + Math.pow(rimT, 2.2) * frontMask * 0.03;
    } else {
      const backMask = Math.pow(-dirZ, 2.0);
      y -= Math.pow(rimT, 2.0) * backMask * 0.018;
    }

    if (y < minY) minY = y;
    pos.setXYZ(i, x, y, z);
  }

  for (let i = 0; i < pos.count; i += 1) {
    pos.setY(i, pos.getY(i) - minY);
  }

  geo.computeVertexNormals();
  return geo;
}

function createCurvedOpenPagesTopGeometry(width: number, depth: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, 44, 10);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const halfW = width * 0.5;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = Math.min(1, Math.abs(x) / halfW);
    const arch = Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.032 * (1 - 0.14 * u);
    const baseThick = 0.006 + u * 0.011;
    const edgeWave = Math.sin((z / depth) * Math.PI) * 0.002 * u;
    pos.setY(i, baseThick + arch + edgeWave);
  }

  geo.computeVertexNormals();
  return geo;
}

function createCurvedPageBlockGeometry(width: number, depth: number): THREE.BufferGeometry {
  const halfW = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(halfW, 0);

  const steps = 40;
  for (let i = 0; i <= steps; i += 1) {
    const t = 1 - i / steps;
    const x = -halfW + t * width;
    const u = Math.min(1, Math.abs(x) / halfW);
    const arch = Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.032 * (1 - 0.14 * u);
    const y = 0.006 + u * 0.011 + arch - 0.0012;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.translate(0, 0, -depth * 0.5);
  applyBoxPlanarUvs(geo, width, 0.045, depth);
  return geo;
}

function createCurledPlanGeometry(width: number, depth: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, 24, 18);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const hw = width * 0.5;
  const hd = depth * 0.5;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / hw;
    const nz = z / hd;
    const cornerFrontRight = Math.max(0, nx - 0.35) * Math.max(0, nz - 0.35);
    const cornerFrontLeft = Math.max(0, -nx - 0.45) * Math.max(0, nz - 0.45);
    const ripple = Math.sin(nx * 2.4 + 0.6) * Math.cos(nz * 2.1) * 0.0016;
    const lift = 0.003 + Math.pow(cornerFrontRight, 1.7) * 0.045 + Math.pow(cornerFrontLeft, 1.8) * 0.022 + ripple;
    pos.setY(i, Math.max(0.0015, lift));
  }

  geo.computeVertexNormals();
  return geo;
}

function createErgonomicSeatGeometry(): THREE.BufferGeometry {
  const geo = createBeveledSlabGeometry(0.84, 0.105, 0.76, 0.14, 0.036, 14);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const nx = x / 0.42;
    const nz = z / 0.38;
    const sideBolster = Math.pow(Math.abs(nx), 2.4) * 0.022 * (1 - Math.max(0, nz - 0.45));
    const dish = -Math.exp(-(nx * nx * 2.4 + (nz + 0.12) * (nz + 0.12) * 2.8)) * 0.018;
    const waterfall = nz > 0.45 ? -Math.pow((nz - 0.45) / 0.55, 2.0) * 0.048 : 0;

    pos.setY(i, y + sideBolster + dish + waterfall);
  }

  geo.computeVertexNormals();
  return geo;
}

function createErgonomicBackrestGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.34, -0.52);
  shape.quadraticCurveTo(0, -0.56, 0.34, -0.52);
  shape.bezierCurveTo(0.42, -0.22, 0.43, 0.18, 0.35, 0.46);
  shape.quadraticCurveTo(0.28, 0.62, 0, 0.64);
  shape.quadraticCurveTo(-0.28, 0.62, -0.35, 0.46);
  shape.bezierCurveTo(-0.43, 0.18, -0.42, -0.22, -0.34, -0.52);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.052,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.032,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.center();

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const ny = y / 0.64;
    const nx = x / 0.43;
    const lumbarArch = Math.exp(-Math.pow((ny + 0.28) / 0.44, 2)) * 0.068;
    const upperLean = Math.max(0, ny - 0.15) * -0.055;
    const sideWrap = Math.pow(Math.abs(nx), 2.1) * 0.072;

    pos.setZ(i, z + lumbarArch + upperLean + sideWrap);
  }

  applyBoxPlanarUvs(geo, 0.9, 1.3, 0.25);
  return geo;
}

function createLampShadeGeometry(): THREE.BufferGeometry {
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.015, 0.2),
    new THREE.Vector2(0.068, 0.195),
    new THREE.Vector2(0.095, 0.155),
    new THREE.Vector2(0.145, 0.09),
    new THREE.Vector2(0.225, -0.015),
    new THREE.Vector2(0.295, -0.115),
    new THREE.Vector2(0.325, -0.172),
    new THREE.Vector2(0.312, -0.18),
  ];
  const geo = new THREE.LatheGeometry(points, 40);
  geo.computeVertexNormals();
  return geo;
}

function createDirectionalBulbMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffe6b3) },
      uWarmCore: { value: new THREE.Color(0xffb85c) },
      uLampDownWorld: { value: new THREE.Vector3(0, -1, 0) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uWarmCore;
      uniform vec3 uLampDownWorld;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float facingCamera = dot(normalize(uLampDownWorld), viewDir);
        float directGlow = smoothstep(0.16, 0.76, facingCamera);
        float ndv = max(dot(normalize(vWorldNormal), viewDir), 0.0);

        vec3 baseMat = uWarmCore * (0.28 + 0.18 * ndv);
        vec3 litGlow = mix(uWarmCore, uColor, pow(ndv, 0.7)) * (0.35 + directGlow * 1.45);
        gl_FragColor = vec4(baseMat + litGlow, 1.0);
      }
    `,
  });
}

function createSoftLampHazeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffcf82) },
      uOpacity: { value: 0.088 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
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
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float radialFeather = pow(smoothstep(0.18, 0.98, ndv), 3.4);
        float topFade = smoothstep(1.0, 0.64, vUv.y);
        float bottomFade = pow(smoothstep(0.0, 0.62, vUv.y), 1.6);
        float alpha = radialFeather * topFade * bottomFade * uOpacity;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.16));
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
  private readonly lampDownVec = new THREE.Vector3(0, -1, 0);
  private readonly lampHeadQuat = new THREE.Quaternion();

  private lampSpotLight: THREE.SpotLight | null = null;
  private lampHeadGroup: THREE.Group | null = null;
  private lampBulbMat: THREE.ShaderMaterial | null = null;
  private planGroup: THREE.Group | null = null;
  private planMat: THREE.MeshStandardMaterial | null = null;
  private helmetGroup: THREE.Group | null = null;
  private helmetMat: THREE.MeshPhysicalMaterial | null = null;
  private tabletGroup: THREE.Group | null = null;
  private tabletScreenMat: THREE.MeshStandardMaterial | null = null;
  private tabletAlertTex: THREE.CanvasTexture | null = null;
  private tabletResolvedTex: THREE.CanvasTexture | null = null;
  private tabletShowingResolved = false;
  private dustPoints: THREE.Points | null = null;
  private interactiveRoots: THREE.Object3D[] = [];

  private hoveredObjectId: string | null = null;

  private readonly cameraState = {
    baseZ: 4.15,
    menuPullbackZ: 0,
    entryOffsetZ: 0,
    focusX: 0,
    focusY: 1.04,
    focusZ: -0.05,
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
    this.threeScene.fog = new THREE.FogExp2(0x070a0f, 0.075);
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

  setHighlightedFocus(focusTarget: 'plan' | 'helmet' | 'tablet' | 'journal' | 'books' | null): void {
    let tx = 0;
    let ty = 1.04;
    let tz = -0.05;

    if (focusTarget === 'plan') {
      tx = -0.58;
      ty = 1.02;
      tz = 0.22;
    } else if (focusTarget === 'helmet') {
      tx = 0.66;
      ty = 1.08;
      tz = 0.12;
    } else if (focusTarget === 'tablet') {
      tx = 0.52;
      ty = 1.12;
      tz = -0.26;
    } else if (focusTarget === 'journal') {
      tx = -0.02;
      ty = 1.02;
      tz = 0.06;
    } else if (focusTarget === 'books') {
      tx = -0.54;
      ty = 1.06;
      tz = -0.26;
    }

    gsap.killTweensOf(this.cameraState, 'focusX,focusY,focusZ');
    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        focusX: tx,
        focusY: ty,
        focusZ: tz,
        duration: 0.75,
        ease: 'power3.out',
      });
    } else {
      this.cameraState.focusX = tx;
      this.cameraState.focusY = ty;
      this.cameraState.focusZ = tz;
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

    this.rootGroup.clear();
    const owner = `scene:${this.id}`;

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
    const leatherTex = this.registry.acquire(
      'office:leatherTex',
      owner,
      'texture',
      3 * 256 * 256 * 4,
      () => createLeatherTextures(256),
      (t) => t.dispose(),
    );
    const helmetTex = this.registry.acquire(
      'office:helmetTex',
      owner,
      'texture',
      3 * 256 * 256 * 4,
      () => createHelmetTextures(256),
      (t) => t.dispose(),
    );
    const pageEdgesTex = this.registry.acquire(
      'office:pageEdgesTex',
      owner,
      'texture',
      256 * 256 * 4,
      () => createBookPageEdgesTexture(256),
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
      () => createJournalCoverTexture('ВВОДНЫЙ ИНСТРУКТАЖ', 'Журнал регистрации', '#16283d'),
      (t) => t.dispose(),
    );
    const coverSppTex = this.registry.acquire(
      'office:coverSppTex',
      owner,
      'texture',
      512 * 640 * 4,
      () => createJournalCoverTexture('НОРМЫ ВЫДАЧИ СИЗ', 'Инструкции и учёт', '#241b2e'),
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
    this.tabletAlertTex = this.registry.acquire(
      'office:tabletAlertTex',
      owner,
      'texture',
      512 * 384 * 4,
      () => createTabletScreenTexture('alert'),
      (t) => t.dispose(),
    );
    this.tabletResolvedTex = this.registry.acquire(
      'office:tabletResolvedTex',
      owner,
      'texture',
      512 * 384 * 4,
      () => createTabletScreenTexture('resolved'),
      (t) => t.dispose(),
    );
    this.tabletShowingResolved = false;

    const roomAmbient = new THREE.HemisphereLight(0x46638c, 0x0b0e14, 0.44);
    const windowRim = new THREE.DirectionalLight(0x6392cc, 0.56);
    windowRim.position.set(4.5, 4.4, -3.2);

    this.lampSpotLight = new THREE.SpotLight(0xffcf82, 24, 12, Math.PI * 0.38, 0.92, 1.55);
    this.lampSpotLight.position.set(-1.18, 2.26, -0.34);
    this.lampSpotLight.target.position.set(-0.04, 0.97, 0.04);
    this.lampSpotLight.castShadow = profile.effects.dynamicShadows !== 'none';
    this.lampSpotLight.shadow.mapSize.set(1024, 1024);
    this.lampSpotLight.shadow.bias = -0.0004;
    this.lampSpotLight.shadow.radius = 4;

    const bounceLight = new THREE.PointLight(0xffbe68, 2.6, 5.2, 1.75);
    bounceLight.position.set(-0.1, 1.38, 0.22);

    this.rootGroup.add(
      roomAmbient,
      windowRim,
      this.lampSpotLight,
      this.lampSpotLight.target,
      bounceLight,
    );

    const woodMat = this.registry.acquire(
      'office:woodMat',
      owner,
      'material',
      2048,
      () =>
        new THREE.MeshStandardMaterial({
          map: woodTex.map,
          bumpMap: woodTex.bumpMap,
          bumpScale: 0.022,
          roughnessMap: woodTex.roughnessMap,
          roughness: 0.52,
          metalness: 0.06,
          envMapIntensity: 0.85,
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
          bumpMap: metalTex.bumpMap,
          bumpScale: 0.008,
          roughnessMap: metalTex.roughnessMap,
          color: 0x2a3340,
          roughness: 0.34,
          metalness: 0.86,
          envMapIntensity: 1.1,
        }),
      (m) => m.dispose(),
    );
    const satinSteelMat = this.registry.acquire(
      'office:satinSteelMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          map: metalTex.map,
          roughnessMap: metalTex.roughnessMap,
          color: 0x8e9baa,
          roughness: 0.26,
          metalness: 0.92,
          envMapIntensity: 1.25,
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
          roughness: 0.24,
          metalness: 0.92,
          envMapIntensity: 1.35,
        }),
      (m) => m.dispose(),
    );
    const leatherMat = this.registry.acquire(
      'office:leatherMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          map: leatherTex.map,
          bumpMap: leatherTex.bumpMap,
          bumpScale: 0.015,
          roughnessMap: leatherTex.roughnessMap,
          roughness: 0.64,
          metalness: 0.08,
          envMapIntensity: 0.72,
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
          bumpScale: 0.022,
          roughnessMap: wallTex.roughnessMap,
          roughness: 0.88,
          metalness: 0.04,
          color: 0x202834,
        }),
      (m) => m.dispose(),
    );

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

    this.buildDesk(owner, woodMat, leatherMat, darkMetalMat, brassMat);
    this.buildOfficeChair(owner, leatherMat, darkMetalMat, satinSteelMat);
    this.buildDeskLamp(owner, darkMetalMat, brassMat);
    this.buildSafetyJournals(
      owner,
      openJournalTex,
      pageEdgesTex,
      coverIntroTex,
      coverSppTex,
      brassMat,
      leatherMat,
      darkMetalMat,
    );
    this.buildInteractiveDeskObjects(
      owner,
      planTex,
      helmetTex,
      darkMetalMat,
      satinSteelMat,
      brassMat,
    );
    this.rebuildDustMotes(profile);

    this.threeScene.add(this.rootGroup);
    this.state = 'READY';
  }

  private buildDesk(
    owner: string,
    woodMat: THREE.MeshStandardMaterial,
    leatherMat: THREE.MeshStandardMaterial,
    metalMat: THREE.MeshStandardMaterial,
    brassMat: THREE.MeshStandardMaterial,
  ): void {
    const deskTopGeo = this.registry.acquire(
      'office:deskTopGeo',
      owner,
      'geometry',
      8192,
      () => createBeveledSlabGeometry(4.24, 0.11, 2.08, 0.055, 0.016, 12),
      (g) => g.dispose(),
    );
    const deskTop = new THREE.Mesh(deskTopGeo, woodMat);
    deskTop.position.set(0, 0.92, 0);
    deskTop.receiveShadow = true;
    deskTop.castShadow = true;

    const underFrameGeo = this.registry.acquire(
      'office:deskFrameGeo',
      owner,
      'geometry',
      2048,
      () => createBeveledSlabGeometry(3.82, 0.075, 1.66, 0.02, 0.008, 6),
      (g) => g.dispose(),
    );
    const underFrame = new THREE.Mesh(underFrameGeo, metalMat);
    underFrame.position.set(0, 0.835, 0);

    const blotterGeo = this.registry.acquire(
      'office:blotterGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(1.78, 0.014, 1.06, 0.045, 0.004, 10),
      (g) => g.dispose(),
    );
    const blotter = new THREE.Mesh(blotterGeo, leatherMat);
    blotter.position.set(0.04, 0.981, 0.08);
    blotter.receiveShadow = true;

    const legPostGeo = this.registry.acquire(
      'office:legPostGeo',
      owner,
      'geometry',
      2048,
      () => createBeveledSlabGeometry(0.075, 0.84, 0.075, 0.014, 0.008, 6),
      (g) => g.dispose(),
    );
    const legRunnerGeo = this.registry.acquire(
      'office:legRunnerGeo',
      owner,
      'geometry',
      2048,
      () => createBeveledSlabGeometry(0.085, 0.055, 1.72, 0.02, 0.008, 6),
      (g) => g.dispose(),
    );
    const footGeo = this.registry.acquire(
      'office:legFootGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.032, 0.038, 0.024, 16),
      (g) => g.dispose(),
    );

    const addLegAssembly = (xPos: number) => {
      const group = new THREE.Group();
      group.position.set(xPos, 0, 0);

      const frontPost = new THREE.Mesh(legPostGeo, metalMat);
      frontPost.position.set(0, 0.44, 0.72);
      const backPost = new THREE.Mesh(legPostGeo, metalMat);
      backPost.position.set(0, 0.44, -0.72);
      const runner = new THREE.Mesh(legRunnerGeo, metalMat);
      runner.position.set(0, 0.048, 0);

      const frontFoot = new THREE.Mesh(footGeo, brassMat);
      frontFoot.position.set(0, 0.012, 0.74);
      const backFoot = new THREE.Mesh(footGeo, brassMat);
      backFoot.position.set(0, 0.012, -0.74);

      group.add(frontPost, backPost, runner, frontFoot, backFoot);
      this.rootGroup.add(group);
    };

    addLegAssembly(-1.82);
    addLegAssembly(1.82);
    this.rootGroup.add(deskTop, underFrame, blotter);
  }

  private buildOfficeChair(
    owner: string,
    leatherMat: THREE.MeshStandardMaterial,
    metalMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
  ): void {
    const chair = new THREE.Group();
    chair.position.set(0.32, 0, -1.24);
    chair.rotation.y = -0.32;

    const seatGeo = this.registry.acquire(
      'office:chairSeatGeo',
      owner,
      'geometry',
      8192,
      () => createErgonomicSeatGeometry(),
      (g) => g.dispose(),
    );
    const backGeo = this.registry.acquire(
      'office:chairBackGeo',
      owner,
      'geometry',
      12288,
      () => createErgonomicBackrestGeometry(),
      (g) => g.dispose(),
    );
    const mechGeo = this.registry.acquire(
      'office:chairMechGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.32, 0.09, 0.34, 0.03, 0.012, 6),
      (g) => g.dispose(),
    );
    const spineGeo = this.registry.acquire(
      'office:chairSpineGeo',
      owner,
      'geometry',
      2048,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.56, -0.1),
          new THREE.Vector3(0, 0.62, -0.38),
          new THREE.Vector3(0, 0.96, -0.45),
          new THREE.Vector3(0, 1.32, -0.48),
        ]);
        return new THREE.TubeGeometry(curve, 18, 0.036, 10, false);
      },
      (g) => g.dispose(),
    );
    const stemOuterGeo = this.registry.acquire(
      'office:chairStemOuterGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.048, 0.056, 0.28, 18),
      (g) => g.dispose(),
    );
    const stemInnerGeo = this.registry.acquire(
      'office:chairStemInnerGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.032, 0.032, 0.34, 18),
      (g) => g.dispose(),
    );
    const hubGeo = this.registry.acquire(
      'office:chairHubGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.075, 0.088, 0.09, 20),
      (g) => g.dispose(),
    );
    const spokeGeo = this.registry.acquire(
      'office:chairSpokeGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.42, 0.042, 0.058, 0.016, 0.008, 6),
      (g) => g.dispose(),
    );
    const wheelGeo = this.registry.acquire(
      'office:chairWheelGeo',
      owner,
      'geometry',
      1024,
      () => {
        const g = new THREE.CylinderGeometry(0.038, 0.038, 0.044, 14);
        g.rotateZ(Math.PI / 2);
        return g;
      },
      (g) => g.dispose(),
    );
    const armTubeGeo = this.registry.acquire(
      'office:chairArmTubeGeo',
      owner,
      'geometry',
      2048,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.56, -0.08),
          new THREE.Vector3(0.08, 0.62, -0.06),
          new THREE.Vector3(0.11, 0.84, -0.02),
          new THREE.Vector3(0.11, 0.88, 0.14),
        ]);
        return new THREE.TubeGeometry(curve, 14, 0.02, 8, false);
      },
      (g) => g.dispose(),
    );
    const armPadGeo = this.registry.acquire(
      'office:chairArmPadGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.095, 0.036, 0.36, 0.032, 0.01, 8),
      (g) => g.dispose(),
    );

    const seat = new THREE.Mesh(seatGeo, leatherMat);
    seat.position.set(0, 0.65, 0.02);
    seat.castShadow = true;
    seat.receiveShadow = true;

    const backrest = new THREE.Mesh(backGeo, leatherMat);
    backrest.position.set(0, 1.32, -0.4);
    backrest.rotation.x = -0.11;
    backrest.castShadow = true;
    backrest.receiveShadow = true;

    const mech = new THREE.Mesh(mechGeo, metalMat);
    mech.position.set(0, 0.57, -0.02);

    const spine = new THREE.Mesh(spineGeo, metalMat);
    const stemOuter = new THREE.Mesh(stemOuterGeo, metalMat);
    stemOuter.position.y = 0.25;
    const stemInner = new THREE.Mesh(stemInnerGeo, steelMat);
    stemInner.position.y = 0.42;
    const hub = new THREE.Mesh(hubGeo, metalMat);
    hub.position.y = 0.12;

    const leftArm = new THREE.Mesh(armTubeGeo, metalMat);
    leftArm.position.set(-0.36, 0, 0);
    leftArm.scale.x = -1;
    const leftPad = new THREE.Mesh(armPadGeo, leatherMat);
    leftPad.position.set(-0.47, 0.89, 0.06);

    const rightArm = new THREE.Mesh(armTubeGeo, metalMat);
    rightArm.position.set(0.36, 0, 0);
    const rightPad = new THREE.Mesh(armPadGeo, leatherMat);
    rightPad.position.set(0.47, 0.89, 0.06);

    chair.add(
      seat,
      backrest,
      mech,
      spine,
      stemOuter,
      stemInner,
      hub,
      leftArm,
      leftPad,
      rightArm,
      rightPad,
    );

    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const spoke = new THREE.Mesh(spokeGeo, metalMat);
      spoke.position.set(Math.cos(a) * 0.22, 0.095, Math.sin(a) * 0.22);
      spoke.rotation.y = -a;
      spoke.rotation.z = -0.09;

      const wheel = new THREE.Mesh(wheelGeo, metalMat);
      wheel.position.set(Math.cos(a) * 0.41, 0.038, Math.sin(a) * 0.41);
      wheel.rotation.y = -a;

      chair.add(spoke, wheel);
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
      () => {
        const pts = [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.27, 0),
          new THREE.Vector2(0.268, 0.022),
          new THREE.Vector2(0.24, 0.048),
          new THREE.Vector2(0.18, 0.062),
          new THREE.Vector2(0.06, 0.068),
          new THREE.Vector2(0, 0.068),
        ];
        return new THREE.LatheGeometry(pts, 32);
      },
      (g) => g.dispose(),
    );
    const arm1Geo = this.registry.acquire(
      'office:lampArm1Geo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.018, 0.02, 0.92, 12),
      (g) => g.dispose(),
    );
    const arm2Geo = this.registry.acquire(
      'office:lampArm2Geo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.016, 0.018, 0.78, 12),
      (g) => g.dispose(),
    );
    const jointGeo = this.registry.acquire(
      'office:lampJointGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.038, 0.038, 0.056, 18),
      (g) => g.dispose(),
    );
    const shadeGeo = this.registry.acquire(
      'office:lampShadeGeo',
      owner,
      'geometry',
      4096,
      () => createLampShadeGeometry(),
      (g) => g.dispose(),
    );
    const bulbGeo = this.registry.acquire(
      'office:lampBulbGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.SphereGeometry(0.068, 18, 14),
      (g) => g.dispose(),
    );
    const beamConeGeo = this.registry.acquire(
      'office:lampBeamGeo',
      owner,
      'geometry',
      4096,
      () => new THREE.CylinderGeometry(0.26, 1.48, 1.56, 36, 1, true),
      (g) => g.dispose(),
    );

    const shadeInnerMat = this.registry.acquire(
      'office:lampShadeInnerMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xf4d29a,
          emissive: 0xffb858,
          emissiveIntensity: 0.42,
          roughness: 0.34,
          metalness: 0.65,
          side: THREE.BackSide,
        }),
      (m) => m.dispose(),
    );
    this.lampBulbMat = this.registry.acquire(
      'office:lampBulbMat',
      owner,
      'material',
      512,
      () => createDirectionalBulbMaterial(),
      (m) => m.dispose(),
    );
    const beamMat = this.registry.acquire(
      'office:lampBeamMat',
      owner,
      'material',
      1024,
      () => createSoftLampHazeMaterial(),
      (m) => m.dispose(),
    );

    const base = new THREE.Mesh(baseGeo, metalMat);
    base.castShadow = true;
    base.receiveShadow = true;

    const baseRing = new THREE.Mesh(
      this.registry.acquire(
        'office:lampBaseRingGeo',
        owner,
        'geometry',
        1024,
        () => new THREE.TorusGeometry(0.252, 0.008, 10, 36),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.028;

    const arm1A = new THREE.Mesh(arm1Geo, metalMat);
    arm1A.position.set(-0.08, 0.48, -0.025);
    arm1A.rotation.z = 0.2;
    const arm1B = new THREE.Mesh(arm1Geo, metalMat);
    arm1B.position.set(-0.08, 0.48, -0.075);
    arm1B.rotation.z = 0.2;

    const elbow = new THREE.Mesh(jointGeo, brassMat);
    elbow.rotation.x = Math.PI / 2;
    elbow.position.set(-0.17, 0.92, -0.05);

    const arm2 = new THREE.Mesh(arm2Geo, metalMat);
    arm2.position.set(0.14, 1.18, 0.06);
    arm2.rotation.z = -0.92;
    arm2.rotation.y = -0.3;

    const headGroup = new THREE.Group();
    headGroup.position.set(0.42, 1.33, 0.18);
    headGroup.rotation.set(0.14, 0.2, 0.46);
    this.lampHeadGroup = headGroup;

    const shadeOuter = new THREE.Mesh(shadeGeo, metalMat);
    shadeOuter.castShadow = true;
    const shadeInner = new THREE.Mesh(shadeGeo, shadeInnerMat);
    shadeInner.scale.setScalar(0.985);

    const shadeRim = new THREE.Mesh(
      this.registry.acquire(
        'office:shadeRimGeo',
        owner,
        'geometry',
        1024,
        () => new THREE.TorusGeometry(0.322, 0.011, 10, 40),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    shadeRim.rotation.x = Math.PI / 2;
    shadeRim.position.y = -0.174;

    const cap = new THREE.Mesh(
      this.registry.acquire(
        'office:lampCapGeo',
        owner,
        'geometry',
        1024,
        () => new THREE.CylinderGeometry(0.052, 0.066, 0.09, 18),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    cap.position.y = 0.215;

    const bulb = new THREE.Mesh(bulbGeo, this.lampBulbMat);
    bulb.position.y = 0.025;

    const beamCone = new THREE.Mesh(beamConeGeo, beamMat);
    beamCone.position.y = -0.92;

    headGroup.add(shadeOuter, shadeInner, shadeRim, cap, bulb, beamCone);
    lamp.add(base, baseRing, arm1A, arm1B, elbow, arm2, headGroup);
    this.rootGroup.add(lamp);
  }

  private buildClosedBook(
    owner: string,
    keySuffix: string,
    coverTex: THREE.CanvasTexture,
    pageEdgesTex: THREE.CanvasTexture,
    spineHex: number,
    brassMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const book = new THREE.Group();

    const boardGeo = this.registry.acquire(
      'office:bookBoardGeo',
      owner,
      'geometry',
      2048,
      () => createBeveledSlabGeometry(0.56, 0.009, 0.72, 0.014, 0.003, 6),
      (g) => g.dispose(),
    );
    const pagesBlockGeo = this.registry.acquire(
      'office:bookPagesBlockGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(0.532, 0.044, 0.692),
      (g) => g.dispose(),
    );
    const spineGeo = this.registry.acquire(
      'office:bookSpineGeo',
      owner,
      'geometry',
      1024,
      () => {
        const g = new THREE.CylinderGeometry(0.032, 0.032, 0.72, 16, 1, false, Math.PI, Math.PI);
        g.rotateX(Math.PI / 2);
        return g;
      },
      (g) => g.dispose(),
    );
    const spineBandGeo = this.registry.acquire(
      'office:bookSpineBandGeo',
      owner,
      'geometry',
      512,
      () => {
        const g = new THREE.TorusGeometry(0.033, 0.003, 6, 16, Math.PI);
        g.rotateZ(Math.PI / 2);
        return g;
      },
      (g) => g.dispose(),
    );

    const coverTopMat = this.registry.acquire(
      `office:bookCoverTopMat:${keySuffix}`,
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          map: coverTex,
          roughness: 0.56,
          metalness: 0.08,
        }),
      (m) => m.dispose(),
    );
    const bindingMat = this.registry.acquire(
      `office:bookBindingMat:${keySuffix}`,
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: spineHex,
          roughness: 0.62,
          metalness: 0.06,
        }),
      (m) => m.dispose(),
    );
    const pageEdgeMat = this.registry.acquire(
      'office:bookPageEdgeMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          map: pageEdgesTex,
          roughness: 0.86,
          metalness: 0.0,
        }),
      (m) => m.dispose(),
    );

    const bottomBoard = new THREE.Mesh(boardGeo, bindingMat);
    bottomBoard.position.y = 0.0045;
    bottomBoard.castShadow = true;
    bottomBoard.receiveShadow = true;

    const topBoard = new THREE.Mesh(boardGeo, coverTopMat);
    topBoard.position.y = 0.0565;
    topBoard.castShadow = true;
    topBoard.receiveShadow = true;

    const pagesBlock = new THREE.Mesh(pagesBlockGeo, pageEdgeMat);
    pagesBlock.position.set(0.01, 0.0305, 0);
    pagesBlock.receiveShadow = true;

    const spine = new THREE.Mesh(spineGeo, bindingMat);
    spine.position.set(-0.268, 0.0305, 0);
    spine.castShadow = true;

    book.add(bottomBoard, topBoard, pagesBlock, spine);

    for (const zBand of [-0.26, -0.1, 0.1, 0.26]) {
      const band = new THREE.Mesh(spineBandGeo, brassMat);
      band.position.set(-0.268, 0.0305, zBand);
      book.add(band);
    }

    return book;
  }

  private buildSafetyJournals(
    owner: string,
    openJournalTex: THREE.CanvasTexture,
    pageEdgesTex: THREE.CanvasTexture,
    coverIntroTex: THREE.CanvasTexture,
    coverSppTex: THREE.CanvasTexture,
    brassMat: THREE.MeshStandardMaterial,
    leatherMat: THREE.MeshStandardMaterial,
    darkMetalMat: THREE.MeshStandardMaterial,
  ): void {
    const journalGroup = new THREE.Group();
    journalGroup.position.set(-0.04, 0.988, 0.06);
    journalGroup.rotation.y = 0.08;

    const coverBackGeo = this.registry.acquire(
      'office:openCoverGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(1.19, 0.016, 0.67, 0.018, 0.004, 8),
      (g) => g.dispose(),
    );
    const openPagesTopGeo = this.registry.acquire(
      'office:openPagesTopGeo',
      owner,
      'geometry',
      8192,
      () => createCurvedOpenPagesTopGeometry(1.12, 0.62),
      (g) => g.dispose(),
    );
    const openPagesBlockGeo = this.registry.acquire(
      'office:openPagesBlockGeo',
      owner,
      'geometry',
      4096,
      () => createCurvedPageBlockGeometry(1.12, 0.62),
      (g) => g.dispose(),
    );
    const pagesTopMat = this.registry.acquire(
      'office:openPagesMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshStandardMaterial({
          map: openJournalTex,
          roughness: 0.82,
          metalness: 0.01,
        }),
      (m) => m.dispose(),
    );
    const pageEdgeMat = this.registry.acquire(
      'office:bookPageEdgeMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          map: pageEdgesTex,
          roughness: 0.86,
          metalness: 0.0,
        }),
      (m) => m.dispose(),
    );

    const coverBack = new THREE.Mesh(coverBackGeo, leatherMat);
    coverBack.position.y = 0.008;
    coverBack.castShadow = true;
    coverBack.receiveShadow = true;

    const pagesBlock = new THREE.Mesh(openPagesBlockGeo, pageEdgeMat);
    pagesBlock.position.y = 0.015;
    pagesBlock.castShadow = true;
    pagesBlock.receiveShadow = true;

    const pagesTop = new THREE.Mesh(openPagesTopGeo, pagesTopMat);
    pagesTop.position.y = 0.0165;
    pagesTop.receiveShadow = true;

    const ribbonGeo = this.registry.acquire(
      'office:ribbonGeo',
      owner,
      'geometry',
      2048,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.005, 0.025, -0.3),
          new THREE.Vector3(0.006, 0.024, 0.02),
          new THREE.Vector3(0.014, 0.025, 0.31),
          new THREE.Vector3(0.026, 0.005, 0.365),
          new THREE.Vector3(0.042, 0.002, 0.43),
        ]);
        return new THREE.TubeGeometry(curve, 20, 0.007, 6, false);
      },
      (g) => g.dispose(),
    );
    const ribbonMat = this.registry.acquire(
      'office:ribbonMat',
      owner,
      'material',
      256,
      () => new THREE.MeshStandardMaterial({ color: 0x9e2620, roughness: 0.72 }),
      (m) => m.dispose(),
    );
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbon.scale.set(1.5, 0.38, 1);

    const penGroup = new THREE.Group();
    const penBarrelGeo = this.registry.acquire(
      'office:penGeo',
      owner,
      'geometry',
      2048,
      () => {
        const pts = [
          new THREE.Vector2(0.001, -0.17),
          new THREE.Vector2(0.006, -0.14),
          new THREE.Vector2(0.011, -0.09),
          new THREE.Vector2(0.012, 0.12),
          new THREE.Vector2(0.009, 0.165),
          new THREE.Vector2(0, 0.17),
        ];
        return new THREE.LatheGeometry(pts, 14);
      },
      (g) => g.dispose(),
    );
    const penClipGeo = this.registry.acquire(
      'office:penClipGeo',
      owner,
      'geometry',
      512,
      () => new THREE.BoxGeometry(0.004, 0.095, 0.007),
      (g) => g.dispose(),
    );
    const penBarrel = new THREE.Mesh(penBarrelGeo, darkMetalMat);
    const penRing = new THREE.Mesh(
      this.registry.acquire(
        'office:penRingGeo',
        owner,
        'geometry',
        512,
        () => new THREE.CylinderGeometry(0.0126, 0.0126, 0.016, 14),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    penRing.position.y = 0.02;
    const penTip = new THREE.Mesh(
      this.registry.acquire(
        'office:penTipGeo',
        owner,
        'geometry',
        512,
        () => new THREE.ConeGeometry(0.007, 0.036, 12),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    penTip.rotation.x = Math.PI;
    penTip.position.y = -0.155;
    const penClip = new THREE.Mesh(penClipGeo, brassMat);
    penClip.position.set(0.013, 0.095, 0);

    penGroup.add(penBarrel, penRing, penTip, penClip);
    penGroup.rotation.set(Math.PI / 2, 0, -0.58);
    penGroup.position.set(0.32, 0.056, 0.14);

    journalGroup.add(coverBack, pagesBlock, pagesTop, ribbon, penGroup);
    this.rootGroup.add(journalGroup);

    const bookBottom = this.buildClosedBook(
      owner,
      'spp',
      coverSppTex,
      pageEdgesTex,
      0x241b2e,
      brassMat,
    );
    bookBottom.position.set(-0.96, 0.975, -0.45);
    bookBottom.rotation.y = 0.24;

    const bookTop = this.buildClosedBook(
      owner,
      'intro',
      coverIntroTex,
      pageEdgesTex,
      0x16283d,
      brassMat,
    );
    bookTop.position.set(-0.93, 1.036, -0.43);
    bookTop.rotation.y = 0.11;

    this.rootGroup.add(bookBottom, bookTop);
  }

  private buildInteractiveDeskObjects(
    owner: string,
    planTex: THREE.CanvasTexture,
    helmetTex: {
      readonly map: THREE.CanvasTexture;
      readonly bumpMap: THREE.CanvasTexture;
      readonly roughnessMap: THREE.CanvasTexture;
    },
    metalMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
    brassMat: THREE.MeshStandardMaterial,
  ): void {
    const planGeo = this.registry.acquire(
      'office:planGeo',
      owner,
      'geometry',
      4096,
      () => createCurledPlanGeometry(0.78, 0.56),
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
          emissiveIntensity: 0.08,
          roughness: 0.64,
          metalness: 0.02,
          side: THREE.DoubleSide,
        }),
      (m) => m.dispose(),
    );
    const weightGeo = this.registry.acquire(
      'office:planWeightGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.042, 0.048, 0.028, 22),
      (g) => g.dispose(),
    );

    this.planGroup = new THREE.Group();
    this.planGroup.userData['scenarioObjectId'] = 'obj-barrier';
    const planSheet = new THREE.Mesh(planGeo, this.planMat);
    planSheet.castShadow = true;
    planSheet.receiveShadow = true;
    const paperweight = new THREE.Mesh(weightGeo, brassMat);
    paperweight.position.set(-0.27, 0.018, -0.19);
    paperweight.castShadow = true;

    this.planGroup.add(planSheet, paperweight);
    this.planGroup.position.set(-1.12, 0.976, 0.34);
    this.planGroup.rotation.y = 0.22;
    this.rootGroup.add(this.planGroup);

    const helmetShellGeo = this.registry.acquire(
      'office:helmetShellGeo',
      owner,
      'geometry',
      16384,
      () => createRealisticHelmetGeometry(),
      (g) => g.dispose(),
    );
    this.helmetMat = this.registry.acquire(
      'office:helmetMat',
      owner,
      'material',
      1024,
      () =>
        new THREE.MeshPhysicalMaterial({
          map: helmetTex.map,
          bumpMap: helmetTex.bumpMap,
          bumpScale: 0.005,
          roughnessMap: helmetTex.roughnessMap,
          color: 0xf4b434,
          emissive: 0xd99b26,
          emissiveIntensity: 0.05,
          roughness: 0.26,
          metalness: 0.06,
          clearcoat: 0.85,
          clearcoatRoughness: 0.16,
          envMapIntensity: 1.05,
        }),
      (m) => m.dispose(),
    );
    const helmetLinerMat = this.registry.acquire(
      'office:helmetLinerMat',
      owner,
      'material',
      256,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x151920,
          roughness: 0.78,
          metalness: 0.05,
          side: THREE.BackSide,
        }),
      (m) => m.dispose(),
    );
    const helmetStripeMat = this.registry.acquire(
      'office:helmetStripeMat',
      owner,
      'material',
      256,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xe6edf6,
          emissive: 0xb8d4f5,
          emissiveIntensity: 0.12,
          roughness: 0.22,
          metalness: 0.55,
        }),
      (m) => m.dispose(),
    );
    const headbandGeo = this.registry.acquire(
      'office:helmetBandGeo',
      owner,
      'geometry',
      1024,
      () => {
        const g = new THREE.TorusGeometry(0.215, 0.013, 8, 30);
        g.rotateX(Math.PI / 2);
        return g;
      },
      (g) => g.dispose(),
    );
    const stripeGeo = this.registry.acquire(
      'office:helmetStripeGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.244, 0.252, 0.022, 16, 1, true, -0.52, 1.04),
      (g) => g.dispose(),
    );
    const strapGeo = this.registry.acquire(
      'office:helmetStrapGeo',
      owner,
      'geometry',
      1024,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.21, 0.035, 0.03),
          new THREE.Vector3(-0.26, 0.012, 0.16),
          new THREE.Vector3(-0.14, 0.008, 0.34),
          new THREE.Vector3(0.08, 0.008, 0.37),
          new THREE.Vector3(0.23, 0.015, 0.2),
          new THREE.Vector3(0.21, 0.035, 0.03),
        ]);
        return new THREE.TubeGeometry(curve, 22, 0.007, 6, false);
      },
      (g) => g.dispose(),
    );
    const strapMat = this.registry.acquire(
      'office:helmetStrapMat',
      owner,
      'material',
      256,
      () => new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.82 }),
      (m) => m.dispose(),
    );

    this.helmetGroup = new THREE.Group();
    this.helmetGroup.userData['scenarioObjectId'] = 'obj-helmet';

    const helmetShell = new THREE.Mesh(helmetShellGeo, this.helmetMat);
    helmetShell.castShadow = true;
    helmetShell.receiveShadow = true;

    const helmetLiner = new THREE.Mesh(helmetShellGeo, helmetLinerMat);
    helmetLiner.scale.set(0.965, 0.965, 0.965);
    helmetLiner.position.y = 0.006;

    const headband = new THREE.Mesh(headbandGeo, strapMat);
    headband.position.y = 0.035;
    headband.scale.set(0.96, 1, 1.12);

    const stripeRight = new THREE.Mesh(stripeGeo, helmetStripeMat);
    stripeRight.position.set(0, 0.078, -0.01);
    stripeRight.rotation.y = Math.PI * 0.5;
    stripeRight.scale.set(1.06, 1, 0.96);

    const stripeLeft = new THREE.Mesh(stripeGeo, helmetStripeMat);
    stripeLeft.position.set(0, 0.078, -0.01);
    stripeLeft.rotation.y = -Math.PI * 0.5;
    stripeLeft.scale.set(1.06, 1, 0.96);

    const chinStrap = new THREE.Mesh(strapGeo, strapMat);
    chinStrap.scale.set(1, 0.45, 1);

    this.helmetGroup.add(helmetShell, helmetLiner, headband, stripeRight, stripeLeft, chinStrap);
    this.helmetGroup.position.set(1.24, 0.977, 0.22);
    this.helmetGroup.rotation.y = -0.68;
    this.rootGroup.add(this.helmetGroup);

    const tabletBodyGeo = this.registry.acquire(
      'office:tabletBodyGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(0.7, 0.022, 0.48, 0.036, 0.006, 12),
      (g) => g.dispose(),
    );
    const tabletBezelGeo = this.registry.acquire(
      'office:tabletBezelGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(0.674, 0.006, 0.454, 0.028, 0.002, 10),
      (g) => g.dispose(),
    );
    const screenGeo = this.registry.acquire(
      'office:tabletScreenGeo',
      owner,
      'geometry',
      512,
      () => new THREE.PlaneGeometry(0.616, 0.396),
      (g) => g.dispose(),
    );
    const tabletGlassMat = this.registry.acquire(
      'office:tabletGlassMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0x090d14,
          roughness: 0.08,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
        }),
      (m) => m.dispose(),
    );
    this.tabletScreenMat = this.registry.acquire(
      'office:tabletScreenMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          map: this.tabletAlertTex,
          emissive: 0xffffff,
          emissiveMap: this.tabletAlertTex,
          emissiveIntensity: 0.72,
          roughness: 0.14,
          metalness: 0.04,
        }),
      (m) => m.dispose(),
    );
    const standBaseGeo = this.registry.acquire(
      'office:tabletStandBaseGeo',
      owner,
      'geometry',
      2048,
      () => createBeveledSlabGeometry(0.28, 0.016, 0.24, 0.024, 0.004, 8),
      (g) => g.dispose(),
    );
    const standArmGeo = this.registry.acquire(
      'office:tabletStandArmGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.14, 0.14, 0.018, 0.012, 0.004, 6),
      (g) => g.dispose(),
    );
    const standLipGeo = this.registry.acquire(
      'office:tabletStandLipGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.22, 0.026, 0.032, 0.006, 0.003, 6),
      (g) => g.dispose(),
    );
    const btnGeo = this.registry.acquire(
      'office:tabletBtnGeo',
      owner,
      'geometry',
      512,
      () => new THREE.BoxGeometry(0.052, 0.006, 0.008),
      (g) => g.dispose(),
    );

    this.tabletGroup = new THREE.Group();
    this.tabletGroup.userData['scenarioObjectId'] = 'obj-supervisor';

    const tabletDeck = new THREE.Group();
    tabletDeck.position.set(0, 0.145, 0.015);
    tabletDeck.rotation.x = 0.56;

    const tabletBody = new THREE.Mesh(tabletBodyGeo, steelMat);
    tabletBody.castShadow = true;
    const tabletBezel = new THREE.Mesh(tabletBezelGeo, tabletGlassMat);
    tabletBezel.position.y = 0.011;
    const tabletScreen = new THREE.Mesh(screenGeo, this.tabletScreenMat);
    tabletScreen.rotation.x = -Math.PI / 2;
    tabletScreen.position.y = 0.0148;
    const powerBtn = new THREE.Mesh(btnGeo, brassMat);
    powerBtn.position.set(0.22, 0, -0.241);

    tabletDeck.add(tabletBody, tabletBezel, tabletScreen, powerBtn);

    const standBase = new THREE.Mesh(standBaseGeo, metalMat);
    standBase.position.set(0, 0.008, -0.02);
    standBase.castShadow = true;
    standBase.receiveShadow = true;

    const standArm = new THREE.Mesh(standArmGeo, brassMat);
    standArm.position.set(0, 0.075, -0.06);
    standArm.rotation.x = -0.34;

    const standLip = new THREE.Mesh(standLipGeo, metalMat);
    standLip.position.set(0, 0.024, 0.125);
    standLip.rotation.x = 0.56;

    this.tabletGroup.add(standBase, standArm, standLip, tabletDeck);
    this.tabletGroup.position.set(0.96, 0.976, -0.42);
    this.tabletGroup.rotation.y = -0.44;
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

    const count = Math.round(78 * Math.max(0.2, profile.effects.particleDensity));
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
          pos[i3] = -1.2 + Math.random() * 2.2;
          pos[i3 + 1] = 1.06 + Math.random() * 1.42;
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
          size: 0.044,
          transparent: true,
          opacity: 0.46,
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
    this.cameraState.focusX = 0;
    this.cameraState.focusY = 1.04;
    this.cameraState.focusZ = -0.05;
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

    if (this.lampSpotLight) {
      this.lampSpotLight.intensity = 24 + Math.sin(this.elapsedSec * 2.0) * 0.55;
    }

    if (this.lampHeadGroup && this.lampBulbMat) {
      this.lampHeadGroup.getWorldQuaternion(this.lampHeadQuat);
      this.lampDownVec.set(0, -1, 0).applyQuaternion(this.lampHeadQuat).normalize();
      const lampUniform = this.lampBulbMat.uniforms['uLampDownWorld'];
      if (lampUniform) {
        (lampUniform.value as THREE.Vector3).copy(this.lampDownVec);
      }
    }

    if (this.dustPoints && dt > 0) {
      const attr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i += 1) {
        let y = attr.getY(i) + dt * (0.036 + (i % 5) * 0.007);
        const x = attr.getX(i) + Math.sin(this.elapsedSec * 0.65 + i) * dt * 0.022;
        if (y > 2.52) y = 1.06;
        attr.setXY(i, x, y);
      }
      attr.needsUpdate = true;
    }

    const lerpRate = Math.min(1, deltaTimeSec * 6);

    if (this.planGroup && this.planMat) {
      const hovered = this.hoveredObjectId === 'obj-barrier';
      const targetY = hovered ? 1.015 : 0.976;
      this.planGroup.position.y += (targetY - this.planGroup.position.y) * lerpRate;
      this.planMat.emissive.setHex(
        this.resolved ? 0x45c486 : this.zoneChecked ? 0xf06565 : 0xd99b26,
      );
      this.planMat.emissiveIntensity = hovered ? 0.36 : 0.08;
    }

    if (this.helmetGroup && this.helmetMat) {
      const hovered = this.hoveredObjectId === 'obj-helmet';
      const targetY = hovered ? 1.04 : 0.977;
      this.helmetGroup.position.y += (targetY - this.helmetGroup.position.y) * lerpRate;
      this.helmetMat.emissive.setHex(
        this.resolved ? 0x45c486 : this.ppeChecked ? 0xf06565 : 0xd99b26,
      );
      this.helmetMat.emissiveIntensity = hovered ? 0.32 : 0.05;
    }

    if (this.tabletGroup && this.tabletScreenMat) {
      const hovered = this.hoveredObjectId === 'obj-supervisor';
      const targetY = hovered ? 1.02 : 0.976;
      this.tabletGroup.position.y += (targetY - this.tabletGroup.position.y) * lerpRate;

      if (this.resolved !== this.tabletShowingResolved) {
        const nextTex = this.resolved ? this.tabletResolvedTex : this.tabletAlertTex;
        if (nextTex) {
          this.tabletScreenMat.map = nextTex;
          this.tabletScreenMat.emissiveMap = nextTex;
          this.tabletScreenMat.needsUpdate = true;
          this.tabletShowingResolved = this.resolved;
        }
      }

      this.tabletScreenMat.emissiveIntensity = hovered ? 1.08 : this.resolved ? 0.86 : 0.72;
    }

    const targetX =
      0.15 + this.cameraState.focusX * 0.45 + this.pointerX * 0.42 * this.motionMultiplier;
    const targetY = 2.38 + this.pointerY * 0.22 * this.motionMultiplier;
    const targetZ =
      this.cameraState.baseZ + this.cameraState.menuPullbackZ + this.cameraState.entryOffsetZ;

    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, deltaTimeSec * 4.5);
    this.camera.lookAt(this.cameraState.focusX, this.cameraState.focusY, this.cameraState.focusZ);
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    this.threeScene.remove(this.rootGroup);
    this.rootGroup.clear();
    this.registry.releaseOwner(`scene:${this.id}`);
    this.lampSpotLight = null;
    this.lampHeadGroup = null;
    this.lampBulbMat = null;
    this.planGroup = null;
    this.planMat = null;
    this.helmetGroup = null;
    this.helmetMat = null;
    this.tabletGroup = null;
    this.tabletScreenMat = null;
    this.tabletAlertTex = null;
    this.tabletResolvedTex = null;
    this.tabletShowingResolved = false;
    this.dustPoints = null;
    this.interactiveRoots = [];
    this.hoveredObjectId = null;
    this.state = 'DISPOSED';
  }
}
