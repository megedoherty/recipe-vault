'use server';

import { revalidatePath } from 'next/cache';

import { SHOPPING_LIST_NOTE_MAX_LENGTH } from '@/constants';
import { createClient } from '@/lib/supabase/server';
import { combinedGroupKey } from '@/lib/utils/shoppingList';
import { RecipeIngredientDisplay } from '@/types';

interface ActionsResponse {
  success: boolean;
  error?: string;
}

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

/**
 * The user's existing notes by combined-line key (see combinedGroupKey). New
 * rows copy their line's note so it survives the row that carried it being
 * removed. Failing to look notes up shouldn't block adding to the list, so
 * errors are logged and treated as no notes.
 */
async function getNotesByGroup(
  supabase: SupabaseClient,
  userId: string,
): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from('shopping_list_item')
    .select('name, normalized_ingredient_id, note')
    .eq('user_id', userId)
    .not('note', 'is', null)
    .order('created_at', { ascending: true });

  const notes = new Map<string, string>();

  if (error || !data) {
    console.error(error);
    return notes;
  }

  for (const row of data) {
    const key = combinedGroupKey(row.normalized_ingredient_id, row.name);
    // The oldest note wins if a line somehow has more than one
    if (row.note && !notes.has(key)) {
      notes.set(key, row.note);
    }
  }

  return notes;
}

/**
 * Builds shopping_list_item insert rows from selected recipe ingredients.
 */
function createShoppingListInsert(
  ingredients: RecipeIngredientDisplay[],
  recipeId: string | null,
  recipeName: string | null,
  userId: string,
  notes: Map<string, string>,
) {
  return ingredients.map((ingredient) => ({
    user_id: userId,
    recipe_id: recipeId,
    recipe_name: recipeName,
    name: ingredient.name,
    quantity: ingredient.quantity,
    normalized_ingredient_id: ingredient.normalizedIngredientId,
    purchased: false,
    note:
      notes.get(
        combinedGroupKey(ingredient.normalizedIngredientId, ingredient.name),
      ) ?? null,
  }));
}

/**
 * Adds selected recipe ingredients to the current user's shopping list.
 * One row is inserted per selected ingredient — no merge/dedupe at write time.
 */
export async function addToShoppingList(
  ingredients: RecipeIngredientDisplay[],
  recipeId: string | null,
  recipeName: string | null,
): Promise<ActionsResponse> {
  if (ingredients.length === 0) {
    return { success: false, error: 'No ingredients selected' };
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (!user) {
    return { success: false, error: 'User not found' };
  }

  const rows = createShoppingListInsert(
    ingredients,
    recipeId,
    recipeName,
    user.id,
    await getNotesByGroup(supabase, user.id),
  );

  const { error } = await supabase.from('shopping_list_item').insert(rows);

  if (error) {
    console.error(error);
    return { success: false, error: error.message };
  }

  revalidatePath('/shopping-list');
  // Recipe pages show whether the recipe is already on the list
  revalidatePath('/recipes/[id]', 'page');

  return { success: true };
}

export interface CustomListItem {
  name: string;
  quantity: string | null;
  // Master ingredient id (as a string) when the line was matched to one
  ingredientId: string | null;
}

/**
 * Adds a one-off, named list of items (not tied to a saved recipe) to the
 * current user's shopping list. Rows get a null recipe_id and the given name.
 */
export async function addCustomListToShoppingList(
  listName: string,
  items: CustomListItem[],
): Promise<ActionsResponse> {
  const cleanItems = items.filter((item) => item.name.trim() !== '');

  if (cleanItems.length === 0) {
    return { success: false, error: 'No items to add' };
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (!user) {
    return { success: false, error: 'User not found' };
  }

  const recipeName = listName.trim() === '' ? null : listName.trim();

  const notes = await getNotesByGroup(supabase, user.id);

  const rows = cleanItems.map((item) => {
    const name = item.name.trim();
    const normalizedIngredientId = item.ingredientId
      ? Number(item.ingredientId)
      : null;

    return {
      user_id: user.id,
      recipe_id: null,
      recipe_name: recipeName,
      name,
      quantity: item.quantity?.trim() ? item.quantity.trim() : null,
      normalized_ingredient_id: normalizedIngredientId,
      purchased: false,
      note: notes.get(combinedGroupKey(normalizedIngredientId, name)) ?? null,
    };
  });

  const { error } = await supabase.from('shopping_list_item').insert(rows);

  if (error) {
    console.error(error);
    return { success: false, error: error.message };
  }

  revalidatePath('/shopping-list');

  return { success: true };
}

/**
 * Marks all shopping list rows matching the given item IDs as purchased/unpurchased.
 * Called with a combined-view row's full sourceItemIds, so checking one combined
 * checkbox updates every underlying recipe-level row at once.
 */
export async function setPurchased(
  itemIds: string[],
  purchased: boolean,
): Promise<ActionsResponse> {
  if (itemIds.length === 0) {
    return { success: true };
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (!user) {
    return { success: false, error: 'User not found' };
  }

  const { error } = await supabase
    .from('shopping_list_item')
    .update({ purchased })
    .eq('user_id', user.id)
    .in('id', itemIds);

  if (error) {
    console.error(error);
    return { success: false, error: error.message };
  }

  revalidatePath('/shopping-list');

  return { success: true };
}

/**
 * Saves a note on a combined line by writing it to every row in the line (its
 * sourceItemIds), like setPurchased. A blank note clears it. Rows added to the
 * line later inherit the note (see getNotesByGroup).
 */
export async function setShoppingListNote(
  itemIds: string[],
  note: string | null,
): Promise<ActionsResponse> {
  if (
    !Array.isArray(itemIds) ||
    !itemIds.every((id) => typeof id === 'string') ||
    (note !== null && typeof note !== 'string')
  ) {
    return { success: false, error: 'Invalid note' };
  }

  if (itemIds.length === 0) {
    return { success: true };
  }

  const cleanNote = note?.trim() ? note.trim() : null;

  if (cleanNote && cleanNote.length > SHOPPING_LIST_NOTE_MAX_LENGTH) {
    return {
      success: false,
      error: `Notes can be up to ${SHOPPING_LIST_NOTE_MAX_LENGTH} characters`,
    };
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (!user) {
    return { success: false, error: 'User not found' };
  }

  const { data, error } = await supabase
    .from('shopping_list_item')
    .update({ note: cleanNote })
    .eq('user_id', user.id)
    .in('id', itemIds)
    .select('id');

  if (error) {
    console.error(error);
    return { success: false, error: error.message };
  }

  if (!data || data.length === 0) {
    return { success: false, error: 'Item not found' };
  }

  revalidatePath('/shopping-list');

  return { success: true };
}

/**
 * Removes shopping list rows by ID (e.g. removing a combined line from the view page).
 */
export async function removeFromShoppingList(
  itemIds: string[],
): Promise<ActionsResponse> {
  if (itemIds.length === 0) {
    return { success: true };
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (!user) {
    return { success: false, error: 'User not found' };
  }

  const { error } = await supabase
    .from('shopping_list_item')
    .delete()
    .eq('user_id', user.id)
    .in('id', itemIds);

  if (error) {
    console.error(error);
    return { success: false, error: error.message };
  }

  revalidatePath('/shopping-list');
  // Recipe pages show whether the recipe is already on the list
  revalidatePath('/recipes/[id]', 'page');

  return { success: true };
}

/**
 * Deletes every item on the current user's shopping list, purchased or not.
 */
export async function clearShoppingList(): Promise<ActionsResponse> {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (!user) {
    return { success: false, error: 'User not found' };
  }

  const { error } = await supabase
    .from('shopping_list_item')
    .delete()
    .eq('user_id', user.id);

  if (error) {
    console.error(error);
    return { success: false, error: error.message };
  }

  revalidatePath('/shopping-list');
  // Recipe pages show whether the recipe is already on the list
  revalidatePath('/recipes/[id]', 'page');

  return { success: true };
}
