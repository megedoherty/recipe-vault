'use client';

import { startTransition, useOptimistic } from 'react';

import Button from '@/components/atoms/Button/Button';
import Link from '@/components/atoms/Link/Link';
import { useToast } from '@/components/molecules/Toast/ToastProvider';
import {
  followShoppingList,
  unfollowShoppingList,
} from '@/lib/actions/shoppingListShare';

interface SaveSharedListButtonProps {
  token: string;
  initialSaved: boolean;
  signedIn: boolean;
}

export default function SaveSharedListButton({
  token,
  initialSaved,
  signedIn,
}: SaveSharedListButtonProps) {
  const { showToast } = useToast();
  const [saved, setSavedOptimistic] = useOptimistic(
    initialSaved,
    (_current, next: boolean) => next,
  );

  if (!signedIn) {
    return <Link href="/auth/login">Sign in to save this list for later</Link>;
  }

  const handleClick = () => {
    const next = !saved;

    startTransition(async () => {
      setSavedOptimistic(next);
      const result = next
        ? await followShoppingList(token)
        : await unfollowShoppingList(token);

      if (!result.success) {
        showToast(result.error ?? 'Something went wrong. Please try again.');
      }
    });
  };

  return (
    <Button variant="secondary" onClick={handleClick}>
      {saved ? 'Remove from Shared With Me' : 'Save to Shared With Me'}
    </Button>
  );
}
