import { z } from "zod";

/**
 * Main Banner Schema including joined media information.
 * Updated to include the media object as an optional/nullable field
 * to match the backend select queries.
 */
export const BannerSchema = z.object({
  banner_id: z.number(),
  title: z.string().max(255).nullable(),
  description: z.string().nullable(),
  image_media_id: z.number(),
  link_url: z.string().max(255).nullable(),
  order_index: z.number().default(0),
  active: z.boolean().default(true),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
  media: z.object({
    media_id: z.number(),
    file_path: z.string(),
    caption: z.string().nullable(),
    media_type: z.string(),
  }).nullable().optional(),
});

/**
 * Schema for creating a new banner.
 * Excludes generated fields and the joined media object.
 */
export const CreateBannerSchema = z.object({
  title: z.string().max(255).nullable(),
  description: z.string().nullable(),
  image_media_id: z.number(),
  link_url: z.string().max(255).nullable(),
  order_index: z.number().default(0),
  active: z.boolean().default(true),
});

/**
 * Schema for updating an existing banner.
 * All fields are optional.
 */
export const UpdateBannerSchema = CreateBannerSchema.partial();

export type Banner = z.infer<typeof BannerSchema>;
export type CreateBanner = z.infer<typeof CreateBannerSchema>;
export type UpdateBanner = z.infer<typeof UpdateBannerSchema>;