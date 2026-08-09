import { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import FormField from '../ui/FormField';
import Textarea from '../ui/Textarea';
import Label from '../ui/Label';
import Button from '../ui/Button';
import Alert from '../ui/Alert';
import { Avatar } from '../ui/Avatar';
import * as projectService from '../../services/projectService';
import * as memberService from '../../services/memberService';
import { getMemberEmail, getMemberName, getMemberUserId } from '../../lib/memberShape';

/**
 * PRD Fitur 02 §4.1 create-project flow, member picker completed by
 * PRD-Fitur-04 (GET /api/organizations/:orgId/members). `orgId` is resolved
 * by the caller (see src/pages/Dashboard.jsx + src/hooks/useResolvedOrgId.js
 * — the login/register contract never returns an orgId directly) and is
 * REQUIRED: `POST /api/projects` rejects a missing `orgId` with 400
 * ORG_ID_REQUIRED (backend/src/middleware/rbac.js's `requireOrgRole`) — the
 * caller (Dashboard.jsx) disables the "+ New Project" trigger until `orgId`
 * is known, so this modal should never actually be opened without one. If
 * `orgId` isn't known yet, the member picker is simply omitted (the backend
 * still adds the creator to `memberIds` automatically per §4.1.4c).
 */
export default function CreateProjectModal({ isOpen, orgId, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [memberIds, setMemberIds] = useState([]);
  const [orgMembers, setOrgMembers] = useState([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [fieldError, setFieldError] = useState(null);
  const [serverError, setServerError] = useState(null);
  const [planLimitInfo, setPlanLimitInfo] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !orgId) return undefined;
    let cancelled = false;
    setIsLoadingMembers(true);
    memberService
      .listMembers(orgId)
      .then((data) => {
        if (!cancelled) setOrgMembers(data.members || []);
      })
      .catch(() => {
        // Non-fatal: creating a project without picking initial members
        // still works (creator is always added server-side).
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMembers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, orgId]);

  function toggleMember(userId) {
    setMemberIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  }

  function reset() {
    setName('');
    setDescription('');
    setDeadline('');
    setMemberIds([]);
    setFieldError(null);
    setServerError(null);
    setPlanLimitInfo(null);
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError(null);
    setPlanLimitInfo(null);

    if (!name.trim()) {
      setFieldError('Nama project wajib diisi');
      return;
    }
    setFieldError(null);
    setIsSubmitting(true);

    try {
      const data = await projectService.createProject({
        orgId,
        name: name.trim(),
        description: description.trim() || undefined,
        deadline: deadline || undefined,
        memberIds: memberIds.length > 0 ? memberIds : undefined,
      });
      reset();
      onCreated(data.project);
    } catch (error) {
      const code = error.response?.data?.error;
      if (code === 'PLAN_LIMIT_REACHED') {
        setPlanLimitInfo(error.response.data);
      } else if (code === 'INSUFFICIENT_ROLE') {
        setServerError('Kamu tidak punya izin untuk membuat project.');
      } else {
        setServerError('Gagal membuat project. Silakan coba lagi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Buat project baru">
      {planLimitInfo && (
        <Alert variant="warning" title="Limit plan tercapai" className="mb-4">
          Kamu sudah punya {planLimitInfo.current}/{planLimitInfo.limit} project aktif di plan saat
          ini. Upgrade plan untuk menambah project baru.
        </Alert>
      )}
      {serverError && (
        <Alert variant="danger" className="mb-4">
          {serverError}
        </Alert>
      )}

      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <FormField
          id="projectName"
          label="Nama project"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldError}
          placeholder="Website Redesign"
        />

        <div>
          <Label htmlFor="projectDescription">Deskripsi (opsional)</Label>
          <Textarea
            id="projectDescription"
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ringkasan singkat project ini"
          />
        </div>

        <FormField
          id="projectDeadline"
          label="Deadline (opsional)"
          type="date"
          value={deadline}
          onChange={(event) => setDeadline(event.target.value)}
        />

        {orgId && (
          <div>
            <Label>Member awal (opsional)</Label>
            {isLoadingMembers ? (
              <p className="text-xs text-text-muted">Memuat daftar member organisasi...</p>
            ) : orgMembers.length === 0 ? (
              <p className="text-xs text-text-muted">Belum ada member lain di organisasi ini.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {orgMembers.map((member) => {
                  const id = getMemberUserId(member);
                  const isChecked = memberIds.includes(id);
                  return (
                    <button
                      type="button"
                      key={id}
                      onClick={() => toggleMember(id)}
                      className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs ${
                        isChecked ? 'border-accent bg-accent/10 text-accent' : 'border-border text-text-muted hover:bg-bg-subtle'
                      }`}
                      title={getMemberEmail(member)}
                    >
                      <Avatar user={{ _id: id, name: getMemberName(member) }} size="xs" />
                      {getMemberName(member)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" className="w-auto" onClick={handleClose}>
            Batal
          </Button>
          <Button type="submit" className="w-auto" isLoading={isSubmitting}>
            Buat project
          </Button>
        </div>
      </form>
    </Modal>
  );
}
