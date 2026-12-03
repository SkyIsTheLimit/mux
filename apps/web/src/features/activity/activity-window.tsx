import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

export function ActivityWindow({
  children,
  label,
  controls,
}: {
  children: ReactNode
  label: string
  controls?: ReactNode
}) {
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
      className="relative h-[400px] min-w-0 shrink-0 overflow-hidden rounded-2xl border border-border"
    >
      <div
        tabIndex={0}
        className="h-full overflow-y-auto p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        style={hasControls ? { paddingBottom: controlHeight + 24 } : undefined}
      >
        {children}
      </div>
      {hasControls && (
        <div
          ref={overlay}
          data-slot="activity-window-overlay"
          className="pointer-events-none absolute inset-x-3 bottom-3 [&>*]:pointer-events-auto"
        >
          {controls}
        </div>
      )}
    </section>
  )
}
