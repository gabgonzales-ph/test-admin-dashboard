import { z } from "zod";

export const AuditLogSchema = z.object({
  log_id: z.number(),
  user_id: z.number().nullable(),
  action_type: z.string().max(50),
  entity: z.string().max(100),
  entity_id: z.number().nullable(),
  details: z.any(),
  timestamp: z.coerce.date(),
});

export type AuditLog = z.infer<typeof AuditLogSchema>;
