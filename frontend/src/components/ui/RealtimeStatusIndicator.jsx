const STATUS_CONFIG = {
  open: { dot: 'bg-status-success', label: 'Terhubung' },
  connecting: { dot: 'bg-status-warning animate-pulse', label: 'Menyambungkan...' },
  reconnecting: { dot: 'bg-status-warning animate-pulse', label: 'Menyambung ulang...' },
  failed: { dot: 'bg-status-danger', label: 'Terputus dari live update — muat ulang halaman' },
};

/**
 * Small, deliberately understated realtime connection indicator (PRD-Fitur-05
 * §4.4/acceptance criteria) — a colored dot plus a short label, not a banner.
 * Meant to sit next to a page title (e.g. the project board header) so users
 * have a hint of live-update health without it competing for attention.
 */
export default function RealtimeStatusIndicator({ status, className = '' }) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.connecting;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs text-text-muted ${className}`} title={config.label}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${config.dot}`} aria-hidden="true" />
      <span className="hidden sm:inline">{config.label}</span>
    </span>
  );
}
