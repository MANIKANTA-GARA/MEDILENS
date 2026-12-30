import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { CameraCapture } from '../components/upload/CameraCapture';
import { ConsentCheckbox } from '../components/upload/ConsentCheckbox';
import { DocumentTypeSelector, type CategoryOption } from '../components/upload/DocumentTypeSelector';
import { FilePreview } from '../components/upload/FilePreview';
import { LanguageSelector } from '../components/upload/LanguageSelector';
import { UploadDropzone, validateClientFile } from '../components/upload/UploadDropzone';
import { UploadProgress } from '../components/upload/UploadProgress';
import { getAnalysisRoute } from '../components/dashboard/RecentReports';
import { SafetyDisclaimer } from '../components/analysis/SafetyDisclaimer';
import { UrgentNoticeBanner } from '../components/analysis/UrgentNoticeBanner';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { api, uploadMedicalDocument } from '../services/apiClient';
import type { DocumentType } from '../schemas/medical.schemas';
import type { UploadedDocumentResponse } from '../types/api';

export function UploadPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { language, setLanguage } = useAccessibility();
  const stepTimerRef = useRef<number | null>(null);

  function stopProgressTicker() {
    if (stepTimerRef.current !== null) {
      window.clearInterval(stepTimerRef.current);
      stepTimerRef.current = null;
    }
  }

  function startProgressTicker(maxPct: number, step = 2, intervalMs = 650) {
    stopProgressTicker();
    stepTimerRef.current = window.setInterval(() => {
      setProgress((prev) => (prev < maxPct ? Math.min(maxPct, prev + step) : prev));
    }, intervalMs);
  }

  useEffect(() => () => stopProgressTicker(), []);

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: () => api.getHealth(),
    staleTime: 30_000,
  });
  const historyAvailable = healthQuery.data?.readiness.database ?? true;

  const initialCategory = (searchParams.get('category') as CategoryOption | null) || 'AUTO';

  const [file, setFile] = useState<File | null>(null);
  const [documentTitle, setDocumentTitle] = useState('');
  const [category, setCategory] = useState<CategoryOption>(initialCategory);
  const [aiConsent, setAiConsent] = useState(false);
  const [saveHistory, setSaveHistory] = useState(false);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageLabel, setStageLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pendingReview, setPendingReview] = useState<{
    upload: UploadedDocumentResponse;
    selectedType: DocumentType;
    editableText: string;
  } | null>(null);

  function handleSelectFile(next: File) {
    const err = validateClientFile(next);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    setPendingReview(null);
    setFile(next);
    if (!documentTitle.trim()) {
      setDocumentTitle(next.name.replace(/\.[^.]+$/, ''));
    }
  }

  async function runSpecificAnalysis(params: {
    docType: DocumentType;
    docName: string;
    extractedText: string;
    mediaToken?: string;
    isScannedOrImage?: boolean;
  }) {
    if (params.docType === 'UNKNOWN') {
      setErrorMsg(
        'This file appears unsupported or unreadable. Please select one of the supported medical document categories or upload a clearer laboratory report, written radiology report, prescription, or medicine photo.'
      );
      return;
    }

    setBusy(true);
    setProgress(72);
    setStageLabel('Generating simple multilingual medical explanation...');
    startProgressTicker(94, 2, 750);

    try {
      const wantHistory = saveHistory && historyAvailable;

      let bundle;
      if (params.docType === 'LAB_REPORT') {
        bundle = await api.analyzeLab({
          document_name: params.docName,
          extracted_text: params.extractedText || 'Document contains scanned laboratory media',
          language,
          user_consented: wantHistory,
          media_token: params.mediaToken,
        });
      } else if (params.docType === 'IMAGING_REPORT') {
        bundle = await api.analyzeImaging({
          document_name: params.docName,
          extracted_text: params.extractedText,
          language,
          user_consented: wantHistory,
          media_token: params.mediaToken,
          is_raw_image: params.isScannedOrImage && params.extractedText.trim().length < 25,
        });
      } else {
        bundle = await api.analyzeMedicine({
          document_name: params.docName,
          extracted_text: params.extractedText,
          language,
          user_consented: wantHistory,
          document_type: params.docType === 'PRESCRIPTION' ? 'PRESCRIPTION' : 'MEDICINE_PACKAGING',
          media_token: params.mediaToken,
        });
      }

      stopProgressTicker();
      setProgress(100);
      queryClient.setQueryData(['report', bundle.report.id], bundle);
      navigate(getAnalysisRoute(bundle.report));
    } catch (err) {
      stopProgressTicker();
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to complete document analysis right now.'
      );
    } finally {
      stopProgressTicker();
      setBusy(false);
    }
  }

  async function handleStartAnalysis() {
    setErrorMsg(null);
    if (!file) {
      setErrorMsg('Please upload or capture a medical document first.');
      return;
    }
    if (!aiConsent) {
      setErrorMsg('Please check the required AI processing consent box to continue.');
      return;
    }

    setBusy(true);
    setProgress(10);
    setStageLabel('Uploading and validating document security...');

    try {
      const uploadRes = await uploadMedicalDocument({
        file,
        aiConsent: true,
        hintCategory: category,
        onProgress: (pct) => {
          const scaled = Math.min(45, Math.round(pct * 0.45));
          setProgress((prev) => Math.max(prev, scaled));
          if (pct >= 90) {
            setStageLabel('Extracting text and classifying document...');
            if (stepTimerRef.current === null) {
              startProgressTicker(62, 2, 700);
            }
          }
        },
      });

      stopProgressTicker();
      setProgress(65);

      if (!uploadRes.geminiConfigured) {
        setErrorMsg(
          'Document text extraction succeeded, but GEMINI_API_KEY is not configured on the backend yet. Add GEMINI_API_KEY in backend/.env to run AI analysis.'
        );
        setPendingReview({
          upload: uploadRes,
          selectedType:
            category !== 'AUTO'
              ? (category as DocumentType)
              : uploadRes.classification?.document_type || 'LAB_REPORT',
          editableText: uploadRes.extractedText,
        });
        setBusy(false);
        return;
      }

      const detectedType =
        category !== 'AUTO'
          ? (category as DocumentType)
          : uploadRes.classification?.document_type || 'UNKNOWN';

      const needsConfirmation =
        detectedType === 'UNKNOWN' ||
        (category === 'AUTO' && Boolean(uploadRes.classification?.needs_manual_review)) ||
        Boolean(uploadRes.lowQualityWarning);

      if (needsConfirmation) {
        setPendingReview({
          upload: uploadRes,
          selectedType: detectedType,
          editableText: uploadRes.extractedText,
        });
        setBusy(false);
        return;
      }

      await runSpecificAnalysis({
        docType: detectedType,
        docName: documentTitle.trim() || uploadRes.documentName,
        extractedText: uploadRes.extractedText,
        mediaToken: uploadRes.mediaToken,
        isScannedOrImage: uploadRes.mimeType.startsWith('image/') || uploadRes.isScannedPdf,
      });
    } catch (err) {
      stopProgressTicker();
      setErrorMsg(err instanceof Error ? err.message : 'Document upload failed.');
      setBusy(false);
    }
  }

  return (
    <DashboardLayout
      title="Upload Center"
      subtitle="Upload laboratory reports, written radiology reports, prescriptions, or medicine photos"
    >
      <div className="mx-auto max-w-4xl space-y-6">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl border border-red-300 bg-red-50 p-4 body-6 text-red-900"
          >
            {errorMsg}
          </div>
        )}

        <section className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-6">
          {!file ? (
            <>
              <UploadDropzone
                onFileSelected={handleSelectFile}
                onError={setErrorMsg}
                disabled={busy}
              />
              <CameraCapture
                onCapture={handleSelectFile}
                onError={setErrorMsg}
                disabled={busy}
              />
            </>
          ) : (
            <FilePreview
              file={file}
              onRemove={() => {
                setFile(null);
                setPendingReview(null);
                setErrorMsg(null);
              }}
              onReplace={handleSelectFile}
              disabled={busy}
            />
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="doc-title" className="body-5 block font-medium">
                Document title (optional)
              </label>
              <input
                id="doc-title"
                type="text"
                value={documentTitle}
                disabled={busy}
                onChange={(e) => setDocumentTitle(e.target.value)}
                placeholder="e.g., March Blood Panel"
                className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 body-5 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <LanguageSelector
              id="upload-language"
              value={language}
              onChange={setLanguage}
              disabled={busy}
            />
          </div>

          <DocumentTypeSelector value={category} onChange={setCategory} disabled={busy} />

          <ConsentCheckbox
            aiConsent={aiConsent}
            onAiConsentChange={setAiConsent}
            saveHistory={saveHistory}
            onSaveHistoryChange={setSaveHistory}
            historyAvailable={historyAvailable}
          />

          {busy && <UploadProgress progress={progress} stageLabel={stageLabel} />}

          {!pendingReview && (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="caption-2 ml-text-muted">
                Temporary files are purged immediately after text extraction.
              </p>
              <button
                type="button"
                disabled={busy || !file || !aiConsent}
                onClick={handleStartAnalysis}
                className="ml-btn-primary"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{busy ? 'Analyzing document...' : 'Analyze document'}</span>
              </button>
            </div>
          )}
        </section>

        {pendingReview && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-amber-950 space-y-4">
            {pendingReview.upload.urgentNotice && (
              <UrgentNoticeBanner urgentNotice={pendingReview.upload.urgentNotice} />
            )}
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="title-2 font-semibold">Confirm document category and extracted text</h2>
                <p className="body-6">
                  {pendingReview.upload.classification?.reason ||
                    pendingReview.upload.lowQualityWarning ||
                    'MediLens needs your confirmation before completing analysis.'}
                </p>
                {pendingReview.upload.lowQualityWarning && (
                  <p className="caption-2">{pendingReview.upload.lowQualityWarning}</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="manual-category-confirm" className="body-5 block font-semibold">
                Select document category
              </label>
              <select
                id="manual-category-confirm"
                value={pendingReview.selectedType}
                onChange={(e) =>
                  setPendingReview((prev) =>
                    prev ? { ...prev, selectedType: e.target.value as DocumentType } : null
                  )
                }
                className="w-full rounded-lg border border-amber-400 bg-white px-3 py-2 body-5 text-slate-900"
              >
                <option value="LAB_REPORT">Laboratory Report</option>
                <option value="IMAGING_REPORT">Written Radiology / Imaging Report</option>
                <option value="MEDICINE_PACKAGING">Medicine Strip or Packaging</option>
                <option value="PRESCRIPTION">Written Prescription</option>
                <option value="UNKNOWN">Unsupported / Other Document</option>
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="extracted-preview-edit" className="body-5 block font-semibold">
                Extracted text preview (verify or correct unclear words)
              </label>
              <textarea
                id="extracted-preview-edit"
                rows={5}
                value={pendingReview.editableText}
                onChange={(e) =>
                  setPendingReview((prev) =>
                    prev ? { ...prev, editableText: e.target.value } : null
                  )
                }
                className="w-full rounded-lg border border-amber-400 bg-white px-3 py-2 font-mono caption-2 text-slate-900"
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runSpecificAnalysis({
                    docType: pendingReview.selectedType,
                    docName: documentTitle.trim() || pendingReview.upload.documentName,
                    extractedText: pendingReview.editableText,
                    mediaToken: pendingReview.upload.mediaToken,
                    isScannedOrImage:
                      pendingReview.upload.mimeType.startsWith('image/') ||
                      pendingReview.upload.isScannedPdf,
                  })
                }
                className="ml-btn-primary"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Confirm and continue analysis</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingReview(null)}
                className="ml-btn-secondary"
              >
                Cancel
              </button>
            </div>
          </section>
        )}

        <SafetyDisclaimer />
      </div>
    </DashboardLayout>
  );
}
