import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { createUserSupabaseClient, getSupabaseAdmin } from '../../config/supabase.js';
import type {
  DocumentType,
  ImagingExtractionResult,
  LabExplanationResult,
  LabExtractionResult,
  MedicineExtractionResult,
  ProcessingStatus,
  SupportedLanguage,
  TranslationResult,
} from '../../schemas/medical.schemas.js';
import {
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../utils/errors.js';

export interface StoredLabRow {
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
  status: string;
  explanation: string | null;
  important_note?: string | null;
  confidence: number | null;
  review_reason?: string | null;
}

export interface StoredChatMessage {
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

export interface StoredReportBundle {
  report: {
    id: string;
    user_id: string;
    document_name: string;
    document_type: DocumentType;
    category?: string | null;
    selected_language: SupportedLanguage;
    processing_status: ProcessingStatus;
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
  lab_results: StoredLabRow[];
  imaging_report: (ImagingExtractionResult & { id?: string }) | null;
  medicine_analysis: (MedicineExtractionResult & { id?: string }) | null;
  medicine_analyses?: Array<MedicineExtractionResult & { id?: string }>;
  doctor_questions: Array<{ id?: string; question: string; created_at?: string }>;
}

const MAX_TEMP_PER_USER = 10;

// Ephemeral in-memory store for temporary-only analyses (cleared automatically after TTL)
const ephemeralReports = new Map<
  string,
  {
    expiresAt: number;
    bundle: StoredReportBundle;
    chatHistory: StoredChatMessage[];
  }
>();

function pruneExpiredEphemeral(): void {
  const now = Date.now();
  for (const [key, value] of ephemeralReports.entries()) {
    if (value.expiresAt <= now) {
      ephemeralReports.delete(key);
    }
  }
}

export function saveEphemeralReport(bundle: StoredReportBundle): StoredReportBundle {
  pruneExpiredEphemeral();
  const userEntries = [...ephemeralReports.entries()]
    .filter(([, v]) => v.bundle.report.user_id === bundle.report.user_id)
    .sort((a, b) => a[1].expiresAt - b[1].expiresAt);
  if (userEntries.length >= MAX_TEMP_PER_USER && userEntries[0]) {
    ephemeralReports.delete(userEntries[0][0]);
  }

  const id = bundle.report.id || `temp-${crypto.randomUUID()}`;
  const ttlMs = env.TEMP_REPORT_TTL_MINUTES * 60 * 1000;
  const expiresAtMs = Date.now() + ttlMs;
  const expiresAtIso = new Date(expiresAtMs).toISOString();

  const stored: StoredReportBundle = {
    ...bundle,
    report: {
      ...bundle.report,
      id,
      is_ephemeral: true,
      expires_at: expiresAtIso,
    },
  };
  ephemeralReports.set(id, {
    expiresAt: expiresAtMs,
    bundle: stored,
    chatHistory: [],
  });
  return stored;
}

export function getEphemeralReport(reportId: string, userId: string): StoredReportBundle | null {
  pruneExpiredEphemeral();
  const entry = ephemeralReports.get(reportId);
  if (!entry) return null;
  if (entry.bundle.report.user_id !== userId) {
    throw new ForbiddenError('You do not have permission to access this temporary report');
  }
  return entry.bundle;
}

export function listEphemeralReportsForUser(userId: string) {
  pruneExpiredEphemeral();
  return [...ephemeralReports.values()]
    .filter((e) => e.bundle.report.user_id === userId)
    .sort((a, b) => b.bundle.report.created_at.localeCompare(a.bundle.report.created_at))
    .map((e) => ({
      id: e.bundle.report.id,
      document_name: e.bundle.report.document_name,
      document_type: e.bundle.report.document_type,
      selected_language: e.bundle.report.selected_language,
      processing_status: e.bundle.report.processing_status,
      extraction_confidence: e.bundle.report.extraction_confidence,
      requires_manual_review: e.bundle.report.requires_manual_review,
      summary: e.bundle.report.summary,
      created_at: e.bundle.report.created_at,
      updated_at: e.bundle.report.updated_at,
      is_ephemeral: true,
      expires_at: e.bundle.report.expires_at ?? new Date(e.expiresAt).toISOString(),
    }));
}

export function deleteEphemeralReport(reportId: string, userId: string): boolean {
  const entry = ephemeralReports.get(reportId);
  if (!entry) return false;
  if (entry.bundle.report.user_id !== userId) {
    throw new ForbiddenError('You do not have permission to delete this temporary report');
  }
  ephemeralReports.delete(reportId);
  return true;
}

export function forgetUserEphemeralReports(userId: string): void {
  for (const [id, entry] of ephemeralReports.entries()) {
    if (entry.bundle.report.user_id === userId) {
      ephemeralReports.delete(id);
    }
  }
}

export function getEphemeralChat(reportId: string, userId: string) {
  const entry = ephemeralReports.get(reportId);
  if (!entry) return null;
  if (entry.bundle.report.user_id !== userId) {
    throw new ForbiddenError('You do not have permission to access this conversation');
  }
  return entry.chatHistory;
}

export function appendEphemeralChat(
  reportId: string,
  userId: string,
  role: 'user' | 'assistant',
  content: string,
  metadata?: StoredChatMessage['metadata']
): void {
  const entry = ephemeralReports.get(reportId);
  if (!entry) return;
  if (entry.bundle.report.user_id !== userId) {
    throw new ForbiddenError('Forbidden');
  }
  entry.chatHistory.push({
    id: crypto.randomUUID(),
    role,
    content,
    metadata,
    safety_message: metadata?.safety_message ?? null,
    based_on_report: metadata?.based_on_report ?? null,
    created_at: new Date().toISOString(),
  });
}

function isSchemaMissingError(error?: { code?: string; message?: string } | null): boolean {
  const msg = error?.message || '';
  const code = error?.code || '';
  return (
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    code === '42P01' ||
    code === '42883' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  );
}

function throwRepositoryError(
  context: string,
  error?: { code?: string; message?: string } | null
): never {
  const msg = error?.message || 'Unknown database error';
  if (isSchemaMissingError(error)) {
    throw new ServiceUnavailableError(
      'MediLens database tables or functions are not installed in Supabase yet. Run database/ALL_MIGRATIONS.sql (or 001 through 004) in your Supabase SQL Editor.',
      'DATABASE_SCHEMA_MISSING'
    );
  }
  throw new Error(`${context}: ${msg}`);
}

function getScopedClient(accessToken: string) {
  const client = createUserSupabaseClient(accessToken);
  if (!client) {
    throw new ServiceUnavailableError(
      'Supabase is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY to backend/.env.',
      'SUPABASE_NOT_CONFIGURED'
    );
  }
  return client;
}

/** Keeps only the clinical passages used by the explanation when persisting to DB, never raw PII headers. */
export function buildMinimalExtractedText(params: {
  labRows?: StoredLabRow[];
  imaging?: ImagingExtractionResult | null;
  medicines?: MedicineExtractionResult[];
  fallbackText?: string;
}): string {
  if (params.imaging) {
    return [
      ['Findings', params.imaging.findings],
      ['Impression', params.imaging.impression],
      ['Recommendations', params.imaging.recommendations],
    ]
      .filter(([, v]) => Boolean(v))
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n\n');
  }
  if (params.labRows && params.labRows.length > 0) {
    return params.labRows
      .map((t) =>
        [
          t.test_name,
          [t.measured_value_text ?? t.measured_value, t.unit].filter(Boolean).join(' '),
          t.reference_range,
        ]
          .filter(Boolean)
          .join(' | ')
      )
      .join('\n');
  }
  if (params.medicines && params.medicines.length > 0) {
    return params.medicines
      .map((m) =>
        [
          m.medicine_name,
          m.active_ingredient,
          m.strength,
          m.dosage_form,
          m.manufacturer,
          m.expiry_text ?? m.expiry_date,
          m.prescription_instructions,
        ]
          .filter(Boolean)
          .join(' | ')
      )
      .join('\n');
  }
  return (params.fallbackText || '').slice(0, 6000);
}

export async function getUserProfile(
  accessToken: string,
  userId: string,
  email?: string,
  fullName?: string,
  phone?: string
) {
  const supabase = getScopedClient(accessToken);
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throwRepositoryError('Database profile error', error);
  }

  if (data) {
    // Backfill display name cleanly if trigger left NULL for a phone-only user
    if (!data.full_name && (fullName || email || phone)) {
      const derived =
        fullName ||
        (email ? email.split('@')[0] : undefined) ||
        (phone ? `User ${phone.slice(-4)}` : undefined);
      if (derived) {
        const { data: patched } = await supabase
          .from('profiles')
          .update({ full_name: derived })
          .eq('id', userId)
          .select('*')
          .maybeSingle();
        if (patched) return patched;
      }
    }
    return data;
  }

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        full_name:
          fullName ||
          (email ? email.split('@')[0] : undefined) ||
          (phone ? `User ${phone.slice(-4)}` : 'MediLens User'),
        preferred_language: 'en',
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (insertError) {
    throwRepositoryError('Database profile creation error', insertError);
  }
  return created;
}

export async function updateUserProfile(
  accessToken: string,
  userId: string,
  updates: { full_name: string; preferred_language?: SupportedLanguage }
) {
  const supabase = getScopedClient(accessToken);
  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) {
    throwRepositoryError('Failed to update profile', error);
  }
  return data;
}

export async function getUserPreferences(accessToken: string, userId: string) {
  const supabase = getScopedClient(accessToken);
  const { data, error } = await supabase
    .from('user_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throwRepositoryError('Database preferences error', error);
  }
  if (data) return data;

  const { data: created, error: insertError } = await supabase
    .from('user_preferences')
    .upsert(
      {
        user_id: userId,
        language: 'en',
        voice_enabled: true,
        large_text: false,
        high_contrast: false,
      },
      { onConflict: 'user_id' }
    )
    .select('*')
    .single();

  if (insertError) {
    throwRepositoryError('Database preferences init error', insertError);
  }
  return created;
}

export async function updateUserPreferences(
  accessToken: string,
  userId: string,
  updates: {
    language?: SupportedLanguage;
    voice_enabled?: boolean;
    large_text?: boolean;
    high_contrast?: boolean;
  }
) {
  const supabase = getScopedClient(accessToken);
  await getUserPreferences(accessToken, userId);

  const { data, error } = await supabase
    .from('user_preferences')
    .update(updates)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throwRepositoryError('Failed to update preferences', error);
  }

  if (updates.language) {
    await supabase
      .from('profiles')
      .update({ preferred_language: updates.language })
      .eq('id', userId);
  }

  return data;
}

export async function deleteUserAccount(userId: string): Promise<void> {
  forgetUserEphemeralReports(userId);
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new ServiceUnavailableError(
      'Supabase admin credentials are required for account deletion.',
      'SUPABASE_NOT_CONFIGURED'
    );
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    throw new Error(`Failed to delete account: ${error.message}`);
  }
}

export async function persistLabAnalysis(params: {
  accessToken: string;
  userId: string;
  documentName: string;
  language: SupportedLanguage;
  extractedText: string;
  extractionConfidence: number;
  extraction: LabExtractionResult;
  explanation: LabExplanationResult;
  doctorQuestions: string[];
  urgentNotice?: string | null;
  translations?: Record<string, TranslationResult>;
  userConfirmed?: boolean;
}): Promise<StoredReportBundle> {
  const supabase = getScopedClient(params.accessToken);
  const explanationMap = new Map(
    params.explanation.results.map((r) => [r.test_name.toLowerCase(), r])
  );

  const labRows: StoredLabRow[] = params.extraction.tests.map((test, position) => {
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
  });

  const processingStatus: ProcessingStatus = params.extraction.requires_manual_review
    ? 'NEEDS_REVIEW'
    : 'COMPLETED';

  const minimalText = buildMinimalExtractedText({ labRows, fallbackText: params.extractedText });

  const { data: reportId, error: rpcError } = await supabase.rpc('save_medical_analysis', {
    p_report: {
      document_name: params.documentName,
      document_type: 'LAB_REPORT',
      category: params.extraction.panel || 'Laboratory Report',
      selected_language: params.language,
      processing_status: processingStatus,
      extracted_text: minimalText,
      extraction_confidence: params.extractionConfidence,
      urgent_notice: params.urgentNotice ?? null,
      user_confirmed: Boolean(params.userConfirmed),
      user_consented: true,
      summary: params.explanation.summary,
      overall_note: params.explanation.overall_note,
      missing_information: params.extraction.missing_information,
      translations: params.translations ?? {},
      requires_manual_review: params.extraction.requires_manual_review,
    },
    p_lab_results: labRows,
    p_imaging_report: null,
    p_medicine_analysis: null,
    p_doctor_questions: params.doctorQuestions,
  });

  if (rpcError || !reportId) {
    throwRepositoryError('Failed to persist laboratory analysis', rpcError);
  }

  return getReportById(params.accessToken, params.userId, reportId as string);
}

export async function persistImagingAnalysis(params: {
  accessToken: string;
  userId: string;
  documentName: string;
  language: SupportedLanguage;
  extractedText: string;
  extractionConfidence: number;
  imaging: ImagingExtractionResult;
  doctorQuestions: string[];
  urgentNotice?: string | null;
  translations?: Record<string, TranslationResult>;
  userConfirmed?: boolean;
}): Promise<StoredReportBundle> {
  const supabase = getScopedClient(params.accessToken);
  const processingStatus: ProcessingStatus = params.imaging.needs_manual_review
    ? 'NEEDS_REVIEW'
    : 'COMPLETED';

  const minimalText = buildMinimalExtractedText({
    imaging: params.imaging,
    fallbackText: params.extractedText,
  });

  const { data: reportId, error: rpcError } = await supabase.rpc('save_medical_analysis', {
    p_report: {
      document_name: params.documentName,
      document_type: 'IMAGING_REPORT',
      category: params.imaging.imaging_type,
      selected_language: params.language,
      processing_status: processingStatus,
      extracted_text: minimalText,
      extraction_confidence: params.extractionConfidence,
      urgent_notice: params.urgentNotice ?? null,
      user_confirmed: Boolean(params.userConfirmed),
      user_consented: true,
      summary: params.imaging.simple_explanation,
      overall_note:
        'MediLens explains written radiologist reports only and cannot diagnose from raw imaging scans.',
      missing_information: [],
      translations: params.translations ?? {},
      requires_manual_review: params.imaging.needs_manual_review,
    },
    p_lab_results: [],
    p_imaging_report: {
      imaging_type: params.imaging.imaging_type,
      findings: params.imaging.findings,
      impression: params.imaging.impression,
      recommendations: params.imaging.recommendations,
      simple_explanation: params.imaging.simple_explanation,
      medical_terms: params.imaging.medical_terms,
      confidence: params.imaging.confidence,
      needs_manual_review: params.imaging.needs_manual_review,
      review_reason: params.imaging.review_reason ?? null,
    },
    p_medicine_analysis: null,
    p_doctor_questions: params.doctorQuestions,
  });

  if (rpcError || !reportId) {
    throwRepositoryError('Failed to persist imaging analysis', rpcError);
  }

  return getReportById(params.accessToken, params.userId, reportId as string);
}

export async function persistMedicineAnalysis(params: {
  accessToken: string;
  userId: string;
  documentName: string;
  documentType: 'PRESCRIPTION' | 'MEDICINE_PACKAGING';
  language: SupportedLanguage;
  extractedText: string;
  extractionConfidence: number;
  medicine: MedicineExtractionResult;
  medicines?: MedicineExtractionResult[];
  doctorQuestions: string[];
  urgentNotice?: string | null;
  translations?: Record<string, TranslationResult>;
  userConfirmed?: boolean;
}): Promise<StoredReportBundle> {
  const supabase = getScopedClient(params.accessToken);
  const allMedicines = params.medicines && params.medicines.length > 0 ? params.medicines : [params.medicine];
  const anyNeedsReview = allMedicines.some((m) => m.needs_manual_review);
  const processingStatus: ProcessingStatus = anyNeedsReview ? 'NEEDS_REVIEW' : 'COMPLETED';

  const minimalText = buildMinimalExtractedText({
    medicines: allMedicines,
    fallbackText: params.extractedText,
  });

  const medRows = allMedicines.map((m, position) => ({
    position,
    medicine_name: m.medicine_name,
    generic_name: m.generic_name,
    active_ingredient: m.active_ingredient,
    strength: m.strength,
    dosage_form: m.dosage_form,
    manufacturer: m.manufacturer,
    expiry_text: m.expiry_text ?? null,
    expiry_date: m.expiry_date,
    other_information: m.other_information ?? [],
    general_uses: m.general_uses,
    common_side_effects: m.common_side_effects,
    warnings: m.warnings,
    storage_info: m.storage_info,
    prescription_instructions: m.prescription_instructions,
    identification_confidence: m.identification_confidence,
    verification_status: m.verification_status,
    reference_source: m.reference_source ?? null,
    needs_manual_review: m.needs_manual_review,
    review_reason: m.review_reason ?? null,
  }));

  const { data: reportId, error: rpcError } = await supabase.rpc('save_medical_analysis', {
    p_report: {
      document_name: params.documentName,
      document_type: params.documentType,
      selected_language: params.language,
      processing_status: processingStatus,
      extracted_text: minimalText,
      extraction_confidence: params.extractionConfidence,
      urgent_notice: params.urgentNotice ?? null,
      user_confirmed: Boolean(params.userConfirmed),
      user_consented: true,
      summary:
        allMedicines[0]?.general_uses ||
        `Extracted information for ${allMedicines.map((m) => m.medicine_name).join(', ')}. Confirm details with a pharmacist.`,
      overall_note:
        'Never start, stop, or adjust dosage without consulting a licensed doctor or pharmacist.',
      missing_information: [],
      translations: params.translations ?? {},
      requires_manual_review: anyNeedsReview,
    },
    p_lab_results: [],
    p_imaging_report: null,
    p_medicine_analysis: medRows[0] ?? null,
    p_doctor_questions: params.doctorQuestions,
    p_medicine_analyses: medRows,
  });

  if (rpcError || !reportId) {
    throwRepositoryError('Failed to persist medicine analysis', rpcError);
  }

  return getReportById(params.accessToken, params.userId, reportId as string);
}

export async function listReports(
  accessToken: string,
  userId: string,
  filters: { search?: string; type?: string; limit?: number }
) {
  const supabase = getScopedClient(accessToken);
  let query = supabase
    .from('medical_reports')
    .select(
      'id, document_name, document_type, selected_language, processing_status, extraction_confidence, requires_manual_review, summary, created_at, updated_at'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(filters.limit ?? 50);

  if (filters.type && filters.type !== 'ALL') {
    if (filters.type === 'MEDICINE') {
      query = query.in('document_type', ['MEDICINE_PACKAGING', 'PRESCRIPTION']);
    } else {
      query = query.eq('document_type', filters.type);
    }
  }
  if (filters.search?.trim()) {
    const escaped = filters.search.trim().replace(/[\\%_]/g, '\\$&');
    query = query.ilike('document_name', `%${escaped}%`);
  }

  const temporary = listEphemeralReportsForUser(userId);

  const { data, error } = await query;
  if (error) {
    if (isSchemaMissingError(error)) {
      return {
        items: [],
        counts: { total: 0, lab: 0, imaging: 0, medicine: 0 },
        temporary,
        schema_missing: true,
        database_notice:
          'Saved Report History requires running database/ALL_MIGRATIONS.sql in your Supabase SQL Editor. Temporary reports from this session remain available below.',
      };
    }
    throwRepositoryError('Failed to list reports', error);
  }

  const items = data ?? [];
  const counts = {
    total: items.length,
    lab: items.filter((r) => r.document_type === 'LAB_REPORT').length,
    imaging: items.filter((r) => r.document_type === 'IMAGING_REPORT').length,
    medicine: items.filter(
      (r) => r.document_type === 'MEDICINE_PACKAGING' || r.document_type === 'PRESCRIPTION'
    ).length,
  };

  return { items, counts, temporary };
}

export async function getReportById(
  accessToken: string,
  userId: string,
  reportId: string
): Promise<StoredReportBundle> {
  if (reportId.startsWith('temp-')) {
    const temp = getEphemeralReport(reportId, userId);
    if (!temp) {
      throw new NotFoundError('Temporary report session expired or was not found.');
    }
    return temp;
  }

  const supabase = getScopedClient(accessToken);
  const { data: report, error } = await supabase
    .from('medical_reports')
    .select('*')
    .eq('id', reportId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throwRepositoryError('Failed to fetch report', error);
  }
  if (!report) {
    throw new NotFoundError('Medical report not found.');
  }

  const [labRes, imagingRes, medicineRes, questionsRes] = await Promise.all([
    supabase
      .from('lab_results')
      .select('*')
      .eq('report_id', reportId)
      .eq('user_id', userId)
      .order('position', { ascending: true }),
    supabase
      .from('imaging_reports')
      .select('*')
      .eq('report_id', reportId)
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('medicine_analyses')
      .select('*')
      .eq('report_id', reportId)
      .eq('user_id', userId)
      .order('position', { ascending: true }),
    supabase
      .from('doctor_questions')
      .select('id, question, created_at')
      .eq('report_id', reportId)
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
  ]);

  const medicines = medicineRes.data ?? [];

  return {
    report,
    lab_results: labRes.data ?? [],
    imaging_report: imagingRes.data ?? null,
    medicine_analysis: medicines[0] ?? null,
    medicine_analyses: medicines,
    doctor_questions: questionsRes.data ?? [],
  };
}

export async function saveReportTranslation(
  accessToken: string,
  userId: string,
  reportId: string,
  translation: TranslationResult
): Promise<void> {
  if (reportId.startsWith('temp-')) {
    const temp = getEphemeralReport(reportId, userId);
    if (!temp) throw new NotFoundError('Temporary report session expired.');
    temp.report.translations = {
      ...(temp.report.translations || {}),
      [translation.target_language]: translation,
    };
    temp.report.selected_language = translation.target_language;
    return;
  }

  const existing = await getReportById(accessToken, userId, reportId);
  const supabase = getScopedClient(accessToken);

  const nextTranslations = {
    ...(existing.report.translations || {}),
    [translation.target_language]: translation,
  };

  const { error } = await supabase
    .from('medical_reports')
    .update({
      selected_language: translation.target_language,
      translations: nextTranslations,
    })
    .eq('id', reportId)
    .eq('user_id', userId);

  if (error) {
    throwRepositoryError('Failed to store translation', error);
  }
}

export async function deleteReportById(
  accessToken: string,
  userId: string,
  reportId: string
): Promise<void> {
  if (reportId.startsWith('temp-')) {
    const deleted = deleteEphemeralReport(reportId, userId);
    if (!deleted) throw new NotFoundError('Temporary report not found.');
    return;
  }

  const supabase = getScopedClient(accessToken);
  const { data, error } = await supabase
    .from('medical_reports')
    .delete()
    .eq('id', reportId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error) {
    throwRepositoryError('Failed to delete report', error);
  }
  if (!data) {
    throw new NotFoundError('Medical report not found.');
  }
}

export async function getOrCreateConversation(
  accessToken: string,
  userId: string,
  reportId: string,
  conversationId?: string
) {
  if (reportId.startsWith('temp-')) {
    const temp = getEphemeralReport(reportId, userId);
    if (!temp) throw new NotFoundError('Temporary report session expired.');
    const messages = getEphemeralChat(reportId, userId) ?? [];
    return {
      conversation: {
        id: reportId,
        report_id: reportId,
        user_id: userId,
        title: `${temp.report.document_name} Follow-up`,
        created_at: temp.report.created_at,
      },
      messages,
    };
  }

  const bundle = await getReportById(accessToken, userId, reportId);
  const supabase = getScopedClient(accessToken);

  let conversation: { id: string; report_id: string; user_id: string; title: string; created_at: string } | null = null;

  if (conversationId) {
    const { data } = await supabase
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .eq('report_id', reportId)
      .eq('user_id', userId)
      .maybeSingle();
    conversation = data;
  } else {
    const { data } = await supabase
      .from('conversations')
      .select('*')
      .eq('report_id', reportId)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    conversation = data;
  }

  if (!conversation) {
    const { data: created, error } = await supabase
      .from('conversations')
      .insert({
        user_id: userId,
        report_id: reportId,
        title: `${bundle.report.document_name} Follow-up`,
      })
      .select('*')
      .single();

    if (error || !created) {
      throwRepositoryError('Failed to initialize conversation', error);
    }
    conversation = created;
  }

  if (!conversation) {
    throw new ValidationError('Unable to resolve conversation for report');
  }

  const { data: messages } = await supabase
    .from('chat_messages')
    .select('id, role, content, metadata, safety_message, based_on_report, created_at')
    .eq('conversation_id', conversation.id)
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  return {
    conversation,
    messages: messages ?? [],
  };
}

export async function appendChatMessage(params: {
  accessToken: string;
  userId: string;
  reportId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: StoredChatMessage['metadata'];
}) {
  if (params.reportId.startsWith('temp-')) {
    appendEphemeralChat(
      params.reportId,
      params.userId,
      params.role,
      params.content,
      params.metadata
    );
    return;
  }

  const supabase = getScopedClient(params.accessToken);
  const { error } = await supabase.from('chat_messages').insert({
    conversation_id: params.conversationId,
    user_id: params.userId,
    role: params.role,
    content: params.content,
    metadata: params.metadata ?? {},
    safety_message: params.metadata?.safety_message ?? null,
    based_on_report: params.metadata?.based_on_report ?? null,
  });

  if (error) {
    throwRepositoryError('Failed to save chat message', error);
  }
}

export async function replaceDoctorQuestions(
  accessToken: string,
  userId: string,
  reportId: string,
  questions: string[]
) {
  if (reportId.startsWith('temp-')) {
    const temp = getEphemeralReport(reportId, userId);
    if (!temp) throw new NotFoundError('Temporary report session expired.');
    temp.doctor_questions = questions.map((question) => ({
      id: crypto.randomUUID(),
      question,
      created_at: new Date().toISOString(),
    }));
    return temp.doctor_questions;
  }

  await getReportById(accessToken, userId, reportId);
  const supabase = getScopedClient(accessToken);

  await supabase
    .from('doctor_questions')
    .delete()
    .eq('report_id', reportId)
    .eq('user_id', userId);

  const rows = questions.map((question, position) => ({
    report_id: reportId,
    user_id: userId,
    position,
    question,
  }));

  const { data, error } = await supabase
    .from('doctor_questions')
    .insert(rows)
    .select('id, question, created_at');

  if (error) {
    throwRepositoryError('Failed to store doctor questions', error);
  }

  return data ?? [];
}
