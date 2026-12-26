import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, ExternalLink, Globe, Radio } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { statusApi, type PublicStatusResponse } from '../lib/api';
import { PageHeader } from '../components/layout/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { StatusBadge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';

export function StatusPagesPage() {
  const { workspace } = useAuth();
  const slug = workspace?.slug || 'demo';
  const publicPath = `/status/${slug}`;
  const fullUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${publicPath}` : publicPath;

  const [copied, setCopied] = useState(false);
  const [summary, setSummary] = useState<PublicStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    statusApi
      .getPublicStatus(slug)
      .then((res) => {
        if (!cancelled) setSummary(res);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <>
      <PageHeader
        left={
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-on-surface">Status Pages</h1>
            <p className="font-body text-body-sm text-on-surface-muted">
              Share real-time uptime history and incident updates with your users.
            </p>
          </div>
        }
        right={
          <Link to={publicPath} target="_blank" rel="noopener noreferrer">
            <Button variant="primary" size="sm">
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open Public Page</span>
            </Button>
          </Link>
        }
      />

      <main className="flex-1 p-4 sm:p-6 flex flex-col gap-4 sm:gap-6">
        <Card className="flex flex-col gap-4">
          <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded bg-electric-indigo-surface border border-electric-indigo/40 text-electric-indigo flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-title text-title-lg text-on-surface truncate">
                  {workspace?.name || 'Workspace'} Status Page
                </h2>
                <p className="font-mono text-mono-xs text-on-surface-muted truncate">
                  Slug: {slug}
                </p>
              </div>
            </div>

            {!loading && summary && (
              <StatusBadge
                status={summary.overallStatus}
                label={
                  summary.overallStatus === 'operational'
                    ? 'Operational'
                    : summary.overallStatus === 'degraded'
                      ? 'Degraded'
                      : 'Outage'
                }
                labelStyle="sans"
              />
            )}
          </header>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 p-3 rounded bg-surface-muted border border-border">
            <code className="flex-1 min-w-0 font-mono text-mono-sm text-on-surface truncate">
              {fullUrl}
            </code>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-status-up" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-on-surface-muted" aria-hidden="true" />
                    <span>Copy URL</span>
                  </>
                )}
              </Button>
              <Link to={publicPath} target="_blank" rel="noopener noreferrer">
                <Button variant="secondary" size="sm">
                  <ExternalLink className="w-3.5 h-3.5 text-on-surface-muted" aria-hidden="true" />
                  <span>Preview</span>
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="p-4 rounded bg-surface-muted border border-border flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Radio className="w-4 h-4 text-on-surface-muted" aria-hidden="true" />
                <span className="font-label text-label-md text-on-surface-muted">
                  Published Monitors
                </span>
              </div>
              {loading ? (
                <Skeleton className="h-5 w-8" />
              ) : (
                <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                  {summary?.monitors.length ?? 0}
                </span>
              )}
            </div>

            <div className="p-4 rounded bg-surface-muted border border-border flex items-center justify-between gap-3">
              <span className="font-label text-label-md text-on-surface-muted">Visibility</span>
              <span className="font-mono text-mono-xs text-status-up bg-status-up-surface border border-status-up/30 px-2 py-0.5 rounded-full">
                Public (No Auth)
              </span>
            </div>
          </div>
        </Card>
      </main>
    </>
  );
}
