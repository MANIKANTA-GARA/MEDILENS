import { describe, expect, it } from 'vitest';
import {
  detectFileSignature,
  sanitizeFilename,
  validateUploadedFileBuffer,
} from '../src/services/document/fileSecurity.js';

describe('File security validation', () => {
  it('accepts valid PDF signature', () => {
    const pdfBuffer = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
    const result = validateUploadedFileBuffer({
      buffer: pdfBuffer,
      declaredMime: 'application/pdf',
      originalName: '../../report.pdf',
      maxBytes: 1024 * 1024,
    });
    expect(result.verifiedMime).toBe('application/pdf');
    expect(result.safeFilename).toBe('report.pdf');
  });

  it('rejects Windows executable masquerading as PDF', () => {
    const exeBuffer = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    expect(() =>
      validateUploadedFileBuffer({
        buffer: exeBuffer,
        declaredMime: 'application/pdf',
        originalName: 'malware.pdf',
        maxBytes: 1024 * 1024,
      })
    ).toThrow(/dangerous binary signature/i);
  });

  it('rejects SVG/HTML script disguised as image', () => {
    const svgBuffer = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const sig = detectFileSignature(svgBuffer);
    expect(sig.isDangerous).toBe(true);
  });

  it('rejects MIME/content mismatch', () => {
    const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(() =>
      validateUploadedFileBuffer({
        buffer: pngBuffer,
        declaredMime: 'application/pdf',
        originalName: 'fake.pdf',
        maxBytes: 1024 * 1024,
      })
    ).toThrow(/does not match/i);
  });

  it('sanitizes path traversal characters', () => {
    expect(sanitizeFilename('../../../etc/passwd')).toBe('passwd');
  });
});
