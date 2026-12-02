import type { SceneId } from '@/core/contracts/engine';

/**
 * Карта пользовательских MP3-треков (Suno AI) в папке public/assets/audio/.
 * При отсутствии файла или ошибке сети AmbientAudioEngine автоматически
 * переходит на встроенный Web Audio синтезатор без сбоя интерфейса.
 */
export const SCENE_AUDIO_TRACKS: Readonly<Record<SceneId, string | null>> = {
  hub: './assets/audio/hub-ambient.mp3',
  industrial: './assets/audio/industrial-ambient.mp3',
  fire: './assets/audio/fire-ambient.mp3',
  life: './assets/audio/life-ambient.mp3',
  resilience: './assets/audio/resilience-ambient.mp3',
};
