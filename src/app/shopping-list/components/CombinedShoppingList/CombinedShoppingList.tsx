'use client';

import { NotebookPen, Trash2 } from 'lucide-react';
import { ChangeEvent, startTransition, useState } from 'react';

import Button from '@/components/atoms/Button/Button';
import Checkbox from '@/components/atoms/Checkbox/Checkbox';
import Switch from '@/components/atoms/Switch/Switch';
import { useToast } from '@/components/molecules/Toast/ToastProvider';
import {
  removeFromShoppingList,
  setPurchased,
  setShoppingListNote,
} from '@/lib/actions/shoppingList';
import { sortByIngredientCategory } from '@/lib/utils/sort';
import { CombinedShoppingListItem } from '@/types';

import ShoppingListNote from '../ShoppingListNote/ShoppingListNote';
import { OptimisticShoppingListAction } from '../ShoppingListView/ShoppingListView';
import styles from './CombinedShoppingList.module.css';

interface CombinedShoppingListProps {
  items: CombinedShoppingListItem[];
  onOptimisticUpdate: (action: OptimisticShoppingListAction) => void;
  preferGrams: boolean;
  onToggleUnits: () => void;
  showDetails: boolean;
  onToggleDetails: () => void;
  hidePurchased: boolean;
  onToggleHidePurchased: () => void;
  // Viewing someone else's shared list: no checking off or removing
  readOnly?: boolean;
}

export default function CombinedShoppingList({
  items,
  onOptimisticUpdate,
  preferGrams,
  onToggleUnits,
  showDetails,
  onToggleDetails,
  hidePurchased,
  onToggleHidePurchased,
  readOnly = false,
}: CombinedShoppingListProps) {
  // groupKey of the line whose note is being edited (one at a time)
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const { showToast } = useToast();

  const visibleItems = hidePurchased
    ? items.filter((item) => !item.purchased)
    : items;

  const itemsByCategory = Object.groupBy(
    sortByIngredientCategory(visibleItems),
    (item) => item.category,
  );

  const handleTogglePurchased = (
    item: CombinedShoppingListItem,
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    if (readOnly) return;

    const checked = e.target.checked;
    startTransition(async () => {
      onOptimisticUpdate({
        type: 'setPurchased',
        itemIds: item.sourceItemIds,
        purchased: checked,
      });
      await setPurchased(item.sourceItemIds, checked);
    });
  };

  const handleSaveNote = (
    item: CombinedShoppingListItem,
    note: string | null,
  ) => {
    if (readOnly) return;

    startTransition(async () => {
      onOptimisticUpdate({
        type: 'setNote',
        itemIds: item.sourceItemIds,
        note,
      });
      try {
        const result = await setShoppingListNote(item.sourceItemIds, note);
        if (!result.success) {
          showToast("Couldn't save note. Please try again!");
        }
      } catch (error) {
        console.error(error);
        showToast("Couldn't save note. Please try again!");
      }
    });
  };

  const handleRemove = (item: CombinedShoppingListItem) => {
    if (readOnly) return;

    startTransition(async () => {
      onOptimisticUpdate({ type: 'remove', itemIds: item.sourceItemIds });
      await removeFromShoppingList(item.sourceItemIds);
    });
  };

  if (items.length === 0) {
    return (
      <p>
        {readOnly
          ? 'This shopping list is empty.'
          : 'Your shopping list is empty.'}
      </p>
    );
  }

  return (
    <div>
      <div className={styles.toggleRow}>
        <Switch label="Grams" checked={preferGrams} onChange={onToggleUnits} />
        <Switch
          label="Details"
          checked={showDetails}
          onChange={onToggleDetails}
        />
        <Switch
          label="Hide checked"
          checked={hidePurchased}
          onChange={onToggleHidePurchased}
        />
      </div>
      {visibleItems.length === 0 && (
        <p>
          {readOnly
            ? 'Everything on this list is checked off.'
            : 'Everything on your list is checked off.'}
        </p>
      )}
      <ul className={styles.categoriesList}>
        {Object.entries(itemsByCategory).map(([category, items]) => (
          <li key={category}>
            <h2>{category}</h2>
            <ul className={styles.itemList}>
              {items?.map((item) => (
                <li
                  key={item.groupKey}
                  className={`${styles.item} ${showDetails ? '' : styles.compact}`}
                >
                  <div className={styles.main}>
                    <Checkbox
                      label={
                        item.quantity
                          ? `${item.quantity} ${item.unit} ${item.name}`
                          : item.name
                      }
                      checked={item.purchased}
                      alignItems="start"
                      disabled={readOnly}
                      onChange={(e) => handleTogglePurchased(item, e)}
                    />
                    <ShoppingListNote
                      itemName={item.name}
                      note={item.note}
                      isEditing={editingNoteKey === item.groupKey}
                      readOnly={readOnly}
                      onEdit={() => setEditingNoteKey(item.groupKey)}
                      onSave={(note) => handleSaveNote(item, note)}
                      onClose={() => setEditingNoteKey(null)}
                    />
                  </div>
                  {showDetails && (
                    <ul className={styles.lines}>
                      {item.lines.map((line, index) => (
                        <li key={`${line}-${index}`} className={styles.line}>
                          {line}
                        </li>
                      ))}
                    </ul>
                  )}
                  {!readOnly && (
                    <div className={styles.actions}>
                      <Button
                        aria-label={`${item.note ? 'Edit' : 'Add'} Note for ${item.name}`}
                        variant="secondary"
                        iconOnly
                        onClick={() => setEditingNoteKey(item.groupKey)}
                      >
                        <NotebookPen />
                      </Button>
                      <Button
                        aria-label={`Remove ${item.name}`}
                        variant="secondary"
                        iconOnly
                        onClick={() => handleRemove(item)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
