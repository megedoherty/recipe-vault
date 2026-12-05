'use client';

import { KeyboardEvent, useId, useRef } from 'react';

import Input from '@/components/atoms/Input/Input';
import { SHOPPING_LIST_NOTE_MAX_LENGTH } from '@/constants';

import styles from './ShoppingListNote.module.css';

interface ShoppingListNoteProps {
  itemName: string;
  note: string | null;
  isEditing: boolean;
  // Viewing someone else's shared list: the note is text, never editable
  readOnly?: boolean;
  onEdit: () => void;
  // Called with the trimmed note (null when cleared), only if it changed
  onSave: (note: string | null) => void;
  // Called when editing ends, whether or not anything was saved
  onClose: () => void;
}

type NoteEditorProps = Pick<
  ShoppingListNoteProps,
  'itemName' | 'note' | 'onSave' | 'onClose'
>;

// Mounted fresh each time editing opens, so `finished` starts out false
function NoteEditor({ itemName, note, onSave, onClose }: NoteEditorProps) {
  const id = useId();
  // Enter blurs the input and Escape unmounts it; this keeps either path from
  // also running the blur handler's save
  const finished = useRef(false);

  // `value` is null when cancelling
  const finish = (value: string | null) => {
    if (finished.current) return;
    finished.current = true;

    if (value !== null) {
      const next = value.trim() === '' ? null : value.trim();
      if (next !== note) {
        onSave(next);
      }
    }
    onClose();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      finish(null);
    }
  };

  return (
    <div className={styles.note}>
      <Input
        id={id}
        name={`note-${id}`}
        type="text"
        label={`Note for ${itemName}`}
        hideLabel
        fullWidth
        autoFocus
        defaultValue={note ?? ''}
        maxLength={SHOPPING_LIST_NOTE_MAX_LENGTH}
        onBlur={(e) => finish(e.currentTarget.value)}
        onKeyDown={handleKeyDown}
      />
    </div>
  );
}

/**
 * The note under a combined shopping list line. Shows the note as text (tap to
 * edit), or a text input while editing. Blur or Enter saves; Escape cancels.
 */
export default function ShoppingListNote({
  itemName,
  note,
  isEditing,
  readOnly = false,
  onEdit,
  onSave,
  onClose,
}: ShoppingListNoteProps) {
  if (isEditing && !readOnly) {
    return (
      <NoteEditor
        itemName={itemName}
        note={note}
        onSave={onSave}
        onClose={onClose}
      />
    );
  }

  if (!note) {
    return null;
  }

  return (
    <div className={styles.note}>
      {readOnly ? (
        <p className={styles.text}>{note}</p>
      ) : (
        <button
          type="button"
          className={`${styles.text} ${styles.editable}`}
          aria-label={`Edit Note for ${itemName}: ${note}`}
          onClick={onEdit}
        >
          {note}
        </button>
      )}
    </div>
  );
}
