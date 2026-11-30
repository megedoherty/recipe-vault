-- Read-only shopping list sharing.
--
-- A user can create one share link for their shopping list. Anyone holding the
-- link (signed in or not) can view the owner's CURRENT list, including what
-- has been checked off, but cannot change it. The list is read live on every
-- request, not copied.
--
-- shopping_list_item keeps its owner-only RLS policies untouched. Link holders
-- never query that table: they call get_shared_shopping_list(token), a
-- SECURITY DEFINER function that returns only the rows of the token's owner.
-- The token is the secret, so shopping_list_share itself is owner-only and
-- tokens can never be listed or guessed through the API.

CREATE TABLE IF NOT EXISTS public.shopping_list_share (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- One active link per user. Revoke = delete the row; "new link" = delete and
  -- insert again.
  owner_id uuid NOT NULL UNIQUE
    REFERENCES auth.users (id) ON DELETE CASCADE,
  -- 192 bits of randomness, hex encoded.
  token text NOT NULL UNIQUE
    DEFAULT encode(extensions.gen_random_bytes(24), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.shopping_list_share ENABLE ROW LEVEL SECURITY;

-- Signed-out visitors get no direct table access at all.
REVOKE ALL ON TABLE public.shopping_list_share FROM anon;
GRANT SELECT, INSERT, DELETE ON TABLE public.shopping_list_share TO authenticated;
GRANT ALL ON TABLE public.shopping_list_share TO service_role;

CREATE POLICY "Owner can view own shopping list share"
  ON public.shopping_list_share FOR SELECT
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY "Owner can create own shopping list share"
  ON public.shopping_list_share FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY "Owner can delete own shopping list share"
  ON public.shopping_list_share FOR DELETE
  USING ((SELECT auth.uid()) = owner_id);

-- There is deliberately no UPDATE policy (and no UPDATE grant): tokens are
-- never edited, only deleted and recreated.

-- Returns the owner's current shopping list for a share token, as a jsonb
-- array shaped like the rows getShoppingListItems() selects (including the
-- nested `ingredient` object), so the app can reuse the same transform.
--
-- Returns NULL for an unknown or revoked token and '[]' for a valid token
-- whose list is empty, so the page can tell "not found" from "empty".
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

-- Functions are executable by PUBLIC by default; lock that down, then allow
-- exactly the roles that need it (signed-out and signed-in link holders).
REVOKE ALL ON FUNCTION public.get_shared_shopping_list(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_shopping_list(text)
  TO anon, authenticated, service_role;
