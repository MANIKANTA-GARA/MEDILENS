import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { log } from '../utils/logger.js';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

export const requestContext: RequestHandler = (req, res, next) => {
  const incoming = req.header('x-request-id');
  const id = incoming && /^[\w-]{1,64}$/.test(incoming) ? incoming : randomUUID();
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  const started = Date.now();
  res.on('finish', () => {
    log.info('http_request', {
      request_id: id,
      method: req.method,
      path: req.baseUrl + req.path,
      status: res.statusCode,
      ms: Date.now() - started,
    });
  });
  next();
};
