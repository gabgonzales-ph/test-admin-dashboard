// lib/auth.ts
import { betterAuth } from 'better-auth'
import { kyselyAdapter } from '@better-auth/kysely-adapter'
import { username } from 'better-auth/plugins'
import { twoFactor } from 'better-auth/plugins/two-factor'
import { Kysely, PostgresDialect } from 'kysely'
import { Pool } from 'pg'

const db = new Kysely<any>({
  dialect: new PostgresDialect({
    pool: new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    }),
  }),
})

export const auth = betterAuth({
  database: kyselyAdapter(db, { type: 'postgres' }),


  trustedOrigins:
    process.env.NODE_ENV === 'production'
      ? []
      : ['http://localhost:3001', 'http://192.168.19.43:3001'],

user: {
  modelName: 'ba_user',
  additionalFields: {
    username:         { type: 'string',  required: true,  unique: true },
    role:             { type: 'string',  required: true,  defaultValue: 'uploader' },
    permissions:      { type: 'string[]', required: true, defaultValue: [] },
    is_active:        { type: 'boolean', required: true,  defaultValue: true },
    twoFactorEnabled: { type: 'boolean', required: false, defaultValue: false },
    office: { type: "string", required: false, input: false },
  },
},
  session: {
    modelName: 'ba_session',
    expiresIn: 60 * 60 * 8,
    updateAge: 60 * 60,
    cookieCache: { enabled: true, maxAge: 60 * 5 },
  },

  account: {
    modelName: 'ba_account',
  },

  verification: {
    modelName: 'ba_verification',
  },

  emailAndPassword: { enabled: false },

  advanced: {
    cookiePrefix: 'spc',
    defaultCookieAttributes: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    },
  },

rateLimit: {
  enabled: true,
  window: 60,        // resets every 60s
  max: 100,           // generous — a refresh burns ~10, this survives ~10 refreshes/minute per key
  customRules: {
    '/sign-in/username': { window: 60 * 5, max: 10 }, // untouched — login stays strict
  },
},

  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 100,
    }),
twoFactor({
  issuer: 'SPC CMS',
  totpOptions: { period: 30, digits: 6 },
  skipVerificationForTrustedDevices: false,
  schema: {
    twoFactor: {
      modelName: 'ba_totp',
      fields: {
        userId:           'userId',
        secret:           'secret',
        backupCodes:      'backupCodes',
        enabled:          'enabled',
        verified:         'verified',
      },
    },
  },
}),
  ],

  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const pool = new Pool({
            connectionString: process.env.DATABASE_URL,
            ssl: { rejectUnauthorized: false },
          })
          try {
            await pool.query(
              'UPDATE public.user_accounts SET last_login = now() WHERE ba_user_id = $1',
              [session.userId],
            )
          } finally {
            await pool.end()
          }
          return { data: session }
        },
      },
    },
  },
})

export type Session = typeof auth.$Infer.Session
export type User    = typeof auth.$Infer.Session.user

export interface AuthUser {
  userId: number
  username: string
  role: string
  permissions: string[]
    office: string | null 
}