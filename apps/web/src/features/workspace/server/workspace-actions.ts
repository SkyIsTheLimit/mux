import { createServerFn } from '@tanstack/react-start'
import { workspaceAction } from '@mux/protocol'

export const selectWorkspace = createServerFn({ method: 'POST' })
  .validator(workspaceAction)
  .handler(async ({ data }) => {
    const { getRequest, setCookie } =
      await import('@tanstack/react-start/server')
    const { forwardHub } = await import('@/server/hub-client')
    const incoming = getRequest()
    const headers = new Headers(incoming.headers)
    headers.set('Content-Type', 'application/json')
    headers.delete('Content-Length')
    const response = await forwardHub(
      new Request(incoming.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
      }),
      '/internal/workspace',
    )
    const value = await response.json().catch(() => null)
    if (!response.ok || !value)
      throw new Error(value?.error ?? 'Could not open that workspace.')
    setCookie('mux_workspace', value.id, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: value.secure,
      maxAge: 60 * 60 * 24 * 365,
    })
  })
