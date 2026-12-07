import type { ReactNode } from 'react'
import { CircleCheckIcon, CircleXIcon, LoaderCircleIcon } from 'lucide-react'
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'

export function RunTraceStep({
  label,
  status,
  children,
}: {
  label: string
  status?: 'running' | 'error'
  children: ReactNode
}) {
  const Icon =
    status === 'running'
      ? LoaderCircleIcon
      : status === 'error'
        ? CircleXIcon
        : CircleCheckIcon
  return (
    <TraceCollapsible>
      <TraceCollapsibleTrigger>
        <TraceLine status={status}>
          <TraceIcon>
            <Icon
              className={status === 'running' ? 'animate-spin' : undefined}
            />
          </TraceIcon>
          <TraceTitle>{label}</TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>{children}</TraceCollapsibleContent>
    </TraceCollapsible>
  )
}
