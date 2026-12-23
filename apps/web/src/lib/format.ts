import type { ApiMonitor, MetricsRange } from './api';

export function parseUtcDate(value: string): Date {
  // Handle SQLite datetime('now') format: "YYYY-MM-DD HH:MM:SS"
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  return new Date(normalized);
}

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) return 'Never';
  const date = parseUtcDate(value);
  if (Number.isNaN(date.getTime())) return '—';

  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function formatUtcTimestamp(value: string): string {
  const date = parseUtcDate(value);
  if (Number.isNaN(date.getTime())) return value;
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss} UTC`;
}

export function formatUtcShortLabel(value: string, range: MetricsRange): string {
  const date = parseUtcDate(value);
  if (Number.isNaN(date.getTime())) return value;
  if (range === '24h') {
    const hh = String(date.getUTCHours()).padStart(2, '0');
    const mm = String(date.getUTCMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  });
}

export function formatUtcDateTime(value: string): string {
  const date = parseUtcDate(value);
  if (Number.isNaN(date.getTime())) return value;
  const monthDay = date.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  });
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${monthDay}, ${hh}:${mm} UTC`;
}

export function formatDateHeading(value: string): string {
  const date = parseUtcDate(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDuration(startedAt: string, resolvedAt: string | null): string {
  const start = parseUtcDate(startedAt).getTime();
  const end = resolvedAt ? parseUtcDate(resolvedAt).getTime() : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '—';
  const totalSec = Math.floor((end - start) / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min < 60) return sec > 0 ? `${min}m ${sec}s` : `${min}m`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return remMin > 0 ? `${hr}h ${remMin}m` : `${hr}h`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export interface AggregatedLatencyPoint {
  time: string;
  fullTime: string;
  p50: number;
  p95: number;
  p99: number;
  statusCode: number;
}

function calcPercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

/**
 * Aggregates check timestamps across all workspace monitors into P50/P95/P99
 * buckets for the Overview Global Response Latency Recharts area chart.
 */
export function buildAggregateLatencySeries(monitors: ApiMonitor[]): AggregatedLatencyPoint[] {
  const buckets = new Map<string, { latencies: number[]; statusCode: number; ts: number }>();

  for (const m of monitors) {
    for (const check of m.last_24_checks) {
      const date = parseUtcDate(check.checked_at);
      if (Number.isNaN(date.getTime())) continue;
      // Bucket to the nearest minute so simultaneous cron checks group cleanly
      const bucketKey = check.checked_at.slice(0, 16);
      const existing = buckets.get(bucketKey);
      if (existing) {
        existing.latencies.push(check.latency_ms);
        if (!check.is_up) existing.statusCode = check.status_code ?? 500;
      } else {
        buckets.set(bucketKey, {
          latencies: [check.latency_ms],
          statusCode: check.status_code ?? (check.is_up ? 200 : 500),
          ts: date.getTime(),
        });
      }
    }
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[1].ts - b[1].ts)
    .map(([key, bucket]) => {
      const sorted = [...bucket.latencies].sort((a, b) => a - b);
      const hhmm = key.slice(11, 16);
      return {
        time: hhmm,
        fullTime: `${hhmm} UTC`,
        p50: calcPercentile(sorted, 50),
        p95: calcPercentile(sorted, 95),
        p99: calcPercentile(sorted, 99),
        statusCode: bucket.statusCode,
      };
    });
}
