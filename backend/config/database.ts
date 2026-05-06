//admin-spc-website-main\backend\config\database.ts

import { createClient } from '@supabase/supabase-js'


// Crash early with a clear message if this file reaches the browser
if (typeof window !== 'undefined') {
  throw new Error('database.ts must only be used server-side. Check your imports.')
}

export const authenticatedSupabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    }
  }
)

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)