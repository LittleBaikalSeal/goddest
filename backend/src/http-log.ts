import { randomUUID } from 'node:crypto'
import type { Request, RequestHandler, ErrorRequestHandler } from 'express'
import { elapsed, log, requestContext } from './logger.js'

// Only literal mounts. Express can unwind baseUrl before the final error
// handler, and JSON parsing or authorization can reject before route matching.
const mounts = ['/api/admin/v1','/api/v1'].flatMap(root => [
  ...['history','branches','equipment','products','articles','promotions','loyalty','media','reviews','works']
    .map(section => root + '/' + section),
  root,
]).concat('/api/booking','/api/admin','/api')

function template(req: Request, mount:string) {
  const path = req.route?.path
  const base = req.baseUrl.toLowerCase()
  if (typeof path === 'string') {
    return (mounts.includes(base) ? base : mount) + (path === '/' ? '' : path)
  }
  return mount
}

export function httpLog(emit = log): RequestHandler {
  return (req,res,next) => {
    const requestId = randomUUID()
    res.locals.requestId = requestId
    res.set('X-Request-Id', requestId)
    if (!/^\/api(?:\/|$)/i.test(req.path)) return next()
    const start = performance.now()
    const method = req.method
    const path = req.path.toLowerCase().replace(/\/$/,'')
    const fallback = ['/api/admin/session','/api/admin/v1/history/help'].find(route => route === path)
      ?? mounts.find(base => path === base || path.startsWith(base+'/')) ?? '/api'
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
