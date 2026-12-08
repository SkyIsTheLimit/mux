import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MuxAvatar } from './mux-avatar'

vi.mock('@/features/settings/components/bot/bot-settings-editor', () => ({
  BotSettingsEditor: ({ onClose }: { onClose: () => void }) => (
    <button onClick={onClose}>Cancel</button>
  ),
}))

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('shows a decorative CLI loader on each side of the name only while chat is pending', () => {
  const { rerender } = render(<MuxAvatar workspaceKey="workspace-a" />)
  const name = screen.getByText('Mux')
  const status = screen.getByRole('status')
  expect(name.previousElementSibling).toBeNull()
  expect(name.nextElementSibling).toBeNull()
  expect(status.textContent).toBe('')

  rerender(<MuxAvatar workspaceKey="workspace-a" pending />)
  const loaders = [name.previousElementSibling, name.nextElementSibling]
  for (const loader of loaders) {
    expect(loader?.getAttribute('aria-hidden')).toBe('true')
  }
  expect(screen.getAllByRole('status')).toEqual([status])
  expect(status.textContent).toBe('Mux is active')

  rerender(<MuxAvatar workspaceKey="workspace-a" pending={false} />)
  expect(name.previousElementSibling).toBeNull()
  expect(name.nextElementSibling).toBeNull()
  expect(status.textContent).toBe('')
})

it('opens the instructions from either the portrait or name and restores focus on cancel', async () => {
  render(<MuxAvatar workspaceKey="workspace-a" pending />)
  const trigger = screen.getByRole('button', { name: 'Mux instructions' })
  const portrait = trigger.querySelector('[data-slot=avatar]')!
  const name = screen.getByText('Mux')

  for (const target of [portrait, name]) {
    trigger.focus()
    fireEvent.click(target)
    const editor = await screen.findByRole('dialog', {
      name: 'Bot settings',
    })
    fireEvent.click(within(editor).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  }
})

it('wakes for the editor without implying that a run is active', () => {
  const { rerender } = render(<MuxAvatar workspaceKey="workspace-a" />)
  const trigger = screen.getByRole('button', { name: 'Mux instructions' })
  const state = () =>
    trigger
      .querySelector('[data-character-state]')
      ?.getAttribute('data-character-state')

  expect(state()).toBe('idle')
  fireEvent.click(trigger)
  expect(state()).toBe('awake')
  expect(trigger.closest('h1')?.nextElementSibling?.textContent).toBe('')

  rerender(<MuxAvatar workspaceKey="workspace-a" pending />)
  expect(state()).toBe('working')
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(state()).toBe('working')
  rerender(<MuxAvatar workspaceKey="workspace-a" />)
  expect(state()).toBe('idle')
})
