import type { ReactNode } from 'react'
import { cn } from '@mux/ui/utils'

export function Artifact({
  children,
  className,
  href,
}: {
  children: ReactNode
  className?: string
  href?: string
}) {
  const container = cn('block min-w-0 rounded-md', className)
  if (!href) return <div className={container}>{children}</div>

  return (
    <a
      href={href}
      download
      className={cn(container, 'focus-visible:outline-ring')}
    >
      {children}
    </a>
  )
}
