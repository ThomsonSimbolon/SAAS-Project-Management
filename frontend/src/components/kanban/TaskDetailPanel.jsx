import { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Label from '../ui/Label';
import Input from '../ui/Input';
import Textarea from '../ui/Textarea';
import Select from '../ui/Select';
import { Avatar } from '../ui/Avatar';
import { toDateInputValue } from '../../lib/dateFormat';
import CommentSection from '../comment/CommentSection';
import AttachmentSection from '../attachment/AttachmentSection';

const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const TABS = [
  { id: 'comments', label: 'Comments' },
  { id: 'attachments', label: 'Attachments' },
];

/**
 * Task detail panel — a centered modal on desktop, a full-screen sheet on
 * mobile (via the shared <Modal>, PRD §11). Edits title/description/
 * assignee/priority/label/dueDate (PATCH /api/tasks/:taskId, partial update
 * per field) and archives the task (DELETE /api/tasks/:taskId, soft
 * delete). Comments/Attachments (PRD Fitur 03 §4.1-§4.5) live in the tabbed
 * slot below; `focusCommentId` (set when arriving from a mention
 * notification, PRD §4.3 step 3) auto-switches to the Comments tab and
 * scroll-highlights that comment once it loads.
 */
export default function TaskDetailPanel({
  task,
  projectMembers = [],
  currentUserId,
  myRole,
  focusCommentId,
  commentStreamEvent,
  attachmentStreamEvent,
  onClose,
  onUpdate,
  onArchive,
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [dueDate, setDueDate] = useState('');
  const [labelsText, setLabelsText] = useState('');
  const [assigneeIds, setAssigneeIds] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirmingArchive, setConfirmingArchive] = useState(false);
  const [activeTab, setActiveTab] = useState('comments');

  useEffect(() => {
    if (!task) return;
    setTitle(task.title || '');
    setDescription(task.description || '');
    setPriority(task.priority || 'medium');
    setDueDate(toDateInputValue(task.dueDate));
    setLabelsText((task.labels || []).join(', '));
    setAssigneeIds((task.assigneeIds || []).map((assignee) => (typeof assignee === 'string' ? assignee : assignee._id)));
    setConfirmingArchive(false);
    setActiveTab('comments');
  }, [task]);

  useEffect(() => {
    if (focusCommentId) setActiveTab('comments');
  }, [focusCommentId]);

  if (!task) return null;

  async function save(patch) {
    setIsSaving(true);
    try {
      await onUpdate(task._id, patch);
    } catch {
      // Failure toast + local rollback are handled by the parent
      // (ProjectBoard.handleUpdateTask) — nothing else to do here.
    } finally {
      setIsSaving(false);
    }
  }

  function toggleAssignee(id) {
    const next = assigneeIds.includes(id) ? assigneeIds.filter((assigneeId) => assigneeId !== id) : [...assigneeIds, id];
    setAssigneeIds(next);
    save({ assigneeIds: next });
  }

  return (
    <Modal isOpen={Boolean(task)} onClose={onClose} title="Detail Task" size="lg">
      <div className="space-y-5">
        <div>
          <Label htmlFor="taskTitle">Judul</Label>
          <Input
            id="taskTitle"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => title.trim() && title !== task.title && save({ title: title.trim() })}
          />
        </div>

        <div>
          <Label htmlFor="taskDescription">Deskripsi</Label>
          <Textarea
            id="taskDescription"
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            onBlur={() => description !== (task.description || '') && save({ description })}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="taskPriority">Priority</Label>
            <Select
              id="taskPriority"
              value={priority}
              onChange={(event) => {
                setPriority(event.target.value);
                save({ priority: event.target.value });
              }}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="taskDueDate">Due date</Label>
            <Input
              id="taskDueDate"
              type="date"
              value={dueDate}
              onChange={(event) => {
                setDueDate(event.target.value);
                save({ dueDate: event.target.value || null });
              }}
            />
          </div>
        </div>

        <div>
          <Label htmlFor="taskLabels">Label (pisahkan dengan koma)</Label>
          <Input
            id="taskLabels"
            value={labelsText}
            onChange={(event) => setLabelsText(event.target.value)}
            onBlur={() => {
              const labels = labelsText
                .split(',')
                .map((label) => label.trim())
                .filter(Boolean);
              save({ labels });
            }}
          />
        </div>

        <div>
          <Label>Assignee</Label>
          {projectMembers.length === 0 ? (
            <p className="text-xs text-text-muted">Belum ada data member project.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {projectMembers.map((member) => {
                const id = typeof member === 'string' ? member : member._id;
                const isChecked = assigneeIds.includes(id);
                const label = typeof member === 'object' && member.name ? member.name : `...${id.slice(-6)}`;
                return (
                  <button
                    type="button"
                    key={id}
                    onClick={() => toggleAssignee(id)}
                    className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs ${
                      isChecked ? 'border-accent bg-accent/10 text-accent' : 'border-border text-text-muted hover:bg-bg-subtle'
                    }`}
                  >
                    <Avatar user={member} size="xs" />
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4 border-t border-border pt-4">
          <div className="flex gap-4 border-b border-border">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`-mb-px border-b-2 px-1 pb-2 text-sm font-medium transition-colors ${
                  activeTab === tab.id ? 'border-accent text-accent' : 'border-transparent text-text-muted hover:text-text'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'comments' ? (
            <CommentSection
              taskId={task._id}
              projectMembers={projectMembers}
              currentUserId={currentUserId}
              myRole={myRole}
              focusCommentId={focusCommentId}
              streamEvent={commentStreamEvent}
            />
          ) : (
            <AttachmentSection taskId={task._id} currentUserId={currentUserId} myRole={myRole} streamEvent={attachmentStreamEvent} />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          {isConfirmingArchive ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-text-muted">Arsipkan task ini?</span>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" className="w-auto" onClick={() => setConfirmingArchive(false)}>
                  Batal
                </Button>
                <Button variant="danger" size="sm" className="w-auto" onClick={() => onArchive(task._id)}>
                  Ya, arsipkan
                </Button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmingArchive(true)} className="text-sm font-medium text-status-danger hover:underline">
              Archive task
            </button>
          )}
          {isSaving && <span className="text-xs text-text-muted">Menyimpan...</span>}
        </div>
      </div>
    </Modal>
  );
}
