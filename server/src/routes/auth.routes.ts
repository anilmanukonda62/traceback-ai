import bcrypt from 'bcryptjs';
import { Router } from 'express';
import {
  LoginSchema,
  RegisterSchema,
  UpdateProfileSchema,
  type ApiResponse,
  type UserDTO
} from '@traceback/shared';
import {
  clearSessionCookie,
  issueSessionCookie,
  requireAuth
} from '../middleware/auth.js';
import { CSRF_COOKIE_NAME, issueCsrfCookie } from '../middleware/csrf.js';
import { AppError } from '../middleware/errorHandler.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validate.js';
import { User, type IUser } from '../models/User.js';
import { recordAuditLog } from '../services/auditService.js';

export const authRouter = Router();

function toUserDTO(user: IUser): UserDTO {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString()
  };
}

authRouter.get('/csrf-token', (req, res) => {
  const existing = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const csrfToken = issueCsrfCookie(res, existing);
  res.status(200).json({
    success: true,
    data: { csrfToken }
  });
});

authRouter.post(
  '/register',
  authRateLimiter,
  validateRequest({ body: RegisterSchema }),
  async (req, res, next) => {
    try {
      const { name, email, password } = req.body;
      const existing = await User.findOne({ email });
      if (existing) {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }

      const passwordHash = await bcrypt.hash(password, 12);
      // Role is ALWAYS hardcoded to 'user' regardless of client payload
      const user = await User.create({
        name,
        email,
        passwordHash,
        role: 'user'
      });

      issueSessionCookie(res, {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role
      });
      issueCsrfCookie(res);

      await recordAuditLog({
        actorId: user._id.toString(),
        actorRole: user.role,
        action: 'USER_REGISTERED',
        entityType: 'User',
        entityId: user._id.toString()
      });

      const response: ApiResponse<UserDTO> = {
        success: true,
        data: toUserDTO(user)
      };
      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/login',
  authRateLimiter,
  validateRequest({ body: LoginSchema }),
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const user = await User.findOne({ email }).select('+passwordHash');
      if (!user || !user.isActive) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      const matches = await bcrypt.compare(password, user.passwordHash);
      if (!matches) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      issueSessionCookie(res, {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role
      });
      issueCsrfCookie(res);

      await recordAuditLog({
        actorId: user._id.toString(),
        actorRole: user.role,
        action: 'USER_LOGGED_IN',
        entityType: 'User',
        entityId: user._id.toString()
      });

      const response: ApiResponse<UserDTO> = {
        success: true,
        data: toUserDTO(user)
      };
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.status(200).json({ success: true, data: { loggedOut: true } });
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user!.id);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    res.status(200).json({ success: true, data: toUserDTO(user) });
  } catch (err) {
    next(err);
  }
});

authRouter.patch(
  '/me',
  requireAuth,
  validateRequest({ body: UpdateProfileSchema }),
  async (req, res, next) => {
    try {
      const user = await User.findByIdAndUpdate(
        req.user!.id,
        { $set: { name: req.body.name } },
        { new: true }
      );
      if (!user) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
      }
      res.status(200).json({ success: true, data: toUserDTO(user) });
    } catch (err) {
      next(err);
    }
  }
);
