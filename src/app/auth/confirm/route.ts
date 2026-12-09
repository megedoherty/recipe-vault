import { type EmailOtpType } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { type NextRequest } from 'next/server';

import { createClient } from '@/lib/supabase/server';

// Only allow same-site paths, so the link can't redirect to another origin.
// Resolving against our origin catches tricks like '/\\evil.com', which
// browsers treat as '//evil.com'.
function getSafeNext(requestedNext: string, origin: string) {
  if (
    !requestedNext.startsWith('/') ||
    /[\\\u0000-\u001f]/.test(requestedNext)
  ) {
    return '/';
  }
  const resolved = new URL(requestedNext, origin);
  return resolved.origin === origin
    ? `${resolved.pathname}${resolved.search}${resolved.hash}`
    : '/';
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const requestedNext = searchParams.get('next') ?? '/';
  const next = getSafeNext(requestedNext, origin);

  if (token_hash && type) {
    const supabase = await createClient();

    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    });
    if (!error) {
      // redirect user to specified redirect URL or root of app
      redirect(next);
    }
  }

  // redirect the user to an error page with some instructions
  redirect('/auth/auth-code-error');
}
