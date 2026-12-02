import * as THREE from 'three';

export interface SkyDomeUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uZenithColor: THREE.IUniform<THREE.Color>;
  uMidColor: THREE.IUniform<THREE.Color>;
  uHorizonColor: THREE.IUniform<THREE.Color>;
  uAccentColor: THREE.IUniform<THREE.Color>;
}

/**
 * Атмосферный архитектурный небесный купол с тёплым горизонтом и глубоким зенитом.
 */
export function createSkyDomeMaterial(accentHex: number): THREE.ShaderMaterial {
  const uniforms: SkyDomeUniforms = {
    uZenithColor: { value: new THREE.Color(0x0b111b) },
    uMidColor: { value: new THREE.Color(0x182435) },
    uHorizonColor: { value: new THREE.Color(0x36343a) },
    uAccentColor: { value: new THREE.Color(accentHex) },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uAccentColor;
      varying vec3 vWorldDir;

      void main() {
        float h = clamp(vWorldDir.y, -0.2, 1.0);
        float upperMix = smoothstep(0.05, 0.72, h);
        float horizonBand = exp(-abs(h - 0.04) * 5.2);

        vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(-0.05, 0.22, h));
        sky = mix(sky, uZenithColor, upperMix);

        // Мягкий тёплый отсвет со стороны архитектурных арок
        float sunGlow = pow(max(dot(normalize(vWorldDir), normalize(vec3(0.32, 0.16, -0.92))), 0.0), 5.0);
        sky += mix(vec3(0.95, 0.78, 0.56), uAccentColor, 0.45) * (horizonBand * 0.22 + sunGlow * 0.26);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

export interface EnergyCoreUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uBaseColor: THREE.IUniform<THREE.Color>;
  uPulseStrength: THREE.IUniform<number>;
}

/**
 * Скульптурное обсидианово-золотое ядро: тёмный фактурный объём + тонкие HDR-прожилки без засвета.
 */
export function createEnergyCoreMaterial(initialColorHex: number): THREE.ShaderMaterial {
  const uniforms: EnergyCoreUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(initialColorHex) },
    uBaseColor: { value: new THREE.Color(0x0c1118) },
    uPulseStrength: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulseStrength;

      varying vec3 vNormal;
      varying vec3 vViewPosition;
      varying float vGyroid;

      float gyroid(vec3 p) {
        return dot(sin(p), cos(p.yzx));
      }

      void main() {
        float g1 = gyroid(position * 4.2 + vec3(uTime * 0.55, -uTime * 0.4, uTime * 0.35));
        float g2 = gyroid(position * 8.4 - vec3(uTime * 0.8, uTime * 0.6, -uTime * 0.5)) * 0.38;
        float displacement = (g1 + g2) * 0.028 * uPulseStrength;

        vec3 displaced = position + normal * displacement;
        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewPosition = -mvPosition.xyz;
        vGyroid = g1 + g2;

        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uBaseColor;
      uniform float uPulseStrength;

      varying vec3 vNormal;
      varying vec3 vViewPosition;
      varying float vGyroid;

      void main() {
        vec3 normal = normalize(vNormal);
        vec3 viewDir = normalize(vViewPosition);

        float ndv = max(dot(normal, viewDir), 0.0);
        float fresnel = pow(1.0 - ndv, 3.0);

        // Тонкие «золотые вены» (кинцуги-эффект) на тёмном обсидиане
        float vein = 1.0 - smoothstep(0.0, 0.14, abs(vGyroid));
        float pulse = 0.85 + 0.15 * sin(uTime * 1.8);

        // Мягкое студийное освещение скульптуры
        float keyDiffuse = max(dot(normal, normalize(vec3(0.6, 0.7, 0.4))), 0.0);
        vec3 body = uBaseColor + vec3(0.08, 0.1, 0.14) * keyDiffuse;

        vec3 warmGold = mix(uColor, vec3(1.0, 0.92, 0.74), 0.38);
        vec3 color = body;
        color += warmGold * vein * 1.18 * pulse * uPulseStrength;
        color += uColor * fresnel * 0.92;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export interface WaterMirrorUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uSkyColor: THREE.IUniform<THREE.Color>;
  uDeepColor: THREE.IUniform<THREE.Color>;
  uRippleStrength: THREE.IUniform<number>;
}

/**
 * Спокойная архитектурная водная гладь с деликатной рябью и мягкими отражениями.
 */
export function createWaterMirrorMaterial(
  accentHex: number,
  skyHex = 0x3b506a,
  deepHex = 0x0b121b,
): THREE.ShaderMaterial {
  const uniforms: WaterMirrorUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uSkyColor: { value: new THREE.Color(skyHex) },
    uDeepColor: { value: new THREE.Color(deepHex) },
    uRippleStrength: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vViewPos;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPos = viewMatrix * worldPos;
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uAccentColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      uniform float uRippleStrength;

      varying vec3 vWorldPos;
      varying vec3 vViewPos;

      void main() {
        vec2 p = vWorldPos.xz;
        float dist = length(p);

        float radialWave = sin(dist * 2.8 - uTime * 1.15) * exp(-dist * 0.14);
        float wA = sin(p.x * 1.9 + p.y * 1.4 + uTime * 0.7);
        float wB = cos(p.x * 1.3 - p.y * 2.1 - uTime * 0.85);
        float wave = (radialWave * 0.5 + (wA + wB) * 0.25) * uRippleStrength;

        vec3 normal = normalize(vec3(
          (cos(p.x * 1.9 + uTime * 0.7) + radialWave) * 0.055 * uRippleStrength,
          1.0,
          (sin(p.y * 2.1 - uTime * 0.85) + radialWave) * 0.055 * uRippleStrength
        ));

        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.4);

        // Деликатная световая дорожка (без слепящего пятна)
        vec3 coreLightDir = normalize(vec3(0.0, 2.3, 0.0) - vWorldPos);
        vec3 halfVec = normalize(coreLightDir + viewDir);
        float coreSpec = pow(max(dot(normal, halfVec), 0.0), 72.0) * 0.65;
        float corePoolGlow = (1.0 - smoothstep(1.6, 8.0, dist)) * (0.18 + 0.07 * wave);

        vec3 sunDir = normalize(vec3(0.35, 0.38, -0.85));
        vec3 sunHalf = normalize(sunDir + viewDir);
        float sunGlint = pow(max(dot(normal, sunHalf), 0.0), 96.0) * 0.75;

        vec3 color = mix(uDeepColor, uSkyColor, clamp(fresnel * 0.92 + 0.12, 0.0, 1.0));
        color += uAccentColor * (corePoolGlow + coreSpec);
        color += vec3(0.96, 0.86, 0.72) * sunGlint;

        float fogFactor = smoothstep(9.5, 24.0, dist);
        color = mix(color, vec3(0.11, 0.14, 0.18), fogFactor);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export interface LightShaftUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uColor: THREE.IUniform<THREE.Color>;
  uOpacity: THREE.IUniform<number>;
}

export function createLightShaftMaterial(colorHex: number, opacity = 0.09): THREE.ShaderMaterial {
  const uniforms: LightShaftUniforms = {
    uColor: { value: new THREE.Color(colorHex) },
    uOpacity: { value: opacity },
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
      uniform float uOpacity;
      varying vec2 vUv;

      void main() {
        float horiz = sin(vUv.x * 3.14159);
        float vert = smoothstep(0.0, 0.42, vUv.y) * (1.0 - smoothstep(0.62, 1.0, vUv.y));
        float alpha = pow(horiz, 2.2) * vert * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

export const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignetteStrength: { value: 0.3 },
    uGrainStrength: { value: 0.015 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignetteStrength;
    uniform float uGrainStrength;

    varying vec2 vUv;

    float randomGrain(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 color = texel.rgb;

      vec2 centered = vUv - 0.5;
      float dist = dot(centered, centered);
      float vignette = 1.0 - dist * uVignetteStrength * 2.0;
      color *= clamp(vignette, 0.68, 1.0);

      float grain = (randomGrain(vUv * 420.0 + fract(uTime * 17.0)) - 0.5) * uGrainStrength;
      color += vec3(grain);

      gl_FragColor = vec4(max(color, 0.0), texel.a);
    }
  `,
};
