/** @jest-environment node */
import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';

import {
  createShoppingListShare,
  followShoppingList,
  regenerateShoppingListShare,
  revokeShoppingListShare,
  unfollowShoppingList,
} from './shoppingListShare';
import { createSupabaseMock, QueryResult } from './testUtils';

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));

const USER = { id: 'user-1' };

const setup = (
  results: QueryResult[] = [{}],
  user: { id: string } | null = USER,
) => {
  const supabase = createSupabaseMock({
    user,
    tables: { shopping_list_share: results },
  });
  (createClient as jest.Mock).mockResolvedValue(supabase);
  return supabase;
};

describe('shopping list share actions', () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation();
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  describe('createShoppingListShare', () => {
    it('fails when signed out', async () => {
      const supabase = setup([{}], null);

      await expect(createShoppingListShare()).resolves.toEqual({
        success: false,
        error: 'User not found',
      });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('returns the existing token without inserting', async () => {
      const supabase = setup([{ data: { token: 'existing' } }]);

      await expect(createShoppingListShare()).resolves.toEqual({
        success: true,
        token: 'existing',
      });
      expect(supabase.from).toHaveBeenCalledTimes(1);
      expect(
        supabase.builders.shopping_list_share[0].insert,
      ).not.toHaveBeenCalled();
    });

    it('creates a link for the current user when none exists', async () => {
      const supabase = setup([{ data: null }, { data: { token: 'new' } }]);

      await expect(createShoppingListShare()).resolves.toEqual({
        success: true,
        token: 'new',
      });
      expect(
        supabase.builders.shopping_list_share[1].insert,
      ).toHaveBeenCalledWith({
        owner_id: 'user-1',
      });
      expect(revalidatePath).toHaveBeenCalledWith('/shopping-list');
    });

    it('returns the winner when a concurrent request created it first', async () => {
      setup([
        { data: null },
        { error: { message: 'dup', code: '23505' } },
        { data: { token: 'winner' } },
      ]);

      await expect(createShoppingListShare()).resolves.toEqual({
        success: true,
        token: 'winner',
      });
    });

    it('reports a lookup error', async () => {
      setup([{ error: { message: 'boom' } }]);

      await expect(createShoppingListShare()).resolves.toEqual({
        success: false,
        error: 'boom',
      });
    });

    it('reports an insert error', async () => {
      setup([{ data: null }, { error: { message: 'nope' } }]);

      await expect(createShoppingListShare()).resolves.toEqual({
        success: false,
        error: 'nope',
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('revokeShoppingListShare', () => {
    it('fails when signed out', async () => {
      const supabase = setup([{}], null);

      await expect(revokeShoppingListShare()).resolves.toEqual({
        success: false,
        error: 'User not found',
      });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it("deletes only the current user's share and revalidates", async () => {
      const supabase = setup();

      await expect(revokeShoppingListShare()).resolves.toEqual({
        success: true,
      });
      const builder = supabase.builders.shopping_list_share[0];
      expect(builder.delete).toHaveBeenCalled();
      expect(builder.eq).toHaveBeenCalledWith('owner_id', 'user-1');
      expect(revalidatePath).toHaveBeenCalledWith('/shopping-list');
    });

    it('reports a delete error', async () => {
      setup([{ error: { message: 'boom' } }]);

      await expect(revokeShoppingListShare()).resolves.toEqual({
        success: false,
        error: 'boom',
      });
    });
  });

  describe('regenerateShoppingListShare', () => {
    it('deletes the old link then creates a new one', async () => {
      const supabase = setup([
        {},
        { data: null },
        { data: { token: 'fresh' } },
      ]);

      await expect(regenerateShoppingListShare()).resolves.toEqual({
        success: true,
        token: 'fresh',
      });
      const builders = supabase.builders.shopping_list_share;
      expect(builders[0].delete).toHaveBeenCalled();
      expect(builders[2].insert).toHaveBeenCalledWith({ owner_id: 'user-1' });
    });

    it('does not create a new link if the old one could not be removed', async () => {
      const supabase = setup([{ error: { message: 'boom' } }]);

      await expect(regenerateShoppingListShare()).resolves.toEqual({
        success: false,
        error: 'boom',
      });
      expect(supabase.from).toHaveBeenCalledTimes(1);
    });
  });

  describe('followShoppingList', () => {
    const setupRpc = (
      result: QueryResult,
      user: { id: string } | null = USER,
    ) => {
      const supabase = createSupabaseMock({
        user,
        rpc: { follow_shared_shopping_list: result },
      });
      (createClient as jest.Mock).mockResolvedValue(supabase);
      return supabase;
    };

    it('asks a signed-out visitor to sign in', async () => {
      const supabase = setupRpc({ data: true }, null);

      await expect(followShoppingList('tok')).resolves.toEqual({
        success: false,
        error: 'Sign in to save this list',
      });
      expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it('saves the list for the token and revalidates', async () => {
      const supabase = setupRpc({ data: true });

      await expect(followShoppingList('tok')).resolves.toEqual({
        success: true,
      });
      expect(supabase.rpc).toHaveBeenCalledWith('follow_shared_shopping_list', {
        p_token: 'tok',
      });
      expect(revalidatePath).toHaveBeenCalledWith('/shopping-list');
    });

    it("fails when the link was revoked or is the user's own", async () => {
      setupRpc({ data: false });

      await expect(followShoppingList('tok')).resolves.toEqual({
        success: false,
        error: 'This list can no longer be saved',
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('reports an error', async () => {
      setupRpc({ error: { message: 'boom' } });

      await expect(followShoppingList('tok')).resolves.toEqual({
        success: false,
        error: 'boom',
      });
    });
  });

  describe('unfollowShoppingList', () => {
    const setupRpc = (
      result: QueryResult,
      user: { id: string } | null = USER,
    ) => {
      const supabase = createSupabaseMock({
        user,
        rpc: { unfollow_shared_shopping_list: result },
      });
      (createClient as jest.Mock).mockResolvedValue(supabase);
      return supabase;
    };

    it('fails when signed out', async () => {
      const supabase = setupRpc({}, null);

      await expect(unfollowShoppingList('tok')).resolves.toEqual({
        success: false,
        error: 'User not found',
      });
      expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it('removes the saved list and revalidates', async () => {
      const supabase = setupRpc({});

      await expect(unfollowShoppingList('tok')).resolves.toEqual({
        success: true,
      });
      expect(supabase.rpc).toHaveBeenCalledWith(
        'unfollow_shared_shopping_list',
        { p_token: 'tok' },
      );
      expect(revalidatePath).toHaveBeenCalledWith('/shopping-list');
    });

    it('reports an error', async () => {
      setupRpc({ error: { message: 'boom' } });

      await expect(unfollowShoppingList('tok')).resolves.toEqual({
        success: false,
        error: 'boom',
      });
    });
  });
});
