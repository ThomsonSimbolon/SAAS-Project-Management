import { Link } from 'react-router-dom';
import { 
  LayoutGrid, 
  Kanban, 
  Users, 
  BarChart2, 
  ShieldCheck, 
  ArrowRight, 
  LogIn, 
  UserPlus, 
  CheckCircle2, 
  LogOut,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

export default function Home() {
  const { user, isAuthenticated, logout } = useAuth();

  return (
    <div className="min-h-svh flex flex-col bg-bg text-text selection:bg-accent/20">
      {/* Navigation Header */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-bg/80 border-b border-border transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent group-hover:scale-105 transition-transform">
              <LayoutGrid size={20} strokeWidth={2} />
            </div>
            <span className="font-bold text-lg text-text-heading tracking-tight">ProjectFlow</span>
          </Link>

          <nav className="flex items-center gap-3">
            {isAuthenticated ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-accent text-accent-fg hover:bg-accent-hover transition-all shadow-sm shadow-accent/20"
                >
                  <LayoutGrid size={16} />
                  Buka Dashboard
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border border-border text-text-muted hover:text-text hover:bg-bg-subtle transition-colors"
                >
                  <LogOut size={16} />
                  Keluar
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-border text-text hover:bg-bg-subtle transition-colors"
                >
                  <LogIn size={16} />
                  Masuk
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-accent text-accent-fg hover:bg-accent-hover transition-all shadow-sm shadow-accent/20"
                >
                  <UserPlus size={16} />
                  Daftar Gratis
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {/* Email Verification Alert Banner */}
        {isAuthenticated && user && !user.emailVerifiedAt && (
          <div className="bg-status-warning/10 border-b border-status-warning/20 px-4 py-3 text-center text-sm text-status-warning flex items-center justify-center gap-2">
            <Sparkles size={16} className="shrink-0" />
            <span>Harap verifikasi email Anda (<strong>{user.email}</strong>) untuk membuka semua fitur aplikasi.</span>
          </div>
        )}

        {/* Hero Section */}
        <section className="relative pt-16 pb-20 md:pt-24 md:pb-28 overflow-hidden">
          {/* Subtle Background Glow */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-accent/10 rounded-full blur-3xl pointer-events-none" />

          <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center relative z-10">
            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-accent/10 border border-accent/20 text-xs font-semibold text-accent mb-6">
              <Sparkles size={14} />
              <span>Platform SaaS Project Management</span>
            </div>

            {/* Headline */}
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-text-heading tracking-tight leading-[1.15] mb-6">
              Kelola Proyek &amp; Tugas Tim dengan Lebih{' '}
              <span className="bg-gradient-to-r from-accent via-accent-hover to-indigo-500 bg-clip-text text-transparent">
                Cerdas &amp; Efisien
              </span>
            </h1>

            {/* Subtitle */}
            <p className="text-lg sm:text-xl text-text-muted max-w-3xl mx-auto leading-relaxed mb-10">
              ProjectFlow menyediakan papan Kanban interaktif, kolaborasi real-time, manajemen peran (RBAC), dan pelacakan alur kerja proyek secara seamless.
            </p>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              {isAuthenticated ? (
                <Link
                  to="/dashboard"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold rounded-xl bg-accent text-accent-fg hover:bg-accent-hover transition-all shadow-md shadow-accent/25 hover:shadow-lg hover:shadow-accent/35"
                >
                  Buka Dashboard Proyek
                  <ArrowRight size={18} />
                </Link>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold rounded-xl bg-accent text-accent-fg hover:bg-accent-hover transition-all shadow-md shadow-accent/25 hover:shadow-lg hover:shadow-accent/35"
                  >
                    Mulai Gratis Sekarang
                    <ArrowRight size={18} />
                  </Link>
                  <Link
                    to="/login"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold rounded-xl border border-border bg-surface text-text hover:bg-bg-subtle transition-colors"
                  >
                    Sudah Punya Akun? Masuk
                  </Link>
                </>
              )}
            </div>

            {/* Features Checkpoints */}
            <div className="mt-12 flex flex-wrap items-center justify-center gap-6 text-sm text-text-muted">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-status-success" />
                <span>Gratis uji coba</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-status-success" />
                <span>Tanpa kartu kredit</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-status-success" />
                <span>Kolaborasi real-time</span>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Cards Section */}
        <section className="py-16 bg-bg-subtle border-y border-border">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-2xl sm:text-3xl font-bold text-text-heading mb-3">
                Fitur Unggulan untuk Produktivitas Tim
              </h2>
              <p className="text-text-muted">
                Dirancang khusus untuk mendukung fleksibilitas kerja tim modern.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Card 1 */}
              <div className="p-6 rounded-2xl bg-surface border border-border hover:border-accent/40 transition-colors shadow-sm">
                <div className="w-12 h-12 rounded-xl bg-accent/10 text-accent flex items-center justify-center mb-4">
                  <Kanban size={24} />
                </div>
                <h3 className="font-bold text-lg text-text-heading mb-2">Kanban Board</h3>
                <p className="text-sm text-text-muted leading-relaxed">
                  Visualisasikan progres tugas dengan drag &amp; drop mudah, filter prioritas, dan label warna.
                </p>
              </div>

              {/* Card 2 */}
              <div className="p-6 rounded-2xl bg-surface border border-border hover:border-accent/40 transition-colors shadow-sm">
                <div className="w-12 h-12 rounded-xl bg-accent/10 text-accent flex items-center justify-center mb-4">
                  <Users size={24} />
                </div>
                <h3 className="font-bold text-lg text-text-heading mb-2">Manajemen Anggota</h3>
                <p className="text-sm text-text-muted leading-relaxed">
                  Undang anggota tim via email dan atur hak akses dengan mudah dalam satu organisasi.
                </p>
              </div>

              {/* Card 3 */}
              <div className="p-6 rounded-2xl bg-surface border border-border hover:border-accent/40 transition-colors shadow-sm">
                <div className="w-12 h-12 rounded-xl bg-accent/10 text-accent flex items-center justify-center mb-4">
                  <ShieldCheck size={24} />
                </div>
                <h3 className="font-bold text-lg text-text-heading mb-2">RBAC &amp; Keamanan</h3>
                <p className="text-sm text-text-muted leading-relaxed">
                  Atur peran (Owner, Admin, Member, Viewer) dengan kontrol privasi yang ketat.
                </p>
              </div>

              {/* Card 4 */}
              <div className="p-6 rounded-2xl bg-surface border border-border hover:border-accent/40 transition-colors shadow-sm">
                <div className="w-12 h-12 rounded-xl bg-accent/10 text-accent flex items-center justify-center mb-4">
                  <BarChart2 size={24} />
                </div>
                <h3 className="font-bold text-lg text-text-heading mb-2">Aktivitas &amp; Laporan</h3>
                <p className="text-sm text-text-muted leading-relaxed">
                  Pantau riwayat aktivitas proyek dan status setiap tugas secara transparan.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-bg py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-text-muted">
          <div className="flex items-center gap-2">
            <LayoutGrid size={16} className="text-accent" />
            <span className="font-semibold text-text-heading">ProjectFlow</span>
            <span>— SaaS Project Management Platform</span>
          </div>
          <p>© {new Date().getFullYear()} ProjectFlow. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
