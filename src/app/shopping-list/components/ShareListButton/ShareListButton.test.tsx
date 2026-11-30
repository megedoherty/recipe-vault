import { act, fireEvent, render, screen } from '@testing-library/react';

import {
  createShoppingListShare,
  regenerateShoppingListShare,
  revokeShoppingListShare,
} from '@/lib/actions/shoppingListShare';

import ShareListButton from './ShareListButton';

jest.mock('@/lib/actions/shoppingListShare', () => ({
  createShoppingListShare: jest.fn(),
  regenerateShoppingListShare: jest.fn(),
  revokeShoppingListShare: jest.fn(),
}));

const open = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
  });
};

const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

describe('ShareListButton', () => {
  const writeText = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(navigator, { clipboard: { writeText } });
  });

  it('explains what sharing does', async () => {
    render(<ShareListButton initialToken={null} />);
    await open();

    expect(screen.getByText(/can't change it/)).toBeInTheDocument();
  });

  describe('when not sharing', () => {
    it('offers to create a link and shows it once created', async () => {
      (createShoppingListShare as jest.Mock).mockResolvedValue({
        success: true,
        token: 'abc',
      });
      render(<ShareListButton initialToken={null} />);
      await open();

      expect(
        screen.queryByRole('button', { name: 'Copy Link' }),
      ).not.toBeInTheDocument();

      await click('Create Share Link');

      expect(
        screen.getByDisplayValue(
          `${window.location.origin}/shopping-list/shared/abc`,
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Copy Link' }),
      ).toBeInTheDocument();
    });

    it('shows an error when creating fails', async () => {
      (createShoppingListShare as jest.Mock).mockResolvedValue({
        success: false,
        error: 'User not found',
      });
      render(<ShareListButton initialToken={null} />);
      await open();
      await click('Create Share Link');

      expect(screen.getByRole('alert')).toHaveTextContent('User not found');
      expect(
        screen.getByRole('button', { name: 'Create Share Link' }),
      ).toBeInTheDocument();
    });
  });

  describe('when already sharing', () => {
    it('shows the existing link', async () => {
      render(<ShareListButton initialToken="existing" />);
      await open();

      expect(
        screen.getByDisplayValue(
          `${window.location.origin}/shopping-list/shared/existing`,
        ),
      ).toBeInTheDocument();
    });

    it('copies the link to the clipboard', async () => {
      writeText.mockResolvedValue(undefined);
      render(<ShareListButton initialToken="existing" />);
      await open();
      await click('Copy Link');

      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/shopping-list/shared/existing`,
      );
      expect(
        screen.getByRole('button', { name: 'Copied!' }),
      ).toBeInTheDocument();
    });

    it('tells the user when copying fails', async () => {
      writeText.mockRejectedValue(new Error('denied'));
      render(<ShareListButton initialToken="existing" />);
      await open();
      await click('Copy Link');

      expect(screen.getByRole('alert')).toHaveTextContent(/Could not copy/);
    });

    it('swaps in a new link', async () => {
      (regenerateShoppingListShare as jest.Mock).mockResolvedValue({
        success: true,
        token: 'fresh',
      });
      render(<ShareListButton initialToken="existing" />);
      await open();
      await click('New Link');

      expect(
        screen.getByDisplayValue(/\/shopping-list\/shared\/fresh$/),
      ).toBeInTheDocument();
      expect(screen.queryByDisplayValue(/existing/)).not.toBeInTheDocument();
    });

    it('stops sharing and goes back to offering a link', async () => {
      (revokeShoppingListShare as jest.Mock).mockResolvedValue({
        success: true,
      });
      render(<ShareListButton initialToken="existing" />);
      await open();
      await click('Stop Sharing');

      expect(revokeShoppingListShare).toHaveBeenCalled();
      expect(
        screen.getByRole('button', { name: 'Create Share Link' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Copy Link' }),
      ).not.toBeInTheDocument();
    });

    it('keeps the link and shows an error when stopping fails', async () => {
      (revokeShoppingListShare as jest.Mock).mockResolvedValue({
        success: false,
        error: 'boom',
      });
      render(<ShareListButton initialToken="existing" />);
      await open();
      await click('Stop Sharing');

      expect(screen.getByRole('alert')).toHaveTextContent('boom');
      expect(
        screen.getByRole('button', { name: 'Copy Link' }),
      ).toBeInTheDocument();
    });
  });
});
