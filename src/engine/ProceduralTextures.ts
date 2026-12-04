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

  aCtx.fillStyle = '#2b1c13';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#7e7e7e';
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
    aCtx.fillStyle = shade > 0 ? `rgba(130, 86, 52, ${shade * 0.006})` : `rgba(8, 4, 2, ${-shade * 0.008})`;
    aCtx.fillRect(0, y0, size, plankH);

    aCtx.fillStyle = 'rgba(10, 6, 4, 0.42)';
    aCtx.fillRect(0, y0, size, 2);
    bCtx.fillStyle = 'rgba(36, 36, 36, 0.72)';
    bCtx.fillRect(0, y0, size, 2);
    rCtx.fillStyle = 'rgba(190, 190, 190, 0.65)';
    rCtx.fillRect(0, y0, size, 2);
  }

  for (let i = 0; i < 520; i += 1) {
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
      ? `rgba(132, 86, 52, ${0.06 + rand() * 0.14})`
      : `rgba(14, 8, 5, ${0.14 + rand() * 0.24})`;
    aCtx.lineWidth = lw;
    traceWave(aCtx, 12);

    bCtx.strokeStyle = light ? 'rgba(168,168,168,0.28)' : 'rgba(78,78,78,0.34)';
    bCtx.lineWidth = lw * 0.85;
    traceWave(bCtx, 16);

    rCtx.strokeStyle = light ? 'rgba(92,92,92,0.24)' : 'rgba(162,162,162,0.28)';
    rCtx.lineWidth = lw * 1.1;
    traceWave(rCtx, 16);
  }

  for (let i = 0; i < 1600; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 4 + rand() * 14;
    aCtx.fillStyle = 'rgba(12, 7, 4, 0.22)';
    aCtx.fillRect(x, y, w, 1);
    bCtx.fillStyle = 'rgba(56, 56, 56, 0.36)';
    bCtx.fillRect(x, y, w, 1);
    rCtx.fillStyle = 'rgba(184, 184, 184, 0.32)';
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

  aCtx.fillStyle = '#171c25';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#767676';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#9a9a9a';
  rCtx.fillRect(0, 0, size, size);

  let seed = 9137;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1800; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.4 + rand() * 2.6;
    const shade = Math.floor(20 + rand() * 14);
    aCtx.fillStyle = `rgba(${shade}, ${shade + 5}, ${shade + 12}, 0.55)`;
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();

    const bv = Math.floor(132 + rand() * 54);
    bCtx.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.45)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bCtx.fill();

    const rv = Math.floor(118 + rand() * 44);
    rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.35)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();
  }

  for (let i = 0; i < 180; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 10 + rand() * 26;
    const ang = rand() * Math.PI;
    bCtx.strokeStyle = 'rgba(54, 54, 54, 0.34)';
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

export function createHelmetTextures(size = 256): PbrTextureSet {
  const [albedoCanvas, aCtx] = createCanvas(size);
  const [bumpCanvas, bCtx] = createCanvas(size);
  const [roughCanvas, rCtx] = createCanvas(size);

  aCtx.fillStyle = '#efa926';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#4a4a4a';
  rCtx.fillRect(0, 0, size, size);

  let seed = 5521;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1200; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 1.4;
    const v = Math.floor(118 + rand() * 20);
    bCtx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.22)`;
    bCtx.fillRect(x, y, r, r);

    const rv = Math.floor(62 + rand() * 28);
    rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.25)`;
    rCtx.fillRect(x, y, r * 1.4, r * 1.4);
  }

  for (let i = 0; i < 65; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 24;
    const ang = rand() * Math.PI;
    aCtx.strokeStyle = 'rgba(255, 224, 148, 0.08)';
    aCtx.lineWidth = 0.9;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    aCtx.stroke();

    rCtx.strokeStyle = 'rgba(130, 130, 130, 0.26)';
    rCtx.lineWidth = 1.2;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rCtx.stroke();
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

export function createBookPageEdgesTexture(size = 256): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = '#ddd3be';
  ctx.fillRect(0, 0, size, size);

  let seed = 3301;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y += 3) {
    const dark = rand() > 0.45;
    ctx.fillStyle = dark
      ? `rgba(116, 102, 82, ${0.14 + rand() * 0.22})`
      : `rgba(252, 246, 232, ${0.22 + rand() * 0.22})`;
    ctx.fillRect(0, y, size, 1 + (y % 2));
  }

  const edgeGrad = ctx.createLinearGradient(0, 0, 0, size);
  edgeGrad.addColorStop(0, 'rgba(40, 32, 22, 0.22)');
  edgeGrad.addColorStop(0.15, 'rgba(40, 32, 22, 0)');
  edgeGrad.addColorStop(0.85, 'rgba(40, 32, 22, 0)');
  edgeGrad.addColorStop(1, 'rgba(40, 32, 22, 0.24)');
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
  ctx.fillText('SAFETY UNIVERSE · ПП № 2464 (РЕД. 805)', 20, 368);
  ctx.textAlign = 'right';
  ctx.fillStyle = accent;
  ctx.fillText('ONLINE', 492, 368);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createOpenJournalTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(1024, 512);

  const bg = ctx.createLinearGradient(0, 0, 1024, 0);
  bg.addColorStop(0, '#e3d9c6');
  bg.addColorStop(0.06, '#f2ebdc');
  bg.addColorStop(0.45, '#f6f0e3');
  bg.addColorStop(0.5, '#ada28d');
  bg.addColorStop(0.55, '#f6f0e3');
  bg.addColorStop(0.94, '#f2ebdc');
  bg.addColorStop(1, '#e0d5c1');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 900; i += 1) {
    const x = rand() * 1024;
    const y = rand() * 512;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(110, 96, 74, 0.05)' : 'rgba(255, 252, 245, 0.07)';
    ctx.fillRect(x, y, 2 + rand() * 6, 1.5);
  }

  const drawPage = (offsetX: number, isRight: boolean) => {
    ctx.fillStyle = '#1b222c';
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
      isRight
        ? 'Подразделение: Инженерно-техническая служба · ПП РФ № 2464'
        : 'Охрана труда · Первичный / Повторный / Внеплановый / Целевой',
      offsetX + 240,
      68,
    );

    const tableX = offsetX + 28;
    const tableY = 88;
    const tableW = 424;
    const tableH = 386;

    ctx.strokeStyle = '#5f6a79';
    ctx.lineWidth = 1.5;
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

    ctx.fillStyle = 'rgba(31, 38, 48, 0.09)';
    ctx.fillRect(tableX, tableY, tableW, 34);

    ctx.fillStyle = '#1d2530';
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

    for (let r = 1; r <= 11; r += 1) {
      const y = tableY + 34 + r * 32;
      ctx.strokeStyle = 'rgba(92, 104, 120, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tableX, y);
      ctx.lineTo(tableX + tableW, y);
      ctx.stroke();

      if (r <= 7) {
        ctx.strokeStyle = '#194482';
        ctx.lineWidth = 1.6;
        const baseY = y - 11;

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
  rCtx.fillStyle = '#686868';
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

    rCtx.fillStyle = light ? 'rgba(84,84,84,0.24)' : 'rgba(136,136,136,0.24)';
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
