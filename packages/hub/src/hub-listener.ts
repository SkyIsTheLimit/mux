import { parseHubOrigin } from '@mux/protocol'

export function hubListener(settings: { port: number; origin: string }) {
  const port = Number(
    process.env.MUX_HUB_PORT ??
      (settings.port === 65535 ? 65534 : settings.port + 1),
  )
  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    port === settings.port
  )
    throw new Error(
      'MUX_HUB_PORT must be a port between 1 and 65535 other than the Web BFF port.',
    )

  const host = process.env.MUX_HUB_HOST ?? '0.0.0.0'
  const localHost =
    host === '0.0.0.0' ? '127.0.0.1' : host === '::' ? '::1' : host
  const localOrigin = `http://${localHost.includes(':') ? `[${localHost}]` : localHost}:${port}`
  const browser = new URL(settings.origin)
  const configured = process.env.MUX_HUB_PUBLIC_URL
  const publicOrigin = configured
    ? parseHubOrigin(configured)
    : browser.protocol === 'http:'
      ? `http://${browser.hostname}:${port}`
      : localOrigin
  return { host, port, localOrigin, publicOrigin }
}
