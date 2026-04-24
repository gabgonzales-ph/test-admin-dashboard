// ─────────────────────────────────────────────
// hooks/chatbotTypes.ts
// Type definitions for Chatbot CMS hooks
// Add these to your existing hooks/types.ts
// ─────────────────────────────────────────────

export interface FAQ {
  faq_id: number;
  question: string;
  answer: string;
  service_id: number | null;
  category_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface CreateFAQPayload {
  question: string;
  answer: string;
  service_id?: number | null;
  category_id?: number | null;
}

export interface UpdateFAQPayload {
  question?: string;
  answer?: string;
  service_id?: number | null;
  category_id?: number | null;
}

export interface Service {
  service_id: number;
  name: string;
  slug: string;
  description: string | null;
  requirements: string | null;
  fees: string | null;
  processing_time: string | null;
  online_application_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateServicePayload {
  name: string;
  slug: string;
  description?: string | null;
  requirements?: string | null;
  fees?: string | null;
  processing_time?: string | null;
  online_application_url?: string | null;
}

export interface UpdateServicePayload {
  name?: string;
  slug?: string;
  description?: string | null;
  requirements?: string | null;
  fees?: string | null;
  processing_time?: string | null;
  online_application_url?: string | null;
}
