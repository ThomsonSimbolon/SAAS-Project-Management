import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import authRoutes from './routes/auth.routes.js';
import organizationsRoutes from './routes/organizations.routes.js';
import projectsRoutes from './routes/projects.routes.js';
import boardsRoutes from './routes/boards.routes.js';
import tasksRoutes from './routes/tasks.routes.js';
import invitationsRoutes from './routes/invitations.routes.js';
import commentsRoutes from './routes/comments.routes.js';
import attachmentsRoutes from './routes/attachments.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import sseRoutes from './routes/sse.routes.js';
import aiRoutes from './routes/ai.routes.js';
import generationsRoutes from './routes/generations.routes.js';
import { getUploadBaseDir } from './services/storageService.js';

/**
 * Express application (skeleton).
 *
 * NOTE: This module only builds and exports the app — it does NOT call
 * app.listen(). Use src/server.js (real MongoDB) or scripts/dev-mem.js
 * (in-memory MongoDB, no Docker/mongod required) to actually start the server.
 *
 * Feature routes are mounted under /api/* as each PRD is implemented,
 * following the order: 01 (Auth/Org) -> 02 (Project/Task/Kanban) ->
 * 04 (RBAC/Member) -> 03 (Comment/Collaboration) -> 05 (Realtime/SSE).
 * All five fiturs (01-05) are now mounted. Fitur 05 (Realtime/SSE) added
 * `sseRoutes` (GET /api/projects/:projectId/stream, GET
 * /api/notifications/stream) — see routes/sse.routes.js for why it MUST be
 * mounted before projectsRoutes/notificationsRoutes. Every former
 * `// TODO(Fitur-05)` marker in services/ has been resolved into an actual
 * `sseConnectionManager` emit (or, where the PRD's event contract genuinely
 * has no dedicated event for that spot, into a comment documenting why).
 */

const app = express();

// --- Security & core middleware ---
app.use(helmet());
app.use(
  cors({
    origin: process.env.APP_URL || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

// --- Health check ---
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// --- Feature routes ---
// sseRoutes FIRST — see routes/sse.routes.js's top comment for exactly why
app.use(sseRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/organizations', organizationsRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/boards', boardsRoutes);
app.use('/api/tasks', tasksRoutes.taskScoped);
app.use('/api/invitations', invitationsRoutes);
app.use('/api/comments', commentsRoutes.commentScoped);
app.use('/api/attachments', attachmentsRoutes.uploadScoped);
app.use('/api/attachments', attachmentsRoutes.attachmentScoped);
app.use('/api/notifications', notificationsRoutes);

// --- AI Task Assistant Routes (Fitur 06) ---
// AI Quick Add & Breakdown (project-scoped)
app.use('/api', aiRoutes);
// AI Generation accept/reject
app.use('/api/ai-generations', generationsRoutes);

// --- Serve uploaded files as static files ---
// Files disimpan di backend/uploads/ dan diakses via GET /uploads/<key>
app.use('/uploads', express.static(getUploadBaseDir(), {
  dotfiles: 'deny',
  etag: true,
  maxAge: '1d',
}));

// --- 404 handler ---
app.use((req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', path: req.originalUrl });
});

// --- Centralized error handler ---
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // zod validation errors -> 400 with details, before falling through to the
  // generic AppError/500 shape.
  if (err.name === 'ZodError') {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: err.issues?.[0]?.message || 'Validasi gagal',
      details: err.issues,
    });
  }

  const status = err.status || 500;
  if (status >= 500) {
    console.error('[error]', err);
  }

  res.status(status).json({
    error: err.code || 'INTERNAL_SERVER_ERROR',
    message: err.message || 'Something went wrong',
    ...(err.extra || {}),
  });
});

export default app;
