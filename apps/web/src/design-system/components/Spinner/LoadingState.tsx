import type { HTMLAttributes } from 'react';
import { Spinner, type SpinnerSize, type SpinnerVariant } from './Spinner';
import styles from './LoadingState.module.css';

export interface LoadingStateProps extends HTMLAttributes<HTMLDivElement> {
  message?: string;
  size?: SpinnerSize;
  variant?: SpinnerVariant;
  minHeight?: string | number;
}

export function LoadingState({
  message = 'Cargando información...',
  size = 'md',
  variant = 'primary',
  minHeight = '140px',
  className,
  style,
  ...props
}: LoadingStateProps) {
  const containerClasses = [styles.container, className].filter(Boolean).join(' ');

  return (
    <div
      role="status"
      aria-live="polite"
      className={containerClasses}
      style={{ minHeight, ...style }}
      {...props}
    >
      <Spinner size={size} variant={variant} aria-hidden="true" />
      {message && <p className={styles.message}>{message}</p>}
    </div>
  );
}
