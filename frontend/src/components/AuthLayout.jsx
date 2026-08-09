import { Link } from 'react-router-dom';
import { Kanban, Users, BarChart2, Bell, LayoutGrid, ArrowLeft, CheckCircle2 } from 'lucide-react';

/**
 * AuthLayout — Ultra-premium split-screen design.
 * Kiri: Panel branding dengan gradien modern, fitur list, dan mini task card mockup.
 * Kanan: Area form dengan tombol navigasi "Kembali ke Beranda" & micro-interaction.
 */

const FEATURES = [
  { icon: Kanban,   label: 'Kanban board real-time' },
  { icon: Users,    label: 'Kolaborasi tim tanpa batas' },
  { icon: BarChart2, label: 'Laporan & aktivitas lengkap' },
  { icon: Bell,     label: 'Notifikasi instan' },
];

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="auth-layout">
      {/* === Panel Kiri: Branding === */}
      <div className="auth-brand-panel">
        <div className="auth-brand-content">
          {/* Logo */}
          <Link to="/" className="auth-logo group">
            <div className="auth-logo-icon group-hover:scale-105 transition-transform">
              <LayoutGrid size={22} strokeWidth={2} color="currentColor" />
            </div>
            <span className="auth-logo-text">ProjectFlow</span>
          </Link>

          {/* Headline */}
          <div className="auth-brand-headline">
            <h2>Kelola proyek tim dengan lebih</h2>
            <h2 className="auth-brand-highlight">cerdas &amp; efisien</h2>
          </div>
          <p className="auth-brand-desc">
            Satu platform untuk semua kebutuhan project management tim Anda.
            Dari Kanban board hingga kolaborasi real-time.
          </p>

          {/* Feature list */}
          <ul className="auth-feature-list">
            {FEATURES.map(({ icon: Icon, label }) => (
              <li key={label} className="auth-feature-item">
                <span className="auth-feature-icon">
                  <Icon size={16} strokeWidth={2} />
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ul>

          {/* Real Mini Task Card Mockup */}
          <div className="auth-mini-card">
            <div className="auth-mini-card-header">
              <span className="auth-mini-badge">Fitur Core 🚀</span>
              <span className="auth-mini-status">
                <CheckCircle2 size={13} />
                Selesai
              </span>
            </div>
            <h4 className="auth-mini-card-title">Project Manager Kanban Board</h4>
            <div className="auth-mini-card-footer">
              <div className="auth-mini-avatars">
                <span className="auth-avatar">AG</span>
                <span className="auth-avatar auth-avatar-2">JD</span>
              </div>
              <div className="auth-mini-progress-wrapper">
                <span className="auth-mini-progress-text">Progress 100%</span>
                <div className="auth-mini-progress">
                  <div className="auth-mini-progress-bar" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Glow background blobs */}
        <div className="auth-blob auth-blob-1" />
        <div className="auth-blob auth-blob-2" />
      </div>

      {/* === Panel Kanan: Form === */}
      <div className="auth-form-panel">
        {/* Top bar dengan link Kembali ke Beranda */}
        <div className="auth-top-bar">
          <Link to="/" className="auth-back-link">
            <ArrowLeft size={16} />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>

        {/* Logo mobile-only */}
        <Link to="/" className="auth-mobile-logo">
          <div className="auth-mobile-logo-icon">
            <LayoutGrid size={18} strokeWidth={1.75} color="currentColor" style={{ color: 'var(--color-accent-fg)' }} />
          </div>
          <span>ProjectFlow</span>
        </Link>

        <div className="auth-form-box">
          {/* Header */}
          <div className="auth-form-header">
            <h1 className="auth-form-title">{title}</h1>
            {subtitle && <p className="auth-form-subtitle">{subtitle}</p>}
          </div>

          {/* Konten form */}
          <div className="auth-form-body">
            {children}
          </div>

          {/* Footer */}
          {footer && (
            <div className="auth-form-footer">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
