import {
  codingArtifact,
  codingModelCatalog,
  customWorker,
  folderEntry,
  folderListing,
  gatewaySnapshot,
  rawRunSessionPage,
  run,
  runTranscriptPage,
} from '@mux/protocol'
import type {
  GitCommand,
  NewCustomWorker,
  RunRequest,
  RunSessionFormat,
} from '@mux/protocol'

export class GatewayRejected extends Error {
  readonly status: number

  constructor(message: string, status = 409) {
    super(message)
    this.status = status
  }
}

export function gatewayClient(
  request: (path: string, body?: object) => Promise<unknown>,
) {
  return {
    listCustomWorkers: async () =>
      customWorker.array().parse(await request('/workers/custom')),
    createCustomWorker: async (input: NewCustomWorker) =>
      customWorker.parse(await request('/workers/custom', input)),
    codingModels: async (id: string, path: string) =>
      codingModelCatalog.parse(await request(`/runs/${id}/models`, { path })),
    snapshot: async () => gatewaySnapshot.parse(await request('/')),
    artifact: async (runId: string, id: string) =>
      codingArtifact.parse(await request(`/runs/${runId}/artifacts/${id}`)),
    folders: async (path?: string) =>
      folderListing.parse(
        await request(
          path === undefined
            ? '/folders'
            : '/folders?' + new URLSearchParams({ path }),
        ),
      ),
    createFolder: async (path: string, name: string) =>
      folderEntry.parse(await request('/folders', { path, name })),
    project: async (path: string) =>
      gatewaySnapshot.parse(await request('/projects', { path })),
    session: async (
      id: string,
      path: string,
      offset: number,
      format: RunSessionFormat,
    ) => {
      const data = await request(`/runs/${id}/session`, {
        path,
        offset,
        format,
      })
      return format === 'raw'
        ? rawRunSessionPage.parse(data)
        : runTranscriptPage.parse(data)
    },
    git: (path: string, command: GitCommand) =>
      request('/git', { path, command }),
    start: async (input: RunRequest) =>
      run.parse(await request('/runs', input)),
    control: (id: string, command: object) =>
      request(`/runs/${id}/control`, command),
  }
}

type Client = ReturnType<typeof gatewayClient>
export type GatewayClient = Omit<
  Client,
  | 'artifact'
  | 'git'
  | 'session'
  | 'codingModels'
  | 'listCustomWorkers'
  | 'createCustomWorker'
> &
  Partial<Pick<Client, 'artifact'>>
