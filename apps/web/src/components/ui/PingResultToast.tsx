import { useEffect } from 'react';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import type { PingMonitorResponse } from '../../lib/api';

export interface PingToastState {
  monitorName: string;
  result: PingMonitorResponse;
}

interface PingResultToastProps {
  toast: PingToastState | null;
  onDismiss: () => void;
  variant?: 'inline' | 'floating';
}

function formatPingSummary(result: PingMonitorResponse): string {
  const codeText =
    result.statusCode !== null
      ? result.statusCode === 200
        ? '200 OK'
        : `${result.statusCode}`
      : 'ERR';
  return `${result.status} · ${codeText} · ${result.latencyMs} ms`;
}

export function PingResultToast({
  toast,
  onDismiss,
  variant = 'floating',
}: PingResultToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 7000);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const isUp = toast.result.status === 'UP';
  const colorClass = isUp
    ? 'bg-status-up-surface border-status-up/40 text-status-up'
    : 'bg-status-down-surface border-status-down/40 text-status-down';

  const containerClass =
    variant === 'floating'
      ? 'fixed bottom-4 right-4 left-4 sm:left-auto sm:w-auto sm:max-w-md z-50 shadow-lg'
      : 'w-full';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${containerClass} flex items-start gap-3 px-4 py-3 rounded-md border ${colorClass}`}
    >
      {isUp ? (
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      ) : (
        <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-title text-title-md text-on-surface truncate">
            {toast.monitorName}
          </span>
          <span className="font-mono text-mono-xs tabular-nums">
            {formatPingSummary(toast.result)}
          </span>
        </div>
        {toast.result.errorMessage && (
          <p className="font-body text-body-sm text-on-surface-muted break-words">
            {toast.result.errorMessage}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss ping result"
        className="text-on-surface-muted hover:text-on-surface transition-colors shrink-0"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
