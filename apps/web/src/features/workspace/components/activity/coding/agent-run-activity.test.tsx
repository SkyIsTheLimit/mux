import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { CodingAgentRunActivity } from './agent-run-activity'

const request = vi.hoisted(() => vi.fn())
vi.mock('@/features/workspace/hooks/use-workspace-request', () => ({
  useWorkspaceClient: () => ({ request, workspaceKey: 'workspace-a' }),
}))

it('keeps previously loaded session text through an offline refresh and retries on demand', async () => {
  const id = crypto.randomUUID()
  const text =
    JSON.stringify({
      type: 'message',
      message: { role: 'assistant', content: 'Recorded reply' },
    }) + '\n'
  request.mockResolvedValueOnce({ text, next: null })
  request.mockRejectedValueOnce(new Error('The Satellite is offline.'))
  request.mockResolvedValueOnce({
    text: text.replace('Recorded reply', 'Reconnected reply'),
    next: null,
  })
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <CodingAgentRunActivity
        run={{
          id,
          status: 'completed',
          prompt: 'Test',
          result: '',
          events: [],
        }}
        scrollRef={{ current: null }}
      />
    </QueryClientProvider>,
  )
  expect(await screen.findByText('Recorded reply')).toBeTruthy()
  await act(() => client.refetchQueries({ queryKey: ['run-transcript', id] }))
  expect(screen.getByText('Recorded reply')).toBeTruthy()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Retry refreshing session' }),
  )
  expect(await screen.findByText('Reconnected reply')).toBeTruthy()
  await waitFor(() => expect(screen.queryByText('Recorded reply')).toBeNull())
  client.clear()
})
