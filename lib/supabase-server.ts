import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

/**
 * Creates a Supabase client for use inside Route Handlers / Server Components.
 * It reads the user's auth cookies (set by the browser client on login/signup),
 * so every query runs "as" that user and Row Level Security scopes data
 * automatically to their own rows.
 */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Route Handlers can write cookies; Server Components cannot.
            // Middleware already refreshes the session cookie on every request,
            // so it's safe to ignore this in read-only contexts.
          }
        },
      },
    }
  );
}

/**
 * Convenience helper: returns the authenticated user for the current request,
 * or null if there isn't one. Use this at the top of every protected API route.
 */
export async function getAuthedUser() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { supabase, user: null };
  }

  return { supabase, user };
}
