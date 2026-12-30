import type { NextFunction, Request, Response } from 'express';
import { ChatRequestSchema, DoctorQuestionsRequestSchema } from '../schemas/medical.schemas.js';
import { sanitizeDoctorQuestions } from '../services/document/clinicalValidator.js';
import {
  answerFollowUpChatWithAI,
  generateDoctorQuestionsWithAI,
} from '../services/gemini/geminiService.js';
import {
  appendChatMessage,
  getOrCreateConversation,
  getReportById,
  replaceDoctorQuestions,
} from '../services/storage/reportRepository.js';
import { reportLock } from '../utils/lock.js';
import { asksForMedicalDecision, makeSafe } from '../utils/safety.js';

const DECISION_NOTICE =
  'MediLens cannot diagnose or advise on treatment. Please discuss this with your doctor or pharmacist.';

function summarizeReportForContext(bundle: Awaited<ReturnType<typeof getReportById>>): string {
  return JSON.stringify({
    document_name: bundle.report.document_name,
    document_type: bundle.report.document_type,
    selected_language: bundle.report.selected_language,
    urgent_wording_in_document: bundle.report.urgent_notice ?? null,
    summary: bundle.report.summary,
    extracted_text_excerpt: bundle.report.extracted_text?.slice(0, 6000) || null,
    lab_results: bundle.lab_results,
    imaging_report: bundle.imaging_report,
    medicine_analysis: bundle.medicine_analysis,
    medicine_analyses: bundle.medicine_analyses,
    missing_information: bundle.report.missing_information,
  });
}

export async function getChatHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const reportId = String(req.params.reportId || '');
    const data = await getOrCreateConversation(req.accessToken!, req.user!.id, reportId);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function postFollowUpChat(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = ChatRequestSchema.parse(req.body);
    const userId = req.user!.id;

    const result = await reportLock.run(`${userId}:${body.report_id}`, async () => {
      const bundle = await getReportById(req.accessToken!, userId, body.report_id);
      const { conversation, messages } = await getOrCreateConversation(
        req.accessToken!,
        userId,
        body.report_id,
        body.conversation_id
      );

      const history = messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const contextJson = summarizeReportForContext(bundle);
      const aiReply = await answerFollowUpChatWithAI({
        reportSummaryJson: contextJson,
        history,
        question: body.question,
        language: body.language,
      });

      const needsClinician =
        aiReply.requires_professional_consultation || asksForMedicalDecision(body.question);
      const safeAnswer = makeSafe(
        aiReply.answer,
        `${contextJson} ${body.question}`,
        'I cannot answer that reliably from this document alone. Please consult your doctor or pharmacist.'
      );
      const safetyMessage = needsClinician ? aiReply.safety_message || DECISION_NOTICE : aiReply.safety_message;

      await appendChatMessage({
        accessToken: req.accessToken!,
        userId,
        reportId: body.report_id,
        conversationId: conversation.id,
        role: 'user',
        content: body.question,
      });

      await appendChatMessage({
        accessToken: req.accessToken!,
        userId,
        reportId: body.report_id,
        conversationId: conversation.id,
        role: 'assistant',
        content: safeAnswer,
        metadata: {
          based_on_report: aiReply.based_on_report,
          uncertainty: aiReply.uncertainty,
          requires_professional_consultation: needsClinician,
          safety_message: safetyMessage,
        },
      });

      return {
        conversation_id: conversation.id,
        answer: safeAnswer,
        based_on_report: aiReply.based_on_report,
        uncertainty: aiReply.uncertainty,
        requires_professional_consultation: needsClinician,
        safety_message: safetyMessage,
      };
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function generateDoctorQuestions(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = DoctorQuestionsRequestSchema.parse(req.body);
    const userId = req.user!.id;

    const result = await reportLock.run(`${userId}:${body.report_id}`, async () => {
      const bundle = await getReportById(req.accessToken!, userId, body.report_id);
      const contextJson = summarizeReportForContext(bundle);

      const generated = await generateDoctorQuestionsWithAI({
        reportContextJson: contextJson,
        language: body.language,
      });

      const safeQuestions = sanitizeDoctorQuestions(generated.questions, contextJson);
      const saved = await replaceDoctorQuestions(
        req.accessToken!,
        userId,
        body.report_id,
        safeQuestions
      );

      return {
        report_id: body.report_id,
        questions: saved.map((q) => q.question),
        items: saved,
      };
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
