import * as THREE from 'three';

const FAST_NOISE_3D_GLSL = `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(hash31(i + vec3(0.0, 0.0, 0.0)), hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x),
        f.y
      ),
      mix(
        mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x),
        f.y
      ),
      f.z
    );
  }

  float fbm2(vec3 p) {
    float v = 0.62 * vnoise(p);
    v += 0.38 * vnoise(p * 2.08 + vec3(11.3, -7.1, 4.9));
    return v;
  }

  float fbm3(vec3 p) {
    float v = 0.54 * vnoise(p);
    p = p * 2.06 + vec3(11.3, -7.1, 4.9);
    v += 0.30 * vnoise(p);
    p = p * 2.04 + vec3(-5.7, 9.4, -3.2);
    v += 0.16 * vnoise(p);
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
    vertexShader: `
      ${FAST_NOISE_3D_GLSL}
      uniform float uTime;
      uniform float uMotion;
      uniform float uImpactFlash;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vUnitPos;
      varying float vBoil;

      void main() {
        vec3 unitPos = normalize(position);
        float t = uTime * 0.42 * uMotion;
        float boil = fbm2(unitPos * 5.2 + vec3(t, -t * 0.68, t * 0.54));
        float disp = ((boil - 0.5) * 0.044 + uImpactFlash * 0.008) * uMotion;

        vec3 displaced = position + normal * disp;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vUnitPos = unitPos;
        vBoil = boil;

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      ${FAST_NOISE_3D_GLSL}
      uniform float uTime;
      uniform vec3 uAccentColor;
      uniform float uMotion;
      uniform float uImpactFlash;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vUnitPos;
      varying float vBoil;

      void main() {
        float t = uTime * 0.48 * uMotion;

        vec3 flow = vec3(
          vnoise(vUnitPos * 4.4 + vec3(t, 0.0, -t * 0.6)) - 0.5,
          vnoise(vUnitPos * 4.4 + vec3(-t * 0.5, t * 0.72, 3.7)) - 0.5,
          vnoise(vUnitPos * 4.4 + vec3(2.9, -t * 0.42, t * 0.8)) - 0.5
        );

        vec3 p = vUnitPos + flow * 0.22;

        float granA = 1.0 - abs(vnoise(p * 16.0 + vec3(t * 0.85, -t * 0.55, t * 0.4)) * 2.0 - 1.0);
        float granB = 1.0 - abs(vnoise(p * 29.0 - vec3(t * 0.65, t * 0.95, -t * 0.5)) * 2.0 - 1.0);
        float granulation = pow(granA, 1.45) * 0.64 + pow(granB, 1.35) * 0.36;

        float superGranule = fbm2(p * 6.2 - vec3(t * 0.32));
        float flareField = fbm2(p * 8.4 + flow * 1.4 + vec3(0.0, t * 0.9, -t * 0.7));
        float activeFaculae = smoothstep(0.66, 0.90, flareField);
        float plasmaFilaments = pow(1.0 - abs(vnoise(p * 11.5 - flow * 1.8 - t * 0.7) * 2.0 - 1.0), 4.2);

        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float limbDarkening = mix(0.56, 1.0, pow(ndv, 0.44));
        float chromoEdge = pow(1.0 - ndv, 2.8);
        float spicules = vnoise(vUnitPos * 24.0 + vec3(0.0, uTime * 1.6 * uMotion, uTime * 1.1 * uMotion));

        float temp = clamp(
          0.34 +
          superGranule * 0.26 +
          granulation * 0.38 +
          (vBoil - 0.5) * 0.14 +
          activeFaculae * 0.32 +
          plasmaFilaments * 0.20,
          0.0,
          1.0
        );

        vec3 plasmaDeep = mix(vec3(0.76, 0.16, 0.014), uAccentColor * 0.78, 0.16);
        vec3 plasmaFire = mix(vec3(1.06, 0.44, 0.04), uAccentColor + vec3(0.14, 0.04, 0.0), 0.18);
        vec3 photosphereGold = vec3(1.26, 0.80, 0.22);
        vec3 incandWhite = vec3(1.56, 1.34, 0.90);

        vec3 color = mix(plasmaDeep, plasmaFire, smoothstep(0.16, 0.46, temp));
        color = mix(color, photosphereGold, smoothstep(0.42, 0.72, temp));
        color = mix(color, incandWhite, smoothstep(0.70, 0.96, temp));

        color *= limbDarkening;
        color += vec3(1.42, 0.96, 0.42) * activeFaculae * 0.28;
        color += vec3(1.36, 0.72, 0.18) * plasmaFilaments * 0.24;

        vec3 rimFlame = mix(vec3(1.18, 0.36, 0.05), uAccentColor * 1.2, 0.24);
        color += rimFlame * chromoEdge * (0.95 + spicules * 0.65 + uImpactFlash * 0.55);
        color += vec3(0.32, 0.20, 0.08) * uImpactFlash * (0.45 + chromoEdge);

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
    vertexShader: `
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        float arch = sin(uv.x * 3.1415926);
        float swell = 0.5 + 0.5 * sin(uTime * 0.42 + uPhase);
        float flutterA = sin(uTime * 1.65 + uPhase + uv.x * 10.0) * 0.05;
        float flutterB = cos(uTime * 2.35 - uPhase * 1.4 + uv.x * 18.0) * 0.022;
        vec3 pos = position + normal * ((flutterA + flutterB) * arch * (0.65 + 0.55 * swell));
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
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float cycle = sin(uTime * 0.42 + uPhase);
        float eruption = smoothstep(-0.24, 0.86, cycle);
        if (eruption < 0.01) discard;

        float ribbonA = sin(vUv.x * 18.0 - uTime * 3.8 + uPhase + sin(vUv.y * 6.28318) * 1.4) * 0.5 + 0.5;
        float ribbonB = cos(vUv.x * 34.0 + uTime * 2.7 - uPhase * 1.7 + vUv.y * 12.566) * 0.5 + 0.5;
        float wisps = pow(ribbonA * 0.62 + ribbonB * 0.38, 1.45);

        float endsFade = smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
        float crossFade = pow(sin(vUv.y * 3.1415926), 2.2);
        float viewSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.68);

        vec3 outerPlasma = mix(vec3(1.08, 0.28, 0.03), uColor * 0.92, 0.22);
        vec3 innerFlame = vec3(1.52, 1.02, 0.40);
        vec3 col = mix(outerPlasma, innerFlame, smoothstep(0.35, 0.92, wisps * crossFade));

        float alpha = endsFade * crossFade * viewSoft * (0.20 + 0.80 * wisps) * eruption * 0.84 * uIntensity;
        gl_FragColor = vec4(col * 1.18, clamp(alpha, 0.0, 0.88));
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
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r >= 1.0) discard;

        float angle = atan(p.y, p.x);

        float waveA = sin(angle * 5.0 + uTime * 0.28 + r * 4.2) * 0.5 + 0.5;
        float waveB = cos(angle * 11.0 - uTime * 0.22 - r * 5.8 + waveA * 1.5) * 0.5 + 0.5;
        float waveC = sin(angle * 17.0 + uTime * 0.36 - r * 8.0) * 0.5 + 0.5;
        float streamers = pow(waveA * 0.46 + waveB * 0.34 + waveC * 0.20, 1.45);

        float plume = pow(max(0.0, sin(angle * 3.0 + uTime * 0.16 + waveB * 1.8)), 3.0) * 0.48;
        plume += pow(max(0.0, cos(angle * 7.0 - uTime * 0.24 - waveA * 1.6)), 4.0) * 0.34;

        float chromo = exp(-pow(max(0.0, r - 0.24) * 9.2, 2.0)) * 0.72;
        float innerGlow = exp(-r * r * 12.8) * (0.44 + 0.46 * streamers);
        float outerPlumes = exp(-r * r * 5.4) * (streamers * 0.28 + plume * 0.22);
        float softScatter = exp(-r * r * 2.7) * 0.075;

        float edgeFade = smoothstep(1.0, 0.24, r);
        edgeFade = edgeFade * edgeFade * edgeFade;

        vec3 deepCrimson = mix(vec3(0.98, 0.28, 0.04), uAccentColor * 0.84, 0.22);
        vec3 warmGold = vec3(1.24, 0.74, 0.22);
        vec3 col = mix(deepCrimson, warmGold, clamp(exp(-r * r * 11.0) + streamers * 0.18, 0.0, 1.0));

        float alpha = (chromo + innerGlow + outerPlumes + softScatter) * edgeFade * (1.0 + uImpactFlash * 0.32);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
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
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      ${FAST_NOISE_3D_GLSL}
      uniform float uTime;
      uniform vec3 uAccentColor;
      varying vec3 vDir;

      void main() {
        vec3 abyss = vec3(0.006, 0.010, 0.022);
        vec3 deepIndigo = vec3(0.024, 0.042, 0.084);

        float tilt = vDir.y + vDir.x * 0.32 - vDir.z * 0.16;
        float milkyBand = exp(-abs(tilt) * 3.0);
        float coreBand = exp(-abs(tilt + 0.03) * 7.8);

        float n1 = fbm2(vDir * 3.4 + vec3(uTime * 0.005, 0.0, -uTime * 0.004));
        float n2 = vnoise(vDir * 7.8 - vec3(uTime * 0.003, uTime * 0.005, 1.8));
        float dustRift = smoothstep(0.46, 0.78, fbm2(vDir * 5.8 + vec3(3.1, -1.4, 2.2)));

        vec3 nebulaSapphire = vec3(0.065, 0.168, 0.38);
        vec3 nebulaCyan = vec3(0.046, 0.21, 0.30);
        vec3 nebulaWarm = mix(vec3(0.36, 0.17, 0.075), uAccentColor * 0.42, 0.42);

        vec3 color = mix(abyss, deepIndigo, milkyBand * 0.80);
        color += mix(nebulaSapphire, nebulaCyan, n2) * smoothstep(0.34, 0.82, n1 * 0.68 + n2 * 0.32) * milkyBand * 0.44;
        color += nebulaWarm * smoothstep(0.42, 0.86, n1 * n2 * 1.45) * coreBand * 0.42;
        color *= 1.0 - dustRift * coreBand * 0.54;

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
        float waveB = cos(uTime * (aSpeed * 1.87) - aPhase * 1.3) * 0.5 + 0.5;
        float waveC = sin(uTime * (aSpeed * 0.42) + aPhase * 2.1) * 0.5 + 0.5;
        float scint = waveA * 0.56 + waveB * 0.28 + waveC * 0.16;

        vTwinkle = 0.32 + 0.68 * scint;
        vChromaShift = (waveA - waveB) * 0.18;
        vHero = smoothstep(2.9, 5.4, aSize);

        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(8.0, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (38.0 / dist) * (0.82 + 0.36 * scint), 1.2, 26.0);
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
        if (d > 0.5) discard;

        float core = exp(-d * d * 54.0);
        float airyDisk = exp(-d * d * 13.5) * (0.34 + 0.28 * vHero);

        float mainSpikes =
          (exp(-abs(p.x) * 44.0) * exp(-abs(p.y) * 4.6) +
           exp(-abs(p.y) * 44.0) * exp(-abs(p.x) * 4.6)) *
          vHero *
          0.90;

        vec2 diag = vec2(p.x + p.y, p.x - p.y) * 0.7071;
        float diagSpikes =
          (exp(-abs(diag.x) * 52.0) * exp(-abs(diag.y) * 9.5) +
           exp(-abs(diag.y) * 52.0) * exp(-abs(diag.x) * 9.5)) *
          vHero *
          0.32;

        float intensity = core + airyDisk + mainSpikes + diagSpikes;
        float alpha = clamp(intensity * vTwinkle, 0.0, 1.0);

        vec3 tint = vColor + vec3(vChromaShift, 0.0, -vChromaShift);
        vec3 col = mix(tint, vec3(1.0, 0.995, 0.98), clamp(core * 0.82 + mainSpikes * 0.25, 0.0, 1.0));
        gl_FragColor = vec4(col * (1.0 + vHero * 0.34), alpha);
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
        vAlpha = (0.40 + repelGlow * 0.32) * shimmer;

        vec4 mvPos = viewMatrix * vec4(p, 1.0);
        float camDist = max(1.6, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (110.0 / camDist) * (1.0 + repelGlow * 0.25), 1.2, 11.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float core = exp(-d * d * 36.0);
        float emberHalo = exp(-d * d * 13.0) * 0.32;
        gl_FragColor = vec4(vColor * (0.95 + core * 0.45), (core + emberHalo) * vAlpha);
      }
    `,
  });
}

export interface AsteroidUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uSunColor: THREE.IUniform<THREE.Color>;
}

export function createAsteroidMaterial(sunColorHex: number): THREE.ShaderMaterial {
  const uniforms: AsteroidUniforms = {
    uSunColor: { value: new THREE.Color(sunColorHex) },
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
      varying vec3 vInstColor;
      varying float vHeat;
      varying float vSeed;

      void main() {
        vInstColor = aInstColor;
        vHeat = aInstHeat;
        vSeed = aInstSeed;
        vLocalPos = position;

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
      ${FAST_NOISE_3D_GLSL}
      uniform vec3 uSunColor;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec3 vInstColor;
      varying float vHeat;
      varying float vSeed;

      void main() {
        vec3 sc = vLocalPos * 30.0 + vec3(vSeed * 7.3, vSeed * 13.1, -vSeed * 5.7);
        float macro = vnoise(sc);
        float mid = vnoise(sc * 2.4 + vec3(4.2, -3.1, 1.9));
        float fine = vnoise(sc * 5.2 - vec3(1.7, 6.3, -2.8));

        float craterPit = smoothstep(0.64, 0.86, macro);
        float microPit = smoothstep(0.68, 0.90, mid);
        float fissure = pow(1.0 - abs(vnoise(sc * 1.65 - vec3(2.4, 5.1, -1.2)) * 2.0 - 1.0), 4.0);

        vec3 bumpOffset = vec3(
          (macro - 0.5) * 0.65 + (fine - 0.5) * 0.35,
          (mid - 0.5) * 0.65 - (fine - 0.5) * 0.35,
          (macro - mid) * 0.7
        );
        vec3 N = normalize(vWorldNormal + bumpOffset * 0.52);
        vec3 L = normalize(-vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float ndl = dot(N, L);
        float sunLit = smoothstep(-0.12, 0.82, ndl);
        float ndv = max(dot(N, V), 0.0);

        vec3 H = normalize(L + V);
        float metalSpeck = pow(max(dot(N, H), 0.0), 46.0) * smoothstep(0.60, 0.90, fine) * sunLit;

        vec3 obsidian = vec3(0.036, 0.040, 0.052);
        vec3 basalt = vec3(0.145, 0.138, 0.132);
        vec3 ironDust = vec3(0.25, 0.22, 0.19);

        vec3 albedo = mix(obsidian, basalt, macro * 0.65 + mid * 0.35);
        albedo = mix(albedo, ironDust, smoothstep(0.66, 0.92, fine) * 0.48);
        albedo *= 1.0 - craterPit * 0.56 - microPit * 0.24;

        vec3 starBounce = vec3(0.014, 0.022, 0.040);
        vec3 sunKey = mix(vec3(1.22, 0.90, 0.58), uSunColor * 1.24, 0.32);

        vec3 col = albedo * (starBounce + sunKey * sunLit * 1.38);
        col += sunKey * metalSpeck * 0.62;

        float solarRim = pow(1.0 - ndv, 3.8) * smoothstep(-0.22, 0.56, ndl);
        col += mix(vec3(1.05, 0.68, 0.26), uSunColor, 0.38) * solarRim * 0.72;

        if (vHeat > 0.005) {
          float stressVeins = smoothstep(0.22, 0.74, fissure) * vHeat;
          float tidalRim = pow(1.0 - ndv, 2.3) * vHeat;
          vec3 emberTint = mix(vInstColor, vec3(1.0, 0.96, 0.90), 0.35 * vHeat);
          col = mix(col, albedo * 0.6 + emberTint * 0.32, vHeat * 0.45);
          col += emberTint * (stressVeins * 1.85 + tidalRim * 1.05);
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

        float innerBound = mix(0.355, 0.585, uIsEinsteinRing);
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
        float gap = 1.0 - exp(-pow((normR - 0.46) * 18.0, 2.0)) * 0.42;
        float filaments = mix(0.24, 1.0, spiralA * 0.46 + spiralB * 0.32 + shearBands * 0.22) * gap;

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
}

export function createProtostarCoreMaterial(colorHex: number): THREE.ShaderMaterial {
  const uniforms: ProtostarCoreUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
  };

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      ${FAST_NOISE_3D_GLSL}
      uniform float uTime;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 unitPos = normalize(position);
        float pulse = fbm2(unitPos * 4.5 + vec3(uTime * 0.65, -uTime * 0.45, uTime * 0.5));
        vec3 pos = position + normal * ((pulse - 0.5) * 0.055);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vLocalPos = unitPos;

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      ${FAST_NOISE_3D_GLSL}
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        float t = uTime * 0.72;
        float plasma = fbm2(vLocalPos * 7.5 + vec3(t, -t * 0.6, t * 0.4));
        float flare = 1.0 - abs(vnoise(vLocalPos * 14.0 - vec3(t * 0.9, t * 0.7, -t * 0.5)) * 2.0 - 1.0);
        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float rim = pow(1.0 - ndv, 2.2);

        vec3 coreWhite = vec3(1.52, 1.48, 1.42);
        vec3 midTint = mix(uColor * 1.28, vec3(1.0, 0.96, 0.92), 0.34);
        vec3 outerShell = uColor * 1.05;

        vec3 col = mix(outerShell, midTint, smoothstep(0.18, 0.68, plasma * 0.65 + flare * 0.35));
        col = mix(col, coreWhite, pow(ndv, 1.25) * 0.85 + flare * 0.24);
        col += uColor * rim * (1.25 + 0.35 * sin(uTime * 2.6)) * uIntensity;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export interface ProtostarCocoonUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
}

export function createProtostarCocoonMaterial(colorHex: number): THREE.ShaderMaterial {
  const uniforms: ProtostarCocoonUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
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
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r < 0.22 || r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float spiral = sin(angle * 2.0 - r * 14.0 + uTime * 1.9) * 0.5 + 0.5;
        float dustLanes = cos(angle * 5.0 - r * 22.0 + uTime * 2.4) * 0.5 + 0.5;
        float cloud = mix(0.28, 1.0, spiral * 0.62 + dustLanes * 0.38);

        float innerGlow = exp(-pow((r - 0.28) * 9.5, 2.0)) * 0.88;
        float outerFade = pow(1.0 - smoothstep(0.26, 1.0, r), 2.15);

        vec3 col = mix(uColor * 0.94, vec3(1.0, 0.98, 0.94), clamp(innerGlow * 0.62 + (1.0 - r) * 0.28, 0.0, 1.0));
        float alpha = (outerFade * cloud * 0.68 + innerGlow * 0.42) * uIntensity;
        gl_FragColor = vec4(col * 1.18, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}

export interface ProtostarJetUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uColor: THREE.IUniform<THREE.Color>;
  uIntensity: THREE.IUniform<number>;
}

export function createProtostarJetMaterial(colorHex: number): THREE.ShaderMaterial {
  const uniforms: ProtostarJetUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(colorHex) },
    uIntensity: { value: 1.0 },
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

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float distFromCenter = abs(vUv.y - 0.5) * 2.0;
        float baseFade = smoothstep(0.06, 0.22, distFromCenter);
        float tipFade = pow(1.0 - smoothstep(0.24, 1.0, distFromCenter), 1.85);
        float edgeSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.55);

        float knotsA = sin(distFromCenter * 18.0 - uTime * 5.2) * 0.5 + 0.5;
        float knotsB = cos(distFromCenter * 30.0 - uTime * 7.4 + vUv.x * 6.28318) * 0.5 + 0.5;
        float stream = 0.45 + 0.55 * (knotsA * 0.65 + knotsB * 0.35);

        vec3 col = mix(uColor * 1.08, vec3(1.0, 0.98, 0.95), (1.0 - distFromCenter) * 0.58);
        float alpha = baseFade * tipFade * edgeSoft * stream * 0.72 * uIntensity;
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col * 1.28, clamp(alpha, 0.0, 0.88));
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
        if (d > 0.5) discard;

        float core = exp(-d * d * 54.0);
        float ember = exp(-d * d * 16.0) * (0.32 + vFlash * 0.36);
        float crossFlare =
          (exp(-abs(p.x) * 32.0) * exp(-abs(p.y) * 5.6) +
           exp(-abs(p.y) * 32.0) * exp(-abs(p.x) * 5.6)) *
          vFlash *
          0.85;

        float intensity = (core + ember + crossFlare) * vAlpha;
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
        if (d > 0.5) discard;
        float soft = exp(-d * d * 24.0);
        vec3 col = mix(vec3(1.0, 0.58, 0.18), uColor, 0.36);
        gl_FragColor = vec4(col * 1.12, soft * vAlpha);
      }
    `,
  });
}
