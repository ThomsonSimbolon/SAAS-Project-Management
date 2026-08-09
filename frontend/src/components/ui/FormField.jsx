import Input from './Input';
import Label from './Label';

/**
 * Label + Input + inline error message, composed together so every form in
 * the app renders fields identically without repeating markup per page.
 */
export default function FormField({ id, label, error, inputRef, className = '', ...inputProps }) {
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} ref={inputRef} error={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} {...inputProps} />
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-status-danger">
          {error}
        </p>
      )}
    </div>
  );
}
