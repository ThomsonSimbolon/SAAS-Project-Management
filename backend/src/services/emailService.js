import { Resend } from 'resend';
import nodemailer from 'nodemailer';

/**
 * Multi-provider Email Service — supports Nodemailer (SMTP/Gmail/SendGrid/Custom)
 * and Resend SDK. Falls back to console logging when neither provider is configured.
 */

function buildSmtpTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  if (!host || !user) return null;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

function buildResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || apiKey.includes('dummy') || apiKey === 're_changeme') return null;
  return new Resend(apiKey);
}

const smtpTransporter = buildSmtpTransporter();
const resendClient = buildResendClient();
const MAIL_FROM = process.env.MAIL_FROM || 'ProjectFlow <no-reply@example.com>';

/**
 * @param {{ to: string, subject: string, html: string }} params
 */
async function sendEmail({ to, subject, html }) {
  if (smtpTransporter) {
    try {
      const info = await smtpTransporter.sendMail({
        from: MAIL_FROM,
        to,
        subject,
        html,
      });
      return { id: info.messageId, provider: 'smtp' };
    } catch (err) {
      console.error('[emailService] Failed to send email via SMTP (Nodemailer):', err);
      throw err;
    }
  }

  if (resendClient) {
    try {
      const res = await resendClient.emails.send({ from: MAIL_FROM, to, subject, html });
      return { id: res.data?.id || res.id, provider: 'resend' };
    } catch (err) {
      console.error('[emailService] Failed to send email via Resend:', err);
      throw err;
    }
  }

  console.log(
    `[emailService] Neither SMTP nor RESEND_API_KEY configured — logging email to console:\n` +
      `  To: ${to}\n  Subject: ${subject}\n  Body:\n${html}`
  );
  return { id: 'dev-noop', provider: 'console' };
}

function renderBaseEmailTemplate({ title, subtitle, content, ctaLabel, ctaUrl, footerNote }) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f5f7; color: #1e1e24;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f4f5f7; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 560px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.05); border: 1px solid #e2e8f0;">
          <!-- Header Bar -->
          <tr>
            <td style="background-color: #4f46e5; padding: 32px 40px; text-align: center;">
              <h1 style="color: #ffffff; font-size: 24px; font-weight: 800; margin: 0; letter-spacing: -0.5px;">ProjectFlow</h1>
              <p style="color: #e0e7ff; font-size: 13px; margin: 6px 0 0 0;">SaaS Project Management Platform</p>
            </td>
          </tr>
          <!-- Body Content -->
          <tr>
            <td style="padding: 40px; text-align: left;">
              <h2 style="color: #0f172a; font-size: 20px; font-weight: 700; margin: 0 0 12px 0;">${title}</h2>
              <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 24px 0;">${subtitle}</p>
              
              <div style="background-color: #f8fafc; border-left: 4px solid #4f46e5; padding: 16px 20px; border-radius: 8px; margin-bottom: 28px;">
                <p style="color: #334155; font-size: 14px; line-height: 1.6; margin: 0;">${content}</p>
              </div>

              ${ctaUrl ? `
              <div style="text-align: center; margin: 32px 0;">
                <a href="${ctaUrl}" style="display: inline-block; background-color: #4f46e5; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; padding: 14px 32px; border-radius: 10px; box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);">
                  ${ctaLabel}
                </a>
              </div>
              <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0 0 8px 0;">Atau salin link berikut ke browser Anda:</p>
              <p style="font-size: 12px; color: #4f46e5; word-break: break-all; text-align: center; margin: 0;">${ctaUrl}</p>
              ` : ''}

              ${footerNote ? `<p style="font-size: 12px; color: #64748b; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px;">${footerNote}</p>` : ''}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 20px 40px; text-align: center; border-top: 1px solid #f1f5f9;">
              <p style="color: #94a3b8; font-size: 12px; margin: 0;">© 2026 ProjectFlow SaaS. Hak cipta dilindungi undang-undang.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * @param {string} to
 * @param {string} rawToken
 */
export async function sendVerificationEmail(to, rawToken) {
  const url = `${process.env.APP_URL}/verify-email?token=${rawToken}`;
  return sendEmail({
    to,
    subject: 'Verifikasi Email Akun ProjectFlow Anda',
    html: renderBaseEmailTemplate({
      title: 'Verifikasi Alamat Email Anda',
      subtitle: 'Terima kasih telah mendaftar di ProjectFlow. Silakan konfirmasi alamat email Anda untuk mengaktifkan akun.',
      content: 'Klik tombol di bawah ini untuk memverifikasi email Anda. Link ini berlaku selama <b>24 jam</b>.',
      ctaLabel: 'Verifikasi Email Saya',
      ctaUrl: url,
      footerNote: 'Jika Anda tidak membuat akun di ProjectFlow, silakan abaikan email ini.',
    }),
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
    subject: 'Permintaan Reset Password ProjectFlow',
    html: renderBaseEmailTemplate({
      title: 'Atur Ulang Password Anda',
      subtitle: 'Kami menerima permintaan untuk mengaktifkan kembali / mengatur ulang password akun ProjectFlow Anda.',
      content: 'Klik tombol di bawah ini untuk membuat password baru. Link ini berlaku selama <b>1 jam</b>.',
      ctaLabel: 'Atur Ulang Password',
      ctaUrl: url,
      footerNote: 'Jika Anda tidak meminta pengaturan ulang password, akun Anda tetap aman dan Anda dapat mengabaikan email ini.',
    }),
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
  const url = `${process.env.APP_URL}/invitations/${rawToken}`;
  return sendEmail({
    to,
    subject: `${inviterName} mengundang Anda bergabung ke ${orgName}`,
    html: renderBaseEmailTemplate({
      title: `Undangan Bergabung ke Organisasi`,
      subtitle: `Anda mendapatkan undangan untuk berkolaborasi dalam tim.`,
      content: `<b>${inviterName}</b> mengundang Anda untuk bergabung ke organisasi <b>${orgName}</b> sebagai peran <b>${role.toUpperCase()}</b>. Link undangan ini berlaku selama <b>7 hari</b>.`,
      ctaLabel: 'Lihat & Terima Undangan',
      ctaUrl: url,
      footerNote: 'Jika Anda tidak mengenali pengirim atau organisasi ini, silakan abaikan email undangan ini.',
    }),
  });
}

export default { sendVerificationEmail, sendPasswordResetEmail, sendInvitationEmail };
