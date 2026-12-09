import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../../app.js';
import { sanitizeForLog } from '../../config/logger.js';

describe('Health & Security Baseline', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('GET /api/v1/health returns 200 with accurate DB status and no leaked secrets', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('traceback-ai-api');
    expect(res.body.data.database.status).toBe('connected');
    expect(JSON.stringify(res.body)).not.toContain('MONGODB_URI');
    expect(JSON.stringify(res.body)).not.toContain('GEMINI_API_KEY');
  });

  it('GET /api/v1/health/ready returns 200 when database is connected', async () => {
    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('GET /api/v1/nonexistent returns structured 404 JSON', async () => {
    const res = await request(app).get('/api/v1/nonexistent');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('sanitizeForLog redacts private evidence and secrets', () => {
    const sanitized = sanitizeForLog({
      title: 'Black Backpack',
      privateIdentifyingDetails: 'Serial ABC-999 inside zipper',
      expectedAnswerProtected: 'Blue sticker',
      password: 'secret'
    }) as Record<string, unknown>;

    expect(sanitized.title).toBe('Black Backpack');
    expect(sanitized.privateIdentifyingDetails).toBe('[REDACTED]');
    expect(sanitized.expectedAnswerProtected).toBe('[REDACTED]');
    expect(sanitized.password).toBe('[REDACTED]');
  });
});
