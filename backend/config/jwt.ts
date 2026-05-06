// backend/config/jwt.ts
import { jwt } from '@elysiajs/jwt'

export const jwtPlugin = jwt({
  name: 'jwt',
  secret: process.env.JWT_SECRET || 'super-secret-jwt-key',
})