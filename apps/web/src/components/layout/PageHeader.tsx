import type { ReactNode } from 'react';

interface PageHeaderProps {
  left: ReactNode;
  right?: ReactNode;
}

export function PageHeader({ left, right }: PageHeaderProps) {
  return (
    <header className="border-b border-border bg-surface-muted px-4 sm:px-6 py-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
      <div className="min-w-0">{left}</div>
      {right && (
        <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto xl:shrink-0">
          {right}
        </div>
      )}
    </header>
  );
}
