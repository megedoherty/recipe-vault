-- Saved shared shopping lists ("Shared with me").
--
-- A signed-in user who opens someone's share link can save it, so they don't
-- have to keep track of the URL. A follow points at the share row, not the
-- token text, and cascades with it: "Stop Sharing" and "New Link" both delete
-- the share row, so they also drop every follow. That keeps their promise that
-- the old link stops working for everyone immediately.
--
-- The table has RLS enabled and NO policies or grants for anon/authenticated.
-- Followers never touch it directly (and so can never read share tokens or
-- see who follows whom); they go through the SECURITY DEFINER functions below,
-- which only ever act on auth.uid()'s own follows.

CREATE TABLE IF NOT EXISTS public.shopping_list_follow (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL
    REFERENCES auth.users (id) ON DELETE CASCADE,
  share_id uuid NOT NULL
    REFERENCES public.shopping_list_share (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, share_id)
);

ALTER TABLE public.shopping_list_follow ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.shopping_list_follow FROM anon, authenticated;
GRANT ALL ON TABLE public.shopping_list_follow TO service_role;

-- Saves the list behind a token for the current user. Returns false (and does
-- nothing) when signed out, the token is unknown or revoked, or the list is the
-- caller's own. Saving twice is fine.
CREATE OR REPLACE FUNCTION public.follow_shared_shopping_list(p_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_share_id uuid;
  v_owner_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT s.id, s.owner_id INTO v_share_id, v_owner_id
  FROM public.shopping_list_share s
  WHERE s.token = p_token;

  IF v_share_id IS NULL OR v_owner_id = v_user_id THEN
    RETURN false;
  END IF;

  INSERT INTO public.shopping_list_follow (user_id, share_id)
  VALUES (v_user_id, v_share_id)
  ON CONFLICT (user_id, share_id) DO NOTHING;

  RETURN true;
END;
$$;

-- Removes the current user's saved entry for a token. A no-op for anything else.
CREATE OR REPLACE FUNCTION public.unfollow_shared_shopping_list(p_token text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.shopping_list_follow f
  USING public.shopping_list_share s
  WHERE f.share_id = s.id
    AND s.token = p_token
    AND f.user_id = (SELECT auth.uid());
$$;

-- The current user's saved lists, newest first. Returns each list's token so
-- the app can link to it; only the caller's own follows are ever returned.
CREATE OR REPLACE FUNCTION public.get_followed_shopping_lists()
RETURNS TABLE (token text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.token, f.created_at
  FROM public.shopping_list_follow f
  JOIN public.shopping_list_share s ON s.id = f.share_id
  WHERE f.user_id = (SELECT auth.uid())
  ORDER BY f.created_at DESC;
$$;

-- Signed-in users only; auth.uid() is null for anon, but don't even expose them.
REVOKE ALL ON FUNCTION public.follow_shared_shopping_list(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unfollow_shared_shopping_list(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_followed_shopping_lists() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.follow_shared_shopping_list(text)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.unfollow_shared_shopping_list(text)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_followed_shopping_lists()
  TO authenticated, service_role;
