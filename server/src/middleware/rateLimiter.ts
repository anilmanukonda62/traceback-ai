import rateLimit from 'express-rate-limit';
import type { ApiResponse } from '@traceback/shared';
import { env } from '../config/env.js';

function createLimiter(max: number, windowMs: number, message: string) {
  return rateLimit({
    windowMs,
    max: env.NODE_ENV === 'test' ? max * 10 : max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      const body: ApiResponse = {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message
        }
      };
      res.status(429).json(body);
    }
  });
}

export const authRateLimiter = createLimiter(
  20,
  15 * 60 * 1000,
  'Too many authentication attempts; please try again later'
);

export const uploadRateLimiter = createLimiter(
  30,
  15 * 60 * 1000,
  'Too many image uploads; please wait before uploading again'
);

export const aiTriggerRateLimiter = createLimiter(
  25,
  15 * 60 * 1000,
  'Too many AI investigation requests; please wait a few minutes'
);

export const verificationRateLimiter = createLimiter(
  15,
  15 * 60 * 1000,
  'Too many verification attempts; please wait before trying again'
);
