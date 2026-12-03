'use client';

import { Trash2 } from 'lucide-react';
import Link from 'next/link';
import { startTransition } from 'react';

import Button from '@/components/atoms/Button/Button';
import { removeFromShoppingList } from '@/lib/actions/shoppingList';
import { CombinedShoppingListItem, ShoppingListByRecipe } from '@/types';

import { OptimisticShoppingListAction } from '../ShoppingListView/ShoppingListView';
import styles from './RecipeGroupedShoppingList.module.css';

interface RecipeGroupedShoppingListProps {
  groups: ShoppingListByRecipe[];
  combinedItems: CombinedShoppingListItem[];
  onOptimisticUpdate: (action: OptimisticShoppingListAction) => void;
  // Viewing someone else's shared list: no removing
  readOnly?: boolean;
}

export default function RecipeGroupedShoppingList({
  groups,
  combinedItems,
  onOptimisticUpdate,
  readOnly = false,
}: RecipeGroupedShoppingListProps) {
  const purchasedBySourceItemId = new Set(
    combinedItems
      .filter((item) => item.purchased)
      .flatMap((item) => item.sourceItemIds),
  );

  const handleRemoveRecipe = (group: ShoppingListByRecipe) => {
    if (readOnly) return;
    const itemIds = group.items.map((item) => item.id);
    startTransition(async () => {
      onOptimisticUpdate({ type: 'remove', itemIds });
      await removeFromShoppingList(itemIds);
    });
  };

  if (groups.length === 0) {
    return (
      <p>
        {readOnly
          ? 'This shopping list is empty.'
          : 'Your shopping list is empty.'}
      </p>
    );
  }

  return (
    <ul className={styles.groupsList}>
      {groups.map((group) => (
        <li
          key={group.recipeId ?? `custom:${group.recipeName}`}
          className={styles.recipeContainer}
        >
          <div className={styles.groupHeader}>
            <h2 className={styles.groupTitle}>
              {group.recipeId ? (
                <Link
                  href={`/recipes/${group.recipeId}`}
                  className={styles.recipeLink}
                >
                  {group.recipeName}
                </Link>
              ) : (
                group.recipeName
              )}
              {group.addCount > 1 && (
                <span className={styles.addedBadge}>
                  Added {group.addCount}×
                  <span className={styles.visuallyHidden}>
                    {` (this recipe was added to your list ${group.addCount} times)`}
                  </span>
                </span>
              )}
            </h2>
            {!readOnly && (
              <Button
                aria-label={`Remove ${group.recipeName}`}
                variant="secondary"
                iconOnly
                onClick={() => handleRemoveRecipe(group)}
              >
                <Trash2 />
              </Button>
            )}
          </div>
          <ul className={styles.itemList}>
            {group.items.map((item) => (
              <li
                key={item.id}
                className={
                  purchasedBySourceItemId.has(item.id)
                    ? styles.purchased
                    : undefined
                }
              >
                {item.quantity ? `${item.quantity} ${item.name}` : item.name}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
