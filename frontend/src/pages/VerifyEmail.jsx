import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import { resendVerificationEmail, verifyEmail } from '../services/authService';
import { isValidEmail } from '../lib/validators';

/**
 * PRD Fitur 01 §4.2: user lands here from an email link shaped like
 * /verify-email?token=xxx, we read the token and call
 * GET /api/auth/verify-email/:token. §5.4 covers the expired-token case:
 * show an error state with a "resend verification email" affordance.
 */
export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [status, setStatus] = useState(token ? 'verifying' : 'missing-token');
  const [resendEmail, setResendEmail] = useState('');
  const [resendState, setResendState] = useState('idle'); // idle | sending | sent | error

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    (async () => {
      try {
        await verifyEmail(token);
        if (!cancelled) setStatus('verified');
      } catch {
        if (!cancelled) setStatus('expired-or-invalid');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleResend(event) {
    event.preventDefault();
    if (!isValidEmail(resendEmail)) return;
    setResendState('sending');
    try {
      await resendVerificationEmail(resendEmail.trim());
      setResendState('sent');
    } catch {
      setResendState('error');
    }
  }

  if (status === 'verifying') {
    return (
      <AuthLayout title="Memverifikasi email…" subtitle="Mohon tunggu sebentar">
        <div className="space-y-3">
          <div className="h-3 w-full animate-pulse rounded bg-bg-subtle" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-bg-subtle" />
        </div>
      </AuthLayout>
    );
  }

  if (status === 'verified') {
    return (
      <AuthLayout title="Email terverifikasi" subtitle="Akunmu sudah aktif">
        <Alert variant="success">Email berhasil diverifikasi. Sekarang kamu bisa membuat organisasi.</Alert>
        <Link to="/login" className="mt-6 block">
          <Button>Lanjut ke login</Button>
        </Link>
      </AuthLayout>
    );
  }

  if (status === 'missing-token') {
    return (
      <AuthLayout title="Link tidak lengkap" subtitle="Token verifikasi tidak ditemukan">
        <Alert variant="danger">
          Link verifikasi tidak valid. Pastikan kamu membuka link lengkap dari email yang kami kirim.
        </Alert>
        <Link to="/login" className="mt-6 block">
          <Button variant="secondary">Ke halaman login</Button>
        </Link>
      </AuthLayout>
    );
  }

  // status === 'expired-or-invalid'
  return (
    <AuthLayout title="Link sudah tidak berlaku" subtitle="Token verifikasi kedaluwarsa atau tidak valid">
      <Alert variant="danger">
        Link verifikasi ini sudah kedaluwarsa (berlaku 24 jam) atau sudah pernah dipakai. Minta link
        baru di bawah ini.
      </Alert>

      {resendState === 'sent' ? (
        <Alert variant="success" className="mt-4">
          Jika email tersebut terdaftar, kami sudah mengirim link verifikasi baru.
        </Alert>
      ) : (
        <form className="mt-4 space-y-4" onSubmit={handleResend} noValidate>
          <FormField
            id="resend-email"
            label="Email"
            type="email"
            autoComplete="email"
            value={resendEmail}
            onChange={(event) => setResendEmail(event.target.value)}
            placeholder="you@example.com"
          />
          {resendState === 'error' && (
            <Alert variant="danger">Gagal mengirim ulang. Coba lagi sebentar lagi.</Alert>
          )}
          <Button type="submit" isLoading={resendState === 'sending'}>
            Kirim ulang email verifikasi
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
