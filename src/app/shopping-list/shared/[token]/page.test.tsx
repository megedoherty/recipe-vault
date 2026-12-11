import { render, screen } from '@testing-library/react';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { PREFER_GRAMS_COOKIE } from '@/constants';
import {
  getFollowedShoppingLists,
  getMyShoppingListShareToken,
  getSharedShoppingListItems,
} from '@/lib/supabase/queries/shoppingList';
import { isUserLoggedIn } from '@/lib/supabase/queries/user';

import SharedShoppingListPage, { dynamic, metadata } from './page';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));
jest.mock('@/lib/supabase/queries/shoppingList');
jest.mock('@/lib/supabase/queries/user');
jest.mock('@/lib/actions/shoppingList', () => ({
  clearShoppingList: jest.fn(),
  removeFromShoppingList: jest.fn(),
  setPurchased: jest.fn(),
  setShoppingListNote: jest.fn(),
}));

jest.mock('@/components/molecules/Toast/ToastProvider', () => ({
  useToast: () => ({ showToast: jest.fn(), dismissToast: jest.fn() }),
}));
jest.mock('@/lib/actions/shoppingListShare', () => ({
  followShoppingList: jest.fn(),
  unfollowShoppingList: jest.fn(),
  createShoppingListShare: jest.fn(),
  regenerateShoppingListShare: jest.fn(),
  revokeShoppingListShare: jest.fn(),
}));

const item = (
  id: string,
  name: string,
  purchased: boolean,
  note: string | null = null,
) => ({
  id,
  recipeId: 'r1',
  recipeName: 'Pancakes',
  name,
  quantity: '1 cup',
  normalizedIngredientId: null,
  normalizedIngredientName: null,
  category: 'Dairy',
  purchased,
  note,
});

const renderPage = async (token = 'tok') =>
  render(await SharedShoppingListPage({ params: Promise.resolve({ token }) }));

describe('SharedShoppingListPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (cookies as jest.Mock).mockResolvedValue({
      get: (name: string) =>
        name === PREFER_GRAMS_COOKIE ? { value: 'true' } : undefined,
    });
    (getMyShoppingListShareToken as jest.Mock).mockResolvedValue(null);
    (getFollowedShoppingLists as jest.Mock).mockResolvedValue([]);
    (isUserLoggedIn as jest.Mock).mockResolvedValue(true);
    (getSharedShoppingListItems as jest.Mock).mockResolvedValue([
      item('a', 'milk', false),
      item('b', 'eggs', true),
    ]);
  });

  it('looks the list up by the token in the URL', async () => {
    await renderPage('secret-token');

    expect(getSharedShoppingListItems).toHaveBeenCalledWith('secret-token');
  });

  it("shows the owner's list with checked state, read-only", async () => {
    await renderPage();

    expect(screen.getByRole('checkbox', { name: /eggs/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /milk/ })).not.toBeChecked();
    screen
      .getAllByRole('checkbox')
      .forEach((checkbox) => expect(checkbox).toBeDisabled());
    expect(screen.getByText(/read-only/)).toBeInTheDocument();
  });

  it('labels the page for the owner when it is their own link', async () => {
    (getMyShoppingListShareToken as jest.Mock).mockResolvedValue('tok');
    await renderPage('tok');

    expect(
      screen.getByRole('link', { name: 'Back to Your List' }),
    ).toBeInTheDocument();
    // Still read-only: owning the link grants no edit controls here
    screen
      .getAllByRole('checkbox')
      .forEach((checkbox) => expect(checkbox).toBeDisabled());
  });

  it('does not treat a signed-in user with a different link as the owner', async () => {
    (getMyShoppingListShareToken as jest.Mock).mockResolvedValue('mine');
    await renderPage('someone-elses');

    expect(screen.getByText(/shared with you/)).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Back to Your List' }),
    ).not.toBeInTheDocument();
  });

  it('offers to save the list for a signed-in visitor', async () => {
    await renderPage();

    expect(
      screen.getByRole('button', { name: 'Save to Shared With Me' }),
    ).toBeInTheDocument();
  });

  it('offers to remove a list the visitor already saved', async () => {
    (getFollowedShoppingLists as jest.Mock).mockResolvedValue([
      { token: 'tok', savedAt: '2026-12-11T00:00:00Z' },
    ]);
    await renderPage('tok');

    expect(
      screen.getByRole('button', { name: 'Remove from Shared With Me' }),
    ).toBeInTheDocument();
  });

  it('asks a signed-out visitor to sign in instead of saving', async () => {
    (isUserLoggedIn as jest.Mock).mockResolvedValue(false);
    await renderPage();

    expect(
      screen.getByRole('link', { name: /Sign in to save/ }),
    ).toHaveAttribute('href', '/auth/login');
    expect(
      screen.queryByRole('button', { name: /Shared With Me/ }),
    ).not.toBeInTheDocument();
  });

  it('does not offer the owner to save their own list', async () => {
    (getMyShoppingListShareToken as jest.Mock).mockResolvedValue('tok');
    await renderPage('tok');

    expect(
      screen.queryByRole('button', { name: /Shared With Me/ }),
    ).not.toBeInTheDocument();
  });

  it('shows no editing or sharing controls', async () => {
    await renderPage();

    ['Share', 'Clear List'].forEach((name) =>
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument(),
    );
  });

  it("shows the owner's notes, with no way to edit them", async () => {
    (getSharedShoppingListItems as jest.Mock).mockResolvedValue([
      item('a', 'milk', false, 'Kewpie please'),
    ]);
    await renderPage();

    expect(screen.getByText('Kewpie please')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Note for/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('renders an empty shared list', async () => {
    (getSharedShoppingListItems as jest.Mock).mockResolvedValue([]);
    await renderPage();

    expect(
      screen.getByText('This shopping list is empty.'),
    ).toBeInTheDocument();
  });

  it('404s for an unknown or revoked token', async () => {
    (getSharedShoppingListItems as jest.Mock).mockResolvedValue(null);

    await expect(renderPage('bad')).rejects.toThrow('NEXT_NOT_FOUND');
    expect(notFound).toHaveBeenCalled();
  });

  it('is never cached, hidden from search engines, and sends no referrer', () => {
    expect(dynamic).toBe('force-dynamic');
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.referrer).toBe('no-referrer');
  });
});
