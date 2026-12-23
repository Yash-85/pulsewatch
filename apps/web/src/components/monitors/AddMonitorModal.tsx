import { useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { ApiError, type CreateMonitorInput } from '../../lib/api';
import { Button } from '../ui/Button';

interface MonitorFormModalProps {
  mode?: 'create' | 'edit';
  initialValues?: Partial<CreateMonitorInput>;
  onClose: () => void;
  onSubmit: (values: CreateMonitorInput) => Promise<void>;
}

export function AddMonitorModal({
  mode = 'create',
  initialValues,
  onClose,
  onSubmit,
}: MonitorFormModalProps) {
  const [name, setName] = useState(initialValues?.name ?? '');
  const [url, setUrl] = useState(initialValues?.url ?? '');
  const [method, setMethod] = useState<'GET' | 'POST' | 'HEAD'>(
    initialValues?.method === 'POST' || initialValues?.method === 'HEAD'
      ? initialValues.method
      : 'GET'
  );
  const [expectedStatus, setExpectedStatus] = useState(
    String(initialValues?.expected_status ?? 200)
  );
  const [timeoutMs, setTimeoutMs] = useState(String(initialValues?.timeout_ms ?? 5000));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const statusNum = Number.parseInt(expectedStatus, 10);
    const timeoutNum = Number.parseInt(timeoutMs, 10);

    if (!Number.isFinite(statusNum) || statusNum < 100 || statusNum > 599) {
      setError('Expected status code must be between 100 and 599.');
      return;
    }
    if (!Number.isFinite(timeoutNum) || timeoutNum < 1000 || timeoutNum > 30000) {
      setError('Timeout must be between 1000 and 30000 ms.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        url: url.trim(),
        method,
        expected_status: statusNum,
        timeout_ms: timeoutNum,
      });
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        const firstDetail = err.details ? Object.values(err.details).flat()[0] : undefined;
        setError(firstDetail || err.message);
      } else {
        setError('Failed to save monitor. Please check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="monitor-modal-title"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="w-full max-w-md rounded-md bg-surface border border-border-strong shadow-lg p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-2">
          <h2 id="monitor-modal-title" className="font-title text-title-lg text-on-surface">
            {mode === 'create' ? 'Add Monitor' : 'Edit Monitor Settings'}
          </h2>
          <Button
            variant="icon"
            aria-label="Close modal"
            disabled={submitting}
            onClick={onClose}
          >
            <X className="w-4 h-4" />
          </Button>
        </header>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded bg-status-down-surface border border-status-down/40 text-status-down"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="font-body text-body-sm">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-on-surface-muted">Monitor Name</span>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Auth Service"
              className="w-full px-3 py-2 rounded bg-surface-muted border border-border text-body-sm text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-on-surface-muted">Endpoint URL</span>
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://api.example.com/health"
              className="w-full px-3 py-2 rounded bg-surface-muted border border-border font-mono text-mono-sm text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
            />
          </label>

          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface-muted">HTTP Method</span>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as 'GET' | 'POST' | 'HEAD')}
                className="w-full px-2.5 py-2 rounded bg-surface-muted border border-border font-mono text-mono-xs text-on-surface focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="HEAD">HEAD</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface-muted">Expected Status</span>
              <input
                type="number"
                required
                min={100}
                max={599}
                value={expectedStatus}
                onChange={(e) => setExpectedStatus(e.target.value)}
                className="w-full px-3 py-2 rounded bg-surface-muted border border-border font-mono text-mono-sm text-on-surface tabular-nums focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface-muted">Timeout (ms)</span>
              <input
                type="number"
                required
                min={1000}
                max={30000}
                step={500}
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(e.target.value)}
                className="w-full px-3 py-2 rounded bg-surface-muted border border-border font-mono text-mono-sm text-on-surface tabular-nums focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
              />
            </label>
          </div>

          <p className="font-body text-body-sm text-on-surface-subtle">
            {mode === 'create'
              ? 'An initial health check runs immediately after saving. Private IPs and localhost are blocked.'
              : 'Changes apply to all future scheduled checks.'}
          </p>

          <footer className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={submitting}>
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>
                {submitting
                  ? mode === 'create'
                    ? 'Checking & Creating…'
                    : 'Saving…'
                  : mode === 'create'
                    ? 'Create Monitor'
                    : 'Save Changes'}
              </span>
            </Button>
          </footer>
        </form>
      </div>
    </div>
  );
}
