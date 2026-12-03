import { eq } from 'drizzle-orm'
import { satelliteReply } from '@mux/protocol'
import type { WebSocket } from 'ws'
import { getHubDatabase } from './db/local.server.ts'
import { machines, satellites } from './db/schema/schema.ts'
import { GatewayRejected, gatewayClient } from './gateway.server.ts'
import { centralDispatch } from './central-dispatch.server.ts'
import { deliverPendingRuns } from './dispatch-run.server.ts'
import { refreshLinkedFolders, syncMachine } from './satellite-sync.server.ts'

const sessions = new Map<string, ReturnType<typeof gatewayClient>>()
const syncingMachines = new Set<string>()

export function satelliteClient(id: string) {
  return sessions.get(id)
}

export async function connectedSatelliteNames() {
  const db = await getHubDatabase()
  const rows = await db
    .select({ id: machines.id, name: machines.name })
    .from(satellites)
    .innerJoin(machines, eq(satellites.machineId, machines.id))
    .orderBy(machines.name)
  return rows.filter(({ id }) => sessions.has(id)).map(({ name }) => name)
}

export function connectSatellite(machineId: string, socket: WebSocket) {
  if (sessions.has(machineId)) {
    socket.close(1008, 'Satellite already connected')
    return
  }
  const waiting = new Map<string, (status: number, data?: unknown) => void>()
  const client = gatewayClient(
    (path, body) =>
      new Promise((resolve, reject) => {
        const id = crypto.randomUUID()
        const timeout = setTimeout(
          () => {
            waiting.delete(id)
            reject(new Error('Satellite did not respond.'))
          },
          path === '/git' ? 65_000 : 8000,
        )
        waiting.set(id, (status, data) => {
          clearTimeout(timeout)
          if (status === 0) reject(new Error('Satellite disconnected.'))
          else if (status >= 400) {
            const error =
              data && typeof data === 'object' && 'error' in data
                ? data.error
                : undefined
            reject(
              new GatewayRejected(
                typeof error === 'string'
                  ? error
                  : 'The Satellite rejected the request.',
                status,
              ),
            )
          } else resolve(data)
        })
        socket.send(JSON.stringify({ id, path, body }), (error) => {
          if (error) {
            waiting.get(id)?.(0)
            waiting.delete(id)
          }
        })
      }),
  )
  sessions.set(machineId, client)

  socket.on('message', (data) => {
    try {
      const {
        id,
        status,
        data: payload,
      } = satelliteReply.parse(JSON.parse(data.toString()))
      waiting.get(id)?.(status, payload)
      waiting.delete(id)
    } catch {
      socket.close(1008, 'Invalid Satellite response')
    }
  })
  let alive = true
  let lastSeen = 0
  let foldersRefreshed = false
  socket.on('pong', () => {
    alive = true
  })
  socket.on('error', () => socket.terminate())
  const heartbeat = setInterval(() => {
    if (!alive) return socket.terminate()
    alive = false
    socket.ping()
  }, 15_000)

  async function sync() {
    if (syncingMachines.has(machineId) || sessions.get(machineId) !== client)
      return
    syncingMachines.add(machineId)
    try {
      const snapshot = await client.snapshot()
      const db = await getHubDatabase()
      if (Date.now() - lastSeen >= 15_000) {
        lastSeen = Date.now()
        await db
          .update(satellites)
          .set({ lastSeenAt: lastSeen })
          .where(eq(satellites.machineId, machineId))
      }
      await syncMachine(db, machineId, client.artifact, snapshot)
      if (!foldersRefreshed) {
        await refreshLinkedFolders(db, machineId, client, snapshot)
        foldersRefreshed = true
      }
    } catch (error) {
      if (sessions.get(machineId) === client)
        console.warn(
          'Satellite sync will retry:',
          error instanceof Error ? error.message : 'unknown error',
        )
    } finally {
      syncingMachines.delete(machineId)
    }
  }
  let delivering = false
  async function deliver() {
    if (delivering || sessions.get(machineId) !== client) return
    delivering = true
    try {
      await deliverPendingRuns(await getHubDatabase(), machineId, client)
    } catch (error) {
      if (sessions.get(machineId) === client)
        console.warn(
          'Satellite delivery will retry:',
          error instanceof Error ? error.message : error,
        )
    } finally {
      delivering = false
    }
  }
  const offCreate = centralDispatch.on('codingRuns.all.create', (event) => {
    if (event.machineId === machineId) return deliver()
  })
  const offUpdate = centralDispatch.on('codingRuns.all.update', (event) => {
    if (event.machineId === machineId) return deliver()
  })
  const offConnect = centralDispatch.on('satellite.connected', (event) => {
    if (event.machineId === machineId) return deliver()
  })
  const timer = setInterval(() => void sync(), 1200)
  const fallback = setInterval(() => void deliver(), 5000)
  socket.once('close', () => {
    clearInterval(heartbeat)
    clearInterval(timer)
    clearInterval(fallback)
    offCreate()
    offConnect()
    offUpdate()
    sessions.delete(machineId)
    for (const done of waiting.values()) done(0)
    waiting.clear()
    void centralDispatch.emit('satellite.disconnected', { machineId })
  })
  void sync()
  void centralDispatch.emit('satellite.connected', { machineId })
}
