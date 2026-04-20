import { z } from "zod";

export const FAQSchema = z.object({
  faq_id: z.number(),
  question: z.string(),
  answer: z.string(),
  service_id: z.number().nullable(),
  category_id: z.number().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateFAQSchema = z.object({
  question: z.string(),
  answer: z.string(),
  service_id: z.number().nullable(),
  category_id: z.number().nullable(),
});

export const UpdateFAQSchema = CreateFAQSchema.partial();

export type FAQ = z.infer<typeof FAQSchema>;
export type CreateFAQ = z.infer<typeof CreateFAQSchema>;
export type UpdateFAQ = z.infer<typeof UpdateFAQSchema>;
