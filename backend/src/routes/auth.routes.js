import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

/**
 * Blanket rate limiter for all /api/auth/* endpoints (acceptance criteria:
 * "Semua endpoint auth punya rate limiting"). This is IP-based and separate
 * from the per-email login lockout in utils/loginAttemptTracker.js, which
 * implements the specific brute-force rule in PRD Fitur 01 §5.7.
 *
 * Skipped in test mode (NODE_ENV=test) to avoid blocking multiple test
 * requests from the same IP (localhost). Per-email brute-force protection
 * (loginAttemptTracker) is tested separately and is always active.
 */
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'TOO_MANY_REQUESTS' },
  skip: () => process.env.NODE_ENV === 'test',
});

router.use(authRateLimiter);

router.post('/register', authController.register);
router.get('/verify-email/:token', authController.verifyEmail);
router.post('/login', authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);
// PRD §5.4 "kirim ulang email verifikasi" — not in §6's original contract
// table, but required by the edge-case spec and already called by the
// frontend (src/services/authService.js). Covered by this router's
// blanket rate limiter above.
router.post('/resend-verification', authController.resendVerification);

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

// GET /api/auth/me — identity + org-resolution endpoint (CLAUDE.md §8a).
router.get('/me', authenticate, authController.me);
router.patch('/profile', authenticate, authController.updateProfile);
router.patch('/password', authenticate, authController.changePassword);
router.post('/profile/avatar', authenticate, avatarUpload.single('avatar'), authController.updateAvatar);

export default router;
