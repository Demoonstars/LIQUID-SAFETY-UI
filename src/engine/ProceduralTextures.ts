import * as THREE from 'three';

export interface PbrTextureSet {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  dispose(): void;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D Canvas недоступен для генерации текстур.');
  }
  return [canvas, ctx];
}

function configureRepeat(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createArchitecturalConcreteTextures(
  size = 512,
  repeatX = 2,
  repeatY = 2,
): PbrTextureSet {
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);

  aCtx.fillStyle = '#3a4350';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const radius = 8 + rand() * 38;
    const bright = rand() > 0.5;
    aCtx.fillStyle = bright ? 'rgba(226, 218, 204, 0.045)' : 'rgba(12, 16, 22, 0.068)';
    aCtx.beginPath();
    aCtx.arc(x, y, radius, 0, Math.PI * 2);
    aCtx.fill();

    rCtx.fillStyle = bright ? 'rgba(245, 245, 245, 0.08)' : 'rgba(95, 95, 95, 0.08)';
    rCtx.beginPath();
    rCtx.arc(x, y, radius * 0.9, 0, Math.PI * 2);
    rCtx.fill();
  }

  for (let i = 0; i < 3600; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2.2;
    const v = Math.floor(100 + rand() * 60);
    bCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    bCtx.fillRect(x, y, s, s);

    if (rand() > 0.85) {
      aCtx.fillStyle = 'rgba(10, 14, 18, 0.22)';
      aCtx.fillRect(x, y, s * 1.1, s * 1.1);
    }
  }

  const step = size / 2;
  aCtx.strokeStyle = 'rgba(14, 18, 24, 0.48)';
  aCtx.lineWidth = 2;
  bCtx.strokeStyle = 'rgba(20, 20, 20, 0.78)';
  bCtx.lineWidth = 3;

  for (let k = 0; k <= 2; k += 1) {
    const pos = k * step;
    aCtx.beginPath();
    aCtx.moveTo(0, pos);
    aCtx.lineTo(size, pos);
    aCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(0, pos);
    bCtx.lineTo(size, pos);
    bCtx.stroke();
  }

  const tieOffsets = [size * 0.25, size * 0.75];
  for (const tx of tieOffsets) {
    for (const ty of tieOffsets) {
      aCtx.fillStyle = 'rgba(15, 19, 24, 0.48)';
      aCtx.beginPath();
      aCtx.arc(tx, ty, 4, 0, Math.PI * 2);
      aCtx.fill();

      bCtx.fillStyle = 'rgba(10, 10, 10, 0.85)';
      bCtx.beginPath();
      bCtx.arc(tx, ty, 4.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = configureRepeat(new THREE.CanvasTexture(albedoCanvas), repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = configureRepeat(new THREE.CanvasTexture(bumpCanvas), repeatX, repeatY);
  const roughnessMap = configureRepeat(new THREE.CanvasTexture(roughCanvas), repeatX, repeatY);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose() {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createBrushedMetalTextures(size = 256): PbrTextureSet {
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);

  aCtx.fillStyle = '#536070';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#626262';
  rCtx.fillRect(0, 0, size, size);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 650; i += 1) {
    const y = rand() * size;
    const alpha = 0.045 + rand() * 0.085;
    const light = rand() > 0.5;
    aCtx.fillStyle = light ? `rgba(230,238,248,${alpha})` : `rgba(18,24,32,${alpha})`;
    aCtx.fillRect(0, y, size, 1 + rand() * 1.5);

    bCtx.fillStyle = light ? 'rgba(185,185,185,0.22)' : 'rgba(75,75,75,0.22)';
    bCtx.fillRect(0, y, size, 1);

    rCtx.fillStyle = light ? 'rgba(130,130,130,0.18)' : 'rgba(60,60,60,0.18)';
    rCtx.fillRect(0, y, size, 1.5);
  }

  const map = configureRepeat(new THREE.CanvasTexture(albedoCanvas), 2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = configureRepeat(new THREE.CanvasTexture(bumpCanvas), 2, 2);
  const roughnessMap = configureRepeat(new THREE.CanvasTexture(roughCanvas), 2, 2);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose() {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createHazardStripeTexture(size = 512): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = '#e8a82b';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#181c22';
  const stripeW = 48;
  for (let x = -size; x < size * 2; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stripeW, 0);
    ctx.lineTo(x + stripeW - size, size);
    ctx.lineTo(x - size, size);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  for (let i = 0; i < 160; i += 1) {
    ctx.fillRect((i * 73) % size, (i * 137) % size, 14, 2);
  }

  const tex = configureRepeat(new THREE.CanvasTexture(canvas), 2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Мягкий круглый спрайт для кинематографических частиц в воздухе (bokeh-пылинки).
 */
export function createSoftParticleTexture(size = 64): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 250, 236, 1)');
  grad.addColorStop(0.32, 'rgba(255, 226, 170, 0.65)');
  grad.addColorStop(0.7, 'rgba(255, 210, 140, 0.14)');
  grad.addColorStop(1, 'rgba(255, 210, 140, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Студийная карта окружения (PMREM) для реалистичных отражений на металле, стекле и воде.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x16202e);

  const panelGeo = new THREE.PlaneGeometry(1, 1);
  const createdMaterials: THREE.Material[] = [];

  const addLightPanel = (
    pos: [number, number, number],
    scale: [number, number],
    colorHex: number,
  ) => {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide });
    createdMaterials.push(mat);
    const mesh = new THREE.Mesh(panelGeo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.scale.set(scale[0], scale[1], 1);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  };

  addLightPanel([0, 13, 0], [20, 20], 0xfff0d6);
  addLightPanel([14, 5, 6], [11, 8], 0xffcc82);
  addLightPanel([-14, 6, -4], [13, 9], 0x82bdf5);
  addLightPanel([0, 2.5, -14], [14, 5], 0x4fb3b6);
  addLightPanel([0, -10, 0], [18, 18], 0x1a2636);

  const renderTarget = pmrem.fromScene(envScene, 0.04);

  panelGeo.dispose();
  for (const m of createdMaterials) {
    m.dispose();
  }
  pmrem.dispose();

  return renderTarget;
}
