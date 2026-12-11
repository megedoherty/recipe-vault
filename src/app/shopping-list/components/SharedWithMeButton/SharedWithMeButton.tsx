'use client';

import { startTransition, useOptimistic, useRef } from 'react';

import Button from '@/components/atoms/Button/Button';
import Link from '@/components/atoms/Link/Link';
import Dialog, { DialogRef } from '@/components/molecules/Dialog/Dialog';
import { useToast } from '@/components/molecules/Toast/ToastProvider';
import { unfollowShoppingList } from '@/lib/actions/shoppingListShare';
import { FollowedShoppingList } from '@/types';

import styles from './SharedWithMeButton.module.css';

interface SharedWithMeButtonProps {
  lists: FollowedShoppingList[];
}

const formatSavedDate = (savedAt: string) =>
  new Date(savedAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

export default function SharedWithMeButton({ lists }: SharedWithMeButtonProps) {
  const dialogRef = useRef<DialogRef>(null);
  const { showToast } = useToast();
  const [optimisticLists, removeOptimistic] = useOptimistic(
    lists,
    (current, token: string) => current.filter((list) => list.token !== token),
  );

  const handleRemove = (token: string) => {
    startTransition(async () => {
      removeOptimistic(token);
      const result = await unfollowShoppingList(token);

      if (!result.success) {
        showToast(result.error ?? 'Could not remove the list.');
      }
    });
  };

  // Nothing saved yet: the entry point appears after someone saves a list
  if (lists.length === 0) {
    return null;
  }

  return (
    <>
      <Button
        variant="secondary"
        size="small"
        onClick={() => dialogRef.current?.showModal()}
      >
        Shared With Me
      </Button>
      <Dialog
        ref={dialogRef}
        title="Shared With Me"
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
            Lists other people shared with you. They&apos;re read-only and
            always show the latest. A list disappears from here if its owner
            stops sharing or creates a new link.
          </p>
          {optimisticLists.length === 0 ? (
            <p>No saved lists.</p>
          ) : (
            <ul className={styles.list}>
              {optimisticLists.map((list) => (
                <li key={list.token} className={styles.item}>
                  <div>
                    <Link href={`/shopping-list/shared/${list.token}`}>
                      Shared List
                    </Link>
                    <p className={styles.saved}>
                      Saved {formatSavedDate(list.savedAt)}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => handleRemove(list.token)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Dialog>
    </>
  );
}
