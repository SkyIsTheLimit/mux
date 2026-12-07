import { getRouteApi } from '@tanstack/react-router'

const endpoint = '/api/machine/'

export function useWorkspaceRequest() {
  const data = getRouteApi('/').useLoaderData()
  const workspace = data.status === 200 ? data.workspaceKey : 'local'
  const chatId = data.status === 200 ? data.snapshot.chat.id : undefined
  return async function request(
    path = '',
    body?: object,
    method = body ? 'POST' : 'GET',
    signal?: AbortSignal,
  ) {
    const response = await fetch(endpoint + path, {
      method,
      signal,
      headers: {
        'X-Mux-Workspace': workspace,
        ...(chatId && { 'X-Mux-Chat': chatId }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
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
}
