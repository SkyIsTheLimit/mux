import { createFileRoute } from '@tanstack/react-router'
import { SatelliteInvite } from '@/features/workspace/satellite-invite'

export const Route = createFileRoute('/invite')({ component: SatelliteInvite })
