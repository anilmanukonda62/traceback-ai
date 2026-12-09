import type { Express } from 'express';
import request from 'supertest';

export async function createAuthenticatedAgent(
  app: Express,
  user: { name: string; email: string; password: string }
): Promise<{
  agent: ReturnType<typeof request.agent>;
  csrfToken: string;
  userId: string;
}> {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/v1/auth/csrf-token');
  const csrfToken = csrfRes.body.data.csrfToken as string;

  const regRes = await agent
    .post('/api/v1/auth/register')
    .set('X-CSRF-Token', csrfToken)
    .send(user);

  if (regRes.status !== 201) {
    throw new Error(`Test registration failed (${regRes.status}): ${JSON.stringify(regRes.body)}`);
  }

  // Register issues a fresh CSRF token cookie
  const refreshedCsrfRes = await agent.get('/api/v1/auth/csrf-token');
  const latestCsrf = refreshedCsrfRes.body.data.csrfToken as string;

  return {
    agent,
    csrfToken: latestCsrf,
    userId: regRes.body.data.id as string
  };
}
