'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';

interface ShareResponse {
  success: boolean;
  token?: string;
  error?: string;
}

// Postgres unique_violation: two requests created the owner's share at once.
const UNIQUE_VIOLATION = '23505';

async function getCurrentUserId() {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();

  return { supabase, userId: userData.user?.id ?? null };
}

/**
 * Returns the current user's share link token, creating it if they don't have
 * one yet. Safe to call repeatedly: there is one link per user.
 */
export async function createShoppingListShare(): Promise<ShareResponse> {
  const { supabase, userId } = await getCurrentUserId();

  if (!userId) {
    return { success: false, error: 'User not found' };
  }

  const { data: existing, error: selectError } = await supabase
    .from('shopping_list_share')
    .select('token')
    .eq('owner_id', userId)
    .maybeSingle();

  if (selectError) {
    console.error(selectError);
    return { success: false, error: selectError.message };
  }

  if (existing) {
    return { success: true, token: existing.token };
  }

  const { data: created, error: insertError } = await supabase
    .from('shopping_list_share')
    .insert({ owner_id: userId })
    .select('token')
    .single();

  if (insertError?.code === UNIQUE_VIOLATION) {
    const { data: raced } = await supabase
      .from('shopping_list_share')
      .select('token')
      .eq('owner_id', userId)
      .maybeSingle();

    if (raced) {
      return { success: true, token: raced.token };
    }
  }

  if (insertError || !created) {
    console.error(insertError);
    return {
      success: false,
      error: insertError?.message ?? 'Could not create share link',
    };
  }

  revalidatePath('/shopping-list');

  return { success: true, token: created.token };
}

/**
 * Stops sharing: the current link stops working immediately.
 */
export async function revokeShoppingListShare(): Promise<ShareResponse> {
  const { supabase, userId } = await getCurrentUserId();

  if (!userId) {
    return { success: false, error: 'User not found' };
  }

  const { error } = await supabase
    .from('shopping_list_share')
    .delete()
    .eq('owner_id', userId);

  if (error) {
    console.error(error);
    return { success: false, error: error.message };
  }

  revalidatePath('/shopping-list');

  return { success: true };
}

/**
 * Replaces the current link with a new one, invalidating the old link (for
 * when it was shared with someone who shouldn't have it).
 */
export async function regenerateShoppingListShare(): Promise<ShareResponse> {
  const revoked = await revokeShoppingListShare();

  if (!revoked.success) {
    return revoked;
  }

  return createShoppingListShare();
}

/**
 * Saves someone's shared list to the current user's "Shared With Me".
 */
export async function followShoppingList(
  token: string,
): Promise<{ success: boolean; error?: string }> {
  const { supabase, userId } = await getCurrentUserId();

  if (!userId) {
    return { success: false, error: 'Sign in to save this list' };
  }

  const { data, error } = await supabase.rpc('follow_shared_shopping_list', {
    p_token: token,
  });

  if (error) {
    console.error(error);
    return { success: false, error: error.message };
  }

  // false: the link was revoked, or it's the user's own list
  if (!data) {
    return { success: false, error: 'This list can no longer be saved' };
  }

  revalidatePath('/shopping-list');
  revalidatePath(`/shopping-list/shared/${token}`);

  return { success: true };
}

/**
 * Removes a list from the current user's "Shared With Me".
 */
export async function unfollowShoppingList(
  token: string,
): Promise<{ success: boolean; error?: string }> {
  const { supabase, userId } = await getCurrentUserId();

  if (!userId) {
    return { success: false, error: 'User not found' };
  }

  const { error } = await supabase.rpc('unfollow_shared_shopping_list', {
    p_token: token,
  });

  if (error) {
    console.error(error);
    return { success: false, error: error.message };
  }

  revalidatePath('/shopping-list');
  revalidatePath(`/shopping-list/shared/${token}`);

  return { success: true };
}
