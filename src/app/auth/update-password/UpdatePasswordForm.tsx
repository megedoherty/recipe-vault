'use client';

import { useActionState } from 'react';

import Alert from '@/components/atoms/Alert/Alert';
import Button from '@/components/atoms/Button/Button';
import Input from '@/components/atoms/Input/Input';
import { type AuthFormState, updatePassword } from '@/lib/actions/auth';

import styles from './page.module.css';

const initialState: AuthFormState = {};

export default function UpdatePasswordForm() {
  const [state, formAction, isPending] = useActionState(
    updatePassword,
    initialState,
  );

  return (
    <form action={formAction} className={styles.form}>
      {state.error && <Alert id="update-password-error">{state.error}</Alert>}
      <Input
        label="New Password"
        id="password"
        type="password"
        name="password"
        required
        minLength={6}
        fullWidth
        placeholder="New Password"
        aria-describedby={state.error ? 'update-password-error' : undefined}
      />
      <Input
        label="Confirm Password"
        id="confirmPassword"
        type="password"
        name="confirmPassword"
        required
        minLength={6}
        fullWidth
        placeholder="Confirm Password"
      />
      <Button type="submit" disabled={isPending}>
        Update Password
      </Button>
    </form>
  );
}
