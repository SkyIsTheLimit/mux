import {
  codingArtifact,
  codingModel,
  customWorker,
  folderListing,
  gatewaySnapshot,
  run,
  runTranscriptPage,
} from '@mux/protocol'
import type { GitCommand, NewCustomWorker, RunRequest } from '@mux/protocol'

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
    listCustomWorkers: async () => customWorker.array().parse(await request('/workers/custom')),
    createCustomWorker: async (input: NewCustomWorker) =>
      customWorker.parse(await request('/workers/custom', input)),
    codingModels: async () =>
      codingModel.array().parse(await request('/runs/models')),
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
    project: async (path: string) =>
      gatewaySnapshot.parse(await request('/projects', { path })),
    session: async (id: string, path: string, offset: number) =>
      runTranscriptPage.parse(await request(`/runs/${id}/session`, { path, offset })),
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
