// backend/elysia.ts

import 'server-only'
import { Elysia } from 'elysia'
import { cors } from '@elysiajs/cors'
import { swagger } from '@elysiajs/swagger'
import { staticPlugin } from '@elysiajs/static'
import { userRoutes } from '@/backend/routes/users'
import { categoryRoutes } from '@/backend/routes/categories'
import { articleRoutes } from '@/backend/routes/articles'
import { mediaRoutes } from '@/backend/routes/media'
import { bannerRoutes } from '@/backend/routes/banners'
import { documentRoutes } from '@/backend/routes/documents'
import { disclosureRoutes } from '@/backend/routes/disclosure'
import { notificationRoutes } from '@/backend/routes/notifications'
import { auditLogRoutes } from './routes/auditLogs'
import { publicationRoutes } from '@/backend/routes/publications'
import { chatRoutes } from '@/backend/routes/chat'
import { errorHandler, AppError } from './middleware/error'  // FIX — import AppError
import { auditMiddleware } from './middleware/audit'
import { authenticatedSupabase } from '@/backend/config/database'
import { formsRoutes } from './routes/forms'

// FIX #2 — jwt import removed from this file.
// jwt is registered exclusively inside authMiddleware (middleware/auth.ts).
// Registering it here as well created a second plugin instance with the same
// name:'jwt', causing scope conflicts where token verification could silently
// return false. authMiddleware owns jwt — this file doesn't need it.

const isDev = process.env.NODE_ENV === 'development'

export const app = new Elysia()
  .use(errorHandler)
  .use(cors({
    origin: [
      'http://localhost:3000',
      'http://localhost:3001',
      process.env.FRONTEND_URL || 'http://localhost:3000',
    ],
    credentials: true
  }))

  // ROOT ERROR HANDLER
  // Catches anything that bubbles up past the per-route errorHandler plugin.
  // FIX — AppError MUST be checked with instanceof BEFORE the switch.
  // Elysia's error `code` for a thrown AppError is 'VALIDATION_ERROR' (our
  // custom string), which doesn't match any case in the switch → falls to
  // default → set.status = 500 regardless of the actual AppError.statusCode.
  // Result was: throwValidationError('Username already exists') → 500 instead of 400.
  .onError(({ code, error, set, path }) => {
    console.error('Global error caught in elysia.ts:', { code, path, error })

    // Check AppError first — before the switch — so typed errors get their
    // correct HTTP status code instead of always returning 500.
    if (error instanceof AppError) {
      set.status = error.statusCode
      return {
        success: false,
        error: {
          code:    error.code,
          message: error.message,
          ...(error.details !== undefined && { details: error.details })
        }
      }
    }

    switch (code) {
      case 'NOT_FOUND':
        set.status = 404
        return {
          success: false,
          error: { code: 'API_NOT_FOUND', message: `Route not found: ${path}` }
        }
      case 'VALIDATION':
        set.status = 400
        return {
          success: false,
          error: { code: 'VALIDATION_ERROR', message: error.message, path }
        }
      case 'PARSE':
        set.status = 400
        return {
          success: false,
          error: { code: 'PARSE_ERROR', message: 'Invalid JSON payload', path }
        }
      default:
        set.status = 500
        return {
          success: false,
          error: { code: 'INTERNAL_ERROR', message: 'Internal server error', path }
        }
    }
  })

  .group('/api', (api) => {
    if (isDev) {
      api.use(swagger({
        path: '/docs',
        documentation: {
          info: {
            title: 'SPC Official Website API',
            version: '1.0.0',
            description: 'Complete API for SPC Official Website'
          },
          servers: [{ url: '/api', description: 'API Base Path' }],
          tags: [
            { name: 'Auth',         description: 'Authentication endpoints' },
            { name: 'Personnel',    description: 'Personnel management' },
            { name: 'Articles',     description: 'News and announcements' },
            { name: 'Events',       description: 'Event management' },
            { name: 'Services',     description: 'Government services' },
            { name: 'Transparency', description: 'Transparency and accountability' },
            { name: 'Search',       description: 'Search functionality' },
            { name: 'Chatbot',      description: 'Chatbot FAQs and services' },
          ]
        }
      }))
    }

    // NOTE: /test-audit exposes a raw insert with a hardcoded user_id:1.
    // Remove this endpoint before deploying to production.
    api.get('/test-audit', async () => {
      const { data, error, status } = await authenticatedSupabase
        .from('audit_log')
        .insert({
          user_id:     1,
          action:      'TEST',
          entity_type: 'test',
          entity_id:   null,
          changes:     { test: true },
          created_at:  new Date().toISOString()
        })
        .select()

      console.log('[TEST] Insert result:', { data, error, status })
      return { data, error, status }
    })

    return api
      .use(auditMiddleware)
      .get('/', () => ({
        message:   'SPC Website API',
        version:   '1.0.0',
        timestamp: new Date().toISOString()
      }))
      .get('/health', () => ({
        status:    'healthy',
        timestamp: new Date().toISOString()
      }))
      .get('/status', () => ({
        api:         'SPC Website API',
        status:      'operational',
        version:     '1.0.0',
        environment: process.env.NODE_ENV || 'development'
      }))
      .use(userRoutes)
      .use(categoryRoutes)
      .use(articleRoutes)
      .use(documentRoutes)
      .use(mediaRoutes)
      .use(bannerRoutes)
      .use(disclosureRoutes)
      .use(publicationRoutes)
      .use(notificationRoutes)
      .use(auditLogRoutes)
      .use(chatRoutes)
      .use(formsRoutes)
  })
  .use(staticPlugin({
    assets: 'public',
    prefix: '/'
  }))