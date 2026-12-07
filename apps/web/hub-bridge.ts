import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'

export function isSatelliteRoute(path: string) {
  return /^\/api\/(?:satellite|coding-runs)(?:\/|$)/.test(path)
}

export function attachSatelliteUpgrade(
  server: Pick<NodeJS.EventEmitter, 'on'>,
) {
  const origin = process.env.MUX_HUB_URL
  if (!origin) return
  const url = new URL('/api/satellite/connect', origin)
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest
  const peers = new Set<Duplex>()
  server.on(
    'upgrade',
    (incoming: IncomingMessage, socket: Duplex, head: Buffer) => {
      if (incoming.url !== url.pathname) return
      peers.add(socket)
      socket.once('close', () => peers.delete(socket))
      const upstream = request(url, {
        headers: incoming.headers,
        timeout: 8000,
      })
      socket.on('error', () => upstream.destroy())
      socket.once('close', () => upstream.destroy())
      upstream.on('error', () => socket.destroy())
      upstream.on('timeout', () => upstream.destroy())
      upstream.once('response', (response) => {
        socket.write(
          `HTTP/1.1 ${response.statusCode} ${response.statusMessage}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
        )
        response.resume()
        socket.end()
      })
      upstream.once('upgrade', (response, target, pending) => {
        if (socket.destroyed) return target.destroy()
        target.setTimeout(0)
        const headers = response.rawHeaders.reduce<string[]>(
          (lines, value, index, all) => {
            if (index % 2 === 0) lines.push(`${value}: ${all[index + 1]}`)
            return lines
          },
          [],
        )
        socket.write(
          `HTTP/1.1 101 Switching Protocols\r\n${headers.join('\r\n')}\r\n\r\n`,
        )
        if (pending.length) socket.write(pending)
        if (head.length) target.write(head)
        socket.once('close', () => target.destroy())
        target.on('error', () => socket.destroy())
        target.once('close', () => socket.destroy())
        socket.pipe(target).pipe(socket)
      })
      upstream.end()
    },
  )
  return () => {
    for (const peer of peers) peer.destroy()
  }
}
