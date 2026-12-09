import { render, screen } from '@testing-library/react';

import ForgotPasswordPage from './page';

jest.mock('@/lib/actions/auth', () => ({ requestPasswordReset: jest.fn() }));

describe('ForgotPasswordPage', () => {
  it('renders a required email field and a way back to login', () => {
    render(<ForgotPasswordPage />);

    expect(
      screen.getByRole('heading', { name: 'Forgot Password' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeRequired();
    expect(
      screen.getByRole('button', { name: 'Send Reset Link' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to Log In' }),
    ).toHaveAttribute('href', '/auth/login');
  });
});
