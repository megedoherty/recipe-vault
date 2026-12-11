'use client';

import { useSearchParams } from 'next/navigation';
import { ReactNode, useOptimistic, useState } from 'react';

import Link from '@/components/atoms/Link/Link';
import Tabs from '@/components/atoms/Tabs/Tabs';
import {
  setHidePurchasedCookie,
  setPreferGramsCookie,
  setShowDetailsCookie,
} from '@/lib/utils/preferences';
import { groupByRecipe, groupCombined } from '@/lib/utils/shoppingList';
import {
  FollowedShoppingList,
  IngredientForRecipeEdit,
  ShoppingListItem,
} from '@/types';

import AddCustomListButton from '../AddCustomListButton/AddCustomListButton';
import ClearListButton from '../ClearListButton/ClearListButton';
import CombinedShoppingList from '../CombinedShoppingList/CombinedShoppingList';
import RecipeGroupedShoppingList from '../RecipeGroupedShoppingList/RecipeGroupedShoppingList';
import SharedWithMeButton from '../SharedWithMeButton/SharedWithMeButton';
import ShareListButton from '../ShareListButton/ShareListButton';
import styles from './ShoppingListView.module.css';

interface ShoppingListViewProps {
  items: ShoppingListItem[];
  initialPreferGrams: boolean;
  initialShowDetails?: boolean;
  initialHidePurchased?: boolean;
  // Master ingredients for matching lines in a custom list
  ingredientOptions?: IngredientForRecipeEdit[];
  // The owner's current share token (null if not sharing)
  shareToken?: string | null;
  // Lists other people shared that the owner saved
  followedLists?: FollowedShoppingList[];
  // Viewing someone else's shared list: no editing or sharing controls
  readOnly?: boolean;
  // With readOnly: the viewer owns this list (they opened their own share link)
  isOwner?: boolean;
  // With readOnly: control for saving this list to "Shared With Me"
  saveControl?: ReactNode;
}

const VIEW_PARAM = 'view';
const [COMBINED_TAB, BY_RECIPE_TAB] = ['combined', 'byRecipe'] as const;
const TAB_IDS: readonly string[] = [COMBINED_TAB, BY_RECIPE_TAB];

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
  initialShowDetails = true,
  initialHidePurchased = false,
  ingredientOptions = [],
  shareToken = null,
  followedLists = [],
  readOnly = false,
  isOwner = false,
  saveControl,
}: ShoppingListViewProps) {
  const [preferGrams, setPreferGrams] = useState(initialPreferGrams);
  const [showDetails, setShowDetails] = useState(initialShowDetails);
  const [hidePurchased, setHidePurchased] = useState(initialHidePurchased);
  const searchParams = useSearchParams();
  const viewParam = searchParams.get(VIEW_PARAM) ?? '';
  const tabFromUrl = TAB_IDS.includes(viewParam) ? viewParam : COMBINED_TAB;
  const [selectedTabId, setSelectedTabId] = useState<string>(tabFromUrl);
  // Follow later URL changes (nav links, back/forward) while staying mounted
  const [prevTabFromUrl, setPrevTabFromUrl] = useState(tabFromUrl);
  if (tabFromUrl !== prevTabFromUrl) {
    setPrevTabFromUrl(tabFromUrl);
    setSelectedTabId(tabFromUrl);
  }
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

  const handleToggleDetails = () => {
    setShowDetails((prev) => {
      const next = !prev;
      setShowDetailsCookie(next);
      return next;
    });
  };

  const handleToggleHidePurchased = () => {
    setHidePurchased((prev) => {
      const next = !prev;
      setHidePurchasedCookie(next);
      return next;
    });
  };

  // Keep the tab in the URL so back/forward return to it. Replace rather than
  // push so switching tabs doesn't add history entries.
  const handleTabChange = (tabId: string) => {
    setSelectedTabId(tabId);
    const params = new URLSearchParams(window.location.search);
    if (tabId === COMBINED_TAB) {
      params.delete(VIEW_PARAM);
    } else {
      params.set(VIEW_PARAM, tabId);
    }
    const query = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}`,
    );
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
            <ClearListButton
              onClear={() => dispatchOptimistic({ type: 'clear' })}
            />
          </div>
        )}
      </div>
      {!readOnly && (
        <div className={styles.shareActions}>
          <ShareListButton initialToken={shareToken} />
          <SharedWithMeButton lists={followedLists} />
        </div>
      )}
      {readOnly && (
        <p className={styles.readOnlyNote}>
          {isOwner ? (
            <>
              This is the read-only view people with your link see.{' '}
              <Link href="/shopping-list">Back to Your List</Link>
            </>
          ) : (
            <>
              This list was shared with you. It&apos;s read-only, and refreshing
              the page shows the latest.
            </>
          )}
        </p>
      )}
      {readOnly && !isOwner && saveControl && (
        <div className={styles.readOnlyNote}>{saveControl}</div>
      )}
      <Tabs
        label="Shopping list view"
        selectedTabId={selectedTabId}
        onTabChange={handleTabChange}
        tabs={[
          {
            id: COMBINED_TAB,
            label: 'Combined',
            content: (
              <CombinedShoppingList
                items={combined}
                onOptimisticUpdate={dispatchOptimistic}
                preferGrams={preferGrams}
                onToggleUnits={handleToggleUnits}
                showDetails={showDetails}
                onToggleDetails={handleToggleDetails}
                hidePurchased={hidePurchased}
                onToggleHidePurchased={handleToggleHidePurchased}
                readOnly={readOnly}
              />
            ),
          },
          {
            id: BY_RECIPE_TAB,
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
