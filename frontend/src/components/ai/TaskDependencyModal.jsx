import { useState, useMemo } from 'react';
import { Link2, X, AlertTriangle, Search, Loader2 } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';

/**
 * TaskDependencyModal - View and edit task dependencies
 *
 * Features:
 * - Shows current dependsOn list
 * - Add/remove dependency with search
 * - Circular dependency warning
 */
export default function TaskDependencyModal({
  isOpen,
  task,
  allTasks,
  onClose,
  onUpdateDependencies,
  isUpdating,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDeps, setPendingDeps] = useState(new Set(task?.dependsOn || []));

  // Reset pending deps when task changes
  useMemo(() => {
    if (task) {
      setPendingDeps(new Set(task.dependsOn || []));
    }
    setSearchQuery('');
  }, [task?._id, task?.dependsOn]);

  // Filter available tasks (exclude self and already depends on)
  const availableTasks = useMemo(() => {
    if (!allTasks || !task) return [];
    return allTasks.filter((t) => {
      const tId = t._id || t.id;
      if (tId === task._id || tId === task.id) return false; // Exclude self
      if (pendingDeps.has(tId)) return false; // Exclude already selected
      if (!searchQuery) return true;
      return t.title.toLowerCase().includes(searchQuery.toLowerCase());
    });
  }, [allTasks, task, pendingDeps, searchQuery]);

  // Tasks that are currently depended on
  const currentDeps = useMemo(() => {
    if (!allTasks || !task) return [];
    const taskId = task._id || task.id;
    return allTasks.filter((t) => {
      const tId = t._id || t.id;
      return pendingDeps.has(tId);
    });
  }, [allTasks, task, pendingDeps]);

  // Check for potential circular dependencies
  const circularWarning = useMemo(() => {
    if (!allTasks || !task || pendingDeps.size === 0) return null;

    const taskId = task._id || task.id;
    const checked = new Set();
    const stack = [...pendingDeps];

    while (stack.length > 0) {
      const currentId = stack.pop();
      if (currentId === taskId) {
        return 'Memilih task ini akan membuat circular dependency!';
      }
      if (checked.has(currentId)) continue;
      checked.add(currentId);

      const currentTask = allTasks.find((t) => (t._id || t.id) === currentId);
      if (currentTask?.dependsOn) {
        currentTask.dependsOn.forEach((depId) => {
          if (!checked.has(depId)) stack.push(depId);
        });
      }
    }
    return null;
  }, [allTasks, task, pendingDeps]);

  const handleAddDependency = (depTaskId) => {
    setPendingDeps((prev) => {
      const next = new Set(prev);
      next.add(depTaskId);
      return next;
    });
  };

  const handleRemoveDependency = (depTaskId) => {
    setPendingDeps((prev) => {
      const next = new Set(prev);
      next.delete(depTaskId);
      return next;
    });
  };

  const handleSave = async () => {
    const taskId = task._id || task.id;
    await onUpdateDependencies(taskId, [...pendingDeps]);
  };

  const hasChanges = useMemo(() => {
    if (!task) return false;
    const originalDeps = new Set(task.dependsOn || []);
    if (originalDeps.size !== pendingDeps.size) return true;
    for (const dep of pendingDeps) {
      if (!originalDeps.has(dep)) return true;
    }
    return false;
  }, [task, pendingDeps]);

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'urgent':
        return 'bg-red-500/10 text-red-600 border-red-500/20';
      case 'high':
        return 'bg-orange-500/10 text-orange-600 border-orange-500/20';
      case 'medium':
        return 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20';
      case 'low':
        return 'bg-gray-500/10 text-gray-600 border-gray-500/20';
      default:
        return 'bg-gray-500/10 text-gray-600 border-gray-500/20';
    }
  };

  if (!task) return null;

  const taskId = task._id || task.id;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit Dependency Task"
      size="lg"
    >
      <div className="space-y-4">
        {/* Current Task Info */}
        <div className="p-3 rounded-xl bg-bg-subtle border border-border">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold text-text-muted uppercase">Task Ini:</span>
            <Badge className={getPriorityColor(task.priority)}>{task.priority}</Badge>
          </div>
          <p className="font-medium text-text-heading">{task.title}</p>
        </div>

        {/* Circular Dependency Warning */}
        {circularWarning && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <p className="text-sm">{circularWarning}</p>
          </div>
        )}

        {/* Current Dependencies */}
        <div>
          <h4 className="text-sm font-semibold text-text-heading mb-2 flex items-center gap-2">
            <Link2 size={14} className="text-accent" />
            <span>Depends On ({currentDeps.length})</span>
          </h4>

          {currentDeps.length === 0 ? (
            <p className="text-sm text-text-muted italic py-2">
              Task ini tidak bergantung pada task lain
            </p>
          ) : (
            <div className="space-y-2">
              {currentDeps.map((depTask) => {
                const depId = depTask._id || depTask.id;
                return (
                  <div
                    key={depId}
                    className="flex items-center justify-between p-2 rounded-lg bg-bg border border-border"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge className={getPriorityColor(depTask.priority)}>
                        {depTask.priority}
                      </Badge>
                      <span className="text-sm text-text truncate">{depTask.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveDependency(depId)}
                      className="p-1 rounded text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors shrink-0"
                      title="Hapus dependency"
                    >
                      <X size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add Dependency */}
        <div>
          <h4 className="text-sm font-semibold text-text-heading mb-2">Tambah Dependency</h4>

          {/* Search */}
          <div className="relative mb-2">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Cari task..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm bg-bg border border-border rounded-lg focus:outline-none focus:border-accent"
            />
          </div>

          {/* Available Tasks */}
          <div className="max-h-48 overflow-y-auto rounded-lg border border-border">
            {availableTasks.length === 0 ? (
              <p className="text-sm text-text-muted text-center py-4 italic">
                {searchQuery ? 'Tidak ada task yang cocok' : 'Tidak ada task lain yang tersedia'}
              </p>
            ) : (
              <div className="divide-y divide-border">
                {availableTasks.slice(0, 10).map((t) => {
                  const tId = t._id || t.id;
                  return (
                    <button
                      key={tId}
                      type="button"
                      onClick={() => handleAddDependency(tId)}
                      className="w-full flex items-center gap-2 p-2.5 hover:bg-bg-subtle transition-colors text-left"
                    >
                      <Badge className={getPriorityColor(t.priority)}>{t.priority}</Badge>
                      <span className="text-sm text-text truncate">{t.title}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2 pt-4 border-t border-border mt-4">
        <Button variant="secondary" onClick={onClose}>
          Batal
        </Button>
        <Button
          onClick={handleSave}
          disabled={!hasChanges || circularWarning !== null || isUpdating}
        >
          {isUpdating ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <span>Simpan Changes</span>
          )}
        </Button>
      </div>
    </Modal>
  );
}
