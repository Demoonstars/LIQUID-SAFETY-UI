import type { SceneId } from '@/core/contracts/engine';

/**
 * Карта пользовательских MP3-треков (например, из Suno AI).
 * Положите .mp3 в public/assets/audio/ и укажите относительный путь,
 * например: hub: './assets/audio/hub-ambient.mp3'.
 * Пока указан null — без 404-ошибок работает встроенный Web Audio эмбиент.
 */
export const SCENE_AUDIO_TRACKS: Readonly<Record<SceneId, string | null>> = {
  hub: null, // './assets/audio/hub-ambient.mp3',
  industrial: null, // './assets/audio/industrial-ambient.mp3',
  fire: null, // './assets/audio/fire-ambient.mp3',
  life: null, // './assets/audio/life-ambient.mp3',
  resilience: null, // './assets/audio/resilience-ambient.mp3',
};
