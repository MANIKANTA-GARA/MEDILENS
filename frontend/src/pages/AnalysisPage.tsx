import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { AnalysisHeader } from '../components/analysis/AnalysisHeader';
import { DoctorQuestionsCard } from '../components/analysis/DoctorQuestionsCard';
import { DocumentSummary } from '../components/analysis/DocumentSummary';
import { ExtractedTextDisclosure } from '../components/analysis/ExtractedTextDisclosure';
import { LabResultsTable } from '../components/analysis/LabResultsTable';
import { SafetyDisclaimer } from '../components/analysis/SafetyDisclaimer';
import { UrgentNoticeBanner } from '../components/analysis/UrgentNoticeBanner';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { LoadingScreen } from '../components/layout/LoadingScreen';
import { VoicePlayer } from '../components/voice/VoicePlayer';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import type { SupportedLanguage } from '../schemas/medical.schemas';
import { api } from '../services/apiClient';
import type { TranslationResult } from '../types/api';

export function AnalysisPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { voiceEnabled } = useAccessibility();

  const isTempReport = id.startsWith('temp-');
  const reportQuery = useQuery({
    queryKey: ['report', id],
    queryFn: () => api.getReport(id),
    enabled: Boolean(id),
    staleTime: isTempReport ? 5 * 60_000 : 30_000,
    retry: isTempReport ? false : 1,
  });

  const bundle = reportQuery.data;
  const [activeLang, setActiveLang] = useState<SupportedLanguage>('en');
  const [activeTranslation, setActiveTranslation] = useState<TranslationResult | null>(null);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [editingReview, setEditingReview] = useState(false);
  const [draftLabs, setDraftLabs] = useState<
    Array<{
      id?: string;
      index: number;
      test_name: string;
      value_text: string;
      unit: string;
      reference_range: string;
    }>
  >([]);

  useEffect(() => {
    if (!bundle) return;
    setActiveLang(bundle.report.selected_language);
    setActiveTranslation(bundle.report.translations?.[bundle.report.selected_language] ?? null);
    setDraftLabs(
      bundle.lab_results.map((r, index) => ({
        id: r.id,
        index,
        test_name: r.test_name,
        value_text:
          r.measured_value_text?.trim() ||
          (r.measured_value !== null ? String(r.measured_value) : ''),
        unit: r.unit || '',
        reference_range:
          r.reference_range && r.reference_range !== 'Reference range not provided'
            ? r.reference_range
            : '',
      }))
    );
  }, [bundle]);

  const speech = useSpeechSynthesis(activeLang);

  const translateMutation = useMutation({
    mutationFn: (targetLanguage: SupportedLanguage) => {
      if (!bundle) throw new Error('Report not loaded');
      return api.translateReport({
        report_id: bundle.report.id,
        source_language: bundle.report.selected_language,
        target_language: targetLanguage,
        original_explanation: bundle.report.summary || '',
        items: bundle.lab_results.map((r) => ({
          key: r.test_name,
          text: r.explanation || '',
          important_note: r.important_note || undefined,
        })),
        doctor_questions: bundle.doctor_questions.map((q) => q.question),
      });
    },
    onSuccess: (res) => {
      setTranslateError(null);
      setActiveLang(res.target_language);
      setActiveTranslation(res);
    },
    onError: (err) => {
      setTranslateError(err instanceof Error ? err.message : 'Translation failed.');
    },
  });

  const saveHistoryMutation = useMutation({
    mutationFn: () => api.saveTempReport(id),
    onSuccess: (saved) => {
      setSaveError(null);
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      navigate(`/analysis/${saved.report.id}`, { replace: true });
    },
    onError: (err) => {
      setSaveError(err instanceof Error ? err.message : 'Unable to save report.');
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () =>
      api.confirmReport(id, {
        lab_results: draftLabs.map((row) => {
          const trimmed = row.value_text.trim();
          const num = trimmed && /^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(trimmed) ? Number(trimmed) : null;
          return {
            id: row.id,
            index: row.index,
            test_name: row.test_name,
            value_text: trimmed || null,
            measured_value: num,
            unit: row.unit.trim() || null,
            reference_range: row.reference_range.trim() || null,
          };
        }),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['report', id], updated);
      setEditingReview(false);
    },
  });

  const regenerateQuestionsMutation = useMutation({
    mutationFn: () => api.generateDoctorQuestions({ report_id: id, language: activeLang }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['report', id] });
    },
  });

  const translatedMap = useMemo(() => {
    const map = new Map<string, { text: string; note?: string }>();
    if (activeTranslation?.translated_items) {
      for (const item of activeTranslation.translated_items) {
        map.set(item.key.toLowerCase(), {
          text: item.translated_text,
          note: item.important_note,
        });
      }
    }
    return map;
  }, [activeTranslation]);

  if (reportQuery.isLoading) {
    return (
      <DashboardLayout title="Laboratory Analysis">
        <LoadingScreen label="Loading report explanation" />
      </DashboardLayout>
    );
  }

  if (reportQuery.error || !bundle) {
    return (
      <DashboardLayout title="Laboratory Analysis">
        <div role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-6 text-red-900">
          {reportQuery.error instanceof Error
            ? reportQuery.error.message
            : 'Unable to load this report analysis.'}
        </div>
      </DashboardLayout>
    );
  }

  if (bundle.report.document_type === 'IMAGING_REPORT') {
    return <Navigate to={`/imaging/${bundle.report.id}`} replace />;
  }
  if (
    bundle.report.document_type === 'MEDICINE_PACKAGING' ||
    bundle.report.document_type === 'PRESCRIPTION'
  ) {
    return <Navigate to={`/medicine/${bundle.report.id}`} replace />;
  }

  const displayedSummary = activeTranslation?.translated_summary || bundle.report.summary || '';
  const displayedQuestions =
    activeTranslation?.translated_doctor_questions &&
    activeTranslation.translated_doctor_questions.length > 0
      ? activeTranslation.translated_doctor_questions
      : bundle.doctor_questions.map((q) => q.question);

  const fullSpeechText = [
    displayedSummary,
    ...bundle.lab_results.map((r) => {
      const tr = translatedMap.get(r.test_name.toLowerCase());
      const val =
        r.measured_value_text?.trim() ||
        (r.measured_value !== null ? `${r.measured_value} ${r.unit || ''}`.trim() : '');
      return `${r.test_name}: ${val}. Status ${r.status}. ${tr?.text || r.explanation || ''}`;
    }),
  ].join('. ');

  function handleLanguageSwitch(nextLang: SupportedLanguage) {
    if (nextLang === bundle!.report.selected_language) {
      setActiveLang(nextLang);
      setActiveTranslation(bundle!.report.translations?.[nextLang] ?? null);
      return;
    }
    const cached = bundle!.report.translations?.[nextLang];
    if (cached) {
      setActiveLang(nextLang);
      setActiveTranslation(cached);
      return;
    }
    translateMutation.mutate(nextLang);
  }

  return (
    <DashboardLayout
      title="Laboratory Analysis"
      subtitle="Extracted measurements verified against printed reference ranges"
    >
      <div className="space-y-6">
        <AnalysisHeader
          bundle={bundle}
          activeLanguage={activeLang}
          onLanguageChange={handleLanguageSwitch}
          translating={translateMutation.isPending}
          onSaveToHistory={() => saveHistoryMutation.mutate()}
          savingHistory={saveHistoryMutation.isPending}
          saveError={saveError}
          translationVerified={activeTranslation?.translation_verified}
        />

        <UrgentNoticeBanner urgentNotice={bundle.report.urgent_notice} />

        {translateError && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 body-6 text-red-900">
            {translateError}
          </div>
        )}

        {bundle.report.requires_manual_review && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950 space-y-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="body-4 font-semibold">Manual confirmation suggested</p>
                  <p className="caption-2">
                    One or more test values, units, or ranges had lower reading confidence or
                    missing printed ranges. Verify against your physical paper report.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingReview((prev) => !prev)}
                className="ml-btn-secondary button-sm"
              >
                {editingReview ? 'Close editor' : 'Verify extracted rows'}
              </button>
            </div>

            {editingReview && (
              <div className="space-y-3 pt-2 border-t border-amber-300">
                {draftLabs.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid gap-2 sm:grid-cols-4 bg-white p-3 rounded-lg border border-amber-200 text-slate-900"
                  >
                    <input
                      aria-label={`Test name row ${idx + 1}`}
                      value={row.test_name}
                      onChange={(e) => {
                        const next = [...draftLabs];
                        next[idx] = { ...row, test_name: e.target.value };
                        setDraftLabs(next);
                      }}
                      className="rounded border border-slate-300 px-2 py-1 caption-1"
                      placeholder="Test name"
                    />
                    <input
                      aria-label={`Measured value row ${idx + 1}`}
                      value={row.value_text}
                      onChange={(e) => {
                        const next = [...draftLabs];
                        next[idx] = { ...row, value_text: e.target.value };
                        setDraftLabs(next);
                      }}
                      className="rounded border border-slate-300 px-2 py-1 font-mono caption-1"
                      placeholder="Value (e.g. 10.5 or <0.5)"
                    />
                    <input
                      aria-label={`Unit row ${idx + 1}`}
                      value={row.unit}
                      onChange={(e) => {
                        const next = [...draftLabs];
                        next[idx] = { ...row, unit: e.target.value };
                        setDraftLabs(next);
                      }}
                      className="rounded border border-slate-300 px-2 py-1 caption-1"
                      placeholder="Unit"
                    />
                    <input
                      aria-label={`Printed range row ${idx + 1}`}
                      value={row.reference_range}
                      onChange={(e) => {
                        const next = [...draftLabs];
                        next[idx] = { ...row, reference_range: e.target.value };
                        setDraftLabs(next);
                      }}
                      className="rounded border border-slate-300 px-2 py-1 font-mono caption-1"
                      placeholder="Reference range"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate()}
                  className="ml-btn-primary button-sm"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{confirmMutation.isPending ? 'Updating...' : 'Confirm values'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {voiceEnabled && (
          <VoicePlayer
            language={activeLang}
            onLanguageChange={handleLanguageSwitch}
            fullText={fullSpeechText}
            speech={speech}
          />
        )}

        <DocumentSummary
          summary={displayedSummary}
          missingInformation={bundle.report.missing_information}
          onReplay={voiceEnabled ? () => speech.speak(displayedSummary, 'Summary') : undefined}
        />

        <LabResultsTable
          results={bundle.lab_results}
          language={activeLang}
          translatedMap={translatedMap}
          untranslatedKeys={activeTranslation?.untranslated_keys ?? []}
          onReplayItem={(_row, text) => speech.speak(text, _row.test_name)}
        />

        <DoctorQuestionsCard
          questions={displayedQuestions}
          onRegenerate={() => regenerateQuestionsMutation.mutate()}
          regenerating={regenerateQuestionsMutation.isPending}
          onReplay={voiceEnabled ? (t) => speech.speak(t, 'Doctor Questions') : undefined}
        />

        <ExtractedTextDisclosure
          extractedText={bundle.report.extracted_text}
          isSaved={!bundle.report.is_ephemeral}
        />

        <SafetyDisclaimer
          customNote={activeTranslation?.translated_overall_note || bundle.report.overall_note}
        />
      </div>
    </DashboardLayout>
  );
}
