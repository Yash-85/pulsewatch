import { useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Database,
  HardDrive,
  MemoryStick,
  Users,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ServerTelemetry, TelemetryHistoryPoint } from '../../lib/api';
import { formatUtcDateTime, formatUtcShortLabel } from '../../lib/format';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Skeleton } from '../ui/Skeleton';

type SnippetTab = 'json' | 'node' | 'python';

interface ServerTelemetryPanelProps {
  latestTelemetry?: ServerTelemetry | null;
  telemetryHistory?: TelemetryHistoryPoint[];
  loading?: boolean;
}

const SNIPPET_TABS: { value: SnippetTab; label: string }[] = [
  { value: 'json', label: 'JSON Schema' },
  { value: 'node', label: 'Node.js (Express)' },
  { value: 'python', label: 'Python (FastAPI)' },
];

const SNIPPETS: Record<SnippetTab, { header: string; code: string }> = {
  json: {
    header: 'GET /health — 200 OK (application/json)',
    code: `{
  "status": "ok",
  "cpu_percent": 32,
  "memory_percent": 46,
  "disk_percent": 51,
  "active_users": 140,
  "db_latency_ms": 24
}`,
  },
  node: {
    header: 'health.ts — Express + built-in os module',
    code: `import os from 'node:os';
import express from 'express';

const app = express();

app.get('/health', async (_req, res) => {
  const cpus = os.cpus().length || 1;
  const cpuPercent = Math.min(100, Math.round((os.loadavg()[0] / cpus) * 100));
  const memoryPercent = Math.round(((os.totalmem() - os.freemem()) / os.totalmem()) * 100);

  const dbStart = performance.now();
  // await db.query('SELECT 1');
  const dbLatencyMs = Math.round(performance.now() - dbStart);

  res.json({
    status: 'ok',
    cpu_percent: cpuPercent,
    memory_percent: memoryPercent,
    active_users: 0, // replace with your live session count
    db_latency_ms: dbLatencyMs,
  });
});`,
  },
  python: {
    header: 'main.py — FastAPI + psutil',
    code: `import time
import psutil
from fastapi import FastAPI

app = FastAPI()

@app.get("/health")
async def health():
    db_start = time.perf_counter()
    # await db.execute("SELECT 1")
    db_latency_ms = round((time.perf_counter() - db_start) * 1000)

    return {
        "status": "ok",
        "cpu_percent": psutil.cpu_percent(interval=0.1),
        "memory_percent": psutil.virtual_memory().percent,
        "disk_percent": psutil.disk_usage("/").percent,
        "active_users": 0,  # replace with your live session count
        "db_latency_ms": db_latency_ms,
    }`,
  },
};

function getPercentTone(pct: number): { text: string; bar: string; border: string } {
  if (pct >= 85) {
    return {
      text: 'text-status-down',
      bar: 'bg-status-down',
      border: 'border-status-down/40',
    };
  }
  if (pct >= 70) {
    return {
      text: 'text-status-degraded',
      bar: 'bg-status-degraded',
      border: 'border-status-degraded/40',
    };
  }
  return {
    text: 'text-status-up',
    bar: 'bg-status-up',
    border: 'border-border',
  };
}

function getDbLatencyTone(ms: number): { text: string; bar: string; border: string } {
  if (ms >= 300) {
    return { text: 'text-status-down', bar: 'bg-status-down', border: 'border-status-down/40' };
  }
  if (ms >= 150) {
    return {
      text: 'text-status-degraded',
      bar: 'bg-status-degraded',
      border: 'border-status-degraded/40',
    };
  }
  return { text: 'text-status-up', bar: 'bg-status-up', border: 'border-border' };
}

interface TelemetryChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: {
      fullTime: string;
      cpu?: number;
      ram?: number;
    };
  }>;
}

function TelemetryTooltip({ active, payload }: TelemetryChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  return (
    <div className="flex flex-col gap-1 px-3 py-2 rounded bg-surface-elevated border border-border-strong shadow-lg">
      <span className="font-mono text-mono-xs text-on-surface-muted tabular-nums">
        {pt.fullTime}
      </span>
      {pt.cpu !== undefined && (
        <div className="flex items-center justify-between gap-4">
          <span className="font-label text-label-sm text-on-surface-muted">CPU</span>
          <span className="font-mono text-mono-sm text-electric-indigo tabular-nums">
            {pt.cpu}%
          </span>
        </div>
      )}
      {pt.ram !== undefined && (
        <div className="flex items-center justify-between gap-4">
          <span className="font-label text-label-sm text-on-surface-muted">RAM</span>
          <span className="font-mono text-mono-sm text-cyan-accent tabular-nums">{pt.ram}%</span>
        </div>
      )}
    </div>
  );
}

export function ServerTelemetryPanel({
  latestTelemetry = null,
  telemetryHistory = [],
  loading = false,
}: ServerTelemetryPanelProps) {
  const [guideOpen, setGuideOpen] = useState(false);
  const [activeSnippet, setActiveSnippet] = useState<SnippetTab>('json');
  const [copied, setCopied] = useState(false);

  const currentSnippet = SNIPPETS[activeSnippet];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentSnippet.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  if (loading) {
    return (
      <section className="bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col gap-4">
        <Skeleton className="h-5 w-48" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded" />
          ))}
        </div>
      </section>
    );
  }

  // Empty / Opt-in guide when no telemetry JSON is returned by the endpoint
  if (!latestTelemetry) {
    return (
      <section
        aria-label="Unlock Server Telemetry"
        className="bg-surface border border-border rounded-md overflow-hidden"
      >
        <button
          type="button"
          onClick={() => setGuideOpen((prev) => !prev)}
          aria-expanded={guideOpen}
          className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-surface-elevated/60 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded bg-electric-indigo-surface border border-electric-indigo/40 text-electric-indigo flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-title text-title-md text-on-surface">
                Unlock Server Telemetry (CPU, RAM &amp; Users)
              </h2>
              <p className="font-body text-body-sm text-on-surface-muted truncate">
                Opt in by returning an optional JSON payload from your health check endpoint.
              </p>
            </div>
          </div>
          {guideOpen ? (
            <ChevronUp className="w-4 h-4 text-on-surface-subtle shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-on-surface-subtle shrink-0" />
          )}
        </button>

        {guideOpen && (
          <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-border flex flex-col gap-3">
            <p className="font-body text-body-sm text-on-surface-muted">
              PulseWatch automatically parses these optional numeric fields (up to 16 KB,
              snake_case or camelCase) on HTTP 2xx JSON responses to unlock real-time resource
              gauges and Layer 2 scaling advice:
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                options={SNIPPET_TABS}
                value={activeSnippet}
                onChange={(tab) => {
                  setActiveSnippet(tab);
                  setCopied(false);
                }}
                ariaLabel="Telemetry integration snippet language"
                mode="tabs"
                tone="muted"
              />
            </div>

            <div className="relative rounded bg-surface-muted border border-border overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border">
                <span className="font-mono text-mono-xs text-on-surface-subtle truncate">
                  {currentSnippet.header}
                </span>
                <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-status-up" aria-hidden="true" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-on-surface-muted" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </Button>
              </div>
              <pre className="p-3.5 font-mono text-mono-xs text-on-surface overflow-x-auto leading-relaxed">
                {currentSnippet.code}
              </pre>
            </div>
          </div>
        )}
      </section>
    );
  }

  const chartData = telemetryHistory.map((pt) => ({
    time: formatUtcShortLabel(pt.checked_at, '24h'),
    fullTime: formatUtcDateTime(pt.checked_at),
    cpu: pt.telemetry.cpu_percent,
    ram: pt.telemetry.memory_percent,
  }));

  const hasCpuOrRamSeries = chartData.some((d) => d.cpu !== undefined || d.ram !== undefined);

  const percentCards = [
    {
      key: 'cpu',
      label: 'CPU Usage',
      value: latestTelemetry.cpu_percent,
      Icon: Cpu,
    },
    {
      key: 'memory',
      label: 'Memory (RAM)',
      value: latestTelemetry.memory_percent,
      Icon: MemoryStick,
    },
    {
      key: 'disk',
      label: 'Disk Usage',
      value: latestTelemetry.disk_percent,
      Icon: HardDrive,
    },
  ];

  const dbTone =
    latestTelemetry.db_latency_ms !== undefined
      ? getDbLatencyTone(latestTelemetry.db_latency_ms)
      : null;

  return (
    <section
      aria-label="Deep Health Server Telemetry"
      className="bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col gap-4 min-w-0"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded bg-electric-indigo-surface border border-electric-indigo/40 text-electric-indigo flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-title text-title-lg text-on-surface">
              Server Telemetry (Deep Health)
            </h2>
            <p className="font-body text-body-sm text-on-surface-subtle">
              Live metrics extracted from endpoint JSON payload
            </p>
          </div>
        </div>
        <span className="font-mono text-mono-xs text-status-up bg-status-up-surface border border-status-up/30 px-2 py-0.5 rounded-full">
          Telemetry Active
        </span>
      </header>

      {/* 5 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 items-stretch">
        {percentCards.map(({ key, label, value, Icon }) => {
          const tone = value !== undefined ? getPercentTone(value) : null;
          return (
            <article
              key={key}
              className={`bg-surface-muted border ${tone?.border || 'border-border'} rounded p-3.5 flex flex-col justify-between gap-2.5`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-md text-on-surface-muted">{label}</span>
                <Icon className="w-4 h-4 text-on-surface-subtle shrink-0" aria-hidden="true" />
              </div>
              <p
                className={`font-headline text-headline-md font-mono tabular-nums ${tone?.text || 'text-on-surface-subtle'}`}
              >
                {value !== undefined ? `${value}%` : '—'}
              </p>
              <div className="w-full h-1.5 rounded-full bg-border overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${tone?.bar || 'bg-border'}`}
                  style={{ width: `${value !== undefined ? Math.min(100, Math.max(0, value)) : 0}%` }}
                />
              </div>
            </article>
          );
        })}

        {/* Active Users */}
        <article className="bg-surface-muted border border-border rounded p-3.5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-muted">Active Users</span>
            <Users className="w-4 h-4 text-on-surface-subtle shrink-0" aria-hidden="true" />
          </div>
          <p className="font-headline text-headline-md font-mono text-on-surface tabular-nums">
            {latestTelemetry.active_users !== undefined
              ? latestTelemetry.active_users.toLocaleString()
              : '—'}
          </p>
          <span className="font-mono text-mono-xs text-on-surface-subtle">
            {latestTelemetry.active_users !== undefined && latestTelemetry.active_users >= 500
              ? 'High traffic load'
              : 'Concurrent sessions'}
          </span>
        </article>

        {/* DB Latency */}
        <article
          className={`bg-surface-muted border ${dbTone?.border || 'border-border'} rounded p-3.5 flex flex-col justify-between gap-2.5`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-muted">DB Latency</span>
            <Database className="w-4 h-4 text-on-surface-subtle shrink-0" aria-hidden="true" />
          </div>
          <p
            className={`font-headline text-headline-md font-mono tabular-nums ${dbTone?.text || 'text-on-surface-subtle'}`}
          >
            {latestTelemetry.db_latency_ms !== undefined
              ? `${latestTelemetry.db_latency_ms} ms`
              : '—'}
          </p>
          <div className="w-full h-1.5 rounded-full bg-border overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${dbTone?.bar || 'bg-border'}`}
              style={{
                width: `${
                  latestTelemetry.db_latency_ms !== undefined
                    ? Math.min(100, Math.round((latestTelemetry.db_latency_ms / 500) * 100))
                    : 0
                }%`,
              }}
            />
          </div>
        </article>
      </div>

      {/* Compact CPU % & RAM % Line Chart */}
      {hasCpuOrRamSeries && (
        <div className="pt-2 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-muted">
              CPU % &amp; RAM % Trend
            </span>
            <div className="flex items-center gap-3 font-mono text-mono-xs">
              <span className="inline-flex items-center gap-1.5 text-on-surface-muted">
                <span className="w-2 h-2 rounded-full bg-electric-indigo" />
                CPU %
              </span>
              <span className="inline-flex items-center gap-1.5 text-on-surface-muted">
                <span className="w-2 h-2 rounded-full bg-cyan-accent" />
                RAM %
              </span>
            </div>
          </div>

          <div className="w-full h-44 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid stroke="#1F2937" strokeDasharray="4 4" vertical={false} />
                <XAxis
                  dataKey="time"
                  axisLine={{ stroke: '#1F2937' }}
                  tickLine={false}
                  tick={{ fill: '#848B98', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#848B98', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                />
                <Tooltip content={<TelemetryTooltip />} />
                <ReferenceLine y={85} stroke="#EF4444" strokeDasharray="3 3" strokeOpacity={0.7} />
                <Line
                  type="monotone"
                  dataKey="cpu"
                  stroke="#6366F1"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#6366F1', stroke: '#0B0F19', strokeWidth: 1.5 }}
                  activeDot={{ r: 4.5, fill: '#6366F1', stroke: '#0B0F19', strokeWidth: 2 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="ram"
                  stroke="#06B6D4"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#06B6D4', stroke: '#0B0F19', strokeWidth: 1.5 }}
                  activeDot={{ r: 4.5, fill: '#06B6D4', stroke: '#0B0F19', strokeWidth: 2 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
}
