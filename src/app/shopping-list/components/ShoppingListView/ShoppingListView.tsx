'use client';

import Link from 'next/link';
import { useOptimistic, useState } from 'react';

import Tabs from '@/components/atoms/Tabs/Tabs';
import { setPreferGramsCookie } from '@/lib/utils/preferences';
import { groupByRecipe, groupCombined } from '@/lib/utils/shoppingList';
import { IngredientForRecipeEdit, ShoppingListItem } from '@/types';

import AddCustomListButton from '../AddCustomListButton/AddCustomListButton';
import ClearListButton from '../ClearListButton/ClearListButton';
import CombinedShoppingList from '../CombinedShoppingList/CombinedShoppingList';
import RecipeGroupedShoppingList from '../RecipeGroupedShoppingList/RecipeGroupedShoppingList';
import ShareListButton from '../ShareListButton/ShareListButton';
import styles from './ShoppingListView.module.css';

interface ShoppingListViewProps {
  items: ShoppingListItem[];
  initialPreferGrams: boolean;
  // Master ingredients for matching lines in a custom list
  ingredientOptions?: IngredientForRecipeEdit[];
  // The owner's current share token (null if not sharing)
  shareToken?: string | null;
  // Viewing someone else's shared list: no editing or sharing controls
  readOnly?: boolean;
  // With readOnly: the viewer owns this list (they opened their own share link)
  isOwner?: boolean;
}

export type OptimisticShoppingListAction =
  | { type: 'setPurchased'; itemIds: string[]; purchased: boolean }
  | { type: 'setNote'; itemIds: string[]; note: string | null }
  | { type: 'remove'; itemIds: string[] }
  | { type: 'clear' };

function shoppingListReducer(
  items: ShoppingListItem[],
  action: OptimisticShoppingListAction,
): ShoppingListItem[] {
  switch (action.type) {
    case 'setPurchased':
      return items.map((item) =>
        action.itemIds.includes(item.id)
          ? { ...item, purchased: action.purchased }
          : item,
      );
    case 'setNote':
      return items.map((item) =>
        action.itemIds.includes(item.id)
          ? { ...item, note: action.note }
          : item,
      );
    case 'remove':
      return items.filter((item) => !action.itemIds.includes(item.id));
    case 'clear':
      return [];
  }
}

export default function ShoppingListView({
  items,
  initialPreferGrams,
  ingredientOptions = [],
  shareToken = null,
  readOnly = false,
  isOwner = false,
}: ShoppingListViewProps) {
  const [preferGrams, setPreferGrams] = useState(initialPreferGrams);
  const [optimisticItems, dispatchOptimistic] = useOptimistic(
    items,
    shoppingListReducer,
  );

  const handleToggleUnits = () => {
    setPreferGrams((prev) => {
      const next = !prev;
      setPreferGramsCookie(next);
      return next;
    });
  };

  const combined = groupCombined(optimisticItems, preferGrams);
  const byRecipe = groupByRecipe(optimisticItems);

  return (
    <div>
      <div className={styles.header}>
        <h1>Shopping List</h1>
        {!readOnly && (
          <div className={styles.actions}>
            <AddCustomListButton ingredientOptions={ingredientOptions} />
            <ShareListButton initialToken={shareToken} />
            <ClearListButton
              onClear={() => dispatchOptimistic({ type: 'clear' })}
            />
          </div>
        )}
      </div>
      {readOnly && (
        <p className={styles.readOnlyNote}>
          {isOwner ? (
            <>
              This is the read-only view people with your link see.{' '}
              <Link href="/shopping-list" className={styles.ownerLink}>
                Back to Your List
              </Link>
            </>
          ) : (
            <>
              This list was shared with you. It&apos;s read-only, and refreshing
              the page shows the latest.
            </>
          )}
        </p>
      )}
      <Tabs
        label="Shopping list view"
        tabs={[
          {
            id: 'combined',
            label: 'Combined',
            content: (
              <CombinedShoppingList
                items={combined}
                onOptimisticUpdate={dispatchOptimistic}
                preferGrams={preferGrams}
                onToggleUnits={handleToggleUnits}
                readOnly={readOnly}
              />
            ),
          },
          {
            id: 'byRecipe',
            label: 'By Recipe',
            content: (
              <RecipeGroupedShoppingList
                groups={byRecipe}
                combinedItems={combined}
                onOptimisticUpdate={dispatchOptimistic}
                readOnly={readOnly}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
