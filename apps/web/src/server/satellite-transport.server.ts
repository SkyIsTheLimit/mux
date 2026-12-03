import type { IncomingMessage } from 'node:http'
import { Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import { WebSocketServer } from 'ws'
import {
  authenticateSatellite,
  readBearer,
} from './satellite-pairing.server.ts'
import { connectSatellite } from './satellites.server.ts'

type UpgradeListener = (
  request: IncomingMessage,
  socket: Duplex,
  head: Buffer,
) => void

export function createSatelliteSocket() {
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: 2 * 1024 * 1024,
  })
  const upgrade: UpgradeListener = (request, socket, head) => {
    if (socket instanceof Socket)
      socket.setTimeout(5000, () => socket.destroy())
    socket.on('error', () => socket.destroy())
    void (async () => {
      const machine =
        request.url === '/api/satellite/connect'
          ? await authenticateSatellite(
              readBearer(request.headers.authorization),
            )
          : undefined
      if (!machine) {
        socket.end(
          'HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n',
        )
        return
      }
      if (socket.destroyed) return
      if (socket instanceof Socket) socket.setTimeout(0)
      sockets.handleUpgrade(request, socket, head, (peer) =>
        connectSatellite(machine.id, peer),
      )
    })().catch(() => socket.destroy())
  }
  function disconnect() {
    for (const socket of sockets.clients) socket.terminate()
  }
  // The next connection must use the same fresh SSR modules as the HTTP routes.
  import.meta.hot?.on('vite:beforeFullReload', disconnect)
  import.meta.hot?.dispose(disconnect)
  return { upgrade, disconnect }
}
