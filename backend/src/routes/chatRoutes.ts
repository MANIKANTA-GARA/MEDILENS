import { Router } from 'express';
import { getChatHistory, postFollowUpChat } from '../controllers/chatController.js';
import { requireAuth } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimiter.js';

export const chatRouter = Router();

chatRouter.use(requireAuth);

chatRouter.get('/:reportId', getChatHistory);
chatRouter.post('/', aiRateLimiter, postFollowUpChat);
