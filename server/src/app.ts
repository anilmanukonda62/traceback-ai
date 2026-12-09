import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { adminRouter } from './routes/admin.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { claimsRouter } from './routes/claims.routes.js';
import { foundItemsRouter } from './routes/foundItems.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { investigationsRouter } from './routes/investigations.routes.js';
import { lostItemsRouter } from './routes/lostItems.routes.js';
import { matchesRouter } from './routes/matches.routes.js';
import { notificationsRouter } from './routes/notifications.routes.js';
import { recoveryRouter } from './routes/recovery.routes.js';
import { statsRouter } from './routes/stats.routes.js';
import { uploadsRouter } from './routes/uploads.routes.js';

function stripNoSqlOperators(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripNoSqlOperators);
  }
  if (value && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      cleaned[key] = stripNoSqlOperators(val);
    }
    return cleaned;
  }
  return value;
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false
    })
  );
  app.use(
    cors({
      origin: env.APP_ORIGIN,
      credentials: true
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  app.use((req, _res, next) => {
    if (req.body && typeof req.body === 'object') {
      req.body = stripNoSqlOperators(req.body);
    }
    next();
  });

  app.use('/api/v1/*', csrfProtection);
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/uploads', uploadsRouter);
  app.use('/api/v1/lost-items', lostItemsRouter);
  app.use('/api/v1/found-items', foundItemsRouter);
  app.use('/api/v1/matches', matchesRouter);
  app.use('/api/v1/claims', claimsRouter);
  app.use('/api/v1/recovery', recoveryRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/investigations', investigationsRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/stats', statsRouter);

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const clientDistDir = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  app.use('/api/*', notFoundHandler);
  app.use(errorHandler);

  return app;
}
