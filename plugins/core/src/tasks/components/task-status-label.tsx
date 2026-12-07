import type { LucideIcon } from 'lucide-react'

export function TaskStatusLabel({
  icon: Icon,
  label,
  count,
}: {
  icon: LucideIcon
  label: string
  count?: number
}) {
  return (
    <span className="flex items-center gap-2 text-sm text-label font-label">
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {label}
      {count !== undefined && (
        <>
          {' '}
          <span className="text-xs text-muted-foreground tabular-nums">
            {count}
          </span>
        </>
      )}
    </span>
  )
}
