import { once } from 'node:events'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from '@tanstack/react-start/server'
import { attachSatelliteUpgrade, isSatelliteRoute } from '../hub-bridge.ts'
import { forwardHub, publicWebUrl } from './server/hub-client.ts'

const entry = createServerEntry({
  fetch: createStartHandler(defaultStreamHandler),
})

async function startWebBff(clientRoot: string, port: number) {
  const app = new Hono()
  app.get('/assets/*', serveStatic({ root: clientRoot }))
  app.all('*', (c) => {
    const request = c.req.raw
    if (isSatelliteRoute(c.req.path)) return forwardHub(request)
    const url = publicWebUrl(request)
    return entry.fetch(
      url.href === request.url ? request : new Request(url, request),
    )
  })
  const server = serve({
    fetch: app.fetch,
    hostname: '0.0.0.0',
    port,
    overrideGlobalObjects: false,
  })
  const closePeers = attachSatelliteUpgrade(server)
  await once(server, 'listening')
  return {
    async stop() {
      closePeers?.()
      const closed = new Promise<void>((resolve) =>
        server.close(() => resolve()),
      )
      if ('closeAllConnections' in server) server.closeAllConnections()
      await closed
    },
  }
}

export default Object.assign(entry, { startWebBff })
