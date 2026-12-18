import type { ErrorRequestHandler } from 'express'
import { z } from 'zod'
import { logger } from './logger.js'

export class ContentError extends Error {
  constructor(public status: number, public code: string, message: string,
    public details: { currentRevision?: string; fields?: Record<string, number> } = {}) { super(message) }
}
export const contentErrors: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) { next(error); return }
  const requestId = res.locals.requestId
  if (error instanceof z.ZodError) {
    const fields = Object.fromEntries(error.issues.map(issue => [issue.path.join('.') || 'body', issue.message]))
    res.status(422).json({ error: { code: 'VALIDATION_FAILED', message: 'Проверьте поля формы.', fields, requestId } })
    return
  }
  let failure: ContentError
  if (error instanceof ContentError) failure = error
  else if (error.type === 'entity.too.large') failure = new ContentError(413, 'FILE_TOO_LARGE', 'Запрос слишком большой.')
  else if (error.status === 415) failure = new ContentError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Нужен JSON в кодировке UTF-8.')
  else if (error.type === 'entity.parse.failed' || error instanceof URIError) {
    failure = new ContentError(400, 'BAD_REQUEST', 'Некорректный запрос.')
  } else if (error.code === '23505') {
    if (['branches_pkey','specialists_pkey','specializations_pkey'].includes(error.constraint) && z.uuidv4().safeParse(req.body?.id).success) {
      res.location(req.baseUrl + req.path.replace(/\/$/, '') + '/' + req.body.id)
    }
    failure = new ContentError(409, 'DUPLICATE', error.constraint?.startsWith('specialists_home') ?
      'Это место на главной уже занято.' : 'Идентификатор, название или адрес уже используется.')
  } else if (error.code === '23503') failure = new ContentError(409, 'IN_USE', 'Проверьте связи. Для удаления сначала отвяжите связанные записи.')
  else if (error.code === '55P03') failure = new ContentError(409, 'BUSY', 'Повторите запрос позже.')
  else {
    logger.error({ requestId, code: error.code }, 'Ошибка изменения контента')
    failure = /^(08|53|57|E[A-Z])/.test(error.code) || error.message?.includes('connection timeout')
      ? new ContentError(503, 'DEPENDENCY_UNAVAILABLE', 'База данных недоступна.')
      : new ContentError(500, 'INTERNAL', 'Не удалось выполнить операцию.')
  }
  res.status(failure.status).json({ error: { code: failure.code, message: failure.message, requestId, ...failure.details } })
}
