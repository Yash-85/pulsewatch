import type { BarState } from '../../lib/api';

export interface SparkBarItem {
  state: BarState;
  tooltip?: string;
}

interface UptimeSparkBarsProps {
  bars: SparkBarItem[];
  ariaLabel: string;
}

export function UptimeSparkBars({ bars, ariaLabel }: UptimeSparkBarsProps) {
  if (bars.length === 0) {
    return (
      <div className="inline-flex items-end gap-0.5 h-4" role="img" aria-label={ariaLabel}>
        {Array.from({ length: 12 }).map((_, idx) => (
          <span key={idx} className="w-1 h-2 rounded-sm bg-border" />
        ))}
      </div>
    );
  }

  return (
    <div className="inline-flex items-end gap-0.5 h-4" role="img" aria-label={ariaLabel}>
      {bars.map((item, idx) => {
        const barClass =
          item.state === 'down'
            ? 'h-2 bg-status-down'
            : item.state === 'degraded'
              ? 'h-3 bg-status-degraded'
              : item.state === 'no_data'
                ? 'h-2 bg-border'
                : 'h-4 bg-status-up';
        return <span key={idx} title={item.tooltip} className={`w-1 rounded-sm ${barClass}`} />;
      })}
    </div>
  );
}

interface Uptime90DayBarsProps {
  bars: SparkBarItem[];
  ariaLabel: string;
}

export function Uptime90DayBars({ bars, ariaLabel }: Uptime90DayBarsProps) {
  return (
    <div className="flex items-center gap-0.5 w-full h-7" role="img" aria-label={ariaLabel}>
      {bars.map((item, idx) => {
        const colorClass =
          item.state === 'down'
            ? 'bg-status-down hover:bg-status-down/80'
            : item.state === 'degraded'
              ? 'bg-status-degraded hover:bg-status-degraded/80'
              : item.state === 'no_data'
                ? 'bg-border hover:bg-border-strong'
                : 'bg-status-up hover:bg-status-up/80';

        return (
          <span
            key={idx}
            title={item.tooltip}
            className={`flex-1 h-7 rounded-sm transition-opacity duration-state-change ${colorClass}`}
          />
        );
      })}
    </div>
  );
}
