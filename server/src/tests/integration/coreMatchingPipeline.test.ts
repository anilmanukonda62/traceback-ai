import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { LOCAL_UPLOADS_DIR } from '../../config/cloudinary.js';
import {
  resetAiProvider,
  setAiProviderForTesting,
  type AiProvider
} from '../../services/ai/geminiClient.js';
import { createAuthenticatedAgent } from '../helpers/testAuth.js';

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01
]);

const DIFFERENT_JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01
]);

describe('Milestone 1 Core Matching Pipeline Integration', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();
  const analyzeSpy = vi.fn();
  const compareSpy = vi.fn();

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());

    const testProvider: AiProvider = {
      modelName: 'gemini-2.5-flash-test',
      isConfigured: () => true,
      analyzeItemImage: async (buf, mime) => {
        analyzeSpy(buf, mime);
        return {
          objectCategory: 'ELECTRONICS',
          subCategory: 'wireless earbuds case',
          primaryColors: ['black'],
          secondaryColors: [],
          brandOrLogo: 'Sony',
          visibleMarkings: ['scuff near USB-C'],
          material: 'matte plastic',
          shape: 'oval',
          condition: 'good',
          distinctiveFeatures: ['scratch near USB-C port'],
          textOnObject: ['SONY'],
          descriptionSummary: 'Matte black Sony wireless earbuds charging case',
          confidenceScore: 0.91,
          uncertaintyNotes: []
        };
      },
      compareItems: async (input) => {
        compareSpy(input);
        return {
          visualSimilarityScore: 92,
          descriptionSimilarityScore: 88,
          supportingObservations: ['Both describe a matte black Sony earbuds case near library'],
          contradictoryObservations: [],
          confidenceNote: 'High visual and contextual alignment',
          explanationSummary: 'Strong match: identical brand, colour, and library context.'
        };
      }
    };

    setAiProviderForTesting(testProvider);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  afterAll(async () => {
    resetAiProvider();
    await mongoose.disconnect();
    await mongoServer.stop();
    await fs.rm(LOCAL_UPLOADS_DIR, { recursive: true, force: true }).catch(() => undefined);
  });

  it('rejects invalid non-image uploads with 400', async () => {
    const { agent, csrfToken } = await createAuthenticatedAgent(app, {
      name: 'Upload Tester',
      email: 'upload-tester@example.com',
      password: 'StrongPassword123!'
    });

    const res = await agent
      .post('/api/v1/uploads/image')
      .set('X-CSRF-Token', csrfToken)
      .attach('image', Buffer.from('not-a-real-image'), {
        filename: 'fake.png',
        contentType: 'image/png'
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_IMAGE_SIGNATURE');
  });

  it('executes Lost -> Found -> AI Vision (with SHA-256 reuse) -> Ranked Explainable Match without leaking private details', async () => {
    const { agent: lostUser, csrfToken: lostCsrf } = await createAuthenticatedAgent(app, {
      name: 'Lost Reporter',
      email: 'lost-reporter@example.com',
      password: 'StrongPassword123!'
    });

    const { agent: finderUser, csrfToken: finderCsrf } = await createAuthenticatedAgent(app, {
      name: 'Finder Reporter',
      email: 'finder-reporter@example.com',
      password: 'StrongPassword123!'
    });

    // 1. Upload image for Lost Item
    const lostUpload = await lostUser
      .post('/api/v1/uploads/image')
      .set('X-CSRF-Token', lostCsrf)
      .attach('image', VALID_PNG_BYTES, {
        filename: 'earbuds.png',
        contentType: 'image/png'
      });
    expect(lostUpload.status).toBe(201);
    const lostImageId = lostUpload.body.data.id as string;

    // 2. Submit Lost Item with privateIdentifyingDetails & coordinates
    const lostRes = await lostUser
      .post('/api/v1/lost-items')
      .set('X-CSRF-Token', lostCsrf)
      .send({
        title: 'Black Sony WF-1000XM5 Earbuds Case',
        category: 'ELECTRONICS',
        description: 'Lost my matte black Sony earbuds charging case near Library 2nd floor',
        imageAssetIds: [lostImageId],
        locationLabel: 'Aurora Library 2nd Floor',
        geoCoordinates: { lat: 17.445, lng: 78.349 },
        lostAt: '2026-12-01T10:00:00.000Z',
        privateIdentifyingDetails: 'SECRET_STICKER_BLUE_STAR_INSIDE_LID'
      });

    expect(lostRes.status).toBe(201);
    const lostId = lostRes.body.data.report.id as string;
    expect(lostRes.body.data.report.aiAnalysis.status).toBe('COMPLETED');
    expect(lostRes.body.data.report.aiAnalysis.extractedAttributes.brandOrLogo).toBe('Sony');
    expect(analyzeSpy).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(lostRes.body)).not.toContain('SECRET_STICKER_BLUE_STAR_INSIDE_LID');
    expect(JSON.stringify(lostRes.body)).not.toContain('17.445');

    // 3. Upload identical PNG bytes for Found Item -> verifies SHA-256 Vision cache reuse!
    const foundUpload = await finderUser
      .post('/api/v1/uploads/image')
      .set('X-CSRF-Token', finderCsrf)
      .attach('image', VALID_PNG_BYTES, {
        filename: 'found-earbuds.png',
        contentType: 'image/png'
      });
    expect(foundUpload.status).toBe(201);
    const foundImageId = foundUpload.body.data.id as string;

    const foundRes = await finderUser
      .post('/api/v1/found-items')
      .set('X-CSRF-Token', finderCsrf)
      .send({
        title: 'Sony black wireless earbuds case',
        category: 'ELECTRONICS',
        description: 'Found black Sony earbuds case on table in Aurora Library 2nd Floor',
        imageAssetIds: [foundImageId],
        locationLabel: 'Aurora Library 2nd Floor',
        geoCoordinates: { lat: 17.4452, lng: 78.3491 },
        foundAt: '2026-12-01T12:30:00.000Z',
        custodyInfo: 'Security Desk Room 101',
        privateIdentifyingDetails: 'FOUNDER_SECRET_SERIAL_XYZ'
      });

    expect(foundRes.status).toBe(201);
    expect(foundRes.body.data.investigation.visionReusedFromCache).toBe(true);
    // Vision provider was NOT called a second time because SHA-256 hash matched!
    expect(analyzeSpy).toHaveBeenCalledTimes(1);
    expect(foundRes.body.data.investigation.matchesCreatedOrUpdated).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(foundRes.body)).not.toContain('FOUNDER_SECRET_SERIAL_XYZ');

    // 4. Create a temporally contradictory Found Item (found 5 days BEFORE lostAt)
    const distractorUpload = await finderUser
      .post('/api/v1/uploads/image')
      .set('X-CSRF-Token', finderCsrf)
      .attach('image', DIFFERENT_JPEG_BYTES, {
        filename: 'distractor.jpg',
        contentType: 'image/jpeg'
      });
    expect(distractorUpload.status).toBe(201);

    await finderUser
      .post('/api/v1/found-items')
      .set('X-CSRF-Token', finderCsrf)
      .send({
        title: 'Old Sony earbuds case',
        category: 'ELECTRONICS',
        description: 'Found Sony earbuds case five days earlier',
        imageAssetIds: [distractorUpload.body.data.id],
        locationLabel: 'Aurora Library 2nd Floor',
        foundAt: '2026-11-25T10:00:00.000Z',
        custodyInfo: 'Lost & Found Desk',
        privateIdentifyingDetails: 'DISTRACTOR_SECRET'
      });

    // 5. Fetch Ranked Matches as the Lost Item owner
    const matchesRes = await lostUser.get(`/api/v1/matches/report/lost/${lostId}`);
    expect(matchesRes.status).toBe(200);
    const matches = matchesRes.body.data as Array<{
      overallScore: number;
      hasCriticalContradiction: boolean;
      supportingEvidence: string[];
      contradictoryEvidence: string[];
      explanation: string;
      scoreBreakdown: Record<string, number>;
    }>;

    expect(matches.length).toBeGreaterThanOrEqual(2);
    // Highest ranked match is the genuine match
    expect(matches[0].hasCriticalContradiction).toBe(false);
    expect(matches[0].overallScore).toBeGreaterThanOrEqual(75);
    expect(matches[0].supportingEvidence.length).toBeGreaterThan(0);
    expect(matches[0].scoreBreakdown.visualSimilarity).toBeGreaterThan(0);

    // Contradictory match is ranked below and capped <= 35
    const contradicted = matches.find((m) => m.hasCriticalContradiction);
    expect(contradicted).toBeDefined();
    expect(contradicted!.overallScore).toBeLessThanOrEqual(35);

    // Ensure private details never leak anywhere across list, detail, or match endpoints
    const listLostRes = await request(app).get('/api/v1/lost-items');
    expect(JSON.stringify(listLostRes.body)).not.toContain('SECRET_STICKER_BLUE_STAR_INSIDE_LID');
    expect(JSON.stringify(matchesRes.body)).not.toContain('FOUNDER_SECRET_SERIAL_XYZ');
    expect(JSON.stringify(matchesRes.body)).not.toContain('DISTRACTOR_SECRET');
  });
});
