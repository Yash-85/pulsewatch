import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { DiagnosisSeverity, MonitorDiagnosis } from '../../lib/api';
import { Skeleton } from '../ui/Skeleton';

interface RootCauseAdvisorCardProps {
  diagnosis?: MonitorDiagnosis | null;
  loading?: boolean;
}

const SEVERITY_CONFIG: Record<
  DiagnosisSeverity,
  {
    label: string;
    cardBorder: string;
    pillClass: string;
    iconWrap: string;
    bulletClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  healthy: {
    label: 'Healthy',
    cardBorder: 'border-status-up/35',
    pillClass: 'bg-status-up-surface border-status-up/35 text-status-up',
    iconWrap: 'bg-status-up-surface border-status-up/35 text-status-up',
    bulletClass: 'bg-status-up',
    Icon: CheckCircle2,
  },
  warning: {
    label: 'Performance Warning',
    cardBorder: 'border-status-degraded/45',
    pillClass: 'bg-status-degraded-surface border-status-degraded/40 text-status-degraded',
    iconWrap: 'bg-status-degraded-surface border-status-degraded/40 text-status-degraded',
    bulletClass: 'bg-status-degraded',
    Icon: AlertTriangle,
  },
  critical: {
    label: 'Critical Outage',
    cardBorder: 'border-status-down/50',
    pillClass: 'bg-status-down-surface border-status-down/40 text-status-down',
    iconWrap: 'bg-status-down-surface border-status-down/40 text-status-down',
    bulletClass: 'bg-status-down',
    Icon: AlertOctagon,
  },
};

export function RootCauseAdvisorCard({ diagnosis, loading = false }: RootCauseAdvisorCardProps) {
  if (loading) {
    return (
      <section
        aria-label="Root-Cause and Scaling Advisor"
        className="bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-5 w-52" />
          <Skeleton className="h-6 w-28 rounded-full" />
        </div>
        <Skeleton className="h-12 w-full rounded" />
        <Skeleton className="h-16 w-full rounded" />
      </section>
    );
  }

  if (!diagnosis) return null;

  const cfg = SEVERITY_CONFIG[diagnosis.severity];
  const Icon = cfg.Icon;

  return (
    <section
      aria-label="Root-Cause and Scaling Advisor"
      className={`bg-surface border ${cfg.cardBorder} rounded-md p-4 sm:p-5 flex flex-col gap-4`}
    >
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-9 h-9 rounded border flex items-center justify-center shrink-0 ${cfg.iconWrap}`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-label text-label-sm text-on-surface-subtle uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-electric-indigo" aria-hidden="true" />
                Root-Cause &amp; Scaling Advisor
              </span>
            </div>
            <h2 className="font-title text-title-lg text-on-surface truncate">
              {diagnosis.category}
            </h2>
          </div>
        </div>

        <span
          role="status"
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-mono text-mono-xs shrink-0 self-start sm:self-auto ${cfg.pillClass}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${cfg.bulletClass}`} aria-hidden="true" />
          <span>{cfg.label}</span>
        </span>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Likely Cause */}
        <div className="lg:col-span-2 p-3.5 rounded bg-surface-muted border border-border flex flex-col gap-1.5">
          <span className="font-label text-label-sm text-on-surface-subtle">Likely Cause</span>
          <p className="font-body text-body-sm text-on-surface leading-relaxed">
            {diagnosis.likelyCause}
          </p>
        </div>

        {/* Resource Area to Inspect */}
        <div className="p-3.5 rounded bg-surface-muted border border-border flex flex-col gap-1.5">
          <span className="flex items-center gap-1.5 font-label text-label-sm text-on-surface-subtle">
            <Cpu className="w-3.5 h-3.5 text-electric-indigo" aria-hidden="true" />
            Resource Area to Inspect
          </span>
          <p className="font-title text-title-md text-on-surface">{diagnosis.resourceFocus}</p>
        </div>
      </div>

      {/* Recommended Fixes & Scaling Actions */}
      {diagnosis.recommendations.length > 0 && (
        <div className="flex flex-col gap-2 pt-1">
          <span className="flex items-center gap-1.5 font-label text-label-md text-on-surface-muted">
            <ShieldCheck className="w-3.5 h-3.5 text-electric-indigo" aria-hidden="true" />
            Recommended Fixes &amp; Scaling Actions
          </span>
          <ul className="flex flex-col gap-1.5">
            {diagnosis.recommendations.map((rec, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 px-3 py-2 rounded bg-surface-muted/70 border border-border/80 font-body text-body-sm text-on-surface-muted"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${cfg.bulletClass}`}
                  aria-hidden="true"
                />
                <span className="text-on-surface">{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
