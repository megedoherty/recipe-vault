import type { NextConfig } from 'next';

import { getImageRemotePatterns } from './src/lib/utils/imageUrl';

const nextConfig: NextConfig = {
  experimental: {
    // Server Actions default to 1 MB, too small for recipe photos. Vercel caps
    // request bodies at 4.5 MB, so uploads are limited to 4 MB (plus form fields)
    serverActions: { bodySizeLimit: '4.5mb' },
  },
  images: {
    remotePatterns: getImageRemotePatterns(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ),
    // Recipe photos never change in place (each upload gets a new filename), so
    // cache transformations for 31 days to avoid re-transforming them
    minimumCacheTTL: 2678400,
    // Allowlists keep the number of generated variants per image small. Widths
    // cover our `sizes` breakpoints (cards: 25-100vw, detail: 33-100vw).
    qualities: [75],
    deviceSizes: [480, 640, 828, 1080, 1200],
    imageSizes: [256, 384],
  },
};

export default nextConfig;
