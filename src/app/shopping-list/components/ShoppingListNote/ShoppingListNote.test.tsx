import { fireEvent, render, screen } from '@testing-library/react';

import { SHOPPING_LIST_NOTE_MAX_LENGTH } from '@/constants';

import ShoppingListNote from './ShoppingListNote';

const setup = (
  props: Partial<React.ComponentProps<typeof ShoppingListNote>> = {},
) => {
  const handlers = {
    onEdit: jest.fn(),
    onSave: jest.fn(),
    onClose: jest.fn(),
  };
  render(
    <ShoppingListNote
      itemName="milk"
      note={null}
      isEditing={false}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
};

const getInput = () => screen.getByRole('textbox', { name: 'Note for milk' });

describe('ShoppingListNote', () => {
  describe('not editing', () => {
    it('renders nothing when there is no note', () => {
      const { container } = render(
        <ShoppingListNote
          itemName="milk"
          note={null}
          isEditing={false}
          onEdit={jest.fn()}
          onSave={jest.fn()}
          onClose={jest.fn()}
        />,
      );
      expect(container).toBeEmptyDOMElement();
    });

    it('shows the note as a button that starts editing', () => {
      const { onEdit } = setup({ note: 'Kewpie' });

      fireEvent.click(screen.getByRole('button', { name: /Kewpie/ }));

      expect(onEdit).toHaveBeenCalled();
    });

    it('shows plain text with no button when read-only', () => {
      setup({ note: 'Kewpie', readOnly: true });

      expect(screen.getByText('Kewpie')).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('never shows the editor when read-only', () => {
      setup({ note: 'Kewpie', readOnly: true, isEditing: true });

      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.getByText('Kewpie')).toBeInTheDocument();
    });
  });

  describe('editing', () => {
    it('focuses an input with the current note and a length limit', () => {
      setup({ note: 'Kewpie', isEditing: true });

      expect(getInput()).toHaveFocus();
      expect(getInput()).toHaveValue('Kewpie');
      expect(getInput()).toHaveAttribute(
        'maxlength',
        String(SHOPPING_LIST_NOTE_MAX_LENGTH),
      );
    });

    it('saves the trimmed note on blur and closes', () => {
      const { onSave, onClose } = setup({ isEditing: true });

      fireEvent.change(getInput(), { target: { value: '  Kewpie  ' } });
      fireEvent.blur(getInput());

      expect(onSave).toHaveBeenCalledWith('Kewpie');
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('saves on Enter exactly once', () => {
      const { onSave, onClose } = setup({ isEditing: true });

      fireEvent.change(getInput(), { target: { value: 'Kewpie' } });
      // Enter blurs the input, which is what saves; the blur must not repeat it
      fireEvent.keyDown(getInput(), { key: 'Enter' });
      fireEvent.blur(getInput());

      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onSave).toHaveBeenCalledWith('Kewpie');
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('clears the note when emptied', () => {
      const { onSave } = setup({ note: 'Kewpie', isEditing: true });

      fireEvent.change(getInput(), { target: { value: '   ' } });
      fireEvent.blur(getInput());

      expect(onSave).toHaveBeenCalledWith(null);
    });

    it('does not save when the note is unchanged, but still closes', () => {
      const { onSave, onClose } = setup({ note: 'Kewpie', isEditing: true });

      fireEvent.change(getInput(), { target: { value: ' Kewpie ' } });
      fireEvent.blur(getInput());

      expect(onSave).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not save an empty note over no note', () => {
      const { onSave, onClose } = setup({ isEditing: true });

      fireEvent.blur(getInput());

      expect(onSave).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('cancels on Escape without saving, even if the input then blurs', () => {
      const { onSave, onClose } = setup({ note: 'Kewpie', isEditing: true });

      fireEvent.change(getInput(), { target: { value: 'something else' } });
      fireEvent.keyDown(getInput(), { key: 'Escape' });
      fireEvent.blur(getInput());

      expect(onSave).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
