import { Router } from 'express';
import {
  getAuthProviders,
  sendPhoneOtp,
  verifyPhoneOtp,
} from '../controllers/authController.js';
import { otpSendLimiter, otpVerifyLimiter } from '../middleware/rateLimiter.js';

export const authRouter = Router();

authRouter.get('/providers', getAuthProviders);
authRouter.post('/otp/send', otpSendLimiter, sendPhoneOtp);
authRouter.post('/otp/verify', otpVerifyLimiter, verifyPhoneOtp);
