'use server';

import { FETCH_USER_AGENT } from '@/constants';
import { getUser } from '@/lib/supabase/queries/user';
import { createClient } from '@/lib/supabase/server';
import { safeFetch } from '@/lib/utils/safeFetch';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
// Uploaded files travel in the Server Action request body, which Vercel caps
// at 4.5 MB (see bodySizeLimit in next.config.ts). Fetched URLs aren't affected.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

/**
 * Upload image bytes to the recipe-images bucket and return the public URL, or
 * null if the upload fails.
 */
async function uploadToBucket(
  bytes: Uint8Array,
  contentType: string,
  extension: string,
  recipeId: string,
): Promise<string | null> {
  const supabase = await createClient();
  const blob = new Blob([bytes as BlobPart], { type: contentType });

  // Timestamp keeps the public URL unique so browser/CDN caches don't serve a stale image
  const fileName = `${recipeId}-${Date.now()}.${extension}`;

  const { data, error } = await supabase.storage
    .from('recipe-images')
    .upload(fileName, blob, { contentType });

  if (error) {
    console.error('Error uploading image:', error);
    return null;
  }

  const { data: urlData } = supabase.storage
    .from('recipe-images')
    .getPublicUrl(data.path);

  return urlData.publicUrl;
}

/**
 * Upload an image file chosen by the user. Returns the public URL, or null if
 * the file is invalid or the upload fails.
 */
export async function uploadImageFile(
  file: File,
  recipeId: string,
): Promise<string | null> {
  if (!(await getUser())) {
    return null;
  }

  // Extension comes from our allowlist, never from the user's filename
  const contentType = file.type.toLowerCase();
  const extension = IMAGE_EXTENSIONS[contentType];
  if (!extension) {
    console.error(`Unsupported image type: ${contentType || 'unknown'}`);
    return null;
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    console.error('Image file is too large');
    return null;
  }

  try {
    return await uploadToBucket(
      new Uint8Array(await file.arrayBuffer()),
      contentType,
      extension,
      recipeId,
    );
  } catch (error) {
    console.error('Error processing image upload:', error);
    return null;
  }
}

export async function uploadImageFromUrl(
  imageUrl: string,
  recipeId: string,
): Promise<string | null> {
  if (!(await getUser())) {
    return null;
  }

  try {
    // Fetch the image (blocks internal addresses, caps size)
    const response = await safeFetch(imageUrl, {
      maxBytes: MAX_IMAGE_BYTES,
      timeoutMs: 10000,
      // Some sites 403 requests that have no User-Agent/Accept headers
      headers: {
        'User-Agent': FETCH_USER_AGENT,
        Accept: 'image/avif,image/webp,image/*,*/*;q=0.8',
      },
    });
    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Failed to fetch image: ${response.status}`);
    }

    // Only accept known image types; derive the extension from our own
    // allowlist rather than trusting the remote content type
    const contentType = String(response.headers['content-type'] ?? '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const extension = IMAGE_EXTENSIONS[contentType];
    if (!extension) {
      throw new Error(`Unsupported image type: ${contentType || 'unknown'}`);
    }
    return await uploadToBucket(
      new Uint8Array(response.body),
      contentType,
      extension,
      recipeId,
    );
  } catch (error) {
    console.error('Error processing image upload:', error);
    return null;
  }
}
