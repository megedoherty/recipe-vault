import { act, fireEvent, render, screen } from '@testing-library/react';

import { addToShoppingList } from '@/lib/actions/shoppingList';
import { RecipeIngredientDisplay } from '@/types';

import AddToShoppingListButton from './AddToShoppingListButton';

jest.mock('@/lib/actions/shoppingList', () => ({
  addToShoppingList: jest.fn(),
}));

const ingredients: RecipeIngredientDisplay[] = [
  {
    id: '1',
    name: 'milk',
    quantity: '1 cup',
    normalizedIngredientId: 10,
    normalizedIngredientName: 'milk',
    category: 'Dairy',
  },
  {
    id: '2',
    name: 'eggs',
    quantity: '2',
    normalizedIngredientId: 20,
    normalizedIngredientName: 'egg',
    category: 'Eggs',
  },
];

const defaultProps = {
  ingredients,
  recipeId: 'recipe-1',
  recipeName: 'Test Recipe',
};

describe('AddToShoppingListButton', () => {
  beforeEach(() => {});

  const openDialog = async () => {
    render(<AddToShoppingListButton {...defaultProps} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Shopping list' }));
    });
  };

  it('should render the trigger button', () => {
    render(<AddToShoppingListButton {...defaultProps} />);
    expect(
      screen.getByRole('button', { name: 'Shopping list' }),
    ).toBeInTheDocument();
  });

  it('should open the dialog with all ingredients pre-checked', async () => {
    await openDialog();

    expect(screen.getByText('Shopping List')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '1 cup milk' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: '2 eggs' })).toBeChecked();
  });

  it('should keep an unchecked ingredient visible so it can be re-checked', async () => {
    await openDialog();

    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: '2 eggs' }));
    });

    expect(screen.getByRole('checkbox', { name: '2 eggs' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: '1 cup milk' })).toBeChecked();

    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: '2 eggs' }));
    });

    expect(screen.getByRole('checkbox', { name: '2 eggs' })).toBeChecked();
  });

  it('should call addToShoppingList with only the selected ingredients on confirm', async () => {
    const mockAddToShoppingList = addToShoppingList as jest.MockedFunction<
      typeof addToShoppingList
    >;
    mockAddToShoppingList.mockResolvedValue({ success: true });

    await openDialog();

    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: '2 eggs' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add to List' }));
    });

    expect(mockAddToShoppingList).toHaveBeenCalledWith(
      [ingredients[0]],
      defaultProps.recipeId,
      defaultProps.recipeName,
    );
  });

  it('should warn and offer "Add Again" when the recipe is already on the list', async () => {
    render(<AddToShoppingListButton {...defaultProps} isOnShoppingList />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Shopping list' }));
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'already on your shopping list',
    );
    expect(screen.getByRole('button', { name: 'Add Again' })).toBeEnabled();
  });

  it('should not warn when the recipe is not on the list', async () => {
    await openDialog();

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add to List' }),
    ).toBeInTheDocument();
  });

  it('should warn on a second add in the same visit', async () => {
    (addToShoppingList as jest.Mock).mockResolvedValue({ success: true });
    await openDialog();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add to List' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Shopping list' }));
    });

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add Again' }),
    ).toBeInTheDocument();
  });

  it('should close the dialog when addToShoppingList succeeds', async () => {
    const mockAddToShoppingList = addToShoppingList as jest.MockedFunction<
      typeof addToShoppingList
    >;
    mockAddToShoppingList.mockResolvedValue({ success: true });

    await openDialog();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add to List' }));
    });

    expect(HTMLDialogElement.prototype.close).toHaveBeenCalled();
  });

  it('should show an error and keep the dialog open when addToShoppingList fails', async () => {
    const mockAddToShoppingList = addToShoppingList as jest.MockedFunction<
      typeof addToShoppingList
    >;
    mockAddToShoppingList.mockResolvedValue({
      success: false,
      error: 'Something went wrong',
    });

    await openDialog();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add to List' }));
    });

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText('Shopping List')).toBeInTheDocument();
  });

  it('should disable the confirm button when no ingredients are selected', async () => {
    await openDialog();

    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: '1 cup milk' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: '2 eggs' }));
    });

    expect(screen.getByRole('button', { name: 'Add to List' })).toBeDisabled();
  });

  it('should combine mixed cup/gram quantities for the same ingredient via density conversion', async () => {
    const mixedUnitIngredients: RecipeIngredientDisplay[] = [
      {
        id: '1',
        name: 'flour',
        quantity: '1 cup',
        normalizedIngredientId: 1, // All-purpose flour, 120 g/cup
        normalizedIngredientName: 'all-purpose flour',
        category: 'Flours & Starches',
      },
      {
        id: '2',
        name: 'flour',
        quantity: '60 g',
        normalizedIngredientId: 1,
        normalizedIngredientName: 'all-purpose flour',
        category: 'Flours & Starches',
      },
    ];

    render(
      <AddToShoppingListButton
        {...defaultProps}
        ingredients={mixedUnitIngredients}
      />,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Shopping list' }));
    });

    expect(screen.getByText('180 g all-purpose flour')).toBeInTheDocument();
  });

  describe('swapping an ingredient', () => {
    const options = [
      { id: '10', name: 'milk', category: 'Dairy' },
      { id: '901', name: 'oat milk', category: 'Dairy' },
      { id: '20', name: 'egg', category: 'Eggs' },
    ];

    const swapMilkForOatMilk = async () => {
      render(
        <AddToShoppingListButton
          {...defaultProps}
          ingredientOptions={options}
        />,
      );
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Shopping list' }));
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Swap milk' }));
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'oat milk' }));
      });
    };

    it('should show the replacement and keep the quantity unchanged', async () => {
      await swapMilkForOatMilk();

      expect(screen.getByText('1 cup oat milk')).toBeInTheDocument();
      expect(screen.getByText('instead of milk')).toBeInTheDocument();
    });

    it('should filter options as you type', async () => {
      render(
        <AddToShoppingListButton
          {...defaultProps}
          ingredientOptions={options}
        />,
      );
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Shopping list' }));
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Swap milk' }));
      });

      expect(screen.getByText('Replace milk')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'egg' })).toBeInTheDocument();

      await act(async () => {
        fireEvent.change(screen.getByRole('textbox'), {
          target: { value: 'OAT' },
        });
      });

      expect(
        screen.getByRole('button', { name: 'oat milk' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'egg' }),
      ).not.toBeInTheDocument();
    });

    it('should return to the list with Back and without swapping', async () => {
      render(
        <AddToShoppingListButton
          {...defaultProps}
          ingredientOptions={options}
        />,
      );
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Shopping list' }));
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Swap milk' }));
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      });

      expect(screen.getByText('Shopping List')).toBeInTheDocument();
      expect(screen.queryByText(/instead of/)).not.toBeInTheDocument();
    });

    it('should revert the swap with "Use original ingredient"', async () => {
      await swapMilkForOatMilk();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Swap oat milk' }));
      });
      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Use original ingredient' }),
        );
      });

      expect(screen.queryByText('instead of milk')).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Swap milk' }),
      ).toBeInTheDocument();
    });

    it('should add the swapped ingredient to the shopping list', async () => {
      const mockAddToShoppingList = addToShoppingList as jest.MockedFunction<
        typeof addToShoppingList
      >;
      mockAddToShoppingList.mockResolvedValue({ success: true });

      await swapMilkForOatMilk();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Add to List' }));
      });

      expect(mockAddToShoppingList).toHaveBeenCalledWith(
        [
          {
            ...ingredients[0],
            name: 'oat milk (instead of milk)',
            normalizedIngredientId: 901,
            normalizedIngredientName: 'oat milk',
            category: 'Dairy',
          },
          ingredients[1],
        ],
        defaultProps.recipeId,
        defaultProps.recipeName,
      );
    });
  });

  it('should scale quantities and add the scaled amounts to the list', async () => {
    const mockAddToShoppingList = addToShoppingList as jest.MockedFunction<
      typeof addToShoppingList
    >;
    mockAddToShoppingList.mockResolvedValue({ success: true });

    await openDialog();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '2x' }));
    });

    expect(screen.getByRole('checkbox', { name: '2 cups milk' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: '4 eggs' })).toBeChecked();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Add to List' }));
    });

    expect(mockAddToShoppingList).toHaveBeenCalledWith(
      [
        { ...ingredients[0], quantity: '2 cups' },
        { ...ingredients[1], quantity: '4' },
      ],
      defaultProps.recipeId,
      defaultProps.recipeName,
    );
  });
});
