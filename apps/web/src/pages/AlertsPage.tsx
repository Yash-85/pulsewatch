import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Mail,
  MessageSquare,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import {
  alertsApi,
  ApiError,
  type AlertSettingsResponse,
} from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import { PageHeader } from '../components/layout/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';
import { NoticeToast, type NoticeToastState } from '../components/ui/NoticeToast';

export function AlertsPage() {
  const [settings, setSettings] = useState<AlertSettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [webhookInput, setWebhookInput] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [helpOpen, setHelpOpen] = useState(true);
  const [toast, setToast] = useState<NoticeToastState | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await alertsApi.getSettings();
      setSettings(res);
      setEnabled(res.discord.configured ? res.discord.enabled : true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : 'Failed to load alert settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = webhookInput.trim();

    if (!trimmed && !settings?.discord.configured) {
      setToast({
        tone: 'error',
        message: 'Paste a valid Discord webhook URL (https://discord.com/api/webhooks/...).',
      });
      return;
    }

    setSaving(true);
    try {
      const res = await alertsApi.updateDiscord({
        ...(trimmed ? { webhookUrl: trimmed } : {}),
        enabled,
      });
      setSettings((prev) => (prev ? { ...prev, discord: res.discord } : prev));
      setEnabled(res.discord.enabled);
      setWebhookInput('');
      setToast({
        tone: 'success',
        message: trimmed
          ? 'Discord webhook saved and ready for downtime & recovery alerts.'
          : res.discord.enabled
            ? 'Discord alerts enabled.'
            : 'Discord alerts paused.',
      });
    } catch (err) {
      setToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to save Discord webhook.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async () => {
    const nextEnabled = !enabled;
    setEnabled(nextEnabled);

    // If a webhook is already saved on the server, persist toggle immediately
    if (settings?.discord.configured && !webhookInput.trim()) {
      setSaving(true);
      try {
        const res = await alertsApi.updateDiscord({ enabled: nextEnabled });
        setSettings((prev) => (prev ? { ...prev, discord: res.discord } : prev));
        setEnabled(res.discord.enabled);
        setToast({
          tone: 'info',
          message: res.discord.enabled ? 'Discord alerts enabled.' : 'Discord alerts disabled.',
        });
      } catch (err) {
        setEnabled(!nextEnabled);
        setToast({
          tone: 'error',
          message: err instanceof Error ? err.message : 'Failed to update toggle.',
        });
      } finally {
        setSaving(false);
      }
    }
  };

  const handleTest = async () => {
    const trimmed = webhookInput.trim();
    if (!trimmed && !settings?.discord.configured) {
      setToast({
        tone: 'error',
        message: 'Paste or save a Discord webhook URL before sending a test alert.',
      });
      return;
    }

    setTesting(true);
    try {
      const res = await alertsApi.testDiscord(trimmed || undefined);
      if (res.ok) {
        setToast({
          tone: 'success',
          message: 'Test alert delivered! Check your Discord channel.',
        });
      } else {
        setToast({
          tone: 'error',
          message: res.error || 'Discord rejected the test alert.',
        });
      }
    } catch (err) {
      setToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to send Discord test alert.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleClear = async () => {
    if (!window.confirm('Remove the saved Discord webhook URL for this workspace?')) return;
    setClearing(true);
    try {
      const res = await alertsApi.updateDiscord({ webhookUrl: '' });
      setSettings((prev) => (prev ? { ...prev, discord: res.discord } : prev));
      setWebhookInput('');
      setEnabled(true);
      setToast({
        tone: 'info',
        message: 'Discord webhook removed.',
      });
    } catch (err) {
      setToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to remove Discord webhook.',
      });
    } finally {
      setClearing(false);
    }
  };

  const discord = settings?.discord;
  const email = settings?.email;

  return (
    <>
      <PageHeader
        left={
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-on-surface">
              Alerts &amp; Integrations
            </h1>
            <p className="font-body text-body-sm text-on-surface-muted">
              Get instant downtime and recovery alerts in Discord or via email whenever a monitor
              changes state.
            </p>
          </div>
        }
      />

      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-4 sm:gap-6 min-w-0">
        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 p-3.5 rounded-md bg-status-down-surface border border-status-down/40 text-status-down"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="font-body text-body-sm">{error}</span>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void loadSettings()}>
              Retry
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6 items-start">
          {/* Card 1: Discord Webhook Alerts (Primary / Prominent) */}
          <Card className="flex flex-col gap-5 border-electric-indigo/40">
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded bg-electric-indigo-surface border border-electric-indigo/40 text-electric-indigo flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-title text-title-lg text-on-surface">
                    Discord Webhook Alerts
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    Rich red/green embed notifications for outages and recoveries.
                  </p>
                </div>
              </div>

              {loading ? (
                <Skeleton className="h-5 w-20 rounded-full" />
              ) : discord?.configured ? (
                <StatusBadge
                  status={discord.enabled ? 'up' : 'paused'}
                  label={discord.enabled ? 'Active' : 'Disabled'}
                  labelStyle="sans"
                />
              ) : (
                <StatusBadge status="pending" label="Not Configured" labelStyle="sans" />
              )}
            </header>

            {loading ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-10 w-full rounded" />
                <Skeleton className="h-9 w-44 rounded" />
              </div>
            ) : (
              <form onSubmit={handleSave} className="flex flex-col gap-4">
                {discord?.configured && discord.maskedUrl && (
                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded bg-surface-muted border border-border">
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-on-surface-subtle">
                        Saved Webhook{' '}
                        {discord.updatedAt ? `• Updated ${formatRelativeTime(discord.updatedAt)}` : ''}
                      </span>
                      <code className="font-mono text-mono-xs text-on-surface truncate">
                        {discord.maskedUrl}
                      </code>
                    </div>
                    <Button
                      variant="icon"
                      disabled={clearing}
                      aria-label="Remove saved Discord webhook"
                      title="Remove webhook"
                      onClick={() => void handleClear()}
                      className="hover:text-status-down hover:bg-status-down-surface"
                    >
                      {clearing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                )}

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-muted">
                    {discord?.configured ? 'Replace Webhook URL' : 'Webhook URL'}
                  </span>
                  <input
                    type="url"
                    value={webhookInput}
                    onChange={(e) => setWebhookInput(e.target.value)}
                    placeholder="https://discord.com/api/webhooks/..."
                    className="w-full px-3 py-2 rounded bg-surface-muted border border-border font-mono text-mono-sm text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
                  />
                </label>

                {/* Enable / Disable Toggle */}
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded bg-surface-muted border border-border">
                  <div className="flex flex-col">
                    <span className="font-label text-label-md text-on-surface">
                      Enable Discord notifications
                    </span>
                    <span className="font-body text-body-sm text-on-surface-subtle">
                      Triggers on Cron checks and manual Ping Now transitions.
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label="Enable Discord notifications"
                    disabled={saving}
                    onClick={() => void handleToggle()}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-state-change focus:outline-none focus:ring-2 focus:ring-electric-indigo disabled:opacity-50 ${
                      enabled
                        ? 'bg-primary border-electric-indigo/60'
                        : 'bg-background border-border-strong'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform duration-150 mt-[3px] ${
                        enabled ? 'translate-x-[22px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </button>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button type="submit" variant="primary" disabled={saving || testing}>
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{saving ? 'Saving…' : 'Save Webhook'}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    disabled={testing || saving || (!discord?.configured && !webhookInput.trim())}
                    onClick={() => void handleTest()}
                  >
                    {testing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="w-3.5 h-3.5 text-electric-indigo" aria-hidden="true" />
                    )}
                    <span>{testing ? 'Sending…' : 'Send Test Alert'}</span>
                  </Button>
                </div>
              </form>
            )}

            {/* Collapsible 3-step guide */}
            <div className="rounded bg-surface-muted border border-border overflow-hidden">
              <button
                type="button"
                onClick={() => setHelpOpen((prev) => !prev)}
                aria-expanded={helpOpen}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-surface-elevated transition-colors"
              >
                <span className="flex items-center gap-2 font-label text-label-md text-on-surface-muted">
                  <Info className="w-3.5 h-3.5 text-electric-indigo shrink-0" aria-hidden="true" />
                  <span>How to get a Discord Webhook URL</span>
                </span>
                {helpOpen ? (
                  <ChevronUp className="w-4 h-4 text-on-surface-subtle shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-on-surface-subtle shrink-0" />
                )}
              </button>
              {helpOpen && (
                <ol className="px-4 pb-3.5 pt-1 flex flex-col gap-1.5 font-body text-body-sm text-on-surface-muted border-t border-border list-decimal list-inside">
                  <li>
                    Open your Discord server and go to{' '}
                    <span className="text-on-surface font-medium">
                      Server Settings → Integrations → Webhooks
                    </span>
                    .
                  </li>
                  <li>
                    Click <span className="text-on-surface font-medium">New Webhook</span> and
                    choose the alert channel.
                  </li>
                  <li>
                    Click <span className="text-on-surface font-medium">Copy Webhook URL</span> and
                    paste it into the field above.
                  </li>
                </ol>
              )}
            </div>
          </Card>

          {/* Card 2: Email Alerts (Resend) */}
          <Card className="flex flex-col gap-5">
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded bg-surface-muted border border-border text-on-surface-muted flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-title text-title-lg text-on-surface">Email Alerts</h2>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    Automatic email notifications sent to the workspace owner via Resend.
                  </p>
                </div>
              </div>

              {loading ? (
                <Skeleton className="h-5 w-20 rounded-full" />
              ) : email?.configured ? (
                <StatusBadge status="up" label="Resend Connected" labelStyle="sans" />
              ) : (
                <StatusBadge status="degraded" label="Console Mode" labelStyle="sans" />
              )}
            </header>

            {loading ? (
              <div className="flex flex-col gap-2.5">
                <Skeleton className="h-12 w-full rounded" />
                <Skeleton className="h-12 w-full rounded" />
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded bg-surface-muted border border-border">
                  <span className="font-label text-label-md text-on-surface-muted">
                    Recipient Email
                  </span>
                  <span className="font-mono text-mono-xs text-on-surface truncate">
                    {email?.recipientEmail || '—'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded bg-surface-muted border border-border">
                  <span className="font-label text-label-md text-on-surface-muted">
                    From Address
                  </span>
                  <span className="font-mono text-mono-xs text-on-surface truncate">
                    {email?.fromEmail || 'onboarding@resend.dev'}
                  </span>
                </div>

                <div className="flex items-start gap-2.5 p-3.5 rounded bg-electric-indigo-surface/60 border border-electric-indigo/30">
                  <Info
                    className="w-4 h-4 text-electric-indigo shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-1 font-body text-body-sm text-on-surface-muted">
                    <p className="text-on-surface font-medium">
                      Discord Webhooks work immediately for all accounts with zero email sandbox
                      limits.
                    </p>
                    <p>
                      {email?.configured
                        ? email.sandboxMode
                          ? 'Resend is currently using onboarding@resend.dev (sandbox mode), which only delivers to the verified Resend account owner. Alerts are dispatched in parallel so email limits never block Discord.'
                          : 'Resend is configured with a verified sender domain and runs alongside Discord using non-blocking delivery.'
                        : 'RESEND_API_KEY is not set on this Worker, so email alerts are logged to the Worker console while Discord delivers live.'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      </main>

      <NoticeToast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
