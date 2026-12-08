import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import type { Artifact as ArtifactRecord } from '@mux/protocol'
import { Artifact } from '@mux/core/artifacts/components'
import { ArtifactPreview } from './artifact-preview'
import { Artifacts } from './artifacts'

const request = vi.fn()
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

const files: ArtifactRecord[] = [
  {
    id: 'ad426907-290b-47dd-abcf-adc151ba088a',
    filename: 'summary.md',
    category: 'Markdown',
    preview: '# Run summary\nThis is the result.',
    botRunId: null,
    codingRunId: null,
  },
  {
    id: 'be79c811-df31-46c8-a77a-9c949611057b',
    filename: 'screen.png',
    category: 'Images',
    preview: '',
    botRunId: null,
    codingRunId: null,
  },
  {
    id: 'b03a09ee-823b-4e45-9893-5053aaf1aca2',
    filename: 'events.txt',
    category: 'Others',
    preview: '',
    botRunId: null,
    codingRunId: null,
  },
]

it('composes content in a rounded container without requiring a download', () => {
  render(
    <Artifact>
      <span>Custom preview</span>
    </Artifact>,
  )
  expect(screen.getByText('Custom preview').parentElement?.classList).toContain(
    'rounded-md',
  )
  expect(screen.queryByRole('link')).toBeNull()
})

it('keeps chat attachment previews downloadable and renders image thumbnails', () => {
  render(
    <>
      {files.map((file) => (
        <ArtifactPreview key={file.id} file={file} />
      ))}
    </>,
  )
  for (const file of files) {
    const link = screen.getByText(file.filename).closest('a')
    expect(link?.getAttribute('href')).toBe('/api/workspace/artifacts/' + file.id)
    expect(link?.hasAttribute('download')).toBe(true)
  }
  expect(screen.getByText('Run summary')).toBeTruthy()
  expect(screen.getByText('This is the result.')).toBeTruthy()
  const image = screen
    .getByText('screen.png')
    .closest('figure')
    ?.querySelector('img')
  expect(image?.getAttribute('src')).toBe(
    '/api/workspace/artifacts/' + files[1].id + '?thumbnail',
  )
  expect(image?.width).toBe(320)
})

it('organizes the gallery by category and filters by filename', async () => {
  request.mockResolvedValueOnce(files)
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <Artifacts />
    </QueryClientProvider>,
  )
  for (const file of files) {
    const group = await screen.findByRole('region', { name: file.category })
    expect(within(group).getByText(file.filename)).toBeTruthy()
  }
  const image = screen
    .getByText('screen.png')
    .closest('figure')
    ?.querySelector('img')
  expect(image?.width).toBe(175)
  fireEvent.change(screen.getByRole('searchbox'), {
    target: { value: 'SCREEN' },
  })
  expect(screen.getByRole('link', { name: 'screen.png' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: 'Markdown' })).toBeNull()
})

it('uses a spinner while loading and an alert if the gallery request fails', async () => {
  let fail!: (error: Error) => void
  request.mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject
    }),
  )
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <Artifacts />
    </QueryClientProvider>,
  )
  expect(screen.getByRole('status', { name: 'Loading artifacts' })).toBeTruthy()
  expect(screen.queryByText('Loading artifacts…')).toBeNull()
  fail(new Error('The gallery is unavailable.'))
  expect((await screen.findByRole('alert')).textContent).toContain(
    'The gallery is unavailable.',
  )
})
