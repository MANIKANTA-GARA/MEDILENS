import { ShieldAlert, Volume2 } from 'lucide-react';
import type { SupportedLanguage } from '../../schemas/medical.schemas';
import type { ChatMessageItem } from '../../types/api';

export function ChatMessage({
  message,
  language = 'en',
  onListen,
}: {
  message: ChatMessageItem;
  language?: SupportedLanguage;
  onListen?: (text: string) => void;
}) {
  const isUser = message.role === 'user';
  const basedOnReport = message.metadata?.based_on_report ?? message.based_on_report;
  const safetyMsg = message.metadata?.safety_message ?? message.safety_message;

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[88%] rounded-2xl border p-4 space-y-2 ${
          isUser
            ? 'border-teal-700 bg-teal-700 text-white'
            : 'border-[var(--ml-border)] bg-[var(--ml-bg-card)]'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="caption-4 opacity-80">{isUser ? 'You' : 'MediLens Assistant'}</p>
          {!isUser && onListen && (
            <button
              type="button"
              onClick={() =>
                onListen(`${message.content} ${safetyMsg ?? ''}`.trim())
              }
              aria-label="Listen to this answer"
              className="rounded-lg border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-1.5 hover:bg-[var(--ml-bg-elevated)]"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <p lang={isUser ? undefined : language} className="body-6 whitespace-pre-line">
          {message.content}
        </p>

        {!isUser && basedOnReport === false && (
          <p className="caption-4 ml-text-muted">
            General educational medical information, not taken from your uploaded document.
          </p>
        )}

        {!isUser && message.metadata?.uncertainty && (
          <p className="caption-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-amber-950">
            Uncertainty noted: {message.metadata.uncertainty}
          </p>
        )}

        {!isUser && safetyMsg && (
          <p className="flex items-start gap-1.5 caption-5 ml-text-muted border-t border-[var(--ml-border)] pt-2">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{safetyMsg}</span>
          </p>
        )}
      </div>
    </div>
  );
}
