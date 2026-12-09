import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { User } from '../../models/User.js';
import { createAuthenticatedAgent } from '../helpers/testAuth.js';

describe('RBAC & Ownership Access Control Integration', () => {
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

  it('blocks unauthenticated report creation and blocks non-owners from modifying or reading private matches', async () => {
    // 1. Unauthenticated POST fails with 401 (after CSRF token is provided)
    const anonAgent = request.agent(app);
    const anonCsrf = (await anonAgent.get('/api/v1/auth/csrf-token')).body.data.csrfToken as string;
    const unauthPost = await anonAgent
      .post('/api/v1/lost-items')
      .set('X-CSRF-Token', anonCsrf)
      .send({
        title: 'Lost Passport',
        category: 'DOCUMENTS_AND_IDS',
        description: 'Lost blue passport at airport gate 4',
        locationLabel: 'Terminal 1 Gate 4',
        lostAt: '2026-12-01T10:00:00.000Z'
      });
    expect(unauthPost.status).toBe(401);

    // 2. Owner creates a Lost Item
    const owner = await createAuthenticatedAgent(app, {
      name: 'Owner User',
      email: 'owner@example.com',
      password: 'Password123!'
    });
    const intruder = await createAuthenticatedAgent(app, {
      name: 'Other User',
      email: 'other@example.com',
      password: 'Password123!'
    });
    const reviewer = await createAuthenticatedAgent(app, {
      name: 'Staff Reviewer',
      email: 'reviewer@example.com',
      password: 'Password123!'
    });
    await User.findByIdAndUpdate(reviewer.userId, { $set: { role: 'reviewer' } });

    const created = await owner.agent
      .post('/api/v1/lost-items')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({
        title: 'Lost Keychain',
        category: 'KEYS_AND_ACCESS',
        description: 'Silver keyring with two house keys and green tag',
        locationLabel: 'Main Campus Gate',
        lostAt: '2026-12-01T09:00:00.000Z',
        privateIdentifyingDetails: 'Tag says Apt 4B'
      });
    expect(created.status).toBe(201);
    const reportId = created.body.data.report.id as string;

    // 3. Non-owner cannot edit, delete, trigger investigation, or read matches
    const intruderPatch = await intruder.agent
      .patch(`/api/v1/lost-items/${reportId}`)
      .set('X-CSRF-Token', intruder.csrfToken)
      .send({ title: 'Hijacked Title' });
    expect(intruderPatch.status).toBe(403);

    const intruderMatches = await intruder.agent.get(`/api/v1/matches/report/lost/${reportId}`);
    expect(intruderMatches.status).toBe(403);

    // 4. Reviewer CAN inspect matches
    const reviewerMatches = await reviewer.agent.get(`/api/v1/matches/report/lost/${reportId}`);
    expect(reviewerMatches.status).toBe(200);
  });
});
