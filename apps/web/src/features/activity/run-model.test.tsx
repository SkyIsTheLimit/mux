import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { RunActivity } from './run-activity'

const request = vi.hoisted(() => vi.fn())
vi.mock('@/features/shared/use-workspace-request', () => ({
  useWorkspaceRequest: () => request,
}))

it('sends the selected Satellite model when continuing a run and locks the choice once queued', async () => {
  const id = crypto.randomUUID()
  const model = 'fixture/alternate'
  request.mockImplementation(async (path: string) => {
    if (path === `runs/${id}/models`)
      return [{ id: model, name: 'Alternate model' }]
    if (path.includes('/session?')) return null
    return {
      id,
      status: 'completed',
      prompt: 'Original prompt',
      events: [],
      result: 'Done',
    }
  })
  const onControl = vi.fn().mockResolvedValue(true)
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <RunActivity id={id} busy={false} onControl={onControl} />
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }))
  fireEvent.click(
    screen.getByRole('button', { name: 'Coding model: Satellite default' }),
  )
  fireEvent.click(
    await screen.findByRole('menuitem', { name: /Alternate model/ }),
  )
  const modelButton = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Coding model: Alternate model',
  })
  expect(modelButton.disabled).toBe(false)
  fireEvent.change(screen.getByRole('textbox', { name: 'Continue this run' }), {
    target: { value: 'Keep going' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() => {
    expect(onControl).toHaveBeenCalledWith(id, {
      action: 'continue',
      continuationId: null,
      message: 'Keep going',
      model,
    })
    expect(modelButton.disabled).toBe(true)
  })
  client.clear()
})
