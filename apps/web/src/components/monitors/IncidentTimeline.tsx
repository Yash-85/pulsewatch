import type { ApiIncident } from '../../lib/api';
import { formatDuration, formatUtcDateTime } from '../../lib/format';
import { Skeleton } from '../ui/Skeleton';

interface IncidentTimelineProps {
  incidents: ApiIncident[];
  loading?: boolean;
}

export function IncidentTimeline({ incidents, loading = false }: IncidentTimelineProps) {
  return (
    <div className="bg-surface border border-border rounded-md p-5 flex flex-col gap-4">
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-title text-title-lg text-on-surface">Incident Timeline</h2>
        <span className="font-mono text-mono-xs text-on-surface-subtle">History</span>
      </header>

      {loading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded" />
          ))}
        </div>
      ) : incidents.length === 0 ? (
        <div className="py-8 px-4 rounded bg-surface-muted border border-border text-center">
          <p className="font-body text-body-sm text-on-surface-muted">
            No incidents recorded for this monitor.
          </p>
        </div>
      ) : (
        <ol className="relative border-l border-border ml-2.5 pl-5 flex flex-col gap-4">
          {incidents.map((inc) => {
            const isOpen = inc.status === 'open';
            return (
              <li key={inc.id} className="relative">
                <span
                  className={`w-2.5 h-2.5 rounded-full border-2 border-surface absolute -left-[26px] top-1.5 ${
                    isOpen ? 'bg-status-down' : 'bg-status-up'
                  }`}
                  aria-hidden="true"
                />
                <article className="bg-surface-muted border border-border rounded p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-mono-xs px-2 py-0.5 rounded-sm ${
                        isOpen
                          ? 'text-status-down bg-status-down-surface'
                          : 'text-status-up bg-status-up-surface'
                      }`}
                    >
                      {isOpen ? 'Open' : 'Resolved'}
                    </span>
                    <span className="font-mono text-mono-xs text-on-surface-subtle tabular-nums">
                      {isOpen ? 'Ongoing: ' : 'Duration: '}
                      {formatDuration(inc.started_at, inc.resolved_at)}
                    </span>
                  </div>
                  <h3 className="font-title text-title-md text-on-surface">
                    {inc.cause || 'Endpoint unreachable'}
                  </h3>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-mono-xs text-on-surface-muted tabular-nums">
                      Started: {formatUtcDateTime(inc.started_at)}
                    </span>
                    {inc.resolved_at && (
                      <span className="font-mono text-mono-xs text-on-surface-muted tabular-nums">
                        Resolved: {formatUtcDateTime(inc.resolved_at)}
                      </span>
                    )}
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
