import { z } from "zod";

export const FeedbackSchema = z.object({
  feedback_id: z.number(),
  name: z.string().max(255),
  email: z.string().max(255).nullable(),
  subject: z.string().max(255).nullable(),
  message: z.string(),
  received_at: z.coerce.date(),
  handled_by: z.number().nullable(),
  status: z.enum(["new", "in_progress", "resolved"]).default("new"),
  response: z.string().nullable(),
  responded_at: z.coerce.date().nullable(),
  updated_at: z.coerce.date(),
});

export const CreateFeedbackSchema = z.object({
  name: z.string().max(255),
  email: z.string().max(255).nullable(),
  subject: z.string().max(255).nullable(),
  message: z.string(),
});

export const UpdateFeedbackSchema = z.object({
  status: z.enum(["new", "in_progress", "resolved"]).optional(),
  response: z.string().nullable().optional(),
});

export type Feedback = z.infer<typeof FeedbackSchema>;
export type CreateFeedback = z.infer<typeof CreateFeedbackSchema>;
export type UpdateFeedback = z.infer<typeof UpdateFeedbackSchema>;
