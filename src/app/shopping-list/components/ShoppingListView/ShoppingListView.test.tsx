import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { setPurchased, setShoppingListNote } from '@/lib/actions/shoppingList';
import { ShoppingListItem } from '@/types';

import ShoppingListView from './ShoppingListView';

jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

jest.mock('@/lib/actions/shoppingList', () => ({
  clearShoppingList: jest.fn(),
  removeFromShoppingList: jest.fn(),
  setPurchased: jest.fn(),
  setShoppingListNote: jest.fn(),
}));

jest.mock('@/components/molecules/Toast/ToastProvider', () => ({
  useToast: () => ({ showToast: jest.fn(), dismissToast: jest.fn() }),
}));

jest.mock('@/lib/actions/shoppingListShare', () => ({
  createShoppingListShare: jest.fn(),
  regenerateShoppingListShare: jest.fn(),
  revokeShoppingListShare: jest.fn(),
}));

const items: ShoppingListItem[] = [
  {
    id: 'a',
    recipeId: 'r1',
    recipeName: 'Recipe A',
    name: 'milk',
    quantity: '1 cup',
    normalizedIngredientId: 999,
    normalizedIngredientName: null,
    category: 'Dairy',
    purchased: false,
    note: null,
    createdAt: null,
  },
  {
    id: 'b',
    recipeId: 'r2',
    recipeName: 'Recipe B',
    name: 'milk',
    quantity: '1 cup',
    normalizedIngredientId: 999,
    normalizedIngredientName: null,
    category: 'Dairy',
    purchased: false,
    note: null,
    createdAt: null,
  },
];

const defaultProps = {
  items,
  initialPreferGrams: true,
};

describe('ShoppingListView', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
    ['show-details', 'hide-purchased', 'prefer-grams'].forEach((name) => {
      document.cookie = `${name}=; path=/; max-age=0`;
    });
  });

  it('should render the Clear List button', () => {
    render(<ShoppingListView {...defaultProps} />);
    expect(
      screen.getByRole('button', { name: 'Clear List' }),
    ).toBeInTheDocument();
  });

  it('should default to the Combined tab', () => {
    render(<ShoppingListView {...defaultProps} />);

    expect(screen.getByRole('tab', { name: 'Combined' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    // Combined view merges both recipes' milk into one 2 cups checkbox
    expect(
      screen.getByRole('checkbox', { name: '2 cups milk' }),
    ).toBeInTheDocument();
  });

  it('should switch to the By Recipe tab and show per-recipe sections', () => {
    render(<ShoppingListView {...defaultProps} />);

    fireEvent.click(screen.getByRole('tab', { name: 'By Recipe' }));

    expect(screen.getByRole('tab', { name: 'By Recipe' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('Recipe A')).toBeInTheDocument();
    expect(screen.getByText('Recipe B')).toBeInTheDocument();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('should update the checkbox immediately without waiting on the action to resolve', async () => {
    const mockSetPurchased = setPurchased as jest.MockedFunction<
      typeof setPurchased
    >;
    // Never resolves, simulating an in-flight request.
    mockSetPurchased.mockReturnValue(new Promise(() => {}));

    render(<ShoppingListView {...defaultProps} />);

    fireEvent.click(screen.getByRole('checkbox', { name: '2 cups milk' }));

    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', { name: '2 cups milk' }),
      ).toBeChecked();
    });
  });

  it('should show a saved note immediately without waiting on the action to resolve', async () => {
    const mockSetNote = setShoppingListNote as jest.MockedFunction<
      typeof setShoppingListNote
    >;
    // Never resolves, simulating an in-flight request.
    mockSetNote.mockReturnValue(new Promise(() => {}));

    render(<ShoppingListView {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'Add Note for milk' }));
    const input = screen.getByRole('textbox', { name: 'Note for milk' });
    fireEvent.change(input, { target: { value: 'Kewpie please' } });
    fireEvent.blur(input);

    // The note went to both underlying rows of the combined milk line
    await waitFor(() => {
      expect(screen.getByText('Kewpie please')).toBeInTheDocument();
    });
    expect(mockSetNote).toHaveBeenCalledWith(['a', 'b'], 'Kewpie please');
  });

  it('should show the note from the rows in a combined line', () => {
    render(
      <ShoppingListView
        {...defaultProps}
        items={[items[0], { ...items[1], note: 'have some at home' }]}
      />,
    );

    expect(screen.getByText('have some at home')).toBeInTheDocument();
  });

  it('should use initialPreferGrams to set the starting unit toggle state', () => {
    const { unmount } = render(
      <ShoppingListView {...defaultProps} initialPreferGrams={false} />,
    );
    expect(screen.getByRole('switch', { name: 'Grams' })).not.toBeChecked();
    unmount();

    render(<ShoppingListView {...defaultProps} initialPreferGrams={true} />);
    expect(screen.getByRole('switch', { name: 'Grams' })).toBeChecked();
  });

  it('should use initial props and save cookies for the Details and Hide checked toggles', () => {
    render(
      <ShoppingListView
        {...defaultProps}
        initialShowDetails={false}
        initialHidePurchased={true}
      />,
    );
    const details = screen.getByRole('switch', { name: 'Details' });
    const hideChecked = screen.getByRole('switch', { name: 'Hide checked' });
    expect(details).not.toBeChecked();
    expect(hideChecked).toBeChecked();

    fireEvent.click(details);
    fireEvent.click(hideChecked);
    expect(document.cookie).toContain('show-details=true');
    expect(document.cookie).toContain('hide-purchased=false');
  });

  it('should keep toggle state when switching tabs', () => {
    render(<ShoppingListView {...defaultProps} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Hide checked' }));
    fireEvent.click(screen.getByRole('tab', { name: 'By Recipe' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Combined' }));
    expect(screen.getByRole('switch', { name: 'Hide checked' })).toBeChecked();
  });

  it('should write the selected tab to the URL and open the tab from it', () => {
    window.history.replaceState(null, '', '/shopping-list');
    const { unmount } = render(<ShoppingListView {...defaultProps} />);
    fireEvent.click(screen.getByRole('tab', { name: 'By Recipe' }));
    expect(window.location.search).toBe('?view=byRecipe');
    unmount();

    render(<ShoppingListView {...defaultProps} />);
    expect(screen.getByRole('tab', { name: 'By Recipe' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Combined' }));
    expect(window.location.search).toBe('');
  });

  it('should follow URL changes while mounted', () => {
    window.history.replaceState(null, '', '/shopping-list?view=byRecipe');
    const { rerender } = render(<ShoppingListView {...defaultProps} />);
    expect(screen.getByRole('tab', { name: 'By Recipe' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    window.history.replaceState(null, '', '/shopping-list');
    rerender(<ShoppingListView {...defaultProps} />);
    expect(screen.getByRole('tab', { name: 'Combined' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('should render the Share button for the owner', () => {
    render(<ShoppingListView {...defaultProps} />);
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument();
  });

  describe('readOnly', () => {
    it('hides the editing and sharing controls', () => {
      render(<ShoppingListView {...defaultProps} readOnly />);

      expect(
        screen.queryByRole('button', { name: 'Share' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Clear List' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /custom/i }),
      ).not.toBeInTheDocument();
    });

    it('tells the owner it is the view others see and links back', () => {
      render(<ShoppingListView {...defaultProps} readOnly isOwner />);

      expect(
        screen.getByText(/view people with your link see/),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Back to Your List' }),
      ).toHaveAttribute('href', '/shopping-list');
      expect(screen.queryByText(/shared with you/)).not.toBeInTheDocument();
    });

    it('does not show the owner link to other viewers', () => {
      render(<ShoppingListView {...defaultProps} readOnly />);

      expect(screen.getByText(/shared with you/)).toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: 'Back to Your List' }),
      ).not.toBeInTheDocument();
    });

    it('explains the list is read-only and disables checking', () => {
      render(<ShoppingListView {...defaultProps} readOnly />);

      expect(screen.getByText(/read-only/)).toBeInTheDocument();
      expect(
        screen.getByRole('checkbox', { name: '2 cups milk' }),
      ).toBeDisabled();
    });
  });
});
