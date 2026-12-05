-- Free-text notes on shopping list lines ("want Kewpie", "have some at home").
--
-- The combined shopping list view is computed from shopping_list_item rows, so
-- there is no combined-line row to attach a note to. The note lives on the
-- underlying rows instead: saving a note writes it to every row in the combined
-- line, and new rows inherit the note of an existing row in the same line when
-- they are added (see src/lib/actions/shoppingList.ts). That keeps a note alive
-- when any one recipe is removed from the list.
--
-- Existing owner-only RLS policies already cover this column (they apply to
-- whole rows), so no policy changes are needed.

ALTER TABLE public.shopping_list_item
  ADD COLUMN IF NOT EXISTS note text;

-- Keep in sync with SHOPPING_LIST_NOTE_MAX_LENGTH in src/constants.ts.
ALTER TABLE public.shopping_list_item
  ADD CONSTRAINT shopping_list_item_note_length
  CHECK (note IS NULL OR char_length(note) BETWEEN 1 AND 200);

-- Same as the previous definition (20261130000000_add_shopping_list_share.sql)
-- plus 'note', so people viewing a shared list see the owner's notes.
CREATE OR REPLACE FUNCTION public.get_shared_shopping_list(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_owner_id uuid;
BEGIN
  SELECT s.owner_id INTO v_owner_id
  FROM public.shopping_list_share s
  WHERE s.token = p_token;

  IF v_owner_id IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN coalesce(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'recipe_id', i.recipe_id,
          'recipe_name', i.recipe_name,
          'name', i.name,
          'quantity', i.quantity,
          'normalized_ingredient_id', i.normalized_ingredient_id,
          'purchased', i.purchased,
          'note', i.note,
          'ingredient', CASE
            WHEN ing.id IS NULL THEN NULL
            ELSE jsonb_build_object('name', ing.name, 'category', ing.category)
          END
        )
        ORDER BY i.created_at ASC
      )
      FROM public.shopping_list_item i
      LEFT JOIN public.ingredient ing ON ing.id = i.normalized_ingredient_id
      WHERE i.user_id = v_owner_id
    ),
    '[]'::jsonb
  );
END;
$$;

-- CREATE OR REPLACE keeps the existing grants; restated so this file is
-- self-explanatory.
REVOKE ALL ON FUNCTION public.get_shared_shopping_list(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_shopping_list(text)
  TO anon, authenticated, service_role;
