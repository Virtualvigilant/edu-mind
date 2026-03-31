import { createClient } from '@supabase/supabase-js'

/**
 * Admin client using the Supabase service role key.
 * BYPASSES Row Level Security — only use in API route handlers, never client-side.
 * This key must NEVER be imported in any 'use client' component or exposed to the browser.
 */
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
)
