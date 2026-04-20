import { z } from "zod";

export const ExpenditureSchema = z.object({
  expenditure_id: z.number(),
  budget_id: z.number(),
  category: z.string().max(255),
  amount: z.number().min(0),
  description: z.string().nullable(),
  spent_date: z.coerce.date(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateExpenditureSchema = z.object({
  budget_id: z.number(),
  category: z.string().max(255),
  amount: z.number().min(0),
  description: z.string().nullable(),
  spent_date: z.coerce.date(),
});

export const UpdateExpenditureSchema = CreateExpenditureSchema.partial();

export type Expenditure = z.infer<typeof ExpenditureSchema>;
export type CreateExpenditure = z.infer<typeof CreateExpenditureSchema>;
export type UpdateExpenditure = z.infer<typeof UpdateExpenditureSchema>;
