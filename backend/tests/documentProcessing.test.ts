import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractTextFromPdfBuffer } from '../src/services/document/pdfExtractor.js';
import { extractTextFromImageBuffer } from '../src/services/ocr/ocrService.js';
import { validateUploadedFileBuffer } from '../src/services/document/fileSecurity.js';

const SAMPLES_DIR = path.resolve(process.cwd(), '..', 'sample-documents');

describe('Synthetic document processing pipeline', () => {
  it('extracts text cleanly from sample blood report PDF', async () => {
    const buffer = fs.readFileSync(path.join(SAMPLES_DIR, 'sample-blood-report.pdf'));
    const sig = validateUploadedFileBuffer({
      buffer,
      declaredMime: 'application/pdf',
      originalName: 'sample-blood-report.pdf',
      maxBytes: 10 * 1024 * 1024,
    });
    expect(sig.verifiedMime).toBe('application/pdf');

    const pdf = await extractTextFromPdfBuffer(buffer);
    expect(pdf.isScannedPdf).toBe(false);
    expect(pdf.text).toContain('Hemoglobin');
    expect(pdf.text).toContain('10.5');
    expect(pdf.text).toContain('12.0 - 16.0 g/dL');
  });

  it('extracts text from missing reference ranges PDF without fabricating ranges', async () => {
    const buffer = fs.readFileSync(path.join(SAMPLES_DIR, 'sample-missing-ranges.pdf'));
    const pdf = await extractTextFromPdfBuffer(buffer);
    expect(pdf.text).toContain('Vitamin D');
    expect(pdf.text).toContain('18.4');
    expect(pdf.text).toContain('omitted');
  });

  it('rejects unsupported plain text document', () => {
    const buffer = fs.readFileSync(path.join(SAMPLES_DIR, 'sample-unsupported.txt'));
    expect(() =>
      validateUploadedFileBuffer({
        buffer,
        declaredMime: 'text/plain',
        originalName: 'sample-unsupported.txt',
        maxBytes: 10 * 1024 * 1024,
      })
    ).toThrow(/Unsupported file format/i);
  });

  it('flags low quality blurred image appropriately during OCR', async () => {
    const buffer = fs.readFileSync(path.join(SAMPLES_DIR, 'sample-poor-quality.png'));
    const ocr = await extractTextFromImageBuffer(buffer);
    expect(ocr.lowQualityWarning).toBeTruthy();
    expect(ocr.confidence).toBeLessThan(0.65);
  }, 30000);

  it('runs real OCR on sample laboratory image, written X-ray report, and medicine strip', async () => {
    const labOcr = await extractTextFromImageBuffer(
      fs.readFileSync(path.join(SAMPLES_DIR, 'sample-lab-report.png'))
    );
    expect(labOcr.text.toLowerCase()).toContain('cholesterol');

    const xrayOcr = await extractTextFromImageBuffer(
      fs.readFileSync(path.join(SAMPLES_DIR, 'sample-xray-report.png'))
    );
    expect(xrayOcr.text.toLowerCase()).toContain('findings');

    const medOcr = await extractTextFromImageBuffer(
      fs.readFileSync(path.join(SAMPLES_DIR, 'sample-medicine-strip.png'))
    );
    expect(medOcr.text.toLowerCase()).toContain('paracetamol');
  }, 45000);

  it('supports multimodal Gemini OCR transcription cleanly on medical document images', async () => {
    const buffer = fs.readFileSync(path.join(SAMPLES_DIR, 'sample-lab-report.png'));
    const ocr = await extractTextFromImageBuffer(buffer, {
      geminiTranscriber: async (media) => {
        expect(media.mimeType).toBe('image/png');
        expect(media.base64Data.length).toBeGreaterThan(100);
        return {
          text: 'Hemoglobin 10.5 g/dL (Ref: 12.0 - 16.0 g/dL)',
          confidence: 0.96,
          is_raw_medical_scan: false,
        };
      },
    });
    expect(ocr.text.length).toBeGreaterThan(10);
    expect(ocr.confidence).toBeGreaterThan(0.5);
  }, 30000);
});
