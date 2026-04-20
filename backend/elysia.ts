import { Elysia } from 'elysia'
import { cors } from '@elysiajs/cors'
import { swagger } from '@elysiajs/swagger'
import { jwt } from '@elysiajs/jwt'
import { staticPlugin } from '@elysiajs/static'
import { userRoutes } from '@/backend/routes/users'
import { categoryRoutes } from '@/backend/routes/categories'
import { articleRoutes } from '@/backend/routes/articles'
import { mediaRoutes } from '@/backend/routes/media'
import { bannerRoutes } from '@/backend/routes/banners'
import { documentRoutes } from '@/backend/routes/documents'
import { ordinanceRoutes } from '@/backend/routes/ordinances'
import { notificationRoutes } from '@/backend/routes/notifications'
import { auditLogRoutes } from './routes/auditLogs'
import { errorHandler } from './middleware/error'
import { auditMiddleware } from './middleware/audit'

const isDev = process.env.NODE_ENV === 'development'

export const app = new Elysia()
  .use(cors({
    origin: process.env.NEXT_PUBLIC_FRONTEND_URL|| 'http://localhost:3000',
    credentials: true
  }))
  .use(jwt({
    name: 'jwt',
    secret: process.env.JWT_SECRET || 'super-secret-jwt-key'
  }))
  .onError(({ code, error, set, path }) => {
    console.error('Global error:', { code, path, error })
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
  // Everything under /api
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
            { name: 'Auth', description: 'Authentication endpoints' },
            { name: 'Personnel', description: 'Personnel management' },
            { name: 'Articles', description: 'News and announcements' },
            { name: 'Events', description: 'Event management' },
            { name: 'Services', description: 'Government services' },
            { name: 'Transparency', description: 'Transparency and accountability' },
            { name: 'Search', description: 'Search functionality' }
          ]
        }
      }))
    }

    return api
      .use(errorHandler)
      .use(auditMiddleware)
      // Public endpoints
      .get('/', () => ({
        message: 'SPC Website API',
        version: '1.0.0',
        timestamp: new Date().toISOString()
      }))
      .get('/health', () => ({
        status: 'healthy',
        timestamp: new Date().toISOString()
      }))
      .get('/status', () => ({
        api: 'SPC Website API',
        status: 'operational',
        version: '1.0.0',
        environment: process.env.NODE_ENV || 'development'
      }))
      // Feature routes
      .use(userRoutes)
      .use(categoryRoutes)
      .use(articleRoutes)
      .use(documentRoutes)
      .use(mediaRoutes)
      .use(bannerRoutes)
      .use(ordinanceRoutes)
      .use(notificationRoutes)
      .use(auditLogRoutes)
  })
  // Static assets
  .use(staticPlugin({
    assets: 'public',
    prefix: '/'
  }))
