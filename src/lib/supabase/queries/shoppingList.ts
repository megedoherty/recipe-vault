import { FollowedShoppingList, ShoppingListItem } from '@/types';

import { createClient } from '../server';
import {
  transformSharedShoppingList,
  transformShoppingListItems,
} from '../transforms';

export async function getShoppingListItems(): Promise<ShoppingListItem[]> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (!userId) {
    return [];
  }

  const { data, error } = await supabase
    .from('shopping_list_item')
    .select(
      'id, recipe_id, recipe_name, name, quantity, normalized_ingredient_id, purchased, note, created_at, ingredient(name, category)',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    // Items added together share a created_at; break ties so order is stable
    .order('id', { ascending: true });

  if (error || !data) {
    console.error(error);
    return [];
  }

  return transformShoppingListItems(data);
}

/**
 * Whether the current user has any items from the given recipe on their
 * shopping list.
 */
export async function isRecipeOnShoppingList(
  recipeId: string,
): Promise<boolean> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (!userId) {
    return false;
  }

  const { data, error } = await supabase
    .from('shopping_list_item')
    .select('id')
    .eq('user_id', userId)
    .eq('recipe_id', recipeId)
    .limit(1);

  if (error || !data) {
    console.error(error);
    return false;
  }

  return data.length > 0;
}

/**
 * The current user's share token, or null when they aren't sharing.
 */
export async function getMyShoppingListShareToken(): Promise<string | null> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (!userId) {
    return null;
  }

  const { data, error } = await supabase
    .from('shopping_list_share')
    .select('token')
    .eq('owner_id', userId)
    .maybeSingle();

  if (error) {
    console.error(error);
    return null;
  }

  return data?.token ?? null;
}

/**
 * The owner's live shopping list for a share token. Returns null when the
 * token is unknown or revoked (callers should 404), and [] for a valid link
 * to an empty list. Works signed out: the database function only returns the
 * token owner's rows.
 */
export async function getSharedShoppingListItems(
  token: string,
): Promise<ShoppingListItem[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_shared_shopping_list', {
    p_token: token,
  });

  if (error) {
    console.error(error);
    return null;
  }

  return transformSharedShoppingList(data);
}

/**
 * The shared lists the current user saved, newest first. Empty when signed
 * out. Lists whose owner stopped sharing are gone (the database drops them).
 */
export async function getFollowedShoppingLists(): Promise<
  FollowedShoppingList[]
> {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();

  if (!claimsData?.claims?.sub) {
    return [];
  }

  const { data, error } = await supabase.rpc('get_followed_shopping_lists');

  if (error) {
    console.error(error);
    return [];
  }

  return data.map((row) => ({ token: row.token, savedAt: row.created_at }));
}
