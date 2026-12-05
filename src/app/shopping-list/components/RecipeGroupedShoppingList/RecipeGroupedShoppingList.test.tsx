import { fireEvent, render, screen } from '@testing-library/react';

import { removeFromShoppingList } from '@/lib/actions/shoppingList';
import { CombinedShoppingListItem, ShoppingListByRecipe } from '@/types';

import RecipeGroupedShoppingList from './RecipeGroupedShoppingList';

jest.mock('@/lib/actions/shoppingList', () => ({
  removeFromShoppingList: jest.fn(),
}));

const groups: ShoppingListByRecipe[] = [
  {
    recipeId: 'r1',
    addCount: 1,
    recipeName: 'Recipe A',
    items: [
      {
        id: 'a',
        recipeId: 'r1',
        recipeName: 'Recipe A',
        name: 'milk',
        quantity: '1 cup',
        normalizedIngredientId: 10,
        normalizedIngredientName: null,
        category: 'Dairy',
        purchased: false,
        note: null,
        createdAt: null,
      },
    ],
  },
  {
    recipeId: null,
    addCount: 1,
    recipeName: 'Manually Added',
    items: [
      {
        id: 'b',
        recipeId: null,
        recipeName: null,
        name: 'salt',
        quantity: null,
        normalizedIngredientId: null,
        normalizedIngredientName: null,
        category: 'Other',
        purchased: false,
        note: null,
        createdAt: null,
      },
    ],
  },
];

const combinedItems: CombinedShoppingListItem[] = [
  {
    groupKey: '10',
    name: 'milk',
    category: 'Dairy',
    quantity: 1,
    unit: 'cup',
    purchased: true,
    note: null,
    sourceItemIds: ['a'],
    lines: ['1 cup milk (Recipe A)'],
  },
];

describe('RecipeGroupedShoppingList', () => {
  it('should render a message when there are no groups', () => {
    render(
      <RecipeGroupedShoppingList
        groups={[]}
        combinedItems={[]}
        onOptimisticUpdate={jest.fn()}
      />,
    );
    expect(
      screen.getByText('Your shopping list is empty.'),
    ).toBeInTheDocument();
  });

  it('should show an "Added 2×" badge only for recipes added more than once', () => {
    render(
      <RecipeGroupedShoppingList
        groups={[{ ...groups[0], addCount: 2 }, groups[1]]}
        combinedItems={combinedItems}
        onOptimisticUpdate={jest.fn()}
      />,
    );
    expect(screen.getByText(/Added 2×/)).toBeInTheDocument();
    expect(screen.getAllByText(/Added \d+×/)).toHaveLength(1);
  });

  it('should render one section per recipe including "Manually Added"', () => {
    render(
      <RecipeGroupedShoppingList
        groups={groups}
        combinedItems={combinedItems}
        onOptimisticUpdate={jest.fn()}
      />,
    );
    expect(screen.getByText('Recipe A')).toBeInTheDocument();
    expect(screen.getByText('Manually Added')).toBeInTheDocument();
    expect(screen.getByText('1 cup milk')).toBeInTheDocument();
    expect(screen.getByText('salt')).toBeInTheDocument();
  });

  it('should not render any checkboxes (read-only view)', () => {
    render(
      <RecipeGroupedShoppingList
        groups={groups}
        combinedItems={combinedItems}
        onOptimisticUpdate={jest.fn()}
      />,
    );
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('should mark items as purchased when their combined group is purchased', () => {
    render(
      <RecipeGroupedShoppingList
        groups={groups}
        combinedItems={combinedItems}
        onOptimisticUpdate={jest.fn()}
      />,
    );
    expect(screen.getByText('1 cup milk')).toHaveClass('purchased');
    expect(screen.getByText('salt')).not.toHaveClass('purchased');
  });

  it('should render a remove button per group', () => {
    render(
      <RecipeGroupedShoppingList
        groups={groups}
        combinedItems={combinedItems}
        onOptimisticUpdate={jest.fn()}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Remove Recipe A' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove Manually Added' }),
    ).toBeInTheDocument();
  });

  it('should dispatch an optimistic update and call removeFromShoppingList with all item ids for that recipe', async () => {
    const mockRemove = removeFromShoppingList as jest.MockedFunction<
      typeof removeFromShoppingList
    >;
    mockRemove.mockResolvedValue({ success: true });
    const onOptimisticUpdate = jest.fn();

    render(
      <RecipeGroupedShoppingList
        groups={groups}
        combinedItems={combinedItems}
        onOptimisticUpdate={onOptimisticUpdate}
      />,
    );

    const recipeASection = screen.getByText('Recipe A').closest('li');
    const removeButton = recipeASection?.querySelector('button');
    if (!removeButton) throw new Error('Remove recipe button not found');

    await fireEvent.click(removeButton);

    expect(onOptimisticUpdate).toHaveBeenCalledWith({
      type: 'remove',
      itemIds: ['a'],
    });
    expect(mockRemove).toHaveBeenCalledWith(['a']);
  });

  it('links recipe group headings to the recipe, but not custom or manual groups', () => {
    const customGroup: ShoppingListByRecipe = {
      recipeId: null,
      addCount: 1,
      recipeName: 'Party',
      items: [
        {
          id: 'z',
          recipeId: null,
          recipeName: 'Party',
          name: 'salt',
          quantity: null,
          normalizedIngredientId: null,
          normalizedIngredientName: null,
          category: 'Other',
          purchased: false,
          note: null,
          createdAt: null,
        },
      ],
    };
    render(
      <RecipeGroupedShoppingList
        groups={[...groups, customGroup]}
        combinedItems={[]}
        onOptimisticUpdate={jest.fn()}
      />,
    );

    expect(screen.getByRole('link', { name: 'Recipe A' })).toHaveAttribute(
      'href',
      '/recipes/r1',
    );
    expect(screen.getByText('Party')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Party' }),
    ).not.toBeInTheDocument();
  });

  it('hides the remove buttons when read only', () => {
    render(
      <RecipeGroupedShoppingList
        groups={groups}
        combinedItems={combinedItems}
        onOptimisticUpdate={jest.fn()}
        readOnly
      />,
    );

    expect(screen.getByText('Recipe A')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Remove/ }),
    ).not.toBeInTheDocument();
  });
});
