//admin-spc-website-main\backend\config\database.ts

import { createClient } from '@supabase/supabase-js'

// Strict server-side check
if (typeof window !== 'undefined') {
  throw new Error('database.ts (Admin) must only be used server-side.')
}

export const authenticatedSupabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!, // Sensitive key
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    }
  }
)