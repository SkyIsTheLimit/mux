import {
  CircleCheckIcon,
  CircleMinusIcon,
  CircleXIcon,
  ClockIcon,
} from 'lucide-react'
import { Spinner } from '@mux/ui/spinner'

export const statusIcon = {
  queued: ClockIcon,
  running: Spinner,
  completed: CircleCheckIcon,
  stopped: CircleMinusIcon,
  failed: CircleXIcon,
  interrupted: CircleMinusIcon,
  superseded: CircleMinusIcon,
}
