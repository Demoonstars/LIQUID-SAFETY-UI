import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QUALITY_PROFILES } from '../../src/core/config/qualityProfiles';
import { QualityManager } from '../../src/engine/QualityManager';
import { ResourceRegistry } from '../../src/engine/ResourceRegistry';
import { HubScene } from '../../src/scenes/HubScene';
import { IndustrialScene } from '../../src/scenes/IndustrialScene';

vi.mock('@/engine/ProceduralTextures', () => {
  const createTex = () => new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const createPbrSet = () => {
    const map = createTex();
    const bumpMap = createTex();
    const roughnessMap = createTex();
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
  };

  return {
    createDarkWoodTextures: () => createPbrSet(),
    createArchitecturalConcreteTextures: () => createPbrSet(),
    createBrushedMetalTextures: () => createPbrSet(),
    createLeatherTextures: () => createPbrSet(),
    createHelmetTextures: () => createPbrSet(),
    createBookPageEdgesTexture: () => createTex(),
    createTabletScreenTexture: () => createTex(),
    createOpenJournalTexture: () => createTex(),
    createJournalCoverTexture: () => createTex(),
    createWorksitePlanTexture: () => createTex(),
    createSoftParticleTexture: () => createTex(),
  };
});

function countSceneObjects(root: THREE.Object3D): number {
  let count = 0;
  root.traverse(() => {
    count += 1;
  });
  return count;
}

describe('ResourceRegistry (учёт владельцев и освобождение памяти)', () => {
  it('не освобождает общий ресурс пока есть второй владелец и обнуляет память после последнего release', () => {
    const registry = new ResourceRegistry();
    const onDispose = vi.fn();

    const first = registry.acquire('shared:tex', 'scene:hub', 'texture', 4096, () => ({ id: 1 }), onDispose);
    const second = registry.acquire('shared:tex', 'scene:industrial', 'texture', 4096, () => ({ id: 2 }), onDispose);

    expect(first).toBe(second);
    expect(registry.getApproxMemoryBytes()).toBe(4096);

    registry.releaseOwner('scene:hub');
    expect(onDispose).not.toHaveBeenCalled();
    expect(registry.getApproxMemoryBytes()).toBe(4096);

    registry.releaseOwner('scene:industrial');
    expect(onDispose).toHaveBeenCalledTimes(1);
    expect(registry.getApproxMemoryBytes()).toBe(0);
  });
});

describe('Жизненный цикл 3D-сцен (защита от наложения сцен и утечек)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('HubScene полностью очищает граф и ресурсы при dispose и не дублирует меши при повторном prepare', async () => {
    const registry = new ResourceRegistry();
    const hub = new HubScene(registry);

    await hub.prepare(new AbortController().signal, QUALITY_PROFILES.HIGH);
    expect(hub.state).toBe('READY');
    expect(hub.threeScene.children).toHaveLength(1);

    const firstPassObjects = countSceneObjects(hub.threeScene);
    expect(firstPassObjects).toBeGreaterThan(10);
    expect(registry.getApproxMemoryBytes()).toBeGreaterThan(0);

    hub.activate();
    hub.resize(1366, 768, 1.5);
    hub.update(0.016);

    hub.deactivate();
    hub.dispose();

    expect(hub.state).toBe('DISPOSED');
    expect(hub.threeScene.children).toHaveLength(0);
    expect(registry.getApproxMemoryBytes()).toBe(0);

    await hub.prepare(new AbortController().signal, QUALITY_PROFILES.HIGH);
    expect(hub.state).toBe('READY');
    expect(hub.threeScene.children).toHaveLength(1);
    expect(countSceneObjects(hub.threeScene)).toBe(firstPassObjects);

    hub.dispose();
    expect(registry.getApproxMemoryBytes()).toBe(0);
  });

  it('HubScene сохраняет строгий инвариант 1-в-1 для астероидов и орбитальных частиц без NaN', async () => {
    const registry = new ResourceRegistry();
    const hub = new HubScene(registry);

    await hub.prepare(new AbortController().signal, QUALITY_PROFILES.HIGH);
    hub.activate();
    hub.resize(1366, 768, 1);

    let asteroidMesh: THREE.InstancedMesh | null = null;
    let infallPoints: THREE.Points | null = null;

    hub.threeScene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        asteroidMesh = obj;
      } else if (obj instanceof THREE.Points && obj.geometry.getAttribute('aFlash')) {
        infallPoints = obj;
      }
    });

    expect(asteroidMesh).not.toBeNull();
    expect(infallPoints).not.toBeNull();

    const initialAsteroids = (asteroidMesh as unknown as THREE.InstancedMesh).count;
    const infallPosAttr = (infallPoints as unknown as THREE.Points).geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    const initialInfall = infallPosAttr.count;

    hub.setPointerNormalized(0.15, -0.1);
    hub.setHighlightedDirection('occupational-safety');
    for (let i = 0; i < 110; i += 1) {
      hub.update(0.05);
    }

    hub.setHighlightedDirection(null);
    for (let i = 0; i < 50; i += 1) {
      hub.update(0.05);
    }

    const instMesh = asteroidMesh as unknown as THREE.InstancedMesh;
    expect(instMesh.count).toBe(initialAsteroids);
    for (const val of instMesh.instanceMatrix.array) {
      expect(Number.isFinite(val)).toBe(true);
    }

    const afterPosAttr = (infallPoints as unknown as THREE.Points).geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    const afterAlphaAttr = (infallPoints as unknown as THREE.Points).geometry.getAttribute(
      'aAlpha',
    ) as THREE.BufferAttribute;

    expect(afterPosAttr.count).toBe(initialInfall);
    for (const val of afterPosAttr.array) {
      expect(Number.isFinite(val)).toBe(true);
    }
    for (const val of afterAlphaAttr.array) {
      expect(Number.isFinite(val)).toBe(true);
    }

    hub.dispose();
    expect(registry.getApproxMemoryBytes()).toBe(0);
  });

  it('IndustrialScene полностью освобождает ресурсы и не наслаивает кабинет при повторном входе', async () => {
    const registry = new ResourceRegistry();
    const industrial = new IndustrialScene(registry);

    await industrial.prepare(new AbortController().signal, QUALITY_PROFILES.HIGH);
    expect(industrial.state).toBe('READY');

    const firstPassObjects = countSceneObjects(industrial.threeScene);
    expect(firstPassObjects).toBeGreaterThan(15);
    expect(registry.getApproxMemoryBytes()).toBeGreaterThan(0);

    industrial.activate();
    industrial.resize(1366, 768, 1);
    industrial.update(0.016);
    industrial.deactivate();
    industrial.dispose();

    expect(industrial.state).toBe('DISPOSED');
    expect(industrial.threeScene.children).toHaveLength(0);
    expect(registry.getApproxMemoryBytes()).toBe(0);

    await industrial.prepare(new AbortController().signal, QUALITY_PROFILES.HIGH);
    expect(countSceneObjects(industrial.threeScene)).toBe(firstPassObjects);

    industrial.dispose();
    expect(registry.getApproxMemoryBytes()).toBe(0);
  });
});

describe('QualityManager (адаптивное качество и гистерезис)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('экстренно понижает уровень после 3 подряд зависших кадров > 220 мс', () => {
    let nowMs = 20_000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const qm = new QualityManager('HIGH');
    expect(qm.recordFrame(240)).toBeNull();
    nowMs += 240;
    expect(qm.recordFrame(240)).toBeNull();
    nowMs += 240;

    const downgraded = qm.recordFrame(240);
    expect(downgraded?.tier).toBe('BALANCED');
    expect(qm.getActiveTier()).toBe('BALANCED');
  });

  it('понижает качество при устойчивом превышении frameBudgetMs с учётом окна гистерезиса', () => {
    let nowMs = 25_000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const qm = new QualityManager('HIGH');
    let switchedTier: string | null = null;

    for (let i = 0; i < 220; i += 1) {
      nowMs += 30;
      const next = qm.recordFrame(30);
      if (next) {
        switchedTier = next.tier;
        break;
      }
    }

    expect(switchedTier).toBe('BALANCED');
  });

  it('блокирует автоповышение качества во время перехода сцен и разрешает после завершения', () => {
    let nowMs = 30_000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const qm = new QualityManager('BALANCED');
    qm.setTransitionInProgress(true);

    for (let i = 0; i < 2400; i += 1) {
      nowMs += 8;
      expect(qm.recordFrame(8)).toBeNull();
    }
    expect(qm.getActiveTier()).toBe('BALANCED');

    qm.setTransitionInProgress(false);
    let upgradedTier: string | null = null;

    for (let i = 0; i < 2400; i += 1) {
      nowMs += 8;
      const next = qm.recordFrame(8);
      if (next) {
        upgradedTier = next.tier;
        break;
      }
    }

    expect(upgradedTier).toBe('HIGH');
  });

  it('не переключает качество автоматически при ручном выборе пользователя', () => {
    let nowMs = 20_000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const qm = new QualityManager('HIGH');
    qm.setPreference('CINEMATIC', 'HIGH');

    for (let i = 0; i < 10; i += 1) {
      nowMs += 300;
      expect(qm.recordFrame(300)).toBeNull();
    }
    expect(qm.getActiveTier()).toBe('CINEMATIC');
  });
});
