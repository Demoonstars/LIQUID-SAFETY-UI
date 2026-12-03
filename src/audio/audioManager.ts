import type { SceneId } from '@/core/contracts/engine';
import type { UiSoundKind } from '@/core/state/experienceBus';
import { SCENE_AUDIO_TRACKS } from './audioCatalog';

export type AudioPlaybackStatus = 'off' | 'awaiting-gesture' | 'playing';
export type FrequencyBands = [number, number, number, number];

export interface AudioTrackElement {
  src: string;
  loop: boolean;
  preload: string;
  volume: number;
  readonly paused: boolean;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: string, listener: () => void): void;
}

export type AudioElementFactory = (src: string) => AudioTrackElement;

function defaultAudioFactory(src: string): AudioTrackElement {
  const el = new Audio();
  el.src = src;
  el.loop = true;
  el.preload = 'auto';
  el.volume = 0;
  return el;
}

export class AudioManager {
  private readonly trackMap: Readonly<Record<SceneId, string | null>>;
  private readonly audioFactory: AudioElementFactory | null;
  private readonly players = new Map<SceneId, AudioTrackElement>();
  private readonly failedScenes = new Set<SceneId>();
  private readonly statusListeners = new Set<(status: AudioPlaybackStatus) => void>();
  private readonly connectedSources = new WeakMap<AudioTrackElement, MediaElementAudioSourceNode>();

  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private fadeTimerId: number | null = null;
  private operationId = 0;
  private pendingPlayScene: SceneId | null = null;

  private enabled = false;
  private focusMode = false;
  private examMuted = false;
  private pageHidden = false;
  private dimmedForReading = false;
  private awaitingGesture = false;
  private lastEmittedStatus: AudioPlaybackStatus = 'off';
  private volume = 0.4;
  private activeScene: SceneId = 'hub';
  private gestureBound = false;

  constructor(
    trackMap: Readonly<Record<SceneId, string | null>> = SCENE_AUDIO_TRACKS,
    audioFactory?: AudioElementFactory,
  ) {
    this.trackMap = trackMap;
    this.audioFactory =
      audioFactory ?? (typeof Audio !== 'undefined' ? defaultAudioFactory : null);
  }

  isMusicAllowed(): boolean {
    return (
      this.enabled &&
      !this.focusMode &&
      !this.examMuted &&
      !this.pageHidden &&
      this.volume > 0.001
    );
  }

  getPlaybackStatus(): AudioPlaybackStatus {
    if (!this.isMusicAllowed()) return 'off';
    const activePlayer = this.players.get(this.activeScene);
    if (activePlayer && !activePlayer.paused && !this.failedScenes.has(this.activeScene)) {
      return 'playing';
    }
    if (this.awaitingGesture) return 'awaiting-gesture';
    return 'off';
  }

  subscribeStatus(listener: (status: AudioPlaybackStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.getPlaybackStatus());
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  getActiveScene(): SceneId {
    return this.activeScene;
  }

  getCreatedPlayersCount(): number {
    return this.players.size;
  }

  getPlayingScenes(): SceneId[] {
    const playing: SceneId[] = [];
    for (const [sceneId, player] of this.players.entries()) {
      if (!player.paused && player.volume > 0) {
        playing.push(sceneId);
      }
    }
    return playing;
  }

  sampleFrequencyBands(out: FrequencyBands): boolean {
    if (this.getPlaybackStatus() !== 'playing') {
      out[0] = 0;
      out[1] = 0;
      out[2] = 0;
      out[3] = 0;
      return false;
    }

    if (!this.analyser || !this.freqData || !this.audioCtx || this.audioCtx.state !== 'running') {
      return false;
    }

    this.analyser.getByteFrequencyData(this.freqData);
    const data = this.freqData;
    const len = data.length;
    if (len < 16) return false;

    const avgRange = (start: number, end: number): number => {
      const safeEnd = Math.min(len, end);
      let sum = 0;
      let count = 0;
      for (let i = start; i < safeEnd; i += 1) {
        sum += data[i] ?? 0;
        count += 1;
      }
      return count > 0 ? sum / (count * 255) : 0;
    };

    out[0] = Math.min(1, avgRange(0, 3) * 1.15);
    out[1] = Math.min(1, avgRange(3, 7) * 1.32);
    out[2] = Math.min(1, avgRange(7, 14) * 1.55);
    out[3] = Math.min(1, avgRange(14, 24) * 1.9);
    return true;
  }

  unlockFromUserGesture(): void {
    this.onUserGesture();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopAll();
      return;
    }
    this.bindGestureUnlock();
    void this.syncMusicPlayback();
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.volume <= 0.001) {
      this.stopAll();
      return;
    }
    void this.syncMusicPlayback();
  }

  setFocusMode(enabled: boolean): void {
    this.focusMode = enabled;
    if (enabled) {
      this.stopAll();
      return;
    }
    void this.syncMusicPlayback();
  }

  setExamMuted(muted: boolean): void {
    this.examMuted = muted;
    if (muted) {
      this.stopAll();
      return;
    }
    void this.syncMusicPlayback();
  }

  setVisibilityHidden(hidden: boolean): void {
    this.pageHidden = hidden;
    if (hidden) {
      this.stopAll();
      if (this.audioCtx && this.audioCtx.state === 'running') {
        void this.audioCtx.suspend().catch(() => {});
      }
      return;
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended' && this.isMusicAllowed()) {
      void this.audioCtx.resume().catch(() => {});
    }
    void this.syncMusicPlayback();
  }

  async setScene(sceneId: SceneId | null): Promise<void> {
    if (sceneId === null) {
      this.dimmedForReading = true;
      await this.syncMusicPlayback();
      return;
    }

    this.dimmedForReading = false;
    this.activeScene = sceneId;
    await this.syncMusicPlayback();
  }

  stopAll(): void {
    this.operationId += 1;
    this.pendingPlayScene = null;
    this.awaitingGesture = false;
    this.clearFadeTimer();

    for (const player of this.players.values()) {
      player.volume = 0;
      if (!player.paused) {
        player.pause();
      }
    }
    this.emitStatusIfChanged();
  }

  playUiTone(kind: UiSoundKind): void {
    if (!this.isMusicAllowed() || typeof window === 'undefined') return;

    try {
      const ctx = this.ensureAudioContext();
      if (!ctx || ctx.state !== 'running') return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      const freqMap: Record<UiSoundKind, number> = {
        hover: 560,
        click: 440,
        success: 680,
        warn: 260,
      };
      const duration = kind === 'hover' ? 0.038 : 0.09;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqMap[kind], now);
      if (kind === 'success') {
        osc.frequency.exponentialRampToValueAtTime(920, now + duration);
      }

      const peak = this.volume * (kind === 'hover' ? 0.024 : 0.048);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {
      return;
    }
  }

  dispose(): void {
    this.stopAll();

    if (this.gestureBound && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.onUserGesture, true);
      window.removeEventListener('click', this.onUserGesture, true);
      window.removeEventListener('keydown', this.onUserGesture, true);
      window.removeEventListener('touchstart', this.onUserGesture, true);
      this.gestureBound = false;
    }

    for (const player of this.players.values()) {
      player.pause();
      player.src = '';
    }
    this.players.clear();
    this.failedScenes.clear();
    this.statusListeners.clear();

    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        this.analyser = null;
      }
      this.analyser = null;
    }
    this.freqData = null;

    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      void this.audioCtx.close().catch(() => {});
    }
    this.audioCtx = null;
  }

  private emitStatusIfChanged(): void {
    const next = this.getPlaybackStatus();
    if (next === this.lastEmittedStatus) return;
    this.lastEmittedStatus = next;
    for (const listener of this.statusListeners) {
      listener(next);
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.audioCtx) return this.audioCtx;
    if (typeof window === 'undefined') return null;

    const win = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = win.AudioContext ?? win.webkitAudioContext;
    if (!Ctor) return null;

    const ctx = new Ctor();
    this.audioCtx = ctx;

    if (typeof ctx.createAnalyser === 'function') {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.76;
      analyser.connect(ctx.destination);
      this.analyser = analyser;
      this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }

    return ctx;
  }

  private tryAttachAnalyser(player: AudioTrackElement | null): void {
    if (!player || typeof HTMLMediaElement === 'undefined') return;
    if (!(player instanceof HTMLMediaElement)) return;
    if (this.connectedSources.has(player)) return;

    const ctx = this.audioCtx;
    if (!ctx || !this.analyser || ctx.state !== 'running') return;
    if (typeof ctx.createMediaElementSource !== 'function') return;

    try {
      const source = ctx.createMediaElementSource(player);
      source.connect(this.analyser);
      this.connectedSources.set(player, source);
    } catch {
      return;
    }
  }

  private ensurePlayer(sceneId: SceneId): AudioTrackElement | null {
    const src = this.trackMap[sceneId];
    if (!src || this.failedScenes.has(sceneId) || !this.audioFactory) {
      return null;
    }

    const existing = this.players.get(sceneId);
    if (existing) return existing;

    const player = this.audioFactory(src);
    player.addEventListener('error', () => {
      this.failedScenes.add(sceneId);
      player.volume = 0;
      player.pause();
      this.players.delete(sceneId);
      this.emitStatusIfChanged();
    });

    this.players.set(sceneId, player);
    return player;
  }

  private async syncMusicPlayback(): Promise<void> {
    if (!this.isMusicAllowed()) {
      this.stopAll();
      return;
    }

    this.bindGestureUnlock();

    const targetScene = this.activeScene;
    const targetPlayer = this.ensurePlayer(targetScene);

    if (targetPlayer && targetPlayer.paused) {
      if (this.pendingPlayScene === targetScene) {
        return;
      }
      this.operationId += 1;
      const opId = this.operationId;
      this.pendingPlayScene = targetScene;

      try {
        await targetPlayer.play();
      } catch {
        if (this.pendingPlayScene === targetScene) {
          this.pendingPlayScene = null;
        }
        this.awaitingGesture = true;
        this.emitStatusIfChanged();
        return;
      }

      if (this.pendingPlayScene === targetScene) {
        this.pendingPlayScene = null;
      }

      if (!this.isMusicAllowed() || targetScene !== this.activeScene) {
        targetPlayer.volume = 0;
        targetPlayer.pause();
        this.emitStatusIfChanged();
        return;
      }

      this.awaitingGesture = false;
      this.tryAttachAnalyser(targetPlayer);
      this.emitStatusIfChanged();
      this.runCrossfade(opId);
      return;
    }

    if (targetPlayer) {
      this.awaitingGesture = false;
      this.tryAttachAnalyser(targetPlayer);
    }
    this.emitStatusIfChanged();
    this.operationId += 1;
    this.runCrossfade(this.operationId);
  }

  private runCrossfade(opId: number): void {
    this.clearFadeTimer();

    const readingScale = this.dimmedForReading ? 0.35 : 1;
    const desiredTargetVol = Math.min(1, this.volume * 0.65 * readingScale);

    const tick = () => {
      if (opId !== this.operationId || !this.isMusicAllowed()) {
        this.clearFadeTimer();
        return;
      }

      let stillFading = false;

      for (const [sceneId, player] of this.players.entries()) {
        const isTarget = sceneId === this.activeScene && !this.failedScenes.has(sceneId);
        const goal = isTarget ? desiredTargetVol : 0;
        const delta = goal - player.volume;

        if (Math.abs(delta) <= 0.03) {
          player.volume = goal;
          if (!isTarget && !player.paused) {
            player.pause();
          }
        } else {
          const stepFactor = isTarget ? 0.36 : 0.44;
          player.volume = Math.max(0, Math.min(1, player.volume + delta * stepFactor));
          stillFading = true;
        }
      }

      if (stillFading) {
        this.fadeTimerId = setTimeout(tick, 35) as unknown as number;
      } else {
        this.fadeTimerId = null;
      }
    };

    tick();
  }

  private clearFadeTimer(): void {
    if (this.fadeTimerId !== null) {
      clearTimeout(this.fadeTimerId);
      this.fadeTimerId = null;
    }
  }

  private readonly onUserGesture = (): void => {
    if (!this.isMusicAllowed()) return;
    const ctx = this.ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          this.tryAttachAnalyser(this.players.get(this.activeScene) ?? null);
        })
        .catch(() => {});
    } else if (ctx && ctx.state === 'running') {
      this.tryAttachAnalyser(this.players.get(this.activeScene) ?? null);
    }

    const activePlayer = this.players.get(this.activeScene);
    if (!activePlayer || activePlayer.paused) {
      void this.syncMusicPlayback();
    }
  };

  private bindGestureUnlock(): void {
    if (this.gestureBound || typeof window === 'undefined') return;
    this.gestureBound = true;
    window.addEventListener('pointerdown', this.onUserGesture, { passive: true, capture: true });
    window.addEventListener('click', this.onUserGesture, { passive: true, capture: true });
    window.addEventListener('keydown', this.onUserGesture, { passive: true, capture: true });
    window.addEventListener('touchstart', this.onUserGesture, { passive: true, capture: true });
  }
}

export const audioManager = new AudioManager();
