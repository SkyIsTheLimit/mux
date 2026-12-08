const endpoint = '/api/workspace/'

export function hubClientForWorkspace(workspaceKey: string) {
  async function request(
    path = '',
    body?: object,
    method = body ? 'POST' : 'GET',
    signal?: AbortSignal,
  ) {
    const response = await fetch(endpoint + path, {
      method,
      signal,
      headers: {
        'X-Mux-Workspace': workspaceKey,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    return readWorkspaceResponse(response)
  }
  return { workspaceKey, request }
}

export async function readWorkspaceResponse(response: Response) {
  if (!response.ok) {
    const result = await response.json().catch(() => null)
    const message =
      typeof result?.error === 'string'
        ? result.error
        : 'Mux could not reach the Hub.'
    throw new Error(message)
  }
  if (response.status !== 204) return response.json()
}
