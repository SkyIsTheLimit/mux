import { and, asc, eq, isNull, sql } from 'drizzle-orm'
import {
  readFolderWorktrees,
  registerGitProject,
} from './git-projects.server.ts'
import { builtInBotSkillIds, defaultMuxToolIds } from '@mux/bot-runtime'
import type { GatewaySnapshot } from '@mux/protocol'
import type { Database } from './local.server.ts'
import {
  actors,
  botConfigurations,
  bots,
  chatMembers,
  chats,
  machines,
  localFolders,
  projects,
  workspaces,
} from './schema/schema.ts'

export type WorkspaceIdentity = {
  workspaceId: string
  humanId: string
  botId: string
  chatId: string
  workspaceChatId?: string
}

export function readWorkspaceBots(db: Database, workspaceId: string) {
  return db
    .select({
      id: bots.actorId,
      name: actors.displayName,
      presetKey: bots.presetKey,
    })
    .from(bots)
    .innerJoin(actors, eq(actors.id, bots.actorId))
    .where(and(eq(bots.workspaceId, workspaceId), eq(actors.kind, 'bot')))
    .orderBy(asc(actors.displayName), asc(bots.actorId))
}

export function individualChatRows(
  db: Database,
  workspaceId: string,
  humanId: string,
  botId: string,
) {
  const chatId = crypto.randomUUID()
  return [
    db.insert(chats).values({ id: chatId, workspaceId, createdAt: Date.now() }),
    db.insert(chatMembers).values([
      { chatId, actorId: humanId },
      { chatId, actorId: botId },
    ]),
  ] as const
}

export function newBotRows(
  db: Database,
  {
    workspaceId,
    humanId,
    chatId,
    botId,
    name,
    title,
    model,
    reasoning,
    builtIn = false,
    isDefault = false,
  }: WorkspaceIdentity & {
    name: string
    title?: string
    model: string
    reasoning?: (typeof botConfigurations.$inferInsert)['reasoning']
    builtIn?: boolean
    isDefault?: boolean
  },
) {
  return [
    db.insert(actors).values({ id: botId, kind: 'bot', displayName: name }),
    db.insert(bots).values({
      actorId: botId,
      workspaceId,
      source: builtIn ? 'built_in' : 'user',
      presetKey: builtIn ? 'mux' : null,
      name,
      title,
    }),
    db.insert(botConfigurations).values({
      botActorId: botId,
      version: 1,
      model,
      reasoning,
      toolIds: builtIn ? [...defaultMuxToolIds] : [],
      skillIds: [...builtInBotSkillIds],
    }),
    db
      .insert(chatMembers)
      .values({ chatId, actorId: botId, isDefaultResponder: isDefault }),
    ...individualChatRows(db, workspaceId, humanId, botId),
  ] as const
}

export function workspaceRows(
  db: Database,
  humanId: string,
  name: string,
  description: string,
  seedSampleBot = false,
) {
  const workspaceId = crypto.randomUUID()
  const botId = crypto.randomUUID()
  const chatId = crypto.randomUUID()
  const model = process.env.MUX_BOT_MODEL || 'openai/gpt-6.2-sol'
  return {
    workspaceId,
    botId,
    chatId,
    statements: [
      db
        .insert(workspaces)
        .values({ id: workspaceId, name, description, hubId: 1 }),
      db.insert(chats).values({
        id: chatId,
        workspaceId,
        createdAt: Date.now(),
        title: 'Workspace Chat',
      }),
      db.insert(chatMembers).values({ chatId, actorId: humanId }),
      ...newBotRows(db, {
        workspaceId,
        humanId,
        chatId,
        botId,
        model,
        name: 'Mux',
        builtIn: true,
        isDefault: seedSampleBot,
      }),
      ...(seedSampleBot
        ? newBotRows(db, {
            workspaceId,
            humanId,
            chatId,
            botId: crypto.randomUUID(),
            model,
            name: 'Scout',
            title: 'Research assistant',
          })
        : []),
      db
        .update(workspaces)
        .set({ workspaceChatId: chatId, muxBotActorId: botId })
        .where(eq(workspaces.id, workspaceId)),
    ] as const,
  }
}

export function readWorkspace(
  db: Database,
  workspaceId: string,
  humanId: string,
  chatId?: string,
) {
  return db
    .select({
      workspaceId: workspaces.id,
      botId: bots.actorId,
      chatId: chats.id,
      workspaceChatId: sql<string>`${workspaces.workspaceChatId}`,
      humanId: sql<string>`${humanId}`,
    })
    .from(workspaces)
    .innerJoin(
      chats,
      and(
        eq(chats.workspaceId, workspaces.id),
        chatId
          ? eq(chats.id, chatId)
          : eq(chats.id, workspaces.workspaceChatId),
      ),
    )
    .innerJoin(
      chatMembers,
      and(eq(chatMembers.chatId, chats.id), eq(chatMembers.actorId, humanId)),
    )
    .innerJoin(
      bots,
      and(
        eq(bots.workspaceId, workspaces.id),
        eq(bots.actorId, workspaces.muxBotActorId),
      ),
    )
    .where(eq(workspaces.id, workspaceId))
    .get()
}

export function readWorkspaceChats(
  db: Database,
  workspaceId: string,
  humanId: string,
) {
  return db
    .select({
      id: chats.id,
      title: chats.title,
      botId: sql<
        string | null
      >`CASE WHEN ${chats.id} <> ${workspaces.workspaceChatId}
        AND (SELECT count(*) FROM chat_members AS member WHERE member.chat_id = ${chats.id}) = 2
        THEN (SELECT bot.actor_id FROM chat_members AS member
          JOIN bots AS bot ON bot.actor_id = member.actor_id
          WHERE member.chat_id = ${chats.id} AND bot.workspaceId = ${chats.workspaceId}
          LIMIT 1)
        ELSE NULL END`,
    })
    .from(chats)
    .innerJoin(workspaces, eq(workspaces.id, chats.workspaceId))
    .innerJoin(
      chatMembers,
      and(eq(chatMembers.chatId, chats.id), eq(chatMembers.actorId, humanId)),
    )
    .where(eq(chats.workspaceId, workspaceId))
    .orderBy(asc(chats.createdAt), asc(chats.id))
}

export function listWorkspaces(db: Database) {
  return db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      description: workspaces.description,
    })
    .from(workspaces)
    .orderBy(sql`rowid`)
}

export async function registerProject(
  db: Database,
  workspaceId: string,
  machineId: string,
  snapshot: GatewaySnapshot,
  requestedProjectId?: string,
) {
  if (
    requestedProjectId &&
    !(await db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.id, requestedProjectId),
          eq(projects.workspaceId, workspaceId),
        ),
      )
      .get())
  )
    throw new Error('Choose a project in this workspace.')
  const prior = await db
    .select({ id: localFolders.id, projectId: localFolders.projectId })
    .from(localFolders)
    .innerJoin(projects, eq(projects.id, localFolders.projectId))
    .where(
      and(
        eq(projects.workspaceId, workspaceId),
        eq(localFolders.machineId, machineId),
        eq(localFolders.localPath, snapshot.rootPath),
        requestedProjectId
          ? eq(localFolders.projectId, requestedProjectId)
          : undefined,
      ),
    )
    .get()
  const projectId =
    requestedProjectId ?? prior?.projectId ?? crypto.randomUUID()
  const folderId = prior?.id ?? crypto.randomUUID()
  await db.batch([
    db
      .insert(projects)
      .values({ id: projectId, workspaceId, name: snapshot.project })
      .onConflictDoNothing(),
    db
      .insert(localFolders)
      .values({
        id: folderId,
        projectId,
        machineId,
        localPath: snapshot.rootPath,
      })
      .onConflictDoNothing(),
  ])
  const primaryId = await registerGitProject(db, machineId, folderId, snapshot)
  const project = await readProject(db, workspaceId, primaryId, projectId)
  if (!project) throw new Error('The gateway project could not be loaded.')
  return project
}

export async function linkedMachineFolders(db: Database, machineId: string) {
  return db
    .select({
      projectId: localFolders.projectId,
      localPath: localFolders.localPath,
      workspaceId: projects.workspaceId,
    })
    .from(localFolders)
    .innerJoin(projects, eq(projects.id, localFolders.projectId))
    .where(eq(localFolders.machineId, machineId))
}

export type ProjectTarget = {
  id: string
  localFolderId: string
  worktreeId: string | null
  projectId: string
  machineId: string
  localPath: string
}

async function projectFolders(
  db: Database,
  workspaceId: string,
  projectId?: string,
) {
  return db
    .select({ project: projects, folder: localFolders, machine: machines })
    .from(localFolders)
    .innerJoin(projects, eq(projects.id, localFolders.projectId))
    .innerJoin(machines, eq(machines.id, localFolders.machineId))
    .where(
      and(
        eq(projects.workspaceId, workspaceId),
        projectId ? eq(projects.id, projectId) : undefined,
      ),
    )
    .orderBy(sql`local_folders.rowid`)
}

export async function projectTargets(
  db: Database,
  workspaceId: string,
  projectId?: string,
) {
  const folders = await projectFolders(db, workspaceId, projectId)
  const treesByMachine = new Map<
    string,
    ReturnType<typeof readFolderWorktrees>
  >()
  return await Promise.all(
    folders.map(async ({ project, folder, machine }) => {
      // The same repository can supply several folders in one workspace.
      const trees =
        treesByMachine.get(machine.id) ?? readFolderWorktrees(db, machine.id)
      treesByMachine.set(machine.id, trees)
      const worktrees = (await trees).filter(
        (tree) => tree.localFolderId === folder.id,
      )
      const root = worktrees.find((tree) => tree.rootPath === folder.localPath)
      const target = (
        id: string,
        localPath: string,
        worktreeId: string | null,
      ): ProjectTarget => ({
        id,
        projectId: project.id,
        localFolderId: folder.id,
        machineId: machine.id,
        localPath,
        worktreeId,
      })
      const direct = root
        ? target(root.id, folder.localPath, root.id)
        : target(folder.id, folder.localPath, null)
      return {
        project,
        machine,
        paths: [
          direct,
          ...worktrees
            .filter((tree) => tree.rootPath !== folder.localPath)
            .map((tree) => target(tree.id, tree.rootPath, tree.id)),
        ],
      }
    }),
  )
}

export async function listProjects(
  db: Database,
  workspaceId: string,
  isOnline?: (machineId: string) => boolean,
) {
  const options = new Map<
    string,
    {
      id: string
      name: string
      machine: string
      path: string
      worktrees: {
        id: string
        localPath: string
        machine: string
        online?: boolean
      }[]
    }
  >()
  for (const { project, machine, paths } of await projectTargets(
    db,
    workspaceId,
  )) {
    const option = options.get(project.id) ?? {
      id: project.id,
      name: project.name,
      machine: machine.name,
      path: paths[0].localPath,
      worktrees: [],
    }
    for (const { id, localPath } of paths)
      if (!option.worktrees.some((path) => path.id === id))
        option.worktrees.push({
          id,
          localPath,
          machine: machine.name,
          online: isOnline?.(machine.id),
        })
    options.set(project.id, option)
  }
  return [...options.values()]
}

export async function readProject(
  db: Database,
  workspaceId: string,
  targetId: string,
  projectId?: string,
) {
  for (const { project, machine, paths } of await projectTargets(
    db,
    workspaceId,
    projectId,
  )) {
    const primary =
      paths.find((target) => target.id === targetId) ??
      paths.find((target) => target.localFolderId === targetId)
    if (primary)
      return {
        id: project.id,
        name: project.name,
        machine,
        primary,
        worktrees: paths,
      }
  }
}

export type RegisteredProject = NonNullable<
  Awaited<ReturnType<typeof readProject>>
>

// A plain folder has no worktree FK for the workspace UI selection.
const plainSelections = new WeakMap<Database, Map<string, string>>()

export async function readSelectedProject(db: Database, workspaceId: string) {
  const workspace = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .get()
  const selection =
    workspace?.selectedWorktreeId ?? plainSelections.get(db)?.get(workspaceId)
  return (
    (selection && (await readProject(db, workspaceId, selection))) ||
    selectProject(db, workspaceId)
  )
}

export async function selectProject(
  db: Database,
  workspaceId: string,
  projectId?: string,
) {
  const first = (await projectTargets(db, workspaceId, projectId)).at(0)
  if (!first) return
  const { project, machine, paths } = first
  return {
    id: project.id,
    name: project.name,
    machine,
    primary: paths[0],
    worktrees: paths,
  }
}

export async function rememberProject(
  db: Database,
  workspaceId: string,
  project: RegisteredProject,
  onlyWhenEmpty = false,
) {
  const fallback = plainSelections.get(db) ?? new Map<string, string>()
  plainSelections.set(db, fallback)
  if (project.primary.worktreeId) fallback.delete(workspaceId)
  else if (!onlyWhenEmpty || !fallback.has(workspaceId))
    fallback.set(workspaceId, project.primary.id)
  await db
    .update(workspaces)
    .set({ selectedWorktreeId: project.primary.worktreeId })
    .where(
      and(
        eq(workspaces.id, workspaceId),
        onlyWhenEmpty ? isNull(workspaces.selectedWorktreeId) : undefined,
      ),
    )
}
