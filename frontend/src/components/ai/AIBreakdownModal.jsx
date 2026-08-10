import { useState } from 'react';
import { Check } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Textarea from '../ui/Textarea';
import Input from '../ui/Input';
import { PriorityBadge } from '../ui/Badge';
import { useToast } from '../../hooks/useToast';
import * as aiService from '../../services/aiService';
import AIFlowchartPreview from './AIFlowchartPreview';

const MAX_PROMPT_LENGTH = 2000;

/**
 * AI Breakdown Modal - Break down complex task into subtasks with flowchart
 *
 * User flows:
 * 1. Type goal/epic description
 * 2. Click "Generate" → API call
 * 3. Show Mermaid flowchart + task list
 * 4. User can select/edit which tasks to create
 * 5. Click "Create Selected Tasks"
 */
export default function AIBreakdownModal({ isOpen, onClose, projectId, onTasksCreated }) {
  const { showToast } = useToast();
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationResult, setGenerationResult] = useState(null);
  const [error, setError] = useState(null);
  const [selectedIndices, setSelectedIndices] = useState(new Set());
  const [edits, setEdits] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showFlowchart, setShowFlowchart] = useState(true);

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      showToast('Ketik goal atau epic terlebih dahulu', { variant: 'warning' });
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      const result = await aiService.breakdown(projectId, { prompt });
      setGenerationResult(result);
      // Select all tasks by default
      setSelectedIndices(new Set(result.tasks.map((_, i) => i)));
    } catch (err) {
      const errorCode = err.response?.data?.error;
      const resetAt = err.response?.data?.resetAt;

      if (errorCode === 'AI_QUOTA_EXCEEDED') {
        const resetDate = resetAt ? new Date(resetAt).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }) : 'bulan depan';
        setError(`Kuota AI bulanan telah habis. Kuota akan direset pada ${resetDate}.`);
      } else if (errorCode === 'AI_SERVICE_UNAVAILABLE') {
        setError('Layanan AI sedang tidak tersedia. Silakan coba lagi beberapa saat.');
      } else {
        setError('Gagal memecah task. Silakan coba lagi.');
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleTask = (index) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedIndices(new Set(generationResult.tasks.map((_, i) => i)));
  };

  const handleDeselectAll = () => {
    setSelectedIndices(new Set());
  };

  const handleEditTask = (index, field, value) => {
    setEdits((prev) => ({
      ...prev,
      [index]: {
        ...prev[index],
        [field]: value,
      },
    }));
  };

  const getEditedTask = (task, index) => {
    const edit = edits[index] || {};
    return {
      ...task,
      title: edit.title ?? task.title,
      description: edit.description ?? task.description,
    };
  };

  const handleAccept = async () => {
    if (selectedIndices.size === 0) {
      showToast('Pilih minimal satu task untuk dibuat', { variant: 'warning' });
      return;
    }

    setIsSubmitting(true);

    try {
      // Build edits object for backend
      const editsObject = { tasks: {} };
      selectedIndices.forEach((index) => {
        if (edits[index]) {
          editsObject.tasks[index] = edits[index];
        }
      });

      const result = await aiService.acceptGeneration(generationResult.generationId, {
        selectedTaskIndices: Array.from(selectedIndices),
        edits: Object.keys(editsObject.tasks).length > 0 ? editsObject : undefined,
      });

      const count = result.tasksCreated?.length || 0;
      showToast(`${count} task berhasil dibuat!`, { variant: 'success' });
      onTasksCreated?.(result.tasksCreated);
      handleClose();
    } catch (err) {
      showToast('Gagal membuat task', { variant: 'danger' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    try {
      await aiService.rejectGeneration(generationResult.generationId);
      handleClose();
    } catch (err) {
      showToast('Gagal menolak suggestion', { variant: 'danger' });
    }
  };

  const handleClose = () => {
    setPrompt('');
    setGenerationResult(null);
    setError(null);
    setSelectedIndices(new Set());
    setEdits({});
    onClose();
  };

  const renderTaskList = () => {
    if (!generationResult?.tasks) return null;

    return (
      <div className="space-y-2 max-h-80 overflow-y-auto">
        {generationResult.tasks.map((task, index) => {
          const isSelected = selectedIndices.has(index);
          const editedTask = getEditedTask(task, index);

          return (
            <div
              key={index}
              className={`rounded-lg border p-3 transition-colors ${
                isSelected
                  ? 'border-accent bg-accent/5'
                  : 'border-border bg-bg-subtle opacity-60'
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => handleToggleTask(index)}
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors ${
                    isSelected
                      ? 'border-accent bg-accent text-white'
                      : 'border-border hover:border-accent/50'
                  }`}
                >
                  {isSelected && <Check size={12} />}
                </button>

                <div className="min-w-0 flex-1 space-y-2">
                  {/* Title */}
                  <div>
                    <Input
                      value={edits[index]?.title ?? task.title ?? ''}
                      onChange={(e) => handleEditTask(index, 'title', e.target.value)}
                      placeholder="Judul task..."
                      className="font-medium"
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <Textarea
                      value={edits[index]?.description ?? task.description ?? ''}
                      onChange={(e) => handleEditTask(index, 'description', e.target.value)}
                      placeholder="Deskripsi (opsional)..."
                      rows={2}
                      className="resize-none text-sm"
                    />
                  </div>

                  {/* Meta */}
                  <div className="flex items-center gap-3">
                    <PriorityBadge priority={task.priority} />
                    {task.dependsOnIndices && task.dependsOnIndices.length > 0 && (
                      <span className="text-xs text-text-muted">
                        Depends on: {task.dependsOnIndices.map((i) => `#${i + 1}`).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={generationResult ? 'Preview Breakdown' : '✨ AI Task Breakdown'}
      size="xl"
    >
      {!generationResult ? (
        <div className="space-y-4">
          <p className="text-sm text-text-muted">
            Jelaskan goal atau epic yang ingin dipecah menjadi task-task.
            AI akan membuat struktur task dengan dependency.
          </p>

          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value.slice(0, MAX_PROMPT_LENGTH))}
            placeholder="Jelaskan goal atau epic yang ingin dipecah... e.g. 'Kami mau launching fitur payment integration dengan Midtrans, dari riset sampai testing'"
            rows={5}
            className="resize-none"
            disabled={isGenerating}
          />

          <div className="flex items-center justify-between">
            <span className="text-xs text-text-muted">
              {prompt.length}/{MAX_PROMPT_LENGTH} karakter
            </span>
            <Button
              onClick={handleGenerate}
              isLoading={isGenerating}
              disabled={!prompt.trim() || isGenerating}
            >
              Generate Breakdown
            </Button>
          </div>

          {error && (
            <div className="rounded-md border border-status-danger/30 bg-status-danger/10 px-4 py-3 text-sm text-status-danger">
              {error}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Toggle Flowchart/Task List */}
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <button
              type="button"
              onClick={() => setShowFlowchart(true)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                showFlowchart
                  ? 'bg-accent text-white'
                  : 'text-text-muted hover:bg-bg-subtle'
              }`}
            >
              Flowchart
            </button>
            <button
              type="button"
              onClick={() => setShowFlowchart(false)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                !showFlowchart
                  ? 'bg-accent text-white'
                  : 'text-text-muted hover:bg-bg-subtle'
              }`}
            >
              Task List ({generationResult.tasks.length})
            </button>
          </div>

          {/* Flowchart View */}
          {showFlowchart && (
            <AIFlowchartPreview
              mermaidSyntax={generationResult.mermaidSyntax}
              className="min-h-[200px] rounded-lg border border-border"
            />
          )}

          {/* Task List View */}
          {!showFlowchart && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm text-text-muted">
                  {selectedIndices.size} dari {generationResult.tasks.length} dipilih
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="text-xs text-accent hover:underline"
                  >
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    onClick={handleDeselectAll}
                    className="text-xs text-text-muted hover:text-text hover:underline"
                  >
                    Hapus Semua
                  </button>
                </div>
              </div>
              {renderTaskList()}
            </>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-between border-t border-border pt-4">
            <Button variant="ghost" onClick={handleClose}>
              Batal
            </Button>
            <div className="flex gap-2">
              <Button variant="danger" onClick={handleReject} disabled={isSubmitting}>
                Discard All
              </Button>
              <Button
                onClick={handleAccept}
                isLoading={isSubmitting}
                disabled={selectedIndices.size === 0}
              >
                Create {selectedIndices.size} Task{selectedIndices.size !== 1 ? 's' : ''}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
