import { z } from 'zod';

export const SUPPORTED_LANGUAGES = ['en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr'] as const;
export const SupportedLanguageSchema = z.enum(SUPPORTED_LANGUAGES);
export type SupportedLanguage = z.infer<typeof SupportedLanguageSchema>;

export const LANGUAGE_METADATA: Record<
  SupportedLanguage,
  { code: SupportedLanguage; name: string; nativeName: string; bcp47: string }
> = {
  en: { code: 'en', name: 'English', nativeName: 'English', bcp47: 'en-IN' },
  te: { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', bcp47: 'te-IN' },
  hi: { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', bcp47: 'hi-IN' },
  ta: { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', bcp47: 'ta-IN' },
  kn: { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', bcp47: 'kn-IN' },
  ml: { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', bcp47: 'ml-IN' },
  bn: { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', bcp47: 'bn-IN' },
  mr: { code: 'mr', name: 'Marathi', nativeName: 'मराठी', bcp47: 'mr-IN' },
};

export const DocumentTypeSchema = z.enum([
  'LAB_REPORT',
  'IMAGING_REPORT',
  'PRESCRIPTION',
  'MEDICINE_PACKAGING',
  'UNKNOWN',
]);
export type DocumentType = z.infer<typeof DocumentTypeSchema>;

export const SupportedDocumentTypeSchema = z.enum([
  'LAB_REPORT',
  'IMAGING_REPORT',
  'PRESCRIPTION',
  'MEDICINE_PACKAGING',
]);
export type SupportedDocumentType = z.infer<typeof SupportedDocumentTypeSchema>;

export const ProcessingStatusSchema = z.enum([
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'NEEDS_REVIEW',
  'UNSUPPORTED',
  'FAILED',
]);
export type ProcessingStatus = z.infer<typeof ProcessingStatusSchema>;

export const LabStatusSchema = z.enum([
  'NORMAL',
  'HIGH',
  'LOW',
  'OUT_OF_RANGE',
  'UNKNOWN',
  'NEEDS_REVIEW',
]);
export type LabStatus = z.infer<typeof LabStatusSchema>;

export const VerificationStatusSchema = z.enum([
  'VERIFIED',
  'REFERENCE_MATCHED',
  'UNVERIFIED',
  'NEEDS_MANUAL_CONFIRMATION',
  'NEEDS_REVIEW',
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const CONFIDENCE_THRESHOLD = 0.72;

export const SAFETY_DISCLAIMER_TEXT =
  'This explanation is generated to help you understand medical information. It is not a medical diagnosis or a substitute for professional medical advice. Please consult a qualified healthcare professional for interpretation and treatment decisions.';

// 15.1 Classification AI Response Schema
export const ClassificationResultSchema = z.object({
  document_type: DocumentTypeSchema,
  confidence: z.number().min(0).max(1),
  reason: z.string().trim().min(1).max(600),
  needs_manual_review: z.boolean(),
});
export type ClassificationResult = z.infer<typeof ClassificationResultSchema>;

// 15.2 Laboratory Extraction AI Response Schema
export const ExtractedLabTestSchema = z.object({
  test_name: z.string().trim().min(1).max(200),
  value: z.number().finite().nullable(),
  value_text: z.string().trim().max(100).nullable().optional(),
  unit: z.string().trim().max(60).nullable(),
  reference_range: z.string().trim().max(300).nullable(),
  lower_reference_value: z.number().finite().nullable(),
  upper_reference_value: z.number().finite().nullable(),
  printed_flag: z.string().trim().max(40).nullable().optional(),
  status: LabStatusSchema,
  confidence: z.number().min(0).max(1),
  explanation: z.string().trim().min(1).max(1200),
  review_reason: z.string().trim().max(400).nullable().optional(),
});
export type ExtractedLabTest = z.infer<typeof ExtractedLabTestSchema>;

export const LabExtractionResultSchema = z.object({
  report_type: z.literal('LAB_REPORT'),
  panel: z.string().trim().max(120).optional(),
  patient_details: z
    .object({
      age: z.union([z.number(), z.string()]).nullable(),
      sex: z.string().trim().max(40).nullable(),
    })
    .default({ age: null, sex: null }),
  tests: z.array(ExtractedLabTestSchema),
  requires_manual_review: z.boolean(),
  missing_information: z.array(z.string().trim()).default([]),
});
export type LabExtractionResult = z.infer<typeof LabExtractionResultSchema>;

// 15.3 Laboratory Explanation AI Response Schema
export const LabExplanationItemSchema = z.object({
  test_name: z.string().trim().min(1),
  value: z.string().trim().min(1),
  status: LabStatusSchema,
  simple_explanation: z.string().trim().min(1).max(1600),
  important_note: z.string().trim().min(1).max(600),
});

export const LabExplanationResultSchema = z.object({
  summary: z.string().trim().min(1).max(2500),
  results: z.array(LabExplanationItemSchema),
  overall_note: z.string().trim().min(1).max(1000),
});
export type LabExplanationResult = z.infer<typeof LabExplanationResultSchema>;

// 15.4 Imaging Report Extraction & Explanation AI Response Schema
export const MedicalTermSchema = z.object({
  term: z.string().trim().min(1).max(150),
  simple_meaning: z.string().trim().min(1).max(600),
});

export const ImagingExtractionResultSchema = z.object({
  imaging_type: z.string().trim().min(1).max(120),
  findings: z.string().trim().min(1).max(10000),
  impression: z.string().trim().max(6000).nullable(),
  recommendations: z.string().trim().max(4000).nullable(),
  simple_explanation: z.string().trim().min(1).max(6000),
  medical_terms: z.array(MedicalTermSchema).default([]),
  confidence: z.number().min(0).max(1),
  needs_manual_review: z.boolean(),
  is_raw_image_without_report: z.boolean().optional().default(false),
  review_reason: z.string().trim().max(400).nullable().optional(),
});
export type ImagingExtractionResult = z.infer<typeof ImagingExtractionResultSchema>;

// 15.5 Medicine Extraction & Explanation AI Response Schema
export const MedicineExtractionResultSchema = z.object({
  medicine_name: z.string().trim().min(1).max(200),
  generic_name: z.string().trim().max(200).nullable(),
  active_ingredient: z.string().trim().max(300).nullable(),
  strength: z.string().trim().max(120).nullable(),
  dosage_form: z.string().trim().max(120).nullable(),
  manufacturer: z.string().trim().max(200).nullable(),
  expiry_date: z.string().trim().max(60).nullable(),
  expiry_text: z.string().trim().max(80).nullable().optional(),
  other_information: z.array(z.string().trim()).optional().default([]),
  general_uses: z.string().trim().max(2000).nullable().default(null),
  common_side_effects: z.array(z.string().trim()).default([]),
  storage_info: z.string().trim().max(500).nullable().default(null),
  prescription_instructions: z.string().trim().max(2000).nullable().default(null),
  identification_confidence: z.number().min(0).max(1),
  verification_status: VerificationStatusSchema,
  reference_source: z.string().trim().max(160).nullable().optional(),
  warnings: z.array(z.string().trim()).default([]),
  needs_manual_review: z.boolean(),
  review_reason: z.string().trim().max(400).nullable().optional(),
});
export type MedicineExtractionResult = z.infer<typeof MedicineExtractionResultSchema>;

export const MultiMedicineExtractionSchema = z.object({
  medicines: z.array(MedicineExtractionResultSchema).min(1).max(20),
});
export type MultiMedicineExtraction = z.infer<typeof MultiMedicineExtractionSchema>;

export const TranscriptionResultSchema = z.object({
  text: z.string().max(60_000),
  confidence: z.number().min(0).max(1),
  is_raw_medical_scan: z.boolean().default(false),
});

// 15.6 Translation AI Response Schema
export const TranslationResultSchema = z.object({
  source_language: SupportedLanguageSchema,
  target_language: SupportedLanguageSchema,
  translated_summary: z.string().trim().min(1).max(8000),
  translated_overall_note: z.string().trim().max(1500).optional(),
  translated_disclaimer: z.string().trim().max(1500).optional(),
  translated_items: z
    .array(
      z.object({
        key: z.string().trim().min(1),
        translated_text: z.string().trim().min(1),
        important_note: z.string().trim().optional(),
      })
    )
    .optional()
    .default([]),
  translated_doctor_questions: z.array(z.string().trim()).optional().default([]),
  translation_verified: z.boolean(),
  untranslated_keys: z.array(z.string()).optional().default([]),
});
export type TranslationResult = z.infer<typeof TranslationResultSchema>;

// 15.7 Follow-Up Chat AI Response Schema
export const ChatResponseSchema = z.object({
  answer: z.string().trim().min(1).max(6000),
  based_on_report: z.boolean(),
  uncertainty: z.string().trim().max(500).nullable(),
  requires_professional_consultation: z.boolean(),
  safety_message: z.string().trim().min(1).max(600),
});
export type ChatResponse = z.infer<typeof ChatResponseSchema>;

// 15.8 Doctor Question Generation Schema
export const DoctorQuestionsResponseSchema = z.object({
  questions: z.array(z.string().trim().min(3).max(400)).min(1).max(10),
});
export type DoctorQuestionsResponse = z.infer<typeof DoctorQuestionsResponseSchema>;

// HTTP Request Validation Schemas
export const UpdateProfileSchema = z.object({
  full_name: z.string().trim().min(1, 'Full name is required').max(120),
  preferred_language: SupportedLanguageSchema.optional(),
});

export const UpdatePreferencesSchema = z.object({
  language: SupportedLanguageSchema.optional(),
  voice_enabled: z.boolean().optional(),
  large_text: z.boolean().optional(),
  high_contrast: z.boolean().optional(),
});

export const ClassifyRequestSchema = z.object({
  extracted_text: z.string().trim().min(1, 'Extracted text is required').max(60000),
  hint_category: DocumentTypeSchema.optional(),
});

export const SetCategoryRequestSchema = z.object({
  category: SupportedDocumentTypeSchema,
});

export const LabAnalysisRequestSchema = z.object({
  report_id: z.string().min(1).max(120).optional(),
  document_name: z.string().trim().min(1).max(200).default('Laboratory Report'),
  extracted_text: z.string().trim().min(1, 'Extracted text is required').max(80000),
  language: SupportedLanguageSchema.default('en'),
  user_consented: z.boolean().default(false),
});

export const ImagingAnalysisRequestSchema = z.object({
  report_id: z.string().min(1).max(120).optional(),
  document_name: z.string().trim().min(1).max(200).default('Imaging Report'),
  extracted_text: z.string().trim().max(80000).default(''),
  language: SupportedLanguageSchema.default('en'),
  user_consented: z.boolean().default(false),
  is_raw_image: z.boolean().optional().default(false),
});

export const MedicineAnalysisRequestSchema = z.object({
  report_id: z.string().min(1).max(120).optional(),
  document_name: z.string().trim().min(1).max(200).default('Medicine Packaging'),
  extracted_text: z.string().trim().max(60000).default(''),
  language: SupportedLanguageSchema.default('en'),
  user_consented: z.boolean().default(false),
  document_type: z.enum(['PRESCRIPTION', 'MEDICINE_PACKAGING']).optional().default('MEDICINE_PACKAGING'),
});

export const TranslateRequestSchema = z.object({
  report_id: z.string().min(1).max(120).optional(),
  source_language: SupportedLanguageSchema.default('en'),
  target_language: SupportedLanguageSchema,
  original_explanation: z.string().trim().min(1).max(15000),
  items: z
    .array(
      z.object({
        key: z.string().trim().min(1),
        text: z.string().trim().min(1),
        important_note: z.string().trim().optional(),
      })
    )
    .optional()
    .default([]),
  doctor_questions: z.array(z.string().trim()).optional().default([]),
});

export const ChatRequestSchema = z.object({
  report_id: z.string().min(1, 'Report ID is required').max(120),
  conversation_id: z.string().uuid().optional(),
  question: z.string().trim().min(1, 'Question cannot be empty').max(2000),
  language: SupportedLanguageSchema.default('en'),
});

export const DoctorQuestionsRequestSchema = z.object({
  report_id: z.string().min(1, 'Report ID is required').max(120),
  language: SupportedLanguageSchema.default('en'),
});

export const TtsSynthesizeRequestSchema = z.object({
  text: z.string().trim().min(1, 'Text to speak cannot be empty').max(5000),
  language: SupportedLanguageSchema.default('en'),
  voice_id: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{8,120}$/, 'Invalid ElevenLabs voice ID format')
    .optional(),
  model_id: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{3,80}$/, 'Invalid ElevenLabs model ID format')
    .optional(),
});

export const E164PhoneRegex = /^\+[1-9]\d{6,14}$/;

export const PhoneOtpSendRequestSchema = z.object({
  phone: z.string().trim().regex(E164PhoneRegex, 'Enter a valid phone number in international format (e.g. +919876543210).'),
  mode: z.enum(['login', 'register']).default('login'),
  full_name: z.string().trim().max(120).optional(),
});

export const PhoneOtpVerifyRequestSchema = z.object({
  phone: z.string().trim().regex(E164PhoneRegex, 'Enter a valid phone number in international format.'),
  token: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
});

export const ConfirmReportSchema = z.object({
  document_type: DocumentTypeSchema.optional(),
  lab_results: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        index: z.number().int().min(0).optional(),
        test_name: z.string().trim().min(1),
        measured_value: z.number().finite().nullable().optional(),
        value_text: z.string().trim().max(100).nullable().optional(),
        unit: z.string().trim().nullable(),
        reference_range: z.string().trim().nullable(),
        lower_reference_value: z.number().finite().nullable().optional(),
        upper_reference_value: z.number().finite().nullable().optional(),
      })
    )
    .optional(),
  imaging_confirmation: z
    .object({
      findings: z.string().trim().max(10000).nullable().optional(),
      impression: z.string().trim().max(6000).nullable().optional(),
      recommendations: z.string().trim().max(4000).nullable().optional(),
    })
    .optional(),
  medicine_confirmation: z
    .object({
      medicine_name: z.string().trim().min(1),
      generic_name: z.string().trim().nullable().optional(),
      active_ingredient: z.string().trim().nullable().optional(),
      strength: z.string().trim().nullable().optional(),
      dosage_form: z.string().trim().nullable().optional(),
      user_confirmed: z.boolean().default(true),
    })
    .optional(),
  medicines_confirmation: z
    .array(
      z.object({
        index: z.number().int().min(0),
        medicine_name: z.string().trim().min(1),
        generic_name: z.string().trim().nullable().optional(),
        active_ingredient: z.string().trim().nullable().optional(),
        strength: z.string().trim().nullable().optional(),
        dosage_form: z.string().trim().nullable().optional(),
      })
    )
    .optional(),
});
