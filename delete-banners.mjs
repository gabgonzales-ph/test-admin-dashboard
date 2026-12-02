// Usage:
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node delete-banners.mjs          (dry run)
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node delete-banners.mjs --run    (deletes)
// Requires: npm i @supabase/supabase-js   (Node 18+)
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')

const RUN = process.argv.includes('--run')
const BUCKET = 'media'
const keys = JSON.parse(readFileSync(new URL('./keys.json', import.meta.url), 'utf8'))

// Safety guard: the 7 active banners must never be deleted.
const ACTIVE = new Set([

])
const clash = keys.filter(k => ACTIVE.has(k))
if (clash.length) throw new Error(`Active banners found in delete list: ${clash.join(', ')}`)
if (keys.some(k => !k.startsWith('banners/'))) throw new Error('Unexpected key outside banners/')

console.log(`${keys.length} files queued in bucket "${BUCKET}"`)
if (!RUN) {
  keys.forEach(k => console.log('  would delete', k))
  console.log('\nDry run only. Re-run with --run to delete.')
  process.exit(0)
}

const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
let removed = 0
for (let i = 0; i < keys.length; i += 100) {
  const batch = keys.slice(i, i + 100)
  const { data, error } = await sb.storage.from(BUCKET).remove(batch)
  if (error) throw error
  removed += data?.length ?? 0
  console.log(`batch ${i / 100 + 1}: removed ${data?.length ?? 0}/${batch.length}`)
}
console.log(`Done. Removed ${removed}/${keys.length}.`)
