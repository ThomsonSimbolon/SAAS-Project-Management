import { z } from 'zod';
import * as authService from '../services/auth.service.js';

/**
 * Controllers only parse req, call the service, and shape res.json() —
 * no business logic here (CLAUDE.md §4).
 */

const REFRESH_COOKIE_NAME = 'refreshToken';
const REFRESH_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari

const passwordSchema = z
  .string()
  .min(8, 'Password minimal 8 karakter')
  .regex(/[A-Z]/, 'Password harus mengandung minimal 1 huruf besar')
  .regex(/[0-9]/, 'Password harus mengandung minimal 1 angka');

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi'),
  email: z.string().trim().email('Format email tidak valid'),
  password: passwordSchema,
});

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
});

const resendVerificationSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Token wajib diisi'),
  newPassword: passwordSchema,
});

function refreshCookieOptions() {
  return {
    httpOnly: true,
    // Secure cookies are rejected by browsers on non-HTTPS origins, which
    // would break local dev (frontend served over http://localhost:5173).
    // Always secure in production, where the app is served over HTTPS.
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
    path: '/api/auth',
  };
}

export async function register(req, res, next) {
  try {
    const { name, email, password } = registerSchema.parse(req.body);
    const user = await authService.registerUser({ name, email, password });
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function verifyEmail(req, res, next) {
  try {
    const { token } = req.params;
    await authService.verifyEmail(token);
    res.status(200).json({ verified: true });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const { accessToken, refreshToken, user, hasOrganization } = await authService.loginUser({
      email,
      password,
    });

    res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
    res.status(200).json({ accessToken, user, hasOrganization });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const { accessToken, refreshToken } = await authService.refreshAccessToken(rawRefreshToken);

    res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
    res.status(200).json({ accessToken });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await authService.logoutUser(rawRefreshToken);

    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    await authService.forgotPassword(email);

    // Always generic — never reveal whether the email is registered.
    res.status(200).json({ message: 'Jika email terdaftar, link reset telah dikirim' });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, newPassword } = resetPasswordSchema.parse(req.body);
    await authService.resetPassword({ token, newPassword });
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/auth/me — see services/auth.service.js's getMe for why this
 * endpoint exists (identity + org-resolution gap, documented in CLAUDE.md).
 * Protected by `authenticate()` in routes/auth.routes.js; `req.user.id`
 * comes from the verified access token, never from client input.
 */
export async function me(req, res, next) {
  try {
    const result = await authService.getMe(req.user.id);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/resend-verification — PRD §5.4. See
 * services/auth.service.js's resendVerificationEmail for the
 * anti-enumeration rationale (always a generic 200, same wording style as
 * forgotPassword's response).
 */
export async function resendVerification(req, res, next) {
  try {
    const { email } = resendVerificationSchema.parse(req.body);
    await authService.resendVerificationEmail(email);

    res.status(200).json({ message: 'Jika email terdaftar dan belum terverifikasi, kami kirim link verifikasi baru' });
  } catch (err) {
    next(err);
  }
}

const updateProfileSchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(100),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Password saat ini wajib diisi'),
  newPassword: z.string().min(8, 'Password baru minimal 8 karakter'),
});

export async function updateProfile(req, res, next) {
  try {
    const { name } = updateProfileSchema.parse(req.body);
    const user = await authService.updateProfile({ userId: req.user.id, name });
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    await authService.changePassword({ userId: req.user.id, currentPassword, newPassword });
    res.status(200).json({ success: true, message: 'Password berhasil diperbarui' });
  } catch (err) {
    next(err);
  }
}

export async function updateAvatar(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'FILE_REQUIRED', message: 'File foto profil wajib diunggah' });
    }
    const user = await authService.updateAvatar({
      userId: req.user.id,
      fileName: req.file.originalname,
      buffer: req.file.buffer,
    });
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}
