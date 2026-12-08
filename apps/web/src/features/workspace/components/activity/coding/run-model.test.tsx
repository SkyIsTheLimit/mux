import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CodingRunModelSelector } from './run-model-selector'
import { RunActivity } from './run-activity'

const request = vi.hoisted(() => vi.fn())
vi.mock('@/features/workspace/hooks/use-workspace-request', () => ({
  useWorkspaceClient: () => ({ request, workspaceKey: 'workspace-a' }),
}))
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

it('sends the selected Satellite model when continuing a run and locks the choice once queued', async () => {
  const id = crypto.randomUUID()
  const model = 'fixture/alternate'
  request.mockImplementation(async (path: string) => {
    if (path === `runs/${id}/models`)
      return {
        defaultModel: 'fixture/default',
        models: [{ id: model, name: 'Alternate model' }],
      }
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
    await screen.findByRole('button', {
      name: 'Coding model: Satellite Default (fixture/default)',
    }),
  )
  expect(
    (await screen.findByRole('dialog', { name: 'Coding model' })).getAttribute(
      'data-slot',
    ),
  ).toBe('popover-content')
  fireEvent.click(await screen.findByRole('button', { name: 'fixture' }))
  fireEvent.click(
    await screen.findByRole('button', { name: /Alternate model/ }),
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

it('searches across providers, opens provider pages in the mobile sheet, and keeps five recents', async () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  const models = Array.from({ length: 6 }, (_, index) => ({
    id: `${index < 2 ? 'alpha' : 'beta/vendor'}/model-${index}`,
    name: `Model ${index}`,
  }))
  request.mockResolvedValue({ defaultModel: models[0].id, models })
  const onChange = vi.fn()
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <CodingRunModelSelector runId={crypto.randomUUID()} onChange={onChange} />
    </QueryClientProvider>,
  )
  const trigger = await screen.findByRole('button', {
    name: 'Coding model: Satellite Default (alpha/model-0)',
  })
  fireEvent.click(trigger)
  const sheet = await screen.findByRole('dialog', { name: 'Coding model' })
  expect(sheet.getAttribute('data-slot')).toBe('drawer-popup')
  expect(within(sheet).queryByText('Recently Selected')).toBeNull()
  fireEvent.click(within(sheet).getByRole('button', { name: 'alpha' }))
  expect(within(sheet).getByRole('button', { name: 'Model 0' })).toBeTruthy()
  expect(within(sheet).queryByRole('button', { name: /Model 3/ })).toBeNull()
  const search = within(sheet).getByRole('searchbox')
  fireEvent.change(search, { target: { value: 'Model 0' } })
  expect(
    within(sheet).getByRole('button', { name: /Model 0.*alpha\/model-0/ }),
  ).toBeTruthy()
  fireEvent.click(
    within(sheet).getByRole('button', { name: 'Back to providers' }),
  )
  expect(within(sheet).getByRole('region', { name: 'Providers' })).toBeTruthy()
  fireEvent.change(search, { target: { value: 'beta Model 3' } })
  expect(within(sheet).queryByRole('region', { name: 'Providers' })).toBeNull()
  expect(
    within(sheet).getByRole('button', {
      name: /Model 3.*beta\/vendor\/model-3/,
    }),
  ).toBeTruthy()
  expect(within(sheet).queryByRole('button', { name: /Model 2/ })).toBeNull()
  fireEvent.click(within(sheet).getByRole('button', { name: /Model 3/ }))
  expect(onChange).toHaveBeenLastCalledWith(models[3].id)
  localStorage.setItem(
    'mux.recent-coding-models',
    JSON.stringify(models.slice(0, 5).map(({ id }) => id)),
  )
  fireEvent.click(trigger)
  const reopened = within(
    await screen.findByRole('dialog', { name: 'Coding model' }),
  )
  const recent = reopened.getByRole('region', { name: 'Recently Selected' })
  expect(within(recent).getAllByRole('button')).toHaveLength(5)
  fireEvent.change(reopened.getByRole('searchbox'), {
    target: { value: 'Model 5' },
  })
  fireEvent.click(reopened.getByRole('button', { name: /Model 5/ }))
  expect(JSON.parse(localStorage.getItem('mux.recent-coding-models')!)).toEqual(
    [models[5].id, ...models.slice(0, 4).map(({ id }) => id)],
  )
  client.clear()
})
