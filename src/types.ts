import { Json, Tables } from '@/lib/supabase/types';

import { storageLocations } from './constants';

////////////////////////////////////////////////////////////
// FE unique types
////////////////////////////////////////////////////////////

// A section of instructions, stored in the database as a JSON array
export interface InstructionSection {
  id: string;
  title: string | null;
  steps: Step[];
}

// Single step in an instruction section
export interface Step {
  text: string;
  id: string;
  ingredientIds?: string[];
}

export type StorageLocation = (typeof storageLocations)[number];

export interface StorageInfo {
  location: StorageLocation;
  days: number | null;
}

export function isStorageLocation(
  location: string,
): location is StorageLocation {
  return storageLocations.includes(location as StorageLocation);
}

// The type used when ingredients are grouped on the FE
type RecipeIngredientSectionBase<T> = {
  title: string | null;
  id: string; // UI only key
  ingredients: T[];
};

////////////////////////////////////////////////////////////
// Recipe types
////////////////////////////////////////////////////////////

// The type used when querying for a single recipe
export interface RecipeDisplayDb {
  user_id: string | null;
  name: string;
  image_url: string | null;
  source_url: string | null;
  rating: number | null;
  made: boolean;
  bookmarked: boolean;
  instructions: Json;
  instruction_section_order: Json;
  category: { name: string } | null;
  recipe_equipment: {
    equipment: {
      name: string;
    };
  }[];
  servings: number | null;
  storage: Json;
  notes: string | null;
  meal_type: {
    name: string | null;
  } | null;
  occasion: {
    name: string;
  } | null;
}

// The type used on the FE when displaying a single recipe
export interface RecipeDisplay {
  userId: string | null;
  name: string;
  made: boolean;
  bookmarked: boolean;
  imageUrl: string | null;
  sourceUrl: string | null;
  instructions: InstructionSection[];
  rating: number | null;
  category: string | null;
  equipment: string[];
  servings: number | null;
  storage: StorageInfo[];
  notes: string | null;
  mealType: string | null;
  occasion: string | null;
}

// The type used when displaying a list of recipes
export interface RecipeSummary {
  id: string;
  name: string;
  imageUrl: string | null;
  rating: number | null;
  made: boolean;
  bookmarked: boolean;
}

// The type used when querying for a recipe to edit it
export interface EditableRecipeDb {
  user_id: string | null;
  name: string;
  image_url: string | null;
  source_url: string | null;
  instructions: Json;
  instruction_section_order: Json;
  category_id: number | null;
  ingredient_section_order: Json;
  recipe_equipment: {
    equipment_id: number;
  }[];
  servings: number | null;
  storage: Json;
  notes: string | null;
  meal_type_id: number | null;
  occasion_id: number | null;
}

// The type used on the FE when editing a recipe
export interface EditableRecipe {
  name: string;
  imageUrl: string | null;
  sourceUrl: string | null;
  instructions: InstructionSection[];
  categoryId: number | null;
  equipmentIds: string[];
  servings: number | null;
  storage: StorageInfo[];
  notes: string | null;
  mealTypeId: number | null;
  occasionId: number | null;
}

// A saved recipe being edited, which has an owner (parsed recipes don't)
export interface SavedEditableRecipe extends EditableRecipe {
  userId: string | null;
}

/**
 * Intermediate type used on the FE when parsing a recipe from a URL
 * 1. Ingredients are combined for a convenient return
 * 2. Returns multiple images for user selection
 */
export interface ParsedRecipe {
  recipe: EditableRecipe;
  ingredients: RecipeIngredientSectionsEditable[];
  imageUrls: string[] | null;
}

// The type used on the FE when displaying the servings range
export interface ServingsRange {
  min: number;
  max: number;
}

////////////////////////////////////////////////////////////
// Recipe ingredient types
////////////////////////////////////////////////////////////

// The exact row that comes from the database
export type RecipeIngredientDb = Tables<'recipe_ingredient'>;

// The type used when querying for a single recipe's ingredients
export interface RecipeIngredientDisplayDb {
  id: string;
  name: string;
  quantity: string | null;
  position: number;
  section: string | null;
  ingredient_id: number | null;
  ingredient: { name: string; category: string | null } | null;
}

// The type used on the FE when displaying a single recipe's ingredients
export interface RecipeIngredientDisplay {
  id: string;
  name: string;
  quantity: string | null;
  normalizedIngredientId: number | null;
  normalizedIngredientName: string | null;
  category: string;
}
export type RecipeIngredientSections =
  RecipeIngredientSectionBase<RecipeIngredientDisplay>;

// The type used when querying for a single recipe's ingredients to edit it
export interface RecipeEditableIngredientDb {
  id: string;
  name: string;
  quantity: string | null;
  position: number;
  section: string | null;
  ingredient_id: number | null;
}

// The type used on the FE when editing a single recipe's ingredients
export interface RecipeEditableIngredient {
  id: string;
  name: string;
  quantity: string | null;
  section: string | null;
  ingredientId: string | null;
}
export type RecipeIngredientSectionsEditable =
  RecipeIngredientSectionBase<RecipeEditableIngredient>;

////////////////////////////////////////////////////////////
// Shopping list types
////////////////////////////////////////////////////////////

// The type used when querying for the current user's shopping list items
export interface ShoppingListItemDb {
  id: string;
  recipe_id: string | null;
  recipe_name: string | null;
  name: string;
  quantity: string | null;
  normalized_ingredient_id: number | null;
  purchased: boolean;
  // Absent from shared-list RPC output created before notes existed
  note?: string | null;
  // Absent from the shared-list RPC, which doesn't return it
  created_at?: string;
  ingredient: { name: string; category: string } | null;
}

// A shared list the current user saved to open again later
export interface FollowedShoppingList {
  token: string;
  // ISO timestamp of when it was saved
  savedAt: string;
}

// The type used on the FE for a single shopping list item
export interface ShoppingListItem {
  id: string;
  recipeId: string | null;
  recipeName: string | null;
  name: string;
  quantity: string | null;
  normalizedIngredientId: number | null;
  normalizedIngredientName: string | null;
  category: string;
  purchased: boolean;
  note: string | null;
  // Rows from one add share this timestamp. Null on shared lists.
  createdAt: string | null;
}

// Per-recipe grouped view of the shopping list (one group per recipe, or
// "Manually Added" for items with no recipeId)
export interface ShoppingListByRecipe {
  recipeId: string | null;
  recipeName: string;
  items: ShoppingListItem[];
  // How many separate times this recipe was added (1 when unknown)
  addCount: number;
}

// Combined view of the shopping list: one group per normalized ingredient
// (or per raw name when there's no normalizedIngredientId match)
export interface CombinedShoppingListItem {
  groupKey: string;
  name: string;
  category: string;
  quantity: number | null;
  unit: string | null;
  purchased: boolean;
  // Note shared by the rows in this line (saved on every row; see groupCombined)
  note: string | null;
  sourceItemIds: string[];
  lines: string[];
}

////////////////////////////////////////////////////////////
// Category types
////////////////////////////////////////////////////////////

export type Category = Tables<'category'>;

////////////////////////////////////////////////////////////
// Ingredient types
////////////////////////////////////////////////////////////

// The type used when querying for all the ingredients
export interface IngredientDb {
  id: string;
  name: string;
  category: string;
  parentId: string;
}

// The type used on the FE for all the ingredients to edit a recipe
export interface IngredientForRecipeEdit {
  id: string;
  name: string;
  category: string;
}

// The type used on the FE when searching for ingredients
export interface IngredientForSearch {
  id: string;
  name: string;
  category: string;
  childrenIds: string[];
  parentIds: string[];
  depth: number;
}

////////////////////////////////////////////////////////////
// Equipment types
////////////////////////////////////////////////////////////

export type EquipmentDb = Tables<'equipment'>;
export interface Equipment {
  id: string;
  name: string;
}

////////////////////////////////////////////////////////////
// Meal type types
////////////////////////////////////////////////////////////

export type MealType = Tables<'meal_type'>;

////////////////////////////////////////////////////////////
// Occasion types
////////////////////////////////////////////////////////////

export type Occasion = Tables<'occasion'>;
