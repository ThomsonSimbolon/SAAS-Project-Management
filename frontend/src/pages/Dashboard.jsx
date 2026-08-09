import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  FolderKanban, 
  Plus, 
  Users, 
  CheckCircle2, 
  Clock, 
  ShieldCheck, 
  ArrowUpRight,
  Kanban,
  Crown,
  User,
  Sparkles
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import Skeleton from '../components/ui/Skeleton';
import Alert from '../components/ui/Alert';
import EmptyState from '../components/EmptyState';
import CreateProjectModal from '../components/project/CreateProjectModal';
import useProjects from '../hooks/useProjects';
import useResolvedOrgId from '../hooks/useResolvedOrgId';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatShortDate } from '../lib/dateFormat';

const ROLE_BADGES = {
  owner: { label: 'Owner', color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20', icon: Crown },
  admin: { label: 'Admin', color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20', icon: ShieldCheck },
  project_manager: { label: 'Project Manager', color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20', icon: Kanban },
  member: { label: 'Member', color: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20', icon: User },
};

export default function Dashboard() {
  const { orgId, isResolvingOrg } = useResolvedOrgId();
  const { user, organization } = useAuth();
  const { projects, isLoading, error, setProjects } = useProjects(orgId);
  const [isModalOpen, setModalOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const userRole = organization?.role || 'member';
  const canCreateProject = ['owner', 'admin', 'project_manager'].includes(userRole);
  const roleConfig = ROLE_BADGES[userRole] || ROLE_BADGES.member;
  const RoleIcon = roleConfig.icon;

  useEffect(() => {
    if (searchParams.get('new') === '1' && orgId && canCreateProject) {
      setModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, orgId, canCreateProject]);

  function handleCreated(project) {
    setProjects((prev) => [project, ...prev]);
    setModalOpen(false);
    showToast('Proyek berhasil dibuat', { variant: 'success' });
    navigate(`/projects/${project._id}`);
  }

  return (
    <AppShell>
      <div className="w-full px-4 py-8 sm:px-6 lg:px-8 space-y-8 select-none">
        {/* Header Dashboard */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-2xl font-extrabold tracking-tight text-text-heading">Dashboard Proyek</h1>
              <span className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full border ${roleConfig.color}`}>
                <RoleIcon size={12} />
                {roleConfig.label}
              </span>
            </div>
            <p className="text-sm text-text-muted">
              Selamat datang kembali, <strong className="text-text-heading">{user?.name}</strong>. Kelola semua proyek dan alur kerja di <strong className="text-accent">{organization?.name || 'Organisasi'}</strong>.
            </p>
          </div>

          {canCreateProject && (
            <button
              type="button"
              disabled={!orgId}
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-accent text-accent-fg hover:bg-accent-hover transition-all shadow-md shadow-accent/20 hover:shadow-lg hover:shadow-accent/30 disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            >
              <Plus size={18} strokeWidth={2.5} />
              <span>Proyek Baru</span>
            </button>
          )}
        </div>

        {/* Stats Overview Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Proyek */}
          <div className="p-5 rounded-2xl bg-surface border border-border/80 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-1">Total Proyek</p>
              <h3 className="text-2xl font-extrabold text-text-heading">
                {isLoading ? <Skeleton className="h-8 w-12" /> : projects.length}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-accent/10 text-accent flex items-center justify-center">
              <FolderKanban size={22} />
            </div>
          </div>

          {/* Card 2: Proyek Aktif */}
          <div className="p-5 rounded-2xl bg-surface border border-border/80 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-1">Status Proyek</p>
              <h3 className="text-2xl font-extrabold text-status-success flex items-center gap-1.5">
                <CheckCircle2 size={20} />
                Aktif
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-status-success/10 text-status-success flex items-center justify-center">
              <Sparkles size={22} />
            </div>
          </div>

          {/* Card 3: Peran Organisasi */}
          <div className="p-5 rounded-2xl bg-surface border border-border/80 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-1">Peran Anda</p>
              <h3 className="text-lg font-bold text-text-heading capitalize">
                {userRole.replace('_', ' ')}
              </h3>
            </div>
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${roleConfig.color}`}>
              <RoleIcon size={22} />
            </div>
          </div>

          {/* Card 4: Organisasi */}
          <div className="p-5 rounded-2xl bg-surface border border-border/80 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-1">Organisasi</p>
              <h3 className="text-base font-bold text-text-heading truncate max-w-[140px]">
                {organization?.name || 'Acme Corp'}
              </h3>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
              <Users size={22} />
            </div>
          </div>
        </div>

        {/* Visual Analytics & Status Breakdown Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Card 1: Overview Progress Bar */}
          <div className="p-6 rounded-2xl bg-surface border border-border shadow-sm flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-text-heading">Analisis Progres Proyek</h3>
                <p className="text-xs text-text-muted mt-0.5">Penyelesaian task secara keseluruhan</p>
              </div>
              <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-accent/10 text-accent border border-accent/20">
                100% Active
              </span>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold text-text">
                <span>Penyelesaian Task</span>
                <span className="text-accent font-bold">Terpantau</span>
              </div>
              <div className="w-full h-3 rounded-full bg-bg-subtle overflow-hidden p-0.5 border border-border/40">
                <div className="h-full rounded-full bg-gradient-to-r from-accent via-indigo-500 to-emerald-500 transition-all duration-500 w-full" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs pt-2 border-t border-border/50">
              <div>
                <span className="block text-text-muted text-[10px]">Total Proyek</span>
                <span className="font-bold text-text-heading text-sm">{projects.length}</span>
              </div>
              <div>
                <span className="block text-text-muted text-[10px]">Status</span>
                <span className="font-bold text-status-success text-sm">Aktif</span>
              </div>
              <div>
                <span className="block text-text-muted text-[10px]">Alur Kerja</span>
                <span className="font-bold text-accent text-sm">Kanban</span>
              </div>
            </div>
          </div>

          {/* Card 2: Distribution Priority Chart */}
          <div className="p-6 rounded-2xl bg-surface border border-border shadow-sm flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-heading">Distribusi Prioritas</h3>
              <span className="text-xs text-text-muted">4 Tingkat Status</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 flex items-center justify-between">
                <span className="text-xs font-bold">Urgent</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 font-extrabold">Tinggi</span>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-between">
                <span className="text-xs font-bold">High</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 font-extrabold">Aktif</span>
              </div>
              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-between">
                <span className="text-xs font-bold">Medium</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/20 font-extrabold">Normal</span>
              </div>
              <div className="p-3 rounded-xl bg-zinc-500/10 border border-zinc-500/20 text-zinc-600 dark:text-zinc-400 flex items-center justify-between">
                <span className="text-xs font-bold">Low</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-500/20 font-extrabold">Rendah</span>
              </div>
            </div>
          </div>

          {/* Card 3: Quick Productivity Notice */}
          <div className="p-6 rounded-2xl bg-gradient-to-br from-accent/10 via-surface to-surface border border-accent/20 shadow-sm flex flex-col justify-between space-y-4">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-accent text-accent-fg">
                <Sparkles size={18} />
              </div>
              <div>
                <h3 className="text-base font-bold text-text-heading">Kolaborasi Real-Time</h3>
                <p className="text-xs text-text-muted">Pembaruan SSE Aktif</p>
              </div>
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              Seluruh perubahan status kolom, pergerakan task, komentar, dan lampiran diperbarui secara langsung di papan Kanban tanpa perlu refresh browser.
            </p>
            <div className="flex items-center gap-2 text-xs font-semibold text-accent">
              <span>Sistem Kolaborasi Tim Aktif</span>
              <ArrowUpRight size={14} />
            </div>
          </div>
        </div>

        {/* Error Alert Banner */}
        {error && (
          <Alert variant="danger" className="mb-4">
            Gagal memuat daftar proyek. Coba muat ulang halaman.
          </Alert>
        )}

        {/* Project Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-text-heading">Semua Proyek</h2>
            <span className="text-xs text-text-muted">{projects.length} Proyek Terdaftar</span>
          </div>

          {isResolvingOrg || (Boolean(orgId) && isLoading) ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-44 w-full rounded-2xl" />
              ))}
            </div>
          ) : !orgId ? null : projects.length === 0 ? (
            <EmptyState
              icon="📋"
              title="Belum Ada Proyek Aktif"
              description="Halaman ini menampilkan seluruh proyek aktif tempat Anda terdaftar sebagai anggota."
              action={
                canCreateProject ? (
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-accent text-accent-fg hover:bg-accent-hover transition-all shadow-md shadow-accent/20"
                  >
                    <Plus size={18} />
                    <span>Buat Proyek Baru</span>
                  </button>
                ) : null
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((project) => (
                <ProjectCard key={project._id} project={project} onOpen={() => navigate(`/projects/${project._id}`)} />
              ))}
            </div>
          )}
        </div>
      </div>

      <CreateProjectModal isOpen={isModalOpen} orgId={orgId} onClose={() => setModalOpen(false)} onCreated={handleCreated} />
    </AppShell>
  );
}

function ProjectCard({ project, onOpen }) {
  return (
    <div
      onClick={onOpen}
      className="group relative flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 shadow-sm hover:shadow-md hover:border-accent/50 transition-all cursor-pointer transform hover:-translate-y-1"
    >
      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="w-10 h-10 rounded-xl bg-accent/10 text-accent flex items-center justify-center group-hover:bg-accent group-hover:text-accent-fg transition-colors">
            <FolderKanban size={20} />
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-status-success/10 text-status-success border border-status-success/20">
            Aktif
          </span>
        </div>

        <h3 className="text-lg font-bold text-text-heading group-hover:text-accent transition-colors mb-2 line-clamp-1">
          {project.name}
        </h3>

        <p className="line-clamp-2 text-sm text-text-muted leading-relaxed mb-4">
          {project.description || 'Tidak ada deskripsi proyek.'}
        </p>
      </div>

      <div className="border-t border-border/60 pt-4 mt-2 flex items-center justify-between text-xs text-text-muted">
        {project.deadline ? (
          <div className="flex items-center gap-1.5 text-status-warning font-medium">
            <Clock size={14} />
            <span>Tenggat: {formatShortDate(project.deadline)}</span>
          </div>
        ) : (
          <span>Kanban Board</span>
        )}

        <span className="inline-flex items-center gap-1 font-semibold text-accent group-hover:translate-x-0.5 transition-transform">
          Buka Papan
          <ArrowUpRight size={14} />
        </span>
      </div>
    </div>
  );
}
