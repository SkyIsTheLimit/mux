import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { asc, eq } from 'drizzle-orm'
import { createMachineProjects } from '../machine-projects.server.ts'
import { setupHub } from '../hub-config.server.ts'
import { assignedRun, readRuns, syncRun } from './coding-runs.server.ts'
import { readActivity } from './activity.server.ts'
import { createArtifactStore } from './artifacts.server.ts'
import { getHubDatabase } from './local.server.ts'
import {
  artifacts,
  codingRuns,
  machines,
  messageAttachments,
  messages,
  projectTasks,
  projects,
  tasks,
  localFolders,
} from './schema/schema.ts'
import { listWorkspaces, readWorkspace } from './workspace.server.ts'

test('persisting a Satellite result never inserts a bot-authored message', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-completion-'))
  process.env.MUX_HUB_STATE = directory
  const db = await getHubDatabase()
  try {
    const owner = await setupHub({
      username: 'owner',
      password: 'password-fixture',
      name: 'Personal',
      description: '',
      port: 3010,
      origin: 'http://127.0.0.1:3010',
    })
    const [workspace] = await listWorkspaces(db)
    const identity = await readWorkspace(db, workspace.id, owner.ownerActorId)
    assert.ok(identity)

    const machineId = crypto.randomUUID()
    const projectId = crypto.randomUUID()
    const worktreeId = crypto.randomUUID()
    const taskId = crypto.randomUUID()
    const runId = crypto.randomUUID()
    await db.batch([
      db.insert(machines).values({
        id: machineId,
        name: 'Test',
      }),
      db
        .insert(projects)
        .values({ id: projectId, workspaceId: workspace.id, name: 'Mux' }),
      db.insert(localFolders).values({
        id: worktreeId,
        projectId,
        machineId,
        localPath: '/tmp/mux',
      }),
      db.insert(tasks).values({
        id: taskId,
        workspaceId: workspace.id,
        title: 'Fix the docs',
        description: 'Fix the docs',
        status: 'running',
        updatedAt: 0,
      }),
      db.insert(projectTasks).values({
        id: crypto.randomUUID(),
        workspaceId: workspace.id,
        projectId,
        taskId,
      }),
      db.insert(codingRuns).values({
        id: runId,
        projectId,
        taskId,
        status: 'running',
        startedAt: 1,
        localFolderId: worktreeId,
        targetMachineId: machineId,
        targetLocalPath: '/tmp/mux',
      }),
    ])

    // An unrelated reply deliberately shares the run id. The completion report
    // must not replace it or attach the run's files to it.
    await db.insert(messages).values({
      id: runId,
      chatId: identity.chatId,
      authorActorId: identity.botId,
      body: 'Unrelated bot reply',
      createdAt: 1,
    })
    const replyId = crypto.randomUUID()
    await db.insert(messages).values({
      id: replyId,
      chatId: identity.chatId,
      authorActorId: identity.botId,
      body: 'Earlier reply with a file',
      createdAt: 2,
    })
    const artifactId = crypto.randomUUID()
    await db.batch([
      db.insert(artifacts).values({
        id: artifactId,
        workspaceId: workspace.id,
        objectKey: workspace.id + '/' + artifactId,
        filename: 'notes.md',
        category: 'Markdown',
        mediaType: 'text/markdown',
        preview: '# Notes',
        createdAt: 3,
      }),
      db.insert(messageAttachments).values({ messageId: replyId, artifactId }),
    ])

    const report = `# Summary

Updated **README.md** and added \`build\` docs.

Tests were not run because the workspace has no network access.
`
    const entry = (
      await db
        .select()
        .from(codingRuns)
        .where(eq(codingRuns.id, runId))
        .limit(1)
    )[0]
    const remote = {
      id: runId,
      taskId,
      prompt: 'Fix the docs',
      status: 'completed' as const,
      result: report,
      events: [],
    }
    await syncRun(db, entry, remote)

    const chat = await db
      .select()
      .from(messages)
      .where(eq(messages.chatId, identity.chatId))
      .orderBy(asc(messages.createdAt), asc(messages.id))
    const untouched = chat.find((message) => message.id === runId)
    assert.equal(untouched?.body, 'Unrelated bot reply')
    assert.equal(chat.length, 2)
    assert.deepEqual(
      await db
        .select()
        .from(messageAttachments)
        .where(eq(messageAttachments.messageId, runId)),
      [],
    )
    const attachments = await db.select().from(messageAttachments)
    assert.deepEqual(attachments, [{ messageId: replyId, artifactId }])

    const [details] = await readRuns(db, workspace.id, undefined, runId)
    assert.equal(details.result, report)
    assert.equal(details.status, 'completed')

    await syncRun(db, entry, remote)
    const afterRetry = await db
      .select()
      .from(messages)
      .where(eq(messages.chatId, identity.chatId))
    assert.equal(afterRetry.length, 2)

    const publishedId = crypto.randomUUID()
    const [projectTask] = await db.select().from(projectTasks)
    const store = createArtifactStore(
      db,
      workspace.id,
      join(directory, 'files'),
    )
    await store.publish(
      { codingRunId: runId, projectTaskId: projectTask.id },
      publishedId,
      'run-notes.md',
      new TextEncoder().encode('# Run notes'),
    )
    const [activityEntry] = await readActivity(db, identity)
    assert.equal(activityEntry.id, runId)
    assert.equal(activityEntry.status, 'completed')
    assert.deepEqual(
      activityEntry.attachments.map((file) => file.id),
      [publishedId],
    )
    const service = createMachineProjects(db, workspace.id)
    await service.control(runId, {
      action: 'continue',
      message: 'Add an example',
      model: 'fixture/alternate',
      continuationId: null,
    })
    const continued = await assignedRun(db, runId, {
      workspaceId: workspace.id,
    })
    assert.ok(continued?.entry.continuation)
    const continuationId = continued.entry.continuation.id
    assert.equal(continued.entry.startedAt, 1)
    assert.equal(continued.entry.continuation.message, 'Add an example')
    assert.equal(continued.entry.continuation.model, 'fixture/alternate')
    const [recent] = await readActivity(db, identity)
    assert.equal(recent.id, runId)
    assert.equal(recent.status, 'queued')
    assert.equal(recent.updatedAt, continued.entry.continuation.requestedAt)
    assert.deepEqual(
      recent.attachments.map(({ id }) => id),
      [publishedId],
    )
    await assert.rejects(
      service.control(runId, { action: 'stop', continuationId: null }),
      /since been continued/,
    )
    assert.equal(await syncRun(db, continued.entry, remote), false)
    assert.equal(
      (await assignedRun(db, runId, { workspaceId: workspace.id }))?.entry
        .status,
      'queued',
    )
    assert.equal(
      await syncRun(db, continued.entry, {
        ...remote,
        continuationId,
        status: 'running',
        result: '',
      }),
      true,
    )
    assert.equal(
      await syncRun(db, continued.entry, {
        ...remote,
        continuationId,
        result: 'Example added.',
      }),
      true,
    )
    const [continuedResult] = await readRuns(db, workspace.id, undefined, runId)
    assert.equal(continuedResult.continuationId, continuationId)
    assert.equal(continuedResult.result, 'Example added.')
    assert.equal(continuedResult.status, 'completed')

    const file = await store.download(publishedId, false)
    assert.equal(file.status, 200)
    assert.equal(await file.text(), '# Run notes')
  } finally {
    db.close()
    await rm(directory, { force: true, recursive: true })
  }
})
