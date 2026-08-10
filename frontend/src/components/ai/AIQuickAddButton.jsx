import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import AIQuickAddModal from './AIQuickAddModal';

/**
 * AI Quick Add button - Opens modal for natural language task creation
 *
 * Positioned next to the "+ Add Task" button in ProjectBoard
 */
export default function AIQuickAddButton({ projectId, onTaskCreated }) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-accent shadow-sm transition-colors hover:bg-bg-subtle"
        title="Buat task dari deskripsi natural language"
      >
        <Sparkles size={14} />
        <span>✨ AI Quick Add</span>
      </button>

      <AIQuickAddModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        projectId={projectId}
        onTaskCreated={onTaskCreated}
      />
    </>
  );
}
