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

  float fbm2(vec3 p) {
    float v = 0.62 * snoise(p);
    v += 0.38 * snoise(p * 2.07 + vec3(13.7, -9.2, 5.4));
    return v;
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
        float swell = fbm2(unitPos * 2.5 + vec3(t, -t * 0.65, t * 0.5));
        float disp = (swell * 0.052 + uImpactFlash * 0.01) * uMotion;

        vec3 displaced = position + normal * disp;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vUnitPos = unitPos;
        vDisplacement = swell;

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
        float t = uTime * 0.28 * uMotion;

        vec3 warp = vec3(
          snoise(vUnitPos * 2.6 + vec3(t, 0.0, -t * 0.55)),
          snoise(vUnitPos * 2.6 + vec3(-t * 0.45, t * 0.78, 2.9)),
          snoise(vUnitPos * 2.6 + vec3(2.1, -t * 0.4, t * 0.82))
        );

        float convection = fbm2(vUnitPos * 3.4 + warp * 1.15 - vec3(t * 0.35));
        float granuleRaw = 1.0 - abs(snoise(vUnitPos * 10.5 + warp * 1.45 + vec3(t * 0.65)));
        float granules = granuleRaw * granuleRaw;
        float micro = snoise(vUnitPos * 19.0 - warp * 0.9 - t * 0.9) * 0.08;

        float sunspot = smoothstep(-0.3, -0.58, convection - warp.x * 0.14);
        float heat = clamp(
          convection * 0.45 + 0.38 + granules * 0.30 + micro + vDisplacement * 0.20 - sunspot * 0.45,
          0.0,
          1.0
        );

        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float limbDarkening = mix(0.54, 1.0, pow(ndv, 0.48));
        float chromoRim = pow(1.0 - ndv, 2.9);

        vec3 umbra = vec3(0.14, 0.022, 0.004);
        vec3 deepFire = mix(vec3(0.84, 0.19, 0.02), uAccentColor * 0.75, 0.24);
        vec3 solarGold = mix(vec3(1.0, 0.54, 0.10), uAccentColor, 0.28);
        vec3 brightAmber = vec3(1.16, 0.84, 0.38);
        vec3 whiteCore = vec3(1.48, 1.28, 0.92);

        vec3 color = mix(umbra, deepFire, smoothstep(0.08, 0.36, heat));
        color = mix(color, solarGold, smoothstep(0.32, 0.62, heat));
        color = mix(color, brightAmber, smoothstep(0.58, 0.84, heat));
        color = mix(color, whiteCore, smoothstep(0.82, 0.98, heat));

        color *= limbDarkening;

        float hotCrests = smoothstep(0.74, 1.0, granules) * (1.0 - sunspot);
        color += vec3(1.1, 0.66, 0.22) * hotCrests * 0.24;

        vec3 rimColor = mix(vec3(1.0, 0.46, 0.10), uAccentColor * 1.25, 0.36);
        color += rimColor * chromoRim * (1.18 + uImpactFlash * 0.55);
        color += vec3(0.28, 0.20, 0.10) * uImpactFlash * (0.4 + chromoRim);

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
        float waveA = sin(uTime * 1.55 + uPhase + uv.x * 7.5) * 0.044;
        float waveB = cos(uTime * 2.2 - uPhase * 1.3 + uv.x * 13.0) * 0.02;
        vec3 pos = position + normal * ((waveA + waveB) * archMid);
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
        float eruption = 0.34 + 0.66 * pow(sin(uTime * 0.56 + uPhase) * 0.5 + 0.5, 1.35);
        float streamA = sin(vUv.x * 18.0 - uTime * 3.8 + uPhase) * 0.5 + 0.5;
        float streamB = cos(vUv.x * 28.0 + uTime * 2.5 - uPhase * 1.7 + vUv.y * 6.28318) * 0.5 + 0.5;
        float plasma = streamA * 0.65 + streamB * 0.35;

        float endsFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        float tubeProfile = pow(sin(vUv.y * 3.1415926), 1.5);
        float viewSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.45);

        vec3 basePlasma = mix(vec3(1.0, 0.36, 0.06), uColor, 0.35);
        vec3 coreWhite = vec3(1.42, 1.18, 0.78);
        vec3 col = mix(basePlasma, coreWhite, smoothstep(0.45, 0.95, plasma * tubeProfile));

        float alpha = endsFade * tubeProfile * viewSoft * (0.26 + 0.74 * plasma) * eruption * uIntensity;
        gl_FragColor = vec4(col * 1.22, clamp(alpha, 0.0, 0.88));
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
      uniform vec3 uAccentColor;
      uniform float uImpactFlash;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r >= 1.0) discard;

        float angle = atan(p.y, p.x);

        float innerCore = exp(-r * r * 15.5) * 0.82;
        float midGlow = exp(-r * r * 5.2) * 0.46;
        float wideScatter = exp(-r * r * 2.15) * 0.20;

        float raysA = sin(angle * 7.0 + uTime * 0.28 + r * 2.6) * 0.5 + 0.5;
        float raysB = cos(angle * 11.0 - uTime * 0.22 - r * 3.4) * 0.5 + 0.5;
        float rays = 0.72 + 0.28 * (raysA * 0.58 + raysB * 0.42);
        float heatWave = 0.90 + 0.10 * sin(r * 14.0 - uTime * 2.4);

        float edgeFade = smoothstep(1.0, 0.24, r);
        edgeFade *= edgeFade;

        vec3 outerTone = mix(vec3(0.95, 0.38, 0.08), uAccentColor, 0.36);
        vec3 innerTone = vec3(1.15, 0.78, 0.36);
        vec3 col = mix(outerTone, innerTone, exp(-r * r * 8.5));

        float alpha = (innerCore + midGlow * rays * heatWave + wideScatter * rays) * edgeFade * (1.0 + uImpactFlash * 0.32);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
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

      void main() {
        vec3 abyss = vec3(0.012, 0.019, 0.035);
        vec3 deepNavy = vec3(0.032, 0.052, 0.092);

        float tilt = vDir.y + vDir.x * 0.26 - vDir.z * 0.12;
        float galacticBand = exp(-abs(tilt) * 3.4);

        float n1 = snoise(vDir * 2.4 + vec3(uTime * 0.008, 0.0, -uTime * 0.006)) * 0.5 + 0.5;
        float n2 = snoise(vDir * 4.8 - vec3(uTime * 0.005, uTime * 0.007, 0.0)) * 0.5 + 0.5;
        float cloud = n1 * 0.65 + n2 * 0.35;

        vec3 nebulaBlue = vec3(0.065, 0.145, 0.30);
        vec3 nebulaTeal = vec3(0.045, 0.16, 0.22);
        vec3 nebulaWarm = mix(vec3(0.32, 0.16, 0.07), uAccentColor * 0.42, 0.46);

        vec3 color = mix(abyss, deepNavy, galacticBand * 0.72);
        color += mix(nebulaBlue, nebulaTeal, n2) * smoothstep(0.34, 0.86, cloud) * galacticBand * 0.42;
        color += nebulaWarm * smoothstep(0.54, 0.94, n1 * n2) * galacticBand * 0.24;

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
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute float aSpeed;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vTwinkle;
      varying float vSparkle;

      void main() {
        vColor = aColor;
        float wave = sin(uTime * aSpeed + aPhase) * 0.5 + 0.5;
        vTwinkle = 0.48 + 0.52 * wave;
        vSparkle = smoothstep(2.4, 4.4, aSize);

        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(8.0, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (34.0 / dist) * (0.86 + 0.28 * wave), 1.4, 22.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vSparkle;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d > 0.5) discard;

        float core = exp(-d * d * 32.0);
        float halo = exp(-d * d * 9.0) * 0.42;
        float crossRays =
          (exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 5.2) +
           exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 5.2)) *
          vSparkle *
          0.62;

        float alpha = clamp((core + halo + crossRays) * vTwinkle, 0.0, 1.0);
        vec3 col = mix(vColor, vec3(1.0, 0.99, 0.96), core * 0.68);
        gl_FragColor = vec4(col, alpha);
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
        float spiralA = sin(angle * 3.0 - r * 17.0 + uTime * 2.5) * 0.5 + 0.5;
        float spiralB = cos(angle * 6.0 - r * 27.0 + uTime * 3.2) * 0.5 + 0.5;
        float rings = sin(r * 32.0 - uTime * 3.6) * 0.5 + 0.5;
        float swirl = mix(0.32, 1.0, spiralA * 0.48 + spiralB * 0.34 + rings * 0.18);

        float doppler = mix(0.60 + 0.58 * sin(angle + 0.78), 0.72 + 0.28 * abs(sin(angle)), uIsEinsteinRing);

        float photonCenter = mix(0.325, 0.49, uIsEinsteinRing);
        float photonRing = exp(-pow((r - photonCenter) * mix(24.0, 20.0, uIsEinsteinRing), 2.0)) * mix(1.65, 1.15, uIsEinsteinRing);
        float innerEdge = smoothstep(innerBound, innerBound + 0.055, r);
        float outerFade = pow(1.0 - smoothstep(innerBound + 0.06, 1.0, r), mix(1.85, 2.35, uIsEinsteinRing));

        float einsteinMask = mix(1.0, 0.42 + 0.58 * pow(abs(sin(angle)), 0.8), uIsEinsteinRing);

        vec3 richColor = uColor * 0.92;
        vec3 brightAccent = mix(uColor, vec3(1.0, 0.96, 0.90), 0.52);
        float heatFactor = clamp(photonRing * 0.45 + (1.0 - r) * 0.42, 0.0, 1.0);
        vec3 col = mix(richColor, brightAccent, heatFactor);

        float bodyAlpha = innerEdge * outerFade * swirl * doppler * einsteinMask * mix(0.86, 0.62, uIsEinsteinRing);
        float alpha = (bodyAlpha + photonRing * 0.62 * einsteinMask) * uIntensity;

        gl_FragColor = vec4(col * (1.05 + photonRing * 0.4), clamp(alpha, 0.0, 0.96));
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
        float razorRing = pow(1.0 - ndv, 4.8);
        float softLens = pow(1.0 - ndv, 2.2) * 0.32;
        vec3 col = mix(uColor, vec3(1.0, 0.96, 0.90), clamp(razorRing * 0.55 + 0.15, 0.0, 1.0));
        float alpha = (razorRing * 0.98 + softLens) * uIntensity;
        gl_FragColor = vec4(col * 1.42, clamp(alpha, 0.0, 0.95));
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
        float clouds = fbm2(cloudCoord);
        float cloudMask = smoothstep(0.18, 0.62, clouds);

        vec3 deepOcean = mix(vec3(0.03, 0.12, 0.26), uColor * 0.34, 0.32);
        vec3 coastalOcean = mix(vec3(0.07, 0.28, 0.44), uColor * 0.56, 0.42);
        vec3 ocean = mix(deepOcean, coastalOcean, smoothstep(-0.42, -0.02, h));

        vec3 lowland = mix(vec3(0.16, 0.32, 0.28), uColor * 0.85, 0.55);
        vec3 highland = mix(vec3(0.42, 0.46, 0.50), uColor + vec3(0.25), 0.48);
        vec3 land = mix(lowland, highland, smoothstep(0.12, 0.52, h));

        float polarIce = smoothstep(0.76, 0.92, abs(vLocalPos.y) + elevation * 0.16);
        vec3 surface = mix(ocean, land, landMask);
        surface = mix(surface, vec3(0.90, 0.95, 1.0), polarIce * 0.72);
        surface = mix(surface, vec3(0.97, 0.98, 1.0), cloudMask * 0.54);

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(-vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndl = dot(N, L);

        float dayFactor = smoothstep(-0.18, 0.68, ndl);
        float twilight = exp(-pow((ndl - 0.02) * 5.2, 2.0));
        vec3 ambient = vec3(0.05, 0.07, 0.11);

        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 42.0) * (1.0 - landMask) * (1.0 - cloudMask) * dayFactor;

        vec3 viewN = normalize((viewMatrix * vec4(N, 0.0)).xyz);
        float fresnel = pow(1.0 - max(dot(viewN, normalize(vViewDir)), 0.0), 2.75);
        vec3 atmoColor = mix(uColor, vec3(0.72, 0.92, 1.0), 0.52);

        vec3 color = surface * (ambient + vec3(1.08, 1.02, 0.94) * dayFactor);
        color += vec3(1.0, 0.92, 0.78) * spec * 0.65;
        color += mix(vec3(1.0, 0.48, 0.22), uColor, 0.35) * twilight * 0.24;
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
        gl_FragColor = vec4(col * 1.32, clamp(alpha, 0.0, 0.9));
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
        float alpha = edgeMask * cassiniGap * (0.35 + 0.45 * bands + 0.20 * fineBands) * shimmer * 0.66 * uIntensity;
        gl_FragColor = vec4(col * 1.15, clamp(alpha, 0.0, 0.88));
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
        vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), 0.62);
        float alpha = ring * envelope * 1.15;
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
    vertexShader: /* glsl */ `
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
        float dist = max(1.4, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (230.0 / dist), 1.6, 62.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vFlash;
      varying float vAlpha;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d > 0.5) discard;

        float core = exp(-d * d * 26.0);
        float halo = exp(-d * d * 7.2) * 0.58;
        float crossFlare =
          (exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 5.0) +
           exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 5.0)) *
          vFlash *
          0.75;

        float intensity = (core + halo + crossFlare) * vAlpha;
        vec3 col = mix(vColor, vec3(1.48, 1.38, 1.16), clamp(core * 0.6 + vFlash * 0.5, 0.0, 1.0));
        gl_FragColor = vec4(col * (1.0 + vFlash * 0.78), clamp(intensity, 0.0, 1.0));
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
        gl_PointSize = clamp(aSize * uPixelRatio * (165.0 / dist), 1.2, 22.0);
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
        float soft = exp(-d * d * 15.0);
        vec3 col = mix(vec3(1.0, 0.68, 0.28), uColor, 0.38);
        gl_FragColor = vec4(col * 1.18, soft * vAlpha);
      }
    `,
  });
}
