import { once } from 'node:events'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { readHubSettings } from './hub-config.server.ts'
import { satelliteApi } from './satellite-api/index.ts'
import { connectedSatelliteNames } from './satellites.server.ts'
import { createSatelliteSocket } from './satellite-transport.server.ts'
import { workspaceHttp } from './workspace-http.ts'

export async function serveHub(port = 0, host = '127.0.0.1') {
  const settings = await readHubSettings()
  if (!settings) throw new Error('Run mux install hub first.')
  const app = new Hono()
  app.route('/', satelliteApi)
  app.route('/', workspaceHttp)
  app.get('/internal/satellites', async (c) => c.json(await connectedSatelliteNames()))
  const satellite = createSatelliteSocket()
  const server = serve({
    fetch(request) {
      const origin = request.headers.get('X-Mux-Web-Origin')
      if (!origin) return app.fetch(request)
      const url = new URL(request.url)
      const forwarded = new URL(origin)
      forwarded.pathname = url.pathname
      forwarded.search = url.search
      return app.fetch(new Request(forwarded, request))
    },
    hostname: host,
    port,
    overrideGlobalObjects: false,
  })
  server.on('upgrade', satellite.upgrade)
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Hub has no HTTP address.')
  const hostname = host === '0.0.0.0' ? '127.0.0.1' : host.includes(':') ? `[${host}]` : host
  return {
    origin: `http://${hostname}:${address.port}`,
    webOrigin: settings.origin,
    webPort: settings.port,
    async stop() {
      satellite.disconnect()
      const closed = new Promise<void>((resolve) => server.close(() => resolve()))
      if ('closeAllConnections' in server) server.closeAllConnections()
      await closed
    },
  }
}
