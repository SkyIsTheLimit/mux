import { stopBotRuntime } from '@mux/bot-runtime/process-client'
import { once } from 'node:events'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { ensureHubNetwork } from './hub-network.ts'
import { readHubSettings } from './hub-config.server.ts'
import { satelliteApi } from './satellite-api/index.ts'
import { connectedSatelliteNames } from './satellites.server.ts'
import { createSatelliteSocket } from './satellite-transport.server.ts'
import { getPlugins } from './plugins/installed.ts'
import { workspaceHttp } from './workspace-http.ts'

export async function serveHub() {
  const settings = await readHubSettings()
  if (!settings) throw new Error('Run mux install hub first.')
  await getPlugins()
  ensureHubNetwork(process.env.MUX_HUB_STATE ?? '', settings.network)
  const { hubPort, hubUrl, webPort, webUrl } = settings.network
  const app = new Hono()
    .route('/', workspaceHttp)
    .get('/internal/satellites', async (c) =>
      c.json(await connectedSatelliteNames()),
    )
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
    hostname: '127.0.0.1',
    port: 0,
    overrideGlobalObjects: false,
  })
  const satelliteServer = serve({
    fetch: satelliteApi.fetch,
    hostname: '0.0.0.0',
    port: hubPort,
    overrideGlobalObjects: false,
  })
  satelliteServer.on('upgrade', satellite.upgrade)
  try {
    await Promise.all([
      once(server, 'listening'),
      once(satelliteServer, 'listening'),
    ])
  } catch (error) {
    await Promise.all([closeServer(server), closeServer(satelliteServer)])
    throw error
  }
  const address = server.address()
  if (!address || typeof address === 'string')
    throw new Error('Hub has no HTTP address.')
  return {
    origin: `http://127.0.0.1:${address.port}`,
    satelliteOrigin: hubUrl,
    webOrigin: webUrl,
    webPort,
    async stop() {
      satellite.disconnect()
      await Promise.all([closeServer(server), closeServer(satelliteServer), stopBotRuntime()])
    },
  }
}

function closeServer(server: ReturnType<typeof serve>) {
  const closed = new Promise<void>((resolve) => server.close(() => resolve()))
  if ('closeAllConnections' in server) server.closeAllConnections()
  return closed
}
