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
