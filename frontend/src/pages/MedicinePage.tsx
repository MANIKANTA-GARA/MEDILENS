import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnalysisHeader } from '../components/analysis/AnalysisHeader';
import { DoctorQuestionsCard } from '../components/analysis/DoctorQuestionsCard';
import { ExtractedTextDisclosure } from '../components/analysis/ExtractedTextDisclosure';
import { MedicineInformationCard } from '../components/analysis/MedicineInformationCard';
import { SafetyDisclaimer } from '../components/analysis/SafetyDisclaimer';
import { UrgentNoticeBanner } from '../components/analysis/UrgentNoticeBanner';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { LoadingScreen } from '../components/layout/LoadingScreen';
import { VoicePlayer } from '../components/voice/VoicePlayer';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import type { SupportedLanguage } from '../schemas/medical.schemas';
import { api } from '../services/apiClient';
import type { MedicineAnalysisData, TranslationResult } from '../types/api';

export function MedicinePage() {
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
  const medicines: MedicineAnalysisData[] = useMemo(() => {
    if (!bundle) return [];
    if (bundle.medicine_analyses && bundle.medicine_analyses.length > 0) {
      return bundle.medicine_analyses;
    }
    return bundle.medicine_analysis ? [bundle.medicine_analysis] : [];
  }, [bundle]);

  const [activeLang, setActiveLang] = useState<SupportedLanguage>('en');
  const [activeTranslation, setActiveTranslation] = useState<TranslationResult | null>(null);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [editingMedicine, setEditingMedicine] = useState(false);

  const [draftMedicines, setDraftMedicines] = useState<
    Array<{
      index: number;
      medicine_name: string;
      active_ingredient: string;
      strength: string;
      dosage_form: string;
    }>
  >([]);

  useEffect(() => {
    if (!bundle) return;
    setActiveLang(bundle.report.selected_language);
    setActiveTranslation(bundle.report.translations?.[bundle.report.selected_language] ?? null);
    setDraftMedicines(
      medicines.map((m, index) => ({
        index,
        medicine_name: m.medicine_name || '',
        active_ingredient: m.active_ingredient || '',
        strength: m.strength || '',
        dosage_form: m.dosage_form || '',
      }))
    );
  }, [bundle, medicines]);

  const speech = useSpeechSynthesis(activeLang);

  const translateMutation = useMutation({
    mutationFn: (targetLanguage: SupportedLanguage) => {
      if (!bundle || medicines.length === 0) throw new Error('Medicine data unavailable');
      const items = medicines.flatMap((m, idx) => [
        ...(m.general_uses ? [{ key: `med.${idx}.uses`, text: m.general_uses }] : []),
        ...(m.storage_info ? [{ key: `med.${idx}.storage`, text: m.storage_info }] : []),
        ...m.common_side_effects.map((s, sIdx) => ({
          key: `med.${idx}.side_effect.${sIdx}`,
          text: s,
        })),
        ...m.warnings.map((w, wIdx) => ({
          key: `med.${idx}.warning.${wIdx}`,
          text: w,
        })),
      ]);

      return api.translateReport({
        report_id: bundle.report.id,
        source_language: bundle.report.selected_language,
        target_language: targetLanguage,
        original_explanation:
          medicines[0]?.general_uses || bundle.report.summary || '',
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

  const confirmMedicineMutation = useMutation({
    mutationFn: () =>
      api.confirmReport(id, {
        medicines_confirmation: draftMedicines.map((m) => ({
          index: m.index,
          medicine_name: m.medicine_name.trim() || 'Unconfirmed Medicine',
          active_ingredient: m.active_ingredient.trim() || null,
          strength: m.strength.trim() || null,
          dosage_form: m.dosage_form.trim() || null,
        })),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['report', id], updated);
      setEditingMedicine(false);
    },
  });

  const saveHistoryMutation = useMutation({
    mutationFn: () => api.saveTempReport(id),
    onSuccess: (saved) => {
      setSaveError(null);
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      navigate(`/medicine/${saved.report.id}`, { replace: true });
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
      <DashboardLayout title="Medicine Information">
        <LoadingScreen label="Loading medicine details" />
      </DashboardLayout>
    );
  }

  if (reportQuery.error || !bundle || medicines.length === 0) {
    return (
      <DashboardLayout title="Medicine Information">
        <div role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-6 text-red-900">
          {reportQuery.error instanceof Error
            ? reportQuery.error.message
            : 'Medicine analysis could not be loaded.'}
        </div>
      </DashboardLayout>
    );
  }

  const anyNeedsReview = medicines.some((m) => m.needs_manual_review);

  const displayedQuestions =
    activeTranslation?.translated_doctor_questions &&
    activeTranslation.translated_doctor_questions.length > 0
      ? activeTranslation.translated_doctor_questions
      : bundle.doctor_questions.map((q) => q.question);

  const fullSpeechText = medicines
    .map((m, idx) => {
      const uses =
        translatedItemsMap.get(`med.${idx}.uses`) ||
        (idx === 0 ? activeTranslation?.translated_summary : undefined) ||
        m.general_uses ||
        '';
      return `${m.medicine_name}. ${m.strength || ''}. ${uses}. ${m.warnings.join('. ')}`;
    })
    .join('. ');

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
      title="Medicine Information"
      subtitle="Extracted packaging details, prescription instructions, and safety reminders"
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

        {anyNeedsReview && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950 space-y-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="body-4 font-semibold">Manual confirmation requested</p>
                  <p className="caption-2">
                    Parts of the packaging or prescription text were unclear. Confirm the printed
                    medicine name and strength or capture a sharper photo.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingMedicine((prev) => !prev)}
                className="ml-btn-secondary button-sm"
              >
                {editingMedicine ? 'Close editor' : 'Confirm printed details'}
              </button>
            </div>

            {editingMedicine && (
              <div className="space-y-4">
                {draftMedicines.map((draft, idx) => (
                  <div
                    key={idx}
                    className="grid gap-3 sm:grid-cols-2 rounded-xl border border-amber-300 bg-white p-4 text-slate-900"
                  >
                    <div>
                      <label className="caption-3 block mb-1">Medicine brand name #{idx + 1}</label>
                      <input
                        value={draft.medicine_name}
                        onChange={(e) => {
                          const next = [...draftMedicines];
                          next[idx] = { ...draft, medicine_name: e.target.value };
                          setDraftMedicines(next);
                        }}
                        className="w-full rounded border border-slate-300 px-3 py-1.5 body-5"
                      />
                    </div>
                    <div>
                      <label className="caption-3 block mb-1">Active ingredient</label>
                      <input
                        value={draft.active_ingredient}
                        onChange={(e) => {
                          const next = [...draftMedicines];
                          next[idx] = { ...draft, active_ingredient: e.target.value };
                          setDraftMedicines(next);
                        }}
                        className="w-full rounded border border-slate-300 px-3 py-1.5 body-5"
                      />
                    </div>
                    <div>
                      <label className="caption-3 block mb-1">Strength</label>
                      <input
                        value={draft.strength}
                        onChange={(e) => {
                          const next = [...draftMedicines];
                          next[idx] = { ...draft, strength: e.target.value };
                          setDraftMedicines(next);
                        }}
                        className="w-full rounded border border-slate-300 px-3 py-1.5 body-5"
                      />
                    </div>
                    <div>
                      <label className="caption-3 block mb-1">Dosage form</label>
                      <input
                        value={draft.dosage_form}
                        onChange={(e) => {
                          const next = [...draftMedicines];
                          next[idx] = { ...draft, dosage_form: e.target.value };
                          setDraftMedicines(next);
                        }}
                        className="w-full rounded border border-slate-300 px-3 py-1.5 body-5"
                      />
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={confirmMedicineMutation.isPending}
                  onClick={() => confirmMedicineMutation.mutate()}
                  className="ml-btn-primary button-sm"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {confirmMedicineMutation.isPending ? 'Saving...' : 'Confirm medicine details'}
                  </span>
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

        {medicines.map((med, idx) => {
          const uses =
            translatedItemsMap.get(`med.${idx}.uses`) ||
            (idx === 0 ? activeTranslation?.translated_summary : undefined) ||
            med.general_uses ||
            '';
          const sideEffects = med.common_side_effects.map(
            (s, sIdx) => translatedItemsMap.get(`med.${idx}.side_effect.${sIdx}`) || s
          );
          const warnings = med.warnings.map(
            (w, wIdx) => translatedItemsMap.get(`med.${idx}.warning.${wIdx}`) || w
          );
          const storage = translatedItemsMap.get(`med.${idx}.storage`) || med.storage_info || undefined;

          return (
            <MedicineInformationCard
              key={med.id || `${med.medicine_name}-${idx}`}
              medicine={med}
              language={activeLang}
              translatedSummary={uses}
              translatedSideEffects={sideEffects}
              translatedWarnings={warnings}
              translatedStorage={storage}
              onReplay={
                voiceEnabled
                  ? () => speech.speak(`${med.medicine_name}. ${uses}`, med.medicine_name)
                  : undefined
              }
            />
          );
        })}

        <DoctorQuestionsCard
          questions={displayedQuestions}
          onRegenerate={() => regenerateQuestionsMutation.mutate()}
          regenerating={regenerateQuestionsMutation.isPending}
          onReplay={voiceEnabled ? (t) => speech.speak(t, 'Pharmacist Questions') : undefined}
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
