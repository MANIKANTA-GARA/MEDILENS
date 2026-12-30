import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { SafetyDisclaimer } from '../components/analysis/SafetyDisclaimer';
import { UrgentNoticeBanner } from '../components/analysis/UrgentNoticeBanner';
import { ChatWindow } from '../components/chat/ChatWindow';
import { getAnalysisRoute } from '../components/dashboard/RecentReports';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { LoadingScreen } from '../components/layout/LoadingScreen';
import { LanguageSelector } from '../components/upload/LanguageSelector';
import { PlaybackControls } from '../components/voice/PlaybackControls';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import type { SupportedLanguage } from '../schemas/medical.schemas';
import { api } from '../services/apiClient';
import type { ChatMessageItem } from '../types/api';

export function ChatPage() {
  const { id = '' } = useParams();
  const { language: preferredLang, voiceEnabled } = useAccessibility();

  const [chatLanguage, setChatLanguage] = useState<SupportedLanguage>(preferredLang);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [chatError, setChatError] = useState<string | null>(null);
  const [lastQuestion, setLastQuestion] = useState<string | null>(null);

  const isTempReport = id.startsWith('temp-');
  const reportQuery = useQuery({
    queryKey: ['report', id],
    queryFn: () => api.getReport(id),
    enabled: Boolean(id),
    staleTime: isTempReport ? 5 * 60_000 : 30_000,
    retry: isTempReport ? false : 1,
  });

  const historyQuery = useQuery({
    queryKey: ['chat-history', id],
    queryFn: () => api.getChatHistory(id),
    enabled: Boolean(id),
  });

  useEffect(() => {
    if (reportQuery.data) {
      setChatLanguage(reportQuery.data.report.selected_language);
    }
  }, [reportQuery.data]);

  useEffect(() => {
    if (historyQuery.data) {
      setConversationId(historyQuery.data.conversation.id);
      setMessages(historyQuery.data.messages);
    }
  }, [historyQuery.data]);

  const speech = useSpeechSynthesis(chatLanguage);

  const sendMutation = useMutation({
    mutationFn: (question: string) =>
      api.sendChatMessage({
        report_id: id,
        conversation_id: conversationId?.startsWith('temp-') ? undefined : conversationId,
        question,
        language: chatLanguage,
      }),
    onMutate: (question) => {
      setChatError(null);
      setLastQuestion(question);
      const optimisticUser: ChatMessageItem = {
        id: `local-${Date.now()}`,
        role: 'user',
        content: question,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUser]);
    },
    onSuccess: (res) => {
      setConversationId(res.conversation_id);
      setLastQuestion(null);
      const assistantMsg: ChatMessageItem = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: res.answer,
        metadata: {
          based_on_report: res.based_on_report,
          uncertainty: res.uncertainty,
          requires_professional_consultation: res.requires_professional_consultation,
          safety_message: res.safety_message,
        },
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    },
    onError: (err) => {
      setChatError(err instanceof Error ? err.message : 'Unable to get an answer right now.');
    },
  });

  if (reportQuery.isLoading || historyQuery.isLoading) {
    return (
      <DashboardLayout title="Follow Up Assistant">
        <LoadingScreen label="Loading report conversation" />
      </DashboardLayout>
    );
  }

  const report = reportQuery.data?.report;

  return (
    <DashboardLayout
      title="Follow Up Assistant"
      subtitle={report ? `Connected to: ${report.document_name}` : 'Contextual document chat'}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {report && (
            <Link
              to={getAnalysisRoute(report)}
              className="inline-flex items-center gap-2 body-5 text-teal-700 hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to report explanation</span>
            </Link>
          )}

          <div className="w-full sm:w-64">
            <LanguageSelector
              id="chat-language"
              label="Reply language"
              value={chatLanguage}
              onChange={setChatLanguage}
            />
          </div>
        </div>

        <UrgentNoticeBanner urgentNotice={report?.urgent_notice} />

        {voiceEnabled && (speech.status !== 'idle' || speech.errorMessage) && (
          <div className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-4 space-y-2">
            {speech.status !== 'idle' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="caption-2 ml-text-muted">
                  {speech.status === 'loading'
                    ? 'Generating assistant voice audio...'
                    : `Speaking: ${speech.activeSectionLabel || 'Assistant Reply'}`}
                </span>
                <PlaybackControls
                  status={speech.status}
                  rate={speech.rate}
                  onPlay={() => {}}
                  onPause={speech.pause}
                  onResume={speech.resume}
                  onStop={speech.stop}
                  onRateChange={speech.setRate}
                />
              </div>
            )}
            {speech.errorMessage && (
              <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 caption-2 text-amber-950">
                {speech.errorMessage}
              </p>
            )}
          </div>
        )}

        <ChatWindow
          messages={messages}
          language={chatLanguage}
          sending={sendMutation.isPending}
          error={chatError}
          suggestedQuestions={reportQuery.data?.doctor_questions.slice(0, 4).map((q) => q.question)}
          onSend={(question) => sendMutation.mutate(question)}
          onRetry={lastQuestion ? () => sendMutation.mutate(lastQuestion) : undefined}
          onListen={voiceEnabled ? (text) => speech.speak(text, 'Assistant Reply') : undefined}
        />

        <SafetyDisclaimer />
      </div>
    </DashboardLayout>
  );
}
