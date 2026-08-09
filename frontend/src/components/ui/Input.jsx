import { forwardRef, useRef, useImperativeHandle } from 'react';
import { Calendar } from 'lucide-react';

/**
 * Base text input. `error` only toggles the border color — the actual error
 * message is rendered by the caller (see FormField in the same folder) so
 * this component stays presentational and reusable outside forms too.
 * Automatically adds a clickable Calendar icon toggle for `type="date"` fields.
 */
const Input = forwardRef(function Input({ className = '', error = false, type, ...props }, ref) {
  const internalRef = useRef(null);
  useImperativeHandle(ref, () => internalRef.current);

  const isDate = type === 'date';

  const handleCalendarClick = (e) => {
    e.preventDefault();
    if (internalRef.current) {
      if (typeof internalRef.current.showPicker === 'function') {
        try {
          internalRef.current.showPicker();
        } catch {
          internalRef.current.focus();
        }
      } else {
        internalRef.current.focus();
      }
    }
  };

  if (isDate) {
    return (
      <div className="relative flex w-full items-center">
        <input
          ref={internalRef}
          type="date"
          aria-invalid={error || undefined}
          className={`w-full rounded-md border bg-surface py-2 pl-3 pr-9 text-sm text-text placeholder:text-text-muted transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none ${
            error ? 'border-status-danger' : 'border-border'
          } ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={handleCalendarClick}
          tabIndex={-1}
          className="absolute right-2.5 flex items-center justify-center text-text-muted transition-colors hover:text-accent cursor-pointer"
          title="Buka kalender"
        >
          <Calendar size={16} />
        </button>
      </div>
    );
  }

  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={error || undefined}
      className={`w-full rounded-md border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 ${
        error ? 'border-status-danger' : 'border-border'
      } ${className}`}
      {...props}
    />
  );
});

export default Input;
