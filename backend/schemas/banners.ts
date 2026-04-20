import { z } from "zod";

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
});

export const CreateBannerSchema = z.object({
  title: z.string().max(255).nullable(),
  description: z.string().nullable(),
  image_media_id: z.number(),
  link_url: z.string().max(255).nullable(),
  order_index: z.number().default(0),
  active: z.boolean().default(true),
});

export const UpdateBannerSchema = CreateBannerSchema.partial();

export type Banner = z.infer<typeof BannerSchema>;
export type CreateBanner = z.infer<typeof CreateBannerSchema>;
export type UpdateBanner = z.infer<typeof UpdateBannerSchema>;
