import { Router } from 'express';
import { getVoiceTtsStatus, synthesizeVoiceSpeech } from '../controllers/ttsController.js';
import { requireAuth } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimiter.js';

export const ttsRouter = Router();

ttsRouter.use(requireAuth);

ttsRouter.get('/status', getVoiceTtsStatus);
ttsRouter.post('/speak', aiRateLimiter, synthesizeVoiceSpeech);
