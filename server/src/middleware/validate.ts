import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import type { ZodSchema } from 'zod';
import { AppError } from './errorHandler.js';

interface ValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

export function getParamString(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export function assertValidObjectId(
  value: string | string[] | undefined,
  label = 'ID'
): string {
  const id = getParamString(value);
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'INVALID_ID', `Invalid ${label}`);
  }
  return id;
}

function parseOrThrow(schema: ZodSchema, input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Request validation failed',
      parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message
      }))
    );
  }
  return parsed.data;
}

export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        req.params = parseOrThrow(schemas.params, req.params);
      }
      if (schemas.query) {
        req.query = parseOrThrow(schemas.query, req.query);
      }
      if (schemas.body) {
        req.body = parseOrThrow(schemas.body, req.body);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
