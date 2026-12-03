import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.env.MUX_CLI_DEV = '1'
process.env.MUX_STATE_DIR =
  process.env.MUX_DEV_STATE_DIR ??
  fileURLToPath(new URL('../../../.mux-dev/', import.meta.url))

const envFile =
  process.env.MUX_ENV_FILE ??
  fileURLToPath(new URL('../../../.env', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)

await import('./index.ts')
