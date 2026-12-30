import { Router } from 'express';
import {
  deleteAccount,
  getPreferences,
  getProfile,
  putPreferences,
  putProfile,
} from '../controllers/profileController.js';
import { requireAuth } from '../middleware/auth.js';

export const profileRouter = Router();

profileRouter.use(requireAuth);

profileRouter.get('/', getProfile);
profileRouter.put('/', putProfile);
profileRouter.delete('/', deleteAccount);
profileRouter.get('/preferences', getPreferences);
profileRouter.put('/preferences', putPreferences);
