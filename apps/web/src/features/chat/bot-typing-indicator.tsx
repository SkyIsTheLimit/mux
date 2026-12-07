import { EllipsisIcon } from 'lucide-react'

const list = new Intl.ListFormat('en')

export function BotTypingIndicator({ names }: { names: string[] }) {
  return (
    <div
      role="status"
      className="flex min-w-0 shrink-0 items-center gap-1.5 px-1 text-sm text-muted-foreground"
    >
      <EllipsisIcon
        aria-hidden="true"
        className="size-4 shrink-0 motion-safe:animate-pulse"
      />
      <span className="min-w-0 wrap-anywhere">
        {list.format(names)} {names.length === 1 ? 'is' : 'are'} typing
      </span>
    </div>
  )
}
