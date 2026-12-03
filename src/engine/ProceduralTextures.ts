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

  aCtx.fillStyle = '#252c36';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#bcbcbc';
  rCtx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 360; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const radius = 10 + rand() * 36;
    const bright = rand() > 0.5;
    aCtx.fillStyle = bright ? 'rgba(200, 210, 224, 0.03)' : 'rgba(8, 11, 16, 0.06)';
    aCtx.beginPath();
    aCtx.arc(x, y, radius, 0, Math.PI * 2);
    aCtx.fill();
  }

  for (let i = 0; i < 2400; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2;
    const v = Math.floor(105 + rand() * 50);
    bCtx.fillStyle = `rgba(${v},${v},${v},0.32)`;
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

/**
 * Благородное тёмное дерево (орех / моренный дуб) для столешницы кабинета специалиста.
 */
export function createDarkWoodTextures(size = 512): PbrTextureSet {
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);

  aCtx.fillStyle = '#2d1e15';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#787878';
  rCtx.fillRect(0, 0, size, size);

  let seed = 7711;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Продольные волокна древесины с мягкими годовыми волнами
  for (let i = 0; i < 420; i += 1) {
    const yBase = rand() * size;
    const amp = 2 + rand() * 9;
    const freq = 0.008 + rand() * 0.016;
    const phase = rand() * Math.PI * 2;
    const light = rand() > 0.45;

    aCtx.strokeStyle = light
      ? `rgba(116, 78, 48, ${0.06 + rand() * 0.14})`
      : `rgba(16, 10, 6, ${0.12 + rand() * 0.2})`;
    aCtx.lineWidth = 1 + rand() * 2.8;
    aCtx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const y = yBase + Math.sin(x * freq + phase) * amp;
      if (x === 0) aCtx.moveTo(x, y);
      else aCtx.lineTo(x, y);
    }
    aCtx.stroke();

    bCtx.strokeStyle = light ? 'rgba(155,155,155,0.22)' : 'rgba(95,95,95,0.25)';
    bCtx.lineWidth = 1.2;
    bCtx.beginPath();
    for (let x = 0; x <= size; x += 24) {
      const y = yBase + Math.sin(x * freq + phase) * amp;
      if (x === 0) bCtx.moveTo(x, y);
      else bCtx.lineTo(x, y);
    }
    bCtx.stroke();

    rCtx.strokeStyle = light ? 'rgba(95,95,95,0.16)' : 'rgba(135,135,135,0.18)';
    rCtx.lineWidth = 2;
    rCtx.stroke();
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

/**
 * Разворот раскрытого «Журнала регистрации инструктажа на рабочем месте» (кириллица, графы, подписи).
 */
export function createOpenJournalTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(1024, 512);

  // Тёплая плотная бумага страниц
  const bg = ctx.createLinearGradient(0, 0, 1024, 0);
  bg.addColorStop(0, '#ebe3d3');
  bg.addColorStop(0.47, '#f5efe2');
  bg.addColorStop(0.5, '#bfb5a2'); // Тень переплёта посередине
  bg.addColorStop(0.53, '#f5efe2');
  bg.addColorStop(1, '#e8dfd0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  const drawPage = (offsetX: number, isRight: boolean) => {
    ctx.fillStyle = '#1f2630';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isRight ? 'РЕГИСТРАЦИЯ ИНСТРУКТАЖА НА РАБОЧЕМ МЕСТЕ' : 'ЖУРНАЛ РЕГИСТРАЦИИ ИНСТРУКТАЖЕЙ',
      offsetX + 240,
      46,
    );

    ctx.font = '500 12px system-ui, sans-serif';
    ctx.fillStyle = '#475262';
    ctx.fillText(
      isRight ? 'Подразделение: Инженерно-техническая служба' : 'Охрана труда · Первичный / Повторный / Внеплановый',
      offsetX + 240,
      68,
    );

    // Таблица журнала
    const tableX = offsetX + 28;
    const tableY = 88;
    const tableW = 424;
    const tableH = 386;

    ctx.strokeStyle = '#6c7786';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(tableX, tableY, tableW, tableH);

    const colXs = isRight
      ? [tableX + 110, tableX + 235, tableX + 335]
      : [tableX + 76, tableX + 230, tableX + 340];

    for (const cx of colXs) {
      ctx.beginPath();
      ctx.moveTo(cx, tableY);
      ctx.lineTo(cx, tableY + tableH);
      ctx.stroke();
    }

    // Заголовки граф
    ctx.fillStyle = 'rgba(31, 38, 48, 0.08)';
    ctx.fillRect(tableX, tableY, tableW, 34);

    ctx.fillStyle = '#202833';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    if (!isRight) {
      ctx.fillText('Дата', tableX + 14, tableY + 21);
      ctx.fillText('ФИО инструктируемого', tableX + 86, tableY + 21);
      ctx.fillText('Профессия', tableX + 240, tableY + 21);
      ctx.fillText('Вид', tableX + 352, tableY + 21);
    } else {
      ctx.fillText('Причина / № ИОТ', tableX + 8, tableY + 21);
      ctx.fillText('Инструктирующий', tableX + 118, tableY + 21);
      ctx.fillText('Подпись 1', tableX + 246, tableY + 21);
      ctx.fillText('Подпись 2', tableX + 344, tableY + 21);
    }

    // Строки записей и имитация рукописных подписей синей ручкой
    for (let r = 1; r <= 11; r += 1) {
      const y = tableY + 34 + r * 32;
      ctx.strokeStyle = 'rgba(92, 104, 120, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tableX, y);
      ctx.lineTo(tableX + tableW, y);
      ctx.stroke();

      if (r <= 7) {
        ctx.strokeStyle = '#1b4785';
        ctx.lineWidth = 1.6;
        const baseY = y - 11;

        // Рукописные штрихи записей
        const segments = isRight
          ? [
              [tableX + 12, 74],
              [tableX + 120, 96],
              [tableX + 248, 62],
              [tableX + 348, 56],
            ]
          : [
              [tableX + 10, 52],
              [tableX + 86, 125],
              [tableX + 240, 82],
              [tableX + 350, 54],
            ];

        for (const seg of segments) {
          const sx = seg[0] ?? 0;
          const sw = seg[1] ?? 40;
          ctx.beginPath();
          ctx.moveTo(sx, baseY);
          for (let dx = 4; dx <= sw; dx += 6) {
            const wave = Math.sin(dx * 0.45 + r * 2.1 + sx) * 3.8;
            ctx.lineTo(sx + dx, baseY + wave);
          }
          ctx.stroke();
        }
      }
    }
  };

  drawPage(12, false);
  drawPage(524, true);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Обложка закрытого журнала по охране труда (тёмно-синий коленкор + золотое тиснение).
 */
export function createJournalCoverTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 640);

  ctx.fillStyle = '#162538';
  ctx.fillRect(0, 0, 512, 640);

  // Тиснёная золотая рамка
  ctx.strokeStyle = '#d9a95b';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, 456, 584);
  ctx.strokeStyle = 'rgba(217, 169, 91, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(40, 40, 432, 560);

  ctx.fillStyle = '#f0c878';
  ctx.textAlign = 'center';
  ctx.font = '700 32px system-ui, sans-serif';
  ctx.fillText('ОХРАНА ТРУДА', 256, 165);

  ctx.fillStyle = '#f4f6fa';
  ctx.font = '700 28px system-ui, sans-serif';
  ctx.fillText(title, 256, 285);

  ctx.fillStyle = '#b9c6d6';
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 332);

  ctx.fillStyle = 'rgba(217, 169, 91, 0.72)';
  ctx.fillRect(156, 420, 200, 2);

  ctx.font = '500 16px monospace';
  ctx.fillText('SAFETY UNIVERSE · ГОСТ', 256, 540);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Инженерная схема производственного участка на столе (интерактивный объект obj-barrier).
 */
export function createWorksitePlanTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 384);

  ctx.fillStyle = '#122236';
  ctx.fillRect(0, 0, 512, 384);

  // Чертёжная сетка
  ctx.strokeStyle = 'rgba(110, 175, 240, 0.16)';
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

  // Рамка и контуры зоны монтажа
  ctx.strokeStyle = '#7ec4ff';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(20, 20, 472, 344);
  ctx.strokeRect(64, 72, 220, 170);

  // Опасная зона с янтарной штриховкой
  ctx.fillStyle = 'rgba(240, 178, 58, 0.24)';
  ctx.fillRect(306, 86, 146, 146);
  ctx.strokeStyle = '#f0b23a';
  ctx.lineWidth = 3;
  ctx.strokeRect(306, 86, 146, 146);

  ctx.fillStyle = '#ffe5a8';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('СХЕМА ОПАСНЫХ ЗОН УЧАСТКА', 40, 52);
  ctx.font = '700 14px monospace';
  ctx.fillText('ЗОНА МОНТАЖА', 318, 164);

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

  for (let i = 0; i < 600; i += 1) {
    const y = rand() * size;
    const alpha = 0.045 + rand() * 0.085;
    const light = rand() > 0.5;
    aCtx.fillStyle = light ? `rgba(230,238,248,${alpha})` : `rgba(18,24,32,${alpha})`;
    aCtx.fillRect(0, y, size, 1 + rand() * 1.5);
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
