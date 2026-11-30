import { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { PREFER_GRAMS_COOKIE } from '@/constants';
import {
  getMyShoppingListShareToken,
  getSharedShoppingListItems,
} from '@/lib/supabase/queries/shoppingList';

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
  const [items, myToken, cookieStore] = await Promise.all([
    getSharedShoppingListItems(token),
    getMyShoppingListShareToken(),
    cookies(),
  ]);

  // Unknown or revoked link
  if (items === null) {
    notFound();
  }

  const initialPreferGrams =
    cookieStore.get(PREFER_GRAMS_COOKIE)?.value !== 'false';

  return (
    <div className={styles.page}>
      <ShoppingListView
        items={items}
        initialPreferGrams={initialPreferGrams}
        readOnly
        isOwner={!!myToken && myToken === token}
      />
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Shared Shopping List | Recipe Vault',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
