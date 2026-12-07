import { parseHubOrigin } from '@mux/protocol'
import { createServerFn } from '@tanstack/react-start'
import { createFileRoute } from '@tanstack/react-router'
import { SatelliteInvite } from '@/features/workspace/satellite-invite'

const loadSatelliteOrigin = createServerFn({ method: 'GET' }).handler(() => {
  const origin = process.env.MUX_HUB_PUBLIC_URL
  const port = Number(process.env.MUX_HUB_PORT)
  return {
    origin: origin ? parseHubOrigin(origin) : null,
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : null,
  }
})

export const Route = createFileRoute('/invite')({
  loader: () => loadSatelliteOrigin(),
  component: SatelliteInvite,
})
