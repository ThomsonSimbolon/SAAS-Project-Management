import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import * as invitationService from '../services/invitationService';
import { ROLE_LABELS } from '../lib/rbac';

const ERROR_COPY = {
  INVITATION_EXPIRED: {
    title: 'Undangan sudah kedaluwarsa',
    message: 'Link undangan ini sudah lewat masa berlakunya (7 hari). Minta admin organisasi mengirim undangan baru.',
  },
  INVITATION_REVOKED: {
    title: 'Undangan sudah dibatalkan',
    message: 'Undangan ini sudah dibatalkan oleh admin organisasi dan tidak berlaku lagi.',
  },
  INVITATION_NOT_FOUND: {
    title: 'Undangan tidak ditemukan',
    message: 'Link undangan ini tidak valid. Pastikan kamu membuka link lengkap dari email yang kamu terima.',
  },
  ORG_FULL_AT_ACCEPT_TIME: {
    title: 'Organisasi sudah penuh',
    message:
      'Kuota member organisasi ini sudah tercapai sesaat sebelum kamu bergabung. Admin organisasi sudah diberi tahu — hubungi mereka untuk upgrade plan atau kosongkan slot.',
  },
  DEFAULT: {
    title: 'Terjadi kesalahan',
    message: 'Gagal memuat undangan ini. Coba muat ulang halaman.',
  },
};

/**
 * Accept Invitation (PRD-Fitur-04 §4.2). Handles all three branches from the
 * PRD: no account yet, has an account but logged out, already logged in
 * (matching or mismatched email) — plus the expired/revoked/org-full edge
 * cases (§7.3-§7.5).
 *
 * KNOWN GAP: GET /api/invitations/:token's contract (§8) returns
 * `{ orgName, role, invitedByName, emailMatches }` — it does NOT return the
 * invited email address itself, only whether it matches the *currently
 * authenticated* user. That means the "belum punya akun -> register dengan
 * email prefilled" step in §4.2.3a can't be wired end-to-end from this page
 * alone: we forward to /register without an email value. Register.jsx does
 * support a `?email=` query param (for when this gap closes / other call
 * sites), but AcceptInvitation has no value to pass it.
 */
export default function AcceptInvitation() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, isInitializing, logout } = useAuth();
  const { showToast } = useToast();

  const [status, setStatus] = useState('loading'); // loading | error | ready
  const [errorCode, setErrorCode] = useState(null);
  const [invitation, setInvitation] = useState(null);
  const [isAccepting, setIsAccepting] = useState(false);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (isInitializing) return; // wait for the silent refresh so emailMatches reflects the real session
    let cancelled = false;

    invitationService
      .getInvitation(token)
      .then((data) => {
        if (cancelled) return;
        setInvitation(data);
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorCode(err.response?.data?.error || 'DEFAULT');
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [token, isInitializing]);

  async function handleAccept() {
    setIsAccepting(true);
    try {
      await invitationService.acceptInvitation(token);
      showToast('Undangan diterima. Selamat bergabung!', { variant: 'success' });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const code = err.response?.data?.error || 'DEFAULT';
      setErrorCode(code);
      setStatus('error');
    } finally {
      setIsAccepting(false);
    }
  }

  async function handleLogoutAndRetry() {
    await logout();
    navigate('/login', { replace: true, state: { from: { pathname: `/invitations/${token}` } } });
  }

  async function handleResend() {
    setIsResending(true);
    try {
      await invitationService.resendInvitation(token);
      showToast('Undangan baru telah dikirim ke email kamu', { variant: 'success' });
    } catch (err) {
      const message = err.response?.data?.message || 'Gagal mengirim ulang undangan';
      showToast(message, { variant: 'error' });
    } finally {
      setIsResending(false);
    }
  }

  if (isInitializing || status === 'loading') {
    return (
      <AuthLayout title="Memuat undangan…" subtitle="Mohon tunggu sebentar">
        <div className="space-y-3">
          <div className="h-3 w-full animate-pulse rounded bg-bg-subtle" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-bg-subtle" />
        </div>
      </AuthLayout>
    );
  }

  if (status === 'error') {
    const copy = ERROR_COPY[errorCode] || ERROR_COPY.DEFAULT;
    return (
      <AuthLayout title={copy.title} subtitle="Undangan organisasi">
        <Alert variant="danger">{copy.message}</Alert>
        {errorCode === 'INVITATION_EXPIRED' && (
          <Button
            variant="secondary"
            className="mt-4"
            onClick={handleResend}
            isLoading={isResending}
          >
            Minta invite ulang
          </Button>
        )}
        <Button variant="secondary" className="mt-3" onClick={() => navigate('/')}>
          Ke halaman utama
        </Button>
      </AuthLayout>
    );
  }

  const roleLabel = ROLE_LABELS[invitation.role] || invitation.role;

  return (
    <AuthLayout title="Undangan bergabung" subtitle={`${invitation.invitedByName} mengundangmu`}>
      <div className="space-y-4">
        <div className="rounded-md border border-border bg-bg-subtle px-4 py-3 text-sm">
          <p>
            Kamu diundang bergabung ke <strong>{invitation.orgName}</strong> sebagai{' '}
            <strong>{roleLabel}</strong>.
          </p>
        </div>

        {!isAuthenticated && (
          <div className="space-y-3">
            <p className="text-sm text-text-muted">Masuk atau daftar dulu untuk menerima undangan ini.</p>
            <Button
              onClick={() =>
                navigate('/login', { state: { from: { pathname: `/invitations/${token}` } } })
              }
            >
              Sudah punya akun — Masuk
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                navigate('/register', { state: { from: { pathname: `/invitations/${token}` } } })
              }
            >
              Belum punya akun — Daftar
            </Button>
          </div>
        )}

        {isAuthenticated && invitation.emailMatches === false && (
          <div className="space-y-3">
            <Alert variant="warning">
              Undangan ini untuk email lain. Silakan keluar lalu masuk/daftar dengan email yang benar-benar
              diundang.
            </Alert>
            <Button variant="secondary" onClick={handleLogoutAndRetry}>
              Keluar &amp; ganti akun
            </Button>
          </div>
        )}

        {isAuthenticated && invitation.emailMatches !== false && (
          <Button onClick={handleAccept} isLoading={isAccepting}>
            Accept Invitation
          </Button>
        )}
      </div>
    </AuthLayout>
  );
}
