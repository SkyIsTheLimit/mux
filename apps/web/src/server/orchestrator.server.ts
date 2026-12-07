import { readBotInstructions, saveBotInstructions } from '@mux/bot-runtime'
import {
  artifactDirectory,
  createArtifactStore,
  listArtifacts,
} from './db/artifacts.server.ts'
import { createBotProfileStore } from './db/bot-profile.server.ts'
import { readBotConfiguration } from './db/bot-runs.server.ts'
import { createWorkspaceBot } from './db/create-bot.server.ts'
import type { BotProfile } from './db/bot-profile.server.ts'
import { readActivity, readBotRunActivity } from './db/activity.server.ts'
import { readRuns } from './db/coding-runs.server.ts'
import type { BotDecision } from './chat.server.ts'
import type {
  Control,
  MessageMention,
  NewTask,
  ProjectLink,
  PromptImage,
  TaskEdit,
} from '@mux/protocol'
import type { Database } from './db/local.server.ts'
import type { WorkspaceIdentity } from './db/workspace.server.ts'
import {
  readProject,
  readWorkspaceBots,
  readWorkspaceChats,
} from './db/workspace.server.ts'
import { GatewayRejected } from './gateway.server.ts'
import {
  createTask,
  editTask,
  readProjectTasks,
  readTaskStatus,
  removeTask,
} from './db/task-editor.server.ts'
import { createMachineProjects } from './machine-projects.server.ts'
import { createCustomWorkers } from './custom-workers.server.ts'
import { createBotSkills } from './bot-skills.server.ts'
import { createWorkspaceChat } from './chat.server.ts'
import { queueBuild } from './dispatch-run.server.ts'
import { satelliteClient } from './satellites.server.ts'

const botWrites = new WeakMap<Database, Map<string, Promise<unknown>>>()

function serializeBotWrite<T>(
  db: Database,
  workspaceId: string,
  write: () => Promise<T>,
) {
  let pending = botWrites.get(db)
  if (!pending) {
    pending = new Map()
    botWrites.set(db, pending)
  }
  const writes = pending
  const next = (writes.get(workspaceId) ?? Promise.resolve()).then(write, write)
  writes.set(workspaceId, next)
  return next.finally(() => {
    if (writes.get(workspaceId) === next) writes.delete(workspaceId)
  })
}

export async function createWorkspaceService(
  db: Database,
  workspace: WorkspaceIdentity,
  decideOverride?: BotDecision,
  directory = artifactDirectory(),
) {
  const { workspaceId } = workspace
  let tail: Promise<unknown> = Promise.resolve()
  function serial<T>(operation: () => Promise<T>) {
    const next = tail.then(operation, operation)
    tail = next.catch(() => undefined)
    return next
  }

  const writeBot = <T>(operation: () => Promise<T>) =>
    serializeBotWrite(db, workspaceId, operation)
  const profile = (botId = workspace.botId) =>
    createBotProfileStore(db, { ...workspace, botId })
  const skills = (botId = workspace.botId) =>
    createBotSkills(db, { ...workspace, botId })
  async function requireBot(botId: string) {
    const bot = await readBotConfiguration(db, workspaceId, botId)
    if (!bot) throw new GatewayRejected('Bot not found in this workspace.', 404)
    return bot
  }
  const store = createArtifactStore(db, workspaceId, directory)
  const machine = createMachineProjects(db, workspaceId)
  const chat = await createWorkspaceChat(
    db,
    workspace,
    serial,
    (taskId, targetId) =>
      queueBuild(db, workspaceId, taskId, undefined, targetId),
    machine.control,
    store,
    decideOverride,
  )

  return {
    dispose: chat.dispose,
    customWorkers: createCustomWorkers(db),
    createBot: () => writeBot(() => createWorkspaceBot(db, workspace)),
    botProfile: (botId?: string) => profile(botId).read(),
    saveBotProfile: (value: BotProfile, botId?: string) =>
      writeBot(() => profile(botId).save(value)),
    botSkills: (botId?: string) => skills(botId).list(),
    setBotSkill: (id: string, enabled: boolean, botId?: string) =>
      writeBot(() => skills(botId).set(id, enabled)),
    botInstructions: async (botId = workspace.botId) =>
      readBotInstructions(
        botId,
        (await requireBot(botId)).presetKey === 'mux' ? undefined : '',
      ),
    saveBotInstructions: (text: string, botId = workspace.botId) =>
      writeBot(async () => {
        await requireBot(botId)
        await saveBotInstructions(botId, text)
      }),
    snapshot: () =>
      serial(async () => {
        const snapshot = await machine.snapshot()
        const tasks = await readProjectTasks(db, workspaceId)
        return {
          ...snapshot,
          bots: await readWorkspaceBots(db, workspaceId),
          workspaceChatId: workspace.workspaceChatId ?? workspace.chatId,
          chats: await readWorkspaceChats(db, workspaceId, workspace.humanId),
          chat: {
            id: workspace.chatId,
            messages: await chat.recent(100),
            tasks: tasks.map(({ machineIds, ...task }) => ({
              ...task,
              satelliteOnline: machineIds.some((machineId) =>
                Boolean(satelliteClient(machineId)),
              ),
            })),
            pending: chat.pending(),
            typingBotIds: chat.typingBotIds(),
            responders: await chat.responders(),
            needsResponderMessageId: chat.needsResponderMessageId(),
            error: chat.error(),
          },
        }
      }),
    activity: () => readActivity(db, workspace),
    botRunActivity: (id: string) => readBotRunActivity(db, workspaceId, id),
    artifacts: () => listArtifacts(db, workspaceId),
    download: (id: string, thumbnail: boolean) => store.download(id, thumbnail),
    run: async (id: string) =>
      (await readRuns(db, workspaceId, undefined, id)).at(0),
    runTranscript: machine.nativeSession,
    codingModels: machine.codingModels,
    createTask: (input: NewTask) =>
      serial(() => createTask(db, workspaceId, input)),
    folders: machine.folders,
    git: machine.git,
    addProject: (path: string, machineId?: string, projectId?: string) =>
      serial(() => machine.addProject(path, machineId, projectId)),
    chooseProject: (id: string) => serial(() => machine.chooseProject(id)),
    responders: chat.responders,
    setDefaultResponder: (botId: string | null) =>
      serial(() => chat.setDefaultResponder(botId)),
    askBot: (botId: string, messageId: string) =>
      serial(() => chat.ask(botId, messageId)),
    submit: (
      message: string,
      link?: ProjectLink,
      mentions?: MessageMention[],
      attachments?: PromptImage[],
    ) =>
      serial(async () => {
        if (!link) return chat.submit(message, undefined, mentions, attachments)
        const project = await readProject(
          db,
          workspaceId,
          link.worktreeId,
          link.projectId,
        )
        if (!project || project.id !== link.projectId)
          throw new GatewayRejected(
            'Choose a project and worktree from this workspace.',
            400,
          )
        // A composer link targets one specific checkout, not the workspace default.
        return chat.submit(
          message,
          {
            ...project,
            worktrees: [project.primary],
          },
          mentions,
          attachments,
        )
      }),
    clearChat: () => serial(chat.clearChat),
    edit: (id: string, input: TaskEdit) =>
      serial(() => editTask(db, workspaceId, id, input)),
    taskStatus: (id: string) =>
      serial(() => readTaskStatus(db, workspaceId, id)),
    remove: (id: string) => serial(() => removeTask(db, workspaceId, id)),
    build: (id: string, targetId?: string) =>
      serial(() =>
        queueBuild(
          db,
          workspaceId,
          id,
          (machineId) => Boolean(satelliteClient(machineId)),
          targetId,
        ),
      ),
    control: (id: string, command: Control) =>
      serial(() => machine.control(id, command)),
  }
}
