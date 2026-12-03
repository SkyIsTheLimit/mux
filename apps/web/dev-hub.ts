import { createServer, isRunnableDevEnvironment } from 'vite'
import { seedDevelopmentHub } from './src/server/hub-config.server.ts'
import type * as SatelliteSessions from './src/server/satellites.server.ts'

export async function startDevelopmentHub() {
  const hub = await seedDevelopmentHub()
  const vite = await createServer({
    server: { host: true, port: hub.port },
  })
  const ssr = vite.environments.ssr
  try {
    if (!isRunnableDevEnvironment(ssr))
      throw new Error('Mux needs the Vite Node SSR server.')
    await vite.listen()
  } catch (error) {
    await vite.close()
    throw error
  }
  return {
    status: () => `Dev Hub running at ${hub.origin} (PID ${process.pid})`,
    stop: () => vite.close(),
    async connectedSatellites() {
      const { connectedSatelliteNames } = await ssr.runner.import<
        typeof SatelliteSessions
      >('/src/server/satellites.server.ts')
      return connectedSatelliteNames()
    },
  }
}
