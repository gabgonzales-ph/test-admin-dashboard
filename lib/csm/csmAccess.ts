// Admins see every office in CSM. Which sections an admin can open is
// decided by their permissions (granted in User Management).
export const hasCsmFullAccess = (user: { role: string }) => user.role === 'admin'

