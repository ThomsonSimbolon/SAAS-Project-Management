const VARIANT_CLASSES = {
  info: 'border-border bg-bg-subtle text-text',
  success: 'border-status-success/30 bg-status-success/10 text-status-success',
  danger: 'border-status-danger/30 bg-status-danger/10 text-status-danger',
  warning: 'border-status-warning/30 bg-status-warning/10 text-status-warning',
};

/**
 * Inline banner for form-level feedback (server errors, rate-limit notices,
 * success confirmations). Distinct from a toast: it's meant to persist in
 * the layout, not auto-dismiss, per docs/PRD-SaaS-Project-Management.md §11.
 */
export default function Alert({ variant = 'info', title, children, className = '' }) {
  return (
    <div role="alert" className={`rounded-md border px-4 py-3 text-sm ${VARIANT_CLASSES[variant]} ${className}`}>
      {title && <p className="font-medium">{title}</p>}
      {children && <div className={title ? 'mt-1 text-text-muted' : ''}>{children}</div>}
    </div>
  );
}
