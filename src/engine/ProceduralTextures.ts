import * as THREE from 'three';

export interface PbrTextureSet {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  dispose(): void;
}

function createCanvas(width: number, height = width): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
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

  aCtx.fillStyle = '#212832';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c4c4c4';
  rCtx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const radius = 12 + rand() * 44;
    const bright = rand() > 0.5;
    aCtx.fillStyle = bright ? 'rgba(198, 210, 226, 0.032)' : 'rgba(6, 9, 14, 0.065)';
    aCtx.beginPath();
    aCtx.arc(x, y, radius, 0, Math.PI * 2);
    aCtx.fill();

    rCtx.fillStyle = bright ? 'rgba(175, 175, 175, 0.06)' : 'rgba(225, 225, 225, 0.06)';
    rCtx.beginPath();
    rCtx.arc(x, y, radius * 0.9, 0, Math.PI * 2);
    rCtx.fill();
  }

  for (let i = 0; i < 2800; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2.2;
    const v = Math.floor(96 + rand() * 64);
    bCtx.fillStyle = `rgba(${v},${v},${v},0.36)`;
    bCtx.fillRect(x, y, s, s);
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

export function createDarkWoodTextures(size = 512): PbrTextureSet {
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);

  aCtx.fillStyle = '#2d1e14';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#888888';
  rCtx.fillRect(0, 0, size, size);

  let seed = 7711;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const plankCount = 4;
  const plankH = size / plankCount;
  for (let p = 0; p < plankCount; p += 1) {
    const y0 = p * plankH;
    const shade = (rand() - 0.5) * 14;
    aCtx.fillStyle =
      shade > 0 ? `rgba(136, 90, 54, ${shade * 0.006})` : `rgba(8, 4, 2, ${-shade * 0.008})`;
    aCtx.fillRect(0, y0, size, plankH);

    aCtx.fillStyle = 'rgba(10, 6, 4, 0.44)';
    aCtx.fillRect(0, y0, size, 2);
    bCtx.fillStyle = 'rgba(32, 32, 32, 0.78)';
    bCtx.fillRect(0, y0, size, 2);
    rCtx.fillStyle = 'rgba(196, 196, 196, 0.7)';
    rCtx.fillRect(0, y0, size, 2);
  }

  for (let i = 0; i < 560; i += 1) {
    const yBase = rand() * size;
    const amp = 1.5 + rand() * 8.5;
    const freq = 0.007 + rand() * 0.018;
    const phase = rand() * Math.PI * 2;
    const light = rand() > 0.46;
    const lw = 0.9 + rand() * 2.6;

    const traceWave = (ctx: CanvasRenderingContext2D, step: number) => {
      ctx.beginPath();
      for (let x = 0; x <= size; x += step) {
        const y = yBase + Math.sin(x * freq + phase) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    aCtx.strokeStyle = light
      ? `rgba(138, 92, 56, ${0.06 + rand() * 0.14})`
      : `rgba(14, 8, 5, ${0.14 + rand() * 0.24})`;
    aCtx.lineWidth = lw;
    traceWave(aCtx, 12);

    bCtx.strokeStyle = light ? 'rgba(174,174,174,0.3)' : 'rgba(72,72,72,0.38)';
    bCtx.lineWidth = lw * 0.85;
    traceWave(bCtx, 16);

    rCtx.strokeStyle = light ? 'rgba(98,98,98,0.26)' : 'rgba(172,172,172,0.3)';
    rCtx.lineWidth = lw * 1.1;
    traceWave(rCtx, 16);
  }

  for (let i = 0; i < 1800; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 4 + rand() * 14;
    aCtx.fillStyle = 'rgba(12, 7, 4, 0.24)';
    aCtx.fillRect(x, y, w, 1);
    bCtx.fillStyle = 'rgba(52, 52, 52, 0.4)';
    bCtx.fillRect(x, y, w, 1);
    rCtx.fillStyle = 'rgba(186, 186, 186, 0.34)';
    rCtx.fillRect(x, y, w, 1);
  }

  const map = configureRepeat(new THREE.CanvasTexture(albedoCanvas), 2, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = configureRepeat(new THREE.CanvasTexture(bumpCanvas), 2, 1);
  const roughnessMap = configureRepeat(new THREE.CanvasTexture(roughCanvas), 2, 1);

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

export function createLeatherTextures(size = 256): PbrTextureSet {
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);

  aCtx.fillStyle = '#181e28';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#747474';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a4a4a4';
  rCtx.fillRect(0, 0, size, size);

  let seed = 9137;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1900; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.3 + rand() * 2.5;
    const shade = Math.floor(22 + rand() * 14);
    aCtx.fillStyle = `rgba(${shade}, ${shade + 6}, ${shade + 13}, 0.56)`;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();

    const bv = Math.floor(134 + rand() * 58);
    bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.48)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bCtx.fill();

    const rv = Math.floor(124 + rand() * 44);
    rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.36)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  for (let i = 0; i < 200; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 10 + rand() * 26;
    const ang = rand() * Math.PI;
    bCtx.strokeStyle = 'rgba(50, 50, 50, 0.38)';
    bCtx.lineWidth = 0.9;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();
  }

  const map = configureRepeat(new THREE.CanvasTexture(albedoCanvas), 3, 3);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = configureRepeat(new THREE.CanvasTexture(bumpCanvas), 3, 3);
  const roughnessMap = configureRepeat(new THREE.CanvasTexture(roughCanvas), 3, 3);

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

/**
 * Белая защитная каска ИТР/СОТ (планарная верхняя развёртка без полярных растяжек):
 * (0.5, 0.5) — центр макушки, низ (v -> 1) — лобовой щиток и козырёк, края — водоотводный жёлоб.
 */
export function createHelmetTextures(size = 512): PbrTextureSet {
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);

  const cx = size * 0.5;
  const cy = size * 0.46;

  // Базовый матово-сатиновый белый HDPE-пластик с лёгким естественным потемнением к жёлобу
  const shellGrad = aCtx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.54);
  shellGrad.addColorStop(0, '#eae7df');
  shellGrad.addColorStop(0.55, '#e2ded5');
  shellGrad.addColorStop(0.8, '#d4cec2');
  shellGrad.addColorStop(1, '#c2bab0');
  aCtx.fillStyle = shellGrad;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const roughGrad = rCtx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.54);
  roughGrad.addColorStop(0, '#787878');
  roughGrad.addColorStop(0.65, '#8a8a8a');
  roughGrad.addColorStop(1, '#b8b8b8');
  rCtx.fillStyle = roughGrad;
  rCtx.fillRect(0, 0, size, size);

  let seed = 6743;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Тонкая тень и пылевой налёт вдоль V-образных канавок гребня (усиливают 3D-рельеф)
  const drawRidgeGrooveShadow = (sign: -1 | 1) => {
    aCtx.strokeStyle = 'rgba(108, 102, 92, 0.24)';
    aCtx.lineWidth = size * 0.018;
    aCtx.lineCap = 'round';
    aCtx.beginPath();
    aCtx.moveTo(cx + sign * size * 0.055, size * 0.67);
    aCtx.quadraticCurveTo(cx + sign * size * 0.095, size * 0.45, cx + sign * size * 0.125, size * 0.16);
    aCtx.stroke();

    rCtx.strokeStyle = 'rgba(178, 178, 178, 0.42)';
    rCtx.lineWidth = size * 0.022;
    rCtx.beginPath();
    rCtx.moveTo(cx + sign * size * 0.055, size * 0.67);
    rCtx.quadraticCurveTo(cx + sign * size * 0.095, size * 0.45, cx + sign * size * 0.125, size * 0.16);
    rCtx.stroke();
  };
  drawRidgeGrooveShadow(-1);
  drawRidgeGrooveShadow(1);

  // Мягкая рабочая запылённость и следы перчаток по бокам и на козырьке
  for (let i = 0; i < 85; i += 1) {
    const ang = rand() * Math.PI * 2;
    const dist = size * (0.14 + Math.pow(rand(), 0.7) * 0.34);
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist * 1.12;
    const rx = 10 + rand() * 34;
    const ry = 7 + rand() * 22;
    const alpha = 0.03 + rand() * 0.055;

    aCtx.save();
    aCtx.translate(x, y);
    aCtx.rotate(rand() * Math.PI);
    const g = aCtx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(96, 89, 78, ${alpha})`);
    g.addColorStop(0.6, `rgba(116, 108, 96, ${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(116, 108, 96, 0)');
    aCtx.fillStyle = g;
    aCtx.scale(1, ry / rx);
    aCtx.beginPath();
    aCtx.arc(0, 0, rx, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.restore();

    rCtx.fillStyle = `rgba(182, 182, 182, ${alpha * 1.8})`;
    rCtx.beginPath();
    rCtx.arc(x, y, rx * 0.65, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Мелкая шагрень формованного HDPE
  for (let i = 0; i < 3600; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 0.8 + rand() * 1.5;
    const bv = Math.floor(114 + rand() * 28);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
    bCtx.fillRect(x, y, s, s);
  }

  // Характерные тёмно-серые полосы-потёртости на гребне и боках каски
  for (let i = 0; i < 28; i += 1) {
    const x = cx + (rand() - 0.5) * size * 0.62;
    const y = cy + (rand() - 0.45) * size * 0.68;
    const len = 10 + rand() * 30;
    const ang = (rand() - 0.5) * 1.8;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;

    aCtx.strokeStyle =
      rand() > 0.35
        ? `rgba(74, 72, 68, ${0.15 + rand() * 0.22})`
        : `rgba(122, 108, 90, ${0.14 + rand() * 0.18})`;
    aCtx.lineWidth = 1.2 + rand() * 2.4;
    aCtx.lineCap = 'round';
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.quadraticCurveTo(
      (x + x2) * 0.5 + (rand() - 0.5) * 5,
      (y + y2) * 0.5 + (rand() - 0.5) * 5,
      x2,
      y2,
    );
    aCtx.stroke();

    rCtx.strokeStyle = 'rgba(210, 210, 210, 0.58)';
    rCtx.lineWidth = 2.6 + rand() * 2.0;
    rCtx.lineCap = 'round';
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x2, y2);
    rCtx.stroke();
  }

  // Тонкие острые царапины (в bump + roughness + albedo)
  for (let i = 0; i < 48; i += 1) {
    const x = cx + (rand() - 0.5) * size * 0.66;
    const y = cy + (rand() - 0.45) * size * 0.72;
    const len = 7 + rand() * 24;
    const ang = rand() * Math.PI;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;

    aCtx.strokeStyle = `rgba(88, 84, 78, ${0.22 + rand() * 0.26})`;
    aCtx.lineWidth = 0.75 + rand() * 0.7;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x2, y2);
    aCtx.stroke();

    bCtx.strokeStyle = 'rgba(34, 34, 34, 0.68)';
    bCtx.lineWidth = 1.1;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();

    rCtx.strokeStyle = 'rgba(225, 225, 225, 0.7)';
    rCtx.lineWidth = 1.5;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x2, y2);
    rCtx.stroke();
  }

  // Аккуратный лобовой знак-маркировка службы ОТ на переднем щитке (v ~ 0.74)
  const badgeY = size * 0.735;
  aCtx.save();
  aCtx.translate(cx, badgeY);
  aCtx.strokeStyle = 'rgba(28, 66, 110, 0.72)';
  aCtx.fillStyle = 'rgba(28, 66, 110, 0.10)';
  aCtx.lineWidth = 2.2;
  aCtx.beginPath();
  aCtx.moveTo(0, -18);
  aCtx.lineTo(20, -10);
  aCtx.lineTo(16, 12);
  aCtx.lineTo(0, 21);
  aCtx.lineTo(-16, 12);
  aCtx.lineTo(-20, -10);
  aCtx.closePath();
  aCtx.fill();
  aCtx.stroke();

  aCtx.fillStyle = 'rgba(24, 58, 98, 0.84)';
  aCtx.font = '700 13px system-ui, sans-serif';
  aCtx.textAlign = 'center';
  aCtx.textBaseline = 'middle';
  aCtx.fillText('ОТ', 0, -1);

  aCtx.fillStyle = 'rgba(58, 64, 74, 0.65)';
  aCtx.font = '600 7.5px monospace';
  aCtx.fillText('ТР ТС 019/2011', 0, 31);
  aCtx.restore();

  // Потёртость на кромке переднего козырька
  aCtx.strokeStyle = 'rgba(92, 86, 78, 0.28)';
  aCtx.lineWidth = 5;
  aCtx.beginPath();
  aCtx.arc(cx, size * 0.66, size * 0.25, Math.PI * 0.24, Math.PI * 0.76);
  aCtx.stroke();

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = 4;
  roughnessMap.needsUpdate = true;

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

export function createBookPageEdgesTexture(size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = '#cfc3ad';
  ctx.fillRect(0, 0, size, size);

  let seed = 3301;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y += 2) {
    const dark = rand() > 0.44;
    ctx.fillStyle = dark
      ? `rgba(92, 76, 58, ${0.16 + rand() * 0.28})`
      : `rgba(242, 234, 218, ${0.24 + rand() * 0.24})`;
    ctx.fillRect(0, y, size, 1);
  }

  for (let i = 0; i < 42; i += 1) {
    const y = rand() * size;
    ctx.fillStyle = 'rgba(66, 52, 38, 0.24)';
    ctx.fillRect(0, y, size, 1.4);
  }

  const edgeGrad = ctx.createLinearGradient(0, 0, 0, size);
  edgeGrad.addColorStop(0, 'rgba(34, 26, 18, 0.28)');
  edgeGrad.addColorStop(0.14, 'rgba(34, 26, 18, 0)');
  edgeGrad.addColorStop(0.86, 'rgba(34, 26, 18, 0)');
  edgeGrad.addColorStop(1, 'rgba(34, 26, 18, 0.3)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, size, size);

  const tex = configureRepeat(new THREE.CanvasTexture(canvas), 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTabletScreenTexture(
  status: 'alert' | 'resolved' = 'alert',
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 384);

  const bg = ctx.createLinearGradient(0, 0, 512, 384);
  bg.addColorStop(0, '#07131e');
  bg.addColorStop(0.55, '#0b1b29');
  bg.addColorStop(1, '#07111a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 384);

  const accent = status === 'resolved' ? '#3fd293' : '#f0b85c';
  const accentSoft = status === 'resolved' ? 'rgba(63, 210, 147, 0.16)' : 'rgba(240, 184, 92, 0.16)';

  ctx.strokeStyle = 'rgba(130, 190, 240, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 24; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 54);
    ctx.lineTo(x, 344);
    ctx.stroke();
  }
  for (let y = 64; y < 350; y += 32) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(496, y);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(12, 26, 40, 0.92)';
  ctx.fillRect(0, 0, 512, 52);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 50, 512, 2);

  ctx.fillStyle = '#f2f6fc';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('СУОТ · МОНИТОРИНГ УЧАСТКА', 20, 32);

  ctx.fillStyle = accentSoft;
  ctx.fillRect(348, 12, 144, 28);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(348, 12, 144, 28);
  ctx.fillStyle = accent;
  ctx.font = '700 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(status === 'resolved' ? 'ДОПУСК ОТКРЫТ' : 'ИДЁТ ПРОВЕРКА', 420, 30);

  ctx.fillStyle = 'rgba(10, 22, 34, 0.84)';
  ctx.fillRect(20, 68, 222, 258);
  ctx.strokeStyle = 'rgba(120, 188, 245, 0.34)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(20, 68, 222, 258);

  ctx.fillStyle = '#9ec4e6';
  ctx.font = '700 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('КАРТА ОПАСНЫХ ФАКТОРОВ', 34, 92);

  ctx.strokeStyle = '#5bb8ff';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(36, 108, 190, 126);

  ctx.fillStyle = accentSoft;
  ctx.fillRect(116, 122, 96, 94);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(116, 122, 96, 94);

  ctx.fillStyle = accent;
  ctx.font = '700 12px monospace';
  ctx.fillText('ЗОНА № 2', 132, 174);

  ctx.fillStyle = '#b7cde0';
  ctx.font = '500 12px system-ui, sans-serif';
  ctx.fillText('Уровень риска: контролируемый', 34, 264);
  ctx.fillText('Класс условий труда: 2 / 3.1', 34, 286);
  ctx.fillText('Норматив: ПП РФ № 2464', 34, 308);

  const items = [
    { label: '01 · Осмотр зоны работ', done: true },
    { label: '02 · Контроль СИЗ и каски', done: status === 'resolved' },
    { label: '03 · Инструктаж и допуск', done: true },
    { label: '04 · Доклад руководителю', done: status === 'resolved' },
  ];

  items.forEach((item, idx) => {
    const y = 68 + idx * 66;
    ctx.fillStyle = 'rgba(10, 22, 34, 0.88)';
    ctx.fillRect(256, y, 236, 56);
    ctx.strokeStyle = item.done ? 'rgba(63, 210, 147, 0.55)' : 'rgba(240, 184, 92, 0.48)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(256, y, 236, 56);

    ctx.fillStyle = item.done ? '#3fd293' : '#f0b85c';
    ctx.beginPath();
    ctx.arc(276, y + 28, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#eef4fb';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(item.label, 292, y + 24);

    ctx.fillStyle = item.done ? '#7de4b6' : '#f7cf86';
    ctx.font = '500 11px monospace';
    ctx.fillText(item.done ? 'ПОДТВЕРЖДЕНО' : 'ТРЕБУЕТ ДЕЙСТВИЯ', 292, y + 43);
  });

  ctx.fillStyle = 'rgba(12, 26, 40, 0.92)';
  ctx.fillRect(0, 344, 512, 40);
  ctx.fillStyle = '#89a7c2';
  ctx.font = '500 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SAFETY UNIVERSE · ПП № 2464', 20, 368);
  ctx.textAlign = 'right';
  ctx.fillStyle = accent;
  ctx.fillText('ONLINE', 492, 368);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Разворот раскрытого журнала регистрации инструктажей с мягкой тонированной бумагой
 * (не уходит в пересвет под тёплой лампой, чётко читаются графы, рукопись и печать).
 */
export function createOpenJournalTexture(): THREE.CanvasTexture {
  const W = 1280;
  const H = 640;
  const [canvas, ctx] = createCanvas(W, H);

  const creaseX = Math.round(W * 0.485);

  const paperGrad = ctx.createLinearGradient(0, 0, W, 0);
  paperGrad.addColorStop(0, '#c6ba9f');
  paperGrad.addColorStop(0.05, '#d8cdb6');
  paperGrad.addColorStop(0.36, '#dfd5c0');
  paperGrad.addColorStop(0.455, '#c5b89e');
  paperGrad.addColorStop(0.485, '#685e4c');
  paperGrad.addColorStop(0.515, '#bfb297');
  paperGrad.addColorStop(0.6, '#e2d9c5');
  paperGrad.addColorStop(0.94, '#d6cab2');
  paperGrad.addColorStop(1, '#c1b499');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, W, H);

  const vShade = ctx.createLinearGradient(0, 0, 0, H);
  vShade.addColorStop(0, 'rgba(72, 58, 40, 0.16)');
  vShade.addColorStop(0.08, 'rgba(72, 58, 40, 0)');
  vShade.addColorStop(0.92, 'rgba(72, 58, 40, 0)');
  vShade.addColorStop(1, 'rgba(72, 58, 40, 0.18)');
  ctx.fillStyle = vShade;
  ctx.fillRect(0, 0, W, H);

  let seed = 8827;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 2400; i += 1) {
    const x = rand() * W;
    const y = rand() * H;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(98, 82, 58, 0.065)' : 'rgba(255, 248, 232, 0.06)';
    ctx.fillRect(x, y, 2 + rand() * 8, 1.2);
  }

  ctx.strokeStyle = 'rgba(58, 48, 36, 0.62)';
  ctx.lineWidth = 2;
  for (const sy of [96, 174, 318, 464, 542]) {
    ctx.beginPath();
    ctx.moveTo(creaseX, sy);
    ctx.lineTo(creaseX, sy + 24);
    ctx.stroke();
  }

  const dates = ['06.11.26', '11.11.26', '14.11.26', '19.11.26', '24.11.26', '28.11.26', '02.12.26', '04.12.26'];
  const kinds = ['Первичн.', 'Повторн.', 'Повторн.', 'Внеплан.', 'Целевой', 'Повторн.', 'Первичн.', 'Повторн.'];
  const iots = ['ИОТ-04', 'ИОТ-12', 'ИОТ-12', 'Пр. №18', 'НД-14', 'ИОТ-07', 'ИОТ-04', 'ИОТ-09'];

  const drawHandwriting = (sx: number, sy: number, width: number, rowSeed: number, ink: string) => {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    let x = sx;
    let stepIdx = 0;
    while (x < sx + width) {
      const step = 4.5 + ((rowSeed + stepIdx * 7) % 5);
      x = Math.min(sx + width, x + step);
      const wave =
        Math.sin(x * 0.36 + rowSeed * 2.3) * 4.4 +
        Math.cos(x * 0.78 - rowSeed) * 2.2;
      const ascender = stepIdx % 7 === 2 ? -5.5 : stepIdx % 9 === 5 ? 3.5 : 0;
      ctx.lineTo(x, sy + wave + ascender);
      stepIdx += 1;
    }
    ctx.stroke();
  };

  const drawSignature = (cx: number, cy: number, rowSeed: number) => {
    ctx.strokeStyle = '#15376e';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + 4);
    ctx.bezierCurveTo(
      cx - 8,
      cy - 12 + (rowSeed % 4),
      cx + 4,
      cy + 10 - (rowSeed % 3),
      cx + 12,
      cy - 6,
    );
    ctx.quadraticCurveTo(cx + 18, cy + 2, cx + 26, cy - 2);
    ctx.stroke();
  };

  const drawPage = (leftX: number, pageW: number, isRight: boolean) => {
    const centerX = leftX + pageW * 0.5;
    ctx.fillStyle = '#181e26';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isRight ? 'РЕГИСТРАЦИЯ ИНСТРУКТАЖА НА РАБОЧЕМ МЕСТЕ' : 'ЖУРНАЛ РЕГИСТРАЦИИ ИНСТРУКТАЖЕЙ',
      centerX,
      50,
    );

    ctx.font = '500 12px system-ui, sans-serif';
    ctx.fillStyle = '#3f4854';
    ctx.fillText(
      isRight
        ? 'Подразделение: Инженерно-техническая служба · ПП РФ № 2464'
        : 'Охрана труда · Первичный · Повторный · Внеплановый · Целевой',
      centerX,
      72,
    );

    const tableX = leftX + 26;
    const tableY = 92;
    const tableW = pageW - 52;
    const tableH = 492;

    ctx.strokeStyle = '#475160';
    ctx.lineWidth = 1.7;
    ctx.strokeRect(tableX, tableY, tableW, tableH);

    const colRatios = isRight ? [0.22, 0.44, 0.72, 0.86] : [0.16, 0.52, 0.78];
    const colXs = colRatios.map((r) => tableX + Math.round(tableW * r));

    for (const cx of colXs) {
      ctx.beginPath();
      ctx.moveTo(cx, tableY);
      ctx.lineTo(cx, tableY + tableH);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(28, 36, 46, 0.11)';
    ctx.fillRect(tableX, tableY, tableW, 42);

    ctx.fillStyle = '#161d26';
    ctx.font = '700 11.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    if (!isRight) {
      ctx.fillText('Дата', tableX + 12, tableY + 26);
      ctx.fillText('ФИО инструктируемого', (colXs[0] ?? 0) + 10, tableY + 26);
      ctx.fillText('Профессия', (colXs[1] ?? 0) + 10, tableY + 26);
      ctx.fillText('Вид', (colXs[2] ?? 0) + 10, tableY + 26);
    } else {
      ctx.fillText('№ ИОТ / причина', tableX + 8, tableY + 26);
      ctx.fillText('Инструктирующий', (colXs[0] ?? 0) + 8, tableY + 26);
      ctx.fillText('Допуск / отметка', (colXs[1] ?? 0) + 8, tableY + 26);
      ctx.fillText('Подп. 1', (colXs[2] ?? 0) + 6, tableY + 26);
      ctx.fillText('Подп. 2', (colXs[3] ?? 0) + 6, tableY + 26);
    }

    const rowCount = 12;
    const rowH = (tableH - 42) / rowCount;

    for (let r = 0; r < rowCount; r += 1) {
      const yLine = tableY + 42 + (r + 1) * rowH;
      ctx.strokeStyle = 'rgba(74, 84, 98, 0.52)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(tableX, yLine);
      ctx.lineTo(tableX + tableW, yLine);
      ctx.stroke();

      if (r < dates.length) {
        const textY = yLine - 12;
        const ink = r % 3 === 0 ? '#163569' : '#1d427d';

        if (!isRight) {
          ctx.fillStyle = ink;
          ctx.font = '600 12px monospace';
          ctx.textAlign = 'left';
          ctx.fillText(dates[r] ?? '', tableX + 8, textY + 2);
          drawHandwriting((colXs[0] ?? 0) + 10, textY - 2, 148 + (r % 3) * 14, r * 3 + 1, ink);
          drawHandwriting((colXs[1] ?? 0) + 10, textY - 2, 92 + (r % 2) * 16, r * 5 + 2, ink);
          ctx.font = '500 11.5px system-ui, sans-serif';
          ctx.fillText(kinds[r] ?? '', (colXs[2] ?? 0) + 8, textY + 2);
        } else {
          ctx.fillStyle = ink;
          ctx.font = '600 12px monospace';
          ctx.textAlign = 'left';
          ctx.fillText(iots[r] ?? '', tableX + 10, textY + 2);
          drawHandwriting((colXs[0] ?? 0) + 8, textY - 2, 86 + (r % 3) * 10, r * 7 + 3, ink);
          drawHandwriting((colXs[1] ?? 0) + 8, textY - 2, 118 + (r % 2) * 18, r * 4 + 5, ink);
          drawSignature((colXs[2] ?? 0) + 28, textY - 1, r + 2);
          drawSignature((colXs[3] ?? 0) + 28, textY - 1, r + 9);
        }
      }
    }

    ctx.fillStyle = '#555d69';
    ctx.font = '500 11px monospace';
    ctx.textAlign = isRight ? 'right' : 'left';
    ctx.fillText(isRight ? 'стр. 25' : 'стр. 24', isRight ? tableX + tableW : tableX, H - 22);
  };

  drawPage(18, creaseX - 30, false);
  drawPage(creaseX + 18, W - creaseX - 36, true);

  ctx.save();
  ctx.translate(154, 520);
  ctx.rotate(-0.18);
  ctx.strokeStyle = 'rgba(30, 68, 134, 0.42)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(30, 68, 134, 0.44)';
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('СЛУЖБА ОТ', 0, -4);
  ctx.font = '600 8px monospace';
  ctx.fillText('ПРОШНУРОВАНО', 0, 10);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createJournalCoverTexture(
  title: string,
  subtitle: string,
  baseHex = '#142336',
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 640);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 640);

  let seed = 6123;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1400; i += 1) {
    const x = rand() * 512;
    const y = rand() * 640;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 255, 255, 0.025)' : 'rgba(0, 0, 0, 0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  const spineGrad = ctx.createLinearGradient(0, 0, 56, 0);
  spineGrad.addColorStop(0, 'rgba(0, 0, 0, 0.48)');
  spineGrad.addColorStop(0.65, 'rgba(255, 255, 255, 0.06)');
  spineGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 56, 640);

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(42, 0);
  ctx.lineTo(42, 640);
  ctx.stroke();

  ctx.strokeStyle = '#dca956';
  ctx.lineWidth = 4;
  ctx.strokeRect(58, 32, 422, 576);
  ctx.strokeStyle = 'rgba(220, 169, 86, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(70, 44, 398, 552);

  ctx.fillStyle = '#f2ca79';
  ctx.textAlign = 'center';
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText('ОХРАНА ТРУДА', 269, 165);

  ctx.fillStyle = '#f5f7fb';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.fillText(title, 269, 285);

  ctx.fillStyle = '#b9c7d8';
  ctx.font = '500 19px system-ui, sans-serif';
  ctx.fillText(subtitle, 269, 332);

  ctx.fillStyle = 'rgba(220, 169, 86, 0.75)';
  ctx.fillRect(169, 420, 200, 2);

  ctx.font = '500 15px monospace';
  ctx.fillText('SAFETY UNIVERSE · ПП РФ № 2464', 269, 540);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createWorksitePlanTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 384);

  const bg = ctx.createLinearGradient(0, 0, 512, 384);
  bg.addColorStop(0, '#102033');
  bg.addColorStop(1, '#162b42');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 384);

  ctx.strokeStyle = 'rgba(116, 182, 245, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 512; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 384);
    ctx.stroke();
  }
  for (let y = 0; y <= 384; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#84c9ff';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(18, 18, 476, 348);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(24, 24, 464, 336);

  ctx.strokeStyle = 'rgba(140, 204, 255, 0.78)';
  ctx.lineWidth = 2;
  ctx.strokeRect(54, 74, 224, 178);
  ctx.strokeRect(72, 92, 82, 58);
  ctx.strokeRect(172, 92, 88, 58);
  ctx.strokeRect(72, 168, 188, 66);

  ctx.fillStyle = 'rgba(240, 178, 58, 0.22)';
  ctx.fillRect(300, 82, 158, 162);
  ctx.strokeStyle = 'rgba(240, 178, 58, 0.45)';
  ctx.lineWidth = 1.5;
  for (let d = -160; d < 220; d += 18) {
    ctx.beginPath();
    ctx.moveTo(Math.max(300, 300 + d), Math.max(82, 82 - d));
    ctx.lineTo(Math.min(458, 300 + d + 162), Math.min(244, 82 + 162 - d));
    ctx.stroke();
  }
  ctx.strokeStyle = '#f3b744';
  ctx.lineWidth = 3;
  ctx.strokeRect(300, 82, 158, 162);

  ctx.fillStyle = '#ffe7ad';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('СХЕМА ОПАСНЫХ ЗОН УЧАСТКА · МАСШТАБ 1:50', 36, 52);

  ctx.fillStyle = '#122236';
  ctx.fillRect(312, 146, 134, 32);
  ctx.fillStyle = '#ffe5a8';
  ctx.font = '700 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ЗОНА МОНТАЖА', 379, 166);

  ctx.strokeStyle = 'rgba(140, 204, 255, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(54, 274, 404, 68);
  ctx.fillStyle = '#b4d6f4';
  ctx.font = '600 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('ОГРАЖДЕНИЕ: ИНВЕНТАРНОЕ  |  ПРОХОД: 1.5 М', 68, 302);
  ctx.fillText('СИЗ: КАСКА, ОЧКИ, ЖИЛЕТ  |  НАРЯД-ДОПУСК № 14', 68, 326);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createBrushedMetalTextures(size = 256): PbrTextureSet {
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);

  aCtx.fillStyle = '#4e5b6a';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#727272';
  rCtx.fillRect(0, 0, size, size);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 720; i += 1) {
    const y = rand() * size;
    const h = 0.8 + rand() * 1.4;
    const alpha = 0.045 + rand() * 0.085;
    const light = rand() > 0.5;
    aCtx.fillStyle = light ? `rgba(232,240,248,${alpha})` : `rgba(16,22,30,${alpha})`;
    aCtx.fillRect(0, y, size, h);

    bCtx.fillStyle = light ? 'rgba(156,156,156,0.22)' : 'rgba(98,98,98,0.24)';
    bCtx.fillRect(0, y, size, h);

    rCtx.fillStyle = light ? 'rgba(92,92,92,0.24)' : 'rgba(146,146,146,0.24)';
    rCtx.fillRect(0, y, size, h);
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

  const tex = configureRepeat(new THREE.CanvasTexture(canvas), 2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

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

export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x111824);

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

  addLightPanel([0, 13, 0], [18, 18], 0xffeacc);
  addLightPanel([14, 5, 6], [10, 8], 0xffc878);
  addLightPanel([-14, 6, -4], [12, 8], 0x73aef0);
  addLightPanel([0, -10, 0], [18, 18], 0x101824);

  const renderTarget = pmrem.fromScene(envScene, 0.04);

  panelGeo.dispose();
  for (const m of createdMaterials) {
    m.dispose();
  }
  pmrem.dispose();

  return renderTarget;
}
