import { Resend } from 'resend';

/**
 * Thin wrapper around Resend. Falls back to a console-logging no-op when
 * RESEND_API_KEY is missing/dummy, so local dev (`npm run dev:mem`) and CI
 * never need a real API key to exercise the register/verify/reset flows.
 */

function isDummyKey(key) {
  return !key || key.trim() === '' || key.includes('dummy') || key === 're_changeme';
}

function buildClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (isDummyKey(apiKey)) return null;
  return new Resend(apiKey);
}

const resendClient = buildClient();
const MAIL_FROM = process.env.MAIL_FROM || 'SaaS PM <no-reply@example.com>';

/**
 * @param {{ to: string, subject: string, html: string }} params
 */
async function sendEmail({ to, subject, html }) {
  if (!resendClient) {
    console.log(
      `[emailService] RESEND_API_KEY not configured — logging email instead of sending.\n` +
        `  To: ${to}\n  Subject: ${subject}\n  Body:\n${html}`
    );
    return { id: 'dev-noop' };
  }

  try {
    return await resendClient.emails.send({ from: MAIL_FROM, to, subject, html });
  } catch (err) {
    // Never let a transient email-provider failure break the calling flow
    // (registration/password-reset should still succeed) — log and rethrow
    // so the caller can decide whether to swallow it.
    console.error('[emailService] Failed to send email:', err);
    throw err;
  }
}

/**
 * @param {string} to
 * @param {string} rawToken
 */
export async function sendVerificationEmail(to, rawToken) {
  const url = `${process.env.APP_URL}/verify-email?token=${rawToken}`;
  return sendEmail({
    to,
    subject: 'Verifikasi email Anda',
    html: `<p>Klik link berikut untuk memverifikasi email Anda (berlaku 24 jam):</p><p><a href="${url}">${url}</a></p>`,
  });
}

/**
 * @param {string} to
 * @param {string} rawToken
 */
export async function sendPasswordResetEmail(to, rawToken) {
  const url = `${process.env.APP_URL}/reset-password?token=${rawToken}`;
  return sendEmail({
    to,
    subject: 'Reset password Anda',
    html: `<p>Klik link berikut untuk mengatur ulang password Anda (berlaku 1 jam):</p><p><a href="${url}">${url}</a></p>`,
  });
}

/**
 * PRD Fitur 04 §4.1.f / §10 — separate template from the verification
 * email, same provider (Resend) per Fitur 01's decision.
 * @param {string} to
 * @param {string} rawToken
 * @param {{ orgName: string, inviterName: string, role: string }} context
 */
export async function sendInvitationEmail(to, rawToken, { orgName, inviterName, role }) {
  const url = `${process.env.APP_URL}/invite/accept?token=${rawToken}`;
  return sendEmail({
    to,
    subject: `${inviterName} mengundang Anda bergabung ke ${orgName}`,
    html:
      `<p>${inviterName} mengundang Anda untuk bergabung ke organisasi <b>${orgName}</b> sebagai <b>${role}</b>.</p>` +
      `<p>Klik link berikut untuk melihat dan menerima undangan (berlaku 7 hari):</p>` +
      `<p><a href="${url}">${url}</a></p>`,
  });
}

export default { sendVerificationEmail, sendPasswordResetEmail, sendInvitationEmail };
