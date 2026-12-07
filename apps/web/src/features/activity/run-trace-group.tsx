import type { ReactNode } from 'react'
import { CircleCheckIcon, CircleXIcon, LoaderCircleIcon } from 'lucide-react'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'

export function RunTraceGroup({
  count,
  running = false,
  failed = false,
  children,
}: {
  count: number
  running?: boolean
  failed?: boolean
  children: ReactNode
}) {
  const status = running ? 'running' : failed ? 'error' : undefined
  const Icon = running
    ? LoaderCircleIcon
    : failed
      ? CircleXIcon
      : CircleCheckIcon
  return (
    <Trace>
      <TraceCollapsible defaultOpen>
        <TraceCollapsibleTrigger>
          <TraceLine status={status}>
            <TraceIcon>
              <Icon className={running ? 'animate-spin' : undefined} />
            </TraceIcon>
            <TraceTitle>
              {running ? 'Working' : 'Ran'} {count}{' '}
              {count === 1 ? 'step' : 'steps'}
            </TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent keepMounted>
          <Trace>{children}</Trace>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
