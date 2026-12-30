import path from 'node:path';
import { BadRequestError } from '../../utils/errors.js';

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp']);

const DANGEROUS_MAGIC_PREFIXES: Array<{ label: string; bytes: number[] }> = [
  { label: 'Windows Executable (MZ)', bytes: [0x4d, 0x5a] },
  { label: 'ELF Binary', bytes: [0x7f, 0x45, 0x4c, 0x46] },
  { label: 'Shell Script (#!)', bytes: [0x23, 0x21] },
  { label: 'ZIP / Archive', bytes: [0x50, 0x4b, 0x03, 0x04] },
];

export function sanitizeFilename(originalName: string): string {
  const utf8 = Buffer.from(originalName || 'document', 'latin1').toString('utf8');
  const decoded = utf8.includes('\ufffd') ? originalName || 'document' : utf8;
  const base = path.basename(decoded);
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/[^a-zA-Z0-9._\-\s]/g, '_').trim();
  return cleaned.slice(0, 120) || 'medical-document';
}

export function detectFileSignature(buffer: Buffer): {
  detectedMime: string | null;
  isDangerous: boolean;
  reason?: string;
} {
  if (buffer.length < 4) {
    return { detectedMime: null, isDangerous: false, reason: 'File is empty or truncated' };
  }

  for (const sig of DANGEROUS_MAGIC_PREFIXES) {
    const matches = sig.bytes.every((byte, idx) => buffer[idx] === byte);
    if (matches) {
      return {
        detectedMime: null,
        isDangerous: true,
        reason: `Rejected potentially dangerous binary signature: ${sig.label}`,
      };
    }
  }

  const headUtf8 = buffer.subarray(0, 256).toString('utf8').trimStart().toLowerCase();
  if (headUtf8.startsWith('<svg') || headUtf8.startsWith('<html') || headUtf8.startsWith('<script')) {
    return {
      detectedMime: null,
      isDangerous: true,
      reason: 'Active HTML/SVG/Script content is not permitted',
    };
  }

  // PDF: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return { detectedMime: 'application/pdf', isDangerous: false };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { detectedMime: 'image/jpeg', isDangerous: false };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { detectedMime: 'image/png', isDangerous: false };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { detectedMime: 'image/webp', isDangerous: false };
  }

  return { detectedMime: null, isDangerous: false };
}

export function validateUploadedFileBuffer(params: {
  buffer: Buffer;
  declaredMime: string;
  originalName: string;
  maxBytes: number;
}): { safeFilename: string; verifiedMime: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp' } {
  const { buffer, declaredMime, originalName, maxBytes } = params;

  if (!buffer || buffer.length === 0) {
    throw new BadRequestError('Uploaded file is empty.', 'EMPTY_FILE');
  }

  if (buffer.length > maxBytes) {
    throw new BadRequestError(
      `File size exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB limit.`,
      'FILE_TOO_LARGE'
    );
  }

  const normalizedMime = declaredMime === 'image/jpg' ? 'image/jpeg' : declaredMime.toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw new BadRequestError(
      'Unsupported file format. Please upload a PDF, JPG, PNG, or WebP document.',
      'UNSUPPORTED_MIME_TYPE'
    );
  }

  const ext = path.extname(originalName).toLowerCase();
  if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
    throw new BadRequestError(
      'Unsupported file extension. Only PDF, JPG, PNG, and WebP files are allowed.',
      'UNSUPPORTED_EXTENSION'
    );
  }

  const extExpectedMime: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
  };

  const sig = detectFileSignature(buffer);
  if (sig.isDangerous) {
    throw new BadRequestError(
      sig.reason || 'File rejected for security reasons.',
      'DANGEROUS_FILE_SIGNATURE'
    );
  }

  if (!sig.detectedMime) {
    throw new BadRequestError(
      'File contents do not match a valid PDF, JPEG, PNG, or WebP medical document.',
      'INVALID_FILE_SIGNATURE'
    );
  }

  if (sig.detectedMime !== normalizedMime || (ext && extExpectedMime[ext] !== sig.detectedMime)) {
    throw new BadRequestError(
      'File extension or MIME type does not match the actual file content.',
      'MIME_SIGNATURE_MISMATCH'
    );
  }

  return {
    safeFilename: sanitizeFilename(originalName),
    verifiedMime: sig.detectedMime as 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp',
  };
}
