import type { SceneId } from '@/core/contracts/engine';
import type { UiSoundKind } from '@/core/state/experienceBus';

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

  private enabled = false;
  private volume = 0.35;
  private activeScene: SceneId = 'hub';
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

  private ensureInitialized(): boolean {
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

  private readonly onUserGesture = (): void => {
    if (!this.ctx || !this.enabled || this.pageHidden) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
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

    if (!enabled) {
      this.rampMasterGain(0, 0.35);
      return;
    }

    if (!this.ensureInitialized() || !this.ctx) return;

    if (!this.pageHidden && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    this.rampMasterGain(this.pageHidden ? 0 : this.volume * 0.08, 0.5);
  }

  setScene(sceneId: SceneId | null): void {
    const resolved = sceneId ?? 'hub';
    this.activeScene = resolved;

    if (!this.ctx || !this.oscPrimary || !this.oscHarmonic || !this.filterNode) return;

    const preset = SCENE_PRESETS[resolved];
    const now = this.ctx.currentTime;
    const rampSec = 0.8;

    this.oscPrimary.frequency.cancelScheduledValues(now);
    this.oscPrimary.frequency.linearRampToValueAtTime(preset.baseFreq, now + rampSec);

    this.oscHarmonic.frequency.cancelScheduledValues(now);
    this.oscHarmonic.frequency.linearRampToValueAtTime(preset.harmonicFreq, now + rampSec);

    this.filterNode.frequency.cancelScheduledValues(now);
    this.filterNode.frequency.linearRampToValueAtTime(
      sceneId === null ? preset.filterCutoff * 0.6 : preset.filterCutoff,
      now + rampSec,
    );
  }

  setVisibilityHidden(hidden: boolean): void {
    this.pageHidden = hidden;
    if (!this.ctx) return;

    if (hidden) {
      this.rampMasterGain(0, 0.2);
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else if (this.enabled) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.rampMasterGain(this.volume * 0.08, 0.45);
    }
  }

  playUiTone(kind: UiSoundKind): void {
    if (!this.enabled || this.pageHidden || !this.ctx || this.ctx.state !== 'running') return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      const freqMap: Record<UiSoundKind, number> = {
        hover: 520,
        click: 420,
        success: 660,
        warn: 260,
      };
      const duration = kind === 'hover' ? 0.045 : 0.095;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqMap[kind], now);
      if (kind === 'success') {
        osc.frequency.exponentialRampToValueAtTime(880, now + duration);
      }

      const peak = this.volume * (kind === 'hover' ? 0.03 : 0.06);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {
      // Звуковой отклик чисто декоративный и не должен ломать интерфейс
    }
  }

  private rampMasterGain(target: number, durationSec: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(target, now + durationSec);
  }

  destroy(): void {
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
      // Безопасное завершение
    }

    this.oscPrimary = null;
    this.oscHarmonic = null;
    this.filterNode = null;
    this.masterGain = null;
    this.ctx = null;
  }
}
