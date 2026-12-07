export function publicWebUrl(request: Request) {
  const incoming = new URL(request.url)
  const canonical =
    process.env.MUX_WEB_ORIGIN && new URL(process.env.MUX_WEB_ORIGIN)
  if (
    !canonical ||
    canonical.protocol !== 'https:' ||
    (incoming.host !== canonical.host &&
      request.headers.get('x-forwarded-host') !== canonical.host)
  )
    return incoming
  canonical.pathname = incoming.pathname
  canonical.search = incoming.search
  return canonical
}

export function forwardHub(request: Request, path?: string) {
  const hub = process.env.MUX_HUB_URL
  if (!hub) return Promise.resolve(new Response(null, { status: 503 }))
  const incoming = new URL(request.url)
  const target = new URL(hub)
  const route = new URL(path ?? incoming.href, incoming)
  target.pathname = route.pathname
  target.search = route.search
  const forward = new Request(target, request)
  forward.headers.delete('host')
  forward.headers.set('X-Mux-Web-Origin', publicWebUrl(request).origin)
  return fetch(forward, { redirect: 'manual' }).catch((cause: unknown) => {
    if (request.signal.aborted) throw cause
    return new Response(null, { status: 503 })
  })
}
