import * as THREE from 'three';

const SIMPLEX_3D_GLSL = `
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
    vertexShader: `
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
        float swell = fbm2(unitPos * 2.4 + vec3(t, -t * 0.62, t * 0.48));
        float disp = (swell * 0.044 + uImpactFlash * 0.009) * uMotion;

        vec3 displaced = position + normal * disp;
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);

        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vUnitPos = unitPos;
        vDisplacement = swell;

        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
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
        float t = uTime * 0.26 * uMotion;

        vec3 warp = vec3(
          snoise(vUnitPos * 2.4 + vec3(t, 0.0, -t * 0.54)),
          snoise(vUnitPos * 2.4 + vec3(-t * 0.44, t * 0.74, 2.9)),
          snoise(vUnitPos * 2.4 + vec3(2.1, -t * 0.38, t * 0.78))
        );

        float convection = fbm2(vUnitPos * 3.2 + warp * 1.12 - vec3(t * 0.34));
        float granuleRaw = 1.0 - abs(snoise(vUnitPos * 10.2 + warp * 1.38 + vec3(t * 0.60)));
        float granules = granuleRaw * granuleRaw;
        float micro = snoise(vUnitPos * 19.0 - warp * 0.85 - t * 0.82) * 0.06;

        float activeFlare = smoothstep(0.66, 0.94, snoise(vUnitPos * 4.6 - warp * 0.9 + vec3(0.0, t * 0.52, -t * 0.45)));
        float sunspot = smoothstep(-0.46, -0.76, convection - warp.x * 0.12);
        float heat = clamp(
          convection * 0.36 + 0.44 + granules * 0.26 + micro + vDisplacement * 0.14 + activeFlare * 0.26 - sunspot * 0.28,
          0.0,
          1.0
        );

        float ndv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        float limbDarkening = mix(0.54, 1.0, pow(ndv, 0.48));
        float chromoRim = pow(1.0 - ndv, 3.0);

        vec3 umbra = vec3(0.24, 0.032, 0.004);
        vec3 deepFire = mix(vec3(0.84, 0.18, 0.014), uAccentColor * 0.78, 0.18);
        vec3 moltenOrange = mix(vec3(1.12, 0.46, 0.045), uAccentColor + vec3(0.14, 0.05, 0.0), 0.22);
        vec3 hotGold = vec3(1.30, 0.82, 0.22);
        vec3 flareCore = vec3(1.56, 1.30, 0.84);

        vec3 color = mix(umbra, deepFire, smoothstep(0.08, 0.38, heat));
        color = mix(color, moltenOrange, smoothstep(0.34, 0.66, heat));
        color = mix(color, hotGold, smoothstep(0.62, 0.86, heat));
        color = mix(color, flareCore, smoothstep(0.85, 0.995, heat));

        color *= limbDarkening;

        float hotCrests = smoothstep(0.72, 1.0, granules) * (1.0 - sunspot);
        color += vec3(1.18, 0.62, 0.14) * hotCrests * 0.24;
        color += vec3(1.35, 0.88, 0.38) * activeFlare * 0.22;

        vec3 rimColor = mix(vec3(1.08, 0.36, 0.05), uAccentColor * 1.18, 0.28);
        color += rimColor * chromoRim * (1.26 + uImpactFlash * 0.58);
        color += vec3(0.30, 0.18, 0.06) * uImpactFlash * (0.4 + chromoRim);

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
        float swell = 0.5 + 0.5 * sin(uTime * 0.38 + uPhase);
        float flutterA = sin(uTime * 1.45 + uPhase + uv.x * 9.0) * 0.052;
        float flutterB = cos(uTime * 2.1 - uPhase * 1.4 + uv.x * 16.0) * 0.024;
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
        float cycle = sin(uTime * 0.38 + uPhase);
        float eruption = smoothstep(-0.22, 0.88, cycle);
        if (eruption < 0.01) discard;

        float ribbonA = sin(vUv.x * 16.0 - uTime * 3.4 + uPhase + sin(vUv.y * 6.28318) * 1.2) * 0.5 + 0.5;
        float ribbonB = cos(vUv.x * 31.0 + uTime * 2.4 - uPhase * 1.7 + vUv.y * 12.566) * 0.5 + 0.5;
        float wisps = pow(ribbonA * 0.62 + ribbonB * 0.38, 1.35);

        float endsFade = smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
        float crossFade = pow(sin(vUv.y * 3.1415926), 2.1);
        float viewSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.65);

        vec3 outerPlasma = mix(vec3(1.05, 0.26, 0.03), uColor * 0.92, 0.24);
        vec3 innerFlame = vec3(1.48, 0.96, 0.36);
        vec3 col = mix(outerPlasma, innerFlame, smoothstep(0.35, 0.92, wisps * crossFade));

        float alpha = endsFade * crossFade * viewSoft * (0.22 + 0.78 * wisps) * eruption * 0.86 * uIntensity;
        gl_FragColor = vec4(col * 1.18, clamp(alpha, 0.0, 0.9));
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

        float waveA = sin(angle * 5.0 + uTime * 0.22 + r * 3.8) * 0.5 + 0.5;
        float waveB = cos(angle * 9.0 - uTime * 0.18 - r * 5.2 + waveA * 1.6) * 0.5 + 0.5;
        float waveC = sin(angle * 15.0 + uTime * 0.31 - r * 7.4) * 0.5 + 0.5;
        float streamers = pow(waveA * 0.48 + waveB * 0.34 + waveC * 0.18, 1.4);

        float plume = pow(max(0.0, sin(angle * 3.0 + uTime * 0.14 + waveB * 1.9)), 3.0) * 0.52;
        plume += pow(max(0.0, cos(angle * 6.0 - uTime * 0.21 - waveA * 1.7)), 4.0) * 0.38;

        float chromo = exp(-pow(max(0.0, r - 0.23) * 8.6, 2.0)) * 0.74;
        float innerGlow = exp(-r * r * 12.0) * (0.46 + 0.44 * streamers);
        float outerPlumes = exp(-r * r * 5.1) * (streamers * 0.32 + plume * 0.24);
        float softScatter = exp(-r * r * 2.5) * 0.085;

        float edgeFade = smoothstep(1.0, 0.24, r);
        edgeFade = edgeFade * edgeFade * edgeFade;

        vec3 deepCrimson = mix(vec3(0.96, 0.28, 0.04), uAccentColor * 0.84, 0.24);
        vec3 warmGold = vec3(1.22, 0.72, 0.20);
        vec3 col = mix(deepCrimson, warmGold, clamp(exp(-r * r * 10.5) + streamers * 0.20, 0.0, 1.0));

        float alpha = (chromo + innerGlow + outerPlumes + softScatter) * edgeFade * (1.0 + uImpactFlash * 0.32);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.90));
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
      ${SIMPLEX_3D_GLSL}
      uniform float uTime;
      uniform vec3 uAccentColor;
      varying vec3 vDir;

      void main() {
        vec3 abyss = vec3(0.008, 0.013, 0.026);
        vec3 deepIndigo = vec3(0.026, 0.045, 0.088);

        float tilt = vDir.y + vDir.x * 0.32 - vDir.z * 0.16;
        float milkyBand = exp(-abs(tilt) * 3.1);
        float coreBand = exp(-abs(tilt + 0.04) * 7.5);

        float n1 = snoise(vDir * 2.5 + vec3(uTime * 0.006, 0.0, -uTime * 0.005)) * 0.5 + 0.5;
        float n2 = snoise(vDir * 5.6 - vec3(uTime * 0.004, uTime * 0.006, 1.8)) * 0.5 + 0.5;
        float rift = smoothstep(0.42, 0.78, snoise(vDir * 4.2 + vec3(3.1, -1.4, 2.2)) * 0.5 + 0.5);

        vec3 nebulaSapphire = vec3(0.068, 0.162, 0.36);
        vec3 nebulaCyan = vec3(0.048, 0.20, 0.28);
        vec3 nebulaAmber = mix(vec3(0.36, 0.17, 0.07), uAccentColor * 0.44, 0.44);

        vec3 color = mix(abyss, deepIndigo, milkyBand * 0.78);
        color += mix(nebulaSapphire, nebulaCyan, n2) * smoothstep(0.30, 0.84, n1 * 0.65 + n2 * 0.35) * milkyBand * 0.46;
        color += nebulaAmber * smoothstep(0.46, 0.92, n1 * n2) * coreBand * 0.42;
        color *= 1.0 - rift * coreBand * 0.42;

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
      varying float vHero;

      void main() {
        vColor = aColor;
        float waveA = sin(uTime * aSpeed + aPhase) * 0.5 + 0.5;
        float waveB = cos(uTime * (aSpeed * 1.73) - aPhase * 1.4) * 0.5 + 0.5;
        float scint = waveA * 0.65 + waveB * 0.35;

        vTwinkle = 0.38 + 0.62 * scint;
        vHero = smoothstep(2.6, 5.2, aSize);

        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(8.0, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (38.0 / dist) * (0.84 + 0.32 * scint), 1.3, 28.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vHero;

      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p);
        if (d > 0.5) discard;

        float core = exp(-d * d * 42.0);
        float halo = exp(-d * d * 10.5) * (0.38 + 0.24 * vHero);

        float mainSpikes =
          (exp(-abs(p.x) * 38.0) * exp(-abs(p.y) * 4.4) +
           exp(-abs(p.y) * 38.0) * exp(-abs(p.x) * 4.4)) *
          vHero *
          0.85;

        vec2 diag = vec2(p.x + p.y, p.x - p.y) * 0.7071;
        float diagSpikes =
          (exp(-abs(diag.x) * 44.0) * exp(-abs(diag.y) * 8.5) +
           exp(-abs(diag.y) * 44.0) * exp(-abs(diag.x) * 8.5)) *
          vHero *
          0.36;

        float intensity = core + halo + mainSpikes + diagSpikes;
        float alpha = clamp(intensity * vTwinkle, 0.0, 1.0);
        vec3 col = mix(vColor, vec3(1.0, 0.99, 0.97), clamp(core * 0.78 + mainSpikes * 0.3, 0.0, 1.0));
        gl_FragColor = vec4(col * (1.0 + vHero * 0.28), alpha);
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
        vAlpha = (0.42 + repelGlow * 0.32) * shimmer;

        vec4 mvPos = viewMatrix * vec4(p, 1.0);
        float camDist = max(1.6, -mvPos.z);
        gl_PointSize = clamp(aSize * uPixelRatio * (112.0 / camDist) * (1.0 + repelGlow * 0.25), 1.2, 11.5);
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
        float emberHalo = exp(-d * d * 13.0) * 0.34;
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
      ${SIMPLEX_3D_GLSL}
      uniform vec3 uSunColor;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalPos;
      varying vec3 vInstColor;
      varying float vHeat;
      varying float vSeed;

      void main() {
        vec3 sampleCoord = vLocalPos * 26.0 + vec3(vSeed * 7.3, vSeed * 13.1, -vSeed * 5.7);
        float rockMacro = snoise(sampleCoord) * 0.5 + 0.5;
        float rockFine = snoise(sampleCoord * 2.6 + vec3(4.2, -3.1, 1.9)) * 0.5 + 0.5;
        float craterPit = smoothstep(0.64, 0.88, rockMacro);
        float fissure = pow(1.0 - abs(snoise(sampleCoord * 1.45 - vec3(2.4, 5.1, -1.2))), 3.5);

        vec3 bumpOffset = vec3(
          rockMacro - 0.5,
          rockFine - 0.5,
          (rockMacro - rockFine) * 0.8
        );
        vec3 N = normalize(vWorldNormal + bumpOffset * 0.42);
        vec3 L = normalize(-vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);

        float ndl = dot(N, L);
        float sunLit = smoothstep(-0.16, 0.84, ndl);
        float ndv = max(dot(N, V), 0.0);

        vec3 H = normalize(L + V);
        float mineralSpec = pow(max(dot(N, H), 0.0), 34.0) * smoothstep(0.52, 0.86, rockFine) * sunLit;

        vec3 basaltDark = vec3(0.044, 0.048, 0.062);
        vec3 regolithMid = vec3(0.155, 0.145, 0.138);
        vec3 oreHighlight = vec3(0.26, 0.23, 0.20);

        vec3 albedo = mix(basaltDark, regolithMid, rockMacro * 0.72 + rockFine * 0.28);
        albedo = mix(albedo, oreHighlight, smoothstep(0.68, 0.94, rockFine) * 0.45);
        albedo *= 1.0 - craterPit * 0.58;

        vec3 nightBounce = vec3(0.016, 0.024, 0.042);
        vec3 sunKey = mix(vec3(1.18, 0.88, 0.58), uSunColor * 1.25, 0.35);

        vec3 col = albedo * (nightBounce + sunKey * sunLit * 1.32);
        col += sunKey * mineralSpec * 0.48;

        float solarRim = pow(1.0 - ndv, 3.6) * smoothstep(-0.26, 0.58, ndl);
        col += mix(vec3(1.0, 0.68, 0.28), uSunColor, 0.4) * solarRim * 0.68;

        if (vHeat > 0.005) {
          float stressVeins = smoothstep(0.24, 0.76, fissure) * vHeat;
          float tidalRim = pow(1.0 - ndv, 2.4) * vHeat;
          vec3 emberTint = mix(vInstColor, vec3(1.0, 0.96, 0.90), 0.32 * vHeat);
          col = mix(col, albedo * 0.65 + emberTint * 0.34, vHeat * 0.48);
          col += emberTint * (stressVeins * 1.65 + tidalRim * 0.95);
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

        float innerBound = mix(0.27, 0.56, uIsEinsteinRing);
        if (r < innerBound || r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float spiralA = sin(angle * 3.0 - r * 18.0 + uTime * 2.6) * 0.5 + 0.5;
        float spiralB = cos(angle * 5.0 - r * 28.0 + uTime * 3.3) * 0.5 + 0.5;
        float rings = sin(r * 36.0 - uTime * 3.8) * 0.5 + 0.5;
        float swirl = mix(0.30, 1.0, spiralA * 0.48 + spiralB * 0.34 + rings * 0.18);

        float doppler = mix(0.58 + 0.52 * sin(angle + 0.85), 0.65 + 0.35 * abs(sin(angle)), uIsEinsteinRing);

        float photonCenter = mix(0.315, 0.61, uIsEinsteinRing);
        float photonRing = exp(-pow((r - photonCenter) * mix(28.0, 26.0, uIsEinsteinRing), 2.0)) * mix(1.32, 0.78, uIsEinsteinRing);
        float innerEdge = smoothstep(innerBound, innerBound + 0.045, r);
        float outerFade = pow(1.0 - smoothstep(innerBound + 0.05, 1.0, r), mix(1.9, 2.8, uIsEinsteinRing));

        float einsteinArc = mix(1.0, 0.25 + 0.75 * pow(abs(sin(angle)), 1.35), uIsEinsteinRing);

        vec3 richTone = uColor * 0.96;
        vec3 hotEdge = mix(uColor, vec3(1.0, 0.95, 0.88), 0.36);
        float heat = clamp(photonRing * 0.45 + (1.0 - r) * 0.32, 0.0, 1.0);
        vec3 col = mix(richTone, hotEdge, heat);

        float bodyAlpha = innerEdge * outerFade * swirl * doppler * einsteinArc * mix(0.84, 0.46, uIsEinsteinRing);
        float alpha = (bodyAlpha + photonRing * mix(0.56, 0.42, uIsEinsteinRing) * einsteinArc) * uIntensity;

        gl_FragColor = vec4(col * (1.04 + photonRing * 0.28), clamp(alpha, 0.0, 0.92));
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
        float razorRing = pow(1.0 - ndv, 6.2);
        float softLens = pow(1.0 - ndv, 2.8) * 0.24;
        vec3 col = mix(uColor, vec3(1.0, 0.95, 0.88), clamp(razorRing * 0.34, 0.0, 0.55));
        float alpha = (razorRing * 0.92 + softLens) * uIntensity;
        gl_FragColor = vec4(col * 1.24, clamp(alpha, 0.0, 0.92));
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
    vertexShader: `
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
    fragmentShader: `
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
    vertexShader: `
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
    fragmentShader: `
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
        float maxPt = mix(11.0, 34.0, clamp(aFlash, 0.0, 1.0));
        gl_PointSize = clamp(aSize * uPixelRatio * (138.0 / dist), 1.4, maxPt);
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

        float core = exp(-d * d * 52.0);
        float ember = exp(-d * d * 15.5) * (0.34 + vFlash * 0.36);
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
        gl_PointSize = clamp(aSize * uPixelRatio * (130.0 / dist), 1.1, 12.0);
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
