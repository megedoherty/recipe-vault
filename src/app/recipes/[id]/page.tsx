import { Metadata } from 'next';

import { getIngredientsForRecipeEdit } from '@/lib/supabase/queries/ingredients';
import {
  getRecipeForDisplay,
  getRecipeIngredientsForDisplay,
} from '@/lib/supabase/queries/recipes';
import { isRecipeOnShoppingList } from '@/lib/supabase/queries/shoppingList';
import { canModifyRecipe, getUser } from '@/lib/supabase/queries/user';

import CookingModeToggle from './components/CookingModeToggle/CookingModeToggle';
import ImageErrorToast from './components/ImageErrorToast/ImageErrorToast';
import IngredientsAndInstructionsSection from './components/IngredientsAndInstructionsSection/IngredientsAndInstructionsSection';
import RecipeHeader from './components/RecipeHeader/RecipeHeader';
import RecipeImageAndInfo from './components/RecipeImageAndInfo/RecipeImageAndInfo';
import { ServingsProvider } from './components/ServingsContext/ServingsContext';
import styles from './page.module.css';

export default async function RecipePage({
  params,
}: PageProps<'/recipes/[id]'>) {
  const { id } = await params;
  const userPromise = getUser();

  // Only logged-in users can use the shopping list, so skip the query otherwise
  const ingredientOptionsPromise = userPromise.then((user) =>
    user ? getIngredientsForRecipeEdit() : [],
  );
  const isOnShoppingListPromise = userPromise.then((user) =>
    user ? isRecipeOnShoppingList(id) : false,
  );
  const [
    recipe,
    ingredientSections,
    user,
    ingredientOptions,
    isOnShoppingList,
  ] = await Promise.all([
    getRecipeForDisplay(id),
    getRecipeIngredientsForDisplay(id),
    userPromise,
    ingredientOptionsPromise,
    isOnShoppingListPromise,
  ]);

  const ingredients = ingredientSections.flatMap(
    (section) => section.ingredients,
  );
  const scalableIngredients = ingredientSections.flatMap((section) =>
    section.ingredients.map(({ id, name, quantity }) => ({
      id,
      name,
      quantity,
      section: section.title,
    })),
  );
  const ingredientMap = Object.fromEntries(
    ingredients.map((ingredient) => [ingredient.id, ingredient]),
  );

  if (recipe === null) {
    return <div>Recipe not found</div>;
  }

  const { name, instructions, made, imageUrl, sourceUrl, rating, notes } =
    recipe;

  // Only the owner (or an admin) can edit; everyone else gets a read-only view
  const canEdit = canModifyRecipe(user, recipe.userId);

  // Bookmarks are the owner's alone, so admins editing another user's recipe
  // don't get the button
  const canBookmark = !!user && recipe.userId === user.id;

  return (
    <ServingsProvider
      baseServings={recipe.servings}
      ingredients={scalableIngredients}
    >
      <div className={styles.page}>
        <ImageErrorToast />
        <RecipeHeader
          recipeId={id}
          name={name}
          sourceUrl={sourceUrl}
          isLoggedIn={!!user}
          canEdit={canEdit}
          canBookmark={canBookmark}
          bookmarked={recipe.bookmarked}
          ingredients={ingredients}
          ingredientOptions={ingredientOptions}
          isOnShoppingList={isOnShoppingList}
        />
        <RecipeImageAndInfo
          category={recipe.category}
          equipment={recipe.equipment}
          servings={recipe.servings}
          storage={recipe.storage}
          occasion={recipe.occasion}
          imageUrl={imageUrl}
          name={name}
          mealType={recipe.mealType}
          recipeId={id}
          made={made}
          rating={rating}
          canEdit={canEdit}
        />
        <div className={styles.cookingMode}>
          <CookingModeToggle />
        </div>
        <IngredientsAndInstructionsSection
          ingredientSections={ingredientSections}
          instructions={instructions}
          ingredientMap={ingredientMap}
          containerClassName={styles.sectionContainer}
        />
        {notes && (
          <section className={`${styles.sectionContainer} ${styles.notes}`}>
            <h2>Notes</h2>
            {notes.split('\n').map((line, index) => {
              if (line.trim() === '') {
                return null;
              }
              return <p key={index}>{line}</p>;
            })}
          </section>
        )}
      </div>
    </ServingsProvider>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const recipe = await getRecipeForDisplay(id);

  return {
    title: `${recipe?.name ?? 'Recipe not found'} | Recipe Vault`,
  };
}
