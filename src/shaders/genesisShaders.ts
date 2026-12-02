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
}

/**
 * Живая рождающаяся звезда: 3D Domain-Warped FBM плазма, солнечная грануляция и мягкое HDR-свечение.
 */
export function createGenesisStarMaterial(accentHex: number): THREE.ShaderMaterial {
  const uniforms: GenesisStarUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uMotion: { value: 1.0 },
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
        float t = uTime * 0.24 * uMotion;
        float n = fbm3(unitPos * 2.3 + vec3(t, -t * 0.7, t * 0.5));
        float disp = n * 0.055 * uMotion;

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

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vUnitPos;
      varying float vDisplacement;

      void main() {
        float t = uTime * 0.28 * uMotion;

        // Domain warping: плазма перетекает и закручивается сама в себя
        vec3 q = vec3(
          fbm3(vUnitPos * 2.4 + vec3(t, 0.0, -t * 0.6)),
          fbm3(vUnitPos * 2.4 + vec3(-t * 0.5, t * 0.8, 2.4)),
          fbm3(vUnitPos * 2.4 + vec3(1.7, -t * 0.4, t * 0.9))
        );
        float plasma = fbm3(vUnitPos * 3.1 + q * 1.45 - vec3(t * 0.4));
        float heat = clamp(plasma * 0.55 + 0.52 + vDisplacement * 0.25, 0.0, 1.0);

        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float limb = pow(1.0 - ndv, 2.2);

        // Многоступенчатая палитра рождения звезды (от глубокого жара к золотой фотосфере и белому ядру)
        vec3 deepEmber = mix(vec3(0.24, 0.07, 0.03), uAccentColor * 0.35, 0.35);
        vec3 midPlasma = mix(vec3(0.92, 0.44, 0.12), uAccentColor, 0.58);
        vec3 hotGold = mix(vec3(1.0, 0.88, 0.64), uAccentColor + vec3(0.45), 0.35);
        vec3 coreWhite = vec3(1.28, 1.18, 0.98);

        vec3 color = mix(deepEmber, midPlasma, smoothstep(0.18, 0.55, heat));
        color = mix(color, hotGold, smoothstep(0.52, 0.82, heat));
        color = mix(color, coreWhite, smoothstep(0.78, 0.98, heat));

        // Мягкое корональное свечение по краю диска звезды
        color += mix(hotGold, uAccentColor * 1.35, 0.55) * limb * 0.95;

        gl_FragColor = vec4(color, 1.0);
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
 * Объёмная звёздная корона вокруг рождающейся звезды.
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
        float intensity = pow(max(0.0, dot(-normalize(vNormal), normalize(vViewDir))), 2.6);
        float rays = 0.84 + 0.16 * sin(atan(vLocalPos.y, vLocalPos.x) * 9.0 + uTime * 0.7);
        vec3 col = mix(vec3(1.0, 0.78, 0.42), uAccentColor, 0.52);
        gl_FragColor = vec4(col * 1.15, intensity * rays * 0.78);
      }
    `,
  });
}

export interface DeepSpaceUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
}

/**
 * Глубокий космический купол с мягкой туманностью рождения звезды.
 */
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
        vec3 baseSpace = vec3(0.028, 0.042, 0.068);
        vec3 midSpace = vec3(0.055, 0.082, 0.13);

        float band = exp(-abs(vDir.y + vDir.x * 0.22) * 3.4);
        float cloudA = fbm3(vDir * 2.6 + vec3(uTime * 0.015, 0.0, -uTime * 0.01)) * 0.5 + 0.5;
        float cloudB = fbm3(vDir * 5.2 - vec3(0.0, uTime * 0.012, 0.0)) * 0.5 + 0.5;

        vec3 nebulaCool = vec3(0.11, 0.2, 0.36);
        vec3 nebulaWarm = mix(vec3(0.45, 0.28, 0.14), uAccentColor * 0.65, 0.5);

        vec3 color = mix(baseSpace, midSpace, band * 0.7);
        color += nebulaCool * smoothstep(0.35, 0.85, cloudA) * band * 0.42;
        color += nebulaWarm * smoothstep(0.48, 0.92, cloudB * cloudA) * band * 0.32;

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
 * Шейдерный аккреционный диск гравитационного портала (Чёрной дыры направления):
 * спиральные потоки плазмы, яркая фотонная кромка у горизонта событий и мягкое растворение снаружи.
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

        // Внутренний радиус (горизонт событий ~0.34) и внешний край (~1.0)
        if (r < 0.31 || r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float spiralA = sin(angle * 3.0 - r * 14.0 + uTime * 2.1) * 0.5 + 0.5;
        float spiralB = cos(angle * 5.0 - r * 22.0 + uTime * 2.8) * 0.5 + 0.5;
        float filaments = mix(0.45, 1.0, spiralA * 0.65 + spiralB * 0.35);

        // Яркое фотонное кольцо прямо на границе чёрной дыры
        float photonRing = exp(-pow((r - 0.35) * 18.0, 2.0)) * 1.65;
        float innerEdge = smoothstep(0.31, 0.36, r);
        float outerFade = pow(1.0 - smoothstep(0.38, 1.0, r), 1.85);

        vec3 hotEdge = mix(uColor, vec3(1.0, 0.96, 0.9), 0.62);
        vec3 col = mix(uColor, hotEdge, clamp(photonRing * 0.6 + (1.0 - r) * 0.5, 0.0, 1.0));

        float alpha = (innerEdge * outerFade * filaments * 0.92 + photonRing * 0.72) * uIntensity;
        gl_FragColor = vec4(col * (1.05 + photonRing * 0.45), clamp(alpha, 0.0, 1.0));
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
 * Фотонное кольцо гравитационного линзирования вокруг горизонта событий (всегда обводит Чёрную дыру).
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
        float rim = pow(1.0 - ndv, 3.6);
        vec3 col = mix(uColor, vec3(1.0, 0.97, 0.9), 0.45);
        gl_FragColor = vec4(col * 1.45, rim * 0.95 * uIntensity);
      }
    `,
  });
}
