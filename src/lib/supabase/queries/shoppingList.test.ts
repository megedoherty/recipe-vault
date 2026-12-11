import { createSupabaseMock } from '@/lib/actions/testUtils';

import { createClient } from '../server';
import {
  getFollowedShoppingLists,
  getMyShoppingListShareToken,
  getSharedShoppingListItems,
  getShoppingListItems,
  isRecipeOnShoppingList,
} from './shoppingList';

jest.mock('../server', () => ({ createClient: jest.fn() }));

const row = {
  id: 's1',
  recipe_id: 'r1',
  recipe_name: 'Cake',
  name: 'flour',
  quantity: '1 cup',
  normalized_ingredient_id: 10,
  purchased: false,
  note: 'Kewpie',
  ingredient: { name: 'All-purpose flour', category: 'Flours & Starches' },
};

const setup = (options: Parameters<typeof createSupabaseMock>[0]) => {
  const supabase = createSupabaseMock(options);
  (createClient as jest.Mock).mockResolvedValue(supabase);
  return supabase;
};

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getShoppingListItems', () => {
  it('returns [] without querying when signed out', async () => {
    const supabase = setup({});
    await expect(getShoppingListItems()).resolves.toEqual([]);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("queries the current user's items oldest first and transforms them", async () => {
    const supabase = setup({
      user: { id: 'u1' },
      tables: { shopping_list_item: [{ data: [row] }] },
    });

    const result = await getShoppingListItems();

    expect(result).toEqual([
      expect.objectContaining({
        id: 's1',
        recipeId: 'r1',
        normalizedIngredientName: 'All-purpose flour',
        category: 'Flours & Starches',
        note: 'Kewpie',
      }),
    ]);
    const builder = supabase.builders.shopping_list_item[0];
    expect(builder.select).toHaveBeenCalledWith(
      expect.stringContaining('purchased, note, created_at'),
    );
    expect(builder.eq).toHaveBeenCalledWith('user_id', 'u1');
    expect(builder.order).toHaveBeenNthCalledWith(1, 'created_at', {
      ascending: true,
    });
    // Tiebreaker so items sharing a created_at keep a stable order
    expect(builder.order).toHaveBeenNthCalledWith(2, 'id', {
      ascending: true,
    });
  });

  it('returns [] and logs when the query errors', async () => {
    const error = { message: 'boom' };
    setup({
      user: { id: 'u1' },
      tables: { shopping_list_item: [{ error }] },
    });
    await expect(getShoppingListItems()).resolves.toEqual([]);
    expect(console.error).toHaveBeenCalledWith(error);
  });
});

describe('getMyShoppingListShareToken', () => {
  it('returns null without querying when signed out', async () => {
    const supabase = setup({});
    await expect(getMyShoppingListShareToken()).resolves.toBeNull();
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("returns the current user's token", async () => {
    const supabase = setup({
      user: { id: 'u1' },
      tables: { shopping_list_share: [{ data: { token: 'abc' } }] },
    });

    await expect(getMyShoppingListShareToken()).resolves.toBe('abc');
    expect(supabase.builders.shopping_list_share[0].eq).toHaveBeenCalledWith(
      'owner_id',
      'u1',
    );
  });

  it('returns null when the user is not sharing', async () => {
    setup({
      user: { id: 'u1' },
      tables: { shopping_list_share: [{ data: null }] },
    });
    await expect(getMyShoppingListShareToken()).resolves.toBeNull();
  });

  it('returns null and logs when the query errors', async () => {
    const error = { message: 'boom' };
    setup({
      user: { id: 'u1' },
      tables: { shopping_list_share: [{ error }] },
    });
    await expect(getMyShoppingListShareToken()).resolves.toBeNull();
    expect(console.error).toHaveBeenCalledWith(error);
  });
});

describe('getSharedShoppingListItems', () => {
  it('calls the RPC with the token, even when signed out, and transforms rows', async () => {
    const supabase = setup({
      rpc: { get_shared_shopping_list: { data: [row] } },
    });

    const result = await getSharedShoppingListItems('tok');

    expect(supabase.rpc).toHaveBeenCalledWith('get_shared_shopping_list', {
      p_token: 'tok',
    });
    expect(result).toEqual([expect.objectContaining({ id: 's1' })]);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('returns null for an unknown token', async () => {
    setup({ rpc: { get_shared_shopping_list: { data: null } } });
    await expect(getSharedShoppingListItems('nope')).resolves.toBeNull();
  });

  it('returns [] for a valid link to an empty list', async () => {
    setup({ rpc: { get_shared_shopping_list: { data: [] } } });
    await expect(getSharedShoppingListItems('tok')).resolves.toEqual([]);
  });

  it('returns null and logs when the RPC errors', async () => {
    const error = { message: 'boom' };
    setup({ rpc: { get_shared_shopping_list: { error } } });
    await expect(getSharedShoppingListItems('tok')).resolves.toBeNull();
    expect(console.error).toHaveBeenCalledWith(error);
  });
});

describe('isRecipeOnShoppingList', () => {
  it('returns false without querying when signed out', async () => {
    const supabase = setup({});
    await expect(isRecipeOnShoppingList('r1')).resolves.toBe(false);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('returns true when the user has rows for the recipe', async () => {
    const supabase = setup({
      user: { id: 'u1' },
      tables: { shopping_list_item: [{ data: [{ id: 's1' }] }] },
    });

    await expect(isRecipeOnShoppingList('r1')).resolves.toBe(true);
    const builder = supabase.builders.shopping_list_item[0];
    expect(builder.eq).toHaveBeenCalledWith('user_id', 'u1');
    expect(builder.eq).toHaveBeenCalledWith('recipe_id', 'r1');
    expect(builder.limit).toHaveBeenCalledWith(1);
  });

  it('returns false when there are no rows', async () => {
    setup({
      user: { id: 'u1' },
      tables: { shopping_list_item: [{ data: [] }] },
    });
    await expect(isRecipeOnShoppingList('r1')).resolves.toBe(false);
  });

  it('returns false and logs when the query errors', async () => {
    setup({
      user: { id: 'u1' },
      tables: { shopping_list_item: [{ error: { message: 'boom' } }] },
    });
    await expect(isRecipeOnShoppingList('r1')).resolves.toBe(false);
    expect(console.error).toHaveBeenCalled();
  });
});

describe('getFollowedShoppingLists', () => {
  it('returns [] without querying when signed out', async () => {
    const supabase = setup({});

    await expect(getFollowedShoppingLists()).resolves.toEqual([]);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('maps the saved lists to camelCase', async () => {
    const supabase = setup({
      user: { id: 'u1' },
      rpc: {
        get_followed_shopping_lists: {
          data: [{ token: 'abc', created_at: '2026-12-11T00:00:00Z' }],
        },
      },
    });

    await expect(getFollowedShoppingLists()).resolves.toEqual([
      { token: 'abc', savedAt: '2026-12-11T00:00:00Z' },
    ]);
    expect(supabase.rpc).toHaveBeenCalledWith('get_followed_shopping_lists');
  });

  it('returns [] on an error', async () => {
    setup({
      user: { id: 'u1' },
      rpc: { get_followed_shopping_lists: { error: { message: 'boom' } } },
    });

    await expect(getFollowedShoppingLists()).resolves.toEqual([]);
  });
});
