import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  HeartPulse,
  Mail,
  X,
  XCircle,
} from 'lucide-react';
import { statusApi, type PublicStatusResponse } from '../lib/api';
import {
  formatDateHeading,
  formatDuration,
  formatRelativeTime,
  formatUtcTimestamp,
} from '../lib/format';
import { StatusBadge, type BadgeStatus } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Skeleton } from '../components/ui/Skeleton';
import { Uptime90DayBars } from '../components/ui/UptimeBars';

export function PublicStatusPage() {
  const { slug = 'demo' } = useParams<{ slug: string }>();

  const [data, setData] = useState<PublicStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [subscribeOpen, setSubscribeOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    statusApi
      .getPublicStatus(slug)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Status page not found.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const incidentGroups = useMemo(() => {
    if (!data) return [];
    const groups = new Map<string, PublicStatusResponse['recentIncidents']>();
    for (const inc of data.recentIncidents) {
      const heading = formatDateHeading(inc.started_at);
      const list = groups.get(heading) || [];
      list.push(inc);
      groups.set(heading, list);
    }
    return Array.from(groups.entries()).map(([date, incidents]) => ({ date, incidents }));
  }, [data]);

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
  };

  const heroMeta =
    data?.overallStatus === 'outage'
      ? {
          title: 'Major System Outage',
          cardClass: 'bg-surface border border-status-down/50',
          iconWrap: 'bg-status-down-surface border border-status-down/40',
          icon: <XCircle className="w-6 h-6 text-status-down" strokeWidth={2} />,
        }
      : data?.overallStatus === 'degraded'
        ? {
            title: 'Partial System Degradation',
            cardClass: 'bg-surface border border-status-degraded/50',
            iconWrap: 'bg-status-degraded-surface border border-status-degraded/40',
            icon: <AlertTriangle className="w-6 h-6 text-status-degraded" strokeWidth={2} />,
          }
        : {
            title: 'All Systems Operational',
            cardClass: 'bg-surface border border-status-up/40 shadow-hero-glow',
            iconWrap: 'bg-status-up-surface border border-status-up/40',
            icon: <CheckCircle2 className="w-6 h-6 text-status-up" strokeWidth={2} />,
          };

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <div className="w-full max-w-4xl mx-auto px-6 py-8 flex-1 flex flex-col gap-8">
        {/* Top Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2">
          <div className="flex items-center gap-2.5 self-start">
            <span className="relative flex items-center justify-center w-8 h-8 rounded bg-electric-indigo-surface border border-electric-indigo/40 text-electric-indigo shadow-logo-glow">
              <HeartPulse className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="font-headline text-title-lg text-on-surface tracking-tight">
              {data?.workspace.name || 'PulseWatch'}
            </span>
          </div>

          <Button
            variant="secondary"
            className="gap-2 px-4 py-2 self-start sm:self-auto"
            onClick={() => {
              setSubscribed(false);
              setSubscribeOpen(true);
            }}
          >
            <Mail className="w-3.5 h-3.5 text-on-surface-muted" aria-hidden="true" />
            <span>Subscribe to Updates</span>
          </Button>
        </header>

        {loading ? (
          <div className="flex flex-col gap-6">
            <Skeleton className="h-24 w-full rounded-md" />
            <div className="flex flex-col gap-3">
              <Skeleton className="h-28 w-full rounded-md" />
              <Skeleton className="h-28 w-full rounded-md" />
            </div>
          </div>
        ) : error || !data ? (
          <Card padding="lg" className="flex flex-col items-center gap-3 text-center py-12">
            <span className="w-12 h-12 rounded-full bg-status-down-surface border border-status-down/40 flex items-center justify-center text-status-down">
              <XCircle className="w-6 h-6" />
            </span>
            <h1 className="font-headline text-headline-md text-on-surface">
              Status page not found
            </h1>
            <p className="font-body text-body-sm text-on-surface-muted max-w-md">
              We couldn&apos;t find a public status page for{' '}
              <span className="font-mono text-mono-xs text-on-surface">{slug}</span>. Double-check
              the URL or sign in to create your workspace.
            </p>
            <Link to="/" className="mt-2">
              <Button variant="primary" size="sm">
                Open Dashboard
              </Button>
            </Link>
          </Card>
        ) : (
          <>
            {/* Hero Status Banner */}
            <section aria-label="Current system status">
              <article
                className={`rounded-md p-6 flex flex-col sm:flex-row sm:items-center gap-4 ${heroMeta.cardClass}`}
              >
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${heroMeta.iconWrap}`}
                >
                  {heroMeta.icon}
                </div>
                <div className="flex flex-col gap-1">
                  <h1 className="font-headline text-headline-lg text-on-surface">
                    {heroMeta.title}
                  </h1>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    Last updated{' '}
                    <span className="font-mono tabular-nums text-on-surface">
                      {formatRelativeTime(data.updatedAt)}
                    </span>{' '}
                    • Powered by PulseWatch
                  </p>
                </div>
              </article>
            </section>

            {/* 90-Day Service Uptime Cards */}
            <section aria-label="Service uptime over the last 90 days" className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title text-title-lg text-on-surface">Service Uptime</h2>
                <span className="font-mono text-mono-xs text-on-surface-subtle">90-day history</span>
              </div>

              {data.monitors.length === 0 ? (
                <Card className="py-10 text-center">
                  <p className="font-body text-body-sm text-on-surface-muted">
                    No active monitors are published to this status page yet.
                  </p>
                </Card>
              ) : (
                <div className="flex flex-col gap-3">
                  {data.monitors.map((svc) => {
                    const badgeStatus: BadgeStatus =
                      svc.last_status === 'DOWN'
                        ? 'outage'
                        : svc.last_status === 'UP'
                          ? 'operational'
                          : 'pending';

                    const bars = svc.days_90.map((d) => ({
                      state: d.status,
                      tooltip:
                        d.totalChecks === 0
                          ? `${d.date}: No data`
                          : `${d.date}: ${d.uptimePercent?.toFixed(2)}% uptime (${d.upChecks}/${d.totalChecks} checks)`,
                    }));

                    return (
                      <Card key={svc.id} className="flex flex-col gap-3">
                        <header className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-title text-title-md text-on-surface">{svc.name}</h3>
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                              {svc.uptime_90d !== null ? `${svc.uptime_90d.toFixed(2)}% uptime` : '—'}
                            </span>
                            <StatusBadge status={badgeStatus} labelStyle="sans" />
                          </div>
                        </header>

                        <Uptime90DayBars
                          bars={bars}
                          ariaLabel={`${svc.name} 90-day uptime history`}
                        />

                        <footer className="flex items-center justify-between">
                          <span className="font-mono text-mono-xs text-on-surface-subtle">
                            90 days ago
                          </span>
                          <span className="font-mono text-mono-xs text-on-surface-subtle">Today</span>
                        </footer>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Past Incidents Section */}
            <section aria-label="Recent Incidents" className="flex flex-col gap-4">
              <h2 className="font-title text-title-lg text-on-surface">Recent Incidents</h2>

              {incidentGroups.length === 0 ? (
                <Card className="py-8 text-center">
                  <p className="font-body text-body-sm text-on-surface-muted">
                    No incidents reported in recent history.
                  </p>
                </Card>
              ) : (
                <div className="flex flex-col gap-4">
                  {incidentGroups.map((group) => (
                    <div key={group.date} className="flex flex-col gap-2">
                      <h3 className="font-mono text-mono-sm text-on-surface-muted">{group.date}</h3>
                      {group.incidents.map((inc) => (
                        <Card key={inc.id} className="flex flex-col gap-2.5">
                          <header className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="font-title text-title-md text-on-surface">
                              {inc.monitor_name} — {inc.cause || 'Service disruption'}
                            </h4>
                            <StatusBadge
                              status={inc.status}
                              label={inc.status === 'open' ? 'Investigating' : 'Resolved'}
                              labelStyle="sans"
                            />
                          </header>
                          <span className="font-mono text-mono-xs text-on-surface-subtle tabular-nums">
                            {formatUtcTimestamp(inc.started_at)}
                            {inc.resolved_at
                              ? ` – ${formatUtcTimestamp(inc.resolved_at)} • Duration: ${formatDuration(inc.started_at, inc.resolved_at)}`
                              : ` • Ongoing: ${formatDuration(inc.started_at, null)}`}
                          </span>
                        </Card>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* Minimal Footer */}
        <footer className="pt-6 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="font-body text-body-sm text-on-surface-subtle">
            Status page powered by{' '}
            <span className="text-on-surface-muted font-medium">PulseWatch</span>
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors duration-state-change rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo"
          >
            <span>Open Main Dashboard</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </footer>
      </div>

      {/* Subscribe Modal */}
      {subscribeOpen && (
        <div
          className="fixed inset-0 z-50 bg-background/80 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="subscribe-title"
          onClick={() => setSubscribeOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-md bg-surface border border-border-strong shadow-lg p-5 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-2">
              <h2 id="subscribe-title" className="font-title text-title-lg text-on-surface">
                Subscribe to Status Updates
              </h2>
              <Button variant="icon" aria-label="Close modal" onClick={() => setSubscribeOpen(false)}>
                <X className="w-4 h-4" />
              </Button>
            </header>

            {subscribed ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-start gap-3 p-3.5 rounded bg-status-up-surface border border-status-up/30">
                  <Check className="w-4 h-4 text-status-up mt-0.5 shrink-0" />
                  <p className="font-body text-body-sm text-on-surface">
                    Subscribed <span className="font-mono text-mono-xs">{email}</span> to incident
                    and maintenance notifications.
                  </p>
                </div>
                <div className="flex justify-end">
                  <Button variant="secondary" onClick={() => setSubscribeOpen(false)}>
                    Done
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="flex flex-col gap-3.5">
                <p className="font-body text-body-sm text-on-surface-muted">
                  Receive instant email alerts when an incident is opened or resolved.
                </p>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface-muted">
                    Email Address
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="oncall@company.com"
                    className="w-full px-3 py-2 rounded bg-surface-muted border border-border text-body-sm text-on-surface placeholder:text-on-surface-subtle focus:outline-none focus:border-electric-indigo focus:ring-1 focus:ring-electric-indigo"
                  />
                </label>
                <footer className="flex items-center justify-end gap-2 pt-1">
                  <Button variant="secondary" onClick={() => setSubscribeOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" type="submit">
                    Subscribe
                  </Button>
                </footer>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
