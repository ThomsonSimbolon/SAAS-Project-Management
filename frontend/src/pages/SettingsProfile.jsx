import { useState, useRef } from 'react';
import { User, Lock, CheckCircle2, ShieldCheck, Crown, Kanban, Sparkles, KeyRound, Camera, Loader2 } from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import Alert from '../components/ui/Alert';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import * as authService from '../services/authService';

const ROLE_BADGES = {
  owner: { label: 'Owner Organisasi', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20', icon: Crown },
  admin: { label: 'Admin Organisasi', color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20', icon: ShieldCheck },
  project_manager: { label: 'Project Manager', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20', icon: Kanban },
  member: { label: 'Member Kontributor', color: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20', icon: User },
};

export default function SettingsProfile() {
  const { user, organization, setUser } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef(null);

  const [name, setName] = useState(user?.name || '');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(null);
  const [profileError, setProfileError] = useState(null);

  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(null);
  const [passwordError, setPasswordError] = useState(null);

  const userRole = organization?.role || 'member';
  const roleConfig = ROLE_BADGES[userRole] || ROLE_BADGES.member;
  const RoleIcon = roleConfig.icon;

  const initials = (name || user?.name || 'U')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  async function handleAvatarChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('File harus berupa gambar (.png, .jpg, .jpeg, .webp)', { variant: 'error' });
      return;
    }

    const formData = new FormData();
    formData.append('avatar', file);

    setIsUploadingAvatar(true);
    try {
      const data = await authService.uploadAvatar(formData);
      setUser((prev) => ({ ...prev, ...data.user }));
      showToast('Foto profil berhasil diperbarui', { variant: 'success' });
    } catch (err) {
      showToast(err.response?.data?.message || 'Gagal mengunggah foto profil', { variant: 'error' });
    } finally {
      setIsUploadingAvatar(false);
    }
  }

  async function handleProfileSubmit(e) {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    if (!name.trim()) {
      setProfileError('Nama lengkap wajib diisi');
      return;
    }

    setIsUpdatingProfile(true);
    try {
      const data = await authService.updateProfile({ name: name.trim() });
      setUser((prev) => ({ ...prev, ...data.user }));
      setProfileSuccess('Profil berhasil diperbarui!');
      showToast('Nama profil berhasil disimpan', { variant: 'success' });
    } catch (err) {
      setProfileError(err.response?.data?.message || 'Gagal memperbarui profil.');
    } finally {
      setIsUpdatingProfile(false);
    }
  }

  async function handlePasswordSubmit(e) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!passwords.currentPassword) {
      setPasswordError('Password saat ini wajib diisi');
      return;
    }
    if (passwords.newPassword.length < 8) {
      setPasswordError('Password baru minimal 8 karakter');
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError('Konfirmasi password baru tidak cocok');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await authService.changePassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      setPasswordSuccess('Password berhasil diperbarui!');
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Password berhasil diubah', { variant: 'success' });
    } catch (err) {
      const status = err.response?.status;
      if (status === 401) {
        setPasswordError('Password saat ini tidak sesuai. Periksa kembali.');
      } else {
        setPasswordError(err.response?.data?.message || 'Gagal memperbarui password.');
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  }

  return (
    <AppShell>
      <div className="w-full px-4 py-8 sm:px-6 lg:px-8 space-y-8 select-none">
        {/* Header */}
        <div className="border-b border-border pb-6">
          <h1 className="text-2xl font-extrabold tracking-tight text-text-heading">Pengaturan Profil</h1>
          <p className="text-sm text-text-muted mt-1">
            Kelola informasi data diri, peran organisasi, dan keamanan akun Anda.
          </p>
        </div>

        {/* Profile Card & Avatar */}
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-6 border-b border-border/60">
            {/* Avatar Upload Container */}
            <div
              className="relative group cursor-pointer shrink-0"
              onClick={() => fileInputRef.current?.click()}
              title="Klik untuk unggah/ganti foto profil"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user?.name || 'User'}
                  className="w-20 h-20 rounded-2xl object-cover shadow-md shadow-accent/20 border-2 border-accent/20"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-accent text-accent-fg flex items-center justify-center text-2xl font-black shadow-md shadow-accent/20">
                  {initials}
                </div>
              )}
              <div className="absolute inset-0 rounded-2xl bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white shadow-sm">
                {isUploadingAvatar ? <Loader2 size={22} className="animate-spin" /> : <Camera size={22} />}
              </div>
            </div>

            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-text-heading">{user?.name}</h2>
                <span className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full border ${roleConfig.color}`}>
                  <RoleIcon size={12} />
                  {roleConfig.label}
                </span>
              </div>
              <p className="text-xs text-text-muted flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-status-success shrink-0" />
                <span>{user?.email}</span>
                <span className="text-status-success font-semibold">(Terverifikasi)</span>
              </p>
              <p className="text-[11px] text-accent font-semibold flex items-center gap-1 mt-1 cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                <Camera size={12} />
                <span>Klik foto di atas untuk ganti foto profil</span>
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} className="space-y-4">
            <h3 className="text-base font-bold text-text-heading flex items-center gap-2">
              <User size={18} className="text-accent" />
              <span>Informasi Pengguna</span>
            </h3>

            {profileError && <Alert variant="danger">{profileError}</Alert>}
            {profileSuccess && <Alert variant="success">{profileSuccess}</Alert>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profile-name" className="block text-xs font-semibold text-text-muted mb-1">
                  Nama Lengkap
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-bg border border-border rounded-xl text-text focus:outline-none focus:border-accent"
                  placeholder="Nama Lengkap Anda"
                />
              </div>

              <div>
                <label htmlFor="profile-email" className="block text-xs font-semibold text-text-muted mb-1">
                  Alamat Email (Statis)
                </label>
                <input
                  id="profile-email"
                  type="email"
                  disabled
                  value={user?.email || ''}
                  className="w-full px-3.5 py-2.5 text-sm bg-bg-subtle border border-border rounded-xl text-text-muted cursor-not-allowed"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isUpdatingProfile || name.trim() === user?.name}
                className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-accent text-accent-fg hover:bg-accent-hover transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-accent/20"
              >
                {isUpdatingProfile ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
              </button>
            </div>
          </form>
        </div>

        {/* Change Password Card */}
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm space-y-6">
          <h3 className="text-base font-bold text-text-heading flex items-center gap-2 pb-4 border-b border-border/60">
            <KeyRound size={18} className="text-accent" />
            <span>Keamanan & Ganti Password</span>
          </h3>

          {passwordError && <Alert variant="danger">{passwordError}</Alert>}
          {passwordSuccess && <Alert variant="success">{passwordSuccess}</Alert>}

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="current-password" className="block text-xs font-semibold text-text-muted mb-1">
                  Password Saat Ini
                </label>
                <input
                  id="current-password"
                  type="password"
                  value={passwords.currentPassword}
                  onChange={(e) => setPasswords((prev) => ({ ...prev, currentPassword: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-bg border border-border rounded-xl text-text focus:outline-none focus:border-accent"
                  placeholder="Masukkan password lama Anda"
                />
              </div>

              <div>
                <label htmlFor="new-password" className="block text-xs font-semibold text-text-muted mb-1">
                  Password Baru (Minimal 8 Karakter)
                </label>
                <input
                  id="new-password"
                  type="password"
                  value={passwords.newPassword}
                  onChange={(e) => setPasswords((prev) => ({ ...prev, newPassword: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-bg border border-border rounded-xl text-text focus:outline-none focus:border-accent"
                  placeholder="Masukkan password baru"
                />
              </div>

              <div>
                <label htmlFor="confirm-password" className="block text-xs font-semibold text-text-muted mb-1">
                  Konfirmasi Password Baru
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  value={passwords.confirmPassword}
                  onChange={(e) => setPasswords((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-bg border border-border rounded-xl text-text focus:outline-none focus:border-accent"
                  placeholder="Ketik ulang password baru"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-accent text-accent-fg hover:bg-accent-hover transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-accent/20"
              >
                {isUpdatingPassword ? 'Memperbarui...' : 'Perbarui Password'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
