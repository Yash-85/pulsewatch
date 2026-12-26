import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AggregatedLatencyPoint } from '../../lib/format';
import { Skeleton } from '../ui/Skeleton';

interface GlobalLatencyChartProps {
  data: AggregatedLatencyPoint[];
  loading?: boolean;
  p50Summary?: string;
  p95Summary?: string;
  p99Summary?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: AggregatedLatencyPoint;
  }>;
}

function LatencyTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  const ok = point.statusCode >= 200 && point.statusCode < 400;

  return (
    <div
      role="status"
      className="flex flex-col gap-1.5 px-3 py-2.5 rounded bg-surface-elevated border border-border-strong shadow-lg min-w-[180px]"
    >
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono text-mono-xs text-on-surface-muted tabular-nums">
          {point.fullTime}
        </span>
        <span
          className={`font-mono text-mono-xs px-1.5 py-0.5 rounded-sm ${
            ok
              ? 'text-status-up bg-status-up-surface'
              : 'text-status-down bg-status-down-surface'
          }`}
        >
          HTTP {point.statusCode}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="font-label text-label-sm text-on-surface-muted">P50 Latency</span>
        <span className="font-mono text-mono-sm text-on-surface tabular-nums">{point.p50} ms</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="font-label text-label-sm text-on-surface-muted">P95 Latency</span>
        <span className="font-mono text-mono-sm text-cyan-accent tabular-nums">{point.p95} ms</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="font-label text-label-sm text-on-surface-muted">P99 Latency</span>
        <span className="font-mono text-mono-sm text-status-degraded tabular-nums">
          {point.p99} ms
        </span>
      </div>
    </div>
  );
}

export function GlobalLatencyChart({
  data,
  loading = false,
  p50Summary = '—',
  p95Summary = '—',
  p99Summary = '—',
}: GlobalLatencyChartProps) {
  const [visible, setVisible] = useState({ p50: true, p95: true, p99: true });

  const toggle = (key: 'p50' | 'p95' | 'p99') => {
    setVisible((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const maxVal = data.length > 0 ? Math.max(...data.map((d) => d.p99), 100) : 500;
  const yMax = Math.ceil(maxVal / 100) * 100;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMax * f));

  return (
    <section
      aria-label="Global Response Latency"
      className="bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col gap-4 min-w-0"
    >
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="font-title text-title-lg text-on-surface">
            Global Response Latency (ms)
          </h2>
          <span className="font-mono text-mono-xs text-on-surface-subtle">
            Cloudflare edge probes
          </span>
        </div>

        {/* Interactive Legend Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={visible.p50}
            onClick={() => toggle('p50')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface-muted border border-border transition-opacity duration-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo ${
              visible.p50 ? 'text-on-surface opacity-100' : 'text-on-surface-subtle opacity-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-electric-indigo" aria-hidden="true" />
            <span className="font-mono text-mono-xs tabular-nums">P50 · {p50Summary}</span>
          </button>

          <button
            type="button"
            aria-pressed={visible.p95}
            onClick={() => toggle('p95')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface-muted border border-border transition-opacity duration-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo ${
              visible.p95 ? 'text-on-surface opacity-100' : 'text-on-surface-subtle opacity-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-cyan-accent" aria-hidden="true" />
            <span className="font-mono text-mono-xs tabular-nums">P95 · {p95Summary}</span>
          </button>

          <button
            type="button"
            aria-pressed={visible.p99}
            onClick={() => toggle('p99')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface-muted border border-border transition-opacity duration-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo ${
              visible.p99
                ? 'text-on-surface-muted opacity-100'
                : 'text-on-surface-subtle opacity-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-status-degraded" aria-hidden="true" />
            <span className="font-mono text-mono-xs tabular-nums">P99 · {p99Summary}</span>
          </button>
        </div>
      </header>

      {loading ? (
        <Skeleton className="w-full h-56 sm:h-64 rounded" />
      ) : data.length === 0 ? (
        <div className="w-full h-56 sm:h-64 rounded bg-surface-muted border border-border flex flex-col items-center justify-center gap-1.5 px-4 text-center">
          <p className="font-title text-title-md text-on-surface">No telemetry recorded yet</p>
          <p className="font-body text-body-sm text-on-surface-subtle">
            Add a monitor to start collecting P50, P95, and P99 response latency curves.
          </p>
        </div>
      ) : (
        <div className="w-full h-56 sm:h-64 pt-2 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
              <defs>
                <linearGradient id="p50-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366F1" stopOpacity={0.32} />
                  <stop offset="100%" stopColor="#6366F1" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="p95-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#06B6D4" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#06B6D4" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid stroke="#1F2937" strokeDasharray="4 4" vertical={false} />
              <XAxis
                dataKey="time"
                axisLine={{ stroke: '#1F2937' }}
                tickLine={false}
                tick={{ fill: '#848B98', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                dy={8}
              />
              <YAxis
                domain={[0, yMax]}
                ticks={yTicks}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#848B98', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              />
              <Tooltip
                content={<LatencyTooltip />}
                cursor={{ stroke: '#374151', strokeWidth: 1, strokeDasharray: '3 3' }}
              />

              {visible.p99 && (
                <Area
                  type="monotone"
                  dataKey="p99"
                  stroke="#F59E0B"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  strokeOpacity={0.75}
                  fill="none"
                  activeDot={{ r: 4, fill: '#F59E0B', stroke: '#0B0F19', strokeWidth: 2 }}
                />
              )}
              {visible.p95 && (
                <Area
                  type="monotone"
                  dataKey="p95"
                  stroke="#06B6D4"
                  strokeWidth={2}
                  fill="url(#p95-gradient)"
                  activeDot={{ r: 4, fill: '#06B6D4', stroke: '#0B0F19', strokeWidth: 2 }}
                />
              )}
              {visible.p50 && (
                <Area
                  type="monotone"
                  dataKey="p50"
                  stroke="#6366F1"
                  strokeWidth={2.25}
                  fill="url(#p50-gradient)"
                  activeDot={{ r: 4.5, fill: '#6366F1', stroke: '#0B0F19', strokeWidth: 2 }}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
