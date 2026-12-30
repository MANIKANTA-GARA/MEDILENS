import express from 'express';
import { env, validateStartupEnvironment } from './config/env.js';
import { createApp } from './app.js';
import { closeOcrResources } from './services/ocr/ocrService.js';

validateStartupEnvironment();

const app: express.Express = createApp();

if (!process.env.VERCEL) {
  const server = app.listen(env.PORT, () => {
    console.info(`[MediLens API] Running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = async (signal: string) => {
    console.info(`[MediLens API] Received ${signal}, shutting down gracefully...`);
    await closeOcrResources().catch(() => undefined);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

export default app;
