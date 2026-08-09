import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import { resetPassword } from '../services/authService';
import { validatePassword } from '../lib/validators';

/**
 * PRD Fitur 01 §4.5 step 4-6: reached via /reset-password?token=xxx from the
 * email link. §5.6 covers a token already used -> backend returns 400
 * TOKEN_INVALID_OR_EXPIRED, which we surface with a link back to request a
 * fresh one.
 */
export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();

  const [form, setForm] = useState({ newPassword: '', confirmPassword: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDone, setIsDone] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function validate() {
    const errors = {};
    const passwordError = validatePassword(form.newPassword);
    if (passwordError) errors.newPassword = passwordError;
    if (form.confirmPassword !== form.newPassword) {
      errors.confirmPassword = 'Konfirmasi password tidak cocok';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError(null);
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      await resetPassword({ token, newPassword: form.newPassword });
      setIsDone(true);
    } catch (error) {
      const status = error.response?.status;
      const code = error.response?.data?.error;
      if (status === 400 || code === 'TOKEN_INVALID_OR_EXPIRED') {
        setServerError('Link sudah tidak berlaku. Minta link reset password yang baru.');
      } else {
        setServerError('Terjadi kesalahan. Silakan coba lagi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!token) {
    return (
      <AuthLayout title="Link tidak lengkap" subtitle="Token reset tidak ditemukan">
        <Alert variant="danger">Link reset password tidak valid. Minta link baru dari halaman lupa password.</Alert>
        <Link to="/forgot-password" className="mt-6 block">
          <Button variant="secondary">Ke halaman lupa password</Button>
        </Link>
      </AuthLayout>
    );
  }

  if (isDone) {
    return (
      <AuthLayout title="Password berhasil diubah" subtitle="Semua sesi lain sudah keluar otomatis">
        <Alert variant="success">
          Password kamu sudah diperbarui. Silakan masuk kembali dengan password baru.
        </Alert>
        <Button className="mt-6" onClick={() => navigate('/login', { replace: true })}>
          Ke halaman login
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Buat password baru" subtitle="Minimal 8 karakter, 1 huruf besar, 1 angka">
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        {serverError && (
          <Alert variant="danger">
            {serverError}{' '}
            <Link to="/forgot-password" className="font-medium text-accent hover:text-accent-hover">
              Minta link baru
            </Link>
          </Alert>
        )}

        <FormField
          id="newPassword"
          name="newPassword"
          label="Password baru"
          type="password"
          autoComplete="new-password"
          value={form.newPassword}
          onChange={handleChange}
          error={fieldErrors.newPassword}
        />
        <FormField
          id="confirmPassword"
          name="confirmPassword"
          label="Konfirmasi password baru"
          type="password"
          autoComplete="new-password"
          value={form.confirmPassword}
          onChange={handleChange}
          error={fieldErrors.confirmPassword}
        />

        <Button type="submit" isLoading={isSubmitting} className="mt-2">
          Simpan password baru
        </Button>
      </form>
    </AuthLayout>
  );
}
