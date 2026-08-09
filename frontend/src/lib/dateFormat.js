/**
 * Small date helpers for task cards/detail panel (PRD Fitur 02 §11: "due date
 * kecil di pojok", merah kalau overdue).
 */

/** A task is overdue once its due date's calendar day has fully passed. */
export function isOverdue(dueDate) {
  if (!dueDate) return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const endOfDueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 23, 59, 59, 999);
  return endOfDueDay.getTime() < Date.now();
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

/** YYYY-MM-DD for <input type="date"> value props. */
export function toDateInputValue(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

/**
 * "Baru saja" / "5 menit lalu" / "2 jam lalu" style relative timestamp for
 * comments and notifications (PRD-Fitur-03 §4.1/§4.3). Falls back to
 * `formatShortDate` past ~30 days, since "42 hari lalu" stops being useful.
 */
export function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec < 5) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} detik lalu`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.round(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.round(diffHour / 24);
  if (diffDay < 30) return `${diffDay} hari lalu`;
  return formatShortDate(dateStr);
}
