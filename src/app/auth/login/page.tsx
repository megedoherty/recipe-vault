import type { Metadata } from 'next';

import Button from '@/components/atoms/Button/Button';
import Input from '@/components/atoms/Input/Input';
import Link from '@/components/atoms/Link/Link';
import { signIn } from '@/lib/actions/auth';

import styles from './page.module.css';

export default function LoginPage() {
  return (
    <div className={styles.page}>
      <h1>Log In</h1>
      <form action={signIn} className={styles.form}>
        <Input
          label="Email"
          id="email"
          type="email"
          name="email"
          required
          fullWidth
          placeholder="Email"
        />
        <Input
          label="Password"
          id="password"
          type="password"
          required
          fullWidth
          name="password"
          placeholder="Password"
        />
        <Button type="submit">Submit</Button>
      </form>
      <Link href="/auth/forgot-password">Forgot Password?</Link>
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Log In',
};
