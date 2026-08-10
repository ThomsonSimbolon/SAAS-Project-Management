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
  ChevronRight,
  PanelLeftClose,
  TrendingUp,
  Sparkles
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

export default function Sidebar({ isOpen, onClose, isCollapsed, onToggleCollapse }) {
  const { orgId } = useResolvedOrgId();
  const { organization } = useAuth();
  const { projects, isLoading } = useProjects(orgId);
  const navigate = useNavigate();

  const userRole = organization?.role || 'member';
  const canCreateProject = ['owner', 'admin', 'project_manager'].includes(userRole);
  const canAccessAiSettings = ['owner', 'admin'].includes(userRole);
  const roleConfig = ROLE_BADGES[userRole] || ROLE_BADGES.member;
  const RoleIcon = roleConfig.icon;

  function goToNewProject() {
    onClose?.();
    navigate('/dashboard?new=1');
  }

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-border bg-surface select-none">
      {/* Brand Header */}
      <div className={`flex items-center border-b border-border py-4 ${isCollapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
        {!isCollapsed && (
          <NavLink to="/dashboard" onClick={onClose} className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent group-hover:scale-105 transition-transform">
              <LayoutGrid size={18} strokeWidth={2} />
            </div>
            <span className="font-bold text-base text-text-heading tracking-tight">ProjectFlow</span>
          </NavLink>
        )}
        {isCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Tampilkan sidebar"
            className="w-10 h-10 rounded-lg bg-accent/10 border border-accent/20 flex items-center justify-center text-accent hover:scale-105 transition-transform"
            title="Tampilkan Sidebar"
          >
            <LayoutGrid size={18} strokeWidth={2} />
          </button>
        )}
        {!isCollapsed && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Sembunyikan sidebar"
              className="rounded-lg p-1.5 text-text-muted hover:bg-bg-subtle hover:text-text transition-colors"
              title="Sembunyikan Sidebar"
            >
              <PanelLeftClose size={18} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup menu"
              className="rounded-lg p-1.5 text-text-muted hover:bg-bg-subtle sm:hidden"
            >
              <X size={18} />
            </button>
          </div>
        )}
      </div>

      {/* Active Organization & Role Card - Hidden when collapsed */}
      {!isCollapsed && (
        <div className="p-3 mx-2 my-2 rounded-xl bg-bg-subtle border border-border/60 space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Organisasi Aktif</span>
          <div className="flex flex-col items-start gap-1.5">
            <span className="font-bold text-sm text-text-heading leading-tight break-words">
              {organization?.name || 'Acme Corporation'}
            </span>
            <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${roleConfig.color}`}>
              <RoleIcon size={11} />
              {roleConfig.label}
            </span>
          </div>
        </div>
      )}

      {/* Main Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 space-y-4 py-2">
        <div>
          {!isCollapsed && (
            <p className="px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">Menu Utama</p>
          )}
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
                  } ${isCollapsed ? 'justify-center' : ''}`
                }
                title={isCollapsed ? 'Dashboard Proyek' : undefined}
              >
                <LayoutGrid size={18} />
                {!isCollapsed && <span>Dashboard Proyek</span>}
              </NavLink>
            </li>
            {['owner', 'admin', 'project_manager'].includes(userRole) && (
              <li>
                <NavLink
                  to="/performance"
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-accent/10 text-accent font-semibold border-r-2 border-accent'
                        : 'text-text-muted hover:bg-bg-subtle hover:text-text'
                    } ${isCollapsed ? 'justify-center' : ''}`
                  }
                  title={isCollapsed ? 'Performa Tim' : undefined}
                >
                  <TrendingUp size={18} />
                  {!isCollapsed && <span>Performa Tim</span>}
                </NavLink>
              </li>
            )}
            <li>
              <NavLink
                to="/settings/members"
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-accent/10 text-accent font-semibold border-r-2 border-accent'
                      : 'text-text-muted hover:bg-bg-subtle hover:text-text'
                  } ${isCollapsed ? 'justify-center' : ''}`
                }
                title={isCollapsed ? 'Pengaturan Anggota' : undefined}
              >
                <Users size={18} />
                {!isCollapsed && <span>Pengaturan Anggota</span>}
              </NavLink>
            </li>
            {canAccessAiSettings && (
              <li>
                <NavLink
                  to="/settings/ai"
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-accent/10 text-accent font-semibold border-r-2 border-accent'
                        : 'text-text-muted hover:bg-bg-subtle hover:text-text'
                    } ${isCollapsed ? 'justify-center' : ''}`
                  }
                  title={isCollapsed ? 'Pengaturan AI' : undefined}
                >
                  <Sparkles size={18} />
                  {!isCollapsed && <span>Pengaturan AI</span>}
                </NavLink>
              </li>
            )}
          </ul>
        </div>

        {/* Projects Section */}
        <div>
          {!isCollapsed && (
            <div className="flex items-center justify-between px-2.5 pb-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Daftar Proyek</p>
              {canCreateProject && (
                <button
                  type="button"
                  onClick={goToNewProject}
                  className="text-accent hover:text-accent-hover p-0.5 rounded hover:bg-accent/10 transition-colors"
                  title="Tambah Proyek Baru"
                >
                  <Plus size={16} />
                </button>
              )}
            </div>
          )}
          {isCollapsed && canCreateProject && (
            <button
              type="button"
              onClick={goToNewProject}
              className="w-full flex items-center justify-center text-accent hover:text-accent-hover p-2 rounded-lg hover:bg-accent/10 transition-colors"
              title="Tambah Proyek Baru"
            >
              <Plus size={18} />
            </button>
          )}

          {isLoading ? (
            <div className="space-y-2 px-2.5 py-1">
              <Skeleton className="h-8 w-full rounded-lg" />
              <Skeleton className="h-8 w-full rounded-lg" />
            </div>
          ) : projects.length === 0 ? (
            !isCollapsed && <p className="px-2.5 py-2 text-xs text-text-muted italic">Belum ada proyek aktif.</p>
          ) : (
            <ul className="space-y-1">
              {projects.map((project) => {
                const pId = project._id || project.id;
                return (
                  <li key={pId}>
                    <NavLink
                      to={`/projects/${pId}`}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex items-center justify-between truncate rounded-lg px-3 py-2 text-sm transition-all ${
                          isActive
                            ? 'bg-accent/10 text-accent font-semibold'
                            : 'text-text hover:bg-bg-subtle'
                        } ${isCollapsed ? 'justify-center' : ''}`
                      }
                      title={isCollapsed ? project.name : undefined}
                    >
                      <div className={`flex items-center gap-2 ${isCollapsed ? 'justify-center' : ''}`}>
                        <FolderKanban size={16} className="shrink-0 text-accent/80" />
                        {!isCollapsed && <span className="truncate">{project.name}</span>}
                      </div>
                      {!isCollapsed && <ChevronRight size={14} className="shrink-0 opacity-40" />}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </nav>

      {/* Footer Actions */}
      {canCreateProject && (
        <div className="border-t border-border p-3">
          <button
            type="button"
            onClick={goToNewProject}
            className={`w-full flex items-center justify-center gap-2 rounded-xl bg-accent text-sm font-semibold text-accent-fg hover:bg-accent-hover transition-all shadow-sm shadow-accent/20 ${
              isCollapsed ? 'px-2 py-2.5' : 'px-3 py-2.5'
            }`}
            title={isCollapsed ? 'Project Baru' : undefined}
          >
            <Plus size={16} strokeWidth={2.5} />
            {!isCollapsed && <span>Project Baru</span>}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop: persistent sidebar with transition */}
      <aside
        className={`hidden sm:block shrink-0 transition-[width] duration-300 ease-in-out overflow-hidden ${isCollapsed ? 'w-16' : 'w-64'}`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile: drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-40 sm:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
          <div className="absolute inset-y-0 left-0">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
