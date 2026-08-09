import Modal from './Modal';
import Button from './Button';
import Alert from './Alert';

/**
 * Generic confirmation dialog built on top of <Modal> — used for destructive
 * actions across the app (remove member, revoke invitation, ...) so the
 * confirm-before-destroy pattern stays visually consistent
 * (PRD-SaaS-Project-Management.md §11 "konsistensi komponen").
 */
export default function ConfirmDialog({
  isOpen,
  title,
  description,
  warning,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  confirmVariant = 'danger',
  isSubmitting = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal isOpen={isOpen} onClose={onCancel} title={title}>
      <div className="space-y-4">
        {description && <p className="text-sm text-text">{description}</p>}
        {warning && (
          <Alert variant="warning" className="text-sm">
            {warning}
          </Alert>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" className="w-auto" onClick={onCancel} disabled={isSubmitting}>
            {cancelLabel}
          </Button>
          <Button type="button" variant={confirmVariant} className="w-auto" onClick={onConfirm} isLoading={isSubmitting}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
