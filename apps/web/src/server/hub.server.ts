import { once } from 'node:events'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { readHubSettings } from './hub-config.server.ts'
import { satelliteApi } from './satellite-api/index.ts'
import { connectedSatelliteNames } from './satellites.server.ts'
import { createSatelliteSocket } from './satellite-transport.server.ts'

export async function serveHub(
  render: (request: Request) => Response | Promise<Response>,
  clientRoot: string,
) {
  const hub = await readHubSettings()
  if (!hub) throw new Error('Run mux install hub first.')
  const canonical = new URL(hub.origin)
  const app = new Hono()
  app.get('/assets/*', serveStatic({ root: clientRoot }))
  app.route('/', satelliteApi)
  app.all('*', (c) => {
    const request = c.req.raw
    const url = new URL(request.url)
    // Only the configured reverse-proxy address needs its HTTPS scheme restored.
    if (
      canonical.protocol === 'https:' &&
      (url.host === canonical.host ||
        request.headers.get('x-forwarded-host') === canonical.host)
    )
      return render(
        new Request(canonical.origin + url.pathname + url.search, request),
      )
    return render(request)
  })

  const satellite = createSatelliteSocket()
  const server = serve({
    fetch: app.fetch,
    hostname: '0.0.0.0',
    port: hub.port,
    overrideGlobalObjects: false,
  })
  server.on('upgrade', satellite.upgrade)
  await once(server, 'listening')
  return {
    origin: hub.origin,
    connectedSatellites: connectedSatelliteNames,
    async stop() {
      satellite.disconnect()
      const closed = new Promise<void>((resolve) =>
        server.close(() => resolve()),
      )
      if ('closeAllConnections' in server) server.closeAllConnections()
      await closed
    },
  }
}
