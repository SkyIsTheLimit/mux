import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useVisualViewport } from './use-visual-viewport'

function Composer() {
  useVisualViewport()
  return <textarea aria-label="Message" />
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it('tracks keyboard height and a delayed browser pan separately', async () => {
  const viewport = Object.assign(new EventTarget(), {
    offsetTop: 0,
    height: 820,
    scale: 1,
  })
  vi.stubGlobal('visualViewport', viewport)
  vi.stubGlobal('matchMedia', () =>
    Object.assign(new EventTarget(), { matches: true }),
  )
  const { unmount } = render(<Composer />)
  const read = (part: string) =>
    document.documentElement.style.getPropertyValue('--mux-viewport-' + part)

  fireEvent.focusIn(screen.getByRole('textbox'))
  viewport.height = 490
  viewport.dispatchEvent(new Event('resize'))
  expect(read('top')).toBe('0px')
  expect(read('bottom')).toBe('490px')

  // Model Safari changing geometry before publishing the scroll event.
  viewport.offsetTop = 48
  await waitFor(() => {
    expect(read('top')).toBe('48px')
    expect(read('height')).toBe('490px')
    expect(read('bottom')).toBe('538px')
  })

  viewport.scale = 2
  viewport.dispatchEvent(new Event('resize'))
  expect(read('top')).toBe('')
  expect(read('bottom')).toBe('')
  unmount()
  expect(read('height')).toBe('')
})
