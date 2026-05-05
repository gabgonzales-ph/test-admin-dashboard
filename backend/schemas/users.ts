//admin-spc-website-main\backend\schemas\users.ts

import { z } from "zod";

export const UserAccountSchema = z.object({
  user_id: z.number(),
  username: z.string().min(3).max(100),
  password_hash: z.string(),
  role: z.enum(["admin", "publisher", "uploader"]),
  is_active: z.boolean().default(true),
  last_login: z.coerce.date().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateUserSchema = z.object({
  username: z.string().min(3).max(100),
  password: z.string().min(6),
  role: z.enum(["admin", "publisher", "uploader"]),
});

export const UpdateUserSchema = z.object({
  username: z.string().min(3).max(100).optional(),
  role: z.enum(["admin", "publisher", "uploader"]).optional(),
  is_active: z.boolean().optional(),
});

export const LoginSchema = z.object({
  username: z.string(),
  password: z.string(),
});

export type UserAccount = z.infer<typeof UserAccountSchema>;
export type CreateUser = z.infer<typeof CreateUserSchema>;
export type UpdateUser = z.infer<typeof UpdateUserSchema>;
export type Login = z.infer<typeof LoginSchema>;
