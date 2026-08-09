import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import { useAuth } from '../hooks/useAuth';
import { createOrganization } from '../services/authService';

/**
 * PRD Fitur 01 §4.4 onboarding wizard. Single-step per the API contract
 * (only `name` is accepted — slug/plan/limits are server-generated), styled
 * as a wizard step ("Langkah 1 dari 1") so it fits the same visual pattern
 * a future multi-step onboarding could extend.
 *
 * §5.3: creating an org before email verification is blocked server-side
 * with 403 EMAIL_NOT_VERIFIED. `user.emailVerifiedAt` is always known here —
 * useAuth.jsx hydrates `user` from `GET /api/auth/me` right after login and
 * right after mount-time silent refresh (CLAUDE.md §6a) — so the banner
 * below reflects the real state instead of only appearing after a guessed
 * 403. The 403 handling in the catch block stays as a defense-in-depth
 * backstop (e.g. a race where verification status changed mid-session).
 */
export default function CreateOrganization() {
  const { user, setHasOrganization, setOrganization } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [fieldError, setFieldError] = useState(null);
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isKnownUnverified = user && !user.emailVerifiedAt;

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError(null);

    if (!name.trim()) {
      setFieldError('Nama organisasi wajib diisi');
      return;
    }
    setFieldError(null);

    setIsSubmitting(true);
    try {
      const data = await createOrganization({ name: name.trim() });
      setHasOrganization(true);
      // Cache orgId/name immediately (PRD Fitur 04's Settings > Members
      // needs it, and the login contract never returns it later — see
      // src/hooks/useResolvedOrgId.js).
      if (data.organization) setOrganization(data.organization);
      navigate('/dashboard', { replace: true });
    } catch (error) {
      const status = error.response?.status;
      const code = error.response?.data?.error;
      if (status === 403 || code === 'EMAIL_NOT_VERIFIED') {
        setServerError('Verifikasi email terlebih dahulu sebelum membuat organisasi.');
      } else {
        setServerError('Gagal membuat organisasi. Silakan coba lagi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Buat organisasi" subtitle="Langkah 1 dari 1 — beri nama workspace timmu">
      {isKnownUnverified && (
        <Alert variant="warning" className="mb-4">
          Verifikasi email kamu dulu untuk bisa membuat organisasi. Cek inbox untuk link
          verifikasi.
        </Alert>
      )}

      {serverError && <Alert variant="danger" className="mb-4">{serverError}</Alert>}

      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <FormField
          id="orgName"
          label="Nama organisasi"
          type="text"
          placeholder="Acme Inc."
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldError}
          disabled={isKnownUnverified}
        />
        <p className="text-xs text-text-muted">
          URL organisasi akan dibuat otomatis dari nama ini (mis. "Acme Inc." → acme-inc).
        </p>

        <Button type="submit" isLoading={isSubmitting} disabled={isKnownUnverified} className="mt-2">
          Buat organisasi
        </Button>
      </form>
    </AuthLayout>
  );
}
