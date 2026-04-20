import { z } from "zod";

export const ReportSchema = z.object({
  report_id: z.number(),
  title: z.string().max(255),
  description: z.string().nullable(),
  report_type: z.enum(["annual", "quarterly", "audit", "performance", "others"]),
  published_date: z.coerce.date().nullable(),
  file_path: z.string().nullable(), // REMOVED .max(255)
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateReportSchema = z.object({
  title: z.string().max(255),
  description: z.string().nullable(),
  report_type: z.enum(["annual", "quarterly", "audit", "performance", "others"]),
  published_date: z.coerce.date().nullable(),
  file_path: z.string().nullable(), // REMOVED .max(255)
});

export const UpdateReportSchema = CreateReportSchema.partial();

export type Report = z.infer<typeof ReportSchema>;
export type CreateReport = z.infer<typeof CreateReportSchema>;
export type UpdateReport = z.infer<typeof UpdateReportSchema>;