import type { Metadata } from 'next';

import Link from '@/components/atoms/Link/Link';

import ForgotPasswordForm from './ForgotPasswordForm';
import styles from './page.module.css';

export default function ForgotPasswordPage() {
  return (
    <div className={styles.page}>
      <h1>Forgot Password</h1>
      <p>Enter your email and we&apos;ll send you a link to reset it.</p>
      <ForgotPasswordForm />
      <Link href="/auth/login">Back to Log In</Link>
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Forgot Password',
};
