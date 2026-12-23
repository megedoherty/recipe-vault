import { metadata } from './layout';

describe('metadata', () => {
  it('appends the site name to page titles', () => {
    expect(metadata.title).toEqual({
      template: '%s | Recipe Vault',
      default: 'Recipe Vault',
    });
  });
});
