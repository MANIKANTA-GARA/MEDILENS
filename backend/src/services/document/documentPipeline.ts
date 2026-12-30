import crypto from 'node:crypto';
import fs from 'node:fs';
import { env, getIntegrationStatus } from '../../config/env.js';
import {
  CONFIDENCE_THRESHOLD,
  type ClassificationResult,
  type DocumentType,
  type ImagingExtractionResult,
  type LabExplanationResult,
  type LabExtractionResult,
  type MedicineExtractionResult,
  type SupportedDocumentType,
  type SupportedLanguage,
} from '../../schemas/medical.schemas.js';
import { AppError } from '../../utils/errors.js';
import { findUrgentNotice } from '../../utils/text.js';
import {
  analyzeImagingReportWithAI,
  analyzeMultiMedicineWithAI,
  classifyDocumentWithAI,
  enrichMedicinesWithReferenceAI,
  explainLabReportWithAI,
  extractLabReportWithAI,
  generateDoctorQuestionsWithAI,
  transcribeImageWithAI,
  type MediaAttachment,
} from '../gemini/geminiService.js';
import { createMedicineReference } from '../medicine/reference.js';
import { extractTextFromImageBuffer } from '../ocr/ocrService.js';
import {
  sanitizeDoctorQuestions,
  sanitizeLabExplanation,
  validateImagingAnalysis,
  validateLabExtraction,
  validateMedicineAnalysis,
} from './clinicalValidator.js';
import { validateUploadedFileBuffer } from './fileSecurity.js';
import { extractTextFromPdfBuffer } from './pdfExtractor.js';

interface StagedMediaEntry {
  userId: string;
  media?: MediaAttachment;
  ocrConfidence: number;
  uncertainWords: string[];
  expiresAt: number;
}

const stagedMediaCache = new Map<string, StagedMediaEntry>();

function pruneStagedMedia(): void {
  const now = Date.now();
  for (const [key, value] of stagedMediaCache.entries()) {
    if (value.expiresAt <= now) {
      stagedMediaCache.delete(key);
    }
  }
}

export function stageMediaBriefly(
  userId: string,
  payload: { media?: MediaAttachment; ocrConfidence?: number; uncertainWords?: string[] }
): string {
  pruneStagedMedia();
  const token = crypto.randomUUID();
  stagedMediaCache.set(token, {
    userId,
    media: payload.media,
    ocrConfidence: payload.ocrConfidence ?? 1,
    uncertainWords: payload.uncertainWords ?? [],
    expiresAt: Date.now() + 5 * 60 * 1000,
  });
  return token;
}

export function consumeStagedContext(
  token: string | undefined,
  userId: string
): { media?: MediaAttachment; ocrConfidence: number; uncertainWords: string[] } {
  pruneStagedMedia();
  if (!token) return { ocrConfidence: 1, uncertainWords: [] };
  const entry = stagedMediaCache.get(token);
  if (!entry || entry.userId !== userId) return { ocrConfidence: 1, uncertainWords: [] };
  stagedMediaCache.delete(token);
  return {
    media: entry.media,
    ocrConfidence: entry.ocrConfidence,
    uncertainWords: entry.uncertainWords,
  };
}

export function consumeStagedMedia(token: string | undefined, userId: string): MediaAttachment | undefined {
  return consumeStagedContext(token, userId).media;
}

export function peekStagedMedia(token: string | undefined, userId: string): MediaAttachment | undefined {
  pruneStagedMedia();
  if (!token) return undefined;
  const entry = stagedMediaCache.get(token);
  if (!entry || entry.userId !== userId) return undefined;
  return entry.media;
}

export function forgetStagedMediaForUser(userId: string): void {
  for (const [token, entry] of stagedMediaCache.entries()) {
    if (entry.userId === userId) {
      stagedMediaCache.delete(token);
    }
  }
}

const KEYWORD_SIGNALS: Record<SupportedDocumentType, RegExp[]> = {
  LAB_REPORT: [
    /\b(reference|ref\.?|biological|normal) (range|interval|value)s?/i,
    /\b(mg|g|gm|ng|mcg|µg|ug|pg)\s?\/\s?(dl|ml|l)\b/i,
    /\b(mmol|meq|miu|µiu|iu|u)\s?\/\s?(l|ml)\b/i,
    /\b(ha?emoglobin|hba1c|cholesterol|triglycerides|creatinine|bilirubin|platelet|leucocyte|wbc|rbc|tsh|glucose|sgpt|sgot|alt|ast|urea|vitamin (d|b12)|sodium|potassium|ferritin)\b/i,
    /\b(specimen|sample (type|collected)|laborator(y|ies)|pathology|investigation)\b/i,
  ],
  IMAGING_REPORT: [
    /\bimpression\b/i,
    /\bfindings\b/i,
    /\b(x-?ray|radiograph|ct scan|computed tomography|mri|magnetic resonance|ultrasound|sonography|usg)\b/i,
    /\b(radiologist|radiology|contrast|views?|technique)\b/i,
    /\b(opacity|lesion|fracture|effusion|disc|lung fields?|cardiac silhouette|echotexture|signal intensity|degenerative)\b/i,
  ],
  PRESCRIPTION: [
    /(^|\s)(rx|℞)\b/i,
    /\b(tab|cap|syp|inj)\.?\s+[a-z]/i,
    /\b(od|bd|bid|tds|tid|qid|hs|sos|prn|once daily|twice (a day|daily)|\d-\d-\d)\b/i,
    /\b(x|for)\s*\d+\s*(days?|weeks?)\b/i,
    /\b(reg(istration)?\.? no|dr\.?|prescri\w+)\b/i,
  ],
  MEDICINE_PACKAGING: [
    /\b(mfg|mfd|manufactured|marketed) ?\.?( ?by| lic| date)?/i,
    /\b(exp|expiry|use before)\b/i,
    /\b(batch|b\.?\s?no|lot)\b/i,
    /\beach (film.?coated |uncoated )?(tablet|capsule|5 ?ml)\b.*\bcontains\b|\bcontains\s*:/i,
    /\b(schedule h|store (in|below|at)|keep out of reach|m\.?r\.?p|i\.?p\.?|b\.?p\.?|u\.?s\.?p\.?)\b/i,
  ],
};

export function keywordScores(text: string): Record<SupportedDocumentType, number> {
  return Object.fromEntries(
    Object.entries(KEYWORD_SIGNALS).map(([type, patterns]) => [
      type,
      patterns.filter((p) => p.test(text)).length / patterns.length,
    ])
  ) as Record<SupportedDocumentType, number>;
}

export function deterministicClassifyHint(text: string): ClassificationResult {
  const scores = keywordScores(text);
  const ranked = (Object.entries(scores) as Array<[SupportedDocumentType, number]>).sort(
    (a, b) => b[1] - a[1]
  );
  const [bestType, bestScore] = ranked[0]!;

  if (bestScore >= 0.4) {
    return {
      document_type: bestType,
      confidence: Math.min(0.92, Number((0.65 + bestScore * 0.25).toFixed(2))),
      reason: `Detected keywords matching ${bestType.replace(/_/g, ' ').toLowerCase()}.`,
      needs_manual_review: bestScore < 0.55,
    };
  }

  const lower = text.toLowerCase();
  if (/(hemoglobin|wbc|platelet|cholesterol|creatinine|tsh|reference\s*range)/i.test(lower)) {
    return {
      document_type: 'LAB_REPORT',
      confidence: 0.8,
      reason: 'Detected laboratory test names or reference range indicators.',
      needs_manual_review: false,
    };
  }
  if (/(findings|impression|radiology|x-?ray|ct\s*scan|mri|ultrasound)/i.test(lower)) {
    return {
      document_type: 'IMAGING_REPORT',
      confidence: 0.78,
      reason: 'Detected radiology report headings such as findings or impression.',
      needs_manual_review: false,
    };
  }
  if (/(rx\b|prescription|twice\s+daily|after\s+food|before\s+meals)/i.test(lower)) {
    return {
      document_type: 'PRESCRIPTION',
      confidence: 0.75,
      reason: 'Detected prescription formatting or medication instructions.',
      needs_manual_review: false,
    };
  }
  if (/(tablet|capsule|syrup|ointment|mfg|exp|batch|composition)/i.test(lower)) {
    return {
      document_type: 'MEDICINE_PACKAGING',
      confidence: 0.72,
      reason: 'Detected medicine packaging terminology.',
      needs_manual_review: true,
    };
  }

  return {
    document_type: 'UNKNOWN',
    confidence: 0.3,
    reason: 'Document type could not be identified with high confidence. Please choose a category manually.',
    needs_manual_review: true,
  };
}

/** Combines AI classification with deterministic keyword rules so unexpected documents prompt manual confirmation. */
export function corroborateClassification(
  proposal: ClassificationResult,
  extractedText: string
): ClassificationResult {
  if (proposal.document_type === 'UNKNOWN') {
    return { ...proposal, needs_manual_review: true };
  }
  if (extractedText.trim().length < 25) {
    return proposal;
  }
  const scores = keywordScores(extractedText);
  const own = scores[proposal.document_type];
  const best = Math.max(...Object.values(scores));
  const supported = own >= 0.2 || best === 0;
  const confidence = supported ? proposal.confidence : Math.min(proposal.confidence, 0.55);
  return {
    ...proposal,
    confidence,
    needs_manual_review: proposal.needs_manual_review || confidence < CONFIDENCE_THRESHOLD,
  };
}

export interface ProcessedUploadResult {
  requestId: string;
  documentName: string;
  mimeType: string;
  fileSizeBytes: number;
  extractedText: string;
  extractionConfidence: number;
  isScannedPdf: boolean;
  isRawScan: boolean;
  lowQualityWarning?: string;
  urgentNotice?: string | null;
  mediaToken?: string;
  classification: ClassificationResult | null;
  geminiConfigured: boolean;
}

export async function processUploadedDocument(params: {
  userId: string;
  buffer?: Buffer;
  filePath?: string;
  originalName: string;
  declaredMime: string;
  hintCategory?: DocumentType;
}): Promise<ProcessedUploadResult> {
  const buffer = params.buffer ?? (params.filePath ? await fs.promises.readFile(params.filePath) : null);
  if (!buffer) {
    throw new AppError('No uploaded document buffer provided.', 400, 'FILE_REQUIRED');
  }

  const maxBytes = env.MAX_UPLOAD_SIZE_MB * 1024 * 1024;
  const { safeFilename, verifiedMime } = validateUploadedFileBuffer({
    buffer,
    declaredMime: params.declaredMime,
    originalName: params.originalName,
    maxBytes,
  });

  const requestId = crypto.randomUUID();
  let extractedText = '';
  let extractionConfidence = 0.5;
  let isScannedPdf = false;
  let isRawScan = false;
  let lowQualityWarning: string | undefined;
  let uncertainWords: string[] = [];
  let mediaForStaging: MediaAttachment | undefined;

  const { geminiConfigured } = getIntegrationStatus();
  const geminiTranscriber = geminiConfigured
    ? (media: { mimeType: 'image/png'; base64Data: string }) => transcribeImageWithAI(media)
    : undefined;

  if (verifiedMime === 'application/pdf') {
    const pdf = await extractTextFromPdfBuffer(buffer, {
      maxPages: env.MAX_PDF_PAGES,
      renderScannedPages: true,
    });
    extractedText = pdf.text;
    extractionConfidence = pdf.confidence;
    isScannedPdf = pdf.isScannedPdf;

    if (pdf.isScannedPdf && pdf.renderedPages.length > 0) {
      const pageTexts: string[] = [];
      const pageConfidences: number[] = [];
      const pageUncertain: string[] = [];

      for (const pageImg of pdf.renderedPages) {
        try {
          const ocr = await extractTextFromImageBuffer(pageImg, { geminiTranscriber });
          if (ocr.text) pageTexts.push(ocr.text);
          pageConfidences.push(ocr.confidence);
          pageUncertain.push(...ocr.uncertainWords);
          if (!mediaForStaging) {
            mediaForStaging = {
              mimeType: ocr.preprocessedMimeType,
              base64Data: ocr.preprocessedImageBase64,
            };
          }
          if (ocr.isRawScan) isRawScan = true;
        } finally {
          pageImg.fill(0);
        }
      }

      const combined = pageTexts.join('\n\n').trim();
      if (combined.length > extractedText.length) {
        extractedText = combined;
      }
      if (pageConfidences.length > 0) {
        extractionConfidence = Math.min(...pageConfidences);
      }
      uncertainWords = [...new Set(pageUncertain)];
    }

    if (pdf.isScannedPdf) {
      if (pdf.renderedPages.length === 0 && geminiConfigured && buffer.length <= 3.5 * 1024 * 1024) {
        try {
          const pdfTranscription = await transcribeImageWithAI({
            mimeType: 'application/pdf',
            base64Data: buffer.toString('base64'),
          });
          if (pdfTranscription.is_raw_medical_scan) {
            isRawScan = true;
          } else if (pdfTranscription.text.trim().length > extractedText.length) {
            extractedText = pdfTranscription.text.trim();
            extractionConfidence = pdfTranscription.confidence;
          }
        } catch {
          // Proceed with lowQualityWarning + inline media fallback if multimodal PDF read fails
        }
      }

      if ((extractedText.match(/[a-zA-Z0-9]/g) || []).length < 35 || extractionConfidence < 0.7) {
        lowQualityWarning =
          'This PDF appears to be scanned or image based. Verify all extracted numbers and reference ranges carefully.';
      }
      if (!mediaForStaging) {
        mediaForStaging = {
          mimeType: 'application/pdf',
          base64Data: buffer.toString('base64'),
        };
      }
    }
  } else {
    const ocr = await extractTextFromImageBuffer(buffer, { geminiTranscriber });
    extractedText = ocr.text;
    extractionConfidence = ocr.confidence;
    lowQualityWarning = ocr.lowQualityWarning;
    uncertainWords = ocr.uncertainWords;
    isRawScan = ocr.isRawScan;
    mediaForStaging = {
      mimeType: ocr.preprocessedMimeType,
      base64Data: ocr.preprocessedImageBase64,
    };
  }

  if (isRawScan) {
    throw new AppError(
      'This looks like a raw medical scan picture (X-ray, CT, MRI, or ultrasound). MediLens explains written radiology reports only and cannot provide an independent scan diagnosis.',
      422,
      'RAW_MEDICAL_IMAGE'
    );
  }

  const mediaToken = stageMediaBriefly(params.userId, {
    media: mediaForStaging,
    ocrConfidence: extractionConfidence,
    uncertainWords,
  });

  let classification: ClassificationResult | null = null;
  if (geminiConfigured) {
    const aiProposal = await classifyDocumentWithAI({
      extractedText: extractedText || '(Minimal text extracted by OCR; inspect attached media)',
      hintCategory: params.hintCategory,
      inlineMedia: mediaForStaging,
    });
    classification = corroborateClassification(aiProposal, extractedText);
  } else {
    classification = deterministicClassifyHint(extractedText);
  }

  const urgentNotice = findUrgentNotice(extractedText);

  return {
    requestId,
    documentName: safeFilename,
    mimeType: verifiedMime,
    fileSizeBytes: buffer.length,
    extractedText,
    extractionConfidence,
    isScannedPdf,
    isRawScan,
    lowQualityWarning,
    urgentNotice,
    mediaToken,
    classification,
    geminiConfigured,
  };
}

export async function runLabAnalysisPipeline(params: {
  extractedText: string;
  language: SupportedLanguage;
  inlineMedia?: MediaAttachment;
  ocrConfidence?: number;
  uncertainWords?: string[];
}): Promise<{
  extraction: LabExtractionResult;
  explanation: LabExplanationResult;
  doctorQuestions: string[];
  urgentNotice: string | null;
}> {
  const rawExtraction = await extractLabReportWithAI({
    extractedText: params.extractedText,
    inlineMedia: params.inlineMedia,
  });

  const verifiedExtraction = validateLabExtraction(rawExtraction, {
    sourceText: params.extractedText,
    ocrConfidence: params.ocrConfidence,
    uncertainWords: params.uncertainWords,
  });

  const [rawExplanation, questionsRes] = await Promise.all([
    explainLabReportWithAI({
      verifiedExtraction,
      language: params.language,
    }),
    generateDoctorQuestionsWithAI({
      reportContextJson: JSON.stringify(verifiedExtraction),
      language: params.language,
    }),
  ]);

  const explanation = sanitizeLabExplanation(rawExplanation, verifiedExtraction);
  const doctorQuestions = sanitizeDoctorQuestions(
    questionsRes.questions,
    JSON.stringify(verifiedExtraction)
  );
  const urgentNotice = findUrgentNotice(params.extractedText);

  return {
    extraction: verifiedExtraction,
    explanation,
    doctorQuestions,
    urgentNotice,
  };
}

export async function runImagingAnalysisPipeline(params: {
  extractedText: string;
  language: SupportedLanguage;
  isRawImage?: boolean;
}): Promise<{
  imaging: ImagingExtractionResult;
  doctorQuestions: string[];
  urgentNotice: string | null;
}> {
  const trimmed = params.extractedText.trim();
  if (params.isRawImage || trimmed.length < 25) {
    const fallbackImaging = validateImagingAnalysis(
      {
        imaging_type: 'Imaging Upload',
        findings:
          trimmed.length > 0
            ? trimmed
            : 'No readable written radiology report text was detected.',
        impression: null,
        recommendations: null,
        simple_explanation:
          'MediLens supports explaining written radiology reports and cannot diagnose medical conditions from raw X-ray, CT, MRI, or ultrasound images.',
        medical_terms: [],
        confidence: 0.3,
        needs_manual_review: true,
        is_raw_image_without_report: true,
      },
      trimmed.length
    );

    return {
      imaging: fallbackImaging,
      doctorQuestions: [
        'Could you share the written radiology report from my scan?',
        'What are the key findings noted by the radiologist?',
        'Do I need any follow-up imaging or clinical evaluation?',
        'Are there any precautions I should take while waiting to review this scan?',
      ],
      urgentNotice: null,
    };
  }

  const rawImaging = await analyzeImagingReportWithAI({
    extractedText: trimmed,
    language: params.language,
  });

  const validatedImaging = validateImagingAnalysis(rawImaging, trimmed.length, trimmed);

  const questionsRes = await generateDoctorQuestionsWithAI({
    reportContextJson: JSON.stringify(validatedImaging),
    language: params.language,
  });

  const doctorQuestions = sanitizeDoctorQuestions(
    questionsRes.questions,
    JSON.stringify(validatedImaging)
  );
  const urgentNotice = findUrgentNotice(trimmed);

  return {
    imaging: validatedImaging,
    doctorQuestions,
    urgentNotice,
  };
}

export async function runMedicineAnalysisPipeline(params: {
  extractedText: string;
  language: SupportedLanguage;
  docType: 'PRESCRIPTION' | 'MEDICINE_PACKAGING';
  inlineMedia?: MediaAttachment;
}): Promise<{
  medicine: MedicineExtractionResult;
  medicines: MedicineExtractionResult[];
  doctorQuestions: string[];
  urgentNotice: string | null;
}> {
  const rawMulti = await analyzeMultiMedicineWithAI({
    extractedText: params.extractedText || '(Inspect attached medicine image carefully)',
    language: params.language,
    docType: params.docType,
    inlineMedia: params.inlineMedia,
  });

  const reference = createMedicineReference();
  const refMatches = await Promise.all(
    rawMulti.medicines.map(async (med, index) => {
      const ingredient = med.active_ingredient || med.generic_name;
      if (!ingredient || med.identification_confidence < CONFIDENCE_THRESHOLD) {
        return { index, ref: null };
      }
      return { index, ref: await reference.lookup(ingredient) };
    })
  );

  const foundReferences = refMatches.flatMap(({ index, ref }) =>
    ref ? [{ index, source: ref.source, text: ref.text }] : []
  );

  let enrichedMedicines = rawMulti.medicines;
  if (foundReferences.length > 0) {
    try {
      const enriched = await enrichMedicinesWithReferenceAI({
        medicines: rawMulti.medicines,
        references: foundReferences,
        language: params.language,
      });
      if (enriched.medicines.length === rawMulti.medicines.length) {
        enrichedMedicines = enriched.medicines;
      }
    } catch {
      // Keep base extraction if optional reference enrichment fails
    }
  }

  const validatedMedicines = enrichedMedicines.map((med, idx) => {
    const ref = foundReferences.find((r) => r.index === idx);
    return validateMedicineAnalysis(med, {
      sourceText: params.extractedText,
      docType: params.docType,
      referenceText: ref?.text,
      referenceSource: ref?.source,
    });
  });

  const primaryMedicine = validatedMedicines[0]!;

  const questionsRes = await generateDoctorQuestionsWithAI({
    reportContextJson: JSON.stringify(validatedMedicines),
    language: params.language,
  });

  const doctorQuestions = sanitizeDoctorQuestions(
    questionsRes.questions,
    JSON.stringify(validatedMedicines)
  );
  const urgentNotice = findUrgentNotice(params.extractedText);

  return {
    medicine: primaryMedicine,
    medicines: validatedMedicines,
    doctorQuestions,
    urgentNotice,
  };
}
