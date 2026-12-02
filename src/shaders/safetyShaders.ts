import * as THREE from 'three';

export interface EnergyCoreUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uBaseColor: THREE.IUniform<THREE.Color>;
  uPulseStrength: THREE.IUniform<number>;
}

export function createEnergyCoreMaterial(initialColorHex: number): THREE.ShaderMaterial {
  const uniforms: EnergyCoreUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(initialColorHex) },
    uBaseColor: { value: new THREE.Color(0x111924) },
    uPulseStrength: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulseStrength;

      varying vec3 vNormal;
      varying vec3 vViewPosition;
      varying vec3 vLocalPos;
      varying float vRidge;

      float gyroid(vec3 p) {
        return dot(sin(p), cos(p.yzx));
      }

      void main() {
        float g1 = gyroid(position * 3.6 + vec3(uTime * 0.75, -uTime * 0.55, uTime * 0.45));
        float g2 = gyroid(position * 7.2 - vec3(uTime * 1.1, uTime * 0.85, -uTime * 0.65)) * 0.45;
        float displacement = (g1 + g2) * 0.036 * uPulseStrength;

        vec3 displaced = position + normal * displacement;
        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewPosition = -mvPosition.xyz;
        vLocalPos = displaced;
        vRidge = clamp(abs(g1) * 0.65 + (g2 + 0.45) * 0.55, 0.0, 1.0);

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
      varying vec3 vLocalPos;
      varying float vRidge;

      void main() {
        vec3 normal = normalize(vNormal);
        vec3 viewDir = normalize(vViewPosition);

        float ndv = max(dot(normal, viewDir), 0.0);
        float fresnel = pow(1.0 - ndv, 2.35);
        float veins = smoothstep(0.56, 0.96, vRidge);
        float pulse = 0.82 + 0.18 * sin(uTime * 2.2 + vLocalPos.y * 4.5);

        vec3 hotCore = mix(uColor, vec3(1.0, 0.96, 0.86), 0.55);

        // Тёмная скульптурная основа + HDR-прожилки (> 1.0) для чистого UnrealBloom
        vec3 color = mix(uBaseColor, uColor * 0.95, clamp(vRidge * 0.55 + fresnel * 0.7, 0.0, 1.0));
        color += hotCore * veins * 1.45 * pulse * uPulseStrength;
        color += hotCore * fresnel * 1.65 * pulse;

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

export function createWaterMirrorMaterial(
  accentHex: number,
  skyHex = 0x4d6988,
  deepHex = 0x0d1520,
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

        // Многослойная спокойная рябь (концентрическая от ядра + перекрёстные волны)
        float radialWave = sin(dist * 3.4 - uTime * 1.35) * exp(-dist * 0.13);
        float wA = sin(p.x * 2.1 + p.y * 1.6 + uTime * 0.85);
        float wB = cos(p.x * 1.5 - p.y * 2.4 - uTime * 1.05);
        float wC = sin((p.x - p.y) * 3.7 + uTime * 1.45) * 0.35;
        float wave = (radialWave * 0.55 + (wA + wB + wC) * 0.2) * uRippleStrength;

        vec3 normal = normalize(vec3(
          (cos(p.x * 2.1 + uTime * 0.85) + radialWave * 1.15) * 0.075 * uRippleStrength,
          1.0,
          (sin(p.y * 2.4 - uTime * 1.05) + radialWave * 1.15) * 0.075 * uRippleStrength
        ));

        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.1);

        // HDR-дорожка отражения от центрального ядра
        vec3 coreLightDir = normalize(vec3(0.0, 2.3, 0.0) - vWorldPos);
        vec3 halfVec = normalize(coreLightDir + viewDir);
        float coreSpec = pow(max(dot(normal, halfVec), 0.0), 54.0);
        float corePoolGlow = (1.0 - smoothstep(0.4, 8.2, dist)) * (0.44 + 0.18 * wave);

        // Тёплый контровой блик из верхних проёмов галереи
        vec3 sunDir = normalize(vec3(0.42, 0.48, -0.76));
        vec3 sunHalf = normalize(sunDir + viewDir);
        float sunGlint = pow(max(dot(normal, sunHalf), 0.0), 86.0) * 1.35;

        // Тонкие каустические кольца на воде
        float ringShimmer = pow(0.5 + 0.5 * sin(dist * 6.0 - uTime * 1.6), 8.0)
          * (1.0 - smoothstep(1.5, 9.0, dist)) * 0.18 * uRippleStrength;

        vec3 color = mix(uDeepColor, uSkyColor, clamp(fresnel * 0.95 + 0.16, 0.0, 1.0));
        color += uAccentColor * (corePoolGlow + coreSpec * 1.35 + ringShimmer);
        color += vec3(1.0, 0.92, 0.78) * sunGlint;

        float fogFactor = smoothstep(8.5, 23.0, dist);
        color = mix(color, vec3(0.086, 0.118, 0.162), fogFactor);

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

export function createLightShaftMaterial(colorHex: number, opacity = 0.15): THREE.ShaderMaterial {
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
        float alpha = pow(horiz, 2.0) * vert * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

export interface PortalUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
}

export function createPortalFieldMaterial(colorHex: number): THREE.ShaderMaterial {
  const uniforms: PortalUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 0.38 },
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
        vec2 centered = vUv - vec2(0.5, 0.0);
        float radius = length(centered * vec2(2.0, 1.0));
        float archMask = 1.0 - smoothstep(0.66, 0.98, radius);
        float edgeGlow = smoothstep(0.55, 0.85, radius) * archMask;

        float shimmer = 0.72 + 0.28 * sin(vUv.y * 18.0 - uTime * 2.3 + sin(vUv.x * 8.0) * 0.7);
        float verticalFade = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.78, 1.0, vUv.y));
        float alpha = (archMask * 0.75 + edgeGlow * 0.85) * verticalFade * shimmer * uIntensity;

        vec3 hdrColor = uColor * (1.15 + edgeGlow * 0.75);
        gl_FragColor = vec4(hdrColor, clamp(alpha, 0.0, 0.78));
      }
    `,
  });
}

/**
 * Кинематографический финальный грейд: деликатная виньетка, тёплый контраст и тонкое кинозерно.
 */
export const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignetteStrength: { value: 0.34 },
    uGrainStrength: { value: 0.018 },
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

      // Мягкая художественная виньетка к краям кадра
      vec2 centered = vUv - 0.5;
      float dist = dot(centered, centered);
      float vignette = 1.0 - dist * uVignetteStrength * 2.1;
      color *= clamp(vignette, 0.62, 1.0);

      // Лёгкое «живое» зерно против цветового бандинга на градиентах
      float grain = (randomGrain(vUv * 420.0 + fract(uTime * 17.0)) - 0.5) * uGrainStrength;
      color += vec3(grain);

      gl_FragColor = vec4(max(color, 0.0), texel.a);
    }
  `,
};
