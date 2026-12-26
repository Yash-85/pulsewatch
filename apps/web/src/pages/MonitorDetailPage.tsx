import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Download,
  Loader2,
  Pause,
  Play,
  SlidersHorizontal,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  ApiError,
  monitorsApi,
  type CreateMonitorInput,
  type MetricsRange,
  type MonitorMetricsResponse,
} from '../lib/api';
import { formatRelativeTime, formatUtcDateTime, formatUtcShortLabel } from '../lib/format';
import { PageHeader } from '../components/layout/PageHeader';
import { MethodBadge, StatusBadge, type BadgeStatus } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Skeleton } from '../components/ui/Skeleton';
import {
  MonitorLatencyChart,
  type MonitorChartPoint,
} from '../components/charts/MonitorLatencyChart';
import { HealthChecksTable } from '../components/monitors/HealthChecksTable';
import { IncidentTimeline } from '../components/monitors/IncidentTimeline';
import { RootCauseAdvisorCard } from '../components/monitors/RootCauseAdvisorCard';
import { ServerTelemetryPanel } from '../components/monitors/ServerTelemetryPanel';
import { AddMonitorModal } from '../components/monitors/AddMonitorModal';
import { PingResultToast, type PingToastState } from '../components/ui/PingResultToast';

function csvEscape(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function MonitorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [range, setRange] = useState<MetricsRange>('24h');
  const [data, setData] = useState<MonitorMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [pingToast, setPingToast] = useState<PingToastState | null>(null);

  const loadMetrics = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await monitorsApi.metrics(id, range);
      setData(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : 'Failed to load monitor metrics.');
    } finally {
      setLoading(false);
    }
  }, [id, range]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const chartData = useMemo<MonitorChartPoint[]>(() => {
    if (!data) return [];
    return data.latencySeries.map((pt) => ({
      time: formatUtcShortLabel(pt.checked_at, range),
      fullTime: formatUtcDateTime(pt.checked_at),
      latency: pt.latency_ms,
      statusCode: pt.status_code !== null ? `HTTP ${pt.status_code}` : 'ERR',
      isSpike: !pt.is_up,
    }));
  }, [data, range]);

  const handlePingNow = async () => {
    if (!data) return;
    setPinging(true);
    try {
      const result = await monitorsApi.ping(data.monitor.id);
      setPingToast({ monitorName: data.monitor.name, result });
      await loadMetrics();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setPingToast({
        monitorName: data.monitor.name,
        result: {
          status: 'DOWN',
          statusCode: null,
          latencyMs: 0,
          checkedAt: new Date().toISOString(),
          errorMessage: err instanceof Error ? err.message : 'Manual ping failed.',
        },
      });
    } finally {
      setPinging(false);
    }
  };

  const handleToggleActive = async () => {
    if (!data) return;
    setActionBusy(true);
    try {
      await monitorsApi.update(data.monitor.id, { is_active: !data.monitor.is_active });
      await loadMetrics();
    } finally {
      setActionBusy(false);
    }
  };

  const handleEditSubmit = async (values: CreateMonitorInput) => {
    if (!data) return;
    await monitorsApi.update(data.monitor.id, values);
    await loadMetrics();
  };

  const handleDelete = async () => {
    if (!data) return;
    if (!window.confirm(`Delete "${data.monitor.name}" and all of its check history?`)) return;
    setActionBusy(true);
    try {
      await monitorsApi.remove(data.monitor.id);
      navigate('/', { replace: true });
    } finally {
      setActionBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (!data) return;
    const header = 'checked_at,status_code,latency_ms,is_up,error_message\n';
    const rows = data.recentChecks
      .map((c) =>
        [
          csvEscape(c.checked_at),
          csvEscape(c.status_code),
          csvEscape(c.latency_ms),
          csvEscape(c.is_up ? 'true' : 'false'),
          csvEscape(c.error_message),
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = data.monitor.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `${safeName}-${range}-checks.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const monitor = data?.monitor;
  const displayStatus: BadgeStatus = !monitor
    ? 'pending'
    : !monitor.is_active
      ? 'paused'
      : monitor.last_status === 'UP'
        ? 'up'
        : monitor.last_status === 'DOWN'
          ? 'down'
          : 'pending';

  const latestIncident = data?.incidents[0];

  if (!loading && error && !data) {
    return (
      <>
        <PageHeader
          left={
            <div className="flex flex-col gap-1">
              <Link
                to="/monitors"
                className="font-label text-label-md text-on-surface-muted hover:text-on-surface"
              >
                ← Back to Monitors
              </Link>
              <h1 className="font-headline text-headline-lg text-on-surface">Monitor Unavailable</h1>
            </div>
          }
        />
        <main className="flex-1 p-6">
          <div className="flex items-center gap-3 p-4 rounded-md bg-status-down-surface border border-status-down/40 text-status-down max-w-xl">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="font-body text-body-sm">{error}</p>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <PageHeader
        left={
          <div className="flex flex-col gap-1.5">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-on-surface-muted">
              <Link
                to="/monitors"
                className="font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors duration-state-change"
              >
                Monitors
              </Link>
              <span className="font-label text-label-md text-on-surface-subtle" aria-hidden="true">
                /
              </span>
              <span className="font-label text-label-md text-on-surface">
                {monitor?.name || 'Loading…'}
              </span>
            </nav>

            <div className="flex flex-wrap items-center gap-3">
              {loading && !monitor ? (
                <Skeleton className="h-7 w-52" />
              ) : (
                <>
                  <h1 className="font-headline text-headline-lg text-on-surface">
                    {monitor?.name}
                  </h1>
                  <StatusBadge
                    status={displayStatus}
                    size="md"
                    emphasized={displayStatus === 'up' || displayStatus === 'down'}
                  />
                </>
              )}
            </div>

            {monitor && (
              <div className="flex flex-wrap items-center gap-2">
                <MethodBadge method={monitor.method} accent />
                <span className="font-mono text-mono-md text-on-surface-muted break-all">
                  {monitor.url}
                </span>
              </div>
            )}
          </div>
        }
        right={
          monitor && (
            <>
              <Button variant="secondary" disabled={pinging || actionBusy} onClick={() => void handlePingNow()}>
                {pinging ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-electric-indigo" aria-hidden="true" />
                ) : (
                  <Zap className="w-3.5 h-3.5 text-electric-indigo" aria-hidden="true" />
                )}
                <span>{pinging ? 'Pinging…' : 'Ping Now'}</span>
              </Button>

              <Button variant="secondary" disabled={actionBusy} onClick={() => void handleToggleActive()}>
                {monitor.is_active ? (
                  <>
                    <Pause className="w-3.5 h-3.5 text-on-surface-muted" aria-hidden="true" />
                    <span>Pause Monitor</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-status-up" aria-hidden="true" />
                    <span>Resume Monitor</span>
                  </>
                )}
              </Button>

              <Button
                variant="secondary"
                disabled={!data || data.recentChecks.length === 0}
                onClick={handleExportCsv}
              >
                <Download className="w-3.5 h-3.5 text-on-surface-muted" aria-hidden="true" />
                <span>Export CSV Report</span>
              </Button>

              <Button variant="primary" onClick={() => setEditOpen(true)}>
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit Settings</span>
              </Button>

              <Button
                variant="icon"
                disabled={actionBusy}
                aria-label="Delete monitor"
                onClick={() => void handleDelete()}
                className="hover:text-status-down hover:bg-status-down-surface"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </Button>
            </>
          )
        }
      />

      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-4 sm:gap-6 min-w-0">
        <PingResultToast
          toast={pingToast}
          onDismiss={() => setPingToast(null)}
          variant="inline"
        />

        {/* Stats Strip */}
        <section
          aria-label="Monitor key metrics"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 items-stretch"
        >
          <Card padding="sm" className="h-full flex flex-col justify-between gap-2.5">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-md text-on-surface-muted">
                {range.toUpperCase()} Uptime
              </h2>
              {data?.summary.uptimePercent !== null && data?.summary.uptimePercent !== undefined && (
                <span
                  className={`font-mono text-mono-xs px-2 py-0.5 rounded-sm shrink-0 ${
                    data.summary.uptimePercent >= 99.5
                      ? 'text-status-up bg-status-up-surface'
                      : 'text-status-down bg-status-down-surface'
                  }`}
                >
                  {data.summary.uptimePercent >= 99.5 ? 'SLA Met' : 'Below SLA'}
                </span>
              )}
            </header>
            {loading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <p className="font-headline text-headline-lg font-mono text-on-surface tabular-nums">
                {data?.summary.uptimePercent !== null && data?.summary.uptimePercent !== undefined
                  ? `${data.summary.uptimePercent.toFixed(2)}%`
                  : '—'}
              </p>
            )}
          </Card>

          <Card padding="sm" className="h-full flex flex-col justify-between gap-2.5">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-md text-on-surface-muted">Average Latency</h2>
              <span className="font-mono text-mono-xs text-on-surface-subtle shrink-0">
                P50: {data?.summary.p50 !== null && data?.summary.p50 !== undefined ? `${data.summary.p50}ms` : '—'}
              </span>
            </header>
            {loading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <p className="font-headline text-headline-lg font-mono text-on-surface tabular-nums">
                {data?.summary.avgLatencyMs !== null && data?.summary.avgLatencyMs !== undefined
                  ? `${data.summary.avgLatencyMs} ms`
                  : '—'}
              </p>
            )}
          </Card>

          <Card padding="sm" className="h-full flex flex-col justify-between gap-2.5">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-md text-on-surface-muted">P95 Latency</h2>
              <span className="font-mono text-mono-xs text-cyan-accent shrink-0">
                P99: {data?.summary.p99 !== null && data?.summary.p99 !== undefined ? `${data.summary.p99}ms` : '—'}
              </span>
            </header>
            {loading ? (
              <Skeleton className="h-7 w-20" />
            ) : (
              <p className="font-headline text-headline-lg font-mono text-on-surface tabular-nums">
                {data?.summary.p95 !== null && data?.summary.p95 !== undefined
                  ? `${data.summary.p95} ms`
                  : '—'}
              </p>
            )}
          </Card>

          <Card padding="sm" className="h-full flex flex-col justify-between gap-2.5">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-label text-label-md text-on-surface-muted">Last Incident</h2>
              {latestIncident && (
                <span
                  className={`font-mono text-mono-xs px-2 py-0.5 rounded-sm shrink-0 border ${
                    latestIncident.status === 'open'
                      ? 'text-status-down bg-status-down-surface border-status-down/30'
                      : 'text-on-surface-muted bg-surface-muted border-border'
                  }`}
                >
                  {latestIncident.status === 'open' ? 'Open' : 'Resolved'}
                </span>
              )}
            </header>
            {loading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <p className="font-headline text-headline-lg text-on-surface tabular-nums">
                {latestIncident ? formatRelativeTime(latestIncident.started_at) : 'None'}
              </p>
            )}
          </Card>
        </section>

        {/* Response Time & Availability Chart */}
        <MonitorLatencyChart
          data={chartData}
          range={range}
          onRangeChange={setRange}
          loading={loading}
          p50={data?.summary.p50 ?? null}
          p95={data?.summary.p95 ?? null}
          p99={data?.summary.p99 ?? null}
        />

        {/* Root-Cause & Scaling Advisor */}
        <RootCauseAdvisorCard diagnosis={data?.diagnosis} loading={loading} />

        {/* Layer 2: Opt-In Server Telemetry */}
        <ServerTelemetryPanel
          latestTelemetry={data?.latestTelemetry}
          telemetryHistory={data?.telemetryHistory}
          loading={loading}
        />

        {/* 60% / 40% Split: Recent Check Logs & Incident Timeline */}
        <section
          aria-label="Recent check logs and incident history"
          className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start"
        >
          <div className="lg:col-span-3">
            <HealthChecksTable checks={data?.recentChecks || []} loading={loading} />
          </div>
          <div className="lg:col-span-2">
            <IncidentTimeline incidents={data?.incidents || []} loading={loading} />
          </div>
        </section>
      </main>

      {editOpen && monitor && (
        <AddMonitorModal
          mode="edit"
          initialValues={{
            name: monitor.name,
            url: monitor.url,
            method:
              monitor.method === 'POST' || monitor.method === 'HEAD' ? monitor.method : 'GET',
            expected_status: monitor.expected_status,
            timeout_ms: monitor.timeout_ms,
          }}
          onClose={() => setEditOpen(false)}
          onSubmit={handleEditSubmit}
        />
      )}
    </>
  );
}
