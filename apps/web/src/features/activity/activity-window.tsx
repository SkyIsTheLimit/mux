import { useLayoutEffect, useRef, useState } from 'react'

import type { ReactNode, Ref } from 'react'
import { Maximize2Icon, Minimize2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function ActivityWindow({
  children,
  label,
  controls,
  scrollRef,
}: {
  children: ReactNode
  label: string
  controls?: ReactNode
  scrollRef?: Ref<HTMLDivElement>
}) {
  const [maximized, setMaximized] = useState(false)
  const toggleLabel = maximized
    ? 'Restore activity window'
    : 'Expand activity window'
  const overlay = useRef<HTMLDivElement>(null)
  const [controlHeight, setControlHeight] = useState(0)
  const hasControls = Boolean(controls)

  useLayoutEffect(() => {
    const node = overlay.current
    if (!hasControls || !node) return
    const measure = () => setControlHeight(node.offsetHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasControls])

  return (
    <section
      aria-label={label}
      data-activity-maximized={maximized}
      className={cn(
        'flex min-w-0 flex-col overflow-hidden border border-border/25',
        maximized
          ? 'visible absolute inset-0 z-10 bg-background'
          : 'relative h-100 rounded-lg',
      )}
    >
      <div
        ref={scrollRef}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-12 pb-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        style={hasControls ? { paddingBottom: controlHeight + 24 } : undefined}
      >
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="absolute top-3 right-3 z-10"
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={() => setMaximized((current) => !current)}
        >
          {maximized ? <Minimize2Icon /> : <Maximize2Icon />}
        </Button>
        <div className="mx-auto w-full min-w-0 max-w-3xl">{children}</div>
      </div>
      {hasControls && (
        <div
          ref={overlay}
          data-slot="activity-window-overlay"
          className="pointer-events-none absolute inset-x-3 bottom-3 *:pointer-events-auto"
        >
          {controls}
        </div>
      )}
    </section>
  )
}
