import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Menu, LogOut, Settings, Building, ShieldCheck, User, Sun, Moon } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { Avatar } from '../ui/Avatar';
import NotificationBell from '../notification/NotificationBell';

export default function TopBar({ onOpenSidebar }) {
  const { user, organization, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [isMenuOpen, setMenuOpen] = useState(false);

  const userRole = organization?.role || 'member';

  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 select-none">
      <div className="flex items-center gap-2 flex-1 max-w-xl">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Buka menu"
          className="rounded-lg p-2 text-text-muted hover:bg-bg-subtle sm:hidden"
        >
          <Menu size={20} />
        </button>

        {/* Global Search Bar */}
        <div className="relative w-full">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
          <input
            type="search"
            placeholder="Cari proyek, tugas, atau anggota..."
            disabled
            title="Pencarian global segera hadir"
            aria-label="Cari (segera hadir)"
            className="w-full rounded-xl border border-border bg-bg-subtle pl-9 pr-4 py-2 text-sm text-text placeholder:text-text-muted disabled:cursor-not-allowed transition-colors"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Organization Plan Badge */}
        {organization?.name && (
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/10 border border-accent/20 text-xs font-semibold text-accent">
            <Building size={14} />
            <span>{organization.name}</span>
          </div>
        )}

        {/* Theme Switcher Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          title={isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          className="p-2 rounded-xl text-text-muted hover:text-text hover:bg-bg-subtle transition-all border border-transparent hover:border-border shrink-0"
        >
          {isDark ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} />}
        </button>

        {/* Notifications Dropdown */}
        <NotificationBell />

        {/* User Profile Menu Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Menu akun"
            className="flex items-center gap-2 p-1 rounded-full hover:bg-bg-subtle transition-colors ring-offset-2 focus:outline-none focus:ring-2 focus:ring-accent/30"
          >
            <Avatar user={user} size="sm" />
          </button>

          {isMenuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden="true" />
              <div className="absolute right-0 z-20 mt-2 w-64 rounded-2xl border border-border bg-surface p-2 shadow-xl animate-in fade-in slide-in-from-top-2 duration-150">
                {/* User Info Header */}
                <div className="px-3 py-2.5 border-b border-border mb-1">
                  <p className="font-bold text-sm text-text-heading truncate">{user?.name || 'User'}</p>
                  <p className="text-xs text-text-muted truncate mb-1.5">{user?.email}</p>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-accent/10 text-accent border border-accent/20 uppercase">
                    <ShieldCheck size={11} />
                    Peran: {userRole.replace('_', ' ')}
                  </span>
                </div>

                {/* Dropdown Menu Items */}
                <div className="space-y-0.5">
                  <Link
                    to="/settings/profile"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-text hover:bg-bg-subtle rounded-xl transition-colors font-medium"
                  >
                    <User size={16} className="text-text-muted" />
                    <span>Profil Saya</span>
                  </Link>

                  <Link
                    to="/settings/members"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-text hover:bg-bg-subtle rounded-xl transition-colors font-medium"
                  >
                    <Settings size={16} className="text-text-muted" />
                    <span>Pengaturan Anggota</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                    }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-status-danger hover:bg-status-danger/10 rounded-xl transition-colors font-semibold"
                  >
                    <LogOut size={16} />
                    <span>Keluar</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
