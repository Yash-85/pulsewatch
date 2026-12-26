import { useEffect } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';

export interface NoticeToastState {
  tone: 'success' | 'info' | 'error';
  message: string;
}

interface NoticeToastProps {
  toast: NoticeToastState | null;
  onDismiss: () => void;
}

export function NoticeToast({ toast, onDismiss }: NoticeToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 6000);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const styles =
    toast.tone === 'success'
      ? {
          box: 'bg-status-up-surface border-status-up/40 text-status-up',
          icon: <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />,
        }
      : toast.tone === 'error'
        ? {
            box: 'bg-status-down-surface border-status-down/40 text-status-down',
            icon: <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />,
          }
        : {
            box: 'bg-surface-elevated border-border-strong text-on-surface',
            icon: <Info className="w-4 h-4 shrink-0 mt-0.5 text-electric-indigo" aria-hidden="true" />,
          };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 shadow-lg flex items-start gap-3 px-4 py-3 rounded-md border ${styles.box}`}
    >
      {styles.icon}
      <p className="font-body text-body-sm text-on-surface flex-1 min-w-0">{toast.message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="text-on-surface-muted hover:text-on-surface transition-colors shrink-0"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
