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
      p = p * 2.06 + vec3(13.7, -9.2, 5.4);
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

/**
 * Живая звезда-Солнце: кипящая Domain-Warped плазма, солнечная грануляция и отклик на сгорание частиц.
 */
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

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vUnitPos;
      varying float vDisplacement;

      void main() {
        vec3 unitPos = normalize(position);
        float t = uTime * 0.28 * uMotion;
        float n = fbm3(unitPos * 2.5 + vec3(t, -t * 0.72, t * 0.55));
        float disp = n * 0.062 * uMotion;

        vec3 displaced = position + normal * disp;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vUnitPos = unitPos;
        vDisplacement = n;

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
        float t = uTime * 0.34 * uMotion;

        vec3 q = vec3(
          fbm3(vUnitPos * 2.6 + vec3(t, 0.0, -t * 0.6)),
          fbm3(vUnitPos * 2.6 + vec3(-t * 0.5, t * 0.85, 2.4)),
          fbm3(vUnitPos * 2.6 + vec3(1.7, -t * 0.45, t * 0.9))
        );
        float plasma = fbm3(vUnitPos * 3.4 + q * 1.55 - vec3(t * 0.45));
        float fineCells = snoise(vUnitPos * 14.0 + q * 2.0 + t * 0.9) * 0.14;
        float heat = clamp(plasma * 0.54 + 0.52 + fineCells + vDisplacement * 0.28, 0.0, 1.0);

        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float limb = pow(1.0 - ndv, 2.1);

        // Реалистичный спектр солнечной фотосферы: тёмные пятна -> оранжевая плазма -> золото -> белое ядро
        vec3 sunspot = vec3(0.22, 0.045, 0.01);
        vec3 chromosphere = mix(vec3(0.95, 0.34, 0.06), uAccentColor, 0.48);
        vec3 photosphere = mix(vec3(1.0, 0.82, 0.42), uAccentColor + vec3(0.35), 0.32);
        vec3 whiteCore = vec3(1.38, 1.26, 1.02);

        vec3 color = mix(sunspot, chromosphere, smoothstep(0.14, 0.48, heat));
        color = mix(color, photosphere, smoothstep(0.46, 0.78, heat));
        color = mix(color, whiteCore, smoothstep(0.75, 0.96, heat));

        // Солнечная корона по краю и краткий импульс при сгорании залетающих частиц
        color += mix(photosphere, uAccentColor * 1.45, 0.5) * limb * (1.05 + uImpactFlash * 0.45);
        color += vec3(0.22, 0.18, 0.12) * uImpactFlash;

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
}

/**
 * Солнечные протуберанцы (магнитные дуги кипящей плазмы, вырывающиеся из звезды и возвращающиеся обратно).
 */
export function createSolarFlareMaterial(colorHex: number, phase: number): THREE.ShaderMaterial {
  const uniforms: SolarFlareUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uPhase: { value: phase },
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

      void main() {
        vUv = uv;
        float archMid = sin(uv.x * 3.14159);
        float sway = sin(uTime * 1.8 + uPhase + uv.x * 6.0) * 0.045 * archMid;
        vec3 pos = position + normal * sway;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uPhase;
      varying vec2 vUv;

      void main() {
        // Цикл вспышки: протуберанец то разгорается, то стихает органично
        float eruption = 0.45 + 0.55 * sin(uTime * 0.72 + uPhase);
        float flow = sin(vUv.x * 16.0 - uTime * 3.6 + uPhase) * 0.5 + 0.5;
        float endsFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        float coreTube = sin(vUv.y * 3.14159);

        vec3 hot = mix(uColor, vec3(1.0, 0.94, 0.78), 0.55 * flow);
        float alpha = endsFade * pow(coreTube, 1.3) * (0.35 + 0.65 * flow) * eruption;

        gl_FragColor = vec4(hot * 1.45, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}

export interface StarCoronaUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
}

/**
 * Расходящийся солнечный жар (тепловая корона и волны солнечного ветра).
 */
export function createStarCoronaMaterial(accentHex: number): THREE.ShaderMaterial {
  const uniforms: StarCoronaUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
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
      uniform float uTime;
      uniform vec3 uAccentColor;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        float edge = max(0.0, dot(-normalize(vNormal), normalize(vViewDir)));
        float halo = pow(edge, 2.35);

        float angle = atan(vLocalPos.y, vLocalPos.x);
        float raysA = sin(angle * 11.0 + uTime * 0.9) * 0.5 + 0.5;
        float raysB = cos(angle * 7.0 - uTime * 0.65 + vLocalPos.z * 4.0) * 0.5 + 0.5;
        float heatWave = 0.78 + 0.22 * sin(edge * 14.0 - uTime * 3.1);

        vec3 warmHeat = mix(vec3(1.0, 0.58, 0.18), uAccentColor, 0.45);
        float alpha = halo * (0.68 + 0.32 * raysA * raysB) * heatWave * 0.85;

        gl_FragColor = vec4(warmHeat * 1.25, clamp(alpha, 0.0, 0.85));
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
        vec3 baseSpace = vec3(0.022, 0.034, 0.056);
        vec3 midSpace = vec3(0.048, 0.072, 0.118);

        float band = exp(-abs(vDir.y + vDir.x * 0.24) * 3.2);
        float cloudA = fbm3(vDir * 2.5 + vec3(uTime * 0.014, 0.0, -uTime * 0.01)) * 0.5 + 0.5;
        float cloudB = fbm3(vDir * 5.0 - vec3(0.0, uTime * 0.011, 0.0)) * 0.5 + 0.5;

        vec3 nebulaCool = vec3(0.09, 0.18, 0.34);
        vec3 nebulaWarm = mix(vec3(0.42, 0.24, 0.11), uAccentColor * 0.55, 0.48);

        vec3 color = mix(baseSpace, midSpace, band * 0.72);
        color += nebulaCool * smoothstep(0.36, 0.84, cloudA) * band * 0.42;
        color += nebulaWarm * smoothstep(0.5, 0.92, cloudB * cloudA) * band * 0.28;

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
}

/**
 * Аккреционный диск Чёрной дыры в духе Гаргантюа: спиральное втягивание плазмы,
 * релятивистское усиление яркости с одной стороны и горячая фотонная кромка.
 */
export function createBlackHoleDiskMaterial(colorHex: number): THREE.ShaderMaterial {
  const uniforms: AccretionDiskUniforms = {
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

        if (r < 0.28 || r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float spiralA = sin(angle * 4.0 - r * 18.0 + uTime * 2.6) * 0.5 + 0.5;
        float spiralB = cos(angle * 7.0 - r * 26.0 + uTime * 3.4) * 0.5 + 0.5;
        float swirl = mix(0.38, 1.0, spiralA * 0.62 + spiralB * 0.38);

        // Релятивистское доплеровское усиление с одной стороны диска
        float doppler = 0.78 + 0.34 * sin(angle + 0.9);

        float photonRing = exp(-pow((r - 0.32) * 19.0, 2.0)) * 1.9;
        float innerEdge = smoothstep(0.28, 0.33, r);
        float outerFade = pow(1.0 - smoothstep(0.35, 1.0, r), 1.65);

        vec3 hotCore = mix(uColor, vec3(1.0, 0.97, 0.92), 0.66);
        vec3 col = mix(uColor, hotCore, clamp(photonRing * 0.62 + (1.0 - r) * 0.52, 0.0, 1.0));

        float alpha = (innerEdge * outerFade * swirl * doppler * 0.95 + photonRing * 0.78) * uIntensity;
        gl_FragColor = vec4(col * (1.15 + photonRing * 0.5), clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

export interface PhotonRingUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
}

/**
 * Кольцо гравитационного линзирования вокруг горизонта событий Чёрной дыры.
 */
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
        float rim = pow(1.0 - ndv, 3.2);
        vec3 col = mix(uColor, vec3(1.0, 0.97, 0.9), 0.5);
        gl_FragColor = vec4(col * 1.6, rim * 0.98 * uIntensity);
      }
    `,
  });
}

export interface PlanetUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
}

/**
 * Живая освоенная Планета (в неё превращается Чёрная дыра после успешной сдачи теста направления!).
 * Освещается напрямую от центрального Солнца (0,0,0), имеет континенты, облака и голубовато-золотую атмосферу.
 */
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
        float terrain = fbm3(vLocalPos * 3.8);
        float clouds = fbm3(vLocalPos * 5.2 + vec3(uTime * 0.08, 0.0, -uTime * 0.05));

        vec3 ocean = mix(vec3(0.06, 0.16, 0.28), uColor * 0.45, 0.38);
        vec3 land = mix(vec3(0.24, 0.34, 0.42), uColor, 0.68);
        vec3 surface = mix(ocean, land, smoothstep(-0.08, 0.22, terrain));
        surface = mix(surface, vec3(0.95, 0.97, 1.0), smoothstep(0.26, 0.65, clouds) * 0.42);

        // Свет падает от центрального Солнца (0, 0, 0)
        vec3 sunDir = normalize(-vWorldPos);
        float ndl = max(dot(normalize(vWorldNormal), sunDir), 0.0);
        float dayLight = 0.22 + 0.95 * smoothstep(-0.15, 0.85, ndl);

        // Светящийся атмосферный лимб
        vec3 viewN = normalize((viewMatrix * vec4(vWorldNormal, 0.0)).xyz);
        float fresnel = pow(1.0 - max(dot(viewN, normalize(vViewDir)), 0.0), 2.8);

        vec3 color = surface * dayLight;
        color += mix(uColor, vec3(0.85, 0.96, 1.0), 0.45) * fresnel * 1.15;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}
