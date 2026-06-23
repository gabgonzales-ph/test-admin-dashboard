import { readFileSync } from 'fs'

// Load .env.local manually
try {
  const env = readFileSync('.env.local', 'utf8')
  for (const line of env.split('\n')) {
    const [key, ...rest] = line.split('=')
    if (key?.trim() && !key.startsWith('#')) {
      process.env[key.trim()] = rest.join('=').trim()
    }
  }
} catch {}

import { Pool } from 'pg'
import bcrypt from 'bcryptjs'
import { randomBytes } from 'crypto'
import { hashPassword } from '@better-auth/utils/password'

// ---------------------------------------------------------------------------
// Config — edit these before running
// ---------------------------------------------------------------------------
const ADMIN = {
  username:    'admin.test',
  password:    'admin.CMS@123103',
  name:        'Admin Test',
  email:       'admin.test@sanpablocity.gov.ph',
  role:        'admin',
  permissions: [
    'dashboard', 'banners', 'news', 'disclosure-portal',
    'downloadable-forms', 'publications', 'chatbot',
    'categories', 'activity-logs', 'user-management',
  ],
}
// ---------------------------------------------------------------------------

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }
    : false,
})

// Use better-auth's own hashPassword so params always match its verifier.
async function hashForBetterAuth(password: string): Promise<string> {
  return hashPassword(password)
}

async function main() {
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    // ---- 1. Upsert into ba_user (camelCase columns, quoted) ------------
    const baHash = await hashForBetterAuth(ADMIN.password)
    const now    = new Date().toISOString()
    const id     = randomBytes(16).toString('hex') // text PK

    const { rows: userRows } = await client.query(
      `INSERT INTO public.ba_user
         (id, name, email, username, role, permissions,
          "isActive", "emailVerified", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, true, true, $7, $7)
       ON CONFLICT (username) DO UPDATE SET
         name          = EXCLUDED.name,
         email         = EXCLUDED.email,
         role          = EXCLUDED.role,
         permissions   = EXCLUDED.permissions,
         "isActive"    = EXCLUDED."isActive",
         "updatedAt"   = EXCLUDED."updatedAt"
       RETURNING id`,
      [id, ADMIN.name, ADMIN.email, ADMIN.username,
       ADMIN.role, ADMIN.permissions, now]
    )

    const baUserId: string = userRows[0].id
    console.log(`✓ ba_user upserted  id=${baUserId}`)

    // ---- 2. Upsert credential into ba_account (no unique on providerId+accountId) --
    // Check manually then insert or update.
    const { rows: acctRows } = await client.query(
      `SELECT id FROM public.ba_account
       WHERE "providerId" = 'credential' AND "accountId" = $1`,
      [ADMIN.username]
    )

    if (acctRows.length > 0) {
      await client.query(
        `UPDATE public.ba_account SET password = $1, "updatedAt" = $2 WHERE id = $3`,
        [baHash, now, acctRows[0].id]
      )
    } else {
      const acctId = randomBytes(16).toString('hex')
      await client.query(
        `INSERT INTO public.ba_account
           (id, "userId", "accountId", "providerId", password, "createdAt", "updatedAt")
         VALUES ($1, $2, $3, 'credential', $4, $5, $5)`,
        [acctId, baUserId, ADMIN.username, baHash, now]
      )
    }
    console.log(`✓ ba_account upserted  (providerId=credential, accountId=${ADMIN.username})`)

    // ---- 3. Sync into user_accounts (your existing auth table) ---------
    // user_accounts middleware uses bcrypt — hash separately.
    const bcryptHash = await bcrypt.hash(ADMIN.password, 10)
    await client.query(
      `INSERT INTO public.user_accounts
         (username, password_hash, role, permissions, is_active, ba_user_id)
       VALUES ($1, $2, $3, $4, true, $5)
       ON CONFLICT (username) DO UPDATE SET
         password_hash = EXCLUDED.password_hash,
         role          = EXCLUDED.role,
         permissions   = EXCLUDED.permissions,
         is_active     = true,
         ba_user_id    = EXCLUDED.ba_user_id`,
      [ADMIN.username, bcryptHash, ADMIN.role, ADMIN.permissions, baUserId]
    )
    console.log(`✓ user_accounts upserted`)

    await client.query('COMMIT')
    console.log('\n✅ Admin created successfully.')
    console.log(`   Username : ${ADMIN.username}`)
    console.log(`   Password : ${ADMIN.password}`)
    console.log(`   Role     : ${ADMIN.role}`)
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('❌ Error — rolled back:', err)
    throw err
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch(() => process.exit(1))