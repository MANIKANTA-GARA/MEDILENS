import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnalysisHeader } from '../components/analysis/AnalysisHeader';
import { DoctorQuestionsCard } from '../components/analysis/DoctorQuestionsCard';
import { ExtractedTextDisclosure } from '../components/analysis/ExtractedTextDisclosure';
import { ImagingFindingsCard } from '../components/analysis/ImagingFindingsCard';
import { MedicalGlossary } from '../components/analysis/MedicalGlossary';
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

export function ImagingPage() {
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
  const [draftFindings, setDraftFindings] = useState('');
  const [draftImpression, setDraftImpression] = useState('');

  useEffect(() => {
    if (!bundle) return;
    setActiveLang(bundle.report.selected_language);
    setActiveTranslation(bundle.report.translations?.[bundle.report.selected_language] ?? null);
    if (bundle.imaging_report) {
      setDraftFindings(bundle.imaging_report.findings || '');
      setDraftImpression(bundle.imaging_report.impression || '');
    }
  }, [bundle]);

  const speech = useSpeechSynthesis(activeLang);

  const translateMutation = useMutation({
    mutationFn: (targetLanguage: SupportedLanguage) => {
      if (!bundle || !bundle.imaging_report) throw new Error('Imaging report not loaded');
      const items = [
        ...(bundle.imaging_report.findings
          ? [{ key: 'findings', text: bundle.imaging_report.findings }]
          : []),
        ...(bundle.imaging_report.impression
          ? [{ key: 'impression', text: bundle.imaging_report.impression }]
          : []),
        ...(bundle.imaging_report.recommendations
          ? [{ key: 'recommendations', text: bundle.imaging_report.recommendations }]
          : []),
        ...bundle.imaging_report.medical_terms.map((t, idx) => ({
          key: `term.${idx}`,
          text: t.simple_meaning,
        })),
      ];
      return api.translateReport({
        report_id: bundle.report.id,
        source_language: bundle.report.selected_language,
        target_language: targetLanguage,
        original_explanation: bundle.imaging_report.simple_explanation,
        items,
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

  const confirmMutation = useMutation({
    mutationFn: () =>
      api.confirmReport(id, {
        imaging_confirmation: {
          findings: draftFindings.trim() || null,
          impression: draftImpression.trim() || null,
        },
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['report', id], updated);
      setEditingReview(false);
    },
  });

  const saveHistoryMutation = useMutation({
    mutationFn: () => api.saveTempReport(id),
    onSuccess: (saved) => {
      setSaveError(null);
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      navigate(`/imaging/${saved.report.id}`, { replace: true });
    },
    onError: (err) => {
      setSaveError(err instanceof Error ? err.message : 'Unable to save report.');
    },
  });

  const regenerateQuestionsMutation = useMutation({
    mutationFn: () => api.generateDoctorQuestions({ report_id: id, language: activeLang }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['report', id] });
    },
  });

  const translatedItemsMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of activeTranslation?.translated_items ?? []) {
      map.set(item.key, item.translated_text);
    }
    return map;
  }, [activeTranslation]);

  if (reportQuery.isLoading) {
    return (
      <DashboardLayout title="Radiology Explanation">
        <LoadingScreen label="Loading radiology explanation" />
      </DashboardLayout>
    );
  }

  if (reportQuery.error || !bundle || !bundle.imaging_report) {
    return (
      <DashboardLayout title="Radiology Explanation">
        <div role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-6 text-red-900">
          {reportQuery.error instanceof Error
            ? reportQuery.error.message
            : 'Written radiology report details could not be found.'}
        </div>
      </DashboardLayout>
    );
  }

  const displayedExplanation =
    activeTranslation?.translated_summary || bundle.imaging_report.simple_explanation;
  const displayedQuestions =
    activeTranslation?.translated_doctor_questions &&
    activeTranslation.translated_doctor_questions.length > 0
      ? activeTranslation.translated_doctor_questions
      : bundle.doctor_questions.map((q) => q.question);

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
      title="Radiology Explanation"
      subtitle="Written radiologist findings explained in plain patient language"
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

        {bundle.imaging_report.needs_manual_review && !bundle.imaging_report.is_raw_image_without_report && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950 space-y-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="body-4 font-semibold">Verify extracted radiology wording</p>
                  <p className="caption-2">
                    {bundle.imaging_report.review_reason ||
                      'Some passages had lower reading confidence. Confirm against your original report.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingReview((prev) => !prev)}
                className="ml-btn-secondary button-sm"
              >
                {editingReview ? 'Close editor' : 'Check report text'}
              </button>
            </div>

            {editingReview && (
              <div className="space-y-3 rounded-xl border border-amber-300 bg-white p-4 text-slate-900">
                <div>
                  <label className="caption-3 block mb-1">Findings</label>
                  <textarea
                    rows={4}
                    value={draftFindings}
                    onChange={(e) => setDraftFindings(e.target.value)}
                    className="w-full rounded border border-slate-300 p-2 body-6"
                  />
                </div>
                <div>
                  <label className="caption-3 block mb-1">Impression</label>
                  <textarea
                    rows={3}
                    value={draftImpression}
                    onChange={(e) => setDraftImpression(e.target.value)}
                    className="w-full rounded border border-slate-300 p-2 body-6"
                  />
                </div>
                <button
                  type="button"
                  disabled={confirmMutation.isPending}
                  onClick={() => confirmMutation.mutate()}
                  className="ml-btn-primary button-sm"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{confirmMutation.isPending ? 'Saving...' : 'Confirm wording'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {voiceEnabled && (
          <VoicePlayer
            language={activeLang}
            onLanguageChange={handleLanguageSwitch}
            fullText={displayedExplanation}
            speech={speech}
          />
        )}

        <ImagingFindingsCard
          imaging={bundle.imaging_report}
          language={activeLang}
          translatedExplanation={displayedExplanation}
          translatedSections={{
            findings: translatedItemsMap.get('findings'),
            impression: translatedItemsMap.get('impression'),
            recommendations: translatedItemsMap.get('recommendations'),
          }}
          onReplay={
            voiceEnabled
              ? () => speech.speak(displayedExplanation, 'Imaging Explanation')
              : undefined
          }
        />

        <MedicalGlossary
          terms={bundle.imaging_report.medical_terms || []}
          language={activeLang}
          translatedMeanings={translatedItemsMap}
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
