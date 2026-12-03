'use server';

import { User } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { uploadImageFile, uploadImageFromUrl } from '@/lib/actions/images';
import { findRecipeBySourceUrl } from '@/lib/supabase/queries/recipes';
import { canModifyRecipe, getUser } from '@/lib/supabase/queries/user';
import { createClient } from '@/lib/supabase/server';
import { isAllowedImageUrl } from '@/lib/utils/imageUrl';
import unlinkMissingIngredients from '@/lib/utils/unlinkMissingIngredients';
import { normalizeSourceUrl } from '@/lib/utils/url';
import {
  InstructionSection,
  RecipeIngredientDb,
  RecipeIngredientSectionsEditable,
} from '@/types';

import { Json } from '../supabase/types';

// Tells the recipe page to toast that the image couldn't be imported
const IMAGE_ERROR_QUERY = '?imageError=1';

interface ActionsResponse {
  success: boolean;
  error?: string;
  // Set when the error is a duplicate source URL, so the UI can link to it
  existingId?: string;
  existingName?: string;
}

const DUPLICATE_RECIPE_ERROR = 'You already have a recipe from this URL';
const UNIQUE_VIOLATION = '23505';

/**
 * The duplicate-URL error, with the id of the recipe already using the URL so
 * the UI can link to it.
 */
const duplicateRecipeResponse = async (
  sourceUrl: string | null,
): Promise<ActionsResponse> => {
  const existing = sourceUrl ? await findRecipeBySourceUrl(sourceUrl) : null;
  return {
    success: false,
    error: DUPLICATE_RECIPE_ERROR,
    ...(existing && { existingId: existing.id, existingName: existing.name }),
  };
};

/**
 * Lets the add form check for an already-imported URL before scraping it.
 */
export async function checkDuplicateRecipe(
  url: string,
): Promise<{ id: string; name: string } | null> {
  return findRecipeBySourceUrl(url);
}

/**
 * Returns the recipe's image URL if the signed-in user may modify it (they own
 * it, or they are an admin), otherwise null.
 */
const getModifiableRecipe = async (
  user: User,
  recipeId: string,
): Promise<{ image_url: string | null } | null> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from('recipe')
    .select('image_url, user_id')
    .eq('id', recipeId)
    .maybeSingle();

  if (!data || !canModifyRecipe(user, data.user_id)) {
    return null;
  }
  return data;
};

/**
 * Removes empty steps from instruction sections and removes sections
 * that have only empty steps.
 *
 * Also cast to Json type for convenience.
 */
const cleanInstructionSections = (
  instructionSections: InstructionSection[],
): Json => {
  return instructionSections
    .map((section) => ({
      ...section,
      steps: section.steps.filter((step) => step.text.trim() !== ''),
    }))
    .filter((section) => section.steps.length > 0) as unknown as Json;
};

// Ingredients without a name are dropped when saving
const hasName = (ingredient: { name: string }) => ingredient.name.trim() !== '';

/**
 * Removes links to ingredients that won't exist after saving (deleted, or left
 * with an empty name) from all steps, so no step points at a missing ingredient.
 */
const unlinkUnsavedIngredients = (
  instructionSections: InstructionSection[],
  ingredientSections: RecipeIngredientSectionsEditable[],
): InstructionSection[] =>
  unlinkMissingIngredients(
    instructionSections,
    new Set(
      ingredientSections.flatMap((section) =>
        section.ingredients.filter(hasName).map((ingredient) => ingredient.id),
      ),
    ),
  );

/**
 * Creates the ingredients payload for the create_recipe / update_recipe
 * database functions based on the FE sections object. The functions set
 * recipe_id themselves.
 */
const createIngredientsPayload = (
  ingredientSections: RecipeIngredientSectionsEditable[],
): Omit<RecipeIngredientDb, 'recipe_id'>[] => {
  return ingredientSections
    .flatMap((section) =>
      section.ingredients.map((ingredient, index) => ({
        id: ingredient.id,
        name: ingredient.name,
        quantity: ingredient.quantity,
        section: section.title,
        ingredient_id: ingredient.ingredientId
          ? Number(ingredient.ingredientId)
          : null,
        position: index,
      })),
    )
    .filter(hasName);
};

/**
 * The image file chosen in the form, if any. An empty file input submits a
 * zero-byte File, which counts as no file. The form disables the file input
 * while a URL image is selected, so the kept upload isn't normally sent.
 * imageSource still says which one wins, in case a file arrives anyway.
 */
function getImageFile(formData: FormData): File | null {
  if (formData.get('imageSource') === 'url') return null;
  const file = formData.get('imageFile');
  return file instanceof File && file.size > 0 ? file : null;
}

/**
 * Add a new recipe to the database.
 *
 * The recipe, its ingredients and its equipment are written together by the
 * create_recipe database function, in one transaction, so a failure leaves
 * nothing behind. The image is uploaded afterwards since storage can't join
 * the transaction.
 */
export async function addRecipe(
  ingredientSections: RecipeIngredientSectionsEditable[],
  instructionSections: InstructionSection[],
  selectedEquipment: string[],
  prevState: ActionsResponse | null,
  formData: FormData,
): Promise<ActionsResponse> {
  const rawFormData = Object.fromEntries(formData);
  const recipeName = rawFormData.recipeName as string;
  const source_url = normalizeSourceUrl(rawFormData.sourceUrl as string);
  const imageUrlInput = rawFormData.imageUrl as string;
  const isSupabaseUrl = isAllowedImageUrl(imageUrlInput?.trim());
  const imageFile = getImageFile(formData);
  const category_id = rawFormData.categoryId
    ? Number(rawFormData.categoryId)
    : null;
  const servings = Number(rawFormData.servings);
  const notes = rawFormData.notes as string;
  const meal_type_id = rawFormData.mealTypeId
    ? Number(rawFormData.mealTypeId)
    : null;
  const occasion_id = rawFormData.occasionId
    ? Number(rawFormData.occasionId)
    : null;

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (!user) {
    return { success: false, error: 'User not found' };
  }

  // Guards against races and URLs edited in the form after the pre-parse check
  if (source_url) {
    const existing = await findRecipeBySourceUrl(source_url);
    if (existing) {
      return {
        success: false,
        error: DUPLICATE_RECIPE_ERROR,
        existingId: existing.id,
        existingName: existing.name,
      };
    }
  }

  // Extract section order
  const instructionSectionOrder = instructionSections.map(
    (section) => section.id,
  );
  const ingredientSectionOrder = ingredientSections.map((s) => s.title);

  const storage = [
    {
      location: 'Room Temperature',
      days: Number(rawFormData['Room Temperature'] as string),
    },
    {
      location: 'Fridge',
      days: Number(rawFormData['Fridge'] as string),
    },
  ].filter((info) => info.days !== null && info.days > 0);

  // user_id is set by the function from the session, not from the payload
  const { data: recipeId, error } = await supabase.rpc('create_recipe', {
    p_recipe: {
      name: recipeName,
      category_id,
      source_url,
      image_url: isSupabaseUrl ? imageUrlInput : null, // Set after a successful upload
      instructions: cleanInstructionSections(
        unlinkUnsavedIngredients(instructionSections, ingredientSections),
      ),
      ingredient_section_order: ingredientSectionOrder,
      instruction_section_order: instructionSectionOrder,
      servings,
      storage,
      notes,
      meal_type_id,
      occasion_id,
    },
    p_ingredients: createIngredientsPayload(ingredientSections),
    p_equipment_ids: selectedEquipment.map((id) => parseInt(id, 10)),
  });

  if (error?.code === UNIQUE_VIOLATION) {
    return duplicateRecipeResponse(source_url);
  }

  if (error || !recipeId) {
    console.error(error);
    return {
      success: false,
      error: error?.message ?? 'Failed to create recipe',
    };
  }

  // Upload image if provided and not already a Supabase URL. Done last so a
  // failed insert above doesn't leave an orphaned image in storage.
  let imageFailed = false;
  if (imageFile || (imageUrlInput && !isSupabaseUrl)) {
    const uploadedUrl = imageFile
      ? await uploadImageFile(imageFile, recipeId)
      : await uploadImageFromUrl(imageUrlInput, recipeId);
    imageFailed = !uploadedUrl;
    if (uploadedUrl) {
      // Update recipe with uploaded image URL
      await supabase
        .from('recipe')
        .update({ image_url: uploadedUrl })
        .eq('id', recipeId);
    }
  }

  redirect(`/recipes/${recipeId}${imageFailed ? IMAGE_ERROR_QUERY : ''}`);
}

/**
 * Update a recipe in the database.
 *
 * Uploads a changed image first (storage can't join a transaction), then
 * saves everything else through the update_recipe database function so the
 * recipe, ingredients and equipment change together or not at all.
 */
export async function updateRecipe(
  recipeId: string,
  ingredientSections: RecipeIngredientSectionsEditable[],
  instructionSections: InstructionSection[],
  selectedEquipment: string[],
  prevState: ActionsResponse | null,
  formData: FormData,
): Promise<ActionsResponse> {
  const rawFormData = Object.fromEntries(formData);
  const name = rawFormData.recipeName as string;
  const imageUrlInput = rawFormData.imageUrl as string;
  const imageFile = getImageFile(formData);
  const source_url = normalizeSourceUrl(rawFormData.sourceUrl as string);
  const category_id = rawFormData.categoryId
    ? Number(rawFormData.categoryId)
    : null;
  const servings = Number(rawFormData.servings);
  const notes = rawFormData.notes as string;
  const meal_type_id = rawFormData.mealTypeId
    ? Number(rawFormData.mealTypeId)
    : null;
  const occasion_id = rawFormData.occasionId
    ? Number(rawFormData.occasionId)
    : null;

  const storage = [
    {
      location: 'Room Temperature',
      days: Number(rawFormData['Room Temperature'] as string),
    },
    {
      location: 'Fridge',
      days: Number(rawFormData['Fridge'] as string),
    },
  ].filter((info) => info.days !== null && info.days > 0);

  // Extract section order
  const instructionSectionOrder = instructionSections.map(
    (section) => section.id,
  );
  const ingredientSectionOrder = ingredientSections
    .map((s) => s.title)
    .filter((title) => title !== null);

  const user = await getUser();
  if (!user) {
    return { success: false, error: 'User not found' };
  }

  const supabase = await createClient();

  // Confirm the user may modify this recipe before touching it or its
  // children (ingredients, equipment, images), and get its image URL to compare
  const currentRecipe = await getModifiableRecipe(user, recipeId);

  if (!currentRecipe) {
    return { success: false, error: 'Recipe not found' };
  }

  const currentImageUrl = currentRecipe?.image_url || '';

  // Only upload if image has changed and is not already a Supabase URL
  // If the upload fails, keep the existing image rather than saving an
  // external URL that next/image can't render
  let image_url: string | null = imageUrlInput || null;
  let imageFailed = false;
  let newUploadUrl: string | null = null;
  if (
    imageFile ||
    (imageUrlInput &&
      imageUrlInput !== currentImageUrl &&
      !isAllowedImageUrl(imageUrlInput.trim()))
  ) {
    const uploadedUrl = imageFile
      ? await uploadImageFile(imageFile, recipeId)
      : await uploadImageFromUrl(imageUrlInput, recipeId);
    imageFailed = !uploadedUrl;
    newUploadUrl = uploadedUrl;
    image_url = uploadedUrl ?? currentImageUrl;
  }

  // The recipe, its ingredients (removed ones deleted, the rest upserted) and
  // its equipment are written together by the update_recipe database function,
  // in one transaction. Links to ingredients that won't exist after this save
  // are removed from all steps first.
  const { error } = await supabase.rpc('update_recipe', {
    p_recipe_id: recipeId,
    p_recipe: {
      name,
      instructions: cleanInstructionSections(
        unlinkUnsavedIngredients(instructionSections, ingredientSections),
      ),
      image_url,
      source_url,
      category_id,
      ingredient_section_order: ingredientSectionOrder,
      instruction_section_order: instructionSectionOrder,
      servings,
      storage,
      notes,
      meal_type_id,
      occasion_id,
    },
    p_ingredients: createIngredientsPayload(ingredientSections),
    p_equipment_ids: selectedEquipment.map((id) => parseInt(id, 10)),
  });

  // The save failed, so nothing points at the image we just uploaded. Remove
  // it so failed attempts (and retries) don't leave orphaned files behind.
  if (error && newUploadUrl) {
    await removeStoredImage(supabase, newUploadUrl);
  }

  if (error?.code === UNIQUE_VIOLATION) {
    return duplicateRecipeResponse(source_url);
  }

  if (error) {
    console.error(error);
    return {
      success: false,
      error: error.message ?? 'Failed to update recipe',
    };
  }

  // Remove the previous image from storage now that the recipe points to the
  // new one. Done only after the save succeeded, so a failed save never leaves
  // the recipe pointing at a deleted image.
  if ((image_url ?? '') !== currentImageUrl) {
    await removeStoredImage(supabase, currentImageUrl);
  }

  redirect(`/recipes/${recipeId}${imageFailed ? IMAGE_ERROR_QUERY : ''}`);
}

/**
 * Delete an image from the recipe-images bucket given its public URL. Ignores
 * URLs that aren't in our bucket; failures are logged, not thrown.
 */
async function removeStoredImage(
  supabase: Awaited<ReturnType<typeof createClient>>,
  imageUrl: string,
): Promise<void> {
  if (!imageUrl.includes('supabase.co')) return;
  const urlParts = imageUrl.split('/recipe-images/');
  if (urlParts.length !== 2) return;

  const { error } = await supabase.storage
    .from('recipe-images')
    .remove([urlParts[1].split('?')[0]]);

  if (error) {
    console.error('Error deleting image from storage:', error);
  }
}

/**
 * Mark a recipe as made or not made.
 */
export async function toggleRecipeMade(
  recipeId: string,
  made: boolean,
): Promise<void> {
  const user = await getUser();
  if (!user) {
    throw new Error('User not found');
  }
  if (!(await getModifiableRecipe(user, recipeId))) {
    throw new Error('Recipe not found');
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('recipe')
    .update({ made: made })
    .eq('id', recipeId)
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to toggle recipe made');
  }
}

/**
 * Bookmark or un-bookmark a recipe. Bookmarks belong to the recipe's owner, so
 * unlike made/rating this is not open to admins: toggling it on someone else's
 * recipe would change the owner's flag.
 */
export async function toggleRecipeBookmarked(
  recipeId: string,
  bookmarked: boolean,
): Promise<void> {
  const user = await getUser();
  if (!user) {
    throw new Error('User not found');
  }

  // One round trip: matching user_id in the update is the ownership check, so
  // no separate lookup is needed. If nothing matches, it isn't their recipe.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('recipe')
    .update({ bookmarked })
    .eq('id', recipeId)
    .eq('user_id', user.id)
    .select('id');

  if (error) {
    throw new Error(error.message ?? 'Failed to update recipe bookmark');
  }
  if (!data || data.length === 0) {
    throw new Error('Recipe not found');
  }

  revalidatePath('/');
}

/**
 * Update the rating of a recipe.
 */
export async function updateRecipeRating(
  recipeId: string,
  rating: number,
): Promise<void> {
  if (!Number.isInteger(rating) || rating < 0 || rating > 5) {
    throw new Error('Invalid rating');
  }

  const user = await getUser();
  if (!user) {
    throw new Error('User not found');
  }
  if (!(await getModifiableRecipe(user, recipeId))) {
    throw new Error('Recipe not found');
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('recipe')
    .update({ rating: rating })
    .eq('id', recipeId);

  if (error) {
    throw new Error(error?.message ?? 'Failed to update recipe rating');
  }
}

/**
 * Delete a recipe from the database.
 */
export async function deleteRecipe(recipeId: string): Promise<void> {
  const user = await getUser();
  if (!user) {
    throw new Error('User not found');
  }
  if (!(await getModifiableRecipe(user, recipeId))) {
    throw new Error('Recipe not found');
  }

  const supabase = await createClient();
  const { data: recipe, error: recipeError } = await supabase
    .from('recipe')
    .delete()
    .eq('id', recipeId)
    .select()
    .single();

  if (recipeError) {
    throw new Error(recipeError?.message ?? 'Failed to delete recipe');
  }

  const imageUrl = recipe?.image_url;

  if (imageUrl && imageUrl.includes('supabase.co')) {
    const urlParts = imageUrl.split('/recipe-images/');
    if (urlParts.length === 2) {
      const fileName = urlParts[1].split('?')[0];
      const { error: storageError } = await supabase.storage
        .from('recipe-images')
        .remove([fileName]);

      if (storageError) {
        console.error('Error deleting image from storage:', storageError);
      }
    }
  }

  redirect('/');
}
