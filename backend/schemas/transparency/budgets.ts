import { z } from "zod";

export const BudgetSchema = z.object({
  budget_id: z.number(),
  fiscal_year: z.number(),
  title: z.string().max(255),
  description: z.string().nullable(),
  total_amount: z.number().min(0),
  approved_date: z.coerce.date().nullable(),
  document_path: z.string().max(255).nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateBudgetSchema = z.object({
  fiscal_year: z.number(),
  title: z.string().max(255),
  description: z.string().nullable(),
  total_amount: z.number().min(0),
  approved_date: z.coerce.date().nullable(),
  document_path: z.string().max(255).nullable(),
});

export const UpdateBudgetSchema = CreateBudgetSchema.partial();

export type Budget = z.infer<typeof BudgetSchema>;
export type CreateBudget = z.infer<typeof CreateBudgetSchema>;
export type UpdateBudget = z.infer<typeof UpdateBudgetSchema>;
