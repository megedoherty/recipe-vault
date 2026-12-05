/** @jest-environment node */
import { revalidatePath } from 'next/cache';

import { SHOPPING_LIST_NOTE_MAX_LENGTH } from '@/constants';
import { createClient } from '@/lib/supabase/server';
import { RecipeIngredientDisplay } from '@/types';

import {
  addCustomListToShoppingList,
  addToShoppingList,
  clearShoppingList,
  removeFromShoppingList,
  setPurchased,
  setShoppingListNote,
} from './shoppingList';
import {
  createQueryBuilder,
  createSupabaseMock,
  QueryResult,
} from './testUtils';

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));

const USER = { id: 'user-1' };

const setup = (
  result: QueryResult = {},
  user: { id: string } | null = USER,
) => {
  const supabase = createSupabaseMock({
    user,
    tables: { shopping_list_item: [result] },
  });
  (createClient as jest.Mock).mockResolvedValue(supabase);
  return supabase;
};

type ExistingNote = {
  name: string;
  normalized_ingredient_id: number | null;
  note: string;
};

// Add actions first look up the user's notes (call 1), then insert (call 2)
const setupAdd = (
  result: QueryResult = {},
  user: { id: string } | null = USER,
  existingNotes: ExistingNote[] = [],
) => {
  const supabase = createSupabaseMock({
    user,
    tables: { shopping_list_item: [{ data: existingNotes }, result] },
  });
  (createClient as jest.Mock).mockResolvedValue(supabase);
  return supabase;
};

const insertBuilder = (supabase: ReturnType<typeof createSupabaseMock>) =>
  supabase.builders.shopping_list_item[1];

const lastBuilder = (supabase: ReturnType<typeof createSupabaseMock>) =>
  supabase.builders.shopping_list_item[0];

const ingredient = (
  overrides: Partial<RecipeIngredientDisplay> = {},
): RecipeIngredientDisplay => ({
  id: 'i1',
  name: 'Flour',
  quantity: '2 cups',
  normalizedIngredientId: 5,
  normalizedIngredientName: 'Flour',
  category: 'Baking',
  ...overrides,
});

describe('shopping list actions', () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation();
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  describe('addToShoppingList', () => {
    it('rejects an empty selection without touching the database', async () => {
      const supabase = setupAdd();

      await expect(addToShoppingList([], 'r1', 'Pie')).resolves.toEqual({
        success: false,
        error: 'No ingredients selected',
      });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('fails when signed out', async () => {
      const supabase = setupAdd({}, null);

      await expect(
        addToShoppingList([ingredient()], 'r1', 'Pie'),
      ).resolves.toEqual({ success: false, error: 'User not found' });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('inserts one unpurchased row per ingredient and revalidates', async () => {
      const supabase = setupAdd();

      const result = await addToShoppingList(
        [
          ingredient(),
          ingredient({
            name: 'Sugar',
            quantity: null,
            normalizedIngredientId: null,
          }),
        ],
        'r1',
        'Pie',
      );

      expect(result).toEqual({ success: true });
      expect(supabase.from).toHaveBeenCalledWith('shopping_list_item');
      expect(insertBuilder(supabase).insert).toHaveBeenCalledWith([
        {
          user_id: 'user-1',
          recipe_id: 'r1',
          recipe_name: 'Pie',
          name: 'Flour',
          quantity: '2 cups',
          normalized_ingredient_id: 5,
          purchased: false,
          note: null,
        },
        {
          user_id: 'user-1',
          recipe_id: 'r1',
          recipe_name: 'Pie',
          name: 'Sugar',
          quantity: null,
          normalized_ingredient_id: null,
          purchased: false,
          note: null,
        },
      ]);
      expect(revalidatePath).toHaveBeenCalledWith('/shopping-list');
      expect(revalidatePath).toHaveBeenCalledWith('/recipes/[id]', 'page');
    });

    it("copies an existing line's note onto new rows in that line", async () => {
      const supabase = setupAdd({}, USER, [
        { name: 'flour', normalized_ingredient_id: 5, note: 'bread flour' },
        { name: 'Sea salt', normalized_ingredient_id: null, note: 'Maldon' },
      ]);

      await addToShoppingList(
        [
          ingredient(),
          ingredient({
            name: ' sea SALT',
            normalizedIngredientId: null,
            quantity: null,
          }),
          ingredient({ name: 'Sugar', normalizedIngredientId: 9 }),
        ],
        'r2',
        'Bread',
      );

      expect(insertBuilder(supabase).insert).toHaveBeenCalledWith([
        expect.objectContaining({ name: 'Flour', note: 'bread flour' }),
        expect.objectContaining({ name: ' sea SALT', note: 'Maldon' }),
        expect.objectContaining({ name: 'Sugar', note: null }),
      ]);
    });

    it("looks up only the current user's notes", async () => {
      const supabase = setupAdd();

      await addToShoppingList([ingredient()], 'r1', 'Pie');

      const lookup = supabase.builders.shopping_list_item[0];
      expect(lookup.select).toHaveBeenCalledWith(
        'name, normalized_ingredient_id, note',
      );
      expect(lookup.eq).toHaveBeenCalledWith('user_id', 'user-1');
      expect(lookup.not).toHaveBeenCalledWith('note', 'is', null);
    });

    it('still adds the rows when the note lookup fails', async () => {
      const supabase = setupAdd();
      // Fail only the lookup, not the insert
      supabase.from.mockImplementationOnce(() => {
        const builder = createQueryBuilder({ error: { message: 'boom' } });
        supabase.builders.shopping_list_item = [builder];
        return builder;
      });

      await expect(
        addToShoppingList([ingredient()], 'r1', 'Pie'),
      ).resolves.toEqual({ success: true });
      expect(
        supabase.builders.shopping_list_item[1].insert,
      ).toHaveBeenCalledWith([expect.objectContaining({ note: null })]);
    });

    it('returns the database error message when the insert fails', async () => {
      setupAdd({ error: { message: 'insert failed' } });

      await expect(
        addToShoppingList([ingredient()], 'r1', 'Pie'),
      ).resolves.toEqual({ success: false, error: 'insert failed' });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('addCustomListToShoppingList', () => {
    it('rejects when every item name is blank', async () => {
      const supabase = setupAdd();

      await expect(
        addCustomListToShoppingList('Party', [
          { name: '  ', quantity: '1', ingredientId: null },
        ]),
      ).resolves.toEqual({ success: false, error: 'No items to add' });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('fails when signed out', async () => {
      setupAdd({}, null);

      await expect(
        addCustomListToShoppingList('Party', [
          { name: 'Chips', quantity: null, ingredientId: null },
        ]),
      ).resolves.toEqual({ success: false, error: 'User not found' });
    });

    it('trims values, drops blank items, and converts ingredient ids', async () => {
      const supabase = setupAdd();

      const result = await addCustomListToShoppingList('  Party  ', [
        { name: ' Chips ', quantity: ' 2 bags ', ingredientId: '12' },
        { name: '', quantity: '1', ingredientId: null },
        { name: 'Salsa', quantity: '   ', ingredientId: null },
        { name: 'Dip', quantity: null, ingredientId: null },
      ]);

      expect(result).toEqual({ success: true });
      expect(insertBuilder(supabase).insert).toHaveBeenCalledWith([
        {
          user_id: 'user-1',
          recipe_id: null,
          recipe_name: 'Party',
          name: 'Chips',
          quantity: '2 bags',
          normalized_ingredient_id: 12,
          purchased: false,
          note: null,
        },
        expect.objectContaining({ name: 'Salsa', quantity: null }),
        expect.objectContaining({
          name: 'Dip',
          quantity: null,
          normalized_ingredient_id: null,
        }),
      ]);
      expect(revalidatePath).toHaveBeenCalledWith('/shopping-list');
    });

    it('uses a null list name when it is blank', async () => {
      const supabase = setupAdd();

      await addCustomListToShoppingList('   ', [
        { name: 'Chips', quantity: null, ingredientId: null },
      ]);

      expect(insertBuilder(supabase).insert).toHaveBeenCalledWith([
        expect.objectContaining({ recipe_name: null }),
      ]);
    });

    it("copies an existing line's note onto matching custom items", async () => {
      const supabase = setupAdd({}, USER, [
        {
          name: 'chips',
          normalized_ingredient_id: null,
          note: 'kettle cooked',
        },
        { name: 'Flour', normalized_ingredient_id: 5, note: 'bread flour' },
      ]);

      await addCustomListToShoppingList('Party', [
        { name: ' Chips ', quantity: null, ingredientId: null },
        { name: 'All-purpose flour', quantity: '1 bag', ingredientId: '5' },
        { name: 'Dip', quantity: null, ingredientId: null },
      ]);

      expect(insertBuilder(supabase).insert).toHaveBeenCalledWith([
        expect.objectContaining({ name: 'Chips', note: 'kettle cooked' }),
        expect.objectContaining({
          name: 'All-purpose flour',
          note: 'bread flour',
        }),
        expect.objectContaining({ name: 'Dip', note: null }),
      ]);
    });

    it('returns the database error message when the insert fails', async () => {
      setupAdd({ error: { message: 'insert failed' } });

      await expect(
        addCustomListToShoppingList('Party', [
          { name: 'Chips', quantity: null, ingredientId: null },
        ]),
      ).resolves.toEqual({ success: false, error: 'insert failed' });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('setPurchased', () => {
    it('succeeds without a query when there are no ids', async () => {
      const supabase = setup();

      await expect(setPurchased([], true)).resolves.toEqual({ success: true });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('fails when signed out', async () => {
      setup({}, null);

      await expect(setPurchased(['a'], true)).resolves.toEqual({
        success: false,
        error: 'User not found',
      });
    });

    it("updates only the current user's matching rows", async () => {
      const supabase = setup();

      await expect(setPurchased(['a', 'b'], true)).resolves.toEqual({
        success: true,
      });

      const builder = lastBuilder(supabase);
      expect(builder.update).toHaveBeenCalledWith({ purchased: true });
      expect(builder.eq).toHaveBeenCalledWith('user_id', 'user-1');
      expect(builder.in).toHaveBeenCalledWith('id', ['a', 'b']);
      expect(revalidatePath).toHaveBeenCalledWith('/shopping-list');
    });

    it('returns the database error message when the update fails', async () => {
      setup({ error: { message: 'update failed' } });

      await expect(setPurchased(['a'], false)).resolves.toEqual({
        success: false,
        error: 'update failed',
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('setShoppingListNote', () => {
    it('succeeds without a query when there are no ids', async () => {
      const supabase = setup();

      await expect(setShoppingListNote([], 'Kewpie')).resolves.toEqual({
        success: true,
      });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('fails when signed out', async () => {
      setup({}, null);

      await expect(setShoppingListNote(['a'], 'Kewpie')).resolves.toEqual({
        success: false,
        error: 'User not found',
      });
    });

    it("writes a trimmed note to the current user's matching rows", async () => {
      const supabase = setup({ data: [{ id: 'a' }] });

      await expect(
        setShoppingListNote(['a', 'b'], '  Kewpie  '),
      ).resolves.toEqual({ success: true });

      const builder = lastBuilder(supabase);
      expect(builder.update).toHaveBeenCalledWith({ note: 'Kewpie' });
      expect(builder.eq).toHaveBeenCalledWith('user_id', 'user-1');
      expect(builder.in).toHaveBeenCalledWith('id', ['a', 'b']);
      expect(revalidatePath).toHaveBeenCalledWith('/shopping-list');
    });

    it.each([[''], ['   '], [null]])('clears the note for %p', async (note) => {
      const supabase = setup();

      await setShoppingListNote(['a'], note);

      expect(lastBuilder(supabase).update).toHaveBeenCalledWith({
        note: null,
      });
    });

    it('accepts a note at the length limit', async () => {
      const supabase = setup({ data: [{ id: 'a' }] });
      const note = 'a'.repeat(SHOPPING_LIST_NOTE_MAX_LENGTH);

      await expect(setShoppingListNote(['a'], note)).resolves.toEqual({
        success: true,
      });
      expect(lastBuilder(supabase).update).toHaveBeenCalledWith({ note });
    });

    it('rejects malformed input without touching the database', async () => {
      const supabase = setup();

      await expect(
        setShoppingListNote(['a'], 5 as unknown as string),
      ).resolves.toEqual({ success: false, error: 'Invalid note' });
      await expect(
        setShoppingListNote('a' as unknown as string[], 'Kewpie'),
      ).resolves.toEqual({ success: false, error: 'Invalid note' });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('fails when no rows matched', async () => {
      setup({ data: [] });

      await expect(setShoppingListNote(['gone'], 'Kewpie')).resolves.toEqual({
        success: false,
        error: 'Item not found',
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('rejects a note over the limit without touching the database', async () => {
      const supabase = setup();

      await expect(
        setShoppingListNote(
          ['a'],
          'a'.repeat(SHOPPING_LIST_NOTE_MAX_LENGTH + 1),
        ),
      ).resolves.toEqual({
        success: false,
        error: `Notes can be up to ${SHOPPING_LIST_NOTE_MAX_LENGTH} characters`,
      });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('returns the database error message when the update fails', async () => {
      setup({ error: { message: 'update failed' } });

      await expect(setShoppingListNote(['a'], 'Kewpie')).resolves.toEqual({
        success: false,
        error: 'update failed',
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('removeFromShoppingList', () => {
    it('succeeds without a query when there are no ids', async () => {
      const supabase = setup();

      await expect(removeFromShoppingList([])).resolves.toEqual({
        success: true,
      });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it('fails when signed out', async () => {
      setup({}, null);

      await expect(removeFromShoppingList(['a'])).resolves.toEqual({
        success: false,
        error: 'User not found',
      });
    });

    it("deletes only the current user's matching rows", async () => {
      const supabase = setup();

      await expect(removeFromShoppingList(['a', 'b'])).resolves.toEqual({
        success: true,
      });

      const builder = lastBuilder(supabase);
      expect(builder.delete).toHaveBeenCalled();
      expect(builder.eq).toHaveBeenCalledWith('user_id', 'user-1');
      expect(builder.in).toHaveBeenCalledWith('id', ['a', 'b']);
      expect(revalidatePath).toHaveBeenCalledWith('/shopping-list');
      expect(revalidatePath).toHaveBeenCalledWith('/recipes/[id]', 'page');
    });

    it('returns the database error message when the delete fails', async () => {
      setup({ error: { message: 'delete failed' } });

      await expect(removeFromShoppingList(['a'])).resolves.toEqual({
        success: false,
        error: 'delete failed',
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('clearShoppingList', () => {
    it('fails when signed out', async () => {
      setup({}, null);

      await expect(clearShoppingList()).resolves.toEqual({
        success: false,
        error: 'User not found',
      });
    });

    it('deletes every row belonging to the current user', async () => {
      const supabase = setup();

      await expect(clearShoppingList()).resolves.toEqual({ success: true });

      const builder = lastBuilder(supabase);
      expect(builder.delete).toHaveBeenCalled();
      expect(builder.eq).toHaveBeenCalledWith('user_id', 'user-1');
      expect(builder.in).not.toHaveBeenCalled();
      expect(revalidatePath).toHaveBeenCalledWith('/shopping-list');
      expect(revalidatePath).toHaveBeenCalledWith('/recipes/[id]', 'page');
    });

    it('returns the database error message when the delete fails', async () => {
      setup({ error: { message: 'delete failed' } });

      await expect(clearShoppingList()).resolves.toEqual({
        success: false,
        error: 'delete failed',
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });
});
