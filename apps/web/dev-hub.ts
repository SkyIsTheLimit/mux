import { createServer } from 'vite'
import { seedDevelopmentHub } from './src/server/hub-config.server.ts'

export async function startDevelopmentHub() {
  const hub = await seedDevelopmentHub()
  const vite = await createServer({
    server: { host: true, port: hub.port },
  })
  try {
    await vite.listen()
  } catch (error) {
    await vite.close()
    throw error
  }
  return {
    status: () => `Dev Hub running at ${hub.origin} (PID ${process.pid})`,
    stop: () => vite.close(),
  }
}
