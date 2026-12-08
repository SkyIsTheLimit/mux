import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { ChatMessage } from '@mux/protocol'
import { expect, it, vi } from 'vitest'
import { Chat } from './chat'

const prompt: ChatMessage = {
  id: 'prompt',
  role: 'user',
  content: 'Earlier prompt',
  attachments: [],
}
const reply: ChatMessage = {
  id: 'reply',
  role: 'assistant',
  content: 'New reply',
  attachments: [],
}

it('renders chat messages and keeps caller-positioned children out of the message log', () => {
  render(
    <Chat messages={[prompt]}>
      <header className="absolute top-0">Bot avatar</header>
      <footer className="absolute bottom-0">
        <textarea aria-label="Write a message" />
      </footer>
    </Chat>,
  )
  const chat = within(screen.getByRole('region', { name: 'Chat' }))
  const log = within(chat.getByRole('log'))
  expect(log.getByText('Earlier prompt')).toBeTruthy()
  expect(log.queryByText('Bot avatar')).toBeNull()
  expect(log.queryByRole('textbox')).toBeNull()
  expect(chat.getByText('Bot avatar')).toBeTruthy()
  expect(chat.getByRole('textbox', { name: 'Write a message' })).toBeTruthy()
})

it('keeps the viewport position when a reply arrives while reading older messages', () => {
  const { rerender } = render(<Chat messages={[prompt]} />)
  const viewport = screen.getByRole('region', { name: 'Messages' })
  Object.defineProperties(viewport, {
    clientHeight: { value: 400 },
    scrollHeight: { value: 1600 },
  })
  viewport.scrollTop = 260
  fireEvent.scroll(viewport)

  rerender(<Chat messages={[prompt, reply]} />)
  expect(screen.getByText('New reply')).toBeTruthy()
  expect(viewport.scrollTop).toBe(260)
  expect(screen.getByRole('button', { name: 'Scroll to end' })).toBeTruthy()
})

it('keeps one resize observer during rerenders and rebinds a replaced overlay', async () => {
  const observe = vi.fn()
  const unobserve = vi.fn()
  const disconnect = vi.fn()
  const create = vi.fn()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor() {
        create()
      }
      observe = observe
      unobserve = unobserve
      disconnect = disconnect
    },
  )
  try {
    const { rerender, unmount } = render(
      <Chat messages={[prompt]}>
        <header data-chat-edge="top">Initial avatar</header>
      </Chat>,
    )
    const original = screen.getByText('Initial avatar')
    rerender(
      <Chat messages={[prompt, reply]}>
        <header data-chat-edge="top">Updated avatar</header>
      </Chat>,
    )
    expect(create).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Updated avatar')).toBe(original)
    rerender(
      <Chat messages={[prompt, reply]}>
        <header data-chat-edge="top" key="replacement">
          New avatar
        </header>
      </Chat>,
    )
    await waitFor(() =>
      expect(observe).toHaveBeenCalledWith(screen.getByText('New avatar')),
    )
    expect(unobserve).toHaveBeenCalledWith(original)
    expect(create).toHaveBeenCalledTimes(1)
    unmount()
    expect(disconnect).toHaveBeenCalledTimes(1)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('shows the bot name below the reply only when the chat has multiple bots', () => {
  const messages = [{ ...reply, authorName: 'Review Bot' }]
  const { rerender } = render(<Chat messages={messages} botCount={1} />)
  expect(screen.queryByText('Review Bot')).toBeNull()
  expect(screen.getByText('Review Bot:').classList.contains('sr-only')).toBe(
    true,
  )

  rerender(<Chat messages={messages} botCount={2} />)

  const label = screen.getByText('Review Bot')
  const bubble = label.closest('[data-slot="bubble-content"]')
  if (!(bubble instanceof HTMLElement)) throw new Error('Missing reply bubble')
  expect(within(bubble).getByText(reply.content)).toBeTruthy()
  expect(bubble.lastElementChild).toBe(label)
})

it('quotes an older prompt only and lets either bot reply jump to that prompt', () => {
  const newerPrompt = { ...prompt, id: 'newer', content: 'Latest prompt' }
  render(
    <Chat
      botCount={2}
      messages={[
        prompt,
        newerPrompt,
        { ...reply, authorName: 'Mux', replyToMessageId: prompt.id },
        {
          ...reply,
          id: 'review',
          authorName: 'Review Bot',
          replyToMessageId: prompt.id,
        },
        {
          ...reply,
          id: 'latest-reply',
          authorName: 'Review Bot',
          replyToMessageId: newerPrompt.id,
        },
      ]}
    />,
  )
  const quotes = screen.getAllByRole('button', {
    name: 'Jump to replied-to message: Earlier prompt',
  })
  expect(quotes).toHaveLength(2)
  expect(screen.queryByRole('button', { name: /Latest prompt/ })).toBeNull()
  expect(screen.getAllByText('Review Bot')).toHaveLength(2)
  const original = document.querySelector('[data-message-id="prompt"]')!
  const scroll = vi.fn()
  Object.defineProperty(original, 'scrollIntoView', { value: scroll })
  fireEvent.click(quotes[1])
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest' })
  expect(document.activeElement?.getAttribute('data-message-id')).toBe(
    prompt.id,
  )
})

it('constrains long quoted links without removing the full text', () => {
  const link = 'https://example.test/' + 'x'.repeat(600)
  render(
    <Chat
      messages={[
        { ...prompt, content: link },
        { ...prompt, id: 'later', content: 'Later prompt' },
        { ...reply, replyToMessageId: prompt.id },
      ]}
    />,
  )
  const preview = screen.getByRole('button', {
    name: /Jump to replied-to message/,
  })
  expect(preview.parentElement?.classList.contains('max-w-full')).toBe(true)
  expect(preview.classList.contains('max-w-full')).toBe(true)
  const snippet = within(preview).getByText(link)
  expect(snippet.classList.contains('truncate')).toBe(true)
})
