import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Plus, RefreshCw, Search } from 'lucide-react';
import {
  ApiError,
  incidentsApi,
  loadSampleMonitors,
  monitorsApi,
  type ApiMonitor,
  type CreateMonitorInput,
} from '../lib/api';
import { buildAggregateLatencySeries } from '../lib/format';
import { PageHeader } from '../components/layout/PageHeader';
import { LiveDot } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Skeleton } from '../components/ui/Skeleton';
import { KpiSparkline } from '../components/charts/KpiSparkline';
import { GlobalLatencyChart } from '../components/charts/GlobalLatencyChart';
import { MonitorsTable } from '../components/monitors/MonitorsTable';
import { AddMonitorModal } from '../components/monitors/AddMonitorModal';
import { PingResultToast, type PingToastState } from '../components/ui/PingResultToast';
import { NoticeToast, type NoticeToastState } from '../components/ui/NoticeToast';

const AUTO_REFRESH_MS = 30_000;

export function OverviewPage() {
  const [monitors, setMonitors] = useState<ApiMonitor[]>([]);
  const [openIncidentsCount, setOpenIncidentsCount] = useState<number>(0);
  const [latestIncidentMonitorName, setLatestIncidentMonitorName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [pingingId, setPingingId] = useState<string | null>(null);
  const [pingToast, setPingToast] = useState<PingToastState | null>(null);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [noticeToast, setNoticeToast] = useState<NoticeToastState | null>(null);

  const loadData = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    else setRefreshing(true);
    setError(null);

    try {
      const [monitorsRes, openIncRes] = await Promise.all([
        monitorsApi.list(),
        incidentsApi.list('open'),
      ]);
      setMonitors(monitorsRes.monitors);
      setOpenIncidentsCount(openIncRes.incidents.length);
      setLatestIncidentMonitorName(openIncRes.incidents[0]?.monitor_name ?? null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(true);
    const interval = window.setInterval(() => {
      void loadData(false);
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(interval);
  }, [loadData]);

  const kpis = useMemo(() => {
    const totalMonitors = monitors.length;
    const activeMonitors = monitors.filter((m) => m.is_active).length;
    const onlineMonitors = monitors.filter((m) => m.is_active && m.last_status === 'UP').length;
    const downMonitors = monitors.filter((m) => m.is_active && m.last_status === 'DOWN').length;

    const monitorsWithUptime = monitors.filter((m) => m.uptime_24h !== null);
    const overallUptime =
      monitorsWithUptime.length > 0
        ? monitorsWithUptime.reduce((sum, m) => sum + (m.uptime_24h ?? 0), 0) /
          monitorsWithUptime.length
        : null;

    const monitorsWithLatency = monitors.filter((m) => m.avg_latency_ms !== null);
    const avgResponseMs =
      monitorsWithLatency.length > 0
        ? Math.round(
            monitorsWithLatency.reduce((sum, m) => sum + (m.avg_latency_ms ?? 0), 0) /
              monitorsWithLatency.length
          )
        : null;

    const onlinePct =
      activeMonitors > 0 ? `${Math.round((onlineMonitors / activeMonitors) * 100)}% Online` : '—';

    return {
      totalMonitors,
      activeMonitors,
      onlinePct,
      downMonitors,
      overallUptime,
      avgResponseMs,
    };
  }, [monitors]);

  const chartSeries = useMemo(() => buildAggregateLatencySeries(monitors), [monitors]);
  const sparkValues = useMemo(() => chartSeries.slice(-10).map((p) => p.p50), [chartSeries]);
  const latestPoint = chartSeries.length > 0 ? chartSeries[chartSeries.length - 1] : null;

  const handleCreateMonitor = async (values: CreateMonitorInput) => {
    await monitorsApi.create(values);
    await loadData(false);
  };

  const handleToggleActive = async (monitor: ApiMonitor) => {
    await monitorsApi.update(monitor.id, { is_active: !monitor.is_active });
    await loadData(false);
  };

  const handleDeleteMonitor = async (monitor: ApiMonitor) => {
    await monitorsApi.remove(monitor.id);
    await loadData(false);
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
      await loadData(false);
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
      await loadData(false);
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

  const headerTone = kpis.downMonitors > 0 ? 'down' : 'up';
  const headerSubtitle =
    kpis.totalMonitors === 0
      ? 'No monitors configured yet'
      : kpis.downMonitors > 0
        ? `${kpis.downMonitors} ${kpis.downMonitors === 1 ? 'monitor' : 'monitors'} currently down`
        : 'All systems operational';

  return (
    <>
      <PageHeader
        left={
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-on-surface">System Overview</h1>
            <div className="flex items-center gap-2">
              <LiveDot size="sm" tone={headerTone} />
              <p className="font-body text-body-sm text-on-surface-muted">
                {headerSubtitle} • Auto-refresh{' '}
                <span className="font-mono tabular-nums">30s</span>
              </p>
            </div>
          </div>
        }
        right={
          <>
            <Button
              variant="icon"
              aria-label="Refresh dashboard"
              onClick={() => void loadData(false)}
              disabled={refreshing}
            >
              <RefreshCw
                className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </Button>

            <div className="relative min-w-[160px] flex-1 sm:flex-initial sm:w-56">
              <Search
                className="w-3.5 h-3.5 text-on-surface-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="monitor-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search monitors..."
                aria-label="Search monitors"
                className="w-full pl-9 pr-3 py-1.5 rounded bg-surface border border-border text-body-sm font-body text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
              />
            </div>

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
            <Button variant="secondary" size="sm" onClick={() => void loadData(false)}>
              Retry
            </Button>
          </div>
        )}

        {/* Top KPI Summary Row */}
        <section
          aria-label="Key performance indicators"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 items-stretch"
        >
          {/* Card 1: Overall Uptime */}
          <Card className="h-full flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-md text-on-surface-muted">Overall Uptime</h2>
              <span className="font-mono text-mono-xs text-status-up bg-status-up-surface px-2 py-0.5 rounded-sm tabular-nums whitespace-nowrap">
                24h avg
              </span>
            </header>
            {loading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <p className="font-headline text-headline-lg text-on-surface tabular-nums">
                {kpis.overallUptime !== null ? `${kpis.overallUptime.toFixed(2)}%` : '—'}
              </p>
            )}
          </Card>

          {/* Card 2: Avg Response Time */}
          <Card className="h-full flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-md text-on-surface-muted">Avg Response Time</h2>
              <span className="font-mono text-mono-xs text-on-surface-subtle whitespace-nowrap">
                24h global
              </span>
            </header>
            {loading ? (
              <Skeleton className="h-7 w-28" />
            ) : (
              <div className="flex items-end justify-between gap-3">
                <p className="font-headline text-headline-lg font-mono text-on-surface tabular-nums">
                  {kpis.avgResponseMs !== null ? `${kpis.avgResponseMs} ms` : '—'}
                </p>
                <KpiSparkline values={sparkValues} />
              </div>
            )}
          </Card>

          {/* Card 3: Active Monitors */}
          <Card padding="sm" className="h-full flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-1.5">
              <h2 className="font-label text-label-md text-on-surface-muted">Active Monitors</h2>
              <span className="font-mono text-mono-xs text-status-up shrink-0">
                {loading ? '' : kpis.onlinePct}
              </span>
            </header>
            {loading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <p className="font-headline text-headline-lg font-mono text-on-surface tabular-nums">
                {kpis.activeMonitors} / {kpis.totalMonitors}
              </p>
            )}
          </Card>

          {/* Card 4: Open Incidents */}
          <Card
            variant={openIncidentsCount > 0 ? 'outlined-danger' : 'elevated'}
            padding="sm"
            className="h-full flex flex-col justify-between gap-3"
          >
            <header className="flex items-center justify-between gap-1.5">
              <h2 className="font-label text-label-md text-on-surface-muted">Open Incidents</h2>
              {!loading &&
                (openIncidentsCount > 0 ? (
                  <span className="font-label text-label-sm text-status-down bg-status-down-surface border border-status-down/30 px-2 py-0.5 rounded-sm shrink-0">
                    Investigating
                  </span>
                ) : (
                  <span className="font-label text-label-sm text-status-up bg-status-up-surface border border-status-up/30 px-2 py-0.5 rounded-sm shrink-0">
                    Clear
                  </span>
                ))}
            </header>
            {loading ? (
              <Skeleton className="h-7 w-12" />
            ) : (
              <div className="flex items-center justify-between gap-2">
                <p className="font-headline text-headline-lg font-mono text-on-surface tabular-nums">
                  {openIncidentsCount}
                </p>
                {latestIncidentMonitorName && (
                  <span className="font-mono text-mono-xs text-status-down truncate">
                    {latestIncidentMonitorName}
                  </span>
                )}
              </div>
            )}
          </Card>
        </section>

        {/* Main Performance Chart Card */}
        <GlobalLatencyChart
          data={chartSeries}
          loading={loading}
          p50Summary={latestPoint ? `${latestPoint.p50}ms` : '—'}
          p95Summary={latestPoint ? `${latestPoint.p95}ms` : '—'}
          p99Summary={latestPoint ? `${latestPoint.p99}ms` : '—'}
        />

        {/* Monitored Endpoints Table */}
        <MonitorsTable
          monitors={monitors}
          searchQuery={searchQuery}
          loading={loading}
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
