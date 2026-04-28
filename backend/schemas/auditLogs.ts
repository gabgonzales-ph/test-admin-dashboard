import { z } from "zod";

export const AuditLogSchema = z.object({
  log_id:      z.number(),
  user_id:     z.number().nullable(),
  action:      z.string().max(50),        // was action_type
  entity_type: z.string().max(100).nullable(), // was entity
  entity_id:   z.number().nullable(),
  changes:     z.any().nullable(),        // was details
  ip_address:  z.string().nullable().optional(),
  user_agent:  z.string().nullable().optional(),
  created_at:  z.coerce.date(),           // was timestamp
  user: z.object({
    user_id:  z.number(),
    username: z.string(),
    role:     z.enum(['admin', 'publisher', 'uploader']),
  }).optional(),
});

export type AuditLog = z.infer<typeof AuditLogSchema>;