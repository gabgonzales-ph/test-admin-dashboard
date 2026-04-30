//admin-spc-website-main\backend\schemas\transparency\forms.ts
import { z } from 'zod'

export const FORMS_CATEGORIES = [
  'business-permits-licensing',
  'city-planning-development',
  'building-official',
  'civil-society-organizations',
  'senior-citizens-affairs',
] as const

export const CATEGORY_FOLDER_MAP: Record<string, string> = {
  'business-permits-licensing':  'permits_licensing',
  'city-planning-development':   'planning_development',
  'building-official':           'building_official',
  'civil-society-organizations': 'society_organizations',
  'senior-citizens-affairs':     'senior_affairs',
}

// backend/schemas/transparency/forms.ts

export const CreateFormDocumentSchema = z.object({
  category:    z.enum(FORMS_CATEGORIES),
  category_id: z.number().optional(), // Add this line
  title:       z.string().min(1, 'Title is required'),
  description: z.string().optional(),
  date_issued: z.string().refine((d) => !isNaN(Date.parse(d)), {
    message: 'Invalid date format',
  }),
  file_url:    z.string().min(1, 'File URL is required'),
  status:      z.enum(['active', 'archived']).default('active'),
})
export const UpdateFormDocumentSchema = CreateFormDocumentSchema.partial()