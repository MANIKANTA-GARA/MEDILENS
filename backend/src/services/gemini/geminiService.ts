import {
  ChatResponseSchema,
  ClassificationResultSchema,
  DoctorQuestionsResponseSchema,
  ImagingExtractionResultSchema,
  LabExplanationResultSchema,
  LabExtractionResultSchema,
  MedicineExtractionResultSchema,
  MultiMedicineExtractionSchema,
  TranscriptionResultSchema,
  TranslationResultSchema,
  type ChatResponse,
  type ClassificationResult,
  type DoctorQuestionsResponse,
  type ImagingExtractionResult,
  type LabExplanationResult,
  type LabExtractionResult,
  type MedicineExtractionResult,
  type MultiMedicineExtraction,
  type SupportedLanguage,
  type TranslationResult,
} from '../../schemas/medical.schemas.js';
import {
  buildClassificationPrompt,
  buildDoctorQuestionsPrompt,
  buildFollowUpChatPrompt,
  buildImagingExtractionPrompt,
  buildLabExplanationPrompt,
  buildLabExtractionPrompt,
  buildMedicineExplanationFromRefPrompt,
  buildMedicineExtractionPrompt,
  buildMultiMedicineExtractionPrompt,
  buildTranscriptionPrompt,
  buildTranslationPrompt,
} from '../../prompts/systemPrompts.js';
import { generateStructuredJson } from './geminiClient.js';

export interface MediaAttachment {
  mimeType: string;
  base64Data: string;
}

export async function transcribeImageWithAI(inlineMedia: MediaAttachment) {
  return generateStructuredJson({
    operation: 'transcribe_image',
    prompt: buildTranscriptionPrompt(),
    schema: TranscriptionResultSchema,
    inlineMedia,
    temperature: 0.05,
  });
}

export async function classifyDocumentWithAI(params: {
  extractedText: string;
  hintCategory?: string;
  inlineMedia?: MediaAttachment;
}): Promise<ClassificationResult> {
  return generateStructuredJson({
    operation: 'classify_document',
    prompt: buildClassificationPrompt(params.extractedText, params.hintCategory),
    schema: ClassificationResultSchema,
    inlineMedia: params.inlineMedia,
    temperature: 0.05,
  });
}

export async function extractLabReportWithAI(params: {
  extractedText: string;
  inlineMedia?: MediaAttachment;
}): Promise<LabExtractionResult> {
  return generateStructuredJson({
    operation: 'extract_lab_report',
    prompt: buildLabExtractionPrompt(params.extractedText),
    schema: LabExtractionResultSchema,
    inlineMedia: params.inlineMedia,
    temperature: 0.05,
  });
}

export async function explainLabReportWithAI(params: {
  verifiedExtraction: LabExtractionResult;
  language: SupportedLanguage;
}): Promise<LabExplanationResult> {
  return generateStructuredJson({
    operation: 'explain_lab_report',
    prompt: buildLabExplanationPrompt(JSON.stringify(params.verifiedExtraction), params.language),
    schema: LabExplanationResultSchema,
    temperature: 0.15,
  });
}

export async function analyzeImagingReportWithAI(params: {
  extractedText: string;
  language: SupportedLanguage;
}): Promise<ImagingExtractionResult> {
  return generateStructuredJson({
    operation: 'analyze_imaging_report',
    prompt: buildImagingExtractionPrompt(params.extractedText, params.language),
    schema: ImagingExtractionResultSchema,
    temperature: 0.1,
  });
}

export async function analyzeMedicineWithAI(params: {
  extractedText: string;
  language: SupportedLanguage;
  docType: 'PRESCRIPTION' | 'MEDICINE_PACKAGING';
  inlineMedia?: MediaAttachment;
}): Promise<MedicineExtractionResult> {
  return generateStructuredJson({
    operation: 'analyze_medicine',
    prompt: buildMedicineExtractionPrompt(params.extractedText, params.language, params.docType),
    schema: MedicineExtractionResultSchema,
    inlineMedia: params.inlineMedia,
    temperature: 0.1,
  });
}

export async function analyzeMultiMedicineWithAI(params: {
  extractedText: string;
  language: SupportedLanguage;
  docType: 'PRESCRIPTION' | 'MEDICINE_PACKAGING';
  inlineMedia?: MediaAttachment;
}): Promise<MultiMedicineExtraction> {
  return generateStructuredJson({
    operation: 'analyze_medicines',
    prompt: buildMultiMedicineExtractionPrompt(params.extractedText, params.language, params.docType),
    schema: MultiMedicineExtractionSchema,
    inlineMedia: params.inlineMedia,
    temperature: 0.1,
  });
}

export async function enrichMedicinesWithReferenceAI(params: {
  medicines: MedicineExtractionResult[];
  references: Array<{ index: number; source: string; text: string }>;
  language: SupportedLanguage;
}): Promise<MultiMedicineExtraction> {
  return generateStructuredJson({
    operation: 'explain_medicines_reference',
    prompt: buildMedicineExplanationFromRefPrompt({
      medicinesJson: JSON.stringify(params.medicines),
      references: params.references,
      language: params.language,
    }),
    schema: MultiMedicineExtractionSchema,
    temperature: 0.1,
  });
}

export async function translateExplanationWithAI(params: {
  sourceLanguage: SupportedLanguage;
  targetLanguage: SupportedLanguage;
  originalExplanation: string;
  overallNote?: string;
  items: Array<{ key: string; text: string; important_note?: string }>;
  doctorQuestions: string[];
  strictNumbers?: boolean;
}): Promise<TranslationResult> {
  return generateStructuredJson({
    operation: 'translate_explanation',
    prompt: buildTranslationPrompt(params),
    schema: TranslationResultSchema,
    temperature: 0.1,
  });
}

export async function answerFollowUpChatWithAI(params: {
  reportSummaryJson: string;
  history: Array<{ role: string; content: string }>;
  question: string;
  language: SupportedLanguage;
}): Promise<ChatResponse> {
  return generateStructuredJson({
    operation: 'follow_up_chat',
    prompt: buildFollowUpChatPrompt(params),
    schema: ChatResponseSchema,
    temperature: 0.2,
  });
}

export async function generateDoctorQuestionsWithAI(params: {
  reportContextJson: string;
  language: SupportedLanguage;
}): Promise<DoctorQuestionsResponse> {
  return generateStructuredJson({
    operation: 'generate_doctor_questions',
    prompt: buildDoctorQuestionsPrompt(params.reportContextJson, params.language),
    schema: DoctorQuestionsResponseSchema,
    temperature: 0.2,
  });
}
