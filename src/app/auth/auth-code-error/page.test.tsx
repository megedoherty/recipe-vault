import { render, screen } from '@testing-library/react';

import AuthCodeErrorPage from './page';

describe('AuthCodeErrorPage', () => {
  it('explains the problem and links to request a new reset link', () => {
    render(<AuthCodeErrorPage />);

    expect(
      screen.getByRole('heading', { name: 'Link Expired' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Request a new reset link' }),
    ).toHaveAttribute('href', '/auth/forgot-password');
  });
});
