import { useEffect, useState, type MouseEvent } from 'react';
import { voiceNarrator, type VoiceNarratorSnapshot } from '@/audio/voiceNarrator';
import { experienceBus } from '@/core/state/experienceBus';

export interface VoiceReadButtonProps {
  readonly clipId: string;
  readonly text: string;
  readonly label?: string;
  readonly ariaLabel?: string;
  readonly compact?: boolean;
  readonly stopPropagation?: boolean;
}

export function VoiceReadButton({
  clipId,
  text,
  label = 'Озвучить',
  ariaLabel,
  compact = false,
  stopPropagation = false,
}: VoiceReadButtonProps) {
  const [state, setState] = useState<VoiceNarratorSnapshot>(() => voiceNarrator.getSnapshot());

  useEffect(() => {
    return voiceNarrator.subscribe(setState);
  }, []);

  if (!voiceNarrator.isSupported()) {
    return null;
  }

  const isThisClip = state.activeClipId === clipId;
  const isPlaying = isThisClip && state.status === 'playing';
  const isLoading = isThisClip && state.status === 'loading';
  const isPaused = isThisClip && state.status === 'paused';
  const isActive = isPlaying || isLoading || isPaused;

  const buttonText = isLoading
    ? 'Загрузка…'
    : isPlaying
      ? 'Пауза'
      : isPaused
        ? 'Продолжить'
        : label;

  const handleToggle = (event: MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) {
      event.stopPropagation();
    }
    experienceBus.emit('uiSound', 'click');
    voiceNarrator.toggle(clipId, text);
  };

  const handleStop = (event: MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) {
      event.stopPropagation();
    }
    experienceBus.emit('uiSound', 'click');
    voiceNarrator.stop();
  };

  return (
    <span className={compact ? 'voice-control-wrap is-compact no-print' : 'voice-control-wrap no-print'}>
      <button
        type="button"
        className={
          isActive
            ? 'btn btn-ghost voice-btn is-active'
            : 'btn btn-ghost voice-btn'
        }
        data-voice-state={isThisClip ? state.status : 'idle'}
        aria-pressed={isPlaying}
        aria-label={ariaLabel ?? `${buttonText}: ${label}`}
        onClick={handleToggle}
      >
        <span className="voice-wave" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span>{buttonText}</span>
        {isActive && (
          <span
            className="voice-progress-bar"
            style={{ transform: `scaleX(${Math.max(0.04, state.progress).toFixed(3)})` }}
            aria-hidden="true"
          />
        )}
      </button>

      {isActive && (
        <button
          type="button"
          className="btn btn-ghost voice-stop-btn"
          aria-label="Остановить озвучку"
          title="Остановить озвучку"
          onClick={handleStop}
        >
          ■
        </button>
      )}
    </span>
  );
}
