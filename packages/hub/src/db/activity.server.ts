import { readBotRunTrace } from '@mux/bot-runtime/storage'
import { alias } from 'drizzle-orm/sqlite-core'
import { and, eq, sql } from 'drizzle-orm'
import type { Artifact, Session } from '@mux/protocol'
import type { Database } from './local.server.ts'
import {
  actors,
  botRuns,
  bots,
  codingRuns,
  messages,
  projects,
  tasks,
} from './schema/schema.ts'
import type { WorkspaceIdentity } from './workspace.server.ts'
import { listArtifacts } from './artifacts.server.ts'

export async function readBotRunActivity(
  db: Database,
  workspaceId: string,
  runId: string,
) {
  const replyMessage = alias(messages, 'activity_reply')
  const row = await db
    .select({
      botId: botRuns.botActorId,
      trigger: botRuns.triggerKind,
      input: messages.body,
      inputActor: actors.kind,
      reply: replyMessage.body,
    })
    .from(botRuns)
    .innerJoin(bots, eq(bots.actorId, botRuns.botActorId))
    .leftJoin(messages, eq(messages.id, botRuns.triggerMessageId))
    .leftJoin(actors, eq(actors.id, messages.authorActorId))
    .leftJoin(replyMessage, eq(replyMessage.id, botRuns.replyMessageId))
    .where(and(eq(bots.workspaceId, workspaceId), eq(botRuns.id, runId)))
    .get()
  if (!row) return
  const { botId, inputActor, ...activity } = row
  let trace: ReturnType<typeof readBotRunTrace> | null
  try {
    trace = readBotRunTrace(botId, runId)
  } catch {
    trace = null
  }
  return { ...activity, inputFromUser: inputActor === 'human', trace }
}

export async function readActivity(
  db: Database,
  { workspaceId }: WorkspaceIdentity,
): Promise<Session[]> {
  const [bot, coding, files] = await db.batch([
    db
      .select({
        id: botRuns.id,
        title: sql<string>`coalesce(${messages.body}, 'Bot run · ' || ${botRuns.triggerKind})`,
        authorKind: actors.kind,
        status: botRuns.status,
        startedAt: botRuns.startedAt,
      })
      .from(botRuns)
      .innerJoin(bots, eq(bots.actorId, botRuns.botActorId))
      .leftJoin(messages, eq(messages.id, botRuns.triggerMessageId))
      .leftJoin(actors, eq(actors.id, messages.authorActorId))
      .where(eq(bots.workspaceId, workspaceId)),
    db
      .select({
        id: codingRuns.id,
        title: tasks.title,
        status: codingRuns.status,
        startedAt: codingRuns.startedAt,
        updatedAt: sql<
          number | null
        >`json_extract(${codingRuns.continuation}, '$.requestedAt')`,
      })
      .from(codingRuns)
      .innerJoin(projects, eq(projects.id, codingRuns.projectId))
      .innerJoin(tasks, eq(tasks.id, codingRuns.taskId))
      .where(eq(projects.workspaceId, workspaceId)),
    listArtifacts(db, workspaceId),
  ])
  const attachments = new Map<string, Artifact[]>()
  for (const file of files) {
    for (const key of [
      file.botRunId && 'bot' + file.botRunId,
      file.codingRunId && 'coding' + file.codingRunId,
    ]) {
      if (!key) continue
      const group = attachments.get(key) ?? []
      group.push(file)
      attachments.set(key, group)
    }
  }
  return [
    ...bot.map(({ authorKind, ...row }) => ({
      ...row,
      kind: 'bot' as const,
      titleFromUserMessage: authorKind === 'human',
    })),
    ...coding.map((row) => ({
      ...row,
      updatedAt: row.updatedAt ?? undefined,
      kind: 'coding' as const,
    })),
  ]
    .sort(
      (a, b) =>
        ('updatedAt' in b ? (b.updatedAt ?? b.startedAt) : b.startedAt) -
          ('updatedAt' in a ? (a.updatedAt ?? a.startedAt) : a.startedAt) ||
        b.id.localeCompare(a.id),
    )
    .map((row) => ({
      ...row,
      attachments: attachments.get(row.kind + row.id) ?? [],
    }))
}
