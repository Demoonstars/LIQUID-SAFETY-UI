import * as THREE from 'three';

const SIMPLEX_3D_GLSL = /* glsl */ `
  vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 1.0 / 7.0;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.54;
    for (int i = 0; i < 3; i++) {
      v += a * snoise(p);
      p = p * 2.04 + vec3(13.7, -9.2, 5.4);
      a *= 0.5;
    }
    return v;
  }

  float ridgedFbm(vec3 p) {
    float v = 0.0;
    float a = 0.56;
    for (int i = 0; i < 3; i++) {
      float n = 1.0 - abs(snoise(p));
      v += a * n * n;
      p = p * 2.18 + vec3(-7.3, 11.4, -4.1);
      a *= 0.48;
    }
    return v;
  }
`;

export interface GenesisStarUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uMotion: THREE.IUniform<number>;
  uImpactFlash: THREE.IUniform<number>;
}

export function createGenesisStarMaterial(accentHex: number): THREE.ShaderMaterial {
  const uniforms: GenesisStarUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uMotion: { value: 1.0 },
    uImpactFlash: { value: 0.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      ${SIMPLEX_3D_GLSL}
      uniform float uTime;
      uniform float uMotion;
      uniform float uImpactFlash;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vUnitPos;
      varying float vDisplacement;

      void main() {
        vec3 unitPos = normalize(position);
        float t = uTime * 0.24 * uMotion;
        float swell = fbm3(unitPos * 2.4 + vec3(t, -t * 0.68, t * 0.52));
        float boil = snoise(unitPos * 7.2 - vec3(t * 1.4, t * 0.9, -t * 1.1)) * 0.24;
        float disp = (swell * 0.056 + boil * 0.022 + uImpactFlash * 0.012) * uMotion;

        vec3 displaced = position + normal * disp;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vUnitPos = unitPos;
        vDisplacement = swell + boil;

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SIMPLEX_3D_GLSL}
      uniform float uTime;
      uniform vec3 uAccentColor;
      uniform float uMotion;
      uniform float uImpactFlash;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vUnitPos;
      varying float vDisplacement;

      void main() {
        float t = uTime * 0.30 * uMotion;

        vec3 q = vec3(
          fbm3(vUnitPos * 2.5 + vec3(t, 0.0, -t * 0.62)),
          fbm3(vUnitPos * 2.5 + vec3(-t * 0.48, t * 0.82, 2.7)),
          fbm3(vUnitPos * 2.5 + vec3(1.9, -t * 0.44, t * 0.88))
        );

        vec3 r = vec3(
          fbm3(vUnitPos * 3.6 + q * 1.45 + vec3(4.2, -t * 0.52, t * 0.38)),
          fbm3(vUnitPos * 3.6 + q * 1.45 + vec3(-t * 0.64, 3.1, -2.5)),
          fbm3(vUnitPos * 3.6 + q * 1.45 + vec3(2.1, t * 0.46, 5.4))
        );

        float convection = fbm3(vUnitPos * 3.1 + r * 1.35 - vec3(t * 0.35));
        float granules = ridgedFbm(vUnitPos * 10.5 + q * 1.9 + vec3(t * 0.72));
        float microCells = snoise(vUnitPos * 22.0 + r * 1.4 - t * 1.1) * 0.08;
        float sunspotMask = smoothstep(-0.34, -0.58, convection - 0.12 * q.x);

        float heat = clamp(
          convection * 0.46 + 0.42 + granules * 0.28 + microCells + vDisplacement * 0.22 - sunspotMask * 0.48,
          0.0,
          1.0
        );

        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float limbDarkening = mix(0.62, 1.0, pow(ndv, 0.45));
        float chromoRim = pow(1.0 - ndv, 2.65);

        vec3 umbra = vec3(0.11, 0.022, 0.006);
        vec3 deepPlasma = mix(vec3(0.86, 0.24, 0.03), uAccentColor * 0.85, 0.32);
        vec3 midPhotosphere = mix(vec3(1.0, 0.68, 0.22), uAccentColor + vec3(0.24, 0.16, 0.04), 0.26);
        vec3 brightGranule = vec3(1.18, 0.96, 0.62);
        vec3 whiteFilament = vec3(1.58, 1.42, 1.12);

        vec3 color = mix(umbra, deepPlasma, smoothstep(0.08, 0.38, heat));
        color = mix(color, midPhotosphere, smoothstep(0.34, 0.66, heat));
        color = mix(color, brightGranule, smoothstep(0.62, 0.86, heat));
        color = mix(color, whiteFilament, smoothstep(0.84, 0.99, heat));

        color *= limbDarkening;

        float filamentGlow = smoothstep(0.76, 1.0, granules) * (1.0 - sunspotMask);
        color += vec3(1.15, 0.78, 0.34) * filamentGlow * 0.28;

        vec3 rimColor = mix(vec3(1.0, 0.56, 0.16), uAccentColor * 1.42, 0.45);
        color += rimColor * chromoRim * (1.35 + uImpactFlash * 0.65);
        color += vec3(0.32, 0.26, 0.16) * uImpactFlash * (0.45 + chromoRim);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export interface SolarFlareUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uPhase: THREE.IUniform<number>;
  uIntensity: THREE.IUniform<number>;
}

export function createSolarFlareMaterial(colorHex: number, phase: number): THREE.ShaderMaterial {
  const uniforms: SolarFlareUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uPhase: { value: phase },
    uIntensity: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        float archMid = sin(uv.x * 3.1415926);
        float waveA = sin(uTime * 1.65 + uPhase + uv.x * 7.5) * 0.048;
        float waveB = cos(uTime * 2.4 - uPhase * 1.3 + uv.x * 13.0) * 0.022;
        float taper = mix(0.65, 1.25, archMid);
        vec3 pos = position + normal * ((waveA + waveB) * archMid * taper);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uPhase;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float eruption = 0.36 + 0.64 * pow(sin(uTime * 0.58 + uPhase) * 0.5 + 0.5, 1.35);
        float streamA = sin(vUv.x * 18.0 - uTime * 4.2 + uPhase) * 0.5 + 0.5;
        float streamB = cos(vUv.x * 29.0 + uTime * 2.8 - uPhase * 1.7 + vUv.y * 6.28318) * 0.5 + 0.5;
        float plasma = streamA * 0.65 + streamB * 0.35;

        float endsFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        float tubeProfile = pow(sin(vUv.y * 3.1415926), 1.45);
        float viewSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.45);

        vec3 basePlasma = mix(vec3(1.0, 0.42, 0.08), uColor, 0.42);
        vec3 coreWhite = vec3(1.55, 1.36, 0.96);
        vec3 col = mix(basePlasma, coreWhite, smoothstep(0.45, 0.95, plasma * tubeProfile));

        float alpha = endsFade * tubeProfile * viewSoft * (0.28 + 0.72 * plasma) * eruption * uIntensity;
        gl_FragColor = vec4(col * 1.38, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

export interface StarCoronaUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uImpactFlash: THREE.IUniform<number>;
}

export function createStarCoronaMaterial(accentHex: number): THREE.ShaderMaterial {
  const uniforms: StarCoronaUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uImpactFlash: { value: 0.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vLocalPos = normalize(position);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SIMPLEX_3D_GLSL}
      uniform float uTime;
      uniform vec3 uAccentColor;
      uniform float uImpactFlash;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        float edge = max(0.0, dot(-normalize(vNormal), normalize(vViewDir)));
        float innerHalo = pow(edge, 1.85);
        float outerHalo = pow(edge, 4.2);

        float streamerNoise = snoise(vLocalPos * 4.5 + vec3(uTime * 0.22, -uTime * 0.16, uTime * 0.19)) * 0.5 + 0.5;
        float angle = atan(vLocalPos.y, vLocalPos.x);
        float raysA = sin(angle * 13.0 + uTime * 0.75 + streamerNoise * 2.4) * 0.5 + 0.5;
        float raysB = cos(angle * 8.0 - uTime * 0.55 + vLocalPos.z * 5.0) * 0.5 + 0.5;
        float solarWindWave = 0.80 + 0.20 * sin(edge * 16.0 - uTime * 3.4);

        vec3 outerWarm = mix(vec3(1.0, 0.44, 0.10), uAccentColor, 0.42);
        vec3 innerHot = vec3(1.25, 0.92, 0.52);
        vec3 col = mix(outerWarm, innerHot, outerHalo);

        float radialMod = 0.58 + 0.42 * (raysA * 0.6 + raysB * 0.4) * (0.65 + 0.35 * streamerNoise);
        float alpha = (innerHalo * 0.62 * radialMod * solarWindWave + outerHalo * 0.52) * (1.0 + uImpactFlash * 0.38);

        gl_FragColor = vec4(col * 1.24, clamp(alpha, 0.0, 0.88));
      }
    `,
  });
}

export interface DeepSpaceUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
}

export function createDeepSpaceNebulaMaterial(accentHex: number): THREE.ShaderMaterial {
  const uniforms: DeepSpaceUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${SIMPLEX_3D_GLSL}
      uniform float uTime;
      uniform vec3 uAccentColor;
      varying vec3 vDir;

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 abyss = vec3(0.015, 0.023, 0.040);
        vec3 deepNavy = vec3(0.036, 0.056, 0.096);

        float tilt = vDir.y + vDir.x * 0.28 - vDir.z * 0.14;
        float galacticBand = exp(-abs(tilt) * 3.6);

        float cloudA = fbm3(vDir * 2.6 + vec3(uTime * 0.011, 0.0, -uTime * 0.008)) * 0.5 + 0.5;
        float cloudB = fbm3(vDir * 5.4 - vec3(uTime * 0.007, uTime * 0.009, 0.0)) * 0.5 + 0.5;
        float dustRift = smoothstep(0.42, 0.78, fbm3(vDir * 4.1 + vec3(2.4, -1.7, 0.9)) * 0.5 + 0.5);

        vec3 nebulaBlue = vec3(0.075, 0.165, 0.34);
        vec3 nebulaTeal = vec3(0.055, 0.19, 0.25);
        vec3 nebulaWarm = mix(vec3(0.40, 0.21, 0.09), uAccentColor * 0.52, 0.5);

        vec3 color = mix(abyss, deepNavy, galacticBand * 0.78);
        color += mix(nebulaBlue, nebulaTeal, cloudB) * smoothstep(0.32, 0.84, cloudA) * galacticBand * 0.46;
        color += nebulaWarm * smoothstep(0.50, 0.92, cloudB * cloudA) * galacticBand * 0.30;
        color *= 1.0 - dustRift * galacticBand * 0.34;

        vec3 cell = floor(vDir * 190.0);
        float starRnd = hash31(cell);
        if (starRnd > 0.9965) {
          float twinkle = 0.62 + 0.38 * sin(uTime * 2.2 + starRnd * 628.0);
          float brightness = (starRnd - 0.9965) / 0.0035;
          vec3 starTint = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.90, 0.74), fract(starRnd * 73.1));
          color += starTint * brightness * twinkle * 0.55;
        }

        gl_FragColor = vec4(color, 1.0);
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
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${SIMPLEX_3D_GLSL}
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uIsEinsteinRing;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);

        float innerBound = mix(0.28, 0.44, uIsEinsteinRing);
        if (r < innerBound || r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float shear = angle - 4.4 / max(0.32, r) + uTime * mix(2.2, 1.65, uIsEinsteinRing);
        float turb = snoise(vec3(cos(shear) * 2.4, sin(shear) * 2.4, r * 6.5 - uTime * 0.7)) * 0.5 + 0.5;
        float rings = sin(r * 34.0 - uTime * 3.8 + turb * 3.2) * 0.5 + 0.5;
        float spiralA = sin(angle * 3.0 - r * 17.0 + uTime * 2.7) * 0.5 + 0.5;
        float swirl = mix(0.32, 1.0, turb * 0.52 + spiralA * 0.28 + rings * 0.20);

        float doppler = mix(0.62 + 0.62 * sin(angle + 0.78), 0.78 + 0.28 * abs(sin(angle)), uIsEinsteinRing);

        float photonCenter = mix(0.325, 0.49, uIsEinsteinRing);
        float photonRing = exp(-pow((r - photonCenter) * mix(24.0, 18.0, uIsEinsteinRing), 2.0)) * mix(2.15, 1.55, uIsEinsteinRing);
        float innerEdge = smoothstep(innerBound, innerBound + 0.055, r);
        float outerFade = pow(1.0 - smoothstep(innerBound + 0.07, 1.0, r), mix(1.75, 2.25, uIsEinsteinRing));

        float einsteinMask = mix(1.0, 0.48 + 0.52 * pow(abs(sin(angle)), 0.75), uIsEinsteinRing);

        vec3 deepAccent = uColor * 0.72;
        vec3 blazingWhite = mix(uColor, vec3(1.0, 0.97, 0.92), 0.78);
        float heatFactor = clamp(photonRing * 0.58 + (1.0 - r) * 0.55 + (doppler - 0.7) * 0.35, 0.0, 1.0);
        vec3 col = mix(deepAccent, blazingWhite, heatFactor);

        float bodyAlpha = innerEdge * outerFade * swirl * doppler * einsteinMask * mix(0.92, 0.72, uIsEinsteinRing);
        float alpha = (bodyAlpha + photonRing * 0.74 * einsteinMask) * uIntensity;

        gl_FragColor = vec4(col * (1.18 + photonRing * 0.58), clamp(alpha, 0.0, 1.0));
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
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float razorRing = pow(1.0 - ndv, 4.6);
        float softLens = pow(1.0 - ndv, 2.0) * 0.38;
        vec3 col = mix(uColor, vec3(1.0, 0.98, 0.93), clamp(razorRing * 0.75 + 0.25, 0.0, 1.0));
        float alpha = (razorRing * 1.15 + softLens) * uIntensity;
        gl_FragColor = vec4(col * 1.75, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

export interface PlanetUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
}

export function createPlanetSurfaceMaterial(colorHex: number): THREE.ShaderMaterial {
  const uniforms: PlanetUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec3 vViewDir;

      void main() {
        vLocalPos = normalize(position);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPos;
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SIMPLEX_3D_GLSL}
      uniform float uTime;
      uniform vec3 uColor;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec3 vViewDir;

      void main() {
        float elevation = fbm3(vLocalPos * 3.6);
        float detail = snoise(vLocalPos * 10.5) * 0.14;
        float h = elevation + detail;
        float landMask = smoothstep(-0.04, 0.12, h);

        vec3 cloudCoord = vLocalPos * 4.8 + vec3(uTime * 0.065, uTime * 0.018, -uTime * 0.045);
        float clouds = fbm3(cloudCoord);
        float cloudMask = smoothstep(0.18, 0.62, clouds);
        float cloudShadow = smoothstep(0.22, 0.66, fbm3(cloudCoord - vec3(0.06, 0.02, 0.04))) * 0.24;

        vec3 deepOcean = mix(vec3(0.03, 0.12, 0.26), uColor * 0.34, 0.32);
        vec3 coastalOcean = mix(vec3(0.07, 0.28, 0.44), uColor * 0.56, 0.42);
        vec3 ocean = mix(deepOcean, coastalOcean, smoothstep(-0.42, -0.02, h));

        vec3 lowland = mix(vec3(0.16, 0.32, 0.28), uColor * 0.85, 0.55);
        vec3 highland = mix(vec3(0.42, 0.46, 0.50), uColor + vec3(0.25), 0.48);
        vec3 land = mix(lowland, highland, smoothstep(0.12, 0.52, h));

        float polarIce = smoothstep(0.76, 0.92, abs(vLocalPos.y) + elevation * 0.16);
        vec3 surface = mix(ocean, land, landMask);
        surface = mix(surface, vec3(0.90, 0.95, 1.0), polarIce * 0.72);
        surface *= 1.0 - cloudShadow * (1.0 - cloudMask * 0.5);
        surface = mix(surface, vec3(0.97, 0.98, 1.0), cloudMask * 0.56);

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(-vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndl = dot(N, L);

        float dayFactor = smoothstep(-0.18, 0.68, ndl);
        float twilight = exp(-pow((ndl - 0.02) * 5.2, 2.0));
        vec3 ambient = vec3(0.05, 0.07, 0.11);

        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 42.0) * (1.0 - landMask) * (1.0 - cloudMask) * dayFactor;

        float nightMask = smoothstep(0.08, -0.35, ndl) * landMask * (1.0 - cloudMask * 0.8);
        float beacons = smoothstep(0.66, 0.82, snoise(vLocalPos * 26.0)) * nightMask;

        vec3 viewN = normalize((viewMatrix * vec4(N, 0.0)).xyz);
        float fresnel = pow(1.0 - max(dot(viewN, normalize(vViewDir)), 0.0), 2.75);
        vec3 atmoColor = mix(uColor, vec3(0.72, 0.92, 1.0), 0.52);

        vec3 color = surface * (ambient + vec3(1.08, 1.02, 0.94) * dayFactor);
        color += vec3(1.0, 0.92, 0.78) * spec * 0.68;
        color += mix(vec3(1.0, 0.48, 0.22), uColor, 0.35) * twilight * 0.26;
        color += mix(vec3(1.0, 0.82, 0.48), uColor, 0.35) * beacons * 0.58;
        color += atmoColor * fresnel * (0.45 + 0.85 * dayFactor);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export interface PlanetAtmosphereUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
}

export function createPlanetAtmosphereMaterial(colorHex: number): THREE.ShaderMaterial {
  const uniforms: PlanetAtmosphereUniforms = {
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPos;
        vViewNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;

      void main() {
        float rim = max(0.0, dot(-normalize(vViewNormal), normalize(vViewDir)));
        float glow = pow(rim, 3.0);
        float sunSide = smoothstep(-0.35, 0.75, dot(normalize(vWorldNormal), normalize(-vWorldPos)));
        vec3 col = mix(uColor, vec3(0.76, 0.94, 1.0), 0.56);
        float alpha = glow * (0.28 + 0.72 * sunSide) * uIntensity;
        gl_FragColor = vec4(col * 1.35, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}

export interface PlanetRingUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
}

export function createPlanetRingMaterial(colorHex: number): THREE.ShaderMaterial {
  const uniforms: PlanetRingUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r < 0.56 || r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float t = (r - 0.56) / 0.44;
        float bands = sin(t * 28.0) * 0.5 + 0.5;
        float fineBands = cos(t * 72.0 + angle * 2.0 - uTime * 0.6) * 0.5 + 0.5;
        float cassiniGap = 1.0 - smoothstep(0.03, 0.0, abs(t - 0.58)) * 0.75;
        float edgeMask = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.84, 1.0, t));
        float shimmer = 0.78 + 0.22 * sin(angle * 5.0 - uTime * 1.1);

        vec3 col = mix(uColor, vec3(1.0, 0.97, 0.92), 0.35 + 0.25 * bands);
        float alpha = edgeMask * cassiniGap * (0.35 + 0.45 * bands + 0.20 * fineBands) * shimmer * 0.68 * uIntensity;
        gl_FragColor = vec4(col * 1.15, clamp(alpha, 0.0, 0.9));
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
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uProgress;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float waveRadius = mix(0.18, 0.96, uProgress);
        float ring = exp(-pow((r - waveRadius) * 14.0, 2.0));
        float envelope = sin(clamp(uProgress, 0.0, 1.0) * 3.1415926);
        vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), 0.65);
        float alpha = ring * envelope * 1.25;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * 1.85, clamp(alpha, 0.0, 1.0));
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
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aFlash;
      attribute vec3 aColor;

      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vFlash;

      void main() {
        vColor = aColor;
        vFlash = aFlash;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.2, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (260.0 / dist), 1.8, 72.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vFlash;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d > 0.5) discard;

        float core = exp(-d * d * 24.0);
        float halo = exp(-d * d * 6.5) * 0.62;
        float crossFlare = (exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 5.0) + exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 5.0)) * vFlash * 0.85;

        float intensity = core + halo + crossFlare;
        vec3 col = mix(vColor, vec3(1.55, 1.44, 1.22), clamp(core * 0.65 + vFlash * 0.55, 0.0, 1.0));
        gl_FragColor = vec4(col * (1.0 + vFlash * 0.9), clamp(intensity, 0.0, 1.0));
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
    vertexShader: /* glsl */ `
      attribute float aAlpha;
      attribute float aSize;

      uniform float uPixelRatio;

      varying float vAlpha;

      void main() {
        vAlpha = aAlpha;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.5, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (180.0 / dist), 1.2, 26.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d > 0.5) discard;
        float soft = exp(-d * d * 14.0);
        vec3 col = mix(vec3(1.0, 0.72, 0.34), uColor, 0.42);
        gl_FragColor = vec4(col * 1.25, soft * vAlpha);
      }
    `,
  });
}
