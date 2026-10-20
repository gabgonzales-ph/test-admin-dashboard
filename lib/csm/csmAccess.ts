// Offices with full access to the CSM analytics (all offices, ranking, QR, etc.).
export const CSM_FULL_ACCESS_OFFICES = [
  "city-mayors-office-miso",
  "city-human-resource-management-office",
] as const;

export const hasCsmFullAccess = (user: { role: string; office: string | null }) =>
  user.role === "admin" ||
  (user.office !== null && (CSM_FULL_ACCESS_OFFICES as readonly string[]).includes(user.office));