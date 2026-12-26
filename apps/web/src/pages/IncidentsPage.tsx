import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { ApiError, incidentsApi, type ApiIncidentWithMonitor } from '../lib/api';
import { formatDuration, formatUtcDateTime } from '../lib/format';
import { PageHeader } from '../components/layout/PageHeader';
import { MethodBadge, StatusBadge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { Skeleton } from '../components/ui/Skeleton';

type IncidentFilter = 'all' | 'open' | 'resolved';

const FILTER_OPTIONS: { value: IncidentFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
];

export function IncidentsPage() {
  const [filter, setFilter] = useState<IncidentFilter>('all');
  const [incidents, setIncidents] = useState<ApiIncidentWithMonitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const statusParam = filter === 'all' ? undefined : filter;
      const res = await incidentsApi.list(statusParam);
      setIncidents(res.incidents);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : 'Failed to load incidents.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadIncidents();
  }, [loadIncidents]);

  return (
    <>
      <PageHeader
        left={
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-on-surface">Incidents</h1>
            <p className="font-body text-body-sm text-on-surface-muted">
              Automated outage detection and recovery history across your workspace monitors.
            </p>
          </div>
        }
        right={
          <>
            <SegmentedControl
              options={FILTER_OPTIONS}
              value={filter}
              onChange={setFilter}
              ariaLabel="Filter incidents by status"
              mode="tabs"
              tone="surface"
            />
            <Button
              variant="icon"
              aria-label="Refresh incidents"
              onClick={() => void loadIncidents()}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            </Button>
          </>
        }
      />

      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-4 sm:gap-6 min-w-0">
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2.5 p-3.5 rounded-md bg-status-down-surface border border-status-down/40 text-status-down"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="font-body text-body-sm">{error}</span>
          </div>
        )}

        <section className="bg-surface border border-border rounded-md overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-surface-muted">
                  <th
                    scope="col"
                    className="py-3 px-4 font-label text-label-md text-on-surface-muted"
                  >
                    Status
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-4 font-label text-label-md text-on-surface-muted"
                  >
                    Monitor
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-4 font-label text-label-md text-on-surface-muted"
                  >
                    Diagnosis &amp; Recommended Fix
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-4 font-label text-label-md text-on-surface-muted"
                  >
                    Started
                  </th>
                  <th
                    scope="col"
                    className="py-3 px-4 text-right font-label text-label-md text-on-surface-muted"
                  >
                    Duration
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <tr key={idx}>
                      <td className="py-4 px-4">
                        <Skeleton className="h-5 w-16 rounded-full" />
                      </td>
                      <td className="py-4 px-4">
                        <Skeleton className="h-4 w-36" />
                      </td>
                      <td className="py-4 px-4">
                        <Skeleton className="h-4 w-56" />
                      </td>
                      <td className="py-4 px-4">
                        <Skeleton className="h-4 w-32" />
                      </td>
                      <td className="py-4 px-4 text-right">
                        <Skeleton className="h-4 w-16 ml-auto" />
                      </td>
                    </tr>
                  ))
                ) : (
                  incidents.map((inc) => (
                    <tr
                      key={inc.id}
                      className={`transition-colors duration-state-change ${
                        inc.status === 'open'
                          ? 'bg-status-down-surface/60 hover:bg-status-down-surface'
                          : 'hover:bg-surface-elevated'
                      }`}
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge
                          status={inc.status}
                          label={inc.status === 'open' ? 'Open' : 'Resolved'}
                          labelStyle="sans"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/monitors/${inc.monitor_id}`}
                            className="font-title text-title-md text-on-surface hover:text-electric-indigo transition-colors"
                          >
                            {inc.monitor_name}
                          </Link>
                          <MethodBadge method={inc.monitor_method} />
                        </div>
                        <span className="font-mono text-mono-xs text-on-surface-muted">
                          {inc.monitor_url}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="flex flex-col gap-1.5">
                          {inc.diagnosis && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-sm border font-mono text-mono-xs ${
                                  inc.diagnosis.severity === 'critical'
                                    ? 'bg-status-down-surface border-status-down/35 text-status-down'
                                    : inc.diagnosis.severity === 'warning'
                                      ? 'bg-status-degraded-surface border-status-degraded/35 text-status-degraded'
                                      : 'bg-status-up-surface border-status-up/35 text-status-up'
                                }`}
                              >
                                {inc.diagnosis.category}
                              </span>
                              <span className="font-label text-label-sm text-on-surface-subtle">
                                {inc.diagnosis.resourceFocus}
                              </span>
                            </div>
                          )}
                          <p className="font-body text-body-sm text-on-surface">
                            {inc.diagnosis?.likelyCause || inc.cause || 'Endpoint unreachable'}
                          </p>
                          {inc.diagnosis?.recommendations[0] && (
                            <p className="font-body text-body-sm text-on-surface-muted">
                              <span className="text-electric-indigo font-medium">Fix:</span>{' '}
                              {inc.diagnosis.recommendations[0]}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-mono text-mono-xs text-on-surface-muted tabular-nums">
                          {formatUtcDateTime(inc.started_at)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                          {formatDuration(inc.started_at, inc.resolved_at)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!loading && incidents.length === 0 && (
            <div className="py-12 px-6 flex flex-col items-center justify-center gap-2 text-center">
              <span className="w-10 h-10 rounded-full bg-status-up-surface border border-status-up/30 flex items-center justify-center text-status-up">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              </span>
              <p className="font-title text-title-md text-on-surface">No incidents found</p>
              <p className="font-body text-body-sm text-on-surface-muted">
                {filter === 'open'
                  ? 'All monitors are healthy with zero active incidents.'
                  : 'No outage or recovery events match the selected filter.'}
              </p>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
