import type { HttpMethod } from '../../lib/api';

export type BadgeStatus =
  | 'up'
  | 'degraded'
  | 'down'
  | 'paused'
  | 'pending'
  | 'operational'
  | 'resolved'
  | 'outage'
  | 'open'
  | 'investigating'
  | 'recovered';

interface StatusBadgeProps {
  status: BadgeStatus;
  label?: string;
  size?: 'sm' | 'md';
  labelStyle?: 'mono' | 'sans';
  emphasized?: boolean;
}

const STATUS_STYLES: Record<
  BadgeStatus,
  { surface: string; border: string; borderEmph: string; text: string; dot: string; defaultLabel: string }
> = {
  up: {
    surface: 'bg-status-up-surface',
    border: 'border-status-up/30',
    borderEmph: 'border-status-up/40',
    text: 'text-status-up',
    dot: 'bg-status-up',
    defaultLabel: 'UP',
  },
  operational: {
    surface: 'bg-status-up-surface',
    border: 'border-status-up/30',
    borderEmph: 'border-status-up/40',
    text: 'text-status-up',
    dot: 'bg-status-up',
    defaultLabel: 'Operational',
  },
  resolved: {
    surface: 'bg-status-up-surface',
    border: 'border-status-up/30',
    borderEmph: 'border-status-up/40',
    text: 'text-status-up',
    dot: 'bg-status-up',
    defaultLabel: 'Resolved',
  },
  recovered: {
    surface: 'bg-status-up-surface',
    border: 'border-status-up/30',
    borderEmph: 'border-status-up/40',
    text: 'text-status-up',
    dot: 'bg-status-up',
    defaultLabel: 'Recovered',
  },
  degraded: {
    surface: 'bg-status-degraded-surface',
    border: 'border-status-degraded/30',
    borderEmph: 'border-status-degraded/40',
    text: 'text-status-degraded',
    dot: 'bg-status-degraded',
    defaultLabel: 'DEGRADED',
  },
  down: {
    surface: 'bg-status-down-surface',
    border: 'border-status-down/30',
    borderEmph: 'border-status-down/40',
    text: 'text-status-down',
    dot: 'bg-status-down',
    defaultLabel: 'DOWN',
  },
  outage: {
    surface: 'bg-status-down-surface',
    border: 'border-status-down/30',
    borderEmph: 'border-status-down/40',
    text: 'text-status-down',
    dot: 'bg-status-down',
    defaultLabel: 'Outage',
  },
  open: {
    surface: 'bg-status-down-surface',
    border: 'border-status-down/30',
    borderEmph: 'border-status-down/40',
    text: 'text-status-down',
    dot: 'bg-status-down',
    defaultLabel: 'Open',
  },
  investigating: {
    surface: 'bg-status-down-surface',
    border: 'border-status-down/30',
    borderEmph: 'border-status-down/40',
    text: 'text-status-down',
    dot: 'bg-status-down',
    defaultLabel: 'Investigating',
  },
  paused: {
    surface: 'bg-surface-muted',
    border: 'border-border-strong',
    borderEmph: 'border-border-strong',
    text: 'text-on-surface-muted',
    dot: 'bg-on-surface-subtle',
    defaultLabel: 'PAUSED',
  },
  pending: {
    surface: 'bg-surface-muted',
    border: 'border-border',
    borderEmph: 'border-border-strong',
    text: 'text-on-surface-muted',
    dot: 'bg-on-surface-subtle',
    defaultLabel: 'PENDING',
  },
};

export function StatusBadge({
  status,
  label,
  size = 'sm',
  labelStyle = 'mono',
  emphasized = false,
}: StatusBadgeProps) {
  const s = STATUS_STYLES[status];
  const paddingClass = size === 'md' ? 'px-3 py-1' : 'px-2.5 py-0.5';
  const dotClass = size === 'md' ? 'w-2 h-2' : 'w-1.5 h-1.5';
  const textClass =
    labelStyle === 'sans'
      ? 'font-label text-label-sm'
      : size === 'md'
        ? 'font-mono text-mono-sm'
        : 'font-mono text-mono-xs';

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 ${paddingClass} rounded-full border shrink-0 ${s.surface} ${
        emphasized ? s.borderEmph : s.border
      } ${s.text}`}
    >
      <span className={`${dotClass} rounded-full ${s.dot}`} aria-hidden="true" />
      <span className={textClass}>{label ?? s.defaultLabel}</span>
    </span>
  );
}

interface NumericBadgeProps {
  count: number;
}

export function NumericBadge({ count }: NumericBadgeProps) {
  return (
    <span
      role="status"
      className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-status-down-surface text-status-down border border-status-down/30 tabular-nums"
    >
      <span className="font-mono text-mono-xs">{count}</span>
    </span>
  );
}

interface LiveDotProps {
  size?: 'sm' | 'md';
  label?: string;
  tone?: 'up' | 'degraded' | 'down';
}

export function LiveDot({ size = 'sm', label = 'Live operational status', tone = 'up' }: LiveDotProps) {
  const dims = size === 'md' ? 'h-2.5 w-2.5' : 'h-2 w-2';
  const color =
    tone === 'down'
      ? 'bg-status-down'
      : tone === 'degraded'
        ? 'bg-status-degraded'
        : 'bg-status-up';

  return (
    <span role="status" aria-label={label} className={`relative inline-flex ${dims} shrink-0`}>
      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${color} opacity-75`} />
      <span className={`relative inline-flex rounded-full ${dims} ${color}`} />
    </span>
  );
}

interface MethodBadgeProps {
  method: HttpMethod | string;
  accent?: boolean;
}

export function MethodBadge({ method, accent = false }: MethodBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-sm border font-mono text-mono-xs ${
        accent
          ? 'text-on-surface bg-electric-indigo-surface border-electric-indigo/40'
          : 'text-on-surface-muted bg-surface-muted border-border'
      }`}
    >
      {method}
    </span>
  );
}

interface HttpStatusPillProps {
  label: string;
  ok: boolean;
}

export function HttpStatusPill({ label, ok }: HttpStatusPillProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full border font-mono text-mono-xs ${
        ok
          ? 'text-status-up bg-status-up-surface border-status-up/30'
          : 'text-status-down bg-status-down-surface border-status-down/40'
      }`}
    >
      {label}
    </span>
  );
}
