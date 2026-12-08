import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { Run, Session } from '@mux/protocol'
import { expect, it, vi } from 'vitest'
import { Activity, BotRunActivity, CodingAgentActivity } from './index'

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

it('selects one activity filter at a time and keeps it visible when nothing matches', async () => {
  const entry = {
    startedAt: Date.now(),
    status: 'completed',
    attachments: [],
  } as const
  request.mockResolvedValue([
    { ...entry, id: crypto.randomUUID(), kind: 'bot', title: 'Bot response' },
    { ...entry, id: crypto.randomUUID(), kind: 'coding', title: 'Fix tests' },
  ])
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <Activity busy={false} onControl={vi.fn()} />
    </QueryClientProvider>,
  )

  const filters = within(await screen.findByLabelText('Filter activity'))
  const all = filters.getByRole('button', { name: 'All', pressed: true })
  const coding = filters.getByRole('button', { name: 'Coding Agents' })
  const bots = filters.getByRole('button', { name: 'Bot Runs' })
  expect(screen.getByText('Bot response')).toBeTruthy()
  expect(screen.getByText('Fix tests')).toBeTruthy()

  fireEvent.click(coding)
  expect(screen.queryByText('Bot response')).toBeNull()
  expect(screen.getByText('Fix tests')).toBeTruthy()
  fireEvent.click(bots)
  expect(screen.getByText('Bot response')).toBeTruthy()
  expect(screen.queryByText('Fix tests')).toBeNull()
  fireEvent.click(bots)
  expect(filters.getByRole('button', { name: 'Bot Runs', pressed: true })).toBe(
    bots,
  )
  expect(screen.queryByText('Fix tests')).toBeNull()
  expect(screen.getByText('Bot response')).toBeTruthy()

  fireEvent.click(filters.getByRole('button', { name: 'Others' }))
  expect(screen.getByRole('status').textContent).toBe(
    'No activity matches this filter',
  )
  fireEvent.click(all)
  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.getByText('Bot response')).toBeTruthy()
  expect(screen.getByText('Fix tests')).toBeTruthy()
  client.clear()
})

it('shows the empty timeline separately from no filter matches', async () => {
  request.mockResolvedValue([])
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <Activity busy={false} onControl={vi.fn()} />
    </QueryClientProvider>,
  )
  expect(await screen.findByText('No activity yet')).toBeTruthy()
  expect(
    screen.getByRole('button', { name: 'All', pressed: true }),
  ).toBeTruthy()
  client.clear()
})

it('opens recorded coding activity with controls and keeps user attribution on bot cards', async () => {
  const botId = crypto.randomUUID()
  const codingId = crypto.randomUUID()
  const attachmentId = crypto.randomUUID()
  const startedAt = Date.now()
  const activity: Session[] = [
    {
      id: botId,
      kind: 'bot',
      title: 'Find a match',
      titleFromUserMessage: true,
      startedAt,
      status: 'completed',
      attachments: [
        {
          id: attachmentId,
          filename: 'match.md',
          category: 'Markdown',
          preview: '# Match',
          botRunId: botId,
          codingRunId: null,
        },
      ],
    },
    {
      id: codingId,
      kind: 'coding',
      title: 'Coding run',
      startedAt,
      status: 'running',
      attachments: [],
    },
  ]
  const run: Run = {
    id: codingId,
    status: 'running',
    events: ['read'],
    result: '',
    prompt: 'Read the files',
  }
  request.mockImplementation(async (path: string) => {
    if (path === 'activity') return activity
    if (path.endsWith('/session?format=raw&offset=0'))
      return {
        text:
          [
            { type: 'session', version: 3 },
            {
              type: 'message',
              message: { role: 'user', content: 'Read the files' },
            },
            {
              type: 'message',
              message: {
                role: 'assistant',
                content: [
                  {
                    type: 'toolCall',
                    name: 'read',
                    arguments: { path: 'README.md' },
                  },
                ],
              },
            },
            {
              type: 'message',
              message: {
                role: 'toolResult',
                toolName: 'read',
                content: [{ type: 'text', text: 'README content' }],
              },
            },
          ]
            .map((row) => JSON.stringify(row))
            .join('\n') + '\n',
        next: 300,
      }
    if (path.endsWith('/session?format=raw&offset=300'))
      return {
        text:
          '{"type":"message","message":{"role":"assistant","content":"**Read the README.**"}}\n' +
          '{"type":"custom","payload":"<div>"}\n',
        next: null,
      }
    return run
  })
  const onControl = vi.fn().mockResolvedValue(true)
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <Activity busy={false} onControl={onControl} />
    </QueryClientProvider>,
  )

  const link = await screen.findByRole('link', { name: 'match.md' })
  expect(link.getAttribute('href')).toBe(
    `/api/workspace/artifacts/${attachmentId}`,
  )
  expect(
    screen
      .getByRole('button', { name: 'Find a match' })
      .getAttribute('aria-expanded'),
  ).toBe('false')
  const message = screen.getByText('Find a match')
  expect(message.closest('li')?.querySelector('svg.lucide-user')).not.toBeNull()
  expect(
    message.closest('li')?.querySelector('svg.lucide-circle-check'),
  ).toBeNull()
  expect(request).toHaveBeenCalledTimes(1)

  const coding = screen.getByRole('button', {
    name: 'Coding run',
  })
  expect(screen.queryByText('CODING AGENT /')).toBeNull()
  expect(coding.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(coding)
  expect(coding.getAttribute('aria-expanded')).toBe('true')
  const details = await screen.findByRole('region', { name: 'Run activity' })
  expect(await within(details).findByText('Read the files')).toBeTruthy()
  const summary = await within(details).findByRole('button', {
    name: /Ran \d+ steps/,
  })
  expect(summary.getAttribute('aria-expanded')).toBe('true')
  const toolInput = await within(details).findByRole('button', { name: 'read' })
  const toolResult = within(details).getByRole('button', {
    name: 'read result',
  })
  expect(toolInput.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(toolInput)
  expect(toolInput.getAttribute('aria-expanded')).toBe('true')
  expect(await within(details).findByText(/"path": "README.md"/)).toBeTruthy()
  fireEvent.click(toolResult)
  expect(await within(details).findByText('README content')).toBeTruthy()
  expect(
    within(details).queryByRole('button', { name: 'Show full session' }),
  ).toBeNull()
  const response = await within(details).findByText('Read the README.')
  expect(response.getAttribute('data-streamdown')).toBe('strong')
  expect(
    within(details).getByText('Read the files').closest('[data-variant=muted]'),
  ).not.toBeNull()
  fireEvent.click(
    await within(details).findByRole('button', { name: 'custom' }),
  )
  const record = await within(details).findByText(
    '{"type":"custom","payload":"<div>"}',
  )
  expect(record.querySelector('div')).toBeNull()
  const sessionWindow = within(
    screen.getByRole('region', { name: 'Coding run session' }),
  )
  expect(sessionWindow.getByRole('button', { name: 'Stop run' })).toBeTruthy()
  const prompt = sessionWindow.getByRole('textbox', {
    name: 'Message the coding agent',
  })
  fireEvent.change(prompt, { target: { value: 'Add tests' } })
  const expand = sessionWindow.getByRole('button', {
    name: 'Expand activity window',
  })
  expect(expand.querySelector('.lucide-maximize-2')).not.toBeNull()
  expect(expand.parentElement?.classList.contains('overflow-y-auto')).toBe(true)
  expect(expand.classList.contains('absolute')).toBe(true)
  fireEvent.click(expand)
  const restore = sessionWindow.getByRole('button', {
    name: 'Restore activity window',
  })
  expect(restore).toBe(expand)
  expect(restore.querySelector('.lucide-minimize-2')).not.toBeNull()
  expect(restore.closest('section')?.dataset.activityMaximized).toBe('true')
  expect(
    sessionWindow.getByRole('textbox', { name: 'Message the coding agent' }),
  ).toBe(prompt)
  fireEvent.click(restore)
  expect(
    sessionWindow.getByRole('button', { name: 'Expand activity window' }),
  ).toBe(expand)
  expect(expand.closest('section')?.dataset.activityMaximized).toBe('false')
  expect((prompt as HTMLTextAreaElement).value).toBe('Add tests')
  expect(sessionWindow.queryByRole('button', { name: 'Stop run' })).toBeNull()
  const followUp = sessionWindow.getByRole('button', { name: 'Follow up' })
  expect(followUp.querySelector('.lucide-arrow-right')).not.toBeNull()
  fireEvent.click(followUp)
  await waitFor(() =>
    expect(onControl).toHaveBeenCalledWith(codingId, {
      action: 'followUp',
      continuationId: null,
      message: 'Add tests',
    }),
  )
  expect(
    await sessionWindow.findByRole('button', { name: 'Stop run' }),
  ).toBeTruthy()

  fireEvent.change(prompt, { target: { value: 'Use a fixture instead' } })
  fireEvent.click(
    sessionWindow.getByRole('button', { name: 'Choose send action' }),
  )
  const steerItem = await screen.findByRole('menuitem', { name: 'Steer' })
  expect(steerItem.querySelector('.lucide-arrow-up')).not.toBeNull()
  expect(
    screen
      .getByRole('menuitem', { name: 'Follow up' })
      .querySelector('.lucide-arrow-right'),
  ).not.toBeNull()
  fireEvent.click(steerItem)
  const steer = sessionWindow.getByRole('button', { name: 'Steer' })
  expect(steer.querySelector('.lucide-arrow-up')).not.toBeNull()
  fireEvent.click(steer)
  await waitFor(() =>
    expect(onControl).toHaveBeenCalledWith(codingId, {
      action: 'steer',
      continuationId: null,
      message: 'Use a fixture instead',
    }),
  )
  fireEvent.click(
    await sessionWindow.findByRole('button', { name: 'Stop run' }),
  )
  expect(onControl).toHaveBeenCalledWith(codingId, {
    action: 'stop',
    continuationId: null,
  })

  fireEvent.click(screen.getByRole('button', { name: 'Coding run' }))
  await waitFor(() => {
    expect(screen.queryByRole('region', { name: 'Run activity' })).toBeNull()
  })
  client.clear()
})

it('shows the failure message for each activity type', () => {
  const failed = {
    id: crypto.randomUUID(),
    startedAt: Date.now(),
    status: 'failed',
  } as const
  const client = new QueryClient()
  const { container } = render(
    <QueryClientProvider client={client}>
      <ol>
        <BotRunActivity
          entry={{ ...failed, attachments: [], title: 'Bot run' }}
          expanded={false}
          onToggle={vi.fn()}
        />
        <CodingAgentActivity
          entry={{ ...failed, attachments: [], title: 'Coding run' }}
          expanded={false}
          onToggle={vi.fn()}
          busy={false}
          onControl={vi.fn()}
        />
      </ol>
    </QueryClientProvider>,
  )

  const [bot, coding] = screen.getAllByRole('listitem')
  expect(container.querySelector('svg.lucide-bot')).not.toBeNull()
  expect(within(bot).getByText('Bot session failed.')).toBeTruthy()
  expect(within(coding).getByText('Coding run failed.')).toBeTruthy()
})

it('keeps the same composer through Continue, queueing, and start', async () => {
  const id = crypto.randomUUID()
  const run: Run = {
    id,
    status: 'completed',
    prompt: 'Original instructions',
    events: [],
    result: 'Done',
  }
  const activity = [
    {
      id,
      kind: 'coding',
      title: 'Completed work',
      startedAt: Date.now() - 1000,
      status: 'completed',
      attachments: [],
    },
  ]
  request.mockImplementation(async (path: string) => {
    if (path === 'activity') return activity
    if (path.includes('/session?')) return null
    return run
  })
  const onControl = vi.fn().mockResolvedValue(true)
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <Activity busy={false} onControl={onControl} />
    </QueryClientProvider>,
  )
  fireEvent.click(
    await screen.findByRole('button', {
      name: 'Completed work',
    }),
  )
  const continueButton = await screen.findByRole('button', { name: 'Continue' })
  const window = within(
    screen.getByRole('region', { name: 'Coding run session' }),
  )
  expect(window.getByRole('button', { name: 'Continue' })).toBe(continueButton)
  expect(
    continueButton.closest('[data-slot="activity-window-overlay"]'),
  ).not.toBeNull()
  fireEvent.click(continueButton)
  const prompt = window.getByRole('textbox', { name: 'Continue this run' })
  expect(prompt.closest('[data-slot="activity-window-overlay"]')).not.toBeNull()
  fireEvent.change(prompt, { target: { value: 'Keep going' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() =>
    expect(onControl).toHaveBeenCalledWith(id, {
      action: 'continue',
      continuationId: null,
      message: 'Keep going',
    }),
  )
  expect(
    await window.findByPlaceholderText('Waiting for the run to start…'),
  ).toBe(prompt)
  expect(
    window.getByRole<HTMLButtonElement>('button', { name: 'Stop run' })
      .disabled,
  ).toBe(true)
  expect(window.queryByRole('button', { name: 'Continue' })).toBeNull()

  const continuationId = crypto.randomUUID()
  run.status = 'queued'
  run.continuationId = continuationId
  await client.invalidateQueries({ queryKey: ['run', id] })
  await waitFor(() =>
    expect(
      window.getByRole<HTMLButtonElement>('button', { name: 'Stop run' })
        .disabled,
    ).toBe(false),
  )
  expect(
    window.getByRole('textbox', { name: 'Message the coding agent' }),
  ).toBe(prompt)
  expect(screen.queryByRole('button', { name: 'Cancel queued run' })).toBeNull()
  fireEvent.change(prompt, { target: { value: 'Also run tests' } })
  fireEvent.keyDown(prompt, { key: 'Enter' })
  expect(onControl).toHaveBeenCalledTimes(1)
  expect(window.getByRole('button', { name: 'Stop run' })).toBeTruthy()

  run.status = 'running'
  await client.invalidateQueries({ queryKey: ['run', id] })
  expect(await window.findByRole('button', { name: 'Follow up' })).toBeTruthy()
  expect(
    window.getByRole('textbox', { name: 'Message the coding agent' }),
  ).toBe(prompt)
  expect((prompt as HTMLTextAreaElement).value).toBe('Also run tests')
  fireEvent.click(window.getByRole('button', { name: 'Follow up' }))
  await waitFor(() =>
    expect(onControl).toHaveBeenCalledWith(id, {
      action: 'followUp',
      continuationId,
      message: 'Also run tests',
    }),
  )
  client.clear()
})

it('renders only the viewport rows of a long full coding session', async () => {
  const id = crypto.randomUUID()
  const startedAt = Date.now()
  const run: Run = {
    id,
    status: 'completed',
    events: [],
    result: '',
    prompt: 'Session',
  }
  const saved = Array.from({ length: 300 }, (_, index) =>
    JSON.stringify({
      type: 'message',
      message: { role: 'assistant', content: 'Session item ' + index },
    }),
  ).join('\n')
  request.mockImplementation(async (path: string) => {
    if (path === 'activity')
      return [
        {
          id,
          kind: 'coding',
          title: 'Long session',
          startedAt,
          status: 'completed',
          attachments: [],
        },
      ]
    if (path.includes('/session?')) return { text: saved, next: null }
    return run
  })
  const height = vi
    .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    .mockImplementation(function (this: HTMLElement) {
      return this.tabIndex === 0 ? 300 : 60
    })
  const viewportHeight = vi
    .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
    .mockImplementation(function (this: HTMLElement) {
      return this.tabIndex === 0 ? 300 : 60
    })
  const client = new QueryClient()
  try {
    render(
      <QueryClientProvider client={client}>
        <Activity busy={false} onControl={vi.fn()} />
      </QueryClientProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Long session' }))
    const first = await screen.findByText('Session item 0')
    const list = first.closest('ol')!
    await waitFor(() =>
      expect(list.querySelectorAll('li[data-index]').length).toBeGreaterThan(0),
    )
    expect(list.children.length).toBeLessThan(30)
    expect(within(list).queryByText('Session item 150')).toBeNull()
    const viewport = list.closest<HTMLElement>('[tabindex="0"]')!
    viewport.scrollTop = 150 * 72
    fireEvent.scroll(viewport)
    await waitFor(() =>
      expect(within(list).queryByText('Session item 0')).toBeNull(),
    )
    expect(list.children.length).toBeLessThan(30)
    expect(Number(list.querySelector('li')?.dataset.index)).toBeGreaterThan(100)
  } finally {
    client.clear()
    height.mockRestore()
    viewportHeight.mockRestore()
  }
})
