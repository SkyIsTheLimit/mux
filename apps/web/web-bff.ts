import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const webDirectory = new URL('./', import.meta.url)

export async function startWebBff(port: number, development: boolean) {
  process.chdir(fileURLToPath(webDirectory))
  if (development) {
    const { startDevelopmentWebBff } = await import('./dev-bff.ts')
    return startDevelopmentWebBff(port)
  }
  const build = fileURLToPath(new URL('dist/', webDirectory))
  if (!existsSync(join(build, 'server/server.js')))
    throw new Error('Build Mux first with pnpm build.')
  const cache = fileURLToPath(new URL('node_modules/.cache/', webDirectory))
  mkdirSync(cache, { recursive: true })
  const runtime = mkdtempSync(join(cache, 'mux-web-bff-'))
  process.once('exit', () => rmSync(runtime, { recursive: true, force: true }))
  cpSync(build, runtime, { recursive: true })
  const entry = pathToFileURL(join(runtime, 'server/server.js'))
  const { default: application } = (await import(entry.href)) as {
    default: {
      startWebBff: (
        clientRoot: string,
        port: number,
      ) => Promise<{ stop: () => Promise<void> }>
    }
  }
  return application.startWebBff(join(runtime, 'client'), port)
}
