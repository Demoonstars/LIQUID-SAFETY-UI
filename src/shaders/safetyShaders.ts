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
    uBaseColor: { value: new THREE.Color(0x161d26) },
    uPulseStrength: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulseStrength;

      varying vec3 vNormal;
      varying vec3 vViewPosition;
      varying float vWave;

      void main() {
        float waveA = sin(position.x * 4.5 + uTime * 1.8) * cos(position.y * 4.5 - uTime * 1.4);
        float waveB = sin(position.z * 5.2 + uTime * 2.2) * 0.5;
        float displacement = (waveA + waveB) * 0.048 * uPulseStrength;

        vec3 displaced = position + normal * displacement;
        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewPosition = -mvPosition.xyz;
        vWave = waveA * 0.5 + 0.5;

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
      varying float vWave;

      void main() {
        vec3 normal = normalize(vNormal);
        vec3 viewDir = normalize(vViewPosition);

        float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.4);
        float pulse = 0.72 + 0.28 * sin(uTime * 2.1 + vWave * 3.14159);
        float band = smoothstep(0.35, 0.92, vWave) * 0.45 * uPulseStrength;

        vec3 color = mix(uBaseColor, uColor, clamp(fresnel * 1.25 + band, 0.0, 1.0));
        color += uColor * fresnel * 0.65 * pulse;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export interface FloorUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
  uBaseColor: THREE.IUniform<THREE.Color>;
  uGridScale: THREE.IUniform<number>;
  uRippleStrength: THREE.IUniform<number>;
}

export function createArchitecturalFloorMaterial(
  accentHex: number,
  baseHex: number,
  gridScale = 1.4,
): THREE.ShaderMaterial {
  const uniforms: FloorUniforms = {
    uTime: { value: 0 },
    uAccentColor: { value: new THREE.Color(accentHex) },
    uBaseColor: { value: new THREE.Color(baseHex) },
    uGridScale: { value: gridScale },
    uRippleStrength: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    transparent: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uAccentColor;
      uniform vec3 uBaseColor;
      uniform float uGridScale;
      uniform float uRippleStrength;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        float dist = length(vWorldPos.xz);
        float radialFade = 1.0 - smoothstep(4.5, 16.5, dist);

        // Тонкая архитектурная сетка
        vec2 coord = vWorldPos.xz * uGridScale;
        vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(0.001));
        float line = 1.0 - min(min(grid.x, grid.y), 1.0);

        // Мягкое отражение-волна от центрального ядра
        float ripple = sin(dist * 1.8 - uTime * 1.25) * 0.5 + 0.5;
        float sheen = pow(ripple, 4.0) * (1.0 - smoothstep(1.2, 9.5, dist)) * 0.22 * uRippleStrength;

        // Мягкое свечение у центра
        float coreGlow = (1.0 - smoothstep(0.0, 5.2, dist)) * 0.28;

        vec3 color = uBaseColor;
        color += uAccentColor * (line * 0.14 * radialFade + sheen + coreGlow);

        // Плавное слияние с фоном зала
        vec3 horizon = vec3(0.058, 0.074, 0.094);
        color = mix(horizon, color, radialFade);

        gl_FragColor = vec4(color, 1.0);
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
    uIntensity: { value: 0.35 },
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
        float archMask = 1.0 - smoothstep(0.68, 0.98, radius);

        float scan = 0.65 + 0.35 * sin(vUv.y * 18.0 - uTime * 2.2);
        float verticalFade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
        float alpha = archMask * verticalFade * scan * uIntensity;

        gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.65));
      }
    `,
  });
}
