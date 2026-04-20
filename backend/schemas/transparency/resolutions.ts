import { z } from "zod";

export const ResolutionSchema = z.object({
  resolution_id: z.number(),
  number: z.string().max(50),
  title: z.string().max(255),
  description: z.string().nullable(),
  date_passed: z.coerce.date().nullable(),
  status: z.enum(["active", "expired"]).default("active"),
  document_path: z.string().nullable(), // REMOVED .max(255)
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateResolutionSchema = z.object({
  number: z.string().max(50),
  title: z.string().max(255),
  description: z.string().nullable(),
  date_passed: z.coerce.date().nullable(),
  document_path: z.string().nullable(), // REMOVED .max(255)
});

export const UpdateResolutionSchema = CreateResolutionSchema.partial().extend({
  status: z.enum(["active", "expired"]).optional(),
});

export type Resolution = z.infer<typeof ResolutionSchema>;
export type CreateResolution = z.infer<typeof CreateResolutionSchema>;
export type UpdateResolution = z.infer<typeof UpdateResolutionSchema>;