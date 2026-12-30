import { Router } from 'express';
import {
  classifyReport,
  confirmReportDetails,
  getReportDetail,
  getReportsList,
  removeReport,
  saveTempReportToHistory,
  updateReportCategory,
  uploadReport,
} from '../controllers/reportsController.js';
import { requireAuth } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimiter.js';
import { uploadMiddleware } from '../middleware/upload.js';

export const reportsRouter = Router();

reportsRouter.use(requireAuth);

reportsRouter.post('/upload', aiRateLimiter, uploadMiddleware.single('file'), uploadReport);
reportsRouter.post('/classify', aiRateLimiter, classifyReport);
reportsRouter.get('/', getReportsList);
reportsRouter.get('/:id', getReportDetail);
reportsRouter.put('/:id/category', updateReportCategory);
reportsRouter.put('/:id/confirm', confirmReportDetails);
reportsRouter.put('/:id/extraction', confirmReportDetails);
reportsRouter.post('/:id/save', saveTempReportToHistory);
reportsRouter.delete('/:id', removeReport);
