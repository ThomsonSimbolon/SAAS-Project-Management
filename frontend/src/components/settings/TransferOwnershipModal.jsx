import { useState } from 'react';
import Modal from '../ui/Modal';
import FormField from '../ui/FormField';
import Label from '../ui/Label';
import Select from '../ui/Select';
import Button from '../ui/Button';
import Alert from '../ui/Alert';
import { getMemberName, getMemberUserId } from '../../lib/memberShape';
import * as memberService from '../../services/memberService';

/**
 * PRD-Fitur-04 §4.5 Transfer Ownership: only Owner can open this (gated by
 * the caller via rbac.canTransferOwnership). Target must currently be an
 * Admin (§4.5 step 2 / edge case §7.9 — enforced here by only listing admins
 * in the dropdown, and re-validated server-side regardless), re-entering
 * the current password is mandatory (§4.5 step 3), and we additionally
 * require typing the exact org name as a stronger "are you sure" gate for
 * this irreversible, self-demoting action.
 */
export default function TransferOwnershipModal({ isOpen, orgId, orgName, adminMembers, onClose, onTransferred }) {
  const [targetUserId, setTargetUserId] = useState(adminMembers[0] ? getMemberUserId(adminMembers[0]) : '');
  const [password, setPassword] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function reset() {
    setTargetUserId(adminMembers[0] ? getMemberUserId(adminMembers[0]) : '');
    setPassword('');
    setConfirmName('');
    setFieldErrors({});
    setServerError(null);
  }

  function handleClose() {
    reset();
    onClose();
  }

  const nameMatches = confirmName.trim() === (orgName || '').trim() && Boolean(orgName);

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError(null);

    const errors = {};
    if (!targetUserId) errors.target = 'Pilih admin yang akan jadi owner baru';
    if (!password) errors.password = 'Password wajib diisi untuk konfirmasi';
    if (!nameMatches) errors.confirmName = `Ketik "${orgName}" persis untuk konfirmasi`;
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      const data = await memberService.transferOwnership(orgId, { targetUserId, password });
      reset();
      onTransferred(data.organization);
    } catch (error) {
      const status = error.response?.status;
      const code = error.response?.data?.error;
      if (status === 401 || code === 'INVALID_PASSWORD') {
        setFieldErrors((prev) => ({ ...prev, password: 'Password salah' }));
      } else if (code === 'TARGET_MUST_BE_ADMIN') {
        setServerError('Target harus berperan sebagai Admin sebelum bisa jadi Owner.');
      } else {
        setServerError('Gagal mentransfer kepemilikan. Silakan coba lagi.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Transfer kepemilikan organisasi">
      <div className="space-y-4">
        <Alert variant="warning" title="Aksi ini tidak bisa dibatalkan">
          Setelah transfer, akunmu akan diturunkan menjadi <strong>Admin</strong> dan admin yang dipilih
          menjadi <strong>Owner</strong> baru organisasi ini.
        </Alert>

        {serverError && <Alert variant="danger">{serverError}</Alert>}

        {adminMembers.length === 0 ? (
          <Alert variant="info">
            Belum ada member dengan role Admin. Promosikan salah satu member jadi Admin dulu sebelum bisa
            mentransfer kepemilikan.
          </Alert>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <div>
              <Label htmlFor="transferTarget">Owner baru (harus Admin)</Label>
              <Select id="transferTarget" value={targetUserId} onChange={(event) => setTargetUserId(event.target.value)}>
                {adminMembers.map((member) => {
                  const id = getMemberUserId(member);
                  return (
                    <option key={id} value={id}>
                      {getMemberName(member)}
                    </option>
                  );
                })}
              </Select>
              {fieldErrors.target && <p className="mt-1.5 text-xs text-status-danger">{fieldErrors.target}</p>}
            </div>

            <FormField
              id="transferPassword"
              label="Konfirmasi password kamu"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
            />

            <FormField
              id="transferConfirmName"
              label={`Ketik nama organisasi ("${orgName || '...'}") untuk konfirmasi`}
              value={confirmName}
              onChange={(event) => setConfirmName(event.target.value)}
              error={fieldErrors.confirmName}
              placeholder={orgName || ''}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" className="w-auto" onClick={handleClose}>
                Batal
              </Button>
              <Button type="submit" variant="danger" className="w-auto" isLoading={isSubmitting}>
                Transfer kepemilikan
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
