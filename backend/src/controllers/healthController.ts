import type { Request, Response } from 'express';
import { env, getIntegrationStatus } from '../config/env.js';
import { checkDatabaseHealth } from '../config/supabase.js';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  const integrations = getIntegrationStatus();
  const db = await checkDatabaseHealth();

  res.status(200).json({
    status: 'ok',
    service: 'medilens-api',
    timestamp: new Date().toISOString(),
    environment: env.NODE_ENV,
    retentionMode: env.REPORT_RETENTION_MODE,
    database: {
      connected: db.connected,
      configured: db.configured,
      message: db.message,
    },
    readiness: {
      api: true,
      database: db.connected,
      gemini: integrations.geminiConfigured,
      tts: integrations.ttsConfigured,
      ttsProvider: integrations.ttsProvider,
      ocr: integrations.ocrConfigured,
      ocrProvider: integrations.ocrProvider,
      medicineReference: integrations.medicineReference,
      missingConfigurationCount: integrations.missingVariables.length,
    },
  });
}
