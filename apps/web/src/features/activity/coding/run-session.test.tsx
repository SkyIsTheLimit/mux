import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { ActivityWindow } from '../activity-window'
import { RunSession } from '@mux/core/coding-agents/components'
import { ChatMarkdown } from '@/features/chat/chat-markdown'
import { EventActivity } from '../event-activity'
import { UserMessageActivity } from '../user-message-activity'

it('shows the full recorded session, preserving the event order', () => {
  const events = ['read', 'edit', 'read', 'Agent finished']
  render(
    <ActivityWindow label="Coding run session">
      <RunSession
        prompt={'Original task\nAdditional detail'}
        events={events}
        result="Final result"
        status="completed"
        renderers={{
          Markdown: ChatMarkdown,
          Event: EventActivity,
          Prompt: UserMessageActivity,
        }}
      />
    </ActivityWindow>,
  )

  const window = within(
    screen.getByRole('region', { name: 'Coding run session' }),
  )
  expect(window.queryByText('Prompt')).toBeNull()
  expect(window.getByText('Original task Additional detail')).toBeTruthy()
  const log = within(window.getByRole('list', { name: 'Run events' }))
  expect(log.getAllByRole('listitem').map((item) => item.textContent)).toEqual(
    events,
  )
  expect(window.getByText('Final result')).toBeTruthy()
})
