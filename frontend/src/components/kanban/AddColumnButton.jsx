import { useState } from 'react';

/** "+ Add Column" affordance at the end of the board (PRD §4.2). */
export default function AddColumnButton({ onAdd }) {
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');

  function submit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setName('');
    setIsOpen(false);
  }

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="h-11 w-[90vw] shrink-0 snap-start rounded-xl border border-dashed border-border text-sm text-text-muted hover:bg-bg-subtle sm:w-72"
      >
        + Add Column
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="h-fit w-[90vw] shrink-0 snap-start space-y-2 rounded-xl border border-border bg-bg-subtle p-3 sm:w-72">
      <input
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setIsOpen(false);
            setName('');
          }
        }}
        placeholder="Nama kolom..."
        className="w-full rounded-md border border-border bg-surface px-2 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-accent/40"
      />
      <div className="flex gap-2">
        <button type="submit" className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-fg hover:bg-accent-hover">
          Tambah
        </button>
        <button
          type="button"
          onClick={() => {
            setIsOpen(false);
            setName('');
          }}
          className="rounded-md px-2.5 py-1 text-xs text-text-muted hover:bg-bg"
        >
          Batal
        </button>
      </div>
    </form>
  );
}
