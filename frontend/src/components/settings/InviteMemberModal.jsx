import { useState } from 'react';
import Modal from '../ui/Modal';
import FormField from '../ui/FormField';
import Label from '../ui/Label';
import Select from '../ui/Select';
import Button from '../ui/Button';
import Alert from '../ui/Alert';
import { ROLE_LABELS } from '../../lib/rbac';
import { isValidEmail } from '../../lib/validators';
import * as memberService from '../../services/memberService';

/**
 * PRD-Fitur-04 §4.1 invite flow: email + role -> POST .../invitations.
 * `assignableRoles` is the caller-computed set from rbac.assignableRolesFor
 * (Owner/Admin both get the full admin/project_manager/member set — owner
 * itself is never invitable, only reachable via Transfer Ownership §4.5).
 */
export default function InviteMemberModal({ isOpen, orgId, assignableRoles, onClose, onInvited }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(assignableRoles[0] || 'member');
  const [fieldError, setFieldError] = useState(null);
  const [serverError, setServerError] = useState(null);
  const [planLimitInfo, setPlanLimitInfo] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function reset() {
    setEmail('');
    setRole(assignableRoles[0] || 'member');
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

    if (!isValidEmail(email)) {
      setFieldError('Format email tidak valid');
      return;
    }
    setFieldError(null);
    setIsSubmitting(true);

    try {
      const data = await memberService.inviteMember(orgId, { email: email.trim(), role });
      reset();
      onInvited(data.invitation);
    } catch (error) {
      const code = error.response?.data?.error;
      if (code === 'ALREADY_MEMBER') {
        setFieldError('Email ini sudah jadi anggota aktif organisasi.');
      } else if (code === 'PLAN_LIMIT_REACHED') {
        setPlanLimitInfo(error.response.data);
      } else {
        setServerError('Gagal mengirim undangan. Silakan coba lagi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Undang anggota">
      {planLimitInfo && (
        <Alert variant="warning" title="Limit plan tercapai" className="mb-4">
          Organisasi ini sudah punya {planLimitInfo.current ?? '—'}/{planLimitInfo.limit ?? '—'} member
          aktif di plan saat ini. Upgrade plan untuk menambah member baru.
        </Alert>
      )}
      {serverError && (
        <Alert variant="danger" className="mb-4">
          {serverError}
        </Alert>
      )}

      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        <FormField
          id="inviteEmail"
          label="Email"
          type="email"
          placeholder="teman@perusahaan.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldError}
        />

        <div>
          <Label htmlFor="inviteRole">Role</Label>
          <Select id="inviteRole" value={role} onChange={(event) => setRole(event.target.value)}>
            {assignableRoles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r] || r}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" className="w-auto" onClick={handleClose}>
            Batal
          </Button>
          <Button type="submit" className="w-auto" isLoading={isSubmitting}>
            Kirim undangan
          </Button>
        </div>
      </form>
    </Modal>
  );
}
