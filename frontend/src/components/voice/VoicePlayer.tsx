import { Volume2 } from 'lucide-react';
import type { SupportedLanguage } from '../../schemas/medical.schemas';
import type { PlaybackStatus, TtsProviderMode } from '../../hooks/useSpeechSynthesis';
import type { TtsVoiceOption } from '../../types/api';
import { PlaybackControls } from './PlaybackControls';
import { VoiceLanguageSelector } from './VoiceLanguageSelector';

export function VoicePlayer({
  language,
  onLanguageChange,
  fullText,
  speech,
}: {
  language: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  fullText: string;
  speech: {
    isSupported: boolean;
    provider?: TtsProviderMode;
    status: PlaybackStatus;
    rate: number;
    setRate: (r: number) => void;
    activeSectionLabel: string | null;
    hasExactLanguageVoice: boolean;
    matchedVoiceName: string | null;
    voices?: TtsVoiceOption[];
    selectedVoiceId?: string;
    setSelectedVoiceId?: (voiceId: string) => void;
    errorMessage: string | null;
    speak: (text: string, label?: string) => void;
    pause: () => void;
    resume: () => void;
    stop: () => void;
  };
}) {
  const providerLabel = speech.provider === 'elevenlabs' ? 'ElevenLabs Voice' : 'Browser Voice';

  return (
    <div className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Volume2 className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="body-4 font-semibold">Voice Explanation</p>
              <span className="rounded border border-[var(--ml-border)] bg-[var(--ml-bg-card)] px-2 py-0.5 caption-4 ml-text-muted">
                {providerLabel}
              </span>
            </div>
            <p className="caption-4 ml-text-muted">
              {speech.status === 'loading'
                ? `Preparing ${speech.activeSectionLabel || 'explanation'} audio...`
                : speech.activeSectionLabel
                  ? `Speaking: ${speech.activeSectionLabel}`
                  : speech.matchedVoiceName
                    ? `Voice ready: ${speech.matchedVoiceName}`
                    : 'Listen to the plain language summary or replay individual cards below'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {speech.voices && speech.voices.length > 1 && speech.setSelectedVoiceId && (
            <select
              aria-label="Voice speaker"
              value={speech.selectedVoiceId || speech.voices[0]?.voice_id || ''}
              onChange={(e) => speech.setSelectedVoiceId!(e.target.value)}
              className="rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 caption-1 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {speech.voices.map((voice) => (
                <option key={voice.voice_id} value={voice.voice_id}>
                  {voice.name}
                </option>
              ))}
            </select>
          )}
          <VoiceLanguageSelector value={language} onChange={onLanguageChange} />
        </div>
      </div>

      <PlaybackControls
        status={speech.status}
        rate={speech.rate}
        onPlay={() => speech.speak(fullText, 'Full Explanation')}
        onPause={speech.pause}
        onResume={speech.resume}
        onStop={speech.stop}
        onRateChange={speech.setRate}
        disabled={!fullText.trim()}
      />

      {speech.errorMessage && (
        <p
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 p-3 caption-2 text-amber-950"
        >
          {speech.errorMessage}
        </p>
      )}
    </div>
  );
}
