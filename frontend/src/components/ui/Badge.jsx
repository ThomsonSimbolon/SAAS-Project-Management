/**
 * Solid-color badges for task priority and free-text labels
 * (PRD-SaaS-Project-Management.md §11: "badge priority/label warna solid,
 * bukan gradient rame").
 */

const PRIORITY_LABELS = { low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent' };

const PRIORITY_CLASSES = {
  low: 'bg-priority-low',
  medium: 'bg-priority-medium',
  high: 'bg-priority-high',
  urgent: 'bg-priority-urgent',
};

export function PriorityBadge({ priority = 'medium', className = '' }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white ${PRIORITY_CLASSES[priority] || PRIORITY_CLASSES.medium} ${className}`}
    >
      {PRIORITY_LABELS[priority] || priority}
    </span>
  );
}

// MVP labels are free-text (PRD §3: "free-text label, bukan entity terpisah")
// so we derive a stable solid color from the label text itself.
const LABEL_PALETTE = ['bg-indigo-500', 'bg-teal-500', 'bg-rose-500', 'bg-amber-500', 'bg-emerald-500', 'bg-sky-500'];

function colorForLabel(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return LABEL_PALETTE[hash % LABEL_PALETTE.length];
}

export function LabelBadge({ label, className = '' }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium text-white ${colorForLabel(label)} ${className}`}>
      {label}
    </span>
  );
}

// Generic Badge component for custom status/text
export default function Badge({ children, className = '' }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium text-white bg-gray-500 ${className}`}>
      {children}
    </span>
  );
}
