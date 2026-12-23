import type { ApiCheckLog } from '../../lib/api';
import { formatUtcTimestamp } from '../../lib/format';
import { HttpStatusPill } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';

interface HealthChecksTableProps {
  checks: ApiCheckLog[];
  loading?: boolean;
  intervalLabel?: string;
}

export function HealthChecksTable({
  checks,
  loading = false,
  intervalLabel = 'Every 5m',
}: HealthChecksTableProps) {
  return (
    <div className="bg-surface border border-border rounded-md overflow-hidden flex flex-col">
      <header className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
        <h2 className="font-title text-title-lg text-on-surface">Recent Health Checks</h2>
        <span className="font-mono text-mono-xs text-on-surface-subtle">{intervalLabel}</span>
      </header>

      <div className="w-full overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-border bg-surface-muted">
              <th scope="col" className="py-3 px-3 font-label text-label-md text-on-surface-muted">
                Timestamp
              </th>
              <th scope="col" className="py-3 px-3 font-label text-label-md text-on-surface-muted">
                Status Code
              </th>
              <th
                scope="col"
                className="py-3 px-3 text-right font-label text-label-md text-on-surface-muted"
              >
                Latency
              </th>
              <th scope="col" className="py-3 px-3 font-label text-label-md text-on-surface-muted">
                Notes
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx}>
                  <td className="py-3 px-3">
                    <Skeleton className="h-4 w-24" />
                  </td>
                  <td className="py-3 px-3">
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </td>
                  <td className="py-3 px-3 text-right">
                    <Skeleton className="h-4 w-12 ml-auto" />
                  </td>
                  <td className="py-3 px-3">
                    <Skeleton className="h-4 w-32" />
                  </td>
                </tr>
              ))
            ) : checks.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="py-10 px-4 text-center font-body text-body-sm text-on-surface-muted"
                >
                  No health checks recorded yet.
                </td>
              </tr>
            ) : (
              checks.map((log) => (
                <tr
                  key={log.id}
                  className={`transition-colors duration-state-change ${
                    log.is_up
                      ? 'hover:bg-surface-elevated'
                      : 'bg-status-down-surface/60 hover:bg-status-down-surface'
                  }`}
                >
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {formatUtcTimestamp(log.checked_at)}
                    </span>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <HttpStatusPill
                      label={log.status_code !== null ? `${log.status_code}` : 'ERR'}
                      ok={log.is_up}
                    />
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <span
                      className={`font-mono text-mono-sm tabular-nums ${
                        log.is_up ? 'text-on-surface' : 'text-status-down'
                      }`}
                    >
                      {log.latency_ms} ms
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-mono text-mono-xs text-on-surface-muted truncate block max-w-[220px]">
                      {log.error_message || 'OK'}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
