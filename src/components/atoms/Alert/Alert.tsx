import { ReactNode } from 'react';

import styles from './Alert.module.css';

interface AlertProps {
  children: ReactNode;
  /** Lets a field point at the alert with aria-describedby */
  id?: string;
  className?: string;
  /**
   * 'error' (default) is announced immediately. 'warning' is a non-blocking
   * heads-up, announced politely.
   */
  variant?: 'error' | 'warning';
}

/**
 * A boxed message, announced to screen readers. Errors are for form and field
 * validation and blocking problems; warnings are for heads-ups that don't stop
 * the user. Use a toast for background actions.
 *
 * Links inside are styled to match, so callers don't repeat link styles.
 */
export default function Alert({
  children,
  id,
  className,
  variant = 'error',
}: AlertProps) {
  const classNames = [
    styles.alert,
    variant === 'warning' && styles.warning,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      id={id}
      role={variant === 'warning' ? 'status' : 'alert'}
      className={classNames}
    >
      {children}
    </div>
  );
}
