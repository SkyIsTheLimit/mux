import { parseHubOrigin } from '@mux/protocol'
import { createServerFn } from '@tanstack/react-start'
import { createFileRoute } from '@tanstack/react-router'
import { SatelliteInvite } from '@/features/workspace/satellite-invite'

const loadSatelliteOrigin = createServerFn({ method: 'GET' }).handler(() => {
  const origin = process.env.MUX_HUB_PUBLIC_URL
  return origin ? parseHubOrigin(origin) : null
})

export const Route = createFileRoute('/invite')({
  loader: () => loadSatelliteOrigin(),
  component: SatelliteInvite,
})
