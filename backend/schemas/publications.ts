import { z } from "zod";

export const PublicationSchema = z.object({
  publication_id: z.number(),
  filename:       z.string().max(255),
  file_path:      z.string().max(500),
  pdf_url:        z.string().nullable().optional(),
  uploaded_by:    z.number().nullable(),
  created_at:     z.coerce.date(),
  updated_at:     z.coerce.date(),
});

export const CreatePublicationSchema = z.object({
  filename:  z.string().min(1).max(255),
  file_path: z.string().min(1).max(500),
});

export const UpdatePublicationSchema = CreatePublicationSchema.partial();

export type Publication    = z.infer<typeof PublicationSchema>;
export type CreatePublication = z.infer<typeof CreatePublicationSchema>;
export type UpdatePublication = z.infer<typeof UpdatePublicationSchema>;