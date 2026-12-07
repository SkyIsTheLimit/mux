import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseHubOrigin } from '@mux/protocol'

export type HubNetwork = {
  webUrl: string
  webPort: number
  hubUrl: string
  hubPort: number
}

export type HubNetworkOptions = {
  webUrl?: string
  webPort?: string | number
  hubUrl?: string
  hubPort?: string | number
}

function port(value: string | number, label: string) {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535)
    throw new Error(`Choose a ${label} port between 1 and 65535.`)
  return parsed
}

function httpPort(origin: string | undefined) {
  if (!origin) return
  const url = new URL(origin)
  if (url.protocol === 'http:') return Number(url.port || 80)
}

function withPort(origin: string, portNumber: number) {
  const url = new URL(origin)
  url.port = String(portNumber)
  return url.origin
}

export function resolveHubNetwork(
  changes: HubNetworkOptions,
  current?: HubNetwork,
  defaultWebPort = 3000,
): HubNetwork {
  const explicitWebUrl =
    changes.webUrl !== undefined ? parseHubOrigin(changes.webUrl) : undefined
  const explicitHubUrl =
    changes.hubUrl !== undefined ? parseHubOrigin(changes.hubUrl) : undefined
  const webPort = port(
    changes.webPort ??
      httpPort(explicitWebUrl) ??
      current?.webPort ??
      defaultWebPort,
    'web',
  )
  const webUrl =
    explicitWebUrl ??
    (current && webPort === current.webPort
      ? current.webUrl
      : current && new URL(current.webUrl).protocol === 'https:'
        ? current.webUrl
        : withPort(current?.webUrl ?? 'http://127.0.0.1', webPort))
  if (httpPort(webUrl) !== undefined && httpPort(webUrl) !== webPort)
    throw new Error('The HTTP web URL must use the web port.')

  const hubPort = port(
    changes.hubPort ??
      httpPort(explicitHubUrl) ??
      current?.hubPort ??
      (webPort === 65535 ? 65534 : webPort + 1),
    'Hub',
  )
  if (webPort === hubPort)
    throw new Error('Choose different ports for Web and Hub.')

  const base =
    new URL(webUrl).protocol === 'https:' ? 'http://127.0.0.1' : webUrl
  const previousHubUrl = current?.hubUrl
  const hubUrl =
    explicitHubUrl ??
    (current &&
    previousHubUrl &&
    (new URL(previousHubUrl).protocol === 'https:' ||
      hubPort === current.hubPort)
      ? previousHubUrl
      : withPort(previousHubUrl ?? base, hubPort))
  return { webUrl, webPort, hubUrl, hubPort }
}

export function readHubNetwork(
  directory: string,
  legacy: { origin: string; port: number },
) {
  let source: string
  try {
    source = readFileSync(join(directory, 'network.json'), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    return resolveHubNetwork({ webUrl: legacy.origin, webPort: legacy.port })
  }
  return resolveHubNetwork(JSON.parse(source) as HubNetworkOptions)
}

export function ensureHubNetwork(directory: string, network: HubNetwork) {
  try {
    writeFileSync(
      join(directory, 'network.json'),
      JSON.stringify(network, null, 2) + '\n',
      { mode: 0o600, flag: 'wx' },
    )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
}

export function saveHubNetwork(directory: string, network: HubNetwork) {
  const path = join(directory, 'network.json')
  const temporary = path + '.' + crypto.randomUUID()
  try {
    writeFileSync(temporary, JSON.stringify(network, null, 2) + '\n', {
      mode: 0o600,
      flag: 'wx',
    })
    renameSync(temporary, path)
  } finally {
    rmSync(temporary, { force: true })
  }
}
