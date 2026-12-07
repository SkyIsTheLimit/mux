import { channel } from 'node:diagnostics_channel'
import { hubEventsChannel } from '@mux/protocol'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'

type HubAddress = {
  origin: string
  satelliteOrigin: string
  webOrigin: string
  webPort: number
}

export async function startHubProcess() {
  const entry = fileURLToPath(
    new URL('../../hub/src/daemon.ts', import.meta.url),
  )
  const child = fork(entry, [], {
    execArgv: [],
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  })
  const events = channel(hubEventsChannel)
  child.on('message', (message: unknown) => {
    if (message && typeof message === 'object' && 'event' in message)
      events.publish(message.event)
  })
  const exited = once(child, 'exit')
  async function stop() {
    child.kill('SIGTERM')
    await exited
  }
  try {
    const hub = await Promise.race([
      once(child, 'message').then(
        ([value]) => value as HubAddress | { error: string },
      ),
      exited.then(() => ({ error: 'Hub stopped during startup.' })),
    ])
    if ('error' in hub) throw new Error(hub.error)
    return {
      ...hub,
      stop,
      async connectedSatellites(): Promise<string[]> {
        const response = await fetch(hub.origin + '/internal/satellites', {
          signal: AbortSignal.timeout(5000),
        })
        if (!response.ok)
          throw new Error('Could not read connected Satellites.')
        return response.json()
      },
    }
  } catch (error) {
    await stop()
    throw error
  }
}
