'use client';

import { List } from 'lucide-react';
import { useId, useRef, useState, useTransition } from 'react';

import Alert from '@/components/atoms/Alert/Alert';
import Button from '@/components/atoms/Button/Button';
import Dialog, { DialogRef } from '@/components/molecules/Dialog/Dialog';
import { addToShoppingList } from '@/lib/actions/shoppingList';
import { scaleQuantity } from '@/lib/utils/scale';
import {
  applySwaps,
  CombinedIngredients,
  combineIngredients,
  IngredientSwaps,
  updateSwaps,
} from '@/lib/utils/shoppingListSwaps';
import { IngredientForRecipeEdit, RecipeIngredientDisplay } from '@/types';

import { useServings } from '../ServingsContext/ServingsContext';
import styles from './AddToShoppingListButton.module.css';
import IngredientSwapPicker from './components/IngredientSwapPicker/IngredientSwapPicker';
import ShoppingListIngredients from './components/ShoppingListIngredients/ShoppingListIngredients';

const SCALE_PRESETS = [0.5, 1, 2, 3];

interface AddToShoppingListButtonProps {
  ingredients: RecipeIngredientDisplay[];
  recipeId: string;
  recipeName: string;
  // Ingredients a line can be swapped for (e.g. all-purpose flour -> GF flour)
  ingredientOptions?: IngredientForRecipeEdit[];
  // Whether the recipe already has items on the user's shopping list
  isOnShoppingList?: boolean;
}

export default function AddToShoppingListButton({
  ingredients,
  recipeId,
  recipeName,
  ingredientOptions = [],
  isOnShoppingList = false,
}: AddToShoppingListButtonProps) {
  const dialogRef = useRef<DialogRef>(null);
  const scaleLabelId = useId();
  const [isPending, startTransition] = useTransition();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(ingredients.map((ingredient) => ingredient.id)),
  );
  const [error, setError] = useState<string | null>(null);
  // Flips on after a successful add so a second add in the same visit warns too
  const [addedThisVisit, setAddedThisVisit] = useState(false);
  // The server value is fresher once it changes (e.g. the list was cleared)
  const [prevIsOnShoppingList, setPrevIsOnShoppingList] =
    useState(isOnShoppingList);
  if (prevIsOnShoppingList !== isOnShoppingList) {
    setPrevIsOnShoppingList(isOnShoppingList);
    setAddedThisVisit(false);
  }
  const alreadyOnList = isOnShoppingList || addedThisVisit;
  // Starts at the recipe's current scale until the user picks one here
  const { factor: pageFactor } = useServings();
  const [scaleOverride, setScaleOverride] = useState<number | null>(null);
  const scale = scaleOverride ?? pageFactor;
  // Swapped ingredient per recipe ingredient line id
  const [swaps, setSwaps] = useState<IngredientSwaps>({});
  // The combined row being swapped; when set, the dialog shows the swap picker
  const [swapTarget, setSwapTarget] = useState<CombinedIngredients | null>(
    null,
  );

  const scaledIngredients = ingredients.map((ingredient) => ({
    ...ingredient,
    quantity: scaleQuantity(ingredient.quantity, scale),
  }));

  const originalsById = new Map(
    scaledIngredients.map((ingredient) => [ingredient.id, ingredient]),
  );

  // Apply swaps before combining so a swapped line merges with any line that
  // already uses the replacement ingredient.
  const swappedIngredients = applySwaps(scaledIngredients, swaps);
  const selectedIngredients = swappedIngredients.filter((ingredient) =>
    selectedIds.has(ingredient.id),
  );

  // Rows come from every line so unchecked lines stay visible (and can be
  // re-checked); each row's quantity only counts the lines still checked.
  const selectedRowsById = new Map(
    combineIngredients(selectedIngredients).map((row) => [
      row.ingredientId,
      row,
    ]),
  );
  const combinedIngredients = combineIngredients(swappedIngredients).map(
    (row) => {
      const selectedRow = selectedRowsById.get(row.ingredientId);
      return selectedRow
        ? { ...row, quantity: selectedRow.quantity, unit: selectedRow.unit }
        : row;
    },
  );

  const toggleIngredient = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const closeSwapView = () => setSwapTarget(null);

  const chooseSwap = (optionId: string) => {
    if (swapTarget) {
      const option = ingredientOptions.find((o) => o.id === optionId);
      setSwaps((prev) =>
        updateSwaps(
          prev,
          swapTarget.sourceIngredients.map((source) => source.id),
          option,
          originalsById,
        ),
      );
    }
    closeSwapView();
  };

  const handleConfirm = () => {
    setError(null);
    startTransition(async () => {
      const result = await addToShoppingList(
        selectedIngredients,
        recipeId,
        recipeName,
      );

      if (result.success) {
        setAddedThisVisit(true);
        dialogRef.current?.close();
      } else {
        setError(result.error ?? 'Failed to add to shopping list');
      }
    });
  };

  return (
    <>
      <Button
        aria-label="Shopping list"
        iconOnly
        onClick={() => {
          setScaleOverride(null);
          dialogRef.current?.showModal();
        }}
      >
        <List />
      </Button>
      <Dialog
        ref={dialogRef}
        className={styles.dialog}
        title={swapTarget ? `Replace ${swapTarget.name}` : 'Shopping List'}
        onClose={() => {
          closeSwapView();
          dialogRef.current?.close();
        }}
        footer={
          swapTarget ? (
            <Button variant="secondary" onClick={closeSwapView}>
              Back
            </Button>
          ) : (
            <>
              <Button
                onClick={handleConfirm}
                disabled={isPending || selectedIds.size === 0}
              >
                {alreadyOnList ? 'Add Again' : 'Add to List'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => dialogRef.current?.close()}
              >
                Cancel
              </Button>
            </>
          )
        }
      >
        {swapTarget ? (
          <IngredientSwapPicker
            target={swapTarget}
            options={ingredientOptions}
            isSwapped={swapTarget.sourceIngredients.some(
              (source) => swaps[source.id],
            )}
            onChoose={chooseSwap}
          />
        ) : (
          <>
            {alreadyOnList && (
              <Alert variant="warning">
                This recipe is already on your shopping list. Need more? Use
                Scale below instead of adding it again.
              </Alert>
            )}
            <div
              role="group"
              aria-labelledby={scaleLabelId}
              className={styles.scaleButtons}
            >
              <span id={scaleLabelId} className={styles.scaleLabel}>
                Scale:
              </span>
              {SCALE_PRESETS.map((multiplier) => (
                <Button
                  key={multiplier}
                  size="small"
                  variant={scale === multiplier ? 'primary' : 'secondary'}
                  aria-pressed={scale === multiplier}
                  onClick={() => setScaleOverride(multiplier)}
                >
                  {multiplier === 0.5 ? '½' : multiplier}x
                </Button>
              ))}
            </div>
            <ShoppingListIngredients
              combinedIngredients={combinedIngredients}
              originalsById={originalsById}
              swaps={swaps}
              selectedIds={selectedIds}
              error={error}
              onToggle={toggleIngredient}
              onSwap={setSwapTarget}
            />
          </>
        )}
      </Dialog>
    </>
  );
}
