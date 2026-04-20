import { z } from "zod";

export const OrdinanceSchema = z.object({
  ordinance_id: z.number(),
  number: z.string().max(50),
  title: z.string().max(255),
  description: z.string().nullable(),
  date_passed: z.coerce.date().nullable(),
  status: z.enum(["active", "repealed"]).default("active"),
  document_path: z.string().nullable(), // REMOVED .max(255)
  uploaded_by: z.number().nullable(), // Track who uploaded the ordinance
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateOrdinanceSchema = z.object({
  number: z.string().max(50),
  title: z.string().max(255),
  description: z.string().nullable(),
  date_passed: z.coerce.date().nullable(),
  document_path: z.string().nullable(), // REMOVED .max(255)
});

export const UpdateOrdinanceSchema = CreateOrdinanceSchema.partial().extend({
  status: z.enum(["active", "repealed"]).optional(),
});

export type Ordinance = z.infer<typeof OrdinanceSchema>;
export type CreateOrdinance = z.infer<typeof CreateOrdinanceSchema>;
export type UpdateOrdinance = z.infer<typeof UpdateOrdinanceSchema>;