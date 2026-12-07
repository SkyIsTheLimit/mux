import { eq } from 'drizzle-orm'
import type { CustomWorkerTarget } from '@mux/protocol'
import type { Database } from './db/local.server.ts'
import { machines, satellites } from './db/schema/schema.ts'
import { GatewayRejected } from './gateway.server.ts'
import { satelliteClient } from './satellites.server.ts'

export function createCustomWorkers(db: Database) {
  const paired = () =>
    db
      .select({ id: satellites.machineId, name: machines.name })
      .from(satellites)
      .innerJoin(machines, eq(machines.id, satellites.machineId))
      .orderBy(machines.name)

  return {
    async list() {
      const results = await Promise.all(
        (await paired()).map(async (satellite) => {
          try {
            const client = satelliteClient(satellite.id)
            if (client) {
              const workers = await client.listCustomWorkers()
              return {
                workers: workers.map((worker) => ({
                  ...worker,
                  satelliteName: satellite.name,
                })),
              }
            }
          } catch {
            // A disconnected or older Satellite cannot supply its local catalog.
          }
          return { unavailable: satellite.name }
        }),
      )
      return {
        workers: results.flatMap((result) => result.workers ?? []),
        unavailable: results.flatMap((result) => result.unavailable ?? []),
      }
    },
    async create({ machineId, ...input }: CustomWorkerTarget) {
      const satellite = (await paired()).find(({ id }) => id === machineId)
      const client = satellite && satelliteClient(machineId)
      if (!satellite || !client)
        throw new GatewayRejected('Choose a connected Satellite.')
      try {
        return {
          ...(await client.createCustomWorker(input)),
          satelliteName: satellite.name,
        }
      } catch (error) {
        if (error instanceof GatewayRejected && error.status === 404)
          throw new GatewayRejected(
            'Update this Satellite before creating custom workers.',
          )
        throw error
      }
    },
  }
}
