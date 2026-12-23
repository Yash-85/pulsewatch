import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, HeartPulse, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';

export function LoginPage() {
  const { login, isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from || '/';

  if (!isLoading && isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach the PulseWatch API. Make sure the worker is running.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-on-background flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md flex flex-col gap-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center gap-3 text-center">
          <Link
            to="/login"
            className="flex items-center gap-2.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo"
          >
            <span className="relative flex items-center justify-center w-9 h-9 rounded bg-electric-indigo-surface border border-electric-indigo/40 text-electric-indigo shadow-logo-glow">
              <HeartPulse className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="font-headline text-headline-md text-on-surface tracking-tight">
              PulseWatch
            </span>
          </Link>
          <p className="font-body text-body-sm text-on-surface-muted">
            Sign in to monitor your APIs, latency telemetry, and incidents.
          </p>
        </div>

        {/* Login Card */}
        <Card padding="lg" className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-md text-on-surface">Sign in</h1>
            <p className="font-body text-body-sm text-on-surface-subtle">
              Enter your account credentials to continue.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded bg-status-down-surface border border-status-down/40 text-status-down"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="font-body text-body-sm">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface-muted">Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@pulsewatch.dev"
                className="w-full px-3 py-2 rounded bg-surface-muted border border-border text-body-md text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface-muted">Password</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 rounded bg-surface-muted border border-border text-body-md text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
              />
            </label>

            <Button type="submit" variant="primary" disabled={submitting} className="w-full py-2.5">
              {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
            </Button>
          </form>

          <p className="text-center font-body text-body-sm text-on-surface-muted pt-1 border-t border-border">
            New to PulseWatch?{' '}
            <Link
              to="/register"
              className="text-electric-indigo hover:text-on-surface font-medium transition-colors duration-state-change"
            >
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
