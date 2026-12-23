import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { HeartPulse } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3">
        <span className="flex items-center justify-center w-10 h-10 rounded bg-electric-indigo-surface border border-electric-indigo/40 text-electric-indigo shadow-logo-glow animate-pulse">
          <HeartPulse className="w-5 h-5" aria-hidden="true" />
        </span>
        <span className="font-mono text-mono-xs text-on-surface-subtle">
          Loading workspace…
        </span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
}
