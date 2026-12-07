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

  const localOrigin = `http://127.0.0.1:${port}`
  const hostname = new URL(settings.origin).hostname
  const publicOrigin = parseHubOrigin(
    process.env.MUX_HUB_PUBLIC_URL ?? `http://${hostname}:${port}`,
  )
  return { port, localOrigin, publicOrigin }
}
