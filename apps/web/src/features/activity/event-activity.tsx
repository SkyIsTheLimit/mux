import { ActivityIcon } from 'lucide-react'
import { TraceIcon, TraceLine } from '@/components/ui/trace'

export function EventActivity({ text }: { text: string }) {
  return (
    <TraceLine className="items-start">
      <TraceIcon>
        <ActivityIcon />
      </TraceIcon>
      <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">{text}</span>
    </TraceLine>
  )
}
