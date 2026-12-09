import type { NextFunction, Request, Response } from 'express';
import type mongoose from 'mongoose';
import type { UserRole } from '@traceback/shared';
import type { AuthenticatedUser } from './auth.js';
import { AppError } from './errorHandler.js';

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          `This action requires one of the following roles: ${allowedRoles.join(', ')}`
        )
      );
      return;
    }
    next();
  };
}

export function isStaffRole(user: AuthenticatedUser): boolean {
  return user.role === 'reviewer' || user.role === 'admin';
}

export function assertOwnerOrStaff(
  ownerId: mongoose.Types.ObjectId | string | undefined,
  user: AuthenticatedUser
): void {
  if (isStaffRole(user)) return;
  if (!ownerId || ownerId.toString() !== user.id) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorised to access or modify this resource');
  }
}
