import { useEffect } from 'react'

const mobileQuery = '(max-width: 767px)'

export function useVisualViewport() {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    const root = document.documentElement
    const mobile = window.matchMedia(mobileQuery)
    const clear = () => {
      root.style.removeProperty('--mux-viewport-height')
      root.style.removeProperty('--mux-viewport-top')
      root.style.removeProperty('--mux-viewport-bottom')
    }

    const update = () => {
      // Leave native framing alone while pinch-zoomed.
      if (!mobile.matches || viewport.scale !== 1) {
        clear()
        return
      }
      const top = Math.max(0, viewport.offsetTop)
      const height = Math.max(0, viewport.height)
      root.style.setProperty('--mux-viewport-top', `${top}px`)
      root.style.setProperty('--mux-viewport-height', `${height}px`)
      // Keep the shell at layout top. The composer follows the visible bottom;
      // the header compensates for pan separately.
      root.style.setProperty('--mux-viewport-bottom', `${top + height}px`)
    }

    let frame = 0
    function followKeyboard(event: FocusEvent) {
      if (
        !mobile.matches ||
        !(event.target instanceof HTMLElement) ||
        (!event.target.matches('textarea, input') &&
          !event.target.isContentEditable)
      )
        return

      cancelAnimationFrame(frame)
      const until = performance.now() + 550
      // Safari can update viewport geometry before delivering resize/scroll.
      const sample = (now: number) => {
        update()
        frame = now < until ? requestAnimationFrame(sample) : 0
      }
      sample(performance.now())
    }

    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, { passive: true })
    document.addEventListener('focusin', followKeyboard)
    document.addEventListener('focusout', followKeyboard)
    mobile.addEventListener('change', update)
    return () => {
      cancelAnimationFrame(frame)
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update)
      document.removeEventListener('focusin', followKeyboard)
      document.removeEventListener('focusout', followKeyboard)
      mobile.removeEventListener('change', update)
      clear()
    }
  }, [])
}
