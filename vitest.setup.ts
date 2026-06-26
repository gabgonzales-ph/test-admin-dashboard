// vitest.setup.ts
import { vi } from 'vitest'

// ── Env vars ────────────────────────────────────────────────────────────────
process.env.DATABASE_URL        = 'postgresql://mock:mock@localhost:5432/mock'
process.env.BETTER_AUTH_SECRET  = 'test-secret-32-characters-minimum!!'
process.env.BETTER_AUTH_URL     = 'http://localhost:3000'
process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000'
process.env.NODE_ENV            = 'test'

// ── Mock pg Pool ─────────────────────────────────────────────────────────────
vi.mock('pg', () => {
  const Pool = vi.fn().mockImplementation(() => ({
    query: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
    end:   vi.fn().mockResolvedValue(undefined),
    connect: vi.fn().mockResolvedValue({
      query:   vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
      release: vi.fn(),
    }),
  }))
  return { Pool, default: { Pool } }
})

// ── Mock kysely ───────────────────────────────────────────────────────────────
vi.mock('kysely', () => ({
  Kysely: vi.fn().mockImplementation(() => ({})),
  PostgresDialect: vi.fn(),
  sql: vi.fn(),
}))

// ── Mock @better-auth/kysely-adapter ────────────────────────────────────────
vi.mock('@better-auth/kysely-adapter', () => ({
  kyselyAdapter: vi.fn().mockReturnValue({ type: 'kysely' }),
}))

// ── Mock better-auth ─────────────────────────────────────────────────────────
vi.mock('better-auth', () => ({
  betterAuth: vi.fn().mockReturnValue({
    api: {
      getSession: vi.fn(),
      signInUsername: vi.fn(),
      signOut: vi.fn(),
    },
    $Infer: { Session: {} },
  }),
}))

vi.mock('better-auth/plugins', () => ({
  username:  vi.fn().mockReturnValue({ id: 'username' }),
  twoFactor: vi.fn().mockReturnValue({ id: 'two-factor' }),
}))

vi.mock('better-auth/plugins/two-factor', () => ({
  twoFactor: vi.fn().mockReturnValue({ id: 'two-factor' }),
}))

vi.mock('better-auth/react', () => ({
  createAuthClient: vi.fn().mockReturnValue({
    signIn:     { username: vi.fn() },
    signOut:    vi.fn(),
    useSession: vi.fn().mockReturnValue({ data: null, isPending: false }),
    getSession: vi.fn(),
    twoFactor:  { verifyTotp: vi.fn(), getTotpUri: vi.fn(), disable: vi.fn() },
  }),
}))

// ── Mock Supabase ─────────────────────────────────────────────────────────────
const mockSupabase = {
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  insert: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  delete: vi.fn().mockReturnThis(),
  upsert: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  neq: vi.fn().mockReturnThis(),
  ilike: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  range: vi.fn().mockReturnThis(),
  single: vi.fn().mockResolvedValue({ data: null, error: null }),
  maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
}

vi.mock('@/backend/config/database', () => ({
  authenticatedSupabase: mockSupabase,
  supabase: mockSupabase,
}))

// ── Mock bcryptjs ─────────────────────────────────────────────────────────────
vi.mock('bcryptjs', () => ({
  default: {
    hash:    vi.fn().mockResolvedValue('$2b$10$mockedhash'),
    compare: vi.fn().mockResolvedValue(true),
  },
  hash:    vi.fn().mockResolvedValue('$2b$10$mockedhash'),
  compare: vi.fn().mockResolvedValue(true),
}))

// ── Mock next/navigation ──────────────────────────────────────────────────────
vi.mock('next/navigation', () => ({
  useRouter:      vi.fn().mockReturnValue({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: vi.fn().mockReturnValue({ get: vi.fn().mockReturnValue(null) }),
}))

// ── Mock server-only ──────────────────────────────────────────────────────────
vi.mock('server-only', () => ({}))
