import { z } from "zod";

export const MediaSchema = z.object({
  media_id: z.number(),
  file_path: z.string(), // Removed .max(255)
  media_type: z.enum(["image", "video", "audio"]),
  caption: z.string().nullable(),
  uploaded_by: z.number().nullable(),
  related_article_id: z.number().nullable(),
  related_event_id: z.number().nullable(),
  related_banner_id: z.number().nullable(),
  related_official_id: z.number().nullable(),
  related_seal_id: z.number().nullable(),
  order_index: z.number().default(0),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateMediaSchema = z.object({
  file_path: z.string(), // Removed .max(255)
  media_type: z.enum(["image", "video", "audio"]),
  caption: z.string().nullable().optional(),
  related_article_id: z.number().nullable().optional(),
  related_event_id: z.number().nullable().optional(),
  related_banner_id: z.number().nullable().optional(),
  related_official_id: z.number().nullable().optional(),
  related_seal_id: z.number().nullable().optional(),
  order_index: z.number().default(0).optional(),
});

export const UpdateMediaSchema = CreateMediaSchema.partial();

export type Media = z.infer<typeof MediaSchema>;
export type CreateMedia = z.infer<typeof CreateMediaSchema>;
export type UpdateMedia = z.infer<typeof UpdateMediaSchema>;