import { z } from "zod";

export const ServiceRequestSchema = z.object({
  request_id: z.number(),
  service_id: z.number(),
  applicant_name: z.string().max(255),
  applicant_contact: z.string().max(255).nullable(),
  submitted_at: z.coerce.date(),
  status: z.enum([
    "submitted",
    "in_review",
    "approved",
    "rejected",
    "completed",
  ]).default("submitted"),
  assigned_to: z.number().nullable(),
  remarks: z.string().nullable(),
  updated_at: z.coerce.date(),
});

export const CreateServiceRequestSchema = z.object({
  service_id: z.number(),
  applicant_name: z.string().max(255),
  applicant_contact: z.string().max(255).nullable(),
  remarks: z.string().nullable(),
});

export const UpdateServiceRequestSchema = z.object({
  status: z.enum([
    "submitted",
    "in_review",
    "approved",
    "rejected",
    "completed",
  ]).optional(),
  assigned_to: z.number().nullable().optional(),
  remarks: z.string().nullable().optional(),
});

export type ServiceRequest = z.infer<typeof ServiceRequestSchema>;
export type CreateServiceRequest = z.infer<typeof CreateServiceRequestSchema>;
export type UpdateServiceRequest = z.infer<typeof UpdateServiceRequestSchema>;
