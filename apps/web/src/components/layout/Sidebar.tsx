import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, workspace, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const statusPagePath = workspace ? `/status/${workspace.slug}` : '/status/demo';

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, match: (p: string) => p === '/' },
    {
      to: '/',
      label: 'Monitors',
      icon: Radio,
      match: (p: string) => p.startsWith('/monitors'),
    },
    {
      to: '/incidents',
      label: 'Incidents',
      icon: AlertTriangle,
      match: (p: string) => p.startsWith('/incidents'),
    },
    {
      to: statusPagePath,
      label: 'Status Pages',
      icon: Globe,
      match: (p: string) => p.startsWith('/status'),
    },
    {
      to: '/alerts',
      label: 'Alerts & Integrations',
      icon: BellRing,
      match: (p: string) => p.startsWith('/alerts'),
    },
    {
      to: '/settings',
      label: 'Settings',
      icon: Settings,
      match: (p: string) => p.startsWith('/settings'),
    },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <aside className="w-full lg:w-sidebar-width lg:min-h-screen shrink-0 bg-surface border-b lg:border-b-0 lg:border-r border-border flex flex-col justify-between p-4 gap-6">
      <div className="flex flex-col gap-5">
        {/* Top Logo Row */}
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
          <div className="flex items-center gap-2">
            <span className="font-mono text-mono-xs text-on-surface-subtle bg-surface-muted border border-border px-1.5 py-0.5 rounded-sm">
              v2.4
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated transition-colors duration-state-change"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Collapsible body on mobile; always visible on desktop */}
        <div className={`${mobileOpen ? 'flex' : 'hidden'} lg:flex flex-col gap-5`}>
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
                to={statusPagePath}
                target="_blank"
                rel="noopener noreferrer"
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
              const isActive = item.match(pathname);
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center justify-between gap-3 px-3 py-2 rounded transition-colors duration-state-change ease-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo ${
                    isActive
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={1.85} aria-hidden="true" />
                    <span className="font-label text-label-lg truncate">{item.label}</span>
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom User Profile & Logout */}
      <div
        className={`${mobileOpen ? 'flex' : 'hidden'} lg:flex flex-col gap-3 pt-4 border-t border-border`}
      >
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
    </aside>
  );
}
