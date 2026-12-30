import { useEffect, useRef } from 'react';
import { MessageSquareHeart, RefreshCw } from 'lucide-react';
import type { SupportedLanguage } from '../../schemas/medical.schemas';
import type { ChatMessageItem } from '../../types/api';
import { ChatInput } from './ChatInput';
import { ChatMessage } from './ChatMessage';
import { SuggestedQuestions } from './SuggestedQuestions';

export function ChatWindow({
  messages,
  language = 'en',
  sending,
  error,
  suggestedQuestions,
  onSend,
  onRetry,
  onListen,
}: {
  messages: ChatMessageItem[];
  language?: SupportedLanguage;
  sending: boolean;
  error: string | null;
  suggestedQuestions?: string[];
  onSend: (question: string) => void;
  onRetry?: () => void;
  onListen?: (text: string) => void;
}) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  return (
    <div className="flex flex-col rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] overflow-hidden">
      <div
        role="log"
        aria-label="Follow up conversation"
        className="h-[460px] overflow-y-auto p-4 sm:p-6 space-y-4 bg-[var(--ml-bg-subtle)]"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] text-teal-700">
              <MessageSquareHeart className="h-6 w-6" aria-hidden="true" />
            </span>
            <h3 className="title-2 font-semibold">Ask about your analyzed report</h3>
            <p className="body-6 ml-text-secondary">
              MediLens answers using only the details extracted from this document and will remind
              you whenever a medical question belongs with your doctor.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} language={language} onListen={onListen} />
          ))
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="w-64 animate-pulse rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-4 space-y-2">
              <div className="h-3 w-24 rounded bg-[var(--ml-bg-elevated)]" />
              <div className="h-4 w-full rounded bg-[var(--ml-bg-elevated)]" />
              <div className="h-4 w-3/4 rounded bg-[var(--ml-bg-elevated)]" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-4 space-y-4">
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-300 bg-red-50 p-3 caption-2 text-red-900"
          >
            <span>{error}</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2.5 py-1 caption-3 text-red-900 hover:bg-red-100"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Try again</span>
              </button>
            )}
          </div>
        )}
        <SuggestedQuestions questions={suggestedQuestions} onSelect={onSend} disabled={sending} />
        <ChatInput onSend={onSend} disabled={sending} />
      </div>
    </div>
  );
}
