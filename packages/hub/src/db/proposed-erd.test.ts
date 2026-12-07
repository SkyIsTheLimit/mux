import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { eq } from 'drizzle-orm'
import type { GatewaySnapshot } from '@mux/protocol'
import { queueBuild } from '../dispatch-run.server.ts'
import { setupHub } from '../hub-config.server.ts'
import {
  authenticateSatellite,
  claimSatelliteInvite,
  createInvite,
  isInvite,
} from '../satellite-pairing.server.ts'
import { getHubDatabase } from './local.server.ts'
import {
  codingRuns,
  gitRemoteUrls,
  gitRemoteRepositories,
  gitRemotes,
  gitLocalRepositories,
  projectTasks,
  satelliteInvites,
  satellites,
  gitWorktrees,
} from './schema/schema.ts'
import { createTask } from './task-editor.server.ts'
import { listWorkspaces, registerProject } from './workspace.server.ts'

test('Hub pairs once and preserves each coding attempt’s target across Satellites', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-proposed-erd-'))
  process.env.MUX_HUB_STATE = directory
  const db = await getHubDatabase()
  try {
    await setupHub({
      username: 'owner',
      password: 'fixture-password',
      name: 'Workspace',
      description: '',
      origin: 'http://127.0.0.1:3020',
      port: 3020,
    })
    const [workspace] = await listWorkspaces(db)
    async function pair(name: string) {
      const invite = await createInvite()
      assert.equal(await isInvite(invite), true)
      const paired = await claimSatelliteInvite(invite, name)
      assert.ok(paired)
      assert.equal(await isInvite(invite), false)
      assert.equal(await claimSatelliteInvite(invite, 'Replay'), undefined)
      assert.equal((await authenticateSatellite(paired.token))?.id, paired.id)
      return paired
    }
    const a = await pair('Atlas')
    const b = await pair('Sample Node')
    const registrations = await db.select().from(satellites)
    assert.deepEqual(
      registrations.map(({ machineId }) => machineId),
      [a.id, b.id],
    )
    assert.deepEqual(
      (await db.select().from(satelliteInvites))
        .map(({ satelliteId }) => satelliteId)
        .sort(),
      registrations.map(({ id }) => id).sort(),
    )

    function checkout(
      name: string,
      rootPath: string,
      remoteName: string,
    ): GatewaySnapshot {
      return {
        name,
        project: 'Example',
        rootPath,
        worktreePaths: [rootPath, rootPath + '-feature'],
        runs: [],
        checkout: {
          commonDir: rootPath + '/.git',
          mainPath: rootPath,
          remotes: [],
          containingPath: rootPath,
          worktrees: [
            { rootPath, isMain: true },
            { rootPath: rootPath + '-feature', isMain: false },
          ],
          namedRemotes: [
            {
              name: remoteName,
              urls: [
                {
                  kind: 'url',
                  ordinal: 0,
                  url: 'https://example.com/team/app',
                  repository: {
                    provider: 'example',
                    providerHost: 'example.com',
                    providerRepositoryId: '42',
                  },
                },
                {
                  kind: 'pushurl',
                  ordinal: 0,
                  url: 'git@example.com:team/mirror',
                },
              ],
            },
            { name: 'upstream', urls: [] },
          ],
        },
      }
    }
    const first = await registerProject(
      db,
      workspace.id,
      a.id,
      checkout('Atlas', '/atlas/app', 'origin'),
    )
    const second = await registerProject(
      db,
      workspace.id,
      b.id,
      checkout('Sample Node', '/sample-node/app', 'fork'),
      first.id,
    )
    assert.equal(second.id, first.id)
    assert.equal((await db.select().from(gitLocalRepositories)).length, 2)
    assert.equal((await db.select().from(gitRemotes)).length, 4)
    assert.equal((await db.select().from(gitRemoteUrls)).length, 4)
    assert.equal((await db.select().from(gitRemoteRepositories)).length, 1)
    const remoteUrls = await db.select().from(gitRemoteUrls)
    assert.equal(
      new Set(
        remoteUrls
          .filter(({ kind }) => kind === 'url')
          .map(({ gitRemoteRepositoryId }) => gitRemoteRepositoryId),
      ).size,
      1,
    )

    assert.equal(
      (await db.select().from(gitWorktrees)).filter(({ isMain }) => isMain)
        .length,
      2,
    )

    const task = await createTask(db, workspace.id, {
      title: 'Run tests',
      description: 'Test the feature branch.',
      projectId: first.id,
    })
    const firstAttempt = await queueBuild(
      db,
      workspace.id,
      task,
      undefined,
      first.worktrees[1].id,
    )
    assert.ok(firstAttempt)
    await db
      .update(codingRuns)
      .set({ status: 'failed' })
      .where(eq(codingRuns.id, firstAttempt.id))
    const retry = await queueBuild(
      db,
      workspace.id,
      task,
      (id) => id === b.id,
      second.primary.id,
    )
    assert.ok(retry)
    const attempts = await db.select().from(codingRuns)
    assert.deepEqual(
      attempts.map(({ targetMachineId, targetLocalPath }) => [
        targetMachineId,
        targetLocalPath,
      ]),
      [
        [a.id, '/atlas/app-feature'],
        [b.id, '/sample-node/app'],
      ],
    )
    assert.equal((await db.select().from(projectTasks))[0].projectId, first.id)
    await assert.rejects(
      async () =>
        db
          .update(codingRuns)
          .set({ targetLocalPath: '/other' })
          .where(eq(codingRuns.id, retry.id)),
      (error: Error) =>
        error.cause instanceof Error &&
        /cannot change/.test(error.cause.message),
    )

    const origin = checkout('Atlas', '/atlas/app', 'origin')
    const subfolder = await registerProject(db, workspace.id, a.id, {
      ...origin,
      project: 'Subfolder',
      rootPath: '/atlas/app/src',
      worktreePaths: ['/atlas/app/src', '/atlas/app', '/atlas/app-feature'],
    })
    assert.equal(subfolder.primary.localPath, '/atlas/app/src')
    assert.equal(subfolder.primary.worktreeId, null)
    assert.equal(
      subfolder.worktrees.find(
        ({ localPath }) => localPath === '/atlas/app-feature',
      )?.id,
      first.worktrees[1].id,
    )
    const subtask = await createTask(db, workspace.id, {
      title: 'Run in subfolder',
      description: 'Review subtree.',
      projectId: subfolder.id,
    })
    const subrun = await queueBuild(
      db,
      workspace.id,
      subtask,
      undefined,
      subfolder.primary.id,
    )
    assert.ok(subrun)
    const stored = await db
      .select()
      .from(codingRuns)
      .where(eq(codingRuns.id, subrun.id))
      .get()
    assert.ok(stored)
    assert.equal(stored.localFolderId, subfolder.primary.id)
    assert.equal(stored.targetLocalPath, '/atlas/app/src')
    assert.equal(stored.worktreeId, null)

    const plain = await registerProject(db, workspace.id, b.id, {
      name: 'Sample Node',
      project: 'Notes',
      rootPath: '/sample-node/notes',
      worktreePaths: ['/sample-node/notes'],
      runs: [],
    })
    assert.equal(plain.primary.worktreeId, null)
    const plainTask = await createTask(db, workspace.id, {
      title: 'Check notes',
      description: 'Review the notes.',
      projectId: plain.id,
    })
    const plainRun = await queueBuild(
      db,
      workspace.id,
      plainTask,
      undefined,
      plain.primary.id,
    )
    assert.ok(plainRun)
    assert.equal(
      (
        await db
          .select()
          .from(codingRuns)
          .where(eq(codingRuns.id, plainRun.id))
          .get()
      )?.worktreeId,
      null,
    )
    assert.equal((await db.select().from(gitLocalRepositories)).length, 2)
  } finally {
    db.close()
    await rm(directory, { recursive: true, force: true })
  }
})
