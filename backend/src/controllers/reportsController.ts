import type { NextFunction, Request, Response } from 'express';
import { getIntegrationStatus } from '../config/env.js';
import { createUserSupabaseClient } from '../config/supabase.js';
import { clearMemoryUpload } from '../middleware/upload.js';
import {
  ClassifyRequestSchema,
  ConfirmReportSchema,
  DocumentTypeSchema,
  SetCategoryRequestSchema,
} from '../schemas/medical.schemas.js';
import {
  computeDeterministicLabStatus,
  validateMedicineAnalysis,
} from '../services/document/clinicalValidator.js';
import {
  corroborateClassification,
  deterministicClassifyHint,
  peekStagedMedia,
  processUploadedDocument,
} from '../services/document/documentPipeline.js';
import { classifyDocumentWithAI } from '../services/gemini/geminiService.js';
import {
  appendChatMessage,
  deleteReportById,
  getEphemeralChat,
  getEphemeralReport,
  getOrCreateConversation,
  getReportById,
  listReports,
  persistImagingAnalysis,
  persistLabAnalysis,
  persistMedicineAnalysis,
} from '../services/storage/reportRepository.js';
import { parseNumber } from '../utils/labStatus.js';
import { reportLock } from '../utils/lock.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';

export async function uploadReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  const uploadedFile = req.file;
  try {
    if (!uploadedFile) {
      throw new BadRequestError('Please attach a medical PDF or image file to upload.', 'FILE_REQUIRED');
    }

    const aiConsent =
      req.body?.ai_consent === 'true' ||
      req.body?.ai_consent === true ||
      req.body?.consent === 'true' ||
      req.body?.consent === true;
    if (!aiConsent) {
      throw new BadRequestError(
        'Please acknowledge AI document processing consent before uploading a medical document.',
        'CONSENT_REQUIRED'
      );
    }

    let hintCategory: ReturnType<typeof DocumentTypeSchema.parse> | undefined;
    if (req.body?.hint_category && req.body.hint_category !== 'AUTO') {
      hintCategory = DocumentTypeSchema.parse(req.body.hint_category);
    } else if (req.body?.category && req.body.category !== 'AUTO') {
      hintCategory = DocumentTypeSchema.parse(req.body.category);
    }

    const result = await processUploadedDocument({
      userId: req.user!.id,
      buffer: uploadedFile.buffer,
      originalName: uploadedFile.originalname,
      declaredMime: uploadedFile.mimetype,
      hintCategory,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  } finally {
    clearMemoryUpload(uploadedFile);
  }
}

export async function classifyReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = ClassifyRequestSchema.parse(req.body);
    const mediaToken = typeof req.body?.media_token === 'string' ? req.body.media_token : undefined;
    const inlineMedia = peekStagedMedia(mediaToken, req.user!.id);

    const { geminiConfigured } = getIntegrationStatus();
    if (!geminiConfigured) {
      res.json(deterministicClassifyHint(body.extracted_text));
      return;
    }

    const proposal = await classifyDocumentWithAI({
      extractedText: body.extracted_text,
      hintCategory: body.hint_category,
      inlineMedia,
    });
    res.json(corroborateClassification(proposal, body.extracted_text));
  } catch (err) {
    next(err);
  }
}

export async function updateReportCategory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const reportId = String(req.params.id || '');
    const { category } = SetCategoryRequestSchema.parse(req.body);
    const bundle = await reportLock.run(`${req.user!.id}:${reportId}`, async () => {
      const existing = await getReportById(req.accessToken!, req.user!.id, reportId);
      if (!existing.report.is_ephemeral) {
        const supabase = createUserSupabaseClient(req.accessToken!);
        if (!supabase) throw new BadRequestError('Supabase client unavailable');
        await supabase
          .from('medical_reports')
          .update({ document_type: category })
          .eq('id', reportId)
          .eq('user_id', req.user!.id);
        return getReportById(req.accessToken!, req.user!.id, reportId);
      }
      existing.report.document_type = category;
      return existing;
    });
    res.json(bundle);
  } catch (err) {
    next(err);
  }
}

export async function getReportsList(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const type = typeof req.query.type === 'string' ? req.query.type : undefined;
    const limit = typeof req.query.limit === 'string' ? Math.min(100, Number(req.query.limit) || 50) : 50;

    const result = await listReports(req.accessToken!, req.user!.id, { search, type, limit });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getReportDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const reportId = String(req.params.id || '');
    const bundle = await getReportById(req.accessToken!, req.user!.id, reportId);
    res.json(bundle);
  } catch (err) {
    next(err);
  }
}

export async function confirmReportDetails(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const reportId = String(req.params.id || '');
    const payload = ConfirmReportSchema.parse(req.body);
    const userId = req.user!.id;

    const updatedBundle = await reportLock.run(`${userId}:${reportId}`, async () => {
      const existing = await getReportById(req.accessToken!, userId, reportId);

      if (existing.report.is_ephemeral) {
        if (payload.lab_results) {
          const nextRows = [...existing.lab_results];
          for (const [i, item] of payload.lab_results.entries()) {
            const idx = item.index ?? i;
            const prev = nextRows[idx];
            const valText =
              item.value_text?.trim() ||
              (item.measured_value !== null && item.measured_value !== undefined
                ? String(item.measured_value)
                : null);
            const numericVal: number | null =
              item.measured_value !== undefined
                ? item.measured_value
                : valText
                  ? parseNumber(valText)
                  : null;

            const computed = computeDeterministicLabStatus({
              test_name: item.test_name,
              value: numericVal,
              value_text: valText,
              unit: item.unit,
              reference_range: item.reference_range,
              lower_reference_value: item.lower_reference_value ?? null,
              upper_reference_value: item.upper_reference_value ?? null,
              status: 'NEEDS_REVIEW',
              confidence: 1,
              explanation: prev?.explanation || 'Confirmed manually against your printed report.',
            });

            nextRows[idx] = {
              ...(prev ?? {}),
              position: idx,
              test_name: item.test_name,
              measured_value: numericVal,
              measured_value_text: valText,
              unit: item.unit,
              reference_range: computed.reference_range,
              lower_reference_value: computed.lower_reference_value,
              upper_reference_value: computed.upper_reference_value,
              status: computed.status,
              explanation: prev?.explanation || 'Confirmed manually against the printed report.',
              confidence: 1,
              review_reason: computed.reviewReason,
            };
          }
          existing.lab_results = nextRows;
        }

        if (payload.imaging_confirmation && existing.imaging_report) {
          existing.imaging_report = {
            ...existing.imaging_report,
            findings: payload.imaging_confirmation.findings ?? existing.imaging_report.findings,
            impression: payload.imaging_confirmation.impression ?? existing.imaging_report.impression,
            recommendations:
              payload.imaging_confirmation.recommendations ?? existing.imaging_report.recommendations,
            needs_manual_review: false,
            review_reason: null,
          };
        }

        if (payload.medicines_confirmation && existing.medicine_analyses) {
          const list = [...existing.medicine_analyses];
          for (const edit of payload.medicines_confirmation) {
            const prev = list[edit.index];
            if (!prev) continue;
            list[edit.index] = validateMedicineAnalysis(
              {
                ...prev,
                medicine_name: edit.medicine_name,
                generic_name: edit.generic_name ?? prev.generic_name,
                active_ingredient: edit.active_ingredient ?? prev.active_ingredient,
                strength: edit.strength ?? prev.strength,
                dosage_form: edit.dosage_form ?? prev.dosage_form,
                identification_confidence: 1,
                needs_manual_review: false,
                review_reason: null,
              },
              { docType: existing.report.document_type === 'PRESCRIPTION' ? 'PRESCRIPTION' : 'MEDICINE_PACKAGING' }
            );
          }
          existing.medicine_analyses = list;
          existing.medicine_analysis = list[0] ?? null;
        } else if (payload.medicine_confirmation && existing.medicine_analysis) {
          const confirmedMed = {
            ...existing.medicine_analysis,
            ...payload.medicine_confirmation,
            identification_confidence: 1,
            verification_status: 'UNVERIFIED' as const,
            needs_manual_review: false,
            review_reason: null,
          };
          existing.medicine_analysis = confirmedMed;
          if (existing.medicine_analyses && existing.medicine_analyses.length > 0) {
            existing.medicine_analyses[0] = confirmedMed;
          }
        }

        existing.report.user_confirmed = true;
        existing.report.requires_manual_review = false;
        existing.report.processing_status = 'COMPLETED';
        return existing;
      }

      const supabase = createUserSupabaseClient(req.accessToken!);
      if (!supabase) {
        throw new BadRequestError('Supabase client unavailable');
      }

      if (payload.lab_results && payload.lab_results.length > 0) {
        for (const item of payload.lab_results) {
          if (!item.id) continue;
          const valText =
            item.value_text?.trim() ||
            (item.measured_value !== null && item.measured_value !== undefined
              ? String(item.measured_value)
              : null);
          const numericVal =
            item.measured_value !== undefined
              ? item.measured_value
              : valText
                ? parseNumber(valText)
                : null;

          const computed = computeDeterministicLabStatus({
            test_name: item.test_name,
            value: numericVal,
            value_text: valText,
            unit: item.unit,
            reference_range: item.reference_range,
            lower_reference_value: item.lower_reference_value ?? null,
            upper_reference_value: item.upper_reference_value ?? null,
            status: 'NEEDS_REVIEW',
            confidence: 1,
            explanation: 'Confirmed manually.',
          });

          await supabase
            .from('lab_results')
            .update({
              test_name: item.test_name,
              measured_value: numericVal,
              measured_value_text: valText,
              unit: item.unit,
              reference_range: computed.reference_range,
              lower_reference_value: computed.lower_reference_value,
              upper_reference_value: computed.upper_reference_value,
              status: computed.status,
              confidence: 1,
              review_reason: computed.reviewReason,
            })
            .eq('id', item.id)
            .eq('user_id', userId);
        }
      }

      if (payload.imaging_confirmation) {
        await supabase
          .from('imaging_reports')
          .update({
            ...(payload.imaging_confirmation.findings !== undefined
              ? { findings: payload.imaging_confirmation.findings || '' }
              : {}),
            ...(payload.imaging_confirmation.impression !== undefined
              ? { impression: payload.imaging_confirmation.impression }
              : {}),
            ...(payload.imaging_confirmation.recommendations !== undefined
              ? { recommendations: payload.imaging_confirmation.recommendations }
              : {}),
            needs_manual_review: false,
            review_reason: null,
          })
          .eq('report_id', reportId)
          .eq('user_id', userId);
      }

      if (payload.medicine_confirmation) {
        await supabase
          .from('medicine_analyses')
          .update({
            medicine_name: payload.medicine_confirmation.medicine_name,
            generic_name: payload.medicine_confirmation.generic_name ?? null,
            active_ingredient: payload.medicine_confirmation.active_ingredient ?? null,
            strength: payload.medicine_confirmation.strength ?? null,
            dosage_form: payload.medicine_confirmation.dosage_form ?? null,
            identification_confidence: 1,
            needs_manual_review: false,
            verification_status: 'UNVERIFIED',
            review_reason: null,
          })
          .eq('report_id', reportId)
          .eq('user_id', userId);
      }

      if (payload.medicines_confirmation && payload.medicines_confirmation.length > 0) {
        for (const edit of payload.medicines_confirmation) {
          await supabase
            .from('medicine_analyses')
            .update({
              medicine_name: edit.medicine_name,
              generic_name: edit.generic_name ?? null,
              active_ingredient: edit.active_ingredient ?? null,
              strength: edit.strength ?? null,
              dosage_form: edit.dosage_form ?? null,
              identification_confidence: 1,
              needs_manual_review: false,
              verification_status: 'UNVERIFIED',
              review_reason: null,
            })
            .eq('report_id', reportId)
            .eq('user_id', userId)
            .eq('position', edit.index);
        }
      }

      await supabase
        .from('medical_reports')
        .update({
          user_confirmed: true,
          requires_manual_review: false,
          processing_status: 'COMPLETED',
          ...(payload.document_type ? { document_type: payload.document_type } : {}),
        })
        .eq('id', reportId)
        .eq('user_id', userId);

      return getReportById(req.accessToken!, userId, reportId);
    });

    res.json(updatedBundle);
  } catch (err) {
    next(err);
  }
}

export async function removeReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const reportId = String(req.params.id || '');
    await reportLock.run(`${req.user!.id}:${reportId}`, () =>
      deleteReportById(req.accessToken!, req.user!.id, reportId)
    );
    res.json({ deleted: true, id: reportId });
  } catch (err) {
    next(err);
  }
}

export async function saveTempReportToHistory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const reportId = String(req.params.id || '');
    const consent = req.body?.user_consented === true || req.body?.consent === true;
    if (!consent) {
      throw new BadRequestError(
        'Explicit consent is required to save this analysis to your report history.',
        'CONSENT_REQUIRED'
      );
    }

    if (!reportId.startsWith('temp-')) {
      const existing = await getReportById(req.accessToken!, req.user!.id, reportId);
      res.json(existing);
      return;
    }

    const saved = await reportLock.run(`${req.user!.id}:${reportId}`, async () => {
      const temp = getEphemeralReport(reportId, req.user!.id);
      if (!temp) {
        throw new NotFoundError('Temporary session report expired or was not found.');
      }

      const tempChat = getEphemeralChat(reportId, req.user!.id) ?? [];
      const questions = temp.doctor_questions.map((q) => q.question);
      let persisted;

      if (temp.report.document_type === 'LAB_REPORT') {
        persisted = await persistLabAnalysis({
          accessToken: req.accessToken!,
          userId: req.user!.id,
          documentName: temp.report.document_name,
          language: temp.report.selected_language,
          extractedText: temp.report.extracted_text || '',
          extractionConfidence: temp.report.extraction_confidence ?? 0.8,
          extraction: {
            report_type: 'LAB_REPORT',
            panel: temp.report.category ?? undefined,
            patient_details: { age: null, sex: null },
            tests: temp.lab_results.map((t) => ({
              test_name: t.test_name,
              value: t.measured_value,
              value_text: t.measured_value_text ?? null,
              unit: t.unit,
              reference_range: t.reference_range,
              lower_reference_value: t.lower_reference_value,
              upper_reference_value: t.upper_reference_value,
              printed_flag: t.printed_flag ?? null,
              status: t.status as 'NORMAL' | 'HIGH' | 'LOW' | 'OUT_OF_RANGE' | 'UNKNOWN' | 'NEEDS_REVIEW',
              confidence: t.confidence ?? 0.8,
              explanation: t.explanation || '',
              review_reason: t.review_reason ?? null,
            })),
            requires_manual_review: temp.report.requires_manual_review,
            missing_information: temp.report.missing_information,
          },
          explanation: {
            summary: temp.report.summary || '',
            results: temp.lab_results.map((t) => ({
              test_name: t.test_name,
              value:
                t.measured_value_text ??
                (t.measured_value !== null ? `${t.measured_value} ${t.unit ?? ''}`.trim() : 'N/A'),
              status: t.status as 'NORMAL' | 'HIGH' | 'LOW' | 'OUT_OF_RANGE' | 'UNKNOWN' | 'NEEDS_REVIEW',
              simple_explanation: t.explanation || '',
              important_note: t.important_note || 'Consult a qualified healthcare professional.',
            })),
            overall_note: temp.report.overall_note || '',
          },
          doctorQuestions: questions,
          urgentNotice: temp.report.urgent_notice,
          translations: temp.report.translations,
          userConfirmed: temp.report.user_confirmed,
        });
      } else if (temp.report.document_type === 'IMAGING_REPORT' && temp.imaging_report) {
        persisted = await persistImagingAnalysis({
          accessToken: req.accessToken!,
          userId: req.user!.id,
          documentName: temp.report.document_name,
          language: temp.report.selected_language,
          extractedText: temp.report.extracted_text || '',
          extractionConfidence: temp.report.extraction_confidence ?? 0.8,
          imaging: temp.imaging_report,
          doctorQuestions: questions,
          urgentNotice: temp.report.urgent_notice,
          translations: temp.report.translations,
          userConfirmed: temp.report.user_confirmed,
        });
      } else if (
        (temp.report.document_type === 'MEDICINE_PACKAGING' ||
          temp.report.document_type === 'PRESCRIPTION') &&
        temp.medicine_analysis
      ) {
        persisted = await persistMedicineAnalysis({
          accessToken: req.accessToken!,
          userId: req.user!.id,
          documentName: temp.report.document_name,
          documentType: temp.report.document_type,
          language: temp.report.selected_language,
          extractedText: temp.report.extracted_text || '',
          extractionConfidence: temp.report.extraction_confidence ?? 0.8,
          medicine: temp.medicine_analysis,
          medicines:
            temp.medicine_analyses && temp.medicine_analyses.length > 0
              ? temp.medicine_analyses
              : [temp.medicine_analysis],
          doctorQuestions: questions,
          urgentNotice: temp.report.urgent_notice,
          translations: temp.report.translations,
          userConfirmed: temp.report.user_confirmed,
        });
      } else {
        throw new BadRequestError('Unsupported temporary report type for saving.');
      }

      // Carry over any follow-up chat messages asked during the temporary session
      if (tempChat.length > 0) {
        const { conversation } = await getOrCreateConversation(
          req.accessToken!,
          req.user!.id,
          persisted.report.id
        );
        for (const msg of tempChat) {
          await appendChatMessage({
            accessToken: req.accessToken!,
            userId: req.user!.id,
            reportId: persisted.report.id,
            conversationId: conversation.id,
            role: msg.role,
            content: msg.content,
            metadata: msg.metadata,
          });
        }
      }

      await deleteReportById(req.accessToken!, req.user!.id, reportId);
      return persisted;
    });

    res.json(saved);
  } catch (err) {
    next(err);
  }
}
