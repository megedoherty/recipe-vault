-- Atomic recipe writes.
--
-- addRecipe and updateRecipe used to issue several separate writes (recipe,
-- ingredients, equipment). A failure part-way left a half-saved recipe behind.
-- These functions do the same writes in ONE transaction, so any failure rolls
-- everything back.
--
-- Both are SECURITY INVOKER (the default) on purpose: every statement still
-- runs under the caller's RLS policies, so ownership and admin rules are
-- enforced by the database exactly as before. Do not make them SECURITY
-- DEFINER, that would bypass RLS.

-- create_recipe -------------------------------------------------------------
-- p_recipe:       the recipe columns as a JSON object (see below)
-- p_ingredients:  JSON array of {id, name, quantity, section, position, ingredient_id}
-- p_equipment_ids: equipment ids to link
-- Returns the new recipe id. user_id always comes from the session, never
-- from the payload.
CREATE OR REPLACE FUNCTION public.create_recipe(
  p_recipe jsonb,
  p_ingredients jsonb,
  p_equipment_ids smallint[]
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  INSERT INTO public.recipe (
    user_id, name, category_id, source_url, image_url, instructions,
    ingredient_section_order, instruction_section_order, servings, storage,
    notes, meal_type_id, occasion_id
  )
  VALUES (
    (SELECT auth.uid()),
    p_recipe->>'name',
    (p_recipe->>'category_id')::smallint,
    p_recipe->>'source_url',
    p_recipe->>'image_url',
    p_recipe->'instructions',
    p_recipe->'ingredient_section_order',
    p_recipe->'instruction_section_order',
    (p_recipe->>'servings')::smallint,
    p_recipe->'storage',
    p_recipe->>'notes',
    (p_recipe->>'meal_type_id')::smallint,
    (p_recipe->>'occasion_id')::smallint
  )
  RETURNING id INTO v_id;

  -- Keeps the client-generated ingredient ids, since instruction steps link to
  -- them.
  INSERT INTO public.recipe_ingredient
    (id, recipe_id, name, quantity, section, "position", ingredient_id)
  SELECT i.id, v_id, i.name, i.quantity, i.section, i."position", i.ingredient_id
  FROM jsonb_to_recordset(p_ingredients) AS i(
    id uuid,
    name text,
    quantity text,
    section text,
    "position" smallint,
    ingredient_id smallint
  );

  INSERT INTO public.recipe_equipment (recipe_id, equipment_id)
  SELECT v_id, unnest(p_equipment_ids);

  RETURN v_id;
END;
$$;

-- update_recipe -------------------------------------------------------------
-- Same payload shapes as create_recipe, plus the recipe to change. Ingredients
-- missing from p_ingredients are deleted, the rest are upserted by id, and the
-- equipment links are replaced. Raises 'Recipe not found' (P0002) when the
-- recipe does not exist or the caller may not modify it (RLS hides the row).
CREATE OR REPLACE FUNCTION public.update_recipe(
  p_recipe_id uuid,
  p_recipe jsonb,
  p_ingredients jsonb,
  p_equipment_ids smallint[]
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_upserted integer;
BEGIN
  UPDATE public.recipe
  SET name = p_recipe->>'name',
      image_url = p_recipe->>'image_url',
      source_url = p_recipe->>'source_url',
      category_id = (p_recipe->>'category_id')::smallint,
      instructions = p_recipe->'instructions',
      ingredient_section_order = p_recipe->'ingredient_section_order',
      instruction_section_order = p_recipe->'instruction_section_order',
      servings = (p_recipe->>'servings')::smallint,
      storage = p_recipe->'storage',
      notes = p_recipe->>'notes',
      meal_type_id = (p_recipe->>'meal_type_id')::smallint,
      occasion_id = (p_recipe->>'occasion_id')::smallint
  WHERE id = p_recipe_id;

  -- Raising rolls the whole call back, including the UPDATE above.
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recipe not found' USING ERRCODE = 'P0002';
  END IF;

  -- Drop ingredients that are no longer in the payload.
  DELETE FROM public.recipe_ingredient ri
  WHERE ri.recipe_id = p_recipe_id
    AND NOT EXISTS (
      SELECT 1
      FROM jsonb_to_recordset(p_ingredients) AS i(id uuid)
      WHERE i.id = ri.id
    );

  -- Upsert the rest. The WHERE on DO UPDATE stops a payload from taking over
  -- an ingredient row that belongs to a different recipe.
  INSERT INTO public.recipe_ingredient
    (id, recipe_id, name, quantity, section, "position", ingredient_id)
  SELECT i.id, p_recipe_id, i.name, i.quantity, i.section, i."position", i.ingredient_id
  FROM jsonb_to_recordset(p_ingredients) AS i(
    id uuid,
    name text,
    quantity text,
    section text,
    "position" smallint,
    ingredient_id smallint
  )
  ON CONFLICT (id) DO UPDATE
  SET name = EXCLUDED.name,
      quantity = EXCLUDED.quantity,
      section = EXCLUDED.section,
      "position" = EXCLUDED."position",
      ingredient_id = EXCLUDED.ingredient_id
  WHERE public.recipe_ingredient.recipe_id = p_recipe_id;

  -- Rows skipped by the WHERE above are not counted, so a mismatch means the
  -- payload referenced another recipe's ingredient. Fail loudly.
  GET DIAGNOSTICS v_upserted = ROW_COUNT;
  IF v_upserted <> jsonb_array_length(p_ingredients) THEN
    RAISE EXCEPTION 'Ingredient does not belong to this recipe'
      USING ERRCODE = '42501';
  END IF;

  -- Plain join table with no ids anyone links to, so replace it. This is safe
  -- now that the whole call is one transaction.
  DELETE FROM public.recipe_equipment WHERE recipe_id = p_recipe_id;

  INSERT INTO public.recipe_equipment (recipe_id, equipment_id)
  SELECT p_recipe_id, unnest(p_equipment_ids);

  RETURN p_recipe_id;
END;
$$;

-- Signed-in users only. Supabase grants EXECUTE to anon by default, so revoke
-- it explicitly.
REVOKE ALL ON FUNCTION public.create_recipe(jsonb, jsonb, smallint[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_recipe(jsonb, jsonb, smallint[])
  TO authenticated;

REVOKE ALL ON FUNCTION public.update_recipe(uuid, jsonb, jsonb, smallint[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_recipe(uuid, jsonb, jsonb, smallint[])
  TO authenticated;
