import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { AIAnalysis } from '../../models/AIAnalysis.js';
import { NotificationAgent } from '../../services/agents/notificationAgent.js';
import {
  AiServiceError,
  resetAiProvider,
  setAiProviderForTesting
} from '../../services/ai/geminiClient.js';
import { createAuthenticatedAgent } from '../helpers/testAuth.js';

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01
]);

describe('Negative & Failure-Handling Scenarios', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterEach(() => {
    resetAiProvider();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('records explicit FAILED AIAnalysis without fabricating attributes when Gemini fails', async () => {
    setAiProviderForTesting({
      modelName: 'gemini-2.5-flash',
      isConfigured: () => true,
      analyzeItemImage: async () => {
        throw new AiServiceError('AI_TIMEOUT', 'Simulated Gemini API timeout');
      },
      compareItems: async () => {
        throw new AiServiceError('AI_TIMEOUT', 'Simulated Gemini API timeout');
      }
    });

    const user = await createAuthenticatedAgent(app, {
      name: 'Negative Tester',
      email: 'neg-gemini@example.com',
      password: 'Password123!'
    });

    const upload = await user.agent
      .post('/api/v1/uploads/image')
      .set('X-CSRF-Token', user.csrfToken)
      .attach('image', VALID_PNG_BYTES, {
        filename: 'blurry.png',
        contentType: 'image/png'
      });
    expect(upload.status).toBe(201);

    const reportRes = await user.agent
      .post('/api/v1/lost-items')
      .set('X-CSRF-Token', user.csrfToken)
      .send({
        title: 'Blurry Black Device',
        category: 'ELECTRONICS',
        description: 'Lost a black electronic device near lecture hall',
        imageAssetIds: [upload.body.data.id],
        locationLabel: 'Lecture Hall 2',
        lostAt: '2026-12-01T10:00:00.000Z'
      });

    expect(reportRes.status).toBe(201);
    expect(reportRes.body.data.report.aiAnalysis.status).toBe('FAILED');
    expect(reportRes.body.data.report.aiAnalysis.extractedAttributes).toBeNull();
    expect(reportRes.body.data.investigation.visionStatus).toBe('FAILED');

    const storedAnalysis = await AIAnalysis.findById(reportRes.body.data.report.aiAnalysis.id);
    expect(storedAnalysis?.status).toBe('FAILED');
    expect(storedAnalysis?.errorMessage).toContain('Simulated Gemini API timeout');
  });

  it('prevents duplicate ownership claims and handles invalid notification recipients safely', async () => {
    const owner = await createAuthenticatedAgent(app, {
      name: 'Dup Owner',
      email: 'dup-owner@example.com',
      password: 'Password123!'
    });
    const finder = await createAuthenticatedAgent(app, {
      name: 'Dup Finder',
      email: 'dup-finder@example.com',
      password: 'Password123!'
    });

    const lost = await owner.agent
      .post('/api/v1/lost-items')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({
        title: 'Silver Keyring',
        category: 'KEYS_AND_ACCESS',
        description: 'Lost silver keyring with two brass keys near gate',
        locationLabel: 'Main Gate',
        lostAt: '2026-12-01T08:00:00.000Z',
        privateIdentifyingDetails: 'Brass key stamped 77'
      });

    await finder.agent
      .post('/api/v1/found-items')
      .set('X-CSRF-Token', finder.csrfToken)
      .send({
        title: 'Silver Keyring',
        category: 'KEYS_AND_ACCESS',
        description: 'Found silver keyring with brass keys at Main Gate',
        locationLabel: 'Main Gate',
        foundAt: '2026-12-01T09:00:00.000Z',
        custodyInfo: 'Gate Guardhouse',
        privateIdentifyingDetails: 'Key stamped 77'
      });

    const matches = await owner.agent.get(
      `/api/v1/matches/report/lost/${lost.body.data.report.id}`
    );
    const matchId = matches.body.data[0].id as string;

    const claim1 = await owner.agent
      .post('/api/v1/claims')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ matchCandidateId: matchId, claimNote: 'Mine from gate' });
    expect(claim1.status).toBe(201);

    const claim2 = await owner.agent
      .post('/api/v1/claims')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({ matchCandidateId: matchId, claimNote: 'Duplicate attempt' });
    expect(claim2.status).toBe(409);
    expect(claim2.body.error.code).toBe('CLAIM_EXISTS');

    const badNotif = await NotificationAgent.dispatchBatch([
      {
        userId: 'not-an-object-id',
        type: 'SYSTEM',
        eventName: 'INVESTIGATION_UPDATED',
        preferenceKey: 'investigationUpdates',
        title: 'Should skip',
        message: 'Invalid user ID'
      }
    ]);
    expect(badNotif.invalidRecipientCount).toBe(1);
    expect(badNotif.sentCount).toBe(0);
  });
});
