import { pino } from 'pino'

export const logger = pino({
  redact: ['authorization', 'password', 'secretKey', 'token', 'req.headers.authorization', 'body'],
  base: { service: 'goddess' },
})
