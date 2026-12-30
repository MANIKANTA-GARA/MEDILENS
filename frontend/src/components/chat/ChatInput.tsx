import React, { useState } from 'react';
import { Send } from 'lucide-react';

const MAX_CHAT_LENGTH = 1000;

export function ChatInput({
  onSend,
  disabled,
}: {
  onSend: (question: string) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText('');
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-1.5">
      <div className="flex items-end gap-3">
        <div className="flex-1">
          <label htmlFor="chat-question-input" className="sr-only">
            Ask a question about this report
          </label>
          <textarea
            id="chat-question-input"
            rows={2}
            maxLength={MAX_CHAT_LENGTH}
            value={text}
            disabled={disabled}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            placeholder="Ask about a test value, medical term, or request an explanation in your language..."
            className="w-full resize-none rounded-xl border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 body-5 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <button type="submit" disabled={disabled || !text.trim()} className="ml-btn-primary">
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>Send</span>
        </button>
      </div>
      {text.length > MAX_CHAT_LENGTH - 150 && (
        <p className="caption-5 ml-text-muted text-right">
          {text.length} / {MAX_CHAT_LENGTH} characters
        </p>
      )}
    </form>
  );
}
