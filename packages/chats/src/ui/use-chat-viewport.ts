import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { ChatMessage } from '@mux/protocol'

// Allow for fractional and rounded scroll metrics (including mobile zoom).
const bottomThreshold = 8

export function useChatViewport(
  messages?: readonly ChatMessage[],
  sentMessageId?: string,
) {
  const frameRef = useRef<HTMLElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const sentMessageRef = useRef<HTMLDivElement>(null)
  const revealedMessageId = useRef<string>(undefined)
  const following = useRef(true)
  const [showJumpButton, setShowJumpButton] = useState(false)

  function recordScrollPosition(viewport: HTMLDivElement) {
    if (!viewport.clientHeight) return
    following.current =
      viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <=
      bottomThreshold
    setShowJumpButton(!following.current)
  }

  const syncScroll = useEffectEvent(() => {
    const viewport = viewportRef.current
    if (!viewport?.clientHeight) return

    // Use the position from before layout changed. Checking the distance now
    // would mistake new content or a smaller viewport for scrolling up.
    if (following.current) viewport.scrollTop = viewport.scrollHeight

    const sent = sentMessageRef.current
    if (sent && sentMessageId !== revealedMessageId.current) {
      revealedMessageId.current = sentMessageId
      const view = viewport.getBoundingClientRect()
      const { scrollPaddingTop, scrollPaddingBottom } =
        getComputedStyle(viewport)
      const top = view.top + (parseFloat(scrollPaddingTop) || 0)
      const bottom = view.bottom - (parseFloat(scrollPaddingBottom) || 0)
      const message = sent.getBoundingClientRect()
      if (message.top < top || message.height > bottom - top) {
        viewport.scrollTop += message.top - top
      } else if (message.bottom > bottom) {
        viewport.scrollTop += message.bottom - bottom
      }
    }

    recordScrollPosition(viewport)
  })

  useLayoutEffect(() => {
    const frame = frameRef.current
    const viewport = viewportRef.current
    const content = contentRef.current
    if (!frame || !viewport || !content) return

    // Callers position their own children; tagged edges reserve scroll space.
    let top: HTMLElement | null = null
    let bottom: HTMLElement | null = null
    const measure = () => {
      for (const [edge, element] of [
        ['--chat-top', top],
        ['--chat-bottom', bottom],
      ] as const) {
        if (element) frame.style.setProperty(edge, `${element.offsetHeight}px`)
        else frame.style.removeProperty(edge)
      }
      syncScroll()
    }
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    observer.observe(content)

    const bindEdge = (selector: string, previous: HTMLElement | null) => {
      const next = frame.querySelector<HTMLElement>(selector)
      if (next !== previous) {
        if (previous) observer.unobserve(previous)
        if (next) observer.observe(next)
      }
      return next
    }

    const bindEdges = () => {
      top = bindEdge(':scope > [data-chat-edge="top"]', top)
      bottom = bindEdge(':scope > [data-chat-edge="bottom"]', bottom)
      measure()
    }
    bindEdges()
    const overlayObserver = new MutationObserver(bindEdges)
    overlayObserver.observe(frame, { childList: true })
    return () => {
      overlayObserver.disconnect()
      observer.disconnect()
    }
  }, [])

  useLayoutEffect(() => {
    syncScroll()
  }, [messages, sentMessageId])
  function jumpToEnd() {
    const viewport = viewportRef.current
    if (!viewport) return
    viewport.focus({ preventScroll: true })
    viewport.scrollTop = viewport.scrollHeight
    recordScrollPosition(viewport)
  }

  return {
    frameRef,
    viewportRef,
    contentRef,
    sentMessageRef,
    showJumpButton,
    recordScrollPosition,
    jumpToEnd,
  }
}
