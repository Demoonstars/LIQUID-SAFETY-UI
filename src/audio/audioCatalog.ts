import type { SceneId } from '@/core/contracts/engine';

export const SCENE_AUDIO_TRACKS: Readonly<Record<SceneId, string | null>> = {
  hub: './assets/audio/hub-ambient.mp3',
  industrial: './assets/audio/industrial-ambient.mp3',
  fire: './assets/audio/fire-ambient.mp3',
  electrical: './assets/audio/industrial-ambient.mp3',
  life: './assets/audio/life-ambient.mp3',
  resilience: './assets/audio/resilience-ambient.mp3',
  process: './assets/audio/industrial-ambient.mp3',
};
