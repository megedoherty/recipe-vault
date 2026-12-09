import { User } from '@supabase/supabase-js';
import { render, screen } from '@testing-library/react';

import { getUser } from '@/lib/supabase/queries/user';

import UpdatePasswordPage from './page';

jest.mock('@/lib/actions/auth', () => ({ updatePassword: jest.fn() }));
jest.mock('@/lib/supabase/queries/user', () => ({ getUser: jest.fn() }));

describe('UpdatePasswordPage', () => {
  it('shows the password form when there is a session', async () => {
    jest.mocked(getUser).mockResolvedValue({ id: 'u1' } as User);

    render(await UpdatePasswordPage());

    expect(screen.getByLabelText('New Password')).toBeRequired();
    expect(screen.getByLabelText('Confirm Password')).toBeRequired();
    expect(
      screen.getByRole('button', { name: 'Update Password' }),
    ).toBeInTheDocument();
  });

  it('offers a new reset link when there is no session', async () => {
    jest.mocked(getUser).mockResolvedValue(null);

    render(await UpdatePasswordPage());

    expect(screen.queryByLabelText('New Password')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Request a new link' }),
    ).toHaveAttribute('href', '/auth/forgot-password');
  });
});
