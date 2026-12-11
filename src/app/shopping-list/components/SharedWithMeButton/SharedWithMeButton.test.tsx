import { act, fireEvent, render, screen } from '@testing-library/react';

import { unfollowShoppingList } from '@/lib/actions/shoppingListShare';

import SharedWithMeButton from './SharedWithMeButton';

const showToast = jest.fn();

jest.mock('@/lib/actions/shoppingListShare', () => ({
  unfollowShoppingList: jest.fn(),
}));
jest.mock('@/components/molecules/Toast/ToastProvider', () => ({
  useToast: () => ({ showToast, dismissToast: jest.fn() }),
}));

const lists = [
  { token: 'one', savedAt: '2026-12-11T12:00:00Z' },
  { token: 'two', savedAt: '2026-12-01T12:00:00Z' },
];

const openDialog = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Shared With Me' }));

describe('SharedWithMeButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (unfollowShoppingList as jest.Mock).mockResolvedValue({ success: true });
  });

  it('renders nothing when no lists are saved', () => {
    const { container } = render(<SharedWithMeButton lists={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('links to each saved list with the date it was saved', () => {
    render(<SharedWithMeButton lists={lists} />);
    openDialog();

    expect(
      screen
        .getAllByRole('link', { name: 'Shared List' })
        .map((a) => a.getAttribute('href')),
    ).toEqual(['/shopping-list/shared/one', '/shopping-list/shared/two']);
    expect(screen.getByText('Saved Dec 11, 2026')).toBeInTheDocument();
  });

  it('removes a list right away, before the request finishes', async () => {
    let finish: (value: { success: boolean }) => void = () => {};
    (unfollowShoppingList as jest.Mock).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(<SharedWithMeButton lists={lists} />);
    openDialog();

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    });

    expect(unfollowShoppingList).toHaveBeenCalledWith('one');
    expect(screen.getAllByRole('link', { name: 'Shared List' })).toHaveLength(
      1,
    );
    await act(async () => finish({ success: true }));
  });

  it('shows a toast when removing fails', async () => {
    (unfollowShoppingList as jest.Mock).mockResolvedValue({
      success: false,
      error: 'boom',
    });
    render(<SharedWithMeButton lists={lists} />);
    openDialog();

    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    });

    expect(showToast).toHaveBeenCalledWith('boom');
  });
});
