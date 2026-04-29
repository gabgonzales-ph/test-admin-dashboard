import { z } from 'zod'

export const DISCLOSURE_CATEGORIES = [
  'city-ordinance',
  'city-resolution',
  'executive-order',
  'bids-awards',
  'financial-aid',
] as const

export type DisclosureCategory = typeof DISCLOSURE_CATEGORIES[number]

export const DisclosureDocumentSchema = z.object({
  document_id:  z.number(),
  category:     z.enum(DISCLOSURE_CATEGORIES),
  title:        z.string().max(500),
  date_passed:  z.coerce.date().nullable(),
  document_path: z.string().nullable(),
  status:       z.enum(['active', 'repealed']).default('active'),
  uploaded_by:  z.number().nullable(),
  created_at:   z.coerce.date(),
  updated_at:   z.coerce.date(),
})

export const CreateDisclosureDocumentSchema = z.object({
  category:     z.enum(DISCLOSURE_CATEGORIES),
  title:        z.string().min(1).max(500),
  date_passed:  z.coerce.date().nullable(),
  document_path: z.string().nullable(),
})

export const UpdateDisclosureDocumentSchema = CreateDisclosureDocumentSchema.partial().extend({
  status: z.enum(['active', 'repealed']).optional(),
})

export type DisclosureDocument       = z.infer<typeof DisclosureDocumentSchema>
export type CreateDisclosureDocument = z.infer<typeof CreateDisclosureDocumentSchema>
export type UpdateDisclosureDocument = z.infer<typeof UpdateDisclosureDocumentSchema>