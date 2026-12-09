'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';

// Gets the current origin from headers to construct redirect URLs
async function getOrigin() {
  const headersList = await headers();
  return (
    headersList.get('origin') ||
    (headersList.get('host')
      ? `https://${headersList.get('host')}`
      : process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000')
  );
}

export async function signUp(formData: FormData) {
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;

  const origin = await getOrigin();
  const emailRedirectTo = `${origin}/auth/confirm`;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo,
    },
  });

  if (error) {
    console.error(error);
  }

  if (data.user) {
    redirect('/');
  }
}

export async function signIn(formData: FormData) {
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    console.error(error);
  }

  if (data.user) {
    redirect('/');
  }
}

export async function signOut() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    console.error(error);
    // Don't redirect: the session may still be active
    throw new Error('Unable to log out. Please try again.');
  }

  redirect('/auth/login');
}

export type AuthFormState = {
  error?: string;
  success?: boolean;
};

const MIN_PASSWORD_LENGTH = 6;

export async function requestPasswordReset(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = (formData.get('email') as string | null)?.trim();

  if (!email) {
    return { error: 'Enter your email address.' };
  }

  // The link target comes from the recovery email template, which points at
  // /auth/confirm (see supabase/templates/recovery.html).
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email);

  if (error) {
    // Don't reveal whether the account exists; only log it.
    console.error(error);
  }

  return { success: true };
}

export async function updatePassword(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const password = formData.get('password') as string | null;
  const confirmPassword = formData.get('confirmPassword') as string | null;

  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return {
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }

  if (password !== confirmPassword) {
    return { error: 'Passwords do not match.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    console.error(error);
    return { error: error.message };
  }

  redirect('/');
}
