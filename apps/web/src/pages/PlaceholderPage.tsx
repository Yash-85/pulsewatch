import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

interface PlaceholderPageProps {
  title: string;
  description: string;
}

export function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  return (
    <>
      <PageHeader
        left={
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-on-surface">{title}</h1>
            <p className="font-body text-body-sm text-on-surface-muted">{description}</p>
          </div>
        }
        right={
          <Link to="/">
            <Button variant="secondary">
              <ArrowLeft className="w-3.5 h-3.5 text-on-surface-muted" aria-hidden="true" />
              <span>Back to Overview</span>
            </Button>
          </Link>
        }
      />
      <main className="flex-1 p-6">
        <Card className="max-w-xl flex flex-col gap-2">
          <h2 className="font-title text-title-lg text-on-surface">Coming next</h2>
          <p className="font-body text-body-sm text-on-surface-muted">
            This module will be wired directly to the Cloudflare Workers Hono backend in{' '}
            <code className="font-mono text-mono-xs text-on-surface bg-surface-muted border border-border px-1.5 py-0.5 rounded-sm">
              apps/worker
            </code>
            .
          </p>
        </Card>
      </main>
    </>
  );
}
