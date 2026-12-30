import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  ImagingAnalysisRequestSchema,
  LabAnalysisRequestSchema,
  MedicineAnalysisRequestSchema,
  SAFETY_DISCLAIMER_TEXT,
  TranslateRequestSchema,
} from '../schemas/medical.schemas.js';
import {
  consumeStagedContext,
  runImagingAnalysisPipeline,
  runLabAnalysisPipeline,
  runMedicineAnalysisPipeline,
} from '../services/document/documentPipeline.js';
import { translateWithNumericVerification } from '../services/translation/translate.js';
import {
  getReportById,
  persistImagingAnalysis,
  persistLabAnalysis,
  persistMedicineAnalysis,
  saveEphemeralReport,
  saveReportTranslation,
  type StoredReportBundle,
} from '../services/storage/reportRepository.js';
import { NotFoundError, ServiceUnavailableError } from '../utils/errors.js';
import { reportLock } from '../utils/lock.js';
import { log } from '../utils/logger.js';

async function saveWithTemporaryFallback(
  userConsented: boolean,
  persistFn: () => Promise<StoredReportBundle>,
  buildEphemeralFn: () => StoredReportBundle
): Promise<StoredReportBundle> {
  if (userConsented) {
    try {
      return await persistFn();
    } catch (err) {
      if (
        err instanceof ServiceUnavailableError &&
        (err.code === 'DATABASE_SCHEMA_MISSING' || err.code === 'SUPABASE_NOT_CONFIGURED')
      ) {
        log.warn('report_history_fallback_to_temporary', { code: err.code });
        return saveEphemeralReport(buildEphemeralFn());
      }
      throw err;
    }
  }
  return saveEphemeralReport(buildEphemeralFn());
}

export async function analyzeLabReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = LabAnalysisRequestSchema.parse(req.body);
    const mediaToken = typeof req.body?.media_token === 'string' ? req.body.media_token : undefined;
    const staged = consumeStagedContext(mediaToken, req.user!.id);

    const { extraction, explanation, doctorQuestions, urgentNotice } = await runLabAnalysisPipeline({
      extractedText: body.extracted_text,
      language: body.language,
      inlineMedia: staged.media,
      ocrConfidence: staged.ocrConfidence,
      uncertainWords: staged.uncertainWords,
    });

    const avgConfidence =
      extraction.tests.length > 0
        ? extraction.tests.reduce((acc, t) => acc + t.confidence, 0) / extraction.tests.length
        : 0.5;

    const explanationMap = new Map(
      explanation.results.map((r) => [r.test_name.toLowerCase(), r])
    );

    const bundle = await saveWithTemporaryFallback(
      body.user_consented,
      () =>
        persistLabAnalysis({
          accessToken: req.accessToken!,
          userId: req.user!.id,
          documentName: body.document_name,
          language: body.language,
          extractedText: body.extracted_text,
          extractionConfidence: avgConfidence,
          extraction,
          explanation,
          doctorQuestions,
          urgentNotice,
        }),
      () => {
        const now = new Date().toISOString();
        return {
          report: {
            id: `temp-${crypto.randomUUID()}`,
            user_id: req.user!.id,
            document_name: body.document_name,
            document_type: 'LAB_REPORT',
            category: extraction.panel || 'Laboratory Report',
            selected_language: body.language,
            processing_status: extraction.requires_manual_review ? 'NEEDS_REVIEW' : 'COMPLETED',
            extracted_text: body.extracted_text,
            extraction_confidence: avgConfidence,
            urgent_notice: urgentNotice,
            user_confirmed: false,
            user_consented: false,
            summary: explanation.summary,
            overall_note: explanation.overall_note || SAFETY_DISCLAIMER_TEXT,
            missing_information: extraction.missing_information,
            translations: {},
            requires_manual_review: extraction.requires_manual_review,
            created_at: now,
            updated_at: now,
          },
          lab_results: extraction.tests.map((test, position) => {
            const exp = explanationMap.get(test.test_name.toLowerCase());
            return {
              position,
              test_name: test.test_name,
              measured_value: test.value,
              measured_value_text: test.value_text ?? null,
              unit: test.unit,
              reference_range: test.reference_range,
              lower_reference_value: test.lower_reference_value,
              upper_reference_value: test.upper_reference_value,
              printed_flag: test.printed_flag ?? null,
              status: test.status,
              explanation: exp?.simple_explanation || test.explanation,
              important_note: exp?.important_note || null,
              confidence: test.confidence,
              review_reason: test.review_reason ?? null,
            };
          }),
          imaging_report: null,
          medicine_analysis: null,
          medicine_analyses: [],
          doctor_questions: doctorQuestions.map((question) => ({ question })),
        };
      }
    );

    res.status(200).json(bundle);
  } catch (err) {
    next(err);
  }
}

export async function analyzeImagingReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = ImagingAnalysisRequestSchema.parse(req.body);
    const mediaToken = typeof req.body?.media_token === 'string' ? req.body.media_token : undefined;
    // Purge staged raw media immediately — we never diagnose from raw imaging pixels
    consumeStagedContext(mediaToken, req.user!.id);

    const { imaging, doctorQuestions, urgentNotice } = await runImagingAnalysisPipeline({
      extractedText: body.extracted_text,
      language: body.language,
      isRawImage: body.is_raw_image,
    });

    const bundle = await saveWithTemporaryFallback(
      body.user_consented,
      () =>
        persistImagingAnalysis({
          accessToken: req.accessToken!,
          userId: req.user!.id,
          documentName: body.document_name,
          language: body.language,
          extractedText: body.extracted_text,
          extractionConfidence: imaging.confidence,
          imaging,
          doctorQuestions,
          urgentNotice,
        }),
      () => {
        const now = new Date().toISOString();
        return {
          report: {
            id: `temp-${crypto.randomUUID()}`,
            user_id: req.user!.id,
            document_name: body.document_name,
            document_type: 'IMAGING_REPORT',
            category: imaging.imaging_type,
            selected_language: body.language,
            processing_status: imaging.needs_manual_review ? 'NEEDS_REVIEW' : 'COMPLETED',
            extracted_text: body.extracted_text,
            extraction_confidence: imaging.confidence,
            urgent_notice: urgentNotice,
            user_confirmed: false,
            user_consented: false,
            summary: imaging.simple_explanation,
            overall_note: SAFETY_DISCLAIMER_TEXT,
            missing_information: [],
            translations: {},
            requires_manual_review: imaging.needs_manual_review,
            created_at: now,
            updated_at: now,
          },
          lab_results: [],
          imaging_report: imaging,
          medicine_analysis: null,
          medicine_analyses: [],
          doctor_questions: doctorQuestions.map((question) => ({ question })),
        };
      }
    );

    res.status(200).json(bundle);
  } catch (err) {
    next(err);
  }
}

export async function analyzeMedicine(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = MedicineAnalysisRequestSchema.parse(req.body);
    const mediaToken = typeof req.body?.media_token === 'string' ? req.body.media_token : undefined;
    const staged = consumeStagedContext(mediaToken, req.user!.id);

    const { medicine, medicines, doctorQuestions, urgentNotice } = await runMedicineAnalysisPipeline({
      extractedText: body.extracted_text,
      language: body.language,
      docType: body.document_type,
      inlineMedia: staged.media,
    });

    const minConfidence = Math.min(...medicines.map((m) => m.identification_confidence));
    const anyReview = medicines.some((m) => m.needs_manual_review);

    const bundle = await saveWithTemporaryFallback(
      body.user_consented,
      () =>
        persistMedicineAnalysis({
          accessToken: req.accessToken!,
          userId: req.user!.id,
          documentName: body.document_name,
          documentType: body.document_type,
          language: body.language,
          extractedText: body.extracted_text,
          extractionConfidence: minConfidence,
          medicine,
          medicines,
          doctorQuestions,
          urgentNotice,
        }),
      () => {
        const now = new Date().toISOString();
        return {
          report: {
            id: `temp-${crypto.randomUUID()}`,
            user_id: req.user!.id,
            document_name: body.document_name,
            document_type: body.document_type,
            selected_language: body.language,
            processing_status: anyReview ? 'NEEDS_REVIEW' : 'COMPLETED',
            extracted_text: body.extracted_text,
            extraction_confidence: minConfidence,
            urgent_notice: urgentNotice,
            user_confirmed: false,
            user_consented: false,
            summary:
              medicine.general_uses ||
              `Extracted packaging information for ${medicines.map((m) => m.medicine_name).join(', ')}. Verify with a pharmacist.`,
            overall_note: SAFETY_DISCLAIMER_TEXT,
            missing_information: [],
            translations: {},
            requires_manual_review: anyReview,
            created_at: now,
            updated_at: now,
          },
          lab_results: [],
          imaging_report: null,
          medicine_analysis: medicine,
          medicine_analyses: medicines,
          doctor_questions: doctorQuestions.map((question) => ({ question })),
        };
      }
    );

    res.status(200).json(bundle);
  } catch (err) {
    next(err);
  }
}

export async function translateReportAnalysis(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = TranslateRequestSchema.parse(req.body);
    const userId = req.user!.id;

    const execute = async () => {
      let overallNote: string | undefined;

      if (body.report_id) {
        try {
          const existing = await getReportById(req.accessToken!, userId, body.report_id);
          overallNote = existing.report.overall_note ?? undefined;
          const cached = existing.report.translations?.[body.target_language];
          if (cached && cached.translated_summary) {
            return cached;
          }
        } catch (err) {
          if (!(err instanceof NotFoundError && body.report_id.startsWith('temp-'))) {
            throw err;
          }
        }
      }

      const translated = await translateWithNumericVerification({
        sourceLanguage: body.source_language,
        targetLanguage: body.target_language,
        originalExplanation: body.original_explanation,
        overallNote,
        items: body.items,
        doctorQuestions: body.doctor_questions,
      });

      if (body.report_id) {
        try {
          await saveReportTranslation(req.accessToken!, userId, body.report_id, translated);
        } catch (err) {
          if (!(err instanceof NotFoundError && body.report_id.startsWith('temp-'))) {
            throw err;
          }
        }
      }

      return translated;
    };

    const result = body.report_id
      ? await reportLock.run(`${userId}:${body.report_id}`, execute)
      : await execute();

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
