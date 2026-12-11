import { act, fireEvent, render, screen } from '@testing-library/react';

import {
  followShoppingList,
  unfollowShoppingList,
} from '@/lib/actions/shoppingListShare';

import SaveSharedListButton from './SaveSharedListButton';

const showToast = jest.fn();

jest.mock('@/lib/actions/shoppingListShare', () => ({
  followShoppingList: jest.fn(),
  unfollowShoppingList: jest.fn(),
}));
jest.mock('@/components/molecules/Toast/ToastProvider', () => ({
  useToast: () => ({ showToast, dismissToast: jest.fn() }),
}));

// Hold the action open so the optimistic label can be observed; once it
// settles the label follows the prop again (the real action revalidates).
const holdAction = (action: jest.Mock) => {
  let finish: (value: { success: boolean }) => void = () => {};
  action.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  return () => act(async () => finish({ success: true }));
};

const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

describe('SaveSharedListButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (followShoppingList as jest.Mock).mockResolvedValue({ success: true });
    (unfollowShoppingList as jest.Mock).mockResolvedValue({ success: true });
  });

  it('links signed-out visitors to sign in', () => {
    render(
      <SaveSharedListButton token="t" initialSaved={false} signedIn={false} />,
    );

    expect(
      screen.getByRole('link', { name: /Sign in to save/ }),
    ).toHaveAttribute('href', '/auth/login');
  });

  it('saves the list and flips the label', async () => {
    const settle = holdAction(followShoppingList as jest.Mock);
    render(<SaveSharedListButton token="t" initialSaved={false} signedIn />);

    await click('Save to Shared With Me');

    expect(followShoppingList).toHaveBeenCalledWith('t');
    expect(
      screen.getByRole('button', { name: 'Remove from Shared With Me' }),
    ).toBeInTheDocument();
    await settle();
  });

  it('removes a saved list', async () => {
    const settle = holdAction(unfollowShoppingList as jest.Mock);
    render(<SaveSharedListButton token="t" initialSaved signedIn />);

    await click('Remove from Shared With Me');

    expect(unfollowShoppingList).toHaveBeenCalledWith('t');
    expect(
      screen.getByRole('button', { name: 'Save to Shared With Me' }),
    ).toBeInTheDocument();
    await settle();
  });

  it('shows a toast and reverts when saving fails', async () => {
    (followShoppingList as jest.Mock).mockResolvedValue({
      success: false,
      error: 'This list can no longer be saved',
    });
    render(<SaveSharedListButton token="t" initialSaved={false} signedIn />);

    await click('Save to Shared With Me');

    expect(showToast).toHaveBeenCalledWith('This list can no longer be saved');
    expect(
      screen.getByRole('button', { name: 'Save to Shared With Me' }),
    ).toBeInTheDocument();
  });
});
