import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import type { SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy'
import type { Run, RunContinuation } from '@mux/protocol'
import type { defineCodingRunTables } from '../db/index.ts'

type Database = Pick<
  SqliteRemoteDatabase,
  'select' | 'insert' | 'update' | 'delete' | 'batch'
>
type Tables = ReturnType<typeof defineCodingRunTables>

type RunSummary = Pick<
  Run,
  'id' | 'taskId' | 'status' | 'prompt' | 'deliveryStatus'
> & {
  continuationId: string | null
  model: string | null
}

type RunTarget = Pick<
  Tables['codingRuns']['$inferInsert'],
  'projectId' | 'localFolderId' | 'worktreeId'
> & { machineId: string; localPath: string }

export function createCodingRunStore(
  db: Database,
  { codingRuns, codingRunEvents }: Tables,
) {
  function queueStatements(
    {
      id,
      target,
      taskId,
      prompt,
    }: { id: string; target: RunTarget; taskId: string; prompt: string },
    now: number,
  ) {
    return [
      db.insert(codingRuns).values({
        id,
        projectId: target.projectId,
        localFolderId: target.localFolderId,
        worktreeId: target.worktreeId,
        targetMachineId: target.machineId,
        targetLocalPath: target.localPath,
        taskId,
        status: 'queued',
        startedAt: now,
      }),
      db.insert(codingRunEvents).values({
        codingRunId: id,
        sequence: -2,
        kind: 'prompt',
        payload: prompt,
        occurredAt: now,
      }),
    ] as const
  }

  async function queueContinuation(
    entry: typeof codingRuns.$inferSelect,
    continuation: RunContinuation,
  ) {
    const [changed] = await db.batch([
      db
        .update(codingRuns)
        .set({
          status: 'queued',
          deliveryStatus: 'pending',
          dispatchedAt: null,
          finishedAt: null,
          continuation,
        })
        .where(
          and(
            eq(codingRuns.id, entry.id),
            eq(codingRuns.status, 'completed'),
            sql`json_extract(${codingRuns.continuation}, '$.id') IS ${continuation.previousId}`,
            sql`NOT EXISTS (SELECT 1 FROM coding_runs WHERE task_id = ${entry.taskId} AND status IN ('queued', 'running'))`,
          ),
        )
        .returning({ id: codingRuns.id }),
      db
        .delete(codingRunEvents)
        .where(
          and(
            eq(codingRunEvents.codingRunId, entry.id),
            eq(codingRunEvents.sequence, -1),
            sql`EXISTS (SELECT 1 FROM coding_runs WHERE id = ${entry.id} AND json_extract(continuation, '$.id') = ${continuation.id})`,
          ),
        ),
    ])
    return Boolean(changed.length)
  }

  async function markDeliveryAttempt(id: string) {
    const matches = await db
      .update(codingRuns)
      .set({ dispatchedAt: Date.now() })
      .where(
        and(
          eq(codingRuns.id, id),
          eq(codingRuns.status, 'queued'),
          eq(codingRuns.deliveryStatus, 'pending'),
        ),
      )
      .returning({ id: codingRuns.id })
    return Boolean(matches.length)
  }

  async function acceptDelivery(id: string) {
    const matches = await db
      .update(codingRuns)
      .set({ deliveryStatus: 'accepted' })
      .where(
        and(eq(codingRuns.id, id), eq(codingRuns.deliveryStatus, 'pending')),
      )
      .returning({ id: codingRuns.id })
    return Boolean(matches.length)
  }

  async function transitionQueuedRun(
    id: string,
    status: 'stopped' | 'failed',
    reason?: string,
  ) {
    const changed = await db
      .update(codingRuns)
      .set({ status, finishedAt: Date.now() })
      .where(
        and(
          eq(codingRuns.id, id),
          eq(codingRuns.status, 'queued'),
          eq(codingRuns.deliveryStatus, 'pending'),
          status === 'stopped'
            ? sql`${codingRuns.dispatchedAt} IS NULL`
            : undefined,
        ),
      )
      .returning({ id: codingRuns.id })
    if (!changed.length) return false
    if (reason) await saveResult(id, reason)
    return true
  }

  async function saveResult(id: string, result: string) {
    await db
      .insert(codingRunEvents)
      .values({
        codingRunId: id,
        sequence: -1,
        kind: 'result',
        payload: result,
        occurredAt: Date.now(),
      })
      .onConflictDoNothing()
  }

  async function syncRun(entry: typeof codingRuns.$inferSelect, remote: Run) {
    if (remote.status === 'queued') return false
    const generationMatches = and(
      eq(codingRuns.id, entry.id),
      sql`json_extract(${codingRuns.continuation}, '$.id') IS ${remote.continuationId ?? null}`,
    )
    const allEvents = remote.events.map((payload, sequence) => ({
      codingRunId: entry.id,
      sequence,
      kind: 'activity',
      payload,
      occurredAt: Date.now(),
    }))
    if (remote.result) {
      allEvents.push({
        codingRunId: entry.id,
        sequence: -1,
        kind: 'result',
        payload: remote.result,
        occurredAt: Date.now(),
      })
    }
    const saveEvents = db
      .insert(codingRunEvents)
      .select(
        sql`
        SELECT json_extract(value, '$.codingRunId'),
          json_extract(value, '$.sequence'),
          json_extract(value, '$.kind'),
          json_quote(json_extract(value, '$.payload')),
          json_extract(value, '$.occurredAt')
        FROM json_each(${JSON.stringify(allEvents)})
        WHERE EXISTS (
          SELECT 1 FROM ${codingRuns}
          WHERE ${generationMatches} AND ${inArray(codingRuns.status, ['queued', 'running'])}
        )
      `,
      )
      .onConflictDoUpdate({
        target: [codingRunEvents.codingRunId, codingRunEvents.sequence],
        set: { payload: remote.result },
        setWhere: and(
          eq(codingRunEvents.sequence, -1),
          eq(codingRunEvents.kind, 'result'),
        ),
      })
    const updateStatus = db
      .update(codingRuns)
      .set({
        status: remote.status,
        deliveryStatus: 'accepted',
        ...(remote.status !== 'running' && { finishedAt: Date.now() }),
      })
      .where(
        and(
          generationMatches,
          inArray(
            codingRuns.status,
            remote.status === 'running' ? ['queued'] : ['queued', 'running'],
          ),
        ),
      )
      .returning({ id: codingRuns.id })
    // Keep event ingestion and the status transition together so a prior report
    // cannot write into the run after another report completes it and it resumes.
    const [, changed] = await db.batch([saveEvents, updateStatus])
    return changed.length > 0
  }

  async function readRunDetails(rows: RunSummary[]): Promise<Run[]> {
    if (!rows.length) return []
    const events = await db
      .select()
      .from(codingRunEvents)
      .where(
        inArray(
          codingRunEvents.codingRunId,
          rows.map((row) => row.id),
        ),
      )
      .orderBy(asc(codingRunEvents.sequence))
    return rows.map((row) => {
      const related = events.filter((event) => event.codingRunId === row.id)
      return {
        ...row,
        continuationId: row.continuationId ?? undefined,
        model: row.model ?? undefined,
        prompt:
          related.find((event) => event.kind === 'prompt')?.payload ??
          row.prompt,
        result: related.find((event) => event.kind === 'result')?.payload ?? '',
        events: related
          .filter((event) => event.kind === 'activity')
          .map((event) => event.payload),
      }
    })
  }

  return {
    queueStatements,
    queueContinuation,
    markDeliveryAttempt,
    acceptDelivery,
    transitionQueuedRun,
    syncRun,
    readRunDetails,
  }
}
