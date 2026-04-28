import { z } from "zod";

// Full publication record as stored in Supabase
export const PublicationSchema = z.object({
  publication_id: z.number(),
  title: z.string().max(255),
  file_path: z.string().max(500),     // Storage path only — signed URL generated at request time
  pdf_url:        z.string().nullable().optional(), // ✅ added
  uploaded_by: z.number().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

// Fields required when creating a new publication
export const CreatePublicationSchema = z.object({
  title: z.string().min(1).max(255),
  file_path: z.string().min(1).max(500),
});

// All fields optional for partial updates
export const UpdatePublicationSchema = CreatePublicationSchema.partial();

export type Publication = z.infer<typeof PublicationSchema>;
export type CreatePublication = z.infer<typeof CreatePublicationSchema>;
export type UpdatePublication = z.infer<typeof UpdatePublicationSchema>;