import { and, eq } from 'drizzle-orm'
import type { Database } from './local.server.ts'
import { actors, bots } from './schema/schema.ts'
import type { WorkspaceIdentity } from './workspace.server.ts'

export type BotProfile = { name: string; title: string }

export function createBotProfileStore(
  db: Database,
  { workspaceId, botId }: WorkspaceIdentity,
) {
  const scope = and(eq(bots.workspaceId, workspaceId), eq(bots.actorId, botId))
  const read = () =>
    db
      .select({ name: bots.name, title: bots.title })
      .from(bots)
      .where(scope)
      .get()

  return {
    read,
    async save(profile: BotProfile) {
      if (!(await read())) return false
      await db.batch([
        db.update(bots).set(profile).where(scope),
        db
          .update(actors)
          .set({ displayName: profile.name })
          .where(eq(actors.id, botId)),
      ])
      return true
    },
  }
}
