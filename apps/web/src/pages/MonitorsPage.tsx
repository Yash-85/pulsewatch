import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2, Plus, RefreshCw, Search, Sparkles } from 'lucide-react';
import {
  ApiError,
  loadSampleMonitors,
  monitorsApi,
  type ApiMonitor,
  type CreateMonitorInput,
} from '../lib/api';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { MonitorsTable } from '../components/monitors/MonitorsTable';
import { AddMonitorModal } from '../components/monitors/AddMonitorModal';
import { PingResultToast, type PingToastState } from '../components/ui/PingResultToast';
import { NoticeToast, type NoticeToastState } from '../components/ui/NoticeToast';

const AUTO_REFRESH_MS = 30_000;

export function MonitorsPage() {
  const [monitors, setMonitors] = useState<ApiMonitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [pingingId, setPingingId] = useState<string | null>(null);
  const [pingToast, setPingToast] = useState<PingToastState | null>(null);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [noticeToast, setNoticeToast] = useState<NoticeToastState | null>(null);

  const loadMonitors = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);
    setError(null);

    try {
      const res = await monitorsApi.list();
      setMonitors(res.monitors);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : 'Failed to load monitors.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadMonitors(true);
    const interval = window.setInterval(() => {
      void loadMonitors(false);
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(interval);
  }, [loadMonitors]);

  const counts = useMemo(() => {
    const up = monitors.filter((m) => m.is_active && m.last_status === 'UP').length;
    const down = monitors.filter((m) => m.is_active && m.last_status === 'DOWN').length;
    const paused = monitors.filter((m) => !m.is_active).length;
    return { total: monitors.length, up, down, paused };
  }, [monitors]);

  const handleCreateMonitor = async (values: CreateMonitorInput) => {
    await monitorsApi.create(values);
    await loadMonitors(false);
  };

  const handleToggleActive = async (monitor: ApiMonitor) => {
    await monitorsApi.update(monitor.id, { is_active: !monitor.is_active });
    await loadMonitors(false);
  };

  const handleDeleteMonitor = async (monitor: ApiMonitor) => {
    await monitorsApi.remove(monitor.id);
    await loadMonitors(false);
  };

  const handleLoadSamples = async () => {
    setLoadingSamples(true);
    try {
      const res = await loadSampleMonitors();
      setPingToast(null);
      setNoticeToast({
        tone: res.created.length > 0 ? 'success' : 'info',
        message: res.message,
      });
      await loadMonitors(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setNoticeToast({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Failed to load sample monitors.',
      });
    } finally {
      setLoadingSamples(false);
    }
  };

  const handlePingMonitor = async (monitor: ApiMonitor) => {
    setPingingId(monitor.id);
    try {
      const result = await monitorsApi.ping(monitor.id);
      setPingToast({ monitorName: monitor.name, result });
      await loadMonitors(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setPingToast({
        monitorName: monitor.name,
        result: {
          status: 'DOWN',
          statusCode: null,
          latencyMs: 0,
          checkedAt: new Date().toISOString(),
          errorMessage: err instanceof Error ? err.message : 'Manual ping failed.',
        },
      });
    } finally {
      setPingingId(null);
    }
  };

  return (
    <>
      <PageHeader
        left={
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-on-surface">Monitors</h1>
            <p className="font-body text-body-sm text-on-surface-muted tabular-nums">
              {counts.total} total •{' '}
              <span className="text-status-up">{counts.up} up</span> •{' '}
              <span className={counts.down > 0 ? 'text-status-down' : 'text-on-surface-muted'}>
                {counts.down} down
              </span>{' '}
              • {counts.paused} paused
            </p>
          </div>
        }
        right={
          <>
            <Button
              variant="icon"
              aria-label="Refresh monitors"
              onClick={() => void loadMonitors(false)}
              disabled={refreshing}
            >
              <RefreshCw
                className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </Button>

            <div className="relative min-w-[160px] flex-1 sm:flex-initial sm:w-64">
              <Search
                className="w-3.5 h-3.5 text-on-surface-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search monitors..."
                aria-label="Search monitors"
                className="w-full pl-9 pr-3 py-1.5 rounded bg-surface border border-border text-body-sm font-body text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
              />
            </div>

            {!loading && monitors.length < 3 && (
              <Button
                variant="secondary"
                size="sm"
                disabled={loadingSamples}
                onClick={() => void handleLoadSamples()}
              >
                {loadingSamples ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-electric-indigo" aria-hidden="true" />
                )}
                <span>
                  {loadingSamples ? 'Loading & pinging samples...' : 'Load Samples'}
                </span>
              </Button>
            )}

            <Button variant="primary" size="sm" onClick={() => setAddModalOpen(true)}>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Monitor</span>
            </Button>
          </>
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
            <Button variant="secondary" size="sm" onClick={() => void loadMonitors(false)}>
              Retry
            </Button>
          </div>
        )}

        <MonitorsTable
          monitors={monitors}
          searchQuery={searchQuery}
          loading={loading}
          showInlineActions
          pingingId={pingingId}
          loadingSamples={loadingSamples}
          onPing={handlePingMonitor}
          onLoadSamples={handleLoadSamples}
          onToggleActive={handleToggleActive}
          onDelete={handleDeleteMonitor}
          onAddClick={() => setAddModalOpen(true)}
        />
      </main>

      <PingResultToast toast={pingToast} onDismiss={() => setPingToast(null)} />
      <NoticeToast toast={noticeToast} onDismiss={() => setNoticeToast(null)} />

      {addModalOpen && (
        <AddMonitorModal
          mode="create"
          onClose={() => setAddModalOpen(false)}
          onSubmit={handleCreateMonitor}
        />
      )}
    </>
  );
}
