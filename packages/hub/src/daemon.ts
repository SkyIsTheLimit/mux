import { channel } from 'node:diagnostics_channel'
import { hubEventsChannel } from '@mux/protocol'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { serveHub } from './hub.server.ts'
import { seedDevelopmentHub } from './hub-config.server.ts'

process.env.MUX_HUB_STATE ??= join(
  process.env.MUX_STATE_DIR || join(homedir(), '.mux'),
  'hub',
)

try {
  if (process.env.MUX_CLI_DEV === '1') await seedDevelopmentHub()
  const hub = await serveHub()
  const { origin, satelliteOrigin, satellitePort, webOrigin, webPort } = hub
  process.send?.({ origin, satellitePort, webOrigin, webPort })
  if (!process.send) {
    console.log(`Web BFF upstream: ${origin}`)
    console.log(`Satellite endpoint: ${satelliteOrigin}`)
  }
  const events = channel(hubEventsChannel)
  const publishToCli = (event: unknown) => {
    if (process.connected) process.send?.({ event }, () => {})
  }
  if (process.send) events.subscribe(publishToCli)
  let stopping: Promise<void> | undefined
  const stop = () => {
    events.unsubscribe(publishToCli)
    stopping ??= hub.stop().finally(() => process.exit(0))
  }
  process.on('disconnect', stop)
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
} catch (cause) {
  const error = cause instanceof Error ? cause.message : 'Hub failed to start.'
  if (process.send) process.send({ error }, () => process.exit(1))
  else {
    console.error(error)
    process.exitCode = 1
  }
}
