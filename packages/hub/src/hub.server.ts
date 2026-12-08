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
import { createWorkspaceHttp } from './workspace-http.ts'
import { createWorkspaceResolver } from './workspace-auth.server.ts'

export async function serveHub() {
  const settings = await readHubSettings()
  if (!settings) throw new Error('Run mux install hub first.')
  await getPlugins()
  ensureHubNetwork(process.env.MUX_HUB_STATE ?? '', settings.network)
  const { hubPort, hubUrl, webPort, webUrl } = settings.network
  const resolveWorkspace = createWorkspaceResolver(webPort, {
    userId: settings.ownerUserId,
    actorId: settings.ownerActorId,
  })
  const app = new Hono()
    .route('/', createWorkspaceHttp(resolveWorkspace))
    .get('/internal/satellites', async (c) =>
      c.json(await connectedSatelliteNames()),
    )
  const satellite = createSatelliteSocket()
  const server = serve({
    fetch: app.fetch,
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
