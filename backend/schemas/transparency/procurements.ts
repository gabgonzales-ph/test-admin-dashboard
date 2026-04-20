import { z } from "zod";

export const ProcurementSchema = z.object({
  procurement_id: z.number(),
  title: z.string().max(255),
  description: z.string().nullable(),
  budget_amount: z.number().min(0).nullable(),
  status: z.enum(["open", "closed", "awarded", "cancelled"]).default("open"),
  posted_at: z.coerce.date(),
  closing_date: z.coerce.date().nullable(),
  awarded_to: z.string().max(255).nullable(),
  awarded_amount: z.number().min(0).nullable(),
  document_path: z.string().max(255).nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateProcurementSchema = z.object({
  title: z.string().max(255),
  description: z.string().nullable(),
  budget_amount: z.number().min(0).nullable(),
  closing_date: z.coerce.date().nullable(),
  document_path: z.string().max(255).nullable(),
});

export const UpdateProcurementSchema = CreateProcurementSchema.partial().extend({
  status: z.enum(["open", "closed", "awarded", "cancelled"]).optional(),
  awarded_to: z.string().max(255).nullable().optional(),
  awarded_amount: z.number().min(0).nullable().optional(),
});

export type Procurement = z.infer<typeof ProcurementSchema>;
export type CreateProcurement = z.infer<typeof CreateProcurementSchema>;
export type UpdateProcurement = z.infer<typeof UpdateProcurementSchema>;
