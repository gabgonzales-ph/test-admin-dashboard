import { authenticatedSupabase } from '@/backend/config/database'

export const auditHelpers = {
  logUserAction: async (
    user_id: number | string | null,
    action: string,
    entity_type: string,
    entity_id?: number,
    changes?: unknown
  ) => {
    try {
      const { error } = await authenticatedSupabase
        .from('audit_log')
        .insert({
          user_id,
          action,
          entity_type,
          entity_id,
          changes,
          created_at: new Date().toISOString()
        })

      if (error) console.error('[AUDIT] Insert error:', error)
    } catch (err) {
      console.error('[AUDIT] Exception:', err)
    }
  },

  logLogin: async (user_id: number, success: boolean, details?: unknown) => {
    await auditHelpers.logUserAction(
      user_id,
      success ? 'LOGIN_SUCCESS' : 'LOGIN_FAILED',
      'user_account',
      user_id,
      details
    )
  },

  logLogout: async (user_id: number) => {
    await auditHelpers.logUserAction(user_id, 'LOGOUT', 'user_account', user_id)
  },

  logPasswordChange: async (user_id: number) => {
    await auditHelpers.logUserAction(user_id, 'PASSWORD_CHANGE', 'user_account', user_id)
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
    entity_type: string,
    entity_id: number,
    old_status: string,
    new_status: string
  ) => {
    await auditHelpers.logUserAction(
      user_id,
      'STATUS_CHANGE',
      entity_type,
      entity_id,
      { old_status, new_status }
    )
  },

  logFileUpload: async (user_id: number | null, file_type: string, file_path: string) => {
    await auditHelpers.logUserAction(user_id, 'FILE_UPLOAD', file_type, undefined, { file_path })
  },

  logFileDelete: async (user_id: number | null, file_type: string, file_path: string) => {
    await auditHelpers.logUserAction(user_id, 'FILE_DELETE', file_type, undefined, { file_path })
  }
}

// No-op plugin — kept so existing imports don't break
import { Elysia } from 'elysia'
export const auditMiddleware = new Elysia()