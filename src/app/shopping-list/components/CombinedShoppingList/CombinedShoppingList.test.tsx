import { act, fireEvent, render, screen } from '@testing-library/react';
import { ComponentProps, useState } from 'react';

import {
  removeFromShoppingList,
  setPurchased,
  setShoppingListNote,
} from '@/lib/actions/shoppingList';
import { CombinedShoppingListItem } from '@/types';

import CombinedShoppingListBase from './CombinedShoppingList';

jest.mock('@/lib/actions/shoppingList', () => ({
  removeFromShoppingList: jest.fn(),
  setPurchased: jest.fn(),
  setShoppingListNote: jest.fn(),
}));

const mockShowToast = jest.fn();

jest.mock('@/components/molecules/Toast/ToastProvider', () => ({
  useToast: () => ({ showToast: mockShowToast, dismissToast: jest.fn() }),
}));

const mockSetNote = setShoppingListNote as jest.MockedFunction<
  typeof setShoppingListNote
>;

const items: CombinedShoppingListItem[] = [
  {
    groupKey: '10',
    name: 'milk',
    category: 'Dairy',
    quantity: 2,
    unit: 'cups',
    purchased: false,
    note: null,
    sourceItemIds: ['a', 'b'],
    lines: ['1 cup milk (Recipe A)', '1 cup milk (Recipe B)'],
  },
  {
    groupKey: '20',
    name: 'flour',
    category: 'Flours & Starches',
    quantity: 1,
    unit: 'cup',
    purchased: true,
    note: null,
    sourceItemIds: ['c'],
    lines: ['1 cup flour (Recipe A)'],
  },
];

// The toggles' state lives in ShoppingListView; hold it here so they work.
type ToggleProps =
  | 'showDetails'
  | 'onToggleDetails'
  | 'hidePurchased'
  | 'onToggleHidePurchased';

function CombinedShoppingList(
  props: Omit<ComponentProps<typeof CombinedShoppingListBase>, ToggleProps>,
) {
  const [showDetails, setShowDetails] = useState(true);
  const [hidePurchased, setHidePurchased] = useState(false);
  return (
    <CombinedShoppingListBase
      {...props}
      showDetails={showDetails}
      onToggleDetails={() => setShowDetails((v) => !v)}
      hidePurchased={hidePurchased}
      onToggleHidePurchased={() => setHidePurchased((v) => !v)}
    />
  );
}

const defaultProps = {
  items,
  onOptimisticUpdate: jest.fn(),
  preferGrams: true,
  onToggleUnits: jest.fn(),
};

describe('CombinedShoppingList', () => {
  it('should render a message when there are no items', () => {
    render(<CombinedShoppingList {...defaultProps} items={[]} />);
    expect(
      screen.getByText('Your shopping list is empty.'),
    ).toBeInTheDocument();
  });

  it('should render items grouped by category', () => {
    render(<CombinedShoppingList {...defaultProps} />);
    expect(screen.getByText('Dairy')).toBeInTheDocument();
    expect(screen.getByText('Flours & Starches')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: '2 cups milk' }),
    ).toBeInTheDocument();
  });

  it('should dispatch an optimistic update and call setPurchased when a checkbox is toggled', async () => {
    const mockSetPurchased = setPurchased as jest.MockedFunction<
      typeof setPurchased
    >;
    mockSetPurchased.mockResolvedValue({ success: true });
    const onOptimisticUpdate = jest.fn();

    render(
      <CombinedShoppingList
        {...defaultProps}
        onOptimisticUpdate={onOptimisticUpdate}
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: '2 cups milk' }));
    });

    expect(onOptimisticUpdate).toHaveBeenCalledWith({
      type: 'setPurchased',
      itemIds: ['a', 'b'],
      purchased: true,
    });
    expect(mockSetPurchased).toHaveBeenCalledWith(['a', 'b'], true);
  });

  it('should not disable other controls while a mutation is in flight', async () => {
    const mockSetPurchased = setPurchased as jest.MockedFunction<
      typeof setPurchased
    >;
    // Never resolves during this test, simulating an in-flight request.
    mockSetPurchased.mockReturnValue(new Promise(() => {}));

    render(<CombinedShoppingList {...defaultProps} />);

    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: '2 cups milk' }));
    });

    expect(
      screen.getByRole('checkbox', { name: '1 cup flour' }),
    ).not.toBeDisabled();
    expect(
      screen.getAllByRole('button', { name: 'Remove flour' })[0],
    ).not.toBeDisabled();
  });

  it('should dispatch an optimistic update and call removeFromShoppingList when Remove is clicked', async () => {
    const mockRemove = removeFromShoppingList as jest.MockedFunction<
      typeof removeFromShoppingList
    >;
    mockRemove.mockResolvedValue({ success: true });
    const onOptimisticUpdate = jest.fn();

    render(
      <CombinedShoppingList
        {...defaultProps}
        onOptimisticUpdate={onOptimisticUpdate}
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove milk' }));
    });

    expect(onOptimisticUpdate).toHaveBeenCalledWith({
      type: 'remove',
      itemIds: ['a', 'b'],
    });
    expect(mockRemove).toHaveBeenCalledWith(['a', 'b']);
  });

  it('should show ingredient details by default', () => {
    render(<CombinedShoppingList {...defaultProps} />);
    expect(screen.getByText('1 cup milk (Recipe A)')).toBeInTheDocument();
  });

  it('should hide ingredient details when the "Details" switch is turned off', () => {
    render(<CombinedShoppingList {...defaultProps} />);

    const details = screen.getByRole('switch', { name: 'Details' });
    expect(details).toBeChecked();

    fireEvent.click(details);

    expect(screen.queryByText('1 cup milk (Recipe A)')).not.toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: '2 cups milk' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Details' })).not.toBeChecked();
  });

  it('should hide checked items when the "Hide checked" switch is turned on', () => {
    render(<CombinedShoppingList {...defaultProps} />);

    const hideChecked = screen.getByRole('switch', { name: 'Hide checked' });
    expect(hideChecked).not.toBeChecked();

    fireEvent.click(hideChecked);

    expect(
      screen.queryByRole('checkbox', { name: '1 cup flour' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Flours & Starches')).not.toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: '2 cups milk' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Hide checked' })).toBeChecked();
  });

  it('should show checked items again when the "Hide checked" switch is turned off', () => {
    render(<CombinedShoppingList {...defaultProps} />);

    fireEvent.click(screen.getByRole('switch', { name: 'Hide checked' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Hide checked' }));

    expect(
      screen.getByRole('checkbox', { name: '1 cup flour' }),
    ).toBeInTheDocument();
  });

  it('should show a message when every item is checked and hidden', () => {
    render(
      <CombinedShoppingList
        {...defaultProps}
        items={items.map((item) => ({ ...item, purchased: true }))}
      />,
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Hide checked' }));

    expect(
      screen.getByText('Everything on your list is checked off.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('switch', { name: 'Hide checked' }),
    ).toBeInTheDocument();
  });

  it('should turn the "Grams" switch on when preferGrams is true', () => {
    render(<CombinedShoppingList {...defaultProps} preferGrams={true} />);
    expect(screen.getByRole('switch', { name: 'Grams' })).toBeChecked();
  });

  it('should turn the "Grams" switch off when preferGrams is false', () => {
    render(<CombinedShoppingList {...defaultProps} preferGrams={false} />);
    expect(screen.getByRole('switch', { name: 'Grams' })).not.toBeChecked();
  });

  it('should call onToggleUnits when the "Grams" switch is clicked', () => {
    const onToggleUnits = jest.fn();
    render(
      <CombinedShoppingList {...defaultProps} onToggleUnits={onToggleUnits} />,
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Grams' }));

    expect(onToggleUnits).toHaveBeenCalled();
  });

  describe('notes', () => {
    const withNote = items.map((item) =>
      item.groupKey === '10' ? { ...item, note: 'Kewpie please' } : item,
    );

    beforeEach(() => {
      jest.clearAllMocks();
      mockSetNote.mockResolvedValue({ success: true });
    });

    it('shows a line note, and none for lines without one', () => {
      render(<CombinedShoppingList {...defaultProps} items={withNote} />);

      expect(screen.getByText('Kewpie please')).toBeInTheDocument();
      expect(screen.getAllByText(/Kewpie/)).toHaveLength(1);
    });

    it('keeps the note visible when details are turned off', () => {
      render(<CombinedShoppingList {...defaultProps} items={withNote} />);

      fireEvent.click(screen.getByRole('switch', { name: 'Details' }));

      expect(
        screen.queryByText('1 cup milk (Recipe A)'),
      ).not.toBeInTheDocument();
      expect(screen.getByText('Kewpie please')).toBeInTheDocument();
    });

    it('keeps the note visible on a checked line', () => {
      render(
        <CombinedShoppingList
          {...defaultProps}
          items={withNote.map((item) => ({ ...item, purchased: true }))}
        />,
      );

      expect(screen.getByText('Kewpie please')).toBeInTheDocument();
    });

    it('labels the note button Add or Edit depending on the note', () => {
      render(<CombinedShoppingList {...defaultProps} items={withNote} />);

      expect(
        screen.getByRole('button', { name: 'Edit Note for milk' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Add Note for flour' }),
      ).toBeInTheDocument();
    });

    it('saves a new note optimistically and calls the action with every source id', async () => {
      const onOptimisticUpdate = jest.fn();
      render(
        <CombinedShoppingList
          {...defaultProps}
          onOptimisticUpdate={onOptimisticUpdate}
        />,
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Add Note for milk' }),
      );
      const input = screen.getByRole('textbox', { name: 'Note for milk' });
      fireEvent.change(input, { target: { value: 'have some at home' } });
      await act(async () => {
        fireEvent.blur(input);
      });

      expect(onOptimisticUpdate).toHaveBeenCalledWith({
        type: 'setNote',
        itemIds: ['a', 'b'],
        note: 'have some at home',
      });
      expect(mockSetNote).toHaveBeenCalledWith(['a', 'b'], 'have some at home');
      expect(mockShowToast).not.toHaveBeenCalled();
      expect(
        screen.queryByRole('textbox', { name: 'Note for milk' }),
      ).not.toBeInTheDocument();
    });

    it('opens the editor when the note text is clicked', () => {
      render(<CombinedShoppingList {...defaultProps} items={withNote} />);

      fireEvent.click(screen.getByText('Kewpie please'));

      expect(
        screen.getByRole('textbox', { name: 'Note for milk' }),
      ).toHaveValue('Kewpie please');
    });

    it('clears the note when it is emptied', async () => {
      const onOptimisticUpdate = jest.fn();
      render(
        <CombinedShoppingList
          {...defaultProps}
          items={withNote}
          onOptimisticUpdate={onOptimisticUpdate}
        />,
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Edit Note for milk' }),
      );
      const input = screen.getByRole('textbox', { name: 'Note for milk' });
      fireEvent.change(input, { target: { value: '  ' } });
      await act(async () => {
        fireEvent.blur(input);
      });

      expect(onOptimisticUpdate).toHaveBeenCalledWith({
        type: 'setNote',
        itemIds: ['a', 'b'],
        note: null,
      });
      expect(mockSetNote).toHaveBeenCalledWith(['a', 'b'], null);
    });

    it('shows a toast when the action reports failure', async () => {
      mockSetNote.mockResolvedValue({ success: false, error: 'nope' });
      render(<CombinedShoppingList {...defaultProps} />);

      fireEvent.click(
        screen.getByRole('button', { name: 'Add Note for milk' }),
      );
      const input = screen.getByRole('textbox', { name: 'Note for milk' });
      fireEvent.change(input, { target: { value: 'Kewpie' } });
      await act(async () => {
        fireEvent.blur(input);
      });

      expect(mockShowToast).toHaveBeenCalledWith(
        "Couldn't save note. Please try again!",
      );
    });

    it('shows a toast when the action throws', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockSetNote.mockRejectedValue(new Error('network'));
      render(<CombinedShoppingList {...defaultProps} />);

      fireEvent.click(
        screen.getByRole('button', { name: 'Add Note for milk' }),
      );
      const input = screen.getByRole('textbox', { name: 'Note for milk' });
      fireEvent.change(input, { target: { value: 'Kewpie' } });
      await act(async () => {
        fireEvent.blur(input);
      });

      expect(mockShowToast).toHaveBeenCalledWith(
        "Couldn't save note. Please try again!",
      );
    });

    it('edits one line at a time', () => {
      render(<CombinedShoppingList {...defaultProps} />);

      fireEvent.click(
        screen.getByRole('button', { name: 'Add Note for milk' }),
      );
      fireEvent.click(
        screen.getByRole('button', { name: 'Add Note for flour' }),
      );

      expect(screen.getAllByRole('textbox')).toHaveLength(1);
      expect(
        screen.getByRole('textbox', { name: 'Note for flour' }),
      ).toBeInTheDocument();
    });
  });

  describe('readOnly', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('shows checked state but disables every checkbox', () => {
      render(<CombinedShoppingList {...defaultProps} readOnly />);

      expect(
        screen.getByRole('checkbox', { name: '1 cup flour' }),
      ).toBeChecked();
      screen
        .getAllByRole('checkbox')
        .forEach((checkbox) => expect(checkbox).toBeDisabled());
    });

    it('hides the remove buttons', () => {
      render(<CombinedShoppingList {...defaultProps} readOnly />);

      expect(
        screen.queryByRole('button', { name: /^Remove/ }),
      ).not.toBeInTheDocument();
    });

    it('does not call the actions when a checkbox is clicked', () => {
      render(<CombinedShoppingList {...defaultProps} readOnly />);

      fireEvent.click(screen.getByRole('checkbox', { name: '2 cups milk' }));

      expect(setPurchased).not.toHaveBeenCalled();
    });

    it('shows notes as plain text with no way to edit them', () => {
      render(
        <CombinedShoppingList
          {...defaultProps}
          items={items.map((item) => ({ ...item, note: 'Kewpie please' }))}
          readOnly
        />,
      );

      expect(screen.getAllByText('Kewpie please')).toHaveLength(2);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(setShoppingListNote).not.toHaveBeenCalled();
    });

    it('words the empty state for a viewer', () => {
      render(<CombinedShoppingList {...defaultProps} items={[]} readOnly />);

      expect(
        screen.getByText('This shopping list is empty.'),
      ).toBeInTheDocument();
    });

    it('still lets the viewer change units', () => {
      render(<CombinedShoppingList {...defaultProps} readOnly />);

      expect(screen.getByRole('switch', { name: 'Grams' })).toBeEnabled();
    });
  });
});
