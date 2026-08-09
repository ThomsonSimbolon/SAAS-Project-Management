import { forwardRef } from 'react';

const VARIANT_CLASSES = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover',
  secondary: 'border border-border bg-surface text-text hover:bg-bg-subtle',
  ghost: 'text-text hover:bg-bg-subtle',
  // Added for Fitur 02 destructive actions (archive task, delete column) —
  // additive only, existing variants untouched.
  danger: 'bg-status-danger text-white hover:opacity-90',
};

/**
 * Base button used across all auth pages. Keeps a single visual language
 * (radius, focus ring, disabled state) instead of ad-hoc classes per page —
 * see docs/PRD-SaaS-Project-Management.md §11 ("konsistensi komponen").
 */
const Button = forwardRef(function Button(
  { variant = 'primary', className = '', isLoading = false, disabled, children, type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={`inline-flex w-full items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    >
      {isLoading && (
        <span
          className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
});

export default Button;
