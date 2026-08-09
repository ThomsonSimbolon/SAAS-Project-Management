import { useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Label from '../ui/Label';
import Select from '../ui/Select';
import Alert from '../ui/Alert';

/**
 * PRD Fitur 02 §4.2 / §7.2: deleting a column that still has tasks is
 * blocked with an actionable message + a "move all tasks to another column"
 * affordance — this modal implements that action end-to-end (moves every
 * task in the column, then retries the delete).
 */
export default function MoveTasksBeforeDeleteModal({ column, columns, taskCount, onCancel, onConfirm }) {
  const [targetColumnId, setTargetColumnId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!column) return null;

  async function handleConfirm() {
    if (!targetColumnId) return;
    setIsSubmitting(true);
    try {
      await onConfirm(targetColumnId);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal isOpen={Boolean(column)} onClose={onCancel} title={`Hapus kolom "${column.name}"`}>
      <Alert variant="warning" className="mb-4">
        Kolom ini masih berisi {taskCount} task. Pindahkan semua task ke kolom lain sebelum kolom bisa
        dihapus.
      </Alert>

      <Label htmlFor="targetColumn">Pindahkan task ke</Label>
      <Select id="targetColumn" value={targetColumnId} onChange={(event) => setTargetColumnId(event.target.value)}>
        <option value="">Pilih kolom tujuan</option>
        {columns.map((c) => (
          <option key={c._id} value={c._id}>
            {c.name}
          </option>
        ))}
      </Select>

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" className="w-auto" onClick={onCancel}>
          Batal
        </Button>
        <Button className="w-auto" onClick={handleConfirm} isLoading={isSubmitting} disabled={!targetColumnId}>
          Pindahkan &amp; hapus
        </Button>
      </div>
    </Modal>
  );
}
