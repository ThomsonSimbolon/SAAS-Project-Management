import { forwardRef } from 'react';

/** Native <select> styled to match Input.jsx. */
const Select = forwardRef(function Select({ className = '', error = false, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      aria-invalid={error || undefined}
      className={`w-full rounded-md border bg-surface px-3 py-2 text-sm text-text transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 ${
        error ? 'border-status-danger' : 'border-border'
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
});

export default Select;
