import type { Session } from '@mux/protocol'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { statusIcon } from './activity-status'

const labelByStatus = {
  queued: 'Queued',
  running: 'Running',
  completed: 'Completed',
  stopped: 'Stopped',
  failed: 'Failed',
  interrupted: 'Interrupted',
  superseded: 'Superseded',
} satisfies Record<Session['status'], string>

export function RunStatusButton({ status }: { status: Session['status'] }) {
  const Icon = statusIcon[status]
  const label = labelByStatus[status]
  const color =
    status === 'completed'
      ? 'text-green-600 dark:text-green-400'
      : status === 'failed'
        ? 'text-destructive'
        : 'text-muted-foreground'
  const icon = (
    <Icon
      aria-hidden="true"
      className={`size-4 shrink-0 motion-reduce:animate-none ${color}`}
    />
  )

  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        render={
          <Button
            type="button"
            variant="ghost"
            aria-label={`Run status: ${label}`}
          />
        }
      >
        {icon}
      </PopoverTrigger>
      <PopoverContent side="top" className="w-auto">
        <PopoverTitle className="flex items-center gap-2">
          {icon}
          {label}
        </PopoverTitle>
      </PopoverContent>
    </Popover>
  )
}
