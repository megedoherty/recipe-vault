import { User } from '@supabase/supabase-js';
import { render, screen } from '@testing-library/react';

import { getUser, isAdmin } from '@/lib/supabase/queries/user';

import Navbar from './Navbar';

jest.mock('@/lib/actions/auth', () => ({ signOut: jest.fn() }));
jest.mock('@/lib/supabase/queries/user', () => ({
  getUser: jest.fn(),
  isAdmin: jest.fn(),
}));

const renderNavbar = async (loggedIn: boolean, admin = false) => {
  jest
    .mocked(getUser)
    .mockResolvedValue(loggedIn ? ({ id: 'user-1' } as User) : null);
  jest.mocked(isAdmin).mockReturnValue(admin);
  render(await Navbar());
};

const getLinkHrefs = () =>
  screen.getAllByRole('link').map((link) => link.getAttribute('href'));

describe('Navbar', () => {
  it('shows app links (but not Manage) and hides auth links for a non-admin', async () => {
    await renderNavbar(true);

    expect(getLinkHrefs()).toEqual(['/', '/recipes/add', '/shopping-list']);
  });

  it('shows the Manage link to admins', async () => {
    await renderNavbar(true, true);

    expect(getLinkHrefs()).toEqual([
      '/',
      '/recipes/add',
      '/shopping-list',
      '/manage',
    ]);
  });

  it('shows auth links and hides app links when logged out', async () => {
    await renderNavbar(false);

    expect(getLinkHrefs()).toEqual(['/', '/auth/login', '/auth/signup']);
  });

  it('uses the full label as the accessible name for links with a short label', async () => {
    await renderNavbar(true);

    expect(screen.getByRole('link', { name: 'Add Recipe' })).toHaveAttribute(
      'href',
      '/recipes/add',
    );
    expect(screen.getByRole('link', { name: 'Shopping List' })).toHaveAttribute(
      'href',
      '/shopping-list',
    );
  });

  it('shows a Log Out button only when logged in', async () => {
    await renderNavbar(true);
    expect(screen.getByRole('button', { name: 'Log Out' })).toHaveAttribute(
      'type',
      'submit',
    );
  });

  it('hides the Log Out button when logged out', async () => {
    await renderNavbar(false);
    expect(screen.queryByRole('button', { name: 'Log Out' })).toBeNull();
  });
});
