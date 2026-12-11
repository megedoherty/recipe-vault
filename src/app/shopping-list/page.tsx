import { Metadata } from 'next';
import { cookies } from 'next/headers';

import {
  HIDE_PURCHASED_COOKIE,
  PREFER_GRAMS_COOKIE,
  SHOW_DETAILS_COOKIE,
} from '@/constants';
import { getIngredientsForRecipeEdit } from '@/lib/supabase/queries/ingredients';
import {
  getFollowedShoppingLists,
  getMyShoppingListShareToken,
  getShoppingListItems,
} from '@/lib/supabase/queries/shoppingList';

import ShoppingListView from './components/ShoppingListView/ShoppingListView';
import styles from './page.module.css';

export default async function ShoppingListPage() {
  const [items, ingredientOptions, shareToken, followedLists, cookieStore] =
    await Promise.all([
      getShoppingListItems(),
      getIngredientsForRecipeEdit(),
      getMyShoppingListShareToken(),
      getFollowedShoppingLists(),
      cookies(),
    ]);
  const initialPreferGrams =
    cookieStore.get(PREFER_GRAMS_COOKIE)?.value !== 'false';
  const initialShowDetails =
    cookieStore.get(SHOW_DETAILS_COOKIE)?.value !== 'false';
  const initialHidePurchased =
    cookieStore.get(HIDE_PURCHASED_COOKIE)?.value === 'true';

  return (
    <div className={styles.page}>
      <ShoppingListView
        items={items}
        initialPreferGrams={initialPreferGrams}
        initialShowDetails={initialShowDetails}
        initialHidePurchased={initialHidePurchased}
        ingredientOptions={ingredientOptions}
        shareToken={shareToken}
        followedLists={followedLists}
      />
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Shopping List | Recipe Vault',
};
