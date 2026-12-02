export type QualityTier = 'CINEMATIC' | 'HIGH' | 'BALANCED' | 'LITE' | 'STATIC';
export type QualityPreference = 'AUTO' | QualityTier;

export type MotionPreference = 'SYSTEM' | 'REDUCED' | 'NONE';

export interface UserPreferences {
  readonly schemaVersion: 1;
  qualityPreference: QualityPreference;
  motionPreference: MotionPreference;
  focusMode: boolean;
  highContrast: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0..1
  introSeen: boolean;
}

export interface EffectiveExperienceState {
  readonly qualityTier: QualityTier;
  readonly webglEnabled: boolean;
  readonly reducedMotion: boolean;
  readonly decorativeMotionAllowed: boolean;
  readonly focusMode: boolean;
  readonly highContrast: boolean;
  readonly soundActive: boolean;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  schemaVersion: 1,
  qualityPreference: 'AUTO',
  motionPreference: 'SYSTEM',
  focusMode: false,
  highContrast: false,
  soundEnabled: false,
  soundVolume: 0.4,
  introSeen: false,
};
