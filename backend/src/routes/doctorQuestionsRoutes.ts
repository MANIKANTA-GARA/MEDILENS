import { Router } from 'express';
import { generateDoctorQuestions } from '../controllers/chatController.js';
import { requireAuth } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimiter.js';

export const doctorQuestionsRouter = Router();

doctorQuestionsRouter.use(requireAuth);
doctorQuestionsRouter.use(aiRateLimiter);

doctorQuestionsRouter.post('/generate', generateDoctorQuestions);
