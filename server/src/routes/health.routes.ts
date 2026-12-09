import { Router } from 'express';
import type { ApiResponse, HealthStatusData } from '@traceback/shared';
import { getDatabaseStatus } from '../config/db.js';
import { env } from '../config/env.js';

export const healthRouter = Router();

function buildHealthPayload(): HealthStatusData {
  const dbStatus = getDatabaseStatus();
  const isHealthy = dbStatus === 'connected';
  return {
    service: 'traceback-ai-api',
    status: isHealthy ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: {
      status: dbStatus
    },
    ai: {
      configured: Boolean(env.GEMINI_API_KEY && !env.GEMINI_API_KEY.startsWith('your_')),
      model: env.GEMINI_MODEL
    }
  };
}

healthRouter.get('/', (_req, res) => {
  const payload = buildHealthPayload();
  const body: ApiResponse<HealthStatusData> = {
    success: true,
    data: payload
  };
  res.status(200).json(body);
});

healthRouter.get('/ready', (_req, res) => {
  const payload = buildHealthPayload();
  const isReady = payload.database.status === 'connected';
  const body: ApiResponse<HealthStatusData> = {
    success: isReady,
    data: payload
  };
  res.status(isReady ? 200 : 503).json(body);
});
