import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MetricsRange } from '../../lib/api';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Skeleton } from '../ui/Skeleton';

export interface MonitorChartPoint {
  time: string;
  fullTime: string;
  latency: number;
  statusCode: string;
  isSpike: boolean;
}

const RANGE_OPTIONS: { value: MetricsRange; label: string }[] = [
  { value: '24h', label: '24H' },
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
];

interface MonitorLatencyChartProps {
  data: MonitorChartPoint[];
  range: MetricsRange;
  onRangeChange: (range: MetricsRange) => void;
  loading?: boolean;
  p50?: number | null;
  p95?: number | null;
  p99?: number | null;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: MonitorChartPoint }>;
}

function SpikeTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;

  return (
    <div
      role="status"
      className={`flex flex-col gap-1 px-3 py-2 rounded bg-surface-elevated border shadow-lg ${
        pt.isSpike ? 'border-status-down/50' : 'border-border-strong'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono text-mono-xs text-on-surface-muted tabular-nums">
          {pt.fullTime}
        </span>
        <span
          className={`font-mono text-mono-xs px-1.5 py-0.5 rounded-sm ${
            pt.isSpike
              ? 'text-status-down bg-status-down-surface'
              : 'text-status-up bg-status-up-surface'
          }`}
        >
          {pt.statusCode}
        </span>
      </div>
      <span className="font-mono text-mono-sm text-on-surface tabular-nums">{pt.latency} ms</span>
    </div>
  );
}

interface CustomTickProps {
  x?: number;
  y?: number;
  payload?: { value: string };
  spikeTimes: Set<string>;
}

function CustomXAxisTick({ x = 0, y = 0, payload, spikeTimes }: CustomTickProps) {
  const val = payload?.value ?? '';
  const isSpike = spikeTimes.has(val);
  return (
    <text
      x={x}
      y={y + 14}
      textAnchor="middle"
      fill={isSpike ? '#EF4444' : '#848B98'}
      fontFamily="JetBrains Mono, monospace"
      fontSize={11}
    >
      {val}
    </text>
  );
}

export function MonitorLatencyChart({
  data,
  range,
  onRangeChange,
  loading = false,
  p50 = null,
  p95 = null,
  p99 = null,
}: MonitorLatencyChartProps) {
  const spikePoints = data.filter((p) => p.isSpike);
  const spikeTimes = new Set(spikePoints.map((p) => p.time));
  const maxVal = data.length > 0 ? Math.max(...data.map((d) => d.latency), 200) : 400;
  const yMax = Math.ceil(maxVal / 200) * 200;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(yMax * f));

  return (
    <section
      aria-label="Response Time and Availability"
      className="bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col gap-4 min-w-0"
    >
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-title text-title-lg text-on-surface">
            Response Time &amp; Availability
          </h2>
          {spikePoints.length > 0 && (
            <span className="font-mono text-mono-xs text-status-down bg-status-down-surface border border-status-down/30 px-2 py-0.5 rounded-sm tabular-nums">
              {spikePoints.length} failed {spikePoints.length === 1 ? 'check' : 'checks'}
            </span>
          )}
          <div className="flex items-center gap-2 font-mono text-mono-xs text-on-surface-subtle tabular-nums">
            <span>P50: {p50 !== null ? `${p50}ms` : '—'}</span>
            <span className="text-cyan-accent">P95: {p95 !== null ? `${p95}ms` : '—'}</span>
            <span className="text-status-degraded">P99: {p99 !== null ? `${p99}ms` : '—'}</span>
          </div>
        </div>

        <SegmentedControl
          options={RANGE_OPTIONS}
          value={range}
          onChange={onRangeChange}
          ariaLabel="Chart time range"
          mode="group"
          tone="muted"
          monospace
        />
      </header>

      {loading ? (
        <Skeleton className="w-full h-56 sm:h-64 rounded" />
      ) : data.length === 0 ? (
        <div className="w-full h-56 sm:h-64 rounded bg-surface-muted border border-border flex flex-col items-center justify-center gap-1.5 px-4 text-center">
          <p className="font-title text-title-md text-on-surface">No checks in this time range</p>
          <p className="font-body text-body-sm text-on-surface-subtle">
            Scheduled checks run every 5 minutes and will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="w-full h-56 sm:h-64 pt-2 min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 14, right: 16, left: -10, bottom: 8 }}>
              <defs>
                <linearGradient id="latency-area-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366F1" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#6366F1" stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid stroke="#1F2937" strokeDasharray="4 4" vertical={false} />
              <XAxis
                dataKey="time"
                axisLine={{ stroke: '#1F2937' }}
                tickLine={false}
                tick={(props) => <CustomXAxisTick {...props} spikeTimes={spikeTimes} />}
              />
              <YAxis
                domain={[0, yMax]}
                ticks={yTicks}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#848B98', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              />
              <Tooltip
                content={<SpikeTooltip />}
                cursor={{ stroke: '#374151', strokeWidth: 1, strokeDasharray: '3 3' }}
              />

              {spikePoints.map((sp, i) => (
                <ReferenceLine
                  key={`line-${sp.time}-${i}`}
                  x={sp.time}
                  stroke="#EF4444"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                />
              ))}

              <Area
                type="linear"
                dataKey="latency"
                stroke="#6366F1"
                strokeWidth={2.25}
                fill="url(#latency-area-fill)"
                activeDot={{ r: 4.5, fill: '#6366F1', stroke: '#0B0F19', strokeWidth: 2 }}
              />

              {spikePoints.map((sp, i) => (
                <ReferenceDot
                  key={`dot-${sp.time}-${i}`}
                  x={sp.time}
                  y={sp.latency}
                  r={5}
                  fill="#EF4444"
                  stroke="#0B0F19"
                  strokeWidth={2}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
