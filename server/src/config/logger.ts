const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'secret',
  'jwt',
  'csrf',
  'authorization',
  'cookie',
  'gemini_api_key',
  'apikey',
  'mongodb_uri',
  'privateidentifyingdetails',
  'expectedanswerprotected',
  'handovercode',
  'handovercodehash'
]);

/**
 * Recursively redacts sensitive fields before writing structured logs.
 */
export function sanitizeForLog(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => sanitizeForLog(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeForLog(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function writeLog(level: 'INFO' | 'WARN' | 'ERROR', message: string, meta?: unknown): void {
  const entry: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level,
    message
  };
  if (meta !== undefined) {
    entry.meta = sanitizeForLog(meta);
  }
  const line = JSON.stringify(entry);
  if (level === 'ERROR') {
    console.error(line);
  } else if (level === 'WARN') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info: (message: string, meta?: unknown) => writeLog('INFO', message, meta),
  warn: (message: string, meta?: unknown) => writeLog('WARN', message, meta),
  error: (message: string, meta?: unknown) => writeLog('ERROR', message, meta)
};
