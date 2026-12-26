import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BellRing,
  ExternalLink,
  Globe,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getInitials } from '../../lib/format';

export function Sidebar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, workspace, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const publicStatusPath = workspace ? `/status/${workspace.slug}` : '/status/demo';

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/monitors', label: 'Monitors', icon: Radio, end: false },
    { to: '/incidents', label: 'Incidents', icon: AlertTriangle, end: false },
    { to: '/status-pages', label: 'Status Pages', icon: Globe, end: false },
    { to: '/alerts', label: 'Alerts & Integrations', icon: BellRing, end: false },
    { to: '/settings', label: 'Settings', icon: Settings, end: false },
  ];

  // Auto-close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Close on Escape and lock body scroll while drawer is open
  useEffect(() => {
    if (!mobileOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const handleLogout = () => {
    setMobileOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  const renderNavBody = (onNavigate?: () => void) => (
    <>
      <div className="flex flex-col gap-5">
        {/* Active Workspace Card + Public Status Link */}
        <div className="flex flex-col gap-2">
          <div className="w-full flex items-center gap-2 px-3 py-2 rounded bg-surface-muted border border-border text-on-surface">
            <span className="w-2 h-2 rounded-full shrink-0 bg-status-up" aria-hidden="true" />
            <span className="font-label text-label-lg text-on-surface truncate">
              {workspace?.name || 'Workspace'}
            </span>
          </div>

          {workspace && (
            <Link
              to={publicStatusPath}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onNavigate}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-sm text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated border border-transparent hover:border-border transition-colors duration-state-change"
            >
              <span className="font-label text-label-sm truncate">View Public Status Page</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </Link>
          )}
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Primary navigation" className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-3 px-3 py-2 rounded transition-colors duration-state-change ease-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo ${
                    isActive
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" strokeWidth={1.85} aria-hidden="true" />
                  <span className="font-label text-label-lg truncate">{item.label}</span>
                </span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom User Profile & Logout */}
      <div className="flex flex-col gap-3 pt-4 border-t border-border">
        <div className="flex items-center gap-3 px-1">
          <div className="w-8 h-8 rounded-full bg-electric-indigo-surface border border-electric-indigo/40 flex items-center justify-center shrink-0">
            <span className="font-label text-label-md text-on-surface">
              {getInitials(user?.name || 'PW')}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-title text-title-md text-on-surface truncate">
              {user?.name || 'Account'}
            </p>
            <p className="font-label text-label-sm text-on-surface-subtle truncate">
              {user?.email || ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded bg-surface-muted hover:bg-surface-elevated border border-border hover:border-border-strong text-on-surface-muted hover:text-on-surface font-label text-label-md transition-colors duration-state-change focus:outline-none focus:ring-2 focus:ring-electric-indigo"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile / Tablet Top Header Bar (below lg) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-surface/95 backdrop-blur-sm border-b border-border flex items-center justify-between shrink-0">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo"
        >
          <span className="relative flex items-center justify-center w-8 h-8 rounded bg-electric-indigo-surface border border-electric-indigo/40 text-electric-indigo shadow-logo-glow">
            <HeartPulse className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
          </span>
          <span className="font-headline text-title-lg text-on-surface tracking-tight">
            PulseWatch
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          aria-controls="mobile-sidebar-drawer"
          className="inline-flex items-center justify-center w-9 h-9 rounded bg-surface-muted border border-border text-on-surface hover:bg-surface-elevated transition-colors duration-state-change focus:outline-none focus:ring-2 focus:ring-electric-indigo"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>
      </header>

      {/* Mobile Drawer Backdrop Overlay */}
      <div
        aria-hidden="true"
        onClick={() => setMobileOpen(false)}
        className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] transition-opacity duration-200 lg:hidden ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Mobile Slide-Over Drawer Sidebar */}
      <aside
        id="mobile-sidebar-drawer"
        aria-label="Mobile navigation"
        aria-hidden={!mobileOpen}
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[82vw] bg-surface border-r border-border shadow-2xl flex flex-col justify-between p-4 gap-6 overflow-y-auto transition-transform duration-200 ease-out lg:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between px-1">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo"
            >
              <span className="relative flex items-center justify-center w-8 h-8 rounded bg-electric-indigo-surface border border-electric-indigo/40 text-electric-indigo shadow-logo-glow">
                <HeartPulse className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="font-headline text-title-lg text-on-surface tracking-tight">
                PulseWatch
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated transition-colors duration-state-change focus:outline-none focus:ring-2 focus:ring-electric-indigo"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 flex flex-col justify-between gap-6">
          {renderNavBody(() => setMobileOpen(false))}
        </div>
      </aside>

      {/* Desktop Fixed Left Sidebar (lg and above) */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:w-sidebar-width shrink-0 bg-surface border-r border-border flex-col justify-between p-4 gap-6 overflow-y-auto">
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between px-1">
            <Link
              to="/"
              className="flex items-center gap-2.5 group rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo"
            >
              <span className="relative flex items-center justify-center w-8 h-8 rounded bg-electric-indigo-surface border border-electric-indigo/40 text-electric-indigo shadow-logo-glow">
                <HeartPulse className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="font-headline text-title-lg text-on-surface tracking-tight">
                PulseWatch
              </span>
            </Link>
            <span className="font-mono text-mono-xs text-on-surface-subtle bg-surface-muted border border-border px-1.5 py-0.5 rounded-sm">
              v2.4
            </span>
          </div>

          {renderNavBody()}
        </div>
      </aside>
    </>
  );
}
