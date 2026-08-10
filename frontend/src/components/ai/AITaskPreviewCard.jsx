import { useState } from 'react';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Textarea from '../ui/Textarea';
import Select from '../ui/Select';
import { PriorityBadge } from '../ui/Badge';

/**
 * AI Task Preview Card - Shows AI-generated task with edit capability
 *
 * Allows user to:
 * - Edit title, description, priority, assignee, dueDate, labels
 * - Accept (create task) or Reject (discard)
 */
export default function AITaskPreviewCard({ preview, onAccept, onReject, onEdit }) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedTask, setEditedTask] = useState({
    title: preview.title || '',
    description: preview.description || '',
    priority: preview.priority || 'medium',
    assigneeNameGuess: preview.assigneeNameGuess || '',
    dueDateGuess: preview.dueDateGuess || '',
    labels: preview.labels || [],
  });
  const [newLabel, setNewLabel] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAddLabel = () => {
    if (newLabel.trim() && editedTask.labels.length < 5) {
      setEditedTask((prev) => ({
        ...prev,
        labels: [...prev.labels, newLabel.trim()],
      }));
      setNewLabel('');
    }
  };

  const handleRemoveLabel = (index) => {
    setEditedTask((prev) => ({
      ...prev,
      labels: prev.labels.filter((_, i) => i !== index),
    }));
  };

  const handleSave = () => {
    onEdit?.(editedTask);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditedTask({
      title: preview.title || '',
      description: preview.description || '',
      priority: preview.priority || 'medium',
      assigneeNameGuess: preview.assigneeNameGuess || '',
      dueDateGuess: preview.dueDateGuess || '',
      labels: preview.labels || [],
    });
    setIsEditing(false);
  };

  const handleAccept = async () => {
    setIsSubmitting(true);
    try {
      await onAccept(isEditing ? editedTask : preview);
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentTask = isEditing ? editedTask : preview;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-bg-subtle p-4 space-y-3">
        {/* Title */}
        <div>
          <label className="mb-1 block text-xs font-medium text-text-muted">Judul Task</label>
          {isEditing ? (
            <Input
              value={editedTask.title}
              onChange={(e) => setEditedTask((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Judul task..."
            />
          ) : (
            <p className="text-sm font-medium text-text-heading">{currentTask.title}</p>
          )}
        </div>

        {/* Description */}
        <div>
          <label className="mb-1 block text-xs font-medium text-text-muted">Deskripsi</label>
          {isEditing ? (
            <Textarea
              value={editedTask.description}
              onChange={(e) => setEditedTask((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Deskripsi task (opsional)..."
              rows={3}
              className="resize-none"
            />
          ) : (
            <p className="text-sm text-text">
              {currentTask.description || <span className="italic text-text-muted">Tidak ada deskripsi</span>}
            </p>
          )}
        </div>

        {/* Priority */}
        <div>
          <label className="mb-1 block text-xs font-medium text-text-muted">Prioritas</label>
          {isEditing ? (
            <Select
              value={editedTask.priority}
              onChange={(e) => setEditedTask((prev) => ({ ...prev, priority: e.target.value }))}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
          ) : (
            <PriorityBadge priority={currentTask.priority} />
          )}
        </div>

        {/* Assignee Guess */}
        <div>
          <label className="mb-1 block text-xs font-medium text-text-muted">Assignee (saran AI)</label>
          {isEditing ? (
            <Input
              value={editedTask.assigneeNameGuess}
              onChange={(e) => setEditedTask((prev) => ({ ...prev, assigneeNameGuess: e.target.value }))}
              placeholder="Nama assignee..."
            />
          ) : (
            <p className="text-sm text-text">
              {currentTask.assigneeNameGuess || <span className="italic text-text-muted">Belum ditentukan</span>}
            </p>
          )}
        </div>

        {/* Due Date Guess */}
        <div>
          <label className="mb-1 block text-xs font-medium text-text-muted">Due Date (saran AI)</label>
          {isEditing ? (
            <Input
              type="date"
              value={editedTask.dueDateGuess}
              onChange={(e) => setEditedTask((prev) => ({ ...prev, dueDateGuess: e.target.value }))}
            />
          ) : (
            <p className="text-sm text-text">
              {currentTask.dueDateGuess ? (
                new Date(currentTask.dueDateGuess).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })
              ) : (
                <span className="italic text-text-muted">Belum ditentukan</span>
              )}
            </p>
          )}
        </div>

        {/* Labels */}
        <div>
          <label className="mb-1 block text-xs font-medium text-text-muted">Labels</label>
          {isEditing ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {editedTask.labels.map((label, index) => (
                  <span
                    key={index}
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-500 px-2 py-0.5 text-xs font-medium text-white"
                  >
                    {label}
                    <button
                      type="button"
                      onClick={() => handleRemoveLabel(index)}
                      className="ml-0.5 hover:text-red-200"
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
              {editedTask.labels.length < 5 && (
                <div className="flex gap-2">
                  <Input
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddLabel();
                      }
                    }}
                    placeholder="Tambah label..."
                    className="flex-1"
                  />
                  <Button size="sm" variant="secondary" onClick={handleAddLabel}>
                    Add
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1">
              {currentTask.labels && currentTask.labels.length > 0 ? (
                currentTask.labels.map((label, index) => (
                  <span
                    key={index}
                    className="inline-flex items-center rounded-full bg-indigo-500 px-2 py-0.5 text-xs font-medium text-white"
                  >
                    {label}
                  </span>
                ))
              ) : (
                <span className="text-sm italic text-text-muted">Tidak ada labels</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {isEditing ? (
            <>
              <Button size="sm" variant="secondary" onClick={handleCancel}>
                Batal
              </Button>
              <Button size="sm" onClick={handleSave}>
                Simpan
              </Button>
            </>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setIsEditing(true)}>
              ✏️ Edit
            </Button>
          )}
        </div>

        <div className="flex gap-2">
          <Button
            size="sm"
            variant="danger"
            onClick={onReject}
            disabled={isSubmitting}
          >
            Discard
          </Button>
          <Button
            size="sm"
            onClick={handleAccept}
            isLoading={isSubmitting}
            disabled={!currentTask.title?.trim()}
          >
            Create Task
          </Button>
        </div>
      </div>
    </div>
  );
}
