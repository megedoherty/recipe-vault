import type { Metadata } from 'next';

import Link from '@/components/atoms/Link/Link';
import { getUser } from '@/lib/supabase/queries/user';

import styles from './page.module.css';
import UpdatePasswordForm from './UpdatePasswordForm';

export default async function UpdatePasswordPage() {
  const user = await getUser();

  if (!user) {
    return (
      <div className={styles.page}>
        <h1>Update Password</h1>
        <p>
          Your reset link has expired or was already used.{' '}
          <Link href="/auth/forgot-password">Request a new link</Link>.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <h1>Update Password</h1>
      <UpdatePasswordForm />
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Update Password',
};
