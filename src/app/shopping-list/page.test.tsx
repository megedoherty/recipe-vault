import { fireEvent, render, screen } from '@testing-library/react';
import { cookies } from 'next/headers';

import { PREFER_GRAMS_COOKIE } from '@/constants';
import { getIngredientsForRecipeEdit } from '@/lib/supabase/queries/ingredients';
import {
  getFollowedShoppingLists,
  getMyShoppingListShareToken,
  getShoppingListItems,
} from '@/lib/supabase/queries/shoppingList';

import ShoppingListPage, { metadata } from './page';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
jest.mock('@/lib/supabase/queries/ingredients');
jest.mock('@/lib/supabase/queries/shoppingList');
jest.mock('@/lib/actions/shoppingList', () => ({
  addCustomListToShoppingList: jest.fn(),
  clearShoppingList: jest.fn(),
  removeFromShoppingList: jest.fn(),
  setPurchased: jest.fn(),
  setShoppingListNote: jest.fn(),
}));

jest.mock('@/components/molecules/Toast/ToastProvider', () => ({
  useToast: () => ({ showToast: jest.fn(), dismissToast: jest.fn() }),
}));

jest.mock('@/lib/actions/shoppingListShare', () => ({
  unfollowShoppingList: jest.fn(),
  createShoppingListShare: jest.fn(),
  regenerateShoppingListShare: jest.fn(),
  revokeShoppingListShare: jest.fn(),
}));

const mockCookie = (value?: string) =>
  (cookies as jest.Mock).mockResolvedValue({
    get: (name: string) =>
      name === PREFER_GRAMS_COOKIE && value !== undefined
        ? { value }
        : undefined,
  });

const gramsSwitch = () => screen.getByRole('switch', { name: 'Grams' });

describe('ShoppingListPage', () => {
  beforeEach(() => {
    (getFollowedShoppingLists as jest.Mock).mockResolvedValue([]);
    (getShoppingListItems as jest.Mock).mockResolvedValue([
      {
        id: 'a',
        recipeId: 'r1',
        recipeName: 'Pancakes',
        name: 'milk',
        quantity: '1 cup',
        normalizedIngredientId: null,
        normalizedIngredientName: null,
        category: 'Dairy',
        purchased: false,
      },
    ]);
    (getIngredientsForRecipeEdit as jest.Mock).mockResolvedValue([]);
    (getMyShoppingListShareToken as jest.Mock).mockResolvedValue(null);
    mockCookie();
  });

  it('renders the shopping list with the fetched items', async () => {
    render(await ShoppingListPage());

    expect(
      screen.getByRole('heading', { name: 'Shopping List' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /milk/ })).toBeInTheDocument();
  });

  it('prefers grams when the cookie is missing', async () => {
    render(await ShoppingListPage());

    expect(gramsSwitch()).toBeChecked();
  });

  it('prefers grams when the cookie is "true"', async () => {
    mockCookie('true');
    render(await ShoppingListPage());

    expect(gramsSwitch()).toBeChecked();
  });

  it('does not prefer grams only when the cookie is "false"', async () => {
    mockCookie('false');
    render(await ShoppingListPage());

    expect(gramsSwitch()).not.toBeChecked();
  });

  it('lets the user toggle the units preference', async () => {
    render(await ShoppingListPage());

    fireEvent.click(gramsSwitch());

    expect(gramsSwitch()).not.toBeChecked();
  });

  it('sets the page title', () => {
    expect(metadata.title).toBe('Shopping List | Recipe Vault');
  });

  it('offers sharing and lets the owner open the share dialog', async () => {
    (getMyShoppingListShareToken as jest.Mock).mockResolvedValue('tok123');
    render(await ShoppingListPage());

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));

    expect(
      await screen.findByDisplayValue(/\/shopping-list\/shared\/tok123$/),
    ).toBeInTheDocument();
  });

  it('hides Shared With Me until a list has been saved', async () => {
    render(await ShoppingListPage());

    expect(
      screen.queryByRole('button', { name: 'Shared With Me' }),
    ).not.toBeInTheDocument();
  });

  it('links to the lists the user saved', async () => {
    (getFollowedShoppingLists as jest.Mock).mockResolvedValue([
      { token: 'friend-tok', savedAt: '2026-12-11T12:00:00Z' },
    ]);
    render(await ShoppingListPage());

    fireEvent.click(screen.getByRole('button', { name: 'Shared With Me' }));

    expect(screen.getByRole('link', { name: 'Shared List' })).toHaveAttribute(
      'href',
      '/shopping-list/shared/friend-tok',
    );
  });
});
