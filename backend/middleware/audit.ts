

import { Elysia } from 'elysia'
import { authenticatedSupabase } from '@/backend/config/database'

export const auditMiddleware = new Elysia()
  .derive(({ request }) => {
    const authHeader = request.headers.get('authorization')

    const logAuditAction = async (
      action_type: string,
      entity: string,
      entity_id?: number,
      details?: Record<string, unknown>
    ) => {
      try {
        if (!authenticatedSupabase) {
          console.warn('No authenticated client for audit log insert.')
          return
        }

        const { data: userData } = await authenticatedSupabase.auth.getUser()
        const user_id = userData?.user?.id ?? null

        await authenticatedSupabase
          .from('audit_log')
          .insert({
            user_id,
            action_type,
            entity,
            entity_id,
            details: {
              method: request.method,
              url: request.url,
              user_agent: request.headers.get('user-agent'),
              ip: request.headers.get('x-forwarded-for') || 'unknown',
              ...(details ?? {})
            },
            timestamp: new Date().toISOString()
          })
      } catch (error) {
        console.error('Failed to log audit action:', error)
      }
    }

    return { logAuditAction }
  })
  .onAfterHandle(async ({ request, logAuditAction }) => {
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    if (pathParts.includes('api')) {
      const entity = pathParts[pathParts.length - 1] || 'unknown'
      const action_type = getActionType(request.method)
      await logAuditAction(action_type, entity, undefined, {
        path: url.pathname,
        query: Object.fromEntries(url.searchParams)
      })
    }
  })


function getActionType(method: string): string {
  switch (method.toUpperCase()) {
    case 'POST':
      return 'CREATE'
    case 'PUT':
    case 'PATCH':
      return 'UPDATE'
    case 'DELETE':
      return 'DELETE'
    default:
      return 'READ'
  }
}

// Specific audit logging functions
export const auditHelpers = {
  logUserAction: async (
    user_id: number | string | null,
    action_type: string,
    entity: string,
    entity_id?: number,
    details?: unknown
  ) => {
    try {
      await authenticatedSupabase
        .from('audit_log')
        .insert({
          user_id,
          action_type,
          entity,
          entity_id,
          details,
          timestamp: new Date().toISOString()
        })
    } catch (error) {
      console.error('Failed to log audit action:', error)
    }
  },

  logLogin: async ( user_id: number, success: boolean, details?: unknown) => {
    await auditHelpers.logUserAction(
      user_id,
      success ? 'LOGIN_SUCCESS' : 'LOGIN_FAILED',
      'user_account',
      user_id,
      details
    )
  },

  logLogout: async ( user_id: number) => {
    await auditHelpers.logUserAction(
      user_id,
      'LOGOUT',
      'user_account',
      user_id
    )
  },

  logPasswordChange: async ( user_id: number) => {
    await auditHelpers.logUserAction(
      user_id,
      'PASSWORD_CHANGE',
      'user_account',
      user_id
    )
  },

  logRoleChange: async (
    
    admin_user_id: number,
    target_user_id: number,
    old_role: string,
    new_role: string
  ) => {
    await auditHelpers.logUserAction(
      admin_user_id,
      'ROLE_CHANGE',
      'user_account',
      target_user_id,
      { old_role, new_role }
    )
  },

  logStatusChange: async (
    
    user_id: number | string | null,
    entity: string,
    entity_id: number,
    old_status: string,
    new_status: string
  ) => {
    await auditHelpers.logUserAction(
      user_id,
      'STATUS_CHANGE',
      entity,
      entity_id,
      { old_status, new_status }
    )
  },

  logFileUpload: async ( user_id: number | null, file_type: string, file_path: string) => {
    await auditHelpers.logUserAction(
      user_id,
      'FILE_UPLOAD',
      file_type,
      undefined,
      { file_path }
    )
  },

  logFileDelete: async ( user_id: number | null, file_type: string, file_path: string) => {
    await auditHelpers.logUserAction(
      user_id,
      'FILE_DELETE',
      file_type,
      undefined,
      { file_path }
    )
  }
}