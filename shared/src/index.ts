export * from './categories.js';
export * from './recoveryStates.js';
export * from './schemas/auth.js';
export * from './schemas/claim.js';
export * from './schemas/report.js';
export * from './schemas/match.js';
export * from './schemas/telemetry.js';

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
  };
  error?: ApiErrorPayload;
}

export interface HealthStatusData {
  service: string;
  status: 'ok' | 'degraded';
  timestamp: string;
  uptimeSeconds: number;
  database: {
    status: 'connected' | 'disconnected' | 'unconfigured';
  };
  ai: {
    configured: boolean;
    model: string;
  };
}
