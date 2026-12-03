import {
  QUALITY_HYSTERESIS,
  QUALITY_ORDER_DESC,
  QUALITY_PROFILES,
} from '@/core/config/qualityProfiles';
import type { QualityProfile } from '@/core/contracts/engine';
import type { QualityPreference, QualityTier } from '@/core/contracts/preferences';

const MIN_RESOLUTION_SCALE = 0.68;
const MAX_RESOLUTION_SCALE = 1.0;
const RESOLUTION_STEP = 0.08;
const DPR_DOWNGRADE_AFTER_MS = 950;
const DPR_UPGRADE_AFTER_MS = 3800;
const DPR_COOLDOWN_MS = 1400;

export class QualityManager {
  private preference: QualityPreference = 'AUTO';
  private activeTier: QualityTier;
  private emaFrameMs = 16.67;
  private overBudgetAccumMs = 0;
  private underBudgetAccumMs = 0;
  private dprOverBudgetMs = 0;
  private dprUnderBudgetMs = 0;
  private consecutiveStallFrames = 0;
  private lastSwitchAtMs = 0;
  private lastDprSwitchAtMs = 0;
  private transitionInProgress = false;
  private resolutionScale = 1.0;
  private resolutionScaleDirty = false;

  constructor(initialTier: QualityTier) {
    this.activeTier = initialTier;
  }

  getActiveTier(): QualityTier {
    return this.activeTier;
  }

  getActiveProfile(): QualityProfile {
    return QUALITY_PROFILES[this.activeTier];
  }

  getResolutionScale(): number {
    return this.resolutionScale;
  }

  getEffectiveDpr(devicePixelRatio: number, isCoarsePointer: boolean): number {
    const profile = this.getActiveProfile();
    const safeDeviceDpr = Math.max(1, devicePixelRatio || 1);
    const mobileCap =
      this.activeTier === 'LITE'
        ? 1.1
        : this.activeTier === 'BALANCED'
          ? 1.25
          : 1.5;
    const tierCap = isCoarsePointer ? Math.min(profile.maxDpr, mobileCap) : profile.maxDpr;
    const baseDpr = Math.min(safeDeviceDpr, tierCap);
    const scaled = baseDpr * this.resolutionScale;
    const minFloor = isCoarsePointer ? 0.72 : 0.85;
    return Math.round(Math.max(minFloor, scaled) * 100) / 100;
  }

  consumeResolutionScaleChanged(): boolean {
    if (!this.resolutionScaleDirty) return false;
    this.resolutionScaleDirty = false;
    return true;
  }

  setTransitionInProgress(inProgress: boolean): void {
    this.transitionInProgress = inProgress;
  }

  setPreference(preference: QualityPreference, fallbackAutoTier: QualityTier): QualityProfile {
    this.preference = preference;
    this.overBudgetAccumMs = 0;
    this.underBudgetAccumMs = 0;
    this.dprOverBudgetMs = 0;
    this.dprUnderBudgetMs = 0;
    this.consecutiveStallFrames = 0;
    this.setResolutionScale(1.0);

    if (preference === 'AUTO') {
      this.activeTier = fallbackAutoTier;
    } else {
      this.activeTier = preference;
    }

    return this.getActiveProfile();
  }

  forceTier(tier: QualityTier): QualityProfile {
    this.activeTier = tier;
    this.overBudgetAccumMs = 0;
    this.underBudgetAccumMs = 0;
    this.dprOverBudgetMs = 0;
    this.dprUnderBudgetMs = 0;
    this.consecutiveStallFrames = 0;
    this.lastSwitchAtMs = performance.now();
    this.setResolutionScale(1.0);
    return this.getActiveProfile();
  }

  recordFrame(deltaMs: number): QualityProfile | null {
    if (this.preference !== 'AUTO' || this.activeTier === 'STATIC') {
      return null;
    }

    if (deltaMs > 220) {
      this.consecutiveStallFrames += 1;
      if (this.consecutiveStallFrames >= 3) {
        const nextLower = this.stepTier(1);
        if (nextLower !== this.activeTier) {
          return this.forceTier(nextLower);
        }
        this.setResolutionScale(MIN_RESOLUTION_SCALE);
      }
    } else {
      this.consecutiveStallFrames = 0;
    }

    const clampedMs = Math.min(Math.max(deltaMs, 1), 250);
    this.emaFrameMs = this.emaFrameMs * 0.9 + clampedMs * 0.1;

    const profile = this.getActiveProfile();
    const now = performance.now();

    if (this.emaFrameMs > profile.frameBudgetMs * 1.08) {
      this.dprOverBudgetMs += clampedMs;
      this.dprUnderBudgetMs = 0;
    } else if (this.emaFrameMs < profile.frameBudgetMs * 0.74) {
      this.dprUnderBudgetMs += clampedMs;
      this.dprOverBudgetMs = 0;
    } else {
      this.dprOverBudgetMs = Math.max(0, this.dprOverBudgetMs - clampedMs * 0.5);
      this.dprUnderBudgetMs = Math.max(0, this.dprUnderBudgetMs - clampedMs * 0.5);
    }

    if (!this.transitionInProgress && now - this.lastDprSwitchAtMs >= DPR_COOLDOWN_MS) {
      if (this.dprOverBudgetMs >= DPR_DOWNGRADE_AFTER_MS && this.resolutionScale > MIN_RESOLUTION_SCALE) {
        this.setResolutionScale(this.resolutionScale - RESOLUTION_STEP);
        this.lastDprSwitchAtMs = now;
        this.dprOverBudgetMs = 0;
      } else if (
        this.dprUnderBudgetMs >= DPR_UPGRADE_AFTER_MS &&
        this.resolutionScale < MAX_RESOLUTION_SCALE
      ) {
        this.setResolutionScale(this.resolutionScale + RESOLUTION_STEP);
        this.lastDprSwitchAtMs = now;
        this.dprUnderBudgetMs = 0;
      }
    }

    if (this.emaFrameMs > profile.frameBudgetMs * 1.15) {
      this.overBudgetAccumMs += clampedMs;
      this.underBudgetAccumMs = 0;
    } else if (this.emaFrameMs < profile.frameBudgetMs * QUALITY_HYSTERESIS.upgradeHeadroomRatio) {
      this.underBudgetAccumMs += clampedMs;
      this.overBudgetAccumMs = 0;
    } else {
      this.overBudgetAccumMs = Math.max(0, this.overBudgetAccumMs - clampedMs * 0.5);
      this.underBudgetAccumMs = Math.max(0, this.underBudgetAccumMs - clampedMs * 0.5);
    }

    if (now - this.lastSwitchAtMs < QUALITY_HYSTERESIS.cooldownMs) {
      return null;
    }

    if (this.overBudgetAccumMs >= QUALITY_HYSTERESIS.downgradeAfterMs) {
      const nextLower = this.stepTier(1);
      if (nextLower !== this.activeTier) {
        return this.forceTier(nextLower);
      }
    }

    if (
      !this.transitionInProgress &&
      this.underBudgetAccumMs >= QUALITY_HYSTERESIS.upgradeAfterMs &&
      this.resolutionScale >= MAX_RESOLUTION_SCALE - 0.001
    ) {
      const nextHigher = this.stepTier(-1);
      if (nextHigher !== this.activeTier) {
        return this.forceTier(nextHigher);
      }
    }

    return null;
  }

  private setResolutionScale(next: number): void {
    const clamped = Math.round(Math.max(MIN_RESOLUTION_SCALE, Math.min(MAX_RESOLUTION_SCALE, next)) * 1000) / 1000;
    if (Math.abs(clamped - this.resolutionScale) >= 0.005) {
      this.resolutionScale = clamped;
      this.resolutionScaleDirty = true;
    }
  }

  private stepTier(direction: 1 | -1): QualityTier {
    const idx = QUALITY_ORDER_DESC.indexOf(this.activeTier);
    if (idx === -1) return 'BALANCED';
    const maxIndex = QUALITY_ORDER_DESC.indexOf('LITE');
    const nextIdx = Math.max(0, Math.min(maxIndex, idx + direction));
    return QUALITY_ORDER_DESC[nextIdx] ?? 'BALANCED';
  }
}
