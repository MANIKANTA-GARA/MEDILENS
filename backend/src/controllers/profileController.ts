import type { NextFunction, Request, Response } from 'express';
import { UpdatePreferencesSchema, UpdateProfileSchema } from '../schemas/medical.schemas.js';
import { forgetStagedMediaForUser } from '../services/document/documentPipeline.js';
import {
  deleteUserAccount,
  getUserPreferences,
  getUserProfile,
  updateUserPreferences,
  updateUserProfile,
} from '../services/storage/reportRepository.js';

export async function getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const profile = await getUserProfile(
      req.accessToken!,
      req.user!.id,
      req.user!.email,
      req.user!.fullName,
      req.user!.phone
    );
    res.json({ profile });
  } catch (err) {
    next(err);
  }
}

export async function putProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const payload = UpdateProfileSchema.parse(req.body);
    const profile = await updateUserProfile(req.accessToken!, req.user!.id, payload);
    res.json({ profile });
  } catch (err) {
    next(err);
  }
}

export async function getPreferences(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const preferences = await getUserPreferences(req.accessToken!, req.user!.id);
    res.json({ preferences });
  } catch (err) {
    next(err);
  }
}

export async function putPreferences(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const payload = UpdatePreferencesSchema.parse(req.body);
    const preferences = await updateUserPreferences(req.accessToken!, req.user!.id, payload);
    res.json({ preferences });
  } catch (err) {
    next(err);
  }
}

export async function deleteAccount(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    forgetStagedMediaForUser(req.user!.id);
    await deleteUserAccount(req.user!.id);
    res.json({
      deleted: true,
      message: 'Your MediLens account and associated saved report records have been permanently deleted.',
    });
  } catch (err) {
    next(err);
  }
}
