import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env, getAllowedOrigins, validateStartupEnvironment } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { aiRateLimiter, generalRateLimiter } from './middleware/rateLimiter.js';
import { requestContext } from './middleware/request.js';
import { analysisRouter } from './routes/analysisRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { chatRouter } from './routes/chatRoutes.js';
import { doctorQuestionsRouter } from './routes/doctorQuestionsRoutes.js';
import { healthRouter } from './routes/healthRoutes.js';
import { profileRouter } from './routes/profileRoutes.js';
import { reportsRouter } from './routes/reportsRoutes.js';
import { ttsRouter } from './routes/ttsRoutes.js';

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedOrigins();
  const trustProxyHops = process.env.VERCEL
    ? Math.max(1, env.TRUST_PROXY_HOPS)
    : env.TRUST_PROXY_HOPS;

  app.set('trust proxy', trustProxyHops);
  app.disable('x-powered-by');
  app.use(requestContext);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not permitted by CORS policy'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['X-Request-Id', 'X-TTS-Provider', 'X-TTS-Model', 'X-TTS-Voice', 'X-TTS-Cache'],
    })
  );

  app.use(generalRateLimiter);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/analysis', analysisRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/doctor-questions', doctorQuestionsRouter);
  app.use('/api/tts', ttsRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Requested API endpoint does not exist.',
      },
    });
  });

  app.use(errorHandler);

  return app;
}

const vercelApp: express.Express | undefined = process.env.VERCEL
  ? (() => {
      validateStartupEnvironment();
      return createApp();
    })()
  : undefined;

export { aiRateLimiter };
export default vercelApp;
