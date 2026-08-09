import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import Alert from '../components/ui/Alert';
import Button from '../components/ui/Button';
import FormField from '../components/ui/FormField';
import { forgotPassword } from '../services/authService';
import { isValidEmail } from '../lib/validators';

/**
 * PRD Fitur 01 §4.5 step 1-3: always show the same generic success message
 * regardless of whether the email exists, to prevent email enumeration.
 */
export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState(null);
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError(null);

    if (!isValidEmail(email)) {
      setFieldError('Format email tidak valid');
      return;
    }
    setFieldError(null);

    setIsSubmitting(true);
    try {
      await forgotPassword(email.trim());
      setIsSubmitted(true);
    } catch (error) {
      const status = error.response?.status;
      setServerError(
        status === 429
          ? 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.'
          : 'Terjadi kesalahan. Silakan coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isSubmitted) {
    return (
      <AuthLayout title="Cek email kamu" subtitle="Link reset password sudah dikirim">
        <Alert variant="success">
          Jika email <strong>{email}</strong> terdaftar, kami sudah mengirim link untuk reset
          password. Silakan cek inbox (dan folder spam).
        </Alert>
        <Link to="/login" className="mt-6 block">
          <Button variant="secondary">Kembali ke login</Button>
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Lupa password"
      subtitle="Masukkan email untuk menerima link reset"
      footer={
        <>
          Ingat password?{' '}
          <Link to="/login" className="font-medium text-accent hover:text-accent-hover">
            Masuk
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        {serverError && <Alert variant="danger">{serverError}</Alert>}

        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldError}
        />

        <Button type="submit" isLoading={isSubmitting} className="mt-2">
          Kirim link reset
        </Button>
      </form>
    </AuthLayout>
  );
}
