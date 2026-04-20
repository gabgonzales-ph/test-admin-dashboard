import { z } from "zod";

export const ServiceSchema = z.object({
  service_id: z.number(),
  name: z.string().max(255),
  slug: z.string().max(255),
  description: z.string().nullable(),
  requirements: z.string().nullable(),
  fees: z.string().nullable(),
  processing_time: z.string().max(100).nullable(),
  online_application_url: z.string().max(255).nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateServiceSchema = z.object({
  name: z.string().max(255),
  slug: z.string().max(255),
  description: z.string().nullable(),
  requirements: z.string().nullable(),
  fees: z.string().nullable(),
  processing_time: z.string().max(100).nullable(),
  online_application_url: z.string().max(255).nullable(),
});

export const UpdateServiceSchema = CreateServiceSchema.partial();

export type Service = z.infer<typeof ServiceSchema>;
export type CreateService = z.infer<typeof CreateServiceSchema>;
export type UpdateService = z.infer<typeof UpdateServiceSchema>;
