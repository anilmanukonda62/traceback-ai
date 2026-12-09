import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from './errorHandler.js';

export const CSRF_COOKIE_NAME = 'XSRF-TOKEN';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
let ephemeralCsrfSecret: string | null = null;

function getCsrfSecret(): string {
  const configured = env.CSRF_SECRET;
  if (configured && configured.length >= 32 && !configured.startsWith('replace_')) {
    return configured;
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('CSRF_SECRET must be set to a strong secret (>= 32 chars) in production');
  }
  if (!ephemeralCsrfSecret) {
    ephemeralCsrfSecret = crypto.randomBytes(48).toString('hex');
    logger.warn('Using ephemeral CSRF secret for non-production environment');
  }
  return ephemeralCsrfSecret;
}

function signNonce(nonce: string): string {
  return crypto.createHmac('sha256', getCsrfSecret()).update(nonce).digest('hex');
}

export function generateCsrfToken(): string {
  const nonce = crypto.randomBytes(24).toString('hex');
  return `${nonce}.${signNonce(nonce)}`;
}

function isValidSignedCsrfToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig) return false;
  const expected = signNonce(nonce);
  return timingSafeMatch(sig, expected);
}

export function issueCsrfCookie(res: Response, existingToken?: string): string {
  const token =
    existingToken && isValidSignedCsrfToken(existingToken)
      ? existingToken
      : generateCsrfToken();

  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false, // Readable by same-origin SPA to echo in X-CSRF-Token header
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  });
  return token;
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * HMAC-signed double-submit cookie CSRF protection + production Origin validation.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  if (env.NODE_ENV === 'production') {
    const origin = req.headers.origin;
    if (origin && origin !== env.APP_ORIGIN) {
      next(new AppError(403, 'CSRF_ORIGIN_MISMATCH', 'Cross-origin request rejected'));
      return;
    }
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const headerToken = req.get(CSRF_HEADER_NAME);

  if (
    !cookieToken ||
    !headerToken ||
    !timingSafeMatch(cookieToken, headerToken) ||
    !isValidSignedCsrfToken(headerToken)
  ) {
    next(new AppError(403, 'CSRF_TOKEN_INVALID', 'Missing or invalid CSRF token'));
    return;
  }

  next();
}
