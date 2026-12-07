import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { and, eq, gt, isNull, sql } from 'drizzle-orm'
import { getHubDatabase } from './db/local.server.ts'
import { machines, satelliteInvites, satellites } from './db/schema/schema.ts'

function digest(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function secret() {
  return randomBytes(32).toString('base64url')
}

function sqlValue<T>(value: T) {
  return sql<T>`${value}`
}

export function readBearer(value: string | null | undefined) {
  return /^Bearer ([A-Za-z0-9_-]{43})$/.exec(value ?? '')?.[1]
}

export async function createInvite() {
  const code = secret()
  await (await getHubDatabase()).insert(satelliteInvites).values({
    digest: digest(code),
    expiresAt: Date.now() + 30 * 60_000,
  })
  return code
}

export async function isInvite(code: string) {
  const db = await getHubDatabase()
  return Boolean(
    await db
      .select()
      .from(satelliteInvites)
      .where(
        and(
          eq(satelliteInvites.digest, digest(code)),
          gt(satelliteInvites.expiresAt, Date.now()),
          isNull(satelliteInvites.satelliteId),
        ),
      )
      .get(),
  )
}

export async function claimSatelliteInvite(code: string, name: string) {
  const db = await getHubDatabase()
  const id = randomUUID()
  const token = secret()
  const time = Date.now()
  const codeDigest = digest(code)
  const satelliteId = randomUUID()
  const eligible = and(
    eq(satelliteInvites.digest, codeDigest),
    gt(satelliteInvites.expiresAt, time),
    isNull(satelliteInvites.satelliteId),
  )
  const [, added] = await db.batch([
    db.insert(machines).select(
      db
        .select({
          id: sqlValue(id).as('id'),
          name: sqlValue(name).as('name'),
        })
        .from(satelliteInvites)
        .where(eligible),
    ),
    db
      .insert(satellites)
      .select(
        db
          .select({
            id: sqlValue(satelliteId).as('id'),
            hubId: sqlValue(1).as('hubId'),
            machineId: sqlValue(id).as('machineId'),
            tokenDigest: sqlValue(digest(token)).as('tokenDigest'),
            lastSeenAt: sqlValue(time).as('lastSeenAt'),
          })
          .from(satelliteInvites)
          .where(eligible),
      )
      .returning({ id: satellites.id }),
    db.update(satelliteInvites).set({ satelliteId }).where(eligible),
  ])
  return added.length ? { id, token } : undefined
}

export async function authenticateSatellite(token: string | undefined) {
  if (!token) return
  return (await getHubDatabase())
    .select({ id: machines.id, name: machines.name })
    .from(satellites)
    .innerJoin(machines, eq(machines.id, satellites.machineId))
    .where(eq(satellites.tokenDigest, digest(token)))
    .get()
}
