import type { NextFunction, Request, Response } from 'express';
import { TtsSynthesizeRequestSchema } from '../schemas/medical.schemas.js';
import {
  getTtsStatus,
  synthesizeSpeechWithElevenLabs,
} from '../services/tts/elevenLabsService.js';

export async function getVoiceTtsStatus(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const status = await getTtsStatus();
    res.status(200).json(status);
  } catch (err) {
    next(err);
  }
}

export async function synthesizeVoiceSpeech(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = TtsSynthesizeRequestSchema.parse(req.body);
    const result = await synthesizeSpeechWithElevenLabs({
      text: body.text,
      language: body.language,
      voiceId: body.voice_id,
      modelId: body.model_id,
    });

    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Length', String(result.audioBuffer.length));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-TTS-Provider', 'elevenlabs');
    res.setHeader('X-TTS-Model', result.modelId);
    res.setHeader('X-TTS-Voice', result.voiceId);
    res.setHeader('X-TTS-Cache', result.cacheHit ? 'HIT' : 'MISS');
    res.status(200).send(result.audioBuffer);
  } catch (err) {
    next(err);
  }
}
