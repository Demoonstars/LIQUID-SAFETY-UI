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
  const geo = new THREE.SphereGeometry(1, 60, 32, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  let minY = Infinity;

  for (let i = 0; i < pos.count; i += 1) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const horiz = Math.hypot(ux, uz);
    const dirX = horiz > 0.0001 ? ux / horiz : 0;
    const dirZ = horiz > 0.0001 ? uz / horiz : 0;

    const crownTaper = 1 - Math.max(0, uy) * 0.075;
    let x = ux * 0.228 * crownTaper;
    let z = uz * 0.276 * crownTaper;
    let y = uy * 0.262;

    const vHalfWidth = 0.145 - Math.max(0, uz) * 0.048;
    const vCrown =
      Math.exp(-Math.pow(ux / Math.max(0.075, vHalfWidth), 4)) *
      smoothstepJS(0.16, 0.52, uy) *
      smoothstepJS(-0.92, -0.58, uz);
    const vCrestEdge =
      Math.exp(-Math.pow((Math.abs(ux) - vHalfWidth * 0.84) / 0.035, 2)) *
      smoothstepJS(0.24, 0.58, uy) *
      smoothstepJS(0.92, 0.6, uy);
    const sideStiffener =
      Math.exp(-Math.pow((Math.abs(ux) - 0.52) / 0.07, 2)) *
      smoothstepJS(0.22, 0.48, uy) *
      smoothstepJS(0.86, 0.58, uy);

    const ridgeBoost = vCrown * 0.025 + vCrestEdge * 0.005 + sideStiffener * 0.008;
    x += ux * ridgeBoost * 0.45;
    y += Math.max(0.28, uy) * ridgeBoost;
    z += uz * ridgeBoost * 0.42;

    const rimT = smoothstepJS(0.3, -0.14, uy);
    const gutterOut = Math.pow(rimT, 1.85) * 0.024;
    const gutterCurl = Math.exp(-Math.pow((rimT - 0.82) / 0.16, 2)) * 0.007;
    x += dirX * gutterOut;
    z += dirZ * gutterOut;
    y += gutterCurl;

    if (dirZ > 0) {
      const frontMask = Math.pow(dirZ, 2.45);
      const visorReach = Math.pow(rimT, 1.7) * frontMask * 0.104;
      z += visorReach;
      y -= visorReach * 0.21;
      x *= 1 + Math.pow(rimT, 2.1) * frontMask * 0.032;
    } else {
      const backMask = Math.pow(-dirZ, 1.9);
      y -= Math.pow(rimT, 2.0) * backMask * 0.022;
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
  const geo = new THREE.PlaneGeometry(width, depth, 48, 12);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const halfW = width * 0.5;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = Math.min(1, Math.abs(x) / halfW);
    const arch = Math.sin(Math.pow(u, 0.7) * Math.PI) * 0.036 * (1 - 0.12 * u);
    const baseThick = 0.005 + u * 0.013;
    const edgeWave = Math.sin((z / depth) * Math.PI) * 0.0024 * u;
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

  const steps = 44;
  for (let i = 0; i <= steps; i += 1) {
    const t = 1 - i / steps;
    const x = -halfW + t * width;
    const u = Math.min(1, Math.abs(x) / halfW);
    const arch = Math.sin(Math.pow(u, 0.7) * Math.PI) * 0.036 * (1 - 0.12 * u);
    const y = 0.005 + u * 0.013 + arch - 0.0012;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.translate(0, 0, -depth * 0.5);
  applyBoxPlanarUvs(geo, width, 0.05, depth);
  return geo;
}

function createCurledPlanGeometry(width: number, depth: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, 28, 20);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const hw = width * 0.5;
  const hd = depth * 0.5;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / hw;
    const nz = z / hd;
    const cornerFrontRight = Math.max(0, nx - 0.32) * Math.max(0, nz - 0.32);
    const cornerFrontLeft = Math.max(0, -nx - 0.44) * Math.max(0, nz - 0.44);
    const ripple = Math.sin(nx * 2.5 + 0.5) * Math.cos(nz * 2.2) * 0.0018;
    const lift =
      0.0028 +
      Math.pow(cornerFrontRight, 1.65) * 0.048 +
      Math.pow(cornerFrontLeft, 1.8) * 0.024 +
      ripple;
    pos.setY(i, Math.max(0.0014, lift));
  }

  geo.computeVertexNormals();
  return geo;
}

function createErgonomicSeatGeometry(): THREE.BufferGeometry {
  const geo = createBeveledSlabGeometry(0.76, 0.092, 0.68, 0.13, 0.034, 14);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const nx = x / 0.38;
    const nz = z / 0.34;
    const sideBolster = Math.pow(Math.abs(nx), 2.4) * 0.02 * (1 - Math.max(0, nz - 0.45));
    const dish = -Math.exp(-(nx * nx * 2.4 + (nz + 0.1) * (nz + 0.1) * 2.8)) * 0.016;
    const waterfall = nz > 0.44 ? -Math.pow((nz - 0.44) / 0.56, 2.0) * 0.044 : 0;

    pos.setY(i, y + sideBolster + dish + waterfall);
  }

  geo.computeVertexNormals();
  return geo;
}

function createChairBolsterGeometry(width: number, height: number): THREE.BufferGeometry {
  const geo = createBeveledSlabGeometry(width, 0.072, height, 0.048, 0.026, 12);
  geo.rotateX(Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const hw = width * 0.5;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / hw;
    const wrap = Math.pow(Math.abs(nx), 2.1) * 0.068;
    pos.setZ(i, z + wrap);
  }

  geo.computeVertexNormals();
  return geo;
}

function createLampShadeGeometry(): THREE.BufferGeometry {
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.015, 0.21),
    new THREE.Vector2(0.062, 0.205),
    new THREE.Vector2(0.088, 0.16),
    new THREE.Vector2(0.145, 0.092),
    new THREE.Vector2(0.228, -0.02),
    new THREE.Vector2(0.296, -0.12),
    new THREE.Vector2(0.324, -0.175),
    new THREE.Vector2(0.31, -0.184),
  ];
  const geo = new THREE.LatheGeometry(points, 44);
  geo.computeVertexNormals();
  return geo;
}

function createDirectionalBulbMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffe6b0) },
      uWarmCore: { value: new THREE.Color(0xd68c32) },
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
        float directGlow = smoothstep(0.34, 0.86, facingCamera);
        float ndv = max(dot(normalize(vWorldNormal), viewDir), 0.0);

        vec3 baseMat = uWarmCore * (0.22 + 0.16 * ndv);
        vec3 litGlow = mix(uWarmCore, uColor, pow(ndv, 0.7)) * (directGlow * 1.35);
        gl_FragColor = vec4(baseMat + litGlow, 1.0);
      }
    `,
  });
}

function createSpotlightDustMaterial(
  softTex: THREE.CanvasTexture,
  spotOrigin: THREE.Vector3,
  spotDir: THREE.Vector3,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: softTex },
      uColor: { value: new THREE.Color(0xffdfa2) },
      uSpotOrigin: { value: spotOrigin.clone() },
      uSpotDir: { value: spotDir.clone().normalize() },
      uPixelRatio: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform vec3 uSpotOrigin;
      uniform vec3 uSpotDir;
      uniform float uPixelRatio;

      varying float vConeAlpha;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 toP = wp.xyz - uSpotOrigin;
        float dist = length(toP);
        vec3 dir = toP / max(0.001, dist);
        float cosAng = dot(dir, normalize(uSpotDir));

        float coneMask = smoothstep(0.56, 0.90, cosAng);
        float distFade = smoothstep(0.18, 0.48, dist) * (1.0 - smoothstep(1.35, 2.35, dist));
        vConeAlpha = coneMask * distFade * 0.42;

        vec4 mvPos = viewMatrix * wp;
        float camDist = max(1.0, -mvPos.z);
        gl_PointSize = clamp(12.5 * uPixelRatio / camDist, 1.6, 8.5);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;

      varying float vConeAlpha;

      void main() {
        if (vConeAlpha < 0.004) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float alpha = tex.a * vConeAlpha;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

export class IndustrialScene implements SceneContract {
  readonly id: SceneId = 'industrial';
  state: SceneLifecycleState = 'UNLOADED';

  readonly threeScene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 45);

  private readonly registry: ResourceRegistry;
  private readonly rootGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerVec = new THREE.Vector2();
  private readonly lampDownVec = new THREE.Vector3(0, -1, 0);
  private readonly lampHeadQuat = new THREE.Quaternion();
  private readonly spotOriginVec = new THREE.Vector3(-1.12, 2.12, -0.32);
  private readonly spotTargetVec = new THREE.Vector3(-0.02, 0.98, 0.08);
  private readonly spotDirVec = new THREE.Vector3();

  private lampSpotLight: THREE.SpotLight | null = null;
  private lampShadeGlowLight: THREE.PointLight | null = null;
  private tabletGlowLight: THREE.PointLight | null = null;
  private lampHeadGroup: THREE.Group | null = null;
  private lampBulbMat: THREE.ShaderMaterial | null = null;
  private planGroup: THREE.Group | null = null;
  private planMat: THREE.MeshStandardMaterial | null = null;
  private helmetGroup: THREE.Group | null = null;
  private helmetMat: THREE.MeshPhysicalMaterial | null = null;
  private gogglesGroup: THREE.Group | null = null;
  private gogglesFrameMat: THREE.MeshStandardMaterial | null = null;
  private tabletGroup: THREE.Group | null = null;
  private tabletScreenMat: THREE.MeshStandardMaterial | null = null;
  private tabletAlertTex: THREE.CanvasTexture | null = null;
  private tabletResolvedTex: THREE.CanvasTexture | null = null;
  private tabletShowingResolved = false;
  private dustPoints: THREE.Points | null = null;
  private dustMat: THREE.ShaderMaterial | null = null;
  private interactiveRoots: THREE.Object3D[] = [];

  private hoveredObjectId: string | null = null;

  private readonly cameraState = {
    baseZ: 4.05,
    menuPullbackZ: 0,
    entryOffsetZ: 0,
    focusX: 0,
    focusY: 1.04,
    focusZ: 0.02,
  };

  private pointerX = 0;
  private pointerY = 0;
  private elapsedSec = 0;
  private motionMultiplier = 1;
  private currentDpr = 1;

  private zoneChecked = false;
  private ppeChecked = false;
  private resolved = false;

  constructor(registry: ResourceRegistry) {
    this.registry = registry;
    this.threeScene.background = new THREE.Color(0x010203);
    this.threeScene.fog = new THREE.FogExp2(0x010203, 0.21);
    this.spotDirVec.subVectors(this.spotTargetVec, this.spotOriginVec).normalize();
    this.camera.position.set(0.14, 2.34, this.cameraState.baseZ);
    this.camera.lookAt(0, 1.02, 0.02);
  }

  setEnvironmentMap(_texture: THREE.Texture | null): void {
    this.threeScene.environment = null;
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
    const targetZ = open ? 1.35 : 0;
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
    let tz = 0.02;

    if (focusTarget === 'plan') {
      tx = -0.56;
      ty = 1.02;
      tz = 0.24;
    } else if (focusTarget === 'helmet') {
      tx = 0.62;
      ty = 1.06;
      tz = 0.18;
    } else if (focusTarget === 'tablet') {
      tx = 0.52;
      ty = 1.12;
      tz = -0.22;
    } else if (focusTarget === 'journal') {
      tx = -0.02;
      ty = 1.02;
      tz = 0.08;
    } else if (focusTarget === 'books') {
      tx = -0.52;
      ty = 1.05;
      tz = -0.2;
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
    const coverRpoTex = this.registry.acquire(
      'office:coverRpoTex',
      owner,
      'texture',
      512 * 640 * 4,
      () => createJournalCoverTexture('НАРЯД-ДОПУСК · РПО', 'Работы повышенной опасности', '#2b1a1c'),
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

    const shadowRes = profile.tier === 'CINEMATIC' || profile.tier === 'HIGH' ? 2048 : 1024;

    this.lampSpotLight = new THREE.SpotLight(0xffcb78, 36, 6.2, Math.PI * 0.31, 0.88, 2.0);
    this.lampSpotLight.position.copy(this.spotOriginVec);
    this.lampSpotLight.target.position.copy(this.spotTargetVec);
    this.lampSpotLight.castShadow = profile.effects.dynamicShadows !== 'none';
    this.lampSpotLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.lampSpotLight.shadow.bias = -0.0003;
    this.lampSpotLight.shadow.normalBias = 0.014;
    this.lampSpotLight.shadow.radius = 3.5;

    this.lampShadeGlowLight = new THREE.PointLight(0xffb44c, 1.5, 1.75, 2.2);
    this.lampShadeGlowLight.position.set(-1.14, 2.15, -0.33);

    const deskBounceLight = new THREE.PointLight(0xffb24c, 1.35, 2.35, 2.2);
    deskBounceLight.position.set(-0.08, 1.24, 0.14);

    this.tabletGlowLight = new THREE.PointLight(0x42c496, 0.52, 1.1, 2.2);
    this.tabletGlowLight.position.set(0.84, 1.18, -0.26);

    this.rootGroup.add(
      this.lampSpotLight,
      this.lampSpotLight.target,
      this.lampShadeGlowLight,
      deskBounceLight,
      this.tabletGlowLight,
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
          bumpScale: 0.024,
          roughnessMap: woodTex.roughnessMap,
          roughness: 0.48,
          metalness: 0.05,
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
          color: 0x262f3b,
          roughness: 0.36,
          metalness: 0.78,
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
          color: 0x7e8a98,
          roughness: 0.28,
          metalness: 0.85,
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
          color: 0xdca956,
          roughness: 0.26,
          metalness: 0.86,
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
          bumpScale: 0.016,
          roughnessMap: leatherTex.roughnessMap,
          roughness: 0.62,
          metalness: 0.06,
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
          roughness: 0.94,
          metalness: 0.02,
          color: 0x0d1118,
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
    backWall.position.set(0, 4.5, -2.7);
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
      coverRpoTex,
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
      () => createBeveledSlabGeometry(4.28, 0.112, 2.1, 0.055, 0.018, 12),
      (g) => g.dispose(),
    );
    const deskTop = new THREE.Mesh(deskTopGeo, woodMat);
    deskTop.position.set(0, 0.92, 0);
    deskTop.receiveShadow = true;
    deskTop.castShadow = true;

    const inlayFrontGeo = this.registry.acquire(
      'office:deskInlayGeo',
      owner,
      'geometry',
      512,
      () => new THREE.BoxGeometry(3.96, 0.004, 0.01),
      (g) => g.dispose(),
    );
    const inlayFront = new THREE.Mesh(inlayFrontGeo, brassMat);
    inlayFront.position.set(0, 0.9765, 0.96);

    const underFrameGeo = this.registry.acquire(
      'office:deskFrameGeo',
      owner,
      'geometry',
      2048,
      () => createBeveledSlabGeometry(3.84, 0.072, 1.66, 0.02, 0.008, 6),
      (g) => g.dispose(),
    );
    const underFrame = new THREE.Mesh(underFrameGeo, metalMat);
    underFrame.position.set(0, 0.835, 0);

    const blotterGeo = this.registry.acquire(
      'office:blotterGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(1.78, 0.014, 1.06, 0.044, 0.004, 10),
      (g) => g.dispose(),
    );
    const blotter = new THREE.Mesh(blotterGeo, leatherMat);
    blotter.position.set(0.04, 0.981, 0.1);
    blotter.receiveShadow = true;

    const blotterTrimGeo = this.registry.acquire(
      'office:blotterTrimGeo',
      owner,
      'geometry',
      512,
      () => {
        const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.72, 0.002, 1.0));
        return g;
      },
      (g) => g.dispose(),
    );
    const blotterTrimMat = this.registry.acquire(
      'office:blotterTrimMat',
      owner,
      'material',
      256,
      () => new THREE.LineBasicMaterial({ color: 0x6f5534, transparent: true, opacity: 0.45 }),
      (m) => m.dispose(),
    );
    const blotterTrim = new THREE.LineSegments(blotterTrimGeo, blotterTrimMat);
    blotterTrim.position.set(0.04, 0.9885, 0.1);

    const legPostGeo = this.registry.acquire(
      'office:legPostGeo',
      owner,
      'geometry',
      2048,
      () => createBeveledSlabGeometry(0.072, 0.84, 0.072, 0.014, 0.008, 6),
      (g) => g.dispose(),
    );
    const legRunnerGeo = this.registry.acquire(
      'office:legRunnerGeo',
      owner,
      'geometry',
      2048,
      () => createBeveledSlabGeometry(0.082, 0.052, 1.72, 0.02, 0.008, 6),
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
    this.rootGroup.add(deskTop, inlayFront, underFrame, blotter, blotterTrim);
  }

  private buildOfficeChair(
    owner: string,
    leatherMat: THREE.MeshStandardMaterial,
    metalMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
  ): void {
    const chair = new THREE.Group();
    chair.position.set(0.56, 0, -1.36);
    chair.rotation.y = -0.46;

    const seatGeo = this.registry.acquire(
      'office:chairSeatGeo',
      owner,
      'geometry',
      8192,
      () => createErgonomicSeatGeometry(),
      (g) => g.dispose(),
    );
    const ribLowGeo = this.registry.acquire(
      'office:chairRibLowGeo',
      owner,
      'geometry',
      4096,
      () => createChairBolsterGeometry(0.68, 0.175),
      (g) => g.dispose(),
    );
    const ribMidGeo = this.registry.acquire(
      'office:chairRibMidGeo',
      owner,
      'geometry',
      4096,
      () => createChairBolsterGeometry(0.72, 0.175),
      (g) => g.dispose(),
    );
    const ribTopGeo = this.registry.acquire(
      'office:chairRibTopGeo',
      owner,
      'geometry',
      4096,
      () => createChairBolsterGeometry(0.66, 0.17),
      (g) => g.dispose(),
    );
    const headrestGeo = this.registry.acquire(
      'office:chairHeadGeo',
      owner,
      'geometry',
      4096,
      () => createChairBolsterGeometry(0.42, 0.145),
      (g) => g.dispose(),
    );
    const sideRailGeo = this.registry.acquire(
      'office:chairSideRailGeo',
      owner,
      'geometry',
      2048,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.35, 0.56, -0.26),
          new THREE.Vector3(0.36, 0.74, -0.34),
          new THREE.Vector3(0.37, 1.0, -0.36),
          new THREE.Vector3(0.34, 1.24, -0.4),
          new THREE.Vector3(0.22, 1.38, -0.43),
        ]);
        return new THREE.TubeGeometry(curve, 20, 0.017, 10, false);
      },
      (g) => g.dispose(),
    );
    const mechGeo = this.registry.acquire(
      'office:chairMechGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.28, 0.08, 0.3, 0.028, 0.01, 6),
      (g) => g.dispose(),
    );
    const spineGeo = this.registry.acquire(
      'office:chairSpineGeo',
      owner,
      'geometry',
      2048,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.48, -0.06),
          new THREE.Vector3(0, 0.54, -0.34),
          new THREE.Vector3(0, 0.88, -0.4),
          new THREE.Vector3(0, 1.24, -0.44),
        ]);
        return new THREE.TubeGeometry(curve, 18, 0.03, 10, false);
      },
      (g) => g.dispose(),
    );
    const stemOuterGeo = this.registry.acquire(
      'office:chairStemOuterGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.044, 0.052, 0.24, 18),
      (g) => g.dispose(),
    );
    const stemInnerGeo = this.registry.acquire(
      'office:chairStemInnerGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.028, 0.028, 0.28, 18),
      (g) => g.dispose(),
    );
    const hubGeo = this.registry.acquire(
      'office:chairHubGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.072, 0.084, 0.085, 20),
      (g) => g.dispose(),
    );
    const spokeGeo = this.registry.acquire(
      'office:chairSpokeGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.4, 0.038, 0.054, 0.015, 0.008, 6),
      (g) => g.dispose(),
    );
    const wheelGeo = this.registry.acquire(
      'office:chairWheelGeo',
      owner,
      'geometry',
      1024,
      () => {
        const g = new THREE.CylinderGeometry(0.036, 0.036, 0.042, 14);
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
          new THREE.Vector3(0, 0.48, -0.06),
          new THREE.Vector3(0.075, 0.54, -0.04),
          new THREE.Vector3(0.1, 0.74, -0.01),
          new THREE.Vector3(0.1, 0.77, 0.14),
        ]);
        return new THREE.TubeGeometry(curve, 14, 0.018, 8, false);
      },
      (g) => g.dispose(),
    );
    const armPadGeo = this.registry.acquire(
      'office:chairArmPadGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.086, 0.032, 0.34, 0.028, 0.01, 8),
      (g) => g.dispose(),
    );

    const seat = new THREE.Mesh(seatGeo, leatherMat);
    seat.position.set(0, 0.54, 0.02);
    seat.castShadow = true;
    seat.receiveShadow = true;

    const ribLow = new THREE.Mesh(ribLowGeo, leatherMat);
    ribLow.position.set(0, 0.74, -0.34);
    ribLow.rotation.x = -0.05;
    ribLow.castShadow = true;

    const ribMid = new THREE.Mesh(ribMidGeo, leatherMat);
    ribMid.position.set(0, 0.94, -0.36);
    ribMid.rotation.x = -0.1;
    ribMid.castShadow = true;

    const ribTop = new THREE.Mesh(ribTopGeo, leatherMat);
    ribTop.position.set(0, 1.14, -0.39);
    ribTop.rotation.x = -0.14;
    ribTop.castShadow = true;

    const headrest = new THREE.Mesh(headrestGeo, leatherMat);
    headrest.position.set(0, 1.35, -0.415);
    headrest.rotation.x = -0.04;
    headrest.castShadow = true;

    const rightRail = new THREE.Mesh(sideRailGeo, steelMat);
    const leftRail = new THREE.Mesh(sideRailGeo, steelMat);
    leftRail.scale.x = -1;

    const mech = new THREE.Mesh(mechGeo, metalMat);
    mech.position.set(0, 0.47, -0.02);

    const spine = new THREE.Mesh(spineGeo, metalMat);
    const stemOuter = new THREE.Mesh(stemOuterGeo, metalMat);
    stemOuter.position.y = 0.22;
    const stemInner = new THREE.Mesh(stemInnerGeo, steelMat);
    stemInner.position.y = 0.36;
    const hub = new THREE.Mesh(hubGeo, metalMat);
    hub.position.y = 0.11;

    const leftArm = new THREE.Mesh(armTubeGeo, steelMat);
    leftArm.position.set(-0.33, 0, 0);
    leftArm.scale.x = -1;
    const leftPad = new THREE.Mesh(armPadGeo, leatherMat);
    leftPad.position.set(-0.43, 0.78, 0.06);

    const rightArm = new THREE.Mesh(armTubeGeo, steelMat);
    rightArm.position.set(0.33, 0, 0);
    const rightPad = new THREE.Mesh(armPadGeo, leatherMat);
    rightPad.position.set(0.43, 0.78, 0.06);

    chair.add(
      seat,
      ribLow,
      ribMid,
      ribTop,
      headrest,
      rightRail,
      leftRail,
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
      spoke.position.set(Math.cos(a) * 0.21, 0.09, Math.sin(a) * 0.21);
      spoke.rotation.y = -a;
      spoke.rotation.z = -0.09;

      const wheel = new THREE.Mesh(wheelGeo, metalMat);
      wheel.position.set(Math.cos(a) * 0.39, 0.036, Math.sin(a) * 0.39);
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
    lamp.position.set(-1.56, 0.976, -0.5);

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
          new THREE.Vector2(0.242, 0.048),
          new THREE.Vector2(0.18, 0.062),
          new THREE.Vector2(0.062, 0.068),
          new THREE.Vector2(0, 0.068),
        ];
        return new THREE.LatheGeometry(pts, 36);
      },
      (g) => g.dispose(),
    );
    const switchGeo = this.registry.acquire(
      'office:lampSwitchGeo',
      owner,
      'geometry',
      512,
      () => new THREE.CylinderGeometry(0.012, 0.014, 0.026, 12),
      (g) => g.dispose(),
    );
    const arm1Geo = this.registry.acquire(
      'office:lampArm1Geo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.016, 0.018, 0.9, 12),
      (g) => g.dispose(),
    );
    const arm2Geo = this.registry.acquire(
      'office:lampArm2Geo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.015, 0.017, 0.78, 12),
      (g) => g.dispose(),
    );
    const jointGeo = this.registry.acquire(
      'office:lampJointGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.036, 0.036, 0.068, 18),
      (g) => g.dispose(),
    );
    const screwGeo = this.registry.acquire(
      'office:lampScrewGeo',
      owner,
      'geometry',
      512,
      () => new THREE.CylinderGeometry(0.022, 0.022, 0.018, 14),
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
      () => new THREE.SphereGeometry(0.062, 18, 14),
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
          emissive: 0xffb24c,
          emissiveIntensity: 0.45,
          roughness: 0.34,
          metalness: 0.62,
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

    const toggleSwitch = new THREE.Mesh(switchGeo, brassMat);
    toggleSwitch.position.set(0.14, 0.064, 0.11);
    toggleSwitch.rotation.z = -0.25;

    const arm1A = new THREE.Mesh(arm1Geo, metalMat);
    arm1A.position.set(-0.08, 0.47, -0.022);
    arm1A.rotation.z = 0.2;
    const arm1B = new THREE.Mesh(arm1Geo, metalMat);
    arm1B.position.set(-0.08, 0.47, -0.072);
    arm1B.rotation.z = 0.2;

    const elbow = new THREE.Mesh(jointGeo, brassMat);
    elbow.rotation.x = Math.PI / 2;
    elbow.position.set(-0.17, 0.9, -0.047);

    const thumbScrew = new THREE.Mesh(screwGeo, brassMat);
    thumbScrew.rotation.x = Math.PI / 2;
    thumbScrew.position.set(-0.17, 0.9, 0.005);

    const arm2 = new THREE.Mesh(arm2Geo, metalMat);
    arm2.position.set(0.14, 1.15, 0.06);
    arm2.rotation.z = -0.92;
    arm2.rotation.y = -0.3;

    const headGroup = new THREE.Group();
    headGroup.position.set(0.42, 1.29, 0.18);
    headGroup.rotation.set(0.08, 0.22, 0.5);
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
    shadeRim.position.y = -0.176;

    const cap = new THREE.Mesh(
      this.registry.acquire(
        'office:lampCapGeo',
        owner,
        'geometry',
        1024,
        () => new THREE.CylinderGeometry(0.052, 0.068, 0.095, 18),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    cap.position.y = 0.22;

    const ventRing = new THREE.Mesh(
      this.registry.acquire(
        'office:lampVentRingGeo',
        owner,
        'geometry',
        512,
        () => new THREE.TorusGeometry(0.064, 0.006, 8, 22),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    ventRing.rotation.x = Math.PI / 2;
    ventRing.position.y = 0.172;

    const bulb = new THREE.Mesh(bulbGeo, this.lampBulbMat);
    bulb.position.y = 0.055;

    headGroup.add(shadeOuter, shadeInner, shadeRim, cap, ventRing, bulb);
    lamp.add(base, baseRing, toggleSwitch, arm1A, arm1B, elbow, thumbScrew, arm2, headGroup);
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
          roughness: 0.54,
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
          roughness: 0.6,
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
    coverRpoTex: THREE.CanvasTexture,
    brassMat: THREE.MeshStandardMaterial,
    leatherMat: THREE.MeshStandardMaterial,
    darkMetalMat: THREE.MeshStandardMaterial,
  ): void {
    const journalGroup = new THREE.Group();
    journalGroup.position.set(-0.02, 0.988, 0.12);
    journalGroup.rotation.y = 0.07;

    const coverBackGeo = this.registry.acquire(
      'office:openCoverGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(1.2, 0.016, 0.68, 0.018, 0.004, 8),
      (g) => g.dispose(),
    );
    const cornerTipGeo = this.registry.acquire(
      'office:journalCornerGeo',
      owner,
      'geometry',
      512,
      () => new THREE.BoxGeometry(0.055, 0.02, 0.055),
      (g) => g.dispose(),
    );
    const openPagesTopGeo = this.registry.acquire(
      'office:openPagesTopGeo',
      owner,
      'geometry',
      8192,
      () => createCurvedOpenPagesTopGeometry(1.13, 0.62),
      (g) => g.dispose(),
    );
    const openPagesBlockGeo = this.registry.acquire(
      'office:openPagesBlockGeo',
      owner,
      'geometry',
      4096,
      () => createCurvedPageBlockGeometry(1.13, 0.62),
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

    for (const [cx, cz] of [
      [-0.575, -0.315],
      [0.575, -0.315],
      [-0.575, 0.315],
      [0.575, 0.315],
    ] as const) {
      const tip = new THREE.Mesh(cornerTipGeo, brassMat);
      tip.position.set(cx, 0.009, cz);
      journalGroup.add(tip);
    }

    const pagesBlock = new THREE.Mesh(openPagesBlockGeo, pageEdgeMat);
    pagesBlock.position.y = 0.015;
    pagesBlock.castShadow = true;
    pagesBlock.receiveShadow = true;

    const pagesTop = new THREE.Mesh(openPagesTopGeo, pagesTopMat);
    pagesTop.position.y = 0.0168;
    pagesTop.receiveShadow = true;

    const ribbonGeo = this.registry.acquire(
      'office:ribbonGeo',
      owner,
      'geometry',
      2048,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.005, 0.024, -0.3),
          new THREE.Vector3(0.006, 0.023, 0.02),
          new THREE.Vector3(0.014, 0.024, 0.31),
          new THREE.Vector3(0.026, 0.006, 0.37),
          new THREE.Vector3(0.044, 0.002, 0.44),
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
      () => new THREE.MeshStandardMaterial({ color: 0xa4241e, roughness: 0.7 }),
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
    penGroup.rotation.set(Math.PI / 2, 0, -0.56);
    penGroup.position.set(0.32, 0.058, 0.14);

    const rulerGeo = this.registry.acquire(
      'office:brassRulerGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.46, 0.007, 0.044, 0.005, 0.002, 4),
      (g) => g.dispose(),
    );
    const ruler = new THREE.Mesh(rulerGeo, brassMat);
    ruler.position.set(0.18, 0.005, 0.43);
    ruler.rotation.y = -0.08;
    ruler.castShadow = true;

    journalGroup.add(coverBack, pagesBlock, pagesTop, ribbon, penGroup, ruler);
    this.rootGroup.add(journalGroup);

    const bookBase = this.buildClosedBook(
      owner,
      'rpo',
      coverRpoTex,
      pageEdgesTex,
      0x2b1a1c,
      brassMat,
    );
    bookBase.position.set(-0.88, 0.976, -0.35);
    bookBase.rotation.y = 0.28;

    const bookMid = this.buildClosedBook(
      owner,
      'spp',
      coverSppTex,
      pageEdgesTex,
      0x241b2e,
      brassMat,
    );
    bookMid.position.set(-0.86, 1.037, -0.34);
    bookMid.rotation.y = 0.19;

    const bookTop = this.buildClosedBook(
      owner,
      'intro',
      coverIntroTex,
      pageEdgesTex,
      0x16283d,
      brassMat,
    );
    bookTop.position.set(-0.84, 1.098, -0.32);
    bookTop.rotation.y = 0.1;

    this.rootGroup.add(bookBase, bookMid, bookTop);
  }

  private buildSafetyGoggles(
    owner: string,
    brassMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const goggles = new THREE.Group();
    goggles.userData['scenarioObjectId'] = 'obj-goggles';

    const lensGeo = this.registry.acquire(
      'office:gogglesLensGeo',
      owner,
      'geometry',
      2048,
      () => new THREE.CylinderGeometry(0.118, 0.118, 0.068, 28, 1, true, -0.82, 1.64),
      (g) => g.dispose(),
    );
    const rimGeo = this.registry.acquire(
      'office:gogglesRimGeo',
      owner,
      'geometry',
      1024,
      () => {
        const g = new THREE.TorusGeometry(0.121, 0.0085, 8, 24, 1.68);
        g.rotateX(Math.PI / 2);
        g.rotateY(Math.PI / 2 - 0.84);
        return g;
      },
      (g) => g.dispose(),
    );
    const sideCapGeo = this.registry.acquire(
      'office:gogglesSideCapGeo',
      owner,
      'geometry',
      512,
      () => new THREE.CylinderGeometry(0.014, 0.014, 0.066, 12),
      (g) => g.dispose(),
    );
    const strapGeo = this.registry.acquire(
      'office:gogglesStrapGeo',
      owner,
      'geometry',
      1024,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.088, 0.036, 0.074),
          new THREE.Vector3(-0.14, 0.016, -0.02),
          new THREE.Vector3(-0.07, 0.01, -0.11),
          new THREE.Vector3(0.07, 0.01, -0.11),
          new THREE.Vector3(0.14, 0.016, -0.02),
          new THREE.Vector3(0.088, 0.036, 0.074),
        ]);
        return new THREE.TubeGeometry(curve, 22, 0.009, 6, false);
      },
      (g) => g.dispose(),
    );

    const lensMat = this.registry.acquire(
      'office:gogglesLensMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0xd4ecff,
          transparent: true,
          opacity: 0.44,
          roughness: 0.06,
          metalness: 0.05,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          side: THREE.DoubleSide,
        }),
      (m) => m.dispose(),
    );
    this.gogglesFrameMat = this.registry.acquire(
      'office:gogglesFrameMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x1b222c,
          emissive: 0xd99b26,
          emissiveIntensity: 0.02,
          roughness: 0.56,
          metalness: 0.14,
        }),
      (m) => m.dispose(),
    );

    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.y = 0.042;
    lens.castShadow = true;

    const topRim = new THREE.Mesh(rimGeo, this.gogglesFrameMat);
    topRim.position.y = 0.076;
    const bottomRim = new THREE.Mesh(rimGeo, this.gogglesFrameMat);
    bottomRim.position.y = 0.008;

    const leftCap = new THREE.Mesh(sideCapGeo, this.gogglesFrameMat);
    leftCap.position.set(-0.088, 0.042, 0.08);
    const rightCap = new THREE.Mesh(sideCapGeo, this.gogglesFrameMat);
    rightCap.position.set(0.088, 0.042, 0.08);

    const leftVent = new THREE.Mesh(sideCapGeo, brassMat);
    leftVent.scale.set(0.45, 0.35, 0.45);
    leftVent.position.set(-0.095, 0.042, 0.08);
    const rightVent = new THREE.Mesh(sideCapGeo, brassMat);
    rightVent.scale.set(0.45, 0.35, 0.45);
    rightVent.position.set(0.095, 0.042, 0.08);

    const strap = new THREE.Mesh(strapGeo, this.gogglesFrameMat);
    strap.scale.set(1, 0.55, 1);

    goggles.add(lens, topRim, bottomRim, leftCap, rightCap, leftVent, rightVent, strap);
    goggles.position.set(0.76, 0.976, 0.48);
    goggles.rotation.y = -0.34;
    return goggles;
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
          emissiveIntensity: 0.04,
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
      () => {
        const pts = [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.048, 0),
          new THREE.Vector2(0.046, 0.016),
          new THREE.Vector2(0.038, 0.026),
          new THREE.Vector2(0.02, 0.032),
          new THREE.Vector2(0, 0.032),
        ];
        return new THREE.LatheGeometry(pts, 24);
      },
      (g) => g.dispose(),
    );
    const pencilGeo = this.registry.acquire(
      'office:planPencilGeo',
      owner,
      'geometry',
      512,
      () => new THREE.CylinderGeometry(0.0055, 0.0055, 0.28, 6),
      (g) => g.dispose(),
    );
    const pencilMat = this.registry.acquire(
      'office:planPencilMat',
      owner,
      'material',
      256,
      () => new THREE.MeshStandardMaterial({ color: 0xe6a628, roughness: 0.48 }),
      (m) => m.dispose(),
    );

    this.planGroup = new THREE.Group();
    this.planGroup.userData['scenarioObjectId'] = 'obj-barrier';
    const planSheet = new THREE.Mesh(planGeo, this.planMat);
    planSheet.castShadow = true;
    planSheet.receiveShadow = true;
    const paperweight = new THREE.Mesh(weightGeo, brassMat);
    paperweight.position.set(-0.27, 0.003, -0.18);
    paperweight.castShadow = true;
    const pencil = new THREE.Mesh(pencilGeo, pencilMat);
    pencil.rotation.set(Math.PI / 2, 0, 0.42);
    pencil.position.set(0.18, 0.01, -0.14);
    pencil.castShadow = true;

    this.planGroup.add(planSheet, paperweight, pencil);
    this.planGroup.position.set(-1.04, 0.976, 0.36);
    this.planGroup.rotation.y = 0.2;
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
          emissiveIntensity: 0.03,
          roughness: 0.24,
          metalness: 0.05,
          clearcoat: 0.92,
          clearcoatRoughness: 0.14,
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
          color: 0x101318,
          roughness: 0.84,
          metalness: 0.04,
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
          color: 0xe6eef7,
          emissive: 0xb8d4f5,
          emissiveIntensity: 0.08,
          roughness: 0.24,
          metalness: 0.45,
        }),
      (m) => m.dispose(),
    );
    const headbandGeo = this.registry.acquire(
      'office:helmetBandGeo',
      owner,
      'geometry',
      1024,
      () => {
        const g = new THREE.TorusGeometry(0.21, 0.013, 8, 30);
        g.rotateX(Math.PI / 2);
        return g;
      },
      (g) => g.dispose(),
    );
    const slotGeo = this.registry.acquire(
      'office:helmetSlotGeo',
      owner,
      'geometry',
      512,
      () => new THREE.BoxGeometry(0.012, 0.032, 0.052),
      (g) => g.dispose(),
    );
    const stripeGeo = this.registry.acquire(
      'office:helmetStripeGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.238, 0.246, 0.02, 16, 1, true, -0.48, 0.96),
      (g) => g.dispose(),
    );
    const strapGeo = this.registry.acquire(
      'office:helmetStrapGeo',
      owner,
      'geometry',
      1024,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.205, 0.034, 0.03),
          new THREE.Vector3(-0.255, 0.012, 0.16),
          new THREE.Vector3(-0.13, 0.008, 0.34),
          new THREE.Vector3(0.08, 0.008, 0.37),
          new THREE.Vector3(0.225, 0.014, 0.2),
          new THREE.Vector3(0.205, 0.034, 0.03),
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
      () => new THREE.MeshStandardMaterial({ color: 0x161a21, roughness: 0.84 }),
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
    headband.position.y = 0.034;
    headband.scale.set(0.95, 1, 1.12);

    const slotRight = new THREE.Mesh(slotGeo, strapMat);
    slotRight.position.set(0.232, 0.056, 0.01);
    const slotLeft = new THREE.Mesh(slotGeo, strapMat);
    slotLeft.position.set(-0.232, 0.056, 0.01);

    const stripeRight = new THREE.Mesh(stripeGeo, helmetStripeMat);
    stripeRight.position.set(0, 0.082, -0.01);
    stripeRight.rotation.y = Math.PI * 0.5;
    stripeRight.scale.set(1.06, 1, 0.96);

    const stripeLeft = new THREE.Mesh(stripeGeo, helmetStripeMat);
    stripeLeft.position.set(0, 0.082, -0.01);
    stripeLeft.rotation.y = -Math.PI * 0.5;
    stripeLeft.scale.set(1.06, 1, 0.96);

    const chinStrap = new THREE.Mesh(strapGeo, strapMat);
    chinStrap.scale.set(1, 0.45, 1);

    this.helmetGroup.add(
      helmetShell,
      helmetLiner,
      headband,
      slotRight,
      slotLeft,
      stripeRight,
      stripeLeft,
      chinStrap,
    );
    this.helmetGroup.position.set(1.16, 0.977, 0.2);
    this.helmetGroup.rotation.y = -0.68;
    this.rootGroup.add(this.helmetGroup);

    this.gogglesGroup = this.buildSafetyGoggles(owner, brassMat);
    this.rootGroup.add(this.gogglesGroup);

    const tabletBodyGeo = this.registry.acquire(
      'office:tabletBodyGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(0.7, 0.022, 0.48, 0.036, 0.006, 12),
      (g) => g.dispose(),
    );
    const bumperGeo = this.registry.acquire(
      'office:tabletBumperGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.085, 0.028, 0.085, 0.022, 0.006, 6),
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
          color: 0x070a10,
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
          emissiveIntensity: 0.78,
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

    for (const [bx, bz] of [
      [-0.32, -0.21],
      [0.32, -0.21],
      [-0.32, 0.21],
      [0.32, 0.21],
    ] as const) {
      const bumper = new THREE.Mesh(bumperGeo, strapMat);
      bumper.position.set(bx, 0, bz);
      tabletDeck.add(bumper);
    }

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
    this.tabletGroup.position.set(0.92, 0.976, -0.36);
    this.tabletGroup.rotation.y = -0.44;
    this.rootGroup.add(this.tabletGroup);

    this.interactiveRoots = [this.planGroup, this.helmetGroup, this.gogglesGroup, this.tabletGroup];
  }

  private rebuildDustMotes(profile: QualityProfile): void {
    const owner = `scene:${this.id}`;
    if (this.dustPoints) {
      this.rootGroup.remove(this.dustPoints);
      this.registry.release('office:dustGeo', owner);
      this.registry.release('office:dustMat', owner);
      this.dustPoints = null;
      this.dustMat = null;
    }

    const count = Math.round(70 * Math.max(0.2, profile.effects.particleDensity));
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
          pos[i3] = -1.1 + Math.random() * 1.85;
          pos[i3 + 1] = 1.04 + Math.random() * 1.05;
          pos[i3 + 2] = -0.48 + Math.random() * 1.05;
        }
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        return g;
      },
      (g) => g.dispose(),
    );
    this.dustMat = this.registry.acquire(
      'office:dustMat',
      owner,
      'material',
      512,
      () => createSpotlightDustMaterial(tex, this.spotOriginVec, this.spotDirVec),
      (m) => m.dispose(),
    );
    const prUniform = this.dustMat.uniforms['uPixelRatio'];
    if (prUniform) {
      prUniform.value = this.currentDpr;
    }

    this.dustPoints = new THREE.Points(geo, this.dustMat);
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
    this.cameraState.focusZ = 0.02;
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

  resize(width: number, height: number, dpr: number): void {
    const safeHeight = Math.max(1, height);
    this.currentDpr = Math.max(1, dpr);
    this.camera.aspect = width / safeHeight;
    const isPortrait = this.camera.aspect < 0.85;
    this.cameraState.baseZ = isPortrait ? 5.55 : 4.05;
    this.camera.updateProjectionMatrix();

    if (this.dustMat) {
      const prUniform = this.dustMat.uniforms['uPixelRatio'];
      if (prUniform) {
        prUniform.value = this.currentDpr;
      }
    }
  }

  update(deltaTimeSec: number): void {
    if (this.state !== 'ACTIVE') return;

    const dt = deltaTimeSec * this.motionMultiplier;
    this.elapsedSec += dt;

    if (this.lampSpotLight) {
      this.lampSpotLight.intensity = 36 + Math.sin(this.elapsedSec * 2.0) * 0.7;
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
        let y = attr.getY(i) + dt * (0.032 + (i % 5) * 0.006);
        const x = attr.getX(i) + Math.sin(this.elapsedSec * 0.6 + i) * dt * 0.02;
        if (y > 2.12) y = 1.04;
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
      this.planMat.emissiveIntensity = hovered ? 0.34 : 0.04;
    }

    if (this.helmetGroup && this.helmetMat) {
      const hovered = this.hoveredObjectId === 'obj-helmet';
      const targetY = hovered ? 1.035 : 0.977;
      this.helmetGroup.position.y += (targetY - this.helmetGroup.position.y) * lerpRate;
      this.helmetMat.emissive.setHex(
        this.resolved ? 0x45c486 : this.ppeChecked ? 0xf06565 : 0xd99b26,
      );
      this.helmetMat.emissiveIntensity = hovered ? 0.28 : 0.03;
    }

    if (this.gogglesGroup && this.gogglesFrameMat) {
      const hovered = this.hoveredObjectId === 'obj-goggles';
      const targetY = hovered ? 1.018 : 0.976;
      this.gogglesGroup.position.y += (targetY - this.gogglesGroup.position.y) * lerpRate;
      this.gogglesFrameMat.emissive.setHex(this.resolved ? 0x45c486 : 0xd99b26);
      this.gogglesFrameMat.emissiveIntensity = hovered ? 0.35 : 0.02;
    }

    if (this.tabletGroup && this.tabletScreenMat) {
      const hovered = this.hoveredObjectId === 'obj-supervisor';
      const targetY = hovered ? 1.018 : 0.976;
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

      if (this.tabletGlowLight) {
        this.tabletGlowLight.color.setHex(this.resolved ? 0x3fd293 : 0xf0b85c);
      }

      this.tabletScreenMat.emissiveIntensity = hovered ? 1.08 : this.resolved ? 0.88 : 0.78;
    }

    const targetX =
      0.14 + this.cameraState.focusX * 0.45 + this.pointerX * 0.38 * this.motionMultiplier;
    const targetY = 2.34 + this.pointerY * 0.2 * this.motionMultiplier;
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
    this.lampShadeGlowLight = null;
    this.tabletGlowLight = null;
    this.lampHeadGroup = null;
    this.lampBulbMat = null;
    this.planGroup = null;
    this.planMat = null;
    this.helmetGroup = null;
    this.helmetMat = null;
    this.gogglesGroup = null;
    this.gogglesFrameMat = null;
    this.tabletGroup = null;
    this.tabletScreenMat = null;
    this.tabletAlertTex = null;
    this.tabletResolvedTex = null;
    this.tabletShowingResolved = false;
    this.dustPoints = null;
    this.dustMat = null;
    this.interactiveRoots = [];
    this.hoveredObjectId = null;
    this.state = 'DISPOSED';
  }
}
