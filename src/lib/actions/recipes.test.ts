/** @jest-environment node */
import { revalidatePath } from 'next/cache';

import { uploadImageFile, uploadImageFromUrl } from '@/lib/actions/images';
import { findRecipeBySourceUrl } from '@/lib/supabase/queries/recipes';
import { getUser } from '@/lib/supabase/queries/user';
import { createClient } from '@/lib/supabase/server';
import { InstructionSection, RecipeIngredientSectionsEditable } from '@/types';

import {
  addRecipe,
  deleteRecipe,
  toggleRecipeBookmarked,
  toggleRecipeMade,
  updateRecipe,
  updateRecipeRating,
} from './recipes';
import { createSupabaseMock, QueryResult } from './testUtils';

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
// The real redirect throws to halt rendering, so mimic that
jest.mock('next/navigation', () => ({
  redirect: jest.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));
jest.mock('@/lib/actions/images', () => ({
  uploadImageFromUrl: jest.fn(),
  uploadImageFile: jest.fn(),
}));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/supabase/queries/recipes', () => ({
  findRecipeBySourceUrl: jest.fn(),
}));
jest.mock('@/lib/supabase/queries/user', () => ({
  ...jest.requireActual('@/lib/supabase/queries/user'),
  getUser: jest.fn(),
}));

const SUPABASE_URL = 'https://proj.supabase.co';
const imageUrl = (file: string) =>
  `${SUPABASE_URL}/storage/v1/object/public/recipe-images/${file}`;

const mockGetUser = getUser as jest.Mock;
const mockUpload = uploadImageFromUrl as jest.Mock;
const mockUploadFile = uploadImageFile as jest.Mock;
const photo = (size = 3) =>
  new File([new Uint8Array(size)], 'pic.jpg', { type: 'image/jpeg' });
const mockFindBySourceUrl = findRecipeBySourceUrl as jest.Mock;

const USER = { id: 'user-1', app_metadata: {} };
const OTHER_USER = { id: 'user-2', app_metadata: {} };
const ADMIN = { id: 'admin-1', app_metadata: { role: 'admin' } };

type Supabase = ReturnType<typeof createSupabaseMock>;

const setup = (
  tables: Record<string, QueryResult[]> = {},
  user: { id: string; app_metadata?: Record<string, unknown> } | null = USER,
  rpc: Record<string, QueryResult> = {},
) => {
  const remove = jest.fn().mockResolvedValue({ error: null });
  const supabase = createSupabaseMock({
    user,
    tables,
    rpc,
    storage: { from: jest.fn(() => ({ remove })) },
  });
  (createClient as jest.Mock).mockResolvedValue(supabase);
  mockGetUser.mockResolvedValue(user);
  mockFindBySourceUrl.mockResolvedValue(null);
  return { supabase, remove };
};

/** The builder for `table` on which `method` was called. */
const builderFor = (supabase: Supabase, table: string, method: string) =>
  supabase.builders[table]?.find((b) => b[method].mock.calls.length > 0);

/** The arguments of the first `rpc(fn)` call. */
const rpcArgs = (supabase: Supabase, fn: string) => {
  const calls = supabase.rpc.mock.calls as unknown as [
    string,
    Record<string, unknown>,
  ][];
  return calls.find(([name]) => name === fn)?.[1] ?? {};
};

const redirectTo = (url: string) => `NEXT_REDIRECT:${url}`;

const makeFormData = (fields: Record<string, string> = {}, file?: File) => {
  const data = new FormData();
  const all: Record<string, string> = {
    recipeName: 'Pancakes',
    sourceUrl: 'https://example.com/pancakes',
    imageUrl: '',
    categoryId: '2',
    servings: '4',
    notes: 'Serve warm',
    mealTypeId: '3',
    occasionId: '',
    'Room Temperature': '0',
    Fridge: '5',
    ...fields,
  };
  Object.entries(all).forEach(([key, value]) => data.set(key, value));
  if (file) data.set('imageFile', file);
  return data;
};

const ingredientSections = (): RecipeIngredientSectionsEditable[] => [
  {
    id: 's1',
    title: 'Batter',
    ingredients: [
      {
        id: 'a',
        name: 'Flour',
        quantity: '1 cup',
        section: 'Batter',
        ingredientId: '10',
      },
      {
        id: 'b',
        name: '   ',
        quantity: null,
        section: 'Batter',
        ingredientId: null,
      },
    ],
  },
  {
    id: 's2',
    title: null,
    ingredients: [
      {
        id: 'c',
        name: 'Milk',
        quantity: null,
        section: null,
        ingredientId: null,
      },
    ],
  },
];

const instructionSections = (): InstructionSection[] => [
  {
    id: 'i1',
    title: null,
    steps: [
      { id: 'st1', text: 'Mix', ingredientIds: ['a', 'b', 'gone'] },
      { id: 'st2', text: '   ' },
    ],
  },
  { id: 'i2', title: 'Empty', steps: [{ id: 'st3', text: '' }] },
];

describe('recipe actions', () => {
  let consoleError: jest.SpyInstance;
  let originalSupabaseUrl: string | undefined;

  beforeAll(() => {
    originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = SUPABASE_URL;
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
  });

  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation();
    mockUpload.mockReset();
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  describe('addRecipe', () => {
    const run = (
      formFields: Record<string, string> = {},
      equipment: string[] = ['1', '2'],
      file?: File,
    ) =>
      addRecipe(
        ingredientSections(),
        instructionSections(),
        equipment,
        null,
        makeFormData(formFields, file),
      );

    const rpcOk = { create_recipe: { data: 'new-id' } };

    it('fails when signed out', async () => {
      const { supabase } = setup({}, null, rpcOk);

      await expect(run()).resolves.toEqual({
        success: false,
        error: 'User not found',
      });
      expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it('rejects a URL the user already imported, linking to the existing recipe', async () => {
      const { supabase } = setup({}, USER, rpcOk);
      mockFindBySourceUrl.mockResolvedValue({ id: 'old-id', name: 'Pancakes' });

      await expect(run()).resolves.toEqual({
        success: false,
        error: 'You already have a recipe from this URL',
        existingId: 'old-id',
        existingName: 'Pancakes',
      });
      expect(mockFindBySourceUrl).toHaveBeenCalledWith(
        'https://example.com/pancakes',
      );
      expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it('stores a normalized source URL, and null when blank', async () => {
      const { supabase } = setup({}, USER, rpcOk);

      await expect(
        run({ sourceUrl: ' https://Example.com/pancakes/?utm_source=x#top ' }),
      ).rejects.toThrow(redirectTo('/recipes/new-id'));

      expect(rpcArgs(supabase, 'create_recipe').p_recipe).toEqual(
        expect.objectContaining({ source_url: 'https://example.com/pancakes' }),
      );

      const blank = setup({}, USER, rpcOk);
      mockFindBySourceUrl.mockClear();
      await expect(run({ sourceUrl: '' })).rejects.toThrow(
        redirectTo('/recipes/new-id'),
      );
      expect(mockFindBySourceUrl).not.toHaveBeenCalled();
      expect(rpcArgs(blank.supabase, 'create_recipe').p_recipe).toEqual(
        expect.objectContaining({ source_url: null }),
      );
    });

    it('maps a unique violation to the duplicate error with the existing id', async () => {
      setup({}, USER, {
        create_recipe: { error: { code: '23505', message: 'dup' } },
      });
      // Not found by the pre-check (race), but found once the insert collides
      mockFindBySourceUrl
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'old-id', name: 'Pancakes' });

      await expect(run()).resolves.toEqual({
        success: false,
        error: 'You already have a recipe from this URL',
        existingId: 'old-id',
        existingName: 'Pancakes',
      });
    });

    it('omits the existing id when it cannot be found', async () => {
      setup({}, USER, {
        create_recipe: { error: { code: '23505', message: 'dup' } },
      });

      await expect(run()).resolves.toEqual({
        success: false,
        error: 'You already have a recipe from this URL',
      });
    });

    it('creates the recipe, ingredients and equipment in one call, then redirects', async () => {
      const { supabase } = setup({}, USER, rpcOk);

      await expect(run()).rejects.toThrow(redirectTo('/recipes/new-id'));

      expect(supabase.rpc).toHaveBeenCalledTimes(1);
      expect(rpcArgs(supabase, 'create_recipe')).toEqual({
        // No user_id: the function takes it from the session
        p_recipe: {
          name: 'Pancakes',
          category_id: 2,
          source_url: 'https://example.com/pancakes',
          image_url: null,
          // Empty steps/sections are dropped; links to unsaved ingredients are removed
          instructions: [
            {
              id: 'i1',
              title: null,
              steps: [{ id: 'st1', text: 'Mix', ingredientIds: ['a'] }],
            },
          ],
          ingredient_section_order: ['Batter', null],
          instruction_section_order: ['i1', 'i2'],
          servings: 4,
          // Zero-day locations are filtered out
          storage: [{ location: 'Fridge', days: 5 }],
          notes: 'Serve warm',
          meal_type_id: 3,
          occasion_id: null,
        },
        // Nameless ingredients are skipped; positions are per section. The
        // function sets recipe_id.
        p_ingredients: [
          {
            id: 'a',
            name: 'Flour',
            quantity: '1 cup',
            section: 'Batter',
            ingredient_id: 10,
            position: 0,
          },
          {
            id: 'c',
            name: 'Milk',
            quantity: null,
            section: null,
            ingredient_id: null,
            position: 0,
          },
        ],
        p_equipment_ids: [1, 2],
      });
      // Nothing is written outside the function
      expect(supabase.from).not.toHaveBeenCalled();
      expect(mockUpload).not.toHaveBeenCalled();
    });

    it('sends an empty equipment list when none is selected', async () => {
      const { supabase } = setup({}, USER, rpcOk);

      await expect(run({}, [])).rejects.toThrow(redirectTo('/recipes/new-id'));

      expect(rpcArgs(supabase, 'create_recipe').p_equipment_ids).toEqual([]);
    });

    it('stores null ids for blank category and meal type, and keeps both storage locations', async () => {
      const { supabase } = setup({}, USER, rpcOk);

      await expect(
        run({
          categoryId: '',
          mealTypeId: '',
          occasionId: '9',
          'Room Temperature': '2',
        }),
      ).rejects.toThrow(redirectTo('/recipes/new-id'));

      expect(rpcArgs(supabase, 'create_recipe').p_recipe).toEqual(
        expect.objectContaining({
          category_id: null,
          meal_type_id: null,
          occasion_id: 9,
          storage: [
            { location: 'Room Temperature', days: 2 },
            { location: 'Fridge', days: 5 },
          ],
        }),
      );
    });

    it('returns the database error when the create fails', async () => {
      setup({}, USER, {
        create_recipe: { error: { message: 'insert failed' } },
      });

      await expect(run()).resolves.toEqual({
        success: false,
        error: 'insert failed',
      });
      expect(mockUpload).not.toHaveBeenCalled();
    });

    it('returns a default error when no recipe id comes back', async () => {
      setup({}, USER, { create_recipe: { data: null } });

      await expect(run()).resolves.toEqual({
        success: false,
        error: 'Failed to create recipe',
      });
      expect(mockUpload).not.toHaveBeenCalled();
    });

    it('keeps an image that is already in our storage without re-uploading', async () => {
      const { supabase } = setup({}, USER, rpcOk);
      const existing = imageUrl('mine.jpg');

      await expect(run({ imageUrl: existing })).rejects.toThrow(
        redirectTo('/recipes/new-id'),
      );

      expect(rpcArgs(supabase, 'create_recipe').p_recipe).toEqual(
        expect.objectContaining({ image_url: existing }),
      );
      expect(mockUpload).not.toHaveBeenCalled();
    });

    it('uploads an external image after saving and updates the recipe', async () => {
      const { supabase } = setup({}, USER, rpcOk);
      mockUpload.mockResolvedValue(imageUrl('uploaded.jpg'));

      await expect(
        run({ imageUrl: 'https://example.com/pic.jpg' }),
      ).rejects.toThrow(redirectTo('/recipes/new-id'));

      expect(mockUpload).toHaveBeenCalledWith(
        'https://example.com/pic.jpg',
        'new-id',
      );
      const update = builderFor(supabase, 'recipe', 'update');
      expect(update?.update).toHaveBeenCalledWith({
        image_url: imageUrl('uploaded.jpg'),
      });
      expect(update?.eq).toHaveBeenCalledWith('id', 'new-id');
    });

    it('uploads a chosen image file after saving, ignoring the URL field', async () => {
      const { supabase } = setup({}, USER, rpcOk);
      const file = photo();
      mockUploadFile.mockResolvedValue(imageUrl('file.jpg'));

      await expect(
        run({ imageUrl: 'https://example.com/pic.jpg' }, ['1'], file),
      ).rejects.toThrow(redirectTo('/recipes/new-id'));

      expect(mockUploadFile).toHaveBeenCalledWith(file, 'new-id');
      expect(mockUpload).not.toHaveBeenCalled();
      expect(
        builderFor(supabase, 'recipe', 'update')?.update,
      ).toHaveBeenCalledWith({
        image_url: imageUrl('file.jpg'),
      });
    });

    it('ignores a kept file when the URL is the selected image', async () => {
      setup({}, USER, rpcOk);
      mockUpload.mockResolvedValue(imageUrl('url.jpg'));

      await expect(
        run(
          { imageUrl: 'https://example.com/pic.jpg', imageSource: 'url' },
          ['1'],
          photo(),
        ),
      ).rejects.toThrow(redirectTo('/recipes/new-id'));

      expect(mockUploadFile).not.toHaveBeenCalled();
      expect(mockUpload).toHaveBeenCalledWith(
        'https://example.com/pic.jpg',
        'new-id',
      );
    });

    it('treats an empty file input as no file', async () => {
      setup({}, USER, rpcOk);

      await expect(run({}, ['1'], photo(0))).rejects.toThrow(
        redirectTo('/recipes/new-id'),
      );

      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it('flags an image error when the file upload fails', async () => {
      setup({}, USER, rpcOk);
      mockUploadFile.mockResolvedValue(null);

      await expect(run({}, ['1'], photo())).rejects.toThrow(
        redirectTo('/recipes/new-id?imageError=1'),
      );
    });

    it('flags an image error in the redirect when the upload fails', async () => {
      const { supabase } = setup({}, USER, rpcOk);
      mockUpload.mockResolvedValue(null);

      await expect(
        run({ imageUrl: 'https://example.com/pic.jpg' }),
      ).rejects.toThrow(redirectTo('/recipes/new-id?imageError=1'));

      expect(builderFor(supabase, 'recipe', 'update')).toBeUndefined();
    });
  });

  describe('updateRecipe', () => {
    /** The recipe as it is in the database before the update. */
    const arrange = ({
      current = {},
      user = USER,
      rpc = { update_recipe: { data: 'r1' } },
    }: {
      current?: Record<string, unknown> | null;
      user?: { id: string; app_metadata?: Record<string, unknown> } | null;
      rpc?: Record<string, QueryResult>;
    } = {}) =>
      setup(
        {
          recipe: [
            {
              data: current && {
                image_url: null,
                user_id: 'user-1',
                ...current,
              },
            },
          ],
        },
        user,
        rpc,
      );

    const run = (
      formFields: Record<string, string> = {},
      equipment: string[] = ['4'],
      file?: File,
    ) =>
      updateRecipe(
        'r1',
        ingredientSections(),
        instructionSections(),
        equipment,
        null,
        makeFormData(formFields, file),
      );

    it('returns the duplicate error with the existing id when the new URL is taken', async () => {
      arrange({
        rpc: { update_recipe: { error: { code: '23505', message: 'dup' } } },
      });
      mockFindBySourceUrl.mockResolvedValue({ id: 'other-id', name: 'Pie' });

      await expect(run()).resolves.toEqual({
        success: false,
        error: 'You already have a recipe from this URL',
        existingId: 'other-id',
        existingName: 'Pie',
      });
    });

    it('fails when signed out', async () => {
      const { supabase } = arrange({ user: null });

      await expect(run()).resolves.toEqual({
        success: false,
        error: 'User not found',
      });
      expect(supabase.from).not.toHaveBeenCalled();
      expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it("refuses to modify someone else's recipe", async () => {
      const { supabase } = arrange({ current: { user_id: 'user-2' } });

      await expect(run()).resolves.toEqual({
        success: false,
        error: 'Recipe not found',
      });
      expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it('refuses when the recipe does not exist', async () => {
      const { supabase } = arrange({ current: null });

      await expect(run()).resolves.toEqual({
        success: false,
        error: 'Recipe not found',
      });
      expect(supabase.rpc).not.toHaveBeenCalled();
    });

    it("lets an admin modify someone else's recipe", async () => {
      arrange({ current: { user_id: 'user-2' }, user: ADMIN });

      await expect(run()).rejects.toThrow(redirectTo('/recipes/r1'));
    });

    it('saves the recipe, ingredients and equipment in one call', async () => {
      const { supabase } = arrange();

      await expect(run()).rejects.toThrow(redirectTo('/recipes/r1'));

      expect(supabase.rpc).toHaveBeenCalledTimes(1);
      expect(rpcArgs(supabase, 'update_recipe')).toEqual({
        p_recipe_id: 'r1',
        p_recipe: {
          name: 'Pancakes',
          instructions: [
            {
              id: 'i1',
              title: null,
              steps: [{ id: 'st1', text: 'Mix', ingredientIds: ['a'] }],
            },
          ],
          image_url: null,
          source_url: 'https://example.com/pancakes',
          category_id: 2,
          ingredient_section_order: ['Batter'],
          instruction_section_order: ['i1', 'i2'],
          servings: 4,
          storage: [{ location: 'Fridge', days: 5 }],
          notes: 'Serve warm',
          meal_type_id: 3,
          occasion_id: null,
        },
        // Ingredients missing from this list are deleted by the function
        p_ingredients: [
          {
            id: 'a',
            name: 'Flour',
            quantity: '1 cup',
            section: 'Batter',
            ingredient_id: 10,
            position: 0,
          },
          {
            id: 'c',
            name: 'Milk',
            quantity: null,
            section: null,
            ingredient_id: null,
            position: 0,
          },
        ],
        p_equipment_ids: [4],
      });

      // Only the ownership lookup touches a table directly
      expect(Object.keys(supabase.builders)).toEqual(['recipe']);
    });

    it('sends an empty equipment list when none is selected', async () => {
      const { supabase } = arrange();

      await expect(run({}, [])).rejects.toThrow(redirectTo('/recipes/r1'));

      expect(rpcArgs(supabase, 'update_recipe').p_equipment_ids).toEqual([]);
    });

    describe('images', () => {
      it('does not upload or touch storage when the image is unchanged', async () => {
        const current = imageUrl('same.jpg');
        const { remove } = arrange({ current: { image_url: current } });

        await expect(run({ imageUrl: current })).rejects.toThrow(
          redirectTo('/recipes/r1'),
        );

        expect(mockUpload).not.toHaveBeenCalled();
        expect(remove).not.toHaveBeenCalled();
      });

      it('uploads a new external image and removes the previous one from storage', async () => {
        const { supabase, remove } = arrange({
          current: { image_url: `${imageUrl('old.jpg')}?v=1` },
        });
        mockUpload.mockResolvedValue(imageUrl('new.jpg'));

        await expect(
          run({ imageUrl: 'https://example.com/pic.jpg' }),
        ).rejects.toThrow(redirectTo('/recipes/r1'));

        expect(mockUpload).toHaveBeenCalledWith(
          'https://example.com/pic.jpg',
          'r1',
        );
        expect(rpcArgs(supabase, 'update_recipe').p_recipe).toEqual(
          expect.objectContaining({ image_url: imageUrl('new.jpg') }),
        );
        expect(supabase.storage.from).toHaveBeenCalledWith('recipe-images');
        expect(remove).toHaveBeenCalledWith(['old.jpg']);
      });

      it('uploads a chosen file even when the URL is unchanged and removes the previous image', async () => {
        const current = imageUrl('old.jpg');
        const file = photo();
        const { supabase, remove } = arrange({
          current: { image_url: current },
        });
        mockUploadFile.mockResolvedValue(imageUrl('file.jpg'));

        await expect(run({ imageUrl: current }, ['4'], file)).rejects.toThrow(
          redirectTo('/recipes/r1'),
        );

        expect(mockUploadFile).toHaveBeenCalledWith(file, 'r1');
        expect(mockUpload).not.toHaveBeenCalled();
        expect(rpcArgs(supabase, 'update_recipe').p_recipe).toEqual(
          expect.objectContaining({ image_url: imageUrl('file.jpg') }),
        );
        expect(remove).toHaveBeenCalledWith(['old.jpg']);
      });

      it('ignores a kept file when the URL is the selected image', async () => {
        const current = imageUrl('old.jpg');
        arrange({ current: { image_url: current } });

        await expect(
          run({ imageUrl: current, imageSource: 'url' }, ['4'], photo()),
        ).rejects.toThrow(redirectTo('/recipes/r1'));

        expect(mockUploadFile).not.toHaveBeenCalled();
        expect(mockUpload).not.toHaveBeenCalled();
      });

      it('keeps the current image and flags an error when the upload fails', async () => {
        const current = imageUrl('old.jpg');
        const { supabase, remove } = arrange({
          current: { image_url: current },
        });
        mockUpload.mockResolvedValue(null);

        await expect(
          run({ imageUrl: 'https://example.com/pic.jpg' }),
        ).rejects.toThrow(redirectTo('/recipes/r1?imageError=1'));

        expect(rpcArgs(supabase, 'update_recipe').p_recipe).toEqual(
          expect.objectContaining({ image_url: current }),
        );
        expect(remove).not.toHaveBeenCalled();
      });

      it('accepts an image URL that is already in our storage without uploading', async () => {
        const next = imageUrl('other.jpg');
        const { supabase } = arrange();

        await expect(run({ imageUrl: next })).rejects.toThrow(
          redirectTo('/recipes/r1'),
        );

        expect(mockUpload).not.toHaveBeenCalled();
        expect(rpcArgs(supabase, 'update_recipe').p_recipe).toEqual(
          expect.objectContaining({ image_url: next }),
        );
      });

      it('removes the previous stored image when the image is cleared', async () => {
        const { supabase, remove } = arrange({
          current: { image_url: imageUrl('old.jpg') },
        });

        await expect(run({ imageUrl: '' })).rejects.toThrow(
          redirectTo('/recipes/r1'),
        );

        expect(rpcArgs(supabase, 'update_recipe').p_recipe).toEqual(
          expect.objectContaining({ image_url: null }),
        );
        expect(remove).toHaveBeenCalledWith(['old.jpg']);
      });

      it('does not try to remove an image that is not in our storage', async () => {
        const { remove } = arrange({
          current: { image_url: 'https://example.com/old.jpg' },
        });

        await expect(run({ imageUrl: '' })).rejects.toThrow(
          redirectTo('/recipes/r1'),
        );

        expect(remove).not.toHaveBeenCalled();
      });

      it('still saves when removing the old image fails', async () => {
        const { remove } = arrange({
          current: { image_url: imageUrl('old.jpg') },
        });
        remove.mockResolvedValue({ error: { message: 'gone' } });

        await expect(run({ imageUrl: '' })).rejects.toThrow(
          redirectTo('/recipes/r1'),
        );

        expect(consoleError).toHaveBeenCalledWith(
          'Error deleting image from storage:',
          { message: 'gone' },
        );
      });

      it('keeps the previous stored image when the save fails', async () => {
        const { remove } = arrange({
          current: { image_url: imageUrl('old.jpg') },
          rpc: { update_recipe: { error: { message: 'update failed' } } },
        });

        await expect(run({ imageUrl: '' })).resolves.toEqual({
          success: false,
          error: 'update failed',
        });

        expect(remove).not.toHaveBeenCalled();
      });

      it('deletes the newly uploaded image, not the old one, when the save fails', async () => {
        const { remove } = arrange({
          current: { image_url: imageUrl('old.jpg') },
          rpc: { update_recipe: { error: { code: '23505', message: 'dup' } } },
        });
        mockUpload.mockResolvedValue(imageUrl('new.jpg'));

        await run({ imageUrl: 'https://example.com/pic.jpg' });

        expect(remove).toHaveBeenCalledTimes(1);
        expect(remove).toHaveBeenCalledWith(['new.jpg']);
      });
    });

    describe('errors', () => {
      it('returns the database error when the update fails', async () => {
        arrange({
          rpc: { update_recipe: { error: { message: 'update failed' } } },
        });

        await expect(run()).resolves.toEqual({
          success: false,
          error: 'update failed',
        });
      });

      it('surfaces a rolled-back ingredient failure from the function', async () => {
        arrange({
          rpc: {
            update_recipe: {
              error: { message: 'Ingredient does not belong to this recipe' },
            },
          },
        });

        await expect(run()).resolves.toEqual({
          success: false,
          error: 'Ingredient does not belong to this recipe',
        });
      });
    });
  });

  describe('toggleRecipeMade', () => {
    const tables = (
      overrides: Record<string, QueryResult[]> = {},
    ): Record<string, QueryResult[]> => ({
      recipe: [
        { data: { image_url: null, user_id: 'user-1' } },
        { data: { id: 'r1' } },
      ],
      ...overrides,
    });

    it('throws when signed out', async () => {
      setup(tables(), null);

      await expect(toggleRecipeMade('r1', true)).rejects.toThrow(
        'User not found',
      );
    });

    it("throws for someone else's recipe", async () => {
      const { supabase } = setup(tables(), OTHER_USER);

      await expect(toggleRecipeMade('r1', true)).rejects.toThrow(
        'Recipe not found',
      );
      expect(builderFor(supabase, 'recipe', 'update')).toBeUndefined();
    });

    it('updates the made flag', async () => {
      const { supabase } = setup(tables());

      await expect(toggleRecipeMade('r1', true)).resolves.toBeUndefined();

      const update = builderFor(supabase, 'recipe', 'update');
      expect(update?.update).toHaveBeenCalledWith({ made: true });
      expect(update?.eq).toHaveBeenCalledWith('id', 'r1');
    });

    it('throws the database error message', async () => {
      setup(
        tables({
          recipe: [
            { data: { image_url: null, user_id: 'user-1' } },
            { error: { message: 'boom' } },
          ],
        }),
      );

      await expect(toggleRecipeMade('r1', false)).rejects.toThrow('boom');
    });

    it('throws a default message when nothing is returned', async () => {
      setup(
        tables({
          recipe: [
            { data: { image_url: null, user_id: 'user-1' } },
            { data: null },
          ],
        }),
      );

      await expect(toggleRecipeMade('r1', false)).rejects.toThrow(
        'Failed to toggle recipe made',
      );
    });
  });

  describe('toggleRecipeBookmarked', () => {
    it('throws when signed out', async () => {
      setup({}, null);

      await expect(toggleRecipeBookmarked('r1', true)).rejects.toThrow(
        'User not found',
      );
    });

    it("updates only the owner's recipe and revalidates the home page", async () => {
      const { supabase } = setup({ recipe: [{ data: [{ id: 'r1' }] }] });

      await expect(toggleRecipeBookmarked('r1', true)).resolves.toBeUndefined();

      const builder = supabase.builders.recipe[0];
      expect(builder.update).toHaveBeenCalledWith({ bookmarked: true });
      expect(builder.eq).toHaveBeenCalledWith('id', 'r1');
      expect(builder.eq).toHaveBeenCalledWith('user_id', 'user-1');
      expect(revalidatePath).toHaveBeenCalledWith('/');
    });

    it("does not let an admin bookmark someone else's recipe", async () => {
      // The user_id filter matches nothing for a non-owner, admin or not
      setup({ recipe: [{ data: [] }] }, ADMIN);

      await expect(toggleRecipeBookmarked('r1', true)).rejects.toThrow(
        'Recipe not found',
      );
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('throws when no data is returned', async () => {
      setup({ recipe: [{ data: null }] });

      await expect(toggleRecipeBookmarked('r1', true)).rejects.toThrow(
        'Recipe not found',
      );
    });

    it('throws the database error message', async () => {
      setup({ recipe: [{ error: { message: 'boom' } }] });

      await expect(toggleRecipeBookmarked('r1', true)).rejects.toThrow('boom');
      expect(revalidatePath).not.toHaveBeenCalled();
    });
  });

  describe('updateRecipeRating', () => {
    const tables = (
      second: QueryResult = {},
    ): Record<string, QueryResult[]> => ({
      recipe: [{ data: { image_url: null, user_id: 'user-1' } }, second],
    });

    it.each([-1, 6, 2.5, NaN])(
      'rejects the invalid rating %p',
      async (rating) => {
        const { supabase } = setup(tables());

        await expect(updateRecipeRating('r1', rating)).rejects.toThrow(
          'Invalid rating',
        );
        expect(supabase.from).not.toHaveBeenCalled();
      },
    );

    it('throws when signed out', async () => {
      setup(tables(), null);

      await expect(updateRecipeRating('r1', 3)).rejects.toThrow(
        'User not found',
      );
    });

    it("throws for someone else's recipe", async () => {
      setup(tables(), OTHER_USER);

      await expect(updateRecipeRating('r1', 3)).rejects.toThrow(
        'Recipe not found',
      );
    });

    it.each([0, 3, 5])('saves a rating of %i', async (rating) => {
      const { supabase } = setup(tables());

      await expect(updateRecipeRating('r1', rating)).resolves.toBeUndefined();

      const update = builderFor(supabase, 'recipe', 'update');
      expect(update?.update).toHaveBeenCalledWith({ rating });
      expect(update?.eq).toHaveBeenCalledWith('id', 'r1');
    });

    it('throws the database error message', async () => {
      setup(tables({ error: { message: 'boom' } }));

      await expect(updateRecipeRating('r1', 3)).rejects.toThrow('boom');
    });
  });

  describe('deleteRecipe', () => {
    const tables = (
      deleted: QueryResult = { data: { image_url: null } },
    ): Record<string, QueryResult[]> => ({
      recipe: [{ data: { image_url: null, user_id: 'user-1' } }, deleted],
    });

    it('throws when signed out', async () => {
      setup(tables(), null);

      await expect(deleteRecipe('r1')).rejects.toThrow('User not found');
    });

    it("throws for someone else's recipe", async () => {
      const { supabase } = setup(tables(), OTHER_USER);

      await expect(deleteRecipe('r1')).rejects.toThrow('Recipe not found');
      expect(builderFor(supabase, 'recipe', 'delete')).toBeUndefined();
    });

    it('deletes the recipe and redirects home', async () => {
      const { supabase, remove } = setup(tables());

      await expect(deleteRecipe('r1')).rejects.toThrow(redirectTo('/'));

      expect(builderFor(supabase, 'recipe', 'delete')?.eq).toHaveBeenCalledWith(
        'id',
        'r1',
      );
      expect(remove).not.toHaveBeenCalled();
    });

    it('throws the database error message', async () => {
      setup(tables({ error: { message: 'boom' } }));

      await expect(deleteRecipe('r1')).rejects.toThrow('boom');
    });

    it("also removes the recipe's stored image", async () => {
      const { remove } = setup(
        tables({ data: { image_url: `${imageUrl('pic.jpg')}?t=1` } }),
      );

      await expect(deleteRecipe('r1')).rejects.toThrow(redirectTo('/'));

      expect(remove).toHaveBeenCalledWith(['pic.jpg']);
    });

    it('leaves images hosted elsewhere alone', async () => {
      const { remove } = setup(
        tables({ data: { image_url: 'https://example.com/pic.jpg' } }),
      );

      await expect(deleteRecipe('r1')).rejects.toThrow(redirectTo('/'));

      expect(remove).not.toHaveBeenCalled();
    });

    it('still redirects when removing the image fails', async () => {
      const { remove } = setup(
        tables({ data: { image_url: imageUrl('pic.jpg') } }),
      );
      remove.mockResolvedValue({ error: { message: 'gone' } });

      await expect(deleteRecipe('r1')).rejects.toThrow(redirectTo('/'));

      expect(consoleError).toHaveBeenCalledWith(
        'Error deleting image from storage:',
        { message: 'gone' },
      );
    });
  });
});
