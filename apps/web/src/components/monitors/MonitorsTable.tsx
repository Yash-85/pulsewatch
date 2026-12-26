import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type { ApiMonitor } from '../../lib/api';
import { formatRelativeTime } from '../../lib/format';
import { MethodBadge, StatusBadge, type BadgeStatus } from '../ui/Badge';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Skeleton } from '../ui/Skeleton';
import { UptimeSparkBars } from '../ui/UptimeBars';

export type StatusFilter = 'all' | 'up' | 'down' | 'paused';

const FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'up', label: 'Up' },
  { value: 'down', label: 'Down' },
  { value: 'paused', label: 'Paused' },
];

interface MonitorsTableProps {
  monitors: ApiMonitor[];
  searchQuery: string;
  loading?: boolean;
  showInlineActions?: boolean;
  pingingId?: string | null;
  loadingSamples?: boolean;
  onPing?: (monitor: ApiMonitor) => Promise<void>;
  onLoadSamples?: () => Promise<void>;
  onToggleActive: (monitor: ApiMonitor) => Promise<void>;
  onDelete: (monitor: ApiMonitor) => Promise<void>;
  onAddClick: () => void;
}

function getDisplayStatus(m: ApiMonitor): BadgeStatus {
  if (!m.is_active) return 'paused';
  if (m.last_status === 'UP') return 'up';
  if (m.last_status === 'DOWN') return 'down';
  return 'pending';
}

export function MonitorsTable({
  monitors,
  searchQuery,
  loading = false,
  showInlineActions = false,
  pingingId = null,
  loadingSamples = false,
  onPing,
  onLoadSamples,
  onToggleActive,
  onDelete,
  onAddClick,
}: MonitorsTableProps) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const query = searchQuery.trim().toLowerCase();
  const filtered = monitors.filter((m) => {
    const status = getDisplayStatus(m);
    const matchesStatus = filter === 'all' || status === filter;
    const matchesQuery =
      !query ||
      m.name.toLowerCase().includes(query) ||
      m.url.toLowerCase().includes(query) ||
      m.method.toLowerCase().includes(query);
    return matchesStatus && matchesQuery;
  });

  const handleToggle = async (m: ApiMonitor) => {
    setOpenMenuId(null);
    setBusyId(m.id);
    try {
      await onToggleActive(m);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (m: ApiMonitor) => {
    setOpenMenuId(null);
    if (!window.confirm(`Delete "${m.name}" and all of its check history?`)) return;
    setBusyId(m.id);
    try {
      await onDelete(m);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      aria-label="Monitored APIs"
      className="bg-surface border border-border rounded-md overflow-visible flex flex-col"
    >
      <header className="px-4 sm:px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="font-title text-title-lg text-on-surface">Monitored APIs</h2>
          {!loading && (
            <span className="font-mono text-mono-xs text-on-surface-subtle tabular-nums">
              {filtered.length} {filtered.length === 1 ? 'endpoint' : 'endpoints'}
            </span>
          )}
        </div>

        <SegmentedControl
          options={FILTER_OPTIONS}
          value={filter}
          onChange={setFilter}
          ariaLabel="Filter monitors by status"
          mode="tabs"
          tone="muted"
        />
      </header>

      <div className="w-full overflow-x-auto">
        <table className="w-full min-w-[740px] text-left border-collapse">
          <thead>
            <tr className="border-b border-border bg-surface-muted">
              <th scope="col" className="py-3 px-4 font-label text-label-md text-on-surface-muted">
                Status
              </th>
              <th scope="col" className="py-3 px-4 font-label text-label-md text-on-surface-muted">
                Monitor
              </th>
              <th scope="col" className="py-3 px-4 font-label text-label-md text-on-surface-muted">
                Method
              </th>
              <th
                scope="col"
                className="py-3 px-4 text-right font-label text-label-md text-on-surface-muted"
              >
                24h Uptime
              </th>
              <th
                scope="col"
                className="py-3 px-4 text-right font-label text-label-md text-on-surface-muted"
              >
                Avg Latency
              </th>
              <th scope="col" className="py-3 px-4 font-label text-label-md text-on-surface-muted">
                Last 24 Checks
              </th>
              <th
                scope="col"
                className="py-3 px-4 text-right font-label text-label-md text-on-surface-muted"
              >
                Last Checked
              </th>
              <th scope="col" className="py-3 px-4 text-right">
                <span className="sr-only">Actions</span>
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
                    <Skeleton className="h-4 w-36 mb-1.5" />
                    <Skeleton className="h-3 w-56" />
                  </td>
                  <td className="py-4 px-4">
                    <Skeleton className="h-5 w-12" />
                  </td>
                  <td className="py-4 px-4 text-right">
                    <Skeleton className="h-4 w-14 ml-auto" />
                  </td>
                  <td className="py-4 px-4 text-right">
                    <Skeleton className="h-4 w-12 ml-auto" />
                  </td>
                  <td className="py-4 px-4">
                    <Skeleton className="h-4 w-28" />
                  </td>
                  <td className="py-4 px-4 text-right">
                    <Skeleton className="h-4 w-14 ml-auto" />
                  </td>
                  <td className="py-4 px-4" />
                </tr>
              ))
            ) : (
              filtered.map((m) => {
                const status = getDisplayStatus(m);
                const isDown = status === 'down';
                const isBusy = busyId === m.id;
                const bars = m.last_24_checks.map((c) => ({
                  state: (c.is_up ? 'up' : 'down') as 'up' | 'down',
                  tooltip: `${c.checked_at} UTC • ${c.status_code ?? 'ERR'} • ${c.latency_ms}ms`,
                }));

                return (
                  <tr
                    key={m.id}
                    onClick={() => navigate(`/monitors/${m.id}`)}
                    className={`cursor-pointer transition-colors duration-state-change ${
                      isDown
                        ? 'bg-status-down-surface/60 hover:bg-status-down-surface'
                        : 'hover:bg-surface-elevated'
                    } ${isBusy ? 'opacity-60' : ''}`}
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={status} emphasized={isDown} />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-title text-title-md text-on-surface">{m.name}</span>
                        {isDown && m.latest_status_code && (
                          <span className="font-mono text-mono-xs text-status-down">
                            HTTP {m.latest_status_code}
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-mono-sm text-on-surface-muted">{m.url}</span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <MethodBadge method={m.method} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span
                        className={`font-mono text-mono-sm tabular-nums ${
                          isDown ? 'text-status-down' : 'text-on-surface'
                        }`}
                      >
                        {m.uptime_24h !== null ? `${m.uptime_24h.toFixed(2)}%` : '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span
                        className={`font-mono text-mono-sm tabular-nums ${
                          isDown ? 'text-status-down' : 'text-on-surface'
                        }`}
                      >
                        {m.avg_latency_ms !== null ? `${m.avg_latency_ms} ms` : '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <UptimeSparkBars
                        bars={bars}
                        ariaLabel={`${m.name} recent check history`}
                      />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span className="font-mono text-mono-xs text-on-surface-subtle tabular-nums">
                        {formatRelativeTime(m.last_checked_at)}
                      </span>
                    </td>
                    <td
                      className="py-3.5 px-4 text-right whitespace-nowrap relative"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {showInlineActions ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {onPing && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={isBusy || pingingId === m.id}
                              onClick={() => void onPing(m)}
                              className="px-2.5 py-1 text-label-md"
                            >
                              {pingingId === m.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Zap
                                  className="w-3.5 h-3.5 text-electric-indigo"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{pingingId === m.id ? 'Pinging…' : 'Ping Now'}</span>
                            </Button>
                          )}
                          <Button
                            variant="icon"
                            disabled={isBusy}
                            aria-label={
                              m.is_active ? `Pause ${m.name}` : `Resume ${m.name}`
                            }
                            title={m.is_active ? 'Pause monitor' : 'Resume monitor'}
                            onClick={() => void handleToggle(m)}
                          >
                            {m.is_active ? (
                              <Pause className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <Play className="w-4 h-4 text-status-up" aria-hidden="true" />
                            )}
                          </Button>
                          <Button
                            variant="icon"
                            disabled={isBusy}
                            aria-label={`Delete ${m.name}`}
                            title="Delete monitor"
                            onClick={() => void handleDelete(m)}
                            className="hover:text-status-down hover:bg-status-down-surface"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-1">
                          {onPing && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={isBusy || pingingId === m.id}
                              onClick={() => void onPing(m)}
                              className="px-2.5 py-1 text-label-md"
                            >
                              {pingingId === m.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Zap
                                  className="w-3.5 h-3.5 text-electric-indigo"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{pingingId === m.id ? 'Pinging…' : 'Ping Now'}</span>
                            </Button>
                          )}
                          <Button
                            variant="icon"
                            disabled={isBusy}
                            aria-label={`Actions for ${m.name}`}
                            aria-expanded={openMenuId === m.id}
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === m.id ? null : m.id))
                            }
                          >
                            <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                          </Button>

                          {openMenuId === m.id && (
                            <>
                              <div
                                className="fixed inset-0 z-20"
                                onClick={() => setOpenMenuId(null)}
                              />
                              <div
                                role="menu"
                                className="absolute right-4 top-12 z-30 w-44 rounded bg-surface-elevated border border-border-strong shadow-lg p-1 flex flex-col gap-0.5 text-left"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    navigate(`/monitors/${m.id}`);
                                  }}
                                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-sm font-label text-label-md text-on-surface-muted hover:text-on-surface hover:bg-surface transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Details</span>
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => void handleToggle(m)}
                                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-sm font-label text-label-md text-on-surface-muted hover:text-on-surface hover:bg-surface transition-colors"
                                >
                                  {m.is_active ? (
                                    <>
                                      <Pause className="w-3.5 h-3.5" />
                                      <span>Pause Monitor</span>
                                    </>
                                  ) : (
                                    <>
                                      <Play className="w-3.5 h-3.5 text-status-up" />
                                      <span>Resume Monitor</span>
                                    </>
                                  )}
                                </button>
                                <div className="my-0.5 border-t border-border" />
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => void handleDelete(m)}
                                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-sm font-label text-label-md text-status-down hover:bg-status-down-surface transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete Monitor</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!loading && monitors.length === 0 && (
        <div className="py-12 px-6 flex flex-col items-center justify-center gap-4 text-center">
          <span className="w-11 h-11 rounded-full bg-electric-indigo-surface border border-electric-indigo/40 flex items-center justify-center text-electric-indigo shadow-logo-glow">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1.5 max-w-md">
            <p className="font-headline text-title-lg text-on-surface">
              Start monitoring in one click
            </p>
            <p className="font-body text-body-sm text-on-surface-muted">
              Load 3 reliable starter endpoints (<span className="text-on-surface">PulseWatch Web</span>,{' '}
              <span className="text-on-surface">JSONPlaceholder API</span>, and{' '}
              <span className="text-on-surface">DummyJSON Health</span>) with immediate live pings,
              or add your own custom endpoint.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {onLoadSamples && (
              <Button
                variant="primary"
                size="sm"
                disabled={loadingSamples}
                onClick={() => void onLoadSamples()}
              >
                {loadingSamples ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {loadingSamples ? 'Loading & pinging samples...' : 'Load Sample Monitors'}
                </span>
              </Button>
            )}
            <Button
              variant={onLoadSamples ? 'secondary' : 'primary'}
              size="sm"
              disabled={loadingSamples}
              onClick={onAddClick}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Custom Monitor</span>
            </Button>
          </div>
        </div>
      )}

      {!loading && monitors.length > 0 && filtered.length === 0 && (
        <div className="py-10 px-6 text-center">
          <p className="font-body text-body-md text-on-surface-muted">
            No monitored endpoints match the current filter.
          </p>
        </div>
      )}
    </section>
  );
}
