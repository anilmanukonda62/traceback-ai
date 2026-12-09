import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';

describe('Authentication & CSRF Protection Integration', () => {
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

  it('rejects mutating requests without a valid CSRF token (403)', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'No Csrf',
      email: 'nocsrf@example.com',
      password: 'Password123!'
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_TOKEN_INVALID');
  });

  it('registers user with forced role="user" even if client sends role="admin", and logs in with httpOnly cookie', async () => {
    const agent = request.agent(app);
    const csrfRes = await agent.get('/api/v1/auth/csrf-token');
    expect(csrfRes.status).toBe(200);
    const csrfToken = csrfRes.body.data.csrfToken as string;

    const regRes = await agent
      .post('/api/v1/auth/register')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Alice Detective',
        email: 'alice@example.com',
        password: 'StrongPassword123!',
        role: 'admin' // Attempt privilege escalation
      });

    expect(regRes.status).toBe(201);
    expect(regRes.body.data.role).toBe('user');
    expect(JSON.stringify(regRes.body)).not.toContain('passwordHash');

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('alice@example.com');

    // Logout clears session
    const csrf2 = (await agent.get('/api/v1/auth/csrf-token')).body.data.csrfToken as string;
    const logoutRes = await agent
      .post('/api/v1/auth/logout')
      .set('X-CSRF-Token', csrf2);
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/v1/auth/me');
    expect(meAfterLogout.status).toBe(401);

    // Login back in
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrf2)
      .send({
        email: 'alice@example.com',
        password: 'StrongPassword123!'
      });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.role).toBe('user');
  });
});
