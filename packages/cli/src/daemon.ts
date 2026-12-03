import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { manageProcess } from './process.ts'
import { webDirectory } from './state.ts'

const role = process.argv[2]
const watched = process.argv[3] === '--managed-watch'
try {
  if (role === 'hub') {
    await manageProcess(role, async (directory) => {
      process.env.MUX_HUB_STATE = directory
      process.chdir(fileURLToPath(webDirectory))
      const development = process.env.MUX_CLI_DEV === '1'
      process.env.NODE_ENV = development ? 'development' : 'production'
      const envFile = process.env.MUX_ENV_FILE ?? '.env'
      if (existsSync(envFile)) process.loadEnvFile(envFile)
      if (development) {
        const { startDevelopmentHub } = (await import(
          new URL('dev-hub.ts', webDirectory).href
        )) as typeof import('../../../apps/web/dev-hub.ts')
        return startDevelopmentHub()
      }
      process.env.MUX_STATE_DIR = directory
      const build = fileURLToPath(new URL('dist/', webDirectory))
      if (!existsSync(join(build, 'server/server.js')))
        throw new Error('Build Mux first with pnpm build.')
      // Keep both halves of the running build together when Vite replaces dist.
      const cache = fileURLToPath(new URL('node_modules/.cache/', webDirectory))
      mkdirSync(cache, { recursive: true })
      const runtime = mkdtempSync(join(cache, 'mux-hub-'))
      process.once('exit', () =>
        rmSync(runtime, { recursive: true, force: true }),
      )
      cpSync(build, runtime, { recursive: true })
      const entry = pathToFileURL(join(runtime, 'server/server.js'))
      const { default: application } = (await import(entry.href)) as {
        default: {
          startHub: (clientRoot: string) => Promise<{
            origin: string
            stop: () => Promise<void>
            connectedSatellites: () => Promise<string[]>
          }>
        }
      }
      const service = await application.startHub(join(runtime, 'client'))
      return {
        ...service,
        status: () => `Hub running at ${service.origin} (PID ${process.pid})`,
      }
    })
  } else if (role === 'satellite') {
    const { serveSatellite } = await import('./satellite.ts')
    await manageProcess(role, serveSatellite, watched)
  } else {
    throw new Error('Unknown Mux service.')
  }
  if (!watched) process.send?.({})
} catch (error) {
  const message =
    error instanceof Error ? error.message : 'Mux failed to start.'
  console.error(message)
  if (!watched && process.send)
    process.send({ error: message }, () => process.exit(1))
  else process.exit(1)
}
