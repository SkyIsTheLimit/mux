import { randomBytes } from 'node:crypto'
import { eq, getTableColumns } from 'drizzle-orm'
import { hashPassword } from 'better-auth/crypto'
import { parseHubOrigin } from '@mux/protocol'
import { getHubDatabase } from './db/local.server.ts'
import { actors, authAccounts, authUsers, hubs } from './db/schema/schema.ts'
import { readHubNetwork } from './hub-network.ts'
import { workspaceRows } from './db/workspace.server.ts'

export async function readHubSettings() {
  const db = await getHubDatabase()
  const row = await db
    .select({
      ...getTableColumns(hubs),
      ownerActorId: authUsers.actorId,
    })
    .from(hubs)
    .innerJoin(authUsers, eq(authUsers.id, hubs.ownerUserId))
    .where(eq(hubs.id, 1))
    .get()
  if (!row?.ownerActorId) return
  const network = readHubNetwork(process.env.MUX_HUB_STATE ?? '', row)
  return {
    ...row,
    origin: network.webUrl,
    port: network.webPort,
    ownerActorId: row.ownerActorId,
    network,
  }
}

type HubSetup = {
  username: string
  password: string
  name: string
  description: string
  origin: string
  port: number
}

export async function setupHub(input: HubSetup) {
  if (!/^[a-z0-9_.]{3,30}$/.test(input.username.toLowerCase()))
    throw new Error(
      'Choose a username with 3–30 letters, digits, dots, or underscores.',
    )
  if (input.password.length < 8 || input.password.length > 128)
    throw new Error('Choose a password with 8–128 characters.')
  if (
    !input.name.trim() ||
    input.name.length > 120 ||
    input.description.length > 2000
  )
    throw new Error(
      'Enter a workspace name up to 120 characters and description up to 2,000 characters.',
    )
  const origin = parseHubOrigin(input.origin)
  if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535)
    throw new Error('Choose a Hub port between 1 and 65535.')
  if (
    new URL(origin).protocol === 'http:' &&
    Number(new URL(origin).port || 80) !== input.port
  )
    throw new Error('The HTTP Hub URL must use the Hub port.')

  return initializeHub({ ...input, origin })
}

export async function seedDevelopmentHub() {
  const port = 5173
  return initializeHub({
    username: 'dev',
    password: 'dev',
    name: 'Dev Workspace',
    description: '',
    origin: `http://127.0.0.1:${port}`,
    port,
  })
}

async function initializeHub(input: HubSetup) {
  const username = input.username.toLowerCase()

  const db = await getHubDatabase()
  const existing = await readHubSettings()
  if (existing) return existing
  const id = crypto.randomUUID()
  const actorId = crypto.randomUUID()
  const now = new Date()
  const settings = {
    id: 1,
    ownerUserId: id,
    origin: input.origin,
    port: input.port,
    secret: randomBytes(32).toString('base64url'),
  }
  const password = await hashPassword(input.password)
  try {
    await db.batch([
      db
        .insert(actors)
        .values({ id: actorId, kind: 'human', displayName: 'You' }),
      db.insert(authUsers).values({
        id,
        actorId,
        name: username,
        username,
        displayUsername: input.username,
        email: 'owner@mux.invalid',
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(authAccounts).values({
        id: crypto.randomUUID(),
        userId: id,
        accountId: id,
        providerId: 'credential',
        password,
        createdAt: now,
        updatedAt: now,
      }),
      db.insert(hubs).values(settings),
      ...workspaceRows(db, actorId, input.name.trim(), input.description.trim())
        .statements,
    ])
    return {
      ...settings,
      ownerActorId: actorId,
      network: readHubNetwork(process.env.MUX_HUB_STATE ?? '', settings),
    }
  } catch (error) {
    const winner = await readHubSettings()
    if (winner) return winner
    throw error
  }
}
