/**
 * Список предсгенерированных студийных нейро-аудиофайлов из public/assets/voice/<clipId>.mp3.
 * Автоматически обновляется скриптом scripts/generate_voiceovers.py.
 * Если clipId ещё нет в списке, voiceNarrator мгновенно использует
 * встроенный синтез речи с нормализацией терминов охраны труда (без 404 в консоли).
 */
export const AVAILABLE_VOICE_CLIPS: ReadonlySet<string> = new Set<string>([]);
