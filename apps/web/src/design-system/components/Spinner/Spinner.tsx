import type { HTMLAttributes } from 'react';
import styles from './Spinner.module.css';

export type SpinnerSize = 'sm' | 'md' | 'lg';
export type SpinnerVariant = 'primary' | 'accent' | 'neutral' | 'inverted';

export interface SpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  size?: SpinnerSize;
  variant?: SpinnerVariant;
  label?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}

export function Spinner({
  size = 'md',
  variant = 'primary',
  label = 'Cargando...',
  className,
  'aria-hidden': ariaHidden,
  ...props
}: SpinnerProps) {
  const classes = [
    styles.spinner,
    styles[size],
    styles[variant],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (ariaHidden) {
    return (
      <span
        aria-hidden="true"
        className={classes}
        {...props}
      />
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      className={classes}
      {...props}
    >
      <span className={styles.srOnly}>{label}</span>
    </span>
  );
}
