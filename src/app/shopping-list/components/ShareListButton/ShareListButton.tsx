'use client';

import { useRef, useState, useTransition } from 'react';

import Alert from '@/components/atoms/Alert/Alert';
import Button from '@/components/atoms/Button/Button';
import Input from '@/components/atoms/Input/Input';
import Dialog, { DialogRef } from '@/components/molecules/Dialog/Dialog';
import {
  createShoppingListShare,
  regenerateShoppingListShare,
  revokeShoppingListShare,
} from '@/lib/actions/shoppingListShare';

import styles from './ShareListButton.module.css';

interface ShareListButtonProps {
  // The user's current share token, or null if they aren't sharing
  initialToken: string | null;
}

export default function ShareListButton({
  initialToken,
}: ShareListButtonProps) {
  const dialogRef = useRef<DialogRef>(null);
  const [isPending, startTransition] = useTransition();
  const [token, setToken] = useState(initialToken);
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const link = token ? `${origin}/shopping-list/shared/${token}` : '';

  const handleOpen = () => {
    // Read here rather than during render, which also runs on the server
    setOrigin(window.location.origin);
    setError(null);
    setCopied(false);
    dialogRef.current?.showModal();
  };

  const run = (
    action: () => Promise<{ success: boolean; token?: string; error?: string }>,
  ) => {
    setError(null);
    setCopied(false);
    startTransition(async () => {
      const result = await action();

      if (!result.success) {
        setError(result.error ?? 'Something went wrong. Please try again.');
        return;
      }
      setToken(result.token ?? null);
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError('Could not copy the link. Select it and copy it manually.');
    }
  };

  return (
    <>
      <Button variant="secondary" size="small" onClick={handleOpen}>
        Share
      </Button>
      <Dialog
        ref={dialogRef}
        title="Share Shopping List"
        onClose={() => dialogRef.current?.close()}
        footer={
          <Button
            variant="secondary"
            onClick={() => dialogRef.current?.close()}
          >
            Done
          </Button>
        }
      >
        <div className={styles.content}>
          <p>
            Anyone with the link can view your shopping list, including recipe
            names and what you&apos;ve checked off. They can&apos;t change it.
            The list is always current when they refresh the page.
          </p>
          {error && <Alert>{error}</Alert>}
          {token ? (
            <>
              <Input
                id="share-link"
                name="share-link"
                type="text"
                label="Share link"
                value={link}
                readOnly
                fullWidth
                onFocus={(e) => e.currentTarget.select()}
              />
              <div className={styles.buttons}>
                <Button onClick={handleCopy}>
                  {copied ? 'Copied!' : 'Copy Link'}
                </Button>
                <Button
                  variant="secondary"
                  disabled={isPending}
                  onClick={() => run(regenerateShoppingListShare)}
                >
                  New Link
                </Button>
                <Button
                  variant="secondary"
                  disabled={isPending}
                  onClick={() => {
                    run(async () => {
                      const result = await revokeShoppingListShare();
                      return { ...result, token: undefined };
                    });
                  }}
                >
                  Stop Sharing
                </Button>
              </div>
              <p className={styles.hint}>
                &quot;New Link&quot; and &quot;Stop Sharing&quot; make the
                current link stop working immediately.
              </p>
            </>
          ) : (
            <div className={styles.buttons}>
              <Button
                disabled={isPending}
                onClick={() => run(createShoppingListShare)}
              >
                Create Share Link
              </Button>
            </div>
          )}
        </div>
      </Dialog>
    </>
  );
}
