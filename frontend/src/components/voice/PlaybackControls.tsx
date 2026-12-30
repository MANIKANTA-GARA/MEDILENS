import { Loader2, Pause, Play, Square } from 'lucide-react';
import type { PlaybackStatus } from '../../hooks/useSpeechSynthesis';

export function PlaybackControls({
  status,
  rate,
  onPlay,
  onPause,
  onResume,
  onStop,
  onRateChange,
  disabled,
}: {
  status: PlaybackStatus;
  rate: number;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onRateChange: (nextRate: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === 'idle' && (
        <button
          type="button"
          disabled={disabled}
          onClick={onPlay}
          className="ml-btn-primary button-sm"
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          <span>Listen to explanation</span>
        </button>
      )}

      {status === 'loading' && (
        <button type="button" disabled className="ml-btn-primary button-sm opacity-80">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Generating voice audio...</span>
        </button>
      )}

      {status === 'playing' && (
        <button type="button" onClick={onPause} className="ml-btn-secondary button-sm">
          <Pause className="h-4 w-4" aria-hidden="true" />
          <span>Pause</span>
        </button>
      )}

      {status === 'paused' && (
        <button type="button" onClick={onResume} className="ml-btn-primary button-sm">
          <Play className="h-4 w-4" aria-hidden="true" />
          <span>Resume</span>
        </button>
      )}

      {status !== 'idle' && (
        <button type="button" onClick={onStop} className="ml-btn-secondary button-sm">
          <Square className="h-4 w-4" aria-hidden="true" />
          <span>{status === 'loading' ? 'Cancel' : 'Stop'}</span>
        </button>
      )}

      <select
        aria-label="Speech playback speed"
        value={rate}
        onChange={(e) => onRateChange(Number(e.target.value))}
        className="rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-2 py-2 caption-1 focus:outline-none focus:ring-2 focus:ring-teal-600"
      >
        <option value={0.85}>0.85x Slow</option>
        <option value={0.95}>0.95x Normal</option>
        <option value={1.15}>1.15x Faster</option>
      </select>
    </div>
  );
}
