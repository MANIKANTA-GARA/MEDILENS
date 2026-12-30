import { supabase } from './supabaseClient';
import type {
  AuthProviderStatus,
  ChatHistoryResponse,
  ClassificationResult,
  ReportBundle,
  ReportsListResponse,
  TranslationResult,
  TtsStatusResponse,
  UploadedDocumentResponse,
  UserPreferences,
  UserProfile,
} from '../types/api';
import type { DocumentType, SupportedLanguage } from '../schemas/medical.schemas';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
  (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function getAccessToken(): Promise<string> {
  if (!supabase) {
    throw new ApiError(
      'Supabase client is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env.',
      503,
      'SUPABASE_NOT_CONFIGURED'
    );
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new ApiError('Your session expired. Please sign in again.', 401, 'UNAUTHORIZED');
  }
  return token;
}

async function apiRequest<T>(path: string, options: RequestInit = {}, authenticated = true): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (authenticated) {
    const token = await getAccessToken();
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = {};
  }

  if (!response.ok) {
    if (response.status === 401 && authenticated) {
      await supabase?.auth.signOut({ scope: 'local' });
    }
    const errObj = (json.error as Record<string, unknown> | undefined) || {};
    throw new ApiError(
      typeof errObj.message === 'string'
        ? errObj.message
        : `Request failed with status ${response.status}`,
      response.status,
      typeof errObj.code === 'string' ? errObj.code : 'API_ERROR',
      errObj.details
    );
  }

  return json as T;
}

export async function uploadMedicalDocument(params: {
  file: File;
  aiConsent: boolean;
  hintCategory?: string;
  onProgress?: (percent: number) => void;
}): Promise<UploadedDocumentResponse> {
  const token = await getAccessToken();
  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('ai_consent', String(params.aiConsent));
  if (params.hintCategory && params.hintCategory !== 'AUTO') {
    formData.append('hint_category', params.hintCategory);
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}/reports/upload`);
    xhr.timeout = 95_000;
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && params.onProgress) {
        const pct = Math.min(95, Math.round((event.loaded / event.total) * 100));
        params.onProgress(pct);
      }
    };

    xhr.upload.onload = () => {
      params.onProgress?.(100);
    };

    xhr.onload = () => {
      params.onProgress?.(100);
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as UploadedDocumentResponse);
        } else {
          reject(
            new ApiError(
              parsed?.error?.message || `Upload failed (${xhr.status})`,
              xhr.status,
              parsed?.error?.code || 'UPLOAD_ERROR'
            )
          );
        }
      } catch {
        if (xhr.status === 413) {
          reject(
            new ApiError(
              'File exceeds the 4.5 MB upload limit. Please use a smaller image or compressed PDF.',
              413,
              'FILE_TOO_LARGE'
            )
          );
          return;
        }
        reject(new ApiError('Unexpected server response during upload', xhr.status));
      }
    };

    xhr.ontimeout = () => {
      reject(
        new ApiError(
          'Document extraction took too long and timed out. Please try a clearer or smaller file.',
          504,
          'UPLOAD_TIMEOUT'
        )
      );
    };

    xhr.onerror = () => {
      reject(new ApiError('Network connection failed while uploading file.', 0, 'NETWORK_ERROR'));
    };

    xhr.send(formData);
  });
}

export const api = {
  getHealth: () =>
    apiRequest<{
      status: string;
      retentionMode?: string;
      database?: { connected: boolean; configured: boolean; message: string };
      readiness: {
        api: boolean;
        database: boolean;
        gemini: boolean;
        ocr: boolean;
        ocrProvider: string;
        medicineReference: string;
        missingConfigurationCount: number;
      };
    }>('/health', { method: 'GET' }, false),

  getAuthProviders: () => apiRequest<AuthProviderStatus>('/auth/providers', { method: 'GET' }, false),

  sendPhoneOtp: (payload: { phone: string; mode: 'login' | 'register'; full_name?: string }) =>
    apiRequest<{ sent: boolean; cooldownSeconds: number; message: string }>(
      '/auth/otp/send',
      { method: 'POST', body: JSON.stringify(payload) },
      false
    ),

  verifyPhoneOtp: (payload: { phone: string; token: string }) =>
    apiRequest<{
      session: { access_token: string; refresh_token: string; expires_in: number; token_type: string };
    }>('/auth/otp/verify', { method: 'POST', body: JSON.stringify(payload) }, false),

  getProfile: () => apiRequest<{ profile: UserProfile }>('/profile'),
  updateProfile: (payload: { full_name: string; preferred_language?: SupportedLanguage }) =>
    apiRequest<{ profile: UserProfile }>('/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteAccount: () => apiRequest<{ deleted: boolean; message: string }>('/profile', { method: 'DELETE' }),

  getPreferences: () => apiRequest<{ preferences: UserPreferences }>('/profile/preferences'),
  updatePreferences: (payload: Partial<UserPreferences>) =>
    apiRequest<{ preferences: UserPreferences }>('/profile/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  classifyDocument: (payload: {
    extracted_text: string;
    hint_category?: DocumentType;
    media_token?: string;
  }) =>
    apiRequest<ClassificationResult>('/reports/classify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  analyzeLab: (payload: {
    document_name: string;
    extracted_text: string;
    language: SupportedLanguage;
    user_consented: boolean;
    media_token?: string;
  }) =>
    apiRequest<ReportBundle>('/analysis/lab', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  analyzeImaging: (payload: {
    document_name: string;
    extracted_text: string;
    language: SupportedLanguage;
    user_consented: boolean;
    media_token?: string;
    is_raw_image?: boolean;
  }) =>
    apiRequest<ReportBundle>('/analysis/imaging', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  analyzeMedicine: (payload: {
    document_name: string;
    extracted_text: string;
    language: SupportedLanguage;
    user_consented: boolean;
    document_type: 'PRESCRIPTION' | 'MEDICINE_PACKAGING';
    media_token?: string;
  }) =>
    apiRequest<ReportBundle>('/analysis/medicine', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  translateReport: (payload: {
    report_id?: string;
    source_language: SupportedLanguage;
    target_language: SupportedLanguage;
    original_explanation: string;
    items?: Array<{ key: string; text: string; important_note?: string }>;
    doctor_questions?: string[];
  }) =>
    apiRequest<TranslationResult>('/analysis/translate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listReports: (params?: { search?: string; type?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.type && params.type !== 'ALL') qs.set('type', params.type);
    if (params?.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return apiRequest<ReportsListResponse>(`/reports${query ? `?${query}` : ''}`);
  },

  getReport: (id: string) => apiRequest<ReportBundle>(`/reports/${encodeURIComponent(id)}`),

  updateCategory: (id: string, category: DocumentType) =>
    apiRequest<ReportBundle>(`/reports/${encodeURIComponent(id)}/category`, {
      method: 'PUT',
      body: JSON.stringify({ category }),
    }),

  confirmReport: (id: string, payload: Record<string, unknown>) =>
    apiRequest<ReportBundle>(`/reports/${encodeURIComponent(id)}/confirm`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  saveTempReport: (id: string) =>
    apiRequest<ReportBundle>(`/reports/${encodeURIComponent(id)}/save`, {
      method: 'POST',
      body: JSON.stringify({ user_consented: true }),
    }),

  deleteReport: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getChatHistory: (reportId: string) =>
    apiRequest<ChatHistoryResponse>(`/chat/${encodeURIComponent(reportId)}`),

  sendChatMessage: (payload: {
    report_id: string;
    conversation_id?: string;
    question: string;
    language: SupportedLanguage;
  }) =>
    apiRequest<{
      conversation_id: string;
      answer: string;
      based_on_report: boolean;
      uncertainty: string | null;
      requires_professional_consultation: boolean;
      safety_message: string;
    }>('/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateDoctorQuestions: (payload: { report_id: string; language: SupportedLanguage }) =>
    apiRequest<{ report_id: string; questions: string[] }>('/doctor-questions/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getTtsStatus: () => apiRequest<TtsStatusResponse>('/tts/status'),

  synthesizeSpeech: async (payload: {
    text: string;
    language: SupportedLanguage;
    voice_id?: string;
    model_id?: string;
    signal?: AbortSignal;
  }): Promise<{
    blob: Blob;
    provider: string;
    model: string | null;
    voice: string | null;
    cacheHit: boolean;
  }> => {
    const token = await getAccessToken();
    const response = await fetch(`${API_BASE_URL}/tts/speak`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: payload.text,
        language: payload.language,
        ...(payload.voice_id ? { voice_id: payload.voice_id } : {}),
        ...(payload.model_id ? { model_id: payload.model_id } : {}),
      }),
      signal: payload.signal,
    });

    if (!response.ok) {
      if (response.status === 401) {
        await supabase?.auth.signOut({ scope: 'local' });
      }
      const errText = await response.text().catch(() => '');
      let errJson: Record<string, unknown> = {};
      try {
        errJson = errText ? (JSON.parse(errText) as Record<string, unknown>) : {};
      } catch {
        errJson = {};
      }
      const errObj = (errJson.error as Record<string, unknown> | undefined) || {};
      throw new ApiError(
        typeof errObj.message === 'string'
          ? errObj.message
          : `Voice generation failed (${response.status}).`,
        response.status,
        typeof errObj.code === 'string' ? errObj.code : 'TTS_ERROR',
        errObj.details
      );
    }

    return {
      blob: await response.blob(),
      provider: response.headers.get('X-TTS-Provider') || 'elevenlabs',
      model: response.headers.get('X-TTS-Model'),
      voice: response.headers.get('X-TTS-Voice'),
      cacheHit: response.headers.get('X-TTS-Cache') === 'HIT',
    };
  },
};
