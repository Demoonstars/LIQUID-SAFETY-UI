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

interface DustMote {
  baseX: number;
  baseY: number;
  baseZ: number;
  driftOffsetY: number;
  driftSpeedY: number;
  ampX: number;
  ampY: number;
  ampZ: number;
  freqX: number;
  freqY: number;
  freqZ: number;
  phaseX: number;
  phaseY: number;
  phaseZ: number;
}

const JOURNAL_PAGES_WIDTH = 1.12;
const JOURNAL_PAGES_DEPTH = 0.62;
const JOURNAL_CREASE_RATIO = 0.485;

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

function sampleOpenJournalHeight(
  x: number,
  z: number,
  width = JOURNAL_PAGES_WIDTH,
  depth = JOURNAL_PAGES_DEPTH,
): number {
  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const creaseX = (JOURNAL_CREASE_RATIO - 0.5) * width;
  const nz = Math.max(-1, Math.min(1, z / halfD));

  if (x < creaseX) {
    const span = Math.max(0.01, halfW + creaseX);
    const u = Math.min(1, (creaseX - x) / span);
    const spineRise = 1 - Math.exp(-u * 10.5);
    const stackHeight = 0.014 * Math.pow(u, 0.72);
    const arch = Math.sin(Math.pow(u, 0.64) * Math.PI) * 0.024 * (1 - 0.22 * u);
    const subtleWave = Math.sin((z / depth) * Math.PI) * 0.0018 * u;
    return 0.0045 + (stackHeight + arch) * spineRise + subtleWave;
  }

  const span = Math.max(0.01, halfW - creaseX);
  const u = Math.min(1, (x - creaseX) / span);
  const spineRise = 1 - Math.exp(-u * 9.2);
  const stackHeight = 0.025 * Math.pow(u, 0.68);
  const arch = Math.sin(Math.pow(u, 0.6) * Math.PI) * 0.034 * (1 - 0.16 * u);
  const cornerCurl =
    smoothstepJS(0.66, 1.0, u) * smoothstepJS(-0.32, -1.0, nz) * 0.012;
  const bottomRelax = smoothstepJS(0.7, 1.0, u) * smoothstepJS(0.45, 1.0, nz) * 0.004;
  const subtleWave = Math.sin((z / depth) * Math.PI + 0.35) * 0.002 * u;

  return 0.0045 + (stackHeight + arch) * spineRise + cornerCurl + bottomRelax + subtleWave;
}

function createCurvedOpenPagesTopGeometry(width: number, depth: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, 64, 18);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, sampleOpenJournalHeight(x, z, width, depth));
  }

  geo.computeVertexNormals();
  return geo;
}

function createCurvedPageBlockGeometry(width: number, depth: number): THREE.BufferGeometry {
  const halfW = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW + 0.012, 0);
  shape.lineTo(halfW - 0.014, 0);
  shape.lineTo(halfW, sampleOpenJournalHeight(halfW, 0, width, depth) - 0.0014);

  const steps = 52;
  for (let i = 1; i < steps; i += 1) {
    const t = 1 - i / steps;
    const x = -halfW + t * width;
    const y = sampleOpenJournalHeight(x, 0, width, depth) - 0.0014;
    shape.lineTo(x, y);
  }
  shape.lineTo(-halfW, sampleOpenJournalHeight(-halfW, 0, width, depth) - 0.0014);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.translate(0, 0, -depth * 0.5);
  applyBoxPlanarUvs(geo, width, 0.055, depth);
  return geo;
}

/**
 * Промышленная защитная каска (профиль типа СОМЗ-55 / MSA V-Gard):
 * приземистый овальный купол, чёткий трапециевидный V-гребень с боковыми канавками,
 * лобовой щиток, водоотводный жёлоб с отбортовкой и плоский козырёк.
 * Верхняя планарная UV-развёртка исключает сферическое сжатие на макушке.
 */
function createRealisticHelmetGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 72, 42, 0, Math.PI * 2, 0, Math.PI * 0.555);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);

  let minY = Infinity;

  for (let i = 0; i < pos.count; i += 1) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);
    const horiz = Math.hypot(ux, uz);
    const dirX = horiz > 0.0001 ? ux / horiz : 0;
    const dirZ = horiz > 0.0001 ? uz / horiz : 0;

    const crownFlatten = 1 - Math.pow(Math.max(0, uy), 3.2) * 0.12;
    const crownTaper = 1 - Math.max(0, uy) * 0.06;
    let x = ux * 0.214 * crownTaper;
    let z = uz * 0.252 * crownTaper;
    let y = uy * 0.208 * crownFlatten;

    // Чёткий V-образный гребень жёсткости (сужается ко лбу, расширяется к затылку)
    const vHalfWidth = 0.095 + (1 - uz) * 0.065;
    const vProfile = 1 - smoothstepJS(vHalfWidth * 0.72, vHalfWidth * 1.12, Math.abs(ux));
    const vMask =
      smoothstepJS(0.26, 0.48, uy) *
      smoothstepJS(-0.92, -0.58, uz) *
      smoothstepJS(0.84, 0.52, uz);
    const vGroove =
      Math.exp(-Math.pow((Math.abs(ux) - vHalfWidth * 1.18) / 0.042, 2)) *
      smoothstepJS(0.28, 0.52, uy) *
      smoothstepJS(0.84, 0.5, uz);

    // Боковые рёбра жёсткости на висках
    const templeRib =
      Math.exp(-Math.pow((Math.abs(ux) - 0.64) / 0.055, 2)) *
      smoothstepJS(0.2, 0.44, uy) *
      smoothstepJS(0.76, 0.46, uy);

    const ridgeDelta = vProfile * vMask * 0.024 - vGroove * 0.0065 + templeRib * 0.006;
    x += ux * ridgeDelta * 0.28;
    y += Math.max(0.32, uy) * ridgeDelta;
    z += uz * ridgeDelta * 0.26;

    // Плоский лобовой щиток под эмблему / маркировку
    const browPad =
      Math.exp(-Math.pow(ux / 0.24, 2)) *
      Math.exp(-Math.pow((uz - 0.76) / 0.2, 2)) *
      smoothstepJS(0.24, 0.42, uy) *
      smoothstepJS(0.82, 0.56, uy);
    z -= browPad * 0.006;

    // Водоотводный жёлоб и отбортовка по периметру
    const rimT = smoothstepJS(0.25, -0.15, uy);
    const gutterOut = Math.pow(rimT, 1.75) * 0.025;
    const gutterCurl = Math.exp(-Math.pow((rimT - 0.85) / 0.13, 2)) * 0.0085;
    x += dirX * gutterOut;
    z += dirZ * gutterOut;
    y += gutterCurl;

    // Вытянутый, чуть более плоский передний козырёк
    if (dirZ > 0) {
      const frontMask = Math.pow(dirZ, 2.25);
      const visorReach = Math.pow(rimT, 1.55) * frontMask * 0.092;
      z += visorReach;
      y -= visorReach * 0.14;
      x *= 1 + Math.pow(rimT, 1.9) * frontMask * 0.04;
    } else {
      const backMask = Math.pow(-dirZ, 1.8);
      y -= Math.pow(rimT, 2.0) * backMask * 0.022;
    }

    if (y < minY) minY = y;
    pos.setXYZ(i, x, y, z);

    // Планарная верхняя проекция UV (v=0 — затылок, v=1 — козырёк)
    const u = Math.max(0.01, Math.min(0.99, 0.5 + x / 0.56));
    const v = Math.max(0.01, Math.min(0.99, 0.45 + z / 0.7));
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = 1 - v;
  }

  for (let i = 0; i < pos.count; i += 1) {
    pos.setY(i, pos.getY(i) - minY);
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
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
    const cornerFrontRight = Math.max(0, nx - 0.35) * Math.max(0, nz - 0.35);
    const cornerFrontLeft = Math.max(0, -nx - 0.45) * Math.max(0, nz - 0.45);
    const ripple = Math.sin(nx * 2.4 + 0.5) * Math.cos(nz * 2.1) * 0.0014;
    const lift =
      0.0025 +
      Math.pow(cornerFrontRight, 1.7) * 0.036 +
      Math.pow(cornerFrontLeft, 1.8) * 0.02 +
      ripple;
    pos.setY(i, Math.max(0.0016, lift));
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
  const geo = createBeveledSlabGeometry(width, 0.074, height, 0.05, 0.028, 12);
  geo.rotateX(Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const hw = width * 0.5;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / hw;
    const wrap = Math.pow(Math.abs(nx), 2.1) * 0.07;
    pos.setZ(i, z + wrap);
  }

  geo.computeVertexNormals();
  return geo;
}

function createLampShadeGeometry(): THREE.BufferGeometry {
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.015, 0.185),
    new THREE.Vector2(0.058, 0.18),
    new THREE.Vector2(0.084, 0.14),
    new THREE.Vector2(0.138, 0.076),
    new THREE.Vector2(0.214, -0.028),
    new THREE.Vector2(0.278, -0.118),
    new THREE.Vector2(0.304, -0.168),
    new THREE.Vector2(0.29, -0.176),
  ];
  const geo = new THREE.LatheGeometry(points, 48);
  geo.computeVertexNormals();
  return geo;
}

function createDirectionalBulbMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffdfa2) },
      uWarmCore: { value: new THREE.Color(0xc47e2b) },
      uLampDownWorld: { value: new THREE.Vector3(0, -1, 0) },
      uSurge: { value: 0.0 },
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
      uniform float uSurge;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float facingCamera = dot(normalize(uLampDownWorld), viewDir);
        float directGlow = smoothstep(0.45, 0.92, facingCamera);
        float ndv = max(dot(normalize(vWorldNormal), viewDir), 0.0);

        float surgeBoost = 1.0 + uSurge * 0.2;
        vec3 baseMat = uWarmCore * (0.18 + 0.12 * ndv) * surgeBoost;
        vec3 litGlow = mix(uWarmCore, uColor, pow(ndv, 0.8)) * (directGlow * 0.82 * surgeBoost);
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
      uColor: { value: new THREE.Color(0xffe6b8) },
      uSpotOrigin: { value: spotOrigin.clone() },
      uSpotDir: { value: spotDir.clone().normalize() },
      uPixelRatio: { value: 1.0 },
      uTime: { value: 0.0 },
      uSurge: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;

      uniform vec3 uSpotOrigin;
      uniform vec3 uSpotDir;
      uniform float uPixelRatio;
      uniform float uTime;
      uniform float uSurge;

      varying float vAlpha;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 toP = wp.xyz - uSpotOrigin;
        float dist = length(toP);
        vec3 dir = toP / max(0.001, dist);
        float cosAng = dot(dir, normalize(uSpotDir));

        float coneMask = smoothstep(0.62, 0.92, cosAng);
        float distFade = smoothstep(0.18, 0.46, dist) * (1.0 - smoothstep(1.25, 2.1, dist));
        float deskFade = smoothstep(0.99, 1.08, wp.y);

        float twinkleA = sin(uTime * 1.15 + aPhase) * 0.5 + 0.5;
        float twinkleB = cos(uTime * 2.35 - aPhase * 1.7) * 0.5 + 0.5;
        float glint = 0.26 + 0.74 * (twinkleA * 0.65 + twinkleB * 0.35);

        vAlpha = coneMask * distFade * deskFade * glint * (0.36 + uSurge * 0.22);

        vec4 mvPos = viewMatrix * wp;
        float camDist = max(1.0, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio / camDist, 1.0, 3.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;

      varying float vAlpha;

      void main() {
        if (vAlpha < 0.005) discard;
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d >= 0.46) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float speck = exp(-d * d * 28.0) * smoothstep(0.46, 0.06, d);
        float alpha = (speck * 0.8 + tex.a * 0.2) * vAlpha;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.65));
      }
    `,
  });
}

function createTabletScreenEqMaterial(initialTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: initialTex },
      uTime: { value: 0.0 },
      uBrightness: { value: 0.8 },
      uAccent: { value: new THREE.Color(0xf0b85c) },
      uEqEnergy: { value: 0.85 },
    },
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
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uBrightness;
      uniform vec3 uAccent;
      uniform float uEqEnergy;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vec4 baseTex = texture2D(uMap, vUv);
        vec3 col = baseTex.rgb * uBrightness;

        vec2 eqMin = vec2(0.605, 0.020);
        vec2 eqMax = vec2(0.845, 0.086);

        if (vUv.x >= eqMin.x && vUv.x <= eqMax.x && vUv.y >= eqMin.y && vUv.y <= eqMax.y) {
          vec2 local = (vUv - eqMin) / (eqMax - eqMin);
          col = mix(col, vec3(0.025, 0.055, 0.085), 0.78);

          float borderX = step(local.x, 0.015) + step(0.985, local.x);
          float borderY = step(local.y, 0.06) + step(0.94, local.y);
          float frame = clamp(borderX + borderY, 0.0, 1.0);
          col += uAccent * frame * 0.22;

          vec2 inner = (local - vec2(0.04, 0.14)) / vec2(0.92, 0.72);
          if (inner.x >= 0.0 && inner.x <= 1.0 && inner.y >= 0.0 && inner.y <= 1.0) {
            float barCount = 12.0;
            float barPos = inner.x * barCount;
            float barIdx = floor(barPos);
            float cellX = fract(barPos);

            float inBarX = smoothstep(0.14, 0.24, cellX) * (1.0 - smoothstep(0.76, 0.86, cellX));

            float seed = barIdx * 1.37 + 0.5;
            float w1 = sin(uTime * (2.6 + mod(barIdx, 4.0) * 0.65) + seed * 2.1) * 0.5 + 0.5;
            float w2 = cos(uTime * (4.3 - mod(barIdx, 3.0) * 0.55) - seed * 1.4) * 0.5 + 0.5;
            float w3 = sin(uTime * 1.25 + barIdx * 0.55) * 0.5 + 0.5;
            float bell = 0.65 + 0.35 * sin((barIdx + 0.5) / barCount * 3.1415926);

            float level = clamp((0.16 + (w1 * 0.48 + w2 * 0.34 + w3 * 0.18) * 0.82 * uEqEnergy) * bell, 0.12, 0.96);
            float peak = min(0.98, level + 0.10 + 0.04 * sin(uTime * 3.1 + seed));

            float segCount = 6.0;
            float segY = fract(inner.y * segCount);
            float segGap = smoothstep(0.08, 0.18, segY) * (1.0 - smoothstep(0.84, 0.94, segY));

            float barFill = step(inner.y, level) * inBarX * segGap;
            float peakCap =
              smoothstep(peak - 0.09, peak - 0.02, inner.y) *
              (1.0 - smoothstep(peak + 0.02, peak + 0.09, inner.y)) *
              inBarX;

            vec3 barCol = mix(uAccent * 0.95, vec3(1.0, 0.96, 0.86), pow(inner.y, 1.25) * 0.68);
            col += barCol * barFill * (1.22 + uEqEnergy * 0.22);
            col += vec3(1.0, 0.98, 0.92) * peakCap * 1.05;
          }
        }

        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float glassSheen = pow(1.0 - ndv, 3.4) * 0.1;
        col += vec3(0.45, 0.62, 0.78) * glassSheen;

        gl_FragColor = vec4(col, 1.0);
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
  private readonly spotOriginVec = new THREE.Vector3(-1.32, 1.9, -0.34);
  private readonly spotTargetVec = new THREE.Vector3(0.04, 0.98, 0.14);
  private readonly spotDirVec = new THREE.Vector3();

  private readonly sceneFog = new THREE.Fog(0x010203, 5.8, 9.8);

  private lampSpotLight: THREE.SpotLight | null = null;
  private lampShadeGlowLight: THREE.PointLight | null = null;
  private deskBounceLight: THREE.PointLight | null = null;
  private chairRimLight: THREE.SpotLight | null = null;
  private tabletGlowLight: THREE.PointLight | null = null;
  private shadeInnerMat: THREE.MeshStandardMaterial | null = null;
  private lampHeadGroup: THREE.Group | null = null;
  private lampBulbMat: THREE.ShaderMaterial | null = null;
  private planGroup: THREE.Group | null = null;
  private planMat: THREE.MeshStandardMaterial | null = null;
  private helmetGroup: THREE.Group | null = null;
  private helmetMat: THREE.MeshPhysicalMaterial | null = null;
  private gogglesGroup: THREE.Group | null = null;
  private gogglesFrameMat: THREE.MeshStandardMaterial | null = null;
  private tabletGroup: THREE.Group | null = null;
  private tabletScreenMat: THREE.ShaderMaterial | null = null;
  private tabletAlertTex: THREE.CanvasTexture | null = null;
  private tabletResolvedTex: THREE.CanvasTexture | null = null;
  private tabletShowingResolved = false;
  private dustPoints: THREE.Points | null = null;
  private dustMat: THREE.ShaderMaterial | null = null;
  private dustMotes: DustMote[] = [];
  private interactiveRoots: THREE.Object3D[] = [];

  private hoveredObjectId: string | null = null;

  private readonly cameraState = {
    baseX: 0.04,
    baseY: 2.42,
    baseZ: 4.7,
    baseLookX: -0.04,
    baseLookY: 0.78,
    baseLookZ: 0.06,
    menuPullbackZ: 0,
    entryOffsetZ: 0,
    focusOffsetX: 0,
    focusOffsetY: 0,
    focusOffsetZ: 0,
  };

  private pointerX = 0;
  private pointerY = 0;
  private elapsedSec = 0;
  private motionMultiplier = 1;
  private currentDpr = 1;

  private lampSurgeCooldown = 9.0;
  private lampSurgeAge = -1;
  private lampSurgeDuration = 1.35;

  private zoneChecked = false;
  private ppeChecked = false;
  private resolved = false;

  constructor(registry: ResourceRegistry) {
    this.registry = registry;
    this.threeScene.background = new THREE.Color(0x010203);
    this.threeScene.fog = this.sceneFog;
    this.spotDirVec.subVectors(this.spotTargetVec, this.spotOriginVec).normalize();
    this.camera.position.set(
      this.cameraState.baseX,
      this.cameraState.baseY,
      this.cameraState.baseZ,
    );
    this.camera.lookAt(
      this.cameraState.baseLookX,
      this.cameraState.baseLookY,
      this.cameraState.baseLookZ,
    );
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
    let fx = 0;
    let fy = 0;
    let fz = 0;

    if (focusTarget === 'plan') {
      fx = -0.58;
      fy = 0.04;
      fz = 0.22;
    } else if (focusTarget === 'helmet') {
      fx = 0.58;
      fy = 0.08;
      fz = 0.14;
    } else if (focusTarget === 'tablet') {
      fx = 0.48;
      fy = 0.12;
      fz = -0.22;
    } else if (focusTarget === 'journal') {
      fx = 0.0;
      fy = 0.04;
      fz = 0.06;
    } else if (focusTarget === 'books') {
      fx = -0.54;
      fy = 0.06;
      fz = -0.22;
    }

    gsap.killTweensOf(this.cameraState, 'focusOffsetX,focusOffsetY,focusOffsetZ');
    if (this.motionMultiplier > 0) {
      gsap.to(this.cameraState, {
        focusOffsetX: fx,
        focusOffsetY: fy,
        focusOffsetZ: fz,
        duration: 0.75,
        ease: 'power3.out',
      });
    } else {
      this.cameraState.focusOffsetX = fx;
      this.cameraState.focusOffsetY = fy;
      this.cameraState.focusOffsetZ = fz;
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
      3 * 512 * 512 * 4,
      () => createHelmetTextures(512),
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
      1280 * 640 * 4,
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

    // Мягкий рассеянный свет лампы (penumbra=1.0, без пересвета бумаги и квадратов Bloom)
    this.lampSpotLight = new THREE.SpotLight(0xffcf88, 13.5, 6.6, Math.PI * 0.37, 1.0, 1.65);
    this.lampSpotLight.position.copy(this.spotOriginVec);
    this.lampSpotLight.target.position.copy(this.spotTargetVec);
    this.lampSpotLight.castShadow = profile.effects.dynamicShadows !== 'none';
    this.lampSpotLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.lampSpotLight.shadow.bias = -0.00035;
    this.lampSpotLight.shadow.normalBias = 0.015;
    this.lampSpotLight.shadow.radius = 4.5;

    this.lampShadeGlowLight = new THREE.PointLight(0xffb85c, 0.72, 1.6, 2.2);
    this.lampShadeGlowLight.position.set(-1.34, 1.92, -0.35);

    this.deskBounceLight = new THREE.PointLight(0xffba64, 0.56, 2.8, 2.0);
    this.deskBounceLight.position.set(0.06, 1.32, 0.18);

    // Аккуратный контровой свет на контур кресла — стены остаются в темноте
    this.chairRimLight = new THREE.SpotLight(0x7ca2d6, 6.4, 3.6, Math.PI * 0.26, 1.0, 2.0);
    this.chairRimLight.position.set(1.02, 2.35, -2.15);
    this.chairRimLight.target.position.set(0.32, 1.05, -1.08);

    this.tabletGlowLight = new THREE.PointLight(0xf0b85c, 0.36, 1.15, 2.2);
    this.tabletGlowLight.position.set(0.84, 1.18, -0.26);

    this.rootGroup.add(
      this.lampSpotLight,
      this.lampSpotLight.target,
      this.lampShadeGlowLight,
      this.deskBounceLight,
      this.chairRimLight,
      this.chairRimLight.target,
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
          bumpScale: 0.025,
          roughnessMap: woodTex.roughnessMap,
          roughness: 0.52,
          metalness: 0.04,
          dithering: true,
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
          roughness: 0.42,
          metalness: 0.74,
          dithering: true,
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
          color: 0x9aa7b8,
          roughness: 0.3,
          metalness: 0.84,
          dithering: true,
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
          roughness: 0.28,
          metalness: 0.85,
          dithering: true,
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
          bumpScale: 0.018,
          roughnessMap: leatherTex.roughnessMap,
          roughness: 0.58,
          metalness: 0.06,
          dithering: true,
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
          roughness: 0.96,
          metalness: 0.01,
          color: 0x090c11,
          dithering: true,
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
    backWall.position.set(0, 4.5, -2.85);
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
      satinSteelMat,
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
      () => createBeveledSlabGeometry(4.24, 0.112, 2.04, 0.055, 0.018, 12),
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
      () => new THREE.BoxGeometry(3.92, 0.004, 0.01),
      (g) => g.dispose(),
    );
    const inlayFront = new THREE.Mesh(inlayFrontGeo, brassMat);
    inlayFront.position.set(0, 0.9765, 0.93);

    const underFrameGeo = this.registry.acquire(
      'office:deskFrameGeo',
      owner,
      'geometry',
      2048,
      () => createBeveledSlabGeometry(3.8, 0.072, 1.62, 0.02, 0.008, 6),
      (g) => g.dispose(),
    );
    const underFrame = new THREE.Mesh(underFrameGeo, metalMat);
    underFrame.position.set(0, 0.835, 0);

    // Коврик точно под центральным журналом (x: -0.70..+0.74) — не задевает чертёж и каску
    const blotterGeo = this.registry.acquire(
      'office:blotterGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(1.44, 0.012, 0.94, 0.04, 0.004, 10),
      (g) => g.dispose(),
    );
    const blotter = new THREE.Mesh(blotterGeo, leatherMat);
    blotter.position.set(0.02, 0.982, 0.14);
    blotter.receiveShadow = true;

    const blotterTrimGeo = this.registry.acquire(
      'office:blotterTrimGeo',
      owner,
      'geometry',
      512,
      () => new THREE.EdgesGeometry(new THREE.BoxGeometry(1.38, 0.002, 0.88)),
      (g) => g.dispose(),
    );
    const blotterTrimMat = this.registry.acquire(
      'office:blotterTrimMat',
      owner,
      'material',
      256,
      () => new THREE.LineBasicMaterial({ color: 0x6f5534, transparent: true, opacity: 0.42 }),
      (m) => m.dispose(),
    );
    const blotterTrim = new THREE.LineSegments(blotterTrimGeo, blotterTrimMat);
    blotterTrim.position.set(0.02, 0.9885, 0.14);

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
      () => createBeveledSlabGeometry(0.082, 0.052, 1.66, 0.02, 0.008, 6),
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
      frontPost.position.set(0, 0.44, 0.68);
      const backPost = new THREE.Mesh(legPostGeo, metalMat);
      backPost.position.set(0, 0.44, -0.68);
      const runner = new THREE.Mesh(legRunnerGeo, metalMat);
      runner.position.set(0, 0.048, 0);

      const frontFoot = new THREE.Mesh(footGeo, brassMat);
      frontFoot.position.set(0, 0.012, 0.7);
      const backFoot = new THREE.Mesh(footGeo, brassMat);
      backFoot.position.set(0, 0.012, -0.7);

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
    chair.position.set(0.32, 0, -1.12);
    chair.rotation.y = -0.34;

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
      () => createChairBolsterGeometry(0.42, 0.15),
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
          new THREE.Vector3(0.36, 0.78, -0.34),
          new THREE.Vector3(0.37, 1.06, -0.36),
          new THREE.Vector3(0.34, 1.32, -0.4),
          new THREE.Vector3(0.22, 1.48, -0.42),
        ]);
        return new THREE.TubeGeometry(curve, 20, 0.018, 10, false);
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
          new THREE.Vector3(0, 0.56, -0.34),
          new THREE.Vector3(0, 0.94, -0.4),
          new THREE.Vector3(0, 1.34, -0.44),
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
          new THREE.Vector3(0.075, 0.56, -0.04),
          new THREE.Vector3(0.1, 0.78, -0.01),
          new THREE.Vector3(0.1, 0.81, 0.14),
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
    seat.position.set(0, 0.56, 0.02);
    seat.castShadow = true;
    seat.receiveShadow = true;

    const ribLow = new THREE.Mesh(ribLowGeo, leatherMat);
    ribLow.position.set(0, 0.8, -0.34);
    ribLow.rotation.x = -0.05;
    ribLow.castShadow = true;

    const ribMid = new THREE.Mesh(ribMidGeo, leatherMat);
    ribMid.position.set(0, 1.0, -0.36);
    ribMid.rotation.x = -0.1;
    ribMid.castShadow = true;

    const ribTop = new THREE.Mesh(ribTopGeo, leatherMat);
    ribTop.position.set(0, 1.21, -0.39);
    ribTop.rotation.x = -0.14;
    ribTop.castShadow = true;

    const headrest = new THREE.Mesh(headrestGeo, leatherMat);
    headrest.position.set(0, 1.44, -0.415);
    headrest.rotation.x = -0.04;
    headrest.castShadow = true;

    const rightRail = new THREE.Mesh(sideRailGeo, steelMat);
    const leftRail = new THREE.Mesh(sideRailGeo, steelMat);
    leftRail.scale.x = -1;

    const mech = new THREE.Mesh(mechGeo, metalMat);
    mech.position.set(0, 0.48, -0.02);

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
    leftPad.position.set(-0.43, 0.82, 0.06);

    const rightArm = new THREE.Mesh(armTubeGeo, steelMat);
    rightArm.position.set(0.33, 0, 0);
    const rightPad = new THREE.Mesh(armPadGeo, leatherMat);
    rightPad.position.set(0.43, 0.82, 0.06);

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
    lamp.position.set(-1.68, 0.976, -0.5);

    const baseGeo = this.registry.acquire(
      'office:lampBaseGeo',
      owner,
      'geometry',
      2048,
      () => {
        const pts = [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.23, 0),
          new THREE.Vector2(0.228, 0.02),
          new THREE.Vector2(0.205, 0.044),
          new THREE.Vector2(0.152, 0.056),
          new THREE.Vector2(0.055, 0.062),
          new THREE.Vector2(0, 0.062),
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
      () => new THREE.CylinderGeometry(0.011, 0.013, 0.024, 12),
      (g) => g.dispose(),
    );
    const arm1Geo = this.registry.acquire(
      'office:lampArm1Geo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.015, 0.017, 0.64, 12),
      (g) => g.dispose(),
    );
    const arm2Geo = this.registry.acquire(
      'office:lampArm2Geo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.014, 0.016, 0.6, 12),
      (g) => g.dispose(),
    );
    const jointGeo = this.registry.acquire(
      'office:lampJointGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.033, 0.033, 0.064, 18),
      (g) => g.dispose(),
    );
    const screwGeo = this.registry.acquire(
      'office:lampScrewGeo',
      owner,
      'geometry',
      512,
      () => new THREE.CylinderGeometry(0.02, 0.02, 0.016, 14),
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
      () => new THREE.SphereGeometry(0.054, 18, 14),
      (g) => g.dispose(),
    );

    // Сдержанный внутренний отражатель плафона без резкого пересвета и артефактов Bloom
    this.shadeInnerMat = this.registry.acquire(
      'office:lampShadeInnerMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xd9b984,
          emissive: 0xd48f38,
          emissiveIntensity: 0.2,
          roughness: 0.56,
          metalness: 0.35,
          side: THREE.BackSide,
          dithering: true,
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
        () => new THREE.TorusGeometry(0.214, 0.007, 10, 36),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.026;

    const toggleSwitch = new THREE.Mesh(switchGeo, brassMat);
    toggleSwitch.position.set(0.115, 0.058, 0.09);
    toggleSwitch.rotation.z = -0.25;

    const arm1A = new THREE.Mesh(arm1Geo, metalMat);
    arm1A.position.set(-0.06, 0.35, -0.02);
    arm1A.rotation.z = 0.22;
    const arm1B = new THREE.Mesh(arm1Geo, metalMat);
    arm1B.position.set(-0.06, 0.35, -0.065);
    arm1B.rotation.z = 0.22;

    const elbow = new THREE.Mesh(jointGeo, brassMat);
    elbow.rotation.x = Math.PI / 2;
    elbow.position.set(-0.13, 0.65, -0.042);

    const thumbScrew = new THREE.Mesh(screwGeo, brassMat);
    thumbScrew.rotation.x = Math.PI / 2;
    thumbScrew.position.set(-0.13, 0.65, 0.006);

    const arm2 = new THREE.Mesh(arm2Geo, metalMat);
    arm2.position.set(0.11, 0.85, 0.055);
    arm2.rotation.z = -0.88;
    arm2.rotation.y = -0.3;

    const headGroup = new THREE.Group();
    headGroup.position.set(0.35, 0.96, 0.15);
    headGroup.rotation.set(0.06, 0.24, 0.44);
    this.lampHeadGroup = headGroup;

    const shadeOuter = new THREE.Mesh(shadeGeo, metalMat);
    shadeOuter.castShadow = true;
    const shadeInner = new THREE.Mesh(shadeGeo, this.shadeInnerMat);
    shadeInner.scale.setScalar(0.985);

    const shadeRim = new THREE.Mesh(
      this.registry.acquire(
        'office:shadeRimGeo',
        owner,
        'geometry',
        1024,
        () => new THREE.TorusGeometry(0.302, 0.01, 10, 44),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    shadeRim.rotation.x = Math.PI / 2;
    shadeRim.position.y = -0.168;

    const cap = new THREE.Mesh(
      this.registry.acquire(
        'office:lampCapGeo',
        owner,
        'geometry',
        1024,
        () => new THREE.CylinderGeometry(0.048, 0.062, 0.085, 18),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    cap.position.y = 0.195;

    const ventRing = new THREE.Mesh(
      this.registry.acquire(
        'office:lampVentRingGeo',
        owner,
        'geometry',
        512,
        () => new THREE.TorusGeometry(0.058, 0.0055, 8, 22),
        (g) => g.dispose(),
      ),
      brassMat,
    );
    ventRing.rotation.x = Math.PI / 2;
    ventRing.position.y = 0.152;

    const bulb = new THREE.Mesh(bulbGeo, this.lampBulbMat);
    bulb.position.y = 0.05;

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
      () => createBeveledSlabGeometry(0.52, 0.009, 0.66, 0.014, 0.003, 6),
      (g) => g.dispose(),
    );
    const pagesBlockGeo = this.registry.acquire(
      'office:bookPagesBlockGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.BoxGeometry(0.494, 0.044, 0.634),
      (g) => g.dispose(),
    );
    const spineGeo = this.registry.acquire(
      'office:bookSpineGeo',
      owner,
      'geometry',
      1024,
      () => {
        const g = new THREE.CylinderGeometry(0.032, 0.032, 0.66, 16, 1, false, Math.PI, Math.PI);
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
          roughness: 0.6,
          metalness: 0.06,
          dithering: true,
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
          roughness: 0.64,
          metalness: 0.05,
          dithering: true,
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
          roughness: 0.9,
          metalness: 0.0,
          dithering: true,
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
    spine.position.set(-0.248, 0.0305, 0);
    spine.castShadow = true;

    book.add(bottomBoard, topBoard, pagesBlock, spine);

    for (const zBand of [-0.24, -0.09, 0.09, 0.24]) {
      const band = new THREE.Mesh(spineBandGeo, brassMat);
      band.position.set(-0.248, 0.0305, zBand);
      book.add(band);
    }

    return book;
  }

  private buildDetailedPen(
    owner: string,
    brassMat: THREE.MeshStandardMaterial,
    steelMat: THREE.MeshStandardMaterial,
  ): THREE.Group {
    const pen = new THREE.Group();

    const lacquerMat = this.registry.acquire(
      'office:penLacquerMat',
      owner,
      'material',
      512,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0x101722,
          roughness: 0.18,
          metalness: 0.12,
          clearcoat: 0.9,
          clearcoatRoughness: 0.1,
        }),
      (m) => m.dispose(),
    );
    const gripMat = this.registry.acquire(
      'office:penGripMat',
      owner,
      'material',
      256,
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x1a2029,
          roughness: 0.72,
          metalness: 0.15,
        }),
      (m) => m.dispose(),
    );

    const upperBarrelGeo = this.registry.acquire(
      'office:penUpperGeo',
      owner,
      'geometry',
      2048,
      () => {
        const pts = [
          new THREE.Vector2(0.0108, 0.012),
          new THREE.Vector2(0.0112, 0.065),
          new THREE.Vector2(0.0102, 0.135),
          new THREE.Vector2(0.0085, 0.158),
          new THREE.Vector2(0.0, 0.16),
        ];
        return new THREE.LatheGeometry(pts, 18);
      },
      (g) => g.dispose(),
    );
    const gripGeo = this.registry.acquire(
      'office:penGripGeo',
      owner,
      'geometry',
      1024,
      () => new THREE.CylinderGeometry(0.0104, 0.0094, 0.088, 18),
      (g) => g.dispose(),
    );
    const noseConeGeo = this.registry.acquire(
      'office:penNoseGeo',
      owner,
      'geometry',
      1024,
      () => {
        const pts = [
          new THREE.Vector2(0.0094, 0.0),
          new THREE.Vector2(0.0076, -0.022),
          new THREE.Vector2(0.0036, -0.046),
          new THREE.Vector2(0.0014, -0.056),
          new THREE.Vector2(0.0, -0.058),
        ];
        return new THREE.LatheGeometry(pts, 18);
      },
      (g) => g.dispose(),
    );
    const centerRingGeo = this.registry.acquire(
      'office:penRingGeo',
      owner,
      'geometry',
      512,
      () => new THREE.CylinderGeometry(0.0114, 0.0114, 0.014, 18),
      (g) => g.dispose(),
    );
    const accentRingGeo = this.registry.acquire(
      'office:penAccentRingGeo',
      owner,
      'geometry',
      512,
      () => new THREE.TorusGeometry(0.0102, 0.001, 6, 18),
      (g) => g.dispose(),
    );
    const clickerGeo = this.registry.acquire(
      'office:penClickerGeo',
      owner,
      'geometry',
      512,
      () => new THREE.CylinderGeometry(0.0054, 0.0062, 0.024, 14),
      (g) => g.dispose(),
    );
    const clipGeo = this.registry.acquire(
      'office:penClipGeo',
      owner,
      'geometry',
      1024,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.0085, 0.146, 0),
          new THREE.Vector3(0.015, 0.144, 0),
          new THREE.Vector3(0.0152, 0.092, 0),
          new THREE.Vector3(0.0138, 0.048, 0),
          new THREE.Vector3(0.0118, 0.042, 0),
        ]);
        return new THREE.TubeGeometry(curve, 14, 0.0019, 6, false);
      },
      (g) => g.dispose(),
    );

    const upperBarrel = new THREE.Mesh(upperBarrelGeo, lacquerMat);
    upperBarrel.castShadow = true;

    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.y = -0.039;
    grip.castShadow = true;

    const noseCone = new THREE.Mesh(noseConeGeo, steelMat);
    noseCone.position.y = -0.083;
    noseCone.castShadow = true;

    const centerRing = new THREE.Mesh(centerRingGeo, brassMat);
    centerRing.position.y = 0.008;

    const gripRingA = new THREE.Mesh(accentRingGeo, steelMat);
    gripRingA.rotation.x = Math.PI / 2;
    gripRingA.position.y = -0.022;
    const gripRingB = new THREE.Mesh(accentRingGeo, steelMat);
    gripRingB.rotation.x = Math.PI / 2;
    gripRingB.position.y = -0.044;
    const gripRingC = new THREE.Mesh(accentRingGeo, steelMat);
    gripRingC.rotation.x = Math.PI / 2;
    gripRingC.position.y = -0.066;

    const topCollar = new THREE.Mesh(centerRingGeo, brassMat);
    topCollar.scale.set(0.76, 0.55, 0.76);
    topCollar.position.y = 0.152;

    const clicker = new THREE.Mesh(clickerGeo, steelMat);
    clicker.position.y = 0.168;

    const clip = new THREE.Mesh(clipGeo, brassMat);
    clip.scale.set(1, 1, 1.45);
    clip.castShadow = true;

    pen.add(
      upperBarrel,
      grip,
      noseCone,
      centerRing,
      gripRingA,
      gripRingB,
      gripRingC,
      topCollar,
      clicker,
      clip,
    );
    return pen;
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
    steelMat: THREE.MeshStandardMaterial,
  ): void {
    const journalGroup = new THREE.Group();
    journalGroup.position.set(0.02, 0.9885, 0.14);
    journalGroup.rotation.y = 0.04;

    const coverBackGeo = this.registry.acquire(
      'office:openCoverGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(1.18, 0.016, 0.66, 0.018, 0.004, 8),
      (g) => g.dispose(),
    );
    const spineBridgeGeo = this.registry.acquire(
      'office:openSpineBridgeGeo',
      owner,
      'geometry',
      1024,
      () => {
        const g = new THREE.CylinderGeometry(0.024, 0.024, 0.66, 14, 1, false, 0, Math.PI);
        g.rotateX(Math.PI / 2);
        g.rotateZ(Math.PI / 2);
        return g;
      },
      (g) => g.dispose(),
    );
    const cornerTipGeo = this.registry.acquire(
      'office:journalCornerGeo',
      owner,
      'geometry',
      512,
      () => new THREE.BoxGeometry(0.048, 0.019, 0.048),
      (g) => g.dispose(),
    );
    const openPagesTopGeo = this.registry.acquire(
      'office:openPagesTopGeo',
      owner,
      'geometry',
      12288,
      () => createCurvedOpenPagesTopGeometry(JOURNAL_PAGES_WIDTH, JOURNAL_PAGES_DEPTH),
      (g) => g.dispose(),
    );
    const openPagesBlockGeo = this.registry.acquire(
      'office:openPagesBlockGeo',
      owner,
      'geometry',
      6144,
      () => createCurvedPageBlockGeometry(JOURNAL_PAGES_WIDTH, JOURNAL_PAGES_DEPTH),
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
          roughness: 0.94,
          metalness: 0.0,
          dithering: true,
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
          roughness: 0.9,
          metalness: 0.0,
          dithering: true,
        }),
      (m) => m.dispose(),
    );

    const coverBack = new THREE.Mesh(coverBackGeo, leatherMat);
    coverBack.position.y = 0.008;
    coverBack.castShadow = true;
    coverBack.receiveShadow = true;

    const spineBridge = new THREE.Mesh(spineBridgeGeo, leatherMat);
    spineBridge.position.set(-0.017, 0.014, 0);
    spineBridge.scale.set(1.2, 0.42, 1);

    for (const [cx, cz] of [
      [-0.566, -0.306],
      [0.566, -0.306],
      [-0.566, 0.306],
      [0.566, 0.306],
    ] as const) {
      const tip = new THREE.Mesh(cornerTipGeo, brassMat);
      tip.position.set(cx, 0.009, cz);
      journalGroup.add(tip);
    }

    const pagesBlock = new THREE.Mesh(openPagesBlockGeo, pageEdgeMat);
    pagesBlock.position.y = 0.0155;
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
        const creaseX = (JOURNAL_CREASE_RATIO - 0.5) * JOURNAL_PAGES_WIDTH;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(creaseX, 0.022, -0.3),
          new THREE.Vector3(creaseX + 0.004, 0.0215, 0.02),
          new THREE.Vector3(creaseX + 0.014, 0.0225, 0.3),
          new THREE.Vector3(creaseX + 0.028, 0.006, 0.36),
          new THREE.Vector3(creaseX + 0.048, 0.002, 0.425),
        ]);
        return new THREE.TubeGeometry(curve, 22, 0.007, 6, false);
      },
      (g) => g.dispose(),
    );
    const ribbonMat = this.registry.acquire(
      'office:ribbonMat',
      owner,
      'material',
      256,
      () => new THREE.MeshStandardMaterial({ color: 0xa4241e, roughness: 0.74 }),
      (m) => m.dispose(),
    );
    const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbon.scale.set(1.5, 0.36, 1);

    const penGroup = this.buildDetailedPen(owner, brassMat, steelMat);
    const penX = 0.27;
    const penZ = 0.13;
    const pageSurfaceY = 0.0168 + sampleOpenJournalHeight(penX, penZ);
    const slopeRight =
      (sampleOpenJournalHeight(penX + 0.08, penZ - 0.06) -
        sampleOpenJournalHeight(penX - 0.08, penZ + 0.06)) /
      0.2;
    penGroup.position.set(penX, pageSurfaceY + 0.0105, penZ);
    penGroup.rotation.set(Math.PI / 2 - slopeRight * 0.75, 0.08, -0.62);

    const rulerGeo = this.registry.acquire(
      'office:brassRulerGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.44, 0.007, 0.042, 0.005, 0.002, 4),
      (g) => g.dispose(),
    );
    const ruler = new THREE.Mesh(rulerGeo, brassMat);
    ruler.position.set(0.16, 0.005, 0.4);
    ruler.rotation.y = -0.06;
    ruler.castShadow = true;

    journalGroup.add(coverBack, spineBridge, pagesBlock, pagesTop, ribbon, penGroup, ruler);
    this.rootGroup.add(journalGroup);

    // Стопка из 3 книг сдвинута влево-назад с чистым зазором от журнала, коврика и лампы
    const bookBase = this.buildClosedBook(
      owner,
      'rpo',
      coverRpoTex,
      pageEdgesTex,
      0x2b1a1c,
      brassMat,
    );
    bookBase.position.set(-1.12, 0.976, -0.36);
    bookBase.rotation.y = 0.22;

    const bookMid = this.buildClosedBook(
      owner,
      'spp',
      coverSppTex,
      pageEdgesTex,
      0x241b2e,
      brassMat,
    );
    bookMid.position.set(-1.1, 1.037, -0.35);
    bookMid.rotation.y = 0.15;

    const bookTop = this.buildClosedBook(
      owner,
      'intro',
      coverIntroTex,
      pageEdgesTex,
      0x16283d,
      brassMat,
    );
    bookTop.position.set(-1.08, 1.098, -0.33);
    bookTop.rotation.y = 0.08;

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
      () => new THREE.CylinderGeometry(0.114, 0.114, 0.064, 28, 1, true, -0.82, 1.64),
      (g) => g.dispose(),
    );
    const rimGeo = this.registry.acquire(
      'office:gogglesRimGeo',
      owner,
      'geometry',
      1024,
      () => {
        const g = new THREE.TorusGeometry(0.117, 0.008, 8, 24, 1.68);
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
      () => new THREE.CylinderGeometry(0.013, 0.013, 0.062, 12),
      (g) => g.dispose(),
    );
    const strapGeo = this.registry.acquire(
      'office:gogglesStrapGeo',
      owner,
      'geometry',
      1024,
      () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.084, 0.034, 0.072),
          new THREE.Vector3(-0.132, 0.014, -0.02),
          new THREE.Vector3(-0.066, 0.009, -0.105),
          new THREE.Vector3(0.066, 0.009, -0.105),
          new THREE.Vector3(0.132, 0.014, -0.02),
          new THREE.Vector3(0.084, 0.034, 0.072),
        ]);
        return new THREE.TubeGeometry(curve, 22, 0.0085, 6, false);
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
          opacity: 0.42,
          roughness: 0.08,
          metalness: 0.04,
          clearcoat: 0.9,
          clearcoatRoughness: 0.08,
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
          emissiveIntensity: 0.0,
          roughness: 0.56,
          metalness: 0.14,
        }),
      (m) => m.dispose(),
    );

    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.y = 0.04;
    lens.castShadow = true;

    const topRim = new THREE.Mesh(rimGeo, this.gogglesFrameMat);
    topRim.position.y = 0.072;
    const bottomRim = new THREE.Mesh(rimGeo, this.gogglesFrameMat);
    bottomRim.position.y = 0.008;

    const leftCap = new THREE.Mesh(sideCapGeo, this.gogglesFrameMat);
    leftCap.position.set(-0.084, 0.04, 0.076);
    const rightCap = new THREE.Mesh(sideCapGeo, this.gogglesFrameMat);
    rightCap.position.set(0.084, 0.04, 0.076);

    const leftVent = new THREE.Mesh(sideCapGeo, brassMat);
    leftVent.scale.set(0.45, 0.35, 0.45);
    leftVent.position.set(-0.091, 0.04, 0.076);
    const rightVent = new THREE.Mesh(sideCapGeo, brassMat);
    rightVent.scale.set(0.45, 0.35, 0.45);
    rightVent.position.set(0.091, 0.04, 0.076);

    const strap = new THREE.Mesh(strapGeo, this.gogglesFrameMat);
    strap.scale.set(1, 0.55, 1);

    goggles.add(lens, topRim, bottomRim, leftCap, rightCap, leftVent, rightVent, strap);
    goggles.position.set(0.92, 0.977, 0.62);
    goggles.rotation.y = -0.45;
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
    // Чертёж участка с карандашом и пресс-папье — полностью левее коврика (без проваливания)
    const planGeo = this.registry.acquire(
      'office:planGeo',
      owner,
      'geometry',
      4096,
      () => createCurledPlanGeometry(0.72, 0.52),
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
          emissiveIntensity: 0.02,
          roughness: 0.72,
          metalness: 0.01,
          side: THREE.DoubleSide,
          dithering: true,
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
          new THREE.Vector2(0.044, 0),
          new THREE.Vector2(0.042, 0.015),
          new THREE.Vector2(0.034, 0.024),
          new THREE.Vector2(0.018, 0.029),
          new THREE.Vector2(0, 0.029),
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
      () => new THREE.CylinderGeometry(0.0052, 0.0052, 0.26, 6),
      (g) => g.dispose(),
    );
    const pencilMat = this.registry.acquire(
      'office:planPencilMat',
      owner,
      'material',
      256,
      () => new THREE.MeshStandardMaterial({ color: 0xe6a628, roughness: 0.52 }),
      (m) => m.dispose(),
    );

    this.planGroup = new THREE.Group();
    this.planGroup.userData['scenarioObjectId'] = 'obj-barrier';
    const planSheet = new THREE.Mesh(planGeo, this.planMat);
    planSheet.castShadow = true;
    planSheet.receiveShadow = true;
    const paperweight = new THREE.Mesh(weightGeo, brassMat);
    paperweight.position.set(-0.24, 0.004, -0.15);
    paperweight.castShadow = true;
    const pencil = new THREE.Mesh(pencilGeo, pencilMat);
    pencil.rotation.set(Math.PI / 2, 0, 0.36);
    pencil.position.set(0.14, 0.011, -0.1);
    pencil.castShadow = true;

    this.planGroup.add(planSheet, paperweight, pencil);
    this.planGroup.position.set(-1.18, 0.977, 0.42);
    this.planGroup.rotation.y = 0.14;
    this.rootGroup.add(this.planGroup);

    // Реалистичная белая защитная каска (СОМЗ-55 / MSA V-Gard) с внутренней оснасткой и храповиком
    const helmetShellGeo = this.registry.acquire(
      'office:helmetShellGeo',
      owner,
      'geometry',
      24576,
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
          bumpScale: 0.012,
          roughnessMap: helmetTex.roughnessMap,
          color: 0xffffff,
          emissive: 0xd99b26,
          emissiveIntensity: 0.0,
          roughness: 0.52,
          metalness: 0.01,
          clearcoat: 0.28,
          clearcoatRoughness: 0.36,
          dithering: true,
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
          color: 0x10141a,
          roughness: 0.86,
          metalness: 0.04,
          side: THREE.BackSide,
        }),
      (m) => m.dispose(),
    );
    const harnessMat = this.registry.acquire(
      'office:helmetStrapMat',
      owner,
      'material',
      256,
      () => new THREE.MeshStandardMaterial({ color: 0x191e26, roughness: 0.78 }),
      (m) => m.dispose(),
    );
    const headbandGeo = this.registry.acquire(
      'office:helmetBandGeo',
      owner,
      'geometry',
      1024,
      () => {
        const g = new THREE.TorusGeometry(0.196, 0.011, 8, 32);
        g.rotateX(Math.PI / 2);
        return g;
      },
      (g) => g.dispose(),
    );
    const ratchetGeo = this.registry.acquire(
      'office:helmetRatchetGeo',
      owner,
      'geometry',
      512,
      () => {
        const g = new THREE.CylinderGeometry(0.022, 0.022, 0.014, 16);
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
      () => new THREE.BoxGeometry(0.014, 0.032, 0.05),
      (g) => g.dispose(),
    );

    this.helmetGroup = new THREE.Group();
    this.helmetGroup.userData['scenarioObjectId'] = 'obj-helmet';

    const helmetShell = new THREE.Mesh(helmetShellGeo, this.helmetMat);
    helmetShell.castShadow = true;
    helmetShell.receiveShadow = true;

    const helmetLiner = new THREE.Mesh(helmetShellGeo, helmetLinerMat);
    helmetLiner.scale.set(0.968, 0.968, 0.968);
    helmetLiner.position.y = 0.005;

    const headband = new THREE.Mesh(headbandGeo, harnessMat);
    headband.position.y = 0.028;
    headband.scale.set(0.94, 1, 1.12);

    const ratchetDial = new THREE.Mesh(ratchetGeo, harnessMat);
    ratchetDial.position.set(0, 0.028, -0.228);

    const slotRight = new THREE.Mesh(slotGeo, harnessMat);
    slotRight.position.set(0.222, 0.048, 0.01);
    const slotLeft = new THREE.Mesh(slotGeo, harnessMat);
    slotLeft.position.set(-0.222, 0.048, 0.01);

    this.helmetGroup.add(
      helmetShell,
      helmetLiner,
      headband,
      ratchetDial,
      slotRight,
      slotLeft,
    );
    this.helmetGroup.position.set(1.16, 0.977, 0.24);
    this.helmetGroup.rotation.y = -0.78;
    this.rootGroup.add(this.helmetGroup);

    this.gogglesGroup = this.buildSafetyGoggles(owner, brassMat);
    this.rootGroup.add(this.gogglesGroup);

    // Планшет: бамперы строго за пределами экрана и ниже уровня стекла (без проступания уголков)
    const tabletBodyGeo = this.registry.acquire(
      'office:tabletBodyGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(0.68, 0.02, 0.47, 0.034, 0.005, 12),
      (g) => g.dispose(),
    );
    const bumperGeo = this.registry.acquire(
      'office:tabletBumperGeo',
      owner,
      'geometry',
      1024,
      () => createBeveledSlabGeometry(0.046, 0.022, 0.046, 0.014, 0.004, 6),
      (g) => g.dispose(),
    );
    const tabletBezelGeo = this.registry.acquire(
      'office:tabletBezelGeo',
      owner,
      'geometry',
      4096,
      () => createBeveledSlabGeometry(0.648, 0.005, 0.438, 0.026, 0.002, 10),
      (g) => g.dispose(),
    );
    const screenGeo = this.registry.acquire(
      'office:tabletScreenGeo',
      owner,
      'geometry',
      512,
      () => new THREE.PlaneGeometry(0.59, 0.382),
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
          roughness: 0.1,
          metalness: 0.08,
          clearcoat: 0.9,
          clearcoatRoughness: 0.08,
        }),
      (m) => m.dispose(),
    );
    const initialScreenTex = this.tabletAlertTex ?? planTex;
    this.tabletScreenMat = this.registry.acquire(
      'office:tabletScreenMat',
      owner,
      'material',
      512,
      () => createTabletScreenEqMaterial(initialScreenTex),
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
    tabletDeck.position.set(0, 0.142, 0.015);
    tabletDeck.rotation.x = 0.56;

    const tabletBody = new THREE.Mesh(tabletBodyGeo, steelMat);
    tabletBody.castShadow = true;
    const tabletBezel = new THREE.Mesh(tabletBezelGeo, tabletGlassMat);
    tabletBezel.position.y = 0.0115;
    const tabletScreen = new THREE.Mesh(screenGeo, this.tabletScreenMat);
    tabletScreen.rotation.x = -Math.PI / 2;
    tabletScreen.position.y = 0.0165;
    const powerBtn = new THREE.Mesh(btnGeo, brassMat);
    powerBtn.position.set(0.21, 0, -0.236);

    for (const [bx, bz] of [
      [-0.326, -0.221],
      [0.326, -0.221],
      [-0.326, 0.221],
      [0.326, 0.221],
    ] as const) {
      const bumper = new THREE.Mesh(bumperGeo, harnessMat);
      bumper.position.set(bx, -0.001, bz);
      tabletDeck.add(bumper);
    }

    tabletDeck.add(tabletBody, tabletBezel, tabletScreen, powerBtn);

    const standBase = new THREE.Mesh(standBaseGeo, metalMat);
    standBase.position.set(0, 0.008, -0.02);
    standBase.castShadow = true;
    standBase.receiveShadow = true;

    const standArm = new THREE.Mesh(standArmGeo, brassMat);
    standArm.position.set(0, 0.074, -0.06);
    standArm.rotation.x = -0.34;

    const standLip = new THREE.Mesh(standLipGeo, metalMat);
    standLip.position.set(0, 0.024, 0.122);
    standLip.rotation.x = 0.56;

    this.tabletGroup.add(standBase, standArm, standLip, tabletDeck);
    this.tabletGroup.position.set(0.92, 0.976, -0.36);
    this.tabletGroup.rotation.y = -0.4;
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
      this.dustMotes = [];
    }

    const count = Math.round(110 * Math.max(0.25, profile.effects.particleDensity));
    if (count <= 0) return;

    const tex = this.registry.acquire(
      'shared:softParticleTex',
      owner,
      'texture',
      64 * 64 * 4,
      () => createSoftParticleTexture(64),
      (t) => t.dispose(),
    );

    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    this.dustMotes = [];

    for (let i = 0; i < count; i += 1) {
      const t = 0.14 + Math.pow(Math.random(), 0.78) * 0.84;
      const axisX = this.spotOriginVec.x + (this.spotTargetVec.x - this.spotOriginVec.x) * t;
      const axisY = this.spotOriginVec.y + (this.spotTargetVec.y - this.spotOriginVec.y) * t;
      const axisZ = this.spotOriginVec.z + (this.spotTargetVec.z - this.spotOriginVec.z) * t;

      const spread = 0.12 + t * 0.74;
      const ang = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spread;
      const bx = axisX + Math.cos(ang) * r;
      const by = Math.max(1.04, Math.min(1.88, axisY + (Math.random() - 0.5) * 0.22));
      const bz = axisZ + Math.sin(ang) * r;

      this.dustMotes.push({
        baseX: bx,
        baseY: by,
        baseZ: bz,
        driftOffsetY: 0,
        driftSpeedY: (Math.random() - 0.44) * 0.013,
        ampX: 0.032 + Math.random() * 0.07,
        ampY: 0.016 + Math.random() * 0.04,
        ampZ: 0.032 + Math.random() * 0.07,
        freqX: 0.18 + Math.random() * 0.34,
        freqY: 0.16 + Math.random() * 0.28,
        freqZ: 0.17 + Math.random() * 0.32,
        phaseX: Math.random() * Math.PI * 2,
        phaseY: Math.random() * Math.PI * 2,
        phaseZ: Math.random() * Math.PI * 2,
      });

      const i3 = i * 3;
      pos[i3] = bx;
      pos[i3 + 1] = by;
      pos[i3 + 2] = bz;
      sizes[i] = 2.4 + Math.random() * 2.5;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = this.registry.acquire(
      'office:dustGeo',
      owner,
      'geometry',
      count * 20,
      () => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
        g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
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
        this.cameraState.entryOffsetZ = 1.15;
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
    this.cameraState.focusOffsetX = 0;
    this.cameraState.focusOffsetY = 0;
    this.cameraState.focusOffsetZ = 0;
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
    const aspect = width / safeHeight;
    this.currentDpr = Math.max(1, dpr);
    this.camera.aspect = aspect;

    if (aspect < 0.65) {
      // Узкий экран смартфона: вся столешница от лампы до белой каски в кадре с запасом
      this.camera.fov = 52;
      this.cameraState.baseX = -0.1;
      this.cameraState.baseY = 2.95;
      this.cameraState.baseZ = 7.85;
      this.cameraState.baseLookX = -0.1;
      this.cameraState.baseLookY = 0.44;
      this.cameraState.baseLookZ = 0.06;
      this.sceneFog.near = 9.0;
      this.sceneFog.far = 13.6;
    } else if (aspect < 0.92) {
      this.camera.fov = 45;
      this.cameraState.baseX = -0.04;
      this.cameraState.baseY = 2.66;
      this.cameraState.baseZ = 6.1;
      this.cameraState.baseLookX = -0.06;
      this.cameraState.baseLookY = 0.58;
      this.cameraState.baseLookZ = 0.05;
      this.sceneFog.near = 7.2;
      this.sceneFog.far = 11.4;
    } else {
      this.camera.fov = 40;
      this.cameraState.baseX = 0.04;
      this.cameraState.baseY = 2.42;
      this.cameraState.baseZ = 4.7;
      this.cameraState.baseLookX = -0.04;
      this.cameraState.baseLookY = 0.78;
      this.cameraState.baseLookZ = 0.06;
      this.sceneFog.near = 5.8;
      this.sceneFog.far = 9.8;
    }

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

    let surgeValue = 0;
    if (dt > 0) {
      if (this.lampSurgeAge >= 0) {
        this.lampSurgeAge += dt;
        const progress = this.lampSurgeAge / Math.max(0.4, this.lampSurgeDuration);
        if (progress >= 1) {
          this.lampSurgeAge = -1;
          this.lampSurgeCooldown = 10 + Math.random() * 9;
        } else {
          surgeValue = Math.pow(Math.sin(progress * Math.PI), 1.65);
        }
      } else {
        this.lampSurgeCooldown -= dt;
        if (this.lampSurgeCooldown <= 0) {
          this.lampSurgeAge = 0;
          this.lampSurgeDuration = 1.1 + Math.random() * 0.65;
        }
      }
    }

    if (this.lampSpotLight) {
      this.lampSpotLight.intensity = 13.5 + surgeValue * 2.6;
    }
    if (this.lampShadeGlowLight) {
      this.lampShadeGlowLight.intensity = 0.72 + surgeValue * 0.2;
    }
    if (this.deskBounceLight) {
      this.deskBounceLight.intensity = 0.56 + surgeValue * 0.14;
    }
    if (this.shadeInnerMat) {
      this.shadeInnerMat.emissiveIntensity = 0.2 + surgeValue * 0.08;
    }

    if (this.lampHeadGroup && this.lampBulbMat) {
      this.lampHeadGroup.getWorldQuaternion(this.lampHeadQuat);
      this.lampDownVec.set(0, -1, 0).applyQuaternion(this.lampHeadQuat).normalize();
      const lampUniform = this.lampBulbMat.uniforms['uLampDownWorld'];
      if (lampUniform) {
        (lampUniform.value as THREE.Vector3).copy(this.lampDownVec);
      }
      const surgeUniform = this.lampBulbMat.uniforms['uSurge'];
      if (surgeUniform) {
        surgeUniform.value = surgeValue;
      }
    }

    if (this.dustPoints && this.dustMat && this.dustMotes.length > 0) {
      const timeUniform = this.dustMat.uniforms['uTime'];
      if (timeUniform) {
        timeUniform.value = this.elapsedSec;
      }
      const dustSurgeUniform = this.dustMat.uniforms['uSurge'];
      if (dustSurgeUniform) {
        dustSurgeUniform.value = surgeValue;
      }

      if (dt > 0) {
        const attr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
        const posArr = attr.array as Float32Array;
        const t = this.elapsedSec;

        for (let i = 0; i < this.dustMotes.length; i += 1) {
          const m = this.dustMotes[i];
          if (!m) continue;

          m.driftOffsetY += m.driftSpeedY * dt;
          if (m.driftOffsetY > 0.16) m.driftOffsetY = -0.16;
          else if (m.driftOffsetY < -0.16) m.driftOffsetY = 0.16;

          const x =
            m.baseX +
            Math.sin(t * m.freqX + m.phaseX) * m.ampX +
            Math.cos(t * m.freqZ * 0.65 + m.phaseY) * (m.ampX * 0.35);
          const y = m.baseY + m.driftOffsetY + Math.sin(t * m.freqY + m.phaseY) * m.ampY;
          const z =
            m.baseZ +
            Math.cos(t * m.freqZ + m.phaseZ) * m.ampZ +
            Math.sin(t * m.freqX * 0.6 + m.phaseX) * (m.ampZ * 0.35);

          const i3 = i * 3;
          posArr[i3] = x;
          posArr[i3 + 1] = y;
          posArr[i3 + 2] = z;
        }
        attr.needsUpdate = true;
      }
    }

    const lerpRate = Math.min(1, deltaTimeSec * 6);

    // Предметы остаются плотно на столе (без всплытия при наведении), меняется только лёгкий отклик
    if (this.planMat) {
      const hovered = this.hoveredObjectId === 'obj-barrier';
      this.planMat.emissive.setHex(
        this.resolved ? 0x45c486 : this.zoneChecked ? 0xf06565 : 0xd99b26,
      );
      this.planMat.emissiveIntensity = hovered ? 0.22 : 0.02;
    }

    if (this.helmetMat) {
      const hovered = this.hoveredObjectId === 'obj-helmet';
      this.helmetMat.emissive.setHex(
        this.resolved ? 0x45c486 : this.ppeChecked ? 0xd94848 : 0xd99b26,
      );
      this.helmetMat.emissiveIntensity = hovered
        ? 0.12
        : this.resolved || this.ppeChecked
          ? 0.07
          : 0.0;
    }

    if (this.gogglesFrameMat) {
      const hovered = this.hoveredObjectId === 'obj-goggles';
      this.gogglesFrameMat.emissive.setHex(this.resolved ? 0x45c486 : 0xd99b26);
      this.gogglesFrameMat.emissiveIntensity = hovered ? 0.24 : 0.0;
    }

    if (this.tabletScreenMat) {
      const hovered = this.hoveredObjectId === 'obj-supervisor';

      const uMap = this.tabletScreenMat.uniforms['uMap'];
      const uTime = this.tabletScreenMat.uniforms['uTime'];
      const uBrightness = this.tabletScreenMat.uniforms['uBrightness'];
      const uAccent = this.tabletScreenMat.uniforms['uAccent'];
      const uEqEnergy = this.tabletScreenMat.uniforms['uEqEnergy'];

      if (this.resolved !== this.tabletShowingResolved) {
        const nextTex = this.resolved ? this.tabletResolvedTex : this.tabletAlertTex;
        if (nextTex && uMap) {
          uMap.value = nextTex;
          this.tabletShowingResolved = this.resolved;
        }
      }

      if (uTime) uTime.value = this.elapsedSec;
      if (uBrightness) {
        uBrightness.value = hovered ? 0.96 : this.resolved ? 0.86 : 0.8;
      }
      if (uAccent) {
        (uAccent.value as THREE.Color).setHex(this.resolved ? 0x3fd293 : 0xf0b85c);
      }
      if (uEqEnergy) {
        const targetEnergy = this.motionMultiplier > 0 ? (hovered ? 1.0 : 0.78) : 0.18;
        const curEnergy = Number(uEqEnergy.value) || 0;
        uEqEnergy.value = curEnergy + (targetEnergy - curEnergy) * lerpRate;
      }

      if (this.tabletGlowLight) {
        this.tabletGlowLight.color.setHex(this.resolved ? 0x3fd293 : 0xf0b85c);
      }
    }

    const targetX =
      this.cameraState.baseX +
      this.cameraState.focusOffsetX * 0.45 +
      this.pointerX * 0.34 * this.motionMultiplier;
    const targetY = this.cameraState.baseY + this.pointerY * 0.16 * this.motionMultiplier;
    const targetZ =
      this.cameraState.baseZ + this.cameraState.menuPullbackZ + this.cameraState.entryOffsetZ;

    this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, deltaTimeSec * 4);
    this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, deltaTimeSec * 4.5);

    this.camera.lookAt(
      this.cameraState.baseLookX + this.cameraState.focusOffsetX,
      this.cameraState.baseLookY + this.cameraState.focusOffsetY,
      this.cameraState.baseLookZ + this.cameraState.focusOffsetZ,
    );
  }

  dispose(): void {
    if (this.state === 'DISPOSED') return;
    gsap.killTweensOf(this.cameraState);
    this.threeScene.remove(this.rootGroup);
    this.rootGroup.clear();
    this.registry.releaseOwner(`scene:${this.id}`);
    this.lampSpotLight = null;
    this.lampShadeGlowLight = null;
    this.deskBounceLight = null;
    this.chairRimLight = null;
    this.tabletGlowLight = null;
    this.shadeInnerMat = null;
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
    this.dustMotes = [];
    this.interactiveRoots = [];
    this.hoveredObjectId = null;
    this.state = 'DISPOSED';
  }
}
