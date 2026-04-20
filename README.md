# SPC Admin Dashboard - Complete Documentation

## Table of Contents
1. [Project Overview](#project-overview)
2. [Tech Stack](#tech-stack)
3. [Architecture](#architecture)
4. [Prerequisites](#prerequisites)
5. [Installation & Setup](#installation--setup)
6. [Project Structure](#project-structure)
7. [Database Schema](#database-schema)
8. [API Documentation](#api-documentation)
9. [Authentication & Authorization](#authentication--authorization)
10. [Key Features](#key-features)
11. [Development Workflow](#development-workflow)
12. [Deployment](#deployment)
13. [Troubleshooting](#troubleshooting)

---

## Project Overview

The SPC Official Website is a full-stack web application built for government content management. It provides a comprehensive CMS for managing articles, categories, media, documents, ordinances, and other civic content with role-based access control.

**Key Capabilities:**
- Content management (articles, events, services)
- Media and document management
- Category hierarchy management
- Transparency section (ordinances, budgets, reports)
- Role-based access control (Admin, Publisher, Uploader)
- Audit logging for all actions
- Public and authenticated API endpoints

---

## Tech Stack

### Frontend
- **Framework**: Next.js 14+ (App Router)
- **Language**: TypeScript
- **UI Library**: React 18+
- **Styling**: Tailwind CSS
- **Animations**: Framer Motion
- **State Management**: React Hooks (useState, useCallback)
- **HTTP Client**: Fetch API with custom hooks
- **Markdown**: ReactMarkdown with remark-gfm
- **Visualization**: ReactFlow (for category tree visualization)

### Backend
- **Runtime**: Bun (JavaScript runtime)
- **Framework**: Elysia.js
- **Language**: TypeScript
- **Database**: Supabase (PostgreSQL)
- **Authentication**: JWT (JSON Web Tokens) via @elysiajs/jwt
- **Password Hashing**: bcryptjs
- **Validation**: Zod schemas
- **API Documentation**: Swagger (development mode)

### Infrastructure
- **Database**: Supabase PostgreSQL
- **File Storage**: Supabase Storage
- **Hosting**: Next.js compatible (Vercel, custom Node.js server)
- **CORS**: @elysiajs/cors

### Development Tools
- **Package Manager**: npm/yarn/bun
- **Code Quality**: TypeScript strict mode
- **API Testing**: Swagger UI (dev mode)

---

## Architecture

### Architecture Pattern
The application follows a **monolithic architecture** with clear separation between frontend and backend:

```
┌─────────────────────────────────────────┐
│         Next.js Frontend (App)          │
│   - React Components                    │
│   - Custom Hooks (useApi)               │
│   - Context Providers (AuthContext)     │
└──────────────┬──────────────────────────┘
               │
               │ HTTP/REST API
               │
┌──────────────▼──────────────────────────┐
│      Elysia.js Backend API              │
│   - Routes (users, articles, etc.)      │
│   - Middleware (auth, audit, error)     │
│   - Schemas (Zod validation)            │
└──────────────┬──────────────────────────┘
               │
               │ Supabase Client
               │
┌──────────────▼──────────────────────────┐
│         Supabase Database               │
│   - PostgreSQL Tables                   │
│   - Storage Buckets                     │
│   - Row Level Security (RLS)            │
└─────────────────────────────────────────┘
```

### API Architecture
- **RESTful API** design
- **Unified response format** for all endpoints
- **Centralized error handling** middleware
- **JWT-based authentication** with role-based access control
- **Audit logging** for all sensitive operations

### Frontend Architecture
- **Server Components** and **Client Components** (Next.js App Router)
- **Custom React Hooks** for API interactions (`hooks/useApi.ts`)
- **Context API** for global state (authentication)
- **Component-based** architecture with Framer Motion animations

---

## Prerequisites

Before setting up the project, ensure you have the following installed:

1. **Bun** (v1.0.0+) - JavaScript runtime
   ```bash
   curl -fsSL https://bun.sh/install | bash
   ```

2. **Node.js** (v18+) - For Next.js
   ```bash
   # Check version
   node --version
   ```

3. **Supabase Account** - For database and storage
   - Sign up at [supabase.com](https://supabase.com)
   - Create a new project

4. **Git** - Version control
   ```bash
   git --version
   ```

---

## Installation & Setup

### 1. Clone the Repository
```bash
git clone <repository-url>
cd spc-website
```

### 2. Install Dependencies
```bash
# Using bun (recommended)
bun install

# OR using npm
npm install

# OR using yarn
yarn install
```

### 3. Environment Configuration

Create a `.env.local` file in the root directory:

```env
# Frontend URL
NEXT_PUBLIC_FRONTEND_URL=http://localhost:3000

# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-service-role-key

# JWT Secret (generate a strong random string)
JWT_SECRET=your-super-secret-jwt-key-here

# Node Environment
NODE_ENV=development
```

**Important Notes:**
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` should be your **service role key** (for backend operations)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` is for public, unauthenticated operations
- Generate a strong `JWT_SECRET` using: `openssl rand -base64 32`

### 4. Database Setup

#### Option A: Using Supabase Dashboard
1. Go to your Supabase project dashboard
2. Navigate to **SQL Editor**
3. Execute the database schema (see [Database Schema](#database-schema) section)

#### Option B: Using Supabase CLI
```bash
# Install Supabase CLI
npm install -g supabase

# Initialize
supabase init

# Link to your project
supabase link --project-ref your-project-ref

# Run migrations (if you have migration files)
supabase db push
```

### 5. Create Storage Buckets

In Supabase Dashboard:
1. Go to **Storage**
2. Create the following buckets:
   - `articles` - For article images
   - `media` - For general media files
   - `documents` - For document uploads
   - `banners` - For banner images

3. Set bucket policies (make public if needed):
```sql
-- Example: Make articles bucket publicly readable
CREATE POLICY "Public Access"
ON storage.objects FOR SELECT
USING (bucket_id = 'articles');
```

### 6. Create Initial Admin User

Run this SQL in Supabase SQL Editor:
```sql
-- Create admin user (password: 'admin123' - CHANGE THIS!)
INSERT INTO user_accounts (username, password_hash, role, is_active)
VALUES (
  'admin',
  '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 
  'admin',
  true
);
```

**Security Note:** Change the default password immediately after first login!

### 7. Start Development Server

```bash
# Using bun (recommended)
bun dev

# OR using npm
npm run dev

# OR using yarn
yarn dev
```

The application will be available at `http://localhost:3000`

### 8. Access Swagger API Documentation (Development Only)

Visit: `http://localhost:3000/api/docs`

---

## Project Structure

```
spc-website/
├── app/                          # Next.js App Router
│   ├── api/                      # API route handlers
│   │   └── [[...routes]]/        # Catch-all API routes
│   │       └── route.ts          # Routes Elysia to Next.js
│   ├── (auth)/                   # Auth-related pages
│   ├── (public)/                 # Public pages
│   └── layout.tsx                # Root layout
│
├── backend/                      # Backend API (Elysia.js)
│   ├── config/                   # Configuration
│   │   └── database.ts           # Supabase client setup
│   ├── middleware/               # Express-style middleware
│   │   ├── auth.ts               # JWT authentication
│   │   ├── audit.ts              # Audit logging
│   │   └── error.ts              # Error handling
│   ├── routes/                   # API route handlers
│   │   ├── users.ts              # User management
│   │   ├── articles.ts           # Articles CRUD
│   │   ├── categories.ts         # Categories CRUD
│   │   ├── media.ts              # Media management
│   │   ├── documents.ts          # Document management
│   │   ├── ordinances.ts         # Ordinances CRUD
│   │   ├── notifications.ts      # Notifications
│   │   └── auditLogs.ts          # Audit log viewing
│   ├── schemas/                  # Zod validation schemas
│   │   ├── index.ts              # Schema exports
│   │   ├── users.ts              # User schemas
│   │   ├── articles.ts           # Article schemas
│   │   ├── categories.ts         # Category schemas
│   │   └── transparency/         # Transparency schemas
│   ├── utils/                    # Utility functions
│   │   ├── response.ts           # Response formatters
│   │   └── helpers.ts            # Helper functions
│   └── elysia.ts                 # Main Elysia app setup
│
├── components/                   # React components
│   ├── CategoriesSection.tsx     # Category management UI
│   ├── CategoryTreeVisualization.tsx  # Tree view
│   ├── NewsSection.tsx           # Article management UI
│   ├── MarkdownEditor.tsx        # Markdown editor
│   └── RoleBasedAccess.tsx       # RBAC components
│
├── context/                      # React Context providers
│   └── AuthContext.tsx           # Authentication context
│
├── hooks/                        # Custom React hooks
│   └── useApi.ts                 # API interaction hooks
│
├── lib/                          # Shared libraries
│   ├── auth.ts                   # JWT verification
│   └── supabase-upload.ts        # File upload utilities
│
├── public/                       # Static assets
│
├── .env.local                    # Environment variables (git-ignored)
├── package.json                  # Dependencies
├── tsconfig.json                 # TypeScript configuration
├── tailwind.config.ts            # Tailwind CSS configuration
└── next.config.js                # Next.js configuration
```

### Key Directories Explained

#### `/backend`
Contains the entire backend API built with Elysia.js. This includes route handlers, middleware, validation schemas, and database configuration.

#### `/app`
Next.js 14 App Router structure. The `api/[[...routes]]` directory catches all API requests and forwards them to the Elysia backend.

#### `/hooks`
Custom React hooks for API interactions. The main hook pattern provides:
- State management (loading, error, data)
- Automatic error handling
- Response pagination support

#### `/components`
Reusable React components with Framer Motion animations and Tailwind styling.

#### `/context`
React Context providers for global state management, primarily authentication.

---

## Database Schema

### Core Tables

#### `user_accounts`
User authentication and profile information.
```sql
CREATE TABLE user_accounts (
  user_id SERIAL PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) DEFAULT 'uploader' CHECK (role IN ('admin', 'publisher', 'uploader')),
  is_active BOOLEAN DEFAULT true,
  last_login TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

#### `categories`
Hierarchical category structure.
```sql
CREATE TABLE categories (
  category_id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  parent_category_id INTEGER REFERENCES categories(category_id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

#### `articles`
News articles and content.
```sql
CREATE TABLE articles (
  article_id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) UNIQUE NOT NULL,
  excerpt TEXT,
  body TEXT,
  featured_media_id INTEGER REFERENCES media(media_id) ON DELETE SET NULL,
  author_id INTEGER REFERENCES user_accounts(user_id) ON DELETE SET NULL,
  category_id INTEGER REFERENCES categories(category_id) ON DELETE SET NULL,
  status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'review', 'published', 'archived')),
  published_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

#### `media`
Media file management.
```sql
CREATE TABLE media (
  media_id SERIAL PRIMARY KEY,
  file_path VARCHAR(500) NOT NULL,
  media_type VARCHAR(20) CHECK (media_type IN ('image', 'video', 'audio')),
  caption TEXT,
  uploaded_by INTEGER REFERENCES user_accounts(user_id),
  related_article_id INTEGER REFERENCES articles(article_id) ON DELETE CASCADE,
  related_event_id INTEGER REFERENCES events(event_id) ON DELETE CASCADE,
  related_banner_id INTEGER REFERENCES banners(banner_id) ON DELETE CASCADE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

#### `documents`
Document management.
```sql
CREATE TABLE documents (
  document_id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_type VARCHAR(50),
  uploaded_by INTEGER REFERENCES user_accounts(user_id),
  related_article_id INTEGER REFERENCES articles(article_id) ON DELETE SET NULL,
  related_service_id INTEGER REFERENCES services(service_id) ON DELETE SET NULL,
  related_event_id INTEGER REFERENCES events(event_id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

#### `audit_logs`
System audit trail.
```sql
CREATE TABLE audit_logs (
  log_id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES user_accounts(user_id),
  action VARCHAR(50) NOT NULL,
  entity_type VARCHAR(50),
  entity_id INTEGER,
  changes JSONB,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);
```

#### `ordinances` (Transparency)
Local ordinances and legislation.
```sql
CREATE TABLE ordinances (
  ordinance_id SERIAL PRIMARY KEY,
  number VARCHAR(50) UNIQUE NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  date_passed DATE,
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'repealed')),
  file_path VARCHAR(500),
  uploaded_by INTEGER REFERENCES user_accounts(user_id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

#### `notifications`
User notification system.
```sql
CREATE TABLE notifications (
  notification_id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES user_accounts(user_id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  message TEXT,
  type VARCHAR(50),
  is_read BOOLEAN DEFAULT false,
  related_entity VARCHAR(50),
  related_id INTEGER,
  created_at TIMESTAMP DEFAULT NOW()
);
```

### Indexes for Performance
```sql
-- User lookups
CREATE INDEX idx_users_username ON user_accounts(username);
CREATE INDEX idx_users_role ON user_accounts(role);

-- Article queries
CREATE INDEX idx_articles_slug ON articles(slug);
CREATE INDEX idx_articles_status ON articles(status);
CREATE INDEX idx_articles_category ON articles(category_id);
CREATE INDEX idx_articles_published ON articles(published_at);

-- Category hierarchy
CREATE INDEX idx_categories_parent ON categories(parent_category_id);
CREATE INDEX idx_categories_slug ON categories(slug);

-- Audit logs
CREATE INDEX idx_audit_user ON audit_logs(user_id);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_created ON audit_logs(created_at);

-- Media relationships
CREATE INDEX idx_media_article ON media(related_article_id);
CREATE INDEX idx_media_uploaded ON media(uploaded_by);
```

---

## API Documentation

### Base URL
```
http://localhost:3000/api
```

### Response Format

All API responses follow this structure:

**Success Response:**
```json
{
  "success": true,
  "data": { ... },
  "message": "Operation successful",
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 100,
    "totalPages": 10,
    "hasNext": true,
    "hasPrevious": false
  }
}
```

**Error Response:**
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable error message",
    "details": { ... }
  }
}
```

### Authentication

Most endpoints require JWT authentication. Include the token in the request:

**Header:**
```
Authorization: Bearer <your-jwt-token>
```

**Cookie (automatically set on login):**
```
token=<your-jwt-token>
```

### Key Endpoints

#### Authentication
- `POST /api/users/login` - Login user
- `POST /api/users/logout` - Logout user (protected)
- `GET /api/users/me` - Get current user info (protected)

#### Users (Admin only)
- `GET /api/users` - List all users
- `POST /api/users` - Create new user
- `PATCH /api/users/:id` - Update user
- `DELETE /api/users/:id` - Delete user
- `PATCH /api/users/:id/reset-password` - Reset user password

#### Articles
- `GET /api/articles/public` - Get published articles (public)
- `GET /api/articles` - Get all articles (protected)
- `GET /api/articles/:id` - Get single article
- `POST /api/articles` - Create article (protected)
- `PATCH /api/articles/:id` - Update article (protected)
- `PATCH /api/articles/:id/status` - Update article status (protected)
- `DELETE /api/articles/:id` - Delete article (protected)

#### Categories
- `GET /api/categories` - Get all categories
- `GET /api/categories/root` - Get root categories
- `GET /api/categories/tree` - Get hierarchical tree
- `POST /api/categories` - Create category (protected)
- `PATCH /api/categories/:id` - Update category (protected)
- `DELETE /api/categories/:id` - Delete category (protected)

#### Media
- `GET /api/media` - List media files
- `GET /api/media/:id` - Get single media
- `POST /api/media` - Upload media (protected)
- `PATCH /api/media/:id` - Update media (protected)
- `DELETE /api/media/:id` - Delete media (protected)

#### Documents
- `GET /api/documents` - List documents
- `POST /api/documents` - Upload document (protected)
- `DELETE /api/documents/:id` - Delete document (protected)

#### Ordinances
- `GET /api/ordinances/public` - Get active ordinances (public)
- `GET /api/ordinances` - Get all ordinances (protected)
- `POST /api/ordinances` - Create ordinance (protected)
- `PATCH /api/ordinances/:id` - Update ordinance (protected)
- `DELETE /api/ordinances/:id` - Delete ordinance (protected)

#### Notifications
- `GET /api/notifications` - Get user notifications (protected)
- `PATCH /api/notifications/:id/read` - Mark as read (protected)
- `DELETE /api/notifications/:id` - Delete notification (protected)

#### Audit Logs (Admin only)
- `GET /api/audit-logs` - Get audit logs with filters

### Example API Calls

#### Login
```bash
curl -X POST http://localhost:3000/api/users/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "admin",
    "password": "admin123"
  }'
```

#### Create Article
```bash
curl -X POST http://localhost:3000/api/articles \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{
    "title": "New Article",
    "slug": "new-article",
    "excerpt": "Article excerpt",
    "body": "Article body content",
    "category_id": 1
  }'
```

#### Get Categories Tree
```bash
curl http://localhost:3000/api/categories/tree
```

---

## Authentication & Authorization

### Authentication Flow

1. **Login**: User submits credentials to `/api/users/login`
2. **Verification**: Backend validates credentials against database
3. **Token Generation**: JWT token is created with user information
4. **Token Storage**: Token is stored in:
   - HTTP-only cookie (server-side)
   - localStorage (client-side)
5. **Subsequent Requests**: Token is included in Authorization header
6. **Token Verification**: Middleware verifies token on protected routes

### JWT Payload Structure
```typescript
{
  userId: number;
  username: string;
  role: 'admin' | 'publisher' | 'uploader';
  iat: number;  // Issued at
  exp: number;  // Expiration
}
```

### Role-Based Access Control (RBAC)

#### Role Hierarchy
1. **Admin** - Full system access
   - User management
   - All content operations
   - System configuration
   - Audit log access

2. **Publisher** - Content management
   - Create/edit/delete articles
   - Manage categories
   - Upload media and documents
   - Cannot manage users

3. **Uploader** - Limited content access
   - Upload media and documents
   - View content
   - Cannot create articles or categories

### Middleware Chain

```typescript
// Protected route example
app.use(authMiddleware)           // Verify JWT
   .use(requireAdmin())           // Check admin role
   .get('/users', handler)        // Execute handler
```

### Permission Helpers

Located in `backend/middleware/auth.ts`:
- `authMiddleware` - Validates JWT and extracts user
- `requireAdmin()` - Requires admin role
- `requireAdminOrPublisher()` - Requires admin or publisher
- `requireAdminOrUploader()` - Requires admin or uploader
- `requireAnyRole()` - Requires any authenticated role

---

## Key Features

### 1. Content Management
- **Articles**: Create, edit, publish, and archive news articles
- **Categories**: Hierarchical category system with tree visualization
- **Media**: Image, video, and audio file management
- **Documents**: PDF and document upload with categorization
- **Markdown Support**: Rich text editing with markdown

### 2. Category Tree Visualization
Interactive React Flow-based category tree with:
- Drag-and-drop node positioning
- Real-time hierarchy updates
- Visual parent-child relationships
- Search and highlight functionality

### 3. Article Workflow
Multi-stage content workflow:
- **Draft**: Initial creation
- **Review**: Ready for review
- **Published**: Live on website
- **Archived**: Hidden from public

### 4. Transparency Portal
Government transparency features:
- Ordinances and resolutions
- Budget information
- Procurement records
- Public reports

### 5. Audit Logging
Comprehensive audit trail for:
- User actions (create, update, delete)
- Login/logout events
- Password changes
- Status updates
- IP address and user agent tracking

### 6. Notification System
Real-time notifications for:
- Content approvals
- System events
- User mentions
- Broadcast messages

### 7. File Upload System
Integrated Supabase storage for:
- Article featured images
- Media galleries
- Document attachments
- Banner images

---

## Development Workflow

### 1. Local Development

Start the development server:
```bash
bun dev
```

The app runs in watch mode and hot-reloads on changes.

### 2. Adding New Features

#### A. Create Backend Route
```typescript
// backend/routes/newfeature.ts
import { Elysia, t } from 'elysia';
import { authMiddleware } from '@/backend/middleware/auth';

export const newFeatureRoutes = new Elysia({ prefix: '/newfeature' })
  .use(authMiddleware)
  .get('/', async ({ user }) => {
    // Implementation
    return { success: true, data: [] };
  });
```

#### B. Register Route
```typescript
// backend/elysia.ts
import { newFeatureRoutes } from './routes/newfeature';

export const app = new Elysia()
  .use(newFeatureRoutes)
  // ... other routes
```

#### C. Create API Hook
```typescript
// hooks/useApi.ts
export function useGetNewFeature() {
  const apiFunction = useCallback(async () => {
    return apiRequest('/newfeature');
  }, []);
  return useApi(apiFunction);
}
```

#### D. Create Component
```typescript
// components/NewFeatureSection.tsx
import { useGetNewFeature } from '@/hooks/useApi';

export default function NewFeatureSection() {
  const { data, loading, error, execute } = useGetNewFeature();
  
  // Component implementation
}
```

### 3. Database Changes

Add new table or modify schema:
```sql
-- In Supabase SQL Editor
CREATE TABLE new_table (
  id SERIAL PRIMARY KEY,
  -- columns
  created_at TIMESTAMP DEFAULT NOW()
);
```

Update TypeScript types to match schema.

### 4. Testing

#### Manual Testing
- Use Swagger UI: `http://localhost:3000/api/docs`
- Test authentication flows
- Verify RBAC permissions
- Check audit log entries

#### Test User Accounts
Create test users for each role:
```sql
INSERT INTO user_accounts (username, password_hash, role, is_active)
VALUES 
  ('test_admin', '<hash>', 'admin', true),
  ('test_publisher', '<hash>', 'publisher', true),
  ('test_uploader', '<hash>', 'uploader', true);
```

### 5. Code Quality

#### TypeScript
Ensure no TypeScript errors:
```bash
bun run type-check
```

#### Linting
```bash
bun run lint
```

---

## Deployment

### Prerequisites
- Production Supabase project
- Node.js hosting (Vercel, Railway, DigitalOcean, etc.)
- Domain name (optional)

### Step 1: Environment Variables

Set production environment variables:
```env
NEXT_PUBLIC_FRONTEND_URL=https://yourdomain.com
NEXT_PUBLIC_SUPABASE_URL=https://your-prod-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-prod-anon-key
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-prod-service-key
JWT_SECRET=your-production-jwt-secret
NODE_ENV=production
```

### Step 2: Database Migration

1. Export development schema:
```bash
supabase db dump -f schema.sql
```

2. Import to production:
```bash
supabase db push
```

3. Verify all tables and indexes

### Step 3: Storage Configuration

1. Create production storage buckets
2. Configure CORS policies
3. Set up CDN (optional)

### Step 4: Build Application

```bash
# Build Next.js
bun run build

# Or with npm
npm run build
```

### Step 5: Deploy

#### Option A: Vercel (Recommended)
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

#### Option B: Docker
```dockerfile
FROM oven/bun:1 AS base
WORKDIR /app

COPY package.json bun.lockb ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

EXPOSE 3000
CMD ["bun", "start"]
```

#### Option C: Traditional VPS
```bash
# On server
git clone <repo>
cd spc-website
bun install
bun run build
bun start  # Or use PM2
```

### Step 6: Post-Deployment

1. **Test all endpoints**
2. **Create admin user** in production database
3. **Configure domain** and SSL
4. **Set up monitoring** (error tracking, uptime monitoring)
5. **Enable backups** for database
6. **Document admin credentials** securely

### Production Checklist
- [ ] Environment variables set
- [ ] Database migrated and seeded
- [ ] Storage buckets configured
- [ ] Admin user created
- [ ] SSL certificate installed
- [ ] CORS configured correctly
- [ ] Error monitoring enabled
- [ ] Backup strategy in place
- [ ] Change default passwords
- [ ] Test all critical flows

---

## Troubleshooting

### Common Issues

#### 1. "JWT Secret Not Found"
**Problem**: Missing or incorrect JWT_SECRET in environment variables.

**Solution**:
```bash
# Generate a new secret
openssl rand -base64 32

# Add to .env.local
JWT_SECRET=<generated-secret>
```

#### 2. "Supabase Client Error"
**Problem**: Incorrect Supabase credentials.

**Solution**:
- Verify SUPABASE_URL and keys in Supabase dashboard
- Ensure PUBLISHABLE_KEY has correct permissions
- Check if Supabase project is active

#### 3. "CORS Error in Browser"
**Problem**: CORS misconfiguration.

**Solution**:
```typescript
// backend/elysia.ts
.use(cors({
  origin: process.env.NEXT_PUBLIC_FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}))
```

#### 4. "Token Not Found" on Login
**Problem**: Cookie not being set correctly.

**Solution**:
- Check `app/api/[[...routes]]/route.ts` POST handler
- Verify cookie settings (httpOnly, sameSite, secure)
- Ensure domain matches

#### 5. "Permission Denied" Errors
**Problem**: Role-based access control blocking legitimate requests.

**Solution**:
- Verify user role in database
- Check middleware chain in route
- Ensure JWT token contains correct role

#### 6. "Database Connection Failed"
**Problem**: Unable to connect to Supabase.

**Solution**:
- Check Supabase project status
- Verify network connectivity
- Ensure connection pooling limits not exceeded

#### 7. File Upload Failures
**Problem**: Storage bucket permission issues.

**Solution**:
```sql
-- In Supabase, set bucket policies
CREATE POLICY "Allow authenticated uploads"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'articles');
```

#### 8. Build Errors
**Problem**: TypeScript or dependency issues.

**Solution**:
```bash
# Clear cache and reinstall
rm -rf node_modules .next
bun install
bun run build
```

### Debug Mode

Enable verbose logging:
```typescript
// backend/elysia.ts
console.log('[DEBUG]', { /* debug info */ });
```

### Getting Help

1. **Check Logs**: Console output for detailed errors
2. **Supabase Logs**: Check database and storage logs
3. **Network Tab**: Inspect failed API requests
4. **Swagger Docs**: Test endpoints in isolation

---

## Additional Resources

### Documentation Links
- [Next.js Documentation](https://nextjs.org/docs)
- [Elysia.js Documentation](https://elysiajs.com)
- [Supabase Documentation](https://supabase.com/docs)
- [Bun Documentation](https://bun.sh/docs)

### Useful Commands
```bash
# Start development
bun dev

# Build for production
bun run build

# Start production server
bun start

# Type checking
bun run type-check

# Lint code
bun run lint

# Database migrations
supabase db push
```

### File Upload Utilities
Located in `lib/supabase-upload.ts`:
- `uploadArticleImage()` - Upload article images
- `deleteFile()` - Delete files from storage

### Custom Hooks
Located in `hooks/useApi.ts`:
- `useLogin()` - Authentication
- `useGetArticles()` - Fetch articles
- `useCreateArticle()` - Create article
- `useGetCategories()` - Fetch categories
- And many more...

---

## Contact & Support

For questions or issues during handover:
- Review this documentation
- Check inline code comments
- Refer to API documentation at `/api/docs`
- Consult Supabase dashboard for database queries

---

**Last Updated**: 2025
**Version**: 1.0.0
**Maintained By**: [Your Team Name]