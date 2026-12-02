import type { SceneId } from '@/core/contracts/engine';
import type { UiSoundKind } from '@/core/state/experienceBus';
import { SCENE_AUDIO_TRACKS } from './audioCatalog';

interface SceneAudioPreset {
  readonly baseFreq: number;
  readonly harmonicFreq: number;
  readonly filterCutoff: number;
}

const SCENE_PRESETS: Readonly<Record<SceneId, SceneAudioPreset>> = {
  hub: { baseFreq: 110, harmonicFreq: 164.81, filterCutoff: 420 },
  industrial: { baseFreq: 82.41, harmonicFreq: 123.47, filterCutoff: 300 },
  fire: { baseFreq: 98, harmonicFreq: 146.83, filterCutoff: 360 },
  life: { baseFreq: 130.81, harmonicFreq: 196, filterCutoff: 520 },
  resilience: { baseFreq: 92.5, harmonicFreq: 138.59, filterCutoff: 340 },
};

export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;

  private readonly mp3Players = new Map<SceneId, HTMLAudioElement>();
  private readonly failedTracks = new Set<SceneId>();
  private mp3FadeRafId: number | null = null;

  private enabled = false;
  private volume = 0.4;
  private activeScene: SceneId = 'hub';
  private dimmedForReading = false;
  private examMuted = false;
  private pageHidden = false;
  private gestureBound = false;

  private getAudioContextCtor(): typeof AudioContext | null {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  }

  private ensureSynthInitialized(): boolean {
    if (this.ctx) return true;
    const Ctor = this.getAudioContextCtor();
    if (!Ctor) return false;

    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = 0;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = SCENE_PRESETS[this.activeScene].filterCutoff;
      filter.Q.value = 0.8;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = SCENE_PRESETS[this.activeScene].baseFreq;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = SCENE_PRESETS[this.activeScene].harmonicFreq;

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.value = 0.24;

      osc1.connect(filter);
      osc2.connect(harmonicGain);
      harmonicGain.connect(filter);
      filter.connect(master);
      master.connect(ctx.destination);

      osc1.start();
      osc2.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.filterNode = filter;
      this.oscPrimary = osc1;
      this.oscHarmonic = osc2;

      this.bindGestureUnlock();
      return true;
    } catch {
      return false;
    }
  }

  private hasActiveMp3Track(sceneId: SceneId): boolean {
    return Boolean(SCENE_AUDIO_TRACKS[sceneId]) && !this.failedTracks.has(sceneId);
  }

  private ensureMp3Player(sceneId: SceneId): HTMLAudioElement | null {
    const src = SCENE_AUDIO_TRACKS[sceneId];
    if (!src || this.failedTracks.has(sceneId) || typeof Audio === 'undefined') {
      return null;
    }

    const existing = this.mp3Players.get(sceneId);
    if (existing) return existing;

    const audio = new Audio();
    audio.src = src;
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    audio.addEventListener('error', () => {
      this.failedTracks.add(sceneId);
      audio.pause();
      this.mp3Players.delete(sceneId);
      this.syncPlaybackLevels();
    });

    this.mp3Players.set(sceneId, audio);
    this.bindGestureUnlock();
    return audio;
  }

  private readonly onUserGesture = (): void => {
    if (!this.enabled || this.pageHidden || this.examMuted) return;

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (this.hasActiveMp3Track(this.activeScene)) {
      const player = this.ensureMp3Player(this.activeScene);
      if (player && player.paused) {
        void player.play().catch(() => {});
      }
    }
  };

  private bindGestureUnlock(): void {
    if (this.gestureBound || typeof window === 'undefined') return;
    this.gestureBound = true;
    window.addEventListener('pointerdown', this.onUserGesture, { passive: true });
    window.addEventListener('keydown', this.onUserGesture, { passive: true });
  }

  setState(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));

    if (enabled && !this.examMuted) {
      this.ensureSynthInitialized();
      if (this.hasActiveMp3Track(this.activeScene)) {
        const player = this.ensureMp3Player(this.activeScene);
        if (player && !this.pageHidden && player.paused) {
          void player.play().catch(() => {});
        }
      }
      if (this.ctx && !this.pageHidden && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    }

    this.syncPlaybackLevels();
  }

  setExamMuted(muted: boolean): void {
    this.examMuted = muted;
    if (!muted && this.enabled && !this.pageHidden && this.hasActiveMp3Track(this.activeScene)) {
      const player = this.ensureMp3Player(this.activeScene);
      if (player && player.paused) {
        void player.play().catch(() => {});
      }
    }
    this.syncPlaybackLevels();
  }

  setScene(sceneId: SceneId | null): void {
    this.dimmedForReading = sceneId === null;
    const resolved = sceneId ?? 'hub';
    this.activeScene = resolved;

    if (this.enabled && !this.pageHidden && !this.examMuted && this.hasActiveMp3Track(resolved)) {
      const player = this.ensureMp3Player(resolved);
      if (player && player.paused) {
        void player.play().catch(() => {});
      }
    }

    if (this.ctx && this.oscPrimary && this.oscHarmonic && this.filterNode) {
      const preset = SCENE_PRESETS[resolved];
      const now = this.ctx.currentTime;
      const rampSec = 0.85;

      this.oscPrimary.frequency.cancelScheduledValues(now);
      this.oscPrimary.frequency.linearRampToValueAtTime(preset.baseFreq, now + rampSec);

      this.oscHarmonic.frequency.cancelScheduledValues(now);
      this.oscHarmonic.frequency.linearRampToValueAtTime(preset.harmonicFreq, now + rampSec);

      this.filterNode.frequency.cancelScheduledValues(now);
      this.filterNode.frequency.linearRampToValueAtTime(
        this.dimmedForReading ? preset.filterCutoff * 0.58 : preset.filterCutoff,
        now + rampSec,
      );
    }

    this.syncPlaybackLevels();
  }

  setVisibilityHidden(hidden: boolean): void {
    this.pageHidden = hidden;

    if (hidden) {
      this.rampSynthGain(0, 0.2);
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
      for (const player of this.mp3Players.values()) {
        player.pause();
      }
      this.stopMp3FadeLoop();
      return;
    }

    if (this.enabled && !this.examMuted) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      if (this.hasActiveMp3Track(this.activeScene)) {
        const player = this.ensureMp3Player(this.activeScene);
        if (player && player.paused) {
          void player.play().catch(() => {});
        }
      }
      this.syncPlaybackLevels();
    }
  }

  private syncPlaybackLevels(): void {
    const canPlay = this.enabled && !this.pageHidden && !this.examMuted;
    const mp3Active = canPlay && this.hasActiveMp3Track(this.activeScene);
    const readingScale = this.dimmedForReading ? 0.42 : 1;

    const synthTarget = canPlay && !mp3Active ? this.volume * 0.08 * readingScale : 0;
    this.rampSynthGain(synthTarget, 0.55);

    this.startMp3CrossfadeLoop(canPlay, readingScale);
  }

  private startMp3CrossfadeLoop(canPlay: boolean, readingScale: number): void {
    if (this.mp3Players.size === 0) return;
    this.stopMp3FadeLoop();

    const step = () => {
      let needsAnotherFrame = false;

      for (const [sceneId, player] of this.mp3Players.entries()) {
        const shouldPlayThis =
          canPlay && sceneId === this.activeScene && !this.failedTracks.has(sceneId);
        const targetVolume = shouldPlayThis
          ? Math.min(1, this.volume * 0.62 * readingScale)
          : 0;

        const diff = targetVolume - player.volume;
        if (Math.abs(diff) > 0.008) {
          player.volume = Math.max(0, Math.min(1, player.volume + diff * 0.08));
          needsAnotherFrame = true;
        } else {
          player.volume = targetVolume;
          if (targetVolume === 0 && !player.paused) {
            player.pause();
          }
        }
      }

      if (needsAnotherFrame) {
        this.mp3FadeRafId = requestAnimationFrame(step);
      } else {
        this.mp3FadeRafId = null;
      }
    };

    this.mp3FadeRafId = requestAnimationFrame(step);
  }

  private stopMp3FadeLoop(): void {
    if (this.mp3FadeRafId !== null) {
      cancelAnimationFrame(this.mp3FadeRafId);
      this.mp3FadeRafId = null;
    }
  }

  playUiTone(kind: UiSoundKind): void {
    if (!this.enabled || this.pageHidden) return;
    if (!this.ensureSynthInitialized() || !this.ctx || this.ctx.state !== 'running') return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      const freqMap: Record<UiSoundKind, number> = {
        hover: 540,
        click: 430,
        success: 660,
        warn: 260,
      };
      const duration = kind === 'hover' ? 0.042 : 0.095;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqMap[kind], now);
      if (kind === 'success') {
        osc.frequency.exponentialRampToValueAtTime(880, now + duration);
      }

      const peak = this.volume * (kind === 'hover' ? 0.028 : 0.055);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {
      // Звуковой отклик необязателен
    }
  }

  private rampSynthGain(target: number, durationSec: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(target, now + durationSec);
  }

  destroy(): void {
    this.stopMp3FadeLoop();

    for (const player of this.mp3Players.values()) {
      player.pause();
      player.src = '';
    }
    this.mp3Players.clear();

    if (this.gestureBound && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.onUserGesture);
      window.removeEventListener('keydown', this.onUserGesture);
      this.gestureBound = false;
    }

    try {
      this.oscPrimary?.stop();
      this.oscHarmonic?.stop();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close().catch(() => {});
      }
    } catch {
      // Идемпотентное освобождение
    }

    this.oscPrimary = null;
    this.oscHarmonic = null;
    this.filterNode = null;
    this.masterGain = null;
    this.ctx = null;
  }
}
