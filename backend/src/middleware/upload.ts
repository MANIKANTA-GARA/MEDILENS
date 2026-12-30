import os from 'node:os';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { ALLOWED_MIME_TYPES } from '../services/document/fileSecurity.js';
import { BadRequestError } from '../utils/errors.js';

// Retained as a path reference for security assertions verifying zero temporary disk artifacts.
export const TEMP_UPLOAD_DIR = path.join(os.tmpdir(), 'medilens-uploads');

/**
 * Memory-only Multer storage: uploaded medical files are never written to disk,
 * avoiding disk residue, path traversal, and temp cleanup race conditions.
 */
export const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
    files: 1,
    fields: 10,
    fieldSize: 4096,
  },
  fileFilter: (_req, file, cb) => {
    const mime = file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype.toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      cb(
        new BadRequestError(
          'Unsupported file type. Allowed formats: PDF, JPG, JPEG, PNG, and WebP.',
          'UNSUPPORTED_MIME_TYPE'
        )
      );
      return;
    }
    cb(null, true);
  },
});

export function clearMemoryUpload(file?: Express.Multer.File): void {
  if (file?.buffer) {
    file.buffer.fill(0);
  }
}
