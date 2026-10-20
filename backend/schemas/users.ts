//admin-spc-website-main\backend\schemas\users.ts

import { z } from "zod";

export const SECTION_KEYS = [
  'dashboard',
  'banners',
  'news',
  'transparency',
  'downloadable-forms',
  'publications',
  'chatbot',
  'csm',
  'categories',
  'activity-logs',
  'user-management',
] as const;

export type SectionKey = typeof SECTION_KEYS[number];

export const UserAccountSchema = z.object({
  userId: z.number(),
  username: z.string().min(3).max(100),
  passwordHash: z.string(),
  role: z.string().min(1).max(50),
  permissions: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
  lastLogin: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const CreateUserSchema = z.object({
  username: z.string().min(3).max(100),
  password: z.string().min(6),
  role: z.string().min(1).max(50),
  permissions: z.array(z.enum(SECTION_KEYS)).default([]),
  office: z.string().min(1),
});

export const UpdateUserSchema = z.object({
  username: z.string().min(3).max(100).optional(),
  role: z.string().min(1).max(50).optional(),
  permissions: z.array(z.enum(SECTION_KEYS)).optional(),
  is_active: z.boolean().optional(),
    office: z.string().min(1).optional(),

});

export const LoginSchema = z.object({
  username: z.string(),
  password: z.string(),
});

export type UserAccount = z.infer<typeof UserAccountSchema>;
export type CreateUser = z.infer<typeof CreateUserSchema>;
export type UpdateUser = z.infer<typeof UpdateUserSchema>;
export type Login = z.infer<typeof LoginSchema>;