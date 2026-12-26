interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  mode?: 'tabs' | 'group';
  tone?: 'surface' | 'muted';
  monospace?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  mode = 'group',
  tone = 'muted',
  monospace = false,
}: SegmentedControlProps<T>) {
  const trackBg = tone === 'surface' ? 'bg-surface' : 'bg-surface-muted';
  const paddingX = monospace ? 'px-2.5' : 'px-3';
  const fontClass = monospace ? 'font-mono text-mono-xs' : 'font-label text-label-md';

  return (
    <div
      role={mode === 'tabs' ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      className={`inline-flex items-center p-1 rounded ${trackBg} border border-border gap-1 max-w-full overflow-x-auto`}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        const activeClasses = isActive
          ? 'bg-surface-elevated text-on-surface border border-border'
          : 'text-on-surface-muted hover:text-on-surface border border-transparent';

        return (
          <button
            key={opt.value}
            type="button"
            role={mode === 'tabs' ? 'tab' : undefined}
            aria-selected={mode === 'tabs' ? isActive : undefined}
            aria-pressed={mode === 'group' ? isActive : undefined}
            tabIndex={mode === 'tabs' ? (isActive ? 0 : -1) : undefined}
            onClick={() => onChange(opt.value)}
            className={`${paddingX} py-1 rounded-sm transition-colors duration-state-change ease-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-indigo ${activeClasses}`}
          >
            <span className={fontClass}>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
