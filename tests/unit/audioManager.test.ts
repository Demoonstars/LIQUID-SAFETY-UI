import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager, type AudioTrackElement } from '../../src/audio/audioManager';
import { SCENE_AUDIO_TRACKS } from '../../src/audio/audioCatalog';

interface MockTrackOptions {
  readonly playDelayMs?: number;
  readonly failPlayTimes?: number;
}

class MockAudioTrack implements AudioTrackElement {
  src: string;
  loop = true;
  preload = 'auto';
  volume = 0;
  paused = true;
  playCalls = 0;

  private readonly listeners = new Map<string, Array<() => void>>();
  private readonly playDelayMs: number;
  private remainingFailures: number;

  constructor(src: string, options: MockTrackOptions = {}) {
    this.src = src;
    this.playDelayMs = options.playDelayMs ?? 0;
    this.remainingFailures = options.failPlayTimes ?? 0;
  }

  async play(): Promise<void> {
    this.playCalls += 1;
    if (this.playDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.playDelayMs));
    }
    if (this.remainingFailures > 0) {
      this.remainingFailures -= 1;
      throw new Error('NotAllowedError');
    }
    this.paused = false;
  }

  pause(): void {
    this.paused = true;
  }

  addEventListener(type: string, listener: () => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(listener);
    this.listeners.set(type, arr);
  }

  triggerError(): void {
    for (const fn of this.listeners.get('error') ?? []) {
      fn();
    }
  }
}

function createMockWindow() {
  const listeners = new Map<string, Set<() => void>>();

  return {
    addEventListener(type: string, listener: () => void): void {
      let bucket = listeners.get(type);
      if (!bucket) {
        bucket = new Set();
        listeners.set(type, bucket);
      }
      bucket.add(listener);
    },
    removeEventListener(type: string, listener: () => void): void {
      listeners.get(type)?.delete(listener);
    },
    dispatch(type: string): void {
      for (const fn of listeners.get(type) ?? []) {
        fn();
      }
    },
    getListenerCount(type: string): number {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

describe('AudioManager (P0 приемка аудиодвижка)', () => {
  let createdTracks: MockAudioTrack[];

  beforeEach(() => {
    vi.useFakeTimers();
    createdTracks = [];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function createTestManager(options: MockTrackOptions = {}) {
    return new AudioManager(SCENE_AUDIO_TRACKS, (src) => {
      const track = new MockAudioTrack(src, options);
      createdTracks.push(track);
      return track;
    });
  }

  it('звук выключен по умолчанию и не создаёт плееров до включения', () => {
    const mgr = createTestManager();
    expect(mgr.isMusicAllowed()).toBe(false);
    expect(mgr.getCreatedPlayersCount()).toBe(0);
    mgr.dispose();
  });

  it('20 включений и выключений подряд полностью останавливают звук без утечек', async () => {
    const mgr = createTestManager();
    for (let i = 0; i < 20; i += 1) {
      mgr.setEnabled(true);
      await vi.runAllTimersAsync();
      expect(mgr.getPlayingScenes()).toEqual(['hub']);

      mgr.setEnabled(false);
      await vi.runAllTimersAsync();
      expect(mgr.getPlayingScenes()).toEqual([]);
    }
    expect(mgr.getCreatedPlayersCount()).toBe(1);
    mgr.dispose();
  });

  it('20 переходов между Главным залом и Охраной труда оставляют ровно один активный трек', async () => {
    const mgr = createTestManager();
    mgr.setEnabled(true);
    await vi.runAllTimersAsync();

    for (let i = 0; i < 20; i += 1) {
      const toInd = mgr.setScene('industrial');
      await vi.runAllTimersAsync();
      await toInd;
      expect(mgr.getPlayingScenes()).toEqual(['industrial']);

      const toHub = mgr.setScene('hub');
      await vi.runAllTimersAsync();
      await toHub;
      expect(mgr.getPlayingScenes()).toEqual(['hub']);
    }

    expect(mgr.getCreatedPlayersCount()).toBe(2);
    mgr.dispose();
  });

  it('выключение звука во время загрузки/асинхронного play() не допускает самопроизвольного старта', async () => {
    const mgr = createTestManager({ playDelayMs: 300 });
    mgr.setEnabled(true);

    await vi.advanceTimersByTimeAsync(150);
    mgr.setEnabled(false);

    await vi.runAllTimersAsync();
    expect(mgr.getPlayingScenes()).toEqual([]);
    mgr.dispose();
  });

  it('быстрое переключение сцен во время кроссфейда отменяет устаревший трек', async () => {
    const mgr = createTestManager({ playDelayMs: 80 });
    mgr.setEnabled(true);
    await vi.runAllTimersAsync();

    const allTransitions = Promise.all([
      mgr.setScene('industrial'),
      mgr.setScene('fire'),
      mgr.setScene('hub'),
    ]);

    await vi.runAllTimersAsync();
    await allTransitions;
    await vi.runAllTimersAsync();

    expect(mgr.getPlayingScenes()).toEqual(['hub']);
    mgr.dispose();
  });

  it('громкость 0%, FOCUS MODE и итоговый экзамен гарантируют полную тишину', async () => {
    const mgr = createTestManager();
    mgr.setEnabled(true);
    await vi.runAllTimersAsync();
    expect(mgr.getPlayingScenes()).toEqual(['hub']);

    mgr.setVolume(0);
    await vi.runAllTimersAsync();
    expect(mgr.getPlayingScenes()).toEqual([]);

    mgr.setVolume(0.5);
    await vi.runAllTimersAsync();
    expect(mgr.getPlayingScenes()).toEqual(['hub']);

    mgr.setFocusMode(true);
    await vi.runAllTimersAsync();
    expect(mgr.getPlayingScenes()).toEqual([]);

    mgr.setFocusMode(false);
    await vi.runAllTimersAsync();
    expect(mgr.getPlayingScenes()).toEqual(['hub']);

    mgr.setExamMuted(true);
    await vi.runAllTimersAsync();
    expect(mgr.getPlayingScenes()).toEqual([]);

    mgr.dispose();
  });

  it('ошибка загрузки MP3-файла безопасно обрабатывается без сбоя', async () => {
    const mgr = createTestManager();
    mgr.setEnabled(true);
    await vi.runAllTimersAsync();

    const track = createdTracks[0];
    expect(track).toBeDefined();
    track?.triggerError();

    expect(mgr.getPlayingScenes()).toEqual([]);
    expect(mgr.getCreatedPlayersCount()).toBe(0);
    mgr.dispose();
  });

  it('после блокировки Autoplay Policy звук запускается по первому pointerdown и снимает слушатели при dispose', async () => {
    const fakeWindow = createMockWindow();
    vi.stubGlobal('window', fakeWindow);

    const mgr = createTestManager({ failPlayTimes: 1 });
    mgr.setEnabled(true);
    await vi.runAllTimersAsync();

    expect(mgr.getPlayingScenes()).toEqual([]);
    expect(fakeWindow.getListenerCount('pointerdown')).toBe(1);

    fakeWindow.dispatch('pointerdown');
    await vi.runAllTimersAsync();

    expect(mgr.getPlayingScenes()).toEqual(['hub']);

    mgr.dispose();
    expect(fakeWindow.getListenerCount('pointerdown')).toBe(0);
    expect(fakeWindow.getListenerCount('keydown')).toBe(0);
  });

  it('разблокирует воспроизведение по первому нажатию клавиши keydown после отказа браузера', async () => {
    const fakeWindow = createMockWindow();
    vi.stubGlobal('window', fakeWindow);

    const mgr = createTestManager({ failPlayTimes: 1 });
    mgr.setEnabled(true);
    await vi.runAllTimersAsync();
    expect(mgr.getPlayingScenes()).toEqual([]);

    fakeWindow.dispatch('keydown');
    await vi.runAllTimersAsync();
    expect(mgr.getPlayingScenes()).toEqual(['hub']);

    mgr.dispose();
  });

  it('серия быстрых вызовов setEnabled + setVolume + setScene не запускает дублирующий play() для одной сцены', async () => {
    const mgr = createTestManager({ playDelayMs: 120 });

    mgr.setEnabled(true);
    mgr.setVolume(0.5);
    void mgr.setScene('hub');

    await vi.runAllTimersAsync();

    expect(createdTracks).toHaveLength(1);
    expect(createdTracks[0]?.playCalls).toBe(1);
    expect(mgr.getPlayingScenes()).toEqual(['hub']);

    mgr.dispose();
  });

  it('setScene(null) мягко приглушает громкость в режиме чтения без отката активной сцены', async () => {
    const mgr = createTestManager();
    mgr.setVolume(0.5);
    mgr.setEnabled(true);
    await vi.runAllTimersAsync();

    const toInd = mgr.setScene('industrial');
    await vi.runAllTimersAsync();
    await toInd;

    const indTrack = createdTracks[1];
    expect(indTrack).toBeDefined();
    expect(indTrack?.volume).toBeCloseTo(0.325, 2);

    const toReading = mgr.setScene(null);
    await vi.runAllTimersAsync();
    await toReading;

    expect(mgr.getActiveScene()).toBe('industrial');
    expect(mgr.getPlayingScenes()).toEqual(['industrial']);
    expect(indTrack?.volume).toBeCloseTo(0.11375, 2);

    mgr.dispose();
  });
});
