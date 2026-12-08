import { isAPIError } from 'better-auth/api'
import { getWebAuth } from './auth.server'

export async function forwardHub(request: Request, path?: string) {
  const hub = process.env.MUX_HUB_URL
  if (!hub) return new Response(null, { status: 503 })
  let token: string
  try {
    const auth = await getWebAuth(request)
    const result = await auth.api.getToken({ headers: request.headers })
    token = result.token
  } catch (error) {
    const status = isAPIError(error) && error.statusCode === 401 ? 401 : 503
    return Response.json(
      {
        error:
          status === 401 ? 'Sign in to access Mux.' : 'Mux is unavailable.',
      },
      { status },
    )
  }
  const incoming = new URL(request.url)
  const target = new URL(hub)
  const route = new URL(path ?? incoming.href, incoming)
  target.pathname = route.pathname
  target.search = route.search
  const forward = new Request(target, request)
  forward.headers.delete('host')
  forward.headers.set('Authorization', 'Bearer ' + token)
  const selected = forward.headers
    .get('cookie')
    ?.match(/(?:^|;\s*)(mux_workspace=[\w-]+)/)?.[1]
  if (selected) forward.headers.set('cookie', selected)
  else forward.headers.delete('cookie')
  return fetch(forward, { redirect: 'manual' }).catch((cause: unknown) => {
    if (request.signal.aborted) throw cause
    return new Response(null, { status: 503 })
  })
}
