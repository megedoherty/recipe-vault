'use client';

import { useActionState } from 'react';

import Alert from '@/components/atoms/Alert/Alert';
import Button from '@/components/atoms/Button/Button';
import Input from '@/components/atoms/Input/Input';
import { type AuthFormState, requestPasswordReset } from '@/lib/actions/auth';

import styles from './page.module.css';

const initialState: AuthFormState = {};

export default function ForgotPasswordForm() {
  const [state, formAction, isPending] = useActionState(
    requestPasswordReset,
    initialState,
  );

  if (state.success) {
    return (
      <Alert variant="warning">
        If an account exists for that email, we sent a link to reset your
        password. Check your inbox.
      </Alert>
    );
  }

  return (
    <form action={formAction} className={styles.form}>
      {state.error && <Alert id="forgot-password-error">{state.error}</Alert>}
      <Input
        label="Email"
        id="email"
        type="email"
        name="email"
        required
        fullWidth
        placeholder="Email"
        aria-describedby={state.error ? 'forgot-password-error' : undefined}
      />
      <Button type="submit" disabled={isPending}>
        Send Reset Link
      </Button>
    </form>
  );
}
