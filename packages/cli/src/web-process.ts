import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { webDirectory } from './state.ts'

export async function startWebProcess(
  port: number,
  webOrigin: string,
  hubOrigin: string,
  satelliteOrigin: string,
  development: boolean,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const entry = new URL(
    development ? 'node_modules/vite/bin/vite.js' : '.output/server/index.mjs',
    webDirectory,
  )
  if (!existsSync(entry))
    throw new Error(
      'Run pnpm install and pnpm build before starting the Web BFF.',
    )
  const args = development
    ? ['--host', '--port', String(port), '--strictPort']
    : []
  const child = spawn(process.execPath, [fileURLToPath(entry), ...args], {
    cwd: webDirectory,
    env: {
      ...process.env,
      HOST: '0.0.0.0',
      PORT: String(port),
      MUX_WEB_ORIGIN: webOrigin,
      MUX_SATELLITE_ORIGIN: satelliteOrigin,
      MUX_HUB_URL: hubOrigin,
    },
    stdio: 'inherit',
  })
  const terminate = () => child.kill('SIGTERM')
  signal.addEventListener('abort', terminate, { once: true })
  const exited = once(child, 'exit').finally(() =>
    signal.removeEventListener('abort', terminate),
  )
  async function stop() {
    child.kill('SIGTERM')
    await exited
  }
  try {
    const probe = `http://127.0.0.1:${port}/api/workspace`
    await Promise.race([
      exited.then(() => {
        throw new Error('Web BFF stopped during startup.')
      }),
      (async () => {
        for (
          let attempt = 0;
          attempt < 120 && !child.killed && child.exitCode === null;
          attempt++
        ) {
          const response = await fetch(probe, {
            signal: AbortSignal.timeout(250),
          }).catch(() => undefined)
          await response?.body?.cancel()
          if (response?.status === 401) return
          await delay(100)
        }
        throw new Error('Web BFF did not become ready.')
      })(),
    ])
    return { exited, stop }
  } catch (error) {
    await stop().catch(() => {})
    throw error
  }
}
