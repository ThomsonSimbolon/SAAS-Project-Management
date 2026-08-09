/**
 * Empty-state block — PRD-SaaS-Project-Management.md §11: "tiap list/board
 * kosong punya ilustrasi + CTA jelas, bukan halaman kosong membingungkan".
 */
export default function EmptyState({ icon, title, description, action, className = '' }) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-bg-subtle/50 px-6 py-16 text-center ${className}`}
    >
      {icon && (
        <div className="text-4xl" aria-hidden="true">
          {icon}
        </div>
      )}
      <div className="space-y-1">
        <p className="text-sm font-medium text-text-heading">{title}</p>
        {description && <p className="text-sm text-text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
