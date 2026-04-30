import { createClient } from '@supabase/supabase-js'

// This uses ONLY public variables, making it safe for the browser
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)