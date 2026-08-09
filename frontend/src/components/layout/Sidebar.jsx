import { NavLink, useNavigate } from 'react-router-dom';
import { 
  LayoutGrid, 
  FolderKanban, 
  Users, 
  Plus, 
  Crown, 
  ShieldCheck, 
  Kanban, 
  User, 
  X,
  ChevronRight
} from 'lucide-react';
import useProjects from '../../hooks/useProjects';
import useResolvedOrgId from '../../hooks/useResolvedOrgId';
import { useAuth } from '../../hooks/useAuth';
import Skeleton from '../ui/Skeleton';

const ROLE_BADGES = {
  owner: { label: 'OWNER', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20', icon: Crown },
  admin: { label: 'ADMIN', color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20', icon: ShieldCheck },
  project_manager: { label: 'PROJECT MANAGER', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20', icon: Kanban },
  member: { label: 'MEMBER', color: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20', icon: User },
};

export default function Sidebar({ isOpen, onClose }) {
  const { orgId } = useResolvedOrgId();
  const { organization } = useAuth();
  const { projects, isLoading } = useProjects(orgId);
  const navigate = useNavigate();

  const userRole = organization?.role || 'member';
  const roleConfig = ROLE_BADGES[userRole] || ROLE_BADGES.member;
  const RoleIcon = roleConfig.icon;

  function goToNewProject() {
    onClose?.();
    navigate('/dashboard?new=1');
  }

  const content = (
    <div className="flex h-full w-64 flex-col border-r border-border bg-surface select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-border">
        <NavLink to="/dashboard" onClick={onClose} className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent group-hover:scale-105 transition-transform">
            <LayoutGrid size={18} strokeWidth={2} />
          </div>
          <span className="font-bold text-base text-text-heading tracking-tight">ProjectFlow</span>
        </NavLink>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup menu"
          className="rounded-lg p-1.5 text-text-muted hover:bg-bg-subtle sm:hidden"
        >
          <X size={18} />
        </button>
      </div>

      {/* Active Organization & Role Card */}
      <div className="p-3 mx-2 my-2 rounded-xl bg-bg-subtle border border-border/60 flex flex-col gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Organisasi Aktif</span>
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-sm text-text-heading truncate">
            {organization?.name || 'Acme Corporation'}
          </span>
          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${roleConfig.color}`}>
            <RoleIcon size={11} />
            {roleConfig.label}
          </span>
        </div>
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 space-y-4 py-2">
        <div>
          <p className="px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">Menu Utama</p>
          <ul className="space-y-1">
            <li>
              <NavLink
                to="/dashboard"
                end
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-accent/10 text-accent font-semibold border-r-2 border-accent'
                      : 'text-text hover:bg-bg-subtle hover:text-text-heading'
                  }`
                }
              >
                <LayoutGrid size={18} />
                <span>Dashboard Proyek</span>
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/settings/members"
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-accent/10 text-accent font-semibold border-r-2 border-accent'
                      : 'text-text-muted hover:bg-bg-subtle hover:text-text'
                  }`
                }
              >
                <Users size={18} />
                <span>Pengaturan Anggota</span>
              </NavLink>
            </li>
          </ul>
        </div>

        {/* Projects Section */}
        <div>
          <div className="flex items-center justify-between px-2.5 pb-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Daftar Proyek</p>
            <button
              type="button"
              onClick={goToNewProject}
              className="text-accent hover:text-accent-hover p-0.5 rounded hover:bg-accent/10 transition-colors"
              title="Tambah Proyek Baru"
            >
              <Plus size={16} />
            </button>
          </div>

          {isLoading ? (
            <div className="space-y-2 px-2.5 py-1">
              <Skeleton className="h-8 w-full rounded-lg" />
              <Skeleton className="h-8 w-full rounded-lg" />
            </div>
          ) : projects.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-text-muted italic">Belum ada proyek aktif.</p>
          ) : (
            <ul className="space-y-1">
              {projects.map((project) => (
                <li key={project._id}>
                  <NavLink
                    to={`/projects/${project._id}`}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `flex items-center justify-between truncate rounded-lg px-3 py-2 text-sm transition-all ${
                        isActive
                          ? 'bg-accent/10 text-accent font-semibold'
                          : 'text-text hover:bg-bg-subtle'
                      }`
                    }
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FolderKanban size={16} className="shrink-0 text-accent/80" />
                      <span className="truncate">{project.name}</span>
                    </div>
                    <ChevronRight size={14} className="shrink-0 opacity-40" />
                  </NavLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      </nav>

      {/* Footer Actions */}
      <div className="border-t border-border p-3">
        <button
          type="button"
          onClick={goToNewProject}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-accent px-3 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover transition-all shadow-sm shadow-accent/20"
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>Project Baru</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop: persistent sidebar */}
      <aside className="hidden sm:block">{content}</aside>

      {/* Mobile: drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-40 sm:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
          <div className="absolute inset-y-0 left-0">{content}</div>
        </div>
      )}
    </>
  );
}
