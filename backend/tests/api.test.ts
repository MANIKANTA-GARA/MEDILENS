import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as geminiService from '../src/services/gemini/geminiService.js';

// Mock Supabase admin + Gemini AI service for isolated API & security verification
vi.mock('../src/config/supabase.js', () => ({
  getSupabaseAdmin: vi.fn(() => ({
    auth: {
      getUser: vi.fn(async (token: string) => {
        if (token === 'valid-user-1') {
          return {
            data: { user: { id: 'user-1', email: 'patient1@example.com', user_metadata: { full_name: 'Patient One' } } },
            error: null,
          };
        }
        if (token === 'valid-user-2') {
          return {
            data: { user: { id: 'user-2', email: 'patient2@example.com', user_metadata: { full_name: 'Patient Two' } } },
            error: null,
          };
        }
        return { data: { user: null }, error: { message: 'Invalid JWT' } };
      }),
    },
  })),
  createUserSupabaseClient: vi.fn(() => null),
  checkDatabaseHealth: vi.fn(async () => ({
    connected: false,
    configured: false,
    message: 'Test mock',
  })),
}));

vi.mock('../src/services/gemini/geminiService.js', () => ({
  classifyDocumentWithAI: vi.fn(async () => ({
    document_type: 'LAB_REPORT',
    confidence: 0.97,
    reason: 'Contains laboratory measurements and reference ranges.',
    needs_manual_review: false,
  })),
  extractLabReportWithAI: vi.fn(async () => ({
    report_type: 'LAB_REPORT',
    patient_details: { age: 42, sex: 'Female' },
    tests: [
      {
        test_name: 'Hemoglobin',
        value: 10.5,
        unit: 'g/dL',
        reference_range: '12.0 - 16.0 g/dL',
        lower_reference_value: 12,
        upper_reference_value: 16,
        status: 'LOW',
        confidence: 0.98,
        explanation: 'Measured value is below the printed reference range.',
      },
    ],
    requires_manual_review: false,
    missing_information: [],
  })),
  explainLabReportWithAI: vi.fn(async () => ({
    summary: 'Your hemoglobin value is 10.5 g/dL, below the printed 12.0 - 16.0 g/dL range.',
    results: [
      {
        test_name: 'Hemoglobin',
        value: '10.5 g/dL',
        status: 'LOW',
        simple_explanation: 'Hemoglobin carries oxygen in red blood cells.',
        important_note: 'Please discuss this result with your doctor.',
      },
    ],
    overall_note: 'This explanation is educational and is not a diagnosis.',
  })),
  analyzeImagingReportWithAI: vi.fn(async () => ({
    imaging_type: 'Chest X-Ray',
    findings: 'Lungs are clear. Mild degenerative changes noted.',
    impression: 'No acute cardiopulmonary abnormality.',
    recommendations: null,
    simple_explanation: 'The written report describes clear lungs and mild wear related spine changes.',
    medical_terms: [{ term: 'Degenerative changes', simple_meaning: 'Gradual joint wear over time.' }],
    confidence: 0.95,
    needs_manual_review: false,
    is_raw_image_without_report: false,
  })),
  analyzeMedicineWithAI: vi.fn(async () => ({
    medicine_name: 'SYNTHETIC-MOL 500',
    generic_name: 'Paracetamol',
    active_ingredient: 'Paracetamol IP',
    strength: '500 mg',
    dosage_form: 'Tablet',
    manufacturer: 'Synthetic Pharma Labs Ltd.',
    expiry_date: '2028-10-31',
    general_uses: 'Commonly used for mild pain and fever relief.',
    common_side_effects: ['Mild stomach upset in rare cases'],
    storage_info: 'Store below 25 C.',
    prescription_instructions: null,
    identification_confidence: 0.92,
    verification_status: 'UNVERIFIED',
    warnings: ['Confirm with a pharmacist before use.'],
    needs_manual_review: false,
  })),
  analyzeMultiMedicineWithAI: vi.fn(async ({ extractedText, docType }) => ({
    medicines: [
      {
        medicine_name: extractedText.includes('DEMOCET') ? 'DEMOCET 500' : 'SYNTHETIC-MOL 500',
        generic_name: 'Paracetamol',
        active_ingredient: 'Paracetamol IP',
        strength: '500 mg',
        dosage_form: 'Tablet',
        manufacturer: 'Synthetic Pharma Labs Ltd.',
        expiry_date: '2028-10-31',
        other_information: [],
        general_uses: 'Commonly used for mild pain and fever relief.',
        common_side_effects: ['Mild stomach upset in rare cases'],
        storage_info: 'Store below 25 C.',
        prescription_instructions:
          docType === 'PRESCRIPTION' ? '1 tablet twice daily after food for 3 days' : null,
        identification_confidence: 0.92,
        verification_status: 'UNVERIFIED',
        warnings: ['Confirm with a pharmacist before use.'],
        needs_manual_review: false,
      },
    ],
  })),
  enrichMedicinesWithReferenceAI: vi.fn(async ({ medicines }) => ({ medicines })),
  transcribeImageWithAI: vi.fn(async () => ({
    text: 'Sample transcribed text',
    confidence: 0.9,
    is_raw_medical_scan: false,
  })),
  translateExplanationWithAI: vi.fn(async ({ targetLanguage }) => ({
    source_language: 'en',
    target_language: targetLanguage,
    translated_summary: `[${targetLanguage}] Your hemoglobin value is 10.5 g/dL.`,
    translated_overall_note: 'Educational only.',
    translated_items: [
      { key: 'Hemoglobin', translated_text: `[${targetLanguage}] Hemoglobin carries oxygen.` },
    ],
    translated_doctor_questions: [`[${targetLanguage}] Should this test be repeated?`],
    translation_verified: true,
  })),
  answerFollowUpChatWithAI: vi.fn(async () => ({
    answer: 'Based on your report, Hemoglobin is 10.5 g/dL compared to the printed 12.0 - 16.0 g/dL range.',
    based_on_report: true,
    uncertainty: null,
    requires_professional_consultation: true,
    safety_message: 'Please discuss medical decisions with your healthcare professional.',
  })),
  generateDoctorQuestionsWithAI: vi.fn(async () => ({
    questions: [
      'What could explain my hemoglobin value of 10.5 g/dL?',
      'Should this test be repeated?',
    ],
  })),
}));

import { createApp } from '../src/app.js';
import { TEMP_UPLOAD_DIR } from '../src/middleware/upload.js';

const SAMPLES_DIR = path.resolve(process.cwd(), '..', 'sample-documents');

describe('MediLens Backend API routes, Auth, File Cleanup & Isolation', () => {
  const app = createApp();

  beforeEach(() => {
    if (fs.existsSync(TEMP_UPLOAD_DIR)) {
      for (const f of fs.readdirSync(TEMP_UPLOAD_DIR)) {
        fs.unlinkSync(path.join(TEMP_UPLOAD_DIR, f));
      }
    }
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('GET /api/health returns service readiness JSON without leaking secrets', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('medilens-api');
    expect(JSON.stringify(res.body)).not.toContain('SERVICE_ROLE');
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/reports');
    expect(res.status).toBe(401);
  });

  it('rejects upload without consent and deletes temporary upload file', async () => {
    const res = await request(app)
      .post('/api/reports/upload')
      .set('Authorization', 'Bearer valid-user-1')
      .attach('file', path.join(SAMPLES_DIR, 'sample-blood-report.pdf'))
      .field('ai_consent', 'false');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CONSENT_REQUIRED');
    const leftover = fs.existsSync(TEMP_UPLOAD_DIR) ? fs.readdirSync(TEMP_UPLOAD_DIR) : [];
    expect(leftover.length).toBe(0);
  });

  it('rejects unsupported .txt file upload and leaves zero temp files', async () => {
    const res = await request(app)
      .post('/api/reports/upload')
      .set('Authorization', 'Bearer valid-user-1')
      .attach('file', path.join(SAMPLES_DIR, 'sample-unsupported.txt'))
      .field('ai_consent', 'true');

    expect(res.status).toBe(400);
    const leftover = fs.existsSync(TEMP_UPLOAD_DIR) ? fs.readdirSync(TEMP_UPLOAD_DIR) : [];
    expect(leftover.length).toBe(0);
  });

  it('runs end-to-end upload -> lab analysis -> Telugu translation -> chat -> user isolation', async () => {
    const uploadRes = await request(app)
      .post('/api/reports/upload')
      .set('Authorization', 'Bearer valid-user-1')
      .attach('file', path.join(SAMPLES_DIR, 'sample-blood-report.pdf'))
      .field('ai_consent', 'true');

    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.extractedText).toContain('Hemoglobin');
    expect(fs.readdirSync(TEMP_UPLOAD_DIR).length).toBe(0);

    const labRes = await request(app)
      .post('/api/analysis/lab')
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        document_name: 'Sample Blood Report',
        extracted_text: uploadRes.body.extractedText,
        language: 'en',
        user_consented: false,
      });

    expect(labRes.status).toBe(200);
    const reportId = labRes.body.report.id as string;
    expect(reportId.startsWith('temp-')).toBe(true);
    expect(labRes.body.lab_results[0].status).toBe('LOW');

    // User 2 must receive 403 Forbidden trying to access User 1's report
    const crossUserRes = await request(app)
      .get(`/api/reports/${reportId}`)
      .set('Authorization', 'Bearer valid-user-2');
    expect(crossUserRes.status).toBe(403);

    // User 1 translates report to Telugu without re-uploading
    const teRes = await request(app)
      .post('/api/analysis/translate')
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        report_id: reportId,
        source_language: 'en',
        target_language: 'te',
        original_explanation: labRes.body.report.summary,
        items: [{ key: 'Hemoglobin', text: labRes.body.lab_results[0].explanation }],
        doctor_questions: labRes.body.doctor_questions.map((q: { question: string }) => q.question),
      });
    expect(teRes.status).toBe(200);
    expect(teRes.body.target_language).toBe('te');

    // User 1 sends follow-up chat question
    const chatRes = await request(app)
      .post('/api/chat')
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        report_id: reportId,
        question: 'Why is my hemoglobin marked low?',
        language: 'en',
      });
    expect(chatRes.status).toBe(200);
    expect(chatRes.body.based_on_report).toBe(true);
    expect(chatRes.body.answer).toContain('10.5');
  });

  it('analyzes written imaging report and medicine strip cleanly in temporary mode', async () => {
    const imgRes = await request(app)
      .post('/api/analysis/imaging')
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        document_name: 'Chest X-Ray Report',
        extracted_text: 'FINDINGS: Lungs are clear. Mild degenerative changes noted.',
        language: 'en',
        user_consented: false,
      });
    expect(imgRes.status).toBe(200);
    expect(imgRes.body.imaging_report.imaging_type).toBe('Chest X-Ray');

    const medRes = await request(app)
      .post('/api/analysis/medicine')
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        document_name: 'Medicine Strip',
        extracted_text: 'SYNTHETIC-MOL 500 Paracetamol IP 500 mg',
        language: 'en',
        user_consented: false,
        document_type: 'MEDICINE_PACKAGING',
      });
    expect(medRes.status).toBe(200);
    expect(medRes.body.medicine_analysis.medicine_name).toBe('SYNTHETIC-MOL 500');
    expect(medRes.body.medicine_analyses).toHaveLength(1);

    // Verifies verbatim prescription directions and urgent notice detection
    const rxRes = await request(app)
      .post('/api/analysis/medicine')
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        document_name: 'Prescription',
        extracted_text: 'Rx DEMOCET 500 Paracetamol IP 500 mg\n1 tablet twice daily after food for 3 days',
        language: 'en',
        user_consented: false,
        document_type: 'PRESCRIPTION',
      });
    expect(rxRes.status).toBe(200);
    expect(rxRes.body.medicine_analysis.prescription_instructions).toBe(
      '1 tablet twice daily after food for 3 days'
    );
  });

  it('falls back to English per segment if translation alters a number, and supports confirmation & openFDA matching', async () => {
    // Stub global fetch for openFDA drug label lookup
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              openfda: { generic_name: ['ACETAMINOPHEN'] },
              indications_and_usage: [
                'Temporarily relieves minor aches and pains due to headache, muscular aches, and fever reduction.',
              ],
            },
          ],
        }),
      }))
    );

    const medRefRes = await request(app)
      .post('/api/analysis/medicine')
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        document_name: 'Paracetamol Strip',
        extracted_text: 'SYNTHETIC-MOL 500 Paracetamol IP 500 mg',
        language: 'en',
        user_consented: false,
        document_type: 'MEDICINE_PACKAGING',
      });
    expect(medRefRes.status).toBe(200);
    expect(medRefRes.body.medicine_analysis.verification_status).toBe('REFERENCE_MATCHED');
    expect(medRefRes.body.medicine_analysis.reference_source).toContain('openFDA');

    // Lab report with critical wording and manual confirmation
    const labRes = await request(app)
      .post('/api/analysis/lab')
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        document_name: 'Critical Blood Report',
        extracted_text: 'CRITICAL VALUE - Hemoglobin 10.5 g/dL 12.0 - 16.0 g/dL',
        language: 'en',
        user_consented: false,
      });
    expect(labRes.status).toBe(200);
    const reportId = labRes.body.report.id as string;
    expect(labRes.body.report.urgent_notice).toContain('CRITICAL VALUE');

    // Confirm temporary lab row edit recomputes status deterministically
    const confirmRes = await request(app)
      .put(`/api/reports/${reportId}/confirm`)
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        lab_results: [
          {
            index: 0,
            test_name: 'Hemoglobin',
            value_text: '13.5',
            unit: 'g/dL',
            reference_range: '12.0 - 16.0 g/dL',
          },
        ],
      });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.lab_results[0].status).toBe('NORMAL');
    expect(confirmRes.body.report.user_confirmed).toBe(true);

    // Category update route works on temporary report
    const catRes = await request(app)
      .put(`/api/reports/${reportId}/category`)
      .set('Authorization', 'Bearer valid-user-1')
      .send({ category: 'LAB_REPORT' });
    expect(catRes.status).toBe(200);

    // Translation altering a number (10.5 -> 99.9) must fall back to English safely
    vi.mocked(geminiService.translateExplanationWithAI).mockResolvedValueOnce({
      source_language: 'en',
      target_language: 'hi',
      translated_summary: '[hi] आपका हीमोग्लोबिन मान 99.9 g/dL है।',
      translated_overall_note: 'Educational only.',
      translated_items: [{ key: 'Hemoglobin', translated_text: '[hi] ऑक्सीजन।' }],
      translated_doctor_questions: [],
      translation_verified: true,
    });
    vi.mocked(geminiService.translateExplanationWithAI).mockResolvedValueOnce({
      source_language: 'en',
      target_language: 'hi',
      translated_summary: '[hi] आपका हीमोग्लोबिन मान 99.9 g/dL है।',
      translated_overall_note: 'Educational only.',
      translated_items: [{ key: 'Hemoglobin', translated_text: '[hi] ऑक्सीजन।' }],
      translated_doctor_questions: [],
      translation_verified: true,
    });

    const badTr = await request(app)
      .post('/api/analysis/translate')
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        report_id: reportId,
        source_language: 'en',
        target_language: 'hi',
        original_explanation: 'Your hemoglobin value is 10.5 g/dL.',
        items: [{ key: 'Hemoglobin', text: 'Hemoglobin carries oxygen.' }],
        doctor_questions: [],
      });
    expect(badTr.status).toBe(200);
    expect(badTr.body.translation_verified).toBe(false);
    expect(badTr.body.untranslated_keys).toContain('summary');
    expect(badTr.body.translated_summary).toBe('Your hemoglobin value is 10.5 g/dL.');
  });

  it('falls back safely to temporary mode when user_consented is true but Supabase persistence is unavailable', async () => {
    const res = await request(app)
      .post('/api/analysis/lab')
      .set('Authorization', 'Bearer valid-user-1')
      .send({
        document_name: 'Fallback Check Report',
        extracted_text: 'Hemoglobin 10.5 g/dL 12.0 - 16.0 g/dL',
        language: 'en',
        user_consented: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.report.id).toMatch(/^temp-/);
    expect(res.body.report.is_ephemeral).toBe(true);
    expect(res.body.lab_results.length).toBeGreaterThan(0);
  });
});
