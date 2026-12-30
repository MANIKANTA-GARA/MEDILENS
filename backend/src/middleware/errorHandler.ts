import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { log } from '../utils/logger.js';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (res.headersSent) return;

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        error: {
          code: 'FILE_TOO_LARGE',
          message: `Uploaded file exceeds the maximum limit of ${env.MAX_UPLOAD_SIZE_MB} MB.`,
          request_id: req.requestId,
        },
      });
      return;
    }
    res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message: 'Upload failed. Please verify the file and try again.',
        request_id: req.requestId,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: err.issues[0]?.message || 'Request validation failed.',
        request_id: req.requestId,
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        request_id: req.requestId,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  // Never log raw error messages on unexpected errors — they may quote uploaded text or user details.
  if (env.NODE_ENV !== 'test') {
    log.error('unexpected_error', {
      request_id: req.requestId,
      name: err instanceof Error ? err.name : typeof err,
      at: err instanceof Error ? err.stack?.split('\n').find((l) => l.includes(' at '))?.trim() : undefined,
    });
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred. Please try again later.',
      request_id: req.requestId,
    },
  });
}
