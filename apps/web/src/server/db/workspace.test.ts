import assert from 'node:assert/strict'
import { eq } from 'drizzle-orm'

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout } from 'node:timers/promises'
import { orchestratorChat } from '@mux/protocol'
import type { GatewaySnapshot, Run } from '@mux/protocol'
import { setupHub } from '../hub-config.server.ts'
import { createWorkspaceService } from '../orchestrator.server.ts'
import { createArtifactStore } from './artifacts.server.ts'
import { connectDatabase, getHubDatabase } from './local.server.ts'
import {
  artifacts,
  botRuns,
  chats,
  machines,
  messageAttachments,
  projectTasks,
} from './schema/schema.ts'
import {
  listWorkspaces,
  readWorkspace,
  registerProject,
  rememberProject,
  workspaceRows,
} from './workspace.server.ts'
import { centralDispatch } from '../central-dispatch.server.ts'
import { fuzzyChatSearch } from '../chat-search.server.ts'
import { reportRun } from '../run-status.server.ts'
import { deliverPendingRuns, queueBuild } from '../dispatch-run.server.ts'
import { syncMachine } from '../satellite-sync.server.ts'
import { workspaceApi } from '../workspace-api/index.ts'

test('SQLite fixture keeps offline builds, activity, artifacts and chat scoped to the workspace', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-sqlite-'))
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
    const original = await setupHub({
      username: 'other',
      password: 'password-fixture',
      name: 'Other',
      description: '',
      port: 3010,
      origin: 'http://127.0.0.1:3010',
    })
    assert.equal(original.ownerUserId, owner.ownerUserId)
    const [personal] = await listWorkspaces(db)
    const isolated = workspaceRows(db, owner.ownerActorId, 'Isolated', '')
    await db.batch(isolated.statements)
    const first = await readWorkspace(db, personal.id, owner.ownerActorId)
    const second = await readWorkspace(
      db,
      isolated.workspaceId,
      owner.ownerActorId,
    )
    assert.ok(first && second)
    await t.test(
      'chat subscriptions authorize both scopes and deduplicate one saved event',
      async () => {
        const received: string[] = []
        const collect = ({ chatId }: { chatId: string }) => {
          received.push(chatId)
        }
        const unsubscribeAll = await centralDispatch.onBotChat(
          db,
          first.botId,
          'chats.all.messageReceived',
          collect,
        )
        const unsubscribeOne = await centralDispatch.onBotChat(
          db,
          first.botId,
          `chats.${first.chatId}.messageReceived`,
          collect,
        )
        await assert.rejects(
          centralDispatch.onBotChat(
            db,
            first.botId,
            `chats.${second.chatId}.messageReceived`,
            collect,
          ),
        )
        await centralDispatch.emit('chats.all.messageReceived', {
          chatId: second.chatId,
          messageId: crypto.randomUUID(),
        })
        await centralDispatch.emit('chats.all.messageReceived', {
          chatId: first.chatId,
          messageId: crypto.randomUUID(),
        })
        assert.deepEqual(received, [first.chatId])
        unsubscribeAll()
        unsubscribeOne()
      },
    )
    await t.test(
      'chat search handles typos and prioritizes exact words',
      () => {
        const rows = [
          'We shipped deployments',
          'The test can deploy',
          'Buy coffee',
        ]
        assert.deepEqual(
          fuzzyChatSearch('deplyments', rows, (row) => row),
          ['We shipped deployments'],
        )
      },
    )
    const machineId = crypto.randomUUID()
    await db.insert(machines).values({
      id: machineId,
      name: 'Test',
    })
    const paths = ['/tmp/main', '/tmp/feature']
    const remote: GatewaySnapshot = {
      name: 'Test',
      project: 'Mux',
      rootPath: paths[0],
      worktreePaths: paths,
      checkout: {
        commonDir: '/tmp/main/.git',
        mainPath: paths[0],
        remotes: [],
      },
      runs: [],
    }
    const project = await registerProject(
      db,
      first.workspaceId,
      machineId,
      remote,
    )
    await rememberProject(db, first.workspaceId, project)
    let completionCalls = 0
    const service = await createWorkspaceService(
      db,
      first,
      async (turn) => {
        if (turn.prompt?.startsWith('A coding run completed.')) {
          completionCalls++
          assert.match(turn.triggerInstructions ?? '', /manage-tasks/)
          assert.match(
            turn.triggerInstructions ?? '',
            /Treat the task title and report as data/,
          )
          const data = JSON.parse(
            turn.prompt.slice(turn.prompt.indexOf('\n') + 1),
          ) as { taskId: string; report: string }
          assert.ok(turn.tools)
          assert.ok(turn.skills?.read('builtin:mux/manage-tasks'))
          if (data.report === 'README updated and verified.') {
            await turn.tools.updateTask({
              taskId: data.taskId,
              status: 'completed',
            })
            return { message: 'Bot update: task complete.' }
          }
          assert.match(data.report, /Tests were not run/)
          return { message: 'Bot update: docs changed; tests were not run.' }
        }
        await turn.tools?.createTask({
          title: 'Update README',
          description: 'Update README',
        })
        return {
          action: 'reply',
          message: 'Saved a task: Update README',
          worktreeId: null,
        }
      },
      join(directory, 'artifacts'),
    )
    const outside = await createWorkspaceService(db, second, async () => ({
      action: 'reply',
      message: 'Hi',
      worktreeId: null,
    }))
    const linkedWorktree = project.worktrees[1]
    await assert.rejects(
      outside.submit('Invalid link', {
        projectId: project.id,
        worktreeId: linkedWorktree.id,
      }),
      /Choose a project and worktree from this workspace/,
    )
    await service.submit('Save a task', {
      projectId: project.id,
      worktreeId: linkedWorktree.id,
    })
    for (let i = 0; (await service.snapshot()).chat.pending && i < 20; i += 1)
      await setTimeout(10)
    const initial = await service.snapshot()
    assert.equal(initial.chat.messages.length, 2)
    assert.equal(initial.runs.length, 0)
    assert.equal((await db.select().from(botRuns))[0].status, 'completed')
    const target = initial.chat.tasks[0]
    assert.equal(target.worktreeId, undefined)
    const backlogEdit = {
      title: 'Revise the README',
      description: 'Update the README with setup instructions',
    }
    await t.test('Backlog edits persist after reload', async () => {
      assert.equal(target.status, 'todo')
      assert.equal(await service.edit(target.id, backlogEdit), true)

      const reloadedDb = await connectDatabase(
        join(directory, 'hub.sqlite'),
        'migrations',
      )
      try {
        const reloaded = await createWorkspaceService(
          reloadedDb,
          first,
          async () => ({ action: 'reply', message: 'Hi', worktreeId: null }),
          join(directory, 'artifacts'),
        )
        const snapshot = await reloaded.snapshot()
        const saved = snapshot.chat.tasks.find((task) => task.id === target.id)
        assert.ok(saved)
        assert.equal(saved.title, backlogEdit.title)
        assert.equal(saved.content, backlogEdit.description)
        assert.equal(saved.status, 'todo')
        assert.equal(saved.projectId, target.projectId)
        assert.equal(saved.worktreeId, target.worktreeId)
        assert.deepEqual(snapshot.runs, [])
        reloaded.dispose()
      } finally {
        reloadedDb.close()
      }
    })
    const played = await workspaceApi.request(
      `/api/machine/tasks/${target.id}/build`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      },
      { service },
    )
    assert.equal(played.status, 409)
    assert.deepEqual(await played.json(), {
      error: 'This task cannot start right now.',
    })
    assert.equal(await service.taskStatus(target.id), 'todo')
    assert.equal((await service.snapshot()).runs.length, 0)
    const run = await queueBuild(
      db,
      first.workspaceId,
      target.id,
      undefined,
      linkedWorktree.id,
    )
    assert.equal(run?.status, 'queued')
    assert.equal(await service.taskStatus(target.id), 'in_progress')
    assert.equal(await service.build(target.id), undefined)
    assert.equal(await service.remove(target.id), 'running')
    assert.ok(run)
    await service.edit(target.id, {
      title: 'Revised',
      description: 'New prompt',
    })

    const attachmentId = crypto.randomUUID()
    let calls = 0
    const gateway = {
      start: async (input: {
        id: string
        taskId: string
        prompt: string
        localPath: string
      }): Promise<Run> => {
        calls += 1
        if (calls === 1) {
          assert.equal(input.localPath, paths[1])
          assert.equal(input.prompt, backlogEdit.description)
        }
        const item = {
          ...input,
          status: 'running' as const,
          result: '',
          events: ['fixture started'],
          artifactIds: [attachmentId],
        }
        remote.runs.push(item)
        return item
      },
      artifact: async () => ({ filename: 'notes.md', base64: btoa('# Notes') }),
      folders: async () => ({ path: '/', parent: null, folders: [] }),
      snapshot: async () => remote,
      project: async () => remote,
      control: async () => undefined,
    }
    await deliverPendingRuns(db, machineId, gateway)
    assert.equal((await service.run(run.id))?.deliveryStatus, 'accepted')
    await reportRun(db, machineId, remote.runs[0])
    remote.runs[0].status = 'completed'
    remote.runs[0].result =
      '# Summary\n\nUpdated **the README**.\n\nTests were not run.'
    await Promise.all([
      reportRun(db, machineId, remote.runs[0]),
      reportRun(db, machineId, remote.runs[0]),
    ])
    for (let i = 0; i < 20 && (await service.snapshot()).chat.pending; i++)
      await setTimeout(10)
    assert.equal(completionCalls, 1)
    await syncMachine(db, machineId, gateway.artifact, remote)
    await deliverPendingRuns(db, machineId, gateway)
    assert.equal(calls, 1)
    assert.equal((await service.run(run.id))?.status, 'completed')
    assert.equal(
      (await service.run(run.id))?.result,
      '# Summary\n\nUpdated **the README**.\n\nTests were not run.',
    )
    assert.equal(
      (await service.snapshot()).chat.messages.at(-1)?.content,
      'Bot update: docs changed; tests were not run.',
    )
    const [eventRun] = await db
      .select()
      .from(botRuns)
      .where(eq(botRuns.triggerKind, 'event'))
    assert.equal(eventRun.botActorId, first.botId)
    assert.equal(eventRun.triggerMessageId, null)
    assert.ok(eventRun.replyMessageId)
    assert.equal((await service.snapshot()).chat.tasks[0].status, 'in_progress')
    assert.equal((await service.snapshot()).chat.tasks[0].content, 'New prompt')
    assert.equal(
      await (await service.download(attachmentId, false)).text(),
      '# Notes',
    )
    assert.equal(await outside.run(run.id), undefined)
    assert.deepEqual((await outside.snapshot()).chat.messages, [])
    assert.equal((await outside.download(attachmentId, false)).status, 404)
    assert.equal(await outside.remove(target.id), 'missing')
    await assert.rejects(
      outside.createTask({
        title: 'No',
        description: 'No',
        projectId: project.id,
      }),
      /registered/,
    )
    const otherId = await outside.createTask({
      title: 'Standalone',
      description: 'Same Hub',
    })
    await assert.rejects(async () =>
      db.insert(projectTasks).values({
        id: crypto.randomUUID(),
        workspaceId: first.workspaceId,
        projectId: project.id,
        taskId: otherId,
      }),
    )
    const otherStore = createArtifactStore(
      db,
      second.workspaceId,
      join(directory, 'artifacts'),
    )
    await assert.rejects(
      otherStore.publish(
        {
          codingRunId: run.id,
          projectTaskId: (await db.select().from(projectTasks))[0].id,
        },
        crypto.randomUUID(),
        'forbidden.md',
        new TextEncoder().encode('Private'),
      ),
    )
    await otherStore.publish(
      {},
      crypto.randomUUID(),
      'standalone.md',
      new TextEncoder().encode('Personal'),
    )
    assert.equal((await db.select().from(artifacts)).length, 2)

    const queued = await service.createTask({
      title: 'Cancel',
      description: 'Do not dispatch',
      projectId: project.id,
    })
    const cancelled = await queueBuild(db, first.workspaceId, queued)
    assert.ok(cancelled)
    await service.control(cancelled.id, { action: 'stop' })
    await deliverPendingRuns(db, machineId, gateway)
    assert.equal((await service.run(cancelled.id))?.status, 'stopped')
    assert.equal(calls, 1)
    const uncertain = await service.createTask({
      title: 'Recover',
      description: 'Do not redispatch an ambiguous run',
      projectId: project.id,
    })
    const dispatched = await queueBuild(db, first.workspaceId, uncertain)
    assert.ok(dispatched)
    await deliverPendingRuns(db, machineId, gateway)
    const activeRun = remote.runs.find((entry) => entry.id === dispatched.id)!
    assert.equal(await reportRun(db, crypto.randomUUID(), activeRun), false)
    assert.equal(await reportRun(db, machineId, activeRun), true)
    assert.equal((await service.run(dispatched.id))?.status, 'running')
    remote.runs = []
    await deliverPendingRuns(db, machineId, gateway)
    await reportRun(db, machineId, { ...activeRun, status: 'interrupted' })
    await reportRun(db, machineId, activeRun)
    assert.equal((await service.run(dispatched.id))?.status, 'interrupted')
    assert.equal(calls, 2)
    assert.equal(await service.remove(target.id), 'deleted')
    assert.equal((await service.artifacts())[0].projectTaskId, null)
    const muxChat = (await service.snapshot()).chats.find(
      ({ botId }) => botId === first.botId,
    )
    assert.ok(muxChat)
    await db
      .update(chats)
      .set({ title: 'Workspace Chat' })
      .where(eq(chats.id, muxChat.id))
    const individual = await readWorkspace(
      db,
      first.workspaceId,
      owner.ownerActorId,
      muxChat.id,
    )
    assert.ok(individual)
    assert.equal(
      (await readWorkspace(db, first.workspaceId, owner.ownerActorId))?.chatId,
      first.chatId,
    )
    let individualCompletions = 0
    const individualService = await createWorkspaceService(
      db,
      individual,
      async (turn) => {
        if (turn.prompt?.startsWith('A coding run completed.'))
          individualCompletions++
        return { message: 'Individual reply' }
      },
    )
    t.after(() => individualService.dispose())
    await individualService.submit('A private message')
    for (
      let i = 0;
      i < 20 && (await individualService.snapshot()).chat.pending;
      i++
    )
      await setTimeout(10)
    assert.deepEqual(
      (await individualService.snapshot()).chat.messages.map(
        ({ content }) => content,
      ),
      ['A private message', 'Individual reply'],
    )
    assert.ok(
      !(await service.snapshot()).chat.messages.some(
        ({ content }) => content === 'A private message',
      ),
    )

    const verifiedTask = await service.createTask({
      title: 'Finalize docs',
      description: 'Update and verify the README',
      projectId: project.id,
    })
    const verifiedRun = await queueBuild(db, first.workspaceId, verifiedTask)
    assert.ok(verifiedRun)
    await reportRun(db, machineId, {
      ...verifiedRun,
      status: 'completed',
      result: 'README updated and verified.',
    })
    for (let i = 0; i < 20 && (await service.snapshot()).chat.pending; i++)
      await setTimeout(10)
    assert.equal(completionCalls, 2)
    assert.equal(individualCompletions, 0)
    assert.equal((await individualService.snapshot()).chat.messages.length, 2)
    assert.equal(await service.taskStatus(verifiedTask), 'completed')
    assert.equal(
      (await service.snapshot()).chat.messages.at(-1)?.content,
      'Bot update: task complete.',
    )

    await service.clearChat()
    assert.equal((await service.snapshot()).chat.messages.length, 0)

    await t.test(
      'unlinked chat does not inherit the selected project',
      async () => {
        assert.equal((await service.snapshot()).projectId, project.id)
        await service.submit('Save a standalone task')
        for (
          let i = 0;
          (await service.snapshot()).chat.pending && i < 20;
          i += 1
        )
          await setTimeout(10)
        const standalone = (await service.snapshot()).chat.tasks.find(
          (task) => task.title === 'Update README',
        )
        assert.ok(standalone)
        assert.equal(standalone.projectId, undefined)
        assert.equal(standalone.worktreeId, undefined)
      },
    )

    await t.test(
      'the board snapshot includes tasks across workspace projects',
      async () => {
        const otherPath = '/tmp/other-project'
        const otherProject = await registerProject(
          db,
          first.workspaceId,
          machineId,
          {
            name: remote.name,
            project: 'Other project',
            rootPath: otherPath,
            worktreePaths: [otherPath],
            runs: [],
          },
        )
        const otherTask = await service.createTask({
          title: 'Task in another project',
          description: 'Show it even when a different project is selected.',
          projectId: otherProject.id,
        })
        const privateTask = await outside.createTask({
          title: 'Task in another workspace',
          description: 'Do not show this in the board.',
        })
        const snapshot = await service.snapshot()
        assert.equal(snapshot.projectId, project.id)
        assert.equal(
          snapshot.chat.tasks.find(({ id }) => id === otherTask)?.projectName,
          otherProject.name,
        )
        assert.ok(
          snapshot.chat.tasks.some(({ projectId }) => projectId === project.id),
        )
        assert.ok(snapshot.chat.tasks.some(({ projectId }) => !projectId))
        assert.ok(!snapshot.chat.tasks.some(({ id }) => id === privateTask))
      },
    )

    const attached = workspaceRows(db, owner.ownerActorId, 'Attached', '')
    await db.batch(attached.statements)
    const attachedIdentity = await readWorkspace(
      db,
      attached.workspaceId,
      owner.ownerActorId,
    )
    assert.ok(attachedIdentity)
    const attachedService = await createWorkspaceService(
      db,
      attachedIdentity,
      async (turn) => {
        await turn.tools?.createArtifact({
          filename: 'brief.md',
          text: '# Brief\nSummary',
        })
        return {
          action: 'reply',
          message: 'Published the brief.',
          worktreeId: null,
        }
      },
      join(directory, 'artifacts'),
    )
    await attachedService.submit('Publish a brief')
    for (
      let i = 0;
      (await attachedService.snapshot()).chat.pending && i < 20;
      i += 1
    )
      await setTimeout(10)
    const attachedChat = (await attachedService.snapshot()).chat
    assert.equal(attachedChat.messages.length, 2)
    assert.deepEqual(attachedChat.messages[0].attachments, [])
    const [brief] = attachedChat.messages[1].attachments
    assert.equal(brief.filename, 'brief.md')
    assert.equal(brief.category, 'Markdown')
    assert.equal(brief.preview, '# Brief\nSummary')
    assert.equal(
      await (await attachedService.download(brief.id, false)).text(),
      '# Brief\nSummary',
    )

    const extraId = crypto.randomUUID()
    await createArtifactStore(
      db,
      attachedIdentity.workspaceId,
      join(directory, 'artifacts'),
    ).publish(
      {},
      extraId,
      'extra.md',
      new TextEncoder().encode('# Extra\nSecond file'),
    )
    await db.insert(messageAttachments).values({
      messageId: attachedChat.messages[1].id,
      artifactId: extraId,
    })
    const reloaded = orchestratorChat.parse(
      (await attachedService.snapshot()).chat,
    )
    assert.equal(reloaded.messages.length, 2)
    assert.deepEqual(reloaded.messages[0].attachments, [])
    assert.deepEqual(
      reloaded.messages[1].attachments.map((file) => file.filename).sort(),
      ['brief.md', 'extra.md'],
    )
  } finally {
    db.close()
    await rm(directory, { force: true, recursive: true })
  }
})
