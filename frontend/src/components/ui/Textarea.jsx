import { forwardRef } from 'react';

/** Multi-line counterpart to Input.jsx, same visual language. */
const Textarea = forwardRef(function Textarea({ className = '', error = false, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      aria-invalid={error || undefined}
      className={`w-full resize-y rounded-md border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 ${
        error ? 'border-status-danger' : 'border-border'
      } ${className}`}
      {...props}
    />
  );
});

export default Textarea;
