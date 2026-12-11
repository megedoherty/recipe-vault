import { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import {
  HIDE_PURCHASED_COOKIE,
  PREFER_GRAMS_COOKIE,
  SHOW_DETAILS_COOKIE,
} from '@/constants';
import {
  getFollowedShoppingLists,
  getMyShoppingListShareToken,
  getSharedShoppingListItems,
} from '@/lib/supabase/queries/shoppingList';
import { isUserLoggedIn } from '@/lib/supabase/queries/user';

import SaveSharedListButton from '../../components/SaveSharedListButton/SaveSharedListButton';
import ShoppingListView from '../../components/ShoppingListView/ShoppingListView';
import styles from '../../page.module.css';

// Always read the owner's current list; a refresh must show the latest.
export const dynamic = 'force-dynamic';

interface SharedShoppingListPageProps {
  params: Promise<{ token: string }>;
}

export default async function SharedShoppingListPage({
  params,
}: SharedShoppingListPageProps) {
  const { token } = await params;
  const [items, myToken, followedLists, signedIn, cookieStore] =
    await Promise.all([
      getSharedShoppingListItems(token),
      getMyShoppingListShareToken(),
      getFollowedShoppingLists(),
      isUserLoggedIn(),
      cookies(),
    ]);

  // Unknown or revoked link
  if (items === null) {
    notFound();
  }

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
        readOnly
        isOwner={!!myToken && myToken === token}
        saveControl={
          <SaveSharedListButton
            token={token}
            signedIn={signedIn}
            initialSaved={followedLists.some((list) => list.token === token)}
          />
        }
      />
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Shared Shopping List | Recipe Vault',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
