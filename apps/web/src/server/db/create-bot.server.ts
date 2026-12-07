import { and, eq } from 'drizzle-orm'
import { GatewayRejected } from '../gateway.server.ts'
import { readBotConfiguration } from './bot-runs.server.ts'
import type { Database } from './local.server.ts'
import { chatMembers } from './schema/schema.ts'
import { readWorkspaceBots, newBotRows } from './workspace.server.ts'
import type { WorkspaceIdentity } from './workspace.server.ts'

export async function createWorkspaceBot(
  db: Database,
  {
    workspaceId,
    botId,
    chatId,
    workspaceChatId = chatId,
    humanId,
  }: WorkspaceIdentity,
) {
  const base = await readBotConfiguration(db, workspaceId, botId)
  if (!base)
    throw new GatewayRejected('The workspace model is unavailable.', 409)
  const existing = await readWorkspaceBots(db, workspaceId)
  const names = new Set(existing.map(({ name }) => name.toLowerCase()))
  const keepMuxAsDefault = existing.length === 1 && existing[0].id === botId
  let name = 'New bot'
  for (let suffix = 2; names.has(name.toLowerCase()); suffix += 1) {
    name = `New bot ${suffix}`
  }

  const id = crypto.randomUUID()
  await db.batch([
    ...newBotRows(db, {
      workspaceId,
      humanId,
      chatId: workspaceChatId,
      botId: id,
      name,
      model: base.configuration.model,
      reasoning: base.configuration.reasoning,
    }),
    ...(keepMuxAsDefault
      ? [
          db
            .update(chatMembers)
            .set({ isDefaultResponder: true })
            .where(
              and(
                eq(chatMembers.chatId, workspaceChatId),
                eq(chatMembers.actorId, botId),
              ),
            ),
        ]
      : []),
  ])
  return { id, name, presetKey: null }
}
