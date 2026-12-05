import { AVAILABLE_VOICE_CLIPS } from '@/audio/voiceManifest';
import { experienceBus } from '@/core/state/experienceBus';

export type VoicePlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'unsupported';

export interface VoiceNarratorSnapshot {
  readonly activeClipId: string | null;
  readonly status: VoicePlaybackStatus;
  readonly progress: number;
  readonly source: 'studio-mp3' | 'speech-synthesis' | null;
}

type Listener = (snapshot: VoiceNarratorSnapshot) => void;

const SPEECH_REPLACEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/ПП\s*РФ\s*№\s*/gu, 'Постановление Правительства Российской Федерации номер '],
  [/ПП\s*№\s*/gu, 'Постановление Правительства номер '],
  [/(?<![\p{L}\p{N}])ТК\s*РФ(?![\p{L}\p{N}])/gu, 'Трудовой кодекс Российской Федерации'],
  [/(?<![\p{L}\p{N}])ГК\s*РФ(?![\p{L}\p{N}])/gu, 'Гражданский кодекс Российской Федерации'],
  [/ФЗ\s*№\s*/gu, 'Федеральный закон номер '],
  [/125-ФЗ/gu, '125-й Федеральный закон'],
  [/426-ФЗ/gu, '426-й Федеральный закон'],
  [/323-ФЗ/gu, '323-й Федеральный закон'],
  [/116-ФЗ/gu, '116-й Федеральный закон'],
  [/197-ФЗ/gu, '197-й Федеральный закон'],
  [/(?<![\p{L}\p{N}])СУОТ(?![\p{L}\p{N}])/gu, 'система управления охраной труда'],
  [/(?<![\p{L}\p{N}])СОУТ(?![\p{L}\p{N}])/gu, 'специальная оценка условий труда'],
  [/(?<![\p{L}\p{N}])СИЗ(?![\p{L}\p{N}])/gu, 'средства индивидуальной защиты'],
  [/(?<![\p{L}\p{N}])ОПР(?![\p{L}\p{N}])/gu, 'оценка профессиональных рисков'],
  [/(?<![\p{L}\p{N}])ИОТ(?![\p{L}\p{N}])/gu, 'инструкция по охране труда'],
  [/(?<![\p{L}\p{N}])ПВТР(?![\p{L}\p{N}])/gu, 'правила внутреннего трудового распорядка'],
  [/(?<![\p{L}\p{N}])ГПХ(?![\p{L}\p{N}])/gu, 'гражданско-правового характера'],
  [/(?<![\p{L}\p{N}])ГИТ(?![\p{L}\p{N}])/gu, 'Государственная инспекция труда'],
  [/(?<![\p{L}\p{N}])НПА(?![\p{L}\p{N}])/gu, 'нормативные правовые акты'],
  [/(?<![\p{L}\p{N}])ЛНА(?![\p{L}\p{N}])/gu, 'локальные нормативные акты'],
  [/(?<![\p{L}\p{N}])РПО(?![\p{L}\p{N}])/gu, 'работы повышенной опасности'],
  [/(?<![\p{L}\p{N}])ОЗП(?![\p{L}\p{N}])/gu, 'ограниченные и замкнутые пространства'],
  [/(?<![\p{L}\p{N}])ПОТ(?![\p{L}\p{N}])/gu, 'правила по охране труда'],
  [/(?<![\p{L}\p{N}])ЛПП(?![\p{L}\p{N}])/gu, 'лечебно-профилактическое питание'],
  [/(?<![\p{L}\p{N}])УЗО(?![\p{L}\p{N}])/gu, 'устройство защитного отключения'],
  [/(?<![\p{L}\p{N}])МФУ(?![\p{L}\p{N}])/gu, 'многофункциональные устройства'],
  [/(?<![\p{L}\p{N}])ПК(?![\p{L}\p{N}])/gu, 'персональный компьютер'],
  [/(?<![\p{L}\p{N}])ЧС(?![\p{L}\p{N}])/gu, 'чрезвычайные ситуации'],
  [/(?<![\p{L}\p{N}])НС(?![\p{L}\p{N}])/gu, 'несчастный случай'],
  [/(?<![\p{L}\p{N}])ОТ(?![\p{L}\p{N}])/gu, 'охрана труда'],
  [/(?<![\p{L}\p{N}])в\s*т\.ч\./gu, 'в том числе'],
  [/(?<![\p{L}\p{N}])и\s*др\./gu, 'и другие'],
  [/(?<![\p{L}\p{N}])ред\.\s*/gu, 'редакция '],
  [/(?<![\p{L}\p{N}])ст\.\s*/gu, 'статья '],
  [/(?<![\p{L}\p{N}])ч\.\s*/gu, 'часть '],
  [/(?<![\p{L}\p{N}])пп\.\s*/gu, 'пункты '],
  [/(?<![\p{L}\p{N}])п\.\s*/gu, 'пункт '],
  [/(?<![\p{L}\p{N}])к\.д\./gu, 'календарных дней'],
  [/(?<![\p{L}\p{N}])мес\./gu, 'месяцев'],
  [/(?<![\p{L}\p{N}])vs(?![\p{L}\p{N}])/giu, 'против'],
  [/№\s*/gu, 'номер '],
  [/[·•→]/gu, ', '],
  [/\s*\/\s*/gu, ', '],
];

export function normalizeSafetyTextForSpeech(raw: string): string {
  let result = raw.replace(/\s+/g, ' ').trim();
  for (const [pattern, replacement] of SPEECH_REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }
  return result.replace(/\s+([,.;:!?])/g, '$1').replace(/,\s*,+/g, ', ').trim();
}

function splitIntoSpeechChunks(text: string, maxLen = 210): string[] {
  const sentences = text
    .split(/(?<=[.!?])\s+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const chunks: string[] = [];
  let buffer = '';

  const flushBuffer = () => {
    const trimmed = buffer.trim();
    if (trimmed) chunks.push(trimmed);
    buffer = '';
  };

  for (const sentence of sentences) {
    if (sentence.length > maxLen) {
      flushBuffer();
      const clauses = sentence.split(/(?<=[,;:])\s+/u);
      for (const clause of clauses) {
        if ((buffer + ' ' + clause).trim().length <= maxLen) {
          buffer = (buffer + ' ' + clause).trim();
        } else {
          flushBuffer();
          buffer = clause.trim();
        }
      }
      flushBuffer();
    } else if ((buffer + ' ' + sentence).trim().length <= maxLen) {
      buffer = (buffer + ' ' + sentence).trim();
    } else {
      flushBuffer();
      buffer = sentence;
    }
  }
  flushBuffer();

  return chunks.length > 0 ? chunks : [text];
}

function pickBestRussianVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const ruVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('ru'));
  if (ruVoices.length === 0) return null;

  const preferredKeywords = [
    'dmitry',
    'svetlana',
    'dariya',
    'google русский',
    'google russian',
    'yandex',
    'pavel',
    'irina',
    'milena',
    'yuri',
  ];

  for (const kw of preferredKeywords) {
    const match = ruVoices.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }

  return ruVoices[0] ?? null;
}

function resolveClipUrl(clipId: string): string {
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  return `${base}assets/voice/${encodeURIComponent(clipId)}.mp3`;
}

class VoiceNarratorService {
  private readonly listeners = new Set<Listener>();
  private snapshot: VoiceNarratorSnapshot = {
    activeClipId: null,
    status: 'idle',
    progress: 0,
    source: null,
  };

  private audioEl: HTMLAudioElement | null = null;
  private speechChunks: string[] = [];
  private speechChunkIdx = 0;
  private speechRunToken = 0;
  private musicDucked = false;

  getSnapshot(): VoiceNarratorSnapshot {
    return this.snapshot;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return typeof Audio !== 'undefined' || 'speechSynthesis' in window;
  }

  toggle(clipId: string, rawText: string): void {
    if (this.snapshot.activeClipId === clipId) {
      if (this.snapshot.status === 'playing' || this.snapshot.status === 'loading') {
        this.pause();
        return;
      }
      if (this.snapshot.status === 'paused') {
        this.resume();
        return;
      }
    }
    this.play(clipId, rawText);
  }

  play(clipId: string, rawText: string): void {
    this.stopInternal(false);
    const cleaned = normalizeSafetyTextForSpeech(rawText);
    if (!cleaned) return;

    if (AVAILABLE_VOICE_CLIPS.has(clipId) && typeof Audio !== 'undefined') {
      this.startStudioAudio(clipId, cleaned);
      return;
    }

    this.startSpeechSynthesis(clipId, cleaned);
  }

  pause(): void {
    if (this.snapshot.status !== 'playing' && this.snapshot.status !== 'loading') return;

    if (this.snapshot.source === 'studio-mp3' && this.audioEl) {
      this.audioEl.pause();
      this.setDucking(false);
      this.emitState({ ...this.snapshot, status: 'paused' });
      return;
    }

    if (this.snapshot.source === 'speech-synthesis' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.pause();
      this.setDucking(false);
      this.emitState({ ...this.snapshot, status: 'paused' });
    }
  }

  resume(): void {
    if (this.snapshot.status !== 'paused') return;

    if (this.snapshot.source === 'studio-mp3' && this.audioEl) {
      this.setDucking(true);
      void this.audioEl.play().catch(() => {
        this.stop();
      });
      this.emitState({ ...this.snapshot, status: 'playing' });
      return;
    }

    if (this.snapshot.source === 'speech-synthesis' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.setDucking(true);
      window.speechSynthesis.resume();
      this.emitState({ ...this.snapshot, status: 'playing' });
    }
  }

  stop(): void {
    this.stopInternal(true);
  }

  private startStudioAudio(clipId: string, fallbackText: string): void {
    const audio = new Audio(resolveClipUrl(clipId));
    audio.preload = 'auto';
    this.audioEl = audio;
    const runToken = ++this.speechRunToken;

    this.emitState({
      activeClipId: clipId,
      status: 'loading',
      progress: 0,
      source: 'studio-mp3',
    });

    audio.addEventListener('playing', () => {
      if (this.speechRunToken !== runToken) return;
      this.setDucking(true);
      this.emitState({
        activeClipId: clipId,
        status: 'playing',
        progress: this.snapshot.progress,
        source: 'studio-mp3',
      });
    });

    audio.addEventListener('timeupdate', () => {
      if (this.speechRunToken !== runToken) return;
      const dur = audio.duration;
      const progress = Number.isFinite(dur) && dur > 0 ? Math.min(1, audio.currentTime / dur) : 0;
      this.emitState({
        ...this.snapshot,
        progress,
      });
    });

    audio.addEventListener('ended', () => {
      if (this.speechRunToken !== runToken) return;
      this.stopInternal(true);
    });

    audio.addEventListener('error', () => {
      if (this.speechRunToken !== runToken) return;
      this.cleanupAudioEl();
      this.startSpeechSynthesis(clipId, fallbackText);
    });

    void audio.play().catch(() => {
      if (this.speechRunToken !== runToken) return;
      this.cleanupAudioEl();
      this.startSpeechSynthesis(clipId, fallbackText);
    });
  }

  private startSpeechSynthesis(clipId: string, normalizedText: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.emitState({
        activeClipId: clipId,
        status: 'unsupported',
        progress: 0,
        source: null,
      });
      return;
    }

    const runToken = ++this.speechRunToken;
    this.speechChunks = splitIntoSpeechChunks(normalizedText);
    this.speechChunkIdx = 0;

    window.speechSynthesis.cancel();
    this.setDucking(true);
    this.emitState({
      activeClipId: clipId,
      status: 'playing',
      progress: 0.02,
      source: 'speech-synthesis',
    });

    const speakNext = () => {
      if (this.speechRunToken !== runToken) return;
      const chunk = this.speechChunks[this.speechChunkIdx];
      if (!chunk) {
        this.stopInternal(true);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = 'ru-RU';
      utterance.rate = 0.98;
      utterance.pitch = 1.0;

      const voice = pickBestRussianVoice();
      if (voice) {
        utterance.voice = voice;
      }

      utterance.onend = () => {
        if (this.speechRunToken !== runToken) return;
        this.speechChunkIdx += 1;
        const progress = Math.min(1, this.speechChunkIdx / Math.max(1, this.speechChunks.length));
        if (this.speechChunkIdx >= this.speechChunks.length) {
          this.stopInternal(true);
        } else {
          this.emitState({
            activeClipId: clipId,
            status: 'playing',
            progress,
            source: 'speech-synthesis',
          });
          speakNext();
        }
      };

      utterance.onerror = () => {
        if (this.speechRunToken !== runToken) return;
        this.stopInternal(true);
      };

      window.speechSynthesis.speak(utterance);
    };

    speakNext();
  }

  private cleanupAudioEl(): void {
    if (!this.audioEl) return;
    this.audioEl.pause();
    this.audioEl.removeAttribute('src');
    this.audioEl.load();
    this.audioEl = null;
  }

  private stopInternal(emitIdle: boolean): void {
    this.speechRunToken += 1;
    this.cleanupAudioEl();
    this.speechChunks = [];
    this.speechChunkIdx = 0;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    this.setDucking(false);

    if (emitIdle) {
      this.emitState({
        activeClipId: null,
        status: 'idle',
        progress: 0,
        source: null,
      });
    }
  }

  private setDucking(active: boolean): void {
    if (this.musicDucked === active) return;
    this.musicDucked = active;
    experienceBus.emit('examAudioMute', active);
  }

  private emitState(next: VoiceNarratorSnapshot): void {
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }
}

export const voiceNarrator = new VoiceNarratorService();
