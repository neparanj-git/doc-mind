import { createBrowserClient } from "@supabase/ssr";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// Use the @supabase/ssr browser client (not plain @supabase/supabase-js).
// This writes the session to cookies instead of only localStorage, so
// middleware.ts and the server-side client (lib/supabase-server.ts) can
// both see the logged-in session on the very next request.
export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);
