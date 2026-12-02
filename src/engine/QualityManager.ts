import {
  QUALITY_HYSTERESIS,
  QUALITY_ORDER_DESC,
  QUALITY_PROFILES,
} from '@/core/config/qualityProfiles';
import type { QualityProfile } from '@/core/contracts/engine';
import type { QualityPreference, QualityTier } from '@/core/contracts/preferences';

export class QualityManager {
  private preference: QualityPreference = 'AUTO';
  private activeTier: QualityTier;
  private emaFrameMs = 16.67;
  private overBudgetAccumMs = 0;
  private underBudgetAccumMs = 0;
  private consecutiveStallFrames = 0;
  private lastSwitchAtMs = 0;
  private transitionInProgress = false;

  constructor(initialTier: QualityTier) {
    this.activeTier = initialTier;
  }

  getActiveTier(): QualityTier {
    return this.activeTier;
  }

  getActiveProfile(): QualityProfile {
    return QUALITY_PROFILES[this.activeTier];
  }

  setTransitionInProgress(inProgress: boolean): void {
    this.transitionInProgress = inProgress;
  }

  setPreference(preference: QualityPreference, fallbackAutoTier: QualityTier): QualityProfile {
    this.preference = preference;
    this.overBudgetAccumMs = 0;
    this.underBudgetAccumMs = 0;
    this.consecutiveStallFrames = 0;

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
    this.consecutiveStallFrames = 0;
    this.lastSwitchAtMs = performance.now();
    return this.getActiveProfile();
  }

  recordFrame(deltaMs: number): QualityProfile | null {
    if (this.preference !== 'AUTO' || this.activeTier === 'STATIC') {
      return null;
    }

    // Экстренное понижение при тяжёлом зависании кадров (> 220 мс подряд)
    if (deltaMs > 220) {
      this.consecutiveStallFrames += 1;
      if (this.consecutiveStallFrames >= 3) {
        const nextLower = this.stepTier(1);
        if (nextLower !== this.activeTier) {
          return this.forceTier(nextLower);
        }
      }
    } else {
      this.consecutiveStallFrames = 0;
    }

    const clampedMs = Math.min(Math.max(deltaMs, 1), 250);
    this.emaFrameMs = this.emaFrameMs * 0.9 + clampedMs * 0.1;

    const profile = this.getActiveProfile();
    const now = performance.now();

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
      this.underBudgetAccumMs >= QUALITY_HYSTERESIS.upgradeAfterMs
    ) {
      const nextHigher = this.stepTier(-1);
      if (nextHigher !== this.activeTier) {
        return this.forceTier(nextHigher);
      }
    }

    return null;
  }

  private stepTier(direction: 1 | -1): QualityTier {
    const idx = QUALITY_ORDER_DESC.indexOf(this.activeTier);
    if (idx === -1) return 'BALANCED';
    const maxIndex = QUALITY_ORDER_DESC.indexOf('LITE');
    const nextIdx = Math.max(0, Math.min(maxIndex, idx + direction));
    return QUALITY_ORDER_DESC[nextIdx] ?? 'BALANCED';
  }
}
