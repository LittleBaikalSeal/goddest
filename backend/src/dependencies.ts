import type { Client } from 'minio'
import { AsyncLocalStorage } from 'node:async_hooks'
import { Readable } from 'node:stream'
import { availability, elapsed, log, requestContext } from './logger.js'

type Dependency = 'postgres'|'minio'
type Operation = 'read'|'write'|'connect'|'probe'|'transaction'
const state = { postgres: availability('postgres'), minio: availability('minio') }
const threshold = Number(process.env.SLOW_OPERATION_MS)
const slowMs = threshold > 0 && Number.isFinite(threshold) ? threshold : 1000

export function operationTimer(dependency:Dependency,operation:Operation) {
  const started = performance.now()
  const requestId = requestContext.getStore()
  let completed = false
  return (error?: unknown) => {
    if (completed) return
    completed = true
    const durationMs = elapsed(started)
    const fields = {dependency,operation,durationMs,requestId}
    if (error) {
      const connection = operation === 'connect' || operation === 'probe' ||
        /^(08|53|57P0|E(CONN|HOST|PIPE|NET|TIMEDOUT|AI_)|ENOTFOUND)/.test((error as NodeJS.ErrnoException).code ?? '')
      if (connection) state[dependency](false)
      log('error','dependency.failed',{...fields,code:connection ? 'CONNECTION' : dependency === 'postgres' ? 'DATABASE' : 'STORAGE'})
    } else {
      if (operation !== 'connect') state[dependency](true)
      if (durationMs >= slowMs) log('warn','dependency.slow',fields)
    }
  }
}

// pg-pool dispatches pool.query via a callback on a borrowed client. Direct callers use promises.
// Preserve both calling conventions, including the release callback and synchronous throws.
export function observePg<T extends (...args: never[]) => unknown>(fn:T, operation?: Operation): T {
  return new Proxy(fn,{
    apply(target,receiver,args) {
      const text = typeof args[0] === 'string' ? args[0] : args[0]?.text ?? ''
      const kind = operation ?? (/^\s*(SELECT|SHOW|VALUES)\b/i.test(text) ? 'read'
        : /^\s*(BEGIN|COMMIT|ROLLBACK)\b/i.test(text) ? 'transaction' : 'write')
      const done = operationTimer('postgres',kind)
      const callback = args.at(-1)
      if (typeof callback === 'function') {
        // A queued pool acquisition can be fulfilled in the context of another request.
        args[args.length-1] = AsyncLocalStorage.bind(function(this:unknown,...result:unknown[]) {
          done(result[0])
          return callback.apply(this,result)
        })
      }
      try {
        const value = Reflect.apply(target,receiver,args)
        if (value instanceof Promise) value.then(()=>done(),done)
        return value
      } catch (error) { done(error); throw error }
    },
  })
}

const operations = new Map<string,Operation>([
  ['bucketExists','probe'],['getObject','read'],['getPartialObject','read'],['fGetObject','read'],
  ['listObjectsV2','read'],['fPutObject','write'],['putObject','write'],['removeObject','write'],
])
export function observedStorage(client:Client):Client {
  return new Proxy(client,{
    get(target,key) {
      const method = Reflect.get(target,key)
      const op = operations.get(String(key))
      if (!op) return method
      return (...args:unknown[]) => {
        const done = operationTimer('minio',op)
        function complete(result:unknown) {
          if (result instanceof Readable) {
            result.once('end',()=>done())
            result.once('error',done)
          } else if (op === 'probe' && result === false) done(new Error())
          else done()
        }
        try {
          const value = Reflect.apply(method,target,args)
          if (value instanceof Promise) value.then(complete,done)
          else complete(value)
          return value
        } catch (error) { done(error); throw error }
      }
    },
  })
}
