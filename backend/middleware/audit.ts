//admin-spc-website-main\backend\middleware\audit.ts

import { authenticatedSupabase } from '@/backend/config/database'

export type AuditRequestCtx = {
  ip_address?: string
  user_agent?: string
}

export const auditHelpers = {
  logUserAction: async (
    user_id: number | string | null,
    action: string,
    entity_type: string,
    entity_id?: number,
    changes?: unknown,
    request?: AuditRequestCtx
  ) => {
    try {
      const { data, error } = await authenticatedSupabase
        .from('audit_log')
        .insert({
          user_id,
          action,
          entity_type,
          entity_id,
          changes,
          ip_address: request?.ip_address ?? null,
          user_agent: request?.user_agent ?? null,
          created_at: new Date().toISOString()
        })
        .select()

      console.log('[AUDIT] Insert result:', JSON.stringify({ data, error }, null, 2))

      if (error) console.error('[AUDIT] Insert error:', error)
    } catch (err) {
      console.error('[AUDIT] Exception:', err)
    }
  },

  logLogin: async (
    user_id: number,
    success: boolean,
    details?: unknown,
    request?: AuditRequestCtx
  ) => {
    await auditHelpers.logUserAction(
      user_id,
      success ? 'LOGIN_SUCCESS' : 'LOGIN_FAILED',
      'user_account',
      user_id,
      details,
      request
    )
  },

  logLogout: async (user_id: number, request?: AuditRequestCtx) => {
    await auditHelpers.logUserAction(
      user_id,
      'LOGOUT',
      'user_account',
      user_id,
      undefined,
      request
    )
  },

  logPasswordChange: async (user_id: number, request?: AuditRequestCtx) => {
    await auditHelpers.logUserAction(
      user_id,
      'PASSWORD_CHANGE',
      'user_account',
      user_id,
      undefined,
      request
    )
  },

  logRoleChange: async (
    admin_user_id: number,
    target_user_id: number,
    old_role: string,
    new_role: string,
    request?: AuditRequestCtx
  ) => {
    await auditHelpers.logUserAction(
      admin_user_id,
      'ROLE_CHANGE',
      'user_account',
      target_user_id,
      { old_role, new_role },
      request
    )
  },

  logStatusChange: async (
    user_id: number | string | null,
    entity_type: string,
    entity_id: number,
    old_status: string,
    new_status: string,
    request?: AuditRequestCtx
  ) => {
    await auditHelpers.logUserAction(
      user_id,
      'STATUS_CHANGE',
      entity_type,
      entity_id,
      { old_status, new_status },
      request
    )
  },

  logFileUpload: async (
    user_id: number | null,
    file_type: string,
    file_path: string,
    entity_id?: number,
    request?: AuditRequestCtx
  ) => {
    await auditHelpers.logUserAction(
      user_id,
      'FILE_UPLOAD',
      file_type,
      entity_id,
      { file_path },
      request
    )
  },

  logFileDelete: async (
    user_id: number | null,
    file_type: string,
    file_path: string,
    entity_id?: number,
    request?: AuditRequestCtx
  ) => {
    await auditHelpers.logUserAction(
      user_id,
      'FILE_DELETE',
      file_type,
      entity_id,
      { file_path },
      request
    )
  }
}

// No-op plugin — kept so existing imports don't break
import { Elysia } from 'elysia'
export const auditMiddleware = new Elysia()