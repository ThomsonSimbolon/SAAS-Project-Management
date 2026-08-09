import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  User, Mail, Lock, Shield, Eye, EyeOff,
  ArrowRight, AlertCircle, MailCheck,
} from 'lucide-react';
import AuthLayout from '../components/AuthLayout';
import { register } from '../services/authService';
import { isValidEmail, validatePassword } from '../lib/validators';

/**
 * PRD Fitur 01 §4.1 Register flow:
 * name + email + password + confirm -> POST /api/auth/register -> show
 * "check your email" message. Registering never logs the user in (email is
 * unverified and org creation is blocked until verified — §5.3).
 */
export default function Register() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const prefilledEmail = searchParams.get('email') || '';
  const inviteRedirect = location.state?.from?.pathname;

  const [form, setForm] = useState({ name: '', email: prefilledEmail, password: '', confirmPassword: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
  }

  function getPasswordStrength(password) {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
  }

  const passwordStrength = getPasswordStrength(form.password);
  const strengthLabels = ['', 'Lemah', 'Cukup', 'Kuat', 'Sangat Kuat'];
  const strengthColors = ['', '#ef4444', '#f97316', '#22c55e', '#16a34a'];

  function validate() {
    const errors = {};
    if (!form.name.trim()) errors.name = 'Nama wajib diisi';
    if (!isValidEmail(form.email)) errors.email = 'Format email tidak valid';
    const passwordError = validatePassword(form.password);
    if (passwordError) errors.password = passwordError;
    if (form.confirmPassword !== form.password) errors.confirmPassword = 'Konfirmasi password tidak cocok';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError(null);
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      await register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      setIsSubmitted(true);
    } catch (error) {
      const status = error.response?.status;
      const code = error.response?.data?.error;
      if (status === 409 || code === 'EMAIL_TAKEN') {
        setFieldErrors((prev) => ({ ...prev, email: 'Email sudah terdaftar. Coba login.' }));
      } else if (status === 429) {
        setServerError('Terlalu banyak percobaan. Coba lagi beberapa saat lagi.');
      } else {
        setServerError('Terjadi kesalahan. Silakan coba lagi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  /* ---- Success state setelah register berhasil ---- */
  if (isSubmitted) {
    return (
      <AuthLayout
        title="Cek Kotak Masuk Email"
        subtitle="Verifikasi email untuk mengaktifkan akun"
      >
        <div className="auth-success-state">
          <div className="auth-success-icon">
            <MailCheck size={36} strokeWidth={1.5} />
          </div>
          <div className="auth-success-text">
            <p>Kami mengirim link verifikasi ke:</p>
            <strong>{form.email}</strong>
            <p className="auth-success-hint">
              Klik link di email tersebut untuk mengaktifkan akun Anda,
              kemudian lanjut login.
            </p>
          </div>
          {inviteRedirect && (
            <p className="auth-success-invite">
              Setelah verifikasi,{' '}
              <Link
                to="/login"
                state={{ from: { pathname: inviteRedirect } }}
                className="auth-footer-link"
              >
                login di sini
              </Link>{' '}
              untuk melanjutkan menerima undangan.
            </p>
          )}
          <button
            type="button"
            className="auth-submit-btn"
            onClick={() => (window.location.href = '/login')}
          >
            Ke halaman login
            <ArrowRight size={16} strokeWidth={2.5} />
          </button>
        </div>
      </AuthLayout>
    );
  }

  /* ---- Form register ---- */
  return (
    <AuthLayout
      title="Buat Akun Baru"
      subtitle="Bergabung dan kelola proyek tim Anda"
      footer={
        <>
          Sudah punya akun?{' '}
          <Link to="/login" className="auth-footer-link">
            Masuk sekarang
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

        {/* Nama */}
        <div className="auth-field">
          <label htmlFor="reg-name" className="auth-label">Nama Lengkap</label>
          <div className="auth-input-wrapper">
            <span className="auth-input-icon">
              <User size={16} strokeWidth={2} />
            </span>
            <input
              id="reg-name"
              name="name"
              type="text"
              autoComplete="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Nama Anda"
              className={`auth-input auth-input-icon-left ${fieldErrors.name ? 'auth-input-error' : ''}`}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? 'reg-name-error' : undefined}
            />
          </div>
          {fieldErrors.name && (
            <p id="reg-name-error" className="auth-field-error">
              <AlertCircle size={12} strokeWidth={2.5} />
              {fieldErrors.name}
            </p>
          )}
        </div>

        {/* Email */}
        <div className="auth-field">
          <label htmlFor="reg-email" className="auth-label">Alamat Email</label>
          <div className="auth-input-wrapper">
            <span className="auth-input-icon">
              <Mail size={16} strokeWidth={2} />
            </span>
            <input
              id="reg-email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={handleChange}
              placeholder="nama@email.com"
              readOnly={Boolean(prefilledEmail)}
              title={prefilledEmail ? 'Email diisi otomatis dari undangan' : undefined}
              className={`auth-input auth-input-icon-left ${fieldErrors.email ? 'auth-input-error' : ''} ${prefilledEmail ? 'auth-input-readonly' : ''}`}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'reg-email-error' : undefined}
            />
          </div>
          {fieldErrors.email && (
            <p id="reg-email-error" className="auth-field-error">
              <AlertCircle size={12} strokeWidth={2.5} />
              {fieldErrors.email}
            </p>
          )}
        </div>

        {/* Password */}
        <div className="auth-field">
          <label htmlFor="reg-password" className="auth-label">Password</label>
          <div className="auth-input-wrapper">
            <span className="auth-input-icon">
              <Lock size={16} strokeWidth={2} />
            </span>
            <input
              id="reg-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.password}
              onChange={handleChange}
              placeholder="Min. 8 karakter"
              className={`auth-input auth-input-icon-both ${fieldErrors.password ? 'auth-input-error' : ''}`}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'reg-password-error' : undefined}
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

          {/* Password strength meter */}
          {form.password && (
            <div className="auth-strength-meter">
              <div className="auth-strength-bars">
                {[1, 2, 3, 4].map((level) => (
                  <div
                    key={level}
                    className="auth-strength-bar"
                    style={{
                      backgroundColor:
                        passwordStrength >= level
                          ? strengthColors[passwordStrength]
                          : undefined,
                    }}
                  />
                ))}
              </div>
              <span
                className="auth-strength-label"
                style={{ color: strengthColors[passwordStrength] }}
              >
                {strengthLabels[passwordStrength]}
              </span>
            </div>
          )}

          {fieldErrors.password && (
            <p id="reg-password-error" className="auth-field-error">
              <AlertCircle size={12} strokeWidth={2.5} />
              {fieldErrors.password}
            </p>
          )}
        </div>

        {/* Konfirmasi Password */}
        <div className="auth-field">
          <label htmlFor="reg-confirm-password" className="auth-label">
            Konfirmasi Password
          </label>
          <div className="auth-input-wrapper">
            <span className="auth-input-icon">
              <Shield size={16} strokeWidth={2} />
            </span>
            <input
              id="reg-confirm-password"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={handleChange}
              placeholder="Ulangi password"
              className={`auth-input auth-input-icon-both ${fieldErrors.confirmPassword ? 'auth-input-error' : ''} ${
                form.confirmPassword && form.confirmPassword === form.password
                  ? 'auth-input-valid'
                  : ''
              }`}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                fieldErrors.confirmPassword ? 'reg-confirm-password-error' : undefined
              }
            />
            <button
              type="button"
              className="auth-toggle-password"
              onClick={() => setShowConfirmPassword((v) => !v)}
              aria-label={showConfirmPassword ? 'Sembunyikan password' : 'Tampilkan password'}
            >
              {showConfirmPassword
                ? <EyeOff size={16} strokeWidth={2} />
                : <Eye size={16} strokeWidth={2} />
              }
            </button>
          </div>
          {fieldErrors.confirmPassword && (
            <p id="reg-confirm-password-error" className="auth-field-error">
              <AlertCircle size={12} strokeWidth={2.5} />
              {fieldErrors.confirmPassword}
            </p>
          )}
        </div>

        {/* Keterangan syarat */}
        <p className="auth-terms">
          Dengan mendaftar, Anda menyetujui{' '}
          <span className="auth-terms-link">Syarat &amp; Ketentuan</span>{' '}
          dan{' '}
          <span className="auth-terms-link">Kebijakan Privasi</span> kami.
        </p>

        {/* Tombol submit */}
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
              Buat Akun
              <ArrowRight size={16} strokeWidth={2.5} />
            </>
          )}
        </button>
      </form>
    </AuthLayout>
  );
}
