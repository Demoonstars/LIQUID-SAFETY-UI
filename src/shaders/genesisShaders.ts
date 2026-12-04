import * as THREE from 'three';

let cachedNoiseBytes: Uint8Array<ArrayBuffer> | null = null;
let cachedSkyBytes: Uint8Array<ArrayBuffer> | null = null;

function hash2D(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileValueNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const n00 = hash2D(ix0, iy0, seed);
  const n10 = hash2D(ix1, iy0, seed);
  const n01 = hash2D(ix0, iy1, seed);
  const n11 = hash2D(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileCraterHeight(u: number, v: number, grid: number, seed: number): number {
  const x = u * grid;
  const y = v * grid;
  const cx = Math.floor(x);
  const cy = Math.floor(y);

  let minDist = 1.5;
  let bestRadius = 0.34;

  for (let oy = -1; oy <= 1; oy += 1) {
    for (let ox = -1; ox <= 1; ox += 1) {
      const gx = (((cx + ox) % grid) + grid) % grid;
      const gy = (((cy + oy) % grid) + grid) % grid;
      const px = cx + ox + 0.14 + hash2D(gx, gy, seed) * 0.72;
      const py = cy + oy + 0.14 + hash2D(gx, gy, seed + 17) * 0.72;
      const d = Math.hypot(x - px, y - py);
      if (d < minDist) {
        minDist = d;
        bestRadius = 0.24 + hash2D(gx, gy, seed + 41) * 0.18;
      }
    }
  }

  const r = minDist / bestRadius;
  if (r < 1.0) {
    const bowl = (1 - r * r) * 0.56;
    const rim = Math.exp(-Math.pow((r - 0.92) * 5.2, 2)) * 0.26;
    return Math.max(0, Math.min(1, 0.58 - bowl + rim));
  }
  const outerRim = Math.exp(-Math.pow((r - 0.96) * 4.4, 2)) * 0.2;
  return Math.max(0, Math.min(1, 0.58 + outerRim));
}

export function createProceduralNoiseTexture(): THREE.DataTexture {
  const size = 128;

  if (!cachedNoiseBytes) {
    const data = new Uint8Array(new ArrayBuffer(size * size * 4));
    for (let y = 0; y < size; y += 1) {
      const v = y / size;
      for (let x = 0; x < size; x += 1) {
        const u = x / size;
        const idx = (y * size + x) * 4;

        const fbm =
          0.54 * tileValueNoise(u, v, 6, 11) +
          0.3 * tileValueNoise(u, v, 12, 29) +
          0.16 * tileValueNoise(u, v, 24, 53);

        const r1 = 1 - Math.abs(tileValueNoise(u, v, 8, 71) * 2 - 1);
        const r2 = 1 - Math.abs(tileValueNoise(u, v, 16, 103) * 2 - 1);
        const ridged = Math.pow(r1 * 0.62 + r2 * 0.38, 1.55);

        const craterBig = tileCraterHeight(u, v, 4, 137);
        const craterMid = tileCraterHeight(u, v, 9, 191);
        const crater = craterBig * 0.64 + craterMid * 0.36;

        const grain =
          0.55 * tileValueNoise(u, v, 28, 223) +
          0.45 * tileValueNoise(u, v, 56, 269);

        data[idx] = Math.round(Math.max(0, Math.min(1, fbm)) * 255);
        data[idx + 1] = Math.round(Math.max(0, Math.min(1, ridged)) * 255);
        data[idx + 2] = Math.round(Math.max(0, Math.min(1, crater)) * 255);
        data[idx + 3] = Math.round(Math.max(0, Math.min(1, grain)) * 255);
      }
    }
    cachedNoiseBytes = data;
  }

  const tex = new THREE.DataTexture(cachedNoiseBytes, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function createNebulaSkyTexture(): THREE.DataTexture {
  const width = 256;
  const height = 128;

  if (!cachedSkyBytes) {
    const data = new Uint8Array(new ArrayBuffer(width * height * 4));
    for (let y = 0; y < height; y += 1) {
      const v = (y + 0.5) / height;
      const phi = v * Math.PI;
      const sinPhi = Math.sin(phi);
      const dirY = Math.cos(phi);

      for (let x = 0; x < width; x += 1) {
        const u = (x + 0.5) / width;
        const theta = u * Math.PI * 2;
        const dirX = sinPhi * Math.cos(theta);
        const dirZ = sinPhi * Math.sin(theta);

        const tilt = dirY + dirX * 0.32 - dirZ * 0.16;
        const milkyBand = Math.exp(-Math.abs(tilt) * 2.8);
        const coreBand = Math.exp(-Math.abs(tilt + 0.03) * 7.2);

        const n1 =
          0.62 * tileValueNoise(u, v, 6, 307) +
          0.38 * tileValueNoise(u, v, 12, 349);
        const n2 = tileValueNoise(u, v, 18, 401);
        const rift = Math.max(0, Math.min(1, (tileValueNoise(u, v, 10, 443) - 0.46) / 0.36));

        const blueCloud = Math.max(0, Math.min(1, (n1 * 0.66 + n2 * 0.34 - 0.28) / 0.54));
        const warmCore = Math.max(0, Math.min(1, (n1 * n2 * 1.56 - 0.32) / 0.48));
        const dustMask = 1 - rift * coreBand * 0.42;

        const r =
          (0.013 +
            milkyBand * 0.03 +
            blueCloud * milkyBand * 0.052 +
            warmCore * coreBand * 0.2) *
          dustMask;
        const g =
          (0.022 +
            milkyBand * 0.056 +
            blueCloud * milkyBand * (0.125 + n2 * 0.04) +
            warmCore * coreBand * 0.096) *
          dustMask;
        const b =
          (0.046 +
            milkyBand * 0.116 +
            blueCloud * milkyBand * (0.275 - n2 * 0.025) +
            warmCore * coreBand * 0.046) *
          dustMask;

        const idx = (y * width + x) * 4;
        data[idx] = Math.round(Math.max(0, Math.min(1, r)) * 255);
        data[idx + 1] = Math.round(Math.max(0, Math.min(1, g)) * 255);
        data[idx + 2] = Math.round(Math.max(0, Math.min(1, b)) * 255);
        data[idx + 3] = Math.round(Math.max(0, Math.min(1, coreBand * warmCore)) * 255);
      }
    }
    cachedSkyBytes = data;
  }

  const tex = new THREE.DataTexture(cachedSkyBytes, width, height, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const TRIPLANAR_LUT_GLSL = `
  vec4 sampleTriplanar(sampler2D tex, vec3 p, vec3 n, float scale, vec2 drift) {
    vec3 w = pow(abs(n), vec3(4.0));
    w /= max(0.0001, w.x + w.y + w.z);
    vec4 tx = texture2D(tex, p.yz * scale + drift);
    vec4 ty = texture2D(tex, p.zx * scale - drift.yx);
    vec4 tz = texture2D(tex, p.xy * scale + drift * vec2(0.7, -0.8));
    return tx * w.x + ty * w.y + tz * w.z;
  }
`;

export interface GenesisStarUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uMotion: THREE.IUniform<number>;
  uImpactFlash: THREE.IUniform<number>;
  uNoiseTex: THREE.IUniform<THREE.Texture>;
}

export function createGenesisStarMaterial(
  accentHex: number,
  noiseTex: THREE.Texture,
): THREE.ShaderMaterial {
  const uniforms: GenesisStarUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uMotion: { value: 1.0 },
    uImpactFlash: { value: 0.0 },
    uNoiseTex: { value: noiseTex },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float uTime;
      uniform float uMotion;
      uniform float uImpactFlash;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vUnitPos;
      varying float vSwell;

      void main() {
        vec3 unitPos = normalize(position);
        float t = uTime * 0.95 * uMotion;
        float w1 = sin(unitPos.x * 7.5 + t) * cos(unitPos.y * 7.0 - t * 0.85) * sin(unitPos.z * 8.0 + t * 0.65);
        float w2 = cos(unitPos.x * 14.0 - t * 1.35 + unitPos.z * 12.0) * 0.45;
        float swell = w1 * 0.65 + w2 * 0.35;
        float disp = (swell * 0.022 + uImpactFlash * 0.008) * uMotion;

        vec3 displaced = position + normal * disp;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vUnitPos = unitPos;
        vSwell = swell;

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      ${TRIPLANAR_LUT_GLSL}
      uniform float uTime;
      uniform vec3 uAccentColor;
      uniform float uMotion;
      uniform float uImpactFlash;
      uniform sampler2D uNoiseTex;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vUnitPos;
      varying float vSwell;

      void main() {
        float t = uTime * 0.048 * uMotion;
        vec3 nPos = normalize(vUnitPos);

        vec4 macro = sampleTriplanar(uNoiseTex, nPos, nPos, 0.62, vec2(t, -t * 0.72));
        vec3 warp = vec3(macro.r - 0.5, macro.g - 0.5, macro.a - 0.5) * 0.30;
        vec3 p = normalize(nPos + warp);

        vec4 boilA = sampleTriplanar(uNoiseTex, p, nPos, 1.52, vec2(-t * 1.55, t * 1.18));
        vec4 boilB = sampleTriplanar(uNoiseTex, p, nPos, 2.95, vec2(t * 2.25, t * 1.75));

        float convection = macro.r * 0.40 + boilA.r * 0.60;
        float filaments = pow(boilA.g * 0.62 + boilB.g * 0.38, 1.45);
        float fineCells = boilB.a;

        float sunspotMask = smoothstep(0.28, 0.11, macro.r * 0.74 + boilA.r * 0.26);
        float activeFlare = smoothstep(0.75, 0.94, macro.g * 0.56 + boilB.g * 0.44);

        float heat = clamp(
          (convection - 0.16) * 0.78 +
          filaments * 0.32 +
          (fineCells - 0.44) * 0.22 +
          vSwell * 0.08 +
          activeFlare * 0.36 -
          sunspotMask * 0.48,
          0.0,
          1.0
        );

        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float limbDarkening = mix(0.42, 1.0, pow(ndv, 0.54));
        float chromoRim = pow(1.0 - ndv, 2.2);

        vec3 umbra = vec3(0.11, 0.012, 0.002);
        vec3 deepCrimson = mix(vec3(0.58, 0.075, 0.005), uAccentColor * 0.48, 0.10);
        vec3 fieryOrange = mix(vec3(0.98, 0.27, 0.015), uAccentColor * 0.86, 0.12);
        vec3 solarGold = vec3(1.16, 0.58, 0.08);
        vec3 whiteHot = vec3(1.42, 1.10, 0.54);

        vec3 color = mix(umbra, deepCrimson, smoothstep(0.05, 0.28, heat));
        color = mix(color, fieryOrange, smoothstep(0.24, 0.56, heat));
        color = mix(color, solarGold, smoothstep(0.54, 0.84, heat));
        color = mix(color, whiteHot, smoothstep(0.84, 0.99, heat));

        color *= limbDarkening;
        color += vec3(1.28, 0.54, 0.06) * activeFlare * 0.34;

        vec3 rimFire = mix(vec3(1.26, 0.42, 0.05), uAccentColor * 1.08, 0.16);
        color += rimFire * chromoRim * (1.12 + boilB.g * 0.50 + uImpactFlash * 0.60);
        color += vec3(0.28, 0.13, 0.03) * uImpactFlash * (0.4 + chromoRim);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export interface ChromosphereShellUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uMotion: THREE.IUniform<number>;
  uImpactFlash: THREE.IUniform<number>;
  uNoiseTex: THREE.IUniform<THREE.Texture>;
}

export function createChromosphereShellMaterial(
  accentHex: number,
  noiseTex: THREE.Texture,
): THREE.ShaderMaterial {
  const uniforms: ChromosphereShellUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uMotion: { value: 1.0 },
    uImpactFlash: { value: 0.0 },
    uNoiseTex: { value: noiseTex },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: `
      uniform float uTime;
      uniform float uMotion;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vUnitPos;

      void main() {
        vec3 unitPos = normalize(position);
        float t = uTime * 1.15 * uMotion;
        float swell = sin(unitPos.x * 6.0 + t) * cos(unitPos.y * 6.5 - t * 0.8) * 0.012 * uMotion;
        vec3 displaced = position + normal * swell;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vUnitPos = unitPos;

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      ${TRIPLANAR_LUT_GLSL}
      uniform float uTime;
      uniform vec3 uAccentColor;
      uniform float uMotion;
      uniform float uImpactFlash;
      uniform sampler2D uNoiseTex;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vUnitPos;

      void main() {
        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        if (ndv <= 0.16 || ndv >= 0.72) discard;

        vec3 nPos = normalize(vUnitPos);
        float t = uTime * 0.105 * uMotion;

        vec4 flameA = sampleTriplanar(uNoiseTex, nPos, nPos, 1.45, vec2(t * 1.35, -t * 1.75));
        vec4 flameB = sampleTriplanar(uNoiseTex, nPos, nPos, 3.0, vec2(-t * 2.15, t * 1.95));

        float outerSoft = pow(smoothstep(0.16, 0.42, ndv), 2.3);
        float innerSoft = pow(smoothstep(0.72, 0.30, ndv), 1.8);
        float band = outerSoft * innerSoft;

        float plasma = 0.42 + 0.58 * (flameA.g * 0.62 + flameB.g * 0.38);
        float alpha = band * plasma * (0.64 + uImpactFlash * 0.36);
        if (alpha < 0.005) discard;

        vec3 outerOrange = mix(vec3(1.16, 0.34, 0.03), uAccentColor * 0.9, 0.16);
        vec3 innerGold = vec3(1.42, 0.86, 0.24);
        vec3 col = mix(outerOrange, innerGold, smoothstep(0.24, 0.56, ndv));

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.70));
      }
    `,
  });
}

export interface SolarFlareUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uPhase: THREE.IUniform<number>;
  uSpeed: THREE.IUniform<number>;
  uIntensity: THREE.IUniform<number>;
  uNoiseTex: THREE.IUniform<THREE.Texture>;
}

export function createSolarFlareMaterial(
  colorHex: number,
  phase: number,
  speed: number,
  noiseTex: THREE.Texture,
): THREE.ShaderMaterial {
  const uniforms: SolarFlareUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uPhase: { value: phase },
    uSpeed: { value: speed },
    uIntensity: { value: 1.0 },
    uNoiseTex: { value: noiseTex },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float uTime;
      uniform float uPhase;
      uniform float uSpeed;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        float arch = sin(uv.x * 3.1415926);
        float cycle = 0.5 + 0.5 * sin(uTime * uSpeed + uPhase);
        float grow = smoothstep(0.0, 0.65, cycle);
        float swayA = sin(uTime * 1.65 + uPhase + uv.x * 9.5) * 0.088;
        float swayB = cos(uTime * 2.4 - uPhase * 1.3 + uv.x * 16.0) * 0.042;
        vec3 radialPush = normalize(position + vec3(0.0001)) * (arch * 0.24 * grow);
        vec3 pos = position + radialPush + normal * ((swayA + swayB) * arch * (0.4 + 0.85 * grow));
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uPhase;
      uniform float uSpeed;
      uniform float uIntensity;
      uniform sampler2D uNoiseTex;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float cycle = sin(uTime * uSpeed + uPhase);
        float eruption = smoothstep(-0.08, 0.85, cycle);
        if (eruption < 0.01) discard;

        vec2 flowA = vec2(vUv.x * 2.6 - uTime * 0.42 + uPhase * 0.19, vUv.y * 1.5);
        vec2 flowB = vec2(vUv.x * 5.2 + uTime * 0.28, vUv.y * 2.8 - uTime * 0.24);
        vec4 nA = texture2D(uNoiseTex, flowA);
        vec4 nB = texture2D(uNoiseTex, flowB);

        float plasmaStrands = pow(nA.g * 0.58 + nB.g * 0.42, 1.5);
        float breakup = smoothstep(0.18, 0.84, nA.r * 0.52 + nB.a * 0.48 + eruption * 0.30 - 0.16);

        float endsFade = smoothstep(0.0, 0.26, vUv.x) * (1.0 - smoothstep(0.74, 1.0, vUv.x));
        float crossFade = pow(sin(vUv.y * 3.1415926), 3.4);
        float viewSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.3);

        vec3 outerPlasma = mix(vec3(1.06, 0.20, 0.015), uColor * 0.84, 0.18);
        vec3 innerFlame = vec3(1.42, 0.82, 0.22);
        vec3 col = mix(outerPlasma, innerFlame, smoothstep(0.28, 0.88, plasmaStrands * crossFade));

        float alpha = endsFade * crossFade * viewSoft * breakup * (0.24 + 0.76 * plasmaStrands) * eruption * 0.68 * uIntensity;
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col * 1.08, clamp(alpha, 0.0, 0.80));
      }
    `,
  });
}

export interface StarCoronaUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uImpactFlash: THREE.IUniform<number>;
  uNoiseTex: THREE.IUniform<THREE.Texture>;
}

export function createStarCoronaMaterial(
  accentHex: number,
  noiseTex: THREE.Texture,
): THREE.ShaderMaterial {
  const uniforms: StarCoronaUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uImpactFlash: { value: 0.0 },
    uNoiseTex: { value: noiseTex },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uAccentColor;
      uniform float uImpactFlash;
      uniform sampler2D uNoiseTex;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r >= 0.99) discard;

        float angle = atan(p.y, p.x);
        float uAngle = angle / 6.2831853 + 0.5;

        float d = max(0.0, r - 0.252);
        float normD = clamp(d / 0.73, 0.0, 1.0);

        vec4 curl = texture2D(uNoiseTex, vec2(uAngle * 3.0 + uTime * 0.011, r * 0.66 - uTime * 0.068));
        float angWarp = (curl.r - 0.5) * (0.044 + normD * 0.105);

        vec4 flame1 = texture2D(uNoiseTex, vec2(uAngle * 5.0 + angWarp, r * 0.94 - uTime * 0.14));
        vec4 flame2 = texture2D(uNoiseTex, vec2(uAngle * 8.0 - angWarp * 1.35, r * 1.52 - uTime * 0.21));
        vec4 mist = texture2D(uNoiseTex, vec2(uAngle * 2.0 - uTime * 0.009, r * 0.44 - uTime * 0.052));

        float tongueReach = 0.095 + curl.g * 0.155 + flame1.r * 0.125;
        float tRatio = d / max(0.05, tongueReach);
        float blurWidth = mix(0.26, 0.86, clamp(normD * 2.1, 0.0, 1.0));
        float flameTongues = smoothstep(1.0 + blurWidth, max(0.0, 0.20 - blurWidth * 0.35), tRatio);
        float flameTexture = mix(0.36, 1.0, flame1.g * 0.56 + flame2.g * 0.28 + curl.r * 0.16);
        float tonguesEnergy = flameTongues * flameTexture * exp(-d * 4.5) * 0.90;

        float limbFire = exp(-d * 18.5) * (0.64 + 0.42 * flame2.g);

        float wispField = pow(clamp(flame1.r * 0.48 + curl.g * 0.32 + mist.g * 0.20, 0.0, 1.0), 1.25);
        float midPlumes = exp(-d * 4.2) * wispField * (0.34 + 0.34 * mist.r);

        float breathing = 0.80 + 0.20 * sin(uTime * 0.46 + mist.r * 6.28318);
        float outerMist = exp(-d * 2.85) * (0.16 + 0.24 * mist.r) * breathing;

        float edgeFade = smoothstep(0.99, 0.24, r);
        edgeFade = edgeFade * edgeFade * edgeFade;

        vec3 hotBase = vec3(1.50, 0.94, 0.34);
        vec3 vividFire = vec3(1.22, 0.42, 0.045);
        vec3 softAmberMist = mix(vec3(0.88, 0.20, 0.024), uAccentColor * 0.72, 0.18);

        vec3 col = mix(hotBase, vividFire, smoothstep(0.0, 0.16, d));
        col = mix(col, softAmberMist, smoothstep(0.12, 0.50, d));

        float alpha = (limbFire + tonguesEnergy + midPlumes + outerMist) * edgeFade * (1.0 + uImpactFlash * 0.35);
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.86));
      }
    `,
  });
}

export interface DeepSpaceUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uSkyTex: THREE.IUniform<THREE.Texture>;
}

export function createDeepSpaceNebulaMaterial(
  accentHex: number,
  skyTex: THREE.Texture,
): THREE.ShaderMaterial {
  const uniforms: DeepSpaceUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uSkyTex: { value: skyTex },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uAccentColor;
      uniform sampler2D uSkyTex;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float u = fract(atan(d.z, d.x) / 6.2831853 + 0.5 + uTime * 0.00045);
        float v = acos(clamp(d.y, -1.0, 1.0)) / 3.1415926;

        vec4 sky = texture2D(uSkyTex, vec2(u, v));
        vec3 color = sky.rgb * 1.15 + uAccentColor * sky.a * 0.22;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export interface StarfieldUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uPixelRatio: THREE.IUniform<number>;
}

export function createStarfieldMaterial(): THREE.ShaderMaterial {
  const uniforms: StarfieldUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute float aSpeed;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vTwinkle;
      varying float vChromaShift;
      varying float vHero;

      void main() {
        vColor = aColor;
        float waveA = sin(uTime * aSpeed + aPhase) * 0.5 + 0.5;
        float waveB = cos(uTime * (aSpeed * 1.93) - aPhase * 1.37) * 0.5 + 0.5;
        float waveC = sin(uTime * (aSpeed * 0.37) + aPhase * 2.3) * 0.5 + 0.5;
        float scint = waveA * 0.54 + waveB * 0.28 + waveC * 0.18;

        vTwinkle = 0.36 + 0.64 * scint;
        vChromaShift = (waveA - waveB) * 0.14;
        vHero = smoothstep(3.1, 5.5, aSize);

        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(8.0, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (42.0 / dist) * (0.86 + 0.32 * scint), 1.3, 28.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vChromaShift;
      varying float vHero;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d >= 0.495) discard;

        float circleFade = smoothstep(0.495, 0.05, d);
        circleFade = circleFade * circleFade;

        float core = exp(-d * d * 74.0);
        float airyDisk = exp(-d * d * 19.0) * (0.32 + 0.26 * vHero) * circleFade;

        float spikeEnvelope = smoothstep(0.46, 0.0, d);
        spikeEnvelope = spikeEnvelope * spikeEnvelope;
        float mainSpikes =
          (exp(-abs(p.x) * 58.0) * exp(-abs(p.y) * 8.5) +
           exp(-abs(p.y) * 58.0) * exp(-abs(p.x) * 8.5)) *
          vHero *
          spikeEnvelope *
          0.86;

        vec2 diag = vec2(p.x + p.y, p.x - p.y) * 0.7071;
        float diagSpikes =
          (exp(-abs(diag.x) * 66.0) * exp(-abs(diag.y) * 14.0) +
           exp(-abs(diag.y) * 66.0) * exp(-abs(diag.x) * 14.0)) *
          vHero *
          spikeEnvelope *
          0.26;

        float intensity = (core + airyDisk + mainSpikes + diagSpikes) * circleFade;
        float alpha = clamp(intensity * vTwinkle, 0.0, 1.0);
        if (alpha < 0.004) discard;

        vec3 tint = clamp(vColor + vec3(vChromaShift, 0.0, -vChromaShift), vec3(0.45), vec3(1.18));
        vec3 col = mix(tint, vec3(1.0, 0.995, 0.98), clamp(core * 0.84 + mainSpikes * 0.22, 0.0, 1.0));
        gl_FragColor = vec4(col * (1.10 + vHero * 0.28), alpha);
      }
    `,
  });
}

export function createShootingStarMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aAlpha;
      attribute vec3 aColor;

      varying float vAlpha;
      varying vec3 vColor;

      void main() {
        vAlpha = aAlpha;
        vColor = aColor;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying vec3 vColor;

      void main() {
        if (vAlpha < 0.01) discard;
        vec3 col = mix(vColor, vec3(1.0, 0.99, 0.95), vAlpha * 0.65);
        gl_FragColor = vec4(col * 1.35, clamp(vAlpha, 0.0, 0.95));
      }
    `,
  });
}

export interface AccretionCloudUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uPixelRatio: THREE.IUniform<number>;
  uRayOrigin: THREE.IUniform<THREE.Vector3>;
  uRayDir: THREE.IUniform<THREE.Vector3>;
  uPointerStrength: THREE.IUniform<number>;
}

export function createAccretionCloudMaterial(): THREE.ShaderMaterial {
  const uniforms: AccretionCloudUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: 1.0 },
    uRayOrigin: { value: new THREE.Vector3(0, 0, 10) },
    uRayDir: { value: new THREE.Vector3(0, 0, -1) },
    uPointerStrength: { value: 0.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform vec3 uRayOrigin;
      uniform vec3 uRayDir;
      uniform float uPointerStrength;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vec3 p = worldPos.xyz;

        float shimmer = 0.68 + 0.32 * sin(uTime * 1.35 + aPhase);
        float repelGlow = 0.0;

        if (uPointerStrength > 0.001) {
          vec3 toP = p - uRayOrigin;
          float proj = max(0.0, dot(toP, uRayDir));
          vec3 closest = uRayOrigin + uRayDir * proj;
          vec3 delta = p - closest;
          float dist = length(delta);
          float repelRadius = 0.82;

          if (dist < repelRadius) {
            float f = 1.0 - dist / repelRadius;
            float smoothF = f * f * (3.0 - 2.0 * f);
            vec3 outDir = dist > 0.001 ? delta / dist : vec3(0.0, 1.0, 0.0);
            vec3 swirlDir = normalize(cross(uRayDir, outDir) + vec3(0.0001));
            p += (outDir * 0.56 + swirlDir * 0.24) * smoothF * uPointerStrength;
            repelGlow = smoothF * uPointerStrength;
          }
        }

        vColor = mix(aColor, vec3(1.0, 0.82, 0.44), repelGlow * 0.55);
        vAlpha = (0.38 + repelGlow * 0.32) * shimmer;

        vec4 mvPos = viewMatrix * vec4(p, 1.0);
        float camDist = max(1.6, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (108.0 / camDist) * (1.0 + repelGlow * 0.25), 1.2, 10.5);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d >= 0.495) discard;
        float edge = smoothstep(0.495, 0.08, d);
        float core = exp(-d * d * 42.0);
        float emberHalo = exp(-d * d * 16.0) * 0.28;
        gl_FragColor = vec4(vColor * (0.95 + core * 0.45), (core + emberHalo) * edge * vAlpha);
      }
    `,
  });
}

export interface AsteroidUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uNoiseTex: THREE.IUniform<THREE.Texture>;
}

export function createAsteroidMaterial(
  sunColorHex: number,
  noiseTex: THREE.Texture,
): THREE.ShaderMaterial {
  const uniforms: AsteroidUniforms = {
    uSunColor: { value: new THREE.Color(sunColorHex) },
    uNoiseTex: { value: noiseTex },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec3 aInstColor;
      attribute float aInstHeat;
      attribute float aInstSeed;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec3 vLocalNormal;
      varying vec3 vInstColor;
      varying float vHeat;
      varying float vSeed;

      void main() {
        vInstColor = aInstColor;
        vHeat = aInstHeat;
        vSeed = aInstSeed;
        vLocalPos = position;
        vLocalNormal = normalize(normal);

        mat4 instMat = mat4(1.0);
        #ifdef USE_INSTANCING
          instMat = instanceMatrix;
        #endif

        vec4 worldPos = modelMatrix * instMat * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * mat3(instMat) * normal);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      ${TRIPLANAR_LUT_GLSL}
      uniform vec3 uSunColor;
      uniform sampler2D uNoiseTex;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec3 vLocalNormal;
      varying vec3 vInstColor;
      varying float vHeat;
      varying float vSeed;

      float rockHeight(vec3 p, vec3 n, vec2 seedShift) {
        vec4 s = sampleTriplanar(uNoiseTex, p, n, 6.8, seedShift);
        return s.b * 0.56 + s.r * 0.28 + s.a * 0.16;
      }

      void main() {
        vec3 nLocal = normalize(vLocalNormal);
        vec2 seedShift = vec2(fract(vSeed * 0.37), fract(vSeed * 0.71));

        vec4 rockSample = sampleTriplanar(uNoiseTex, vLocalPos, nLocal, 6.8, seedShift);
        float h0 = rockSample.b * 0.56 + rockSample.r * 0.28 + rockSample.a * 0.16;

        float eps = 0.0045;
        float hx = rockHeight(vLocalPos + vec3(eps, 0.0, 0.0), nLocal, seedShift);
        float hy = rockHeight(vLocalPos + vec3(0.0, eps, 0.0), nLocal, seedShift);
        float hz = rockHeight(vLocalPos + vec3(0.0, 0.0, eps), nLocal, seedShift);
        vec3 grad = vec3(hx - h0, hy - h0, hz - h0) / eps;

        vec3 N = normalize(vWorldNormal - grad * 0.024);
        vec3 L = normalize(-vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float ndl = dot(N, L);
        float sunLit = smoothstep(-0.10, 0.78, ndl);
        float ndv = max(dot(N, V), 0.0);

        vec3 H = normalize(L + V);
        float metalSpeck = pow(max(dot(N, H), 0.0), 42.0) * smoothstep(0.60, 0.90, rockSample.a) * sunLit;

        float craterAo = smoothstep(0.18, 0.64, rockSample.b);
        float rimDust = smoothstep(0.62, 0.84, rockSample.b);

        vec3 darkBasalt = vec3(0.032, 0.036, 0.048);
        vec3 slateRock = vec3(0.145, 0.140, 0.138);
        vec3 regolithDust = vec3(0.27, 0.24, 0.21);

        vec3 albedo = mix(darkBasalt, slateRock, rockSample.r * 0.7 + rockSample.a * 0.3);
        albedo = mix(albedo, regolithDust, rimDust * 0.55 + smoothstep(0.70, 0.94, rockSample.a) * 0.25);
        albedo *= 0.42 + 0.58 * craterAo;

        vec3 nightBounce = vec3(0.016, 0.026, 0.048);
        vec3 sunKey = mix(vec3(1.26, 0.90, 0.56), uSunColor * 1.24, 0.30);

        vec3 col = albedo * (nightBounce + sunKey * sunLit * 1.48);
        col += sunKey * metalSpeck * 0.68;

        float solarRim = pow(1.0 - ndv, 3.6) * smoothstep(-0.22, 0.56, ndl);
        col += mix(vec3(1.08, 0.66, 0.24), uSunColor, 0.36) * solarRim * 0.78;

        float coldBackRim = pow(1.0 - ndv, 4.0) * smoothstep(0.25, -0.55, ndl);
        col += vec3(0.08, 0.14, 0.26) * coldBackRim * 0.45;

        if (vHeat > 0.005) {
          float stressVeins = pow(rockSample.g, 3.2) * vHeat;
          float tidalRim = pow(1.0 - ndv, 2.2) * vHeat;
          vec3 emberTint = mix(vInstColor, vec3(1.0, 0.95, 0.88), 0.35 * vHeat);
          col = mix(col, albedo * 0.55 + emberTint * 0.32, vHeat * 0.45);
          col += emberTint * (stressVeins * 2.1 + tidalRim * 1.05);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export interface AccretionDiskUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
  uIsEinsteinRing: THREE.IUniform<number>;
}

export function createBlackHoleDiskMaterial(
  colorHex: number,
  isEinsteinRing = false,
): THREE.ShaderMaterial {
  const uniforms: AccretionDiskUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
    uIsEinsteinRing: { value: isEinsteinRing ? 1.0 : 0.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uIsEinsteinRing;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);

        float innerBound = mix(0.365, 0.585, uIsEinsteinRing);
        float outerBound = mix(1.0, 0.88, uIsEinsteinRing);
        if (r < innerBound || r > outerBound) discard;

        float angle = atan(p.y, p.x);

        if (uIsEinsteinRing > 0.5) {
          float archPeak = exp(-pow((r - 0.645) * 28.0, 2.0));
          float archTail = smoothstep(innerBound, 0.62, r) * pow(1.0 - smoothstep(0.64, outerBound, r), 2.4);
          float topBottomMask = pow(abs(sin(angle)), 2.2);
          float shimmer = 0.78 + 0.22 * sin(angle * 4.0 - uTime * 2.2);
          float doppler = 0.74 + 0.34 * cos(angle - 0.4);

          vec3 col = mix(uColor * 0.92, vec3(1.0, 0.96, 0.90), archPeak * 0.42);
          float alpha = (archPeak * 0.72 + archTail * 0.26) * topBottomMask * shimmer * doppler * uIntensity;
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(col * 1.12, clamp(alpha, 0.0, 0.86));
          return;
        }

        float normR = (r - innerBound) / (outerBound - innerBound);
        float spiralA = sin(angle * 3.0 - r * 22.0 + uTime * 2.8) * 0.5 + 0.5;
        float spiralB = cos(angle * 6.0 - r * 34.0 + uTime * 3.6) * 0.5 + 0.5;
        float shearBands = sin(normR * 28.0 - uTime * 3.4) * 0.5 + 0.5;
        float gap = 1.0 - exp(-pow((normR - 0.46) * 18.0, 2.0)) * 0.44;
        float filaments = mix(0.22, 1.0, spiralA * 0.46 + spiralB * 0.32 + shearBands * 0.22) * gap;

        float doppler = 0.48 + 0.74 * (sin(angle + 0.9) * 0.5 + 0.5);
        float iscoRidge = exp(-pow((r - (innerBound + 0.028)) * 34.0, 2.0)) * 1.25;
        float innerSharp = smoothstep(innerBound, innerBound + 0.024, r);
        float outerFade = pow(1.0 - smoothstep(innerBound + 0.05, outerBound, r), 2.1);

        vec3 outerCool = uColor * 0.82;
        vec3 midRich = uColor * 1.12;
        vec3 hotInner = mix(uColor, vec3(1.0, 0.96, 0.90), 0.54);
        vec3 col = mix(outerCool, midRich, smoothstep(0.75, 0.22, normR));
        col = mix(col, hotInner, clamp(iscoRidge * 0.55 + (1.0 - normR) * 0.24, 0.0, 1.0));

        float alpha = (innerSharp * outerFade * filaments * doppler * 0.82 + iscoRidge * doppler * 0.44) * uIntensity;
        gl_FragColor = vec4(col * (1.02 + iscoRidge * 0.28), clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

export interface PhotonRingUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
}

export function createPhotonRingMaterial(colorHex: number): THREE.ShaderMaterial {
  const uniforms: PhotonRingUniforms = {
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float razor = pow(1.0 - ndv, 9.5);
        float halo = pow(1.0 - ndv, 4.2) * 0.16;
        vec3 col = mix(uColor, vec3(1.0, 0.97, 0.92), clamp(razor * 0.58, 0.0, 0.72));
        float alpha = (razor * 1.05 + halo) * uIntensity;
        gl_FragColor = vec4(col * 1.32, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

export interface ProtostarCoreUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
  uNoiseTex: THREE.IUniform<THREE.Texture>;
}

export function createProtostarCoreMaterial(
  colorHex: number,
  noiseTex: THREE.Texture,
): THREE.ShaderMaterial {
  const uniforms: ProtostarCoreUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
    uNoiseTex: { value: noiseTex },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 unitPos = normalize(position);
        float pulse = sin(unitPos.x * 7.5 + uTime * 1.8) * cos(unitPos.y * 7.0 - uTime * 1.4) * 0.022;
        vec3 pos = position + normal * pulse;
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vLocalPos = unitPos;

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      ${TRIPLANAR_LUT_GLSL}
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform sampler2D uNoiseTex;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        if (ndv <= 0.14) discard;

        float t = uTime * 0.095;
        vec3 nPos = normalize(vLocalPos);
        vec4 sampleA = sampleTriplanar(uNoiseTex, nPos, nPos, 1.45, vec2(t, -t * 0.72));
        vec4 sampleB = sampleTriplanar(uNoiseTex, nPos, nPos, 2.8, vec2(-t * 1.2, t * 0.9));

        float softBody = pow(smoothstep(0.14, 0.88, ndv), 2.0);
        float coreCenter = pow(ndv, 2.4);
        float turbulence = sampleA.r * 0.56 + sampleB.g * 0.44;

        vec3 incandCenter = vec3(1.66, 1.60, 1.50);
        vec3 midPlasma = mix(uColor * 1.38, vec3(1.16, 1.10, 1.0), 0.34);
        vec3 outerTint = uColor * 1.08;

        vec3 col = mix(outerTint, midPlasma, smoothstep(0.16, 0.76, turbulence));
        col = mix(col, incandCenter, clamp(coreCenter * 0.92 + sampleB.g * 0.22, 0.0, 1.0));

        float alpha = softBody * (0.86 + 0.14 * sin(uTime * 2.4)) * clamp(uIntensity, 0.6, 1.6);
        gl_FragColor = vec4(col * (0.94 + 0.12 * sin(uTime * 2.4)), clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

export interface ProtostarHaloUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
  uNoiseTex: THREE.IUniform<THREE.Texture>;
}

export function createProtostarHaloMaterial(
  colorHex: number,
  noiseTex: THREE.Texture,
): THREE.ShaderMaterial {
  const uniforms: ProtostarHaloUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
    uNoiseTex: { value: noiseTex },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform sampler2D uNoiseTex;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r >= 0.98) discard;

        float angle = atan(p.y, p.x);
        float uAngle = angle / 6.2831853 + 0.5;

        vec4 nA = texture2D(uNoiseTex, vec2(uAngle * 2.0 + uTime * 0.016, r * 0.62 - uTime * 0.075));
        vec4 nB = texture2D(uNoiseTex, vec2(uAngle * 3.0 - uTime * 0.022, r * 1.08 - uTime * 0.11));
        float cloud = nA.r * 0.58 + nB.r * 0.42;
        float wisps = pow(nA.g * 0.55 + nB.g * 0.45, 1.32);

        float edgeFade = smoothstep(0.98, 0.06, r);
        edgeFade = edgeFade * edgeFade * edgeFade;

        float pulse = 0.88 + 0.12 * sin(uTime * 2.0 + cloud * 3.14);
        float denseCore = exp(-r * r * 36.0) * 1.45;
        float innerScatter = exp(-r * r * 9.5) * (0.64 + 0.36 * cloud);
        float midBloom = exp(-r * r * 3.8) * (0.28 + 0.36 * wisps * cloud);
        float outerVeil = exp(-r * r * 1.9) * (0.12 + 0.18 * cloud);

        float rayEnv = smoothstep(0.92, 0.0, r);
        rayEnv = rayEnv * rayEnv;
        float mainRays =
          (exp(-abs(p.x) * 32.0) * exp(-abs(p.y) * 3.8) +
           exp(-abs(p.y) * 32.0) * exp(-abs(p.x) * 3.8)) *
          rayEnv *
          0.66;

        vec2 diag = vec2(p.x + p.y, p.x - p.y) * 0.7071;
        float diagRays =
          (exp(-abs(diag.x) * 42.0) * exp(-abs(diag.y) * 6.5) +
           exp(-abs(diag.y) * 42.0) * exp(-abs(diag.x) * 6.5)) *
          rayEnv *
          0.24;

        vec3 hotWhite = vec3(1.60, 1.54, 1.44);
        vec3 vividTone = mix(uColor * 1.28, vec3(1.0, 0.96, 0.92), 0.24);
        vec3 deepNebula = uColor * 0.86;

        vec3 col = mix(deepNebula, vividTone, clamp(innerScatter + wisps * 0.28, 0.0, 1.0));
        col = mix(col, hotWhite, clamp(denseCore * 0.76 + mainRays * 0.42, 0.0, 1.0));

        float alpha = (denseCore + innerScatter + midBloom + outerVeil + mainRays + diagRays) * edgeFade * pulse * uIntensity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

export interface ProtostarCocoonUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
  uNoiseTex: THREE.IUniform<THREE.Texture>;
}

export function createProtostarCocoonMaterial(
  colorHex: number,
  noiseTex: THREE.Texture,
): THREE.ShaderMaterial {
  const uniforms: ProtostarCocoonUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
    uNoiseTex: { value: noiseTex },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform sampler2D uNoiseTex;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r >= 0.98) discard;

        float angle = atan(p.y, p.x);
        float uAngle = angle / 6.2831853 + 0.5;
        vec4 n = texture2D(uNoiseTex, vec2(uAngle * 2.0 - r * 0.75 + uTime * 0.06, r * 1.05));

        float spiral = sin(angle * 2.0 - r * 10.0 + uTime * 1.55) * 0.5 + 0.5;
        float cloud = mix(0.24, 1.0, spiral * 0.48 + n.r * 0.52);

        float innerFeather = smoothstep(0.02, 0.28, r);
        float outerFeather = pow(smoothstep(0.98, 0.16, r), 2.8);

        vec3 col = mix(uColor * 0.92, vec3(1.0, 0.97, 0.92), clamp((1.0 - r) * 0.56 + n.g * 0.22, 0.0, 1.0));
        float alpha = innerFeather * outerFeather * cloud * 0.56 * uIntensity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col * 1.12, clamp(alpha, 0.0, 0.84));
      }
    `,
  });
}

export interface ProtostarJetUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
  uNoiseTex: THREE.IUniform<THREE.Texture>;
}

export function createProtostarJetMaterial(
  colorHex: number,
  noiseTex: THREE.Texture,
): THREE.ShaderMaterial {
  const uniforms: ProtostarJetUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
    uNoiseTex: { value: noiseTex },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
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
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform sampler2D uNoiseTex;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float distFromCenter = abs(vUv.y - 0.5) * 2.0;
        if (distFromCenter >= 0.98) discard;

        float xNorm = abs(vUv.x - 0.5) * 2.0;
        if (xNorm >= 0.98) discard;

        float beamHalfWidth = mix(0.14, 0.72, pow(distFromCenter, 1.15));
        float xRatio = xNorm / max(0.08, beamHalfWidth);
        float crossGauss = exp(-xRatio * xRatio * 3.2) * smoothstep(0.98, 0.42, xNorm);
        if (crossGauss < 0.004) discard;

        float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float viewSoft = smoothstep(0.06, 0.52, ndv);

        float baseFade = smoothstep(0.02, 0.20, distFromCenter);
        float tipFade = pow(smoothstep(0.98, 0.10, distFromCenter), 2.5);

        vec4 flowA = texture2D(uNoiseTex, vec2(vUv.x * 1.8, distFromCenter * 1.4 - uTime * 0.46));
        vec4 flowB = texture2D(uNoiseTex, vec2(vUv.x * 2.8 + 0.35, distFromCenter * 2.4 - uTime * 0.70));
        float mist = 0.36 + 0.64 * (flowA.r * 0.56 + flowB.g * 0.44);

        vec3 col = mix(uColor * 1.06, vec3(1.0, 0.98, 0.94), pow(1.0 - distFromCenter, 1.35) * 0.60 * crossGauss);
        float alpha = baseFade * tipFade * crossGauss * viewSoft * mist * 0.58 * uIntensity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col * 1.22, clamp(alpha, 0.0, 0.78));
      }
    `,
  });
}

export interface MorphPulseUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uColor: THREE.IUniform<THREE.Color>;
  uProgress: THREE.IUniform<number>;
}

export function createMorphPulseMaterial(colorHex: number): THREE.ShaderMaterial {
  const uniforms: MorphPulseUniforms = {
    uColor: { value: new THREE.Color(colorHex) },
    uProgress: { value: 0.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uProgress;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float waveRadius = mix(0.18, 0.94, uProgress);
        float ring = exp(-pow((r - waveRadius) * 14.0, 2.0));
        float edgeMask = smoothstep(1.0, 0.72, r);
        float envelope = sin(clamp(uProgress, 0.0, 1.0) * 3.1415926);
        vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), 0.62);
        float alpha = ring * envelope * edgeMask * 1.15;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * 1.65, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

export interface InfallParticleUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uPixelRatio: THREE.IUniform<number>;
}

export function createInfallParticleMaterial(): THREE.ShaderMaterial {
  const uniforms: InfallParticleUniforms = {
    uPixelRatio: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSize;
      attribute float aFlash;
      attribute float aAlpha;
      attribute vec3 aColor;

      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vFlash;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        vFlash = aFlash;
        vAlpha = aAlpha;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.6, -mvPos.z);
        float maxPt = mix(10.5, 32.0, clamp(aFlash, 0.0, 1.0));
        gl_PointSize = clamp(aSize * uPixelRatio * (136.0 / dist), 1.3, maxPt);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vFlash;
      varying float vAlpha;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d >= 0.495) discard;

        float circleFade = smoothstep(0.495, 0.06, d);
        circleFade = circleFade * circleFade;

        float core = exp(-d * d * 58.0);
        float ember = exp(-d * d * 18.0) * (0.30 + vFlash * 0.34);
        float spikeEnv = smoothstep(0.45, 0.0, d);
        spikeEnv = spikeEnv * spikeEnv;
        float crossFlare =
          (exp(-abs(p.x) * 38.0) * exp(-abs(p.y) * 7.2) +
           exp(-abs(p.y) * 38.0) * exp(-abs(p.x) * 7.2)) *
          vFlash *
          spikeEnv *
          0.85;

        float intensity = (core + ember + crossFlare) * circleFade * vAlpha;
        vec3 emberBase = mix(vec3(0.96, 0.42, 0.08), vColor, 0.55);
        vec3 flashPeak = vec3(1.52, 1.24, 0.72);
        vec3 col = mix(emberBase, flashPeak, clamp(core * 0.42 + vFlash * 0.65, 0.0, 1.0));
        gl_FragColor = vec4(col * (0.92 + vFlash * 0.95), clamp(intensity, 0.0, 1.0));
      }
    `,
  });
}

export interface SolarWindUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uPixelRatio: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
}

export function createSolarWindMaterial(accentHex: number): THREE.ShaderMaterial {
  const uniforms: SolarWindUniforms = {
    uPixelRatio: { value: 1.0 },
    uColor: { value: new THREE.Color(accentHex) },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aAlpha;
      attribute float aSize;

      uniform float uPixelRatio;

      varying float vAlpha;

      void main() {
        vAlpha = aAlpha;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.5, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (128.0 / dist), 1.1, 11.5);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d >= 0.495) discard;
        float edge = smoothstep(0.495, 0.08, d);
        float soft = exp(-d * d * 26.0) * edge;
        vec3 col = mix(vec3(1.0, 0.58, 0.18), uColor, 0.36);
        gl_FragColor = vec4(col * 1.12, soft * vAlpha);
      }
    `,
  });
}
