import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  Bell,
  ClipboardCheck,
  FileSearch,
  LogIn,
  LogOut,
  PlusCircle,
  Radar,
  ShieldCheck,
  User
} from 'lucide-react';
import type { HealthStatusData, NotificationDTO } from '@traceback/shared';
import { useAuth } from '../../hooks/useAuth';
import { apiRequest } from '../../lib/apiClient';

interface AppShellProps {
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Investigation Hub', icon: Radar },
  { to: '/command-centre', label: 'Command Centre', icon: BarChart3 },
  { to: '/report/lost', label: 'Report Lost', icon: PlusCircle },
  { to: '/report/found', label: 'Report Found', icon: FileSearch }
];

export function AppShell({ children }: AppShellProps) {
  const location = useLocation();
  const { user, logout } = useAuth();
  const notifQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<NotificationDTO[]>('/notifications'),
    enabled: Boolean(user),
    refetchInterval: 30000
  });
  const unreadCount = (notifQuery.data?.data ?? []).filter((n) => !n.isRead).length;
  const navItems = [
    ...NAV_ITEMS,
    ...(user ? [{ to: '/claims', label: 'My Claims', icon: ShieldCheck }] : []),
    ...(user && (user.role === 'reviewer' || user.role === 'admin')
      ? [{ to: '/reviewer', label: 'Reviewer Queue', icon: ClipboardCheck }]
      : [])
  ];
  const healthQuery = useQuery({
    queryKey: ['system-health'],
    queryFn: () => apiRequest<HealthStatusData>('/health'),
    refetchInterval: 30000
  });

  const health = healthQuery.data?.data;
  const dbConnected = health?.database.status === 'connected';

  return (
    <div className="min-h-screen bg-canvas text-slate-100 flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-cyan-500 focus:px-4 focus:py-2 focus:text-slate-950 focus:font-semibold"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-surface-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-300">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-wider text-slate-100">
                TRACEBACK <span className="text-cyan-400">AI</span>
              </span>
              <span className="block text-xs text-slate-400">
                Lost &amp; Found Intelligence
              </span>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-300 hover:bg-surface-elevated hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            <div
              className="hidden sm:flex items-center gap-2 rounded-full border border-surface-border bg-surface-elevated px-3 py-1.5 text-xs"
              role="status"
              aria-live="polite"
            >
              <Activity
                className={`h-3.5 w-3.5 ${
                  healthQuery.isLoading
                    ? 'text-slate-400'
                    : dbConnected
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                }`}
                aria-hidden="true"
              />
              <span className="text-slate-300">
                {healthQuery.isLoading
                  ? 'Checking API...'
                  : healthQuery.isError
                    ? 'API Offline'
                    : dbConnected
                      ? 'System Operational'
                      : `API Up · DB ${health?.database.status ?? 'disconnected'}`}
              </span>
            </div>

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/notifications"
                  aria-label={`Notifications (${unreadCount} unread)`}
                  className="relative inline-flex items-center justify-center rounded-lg border border-surface-border bg-surface-elevated p-1.5 text-slate-300 hover:text-white"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-500 px-1 font-mono text-[10px] font-bold text-slate-950">
                      {unreadCount}
                    </span>
                  )}
                </Link>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface-elevated px-2.5 py-1.5 text-xs text-slate-200">
                  <User className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span>{user.name}</span>
                  {user.role !== 'user' && (
                    <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] uppercase text-indigo-300">
                      {user.role}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1 rounded-lg border border-surface-border px-2.5 py-1.5 text-xs text-slate-300 hover:bg-surface-elevated hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <Link
                to="/auth"
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 pb-20 md:pb-6">
        {children}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-surface-border bg-surface/95 py-2 backdrop-blur md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center gap-0.5 rounded-md px-3 py-1 text-[11px] font-medium ${
                isActive ? 'text-cyan-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
