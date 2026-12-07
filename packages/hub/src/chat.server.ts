import {
  loadBotSkills,
  readBotInstructions,
} from '@mux/bot-runtime/storage'
import type { Control, MessageMention, PromptImage, Run } from '@mux/protocol'
import { createBotCoordinator } from './bot-coordinator.server.ts'
import type { BotEventInput } from './bot-coordinator.server.ts'
import type { InstalledPlugin } from '@mux/plugins/files'
import { draftPluginBinding } from './plugins/draft-tool.ts'
import { bindMcpTools } from './plugins/mcp-tools.ts'
import { installedPlugins } from './plugins/installed.ts'
import { botTools } from './bot-tools.server.ts'
import { createBotRuntimeClient } from '@mux/bot-runtime/process-client'
import { createHubToolBindings, createHubToolsets } from './tools.ts'
import { botBelongsToChat, centralDispatch } from './central-dispatch.server.ts'
import { markAbandonedChatRuns, startBotRun } from './db/bot-runs.server.ts'
import { GatewayRejected } from './gateway.server.ts'
import { createChatMessages } from './db/chat-messages.server.ts'
import type { ArtifactStore } from './db/artifacts.server.ts'
import type { Database } from './db/local.server.ts'
import type {
  RegisteredProject,
  WorkspaceIdentity,
} from './db/workspace.server.ts'

type NativeBot = ReturnType<typeof createBotRuntimeClient>
export type BotDecision = ((
  ...args: Parameters<NativeBot>
) => ReturnType<NativeBot>) &
  Partial<Pick<NativeBot, 'steer'>>

type BotInput = { kind: 'chat_message'; messageId: string } | BotEventInput

type BotTurn = {
  kind: BotInput['kind']
  id: string
  decide: BotDecision
  controller: AbortController
  signal: AbortSignal
  project?: RegisteredProject
  toolIds: readonly string[]
  plugins: readonly InstalledPlugin[]
  mayDraftPlugin: boolean
  latestMessageId?: string
}

function formatMentionPrompt(
  { body, mentions }: { body: string; mentions: MessageMention[] },
  botId: string,
) {
  const own = mentions.filter(
    ({ mentionedActorId }) => mentionedActorId === botId,
  )
  if (!own.length) return undefined
  return [
    'This shared chat message explicitly addresses you at these UTF-16 ranges [start, end): ' +
      JSON.stringify(
        own.map(({ startOffset, endOffset }) => [startOffset, endOffset]),
      ) +
      '. Address the request intended for you, not requests assigned to other bots.',
    body,
  ].join('\n\n')
}

function createBotChatRuntime(
  db: Database,
  identity: WorkspaceIdentity,
  serial: <T>(operation: () => Promise<T>) => Promise<T>,
  submitRun: (taskId: string, targetId?: string) => Promise<Run | undefined>,
  control: (runId: string, command: Control) => Promise<void>,
  store: ArtifactStore,
  decideOverride?: BotDecision,
) {
  const { botId, chatId, workspaceId } = identity
  const history = createChatMessages(db, identity)
  let runtime:
    { version: number; instructions: string; decide: BotDecision } | undefined
  let active: BotTurn | undefined
  let error = ''
  const queuedEvents: BotEventInput[] = []
  let queuedChat: { messageId: string; project?: RegisteredProject } | undefined

  async function readImages(ids: string[]) {
    const images = await Promise.all(ids.map((id) => store.readPromptImage(id)))
    return images.filter((image) => image !== undefined)
  }

  async function respond(
    turn: BotTurn,
    input: BotInput,
    skills: Awaited<ReturnType<typeof loadBotSkills>>,
  ) {
    try {
      for (;;) {
        const chat = await history.recent(20)
        // A continuation may have arrived just as the native stream closed.
        const messageId =
          input.kind === 'chat_message' ? input.messageId : undefined
        const inputIndex = chat.findIndex((item) => item.id === messageId)
        const visible = inputIndex < 0 ? chat : chat.slice(0, inputIndex + 1)
        const recentMessage = inputIndex >= 0 ? chat.at(inputIndex) : undefined
        const fallback =
          messageId && !recentMessage
            ? await history.incoming(messageId)
            : undefined
        const context = recentMessage
          ? { body: recentMessage.content, mentions: recentMessage.mentions }
          : fallback
        const addressed = context && formatMentionPrompt(context, botId)
        const attachments = await readImages(
          recentMessage?.attachments.map(({ id }) => id) ??
            fallback?.artifactIds ??
            [],
        )
        // A steer can reach this model turn, but cannot retarget its reply.
        let lastSent: { message: string; id: string } | undefined
        const guard = <T>(operation: () => Promise<T>) =>
          serial(async () => {
            turn.signal.throwIfAborted()
            if (active !== turn || !(await botBelongsToChat(db, botId, chatId))) {
              throw new Error('This bot run no longer has access to the chat.')
            }
            return operation()
          })
        const tools = botTools({
          db,
          identity,
          store,
          turn,
          submitRun,
          control,
          guard,
          send: async (message) => {
            const id = await history.sendBot(message, messageId)
            lastSent = { id, message }
            return id
          },
        })
        const result = await turn.decide({
          runId: turn.id,
          threadId: chatId,
          project: turn.project?.name ?? 'No connected project',
          messages: addressed && recentMessage ? visible.slice(0, -1) : visible,
          ...(input.kind === 'event'
            ? { prompt: input.prompt, triggerInstructions: input.instructions }
            : { prompt: addressed ?? fallback?.body }),
          ...(attachments.length > 0 && { attachments }),
          worktrees: turn.project?.worktrees,
          signal: turn.signal,
          skills,
          ...(decideOverride
            ? { toolsets: createHubToolsets(tools, turn.toolIds) }
            : { toolBindings: [
                ...createHubToolBindings(tools, turn.toolIds),
                ...await bindMcpTools(turn.plugins, botId, turn.signal, guard),
                ...(turn.mayDraftPlugin ? [draftPluginBinding(guard)] : []),
              ] }),
        })
        const next = await serial(async () => {
          if (active !== turn) return
          turn.signal.throwIfAborted()
          if (turn.latestMessageId) {
            const pending = turn.latestMessageId
            turn.latestMessageId = undefined
            return pending
          }
          if (await botBelongsToChat(db, botId, chatId))
            await history.finishRun(
              turn.id,
              result.message,
              lastSent,
              messageId,
            )
          else await history.failRun(turn.id)
          active = undefined
          await startNextInput()
        })
        if (!next) return
        input = { kind: 'chat_message', messageId: next }
      }
    } catch {
      await serial(async () => {
        if (active !== turn) return
        await history.failRun(turn.id)
        active = undefined
        error = turn.signal.aborted
          ? 'Mux didn’t reply in time. Send the message again to retry.'
          : 'Mux couldn’t reach its model. Check the model configuration and try again.'
        await startNextInput()
      })
    }
  }

  async function deliver(messageId: string, project?: RegisteredProject) {
    const incoming = await history.incoming(messageId)
    if (!incoming) return
    if (active?.kind === 'event') {
      queuedChat = { messageId, project }
      return
    }
    if (active) {
      if (project) active.project = project
      let message = formatMentionPrompt(incoming, botId) ?? incoming.body
      if (project) message += '\nLinked worktree: ' + project.primary.localPath
      if (
        active.latestMessageId ||
        !(await active.decide.steer?.(
          active.id,
          chatId,
          message,
          await readImages(incoming.artifactIds),
        ))
      )
        active.latestMessageId = messageId
      return
    }
    await start({ kind: 'chat_message', messageId }, project)
  }

  async function start(input: BotInput, project?: RegisteredProject) {
    const id = crypto.randomUUID()
    const instructions = decideOverride ? '' : await readBotInstructions(botId)
    const configuration = await startBotRun(db, workspaceId, botId, id, input)
    const plugins = await installedPlugins()
    const skills = await loadBotSkills(
      botId,
      configuration.presetKey,
      configuration.skillIds,
      plugins.flatMap((plugin) => plugin.skillFiles),
    ).catch(async (cause: unknown) => {
      await history.failRun(id)
      throw cause
    })
    if (
      !runtime ||
      runtime.version !== configuration.version ||
      runtime.instructions !== instructions
    )
      runtime = {
        version: configuration.version,
        instructions,
        decide:
          decideOverride ??
          createBotRuntimeClient(
            configuration.model,
            instructions,
            botId,
            configuration,
          ),
      }
    const controller = new AbortController()
    const turn: BotTurn = {
      kind: input.kind,
      id,
      decide: runtime.decide,
      controller,
      toolIds: configuration.toolIds,
      plugins,
      mayDraftPlugin: configuration.presetKey === "mux" && input.kind === "chat_message",
      project,
      signal: AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(120_000),
      ]),
    }
    active = turn
    error = ''
    void respond(turn, input, skills)
  }

  async function startNextInput() {
    if (queuedChat) {
      const { messageId, project } = queuedChat
      queuedChat = undefined
      await deliver(messageId, project)
      if (active) return
    }
    const event = queuedEvents.shift()
    if (event && (await botBelongsToChat(db, botId, chatId))) await start(event)
  }

  return {
    deliver,
    async deliverEvent(event: BotEventInput) {
      queuedEvents.push(event)
      if (!active) await startNextInput()
    },
    abort() {
      const previous = active
      active = undefined
      previous?.controller.abort()
      queuedEvents.length = 0
      queuedChat = undefined
      error = ''
    },
    pending: () => Boolean(active),
    error: () => error,
  }
}

export async function createWorkspaceChat(
  db: Database,
  identity: WorkspaceIdentity,
  serial: <T>(operation: () => Promise<T>) => Promise<T>,
  submitRun: (taskId: string, targetId?: string) => Promise<Run | undefined>,
  control: (runId: string, command: Control) => Promise<void>,
  store: ArtifactStore,
  decideOverride?: BotDecision,
) {
  const { chatId, workspaceId } = identity
  const history = createChatMessages(db, identity)
  await markAbandonedChatRuns(db, chatId)
  const runtimes = new Map<string, ReturnType<typeof createBotChatRuntime>>()
  const linkedProjects = new Map<string, RegisteredProject>()
  let needsResponderMessageId: string | undefined

  function runtimeFor(botId: string) {
    let runtime = runtimes.get(botId)
    if (!runtime) {
      runtime = createBotChatRuntime(
        db,
        { ...identity, botId },
        serial,
        submitRun,
        control,
        store,
        decideOverride,
      )
      runtimes.set(botId, runtime)
    }
    return runtime
  }

  const coordinator = createBotCoordinator(
    db,
    identity,
    (botId, messageId) =>
      runtimeFor(botId).deliver(messageId, linkedProjects.get(messageId)),
    (messageId) => {
      needsResponderMessageId = messageId
    },
    (botId, event) => serial(() => runtimeFor(botId).deliverEvent(event)),
  )
  const offChat = coordinator.subscribe()
  const offCompletions = coordinator.subscribeToCompletions()

  return {
    recent: history.recent,
    dispose: () => {
      offChat()
      offCompletions()
      runtimes.forEach((runtime) => runtime.abort())
    },
    pending: () => [...runtimes.values()].some((runtime) => runtime.pending()),
    error: () =>
      [...runtimes.values()].find((runtime) => runtime.error())?.error() ?? '',
    responders: coordinator.responders,
    setDefaultResponder: coordinator.setDefault,
    needsResponderMessageId: () => needsResponderMessageId,
    async ask(botId: string, messageId: string) {
      if (needsResponderMessageId !== messageId)
        throw new GatewayRejected(
          'That message no longer needs a responder.',
          409,
        )
      await coordinator.ask(botId, messageId)
      linkedProjects.delete(messageId)
      needsResponderMessageId = undefined
    },
    submit: async (
      message: string,
      project?: RegisteredProject,
      mentions: MessageMention[] = [],
      attachments: PromptImage[] = [],
    ) => {
      const validatedMentions = await coordinator.validateMentions(
        message,
        mentions,
      )
      const artifactIds: string[] = []
      let id: string
      try {
        for (const { mimeType, base64 } of attachments) {
          const artifactId = crypto.randomUUID()
          const extension = mimeType.split('/')[1]
          await store.save(
            {},
            artifactId,
            `Pasted image ${artifactIds.length + 1}.${extension}`,
            Buffer.from(base64, 'base64'),
          )
          artifactIds.push(artifactId)
        }
        id = await history.sendHuman(message, validatedMentions, artifactIds)
      } catch (error) {
        await Promise.allSettled(
          artifactIds.map((artifactId) => store.remove(artifactId)),
        )
        throw error
      }
      if (project) linkedProjects.set(id, project)
      try {
        await centralDispatch.emit('chats.all.messageReceived', {
          chatId,
          messageId: id,
        })
      } finally {
        if (needsResponderMessageId !== id) linkedProjects.delete(id)
        for (const pending of linkedProjects.keys()) {
          if (pending !== needsResponderMessageId)
            linkedProjects.delete(pending)
        }
      }
      return id
    },
    clearChat: async () => {
      await history.clear()
      runtimes.forEach((runtime) => runtime.abort())
      linkedProjects.clear()
      needsResponderMessageId = undefined
      await centralDispatch.emit('chats.all.update', { chatId, workspaceId })
    },
  }
}
