import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, ArrowRight, AlertCircle } from 'lucide-react';
import AuthLayout from '../components/AuthLayout';
import { useAuth } from '../hooks/useAuth';
import { isValidEmail } from '../lib/validators';

/**
 * PRD Fitur 01 §4.3 Login flow. On success, redirects based on
 * `hasOrganization` from the response: no org -> onboarding wizard,
 * has org -> app home. Error copy deliberately stays generic for 401
 * ("email atau password salah") to avoid leaking which part was wrong.
 */
export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
  }

  function validate() {
    const errors = {};
    if (!isValidEmail(form.email)) {
      errors.email = 'Format email tidak valid';
    }
    if (!form.password) {
      errors.password = 'Password wajib diisi';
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
      const data = await login({ email: form.email.trim(), password: form.password });
      const redirectTo = location.state?.from?.pathname;
      if (redirectTo?.startsWith('/invitations/')) {
        navigate(redirectTo, { replace: true });
      } else if (!data.hasOrganization) {
        navigate('/onboarding/organization', { replace: true });
      } else {
        navigate(redirectTo || '/dashboard', { replace: true });
      }
    } catch (error) {
      const status = error.response?.status;
      const data = error.response?.data;
      if (status === 401) {
        setServerError('Email atau password salah. Periksa kembali data Anda.');
      } else if (status === 429) {
        const retryAfter = data?.retryAfter;
        setServerError(
          retryAfter
            ? `Terlalu banyak percobaan. Coba lagi dalam ${retryAfter} detik.`
            : 'Terlalu banyak percobaan gagal. Coba lagi dalam beberapa menit.'
        );
      } else {
        setServerError('Terjadi kesalahan. Silakan coba lagi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Selamat Datang Kembali"
      subtitle="Masuk ke akun Anda untuk melanjutkan"
      footer={
        <>
          Belum punya akun?{' '}
          <Link to="/register" className="auth-footer-link">
            Daftar gratis
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="auth-form">
        {/* Server error banner */}
        {serverError && (
          <div className="auth-alert auth-alert-danger" role="alert">
            <AlertCircle size={16} strokeWidth={2} />
            {serverError}
          </div>
        )}

        {/* Email field */}
        <div className="auth-field">
          <label htmlFor="login-email" className="auth-label">
            Alamat Email
          </label>
          <div className="auth-input-wrapper">
            <span className="auth-input-icon">
              <Mail size={16} strokeWidth={2} />
            </span>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={handleChange}
              placeholder="nama@email.com"
              className={`auth-input auth-input-icon-left ${fieldErrors.email ? 'auth-input-error' : ''}`}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
            />
          </div>
          {fieldErrors.email && (
            <p id="login-email-error" className="auth-field-error">
              <AlertCircle size={12} strokeWidth={2.5} />
              {fieldErrors.email}
            </p>
          )}
        </div>

        {/* Password field */}
        <div className="auth-field">
          <div className="auth-label-row">
            <label htmlFor="login-password" className="auth-label">
              Password
            </label>
            <Link to="/forgot-password" className="auth-label-link">
              Lupa password?
            </Link>
          </div>
          <div className="auth-input-wrapper">
            <span className="auth-input-icon">
              <Lock size={16} strokeWidth={2} />
            </span>
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={form.password}
              onChange={handleChange}
              placeholder="Masukkan password"
              className={`auth-input auth-input-icon-both ${fieldErrors.password ? 'auth-input-error' : ''}`}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
            />
            <button
              type="button"
              className="auth-toggle-password"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
            >
              {showPassword
                ? <EyeOff size={16} strokeWidth={2} />
                : <Eye size={16} strokeWidth={2} />
              }
            </button>
          </div>
          {fieldErrors.password && (
            <p id="login-password-error" className="auth-field-error">
              <AlertCircle size={12} strokeWidth={2.5} />
              {fieldErrors.password}
            </p>
          )}
        </div>

        {/* Submit button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="auth-submit-btn"
        >
          {isSubmitting ? (
            <>
              <span className="auth-spinner" aria-hidden="true" />
              Memproses...
            </>
          ) : (
            <>
              Masuk
              <ArrowRight size={16} strokeWidth={2.5} />
            </>
          )}
        </button>
      </form>
    </AuthLayout>
  );
}
