import { z } from "zod";

export const DocumentSchema = z.object({
  document_id: z.number(),
  title: z.string().max(255),
  file_path: z.string(), // REMOVED .max(255)
  file_type: z.enum(["pdf", "doc", "xls"]),
  uploaded_by: z.number().nullable(),
  related_article_id: z.number().nullable(),
  related_service_id: z.number().nullable(),
  related_event_id: z.number().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateDocumentSchema = z.object({
  title: z.string().max(255),
  file_path: z.string(), // REMOVED .max(255)
  file_type: z.enum(["pdf", "doc", "xls"]),
  related_article_id: z.number().nullable(),
  related_service_id: z.number().nullable(),
  related_event_id: z.number().nullable(),
});

export const UpdateDocumentSchema = CreateDocumentSchema.partial();

export type Document = z.infer<typeof DocumentSchema>;
export type CreateDocument = z.infer<typeof CreateDocumentSchema>;
export type UpdateDocument = z.infer<typeof UpdateDocumentSchema>;