import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@traceback/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { User } from '../models/User.js';
import { AppError } from './errorHandler.js';

export const SESSION_COOKIE_NAME = 'traceback_session';

let ephemeralDevSecret: string | null = null;

function getJwtSecret(): string {
  const configured = env.JWT_SECRET;
  if (configured && configured.length >= 32 && !configured.startsWith('replace_')) {
    return configured;
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set to a strong secret (>= 32 chars) in production');
  }
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(48).toString('hex');
    logger.warn('Using ephemeral JWT secret for non-production environment');
  }
  return ephemeralDevSecret;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface SessionTokenPayload {
  sub: string;
  role: UserRole;
}

export function issueSessionCookie(res: Response, user: AuthenticatedUser): void {
  const token = jwt.sign({ sub: user.id, role: user.role }, getJwtSecret(), {
    expiresIn: '7d'
  });

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/'
  });
}

async function resolveUserFromCookie(req: Request): Promise<AuthenticatedUser | null> {
  const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, getJwtSecret()) as SessionTokenPayload;
    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) return null;
    return {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role
    };
  } catch {
    return null;
  }
}

export async function attachOptionalUser(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const resolved = await resolveUserFromCookie(req);
    if (resolved) {
      req.user = resolved;
    }
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const resolved = await resolveUserFromCookie(req);
    if (!resolved) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }
    req.user = resolved;
    next();
  } catch (err) {
    next(err);
  }
}
