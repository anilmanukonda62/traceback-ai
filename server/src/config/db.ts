import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

export type DatabaseConnectionState = 'connected' | 'disconnected' | 'unconfigured';

export function getDatabaseStatus(): DatabaseConnectionState {
  if (!env.MONGODB_URI && mongoose.connection.readyState === 0) {
    return 'unconfigured';
  }
  return mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
}

function isLocalOnlyDnsFailure(err: unknown, uri: string): boolean {
  if (!uri.startsWith('mongodb+srv://')) return false;
  const msg = err instanceof Error ? err.message : String(err);
  if (!/querySrv|ECONNREFUSED|ESERVFAIL|ETIMEOUT/i.test(msg)) return false;
  const currentServers = dns.getServers();
  return currentServers.every((s) => s === '127.0.0.1' || s === '::1');
}

export async function connectDatabase(uri = env.MONGODB_URI): Promise<boolean> {
  if (!uri || uri.includes('<username>')) {
    logger.warn('MONGODB_URI is not configured yet; running without persistent DB connection');
    return false;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000
    });
    logger.info('Connected to MongoDB');
    return true;
  } catch (err) {
    if (isLocalOnlyDnsFailure(err, uri)) {
      logger.warn('MongoDB SRV lookup failed against loopback DNS; retrying with public DNS fallback');
      try {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        await mongoose.connect(uri, {
          serverSelectionTimeoutMS: 8000
        });
        logger.info('Connected to MongoDB');
        return true;
      } catch (retryErr) {
        err = retryErr;
      }
    }

    logger.error('Failed to connect to MongoDB', {
      error: err instanceof Error ? err.message : String(err)
    });
    if (env.NODE_ENV === 'production') {
      throw err;
    }
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('Disconnected from MongoDB');
  }
}
