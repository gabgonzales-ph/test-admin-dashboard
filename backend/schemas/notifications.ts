import { z } from "zod";

export const NotificationSchema = z.object({
  notification_id: z.number(),
  user_id: z.number().nullable(), // null means notification for all users
  title: z.string().max(255),
  message: z.string(),
  type: z.enum(["info", "warning", "success", "error"]).default("info"),
  is_read: z.boolean().default(false),
  related_entity: z.string().max(100).nullable(), // e.g., "ordinance", "article"
  related_entity_id: z.number().nullable(),
  action_url: z.string().max(500).nullable(), // URL to navigate when clicked
  created_at: z.coerce.date(),
  read_at: z.coerce.date().nullable(),
});

export const CreateNotificationSchema = z.object({
  user_id: z.number().nullable(), // null for broadcast notifications
  title: z.string().max(255),
  message: z.string(),
  type: z.enum(["info", "warning", "success", "error"]).default("info"),
  related_entity: z.string().max(100).nullable(),
  related_entity_id: z.number().nullable(),
  action_url: z.string().max(500).nullable(),
});

export const UpdateNotificationSchema = z.object({
  is_read: z.boolean().optional(),
  read_at: z.coerce.date().nullable().optional(),
});

export const BulkNotificationSchema = z.object({
  user_ids: z.array(z.number()).optional(), // Specific users, if omitted = all users
  title: z.string().max(255),
  message: z.string(),
  type: z.enum(["info", "warning", "success", "error"]).default("info"),
  related_entity: z.string().max(100).nullable().optional(),
  related_entity_id: z.number().nullable().optional(),
  action_url: z.string().max(500).nullable().optional(),
});

export type Notification = z.infer<typeof NotificationSchema>;
export type CreateNotification = z.infer<typeof CreateNotificationSchema>;
export type UpdateNotification = z.infer<typeof UpdateNotificationSchema>;
export type BulkNotification = z.infer<typeof BulkNotificationSchema>;
