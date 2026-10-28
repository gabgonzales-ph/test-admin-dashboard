export type CsmScope = {
  restricted: boolean;
  office_id: string | null;
  office_slug: string | null;
  office_name: string | null;
};

export type DashboardView = "dashboard" | "ranking" | "logs";

// Rows shown before "Show all" on the services and unavailed-services lists.
export const SERVICES_PREVIEW = 15;
