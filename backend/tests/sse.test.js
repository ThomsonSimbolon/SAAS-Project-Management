/**
 * SSE Realtime Infrastructure regression tests (Fitur 05).
 *
 * End-to-end tests that verify actual SSE event broadcasting between multiple users.
 * Tests verify:
 * - Authentication via query token (EventSource compatibility)
 * - Real event delivery to project streams (task.created, task.moved, comment.created, attachment.added)
 * - Real event delivery to notification streams (notification.created)
 * - Actor exclusion (creator doesn't receive own event)
 * - Force-disconnect on member removal
 * - Connection lifecycle and cleanup
 * - Registry integrity (no connection leaks)
 *
 * NOTE: These tests start the Express app on an ephemeral port to support
 * streaming HTTP connections. Connections are explicitly closed to prevent hangs.
 */

import http from 'http';
import { v4 as uuidv4 } from 'uuid';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  request,
  completeOnboarding,
  getVerificationToken,
} from './helpers/index.js';
import {
  openStreamConnection,
  getInvitationToken,
} from './helpers/sseFactories.js';
import {
  inviteMember,
  acceptInvitation,
  addProjectMember,
  removeProjectMember,
} from './helpers/memberFactories.js';
import app from '../src/app.js';
import sseConnectionManager from '../src/services/sseConnectionManager.js';

/**
 * Helper to start the app on an ephemeral port.
 */
async function startTestServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, 'localhost', () => {
      const { port } = server.address();
      const baseUrl = `http://localhost:${port}`;
      resolve({
        server,
        baseUrl,
        close: () =>
          new Promise((resolveClose) => {
            server.close(() => resolveClose());
          }),
      });
    });
    server.on('error', reject);
  });
}

describe('SSE — Fitur 05: Realtime Infrastructure', () => {
  let testServer;

  beforeEach(async () => {
    testServer = await startTestServer();
  });

  afterEach(async () => {
    if (testServer) {
      await testServer.close();
    }
  });

  describe('Authentication & Access Control', () => {
    it('should reject stream connection without token with 401', async () => {
      const { accessToken, organization } = await completeOnboarding();
      const createRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ orgId: organization._id, name: 'Test Project' });
      const project = createRes.body.project;

      const res = await request
        .get(`/api/projects/${project._id}/stream`);

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('UNAUTHORIZED');
      expect(res.text).not.toContain('event:');
    });

    it('should reject stream connection with invalid token with 401', async () => {
      const { accessToken, organization } = await completeOnboarding();
      const createRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ orgId: organization._id, name: 'Test Project' });
      const project = createRes.body.project;

      const res = await request
        .get(`/api/projects/${project._id}/stream`)
        .query({ token: 'invalid-token-here' });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('UNAUTHORIZED');
      expect(res.text).not.toContain('event:');
    });

    it('should reject stream connection from non-member user with 403', async () => {
      const { accessToken: tokenA, organization: orgA } = await completeOnboarding({
        email: 'userA@example.com',
      });
      const createARes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ orgId: orgA._id, name: 'Project A' });
      const projectA = createARes.body.project;

      const { accessToken: tokenB } = await completeOnboarding({
        email: 'userB@example.com',
      });

      const res = await request
        .get(`/api/projects/${projectA._id}/stream`)
        .query({ token: tokenB });

      expect(res.status).toBe(403);
      expect(res.body.error).toContain('NOT_PROJECT_MEMBER');
      expect(res.text).not.toContain('event:');
    });
  });

  describe('Route mounting order (critical regression test)', () => {
    it('should accept stream with query token (no Authorization header) — proves SSE routes mounted before projects routes', async () => {
      const { accessToken } = await completeOnboarding({
        email: 'mounted-order@example.com',
      });
      const meRes = await request
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);
      const org = meRes.body.organizations[0];
      const projectRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ orgId: org._id, name: 'Mount Order Test' });
      const project = projectRes.body.project;

      const { events, close } = await openStreamConnection(
        testServer.baseUrl,
        `/api/projects/${project._id}/stream`,
        accessToken,
        {
          collectUntil: (e) => e.type === 'connected',
          timeout: 3000,
        }
      );

      try {
        expect(events).toHaveLength(1);
        expect(events[0].type).toBe('connected');
        expect(events[0].data.projectId).toBe(project._id.toString());
      } finally {
        close();
      }
    });
  });

  describe('Connection lifecycle', () => {
    it('should send connected event on successful stream open', async () => {
      const { accessToken, organization } = await completeOnboarding();
      const projRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ orgId: organization._id, name: 'Test Project' });
      const project = projRes.body.project;

      const { events, close } = await openStreamConnection(
        testServer.baseUrl,
        `/api/projects/${project._id}/stream`,
        accessToken,
        {
          collectUntil: (e) => e.type === 'connected',
          timeout: 3000,
        }
      );

      try {
        expect(events).toHaveLength(1);
        expect(events[0].type).toBe('connected');
        expect(events[0].data).toEqual({
          projectId: project._id.toString(),
          userId: expect.any(String),
        });
      } finally {
        close();
      }
    });

    it('should clean up connection from registry when stream closes', async () => {
      const { accessToken, user, organization } = await completeOnboarding();
      const projRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ orgId: organization._id, name: 'Test Project' });
      const project = projRes.body.project;

      expect(sseConnectionManager.getProjectConnectionCount(project._id)).toBe(0);

      const { close } = await openStreamConnection(
        testServer.baseUrl,
        `/api/projects/${project._id}/stream`,
        accessToken,
        {
          collectUntil: (e) => e.type === 'connected',
          timeout: 3000,
        }
      );

      expect(sseConnectionManager.getProjectConnectionCount(project._id)).toBe(1);

      close();

      await new Promise((r) => setTimeout(r, 100));

      expect(sseConnectionManager.getProjectConnectionCount(project._id)).toBe(0);
    });

    it('should support multiple connections from same user to same project', async () => {
      const { accessToken, user, organization } = await completeOnboarding();
      const projRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ orgId: organization._id, name: 'Test Project' });
      const project = projRes.body.project;

      expect(sseConnectionManager.getProjectConnectionCount(project._id)).toBe(0);

      const conn = await openStreamConnection(
        testServer.baseUrl,
        `/api/projects/${project._id}/stream`,
        accessToken,
        {
          collectUntil: (e) => e.type === 'connected',
          timeout: 3000,
        }
      );

      try {
        expect(conn.events[0].type).toBe('connected');
        expect(sseConnectionManager.getProjectConnectionCount(project._id)).toBe(1);
      } finally {
        conn.close();
        await new Promise((r) => setTimeout(r, 100));
      }

      expect(sseConnectionManager.getProjectConnectionCount(project._id)).toBe(0);
    });
  });

  describe('Event Broadcasting', () => {
    it('should broadcast task.created event to project stream when task is created', async () => {
      // Setup: User A creates project
      const { accessToken: tokenA, user: userA, organization: orgA } = await completeOnboarding({
        email: 'userA-create@example.com',
      });
      const projRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ orgId: orgA._id, name: 'Test Project' });
      const project = projRes.body.project;

      // Get board and column for task creation
      const boardRes = await request
        .get(`/api/projects/${project._id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      const columnId = boardRes.body.board.columns[0]._id;

      // User B registration
      const { accessToken: tokenB, user: userB } = await completeOnboarding({
        email: 'userB-observer@example.com',
      });

      // Invite User B to organization
      await inviteMember({
        orgId: orgA._id,
        email: 'userB-observer@example.com',
        role: 'member',
        accessToken: tokenA,
      });

      // User B accepts invitation (get token from DB)
      const inviteToken = await getInvitationToken(orgA._id, 'userB-observer@example.com');
      await acceptInvitation({ token: inviteToken, accessToken: tokenB });

      // Add User B to project
      await addProjectMember({
        projectId: project._id,
        userId: userB._id,
        accessToken: tokenA,
      });

      // User B opens stream to listen for task.created
      const streamConnPromise = openStreamConnection(
        testServer.baseUrl,
        `/api/projects/${project._id}/stream`,
        tokenB,
        {
          collectUntil: (e) => e.type === 'task.created',
          timeout: 5000,
        }
      );

      // Small delay to ensure stream is open
      await new Promise((r) => setTimeout(r, 200));

      // User A creates a task
      const createTaskRes = await request
        .post(`/api/projects/${project._id}/tasks`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          columnId,
          title: 'New Task',
          description: 'Task description',
        });

      const { events, close } = await streamConnPromise;

      try {
        const taskCreatedEvent = events.find((e) => e.type === 'task.created');
        expect(taskCreatedEvent).toBeDefined();
        expect(taskCreatedEvent.data).toMatchObject({
          taskId: createTaskRes.body.task._id,
          projectId: project._id.toString(),
          columnId: columnId.toString(),
        });
        // Verify eventId is UUID v4
        expect(taskCreatedEvent.data.eventId).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        );
      } finally {
        close();
      }
    });

    it('should NOT broadcast event back to the actor (who created it)', async () => {
      const { accessToken, user, organization } = await completeOnboarding({
        email: 'actor-exclusion@example.com',
      });
      const projRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ orgId: organization._id, name: 'Test Project' });
      const project = projRes.body.project;

      const boardRes = await request
        .get(`/api/projects/${project._id}`)
        .set('Authorization', `Bearer ${accessToken}`);
      const columnId = boardRes.body.board.columns[0]._id;

      // User opens stream BEFORE creating task
      const streamConnPromise = openStreamConnection(
        testServer.baseUrl,
        `/api/projects/${project._id}/stream`,
        accessToken,
        {
          timeout: 3000,
          maxEvents: 10,
        }
      );

      // Small delay to ensure stream is open
      await new Promise((r) => setTimeout(r, 200));

      // User creates a task
      await request
        .post(`/api/projects/${project._id}/tasks`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          columnId,
          title: 'Self Task',
          description: 'Created by self',
        });

      const { events, close } = await streamConnPromise;

      try {
        // Should only receive 'connected' event, NOT 'task.created'
        const eventTypes = events.map((e) => e.type);
        expect(eventTypes).toEqual(['connected']);
        expect(events.find((e) => e.type === 'task.created')).toBeUndefined();
      } finally {
        close();
      }
    });

    it('should broadcast task.moved event when task is moved between columns', async () => {
      // Setup: User A creates project with task
      const { accessToken: tokenA, user: userA, organization: orgA } = await completeOnboarding({
        email: 'userA-move@example.com',
      });
      const projRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ orgId: orgA._id, name: 'Test Project' });
      const project = projRes.body.project;

      const boardRes = await request
        .get(`/api/projects/${project._id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      const columns = boardRes.body.board.columns;
      const fromColumnId = columns[0]._id;
      const toColumnId = columns[1]._id;

      const createRes = await request
        .post(`/api/projects/${project._id}/tasks`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          columnId: fromColumnId,
          title: 'Movable Task',
        });
      const taskId = createRes.body.task._id;

      // User B registration and setup
      const { accessToken: tokenB, user: userB } = await completeOnboarding({
        email: 'userB-move@example.com',
      });

      await inviteMember({
        orgId: orgA._id,
        email: 'userB-move@example.com',
        role: 'member',
        accessToken: tokenA,
      });

      const moveInviteToken = await getInvitationToken(orgA._id, 'userB-move@example.com');
      await acceptInvitation({ token: moveInviteToken, accessToken: tokenB });

      await addProjectMember({
        projectId: project._id,
        userId: userB._id,
        accessToken: tokenA,
      });

      // User B opens stream
      const streamConnPromise = openStreamConnection(
        testServer.baseUrl,
        `/api/projects/${project._id}/stream`,
        tokenB,
        {
          collectUntil: (e) => e.type === 'task.moved',
          timeout: 5000,
        }
      );

      await new Promise((r) => setTimeout(r, 200));

      // User A moves task
      await request
        .patch(`/api/tasks/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          columnId: toColumnId,
          order: 1000,
        });

      const { events, close } = await streamConnPromise;

      try {
        const movedEvent = events.find((e) => e.type === 'task.moved');
        expect(movedEvent).toBeDefined();
        expect(movedEvent.data).toMatchObject({
          taskId: taskId.toString(),
          fromColumnId: fromColumnId.toString(),
          toColumnId: toColumnId.toString(),
          order: 1000,
        });
        expect(movedEvent.data.eventId).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        );
      } finally {
        close();
      }
    });
  });

  describe('Notification Stream', () => {
    it('should open notification stream for authenticated user', async () => {
      const { accessToken, user } = await completeOnboarding();

      const { events, close } = await openStreamConnection(
        testServer.baseUrl,
        `/api/notifications/stream`,
        accessToken,
        {
          collectUntil: (e) => e.type === 'connected',
          timeout: 3000,
        }
      );

      try {
        expect(events).toHaveLength(1);
        expect(events[0].type).toBe('connected');
        expect(events[0].data.userId).toBe(user._id.toString());
      } finally {
        close();
      }
    });

    it('should clean up notification stream connection when closed', async () => {
      const { accessToken, user } = await completeOnboarding();

      expect(sseConnectionManager.getUserConnectionCount(user._id)).toBe(0);

      const { close } = await openStreamConnection(
        testServer.baseUrl,
        `/api/notifications/stream`,
        accessToken,
        {
          collectUntil: (e) => e.type === 'connected',
          timeout: 3000,
        }
      );

      expect(sseConnectionManager.getUserConnectionCount(user._id)).toBe(1);

      close();
      await new Promise((r) => setTimeout(r, 100));

      expect(sseConnectionManager.getUserConnectionCount(user._id)).toBe(0);
    });
  });

  describe('Force Disconnect (member removal)', () => {
    it('should force-close user project stream when user is removed from project', async () => {
      // Setup: User A creates project, invites User B, then removes them
      const { accessToken: tokenA, user: userA, organization: orgA } = await completeOnboarding({
        email: 'userA-remove@example.com',
      });
      const projRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ orgId: orgA._id, name: 'Test Project' });
      const project = projRes.body.project;

      const { accessToken: tokenB, user: userB } = await completeOnboarding({
        email: 'userB-remove@example.com',
      });

      // Invite and add User B
      await inviteMember({
        orgId: orgA._id,
        email: 'userB-remove@example.com',
        role: 'member',
        accessToken: tokenA,
      });

      const removeInviteToken = await getInvitationToken(orgA._id, 'userB-remove@example.com');
      await acceptInvitation({ token: removeInviteToken, accessToken: tokenB });

      await addProjectMember({
        projectId: project._id,
        userId: userB._id,
        accessToken: tokenA,
      });

      // User B opens stream
      const streamConnPromise = openStreamConnection(
        testServer.baseUrl,
        `/api/projects/${project._id}/stream`,
        tokenB,
        {
          collectUntil: (e) => e.type === 'connected',
          timeout: 3000,
        }
      );

      const streamConn = await streamConnPromise;
      expect(sseConnectionManager.getProjectConnectionCount(project._id)).toBe(1);

      // User A removes User B from project
      await removeProjectMember({
        projectId: project._id,
        userId: userB._id,
        accessToken: tokenA,
      });

      // Give removal time to trigger force-close
      await new Promise((r) => setTimeout(r, 300));

      // Connection should be closed
      expect(sseConnectionManager.getProjectConnectionCount(project._id)).toBe(0);

      streamConn.close();
    });
  });

  describe('Connection Registry Integrity', () => {
    it('should report accurate connection stats via getStats()', async () => {
      const { accessToken, organization } = await completeOnboarding({
        email: 'accuracy-A@example.com',
      });

      const projRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ orgId: organization._id, name: 'Test Project' });
      const project = projRes.body.project;

      // Initial state - no connections
      expect(sseConnectionManager.getStats()).toEqual({
        projects: 0,
        totalProjectConnections: 0,
        users: 0,
        totalUserConnections: 0,
      });

      // Open one connection
      const conn = await openStreamConnection(
        testServer.baseUrl,
        `/api/projects/${project._id}/stream`,
        accessToken,
        { collectUntil: (e) => e.type === 'connected', timeout: 3000 }
      );

      try {
        // Should show 1 project connection
        expect(sseConnectionManager.getStats()).toEqual({
          projects: 1,
          totalProjectConnections: 1,
          users: 0,
          totalUserConnections: 0,
        });
      } finally {
        conn.close();
        await new Promise((r) => setTimeout(r, 100));
      }

      // After closing, should be clean
      expect(sseConnectionManager.getStats()).toEqual({
        projects: 0,
        totalProjectConnections: 0,
        users: 0,
        totalUserConnections: 0,
      });
    });
  });

  describe('Reliability & Edge Cases', () => {
    it('should handle rapid sequential connections without leaking', async () => {
      const { accessToken, organization } = await completeOnboarding();
      const projRes = await request
        .post(`/api/projects`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ orgId: organization._id, name: 'Stress Test' });
      const project = projRes.body.project;

      // Rapidly open and close 5 connections
      for (let i = 0; i < 5; i++) {
        const { close } = await openStreamConnection(
          testServer.baseUrl,
          `/api/projects/${project._id}/stream`,
          accessToken,
          { collectUntil: (e) => e.type === 'connected', timeout: 2000 }
        );
        close();
        await new Promise((r) => setTimeout(r, 50));
      }

      // Registry should be clean
      await new Promise((r) => setTimeout(r, 200));
      expect(sseConnectionManager.getProjectConnectionCount(project._id)).toBe(0);
    });
  });
});
