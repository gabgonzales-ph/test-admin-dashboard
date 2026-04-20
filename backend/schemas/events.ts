import { z } from "zod";

export const EventSchema = z.object({
  event_id: z.number(),
  title: z.string().max(255),
  slug: z.string().max(255).nullable(),
  description: z.string().nullable(),
  start_datetime: z.coerce.date(),
  end_datetime: z.coerce.date(),
  location: z.string().max(255).nullable(),
  image_media_id: z.number().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateEventSchema = z.object({
  title: z.string().max(255),
  slug: z.string().max(255).nullable(),
  description: z.string().nullable(),
  start_datetime: z.coerce.date(),
  end_datetime: z.coerce.date(),
  location: z.string().max(255).nullable(),
  image_media_id: z.number().nullable(),
});

export const UpdateEventSchema = CreateEventSchema.partial();

export type Event = z.infer<typeof EventSchema>;
export type CreateEvent = z.infer<typeof CreateEventSchema>;
export type UpdateEvent = z.infer<typeof UpdateEventSchema>;
