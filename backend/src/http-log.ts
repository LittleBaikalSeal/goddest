import { randomUUID } from 'node:crypto'
import type { Request, RequestHandler, ErrorRequestHandler } from 'express'
import { elapsed, log, requestContext } from './logger.js'

// Express route.path comes from the registered handler. Never fall back to the requested URL.
function template(req: Request, fallback:string) {
  const base = req.baseUrl.toLowerCase()
  const path = req.route?.path
  if (typeof path === 'string' && /^\/api(?:\/|$)/.test(base)) return base + (path === '/' ? '' : path)
  return fallback
}

export function httpLog(emit = log): RequestHandler {
  return (req,res,next) => {
    const requestId = randomUUID()
    res.locals.requestId = requestId
    res.set('X-Request-Id', requestId)
    if (!/^\/api(?:\/|$)/i.test(req.path)) return next()
    const start = performance.now()
    const method = req.method
    const fallback = /^\/api\/admin\/session\/?$/i.test(req.path) ? '/api/admin/session'
      : /^\/api\/admin\//i.test(req.path) ? '/api/admin' : '/api'
    const quiet = /^(GET|HEAD)$/.test(method) && /^\/api\/(admin\/)?v1\/media\//i.test(req.path)
    let code: unknown
    const json = res.json
    res.json = function(body) {
      if (res.statusCode >= 400) code = body?.error?.code
      return json.call(this,body)
    }
    const done = () => {
      res.off('finish',done)
      res.off('close',done)
      const status = res.writableFinished ? res.statusCode : 499
      if (quiet && (status < 400 || status === 499)) return
      emit(status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
        status === 429 ? 'http.rate_limited' : 'http.request',
        { requestId,method,route:template(req,fallback),status,durationMs:elapsed(start),code })
    }
    res.once('finish',done)
    res.once('close',done)
    requestContext.run(requestId,next)
  }
}

// Prevent the Express default handler from printing a third-party error or a stack with request data.
export const lastError: ErrorRequestHandler = (error,_req,res,_next) => {
  if (res.headersSent || res.destroyed) { res.destroy(); return }
  const status = [400,403,404,413,415,422,503].includes(error?.status) ? error.status : 500
  res.status(status).json({error:{code:status >= 500 ? 'INTERNAL' : 'BAD_REQUEST',
    message:status >= 500 ? 'Не удалось выполнить операцию.' : 'Проверьте запрос.',requestId:res.locals.requestId}})
}
