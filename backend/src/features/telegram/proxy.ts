import { Agent, type RequestOptions } from 'node:https'
import { connect } from 'node:net'
import type { Duplex } from 'node:stream'
import { connect as secure } from 'node:tls'

const target = 'api.telegram.org'
const hostname = Buffer.from(target, 'ascii')
// SOCKS5 CONNECT, domain address (the proxy resolves Telegram), port 443.
const request = Buffer.concat([Buffer.from([5, 1, 0, 3, hostname.length]), hostname, Buffer.from([1, 187])])

// Deliberately limited to the anonymous SOCKS5 listener on the private bot network.
// Only pass a TLS socket to node-fetch. A failed handshake must never fall back to direct egress.
class TelegramAgent extends Agent {
  constructor(private readonly proxy: URL) {
    super({ keepAlive: true, maxSockets: 12, maxFreeSockets: 2 })
  }

  override createConnection(options: RequestOptions, done: (error: Error | null, socket: Duplex) => void) {
    if (options.host !== target || Number(options.port) !== 443) throw new Error('Invalid Telegram endpoint')
    const socket = connect(Number(this.proxy.port), this.proxy.hostname)
    let greeting = true
    let response = Buffer.alloc(0)
    const fail = () => {
      cleanup()
      socket.destroy()
      done(new Error('Telegram proxy unavailable'), socket)
    }
    const timer = setTimeout(fail, 12_000)
    function cleanup() {
      clearTimeout(timer)
      socket.off('error', fail).off('close', fail).off('data', read)
    }
    function read(chunk: Buffer) {
      response = Buffer.concat([response,chunk])
      if (response.length < 2) return
      if (response[0] !== 5 || response[1] !== 0) return fail()
      if (greeting) {
        if (response.length !== 2) return fail()
        greeting = false
        response = Buffer.alloc(0)
        socket.write(request)
        return
      }
      if (response.length < 5) return
      const type = response[3]
      const length = type === 1 ? 10 : type === 4 ? 22 : type === 3 ? 7 + response[4] : 0
      if (!length || response[2] !== 0 || response.length > length) return fail()
      if (response.length < length) return
      cleanup()
      const tls = secure({ socket, servername: target, rejectUnauthorized: true })
      const timeout = setTimeout(() => tls.destroy(new Error('Telegram TLS timeout')), 12_000)
      tls.once('secureConnect', () => clearTimeout(timeout)).once('close', () => clearTimeout(timeout))
      done(null,tls)
    }
    socket.once('error', fail).once('close', fail).on('data', read)
    socket.write(Buffer.from([5, 1, 0]))
    return undefined
  }
}

export function telegramClient(proxyUrl = process.env.TELEGRAM_PROXY_URL) {
  if (!proxyUrl) return {}
  const proxy = URL.parse(proxyUrl)
  if (proxy?.protocol !== 'socks5h:' || !proxy.hostname || !Number(proxy.port) ||
      proxy.username || proxy.password || proxy.search || proxy.hash || proxy.pathname) {
    throw new Error('Invalid TELEGRAM_PROXY_URL')
  }
  return {
    timeoutSeconds: 55,
    baseFetchConfig: { agent: new TelegramAgent(proxy), redirect: 'error' as const },
  }
}
