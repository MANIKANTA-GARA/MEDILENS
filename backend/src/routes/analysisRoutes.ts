import { Router } from 'express';
import {
  analyzeImagingReport,
  analyzeLabReport,
  analyzeMedicine,
  translateReportAnalysis,
} from '../controllers/analysisController.js';
import { requireAuth } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimiter.js';

export const analysisRouter = Router();

analysisRouter.use(requireAuth);
analysisRouter.use(aiRateLimiter);

analysisRouter.post('/lab', analyzeLabReport);
analysisRouter.post('/imaging', analyzeImagingReport);
analysisRouter.post('/medicine', analyzeMedicine);
analysisRouter.post('/translate', translateReportAnalysis);
