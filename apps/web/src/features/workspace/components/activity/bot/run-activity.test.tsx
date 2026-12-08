import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Activity } from '../activity'

const request = vi.hoisted(() => vi.fn())
vi.mock('@/features/workspace/hooks/use-workspace-request', () => ({
  useActiveWorkspace: () => ({ workspaceKey: 'workspace-a' }),
  useWorkspaceClient: () => ({ request, workspaceKey: 'workspace-a' }),
}))
vi.mock('@/features/workspace/server/read-workspace-resource', () => ({
  readWorkspaceResource: ({
    data,
    signal,
  }: {
    data: { resource: string }
    signal?: AbortSignal
  }) => request(data.resource, undefined, 'GET', signal),
}))

it('opens a bot run with its recorded trigger, user message, and reply without coding controls', async () => {
  const id = crypto.randomUUID()
  request.mockImplementation(async (path: string) =>
    path === 'activity'
      ? [
          {
            id,
            kind: 'bot',
            title: 'Bot run title',
            status: 'completed',
            startedAt: Date.now(),
            attachments: [],
          },
        ]
      : {
          trigger: 'chat_message',
          input: 'Find a match',
          inputFromUser: true,
          reply: '**I found a match.**',
          trace: [
            {
              id: 'step',
              parentId: null,
              type: 'model_generation',
              name: 'Model',
              startedAt: '2026-12-04T17:36:12.000Z',
              endedAt: '2026-12-04T17:36:12.500Z',
              model: 'gpt-6.2-sol',
              provider: 'openai',
              tool: null,
              error: 'The model provider API key expired.',
            },
          ],
        },
  )
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <Activity busy={false} onControl={vi.fn()} />
    </QueryClientProvider>,
  )
  const row = await screen.findByRole('button', { name: 'Bot run title' })
  expect(request).toHaveBeenCalledTimes(1)
  const status = screen.getByRole('button', { name: 'Run status: Completed' })
  expect(row.contains(status)).toBe(false)
  fireEvent.click(status)
  const hint = await screen.findByRole('dialog', { name: 'Completed' })
  expect(hint.querySelector('svg.lucide-circle-check')).not.toBeNull()
  expect(row.getAttribute('aria-expanded')).toBe('false')
  fireEvent.keyDown(hint, { key: 'Escape' })
  fireEvent.click(row)
  const activity = within(
    screen.getByRole('region', { name: 'Bot run activity' }),
  )
  expect(await activity.findByText('Started by a chat message')).toBeTruthy()
  expect(activity.getByText('Find a match')).toBeTruthy()
  expect(
    activity
      .getByText('I found a match.')
      .closest('[data-streamdown="strong"]'),
  ).not.toBeNull()
  const trace = activity.getByRole('button', { name: 'Ran 1 step' })
  expect(trace.getAttribute('aria-expanded')).toBe('true')
  expect(
    activity.getByText('Find a match').compareDocumentPosition(trace) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(
    trace.compareDocumentPosition(activity.getByText('I found a match.')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  const step = activity.getByRole('button', { name: 'Model' })
  expect(step.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(step)
  expect(await activity.findByText('openai / gpt-6.2-sol')).toBeTruthy()
  expect(activity.getByText('The model provider API key expired.')).toBeTruthy()
  fireEvent.click(trace)
  expect(trace.getAttribute('aria-expanded')).toBe('false')
  expect(activity.queryByRole('textbox')).toBeNull()
  expect(activity.queryByRole('button', { name: 'Continue' })).toBeNull()
  expect(request).toHaveBeenCalledWith(
    `bot-runs/${id}/activity`,
    undefined,
    'GET',
    expect.any(AbortSignal),
  )
  fireEvent.click(row)
  expect(screen.queryByRole('region', { name: 'Bot run activity' })).toBeNull()
  client.clear()
})

it('does not treat an unfinished recorded span as live for a completed run', async () => {
  const id = crypto.randomUUID()
  request.mockImplementation(async (path: string) =>
    path === 'activity'
      ? [
          {
            id,
            kind: 'bot',
            title: 'Finished run',
            status: 'completed',
            startedAt: Date.now(),
            attachments: [],
          },
        ]
      : {
          trigger: 'manual',
          input: null,
          inputFromUser: false,
          reply: 'Done',
          trace: [
            {
              id: 'unfinished-span',
              parentId: null,
              type: 'model_generation',
              name: 'Model span',
              startedAt: '2026-12-04T17:36:12.000Z',
              endedAt: null,
              model: null,
              provider: null,
              tool: null,
              error: null,
            },
          ],
        },
  )
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <Activity busy={false} onControl={vi.fn()} />
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Finished run' }))
  expect(await screen.findByRole('button', { name: 'Ran 1 step' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Working 1 step' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Model span' }))
  expect(await screen.findByText('End time was not recorded.')).toBeTruthy()
  client.clear()
})
