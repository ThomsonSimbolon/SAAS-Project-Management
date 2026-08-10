import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Menu, LogOut, Settings, Building, ShieldCheck, User, Sun, Moon, FolderKanban, X, Users } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import useProjects from '../../hooks/useProjects';
import useResolvedOrgId from '../../hooks/useResolvedOrgId';
import * as memberService from '../../services/memberService';
import { getMemberName, getMemberEmail } from '../../lib/memberShape';
import { Avatar } from '../ui/Avatar';
import NotificationBell from '../notification/NotificationBell';

export default function TopBar({ onOpenSidebar }) {
  const navigate = useNavigate();
  const { user, organization, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { orgId } = useResolvedOrgId();
  const { projects = [] } = useProjects(orgId);

  const [isMenuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [members, setMembers] = useState([]);
  const searchRef = useRef(null);

  const userRole = organization?.role || 'member';

  // Fetch org members for global search
  useEffect(() => {
    if (!orgId) return;
    memberService
      .listMembers(orgId)
      .then((data) => setMembers(data.members || []))
      .catch(() => {});
  }, [orgId]);

  // Handle outside click to close search dropdown
  useEffect(() => {
    function handleClickOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const q = searchQuery.trim().toLowerCase();
  const matchingProjects = q
    ? projects.filter((p) => (p.name || '').toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q))
    : [];
  const matchingMembers = q
    ? members.filter((m) => getMemberName(m).toLowerCase().includes(q) || getMemberEmail(m).toLowerCase().includes(q))
    : [];

  const hasResults = matchingProjects.length > 0 || matchingMembers.length > 0;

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
        <div className="relative w-full" ref={searchRef}>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => setSearchOpen(true)}
            placeholder="Cari proyek atau anggota tim..."
            aria-label="Cari proyek atau anggota"
            className="w-full rounded-xl border border-border bg-bg-subtle pl-9 pr-8 py-2 text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-accent transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-text-muted hover:text-text hover:bg-border/40"
            >
              <X size={14} />
            </button>
          )}

          {/* Global Search Overlay Dropdown */}
          {isSearchOpen && q && (
            <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-border bg-surface p-3 shadow-2xl space-y-3 max-h-96 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-150">
              {!hasResults ? (
                <p className="text-xs text-text-muted text-center py-3 italic">
                  Tidak ditemukan hasil untuk "{searchQuery}"
                </p>
              ) : (
                <>
                  {/* Matching Projects */}
                  {matchingProjects.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-text-muted px-2">
                        Proyek ({matchingProjects.length})
                      </p>
                      {matchingProjects.map((p) => (
                        <div
                          key={p._id || p.id}
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            navigate(`/projects/${p._id || p.id}`);
                          }}
                          className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-bg-subtle cursor-pointer transition-colors"
                        >
                          <div className="p-1.5 rounded-lg bg-accent/10 text-accent">
                            <FolderKanban size={16} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-text-heading truncate">{p.name}</p>
                            <p className="text-xs text-text-muted truncate">{p.description || 'Tidak ada deskripsi'}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Matching Members */}
                  {matchingMembers.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-border/50">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-text-muted px-2">
                        Anggota Tim ({matchingMembers.length})
                      </p>
                      {matchingMembers.map((m) => (
                        <div
                          key={m._id || m.id}
                          onClick={() => {
                            setSearchOpen(false);
                            setSearchQuery('');
                            navigate('/settings/members');
                          }}
                          className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-bg-subtle cursor-pointer transition-colors"
                        >
                          <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-500">
                            <Users size={16} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-text-heading truncate">{getMemberName(m)}</p>
                            <p className="text-xs text-text-muted truncate">{getMemberEmail(m)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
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
