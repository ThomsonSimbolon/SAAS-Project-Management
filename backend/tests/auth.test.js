/**
 * Auth feature regression tests (Fitur 01 — PRD-SaaS-Project-Management.md).
 *
 * Covers all manual scenarios that have been verified via curl:
 * - User registration with validation
 * - Email verification (single-use token)
 * - Login with brute-force rate limiting
 * - Password reset (includes refresh token revocation)
 * - Refresh token rotation
 * - Organization creation (with email verification gate)
 * - Identity endpoint (GET /api/auth/me)
 * - Security: no password in responses, forgot-password anti-enumeration
 */

import {
  request,
  registerUser,
  verifyUser,
  loginUser,
  getMe,
  createOrganization,
  registerVerifyAndLoginUser,
  completeOnboarding,
  resetPassword,
  getVerificationToken,
  getPasswordResetToken,
  getRefreshTokens,
} from './helpers/index.js';
import User from '../src/models/User.js';
import EmailVerificationToken from '../src/models/EmailVerificationToken.js';
import RefreshToken from '../src/models/RefreshToken.js';

describe('Auth — Fitur 01', () => {
  describe('POST /api/auth/register', () => {
    it('should register a new user with 201 and return user object without password', async () => {
      const res = await request
        .post('/api/auth/register')
        .send({
          name: 'John Doe',
          email: 'john@example.com',
          password: 'SecurePass123',
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toHaveProperty('_id');
      expect(res.body.user).toHaveProperty('name', 'John Doe');
      expect(res.body.user).toHaveProperty('email', 'john@example.com');
      expect(res.body.user).toHaveProperty('emailVerifiedAt', null);
      expect(res.body.user).not.toHaveProperty('passwordHash');
      expect(res.body.user).not.toHaveProperty('password');
    });

    it('should reject duplicate email with 409 EMAIL_TAKEN', async () => {
      const email = 'duplicate@example.com';
      await registerUser({ email });

      const res = await request
        .post('/api/auth/register')
        .send({
          name: 'Another Name',
          email,
          password: 'AnotherPass123',
        });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe('EMAIL_TAKEN');
    });

    it('should validate password (min 8 chars, 1 uppercase, 1 digit)', async () => {
      // Missing uppercase
      let res = await request
        .post('/api/auth/register')
        .send({
          name: 'Test User',
          email: 'test1@example.com',
          password: 'weakpass123',
        });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('VALIDATION_ERROR');

      // Missing digit
      res = await request
        .post('/api/auth/register')
        .send({
          name: 'Test User',
          email: 'test2@example.com',
          password: 'WeakPassword',
        });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('VALIDATION_ERROR');

      // Too short
      res = await request
        .post('/api/auth/register')
        .send({
          name: 'Test User',
          email: 'test3@example.com',
          password: 'Pass1',
        });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('VALIDATION_ERROR');
    });

    it('should normalize email to lowercase and trim whitespace', async () => {
      const res = await request
        .post('/api/auth/register')
        .send({
          name: 'Test User',
          email: '  JOHN@EXAMPLE.COM  ',
          password: 'SecurePass123',
        });

      expect(res.status).toBe(201);
      expect(res.body.user.email).toBe('john@example.com');
    });

    it('should create an EmailVerificationToken for the user', async () => {
      const { user } = await registerUser({ email: 'verify@example.com' });

      const token = await EmailVerificationToken.findOne({ userId: user._id });
      expect(token).toBeTruthy();
      expect(token.usedAt).toBeNull();
      expect(token.expiresAt.getTime()).toBeGreaterThan(Date.now());
    });
  });

  describe('GET /api/auth/verify-email/:token', () => {
    it('should verify email and mark emailVerifiedAt on user', async () => {
      const { user } = await registerUser({ email: 'verify@example.com' });

      const res = await request.get(
        `/api/auth/verify-email/${await getVerificationToken(user._id)}`
      );

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ verified: true });

      const updatedUser = await User.findById(user._id);
      expect(updatedUser.emailVerifiedAt).not.toBeNull();
    });

    it('should mark token as used after verification', async () => {
      const { user } = await registerUser({ email: 'verify@example.com' });
      const tokenBefore = await getVerificationToken(user._id);

      await request.get(`/api/auth/verify-email/${tokenBefore}`);

      const tokenAfter = await EmailVerificationToken.findOne({
        token: tokenBefore,
      });
      expect(tokenAfter.usedAt).not.toBeNull();
    });

    it('should reject same token on second use with 400 TOKEN_INVALID_OR_EXPIRED', async () => {
      const { user } = await registerUser({ email: 'verify@example.com' });
      const token = await getVerificationToken(user._id);

      // First use succeeds
      const res1 = await request.get(`/api/auth/verify-email/${token}`);
      expect(res1.status).toBe(200);

      // Second use fails
      const res2 = await request.get(`/api/auth/verify-email/${token}`);
      expect(res2.status).toBe(400);
      expect(res2.body.error).toBe('TOKEN_INVALID_OR_EXPIRED');
    });

    it('should reject invalid/missing token with 400 TOKEN_INVALID_OR_EXPIRED', async () => {
      const res = await request.get('/api/auth/verify-email/invalid-token');

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('TOKEN_INVALID_OR_EXPIRED');
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      // Register and verify a user for login tests
      const { user, email, password } = await registerUser({
        email: 'testuser@example.com',
      });
      await verifyUser(user._id);
      this.testUser = { id: user._id, email, password };
    });

    it('should login successfully and return accessToken + user', async () => {
      const res = await request.post('/api/auth/login').send({
        email: this.testUser.email,
        password: this.testUser.password,
      });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('accessToken');
      expect(res.body).toHaveProperty('user');
      expect(res.body).toHaveProperty('hasOrganization', false);
      expect(res.body.user.email).toBe(this.testUser.email);
      expect(res.body.user).not.toHaveProperty('passwordHash');
      expect(res.body.user).not.toHaveProperty('password');
    });

    it('should set httpOnly refreshToken cookie on successful login', async () => {
      const res = await request.post('/api/auth/login').send({
        email: this.testUser.email,
        password: this.testUser.password,
      });

      expect(res.status).toBe(200);
      expect(res.headers['set-cookie']).toBeDefined();
      const setCookie = res.headers['set-cookie'].join(';');
      expect(setCookie).toContain('refreshToken=');
      expect(setCookie).toContain('HttpOnly');
    });

    it('should reject invalid email with 401 INVALID_CREDENTIALS', async () => {
      const res = await request.post('/api/auth/login').send({
        email: 'nonexistent@example.com',
        password: this.testUser.password,
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('INVALID_CREDENTIALS');
    });

    it('should reject wrong password with 401 INVALID_CREDENTIALS', async () => {
      const res = await request.post('/api/auth/login').send({
        email: this.testUser.email,
        password: 'WrongPassword123',
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('INVALID_CREDENTIALS');
    });

    it('should NOT reveal if email exists in error (same error for invalid email or password)', async () => {
      const res1 = await request.post('/api/auth/login').send({
        email: 'nonexistent@example.com',
        password: 'SomePassword123',
      });

      const res2 = await request.post('/api/auth/login').send({
        email: this.testUser.email,
        password: 'WrongPassword123',
      });

      expect(res1.status).toBe(401);
      expect(res2.status).toBe(401);
      expect(res1.body.error).toBe(res2.body.error);
      expect(res1.body.message).toBe(res2.body.message);
    });

    it('should allow unverified user to login (email verification is not a login gate)', async () => {
      // Create unverified user (registered but email not verified)
      const { user, email, password } = await registerUser({
        email: 'unverified@example.com',
      });

      const res = await request.post('/api/auth/login').send({
        email,
        password,
      });

      // Per implementation: unverified users can login, but cannot create an org
      // without verification (verified at organization creation, not login).
      expect(res.status).toBe(200);
      expect(res.body.user).toBeDefined();
      expect(res.body.accessToken).toBeDefined();
    });
  });

  describe('Login rate limiting', () => {
    it('should lock email after 5 failed attempts with 429 TOO_MANY_ATTEMPTS', async () => {
      const email = 'ratelimit@example.com';
      const { user, password: correctPassword } = await registerUser({
        email,
      });
      await verifyUser(user._id);

      // Attempts 1-4 fail with 401
      for (let i = 0; i < 4; i++) {
        const res = await request.post('/api/auth/login').send({
          email,
          password: 'WrongPassword123',
        });
        expect(res.status).toBe(401);
      }

      // 5th failed attempt triggers lock and returns 429
      const fifthRes = await request.post('/api/auth/login').send({
        email,
        password: 'WrongPassword123',
      });

      expect(fifthRes.status).toBe(429);
      expect(fifthRes.body.error).toBe('TOO_MANY_ATTEMPTS');
      // retryAfter is spread from AppError.extra into the response
      expect(fifthRes.body.retryAfter).toBeDefined();
      expect(fifthRes.body.retryAfter).toBeGreaterThan(0);

      // 6th attempt (even with correct password) should also be rate limited
      const sixthRes = await request.post('/api/auth/login').send({
        email,
        password: correctPassword,
      });

      expect(sixthRes.status).toBe(429);
      expect(sixthRes.body.error).toBe('TOO_MANY_ATTEMPTS');
    });

    it('should clear failed attempts on successful login', async () => {
      const email = 'clearattempts@example.com';
      const { user, password } = await registerUser({ email });
      await verifyUser(user._id);

      // 3 failed attempts
      for (let i = 0; i < 3; i++) {
        await request.post('/api/auth/login').send({
          email,
          password: 'WrongPassword123',
        });
      }

      // Successful login should clear the counter
      const successRes = await request.post('/api/auth/login').send({
        email,
        password,
      });

      expect(successRes.status).toBe(200);

      // Subsequent failed attempts should start the counter fresh (0, 1, 2, 3)
      for (let i = 0; i < 4; i++) {
        const failRes = await request.post('/api/auth/login').send({
          email,
          password: 'WrongPassword123',
        });
        expect(failRes.status).toBe(401);
      }

      // 5th failure locks (count becomes 5 again)
      const lockedRes = await request.post('/api/auth/login').send({
        email,
        password: 'WrongPassword123',
      });
      expect(lockedRes.status).toBe(429);
    });
  });

  describe('POST /api/auth/forgot-password', () => {
    beforeEach(async () => {
      const { user, email } = await registerUser({
        email: 'forgotpass@example.com',
      });
      await verifyUser(user._id);
      this.testUser = { id: user._id, email };
    });

    it('should respond with 200 and generic message for registered email', async () => {
      const res = await request.post('/api/auth/forgot-password').send({
        email: this.testUser.email,
      });

      expect(res.status).toBe(200);
      expect(res.body.message).toContain('Jika email terdaftar');
    });

    it('should respond with IDENTICAL message for unregistered email (anti-enumeration)', async () => {
      const registeredRes = await request
        .post('/api/auth/forgot-password')
        .send({
          email: this.testUser.email,
        });

      const unregisteredRes = await request
        .post('/api/auth/forgot-password')
        .send({
          email: 'nonexistent@example.com',
        });

      expect(registeredRes.status).toBe(200);
      expect(unregisteredRes.status).toBe(200);
      expect(registeredRes.body.message).toBe(unregisteredRes.body.message);
    });

    it('should create PasswordResetToken in DB for registered user', async () => {
      await request.post('/api/auth/forgot-password').send({
        email: this.testUser.email,
      });

      const tokenCount = await (
        await import('../src/models/PasswordResetToken.js')
      ).default.countDocuments({
        userId: this.testUser.id,
        usedAt: null,
      });

      expect(tokenCount).toBe(1);
    });

    it('should NOT create token for unregistered email', async () => {
      const beforeCount = await (
        await import('../src/models/PasswordResetToken.js')
      ).default.countDocuments();

      await request.post('/api/auth/forgot-password').send({
        email: 'nonexistent@example.com',
      });

      const afterCount = await (
        await import('../src/models/PasswordResetToken.js')
      ).default.countDocuments();

      expect(beforeCount).toBe(afterCount);
    });
  });

  describe('POST /api/auth/reset-password', () => {
    it('should reset password successfully', async () => {
      const { user, password: oldPassword } = await registerUser({
        email: 'resetpass@example.com',
      });
      await verifyUser(user._id);

      // Trigger password reset
      await request.post('/api/auth/forgot-password').send({
        email: user.email,
      });

      const newPassword = 'NewPassword456';
      const res = await request.post('/api/auth/reset-password').send({
        token: await getPasswordResetToken(user._id),
        newPassword,
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Old password should not work
      const oldLogin = await request.post('/api/auth/login').send({
        email: user.email,
        password: oldPassword,
      });
      expect(oldLogin.status).toBe(401);

      // New password should work
      const newLogin = await request.post('/api/auth/login').send({
        email: user.email,
        password: newPassword,
      });
      expect(newLogin.status).toBe(200);
    });

    it('should reject invalid token with 400 TOKEN_INVALID_OR_EXPIRED', async () => {
      const res = await request.post('/api/auth/reset-password').send({
        token: 'invalid-token',
        newPassword: 'NewPassword456',
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe('TOKEN_INVALID_OR_EXPIRED');
    });

    it('should revoke all active refresh tokens after password reset', async () => {
      const { user, password: oldPassword } = await registerUser({
        email: 'resettoken@example.com',
      });
      await verifyUser(user._id);

      // Login to create a refresh token
      const { accessToken } = await loginUser({
        email: user.email,
        password: oldPassword,
      });

      const refreshTokensBefore = await getRefreshTokens(user._id);
      expect(refreshTokensBefore.length).toBeGreaterThan(0);

      // Reset password
      await request.post('/api/auth/forgot-password').send({
        email: user.email,
      });

      const newPassword = 'NewPassword456';
      await request.post('/api/auth/reset-password').send({
        token: await getPasswordResetToken(user._id),
        newPassword,
      });

      const refreshTokensAfter = await getRefreshTokens(user._id);
      expect(refreshTokensAfter.length).toBe(0);

      // Old access token should still work (short-lived, may not be expired yet)
      // but refresh should fail
      const refreshRes = await request
        .post('/api/auth/refresh')
        .set('Authorization', `Bearer ${accessToken}`);

      // POST /refresh doesn't require access token in header, uses cookie instead
      // So this test checks that the refresh token is revoked
      // Let's test via login + refresh flow instead
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('should issue new access token and rotate refresh token', async () => {
      const { user, email, password } = await registerUser({
        email: 'refresh@example.com',
      });
      await verifyUser(user._id);

      const loginRes = await request.post('/api/auth/login').send({
        email,
        password,
      });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.accessToken).toBeDefined();

      // Call refresh
      const refreshRes = await request
        .post('/api/auth/refresh')
        .set('Cookie', loginRes.headers['set-cookie'].join(';'));

      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body.accessToken).toBeDefined();
      // Verify new refresh token cookie is set (token rotation)
      expect(refreshRes.headers['set-cookie']).toBeDefined();
      // Verify refresh cookie contains refreshToken
      const refreshCookie = refreshRes.headers['set-cookie'].join(';');
      expect(refreshCookie).toContain('refreshToken=');
    });

    it('should reject missing/invalid refresh token with 401 REFRESH_INVALID', async () => {
      const res = await request.post('/api/auth/refresh');

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('REFRESH_INVALID');
    });
  });

  describe('POST /api/organizations', () => {
    it('should reject unverified user with 403 EMAIL_NOT_VERIFIED', async () => {
      const { user, password } = await registerUser({
        email: 'unverified@example.com',
      });

      const { accessToken } = await loginUser({
        email: user.email,
        password,
      });

      const res = await request
        .post('/api/organizations')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'My Org' });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('EMAIL_NOT_VERIFIED');
    });

    it('should create organization for verified user with 201', async () => {
      const { accessToken } = await registerVerifyAndLoginUser({
        email: 'verified@example.com',
      });

      const res = await request
        .post('/api/organizations')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'My Org' });

      expect(res.status).toBe(201);
      expect(res.body.organization).toHaveProperty('_id');
      expect(res.body.organization.name).toBe('My Org');
      expect(res.body.organization).toHaveProperty('slug');
      expect(res.body.organization).toHaveProperty('plan', 'free');
      expect(res.body.organization).toHaveProperty('planLimits');
      expect(res.body.organization.planLimits).toEqual({
        maxProjects: 3,
        maxMembers: 5,
        storageMb: 500,
      });
    });

    it('should generate unique slug on name collision', async () => {
      const { accessToken: token1 } = await registerVerifyAndLoginUser({
        email: 'user1@example.com',
      });
      const { accessToken: token2 } = await registerVerifyAndLoginUser({
        email: 'user2@example.com',
      });

      const res1 = await request
        .post('/api/organizations')
        .set('Authorization', `Bearer ${token1}`)
        .send({ name: 'ACME Corp' });

      const res2 = await request
        .post('/api/organizations')
        .set('Authorization', `Bearer ${token2}`)
        .send({ name: 'ACME Corp' });

      expect(res1.status).toBe(201);
      expect(res2.status).toBe(201);
      expect(res1.body.organization.slug).toBe('acme-corp');
      expect(res2.body.organization.slug).toBe('acme-corp-2');
    });
  });

  describe('GET /api/auth/me', () => {
    it('should reject request without token with 401 UNAUTHORIZED', async () => {
      const res = await request.get('/api/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('UNAUTHORIZED');
    });

    it('should return user and empty organizations for user without org', async () => {
      const { user, accessToken } = await registerVerifyAndLoginUser({
        email: 'noorg@example.com',
      });

      const res = await request
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.user._id).toBe(user._id);
      expect(res.body.user.name).toBe(user.name);
      expect(res.body.user.email).toBe(user.email);
      expect(res.body.organizations).toEqual([]);
      expect(res.body.user).not.toHaveProperty('passwordHash');
      expect(res.body.user).not.toHaveProperty('password');
    });

    it('should return user and organizations after creating org', async () => {
      const { user, accessToken, organization } = await completeOnboarding({
        email: 'withorg@example.com',
      });

      const res = await request
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.user._id).toBe(user._id);
      expect(res.body.organizations).toHaveLength(1);

      const org = res.body.organizations[0];
      expect(org._id).toBe(organization._id);
      expect(org.name).toBe(organization.name);
      expect(org.slug).toBe(organization.slug);
      expect(org.role).toBe('owner');
      expect(org.plan).toBe('free');
      expect(org.planLimits).toEqual({
        maxProjects: 3,
        maxMembers: 5,
        storageMb: 500,
      });
    });
  });

  describe('Security — no password in responses', () => {
    it('should never return password or passwordHash in any auth endpoint', async () => {
      const { user, email, password } = await registerUser({
        email: 'secure@example.com',
      });

      // Check register response
      const registerCheck = (body) => {
        expect(body).not.toHaveProperty('password');
        expect(body).not.toHaveProperty('passwordHash');
        if (body.user) {
          expect(body.user).not.toHaveProperty('password');
          expect(body.user).not.toHaveProperty('passwordHash');
        }
      };

      // register
      const registerRes = await request.post('/api/auth/register').send({
        name: 'Another User',
        email: 'another@example.com',
        password: 'SecurePass123',
      });
      registerCheck(registerRes.body);

      // verify and login
      await verifyUser(user._id);
      const loginRes = await request.post('/api/auth/login').send({
        email,
        password,
      });
      registerCheck(loginRes.body);

      // /me endpoint
      const meRes = await request
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${loginRes.body.accessToken}`);
      registerCheck(meRes.body);

      // refresh
      const refreshRes = await request
        .post('/api/auth/refresh')
        .set('Cookie', loginRes.headers['set-cookie'].join(';'));
      registerCheck(refreshRes.body);
    });
  });

  describe('POST /api/auth/resend-verification', () => {
    it('should respond with 200 and generic message for unverified email', async () => {
      const { user } = await registerUser({ email: 'resend@example.com' });

      const res = await request.post('/api/auth/resend-verification').send({
        email: user.email,
      });

      expect(res.status).toBe(200);
      expect(res.body.message).toContain('email terdaftar');
    });

    it('should respond with IDENTICAL message for verified/nonexistent email (anti-enumeration)', async () => {
      const { user } = await registerUser({ email: 'resend2@example.com' });
      await verifyUser(user._id);

      const verifiedRes = await request
        .post('/api/auth/resend-verification')
        .send({
          email: user.email,
        });

      const nonexistentRes = await request
        .post('/api/auth/resend-verification')
        .send({
          email: 'nonexistent@example.com',
        });

      expect(verifiedRes.status).toBe(200);
      expect(nonexistentRes.status).toBe(200);
      expect(verifiedRes.body.message).toBe(nonexistentRes.body.message);
    });

    it('should create new verification token for unverified user', async () => {
      const { user } = await registerUser({ email: 'resend3@example.com' });

      const tokenBefore = await EmailVerificationToken.findOne({
        userId: user._id,
        usedAt: null,
      });

      await request.post('/api/auth/resend-verification').send({
        email: user.email,
      });

      const tokenAfter = await EmailVerificationToken.findOne({
        userId: user._id,
        usedAt: null,
      });

      expect(tokenBefore).toBeTruthy();
      expect(tokenAfter).toBeTruthy();
      expect(tokenAfter.token).not.toBe(tokenBefore.token);
    });
  });
});
