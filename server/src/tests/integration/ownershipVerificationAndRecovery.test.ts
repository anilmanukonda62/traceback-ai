import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { User } from '../../models/User.js';
import { createAuthenticatedAgent } from '../helpers/testAuth.js';

describe('Ownership Verification, Reviewer Oversight & Recovery Workflow', () => {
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

  it('enforces private answer protection, 3-attempt lock, reviewer-only approval, and handover-code recovery', async () => {
    const owner = await createAuthenticatedAgent(app, {
      name: 'Owner Claimant',
      email: 'claim-owner@example.com',
      password: 'Password123!'
    });
    const finder = await createAuthenticatedAgent(app, {
      name: 'Finder Custodian',
      email: 'claim-finder@example.com',
      password: 'Password123!'
    });
    const reviewer = await createAuthenticatedAgent(app, {
      name: 'Staff Reviewer',
      email: 'claim-reviewer@example.com',
      password: 'Password123!'
    });
    await User.findByIdAndUpdate(reviewer.userId, { $set: { role: 'reviewer' } });

    // 1. Create matching Lost & Found items with private evidence
    const lostRes = await owner.agent
      .post('/api/v1/lost-items')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({
        title: 'Brown Fossil Leather Wallet',
        category: 'WALLET_AND_CARDS',
        description: 'Brown leather bifold wallet lost near cafeteria courtyard',
        locationLabel: 'Main Campus Cafeteria',
        lostAt: '2026-12-01T10:00:00.000Z',
        privateIdentifyingDetails: 'Metro card ending 9042 and blue star sticker'
      });
    expect(lostRes.status).toBe(201);
    const lostId = lostRes.body.data.report.id as string;

    const foundRes = await finder.agent
      .post('/api/v1/found-items')
      .set('X-CSRF-Token', finder.csrfToken)
      .send({
        title: 'Brown Fossil Leather Wallet',
        category: 'WALLET_AND_CARDS',
        description: 'Found brown leather bifold wallet outside cafeteria',
        locationLabel: 'Main Campus Cafeteria Courtyard',
        foundAt: '2026-12-01T11:30:00.000Z',
        custodyInfo: 'Security Desk',
        privateIdentifyingDetails: 'METRO_CARD_9042_BLUE_STAR'
      });
    expect(foundRes.status).toBe(201);

    const matchesRes = await owner.agent.get(`/api/v1/matches/report/lost/${lostId}`);
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.data.length).toBeGreaterThanOrEqual(1);
    const matchId = matchesRes.body.data[0].id as string;

    // 2. Initiate ownership claim
    const claimRes = await owner.agent
      .post('/api/v1/claims')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({
        matchCandidateId: matchId,
        claimNote: 'This is my wallet lost after lunch.'
      });
    expect(claimRes.status).toBe(201);
    const claimId = claimRes.body.data.id as string;
    const questions = claimRes.body.data.verificationSession.questions as Array<{
      questionId: string;
      prompt: string;
    }>;
    expect(questions.length).toBeGreaterThanOrEqual(2);
    // Protected answer MUST NEVER be leaked
    expect(JSON.stringify(claimRes.body)).not.toContain('METRO_CARD_9042_BLUE_STAR');

    // 3. Submit 3 wrong attempts -> verify lock on 4th attempt
    for (let i = 0; i < 3; i++) {
      const attempt = await owner.agent
        .post(`/api/v1/claims/${claimId}/verify`)
        .set('X-CSRF-Token', owner.csrfToken)
        .send({
          answers: questions.map((q) => ({
            questionId: q.questionId,
            answer: 'completely unrelated guess zzz'
          }))
        });
      expect(attempt.status).toBe(200);
      expect(JSON.stringify(attempt.body)).not.toContain('METRO_CARD_9042_BLUE_STAR');
    }

    const lockedAttempt = await owner.agent
      .post(`/api/v1/claims/${claimId}/verify`)
      .set('X-CSRF-Token', owner.csrfToken)
      .send({
        answers: questions.map((q) => ({
          questionId: q.questionId,
          answer: 'another try'
        }))
      });
    expect(lockedAttempt.status).toBe(429);
    expect(lockedAttempt.body.error.code).toBe('VERIFICATION_LOCKED');

    // 4. Non-reviewer cannot approve claim (403)
    const userApprove = await owner.agent
      .post(`/api/v1/claims/${claimId}/review`)
      .set('X-CSRF-Token', owner.csrfToken)
      .send({
        decision: 'APPROVED',
        reviewNote: 'Trying to self approve'
      });
    expect(userApprove.status).toBe(403);

    // 5. Authorised reviewer approves claim after inspecting queue
    const queueRes = await reviewer.agent.get('/api/v1/admin/review-queue');
    expect(queueRes.status).toBe(200);
    expect(queueRes.body.data.some((q: { claim: { id: string } }) => q.claim.id === claimId)).toBe(
      true
    );

    const approveRes = await reviewer.agent
      .post(`/api/v1/claims/${claimId}/review`)
      .set('X-CSRF-Token', reviewer.csrfToken)
      .send({
        decision: 'APPROVED',
        reviewNote: 'In-person ID confirmed.'
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.recoveryCase.currentState).toBe('APPROVED');

    // 6. Schedule handover with code
    const scheduleRes = await reviewer.agent
      .patch(`/api/v1/recovery/${claimId}/transition`)
      .set('X-CSRF-Token', reviewer.csrfToken)
      .send({
        nextState: 'HANDOVER_SCHEDULED',
        handoverMethod: 'Campus Security Desk',
        handoverLocation: 'Main Gate Security Room',
        handoverScheduledAt: '2026-12-02T14:00:00.000Z',
        handoverCode: '482910'
      });
    expect(scheduleRes.status).toBe(200);
    expect(scheduleRes.body.data.currentState).toBe('HANDOVER_SCHEDULED');
    expect(scheduleRes.body.data.hasHandoverCode).toBe(true);
    expect(JSON.stringify(scheduleRes.body)).not.toContain('482910');

    // 7. Wrong handover code rejected, correct code marks RECOVERED
    const badCodeRes = await reviewer.agent
      .patch(`/api/v1/recovery/${claimId}/transition`)
      .set('X-CSRF-Token', reviewer.csrfToken)
      .send({
        nextState: 'RECOVERED',
        handoverCode: '000000'
      });
    expect(badCodeRes.status).toBe(400);

    const recoveredRes = await reviewer.agent
      .patch(`/api/v1/recovery/${claimId}/transition`)
      .set('X-CSRF-Token', reviewer.csrfToken)
      .send({
        nextState: 'RECOVERED',
        handoverCode: '482910'
      });
    expect(recoveredRes.status).toBe(200);
    expect(recoveredRes.body.data.currentState).toBe('RECOVERED');

    // 8. Verify AuditLog captured the workflow
    const auditRes = await reviewer.agent.get('/api/v1/admin/audit-logs');
    expect(auditRes.status).toBe(200);
    const actions = (auditRes.body.data as Array<{ action: string }>).map((a) => a.action);
    expect(actions).toContain('OWNERSHIP_CLAIM_INITIATED');
    expect(actions).toContain('CLAIM_REVIEWED');
    expect(actions).toContain('RECOVERY_STATE_TRANSITIONED');
  });
});
