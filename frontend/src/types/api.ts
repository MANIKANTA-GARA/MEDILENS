import type {
  DocumentType,
  LabStatus,
  SupportedLanguage,
  VerificationStatus,
} from '../schemas/medical.schemas';

export interface ClassificationResult {
  document_type: DocumentType;
  confidence: number;
  reason: string;
  needs_manual_review: boolean;
}

export interface UploadedDocumentResponse {
  requestId: string;
  documentName: string;
  mimeType: string;
  fileSizeBytes: number;
  extractedText: string;
  extractionConfidence: number;
  isScannedPdf: boolean;
  isRawScan?: boolean;
  lowQualityWarning?: string;
  urgentNotice?: string | null;
  mediaToken?: string;
  classification: ClassificationResult | null;
  geminiConfigured: boolean;
}

export interface LabResultRow {
  id?: string;
  position?: number;
  test_name: string;
  measured_value: number | null;
  measured_value_text?: string | null;
  unit: string | null;
  reference_range: string | null;
  lower_reference_value: number | null;
  upper_reference_value: number | null;
  printed_flag?: string | null;
  status: LabStatus;
  explanation: string | null;
  important_note?: string | null;
  confidence: number | null;
  review_reason?: string | null;
}

export interface MedicalTermEntry {
  term: string;
  simple_meaning: string;
}

export interface ImagingReportData {
  id?: string;
  imaging_type: string;
  findings: string;
  impression: string | null;
  recommendations: string | null;
  simple_explanation: string;
  medical_terms: MedicalTermEntry[];
  confidence: number | null;
  needs_manual_review: boolean;
  is_raw_image_without_report?: boolean;
  review_reason?: string | null;
}

export interface MedicineAnalysisData {
  id?: string;
  medicine_name: string;
  generic_name: string | null;
  active_ingredient: string | null;
  strength: string | null;
  dosage_form: string | null;
  manufacturer: string | null;
  expiry_date: string | null;
  expiry_text?: string | null;
  other_information?: string[];
  general_uses: string | null;
  common_side_effects: string[];
  warnings: string[];
  storage_info: string | null;
  prescription_instructions: string | null;
  identification_confidence: number | null;
  verification_status: VerificationStatus;
  reference_source?: string | null;
  needs_manual_review: boolean;
  review_reason?: string | null;
}

export interface TranslationResult {
  source_language: SupportedLanguage;
  target_language: SupportedLanguage;
  translated_summary: string;
  translated_overall_note?: string;
  translated_disclaimer?: string;
  translated_items?: Array<{
    key: string;
    translated_text: string;
    important_note?: string;
  }>;
  translated_doctor_questions?: string[];
  translation_verified: boolean;
  untranslated_keys?: string[];
}

export interface ReportBundle {
  report: {
    id: string;
    user_id: string;
    document_name: string;
    document_type: DocumentType;
    category?: string | null;
    selected_language: SupportedLanguage;
    processing_status: string;
    extracted_text: string | null;
    extraction_confidence: number | null;
    urgent_notice?: string | null;
    user_confirmed?: boolean;
    user_consented: boolean;
    summary: string | null;
    overall_note: string | null;
    missing_information: string[];
    translations: Record<string, TranslationResult>;
    requires_manual_review: boolean;
    created_at: string;
    updated_at: string;
    is_ephemeral?: boolean;
    expires_at?: string | null;
  };
  lab_results: LabResultRow[];
  imaging_report: ImagingReportData | null;
  medicine_analysis: MedicineAnalysisData | null;
  medicine_analyses?: MedicineAnalysisData[];
  doctor_questions: Array<{ id?: string; question: string; created_at?: string }>;
}

export interface ReportListItem {
  id: string;
  document_name: string;
  document_type: DocumentType;
  selected_language: SupportedLanguage;
  processing_status: string;
  extraction_confidence: number | null;
  requires_manual_review: boolean;
  summary: string | null;
  created_at: string;
  updated_at: string;
  is_ephemeral?: boolean;
  expires_at?: string | null;
}

export interface ReportsListResponse {
  items: ReportListItem[];
  temporary?: ReportListItem[];
  schema_missing?: boolean;
  database_notice?: string;
  counts: {
    total: number;
    lab: number;
    imaging: number;
    medicine: number;
  };
}

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: {
    based_on_report?: boolean;
    uncertainty?: string | null;
    requires_professional_consultation?: boolean;
    safety_message?: string;
  };
  safety_message?: string | null;
  based_on_report?: boolean | null;
  created_at: string;
}

export interface ChatHistoryResponse {
  conversation: {
    id: string;
    report_id: string;
    title: string;
    created_at: string;
  };
  messages: ChatMessageItem[];
}

export interface UserProfile {
  id: string;
  full_name: string | null;
  preferred_language: SupportedLanguage;
}

export interface UserPreferences {
  language: SupportedLanguage;
  voice_enabled: boolean;
  large_text: boolean;
  high_contrast: boolean;
}

export interface TtsVoiceOption {
  voice_id: string;
  name: string;
  source: 'configured' | 'elevenlabs_account';
}

export interface TtsStatusResponse {
  provider: 'elevenlabs' | 'web_speech';
  configured: boolean;
  modelId: string;
  defaultVoiceId: string;
  outputFormat: string;
  supportedLanguages: SupportedLanguage[];
  voices: TtsVoiceOption[];
  catalogAvailable: boolean;
  voiceMap: Partial<Record<SupportedLanguage, string>>;
}

export interface AuthProviderStatus {
  configured: boolean;
  email: boolean;
  google: boolean;
  phone: boolean;
  smsProvider: string | null;
}
