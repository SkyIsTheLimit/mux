import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { snapshotBot } from './snapshot.ts'

const args = process.argv.slice(2)
if (args.length > 1 || args[0]?.startsWith('-')) {
  console.error('Usage: pnpm --filter @mux/bot-runtime studio [bot-id]')
  process.exitCode = args.length === 1 && args[0] === '--help' ? 0 : 1
} else {
  process.env.MUX_STATE_DIR ??= process.env.MUX_DEV_STATE_DIR
    ?? fileURLToPath(new URL('../../../.mux-dev/', import.meta.url))
  const envFile = process.env.MUX_ENV_FILE
    ?? fileURLToPath(new URL('../../../.env', import.meta.url))
  if (existsSync(envFile)) process.loadEnvFile(envFile)

  const directory = await mkdtemp(join(tmpdir(), 'mux-studio-'))
  try {
    const bot = await snapshotBot(directory, args[0])
    await writeFile(join(directory, 'bot.json'), JSON.stringify(bot), { mode: 0o600 })
    console.log(`Mastra Studio: ${bot.name} (${bot.id}), ${bot.hasTraces ? 'local trace snapshot' : 'no saved traces yet'}.`)
    const child = spawn('mastra', ['dev', '--dir', 'studio'], {
      env: { ...process.env, MUX_STUDIO_SNAPSHOT: directory, MASTRA_TELEMETRY_DISABLED: '1' },
      stdio: 'inherit',
    })
    const stop = () => { child.kill('SIGTERM') }
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
    try {
      const [code] = await once(child, 'close') as [number | null]
      process.exitCode = code ?? 0
    } finally {
      process.off('SIGINT', stop)
      process.off('SIGTERM', stop)
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
