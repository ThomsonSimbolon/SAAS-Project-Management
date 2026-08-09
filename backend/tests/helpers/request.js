import request from 'supertest';
import app from '../../src/app.js';

/**
 * Supertest instance wrapping the Express app.
 *
 * Usage: import { request } from './helpers/index.js'
 * Then: request.post('/api/auth/register').send({ ... })
 *
 * The app is exported without app.listen() (CLAUDE.md §2), so Supertest
 * can spin up a test server on the fly for each test, avoiding port conflicts
 * and manual server lifecycle management.
 */

export default request(app);
