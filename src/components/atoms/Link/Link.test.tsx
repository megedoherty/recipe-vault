import { render, screen } from '@testing-library/react';

import Link from './Link';

describe('Link', () => {
  it('renders an anchor with the given href and text', () => {
    render(<Link href="/somewhere">Go There</Link>);

    expect(screen.getByRole('link', { name: 'Go There' })).toHaveAttribute(
      'href',
      '/somewhere',
    );
  });

  it('keeps a custom className alongside its own styles', () => {
    render(
      <Link href="/somewhere" className="extra">
        Go There
      </Link>,
    );

    expect(screen.getByRole('link')).toHaveClass('extra');
    expect(screen.getByRole('link').className).toContain('link');
  });
});
