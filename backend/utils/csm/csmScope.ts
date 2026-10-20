import { authenticatedSupabase } from '@/backend/config/database'
import { AppError } from '@/backend/middleware/error'
import { hasCsmFullAccess } from '@/lib/csm/csmAccess'
import type { AuthUser } from '@/lib/auth'

export interface CsmScope {
  restricted: boolean          // true = locked to the user's own office
  officeId: string | null      // null = all offices (full access, no filter chosen)
  officeSlug: string | null
  officeName: string | null
}

/**
 * Decides which office a CSM request may see.
 * - Requires a logged-in user with the `csm` permission (admins bypass).
 * - Full access (admin or the two special offices): honors the requested office_id.
 * - Everyone else: the requested office_id is ignored and replaced by their own office.
 */
export async function resolveCsmScope(
  user: AuthUser | null | undefined,
  requestedOfficeId?: string | null,
): Promise<CsmScope> {
  if (!user) {
    throw new AppError('Authentication required', 'AUTHENTICATION_ERROR', 401)
  }
  if (user.role !== 'admin' && !(user.permissions ?? []).includes('csm')) {
    throw new AppError('Access denied. Required permission: csm', 'AUTHORIZATION_ERROR', 403)
  }

  if (hasCsmFullAccess(user)) {
    return { restricted: false, officeId: requestedOfficeId || null, officeSlug: null, officeName: null }
  }

  if (!user.office) {
    throw new AppError(
      'No office is assigned to your account. Contact an administrator.',
      'AUTHORIZATION_ERROR',
      403,
    )
  }

  const { data } = await authenticatedSupabase
    .from('offices')
    .select('id, name, slug')
    .eq('slug', user.office)
    .maybeSingle()

  if (!data) {
    throw new AppError('Your assigned office could not be found.', 'AUTHORIZATION_ERROR', 403)
  }

  return { restricted: true, officeId: data.id, officeSlug: data.slug, officeName: data.name }
}

export interface OwnOffice {
  id: string
  name: string
  slug: string
  services: string[]
}

/** The caller's own office, for Feedback Entry. Needs the csm permission (admins bypass). */
export async function resolveOwnOffice(user: AuthUser | null | undefined): Promise<OwnOffice> {
  if (!user) throw new AppError('Authentication required', 'AUTHENTICATION_ERROR', 401)
  if (user.role !== 'admin' && !(user.permissions ?? []).includes('csm')) {
    throw new AppError('Access denied. Required permission: csm', 'AUTHORIZATION_ERROR', 403)
  }
  if (!user.office) {
    throw new AppError(
      'No office is assigned to your account. Contact an administrator.',
      'AUTHORIZATION_ERROR',
      403,
    )
  }

  const { data } = await authenticatedSupabase
    .from('offices')
    .select('id, name, slug, services')
    .eq('slug', user.office)
    .maybeSingle()

  if (!data) throw new AppError('Your assigned office could not be found.', 'AUTHORIZATION_ERROR', 403)

  return { id: data.id, name: data.name, slug: data.slug, services: data.services ?? [] }
}