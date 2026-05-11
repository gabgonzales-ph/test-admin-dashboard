//admin-spc-website-main\backend\schemas\users.ts

import { z } from "zod";

export const SECTION_KEYS = [
  'dashboard',
  'banners',
  'news',
  'disclosure-portal',
  'downloadable-forms',
  'publications',
  'chatbot',
  'categories',
  'activity-logs',
  'user-management',
] as const;

export type SectionKey = typeof SECTION_KEYS[number];

export const UserAccountSchema = z.object({
  user_id: z.number(),
  username: z.string().min(3).max(100),
  password_hash: z.string(),
  role: z.string().min(1).max(50),
  permissions: z.array(z.string()).default([]),
  is_active: z.boolean().default(true),
  last_login: z.coerce.date().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateUserSchema = z.object({
  username: z.string().min(3).max(100),
  password: z.string().min(6),
  role: z.string().min(1).max(50),
  permissions: z.array(z.enum(SECTION_KEYS)).default([]),
});

export const UpdateUserSchema = z.object({
  username: z.string().min(3).max(100).optional(),
  role: z.string().min(1).max(50).optional(),
  permissions: z.array(z.enum(SECTION_KEYS)).optional(),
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