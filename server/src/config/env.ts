import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../.env');
dotenv.config({ path: rootEnvPath });
dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  APP_ORIGIN: z.string().url().default('http://localhost:5173'),
  MONGODB_URI: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().min(1).default('gemini-3-flash-preview'),
  JWT_SECRET: z.string().optional().default(''),
  CSRF_SECRET: z.string().optional().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  MATCH_WEIGHT_VISUAL: z.coerce.number().min(0).max(100).default(30),
  MATCH_WEIGHT_DESCRIPTION: z.coerce.number().min(0).max(100).default(25),
  MATCH_WEIGHT_CATEGORY_ATTR: z.coerce.number().min(0).max(100).default(20),
  MATCH_WEIGHT_LOCATION: z.coerce.number().min(0).max(100).default(15),
  MATCH_WEIGHT_TIME: z.coerce.number().min(0).max(100).default(10)
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(overrides: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = EnvSchema.safeParse(overrides);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return parsed.data;
}

export function validateProductionEnv(current: AppEnv = env): void {
  if (current.NODE_ENV !== 'production') return;
  const missing: string[] = [];
  if (!current.MONGODB_URI || current.MONGODB_URI.includes('<username>')) {
    missing.push('MONGODB_URI');
  }
  if (!current.JWT_SECRET || current.JWT_SECRET.length < 32 || current.JWT_SECRET.startsWith('replace_')) {
    missing.push('JWT_SECRET (>= 32 chars)');
  }
  if (!current.CSRF_SECRET || current.CSRF_SECRET.length < 32 || current.CSRF_SECRET.startsWith('replace_')) {
    missing.push('CSRF_SECRET (>= 32 chars)');
  }
  if (missing.length > 0) {
    throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
  }
}

export const env = loadEnv();
