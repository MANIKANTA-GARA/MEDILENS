import type { NextFunction, Request, Response } from 'express';
import { getSupabaseAdmin } from '../config/supabase.js';
import { ServiceUnavailableError, UnauthorizedError } from '../utils/errors.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  phone?: string;
  fullName?: string;
  provider?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      accessToken?: string;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization header.');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedError('Access token is required.');
    }

    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      throw new ServiceUnavailableError(
        'Authentication service is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to backend/.env.',
        'SUPABASE_NOT_CONFIGURED'
      );
    }

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data?.user) {
      throw new UnauthorizedError('Session is invalid or expired. Please sign in again.');
    }

    const meta = data.user.user_metadata as Record<string, unknown> | undefined;
    const appMeta = data.user.app_metadata as Record<string, unknown> | undefined;
    const fullName =
      typeof meta?.full_name === 'string' && meta.full_name.trim()
        ? meta.full_name.trim()
        : typeof meta?.name === 'string' && meta.name.trim()
          ? meta.name.trim()
          : undefined;

    req.user = {
      id: data.user.id,
      email: data.user.email || '',
      phone: data.user.phone || undefined,
      fullName,
      provider: typeof appMeta?.provider === 'string' ? appMeta.provider : undefined,
    };
    req.accessToken = token;

    next();
  } catch (err) {
    next(err);
  }
}
