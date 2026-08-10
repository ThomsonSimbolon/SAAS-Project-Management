import { useState } from 'react';
import { GitBranch } from 'lucide-react';
import AIBreakdownModal from './AIBreakdownModal';

/**
 * AI Breakdown button - Opens modal for task breakdown
 *
 * Only visible to project_manager and above
 */
export default function AIBreakdownButton({ projectId, onTasksCreated }) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-purple-600 shadow-sm transition-colors hover:bg-bg-subtle"
        title="Pecah goal besar jadi task-task dengan dependency"
      >
        <GitBranch size={14} />
        <span>AI Breakdown</span>
      </button>

      <AIBreakdownModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        projectId={projectId}
        onTasksCreated={onTasksCreated}
      />
    </>
  );
}
