/**
 * Small, dependency-free client-side validators shared across auth forms.
 * Mirrors the rules in docs/PRD-Fitur-01-Auth-Organization.md §4.1
 * ("email format, password min 8 char, 1 huruf besar, 1 angka").
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_UPPERCASE_RE = /[A-Z]/;
const PASSWORD_NUMBER_RE = /[0-9]/;

export function isValidEmail(value) {
  return EMAIL_RE.test(String(value).trim());
}

/** Returns null when valid, or a human-readable error message otherwise. */
export function validatePassword(value) {
  if (!value || value.length < 8) {
    return 'Password minimal 8 karakter';
  }
  if (!PASSWORD_UPPERCASE_RE.test(value)) {
    return 'Password harus mengandung minimal 1 huruf besar';
  }
  if (!PASSWORD_NUMBER_RE.test(value)) {
    return 'Password harus mengandung minimal 1 angka';
  }
  return null;
}
