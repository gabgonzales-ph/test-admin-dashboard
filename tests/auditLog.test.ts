import { AuditLogSchema } from '../backend/schemas/auditLogs'

const result = AuditLogSchema.safeParse({
  log_id: 1,
  user_id: 2,
  action: 'LOGIN_SUCCESS',
  entity_type: 'user_account',
  entity_id: 2,
  changes: null,
  created_at: new Date().toISOString(),
})

console.assert(result.success, 'Schema validation failed')
console.log(result.success ? '✅ Schema valid' : `❌ Errors: ${JSON.stringify(result.error?.issues)}`)