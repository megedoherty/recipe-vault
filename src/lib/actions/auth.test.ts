/** @jest-environment node */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';

import {
  requestPasswordReset,
  signIn,
  signOut,
  signUp,
  updatePassword,
} from './auth';
import { createSupabaseMock } from './testUtils';

jest.mock('next/headers', () => ({ headers: jest.fn() }));
jest.mock('next/navigation', () => ({ redirect: jest.fn() }));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));

const formData = () => {
  const data = new FormData();
  data.set('email', 'cook@example.com');
  data.set('password', 'secret');
  return data;
};

const setHeaders = (values: Record<string, string>) =>
  (headers as jest.Mock).mockResolvedValue({
    get: (name: string) => values[name] ?? null,
  });

describe('auth actions', () => {
  let supabase: ReturnType<typeof createSupabaseMock>;
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    supabase = createSupabaseMock();
    (createClient as jest.Mock).mockResolvedValue(supabase);
    consoleError = jest.spyOn(console, 'error').mockImplementation();
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  describe('signUp', () => {
    beforeEach(() => {
      setHeaders({ origin: 'https://recipes.test' });
      supabase.auth.signUp.mockResolvedValue({
        data: { user: { id: 'u1' } },
        error: null,
      });
    });

    it('signs up with the confirm redirect built from the origin header', async () => {
      await signUp(formData());

      expect(supabase.auth.signUp).toHaveBeenCalledWith({
        email: 'cook@example.com',
        password: 'secret',
        options: { emailRedirectTo: 'https://recipes.test/auth/confirm' },
      });
    });

    it('falls back to the host header over https', async () => {
      setHeaders({ host: 'recipes.example.com' });

      await signUp(formData());

      expect(supabase.auth.signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          options: {
            emailRedirectTo: 'https://recipes.example.com/auth/confirm',
          },
        }),
      );
    });

    it('falls back to NEXT_PUBLIC_SITE_URL when there are no headers', async () => {
      setHeaders({});
      const original = process.env.NEXT_PUBLIC_SITE_URL;
      process.env.NEXT_PUBLIC_SITE_URL = 'https://site.test';

      await signUp(formData());

      process.env.NEXT_PUBLIC_SITE_URL = original;
      expect(supabase.auth.signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          options: { emailRedirectTo: 'https://site.test/auth/confirm' },
        }),
      );
    });

    it('falls back to localhost when nothing is configured', async () => {
      setHeaders({});
      const original = process.env.NEXT_PUBLIC_SITE_URL;
      delete process.env.NEXT_PUBLIC_SITE_URL;

      await signUp(formData());

      process.env.NEXT_PUBLIC_SITE_URL = original;
      expect(supabase.auth.signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          options: { emailRedirectTo: 'http://localhost:3000/auth/confirm' },
        }),
      );
    });

    it('redirects home when a user is returned', async () => {
      await signUp(formData());

      expect(redirect).toHaveBeenCalledWith('/');
    });

    it('logs the error and does not redirect when no user is returned', async () => {
      const error = { message: 'Email taken' };
      supabase.auth.signUp.mockResolvedValue({ data: { user: null }, error });

      await signUp(formData());

      expect(consoleError).toHaveBeenCalledWith(error);
      expect(redirect).not.toHaveBeenCalled();
    });
  });

  describe('signIn', () => {
    it('signs in with the submitted credentials and redirects home', async () => {
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: { user: { id: 'u1' } },
        error: null,
      });

      await signIn(formData());

      expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'cook@example.com',
        password: 'secret',
      });
      expect(redirect).toHaveBeenCalledWith('/');
    });

    it('logs the error and does not redirect when sign in fails', async () => {
      const error = { message: 'Invalid login' };
      supabase.auth.signInWithPassword.mockResolvedValue({
        data: { user: null },
        error,
      });

      await signIn(formData());

      expect(consoleError).toHaveBeenCalledWith(error);
      expect(redirect).not.toHaveBeenCalled();
    });
  });

  describe('signOut', () => {
    it('signs out and redirects to login', async () => {
      supabase.auth.signOut.mockResolvedValue({ error: null });

      await signOut();

      expect(supabase.auth.signOut).toHaveBeenCalled();
      expect(redirect).toHaveBeenCalledWith('/auth/login');
    });

    it('logs the error and throws instead of redirecting', async () => {
      const error = { message: 'nope' };
      supabase.auth.signOut.mockResolvedValue({ error });

      await expect(signOut()).rejects.toThrow('Unable to log out');

      expect(consoleError).toHaveBeenCalledWith(error);
      expect(redirect).not.toHaveBeenCalled();
    });
  });

  describe('requestPasswordReset', () => {
    const emailData = (email: string) => {
      const data = new FormData();
      data.set('email', email);
      return data;
    };

    it('asks for an email when it is blank', async () => {
      const result = await requestPasswordReset({}, emailData('  '));

      expect(result.error).toBeTruthy();
      expect(supabase.auth.resetPasswordForEmail).not.toHaveBeenCalled();
    });

    it('sends the reset email and reports success', async () => {
      supabase.auth.resetPasswordForEmail.mockResolvedValue({ error: null });

      const result = await requestPasswordReset(
        {},
        emailData(' cook@example.com '),
      );

      expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith(
        'cook@example.com',
      );
      expect(result).toEqual({ success: true });
    });

    it('reports success even when Supabase errors, so accounts are not revealed', async () => {
      const error = { message: 'rate limited' };
      supabase.auth.resetPasswordForEmail.mockResolvedValue({ error });

      const result = await requestPasswordReset({}, emailData('a@b.co'));

      expect(consoleError).toHaveBeenCalledWith(error);
      expect(result).toEqual({ success: true });
    });
  });

  describe('updatePassword', () => {
    const passwordData = (password: string, confirm: string) => {
      const data = new FormData();
      data.set('password', password);
      data.set('confirmPassword', confirm);
      return data;
    };

    it('rejects a password that is too short', async () => {
      const result = await updatePassword({}, passwordData('abc', 'abc'));

      expect(result.error).toMatch(/at least 6/);
      expect(supabase.auth.updateUser).not.toHaveBeenCalled();
    });

    it('rejects mismatched passwords', async () => {
      const result = await updatePassword(
        {},
        passwordData('secret1', 'secret2'),
      );

      expect(result.error).toMatch(/do not match/);
      expect(supabase.auth.updateUser).not.toHaveBeenCalled();
    });

    it('updates the password and redirects home', async () => {
      supabase.auth.updateUser.mockResolvedValue({ error: null });

      await updatePassword({}, passwordData('secret1', 'secret1'));

      expect(supabase.auth.updateUser).toHaveBeenCalledWith({
        password: 'secret1',
      });
      expect(redirect).toHaveBeenCalledWith('/');
    });

    it('returns the error message when the update fails', async () => {
      supabase.auth.updateUser.mockResolvedValue({
        error: { message: 'Session expired' },
      });

      const result = await updatePassword(
        {},
        passwordData('secret1', 'secret1'),
      );

      expect(result.error).toBe('Session expired');
      expect(redirect).not.toHaveBeenCalled();
    });
  });
});
