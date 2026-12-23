import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'icon';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  disabled,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center rounded transition-colors duration-state-change ease-state-change focus:outline-none focus:ring-2 focus:ring-electric-indigo shrink-0';

  if (variant === 'icon') {
    return (
      <button
        type={type}
        disabled={disabled}
        className={`${base} w-8 h-8 text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
        {...rest}
      >
        {children}
      </button>
    );
  }

  const sizeClasses = size === 'sm' ? 'gap-1.5 px-3.5 py-1.5' : 'gap-1.5 px-3.5 py-2';
  const variantClasses =
    variant === 'primary'
      ? 'bg-primary hover:bg-electric-indigo text-on-primary disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-primary'
      : 'bg-surface hover:bg-surface-elevated border border-border hover:border-border-strong text-on-surface disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${base} ${sizeClasses} ${variantClasses} font-label text-label-lg ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
