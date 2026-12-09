import NextLink from 'next/link';
import { ComponentProps } from 'react';

import styles from './Link.module.css';

type LinkProps = ComponentProps<typeof NextLink>;

/**
 * An inline text link: colored and always underlined, so it reads as a link
 * inside a sentence. For button-looking links use Button with `href`; for nav
 * and card links that should look like plain text use next/link directly.
 */
export default function Link({ className, ...props }: LinkProps) {
  const classNames = [styles.link, className].filter(Boolean).join(' ');

  return <NextLink {...props} className={classNames} />;
}
