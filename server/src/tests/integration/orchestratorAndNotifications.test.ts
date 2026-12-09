import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { User } from '../../models/User.js';
import { NotificationAgent } from '../../services/agents/notificationAgent.js';
import { createAuthenticatedAgent } from '../helpers/testAuth.js';

describe('Multi-Agent Telemetry, NotificationAgent, Preferences & Stats Overview', () => {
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

  it('persists 4-agent executions, deduplicates notifications, enforces preferences, and reports live stats', async () => {
    const owner = await createAuthenticatedAgent(app, {
      name: 'Telemetry Owner',
      email: 'tele-owner@example.com',
      password: 'Password123!'
    });
    const finder = await createAuthenticatedAgent(app, {
      name: 'Telemetry Finder',
      email: 'tele-finder@example.com',
      password: 'Password123!'
    });
    const reviewer = await createAuthenticatedAgent(app, {
      name: 'Telemetry Reviewer',
      email: 'tele-reviewer@example.com',
      password: 'Password123!'
    });
    await User.findByIdAndUpdate(reviewer.userId, { $set: { role: 'reviewer' } });

    const lostRes = await owner.agent
      .post('/api/v1/lost-items')
      .set('X-CSRF-Token', owner.csrfToken)
      .send({
        title: 'Blue Hydro Flask Water Bottle',
        category: 'SPORTS_AND_PERSONAL',
        description: 'Navy blue Hydro Flask 32oz insulated bottle with mountain sticker',
        locationLabel: 'Sports Complex Bleachers',
        lostAt: '2026-12-01T10:00:00.000Z'
      });
    expect(lostRes.status).toBe(201);
    const lostId = lostRes.body.data.report.id as string;

    const foundRes = await finder.agent
      .post('/api/v1/found-items')
      .set('X-CSRF-Token', finder.csrfToken)
      .send({
        title: 'Blue Hydro Flask Water Bottle',
        category: 'SPORTS_AND_PERSONAL',
        description:
          'Found blue Hydro Flask bottle near Sports Complex Bleachers with mountain sticker',
        locationLabel: 'Sports Complex Bleachers',
        foundAt: '2026-12-01T13:00:00.000Z',
        custodyInfo: 'Gym Front Desk'
      });
    expect(foundRes.status).toBe(201);

    // 1. Verify Investigation + 4 real AgentExecutions exist (including NotificationAgent)
    const invRes = await owner.agent.get(`/api/v1/investigations/report/lost/${lostId}`);
    expect(invRes.status).toBe(200);
    expect(invRes.body.data.length).toBe(1);
    const executions = invRes.body.data[0].executions as Array<{ agentName: string }>;
    expect(executions.map((e) => e.agentName)).toEqual([
      'VisionAgent',
      'InvestigationAgent',
      'MatchingAgent',
      'NotificationAgent'
    ]);

    // 2. Re-run investigation and confirm match notification is NOT duplicated
    const rerunRes = await owner.agent
      .post(`/api/v1/lost-items/${lostId}/investigate`)
      .set('X-CSRF-Token', owner.csrfToken);
    expect(rerunRes.status).toBe(200);

    const notifRes = await owner.agent.get('/api/v1/notifications');
    expect(notifRes.status).toBe(200);
    const matchNotifs = (
      notifRes.body.data as Array<{
        id: string;
        type: string;
        isRead: boolean;
        actionUrl?: string;
        eventName?: string;
      }>
    ).filter((n) => n.type === 'POTENTIAL_MATCH');
    expect(matchNotifs.length).toBe(1);
    expect(matchNotifs[0].isRead).toBe(false);
    expect(matchNotifs[0].eventName).toBe('MATCH_CANDIDATE_CREATED');
    expect(matchNotifs[0].actionUrl).toBe(`/reports/lost/${lostId}`);

    // Mark notification read
    const readRes = await owner.agent
      .patch(`/api/v1/notifications/${matchNotifs[0].id}/read`)
      .set('X-CSRF-Token', owner.csrfToken);
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.isRead).toBe(true);

    // 3. Notification Preferences: opt-out suppresses delivery cleanly
    const prefUpdate = await finder.agent
      .patch('/api/v1/notifications/preferences')
      .set('X-CSRF-Token', finder.csrfToken)
      .send({ claimUpdates: false });
    expect(prefUpdate.status).toBe(200);
    expect(prefUpdate.body.data.claimUpdates).toBe(false);

    const suppressedReport = await NotificationAgent.emitDomainEvent({
      eventName: 'OWNERSHIP_CLAIM_CREATED',
      claimId: 'claim-pref-test',
      foundItemId: foundRes.body.data.report.id as string,
      foundTitle: 'Blue Hydro Flask Water Bottle',
      finderId: finder.userId
    });
    expect(suppressedReport.skippedByPreferenceCount).toBe(1);
    expect(suppressedReport.sentCount).toBe(0);

    // 4. Reviewer alert reaches staff user
    const revAlert = await NotificationAgent.emitDomainEvent({
      eventName: 'REVIEW_REQUIRED',
      claimId: 'claim-rev-test',
      itemTitle: 'Blue Hydro Flask Water Bottle',
      reason: 'Verification completed'
    });
    expect(revAlert.sentCount).toBeGreaterThanOrEqual(1);

    const revInbox = await reviewer.agent.get('/api/v1/notifications');
    expect(revInbox.status).toBe(200);
    expect(
      (revInbox.body.data as Array<{ eventName?: string; actionUrl?: string }>).some(
        (n) => n.eventName === 'REVIEW_REQUIRED' && n.actionUrl === '/reviewer'
      )
    ).toBe(true);

    // 5. Stats overview matches real DB document counts
    const statsRes = await request(app).get('/api/v1/stats/overview');
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.totalLostReports).toBe(1);
    expect(statsRes.body.data.totalFoundReports).toBe(1);
    expect(statsRes.body.data.potentialMatches).toBe(1);
    expect(statsRes.body.data.totalAgentExecutions).toBe(12); // 3 investigations x 4 agents
  });
});
