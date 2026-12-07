import { and, eq, inArray, ne, sql } from 'drizzle-orm'
import type { GatewaySnapshot } from '@mux/protocol'
import type { Database } from './local.server.ts'
import {
  gitLocalRepositories,
  gitRemoteRepositories,
  gitRemotes,
  gitRemoteUrls,
  gitWorktrees,
} from './schema/git.ts'

export function readFolderWorktrees(db: Database, machineId: string) {
  return db
    .select({
      localFolderId: sql<string>`link.local_folder_id`,
      id: gitWorktrees.id,
      rootPath: gitWorktrees.rootPath,
    })
    .from(gitWorktrees)
    .innerJoin(
      sql`git_folder_worktrees link`,
      sql`link.worktree_id = ${gitWorktrees.id}`,
    )
    .innerJoin(
      gitLocalRepositories,
      eq(gitLocalRepositories.id, gitWorktrees.gitLocalRepositoryId),
    )
    .where(eq(gitLocalRepositories.machineId, machineId))
    .orderBy(sql`git_worktrees.rowid`)
    .all()
}

export async function registerGitProject(
  db: Database,
  machineId: string,
  folderId: string,
  snapshot: GatewaySnapshot,
) {
  const { checkout, rootPath } = snapshot
  if (!checkout) return folderId

  const repository = await db
    .insert(gitLocalRepositories)
    .values({
      id: crypto.randomUUID(),
      machineId,
      gitCommonDir: checkout.commonDir,
    })
    .onConflictDoUpdate({
      target: [
        gitLocalRepositories.machineId,
        gitLocalRepositories.gitCommonDir,
      ],
      set: { gitCommonDir: checkout.commonDir },
    })
    .returning({ id: gitLocalRepositories.id })
    .get()
  const repoId = repository.id
  const trees =
    checkout.worktrees ??
    snapshot.worktreePaths.map((path) => ({
      rootPath: path,
      isMain: path === checkout.mainPath,
    }))
  const primary = trees.find((tree) => tree.rootPath === rootPath)
  if (trees.length) {
    const [, registered] = await db.batch([
      db
        .update(gitWorktrees)
        .set({ localFolderId: null })
        .where(
          and(
            eq(gitWorktrees.localFolderId, folderId),
            ne(gitWorktrees.gitLocalRepositoryId, repoId),
          ),
        ),
      db
        .insert(gitWorktrees)
        .values(
          trees.map((tree) => ({
            id: crypto.randomUUID(),
            gitLocalRepositoryId: repoId,
            rootPath: tree.rootPath,
            isMain: tree.isMain,
            localFolderId: tree === primary ? folderId : null,
          })),
        )
        .onConflictDoUpdate({
          target: [gitWorktrees.gitLocalRepositoryId, gitWorktrees.rootPath],
          set: {
            isMain: sql`excluded.is_main`,
            localFolderId: sql`coalesce(${gitWorktrees.localFolderId}, excluded.local_folder_id)`,
          },
        })
        .returning({ id: gitWorktrees.id, rootPath: gitWorktrees.rootPath }),
    ])
    await syncRemotes(db, repoId, checkout)
    return registered.find((tree) => tree.rootPath === rootPath)?.id ?? folderId
  }
  await syncRemotes(db, repoId, checkout)
  return folderId
}

async function syncRemotes(
  db: Database,
  repoId: string,
  checkout: NonNullable<GatewaySnapshot['checkout']>,
) {
  const existing = await db
    .select()
    .from(gitRemotes)
    .where(eq(gitRemotes.gitLocalRepositoryId, repoId))
  if (!checkout.namedRemotes) return
  const configured = checkout.namedRemotes
  const stale = existing.filter(
    (remote) => !configured.some(({ name }) => name === remote.name),
  )
  if (stale.length)
    await db.delete(gitRemotes).where(
      inArray(
        gitRemotes.id,
        stale.map(({ id }) => id),
      ),
    )
  for (const remote of configured) {
    const { id } = await db
      .insert(gitRemotes)
      .values({
        id: crypto.randomUUID(),
        gitLocalRepositoryId: repoId,
        name: remote.name,
      })
      .onConflictDoUpdate({
        target: [gitRemotes.gitLocalRepositoryId, gitRemotes.name],
        set: { name: remote.name },
      })
      .returning({ id: gitRemotes.id })
      .get()
    const previous = await db
      .select()
      .from(gitRemoteUrls)
      .where(eq(gitRemoteUrls.gitRemoteId, id))
    const urls = []
    for (const endpoint of remote.urls) {
      const { repository } = endpoint
      const related = repository
        ? await recordRemoteRepository(db, repository)
        : previous.find(
            (prior) =>
              prior.kind === endpoint.kind && prior.url === endpoint.url,
          )?.gitRemoteRepositoryId
      urls.push({
        id:
          previous.find(
            (prior) =>
              prior.kind === endpoint.kind &&
              prior.ordinal === endpoint.ordinal,
          )?.id ?? crypto.randomUUID(),
        gitRemoteId: id,
        kind: endpoint.kind,
        ordinal: endpoint.ordinal,
        url: endpoint.url,
        gitRemoteRepositoryId: related ?? null,
      })
    }
    await db.batch([
      db.delete(gitRemoteUrls).where(eq(gitRemoteUrls.gitRemoteId, id)),
      ...(urls.length ? [db.insert(gitRemoteUrls).values(urls)] : []),
    ])
  }
}

async function recordRemoteRepository(
  db: Database,
  repository: Omit<typeof gitRemoteRepositories.$inferInsert, 'id'>,
) {
  const row = await db
    .insert(gitRemoteRepositories)
    .values({ id: crypto.randomUUID(), ...repository })
    .onConflictDoUpdate({
      target: [
        gitRemoteRepositories.provider,
        gitRemoteRepositories.providerHost,
        gitRemoteRepositories.providerRepositoryId,
      ],
      set: { providerRepositoryId: repository.providerRepositoryId },
    })
    .returning({ id: gitRemoteRepositories.id })
    .get()
  return row.id
}
