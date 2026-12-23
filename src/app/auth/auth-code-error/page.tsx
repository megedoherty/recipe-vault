import type { Metadata } from 'next';

import Link from '@/components/atoms/Link/Link';

import styles from './page.module.css';

export default function AuthCodeErrorPage() {
  return (
    <div className={styles.page}>
      <h1>Link Expired</h1>
      <p>
        That link is invalid or has expired.{' '}
        <Link href="/auth/forgot-password">Request a new reset link</Link> or{' '}
        <Link href="/auth/login">log in</Link>.
      </p>
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Link Expired',
};
