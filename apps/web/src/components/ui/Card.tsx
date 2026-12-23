import type { HTMLAttributes, ReactNode } from 'react';

type CardVariant = 'elevated' | 'outlined-danger' | 'outlined-success';

interface CardProps extends HTMLAttributes<HTMLElement> {
  variant?: CardVariant;
  padding?: 'sm' | 'md' | 'lg' | 'none';
  children: ReactNode;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  elevated: 'bg-surface border border-border',
  'outlined-danger': 'bg-surface border border-status-down/50',
  'outlined-success': 'bg-surface border border-status-up/40 shadow-hero-glow',
};

const PADDING_CLASSES: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({
  variant = 'elevated',
  padding = 'md',
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <article
      className={`rounded-md ${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`}
      {...rest}
    >
      {children}
    </article>
  );
}
