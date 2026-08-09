import { forwardRef } from 'react';

/**
 * Base text input. `error` only toggles the border color — the actual error
 * message is rendered by the caller (see FormField in the same folder) so
 * this component stays presentational and reusable outside forms too.
 */
const Input = forwardRef(function Input({ className = '', error = false, ...props }, ref) {
  return (
    <input
      ref={ref}
      aria-invalid={error || undefined}
      className={`w-full rounded-md border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 ${
        error ? 'border-status-danger' : 'border-border'
      } ${className}`}
      {...props}
    />
  );
});

export default Input;
