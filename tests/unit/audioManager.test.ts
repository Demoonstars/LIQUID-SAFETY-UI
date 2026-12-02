import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager, type AudioTrackElement } from '../../src/audio/audioManager';
import { SCENE_AUDIO_TRACKS } from '../../src/audio/audioCatalog';

class MockAudioTrack implements AudioTrackElement {
  src: string;
  loop = true;
  preload = 'auto';
  volume = 0;
  paused = true;
  private readonly listeners = new Map<string, Array<() => void>>();
  private readonly playDelayMs: number;

  constructor(src: string, playDelayMs = 0) {
    this.src = src;
    this.playDelayMs = playDelayMs;
  }

  async play(): Promise<void> {
    if (this.playDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.playDelayMs));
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

describe('AudioManager (P0 приемка аудиодвижка)', () => {
  let createdTracks: MockAudioTrack[];

  beforeEach(() => {
    vi.useFakeTimers();
    createdTracks = [];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function createTestManager(playDelayMs = 0) {
    return new AudioManager(SCENE_AUDIO_TRACKS, (src) => {
      const track = new MockAudioTrack(src, playDelayMs);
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
    const mgr = createTestManager(300);
    mgr.setEnabled(true);

    await vi.advanceTimersByTimeAsync(150);
    mgr.setEnabled(false);

    await vi.runAllTimersAsync();
    expect(mgr.getPlayingScenes()).toEqual([]);
    mgr.dispose();
  });

  it('быстрое переключение сцен во время кроссфейда отменяет устаревший трек', async () => {
    const mgr = createTestManager(80);
    mgr.setEnabled(true);
    await vi.runAllTimersAsync();

    const allTransitions = Promise.all([
      mgr.setScene('industrial'),
      mgr.setScene('fire'),
      mgr.setScene('hub'),
    ]);

    // Сначала продвигаем виртуальные таймеры (80мс play + кроссфейд), затем ждём завершения промисов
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
});
