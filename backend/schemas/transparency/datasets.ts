import { z } from "zod";

export const DatasetSchema = z.object({
  dataset_id: z.number(),
  title: z.string().max(255),
  description: z.string().nullable(),
  category_id: z.number().nullable(),
  file_path: z.string().nullable(), // REMOVED .max(255)
  api_endpoint: z.string().max(255).nullable(),
  published_date: z.coerce.date().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date(),
});

export const CreateDatasetSchema = z.object({
  title: z.string().max(255),
  description: z.string().nullable(),
  category_id: z.number().nullable(),
  file_path: z.string().nullable(), // REMOVED .max(255)
  api_endpoint: z.string().max(255).nullable(),
  published_date: z.coerce.date().nullable(),
});

export const UpdateDatasetSchema = CreateDatasetSchema.partial();

export type Dataset = z.infer<typeof DatasetSchema>;
export type CreateDataset = z.infer<typeof CreateDatasetSchema>;
export type UpdateDataset = z.infer<typeof UpdateDatasetSchema>;