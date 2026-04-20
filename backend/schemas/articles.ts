import { z } from "zod";

export const ArticleSchema = z.object({
  article_id: z.number(),
  title: z.string().max(255),
  slug: z.string().max(255),
  excerpt: z.string().nullable(),
  body: z.string().nullable(),
  featured_media_id: z.number().nullable(),
  author_id: z.number().nullable(),
  category_id: z.number().nullable(),
  published_at: z.coerce.date().nullable(),
  is_published: z.boolean(),
  status: z.enum(["draft", "review", "published", "archived"]).default("draft"),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateArticleSchema = z.object({
  title: z.string().max(255),
  slug: z.string().max(255),
  excerpt: z.string().nullable(),
  body: z.string().nullable(),
  featured_media_id: z.number().nullable(),
  category_id: z.number().nullable(),
});

export const UpdateArticleSchema = CreateArticleSchema.partial();

export type Article = z.infer<typeof ArticleSchema>;
export type CreateArticle = z.infer<typeof CreateArticleSchema>;
export type UpdateArticle = z.infer<typeof UpdateArticleSchema>;
