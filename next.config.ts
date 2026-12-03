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
  },
};

export default nextConfig;
